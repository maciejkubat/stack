// US-1.3: landing on, standing on and being carried by your partner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JUMP, MOVEMENT } from '../src/config.js';
import { simulatePair, overlapping, TS } from './pairSim.js';

// Open room, floor top at row 9 (y 288). A square on the floor has y 256.
const ROOM = ['#..............#', ...Array(8).fill('#..............#'), '################'];
const FLOOR_Y = 8 * TS;
const BOTTOM = { x: 4 * TS, y: FLOOR_Y };
const TOP = { x: 4 * TS, y: FLOOR_Y - TS };
const idle = () => [];

// T-1.3.1: the partner beneath counts as ground.

test('a square standing on its grounded partner is on the ground, and knows who it stands on', () => {
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], idle, 30);
  const [bottom, top] = history.at(-1);
  assert.equal(top.onGround, true);
  assert.equal(top.groundBody, 0);
  assert.equal(bottom.onGround, true);
  assert.equal(bottom.groundBody, null, 'the bottom stands on the floor, not a body');
});

test('landing on the partner from above counts as ground on the landing step', () => {
  const { history } = simulatePair(ROOM, [BOTTOM, { x: 4 * TS, y: 2 * TS }], idle, 60);
  const landed = history.findIndex((h) => h[1].onGround);
  assert.ok(landed > 0);
  assert.equal(history[landed][1].y + 32, history[landed][0].y, 'flush on top of the partner');
  assert.equal(history[landed][1].groundBody, 0);
  for (let i = 0; i < landed; i++) assert.equal(history[i][1].onGround, false);
});

test('standing on a partner who is in the air does not count as ground', () => {
  // The stack starts in mid-air and falls together.
  const high = [{ x: 4 * TS, y: 3 * TS }, { x: 4 * TS, y: 2 * TS }];
  const { history } = simulatePair(ROOM, high, idle, 60);
  const bottomLanded = history.findIndex((h) => h[0].onGround);
  for (let i = 0; i < bottomLanded; i++) {
    assert.equal(history[i][1].onGround, false, `top counted as grounded mid-air at step ${i}`);
  }
  assert.equal(history[bottomLanded][1].onGround, true, 'grounded once the partner lands');
});

test('the top square can jump off its partner (boosted, US-2.1)', () => {
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], (i) => [{}, { jump: i >= 5 }], 60);
  const rise = TOP.y - Math.min(...history.map((h) => h[1].y));
  const expected = JUMP.height * JUMP.partnerBoost;
  assert.ok(Math.abs(rise - expected) < 0.5, `rose ${rise.toFixed(1)} px off the partner`);
  assert.equal(history.at(-1)[1].groundBody, 0, 'lands back on the partner');
});

test('the top square cannot jump off a partner who is falling', () => {
  const high = [{ x: 4 * TS, y: 3 * TS }, { x: 4 * TS, y: 2 * TS }];
  const { history } = simulatePair(ROOM, high, (i) => [{}, { jump: i % 2 === 0 }], 10);
  for (const h of history) assert.ok(h[1].vy >= 0, 'jumped off a falling partner');
});

test('side by side is not standing on each other', () => {
  const { history } = simulatePair(ROOM, [BOTTOM, { x: 5 * TS, y: FLOOR_Y }], idle, 10);
  const [a, b] = history.at(-1);
  assert.equal(a.groundBody, null);
  assert.equal(b.groundBody, null);
});

test('standing half off the edge of the partner still counts', () => {
  const { history } = simulatePair(ROOM, [BOTTOM, { x: 4 * TS + 20, y: FLOOR_Y - TS }], idle, 10);
  assert.equal(history.at(-1)[1].groundBody, 0);
  assert.equal(history.at(-1)[1].onGround, true);
});

test('touching only at a corner does not count, and the square falls past', () => {
  const { history } = simulatePair(ROOM, [BOTTOM, { x: 5 * TS, y: FLOOR_Y - TS }], idle, 60);
  assert.equal(history[0][1].groundBody, null);
  assert.equal(history.at(-1)[1].y, FLOOR_Y, 'falls to the floor beside the partner');
  for (const h of history) assert.equal(overlapping(h), false);
});

