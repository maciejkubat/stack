import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jumpParams, applyFallGravity } from '../src/gameplay/jump.js';
import { applyHorizontalMovement, movementParams } from '../src/gameplay/movement.js';
import { JUMP, MOVEMENT, PHYSICS } from '../src/config.js';
import { TileMap } from '../src/physics/TileMap.js';
import { World } from '../src/physics/World.js';
import { createBody } from '../src/physics/Body.js';

const DT = 1 / PHYSICS.stepHz;
const TS = PHYSICS.tileSize;

// A 2-tile-high ledge on the left, open floor on the right.
//   row 0-3 open, ledge top at row 4 (y 128), floor top at row 6 (y 192).
const LEDGE = [
  '#............#',
  '#............#',
  '#............#',
  '#............#',
  '#####........#',
  '#####........#',
  '##############',
];

function makeWorld(lines = LEDGE, params = jumpParams(JUMP)) {
  return new World({
    tileMap: TileMap.fromStrings(lines, TS),
    gravity: params.gravity,
    maxFallSpeed: params.maxFallSpeed,
  });
}

test('jumpParams derives gravity and jump speed from height and time to apex', () => {
  const p = jumpParams({ height: 80, minHeight: 40, timeToApex: 0.4, fallGravityScale: 2, maxFallSpeed: 900, coyoteTime: 0.1, bufferTime: 0.1, partnerBoost: 1.5, carryJumpScale: 0.6 });
  const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
  close(p.gravity, 1000); // 2 * 80 / 0.16
  close(p.jumpVelocity, 400); // 2 * 80 / 0.4
  assert.equal(p.fallGravityScale, 2);
  assert.equal(p.maxFallSpeed, 900);
});

test('jumpParams rejects impossible settings', () => {
  assert.throws(() => jumpParams({ ...JUMP, height: 0 }), RangeError);
  assert.throws(() => jumpParams({ ...JUMP, timeToApex: -1 }), RangeError);
  assert.throws(() => jumpParams({ ...JUMP, fallGravityScale: 0.5 }), RangeError);
});

test('falling uses the fall gravity scale; rising and resting use normal gravity', () => {
  const p = jumpParams(JUMP);
  const body = { vy: 100, gravityScale: 1 };
  applyFallGravity(body, p);
  assert.equal(body.gravityScale, JUMP.fallGravityScale);
  body.vy = -100;
  applyFallGravity(body, p);
  assert.equal(body.gravityScale, 1);
  body.vy = 0;
  applyFallGravity(body, p);
  assert.equal(body.gravityScale, 1);
});

test('fall gravity makes falling faster than without it', () => {
  function stepsToLand(scaleFalls) {
    const p = jumpParams(JUMP);
    const world = makeWorld(LEDGE, p);
    const body = world.addBody(createBody({ x: 7 * TS, y: 0 }));
    for (let n = 1; n < 1000; n++) {
      if (scaleFalls) applyFallGravity(body, p);
      world.step(DT);
      if (body.onGround) return n;
    }
    return Infinity;
  }
  assert.ok(stepsToLand(true) < stepsToLand(false));
});

test('ground check: stays true every step while walking along the floor', () => {
  const world = makeWorld();
  const body = world.addBody(createBody({ x: 6 * TS, y: 5 * TS }));
  const m = movementParams(MOVEMENT);
  const p = jumpParams(JUMP);
  world.step(DT);
  for (let i = 0; i < 60; i++) {
    applyHorizontalMovement(body, 1, DT, m);
    applyFallGravity(body, p);
    world.step(DT);
    assert.equal(body.onGround, true, `step ${i}`);
  }
});

test('ground check: off the step after walking off a ledge, on again exactly when landing', () => {
  const world = makeWorld();
  const body = world.addBody(createBody({ x: 2 * TS, y: 3 * TS })); // on the ledge
  const m = movementParams(MOVEMENT);
  const p = jumpParams(JUMP);
  const history = [];
  for (let i = 0; i < 120; i++) {
    applyHorizontalMovement(body, 1, DT, m);
    applyFallGravity(body, p);
    world.step(DT);
    history.push({ ground: body.onGround, x: body.x, y: body.y });
  }

  const left = history.findIndex((h) => !h.ground);
  assert.ok(left > 0, 'starts on the ledge');
  // Leaves the ground the first step it is fully past the ledge edge (x >= 160).
  assert.ok(history[left].x >= 5 * TS && history[left - 1].x < 5 * TS);

  const landed = history.findIndex((h, i) => i > left && h.ground);
  assert.ok(landed > left, 'lands again');
  assert.equal(history[landed].y + 32, 6 * TS, 'lands flush on the floor');
  for (let i = left; i < landed; i++) assert.equal(history[i].ground, false, `airborne at ${i}`);
});

test('the default gravity and jump speed match the configured jump', () => {
  const p = jumpParams(JUMP);
  const h = JUMP.height;
  const t = JUMP.timeToApex;
  assert.ok(Math.abs((p.jumpVelocity * p.jumpVelocity) / (2 * p.gravity) - h) < 1e-9);
  assert.ok(Math.abs(p.jumpVelocity / p.gravity - t) < 1e-9);
});

test('jumpParams rejects a minimum height outside the possible range', () => {
  assert.throws(() => jumpParams({ ...JUMP, minHeight: JUMP.height }, DT), RangeError);
  assert.throws(() => jumpParams({ ...JUMP, minHeight: 2 }, DT), RangeError);
});

test('the cut speed is lower than the take-off speed', () => {
  const p = jumpParams(JUMP, DT);
  assert.ok(p.cutVelocity > 0 && p.cutVelocity < p.jumpVelocity);
});
