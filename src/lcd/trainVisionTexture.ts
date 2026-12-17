import {
  BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute,
  LinearFilter, Mesh, MeshBasicMaterial, Object3D, SRGBColorSpace, Vector3,
} from 'three';
import type { LcdSide } from './lcdTypes.ts';
import { DUAL_PANEL_HEIGHT, DUAL_PANEL_WIDTH } from './dualPanel.ts';

export type LcdTrain = { readonly cars: readonly Object3D[] };
export type LcdPainter<State> = (state: State, nowMs: number) => boolean;
export interface LcdTextureOptions<State> {
  createPainter(side: LcdSide, canvas: HTMLCanvasElement): LcdPainter<State>;
  /** Monotonic animation time in ms. Defaults to performance.now(). */
  nowMs?: number;
  /** Used for tests or another document in the same origin. */
  document?: Document;
}

const WIDTH = DUAL_PANEL_WIDTH;
const HEIGHT = DUAL_PANEL_HEIGHT;
// Public upstream 2de9b31: printing.ts D.travel = [0, 340, 1024, 172];
// the rect builder insets it by two pixels and CoachMesh.card flips atlas Y.
const U0 = 2 / 1152;
const U1 = 1022 / 1152;
const V0 = 1 - 510 / 512;
const V1 = 1 - 342 / 512;
const EPSILON = 1e-5;
const SIDES = ['left', 'right'] as const;
type MonitorQuad = { points: readonly Vector3[]; uv: readonly number[] };
type Display = {
  texture: CanvasTexture;
  material: MeshBasicMaterial;
  draw(state: unknown, nowMs: number): boolean;
  painted: boolean;
  meshes: Mesh[];
};
type Binding = {
  known: WeakSet<Object3D>;
  sources: Set<CanvasTexture>;
  displays: Record<LcdSide, Display>;
  dispose(): void;
};

const bindings = new WeakMap<LcdTrain, Binding>();

function atlasOf(mesh: Object3D): CanvasTexture | null {
  if (!(mesh instanceof Mesh) || !mesh.name.endsWith(' / screen') || Array.isArray(mesh.material)) return null;
  const material = mesh.material;
  const map = ('map' in material ? material.map : null) as CanvasTexture | null;
  if (!map?.isCanvasTexture || map.image?.width !== 1152 || map.image?.height !== 512) return null;
  return map;
}

function travelQuads(geometry: BufferGeometry): MonitorQuad[] {
  const uv = geometry.getAttribute('uv');
  const p = geometry.getAttribute('position');
  const index = geometry.getIndex();
  if (!uv || !p || !index) return [];
  const quads: MonitorQuad[] = [];
  for (let i = 0; i + 5 < index.count; i += 6) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2), d = index.getX(i + 5);
    if (a !== index.getX(i + 3) || c !== index.getX(i + 4) || new Set([a, b, c, d]).size !== 4) continue;
    const ordered = [a, b, c, d] as const;
    // Match only the over-door printing rectangle, including UV ordering.
    const expected = [[U0, V1], [U1, V1], [U1, V0], [U0, V0]];
    if (!ordered.every((n, j) => Math.abs(uv.getX(n) - expected[j][0]) <= EPSILON
      && Math.abs(uv.getY(n) - expected[j][1]) <= EPSILON)) continue;
    const points = ordered.map(n => new Vector3().fromBufferAttribute(p, n));
    if (Math.abs(points[0].x) < .01 || !points.every(point => Math.abs(point.x - points[0].x) <= EPSILON &&
        Number.isFinite(point.y) && Number.isFinite(point.z))) continue;
    quads.push({ points, uv: [0, 1, 1, 1, 1, 0, 0, 0] });
  }
  return quads;
}

