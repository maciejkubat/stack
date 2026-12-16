// US-2.4: stack stability. The top square leans when its partner changes
// speed sharply, warns, and falls off past the threshold; in the real physics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WOBBLE } from '../src/config.js';
import { createWobbleState, isWarning, updateWobble, wobbleParams } from '../src/gameplay/wobble.js';
import { overlapping, simulatePair } from './pairSim.js';

const P = wobbleParams(WOBBLE);
const W = 60;
const FLOOR = ['#'.repeat(W), ...Array.from({ length: 4 }, () => '#' + '.'.repeat(W - 2) + '#'), '#'.repeat(W)];
// A wall at column 30 on the bottom row.
const WALL = FLOOR.map((r, i) => (i === 4 ? r.slice(0, 30) + '#' + r.slice(31) : r));
// Player 1 standing on player 2, mid-floor. Both orders of adding the squares.
const STACKS = {
  'top added first': { starts: [{ x: 320, y: 96 }, { x: 320, y: 128 }], top: 0, bottom: 1 },
  'bottom added first': { starts: [{ x: 320, y: 128 }, { x: 320, y: 96 }], top: 1, bottom: 0 },
};

/** Drives the bottom square; returns per-step [top, bottom] plus the top's lean, warning and falls. */
function drive(stack, bottomInput, steps, map = FLOOR, wobble = P) {
  const { history, players } = simulatePair(
    map,
    stack.starts,
    (i, b) => {
      const inputs = [{}, {}];
      inputs[stack.bottom] = bottomInput(i, b[stack.bottom]);
      return inputs;
    },
    steps,
    undefined,
    { wobble },
  );
  const top = history.map((h) => h[stack.top]);
  const bottom = history.map((h) => h[stack.bottom]);
  const peak = Math.max(...top.map((s) => Math.abs(s.lean)));
  const fell = top.findIndex((s) => s.dismounting);
  return { history, top, bottom, peak, fell, players };
}
const shake = (n) => (i) => ({ moveX: Math.floor(i / n) % 2 ? -1 : 1 });

