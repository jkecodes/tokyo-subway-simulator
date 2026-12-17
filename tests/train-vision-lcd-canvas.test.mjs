import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MainTrainVisionCanvas, trainVisionDoorRelation, trainVisionHeaderStop,
  trainVisionLanguageAt, trainVisionWindowStart, trainVisionEase, TRAIN_VISION_TIMING,
} from '../src/lcd/mainTrainVisionCanvas.ts';

const stops = Array.from({ length: 13 }, (_, i) => ({
  id: `G${i}`, code: `G${i}`, nameJa: ['渋谷', '表参道', '外苑前'][i % 3],
  nameKana: ['しぶや', 'おもてさんどう', 'がいえんまえ'][i % 3],
  nameEn: ['Shibuya', 'Omote-sando', 'Gaiemmae'][i % 3], remainingSeconds: i * 60,
}));
stops[1].skipped = true;
const input = {
  stops, currentStopIndex: 0, nextStopIndex: 1, phase: 'RUNNING', languageIndex: 0,
  activeDoorSide: null, lineCode: 'G', lineColor: '#f39700', displaySide: 'left',
};
function fakeCanvas() {
  const ops = [];
  const states = [];
  const log = (op, ...args) => ops.push([op, ...args]);
  const ctx = {
    globalAlpha: 1,
    save() { states.push({ globalAlpha: this.globalAlpha }); },
    restore() { Object.assign(this, states.pop()); },
    setTransform() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
    fill() {}, stroke() {}, clip() {}, rect() {}, arc() {}, rotate() {},
    translate(...a) { log('translate', ...a); },
    scale(...a) { log('scale', ...a); },
    fillRect(...a) { log('fillRect', ...a); },
    roundRect(...a) { log('roundRect', ...a); },
    fillText(s, x, y) { log('text', s, x, y, this.globalAlpha); },
    measureText(s) { return { width: s.length * 8 }; },
    createLinearGradient() { return { addColorStop() {} }; },
  };
  const canvas = { width: 1000, height: 563, getContext: () => ctx };
  const texts = () => ops.filter(([op]) => op === 'text').map(([, t]) => t);
  return { canvas, ops, texts };
}

test('names current station while stopped or passing, and next non-skipped stop while running', () => {
  assert.equal(trainVisionHeaderStop(input).id, 'G2');
  assert.equal(trainVisionHeaderStop({ ...input, phase: 'APPROACHING' }).id, 'G2');
  for (const phase of ['BOARDING', 'STOPPED', 'PASSING', 'DOORS_CLOSING', 'TERMINUS']) {
    assert.equal(trainVisionHeaderStop({ ...input, phase }).id, 'G0');
  }
  assert.equal(trainVisionHeaderStop({ ...input, stops: [] }), undefined);
});

test('uses an eight-stop sliding window, clamped at the end', () => {
  assert.equal(trainVisionWindowStart(input), 0);
  assert.equal(trainVisionWindowStart({ ...input, currentStopIndex: 3 }), 2);
  assert.equal(trainVisionWindowStart({ ...input, currentStopIndex: 3, phase: 'STOPPED' }), 3);
  assert.equal(trainVisionWindowStart({ ...input, currentStopIndex: 12 }), 5);
});

test('language and transition utilities are deterministic at reference boundaries', () => {
  assert.deepEqual([0, 3499, 3500, 7000, 10500, 14000].map((t) => trainVisionLanguageAt(t)),
    [0, 0, 1, 2, 3, 0]);
  assert.equal(trainVisionLanguageAt(3500, 3), 0);
  assert.equal(trainVisionLanguageAt(Infinity, 2), 2);
  assert.equal(TRAIN_VISION_TIMING.headerMs, 420);
  assert.equal(TRAIN_VISION_TIMING.panelMs, 440);
  assert.equal(TRAIN_VISION_TIMING.routeMs, 380);
  assert.equal(TRAIN_VISION_TIMING.doorMs, 1200);
  assert.equal(trainVisionEase(-1), 0);
  assert.equal(trainVisionEase(2), 1);
  assert.ok(trainVisionEase(0.5) > 0.9);
});