// T-1.3.2: the top square is carried horizontally by the bottom one.

// The bottom square walks right from step 5 (after the stack has settled:
// the physics only learns who stands on whom after the first step).
const walkRight = (steps) => (i) => [{ moveX: i >= 5 && i < steps ? 1 : 0 }, {}];

for (const [order, starts, b, t] of [
  ['bottom added first', [BOTTOM, TOP], 0, 1],
  ['top added first', [TOP, BOTTOM], 1, 0],
]) {
  test(`carry (${order}): the top square moves with the bottom one and stays on it`, () => {
    const script = (i) => {
      const inputs = [{}, {}];
      inputs[b] = { moveX: i >= 5 && i < 65 ? 1 : 0 };
      return inputs;
    };
    const { history } = simulatePair(ROOM, starts, script, 90);
    const offset = TOP.x - BOTTOM.x;
    for (const [i, h] of history.entries()) {
      if (i < 3) continue; // settle
      assert.equal(h[t].x - h[b].x, offset, `top slid on the partner at step ${i}`);
      assert.equal(h[t].groundBody, b, `top left the partner at step ${i}`);
      assert.equal(h[t].onGround, true);
      assert.equal(overlapping(h), false);
    }
    assert.ok(history.at(-1)[b].x > BOTTOM.x + 100, 'the stack actually travelled');
  });
}

test('carry: when the bottom square walks into a wall, both stop and the top stays on', () => {
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], walkRight(200), 200);
  const [bottom, top] = history.at(-1);
  assert.equal(bottom.x + 32, 15 * TS, 'bottom flush against the right wall');
  assert.equal(top.x, bottom.x);
  assert.equal(top.groundBody, 0);
});

test('carry: a low ceiling scrapes the top square off', () => {
  // A 1-tile-high gap: the bottom square fits under, the top one doesn't.
  const low = ROOM.map((row, r) => (r === 7 ? row.slice(0, 8) + '#######' + row.slice(15) : row));
  const { history } = simulatePair(low, [BOTTOM, TOP], walkRight(200), 200);
  const [bottom, top] = history.at(-1);
  assert.ok(bottom.x > 8 * TS, 'the bottom square went under');
  assert.equal(top.groundBody, null, 'the top square was scraped off');
  assert.equal(top.y, FLOOR_Y, 'and dropped to the floor');
  assert.ok(top.x + 32 <= 8 * TS, 'stopped at the low ceiling');
  for (const h of history) assert.equal(overlapping(h), false);
});

test('carry: jumping off a walking partner keeps their speed', () => {
  const script = (i) => [{ moveX: i >= 5 ? 1 : 0 }, { jump: i === 20 }];
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], script, 30);
  const took = history.findIndex((h) => h[1].groundBody === null);
  // Inherited from distance moved / dt, so equal up to floating point rounding.
  const diff = Math.abs(history[took][1].vx - history[took][0].vx);
  assert.ok(diff < 1e-6, `left ${diff} px/s off the partner's speed`);
  // The partner walks at the carrying speed (US-2.2) while carrying.
  const carrySpeed = MOVEMENT.maxSpeed * MOVEMENT.carrySpeedScale;
  assert.ok(Math.abs(history[took][1].vx - carrySpeed) < 1e-6, `left at ${history[took][1].vx} px/s`);
});

test('carry: jumping off a walking partner while steering the same way lands back on them', () => {
  // Without input, air control slows a square down (airStopTime), so a player
  // keeps the direction held to stay over their partner.
  const script = (i) => [{ moveX: i >= 5 ? 1 : 0 }, { jump: i === 20, moveX: i >= 20 ? 1 : 0 }];
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], script, 70);
  const took = history.findIndex((h) => h[1].groundBody === null);
  const back = history.findIndex((h, i) => i > took && h[1].groundBody === 0);
  assert.ok(took > 0 && back > took, 'jumped and landed back on the partner');
  const offset = history[back][1].x - history[back][0].x;
  assert.ok(Math.abs(offset) < 16, `landed ${offset.toFixed(1)} px from where it took off`);
});

