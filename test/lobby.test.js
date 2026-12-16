// US-3.1 / US-3.2: joining the lobby.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InputManager } from '../src/input/InputManager.js';
import { KeyboardState } from '../src/input/KeyboardDevice.js';
import { Lobby } from '../src/lobby/Lobby.js';
import { LOBBY } from '../src/config.js';
import { KEYBOARD_LAYOUTS } from '../src/input/bindings.js';

function fakePad(pressed = []) {
  return {
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
  };
}

function setup() {
  const keyboard = new KeyboardState();
  const pads = [null, null, null, null];
  const input = new InputManager({ keyboard, getGamepads: () => pads });
  const lobby = new Lobby(input);
  const frame = (dt = 1 / 60) => {
    input.poll();
    lobby.update(dt);
  };
  return { keyboard, pads, input, lobby, frame };
}

const ids = (lobby) => lobby.devices.map((d) => d && d.id);

test('T-3.1.1: starts with two empty slots', () => {
  const { lobby, frame } = setup();
  frame();
  assert.deepEqual(ids(lobby), [null, null]);
  assert.equal(lobby.full, false);
});

test('T-3.1.1: any button on a gamepad joins the first free slot', () => {
  const { pads, lobby, frame } = setup();
  pads[0] = fakePad([3]);
  frame();
  assert.deepEqual(ids(lobby), ['gamepad:0', null]);
});

test('T-3.1.1: the second device to press joins the second slot', () => {
  const { pads, keyboard, lobby, frame } = setup();
  pads[1] = fakePad([9]);
  frame();
  keyboard.handleKeyDown('KeyA');
  frame();
  assert.deepEqual(ids(lobby), ['gamepad:1', 'keyboard:left']);
  assert.equal(lobby.full, true);
});

test('T-3.1.1: a third device cannot join a full lobby', () => {
  const { pads, keyboard, lobby, frame } = setup();
  keyboard.handleKeyDown('KeyW');
  keyboard.handleKeyDown('ArrowUp');
  frame();
  pads[0] = fakePad([0]);
  frame();
  assert.deepEqual(ids(lobby), ['keyboard:left', 'keyboard:right']);
});

test('T-3.1.1: holding a button does not join twice or join a later free slot', () => {
  const { keyboard, lobby, frame } = setup();
  keyboard.handleKeyDown('KeyW');
  frame();
  frame();
  frame();
  assert.deepEqual(ids(lobby), ['keyboard:left', null]);
});

test('T-3.1.1: unplugging a controller in the lobby frees its slot', () => {
  const { pads, lobby, frame } = setup();
  pads[0] = fakePad([0]);
  frame();
  pads[0] = null;
  frame();
  assert.deepEqual(ids(lobby), [null, null]);
});

// T-3.1.3: leaving, and starting when both slots are filled.

const tap = (keyboard, frame, code) => {
  keyboard.handleKeyDown(code);
  frame();
  keyboard.handleKeyUp(code);
  frame();
};

test('T-3.1.3: a player leaves with their restart button (R, Backspace, or Back)', () => {
  const { keyboard, pads, lobby, frame } = setup();
  tap(keyboard, frame, 'KeyW');
  tap(keyboard, frame, 'ArrowUp');
  assert.deepEqual(ids(lobby), ['keyboard:left', 'keyboard:right']);
  tap(keyboard, frame, 'Backspace');
  assert.deepEqual(ids(lobby), ['keyboard:left', null]);
  tap(keyboard, frame, 'KeyR');
  assert.deepEqual(ids(lobby), [null, null]);
  pads[0] = fakePad([0]);
  frame();
  pads[0] = fakePad();
  frame();
  pads[0] = fakePad([8]);
  frame();
  assert.deepEqual(ids(lobby), [null, null], 'gamepad Back leaves');
});

test('T-3.1.3: leaving does not instantly rejoin; a new press rejoins', () => {
  const { keyboard, lobby, frame } = setup();
  tap(keyboard, frame, 'KeyW');
  keyboard.handleKeyDown('KeyR');
  frame();
  assert.deepEqual(ids(lobby), [null, null], 'the leave press rejoined');
  frame();
  keyboard.handleKeyUp('KeyR');
  frame();
  assert.deepEqual(ids(lobby), [null, null]);
  tap(keyboard, frame, 'KeyW');
  assert.deepEqual(ids(lobby), ['keyboard:left', null]);
});

test('T-3.1.3: joining with the restart key does not immediately leave', () => {
  const { keyboard, lobby, frame } = setup();
  tap(keyboard, frame, 'ArrowUp');
  keyboard.handleKeyDown('KeyR');
  frame();
  frame();
  frame();
  assert.deepEqual(ids(lobby), ['keyboard:right', 'keyboard:left']);
  assert.equal(lobby.back, false);
});

test('US-6.1: with nobody in, the restart button goes back to the title (and does not join)', () => {
  const { keyboard, lobby, frame } = setup();
  tap(keyboard, frame, 'Backspace');
  assert.deepEqual([ids(lobby), lobby.back], [[null, null], true]);
  // The gamepad's Back too.
  const pad = setup();
  pad.pads[0] = fakePad([8]);
  pad.frame();
  assert.deepEqual([ids(pad.lobby), pad.lobby.back], [[null, null], true]);
});

test('US-6.1: backing out one step at a time: leave, then back to the title', () => {
  const { keyboard, lobby, frame } = setup();
  tap(keyboard, frame, 'KeyW');
  tap(keyboard, frame, 'KeyR');
  assert.deepEqual([ids(lobby), lobby.back], [[null, null], false], 'the first press leaves');
  tap(keyboard, frame, 'KeyR');
  assert.equal(lobby.back, true, 'the second goes back');
});

