import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GamepadDevice,
  applyDeadzone,
  connectedGamepadIndices,
} from '../src/input/GamepadDevice.js';
import { neutralSample } from '../src/input/actions.js';

// Minimal stand-in for the browser Gamepad object (standard layout).
function fakePad({ axes = [0, 0, 0, 0], pressed = [], values = {}, connected = true } = {}) {
  const buttons = Array.from({ length: 17 }, (_, i) => ({
    pressed: pressed.includes(i),
    value: values[i] ?? (pressed.includes(i) ? 1 : 0),
  }));
  return { connected, axes, buttons };
}

function deviceWith(pad, index = 0) {
  const pads = [null, null, null, null];
  pads[index] = pad;
  return new GamepadDevice(index, () => pads);
}

test('a neutral pad produces a neutral sample', () => {
  assert.deepEqual(deviceWith(fakePad()).sample(), neutralSample());
});

test('maps A, Back and Start to jump, restart and pause', () => {
  const s = deviceWith(fakePad({ pressed: [0, 8, 9] })).sample();
  assert.equal(s.jump, true);
  assert.equal(s.restart, true);
  assert.equal(s.pause, true);
  assert.equal(s.down, false);
});

test('d-pad left and right give full movement', () => {
  assert.equal(deviceWith(fakePad({ pressed: [14] })).sample().moveX, -1);
  assert.equal(deviceWith(fakePad({ pressed: [15] })).sample().moveX, 1);
  assert.equal(deviceWith(fakePad({ pressed: [14, 15] })).sample().moveX, 0);
});

test('the d-pad overrides the stick', () => {
  assert.equal(deviceWith(fakePad({ axes: [-1, 0], pressed: [15] })).sample().moveX, 1);
});

test('the stick ignores the dead zone and is rescaled outside it', () => {
  assert.equal(deviceWith(fakePad({ axes: [0.2, 0] })).sample().moveX, 0);
  assert.equal(deviceWith(fakePad({ axes: [1, 0] })).sample().moveX, 1);
  assert.equal(deviceWith(fakePad({ axes: [-1, 0] })).sample().moveX, -1);
  const half = deviceWith(fakePad({ axes: [0.625, 0] })).sample().moveX;
  assert.ok(Math.abs(half - 0.5) < 1e-9, `expected 0.5, got ${half}`);
});

test('down comes from the d-pad or from pushing the stick down', () => {
  assert.equal(deviceWith(fakePad({ pressed: [13] })).sample().down, true);
  assert.equal(deviceWith(fakePad({ axes: [0, 0.8] })).sample().down, true);
  assert.equal(deviceWith(fakePad({ axes: [0, 0.3] })).sample().down, false);
  assert.equal(deviceWith(fakePad({ axes: [0, -0.9] })).sample().down, false);
});

test('analog button values above the threshold count as pressed', () => {
  assert.equal(deviceWith(fakePad({ values: { 0: 0.8 } })).sample().jump, true);
  assert.equal(deviceWith(fakePad({ values: { 0: 0.2 } })).sample().jump, false);
});

test('a disconnected or missing pad is neutral and reports not connected', () => {
  const gone = deviceWith(fakePad({ connected: false, pressed: [0] }));
  assert.equal(gone.connected, false);
  assert.deepEqual(gone.sample(), neutralSample());
  const missing = new GamepadDevice(2, () => [null, null, null, null]);
  assert.equal(missing.connected, false);
  assert.equal(missing.anyButtonPressed(), false);
});

test('anyButtonPressed detects any button, for joining', () => {
  assert.equal(deviceWith(fakePad()).anyButtonPressed(), false);
  assert.equal(deviceWith(fakePad({ pressed: [3] })).anyButtonPressed(), true);
});

test('each device reads its own pad index', () => {
  const pads = [fakePad({ pressed: [0] }), fakePad({ pressed: [9] })];
  const p1 = new GamepadDevice(0, () => pads);
  const p2 = new GamepadDevice(1, () => pads);
  assert.equal(p1.sample().jump, true);
  assert.equal(p1.sample().pause, false);
  assert.equal(p2.sample().jump, false);
  assert.equal(p2.sample().pause, true);
  assert.equal(p1.id, 'gamepad:0');
  assert.equal(p2.label, 'Gamepad 2');
});

test('applyDeadzone', () => {
  assert.equal(applyDeadzone(0.1, 0.25), 0);
  assert.equal(applyDeadzone(-0.25, 0.25), 0);
  assert.equal(applyDeadzone(1, 0.25), 1);
  assert.equal(applyDeadzone(-1.2, 0.25), -1);
});

test('connectedGamepadIndices skips empty and disconnected entries', () => {
  const pads = [null, fakePad(), fakePad({ connected: false }), fakePad()];
  assert.deepEqual(connectedGamepadIndices(() => pads), [1, 3]);
});
