// Two-panel over-door display: English on the left, Japanese on the right, a black bezel between
// them, and one route strip that runs across both panels. Layout follows a photograph of the real
// Ginza line display; no artwork is copied. Station data and ETAs come from the simulator.
import type { LcdDoorSide, LcdInput, LcdPhase, LcdSide, LcdStop } from './lcdTypes.ts';
import { MainTrainVisionCanvas } from './mainTrainVisionCanvas.ts';
import { displayFamily, type Family, type Slot } from './presentation.ts';
import { connectionsAt, type Connection } from './connections.ts';
import {graphFor} from '../station-picker/stations.ts';
import {baseCode,throughRoutes} from '../through.ts';
import {jpServiceName,serviceEnglish} from '../i18n.ts';
import type { Network } from '../lines.ts';
import { paintBody, paintStockHeader, PAGE_GLYPHS } from './passengerPages.ts';
import { displayCode, displayLine, drawMark } from '../identity.ts';

export const DUAL_PANEL_WIDTH = 1184;
export const DUAL_PANEL_HEIGHT = 320;
/** Upper bound on route-strip cells; the real line has 19 stations. */
export const DUAL_PANEL_MAX_CELLS = 19;
const DWELL_SECONDS = 22;

export interface DualStation {
  code: string;
  nameJa: string;
  nameEn: string;
  called: boolean;
  /** Estimated minutes until arrival; absent for passed stations and non-calls. */
  minutes?: number;
}

export interface DualPanelInput {
  family: Family;
  cars?: number;
  doorOpening: number;
  guidanceSide: LcdDoorSide;
  connections: readonly Connection[];
  lineCode: string;
  // Distinguish the physical line at this stop from a through-running itinerary.
  hostCode?: string;
  service?: {ja:string;en:string};
  lineColor: string;
  /** The whole course in travel direction. */
  stations: readonly DualStation[];
  /** Index the train is at (stopped) or heading for (moving). */
  focus: number;
  /** Stations with a smaller index are drawn as already passed. */
  passedBefore: number;
  nextIndex: number;
  currentIndex: number;
  phase: LcdPhase;
  atStation: boolean;
  destJa: string;
  destEn: string;
  carNumber?: number;
  doorSide: LcdDoorSide;
  displaySide: LcdSide;
}

interface Platform {
  readonly index: number;
  readonly i?: number;
  readonly side: -1 | 1;
  readonly d?: number;
  readonly stop: { readonly id?: string; readonly code: string; readonly name: string; readonly en: string; readonly x?: number; readonly y?: number };
}
export interface DualSimulationSnapshot {
  readonly phase: 'open' | 'closing' | 'closed' | 'driving' | 'stopped' | 'opening' | 'missed' | 'end';
  readonly doors?: number;
  readonly speed: number;
  readonly service?: string;
  readonly remaining: number;
  readonly current: Platform;
  readonly target: Platform;
  readonly final: Platform;
  readonly passing: Platform | undefined;
  readonly calls: readonly Platform[];
  readonly course: {
    readonly dir?: 1 | -1;
    readonly line: { readonly code: string; readonly color: string; readonly max?: number; readonly train?: {readonly code?:string; readonly count: number; readonly series:string} };
    readonly stations: readonly Platform[];
  };
}

/** Seconds each language stays on the route-strip names before the panels swap. */
export const LANG_SECONDS = 4;
/** Cross-fade length of that swap, and of the header slide when the target station changes. */
export const LANG_FADE_SECONDS = .5;
export const SLIDE_SECONDS = .6;

/** What the painter needs to know about time. All fields are quantised so a redraw is only needed when one changes. */
export interface DualAnimation {
  /** Counts language swaps; even = English on the left panel, odd = Japanese on the left panel. */
  langStep: number;
  /** 0..1 progress of the cross-fade that started at the last swap (1 once finished). */
  langFade: number;
  /** 0..1 progress of the header slide after the target station changed (1 once finished). */
  slide: number;
  /** Station index and phase shown before the last change; used while sliding. */
  previous?: { focus: number; phase: LcdPhase };
  /** Pointer visibility while the train is arriving. */
  blink: boolean;
  /** The red 'opposite doors' notice: shown 1.0 s, hidden 0.5 s. */
  notice: boolean;
  slot?: Slot;
}
export const STATIC_ANIMATION: DualAnimation = { langStep: 0, langFade: 1, slide: 1, blink: true, notice: true };

