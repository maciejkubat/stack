// US-2.3: dismounting (dropping off the partner with down + jump).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JUMP } from '../src/config.js';
import { MAX_DISMOUNT_STEPS } from '../src/gameplay/dismount.js';
import { simulatePair, overlapping, TS } from './pairSim.js';

const ROOM = ['#..............#', ...Array(8).fill('#..............#'), '################'];
const FLOOR_Y = 8 * TS;
const BOTTOM = { x: 6 * TS, y: FLOOR_Y };
const TOP = { x: 6 * TS, y: FLOOR_Y - TS };

// The top square presses down + jump on step `at` (and holds down), optionally
// holding a direction; the bottom square follows `bottom` input.
function dropOff({ at = 5, moveX = 0, bottom = () => ({}), starts = [BOTTOM, TOP], lines = ROOM, steps = 60 } = {}) {
  const script = (i) => [bottom(i), { down: i >= at && i < at + 3, jump: i === at, moveX: i >= at ? moveX : 0 }];
  return simulatePair(lines, starts, script, steps);
}

// T-2.3.1: down + jump drops the top square off its partner.

test('down + jump drops the top square off beside its partner, onto the floor', () => {
  const { history } = dropOff();
  const [bottom, top] = history.at(-1);
  assert.equal(top.groundBody, null, 'no longer on the partner');
  assert.equal(top.y, FLOOR_Y, 'on the floor');
  assert.equal(top.onGround, true);
  // Beside the partner: clear of them, overshooting by at most one step's travel.
  const apart = Math.abs(top.x - bottom.x);
  assert.ok(apart >= 32 && apart < 37, `${apart.toFixed(1)} px apart`);
});

test('dropping off never goes up (it is not a jump)', () => {
  const { history } = dropOff();
  for (const h of history) assert.ok(h[1].y >= TOP.y, `rose to y ${h[1].y}`);
});

test('the jump press used for dropping off does not also jump, now or on landing', () => {
  // Jump stays held after the press: still no jump.
  const script = (i) => [{}, { down: i >= 5 && i < 8, jump: i >= 5 }];
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], script, 90);
  for (const h of history) assert.ok(h[1].vy >= 0, 'jumped');
  assert.equal(history.at(-1)[1].y, FLOOR_Y);
});

test('drops off toward the held direction', () => {
  for (const dir of [1, -1]) {
    const { history } = dropOff({ moveX: dir });
    const [bottom, top] = history.at(-1);
    assert.equal(Math.sign(top.x - bottom.x), dir, `held ${dir}`);
  }
});

test('with no direction held, drops off the side it already hangs over', () => {
  for (const dir of [1, -1]) {
    const starts = [BOTTOM, { x: 6 * TS + dir * 10, y: FLOOR_Y - TS }];
    const { history } = dropOff({ starts });
    const [bottom, top] = history.at(-1);
    assert.equal(Math.sign(top.x - bottom.x), dir);
  }
});

test('with no direction held, drops off behind a walking partner, who walks on', () => {
  for (const dir of [1, -1]) {
    const { history } = dropOff({ at: 20, bottom: (i) => ({ moveX: i >= 5 && i < 40 ? dir : 0 }) });
    const off = history.findIndex((h, i) => i > 20 && h[1].groundBody === null);
    assert.ok(off > 0);
    assert.equal(Math.sign(history[off][1].x - history[off][0].x), -dir, 'dropped off the back');
    // They may only overlap during the brief pass-through (T-2.3.2).
    for (const h of history) if (!h[1].dismounting) assert.equal(overlapping(h), false);
  }
});

test('next to a wall, drops off the side with room, even if the wall side is held', () => {
  // Stack against the right wall (column 15 is wall, so x 448 is flush).
  const starts = [{ x: 14 * TS, y: FLOOR_Y }, { x: 14 * TS, y: FLOOR_Y - TS }];
  const { history } = dropOff({ starts, moveX: 1 });
  const [bottom, top] = history.at(-1);
  assert.ok(top.x <= bottom.x - 32 && top.x > bottom.x - 37, 'dropped off the left, beside the partner');
  assert.equal(top.y, FLOOR_Y);
});

