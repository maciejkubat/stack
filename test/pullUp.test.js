// US-2.6: pulling the partner up onto a ledge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PULL_UP } from '../src/config.js';
import { simulatePair, overlapping, TS } from './pairSim.js';

const FLOOR_Y = 8 * TS; // a square standing on the floor (floor top at row 9)
const WALL_COL = 8; // the plateau starts at column 8 and runs right

/** A room with a plateau `tiles` high from column 8 rightwards. */
function plateau(tiles, extra = () => null) {
  const rows = [];
  for (let r = 0; r < 10; r++) {
    let row = '';
    for (let c = 0; c < 20; c++) {
      const wall = c === 0 || c === 19 || r === 9 || (c >= WALL_COL && r >= 9 - tiles);
      row += extra(c, r) ?? (wall ? '#' : '.');
    }
    rows.push(row);
  }
  return rows;
}

const topY = (tiles) => (9 - tiles) * TS - TS; // a square standing on the plateau
const CLIMBER = { x: (WALL_COL - 1) * TS, y: FLOOR_Y }; // flush against the wall
const EDGE_X = WALL_COL * TS; // where the climber lands
const helperAt = (tiles, col = WALL_COL + 1) => ({ x: col * TS, y: topY(tiles) });

/**
 * Helper holds down throughout; climber holds jump from step 5. `climberMoveX`
 * is held only while the climber is being lifted (its gravity is off then).
 */
function attempt({ tiles = 4, helper, climber = CLIMBER, helperDown = true, climberMoveX = 0, lines, steps = 90, order = 'climber first' } = {}) {
  const h = helper ?? helperAt(tiles);
  const starts = order === 'climber first' ? [climber, h] : [h, climber];
  const [c, k] = order === 'climber first' ? [0, 1] : [1, 0];
  const script = (i, bodies) => {
    const inputs = [];
    const lifting = bodies[c].gravityScale === 0;
    inputs[c] = { jump: i >= 5, moveX: lifting ? climberMoveX : 0 };
    inputs[k] = { down: helperDown };
    return inputs;
  };
  const { history } = simulatePair(lines ?? plateau(tiles), starts, script, steps);
  return history.map((step) => [step[c], step[k]]); // [climber, helper]
}

const pulledUp = (history, tiles) => {
  const [climber] = history.at(-1);
  return climber.y === topY(tiles) && climber.x === EDGE_X && climber.onGround;
};

for (const order of ['climber first', 'helper first']) {
  test(`(${order}) a partner jumping against a 4-tile wall is pulled up beside the helper`, () => {
    const history = attempt({ order });
    assert.ok(pulledUp(history, 4), `ended at ${JSON.stringify(history.at(-1)[0])}`);
    const [, helper] = history.at(-1);
    assert.deepEqual([helper.x, helper.y], [helperAt(4).x, topY(4)], 'the helper did not move');
    for (const step of history) assert.equal(overlapping(step), false);
  });
}

test('a 3-tile wall works too', () => {
  assert.ok(pulledUp(attempt({ tiles: 3 }), 3));
});

test('a 5-tile wall is out of reach, like the boosted jump', () => {
  const history = attempt({ tiles: 5 });
  assert.ok(history.every(([c]) => !c.pulled), 'started a pull-up');
  assert.equal(history.at(-1)[0].y, FLOOR_Y, 'still on the floor');
});

test('no pull-up unless the helper holds down', () => {
  const history = attempt({ helperDown: false });
  assert.ok(history.every(([c]) => !c.pulled));
  assert.equal(history.at(-1)[0].y, FLOOR_Y);
});

test('the helper may stand up to two squares back from the edge, not three', () => {
  assert.ok(pulledUp(attempt({ helper: helperAt(4, WALL_COL + 2) }), 4), 'two squares back works');
  const far = attempt({ helper: helperAt(4, WALL_COL + 3) });
  assert.ok(far.every(([c]) => !c.pulled), 'three squares back is too far');
});

