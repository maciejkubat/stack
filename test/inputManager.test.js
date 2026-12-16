import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InputManager } from '../src/input/InputManager.js';
import { KeyboardState } from '../src/input/KeyboardDevice.js';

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
  return { keyboard, pads, input };
}

const slotIds = (input) => input.slots.devices.map((d) => d && d.id);

test('starts with both slots empty (the lobby assigns them)', () => {
  const { input } = setup();
  assert.deepEqual(slotIds(input), [null, null]);
  assert.equal(input.players.length, 2);
});

test('assignKeyboardDefaults puts player 1 on WASD and player 2 on the arrows', () => {
  const { input } = setup();
  input.assignKeyboardDefaults();
  assert.deepEqual(slotIds(input), ['keyboard:left', 'keyboard:right']);
});

test('each player gets actions only from their own device', () => {
  const { keyboard, input } = setup();
  input.assignKeyboardDefaults();
  keyboard.handleKeyDown('KeyD');
  keyboard.handleKeyDown('ArrowUp');
  input.poll();
  const [p1, p2] = input.players;
  assert.equal(p1.moveX, 1);
  assert.equal(p1.jump.held, false);
  assert.equal(p2.moveX, 0);
  assert.equal(p2.jump.pressed, true);
});

test('pressed edges are produced per poll (physics step)', () => {
  const { keyboard, input } = setup();
  input.assignKeyboardDefaults();
  keyboard.handleKeyDown('KeyW');
  input.poll();
  assert.equal(input.players[0].jump.pressed, true);
  input.poll();
  assert.equal(input.players[0].jump.pressed, false);
  assert.equal(input.players[0].jump.held, true);
  keyboard.handleKeyUp('KeyW');
  input.poll();
  assert.equal(input.players[0].jump.released, true);
});

test('join requests: a free device that just pressed a button, once per press', () => {
  const { keyboard, pads, input } = setup();
  pads[0] = fakePad();
  input.poll();
  assert.deepEqual(input.joinRequests(), []);

  pads[0] = fakePad([3]);
  keyboard.handleKeyDown('ArrowLeft');
  input.poll();
  assert.deepEqual(input.joinRequests().map((d) => d.id).sort(), ['gamepad:0', 'keyboard:right']);

  // Still held: not a new request.
  input.poll();
  assert.deepEqual(input.joinRequests(), []);
});

test('a device already in a slot is not a join request', () => {
  const { keyboard, input } = setup();
  input.assign(0, input.keyboardHalves[0]);
  keyboard.handleKeyDown('KeyW');
  input.poll();
  assert.deepEqual(input.joinRequests(), []);
});

test('a button held while joining does not count as pressed afterwards', () => {
  const { keyboard, input } = setup();
  keyboard.handleKeyDown('KeyR'); // the left half's restart / leave key
  input.poll();
  const [device] = input.joinRequests();
  input.assign(0, device);
  input.poll();
  assert.equal(input.players[0].restart.held, true);
  assert.equal(input.players[0].restart.pressed, false, 'the joining press leaked through');
  keyboard.handleKeyUp('KeyR');
  input.poll();
  keyboard.handleKeyDown('KeyR');
  input.poll();
  assert.equal(input.players[0].restart.pressed, true, 'a new press counts');
});

test('mixed devices: gamepad player 1 and keyboard player 2 at once', () => {
  const { keyboard, pads, input } = setup();
  pads[0] = fakePad();
  input.poll();
  input.assign(0, input.gamepads.get(0));
  input.assign(1, input.keyboardHalves[1]);
  pads[0] = fakePad([14]);
  keyboard.handleKeyDown('ArrowRight');
  input.poll();
  assert.equal(input.players[0].moveX, -1);
  assert.equal(input.players[1].moveX, 1);
});

test('a disconnected gamepad gives neutral input and keeps its slot', () => {
  const { pads, input } = setup();
  pads[0] = fakePad([0]);
  input.poll();
  input.assign(0, input.gamepads.get(0));
  pads[0] = null;
  input.poll();
  assert.equal(input.slots.deviceFor(0).id, 'gamepad:0');
  assert.equal(input.players[0].jump.held, false);
});

test('unassign frees the slot and clears that player\'s actions', () => {
  const { keyboard, input } = setup();
  input.assignKeyboardDefaults();
  keyboard.handleKeyDown('KeyD');
  input.poll();
  input.unassign(0);
  assert.equal(input.slots.deviceFor(0), null);
  assert.equal(input.players[0].moveX, 0);
});

test('keyboardCodes lists the keys of both halves', () => {
  const { input } = setup();
  const codes = input.keyboardCodes();
  assert.ok(codes.includes('KeyW'));
  assert.ok(codes.includes('ArrowUp'));
});