test('with no room on either side, nothing happens and it does not jump', () => {
  // A 1-tile-wide shaft, 2 tiles deep: the stack exactly fits.
  const shaft = ROOM.map((row, r) => (r >= 7 ? row.slice(0, 5) + '#.#' + row.slice(8) : row));
  const starts = [{ x: 6 * TS, y: FLOOR_Y }, { x: 6 * TS, y: FLOOR_Y - TS }];
  const { history } = dropOff({ starts, lines: shaft });
  for (const h of history.slice(3)) {
    assert.equal(h[1].groundBody, 0, 'still on the partner');
    assert.ok(h[1].vy >= 0, 'jumped');
  }
});

test('down + jump on the floor is an ordinary jump', () => {
  const script = (i) => [{}, { down: i >= 5, jump: i >= 5 }];
  const { history } = simulatePair(ROOM, [BOTTOM, { x: 9 * TS, y: FLOOR_Y }], script, 90);
  const rise = FLOOR_Y - Math.min(...history.map((h) => h[1].y));
  assert.ok(Math.abs(rise - JUMP.height) < 0.5, `rose ${rise.toFixed(1)} px`);
});

test('a dismount is quick: off the partner within 10 steps', () => {
  const { history } = dropOff({ at: 5 });
  const off = history.findIndex((h, i) => i >= 5 && h[1].groundBody === null);
  assert.ok(off - 5 <= 10, `took ${off - 5} steps`);
});

// T-2.3.2: the pass-through window, so the square falls off cleanly.

function tilesOverlapped(lines, b) {
  const c0 = Math.floor(b.x / TS);
  const c1 = Math.ceil((b.x + 32) / TS) - 1;
  const r0 = Math.floor(b.y / TS);
  const r1 = Math.ceil((b.y + 32) / TS) - 1;
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (lines[r]?.[c] === '#') return true;
  return false;
}

test('the square starts falling straight away instead of sliding along the top first', () => {
  const { history } = dropOff({ at: 5 });
  assert.ok(history[5][1].y > TOP.y, 'already dropping on the first dismount step');
  assert.equal(history[5][1].groundBody, null);
});

test('the pass-through window is short and they never overlap after it', () => {
  const { history } = dropOff({ at: 5 });
  const windowSteps = history.filter((h) => h[1].dismounting).length;
  assert.ok(windowSteps > 0 && windowSteps <= 10, `${windowSteps} steps`);
  const end = history.findIndex((h, i) => i > 5 && !h[1].dismounting);
  for (const h of history.slice(end)) assert.equal(overlapping(h), false);
});

test('the dropping square never goes into terrain, and lands flush', () => {
  for (const moveX of [0, 1, -1]) {
    const { history } = dropOff({ moveX });
    for (const h of history) assert.equal(tilesOverlapped(ROOM, h[1]), false);
    assert.equal(history.at(-1)[1].y, FLOOR_Y);
  }
});

test('a partner walking the same way as the drop does not catch the square again', () => {
  // Partner walks right; the top holds right too (so it drops off the front).
  const { history } = dropOff({ at: 20, moveX: 1, bottom: (i) => ({ moveX: i >= 5 ? 1 : 0 }), steps: 50 });
  const end = history.findIndex((h, i) => i > 20 && !h[1].dismounting);
  assert.ok(end > 0, 'the dismount finished');
  for (const h of history.slice(end)) assert.notEqual(h[1].groundBody, 0, 'landed back on the partner');
  for (const h of history.slice(end)) assert.equal(overlapping(h), false);
});

test('a partner jumping as the square drops off does not lift it', () => {
  const { history } = dropOff({ at: 5, bottom: (i) => ({ jump: i === 5 }) });
  for (const h of history.slice(5)) assert.ok(h[1].y >= TOP.y, 'the dropping square was lifted');
});