const ease = (t: number) => t * t * (3 - 2 * t);
const steps = 12; // fade/slide frames per second of progress; keeps redraws cheap
const quant = (t: number) => Math.round(Math.min(1, Math.max(0, t)) * steps) / steps;

/** Pure timing function. `time` and `sinceChange` are in seconds. */
export function dualAnimation(time: number, sinceChange: number, previous?: DualAnimation['previous']): DualAnimation {
  const t = Math.max(0, time);
  const langStep = Math.floor(t / LANG_SECONDS);
  return {
    langStep,
    langFade: quant((t - langStep * LANG_SECONDS) / LANG_FADE_SECONDS),
    slide: quant(sinceChange / SLIDE_SECONDS),
    ...(previous ? { previous } : {}),
    blink: Math.floor(t * 2) % 2 === 0,
    notice: t % 1.5 < 1,
  };
}

const AT_STATION: readonly LcdPhase[] = ['STOPPED', 'BOARDING', 'DOORS_CLOSING', 'TERMINUS'];

function phaseOf(sim: DualSimulationSnapshot): LcdPhase {
  switch (sim.phase) {
    case 'open': return 'BOARDING';
    case 'closing': return 'DOORS_CLOSING';
    case 'stopped': case 'opening': case 'closed': return 'STOPPED';
    case 'end': return 'TERMINUS';
    case 'missed': return 'RUNNING';
    case 'driving':
      if (sim.passing) return 'PASSING';
      return sim.remaining >= 0 && sim.speed > .5 && sim.remaining < Math.max(95, sim.speed * 14)
        ? 'APPROACHING' : 'RUNNING';
  }
}

export function simulationToDualPanel(
  sim: DualSimulationSnapshot, options: { carNumber?: number; displaySide?: LcdSide; network?: Network } = {},
): DualPanelInput {
  const phase = phaseOf(sim);
  const atStation = AT_STATION.includes(phase);
  // A short turn must not display stations past this train's terminus, even if the course continues.
  const list = sim.course.stations.filter(st => st.index <= sim.final.index);
  const find = (p: Platform | undefined) => (p ? list.findIndex(s => s.index === p.index) : -1);
  const currentIndex = find(sim.current);
  const nextIndex = find(sim.target);
  const called = new Set(sim.calls.map(p => p.index));
  const focus = phase === 'PASSING' && sim.passing ? find(sim.passing) : atStation || nextIndex < 0 ? currentIndex : nextIndex;
  let passedBefore = atStation ? currentIndex : currentIndex + 1;
  const passingIndex = find(sim.passing);
  if (passingIndex >= 0) passedBefore = Math.max(passedBefore, passingIndex + 1);

  // Rough ETA from distance: the simulator has no per-stop countdown. Average speed is a fraction of
  // the line's top speed, plus a dwell at each intermediate stop.
  const average = Math.max(8, (sim.course.line.max ?? 70) / 3.6 * .55);
  const minutes = new Map<number, number>();
  const firstD = sim.target.d, curD = sim.current.d;
  if (firstD !== undefined && nextIndex >= 0) {
    let seconds = (atStation ? (curD !== undefined ? firstD - curD : NaN) : sim.remaining) / average;
    let previousD = firstD;
    for (let i = nextIndex; i < list.length; i++) {
      const p = list[i];
      if (!called.has(p.index)) continue;
      if (i !== nextIndex) {
        if (p.d === undefined) break;
        seconds += (p.d - previousD) / average + DWELL_SECONDS;
        previousD = p.d;
      }
      if (Number.isFinite(seconds)) minutes.set(i, Math.max(1, Math.ceil(seconds / 60)));
    }
  }
  const stations: DualStation[] = list.map((p, i) => ({
    code: p.stop.code,
    nameJa: p.stop.name,
    nameEn: p.stop.en || p.stop.name,
    called: called.has(p.index),
    ...(minutes.has(i) && i >= passedBefore ? { minutes: minutes.get(i)! } : {}),
  }));
  const doorPlatform = phase === 'APPROACHING' ? sim.target : atStation ? sim.current : undefined;
  const guidePlatform = atStation ? sim.current : sim.target;
  const route=sim.course.line.code, net=options.network, p=list[focus];
  const dir=sim.course.dir??1, canonical=net?.[route];
  const host=canonical && net && throughRoutes[route] && p?.i!==undefined
    ? graphFor(net).of({line:canonical,index:p.i},dir)?.boardings.find(b=>b.line.code===route && b.index===p.i && b.dir===dir)?.host
    : undefined;
  const service=sim.service&&sim.service!=='種別不明'?{ja:jpServiceName(sim.service),en:serviceEnglish(sim.service)}:undefined;
  return {
    guidanceSide: guidePlatform.side === -1 ? 'left' : guidePlatform.side === 1 ? 'right' : null,
    family: displayFamily(sim.course.line.train?.code ?? route, sim.course.line.train?.series),
    hostCode: host?.code ?? baseCode(route), service,
    cars: sim.course.line.train?.count, doorOpening: Math.min(1, Math.max(0, sim.doors ?? 0)),
    connections: list[focus] ? connectionsAt(options.network, sim.course.line.code, list[focus].stop) : [],
    lineCode: sim.course.line.code,
    lineColor: host?.color ?? sim.course.line.color,
    stations, focus, passedBefore, nextIndex, currentIndex, phase, atStation,
    destJa: sim.final.stop.name,
    destEn: sim.final.stop.en || sim.final.stop.name,
    doorSide: doorPlatform?.side === -1 ? 'left' : doorPlatform?.side === 1 ? 'right' : null,
    displaySide: options.displaySide ?? 'left',
    ...(options.carNumber !== undefined ? { carNumber: options.carNumber } : {}),
  };
}