function bindCarDisplays(car: Object3D, src: Object3D, displays: Binding['displays']) {
  if (!(src instanceof Mesh)) return;
  const buffers: Record<LcdSide, { p: number[]; uv: number[]; idx: number[] }> = {
    left: { p: [], uv: [], idx: [] }, right: { p: [], uv: [], idx: [] },
  };
  for (const { points, uv } of travelQuads(src.geometry)) {
    // The rear car's *model* rotates PI inside the rail-level car anchor.
    // Convert through that hierarchy rather than assigning sides from mesh-local x.
    const relative = car.worldToLocal(src.localToWorld(points[0].clone()));
    if (!Number.isFinite(relative.x) || Math.abs(relative.x) < .01) continue;
    const buf = buffers[relative.x < 0 ? 'left' : 'right'];
    const i = buf.p.length / 3;
    for (const point of points) buf.p.push(point.x, point.y, point.z);
    buf.uv.push(...uv);
    buf.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  for (const side of SIDES) {
    const { p, uv, idx } = buffers[side];
    if (!idx.length) continue;
    const overlay = new BufferGeometry();
    overlay.setAttribute('position', new Float32BufferAttribute(p, 3));
    overlay.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    overlay.setIndex(idx);
    const display = displays[side];
    const part = new Mesh(overlay, display.material);
    part.name = 'Train Vision LCD / ' + side;
    part.visible = display.painted;
    // Exactly coincident with the travel quad, polygonOffset avoids displacing nearby trim.
    part.renderOrder = src.renderOrder + 1;
    src.add(part);
    display.meshes.push(part);
  }
}

function createBinding<State>(train: LcdTrain, doc: Document, createPainter: LcdTextureOptions<State>['createPainter']): Binding {
  function display(side: LcdSide): Display {
    const canvas = doc.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const draw = createPainter(side, canvas);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.generateMipmaps = false;
    const material = new MeshBasicMaterial({
      map: texture, side: DoubleSide, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    });
    return { draw: (state, nowMs) => draw(state as State, nowMs), texture, material, painted: false, meshes: [] };
  }
  const displays = { left: display('left'), right: display('right') };
  const sources = new Set<CanvasTexture>();
  const known = new WeakSet<Object3D>();
  function dispose() {
    for (const source of sources) source.removeEventListener('dispose', dispose);
    sources.clear();
    for (const { material, texture, meshes } of Object.values(displays)) {
      for (const part of meshes) {
        part.removeFromParent();
        part.geometry.dispose();
      }
      meshes.length = 0;
      material.dispose();
      texture.dispose();
    }
    bindings.delete(train);
  }
  return { known, sources, displays, dispose };
}

/** Paint only verified travel quads, never modify or upload the simulator's shared atlas. */
export function updateTrainVisionTexture<State>(
  train: LcdTrain, state: State, options: LcdTextureOptions<State>,
): boolean {
  const doc = options.document ?? globalThis.document;
  const now = options.nowMs ?? globalThis.performance.now();
  if (!doc || !Number.isFinite(now)) return false;
  let binding = bindings.get(train);
  // setInteriorCar swaps base/detailed models; detect each mesh exactly once per train.
  for (const car of train.cars) {
    const candidates: [Object3D, CanvasTexture][] = [];
    car.traverse(obj => {
      if (binding?.known.has(obj)) return;
      const original = atlasOf(obj);
      if (original) candidates.push([obj, original]);
    });
    for (const [source, original] of candidates) {
      binding ??= createBinding(train, doc, options.createPainter);
      bindings.set(train, binding);
      if (!binding.sources.has(original)) {
        binding.sources.add(original);
        original.addEventListener('dispose', binding.dispose);
      }
      binding.known.add(source);
      bindCarDisplays(car, source, binding.displays);
    }
  }
  if (!binding) return false;
  let painted = false;
  for (const { draw, texture, meshes } of Object.values(binding.displays)) {
    if (meshes.length === 0 || !draw(state, now)) continue;
    painted = true;
    texture.needsUpdate = true;
    for (const mesh of meshes) mesh.visible = true;
  }
  if (painted) {
    for (const display of Object.values(binding.displays)) {
      display.painted = display.meshes.some(mesh => mesh.visible);
    }
  }
  return painted;
}

export function disposeTrainVisionTexture(train: LcdTrain) {
  bindings.get(train)?.dispose();
}
