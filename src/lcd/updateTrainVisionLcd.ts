import type { LcdInput, LcdSide } from './lcdTypes';
import { MainTrainVisionCanvas, TRAIN_VISION_TIMING } from './mainTrainVisionCanvas';
import { simulationToLcd, type LcdSimulationSnapshot } from './simulationAdapter';
import { updateTrainVisionTexture, type LcdTrain } from './trainVisionTexture';

const ACTIVE_FRAME_MS = 1000 / 30;
const started = new WeakMap<LcdTrain, number>();

/**
 * Integration hook for the player train after its existing update.
 * No change to the sim tick, train shell geometry, or upstream printing atlas.
 */
export function updateTrainVisionLcd(train: LcdTrain, sim: LcdSimulationSnapshot): boolean {
  const now = performance.now();
  const start = started.get(train) ?? now;
  started.set(train, start);
  const snapshot = simulationToLcd(sim, { languageElapsedSeconds: (now - start) / 1000 });
  if (!snapshot.stops.length) return false;
  return updateTrainVisionTexture(train, snapshot, { createPainter, nowMs: now });
}

function createPainter(displaySide: LcdSide, canvas: HTMLCanvasElement) {
  const lcd = new MainTrainVisionCanvas(canvas, { fontFamily: 'Noto Sans JP Variable' });
  const reduced = canvas.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  let fontKey = '';
  let fontReady = false;
  let lastFrame = -Infinity;
  let animateUntil = -Infinity;
  let lastKey = '';
  return (state: LcdInput, now: number) => {
    if (now < lastFrame) {
      lastKey = '';
      lastFrame = -Infinity;
      lcd.reset();
    }
    const nextFontKey = JSON.stringify([state.lineCode, state.stops.map(
      ({ nameJa, nameEn, nameKana, nameZh, code }) => [nameJa, nameEn, nameKana, nameZh, code])]);
    if (nextFontKey !== fontKey) {
      fontKey = nextFontKey;
      fontReady = false;
      void lcd.prepareFont(state).then(ok => {
        if (fontKey === nextFontKey) {
          fontReady = ok;
          if (ok) lastKey = '';
        }
      });
    }
    // Until all Japanese subsets loaded, leave the original monitor visible.
    if (!fontReady) return false;
    const key = JSON.stringify([
      nextFontKey, state.lineColor, state.currentStopIndex, state.nextStopIndex,
      state.phase, state.activeDoorSide, state.languageIndex, state.carNumber,
      state.stops.map(s => [s.id, s.skipped, s.remainingSeconds]),
    ]);
    const movingMarker = state.phase === 'RUNNING' || state.phase === 'APPROACHING' || state.phase === 'PASSING';
    if (key !== lastKey) {
      lastKey = key;
      animateUntil = reduced ? -Infinity : now + TRAIN_VISION_TIMING.doorMs + ACTIVE_FRAME_MS;
    } else if (now - lastFrame < ACTIVE_FRAME_MS || (now > animateUntil && (reduced || !movingMarker))) {
      return false;
    }
    // MainTrainVisionCanvas contains its 16:9 artwork in the 6:1 panel rather
    // than stretching text and the station-code circle.
    if (!lcd.draw({ ...state, displaySide }, now)) return false;
    lastFrame = now;
    return true;
  };
}
