import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KeyboardState, KeyboardDevice } from '../src/input/KeyboardDevice.js';
import { KEYBOARD_LAYOUTS } from '../src/input/bindings.js';
import { BUTTON_ACTIONS, neutralSample } from '../src/input/actions.js';

function setup() {
  const keyboard = new KeyboardState();
  const left = new KeyboardDevice('keyboard:left', KEYBOARD_LAYOUTS.left, keyboard);
  const right = new KeyboardDevice('keyboard:right', KEYBOARD_LAYOUTS.right, keyboard);
  return { keyboard, left, right };
}

test('the two keyboard halves share no keys', () => {
  const { left, right } = setup();
  const shared = left.codes().filter((c) => right.codes().includes(c));
  assert.deepEqual(shared, []);
});

test('each layout binds every action', () => {
  for (const layout of Object.values(KEYBOARD_LAYOUTS)) {
    for (const action of ['left', 'right', ...BUTTON_ACTIONS]) {
      assert.ok(layout.keys[action]?.length > 0, `${layout.label} has no key for ${action}`);
    }
  }
});

test('nothing pressed gives a neutral sample', () => {
  const { keyboard, left, right } = setup();
  keyboard.beginStep();
  assert.deepEqual(left.sample(), neutralSample());
  assert.deepEqual(right.sample(), neutralSample());
});

test('left half maps WASD, R and Escape', () => {
  const { keyboard, left } = setup();
  for (const code of ['KeyA', 'KeyW', 'KeyS', 'KeyR', 'Escape']) keyboard.handleKeyDown(code);
  keyboard.beginStep();
  assert.deepEqual(left.sample(), {
    moveX: -1,
    jump: true,
    down: true,
    restart: true,
    pause: true,
  });
});

test('right half maps arrows, Backspace and Enter', () => {
  const { keyboard, right } = setup();
  for (const code of ['ArrowRight', 'ArrowUp', 'Backspace', 'NumpadEnter']) {
    keyboard.handleKeyDown(code);
  }
  keyboard.beginStep();
  assert.deepEqual(right.sample(), {
    moveX: 1,
    jump: true,
    down: false,
    restart: true,
    pause: true,
  });
});

test('the halves are independent when both players press at once', () => {
  const { keyboard, left, right } = setup();
  keyboard.handleKeyDown('KeyD');
  keyboard.handleKeyDown('ArrowLeft');
  keyboard.handleKeyDown('ArrowUp');
  keyboard.beginStep();
  assert.equal(left.sample().moveX, 1);
  assert.equal(left.sample().jump, false);
  assert.equal(right.sample().moveX, -1);
  assert.equal(right.sample().jump, true);
});

test('opposite directions cancel out', () => {
  const { keyboard, left } = setup();
  keyboard.handleKeyDown('KeyA');
  keyboard.handleKeyDown('KeyD');
  keyboard.beginStep();
  assert.equal(left.sample().moveX, 0);
});

test('a key stays down across steps while held, and is up after release', () => {
  const { keyboard, left } = setup();
  keyboard.handleKeyDown('KeyW');
  keyboard.beginStep();
  assert.equal(left.sample().jump, true);
  keyboard.beginStep();
  assert.equal(left.sample().jump, true);
  keyboard.handleKeyUp('KeyW');
  keyboard.beginStep();
  assert.equal(left.sample().jump, false);
});

test('a tap between two steps still counts for exactly one step', () => {
  const { keyboard, left } = setup();
  keyboard.handleKeyDown('KeyW');
  keyboard.handleKeyUp('KeyW');
  keyboard.beginStep();
  assert.equal(left.sample().jump, true);
  keyboard.beginStep();
  assert.equal(left.sample().jump, false);
});

test('state does not change between steps, only on beginStep', () => {
  const { keyboard, left } = setup();
  keyboard.beginStep();
  keyboard.handleKeyDown('KeyW');
  assert.equal(left.sample().jump, false);
  keyboard.beginStep();
  assert.equal(left.sample().jump, true);
});

test('clear() releases every key (window blur)', () => {
  const { keyboard, left } = setup();
  keyboard.handleKeyDown('KeyA');
  keyboard.beginStep();
  keyboard.clear();
  keyboard.beginStep();
  assert.deepEqual(left.sample(), neutralSample());
});

test('anyButtonPressed only reacts to keys of its own half', () => {
  const { keyboard, left, right } = setup();
  keyboard.handleKeyDown('ArrowDown');
  keyboard.beginStep();
  assert.equal(left.anyButtonPressed(), false);
  assert.equal(right.anyButtonPressed(), true);
});

test('attach() listens to DOM events, captures bound keys, and clears on blur', () => {
  const target = new EventTarget();
  const keyboard = new KeyboardState();
  const detach = keyboard.attach(target, ['ArrowUp']);

  const keyEvent = (type, code) => {
    const e = new Event(type, { cancelable: true });
    e.code = code;
    target.dispatchEvent(e);
    return e;
  };

  assert.equal(keyEvent('keydown', 'ArrowUp').defaultPrevented, true);
  assert.equal(keyEvent('keydown', 'KeyQ').defaultPrevented, false);
  keyboard.beginStep();
  assert.equal(keyboard.isDown('ArrowUp'), true);

  target.dispatchEvent(new Event('blur'));
  keyboard.beginStep();
  assert.equal(keyboard.isDown('ArrowUp'), false);

  detach();
  keyEvent('keydown', 'ArrowUp');
  keyboard.beginStep();
  assert.equal(keyboard.isDown('ArrowUp'), false);
});
