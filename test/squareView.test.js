// US-2.4: a leaning square is drawn tilted about the bottom corner it leans over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SquareView } from '../src/render/SquareView.js';

function fakeScene() {
  const markers = [];
  return {
    markers,
    add: {
      rectangle: () => {
        const r = { x: 0, y: 0, angle: 0, originX: 0, originY: 0, scaleX: 1, scaleY: 1 };
        r.setOrigin = (ox, oy) => Object.assign(r, { originX: ox, originY: oy });
        r.setDepth = () => r;
        r.setPosition = (x, y) => Object.assign(r, { x, y });
        r.setAngle = (angle) => Object.assign(r, { angle });
        r.setScale = (sx, sy) => Object.assign(r, { scaleX: sx, scaleY: sy });
        r.destroy = () => ((r.destroyed = true), r);
        return r;
      },
      graphics: () => {
        const g = {
          x: 0,
          y: 0,
          angle: 0,
          scaleX: 1,
          scaleY: 1,
          fill: null,
          shapes: [],
          depth: 0,
        };
        g.setDepth = (d) => ((g.depth = d), g);
        g.setPosition = (x, y) => ((g.x = x), (g.y = y), g);
        g.setAngle = (angle) => ((g.angle = angle), g);
        g.setScale = (sx, sy) => ((g.scaleX = sx), (g.scaleY = sy), g);
        g.clear = () => ((g.shapes = []), g);
        g.fillStyle = (color) => ((g.fill = color), g);
        g.fillCircle = (cx, cy, r) => (g.shapes.push(['circle', cx, cy, r]), g);
        g.fillTriangle = (...pts) => (g.shapes.push(['triangle', ...pts]), g);
        g.destroy = () => ((g.destroyed = true), g);
        markers.push(g);
        return g;
      },
    },
  };
}

const fake = fakeScene();
const body = { x: 100.4, y: 200.6, prevX: 100.4, prevY: 200.6, w: 32, h: 32 };

test('upright: drawn from its top-left corner, at whole pixels', () => {
  const v = new SquareView(fake, body, 0);
  v.render(1, 0);
  const r = v.rect;
  assert.deepEqual([r.originX, r.originY, r.x, r.y, r.angle], [0, 0, 100, 201, 0]);
});

test('leaning right: pivots on its bottom-right corner, clockwise', () => {
  const v = new SquareView(fake, body, 0);
  v.render(1, 12);
  const r = v.rect;
  assert.deepEqual([r.originX, r.originY, r.x, r.y, r.angle], [1, 1, 132, 233, 12]);
});

test('leaning left: pivots on its bottom-left corner, anticlockwise', () => {
  const v = new SquareView(fake, body, 0);
  v.render(1, -12);
  const r = v.rect;
  assert.deepEqual([r.originX, r.originY, r.x, r.y, r.angle], [0, 1, 100, 233, -12]);
});

test('the untilted box that the camera and views follow never moves with the tilt', () => {
  const v = new SquareView(fake, body, 0);
  for (const tilt of [0, 15, -15, 0]) {
    v.render(1, tilt);
    assert.deepEqual(v.box, { x: 100, y: 201, width: 32, height: 32 });
  }
});

test('US-5.2: squash and stretch scales about the bottom center, then resets to normal', () => {
  const v = new SquareView(fake, body, 0);
  v.render(1, 0, { sx: 0.8, sy: 1.25 });
  const r = v.rect;
  assert.deepEqual([r.originX, r.originY, r.x, r.y], [0.5, 1, 116, 233]);
  assert.deepEqual([r.scaleX, r.scaleY], [0.8, 1.25]);
  v.render(1, 0, { sx: 1, sy: 1 });
  assert.deepEqual([r.originX, r.originY, r.x, r.y], [0, 0, 100, 201]);
  assert.deepEqual([r.scaleX, r.scaleY], [1, 1]);
});

test('T-5.5.1: each player square has its own marker shape (circle for P1, triangle for P2)', () => {
  const scene = fakeScene();
  const p1 = new SquareView(scene, body, 0xffc53d, { player: 0, markerColor: 0x0b0c0f });
  const p2 = new SquareView(scene, body, 0x6ec6ff, { player: 1, markerColor: 0x0b0c0f });
  assert.equal(scene.markers[0].shapes[0][0], 'circle');
  assert.equal(scene.markers[1].shapes[0][0], 'triangle');
  assert.equal(scene.markers[0].fill, 0x0b0c0f);
  assert.equal(scene.markers[1].fill, 0x0b0c0f);
  assert.notEqual(scene.markers[0].shapes[0][0], scene.markers[1].shapes[0][0]);
  p1.setMarkerColor(0x112233);
  assert.equal(scene.markers[0].fill, 0x112233);
  p2.destroy();
  assert.equal(scene.markers[1].destroyed, true);
});

test('T-5.5.1: the marker moves, scales and tilts with its square', () => {
  const scene = fakeScene();
  const v = new SquareView(scene, body, 0, { player: 0, markerColor: 0xffffff });
  const m = scene.markers[0];
  v.render(1, 0);
  assert.deepEqual([m.x, m.y, m.angle, m.scaleX, m.scaleY], [116, 217, 0, 1, 1]);
  v.render(1, 0, { sx: 0.8, sy: 1.25 });
  assert.ok(Math.abs(m.x - 116) < 1e-9);
  assert.ok(Math.abs(m.y - (201 + 32 - 16 * 1.25)) < 1e-9);
  assert.deepEqual([m.scaleX, m.scaleY], [0.8, 1.25]);
  v.render(1, 12);
  assert.equal(m.angle, 12);
  assert.deepEqual([m.scaleX, m.scaleY], [1, 1]);
  const rad = (12 * Math.PI) / 180;
  const expectedX = 132 + -16 * Math.cos(rad) - -16 * Math.sin(rad);
  const expectedY = 233 + -16 * Math.sin(rad) + -16 * Math.cos(rad);
  assert.ok(Math.abs(m.x - expectedX) < 1e-9);
  assert.ok(Math.abs(m.y - expectedY) < 1e-9);
});