/** Actual 2000-series layout reads forward; keep the Ginza-style fallback reading in reverse. */
export function dualPanelCells(input: DualPanelInput): { index: number; left: boolean }[] {
  const n = input.stations.length;
  const forward = input.family === 'm2000';
  const count = Math.min(n, forward ? 16 : DUAL_PANEL_MAX_CELLS);
  const focus = Math.max(0, input.focus);
  const first = forward ? input.currentIndex - (input.atStation && input.currentIndex > 0 ? 1 : 0) : focus - 7;
  const start = Math.max(0, Math.min(first, n - count));
  const order: number[] = [];
  for (let i = start + count - 1; i >= start; i--) order.push(i);
  if (forward) order.reverse();
  const leftCount = forward ? Math.min(8, count) : Math.floor(count / 2);
  return order.map((index, k) => ({ index, left: k < leftCount }));
}

export function dualDoorRelation(input: DualPanelInput): 'same' | 'opposite' | 'unknown' {
  if (!input.doorSide) return 'unknown';
  if (input.doorSide === 'both') return 'same';
  return input.doorSide === input.displaySide ? 'same' : 'opposite';
}

const INK = '#16212c';
const MUTED = '#8b98a5';
const PANEL = '#dce8f3';
const HEAD = '#eaf2f9';
const BEZEL = 6;
const DIVIDER = 24;
const PANEL_W = (DUAL_PANEL_WIDTH - BEZEL * 2 - DIVIDER) / 2;
const PANEL_H = DUAL_PANEL_HEIGHT - BEZEL * 2;
const SLOT = 57;
const EDGE = 12;
const FONT = '"Noto Sans JP Variable"';

type Ctx = CanvasRenderingContext2D;

