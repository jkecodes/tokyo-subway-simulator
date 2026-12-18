import { jrCodes, tokyuCodes } from '../identity.ts';
import { baseCode } from '../through.ts';
import type { LcdPhase } from './lcdTypes.ts';

export type Family = 'baseline' | 'm2000' | 'tokyu' | 'e235' | 'e233' | 'e231' | 'e131';
export type Page = 'strip' | 'near' | 'full' | 'platform' | 'door' | 'transfer' | 'notice';
export type Slot = { left: Page; right: Page; en: boolean };
const pair = (p: Page, en: boolean): Slot => ({ left: p, right: p, en });
export function displayFamily(line: string, series = ''): Family {
  const code = baseCode(line);
  if (code === 'M') return 'm2000';
  if (tokyuCodes.includes(code)) return 'tokyu';
  if (jrCodes.includes(code)) {
    const model = /^(E235|E233|E231|E131)(?:-|$)/i.exec(series)?.[1]?.toLowerCase();
    if (model) return model as Family;
  }
  return 'baseline';
}

export function pageGroup(phase: LcdPhase): string {
  if (phase === 'STOPPED' || phase === 'BOARDING' || phase === 'DOORS_CLOSING') return 'dwell';
  return phase;
}

/** Phase-local and continuous clocks are separate. All values are seconds; neither clock depends on an FPS. */
export function chooseSlot(f: Family, phase: LcdPhase, phaseTime: number, elapsed: number, transfers: boolean): Slot {
  const t = Math.max(0, phaseTime), stamp = Math.max(0, elapsed);
  const dwell = pageGroup(phase) === 'dwell' || phase === 'TERMINUS', arrive = phase === 'APPROACHING';
  if (f === 'baseline') return pair('strip', false);
  if (f === 'm2000') {
    if (arrive) return {left: 'platform', right: 'door', en: false};
    const i = Math.floor(t / 7) % (!dwell && transfers ? 3 : 2);
    return pair(i === 2 ? 'transfer' : 'strip', i === 1);
  }
  if (f === 'tokyu') {
    if (arrive) return pair(t < 10.15 ? 'platform' : 'door', false);
    if (phase === 'TERMINUS') return pair('notice', false);
    if (dwell) {
      if (t < 4) return pair('door', false);
      const turn = Math.floor((t - 4) / 10.15);
      if (transfers && turn < 4) return pair('platform', false);
      return pair('near', turn % 2 === 1);
    }
    const turns: readonly Page[] = transfers ? ['near','near','transfer','full','full','notice'] : ['near','near','full','full','notice'];
    const i = Math.floor(t / 10.15) % turns.length;
    return pair(turns[i], i === 1 || (i > 0 && turns[i] === 'full' && turns[i-1] === 'full'));
  }
  const en = Math.floor(stamp / 5.5) % 2 === 1;
  let page: Page = 'near';
  if (f === 'e235') {
    const i = Math.floor(stamp / 11);
    page = arrive ? 'door' : dwell ? (transfers && i % 2 ? 'transfer' : 'platform')
      : (['near','full','door','notice'] as const)[i % 4];
  } else if (f === 'e233') {
    if (dwell) page = stamp % 20 < 6 ? 'door' : stamp % 20 < 13 ? 'platform' : transfers ? 'transfer' : 'near';
    else if (arrive) page = stamp % 16 < 6 ? 'door' : 'platform';
    else { const k = stamp % 19; page = k < 7 ? 'near' : k < 13 ? (transfers ? 'transfer' : 'near') : k < 17 ? 'platform' : 'near'; }
  } else if (f === 'e231') {
    page = dwell ? (t < 6 ? 'door' : transfers && Math.floor((t-6)/6) % 2 ? 'transfer' : 'near') :
      arrive ? (t % 12 < 7 ? 'platform' : 'door') : stamp % 18 < 7 ? 'near' : stamp % 18 < 13 ? 'full' : 'notice';
  } else if (f === 'e131') {
    page = dwell ? (t < 6 ? 'door' : 'near') : arrive ? (transfers && t % 12 < 6 ? 'transfer' : 'door') :
      stamp % 19 < 8 ? 'near' : stamp % 19 < 14 ? 'full' : transfers ? 'transfer' : 'near';
  }
  return pair(page, en);
}
