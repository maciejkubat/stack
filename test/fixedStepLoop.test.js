import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FixedStepLoop } from '../src/physics/FixedStepLoop.js';

const STEP = 1000 / 60;

test('runs no step until a full step of time has accumulated', () => {
  let calls = 0;
  const loop = new FixedStepLoop({ onStep: () => calls++ });
  const { steps, alpha } = loop.advance(STEP / 2);
  assert.equal(steps, 0);
  assert.equal(calls, 0);
  assert.ok(Math.abs(alpha - 0.5) < 1e-9);
});

test('runs multiple steps for a long frame and keeps the remainder', () => {
  let calls = 0;
  const loop = new FixedStepLoop({ onStep: () => calls++ });
  const { steps, alpha } = loop.advance(STEP * 2.25);
  assert.equal(steps, 2);
  assert.equal(calls, 2);
  assert.ok(Math.abs(alpha - 0.25) < 1e-9);
});

test('always passes the same fixed dt', () => {
  const dts = new Set();
  const loop = new FixedStepLoop({ onStep: (dt) => dts.add(dt) });
  for (const d of [3, 40, 16.6, 7, 33.3, 100]) loop.advance(d);
  assert.equal(dts.size, 1);
  assert.equal([...dts][0], 1 / 60);
});

test('caps steps per frame and drops the backlog', () => {
  let calls = 0;
  const loop = new FixedStepLoop({ onStep: () => calls++, maxStepsPerFrame: 5 });
  const { steps, alpha } = loop.advance(5000);
  assert.equal(steps, 5);
  assert.equal(calls, 5);
  assert.ok(alpha >= 0 && alpha < 1);
  assert.ok(loop.droppedMs > 0);
});

test('simulation result depends only on tick count, not frame rate', () => {
  // A tiny simulation: constant gravity on a falling point.
  function run(frameDeltas) {
    const state = { y: 0, vy: 0 };
    const loop = new FixedStepLoop({
      onStep: (dt) => {
        state.vy += 900 * dt;
        state.y += state.vy * dt;
      },
    });
    for (const d of frameDeltas) loop.advance(d);
    return { tick: loop.tick, ...state };
  }

  // One second of real time at three different frame rates.
  const at30 = run(Array(30).fill(1000 / 30));
  const at60 = run(Array(60).fill(1000 / 60));
  const at144 = run(Array(144).fill(1000 / 144));

  // Floating point accumulation can land a tick short; compare at equal ticks.
  const ticks = Math.min(at30.tick, at60.tick, at144.tick);
  const replay = (n) => run(Array(n).fill(STEP));
  for (const r of [at30, at60, at144]) {
    const ref = replay(r.tick);
    assert.equal(r.y, ref.y);
    assert.equal(r.vy, ref.vy);
  }
  assert.ok(ticks >= 59);
});
