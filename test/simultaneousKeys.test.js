// T-3.2.3: both players holding keys at the same time - nothing is lost in
// software. (Hardware ghosting needs a hands-on check: docs/input.md.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InputManager } from '../src/input/InputManager.js';
import { KeyboardState, KeyboardDevice } from '../src/input/KeyboardDevice.js';
import { KEYBOARD_LAYOUTS } from '../src/input/bindings.js';
import { heldButtonNames } from '../src/input/heldButtons.js';
import { GamepadDevice } from '../src/input/GamepadDevice.js';

function setup() {
  const keyboard = new KeyboardState();
  const input = new InputManager({ keyboard, getGamepads: () => [] });
  input.assignKeyboardDefaults();
  return { keyboard, input };
}

const allCodes = (half) => Object.values(KEYBOARD_LAYOUTS[half].keys).flat();

test('every bound key of both halves held at once: each player sees all of theirs', () => {
  const { keyboard, input } = setup();
  for (const code of [...allCodes('left'), ...allCodes('right')]) keyboard.handleKeyDown(code);
  input.poll();
  for (const p of input.players) {
    assert.equal(p.moveX, 0, 'left and right held together cancel');
    for (const name of ['jump', 'down', 'restart', 'pause']) assert.equal(p[name].held, true, name);
  }
});

test('the heaviest real combinations: both players moving, jumping and dropping off at once', () => {
  const combos = [
    // [left half keys, right half keys, expected p1, expected p2]
    [['KeyD', 'KeyW'], ['ArrowRight', 'ArrowUp'], [1, true, false], [1, true, false]],
    [['KeyA', 'KeyW'], ['ArrowLeft', 'ArrowUp'], [-1, true, false], [-1, true, false]],
    [['KeyD', 'KeyS', 'KeyW'], ['ArrowLeft', 'ArrowDown', 'ArrowUp'], [1, true, true], [-1, true, true]],
  ];
  for (const [leftKeys, rightKeys, e1, e2] of combos) {
    const { keyboard, input } = setup();
    for (const code of [...leftKeys, ...rightKeys]) keyboard.handleKeyDown(code);
    input.poll();
    const [p1, p2] = input.players;
    assert.deepEqual([p1.moveX, p1.jump.held, p1.down.held], e1, `P1 with ${leftKeys} + ${rightKeys}`);
    assert.deepEqual([p2.moveX, p2.jump.held, p2.down.held], e2, `P2 with ${leftKeys} + ${rightKeys}`);
  }
});

test('one player releasing keys never affects the other player\'s held keys', () => {
  const { keyboard, input } = setup();
  for (const code of ['KeyD', 'KeyW', 'ArrowLeft', 'ArrowUp']) keyboard.handleKeyDown(code);
  input.poll();
  for (const code of ['KeyD', 'KeyW']) keyboard.handleKeyUp(code);
  input.poll();
  assert.deepEqual([input.players[0].moveX, input.players[0].jump.held], [0, false]);
  assert.deepEqual([input.players[1].moveX, input.players[1].jump.held], [-1, true]);
});

test('lobby key test: lists exactly the held keys of a keyboard half, left and right together too', () => {
  const keyboard = new KeyboardState();
  const left = new KeyboardDevice('keyboard:left', KEYBOARD_LAYOUTS.left, keyboard);
  const right = new KeyboardDevice('keyboard:right', KEYBOARD_LAYOUTS.right, keyboard);
  for (const code of ['KeyA', 'KeyD', 'KeyW', 'ArrowDown']) keyboard.handleKeyDown(code);
  keyboard.beginStep();
  assert.deepEqual(heldButtonNames(left), ['A', 'D', 'W']);
  assert.deepEqual(heldButtonNames(right), ['↓']);
});

test('lobby key test: works for a gamepad too', () => {
  const pad = { connected: true, axes: [-1, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0, value: i === 0 ? 1 : 0 })) };
  const device = new GamepadDevice(0, () => [pad]);
  assert.deepEqual(heldButtonNames(device), ['Left', 'A']);
});