test('carry: walking off the end of a moving partner keeps the partner\'s momentum', () => {
  // The bottom walks right; the top walks right too and runs off the front.
  const script = (i) => [{ moveX: i >= 5 ? 1 : 0 }, { moveX: i >= 10 ? 1 : 0 }];
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], script, 40);
  const off = history.findIndex((h, i) => i > 10 && h[1].groundBody === null);
  assert.ok(off > 0, 'walked off the partner');
  assert.ok(history[off][1].vx > 300, `world speed ${history[off][1].vx.toFixed(0)} px/s includes the partner's`);
});

test('carry: landing on a moving partner settles without sliding off', () => {
  const script = (i) => [{ moveX: 1 }, {}];
  const { history } = simulatePair(ROOM, [{ x: 2 * TS, y: FLOOR_Y }, { x: 3 * TS, y: 5 * TS }], script, 80);
  const landed = history.findIndex((h) => h[1].groundBody === 0);
  assert.ok(landed > 0, 'landed on the moving partner');
  const settle = history.slice(landed + 10);
  const offsets = settle.map((h) => h[1].x - h[0].x);
  assert.ok(offsets.every((o) => o === offsets[0]), 'rides along at a fixed position once settled');
  assert.equal(settle.at(-1)[1].groundBody, 0);
});

// T-1.3.3: the bottom square is updated first, so a falling stack stays together.

for (const [order, topFirst] of [
  ['bottom added first', false],
  ['top added first', true],
]) {
  const high = [{ x: 4 * TS, y: 3 * TS }, { x: 4 * TS, y: 2 * TS }];
  const starts = topFirst ? [high[1], high[0]] : high;
  const [b, t] = topFirst ? [1, 0] : [0, 1];

  test(`falling stack (${order}): stays flush the whole way down and lands stacked`, () => {
    const { history } = simulatePair(ROOM, starts, idle, 60);
    for (const [i, h] of history.entries()) {
      const gap = h[b].y - (h[t].y + 32);
      assert.ok(Math.abs(gap) < 1e-6, `gap of ${gap.toFixed(3)} px at step ${i}`);
      assert.equal(h[t].groundBody, b, `top lost contact at step ${i}`);
    }
    const last = history.at(-1);
    assert.equal(last[b].y, FLOOR_Y);
    assert.equal(last[t].y, FLOOR_Y - TS);
    assert.equal(last[t].onGround, true);
  });

  test(`stack walking off a ledge (${order}): the top square stays on and they land together`, () => {
    // Ledge 2 tiles high on the left; the stack walks right off it.
    const ledge = ROOM.map((r, i) => (i >= 7 && i < 9 ? '######' + r.slice(6) : r));
    const onLedge = [{ x: 2 * TS, y: 6 * TS }, { x: 2 * TS, y: 5 * TS }];
    const s = topFirst ? [onLedge[1], onLedge[0]] : onLedge;
    const script = (i) => {
      const inputs = [{}, {}];
      inputs[b] = { moveX: i >= 5 && i < 60 ? 1 : 0 };
      return inputs;
    };
    const { history } = simulatePair(ledge, s, script, 90);
    const left = history.findIndex((h) => !h[b].onGround);
    assert.ok(left > 0, 'walked off the ledge');
    for (const [i, h] of history.entries()) {
      if (i < 3) continue;
      assert.equal(h[t].groundBody, b, `top separated at step ${i}`);
      assert.equal(h[t].x, h[b].x, `top slid at step ${i}`);
      assert.equal(overlapping(h), false);
    }
    assert.equal(history.at(-1)[b].y, FLOOR_Y, 'landed on the floor below');
  });
}
