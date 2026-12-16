import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InputDebug } from '../src/debug/InputDebug.js';
import { InputManager } from '../src/input/InputManager.js';
import { KeyboardState } from '../src/input/KeyboardDevice.js';

test('counts pressed edges per player and lists devices', () => {
  const keyboard = new KeyboardState();
  const input = new InputManager({ keyboard, getGamepads: () => [] });
  input.assignKeyboardDefaults();
  const debug = new InputDebug(input);

  // Player 1 taps jump twice; holding counts once.
  for (const held of [true, true, false, true]) {
    if (held) keyboard.handleKeyDown('KeyW');
    else keyboard.handleKeyUp('KeyW');
    input.poll();
    debug.record();
  }

  const [p1, p2, unassigned] = debug.lines();
  assert.match(p1, /^P1 Keyboard WASD .* J2 D0 R0 P0$/);
  assert.match(p2, /^P2 Keyboard arrows .* J0 D0 R0 P0$/);
  assert.equal(unassigned, 'unassigned: none');
});