for (const [order, stack] of Object.entries(STACKS)) {
  test(`(${order}) T-2.4.1: starting tips the top square back, stopping tips it forward`, () => {
    const start = drive(stack, () => ({ moveX: 1 }), 20);
    assert.ok(Math.min(...start.top.map((s) => s.lean)) < -0.3, 'leans left as the stack sets off right');
    const stop = drive(stack, (i) => ({ moveX: i < 60 ? 1 : 0 }), 90);
    assert.ok(Math.max(...stop.top.slice(60).map((s) => s.lean)) > 0.4, 'leans right as it stops');
  });

  test(`(${order}) T-2.4.5 targets: a start or stop leans about halfway, a reversal nearly falls, none fall`, () => {
    const cases = {
      start: [() => ({ moveX: 1 }), 40, FLOOR, [0.35, 0.45]],
      stop: [(i) => ({ moveX: i < 60 ? 1 : 0 }), 140, FLOOR, [0.4, 0.55]],
      'half-speed stop': [(i) => ({ moveX: i < 60 ? 0.5 : 0 }), 140, FLOOR, [0.15, 0.3]],
      'full reversal': [(i) => ({ moveX: i < 60 ? 1 : -1 }), 140, FLOOR, [0.75, 0.95]],
      'into a wall at full speed': [() => ({ moveX: 1 }), 300, WALL, [0.35, 0.55]],
      'walking carry hop': [(i) => ({ moveX: 1, jump: i === 40 }), 120, FLOOR, [0, 0.5]],
    };
    for (const [name, [input, steps, map, [lo, hi]]] of Object.entries(cases)) {
      const r = drive(stack, input, steps, map);
      assert.ok(r.peak >= lo && r.peak <= hi, `${name}: peak ${r.peak.toFixed(2)} not in ${lo}..${hi}`);
      assert.equal(r.fell, -1, `${name}: fell`);
    }
  });

  test(`(${order}) stopping and turning back, after any pause, never knocks the top square off`, () => {
    for (let pause = 0; pause <= 40; pause += 1) {
      const r = drive(stack, (i) => ({ moveX: i < 60 ? 1 : i < 60 + pause ? 0 : -1 }), 200);
      assert.equal(r.fell, -1, `pause ${pause}`);
    }
  });

  test(`(${order}) T-2.4.4: shaking back and forth in time with the wobble knocks it off, to the side it leans`, () => {
    const r = drive(stack, shake(18), 360);
    assert.ok(r.fell > 0, 'never fell');
    const leanBefore = r.top[r.fell - 1].lean;
    const after = r.top[r.fell + 20];
    const b = r.bottom[r.fell + 20];
    assert.equal(Math.sign(after.x - b.x), Math.sign(leanBefore), 'fell to the side it leaned');
    // Off and clear of its partner, back on the floor. They pass through each
    // other only while it drops off (as when dropping off on purpose).
    const landed = r.top.slice(r.fell).find((s) => s.onGround && s.groundBody === null);
    assert.ok(landed, 'landed on the floor');
    for (const h of r.history) if (!h[stack.top].dismounting) assert.equal(overlapping(h), false);
  });

  test(`(${order}) fair: every fall comes after at least ${WOBBLE.minWarning} s of the warning cue`, () => {
    let falls = 0;
    for (let n = 4; n <= 40; n++) {
      const r = drive(stack, shake(n), 360);
      if (r.fell < 0) continue;
      falls++;
      const cueOn = r.top.findIndex((s) => s.warning !== null);
      assert.ok(cueOn >= 0 && (r.fell - cueOn) / 60 >= WOBBLE.minWarning - 1e-9, `shake every ${n}: cue at ${cueOn}, fell at ${r.fell}`);
      // And the cue stayed on continuously until the fall.
      assert.ok(r.top.slice(cueOn, r.fell).every((s) => s.warning !== null), `shake every ${n}: cue flickered off`);
    }
    assert.ok(falls >= 5, 'shaking in time with the wobble should knock it off');
  });

  test(`(${order}) a wall on the side it leans holds it on, teetering`, () => {
    // The bottom square stands against a wall on its right; the top leans right.
    const against = { starts: stack.starts.map((s) => ({ x: 30 * 32 - 32, y: s.y })), top: stack.top, bottom: stack.bottom };
    const r = drive(against, (i) => ({ moveX: Math.floor(i / 18) % 2 ? 1 : -1 }), 360, WALL);
    assert.ok(r.top.every((s) => !s.dismounting || s.x < r.bottom[0].x), 'fell into the wall');
  });
}

test('without wobble settings the stack never leans (as before US-2.4)', () => {
  const r = drive(STACKS['top added first'], shake(18), 360, FLOOR, null);
  assert.equal(r.peak, 0);
  assert.equal(r.fell, -1);
});

test('the lean resets once the square is off its partner, and the cue with it', () => {
  const state = createWobbleState();
  Object.assign(state, { lean: 0.8, rate: 2, partnerVx: 100, warning: 0.2 });
  assert.equal(updateWobble({ groundBody: null }, state, P, 1 / 60), 0);
  assert.deepEqual(state, createWobbleState());
  assert.equal(isWarning(state), false);
});

test('a wobble dies away: a stop is upright again within 1.5 s', () => {
  const r = drive(STACKS['top added first'], (i) => ({ moveX: i < 60 ? 1 : 0 }), 60 + 90);
  assert.ok(Math.abs(r.top.at(-1).lean) < 0.05, `still leaning ${r.top.at(-1).lean.toFixed(3)}`);
});

test('wobble settings are checked', () => {
  assert.throws(() => wobbleParams({ ...WOBBLE, period: 0 }), /period/);
  assert.throws(() => wobbleParams({ ...WOBBLE, damping: 1 }), /damping/);
  assert.throws(() => wobbleParams({ ...WOBBLE, warnAt: 1 }), /warnAt/);
  assert.throws(() => wobbleParams({ ...WOBBLE, minWarning: -1 }), /minWarning/);
});
