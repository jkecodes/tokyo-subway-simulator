// Two-panel over-door display: English on the left, Japanese on the right, a black bezel between
// them, and one route strip that runs across both panels. Layout follows a photograph of the real
// Ginza line display; no artwork is copied. Station data and ETAs come from the simulator.
import type { LcdDoorSide, LcdInput, LcdPhase, LcdSide, LcdStop } from './lcdTypes.ts';
import { MainTrainVisionCanvas } from './mainTrainVisionCanvas.ts';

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
  lineCode: string;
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
  readonly side: -1 | 1;
  readonly d?: number;
  readonly stop: { readonly id?: string; readonly code: string; readonly name: string; readonly en: string };
}
export interface DualSimulationSnapshot {
  readonly phase: 'open' | 'closing' | 'closed' | 'driving' | 'stopped' | 'opening' | 'missed' | 'end';
  readonly speed: number;
  readonly remaining: number;
  readonly current: Platform;
  readonly target: Platform;
  readonly final: Platform;
  readonly passing: Platform | undefined;
  readonly calls: readonly Platform[];
  readonly course: {
    readonly line: { readonly code: string; readonly color: string; readonly max?: number };
    readonly stations: readonly Platform[];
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
  sim: DualSimulationSnapshot, options: { carNumber?: number; displaySide?: LcdSide } = {},
): DualPanelInput {
  const phase = phaseOf(sim);
  const atStation = AT_STATION.includes(phase);
  const list = sim.course.stations;
  const find = (p: Platform | undefined) => (p ? list.findIndex(s => s.index === p.index) : -1);
  const currentIndex = find(sim.current);
  const nextIndex = find(sim.target);
  const called = new Set(sim.calls.map(p => p.index));
  const focus = atStation || nextIndex < 0 ? currentIndex : nextIndex;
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
  return {
    lineCode: sim.course.line.code,
    lineColor: sim.course.line.color,
    stations, focus, passedBefore, nextIndex, currentIndex, phase, atStation,
    destJa: sim.final.stop.name,
    destEn: sim.final.stop.en || sim.final.stop.name,
    doorSide: doorPlatform?.side === -1 ? 'left' : doorPlatform?.side === 1 ? 'right' : null,
    displaySide: options.displaySide ?? 'left',
    ...(options.carNumber !== undefined ? { carNumber: options.carNumber } : {}),
  };
}

/** Cells shown on the strip, farthest-ahead first so the strip reads right to left in travel order. */
export function dualPanelCells(input: DualPanelInput): { index: number; left: boolean }[] {
  const n = input.stations.length;
  const count = Math.min(n, DUAL_PANEL_MAX_CELLS);
  const focus = Math.max(0, input.focus);
  const start = Math.max(0, Math.min(focus - 7, n - count));
  const order: number[] = [];
  for (let i = start + count - 1; i >= start; i--) order.push(i);
  const leftCount = Math.floor(count / 2);
  return order.map((index, k) => ({ index, left: k < leftCount }));
}

export function dualDoorRelation(input: DualPanelInput): 'same' | 'opposite' | 'unknown' {
  if (!input.doorSide) return 'unknown';
  if (input.doorSide === 'both') return 'same';
  return input.doorSide === input.displaySide ? 'same' : 'opposite';
}

function lineLabel(code: string, lineCode: string): string {
  const flat = code.replace(/-/g, '');
  return lineCode && flat.startsWith(lineCode) && flat.length > lineCode.length
    ? `${lineCode}-${flat.slice(lineCode.length)}` : code;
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
      stops, currentStopIndex: 0, nextStopIndex: 0, phase: 'RUNNING', activeDoorSide: null,
      languageIndex: 0, lineColor: input.lineColor, lineCode: input.lineCode,
    } satisfies LcdInput);
  }

  draw(input: DualPanelInput): boolean {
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
      if (side === 'left') this.englishHeader(input, relation); else this.japaneseHeader(input, relation);
      ctx.fillStyle = input.lineColor;
      ctx.fillRect(0, 100, PANEL_W, 3);
      this.strip(input, cells.filter(c => c.left === (side === 'left')), side);
      if (side === 'right') fitText(ctx, 'Estimated time required.', PANEL_W - 12, PANEL_H - 6, 13, 200, '#33414f', 'right', 600);
      ctx.restore();
    }
    ctx.restore();
    return true;
  }

  private englishHeader(input: DualPanelInput, relation: 'same' | 'opposite' | 'unknown') {
    const ctx = this.ctx;
    const target = input.stations[Math.max(0, input.focus)];
    fitText(ctx, `For ${input.destEn}`, 14, 90, 22, 190, INK, 'left', 700);
    const word = input.phase === 'PASSING' ? 'Passing'
      : input.phase === 'APPROACHING' ? 'Arriving at' : input.atStation ? '' : 'Next';
    fitText(ctx, word, 316, 32, 24, 130, INK, 'center', 700);
    fitText(ctx, target?.nameEn ?? '', 316, 84, 46, 320, INK, 'center', 800);
    if (relation !== 'unknown') {
      fitText(ctx, relation === 'same' ? 'Doors on this side will open' : 'Doors on the opposite side will open',
        14, 117, 14, 330, '#b3261e', 'left', 700);
    }
    const code = target?.code ?? '';
    const flat = code.replace(/-/g, '');
    const letters = /^[A-Za-z]+/.exec(flat)?.[0] ?? '';
    const digits = flat.slice(letters.length);
    const cx = PANEL_W - 54, cy = 52;
    ctx.beginPath();
    ctx.arc(cx, cy, 37, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = input.lineColor;
    ctx.stroke();
    if (digits) {
      fitText(ctx, letters, cx, cy - 3, 22, 44, INK, 'center', 800);
      fitText(ctx, digits, cx, cy + 25, 30, 44, INK, 'center', 800);
    } else fitText(ctx, flat, cx, cy + 9, 26, 50, INK, 'center', 800);
  }

  private japaneseHeader(input: DualPanelInput, relation: 'same' | 'opposite' | 'unknown') {
    const ctx = this.ctx;
    const target = input.stations[Math.max(0, input.focus)];
    const word = input.phase === 'PASSING' ? '通過' : input.phase === 'APPROACHING' ? 'まもなく'
      : input.atStation ? '' : 'つぎは';
    fitText(ctx, word, 14, 38, 26, 130, INK, 'left', 700);
    fitText(ctx, target?.nameJa ?? '', 14, 92, 58, 372, INK, 'left', 800);
    fitText(ctx, `${input.destJa} ゆき`, 494, 94, 22, 100, INK, 'right', 700);
    if (relation !== 'unknown') {
      fitText(ctx, relation === 'same' ? 'こちら側のドアが開きます' : '反対側のドアが開きます',
        14, 117, 14, 330, '#b3261e', 'left', 700);
    }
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

  private strip(input: DualPanelInput, cells: { index: number; left: boolean }[], side: LcdSide) {
    if (!cells.length) return;
    const ctx = this.ctx;
    const barY = 122, barH = 38;
    const x0 = side === 'left' ? PANEL_W - EDGE - cells.length * SLOT : EDGE;
    // Continuous band: line colour ahead, grey behind.
    cells.forEach(({ index }, k) => {
      const passed = index < input.passedBefore;
      const x = x0 + k * SLOT;
      ctx.fillStyle = passed ? '#b9c1c8' : input.lineColor;
      ctx.fillRect(x, barY, SLOT + 1, barH);
      ctx.fillStyle = passed ? 'rgba(255,255,255,.28)' : 'rgba(255,255,255,.22)';
      ctx.fillRect(x, barY, SLOT + 1, 5);
    });
    // The band reaches the divider so both halves read as one strip.
    if (side === 'left') {
      ctx.fillStyle = input.lineColor;
      ctx.fillRect(x0 + cells.length * SLOT, barY, EDGE + DIVIDER, barH);
    }
    cells.forEach(({ index }, k) => {
      const station = input.stations[index];
      const x = x0 + k * SLOT, cx = x + SLOT / 2;
      const passed = index < input.passedBefore;
      roundRect(ctx, x + 6, barY + 5, SLOT - 12, barH - 10, 6);
      ctx.fillStyle = passed ? '#d6dce1' : '#fff';
      ctx.fill();
      if (!passed && station.minutes !== undefined) {
        fitText(ctx, String(station.minutes), cx, barY + 27, 24, SLOT - 18, INK, 'center', 800);
      } else if (!passed && !station.called) {
        fitText(ctx, '×', cx, barY + 27, 22, 20, MUTED, 'center', 700);
      } else if (!passed && input.atStation && index === input.currentIndex) {
        ctx.beginPath();
        ctx.arc(cx, barY + barH / 2, 6, 0, Math.PI * 2);
        ctx.fillStyle = input.lineColor;
        ctx.fill();
      }
      fitText(ctx, lineLabel(station.code, input.lineCode), cx, 182, 15, SLOT - 4, passed ? MUTED : INK, 'center', 800);
      const lines = splitStationName(station.nameEn);
      const colour = passed ? MUTED : INK;
      ctx.save();
      ctx.translate(cx, 194);
      ctx.rotate(Math.PI / 2);
      lines.forEach((line, row) => {
        const offset = lines.length === 1 ? 6 : row === 0 ? -2 : 14;
        fitText(ctx, line, 0, offset, 16, 90, colour, 'left', 700);
      });
      ctx.restore();
      // Pointer on the boundary behind the cell the train is heading for or standing at.
      if (index === input.focus) {
        const px = x + SLOT;
        ctx.beginPath();
        ctx.moveTo(px - 12, barY + barH / 2);
        ctx.lineTo(px + 8, barY - 4);
        ctx.lineTo(px + 8, barY + barH + 4);
        ctx.closePath();
        ctx.fillStyle = '#d3305c';
        ctx.fill();
      }
    });
  }
}
