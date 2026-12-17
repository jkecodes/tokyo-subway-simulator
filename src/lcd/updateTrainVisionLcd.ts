import type { LcdSide } from './lcdTypes.ts';
import {
  DualPanelCanvas, simulationToDualPanel, type DualPanelInput, type DualSimulationSnapshot,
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

function createPainter(displaySide: LcdSide, canvas: HTMLCanvasElement) {
  const lcd = new DualPanelCanvas(canvas);
  let fontKey = '';
  let fontReady = false;
  let lastKey = '';
  return (state: DualPanelInput) => {
    const nextFontKey = JSON.stringify([state.lineCode, state.stations.map(s => [s.nameJa, s.nameEn, s.code])]);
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
    // Until the Japanese subsets have loaded, leave the original monitor visible.
    if (!fontReady) return false;
    const key = JSON.stringify([
      nextFontKey, state.lineColor, state.focus, state.passedBefore, state.phase, state.doorSide,
      state.carNumber, state.stations.map(s => [s.minutes ?? null, s.called]),
    ]);
    if (key === lastKey) return false;
    lastKey = key;
    return lcd.draw({ ...state, displaySide });
  };
}
