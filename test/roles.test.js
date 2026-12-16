// T-2.1.1 and T-2.2.1: detecting the top (on its partner) and the bottom
// (carrying its partner) of a stack.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOnPartner, isCarrying } from '../src/gameplay/stacking.js';
import { simulatePair, TS } from './pairSim.js';

const ROOM = ['#..............#', ...Array(8).fill('#..............#'), '################'];
const FLOOR_Y = 8 * TS;
const BOTTOM = { x: 4 * TS, y: FLOOR_Y };
const TOP = { x: 4 * TS, y: FLOOR_Y - TS };

test('in a stack, the top is on its partner and the bottom is carrying', () => {
  const { bodies } = simulatePair(ROOM, [BOTTOM, TOP], () => [], 5);
  const [bottom, top] = bodies;
  assert.equal(isOnPartner(top), true);
  assert.equal(isCarrying(top), false);
  assert.equal(isOnPartner(bottom), false);
  assert.equal(isCarrying(bottom), true);
  assert.equal(bottom.rider, top);
  assert.equal(top.groundBody, bottom);
});

test('side by side, neither role applies', () => {
  const { bodies } = simulatePair(ROOM, [BOTTOM, { x: 5 * TS, y: FLOOR_Y }], () => [], 5);
  for (const b of bodies) {
    assert.equal(isOnPartner(b), false);
    assert.equal(isCarrying(b), false);
  }
});

test('the roles end as soon as the top square jumps off', () => {
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], (i) => [{}, { jump: i === 5 }], 20);
  assert.equal(history[4][0].rider, 1);
  assert.equal(history[5][0].rider, null, 'bottom stops carrying on the take-off step');
  assert.equal(history[5][1].groundBody, null);
});

test('the roles hold while the stack falls together', () => {
  const high = [{ x: 4 * TS, y: 3 * TS }, { x: 4 * TS, y: 2 * TS }];
  const { history } = simulatePair(ROOM, high, () => [], 30);
  for (const h of history) {
    assert.equal(h[0].rider, 1);
    assert.equal(h[1].groundBody, 0);
  }
});

test('the jump state remembers the last ground was the partner, through coyote time', () => {
  // The top walks off the side of its standing partner.
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], (i) => [{}, { moveX: i >= 3 ? 1 : 0 }], 40);
  const off = history.findIndex((h, i) => i > 3 && h[1].groundBody === null);
  assert.ok(off > 0, 'walked off the partner');
  assert.equal(history[off - 1][1].groundWasPartner, true);
  // In the air, the memory stays until it lands on something else.
  const landed = history.findIndex((h, i) => i > off && h[1].onGround);
  for (let i = off; i <= landed; i++) assert.equal(history[i][1].groundWasPartner, true);
  // One update after landing on the floor, it is updated.
  assert.equal(history.at(-1)[1].groundWasPartner, false);
});
