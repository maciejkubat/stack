// US-4.4: hold to restart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESTART, PHYSICS } from '../src/config.js';
import { createRestartHold, restartProgress, updateRestartHolds } from '../src/gameplay/restart.js';

const DT = 1 / PHYSICS.stepHz;
const HOLD_STEPS = Math.round(RESTART.holdTime * PHYSICS.stepHz);

/** Runs per-step button states ([p1, p2] booleans); returns the steps that fired. */
function run(script, holds = [createRestartHold(), createRestartHold()]) {
  const fired = [];
  script.forEach((held, step) => {
    const buttons = held.map((h) => ({ held: h }));
    if (updateRestartHolds(holds, buttons, DT, RESTART.holdTime)) fired.push(step);
  });
  return { fired, holds };
}
const repeat = (n, value) => Array.from({ length: n }, () => value);

test('the hold time fits the story: under one second', () => {
  assert.ok(RESTART.holdTime > 0 && RESTART.holdTime < 1);
  assert.equal(HOLD_STEPS, 30);
});

test('holding restart resets on exactly the hold-time step', () => {
  const { fired } = run(repeat(HOLD_STEPS + 20, [true, false]));
  assert.deepEqual(fired, [HOLD_STEPS - 1]);
});

test('either player can restart', () => {
  assert.deepEqual(run(repeat(HOLD_STEPS, [false, true])).fired, [HOLD_STEPS - 1]);
});

test('a tap, or letting go early, does nothing; the hold starts over', () => {
  const script = [...repeat(HOLD_STEPS - 1, [true, false]), [false, false], ...repeat(HOLD_STEPS - 1, [true, false])];
  assert.deepEqual(run(script).fired, []);
});

test('holding on after a restart does not restart again until let go', () => {
  const script = [...repeat(HOLD_STEPS * 3, [true, false]), [false, false], ...repeat(HOLD_STEPS, [true, false])];
  assert.deepEqual(run(script).fired, [HOLD_STEPS - 1, HOLD_STEPS * 4]);
});

test('both holding restarts once; the partner must let go too', () => {
  // Player 2 starts holding 10 steps later: their hold must not fire a
  // second restart 10 steps after the first.
  const script = repeat(HOLD_STEPS * 3, null).map((_, i) => [true, i >= 10]);
  assert.deepEqual(run(script).fired, [HOLD_STEPS - 1]);
});

test('progress fills from 0 to 1 while held, and empties when let go', () => {
  const holds = [createRestartHold(), createRestartHold()];
  run(repeat(HOLD_STEPS / 2, [true, false]), holds);
  assert.ok(Math.abs(restartProgress(holds[0], RESTART.holdTime) - 0.5) < 1e-9);
  assert.equal(restartProgress(holds[1], RESTART.holdTime), 0);
  run([[false, false]], holds);
  assert.equal(restartProgress(holds[0], RESTART.holdTime), 0);
});
