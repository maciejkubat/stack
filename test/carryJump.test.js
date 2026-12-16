// T-2.2.3: the bottom square can jump while carrying, lifting the top square.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JUMP, MOVEMENT } from '../src/config.js';
import { simulatePair, overlapping, TS } from './pairSim.js';

const ROOM = ['#..............#', ...Array(8).fill('#..............#'), '################'];
const FLOOR_Y = 8 * TS;
const BOTTOM = { x: 4 * TS, y: FLOOR_Y };
const TOP = { x: 4 * TS, y: FLOOR_Y - TS };

for (const [order, topFirst] of [
  ['bottom added first', false],
  ['top added first', true],
]) {
  const starts = topFirst ? [TOP, BOTTOM] : [BOTTOM, TOP];
  const [b, t] = topFirst ? [1, 0] : [0, 1];
  const bottomJumps = (i) => {
    const inputs = [{}, {}];
    inputs[b] = { jump: i >= 5 };
    return inputs;
  };

  test(`carrying jump (${order}): both squares rise together, never separating, and land stacked`, () => {
    const { history } = simulatePair(ROOM, starts, bottomJumps, 90);
    const rise = FLOOR_Y - Math.min(...history.map((h) => h[b].y));
    assert.ok(rise > 30, `bottom rose only ${rise.toFixed(1)} px`);
    for (const [i, h] of history.entries()) {
      if (i < 3) continue;
      const gap = h[b].y - (h[t].y + 32);
      assert.ok(Math.abs(gap) < 1e-6, `gap ${gap.toFixed(4)} px at step ${i}`);
      assert.equal(h[t].groundBody, b, `top separated at step ${i}`);
      assert.equal(overlapping(h), false);
    }
    const last = history.at(-1);
    assert.equal(last[b].y, FLOOR_Y);
    assert.equal(last[t].onGround, true);
  });
}

test('carrying jump while walking: the top square stays on and keeps its place', () => {
  const script = (i) => [{ moveX: i >= 5 ? 1 : 0, jump: i >= 10 }, {}];
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], script, 60);
  for (const h of history.slice(3)) {
    assert.equal(h[1].x, h[0].x);
    assert.equal(h[1].groundBody, 0);
  }
});

test('carrying jump under a low ceiling: both stop, nothing overlaps, and they come back down', () => {
  // Ceiling at row 6 (y 224): 2 tiles above the floor, exactly room for the stack.
  const low = ROOM.map((row, r) => (r === 5 ? '################' : row));
  const { history } = simulatePair(low, [BOTTOM, TOP], (i) => [{ jump: i >= 5 }, {}], 90);
  for (const h of history) assert.equal(overlapping(h), false);
  const topMin = Math.min(...history.map((h) => h[1].y));
  assert.equal(topMin, 6 * TS, 'the top square stops flush under the ceiling');
  assert.equal(history.at(-1)[0].y, FLOOR_Y);
  assert.equal(history.at(-1)[1].groundBody, 0);
});

test('the top square can still jump off its standing partner, boosted', () => {
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], (i) => [{}, { jump: i >= 5 }], 90);
  const rise = TOP.y - Math.min(...history.map((h) => h[1].y));
  assert.ok(Math.abs(rise - JUMP.height * JUMP.partnerBoost) < 0.5);
});

test("the top square cannot jump off its partner during the partner's jump, even within coyote time", () => {
  // Without this rule, jumping 6 steps after a carrying partner reached
  // 150.9 px instead of 120: over a 5-tile wall.
  const topRise = (lag) => {
    const script = (i) => [{ jump: i >= 5 }, { jump: i >= 5 + lag }];
    const { history } = simulatePair(ROOM, [BOTTOM, TOP], script, 90);
    return TOP.y - Math.min(...history.map((h) => h[1].y));
  };
  // Same step: the partner is still standing, so it is an ordinary boosted
  // jump off them, with no extra height.
  const same = topRise(0);
  assert.ok(Math.abs(same - JUMP.height * JUMP.partnerBoost) < 0.5, `same step: top rose ${same.toFixed(1)} px`);
  // Once the partner is in the air, the top square just rides their hop.
  for (let lag = 1; lag <= 8; lag++) {
    const rise = topRise(lag);
    const carryJump = JUMP.height * JUMP.carryJumpScale;
    assert.ok(Math.abs(rise - carryJump) < 0.5, `lag ${lag}: top rose ${rise.toFixed(1)} px`);
  }
});