test("US-6.1: with someone in, another device's restart button joins rather than going back", () => {
  const { keyboard, lobby, frame } = setup();
  tap(keyboard, frame, 'KeyW');
  tap(keyboard, frame, 'Backspace');
  assert.deepEqual([ids(lobby), lobby.back], [['keyboard:left', 'keyboard:right'], false]);
});

test('T-3.1.3: the countdown starts only when both slots are filled, and the game starts after it', () => {
  const { keyboard, lobby, frame } = setup();
  tap(keyboard, frame, 'KeyW');
  assert.equal(lobby.countdown, null);
  tap(keyboard, frame, 'ArrowUp');
  assert.ok(lobby.countdown > 0 && lobby.countdown <= LOBBY.startDelay);
  const frames = Math.ceil(LOBBY.startDelay * 60);
  for (let i = 0; i < frames - 5; i++) frame();
  assert.equal(lobby.started, false, 'started early');
  for (let i = 0; i < 10; i++) frame();
  assert.equal(lobby.started, true);
});

test('T-3.1.3: leaving during the countdown cancels it; rejoining restarts it', () => {
  const { keyboard, lobby, frame } = setup();
  tap(keyboard, frame, 'KeyW');
  tap(keyboard, frame, 'ArrowUp');
  for (let i = 0; i < 30; i++) frame();
  tap(keyboard, frame, 'Backspace');
  assert.equal(lobby.countdown, null);
  for (let i = 0; i < 200; i++) frame();
  assert.equal(lobby.started, false);
  tap(keyboard, frame, 'ArrowUp');
  assert.ok(lobby.countdown > LOBBY.startDelay - 0.05, 'countdown starts over');
});

test('T-3.1.3: once started, the lobby no longer changes slots', () => {
  const { keyboard, lobby, frame } = setup();
  tap(keyboard, frame, 'KeyW');
  tap(keyboard, frame, 'ArrowUp');
  for (let i = 0; i < 200; i++) frame();
  assert.equal(lobby.started, true);
  tap(keyboard, frame, 'KeyR');
  assert.deepEqual(ids(lobby), ['keyboard:left', 'keyboard:right']);
});

// T-3.2.2: joining with either keyboard half; mixing keyboard and gamepad.

for (const [half, layout] of Object.entries(KEYBOARD_LAYOUTS)) {
  test(`T-3.2.2: any key of the ${half} keyboard half joins as that half`, () => {
    // Except restart, which in an empty lobby goes back to the title (US-6.1).
    const keys = Object.entries(layout.keys).filter(([action]) => action !== 'restart');
    for (const code of keys.flatMap(([, codes]) => codes)) {
      const { keyboard, lobby, frame } = setup();
      keyboard.handleKeyDown(code);
      frame();
      assert.deepEqual(ids(lobby), [`keyboard:${half}`, null], `${code} did not join`);
    }
  });
}

test('T-3.2.2: both keyboard halves can be the two players, in either order', () => {
  for (const [first, second, expected] of [
    ['KeyW', 'ArrowUp', ['keyboard:left', 'keyboard:right']],
    ['ArrowDown', 'KeyS', ['keyboard:right', 'keyboard:left']],
  ]) {
    const { keyboard, lobby, frame } = setup();
    tap(keyboard, frame, first);
    tap(keyboard, frame, second);
    assert.deepEqual(ids(lobby), expected);
  }
});

test('T-3.2.2: a keyboard half and a gamepad can be mixed, in either slot', () => {
  const a = setup();
  a.pads[0] = fakePad([0]);
  a.frame();
  tap(a.keyboard, a.frame, 'ArrowLeft');
  assert.deepEqual(ids(a.lobby), ['gamepad:0', 'keyboard:right']);

  const b = setup();
  tap(b.keyboard, b.frame, 'KeyD');
  b.pads[2] = fakePad([3]);
  b.frame();
  assert.deepEqual(ids(b.lobby), ['keyboard:left', 'gamepad:2']);
});

test('T-3.2.2: both halves pressed on the same frame fill both slots', () => {
  const { keyboard, lobby, frame } = setup();
  keyboard.handleKeyDown('KeyW');
  keyboard.handleKeyDown('ArrowUp');
  frame();
  assert.deepEqual(ids(lobby).sort(), ['keyboard:left', 'keyboard:right']);
});

test('the countdown waits while anyone holds a button, then starts once everyone lets go', () => {
  const { keyboard, lobby, frame } = setup();
  tap(keyboard, frame, 'KeyW');
  keyboard.handleKeyDown('ArrowUp'); // joins and keeps holding
  for (let i = 0; i < 300; i++) frame();
  assert.equal(lobby.started, false, 'started while a button was held');
  assert.equal(lobby.countdown, LOBBY.startDelay);
  keyboard.handleKeyUp('ArrowUp');
  for (let i = 0; i < Math.ceil(LOBBY.startDelay * 60) + 5; i++) frame();
  assert.equal(lobby.started, true);
});

test('pressing a key during the countdown starts it over', () => {
  const { keyboard, lobby, frame } = setup();
  tap(keyboard, frame, 'KeyW');
  tap(keyboard, frame, 'ArrowUp');
  for (let i = 0; i < 60; i++) frame();
  tap(keyboard, frame, 'KeyD');
  assert.ok(lobby.countdown > LOBBY.startDelay - 0.05, 'countdown starts over after the key is released');
  assert.equal(lobby.started, false);
});
