// US-2.5: differentiated square sizes. The big square carries better; the
// small square jumps better. Measured in the real physics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JUMP, MOVEMENT, SIZES, SIZE_MODES, WOBBLE } from '../src/config.js';
import { jumpParams } from '../src/gameplay/jump.js';
import { movementParams } from '../src/gameplay/movement.js';
import {
  SizeStore,
  SIZE_STORAGE_KEY,
  placeOnTile,
  playerSizes,
  sizeJumpParams,
  sizeCycleDirection,
  sizeMode,
  sizeMovementParams,
} from '../src/gameplay/sizes.js';
import { wobbleParams } from '../src/gameplay/wobble.js';
import { DT, TS, simulatePair } from './pairSim.js';

const { regular, big, small } = SIZES;
// A long room: floor top at row 9 (a 32 px square stands at y 256).
const ROOM = Array.from({ length: 10 }, (_, r) => (r === 0 || r === 9 ? '#'.repeat(60) : '#' + '.'.repeat(58) + '#'));
const FLOOR = 9 * TS;

test('the size modes: same size (the default), or one big and one small either way round', () => {
  assert.deepEqual(SIZE_MODES.map((m) => m.id), ['equal', 'p1-big', 'p2-big']);
  assert.deepEqual(playerSizes('equal'), [regular, regular]);
  assert.deepEqual(playerSizes('p1-big'), [big, small]);
  assert.deepEqual(playerSizes('p2-big'), [small, big]);
  assert.equal(sizeMode('nonsense').id, 'equal', 'unknown: same size');
  assert.ok(small.w < big.w && small.h < big.h, 'the small square is visibly smaller');
  assert.ok(big.w <= TS && big.h <= TS, 'no bigger than a tile: 1-tile tunnels still fit');
});

test('same size plays exactly as tuned before sizes existed', () => {
  assert.deepEqual(sizeMovementParams(MOVEMENT, regular), movementParams(MOVEMENT));
  assert.deepEqual(sizeJumpParams(JUMP, regular, DT), jumpParams(JUMP, DT));
});

test('every size falls with the same gravity (the world has one)', () => {
  const g = jumpParams(JUMP, DT).gravity;
  for (const size of [regular, big, small]) {
    const p = sizeJumpParams(JUMP, size, DT);
    assert.ok(Math.abs(p.gravity - g) < 1e-9, `${size.name}: ${p.gravity}`);
  }
});

/** Highest rise (px) of player 1's square over a run, from where it started. */
function rise(sizes, script, steps = 120, starts = [{ x: 3 * TS, y: 8 * TS }]) {
  const { history } = simulatePair(ROOM, starts, script, steps, JUMP, { sizes });
  const startY = history[0][0].y;
  return Math.max(...history.map((h) => startY - h[0].y));
}

test('the small square jumps higher than the big one: 100 px against 80', () => {
  const smallRise = rise([small], () => [{ jump: true }]);
  const bigRise = rise([big], () => [{ jump: true }]);
  assert.ok(Math.abs(smallRise - 100) < 1, `small rose ${smallRise}`);
  assert.ok(Math.abs(bigRise - 80) < 1, `big rose ${bigRise}`);
  // So the small square clears a 3-tile wall on its own; the big one only 2.
  assert.ok(smallRise > 3 * TS && bigRise < 3 * TS);
});

test('the small square runs faster; the big one carries faster', () => {
  // The speed it settles at (a stack starts settling for a few steps, so not the peak).
  const top = (sizes, starts) => simulatePair(ROOM, starts, () => [{ moveX: 1 }, {}], 90, JUMP, { sizes }).history.at(-1)[0].vx;
  assert.ok(Math.abs(top([small], [{ x: 3 * TS, y: 8 * TS }]) - 256 * 1.1) < 1e-6);
  assert.ok(Math.abs(top([big], [{ x: 3 * TS, y: 8 * TS }]) - 256) < 1e-6);
  // Carrying the partner (stacked starts: player 2 on player 1).
  const stack = [{ x: 3 * TS, y: 8 * TS }, { x: 3 * TS, y: 7 * TS }];
  const bigCarries = top([big, small], stack);
  const smallCarries = top([small, big], stack);
  assert.ok(Math.abs(bigCarries - 256) < 1e-6, `big carrying (not slowed down): ${bigCarries}`);
  assert.ok(Math.abs(smallCarries - 256 * 1.1 * 0.6) < 1e-6, `small carrying: ${smallCarries}`);
  assert.ok(bigCarries > smallCarries);
});

test('carrying hops: higher for the big carrier, and both clear a 1-tile step with the partner aboard', () => {
  const stack = [{ x: 3 * TS, y: 8 * TS }, { x: 3 * TS, y: 7 * TS }];
  const hop = (sizes) => {
    // Hop once the stack has settled (a big square starts 8 px above a small one).
    const { history } = simulatePair(ROOM, stack, (i) => [{ jump: i === 20 }, {}], 110, JUMP, { sizes });
    const startY = history[19][0].y;
    const top = Math.max(...history.slice(20).map((h) => startY - h[0].y));
    assert.ok(history.slice(19).every((h) => h[1].groundBody === 0), 'the partner stays aboard');
    return top;
  };
  const bigHop = hop([big, small]);
  const smallHop = hop([small, big]);
  assert.ok(Math.abs(bigHop - 80 * 0.75) < 1, `big hop ${bigHop}`);
  assert.ok(Math.abs(smallHop - 100 * 0.45) < 1, `small hop ${smallHop}`);
  assert.ok(bigHop > smallHop && smallHop > TS);
});