// T-2.2.2: carrying is slower and jumps lower.

const CARRY_SPEED = MOVEMENT.maxSpeed * MOVEMENT.carrySpeedScale;
const CARRY_JUMP = JUMP.height * JUMP.carryJumpScale;
const topSpeed = (history, k) => Math.max(...history.map((h) => Math.abs(h[k].vx)));

test(`carrying, the bottom square walks at ${CARRY_SPEED} px/s instead of ${MOVEMENT.maxSpeed}`, () => {
  const walk = (i) => [{ moveX: i >= 5 ? 1 : 0 }, {}];
  const carrying = simulatePair(ROOM, [BOTTOM, TOP], walk, 40).history;
  const alone = simulatePair(ROOM, [BOTTOM, { x: 12 * TS, y: FLOOR_Y }], walk, 40).history;
  assert.equal(topSpeed(carrying, 0), CARRY_SPEED);
  assert.equal(topSpeed(alone, 0), MOVEMENT.maxSpeed);
  for (const h of carrying.slice(3)) assert.equal(h[1].x, h[0].x, 'the top square still rides along');
});

test('the bottom square gets its normal speed back as soon as its partner hops off', () => {
  const script = (i) => [{ moveX: i >= 5 ? 1 : 0 }, { jump: i === 20 }];
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], script, 60);
  assert.ok(history.slice(5, 20).every((h) => h[0].vx <= CARRY_SPEED));
  assert.equal(topSpeed(history.slice(20), 0), MOVEMENT.maxSpeed);
});

test(`a carrying jump rises ${CARRY_JUMP} px, held or tapped (a fixed hop), lifting the partner the same`, () => {
  for (const [how, hold] of [['held', true], ['tapped', false]]) {
    const { history } = simulatePair(ROOM, [BOTTOM, TOP], (i) => [{ jump: hold ? i >= 5 : i === 5 }, {}], 70);
    const bottomRise = FLOOR_Y - Math.min(...history.map((h) => h[0].y));
    const topRise = TOP.y - Math.min(...history.map((h) => h[1].y));
    assert.ok(Math.abs(bottomRise - CARRY_JUMP) < 0.5, `${how}: bottom rose ${bottomRise.toFixed(2)} px`);
    assert.ok(Math.abs(topRise - CARRY_JUMP) < 0.5, `${how}: top rose ${topRise.toFixed(2)} px (flung?)`);
    for (const h of history.slice(3)) assert.equal(h[1].groundBody, 0, `${how}: the partner separated`);
  }
});

test('carrying, a jump clears a 1-tile step with the partner aboard', () => {
  const step = ROOM.map((row, r) => (r === 8 ? row.slice(0, 9) + '#' + row.slice(10) : row));
  let jumped = false;
  const script = (i, bodies) => {
    const near = !jumped && bodies[0].x + 32 >= 9 * TS - 10;
    if (near) jumped = true;
    return [{ moveX: i >= 5 ? 1 : 0, jump: near }, {}];
  };
  const { history } = simulatePair(step, [BOTTOM, TOP], script, 120);
  const last = history.at(-1);
  assert.ok(last[0].x > 10 * TS, `stuck at x ${last[0].x}`);
  assert.equal(last[1].groundBody, 0, 'the partner is still aboard');
});

test('carrying, a jump does not get the bottom square past a 2-tile wall', () => {
  const wall = ROOM.map((row, r) => (r === 7 || r === 8 ? row.slice(0, 9) + '#' + row.slice(10) : row));
  const script = (i) => [{ moveX: i >= 5 ? 1 : 0, jump: i >= 5 }, {}];
  const { history } = simulatePair(wall, [BOTTOM, TOP], script, 150);
  assert.ok(history.every((h) => h[0].x + 32 <= 9 * TS), 'the bottom square got past the wall');
});