function fitText(ctx: Ctx, text: string, x: number, y: number, size: number, maxW: number,
  color: string, align: CanvasTextAlign = 'left', weight = 800) {
  if (!text) return;
  ctx.font = `${weight} ${size}px ${FONT}`;
  const w = ctx.measureText(text).width;
  if (w > maxW) ctx.font = `${weight} ${Math.max(8, size * maxW / w)}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Split a long English name at a capital, hyphen or space near the middle, e.g. Mitsukoshi / mae. */
export function splitStationName(name: string): string[] {
  const parts = name.split(/[ -]/);
  if (parts.length > 1) {
    const half = name.length / 2;
    let best = 1, bestGap = Infinity, run = 0;
    parts.forEach((part, i) => {
      run += part.length;
      if (i < parts.length - 1 && Math.abs(run - half) < bestGap) { bestGap = Math.abs(run - half); best = i + 1; }
      run += 1;
    });
    return [parts.slice(0, best).join(' '), parts.slice(best).join(' ')];
  }
  if (name.length <= 9) return [name];
  // Break after a vowel so the second line starts on a syllable: Mitsukoshi / mae, Tawara / machi.
  const vowel = (ch: string) => 'aeiouAEIOU'.includes(ch);
  const target = Math.round(name.length * .62);
  for (const offset of [0, -1, 1, -2, 2, -3, 3]) {
    const i = target + offset;
    if (i >= 3 && i <= name.length - 3 && vowel(name[i - 1]) && !vowel(name[i])) {
      return [name.slice(0, i), name.slice(i)];
    }
  }
  return [name.slice(0, target), name.slice(target)];
}

export class DualPanelCanvas {
  private readonly ctx: Ctx;
  private readonly fonts: MainTrainVisionCanvas;
  readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Train Vision requires a Canvas 2D context');
    this.ctx = ctx;
    this.canvas = canvas;
    this.fonts = new MainTrainVisionCanvas(canvas, { fontFamily: 'Noto Sans JP Variable' });
  }

  /** Load the Japanese glyph subsets for every name that can appear. */
  prepareFont(input: DualPanelInput): Promise<boolean> {
    const stops: LcdStop[] = input.stations.map((s, i) => ({
      id: String(i), code: s.code, nameJa: s.nameJa, nameEn: s.nameEn,
    }));
    return this.fonts.prepareFont({
      stops: [...stops, {id:'labels',nameJa:PAGE_GLYPHS+(input.service?.ja??'')+displayLine(input.hostCode??input.lineCode).name+input.connections.map(c=>displayLine(c.code).name).join('')}], currentStopIndex: 0, nextStopIndex: 0, phase: 'RUNNING', activeDoorSide: null,
      languageIndex: 0, lineColor: input.lineColor, lineCode: input.lineCode,
    } satisfies LcdInput);
  }

  draw(input: DualPanelInput, anim: DualAnimation = STATIC_ANIMATION): boolean {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = '#05070a';
    ctx.fillRect(0, 0, DUAL_PANEL_WIDTH, DUAL_PANEL_HEIGHT);
    const cells = dualPanelCells(input);
    const relation = dualDoorRelation(input);
    for (const side of ['left', 'right'] as const) {
      ctx.save();
      ctx.translate(side === 'left' ? BEZEL : BEZEL + PANEL_W + DIVIDER, BEZEL);
      ctx.beginPath();
      ctx.rect(0, 0, PANEL_W, PANEL_H);
      ctx.clip();
      ctx.fillStyle = PANEL;
      ctx.fillRect(0, 0, PANEL_W, PANEL_H);
      ctx.fillStyle = HEAD;
      ctx.fillRect(0, 0, PANEL_W, 100);
      const stock = input.family !== 'baseline' && input.family !== 'm2000';
      const bodyEn = stock ? (side === 'right' ? !!anim.slot?.en : !anim.slot?.en) : !!anim.slot?.en;
      if (stock) {
        paintStockHeader(ctx,input,PANEL_W,bodyEn);
        this.slideHeader(input,anim,(focus,phase)=>paintStockHeader(ctx,input,PANEL_W,bodyEn,{focus,phase}));
      } else if (side === 'left') this.englishHeader(input, relation, anim); else this.japaneseHeader(input, relation, anim);
      ctx.fillStyle = input.lineColor;
      ctx.fillRect(0, 100, PANEL_W, 3);
      const page = anim.slot?.[side] ?? 'strip';
      if (page === 'strip') this.strip(input, cells.filter(c => c.left === (side === 'left')), side, anim);
      else paintBody(ctx, page, input, PANEL_W, PANEL_H, bodyEn);
      if (page === 'strip' && side === 'right') fitText(ctx, 'Estimated time required.', PANEL_W - 12, PANEL_H - 6, 13, 200, '#33414f', 'right', 600);
      ctx.restore();
    }
    ctx.restore();
    return true;
  }

  /** Draws `paint` as the old content sliding out and the new content sliding in while `anim.slide` < 1. */
  private slideHeader(input: DualPanelInput, anim: DualAnimation, paint: (focus: number, phase: LcdPhase) => void) {
    const ctx = this.ctx;
    if (anim.slide >= 1 || !anim.previous) { paint(input.focus, input.phase); return; }
    const e = ease(anim.slide);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, PANEL_W, 100);
    ctx.clip();
    ctx.globalAlpha = 1 - e;
    ctx.translate(0, -18 * e);
    paint(anim.previous.focus, anim.previous.phase);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, PANEL_W, 100);
    ctx.clip();
    ctx.globalAlpha = e;
    ctx.translate(0, 18 * (1 - e));
    paint(input.focus, input.phase);
    ctx.restore();
  }

  /** Red door notice: steady for the same side, blinking for the opposite side like the real displays. */
  private doorNotice(text: string, relation: 'same' | 'opposite' | 'unknown', anim: DualAnimation) {
    if (relation === 'unknown') return;
    if (relation === 'opposite' && !anim.notice) return;
    fitText(this.ctx, text, 14, 117, 14, 330, '#b3261e', 'left', 700);
  }

  private englishHeader(input: DualPanelInput, relation: 'same' | 'opposite' | 'unknown', anim: DualAnimation) {
    const ctx = this.ctx;
    if(input.service)fitText(ctx,input.service.en,14,38,18,165,INK,'left',700);
    fitText(ctx, `For ${input.destEn}`, 14, 90, 22, 168, INK, 'left', 700);
    this.slideHeader(input, anim, (focus, phase) => {
      const target = input.stations[Math.max(0, focus)];
      const word = phase === 'PASSING' ? 'Passing'
        : phase === 'APPROACHING' ? 'Arriving at' : AT_STATION.includes(phase) ? '' : 'Next';
      fitText(ctx, word, 338, 32, 24, 130, INK, 'center', 700);
      fitText(ctx, target?.nameEn ?? '', 338, 84, 46, 268, INK, 'center', 800);
    });
    this.doorNotice(relation === 'same' ? 'Doors on this side will open' : 'Doors on the opposite side will open', relation, anim);
    const target = input.stations[Math.max(0, input.focus)];
    // Same line mark and fictional station code as the rest of the game.
    if (target?.code) drawMark(ctx, target.code, PANEL_W - 54, 52, 36, input.lineColor);
  }

  private japaneseHeader(input: DualPanelInput, relation: 'same' | 'opposite' | 'unknown', anim: DualAnimation) {
    const ctx = this.ctx;
    this.slideHeader(input, anim, (focus, phase) => {
      const target = input.stations[Math.max(0, focus)];
      const word = phase === 'PASSING' ? '通過' : phase === 'APPROACHING' ? 'まもなく'
        : AT_STATION.includes(phase) ? '' : 'つぎは';
      fitText(ctx, word, 14, 38, 26, 130, INK, 'left', 700);
      fitText(ctx, target?.nameJa ?? '', 14, 92, 58, 372, INK, 'left', 800);
    });
    if(input.service)fitText(ctx,input.service.ja,494,37,18,142,INK,'right',700);
    fitText(ctx, `${input.destJa} ゆき`, 494, 94, 22, 100, INK, 'right', 700);
    this.doorNotice(relation === 'same' ? 'こちら側のドアが開きます' : '反対側のドアが開きます', relation, anim);
    if (input.carNumber !== undefined) {
      roundRect(ctx, PANEL_W - 76, 8, 64, 80, 6);
      ctx.fillStyle = '#cdd5dc';
      ctx.fill();
      ctx.strokeStyle = '#98a3ad';
      ctx.lineWidth = 2;
      ctx.stroke();
      fitText(ctx, 'Car No.', PANEL_W - 44, 26, 12, 54, INK, 'center', 700);
      fitText(ctx, String(input.carNumber), PANEL_W - 44, 64, 40, 54, INK, 'center', 800);
      fitText(ctx, '号車', PANEL_W - 44, 82, 13, 54, INK, 'center', 700);
    }
  }

  private strip(input: DualPanelInput, cells: { index: number; left: boolean }[], side: LcdSide, anim: DualAnimation) {
    if (!cells.length) return;
    const ctx = this.ctx;
    const barY = 122, barH = 38;
    const forward = input.family === 'm2000';
    const pitch = forward ? (PANEL_W - 2*EDGE) / 8 : SLOT;
    const x0 = !forward && side === 'left' ? PANEL_W - EDGE - cells.length * pitch : EDGE;
    // Continuous band: line colour ahead, grey behind.
    cells.forEach(({ index }, k) => {
      const passed = index < input.passedBefore;
      const x = x0 + k * pitch;
      ctx.fillStyle = passed ? '#b9c1c8' : input.lineColor;
      ctx.fillRect(x, barY, pitch + 1, barH);
      ctx.fillStyle = passed ? 'rgba(255,255,255,.28)' : 'rgba(255,255,255,.22)';
      ctx.fillRect(x, barY, pitch + 1, 5);
    });
    // The band reaches the divider so both halves read as one strip.
    if (side === 'left' && cells.length && (!forward || cells.length === 8)) {
      ctx.fillStyle = input.lineColor;
      ctx.fillRect(x0 + cells.length * pitch, barY, EDGE + DIVIDER, barH);
    }
    cells.forEach(({ index }, k) => {
      const station = input.stations[index];
      const x = x0 + k * pitch, cx = x + pitch / 2;
      const passed = index < input.passedBefore;
      roundRect(ctx, x + 6, barY + 5, pitch - 12, barH - 10, 6);
      ctx.fillStyle = passed ? '#d6dce1' : '#fff';
      ctx.fill();
      if (!passed && station.minutes !== undefined) {
        fitText(ctx, String(station.minutes), cx, barY + 27, 24, pitch - 18, INK, 'center', 800);
      } else if (!passed && !station.called) {
        fitText(ctx, '×', cx, barY + 27, 22, 20, MUTED, 'center', 700);
      } else if (!passed && input.atStation && index === input.currentIndex) {
        ctx.beginPath();
        ctx.arc(cx, barY + barH / 2, 6, 0, Math.PI * 2);
        ctx.fillStyle = input.lineColor;
        ctx.fill();
      }
      fitText(ctx, displayCode(station.code), cx, 182, 15, pitch - 4, passed ? MUTED : INK, 'center', 800);
      const colour = passed ? MUTED : INK;
      // The two panels always show opposite languages and swap every few seconds with a cross-fade.
      const now: 'en' | 'ja' = forward ? (anim.slot?.en ? 'en' : 'ja') : (anim.langStep % 2 === 0) === (side === 'left') ? 'en' : 'ja';
      const before: 'en' | 'ja' = now === 'en' ? 'ja' : 'en';
      const fading = !forward && anim.langStep > 0 && anim.langFade < 1;
      if (fading) this.stationName(station, before, cx, colour, 1 - ease(anim.langFade));
      this.stationName(station, now, cx, colour, fading ? ease(anim.langFade) : 1, forward);
      // Pointer on the boundary behind the cell the train is heading for or standing at.
      // It blinks while the train is arriving.
      if (index === input.focus && (input.phase !== 'APPROACHING' || anim.blink)) {
        const px = forward ? x : x + pitch;
        const sign = forward ? -1 : 1;
        ctx.beginPath();
        ctx.moveTo(px - sign * 12, barY + barH / 2);
        ctx.lineTo(px + sign * 8, barY - 4);
        ctx.lineTo(px + sign * 8, barY + barH + 4);
        ctx.closePath();
        ctx.fillStyle = '#d3305c';
        ctx.fill();
      }
    });
  }

  private stationName(station: DualStation, lang: 'en' | 'ja', cx: number, colour: string, alpha: number, upright = false) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, 194);
    if (upright && lang === 'ja') {
      const chars = [...station.nameJa], height = Math.min(19, 100 / Math.max(chars.length,1));
      chars.forEach((c,i) => fitText(ctx,c,0,height*(i+1),height,40,colour,'center',700));
      ctx.restore(); return;
    }
    ctx.rotate(Math.PI / 2);
    const lines = lang === 'en' ? splitStationName(station.nameEn) : [station.nameJa];
    lines.forEach((line, row) => {
      const offset = lines.length === 1 ? 6 : row === 0 ? -2 : 14;
      fitText(ctx, line, 0, offset, lang === 'en' ? 16 : 18, 90, colour, 'left', 700);
    });
    ctx.restore();
  }
}
