import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyHorizontalMovement, approach } from '../src/gameplay/movement.js';
import { TileMap } from '../src/physics/TileMap.js';
import { World } from '../src/physics/World.js';
import { createBody } from '../src/physics/Body.js';

const DT = 1 / 60;
const M = {
  maxSpeed: 240,
  groundAccel: 2400, // +40 px/s per step
  groundDecel: 3600, // -60 px/s per step
  turnAccel: 4800, // 80 px/s per step
  airAccel: 1200, // 20 px/s per step
  airDecel: 600, // 10 px/s per step
};

const onGround = (vx = 0) => ({ vx, onGround: true });
const inAir = (vx = 0) => ({ vx, onGround: false });
const step = (body, moveX, n = 1) => {
  for (let i = 0; i < n; i++) applyHorizontalMovement(body, moveX, DT, M);
  return body.vx;
};
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('approach moves toward the target without overshooting', () => {
  assert.equal(approach(0, 10, 3), 3);
  assert.equal(approach(9, 10, 3), 10);
  assert.equal(approach(0, -10, 3), -3);
  assert.equal(approach(-9, -10, 3), -10);
  assert.equal(approach(5, 5, 3), 5);
});

test('accelerates on the ground and caps at max speed', () => {
  const b = onGround();
  close(step(b, 1), 40);
  close(step(b, 1, 5), 240);
  close(step(b, 1, 10), 240);
});

test('moves left with negative input', () => {
  close(step(onGround(), -1, 10), -240);
});

test('decelerates to a stop with no input, without reversing', () => {
  const b = onGround(240);
  close(step(b, 0), 180);
  close(step(b, 0, 3), 0);
  close(step(b, 0, 5), 0);
  close(step(onGround(-240), 0, 10), 0);
});

test('turning uses the stronger turn acceleration until it passes zero', () => {
  const b = onGround(240);
  close(step(b, -1), 160);
  close(step(b, -1, 2), 0);
  // Past zero it is ordinary acceleration in the new direction.
  close(step(b, -1), -40);
});

test('analog input sets a proportional target speed', () => {
  close(step(onGround(), 0.5, 10), 120);
});

test('easing the stick back slows down to the smaller speed with deceleration', () => {
  const b = onGround(240);
  close(step(b, 0.5), 180);
  close(step(b, 0.5), 120);
  close(step(b, 0.5), 120);
});

test('air control is weaker than ground control', () => {
  close(step(inAir(), 1), 20);
  close(step(inAir(240), 0), 230);
  close(step(inAir(240), -1), 220);
});

test('integration: walks into a wall, stops flush, no jitter, and can walk away', () => {
  const world = new World({
    tileMap: TileMap.fromStrings(['#.......#', '#.......#', '#########'], 32),
    gravity: 1800,
    maxFallSpeed: 900,
  });
  const body = world.addBody(createBody({ x: 64, y: 32 }));
  const tick = (moveX) => {
    applyHorizontalMovement(body, moveX, DT, M);
    world.step(DT);
  };

  for (let i = 0; i < 120; i++) tick(1);
  assert.equal(body.x + body.w, 8 * 32);
  for (let i = 0; i < 30; i++) {
    tick(1);
    assert.equal(body.x + body.w, 8 * 32, 'pushing into the wall must not jitter');
  }

  for (let i = 0; i < 10; i++) tick(-1);
  assert.ok(body.x + body.w < 8 * 32, 'should walk away from the wall');
});

test('integration: is deterministic', () => {
  function run() {
    const world = new World({
      tileMap: TileMap.fromStrings(['#..........#', '############'], 32),
      gravity: 1800,
      maxFallSpeed: 900,
    });
    const body = world.addBody(createBody({ x: 64, y: 0 }));
    const inputs = [1, 1, 0.3, 0, -1, -0.7, 0, 1];
    for (let i = 0; i < 400; i++) {
      applyHorizontalMovement(body, inputs[Math.floor(i / 50)], DT, M);
      world.step(DT);
    }
    return [body.x, body.vx];
  }
  assert.deepEqual(run(), run());
});