test('door state is relative to the viewing screen, never guessed', () => {
  assert.equal(trainVisionDoorRelation(input), 'unknown');
  assert.equal(trainVisionDoorRelation({ ...input, activeDoorSide: 'left' }), 'same');
  assert.equal(trainVisionDoorRelation({ ...input, activeDoorSide: 'right' }), 'opposite');
  assert.equal(trainVisionDoorRelation({ ...input, activeDoorSide: 'right', displaySide: undefined }), 'unknown');
  assert.equal(trainVisionDoorRelation({ ...input, activeDoorSide: 'both', displaySide: 'right' }), 'same');
});

test('renders route and skipped styling, then both layers during the header ghost', () => {
  const { canvas, ops, texts } = fakeCanvas();
  const r = new MainTrainVisionCanvas(canvas, { requireFont: false, reduceMotion: false });
  assert.equal(r.draw(input, 0), true);
  assert.ok(texts().includes('通過'));
  assert.ok(texts().includes('外苑前'));
  ops.length = 0;
  const english = { ...input, languageIndex: 2 };
  r.draw(english, 3500);
  ops.length = 0;
  r.draw(english, 3550);
  assert.ok(texts().includes('外苑前'));
  assert.ok(texts().includes('Gaiemmae'));
  assert.ok(ops.filter(([op, x, y]) => op === 'scale' && x === 1 && y > 0.62 && y < 1).length >= 2);
  ops.length = 0;
  r.draw(english, 3920);
  assert.ok(!texts().includes('外苑前'));
});

test('door guide presents same, opposite and unknown variants, while approach has no door arrows', () => {
  const { canvas, ops, texts } = fakeCanvas();
  const r = new MainTrainVisionCanvas(canvas, { requireFont: false, reduceMotion: true });
  const stopped = { ...input, phase: 'STOPPED' };
  r.draw({ ...input, phase: 'APPROACHING', activeDoorSide: 'left' }, 0);
  assert.ok(texts().includes('まもなく'));
  assert.ok(!texts().includes('WATCH YOUR STEP'));
  ops.length = 0;
  r.draw({ ...stopped, activeDoorSide: 'left' }, 1000);
  assert.ok(texts().some((s) => s.includes('this side will open.')));
  assert.ok(texts().includes('WATCH YOUR STEP'));
  ops.length = 0;
  r.draw({ ...stopped, activeDoorSide: 'right' }, 2000);
  assert.ok(texts().some((s) => s.includes('opposite side will open.')));
  assert.ok(!texts().includes('WATCH YOUR STEP'));
  ops.length = 0;
  r.draw(stopped, 3000);
  assert.ok(texts().some((s) => s.includes('Door side unavailable.')));
  assert.ok(!texts().some((s) => s.includes('will open.')));
});

test('font guard presents a blank frame rather than tofu', async () => {
  const { canvas, ops, texts } = fakeCanvas();
  const r = new MainTrainVisionCanvas(canvas);
  assert.equal(await r.prepareFont(input), false);
  assert.equal(r.draw(input, 0), false);
  assert.deepEqual(texts(), []);
  assert.ok(ops.some(([op]) => op === 'fillRect'));
  canvas.ownerDocument = { fonts: { load: async () => [{ unicodeRange: 'U+0-10FFFF' }], check: () => true } };
  assert.equal(await r.prepareFont(input), true);
  assert.equal(r.draw(input, 1), true);
  const missing = { ...input, stops: [...input.stops, { id: 'new', nameJa: '麤' }] };
  canvas.ownerDocument.fonts.load = async () => [{ unicodeRange: 'U+0-FF' }];
  assert.equal(await r.prepareFont(missing), false);
  assert.equal(r.draw(missing, 2), false);
});

test('wide physical screen reflows without anisotropic scaling', () => {
  const { canvas, ops } = fakeCanvas();
  canvas.width = 1020;
  canvas.height = 168;
  const r = new MainTrainVisionCanvas(canvas, { requireFont: false, reduceMotion: true });
  assert.equal(r.draw(input, 0), true);
  const layer = ops.find(([op, text]) => op === 'text' && text === '外苑前');
  assert.ok(layer);
  assert.ok(ops.some(([op, x, y, w]) => op === 'roundRect' && x === 38 && y === 212 && w > 2000));
  assert.ok(ops.filter(([op]) => op === 'scale').every(([, x, y]) => x === y));
});
