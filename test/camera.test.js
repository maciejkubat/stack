// US-5.3: the shared camera's framing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAMERA, PHYSICS, WORLD_VIEW } from '../src/config.js';
import {
  approach,
  boundingBox,
  clampView,
  followView,
  frameView,
  keepInView,
  maxLevelTiles,
  zoomRange,
} from '../src/render/camera.js';

const VIEWPORT = { w: 960, h: 484 };
const ONE_SCREEN = { w: 960, h: 512 }; // the size of every level so far
const BIG = { w: 1920, h: 960 }; // the largest allowed (60 × 30 tiles)
const sq = (x, y) => ({ x, y, w: 32, h: 32 });
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

/** What the screen shows of the level for a view. */
const seen = (v, viewport = VIEWPORT) => {
  const w = viewport.w / v.zoom;
  const h = viewport.h / v.zoom;
  return { x0: v.x - w / 2, y0: v.y - h / 2, x1: v.x + w / 2, y1: v.y + h / 2 };
};
const contains = (s, r) => r.x >= s.x0 - 1e-9 && r.y >= s.y0 - 1e-9 && r.x + r.w <= s.x1 + 1e-9 && r.y + r.h <= s.y1 + 1e-9;
const insideLevel = (s, level) => s.x0 >= -1e-9 && s.y0 >= -1e-9 && s.x1 <= level.w + 1e-9 && s.y1 <= level.h + 1e-9;

test('the world view is the screen between the bars', () => {
  assert.deepEqual({ ...WORLD_VIEW }, VIEWPORT);
});

test('T-5.3.1: the bounding box spans both squares, in either order, and accepts Phaser rectangles', () => {
  assert.deepEqual(boundingBox([sq(100, 400), sq(600, 200)]), { x: 100, y: 200, w: 532, h: 232 });
  assert.deepEqual(boundingBox([sq(600, 200), sq(100, 400)]), { x: 100, y: 200, w: 532, h: 232 });
  assert.deepEqual(boundingBox([{ x: 10, y: 20, width: 32, height: 32 }]), { x: 10, y: 20, w: 32, h: 32 });
  assert.deepEqual(boundingBox([sq(64, 64), sq(64, 32)]), { x: 64, y: 32, w: 32, h: 64 }, 'a stack');
});

test('T-5.3.2: squares close together are shown at 1:1, never closer', () => {
  const v = frameView(boundingBox([sq(800, 400), sq(832, 400)]), BIG, VIEWPORT, CAMERA);
  assert.equal(v.zoom, CAMERA.maxZoom);
  assert.deepEqual([v.x, v.y], [832, 416], 'centred on the pair');
});

test('T-5.3.2: as the squares move apart the camera zooms out to keep both in view, with padding', () => {
  let last = Infinity;
  for (let gap = 0; gap <= 1500; gap += 100) {
    const squares = [sq(32, 600), sq(32 + gap, 600)];
    const v = frameView(boundingBox(squares), BIG, VIEWPORT, CAMERA);
    assert.ok(v.zoom <= last + 1e-12, 'zooming out, never in, as they part');
    last = v.zoom;
    const s = seen(v);
    for (const r of squares) assert.ok(contains(s, r), `gap ${gap}: a square is off screen`);
  }
  // Mid-range, the padding is kept on both sides.
  const box = boundingBox([sq(200, 600), sq(1200, 600)]);
  const v = frameView(box, BIG, VIEWPORT, CAMERA);
  assert.ok(near(v.zoom, VIEWPORT.w / (box.w + 2 * CAMERA.padding.x)));
});

test('T-5.3.2: never further out than the minimum zoom', () => {
  const far = boundingBox([sq(0, 0), sq(5000, 3000)]);
  assert.equal(frameView(far, { w: 6000, h: 4000 }, VIEWPORT, CAMERA).zoom, CAMERA.minZoom);
});

test('T-5.3.2: never further out than it takes to show the whole level', () => {
  // A one-screen level: at most 0.945 (all 512 px of height in 484 px).
  const r = zoomRange(ONE_SCREEN, VIEWPORT, CAMERA);
  assert.ok(near(r.min, 484 / 512));
  const v = frameView(boundingBox([sq(32, 32), sq(896, 448)]), ONE_SCREEN, VIEWPORT, CAMERA);
  assert.ok(near(v.zoom, 484 / 512));
  // The whole level is on screen, centred (a 27 px margin either side).
  assert.ok(contains(seen(v), { x: 0, y: 0, ...ONE_SCREEN }));
  assert.deepEqual([v.x, v.y], [480, 256]);
  // A level smaller than the screen is shown at 1:1, centred.
  const small = { w: 640, h: 320 };
  const s = frameView(boundingBox([sq(32, 32), sq(576, 256)]), small, VIEWPORT, CAMERA);
  assert.deepEqual(s, { zoom: 1, x: 320, y: 160 });
});