// Where people actually stand: these all failed before the pull-up was made
// forgiving (the helper had to be exactly one square back).
const HUMAN_LIKE = [
  ['the helper right at the edge', WALL_COL * TS, CLIMBER.x, 0],
  ['the helper hanging over the edge', WALL_COL * TS - 12, CLIMBER.x, 0],
  ['the helper hanging far over the edge', WALL_COL * TS - 28, CLIMBER.x - 36, 1],
  ['the climber walking into the wall as it jumps', WALL_COL * TS, CLIMBER.x - 36, 1],
  ['the climber 12 px from the wall', WALL_COL * TS, CLIMBER.x - 12, 0],
];
for (const [label, helperX, climberX, climberMoveX] of HUMAN_LIKE) {
  test(`pulled up with ${label}; the helper steps back if in the way`, () => {
    const script = (i) => [{ jump: i >= 10, moveX: climberMoveX }, { down: true }];
    const { history } = simulatePair(plateau(4), [{ x: climberX, y: FLOOR_Y }, { x: helperX, y: topY(4) }], script, 150);
    const [climber, helper] = history.at(-1);
    assert.deepEqual([climber.x, climber.y, climber.onGround], [EDGE_X, topY(4), true], 'pulled up onto the edge');
    assert.ok(helper.x >= EDGE_X + TS, 'the helper made room');
    for (const step of history) assert.equal(overlapping(step), false);
  });
}

test('the climber must be up against the wall', () => {
  const history = attempt({ climber: { x: (WALL_COL - 3) * TS, y: FLOOR_Y } });
  assert.ok(history.every(([c]) => !c.pulled));
});

test('no pull-up if something blocks the way up', () => {
  // A tile over the climber, at ledge height: the lift up the wall face is blocked.
  const lines = plateau(4, (c, r) => (c === WALL_COL - 1 && r === 9 - 4 - 1 ? '#' : null));
  const history = attempt({ lines });
  assert.ok(history.every(([c]) => !c.pulled));
});

test('the lift is quick, never enters terrain, and ignores the climber\'s input', () => {
  const tiles = 4;
  const lines = plateau(tiles);
  const history = attempt({ climberMoveX: -1 }); // holding away from the wall during the lift
  const lifting = history.filter(([c]) => c.pulled).length;
  assert.ok(lifting > 0 && lifting <= 30, `lift took ${lifting} steps`);
  for (const [c] of history) {
    const c0 = Math.floor(c.x / TS);
    const c1 = Math.ceil((c.x + 32) / TS) - 1;
    const r0 = Math.floor(c.y / TS);
    const r1 = Math.ceil((c.y + 32) / TS) - 1;
    for (let r = r0; r <= r1; r++) for (let col = c0; col <= c1; col++) assert.notEqual(lines[r][col], '#', 'climber inside terrain');
  }
  assert.ok(pulledUp(history, tiles), 'holding away did not stop the lift');
});

test('the full co-op move: boost the top player over a 4-tile wall, then they pull the other up', () => {
  const tiles = 4;
  // B (index 0) stands against the wall; A (index 1) on B.
  const starts = [CLIMBER, { x: CLIMBER.x, y: FLOOR_Y - TS }];
  let phase = 'boost';
  const script = (i, [b, a]) => {
    if (phase === 'boost') {
      if (a.onGround && !a.groundBody && a.y === topY(tiles)) phase = 'walk';
      return [{}, { jump: i >= 5, moveX: i >= 5 ? 1 : 0 }];
    }
    if (phase === 'walk') {
      // A walks to one square back from the edge, then reaches down.
      if (a.x >= EDGE_X + TS && a.x <= EDGE_X + 2 * TS && Math.abs(a.vx) < 1) phase = 'pull';
      return [{}, { moveX: a.x < EDGE_X + TS + 8 ? 1 : 0 }];
    }
    return [{ jump: true }, { down: true }];
  };
  const { history } = simulatePair(plateau(tiles), starts, script, 300);
  const [b, a] = history.at(-1);
  assert.equal(phase, 'pull', `stuck in phase ${phase}`);
  assert.equal(a.y, topY(tiles), 'A is on the plateau');
  assert.equal(b.y, topY(tiles), 'B was pulled up onto the plateau');
  assert.equal(overlapping(history.at(-1)), false);
});

test('pull-up reach matches the configured value', () => {
  assert.equal(PULL_UP.reach, 24);
});