test('the boost off the partner: the small square on top reaches higher', () => {
  const stack = [{ x: 3 * TS, y: 8 * TS }, { x: 3 * TS, y: 7 * TS }]; // player 2 on top
  const topRise = (sizes) => {
    const { history } = simulatePair(ROOM, stack, (i) => [{}, { jump: i >= 20 }], 140, JUMP, { sizes });
    return Math.max(...history.map((h) => FLOOR - (h[1].y + sizes[1].h))); // its feet above the floor
  };
  // Small on big: feet from 32 px up, boosted 1.5 × 100 = 150 → clears a 5-tile wall (160 px).
  assert.ok(topRise([big, small]) > 5 * TS);
  // Big on small: feet from 24 px up, boosted 1.5 × 80 = 120 → clears a 4-tile wall, not 5.
  const bigOnSmall = topRise([small, big]);
  assert.ok(bigOnSmall > 4 * TS && bigOnSmall < 5 * TS, `${bigOnSmall}`);
});

test('a big carrier rocks its rider less than a small one when it stops', () => {
  const stack = [{ x: 3 * TS, y: 8 * TS }, { x: 3 * TS, y: 7 * TS }];
  const peakLean = (sizes) => {
    const { history } = simulatePair(ROOM, stack, (i) => [{ moveX: i < 60 ? 1 : 0 }, {}], 140, JUMP, {
      sizes,
      wobble: wobbleParams(WOBBLE),
    });
    return Math.max(...history.map((h) => Math.abs(h[1].lean)));
  };
  const onBig = peakLean([big, small]);
  const onSmall = peakLean([small, big]);
  assert.ok(onBig < onSmall, `on big ${onBig.toFixed(2)}, on small ${onSmall.toFixed(2)}`);
  assert.ok(onSmall < 1, 'a plain stop still never tips the rider off');
});

test('pull-ups work both ways round, up a 4-tile wall', () => {
  // A plateau 4 tiles high from column 8; the helper on top holds down, the climber jumps.
  const rows = Array.from({ length: 10 }, (_, r) => {
    let row = '';
    for (let c = 0; c < 20; c++) row += c === 0 || c === 19 || r === 9 || (c >= 8 && r >= 5) ? '#' : '.';
    return row;
  });
  for (const [climber, helper] of [[small, big], [big, small]]) {
    const starts = [{ x: 7 * TS, y: 8 * TS }, { x: 9 * TS, y: 4 * TS }]; // climber at the wall, helper on the plateau
    const { history } = simulatePair(rows, starts, (i) => [{ jump: i >= 5 }, { down: true }], 120, JUMP, { sizes: [climber, helper] });
    const end = history.at(-1)[0];
    assert.ok(history.some((h) => h[0].pulled), `${climber.name} climber was pulled up`);
    assert.ok(end.onGround && end.y + climber.h === 5 * TS, `${climber.name} climber ended at y ${end.y}`);
  }
});

test('spawns and respawns: a smaller square stands centred on the tile floor', () => {
  assert.deepEqual(placeOnTile({ x: 64, y: 96 }, small, TS), { x: 68, y: 104 });
  assert.deepEqual(placeOnTile({ x: 64, y: 96 }, big, TS), { x: 64, y: 96 });
});

test('the size choice is remembered, cycles both ways, and tells listeners', () => {
  const saved = new Map();
  const storage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) };
  const store = new SizeStore(storage);
  assert.equal(store.mode, 'equal');
  const seen = [];
  store.onChange((m) => seen.push(m.id));
  assert.equal(store.cycle(1).id, 'p1-big');
  assert.equal(store.cycle(1).id, 'p2-big');
  assert.equal(store.cycle(1).id, 'equal', 'wraps');
  assert.equal(store.cycle(-1).id, 'p2-big');
  assert.deepEqual(seen, ['p1-big', 'p2-big', 'equal', 'p2-big']);
  assert.equal(saved.get(SIZE_STORAGE_KEY), 'p2-big');
  assert.equal(new SizeStore(storage).mode, 'p2-big', 'remembered');
  assert.equal(new SizeStore({ getItem: () => 'junk', setItem() {} }).mode, 'equal');
  assert.equal(new SizeStore(null).mode, 'equal');
});

test('the lobby switch: a joined player pressing left or right cycles the sizes, once per press', () => {
  const prev = [0, 0];
  const press = (x1, x2, joined = [true, true]) => sizeCycleDirection(prev, [{ moveX: x1 }, { moveX: x2 }], joined);
  assert.equal(press(0, 0), 0);
  assert.equal(press(1, 0), 1, 'player 1 presses right');
  assert.equal(press(1, 0), 0, 'holding does not repeat');
  assert.equal(press(0, 0), 0);
  assert.equal(press(0, -1), -1, 'player 2 presses left');
  assert.equal(press(0, 0), 0);
  assert.equal(press(1, 0, [false, true]), 0, 'a player who has not joined cannot change it');
  assert.equal(press(0.3, 0), 0, 'a light tilt of the stick does not count');
});
