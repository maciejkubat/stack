// US-2.1: the top square jumps higher (boosted jump off the partner).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JUMP } from '../src/config.js';
import { simulatePair, TS } from './pairSim.js';

const ROOM = ['#..............#', ...Array(8).fill('#..............#'), '################'];
const FLOOR_Y = 8 * TS;
const BOTTOM = { x: 4 * TS, y: FLOOR_Y };
const TOP = { x: 4 * TS, y: FLOOR_Y - TS };
const BOOSTED = JUMP.height * JUMP.partnerBoost;
const BOOSTED_TAP = JUMP.minHeight * JUMP.partnerBoost;

const riseOf = (history, k, startY) => startY - Math.min(...history.map((h) => h[k].y));

test(`a full jump off the partner rises ${BOOSTED} px (height x partnerBoost)`, () => {
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], (i) => [{}, { jump: i >= 5 }], 90);
  const rise = riseOf(history, 1, TOP.y);
  assert.ok(Math.abs(rise - BOOSTED) < 0.5, `rose ${rise.toFixed(2)} px`);
});

test(`a tap off the partner rises ${BOOSTED_TAP} px (minHeight x partnerBoost)`, () => {
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], (i) => [{}, { jump: i === 5 }], 90);
  const rise = riseOf(history, 1, TOP.y);
  assert.ok(Math.abs(rise - BOOSTED_TAP) < 0.5, `rose ${rise.toFixed(2)} px`);
});

test('a jump from the ground is not boosted, even right next to the partner', () => {
  const { history } = simulatePair(ROOM, [BOTTOM, { x: 5 * TS, y: FLOOR_Y }], (i) => [{}, { jump: i >= 5 }], 90);
  const rise = riseOf(history, 1, FLOOR_Y);
  assert.ok(Math.abs(rise - JUMP.height) < 0.5, `rose ${rise.toFixed(2)} px`);
});

test('the bottom square jumping is not boosted', () => {
  const { history } = simulatePair(ROOM, [BOTTOM, { x: 7 * TS, y: FLOOR_Y }], (i) => [{ jump: i >= 5 }, {}], 90);
  const rise = riseOf(history, 0, FLOOR_Y);
  assert.ok(Math.abs(rise - JUMP.height) < 0.5);
});

test('a coyote jump just after walking off the partner is still boosted', () => {
  let air = 0;
  let done = false;
  const script = (i, bodies) => {
    const top = bodies[1];
    air = top.onGround ? 0 : air + 1;
    const press = !done && i > 5 && air === 3;
    if (press) done = true;
    return [{}, { moveX: i >= 3 && !done ? 1 : 0, jump: press }];
  };
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], script, 90);
  assert.ok(done, 'walked off and pressed in the air');
  const takeOff = history.findIndex((h) => h[1].vy < -500);
  assert.ok(takeOff > 0, 'jumped with the boosted take-off speed');
});

test('the boost is visibly higher than a ground jump (acceptance criterion)', () => {
  assert.ok(BOOSTED - JUMP.height >= 32, 'at least one tile higher');
});

// Level design: walls a stack can and can't get the top square over.

function wallRoom(tiles) {
  // Wall in column 8, `tiles` high, standing on the floor.
  return ROOM.map((row, r) => (r < 9 && r >= 9 - tiles ? row.slice(0, 8) + '#' + row.slice(9) : row));
}

function topGetsOver(tiles, boost = JUMP.partnerBoost) {
  // The stack stands right against the wall; the top jumps and steers right.
  const starts = [{ x: 7 * TS, y: FLOOR_Y }, { x: 7 * TS, y: FLOOR_Y - TS }];
  const { history } = simulatePairWithBoost(wallRoom(tiles), starts, boost);
  return history.at(-1)[1].x >= 8 * TS;
}

function simulatePairWithBoost(lines, starts, boost) {
  const script = (i) => [{}, { jump: i >= 5, moveX: i >= 5 ? 1 : 0 }];
  return simulatePair(lines, starts, script, 120, { ...JUMP, partnerBoost: boost });
}

test('with the boost, the top square gets over a 4-tile wall', () => {
  assert.equal(topGetsOver(4), true);
});

test('with the boost, the top square cannot get over a 5-tile wall', () => {
  assert.equal(topGetsOver(5), false);
});

test('without the boost, standing on the partner only gets over 3 tiles, not 4', () => {
  assert.equal(topGetsOver(3, 1), true);
  assert.equal(topGetsOver(4, 1), false);
});
