import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatInput } from '../src/debug/formatInput.js';
import { ActionState, neutralSample } from '../src/input/actions.js';

test('formats a raw sample', () => {
  assert.equal(formatInput(neutralSample()), 'x: 0.00 . . . .');
  assert.equal(formatInput({ ...neutralSample(), moveX: -1, jump: true, pause: true }), 'x:-1.00 J . . P');
});

test('formats an ActionState', () => {
  const s = new ActionState();
  s.update({ ...neutralSample(), moveX: 0.5, down: true, restart: true });
  assert.equal(formatInput(s), 'x:+0.50 . D R .');
});