test('T-5.3.3: the camera never shows outside the level, even with squares at its corners', () => {
  for (const level of [ONE_SCREEN, BIG]) {
    for (const [x, y] of [[0, 0], [level.w - 32, 0], [0, level.h - 32], [level.w - 32, level.h - 32]]) {
      const v = frameView(boundingBox([sq(x, y)]), level, VIEWPORT, CAMERA);
      assert.ok(insideLevel(seen(v), level), `${level.w}×${level.h} at ${x},${y}`);
      assert.ok(contains(seen(v), sq(x, y)), 'and the square is still in view');
    }
  }
});

test('T-5.3.3: clamping centres a level smaller than the screen along that axis', () => {
  const v = clampView({ zoom: 1, x: 0, y: 9999 }, { w: 2000, h: 300 }, VIEWPORT);
  assert.deepEqual(v, { zoom: 1, x: 480, y: 150 });
});

test('T-5.3.2: smoothing eases toward the target, independent of frame rate', () => {
  assert.equal(approach(0, 100, 0.1, 0), 100, 'no smoothing');
  assert.ok(near(approach(0, 100, CAMERA.panTime, CAMERA.panTime), 100 * (1 - Math.exp(-1))));
  // Ten 1/60 s frames end where five 1/30 s frames do.
  let a = 0;
  let b = 0;
  for (let i = 0; i < 10; i++) a = approach(a, 100, 1 / 60, 0.12);
  for (let i = 0; i < 5; i++) b = approach(b, 100, 1 / 30, 0.12);
  assert.ok(near(a, b, 1e-9));
});

test('T-5.3.2: following a jump across the level settles on the target within a second, staying inside', () => {
  const target = frameView(boundingBox([sq(1400, 600), sq(1500, 600)]), BIG, VIEWPORT, CAMERA);
  let v = frameView(boundingBox([sq(32, 32), sq(64, 32)]), BIG, VIEWPORT, CAMERA);
  for (let i = 0; i < 60; i++) {
    v = followView(v, target, boundingBox([sq(1400, 600), sq(1500, 600)]), 1 / 60, BIG, VIEWPORT, CAMERA);
    assert.ok(insideLevel(seen(v), BIG));
  }
  assert.ok(Math.abs(v.x - target.x) < 1 && Math.abs(v.y - target.y) < 1 && Math.abs(v.zoom - target.zoom) < 0.01);
  // ...and soon lands on it exactly (at exactly 1:1, the crispest).
  for (let i = 0; i < 120; i++) v = followView(v, target, boundingBox([sq(1400, 600), sq(1500, 600)]), 1 / 60, BIG, VIEWPORT, CAMERA);
  assert.deepEqual(v, target);
  assert.equal(v.zoom, 1);
});

test('however far the camera lags, both squares stay fully in view', () => {
  // A square teleported across the level (a respawn): in view on the very next frame.
  const start = frameView(boundingBox([sq(64, 736), sq(96, 736)]), BIG, VIEWPORT, CAMERA);
  const squares = [sq(64, 736), sq(1376, 352)];
  const box = boundingBox(squares);
  const v = followView(start, frameView(box, BIG, VIEWPORT, CAMERA), box, 1 / 60, BIG, VIEWPORT, CAMERA);
  for (const r of squares) assert.ok(contains(seen(v), r));
  assert.ok(insideLevel(seen(v), BIG));

  // Falling at full speed (900 px/s, 15 px a frame) from the top of the level.
  let view = frameView(boundingBox([sq(800, 32)]), BIG, VIEWPORT, CAMERA);
  for (let y = 32; y <= BIG.h - 32; y += 15) {
    const b = boundingBox([sq(800, y)]);
    view = followView(view, frameView(b, BIG, VIEWPORT, CAMERA), b, 1 / 60, BIG, VIEWPORT, CAMERA);
    assert.ok(contains(seen(view), sq(800, y)), `off screen at y ${y}`);
  }
});

test('keepInView changes nothing when the squares are already in view, or both out of the level', () => {
  const v = { zoom: 1, x: 480, y: 400 };
  assert.deepEqual(keepInView(v, boundingBox([sq(400, 400)]), BIG, VIEWPORT, CAMERA), v);
  assert.deepEqual(keepInView(v, boundingBox([sq(400, 1000), sq(500, 1050)]), BIG, VIEWPORT, CAMERA), v);
});

test('the readable limit: levels up to 60 × 30 tiles fit on screen at the minimum zoom', () => {
  assert.deepEqual(maxLevelTiles(VIEWPORT, CAMERA, PHYSICS.tileSize), { cols: 60, rows: 30 });
  assert.ok(32 * CAMERA.minZoom >= 16, 'squares at least 16 px on screen');
  // So two squares anywhere in the largest level are both in view.
  const v = frameView(boundingBox([sq(0, 0), sq(BIG.w - 32, BIG.h - 32)]), BIG, VIEWPORT, CAMERA);
  assert.ok(contains(seen(v), sq(0, 0)) && contains(seen(v), sq(BIG.w - 32, BIG.h - 32)));
});
