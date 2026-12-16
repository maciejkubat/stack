// US-3.4: controller disconnect detection and reconnecting.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InputManager } from '../src/input/InputManager.js';
import { KeyboardState } from '../src/input/KeyboardDevice.js';
import {
  createControllerWatch,
  isWaitingToReconnect,
  reconnectMessage,
  updateControllerWatch,
} from '../src/input/controllerWatch.js';

function fakePad(pressed = []) {
  return {
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({
      pressed: pressed.includes(i),
      value: pressed.includes(i) ? 1 : 0,
    })),
  };
}

function setup() {
  const keyboard = new KeyboardState();
  const pads = [null, null, null, null];
  const input = new InputManager({ keyboard, getGamepads: () => pads });
  const watch = createControllerWatch(2);
  return { keyboard, pads, input, watch };
}

/** One frame: poll, then update the disconnect watcher. */
function frame({ input, watch }) {
  input.poll();
  return updateControllerWatch(watch, input);
}

test('T-3.4.1: a gamepad disconnecting mid-level is detected for its player', () => {
  const env = setup();
  const { input, pads, watch } = env;
  pads[0] = fakePad();
  pads[1] = fakePad();
  input.poll();
  input.assign(0, input.gamepads.get(0));
  input.assign(1, input.gamepads.get(1));
  assert.deepEqual(frame(env), { disconnected: [], resumed: [] });
  assert.equal(isWaitingToReconnect(watch), false);

  pads[0] = null;
  assert.deepEqual(frame(env), { disconnected: [0], resumed: [] });
  assert.deepEqual(watch.waiting, [0]);
  assert.equal(isWaitingToReconnect(watch), true);
  // Stays waiting, not reported as a new disconnect every frame.
  assert.deepEqual(frame(env), { disconnected: [], resumed: [] });
});

test('T-3.4.3: reconnecting the same controller resumes the player, primed', () => {
  const env = setup();
  const { input, pads, watch } = env;
  pads[0] = fakePad();
  input.poll();
  input.assign(0, input.gamepads.get(0));
  pads[0] = null;
  frame(env);
  assert.deepEqual(watch.waiting, [0]);

  // Reconnect with a button held: it resumes but does not leak a jump press.
  pads[0] = fakePad([0]);
  const result = frame(env);
  assert.deepEqual(result, { disconnected: [], resumed: [0] });
  assert.deepEqual(watch.waiting, []);
  assert.equal(input.slots.deviceFor(0).id, 'gamepad:0');
  assert.equal(input.players[0].jump.held, true);
  assert.equal(input.players[0].jump.pressed, false, 'reconnect press is primed away');
});

test('T-3.4.3: pressing a button on another free gamepad takes over the slot', () => {
  const env = setup();
  const { input, pads, watch } = env;
  pads[0] = fakePad();
  input.poll();
  input.assign(0, input.gamepads.get(0));
  pads[0] = null;
  frame(env);
  assert.deepEqual(watch.waiting, [0]);

  // A second controller is plugged in and then A is pressed.
  pads[1] = fakePad();
  frame(env);
  pads[1] = fakePad([0]);
  const result = frame(env);
  assert.deepEqual(result, { disconnected: [], resumed: [0] });
  assert.equal(input.slots.deviceFor(0).id, 'gamepad:1');
  assert.equal(input.players[0].jump.pressed, false, 'claim press primed');
  assert.equal(isWaitingToReconnect(watch), false);
});

test('T-3.4.3: a free keyboard half can take over a disconnected player slot', () => {
  const env = setup();
  const { input, keyboard, pads, watch } = env;
  pads[0] = fakePad();
  input.poll();
  input.assign(0, input.gamepads.get(0));
  input.assign(1, input.keyboardHalves[0]);
  pads[0] = null;
  frame(env);
  assert.deepEqual(watch.waiting, [0]);
  // The free right keyboard half presses jump (ArrowUp).
  keyboard.handleKeyDown('ArrowUp');
  const result = frame(env);
  assert.deepEqual(result, { disconnected: [], resumed: [0] });
  assert.equal(input.slots.deviceFor(0).id, 'keyboard:right');
  assert.equal(input.slots.deviceFor(1).id, 'keyboard:left');
});

test('both players can disconnect and reconnect independently', () => {
  const env = setup();
  const { input, pads, watch } = env;
  pads[0] = fakePad();
  pads[1] = fakePad();
  input.poll();
  input.assign(0, input.gamepads.get(0));
  input.assign(1, input.gamepads.get(1));
  pads[0] = null;
  pads[1] = null;
  assert.deepEqual(frame(env), { disconnected: [0, 1], resumed: [] });
  assert.deepEqual(watch.waiting, [0, 1]);
  pads[1] = fakePad();
  assert.deepEqual(frame(env), { disconnected: [], resumed: [1] });
  assert.deepEqual(watch.waiting, [0]);
  pads[0] = fakePad();
  assert.deepEqual(frame(env), { disconnected: [], resumed: [0] });
  assert.deepEqual(watch.waiting, []);
});

test('T-3.4.2: reconnect message names the player needing to reconnect', () => {
  assert.equal(reconnectMessage([]), null);
  const one = reconnectMessage([1], ['', 'Gamepad 2']);
  assert.match(one.title, /Player 2/);
  assert.match(one.title, /Gamepad 2/);
  assert.match(one.detail, /Player 2 needs to reconnect/);
  const both = reconnectMessage([0, 1], ['Gamepad 1', 'Gamepad 2']);
  assert.match(both.title, /Player 1 and Player 2/);
  assert.match(both.detail, /another free device/);
});
