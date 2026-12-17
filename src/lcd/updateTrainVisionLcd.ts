import type { LcdSide } from './lcdTypes.ts';
import {
  DualPanelCanvas, dualAnimation, simulationToDualPanel, SLIDE_SECONDS, type DualPanelInput, type DualSimulationSnapshot,
} from './dualPanel.ts';
import { updateTrainVisionTexture, type LcdTrain } from './trainVisionTexture.ts';

/**
 * Integration hook for the player train after its existing update.
 * No change to the sim tick or the shared printing atlas. `carNumber` is the car the player is in
 * (1-based), shown in the Car No. box.
 */
export function updateTrainVisionLcd(train: LcdTrain, sim: DualSimulationSnapshot, carNumber?: number): boolean {
  const snapshot = simulationToDualPanel(sim, carNumber === undefined ? {} : { carNumber });
  if (!snapshot.stations.length) return false;
  return updateTrainVisionTexture(train, snapshot, { createPainter });
}

/** Clock for the animation; replaceable so tests are deterministic. */
let clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
export function setLcdClock(fn: () => number) { clock = fn; }

function createPainter(displaySide: LcdSide, canvas: HTMLCanvasElement) {
  const lcd = new DualPanelCanvas(canvas);
  let fontKey = '';
  let fontReady = false;
  let lastKey = '';
  const origin = clock();
  // The header slides from what it showed before to what it shows now.
  let shown = { focus: -1, phase: 'RUNNING' as DualPanelInput['phase'] };
  let previous: { focus: number; phase: DualPanelInput['phase'] } | undefined;
  let changedAt = -Infinity;
  return (state: DualPanelInput) => {
    const nextFontKey = JSON.stringify([state.lineCode, state.stations.map(s => [s.nameJa, s.nameEn, s.code])]);
    if (nextFontKey !== fontKey) {
      fontKey = nextFontKey;
      fontReady = false;
      shown = { focus: -1, phase: state.phase };
      previous = undefined;
      void lcd.prepareFont(state).then(ok => {
        if (fontKey === nextFontKey) {
          fontReady = ok;
          if (ok) lastKey = '';
        }
      });
    }
    // Until the Japanese subsets have loaded, leave the original monitor visible.
    if (!fontReady) return false;
    const now = clock();
    const word = (p: DualPanelInput['phase']) => (p === 'PASSING' || p === 'APPROACHING' ? p : ['STOPPED', 'BOARDING', 'DOORS_CLOSING', 'TERMINUS'].includes(p) ? 'AT' : 'NEXT');
    if (shown.focus !== state.focus || word(shown.phase) !== word(state.phase)) {
      if (shown.focus >= 0) { previous = shown; changedAt = now; }
      shown = { focus: state.focus, phase: state.phase };
    }
    const anim = dualAnimation(now - origin, now - changedAt, now - changedAt < SLIDE_SECONDS ? previous : undefined);
    const key = JSON.stringify([
      nextFontKey, state.lineColor, state.focus, state.passedBefore, state.phase, state.doorSide,
      state.carNumber, state.stations.map(s => [s.minutes ?? null, s.called]),
      anim.langStep, anim.langFade, anim.slide,
      // Only the flags that change what is drawn may force a redraw.
      state.phase === 'APPROACHING' ? anim.blink : null,
      state.doorSide && state.doorSide !== 'both' && state.doorSide !== displaySide ? anim.notice : null,
    ]);
    if (key === lastKey) return false;
    lastKey = key;
    return lcd.draw({ ...state, displaySide }, anim);
  };
}
