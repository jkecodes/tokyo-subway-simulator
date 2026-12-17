// Canvas-only port of the generic Tokyo Metro portions of MainTrainVisionLCD.
// Design reference: jkecodes/Train-Display, MainTrainVisionLCD.tsx and lcd-themes.css.
// The caller owns language timing, simulator snapshots, and its Three.js texture.
import type { LcdInput, LcdStop } from './lcdTypes';

export const TRAIN_VISION_TIMING = {
  languageMs: 3500,
  headerMs: 420,
  panelMs: 440,
  routeMs: 380,
  doorMs: 1200,
  approachMs: 1100,
  glideMs: 1350,
} as const;

export type LcdCanvasOptions = {
  /** Existing font-face family registered by the simulator; no network URL here. */
  fontFamily?: string;
  /** Defaults to prefers-reduced-motion. */
  reduceMotion?: boolean;
  /** Defaults to true. For geometry tests only, this can be disabled. */
  requireFont?: boolean;
};

type Context = CanvasRenderingContext2D;
type Language = LcdInput['languageIndex'];
type Panel = 'route' | 'door';
type Door = 'same' | 'opposite' | 'unknown';
type Header = { key: string; name: string; destination: string; stop: LcdStop | undefined; language: Language };
type View = {
  snapshot: LcdInput;
  panel: Panel;
  door: Door;
  start: number;
  language: Language;
};
const W = 1000;
const H = 562.5;
const BODY = H * 0.305;
const BG = '#f5f6f8';
const DARK = '#111827';
const STATIC_GLYPHS = 'つぎはまもなく通過下一站即將抵達ゆき号車分運転状況により、多少時間は異なります。こちら側のドアが開きます反対側のドアが開きます足元にご注意ください開くドアの案内はありません。0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz -.:/?';
const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const lerp = (x: number, y: number, p: number) => x + (y - x) * p;
const phaseAtStation = (p: LcdInput['phase']) =>
  p === 'STOPPED' || p === 'BOARDING' || p === 'DOORS_CLOSING' || p === 'TERMINUS';

function cubicBezier(x: number, x1: number, y1: number, x2: number, y2: number): number {
  if (x <= 0 || x >= 1) return clamp(x);
  const axis = (u: number, p1: number, p2: number) =>
    3 * (1 - u) * (1 - u) * u * p1 + 3 * (1 - u) * u * u * p2 + u ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 16; i++) {
    const t = (lo + hi) / 2;
    if (axis(t, x1, x2) < x) lo = t;
    else hi = t;
  }
  return axis((lo + hi) / 2, y1, y2);
}

export function trainVisionEase(progress: number): number {
  return cubicBezier(progress, 0.22, 1, 0.36, 1);
}

function trainVisionCycle(now: number, duration: number): number {
  const phase = ((now % duration) + duration) % duration / duration;
  return cubicBezier(phase < 0.5 ? phase * 2 : (1 - phase) * 2, 0.42, 0, 0.58, 1);
}

/** Explicit caller-owned wall-clock cycle; does not reset on simulation pause. */
export function trainVisionLanguageAt(elapsedMs: number, initial: Language = 0): Language {
  const ticks = Number.isFinite(elapsedMs)
    ? Math.floor(Math.max(0, elapsedMs) / TRAIN_VISION_TIMING.languageMs)
    : 0;
  return ((initial + ticks) % 4) as Language;
}

export function trainVisionHeaderStop(input: LcdInput): LcdStop | undefined {
  if (phaseAtStation(input.phase) || input.phase === 'PASSING') {
    return input.stops[input.currentStopIndex] ?? input.stops[0];
  }
  return input.stops.slice(Math.max(0, input.nextStopIndex)).find((s) => !s.skipped)
    ?? input.stops[input.nextStopIndex]
    ?? input.stops[input.currentStopIndex]
    ?? input.stops[0];
}

export function trainVisionWindowStart(input: LcdInput): number {
  return Math.max(0, Math.min(
    phaseAtStation(input.phase) ? input.currentStopIndex : input.currentStopIndex - 1,
    input.stops.length - 8,
  ));
}

export function trainVisionDoorRelation(input: LcdInput): Door {
  if (!input.activeDoorSide) return 'unknown';
  if (input.activeDoorSide === 'both') return 'same';
  if (!input.displaySide) return 'unknown';
  return input.activeDoorSide === input.displaySide ? 'same' : 'opposite';
}

function stationLabel(stop: LcdStop | undefined, lang: Language, hero = true): string {
  if (!stop) return '';
  if (lang === 1 && hero) return stop.nameKana || stop.nameJa;
  if (lang === 2) return stop.nameEn || stop.nameJa;
  if (lang === 3) return stop.nameZh || stop.nameJa;
  return stop.nameJa;
}

