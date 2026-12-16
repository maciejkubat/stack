// US-6.1: the title screen, and launch to the first level in three presses or fewer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InputManager } from '../src/input/InputManager.js';
import { KeyboardState } from '../src/input/KeyboardDevice.js';
import { Lobby } from '../src/lobby/Lobby.js';
import { Title, clearSlots } from '../src/lobby/Title.js';
import { KEYBOARD_LAYOUTS } from '../src/input/bindings.js';

function fakePad(pressed = []) {
  return {
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
  };
}

/**
 * Launch to the first level as the game runs it: the title, then the lobby,
 * a frame at a time (60 per second). `presses` is a list of [frame, press]
 * where press(keyboard, pads) presses one button (released 6 frames later).
 * Returns the frame the game started on and how many presses it took.
 */
function launch(presses, maxFrames = 600) {
  const keyboard = new KeyboardState();
  const pads = [null, null, null, null];
  const input = new InputManager({ keyboard, getGamepads: () => pads });
  const title = new Title(input);
  let lobby = null;
  let used = 0;
  for (let f = 0; f < maxFrames; f++) {
    for (const [at, press, release] of presses) {
      if (f === at) press(keyboard, pads), used++;
      if (f === at + 6) release(keyboard, pads);
    }
    input.poll();
    if (!lobby) {
      title.update();
      if (title.started) lobby = new Lobby(input);
    } else {
      lobby.update(1 / 60);
      if (lobby.started) return { frame: f, presses: used, devices: input.slots.devices.map((d) => d.id) };
    }
  }
  return { frame: null, presses: used };
}
const key = (code) => [(k) => k.handleKeyDown(code), (k) => k.handleKeyUp(code)];
const pad = (i, button) => [(k, p) => (p[i] = fakePad([button])), (k, p) => (p[i] = fakePad())];

test('T-6.1.1: any button on any device starts, and that device joins as player 1', () => {
  for (const [label, press] of [['W', key('KeyW')], ['↑', key('ArrowUp')], ['Enter', key('Enter')], ['gamepad A', pad(0, 0)]]) {
    const keyboard = new KeyboardState();
    const pads = [null, null, null, null];
    const input = new InputManager({ keyboard, getGamepads: () => pads });
    const title = new Title(input);
    input.poll();
    title.update();
    assert.equal(title.started, false, 'started with nothing pressed');
    press[0](keyboard, pads);
    input.poll();
    title.update();
    assert.equal(title.started, true, `${label} did not start`);
    assert.notEqual(input.slots.deviceFor(0), null);
    assert.equal(input.slots.deviceFor(1), null);
  }
});

test('T-6.1.1: the start press does not leak into the lobby as a leave or a second join', () => {
  // Started with R (the left half's leave key), still held in the lobby.
  const keyboard = new KeyboardState();
  const input = new InputManager({ keyboard, getGamepads: () => [] });
  const title = new Title(input);
  keyboard.handleKeyDown('KeyR');
  input.poll();
  title.update();
  const lobby = new Lobby(input);
  for (let i = 0; i < 10; i++) input.poll(), lobby.update(1 / 60);
  keyboard.handleKeyUp('KeyR');
  for (let i = 0; i < 10; i++) input.poll(), lobby.update(1 / 60);
  assert.deepEqual(lobby.devices.map((d) => d && d.id), ['keyboard:left', null]);
  assert.equal(lobby.back, false);
});

test('T-6.1.3: launch to the first level takes two presses, on the keyboard', () => {
  const run = launch([[30, ...key('KeyW')], [90, ...key('ArrowUp')]]);
  assert.equal(run.presses, 2);
  assert.ok(run.frame !== null, 'the game never started');
  assert.deepEqual(run.devices, ['keyboard:left', 'keyboard:right']);
});

test('T-6.1.3: two presses with gamepads, or mixed', () => {
  for (const presses of [
    [[30, ...pad(0, 0)], [60, ...pad(1, 0)]],
    [[30, ...pad(0, 9)], [60, ...key('KeyD')]],
  ]) {
    const run = launch(presses);
    assert.equal(run.presses, 2);
    assert.ok(run.frame !== null);
  }
});

test('T-6.1.3: no device or key order takes more than three presses', () => {
  // Every pair of starting buttons: the title press, then a different device joins.
  const left = Object.values(KEYBOARD_LAYOUTS.left.keys).flat();
  const right = Object.values(KEYBOARD_LAYOUTS.right.keys).flat();
  for (const first of left) {
    for (const second of right) {
      const run = launch([[10, ...key(first)], [40, ...key(second)]]);
      assert.ok(run.frame !== null && run.presses <= 3, `${first} then ${second}`);
    }
  }
});

test('clearSlots empties both slots (going back to the title)', () => {
  const input = new InputManager({ keyboard: new KeyboardState(), getGamepads: () => [] });
  input.assignKeyboardDefaults();
  clearSlots(input);
  assert.deepEqual(input.slots.devices, [null, null]);
});