test('if pinned so it cannot clear its partner, it ends up back on top, not inside them', () => {
  // The stack walks right toward the right wall (x 480). When there is just
  // 48 px of room beyond the partner, the top drops off toward the wall:
  // it reaches the wall before it is clear, and the walking partner keeps
  // coming, so it is pinned until the safety net puts it back on top.
  let pressedAt = null;
  const script = (i, [bottom]) => {
    const room = 15 * TS - (bottom.x + 32);
    if (pressedAt === null && i > 5 && room <= 48) pressedAt = i;
    const dropping = pressedAt !== null && i < pressedAt + 3;
    return [{ moveX: i >= 3 ? 1 : 0 }, { down: dropping, jump: i === pressedAt, moveX: pressedAt !== null ? 1 : 0 }];
  };
  const starts = [{ x: 4 * TS, y: FLOOR_Y }, { x: 4 * TS, y: FLOOR_Y - TS }];
  const { history } = simulatePair(ROOM, starts, script, 150);
  assert.ok(pressedAt !== null, 'dropped off near the wall');
  const windowSteps = history.filter((h) => h[1].dismounting).length;
  assert.equal(windowSteps, MAX_DISMOUNT_STEPS, `really pinned (window of ${windowSteps} steps)`);
  const last = history.at(-1);
  assert.equal(last[1].dismounting, false);
  assert.equal(last[1].groundBody, 0, 'back on top of the partner');
  assert.equal(overlapping(last), false, 'still overlapping at the end');
});

// T-2.3.3: the bottom square is not nudged by a dismount: from the moment the
// top square starts dropping off, the bottom one moves exactly as if its
// partner had vanished.

/** The bottom square alone, from its state at step `from`, with the same input. */
function aloneFrom(history, from, bottomScript, steps) {
  const b = history[from - 1][0];
  const start = { x: b.x, y: b.y, vx: b.vx, vy: b.vy };
  // A new body only learns it is on the ground after its first step; copy
  // the real square's ground state so both start from the same state.
  const script = (i, bodies) => {
    if (i === 0) bodies[0].onGround = b.onGround;
    return [bottomScript(from + i)];
  };
  const { history: alone } = simulatePair(ROOM, [start], script, steps);
  return alone.map((h) => h[0]);
}

for (const [order, topFirst] of [
  ['bottom added first', false],
  ['top added first', true],
]) {
  const starts = topFirst ? [TOP, BOTTOM] : [BOTTOM, TOP];
  const [b, t] = topFirst ? [1, 0] : [0, 1];
  const run = (bottomScript, at = 20, steps = 70) => {
    const script = (i) => {
      const inputs = [{}, {}];
      inputs[b] = bottomScript(i);
      inputs[t] = { down: i >= at && i < at + 3, jump: i === at };
      return inputs;
    };
    return simulatePair(ROOM, starts, script, steps).history.map((h) => [h[b], h[t]]);
  };

  test(`not nudged (${order}): a standing partner does not move at all`, () => {
    const history = run(() => ({}));
    const rest = history[19][0];
    for (const h of history.slice(19)) {
      assert.deepEqual([h[0].x, h[0].y, h[0].vx, h[0].vy], [rest.x, rest.y, rest.vx, rest.vy]);
    }
  });

  test(`not nudged (${order}): a walking partner moves exactly as if alone from the drop on`, () => {
    const walk = (i) => ({ moveX: i >= 5 ? 1 : 0 });
    const history = run(walk);
    const alone = aloneFrom(history, 20, walk, 50);
    alone.forEach((a, k) => {
      const h = history[20 + k][0];
      assert.equal(h.x, a.x, `step ${20 + k}: x ${h.x} vs alone ${a.x}`);
      assert.equal(h.vx, a.vx, `step ${20 + k}: vx ${h.vx} vs alone ${a.vx}`);
    });
  });

  test(`not nudged (${order}): a partner jumping on the drop step gets an ordinary jump, not a carrying hop`, () => {
    // Held, so an ordinary full jump (a one-step press would be a tap).
    const history = run((i) => ({ jump: i >= 20 }));
    const rise = FLOOR_Y - Math.min(...history.map((h) => h[0].y));
    assert.ok(Math.abs(rise - JUMP.height) < 0.5, `rose ${rise.toFixed(1)} px`);
  });
}