function textGlyphs(input?: LcdInput): string {
  return Array.from(new Set([
    ...STATIC_GLYPHS,
    ...(input?.stops.flatMap((s) => [s.nameJa, s.nameEn, s.nameKana, s.nameZh, s.code])
      .filter((s): s is string => Boolean(s)).join('') ?? ''),
    ...(input?.lineCode ?? ''),
  ])).sort().join('');
}

function codeLabel(stop: LcdStop, lineCode: string): string {
  if (!stop.code) return '';
  const normalized = stop.code.replace(/-/g, '');
  return lineCode && normalized.startsWith(lineCode) && normalized.length > lineCode.length
    ? `${lineCode}-${normalized.slice(lineCode.length)}` : stop.code;
}

function phaseLabel(input: LcdInput): string {
  const lang = input.languageIndex;
  if (input.phase === 'PASSING') return lang === 2 ? 'Passing' : '通過';
  if (input.phase === 'APPROACHING') return lang === 2 ? 'Arriving at' : lang === 3 ? '即將抵達' : 'まもなく';
  if (phaseAtStation(input.phase)) return '';
  return lang === 2 ? 'Next' : lang === 3 ? '下一站' : 'つぎは';
}

function toHeader(input: LcdInput): Header {
  const stop = trainVisionHeaderStop(input);
  const language = input.languageIndex;
  const destination = [...input.stops].reverse().find((s) => !s.skipped);
  const name = stationLabel(destination, language === 1 ? 0 : language);
  return {
    key: `${stop?.id ?? ''}: ${language}`,
    name: stationLabel(stop, language),
    destination: name && (language === 0 || language === 1) ? `${name} ゆき` : name,
    stop,
    language,
  };
}

function toView(input: LcdInput): View {
  const panel = input.phase === 'STOPPED' || input.phase === 'BOARDING' || input.phase === 'DOORS_CLOSING'
    ? 'door' : 'route';
  return {
    // Freeze the geometry that is fading out even if caller regenerates an input each animation frame.
    snapshot: input, panel, door: trainVisionDoorRelation(input),
    start: trainVisionWindowStart(input), language: input.languageIndex,
  };
}

function fill(ctx: Context, x: number, y: number, w: number, h: number, paint: string | CanvasGradient) {
  ctx.fillStyle = paint;
  ctx.fillRect(x, y, w, h);
}

function rounded(ctx: Context, x: number, y: number, w: number, h: number, r: number, paint: string | CanvasGradient) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = paint;
  ctx.fill();
}

function vGradient(ctx: Context, top: number, height: number, colors: readonly [number, string][]) {
  const g = ctx.createLinearGradient(0, top, 0, top + height);
  colors.forEach(([n, c]) => g.addColorStop(n, c));
  return g;
}

