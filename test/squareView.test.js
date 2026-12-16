// US-2.4: a leaning square is drawn tilted about the bottom corner it leans over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SquareView } from '../src/render/SquareView.js';

const fakeScene = {
  add: {
    rectangle: () => {
      const r = { x: 0, y: 0, angle: 0, originX: 0, originY: 0, scaleX: 1, scaleY: 1 };
      r.setOrigin = (ox, oy) => Object.assign(r, { originX: ox, originY: oy });
      r.setDepth = () => r;
      r.setPosition = (x, y) => Object.assign(r, { x, y });
      r.setAngle = (angle) => Object.assign(r, { angle });
      r.setScale = (sx, sy) => Object.assign(r, { scaleX: sx, scaleY: sy });
      return r;
    },
  },
};
const body = { x: 100.4, y: 200.6, prevX: 100.4, prevY: 200.6, w: 32, h: 32 };

test('upright: drawn from its top-left corner, at whole pixels', () => {
  const v = new SquareView(fakeScene, body, 0);
  v.render(1, 0);
  const r = v.rect;
  assert.deepEqual([r.originX, r.originY, r.x, r.y, r.angle], [0, 0, 100, 201, 0]);
});

test('leaning right: pivots on its bottom-right corner, clockwise', () => {
  const v = new SquareView(fakeScene, body, 0);
  v.render(1, 12);
  const r = v.rect;
  assert.deepEqual([r.originX, r.originY, r.x, r.y, r.angle], [1, 1, 132, 233, 12]);
});

test('leaning left: pivots on its bottom-left corner, anticlockwise', () => {
  const v = new SquareView(fakeScene, body, 0);
  v.render(1, -12);
  const r = v.rect;
  assert.deepEqual([r.originX, r.originY, r.x, r.y, r.angle], [0, 1, 100, 233, -12]);
});

test('the untilted box that the camera and views follow never moves with the tilt', () => {
  const v = new SquareView(fakeScene, body, 0);
  for (const tilt of [0, 15, -15, 0]) {
    v.render(1, tilt);
    assert.deepEqual(v.box, { x: 100, y: 201, width: 32, height: 32 });
  }
});

test('US-5.2: squash and stretch scales about the bottom center, then resets to normal', () => {
  const v = new SquareView(fakeScene, body, 0);
  v.render(1, 0, { sx: 0.8, sy: 1.25 });
  const r = v.rect;
  assert.deepEqual([r.originX, r.originY, r.x, r.y], [0.5, 1, 116, 233]);
  assert.deepEqual([r.scaleX, r.scaleY], [0.8, 1.25]);
  v.render(1, 0, { sx: 1, sy: 1 });
  assert.deepEqual([r.originX, r.originY, r.x, r.y], [0, 0, 100, 201]);
  assert.deepEqual([r.scaleX, r.scaleY], [1, 1]);
});
