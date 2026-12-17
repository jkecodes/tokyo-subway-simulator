import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Mesh,
  MeshStandardMaterial, SRGBColorSpace,
} from 'three';
import { updateTrainVisionTexture, disposeTrainVisionTexture } from '../src/lcd/trainVisionTexture.ts';

const travel = [2 / 1152, 1 - 342 / 512, 1022 / 1152, 1 - 510 / 512];
const carLabel = [.22, .68, .26, .60];

function makeMonitorMesh(atlas) {
  const geometry = new BufferGeometry();
  const xyz = [], uv = [], index = [];
  function quad(x, z, [u0, v1, u1, v0]) {
    const i = xyz.length / 3;
    xyz.push(x, 1, z, x, 1, z + 1, x, .8, z + 1, x, .8, z);
    uv.push(u0, v1, u1, v1, u1, v0, u0, v0);
    index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  quad(-1, 0, travel);
  quad(1, 0, travel);
  quad(-1, 2, carLabel);
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ map: atlas }));
  mesh.name = 'saloon / screen';
  return mesh;
}

test('matches exact door quads, reverses trailing view and shares only per-side textures', () => {
  const atlas = new CanvasTexture({ width: 1152, height: 512 });
  const [normal, reversed] = [new Group(), new Group()];
  reversed.rotation.y = 1.2; // rail yaw must not affect side.
  const [base, baseReversed] = [new Group(), new Group()];
  baseReversed.rotation.y = Math.PI;
  normal.add(base);
  reversed.add(baseReversed);
  const mesh = makeMonitorMesh(atlas);
  const rear = makeMonitorMesh(atlas);
  base.add(mesh);
  baseReversed.add(rear);

  const train = { cars: [normal, reversed] };
  const canvasDocument = { createElement: () => ({}) };
  const sides = [];
  let allowPaint = false;
  const options = {
    document: canvasDocument,
    createPainter(side, canvas) {
      assert.equal(canvas.width, 1020);
      assert.equal(canvas.height, 168);
      sides.push(side);
      return () => allowPaint;
    },
  };

  const sourceVersion = atlas.version;
  const originalGeometry = mesh.geometry;
  assert.equal(updateTrainVisionTexture(train, {}, { ...options, nowMs: 0 }), false);
  assert.deepEqual(sides, ['left', 'right']);
  const [left, right] = mesh.children;
  const [rearLeft, rearRight] = rear.children;
  assert.equal(left.visible, false, 'upstream monitor remains until first valid glyph frame');
  assert.equal(left.geometry.getAttribute('position').count, 4, 'unrelated car label does not receive overlay');
  assert.equal(left.geometry.attributes.position.getX(0), -1);
  assert.equal(right.geometry.attributes.position.getX(0), 1);
  assert.equal(rearLeft.geometry.attributes.position.getX(0), 1, 'reversed model local +X faces the train-left platform');
  assert.equal(rearRight.geometry.attributes.position.getX(0), -1);
  assert.equal(left.material.map, rearLeft.material.map);
  assert.equal(right.material.map, rearRight.material.map);
  assert.notEqual(left.material.map, right.material.map);
  assert.equal(left.material.map.colorSpace, SRGBColorSpace);
  assert.equal(mesh.geometry, originalGeometry);
  assert.equal(mesh.material.map, atlas);

  const leftMap = left.material.map;
  const leftVersion = leftMap.version;
  assert.equal(updateTrainVisionTexture(train, {}, { ...options, nowMs: 16 }), false);
  assert.equal(leftMap.version, leftVersion);
  allowPaint = true;
  assert.equal(updateTrainVisionTexture(train, {}, { ...options, nowMs: 33 }), true);
  assert.equal(leftMap.version, leftVersion + 1);
  assert.equal(left.visible, true);
  assert.equal(atlas.version, sourceVersion, 'original atlas untouched');

  const alternate = makeMonitorMesh(atlas);
  base.remove(mesh);
  base.add(alternate);
  updateTrainVisionTexture(train, {}, { ...options, nowMs: 66 });
  assert.equal(alternate.children[0].material.map, leftMap, 'interior swaps reuse textures');
  assert.equal(sides.length, 2);

  let disposed = 0;
  leftMap.addEventListener('dispose', () => disposed++);
  atlas.dispose();
  assert.equal(disposed, 1);
  assert.equal(mesh.children.length, 0);
  assert.equal(rear.children.length, 0);
  assert.equal(alternate.children.length, 0);
  disposeTrainVisionTexture(train);
  assert.equal(disposed, 1);
});
