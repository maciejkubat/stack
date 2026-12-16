// Checks the real MOVEMENT config against the feel targets in docs/movement.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOVEMENT, PHYSICS } from '../src/config.js';
import { movementParams, measureFeel } from '../src/gameplay/movement.js';

const DT = 1 / PHYSICS.stepHz;
const SQUARE = 32;

test('movementParams derives accelerations from the feel settings', () => {
  const m = movementParams({
    maxSpeed: 200,
    timeToMaxSpeed: 0.1,
    stopTime: 0.05,
    turnTime: 0.04,
    airControl: 0.5,
    airStopTime: 0.4,
    carrySpeedScale: 0.5,
    dismountSpeed: 300,
  });
  assert.deepEqual(m, {
    maxSpeed: 200,
    carrySpeedScale: 0.5,
    dismountSpeed: 300,
    groundAccel: 2000,
    groundDecel: 4000,
    turnAccel: 5000,
    airAccel: 1000,
    airDecel: 500,
  });
});

test('movementParams rejects impossible settings', () => {
  assert.throws(() => movementParams({ ...MOVEMENT, stopTime: 0 }), RangeError);
  assert.throws(() => movementParams({ ...MOVEMENT, maxSpeed: -1 }), RangeError);
  assert.throws(() => movementParams({ ...MOVEMENT, airControl: 1.5 }), RangeError);
  assert.throws(() => movementParams({ ...MOVEMENT, turnTime: undefined }), RangeError);
});

const feel = measureFeel(movementParams(MOVEMENT), DT);

test(`reaches full speed within 0.12 s (measured ${feel.fullSpeed.toFixed(3)} s)`, () => {
  assert.ok(feel.fullSpeed <= 0.12);
});

test(`stops within 0.1 s (measured ${feel.stop.toFixed(3)} s)`, () => {
  assert.ok(feel.stop <= 0.1);
});

test(`slides less than half a square when stopping (measured ${feel.stopDistance.toFixed(1)} px)`, () => {
  assert.ok(feel.stopDistance < SQUARE / 2);
});

test(`reverses from full speed one way to full speed the other within 0.25 s (measured ${feel.reverse.toFixed(3)} s)`, () => {
  assert.ok(feel.reverse <= 0.25);
});

test('turning is at least as snappy as stopping', () => {
  assert.ok(MOVEMENT.turnTime <= MOVEMENT.stopTime);
});

test('air control is weaker than ground control but still steerable', () => {
  const m = movementParams(MOVEMENT);
  assert.ok(m.airAccel < m.groundAccel);
  assert.ok(m.airDecel < m.groundDecel);
  assert.ok(MOVEMENT.airControl >= 0.3);
});

test('crossing the sandbox level (28 open tiles) takes 2 to 6 seconds at full speed', () => {
  const seconds = (28 * PHYSICS.tileSize) / MOVEMENT.maxSpeed;
  assert.ok(seconds >= 2 && seconds <= 6, `${seconds.toFixed(2)} s`);
});
