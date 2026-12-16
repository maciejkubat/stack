import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ActionState, BUTTON_ACTIONS, neutralSample } from '../src/input/actions.js';

test('defines the player actions', () => {
  assert.deepEqual(BUTTON_ACTIONS, ['jump', 'down', 'restart', 'pause']);
  assert.deepEqual(Object.keys(neutralSample()), ['moveX', ...BUTTON_ACTIONS]);
});

test('starts neutral', () => {
  const s = new ActionState();
  assert.equal(s.moveX, 0);
  for (const name of BUTTON_ACTIONS) {
    assert.deepEqual(s[name], { held: false, pressed: false, released: false });
  }
});

test('pressed is true only on the first step a button is held', () => {
  const s = new ActionState();
  s.update({ ...neutralSample(), jump: true });
  assert.deepEqual(s.jump, { held: true, pressed: true, released: false });
  s.update({ ...neutralSample(), jump: true });
  assert.deepEqual(s.jump, { held: true, pressed: false, released: false });
});

test('released is true only on the first step after letting go', () => {
  const s = new ActionState();
  s.update({ ...neutralSample(), down: true });
  s.update(neutralSample());
  assert.deepEqual(s.down, { held: false, pressed: false, released: true });
  s.update(neutralSample());
  assert.deepEqual(s.down, { held: false, pressed: false, released: false });
});

test('buttons are tracked independently', () => {
  const s = new ActionState();
  s.update({ ...neutralSample(), jump: true });
  s.update({ ...neutralSample(), jump: true, pause: true });
  assert.equal(s.jump.pressed, false);
  assert.equal(s.pause.pressed, true);
  assert.equal(s.restart.held, false);
});

test('moveX is clamped to -1..1 and defaults to 0', () => {
  const s = new ActionState();
  s.update({ ...neutralSample(), moveX: 3 });
  assert.equal(s.moveX, 1);
  s.update({ ...neutralSample(), moveX: -2 });
  assert.equal(s.moveX, -1);
  s.update({ jump: true });
  assert.equal(s.moveX, 0);
});

test('reset clears all state', () => {
  const s = new ActionState();
  s.update({ ...neutralSample(), moveX: 1, jump: true });
  s.reset();
  assert.equal(s.moveX, 0);
  assert.equal(s.jump.held, false);
});