function triangle(ctx: Context, x: number, y: number, size: number, angle: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(-size / 2, -size / 2);
  ctx.lineTo(-size / 2, size / 2);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function chevron(ctx: Context, x: number, y: number, size: number, color: string, border = false) {
  ctx.save();
  ctx.translate(x, y);
  const k = size / 2;
  ctx.beginPath();
  ctx.moveTo(-k, -k);
  ctx.lineTo(k, 0);
  ctx.lineTo(-k, k);
  ctx.lineTo(-k / 2, 0);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (border) {
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fff';
    ctx.stroke();
  }
  ctx.restore();
}

function lineColor(value: string): string {
  return /^#[\da-f]{6}$/i.test(value) ? value : '#f39700';
}

type TextDraw = (
  label: string, x: number, y: number, size: number, maxWidth: number,
  color?: string, align?: CanvasTextAlign, weight?: number,
) => void;

export class MainTrainVisionCanvas {
  private readonly ctx: Context;
  private readonly font: string;
  private readonly reduced: boolean;
  private readonly mustLoad: boolean;
  private loadedGlyphs = new Set<string>();
  private pending = new Map<string, Promise<boolean>>();
  private header: Header | undefined;
  private ghost: Header | undefined;
  private view: View | undefined;
  private exiting: View | undefined;
  private headerStart = -Infinity;
  private panelStart = -Infinity;
  private routeStart = -Infinity;
  private doorStart = -Infinity;
  private phaseStart = -Infinity;
  private phaseKey = '';
  private lastNow = -Infinity;

  readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, options: LcdCanvasOptions = {}) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Train Vision requires a Canvas 2D context');
    this.ctx = ctx;
    this.canvas = canvas;
    this.font = JSON.stringify(options.fontFamily || 'Noto Sans JP');
    this.mustLoad = options.requireFont ?? true;
    this.reduced = options.reduceMotion
      ?? canvas.ownerDocument?.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ?? false;
  }

  /** Load unicode-range subsets for actual stop names, not just Latin glyphs. */
  prepareFont(input?: LcdInput): Promise<boolean> {
    if (!this.mustLoad) return Promise.resolve(true);
    const missing = Array.from(textGlyphs(input)).filter((ch) => !this.loadedGlyphs.has(ch)).join('');
    if (!missing) return Promise.resolve(true);
    const existing = this.pending.get(missing);
    if (existing) return existing;
    const fonts = this.canvas.ownerDocument?.fonts;
    if (!fonts) return Promise.resolve(false);
    const spec = `800 32px ${this.font}`;
    const job = fonts.load(spec, missing).then((faces) => {
      // FontFaceSet.check alone returns true for an absent face; require a loaded face.
      if (!faces.length || !fonts.check(spec, missing)) return false;
      // A subset face may not declare coverage for every previously unseen glyph.
      function includes(range: string, cp: number): boolean {
        return range.split(',').some((piece) => {
          const match = /^U\+([0-9A-F?]+)(?:-([0-9A-F]+))?$/i.exec(piece.trim());
          if (!match) return false;
          const low = Number.parseInt(match[1]!.replace(/\?/g, '0'), 16);
          const high = Number.parseInt(match[2] ?? match[1]!.replace(/\?/g, 'F'), 16);
          return cp >= low && cp <= high;
        });
      }
      for (const ch of missing) {
        if (faces.some((face) => includes(face.unicodeRange, ch.codePointAt(0)!))) this.loadedGlyphs.add(ch);
      }
      return Array.from(missing).every((ch) => this.loadedGlyphs.has(ch));
    }).catch(() => false).finally(() => this.pending.delete(missing));
    this.pending.set(missing, job);
    return job;
  }

  /** Clear motion history when a scenario changes or a requestAnimationFrame clock is restarted. */
  reset() {
    this.header = this.ghost = undefined;
    this.view = this.exiting = undefined;
    this.headerStart = this.panelStart = this.routeStart = this.doorStart = this.phaseStart = this.lastNow = -Infinity;
    this.phaseKey = '';
  }

  private readonly text: TextDraw = (label, x, y, size, maxWidth, color = DARK, align = 'center', weight = 800) => {
    if (!label || maxWidth <= 0) return;
    const ctx = this.ctx;
    // Reduce font size first: canvas maxWidth alone may squeeze the glyph width.
    ctx.font = `${weight} ${size}px ${this.font}`;
    const width = ctx.measureText(label).width;
    if (width > maxWidth) ctx.font = `${weight} ${size * maxWidth / width}px ${this.font}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y);
  };

  /** Returns true if a frame was rendered. Three.js texture is updated by the caller. */
  draw(input: LcdInput, nowMs: number): boolean {
    const ctx = this.ctx;
    if (!(this.canvas.width && this.canvas.height) || !Number.isFinite(nowMs)) return false;
    if (this.mustLoad && Array.from(textGlyphs(input)).some((ch) => !this.loadedGlyphs.has(ch))) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      fill(ctx, 0, 0, this.canvas.width, this.canvas.height, BG);
      ctx.restore();
      return false;
    }
    if (nowMs < this.lastNow) this.reset();
    this.lastNow = nowMs;
    const header = toHeader(input);
    const view = toView(input);
    if (this.header?.key !== header.key) {
      this.ghost = this.header;
      this.headerStart = nowMs;
    }
    if (this.view?.panel !== view.panel) {
      this.exiting = this.view;
      this.panelStart = nowMs;
    }
    if (this.view?.start !== view.start) this.routeStart = nowMs;
    if (view.panel === 'door' && (this.view?.panel !== 'door' || this.view.door !== view.door)) this.doorStart = nowMs;
    const phaseKey = `${input.phase}:${input.languageIndex}`;
    if (phaseKey !== this.phaseKey) {
      this.phaseKey = phaseKey;
      this.phaseStart = nowMs;
    }
    this.header = header;
    this.view = view;

    ctx.save();
    if (this.canvas.width / this.canvas.height >= 3.2) {
      this.paintWide(input, header, view, nowMs);
      ctx.restore();
      return true;
    }
    const scale = Math.min(this.canvas.width / W, this.canvas.height / H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    fill(ctx, 0, 0, this.canvas.width, this.canvas.height, BG);
    ctx.setTransform(scale, 0, 0, scale, (this.canvas.width - W * scale) / 2, (this.canvas.height - H * scale) / 2);
    ctx.beginPath();
    ctx.rect(0, BODY, W, H - BODY);
    ctx.save();
    ctx.clip();
    const stage = this.reduced ? 1 : trainVisionEase((nowMs - this.panelStart) / TRAIN_VISION_TIMING.panelMs);
    if (this.exiting && stage < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - stage;
      ctx.translate(W / 2 - 24 * stage, (BODY + H) / 2);
      ctx.scale(1 - 0.01 * stage, 1 - 0.01 * stage);
      ctx.translate(-W / 2, -(BODY + H) / 2);
      this.paintPanel(this.exiting, nowMs);
      ctx.restore();
      ctx.beginPath();
      ctx.rect(W * (1 - stage), BODY, W * stage, H - BODY);
      ctx.clip();
      ctx.translate(24 * (1 - stage), 0);
    } else {
      this.exiting = undefined;
    }
    this.paintPanel(view, nowMs);
    ctx.restore();
    this.paintHeader(input, header, nowMs);
    ctx.restore();
    return true;
  }

  /** The destination's over-door atlas is ~6:1 rather than Train-Display's 16:9.
   * Reflow header and panels into two columns, using a uniform canvas transform.
   */
  private paintWide(input: LcdInput, header: Header, view: View, now: number) {
    const ctx = this.ctx;
    const k = this.canvas.height / H;
    const width = this.canvas.width / k;
    const split = width * 0.31;
    const panelWidth = width - split;
    const color = lineColor(input.lineColor);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    fill(ctx, 0, 0, width, H, BG);
    fill(ctx, 0, 0, split, H, vGradient(ctx, 0, H, [[0, '#e5e8ee'], [0.42, '#fff'], [1, '#f1f3f7']]));
    fill(ctx, split - 9, 0, 9, H, color);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, split - 10, H);
    ctx.clip();
    const pad = 41;
    const phase = phaseLabel(input);
    ctx.save();
    if (!this.reduced) {
      if (input.phase === 'APPROACHING') {
        ctx.globalAlpha = 1 - 0.55 * trainVisionCycle(now - this.phaseStart, TRAIN_VISION_TIMING.approachMs);
      } else {
        const progress = trainVisionEase((now - this.phaseStart) / 380);
        ctx.globalAlpha = progress;
        ctx.translate(0, 9 * (1 - progress));
      }
    }
    this.text(phase, pad, 183, 54, split - 2 * pad, '#334155', 'left');
    ctx.restore();
    const emblem = header.stop?.code;
    if (header.stop && emblem) {
      const x = pad + 47, y = 312;
      ctx.beginPath();
      ctx.arc(x, y, 47, 0, Math.PI * 2);
      ctx.fillStyle = '#fff'; ctx.fill();
      ctx.lineWidth = 10; ctx.strokeStyle = color; ctx.stroke();
      const code = codeLabel(header.stop, input.lineCode);
      if (input.lineCode && code.startsWith(input.lineCode + '-')) {
        this.text(input.lineCode, x, y - 17, 26, 63, '#0f172a');
        this.text(code.slice(input.lineCode.length + 1), x, y + 17, 31, 69, '#0f172a');
      } else {
        this.text(code, x, y, 31, 69, '#0f172a');
      }
    }
    const paintLabelLayer = (h: Header, alpha: number, offset: number, sy: number, fromTop: boolean) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      const paintSquash = (label: string, x: number, center: number, size: number, max: number) => {
        const origin = center + (fromTop ? -1 : 1) * size / 2;
        ctx.save();
        ctx.translate(0, origin + offset);
        ctx.scale(1, sy);
        ctx.translate(0, -origin);
        this.text(label, x, center, size, max, '#0f172a', 'left');
        ctx.restore();
      };
      const nameX = emblem ? pad + 121 : pad;
      paintSquash(h.destination, pad, 91, 43, split - 2 * pad);
      paintSquash(h.name, nameX, 308, 98, split - nameX - pad);
      ctx.restore();
    };
    const cross = this.reduced ? 1 : trainVisionEase((now - this.headerStart) / TRAIN_VISION_TIMING.headerMs);
    if (this.ghost && cross < 1) {
      paintLabelLayer(this.ghost, 0.72 * (1 - cross), -8.5 * cross, lerp(1, 0.62, cross), true);
      paintLabelLayer(header, cross, 9.5 * (1 - cross), lerp(0.62, 1, cross), false);
    } else {
      this.ghost = undefined;
      paintLabelLayer(header, 1, 0, 1, false);
    }
    if (typeof input.carNumber === 'number' && Number.isFinite(input.carNumber)) {
      rounded(ctx, pad, 433, 65, 58, 10, '#111827');
      this.text(String(input.carNumber), pad + 32.5, 464, 36, 50, '#fff');
      this.text(header.language === 2 ? 'Car No.' : '号車', pad + 78, 464, 34, split / 3, DARK, 'left');
    }
    if (typeof input.simulatedClockSeconds === 'number' && Number.isFinite(input.simulatedClockSeconds)) {
      const total = ((Math.floor(input.simulatedClockSeconds / 60) % 1440) + 1440) % 1440;
      const hhmm = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
      rounded(ctx, split - pad - 139, 433, 139, 58, 10, 'rgba(203,213,225,.45)');
      this.text(hhmm, split - pad - 69.5, 464, 38, 123, '#475569');
    }
    ctx.restore();

    ctx.save();
    ctx.translate(split, 0);
    ctx.beginPath(); ctx.rect(0, 0, panelWidth, H); ctx.clip();
    const stage = this.reduced ? 1 : trainVisionEase((now - this.panelStart) / TRAIN_VISION_TIMING.panelMs);
    if (this.exiting && stage < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - stage;
      ctx.translate(panelWidth / 2 - 0.024 * panelWidth * stage, H / 2);
      ctx.scale(1 - 0.01 * stage, 1 - 0.01 * stage);
      ctx.translate(-panelWidth / 2, -H / 2);
      this.paintWidePanel(this.exiting, now, panelWidth);
      ctx.restore();
      ctx.beginPath(); ctx.rect(panelWidth * (1 - stage), 0, panelWidth * stage, H); ctx.clip();
      ctx.translate(0.024 * panelWidth * (1 - stage), 0);
    } else {
      this.exiting = undefined;
    }
    this.paintWidePanel(view, now, panelWidth);
    ctx.restore();
  }

  private paintWidePanel(view: View, now: number, width: number) {
    const ctx = this.ctx;
    const x0 = 38, trackWidth = width - 2 * x0;
    if (view.panel === 'door') {
      // Reuse the same door vector/transition machinery; center crop is contained
      // inside the right column, with an extended banner on the extra-wide mesh.
      const k = H / (H - BODY);
      const diagramWidth = Math.min(width, W * k);
      fill(ctx, 0, 0, width, H, '#e5e7eb');
      fill(ctx, 0, 0, width, 41 * k, '#f8fafc');
      fill(ctx, 0, 41 * k, width, 2.5 * k, '#cbd5e1');
      const sk = Math.min(k, diagramWidth / W);
      ctx.save();
      ctx.translate((width - W * sk) / 2, (H - (H - BODY) * sk) / 2 - BODY * sk);
      ctx.scale(sk, sk);
      this.paintDoor(view, now);
      ctx.restore();
      return;
    }
    const input = view.snapshot;
    const stops = input.stops.slice(view.start, view.start + 8);
    if (!stops.length) return;
    const stopped = phaseAtStation(input.phase);
    const slide = this.reduced ? 1 : trainVisionEase((now - this.routeStart) / TRAIN_VISION_TIMING.routeMs);
    ctx.save();
    ctx.translate((1 - slide) * width * 0.042, 0);
    ctx.globalAlpha *= lerp(0.85, 1, slide);
    const barY = 212, barHeight = 111;
    const line = lineColor(input.lineColor);
    const col = (trackWidth - 25) / stops.length;
    const more = view.start + stops.length < input.stops.length;
    ctx.save();
    if (more) {
      ctx.beginPath(); ctx.moveTo(x0, barY);
      ctx.lineTo(x0 + trackWidth - 38, barY);
      ctx.lineTo(x0 + trackWidth, barY + barHeight / 2);
      ctx.lineTo(x0 + trackWidth - 38, barY + barHeight);
      ctx.lineTo(x0, barY + barHeight); ctx.closePath(); ctx.clip();
    }
    rounded(ctx, x0, barY, trackWidth, barHeight, 11, line);
    rounded(ctx, x0, barY, trackWidth, barHeight, 11,
      vGradient(ctx, barY, barHeight, [[0, 'rgba(255,255,255,.58)'], [.42, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.24)']]));
    ctx.restore();
    fill(ctx, x0, barY + barHeight, trackWidth, 64, '#fff');
    fill(ctx, x0, barY + barHeight + 62, trackWidth, 5, line);
    for (let j = 0; j < stops.length; j++) {
      const stop = stops[j]!;
      const i = view.start + j;
      const x = x0 + (j + 0.5) * col;
      const y = barY + barHeight / 2;
      const here = stopped && i === input.currentStopIndex;
      const passed = stopped ? i < input.currentStopIndex : i <= input.currentStopIndex;
      const box = Math.min(91, col - 15);
      rounded(ctx, x - box / 2, y - 38, box, 76, 10,
        passed ? '#d5d9e0' : stop.skipped && !here ? '#ffedd5' : '#fff');
      if (here) {
        const pulse = this.reduced ? 0 : trainVisionCycle(now - this.phaseStart, TRAIN_VISION_TIMING.approachMs);
        chevron(ctx, x, y, 41 * (1 + 0.14 * pulse), '#d9001b');
      } else if (!passed && stop.skipped) {
        this.text('通過', x, y, 31, box - 6, '#ea580c');
      } else if (!passed && Number.isFinite(stop.remainingSeconds)) {
        this.text(String(Math.max(1, Math.ceil(stop.remainingSeconds! / 60))), x, y, 55, box - 6);
      }
      this.text(codeLabel(stop, input.lineCode), x, barY + barHeight + 32, 42, col - 19, passed ? '#94a3b8' : DARK);
      ctx.save();
      if (stop.skipped) ctx.globalAlpha *= .45;
      this.text(stationLabel(stop, view.language, false), x, 438, 55, col - 22, passed ? '#6b7280' : DARK);
      ctx.restore();
    }
    const currentCol = input.currentStopIndex - view.start;
    if (!stopped && currentCol >= 0 && currentCol < stops.length) {
      const delta = this.reduced ? 0 : lerp(-9, 9, trainVisionCycle(now, TRAIN_VISION_TIMING.glideMs));
      chevron(ctx, x0 + (currentCol + 1) * col + delta, barY + barHeight / 2, 61, '#1d4ed8', true);
    }
    if (stops.some((s, i) => view.start + i > input.currentStopIndex && !s.skipped && Number.isFinite(s.remainingSeconds))) {
      this.text(view.language === 2 ? 'min' : '分', width - x0 - 10, barY + barHeight - 22, 31, 61, '#fff', 'right');
    }
    this.text(view.language === 2 ? 'Travel times may vary depending on operating conditions.' : '運転状況により、多少時間は異なります。',
      width - x0, H - 36, 27, trackWidth, '#475569', 'right');
    ctx.restore();
  }

  private paintHeader(input: LcdInput, header: Header, now: number) {
    const ctx = this.ctx;
    const color = lineColor(input.lineColor);
    fill(ctx, 0, 0, W, BODY, vGradient(ctx, 0, BODY, [[0, '#e5e8ee'], [0.42, '#fff'], [1, '#f1f3f7']]));
    fill(ctx, 0, BODY - 6.5, W, 6.5, color);
    if (input.carNumber !== undefined) {
      const en = header.language === 2;
      const x = en ? 926 : 865;
      rounded(ctx, x, 13, 50, 46, 8.5,
        vGradient(ctx, 13, 46, [[0, '#4b5563'], [0.52, '#111827'], [1, '#030712']]));
      this.text(String(input.carNumber), x + 25, 38, 35, 44, '#fff');
      this.text(en ? 'Car No.' : '号車', en ? 921 : 923, 48, 21, 66, DARK, en ? 'right' : 'left');
    }
    const phase = phaseLabel(input);
    const center = 107;
    ctx.save();
    if (!this.reduced) {
      if (input.phase === 'APPROACHING') {
        ctx.globalAlpha = 1 - 0.55 * trainVisionCycle(now - this.phaseStart, TRAIN_VISION_TIMING.approachMs);
      } else {
        const p = trainVisionEase((now - this.phaseStart) / 380);
        ctx.globalAlpha = p;
        ctx.translate(0, 9 * (1 - p));
      }
    }
    this.text(phase, 179, center, 36, 155, DARK, 'right');
    ctx.restore();
    if (header.stop?.code) {
      ctx.beginPath();
      ctx.arc(242, center, 41, 0, 2 * Math.PI);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 9;
      ctx.stroke();
      const full = codeLabel(header.stop, input.lineCode);
      const code = input.lineCode && full.startsWith(input.lineCode + '-') ? full.slice(input.lineCode.length + 1) : full;
      if (input.lineCode) {
        this.text(input.lineCode, 242, center - 14, 24, 59, '#0f172a');
        this.text(code, 242, center + 16, 29, 61, '#0f172a');
      } else {
        this.text(code, 242, center, 25, 62, '#0f172a');
      }
    }
    const transition = this.reduced ? 1 : trainVisionEase((now - this.headerStart) / TRAIN_VISION_TIMING.headerMs);
    if (this.ghost && transition < 1) {
      this.paintHeaderText(this.ghost, 0.72 * (1 - transition), -8.5 * transition, lerp(1, 0.62, transition), true);
      this.paintHeaderText(header, transition, 9.5 * (1 - transition), lerp(0.62, 1, transition), false);
    } else {
      this.ghost = undefined;
      this.paintHeaderText(header, 1, 0, 1, false);
    }
    if (input.simulatedClockSeconds !== undefined && Number.isFinite(input.simulatedClockSeconds)) {
      const total = ((Math.floor(input.simulatedClockSeconds / 60) % 1440) + 1440) % 1440;
      const hhmm = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
      ctx.font = `800 26.5px ${this.font}`;
      const left = Math.min(733, 33 + ctx.measureText(header.destination).width);
      rounded(ctx, left, 17, 73, 28, 6, 'rgba(203,213,225,.45)');
      this.text(hhmm, left + 36.5, 31, 21, 64, '#475569', 'center', 800);
    }
  }

  private paintHeaderText(h: Header, opacity: number, y: number, sy: number, fromTop: boolean) {
    const ctx = this.ctx;
    const len = Array.from(h.name).length;
    const size = len >= 15 ? 40 : len >= 10 ? 53 : len >= 6 ? 67 : 81;
    ctx.save();
    ctx.globalAlpha = opacity;
    const transform = (center: number, height: number) => {
      const origin = center + (fromTop ? -1 : 1) * height / 2;
      ctx.translate(0, origin + y);
      ctx.scale(1, sy);
      ctx.translate(0, -origin);
    };
    ctx.save();
    transform(31, 26.5);
    this.text(h.destination, 24, 31, 26.5, 690, DARK, 'left');
    ctx.restore();
    transform(105, size);
    this.text(h.name, h.stop?.code ? 305 : 195, 105, size, h.stop?.code ? 664 : 770, '#0f172a', 'left');
    ctx.restore();
  }

  private paintPanel(view: View, now: number) {
    if (view.panel === 'door') this.paintDoor(view, now);
    else this.paintRoute(view, now);
  }

  private paintRoute(view: View, now: number) {
    const ctx = this.ctx;
    const { snapshot: input, start, language } = view;
    const stops = input.stops.slice(start, start + 8);
    if (!stops.length) return;
    const color = lineColor(input.lineColor);
    const base = this.reduced ? 1 : trainVisionEase((now - this.routeStart) / TRAIN_VISION_TIMING.routeMs);
    ctx.save();
    ctx.translate((1 - base) * 42, 0);
    ctx.globalAlpha *= lerp(0.85, 1, base);
    const x0 = 20, barWidth = 960, barY = BODY + 119, barHeight = 54, inner = 925;
    const col = inner / stops.length;
    const more = start + stops.length < input.stops.length;
    const stopped = phaseAtStation(input.phase);
    ctx.save();
    if (more) {
      ctx.beginPath();
      ctx.moveTo(x0, barY);
      ctx.lineTo(x0 + barWidth - 26, barY);
      ctx.lineTo(x0 + barWidth, barY + barHeight / 2);
      ctx.lineTo(x0 + barWidth - 26, barY + barHeight);
      ctx.lineTo(x0, barY + barHeight);
      ctx.closePath();
      ctx.clip();
    }
    rounded(ctx, x0, barY, barWidth, barHeight, 5, color);
    rounded(ctx, x0, barY, barWidth, barHeight, 5,
      vGradient(ctx, barY, barHeight, [[0, 'rgba(255,255,255,.58)'], [0.42, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.24)']]));
    ctx.restore();
    fill(ctx, x0, barY + barHeight, barWidth, 26, '#fff');
    fill(ctx, x0, barY + barHeight + 25, barWidth, 3.5, color);

    stops.forEach((stop, offset) => {
      const i = start + offset;
      const x = x0 + (offset + 0.5) * col;
      const y = barY + barHeight / 2;
      const passed = stopped ? i < input.currentStopIndex : i <= input.currentStopIndex;
      const here = stopped && i === input.currentStopIndex;
      const minutes = typeof stop.remainingSeconds === 'number' && Number.isFinite(stop.remainingSeconds)
        ? String(Math.max(1, Math.ceil(stop.remainingSeconds / 60))) : '';
      rounded(ctx, x - 24.5, y - 20, 49, 40, 6.5, passed ? '#d5d9e0' : stop.skipped && !here ? '#ffedd5' : '#fff');
      if (here) {
        const pulse = this.reduced ? 0 : trainVisionCycle(now - this.phaseStart, TRAIN_VISION_TIMING.approachMs);
        chevron(ctx, x, y, 25 * (1 + 0.14 * pulse), '#d9001b');
      } else if (!passed && stop.skipped) {
        this.text('通過', x, y, 18, 44, '#ea580c');
      } else if (!passed) {
        this.text(minutes, x, y, 32, 42);
      }
      this.text(codeLabel(stop, input.lineCode), x, barY + barHeight + 12, 21.5, col - 8, passed ? '#94a3b8' : DARK);
      const name = stationLabel(stop, language, false);
      ctx.save();
      if (stop.skipped) ctx.globalAlpha *= 0.45;
      const nameTop = barY + barHeight + 38;
      if (language === 2 && stop.nameEn) {
        const size = name.length >= 17 ? 15 : name.length >= 13 ? 17 : name.length >= 9 ? 20 : 23;
        ctx.translate(x, nameTop);
        ctx.rotate(Math.PI / 2);
        this.text(name, 0, 0, size, H - nameTop - 33, passed ? '#6b7280' : DARK, 'left');
      } else {
        const chars = Array.from(name);
        const size = Math.min(chars.length >= 7 ? 15.5 : chars.length === 6 ? 20 : chars.length === 5 ? 24 : 30.5,
          (H - nameTop - 26) / Math.max(1, chars.length));
        chars.forEach((ch, j) => {
          if (ch === 'ー') {
            ctx.save(); ctx.translate(x, nameTop + size * (j + 0.5)); ctx.rotate(Math.PI / 2);
            this.text(ch, 0, 0, size, size, passed ? '#6b7280' : DARK);
            ctx.restore();
          } else {
            this.text(ch, x, nameTop + size * (j + 0.5), size, col - 8, passed ? '#6b7280' : DARK);
          }
        });
      }
      ctx.restore();
    });
    const currentCol = input.currentStopIndex - start;
    if (!stopped && currentCol >= 0 && currentCol < stops.length) {
      const motion = this.reduced ? 0 : lerp(-4.5, 4.5, trainVisionCycle(now, TRAIN_VISION_TIMING.glideMs));
      chevron(ctx, x0 + (currentCol + 1) * col + motion, barY + barHeight / 2, 35, '#1d4ed8', true);
    }
    if (stops.some((s, i) => start + i > input.currentStopIndex && !s.skipped && Number.isFinite(s.remainingSeconds))) {
      this.text(language === 2 ? 'min' : '分', x0 + barWidth - 14, barY + barHeight - 14, 21, 38, '#fff', 'right');
    }
    this.text(language === 2 ? 'Travel times may vary depending on operating conditions.' : '運転状況により、多少時間は異なります。',
      978, H - 15, 13, 930, '#111827', 'right');
    ctx.restore();
  }

  private paintDoor(view: View, now: number) {
    const ctx = this.ctx;
    const door = view.door;
    fill(ctx, 0, BODY, W, H - BODY, '#e5e7eb');
    fill(ctx, 0, BODY, W, 43, '#f8fafc');
    fill(ctx, 0, BODY + 41, W, 2.5, '#cbd5e1');
    const copy = door === 'same' ? 'こちら側のドアが開きます / Doors on this side will open.'
      : door === 'opposite' ? '反対側のドアが開きます / Doors on the opposite side will open.'
        : '開くドアの案内はありません / Door side unavailable.';
    this.text(copy, 500, BODY + 21, 25.5, 962, '#1e3a8a');
    if (door === 'unknown') return;
    const x = 280, y = BODY + 57, w = 440, h = H - y - 14;
    fill(ctx, x, y, w, h, '#64748b');
    fill(ctx, x + 4, y + 4, w - 8, h - 8, door === 'same' ? '#fff' : '#71717a');
    const leaf = vGradient(ctx, y, h, [[0, '#9ca3af'], [1, door === 'same' ? '#6b7280' : '#71717a']]);
    if (door === 'same') {
      const t = this.reduced ? 1 : cubicBezier((now - this.doorStart) / TRAIN_VISION_TIMING.doorMs, 0, 0, 0.58, 1);
      const leafWidth = lerp(216, 76, t);
      fill(ctx, x + 4, y + 4, leafWidth, h - 8, '#4b5563');
      fill(ctx, x + w - 4 - leafWidth, y + 4, leafWidth, h - 8, '#4b5563');
      fill(ctx, x + 6, y + 6, leafWidth - 4, h - 12, leaf);
      fill(ctx, x + w - 2 - leafWidth, y + 6, leafWidth - 4, h - 12, leaf);
      triangle(ctx, x - 61, y + h / 2, 53, Math.PI, '#ea580c');
      triangle(ctx, x + w + 61, y + h / 2, 53, 0, '#ea580c');
      this.text('足元にご注意ください', 500, y + h / 2 - 36, 23.5, 258, '#b91c1c', 'center', 900);
      this.text('WATCH YOUR STEP', 500, y + h / 2 - 4, 21, 258, '#b91c1c');
      triangle(ctx, 500, y + h / 2 + 40, 42, -Math.PI / 2, '#93c5fd');
    } else {
      const half = w / 2 - 4;
      fill(ctx, x + 4, y + 4, half, h - 8, leaf);
      fill(ctx, x + half + 4, y + 4, half, h - 8, leaf);
      fill(ctx, x + w / 2 - 2.5, y + 4, 5, h - 8, '#27272a');
      for (const center of [x + w / 4, x + w * 3 / 4]) {
        const ww = half * 0.58, wh = h * 0.62;
        rounded(ctx, center - ww / 2, y + (h - wh) / 2, ww, wh, 14, '#3f3f46');
        rounded(ctx, center - ww / 2 + 3.5, y + (h - wh) / 2 + 3.5, ww - 7, wh - 7, 10.5, '#f1f5f9');
      }
      ctx.beginPath();
      ctx.arc(500, y + h / 2, 75, 0, 2 * Math.PI);
      ctx.fillStyle = 'rgba(185,28,28,.28)';
      ctx.fill();
      rounded(ctx, 451.25, y + h / 2 - 13, 97.5, 26, 3, 'rgba(255,255,255,.5)');
    }
  }
}
