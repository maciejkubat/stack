import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveDerived } from '../src/gameplay/liveTuning.js';

test('derives once and again only when the settings change', () => {
  const settings = { a: 1, b: 2 };
  let calls = 0;
  const get = liveDerived(settings, (s) => {
    calls++;
    return s.a + s.b;
  });
  assert.equal(get(), 3);
  assert.equal(get(), 3);
  assert.equal(calls, 1);
  settings.a = 10;
  assert.equal(get(), 12);
  assert.equal(calls, 2);
});

test('keeps the last valid value and reports an error for invalid settings', () => {
  const settings = { a: 1 };
  const errors = [];
  const get = liveDerived(
    settings,
    (s) => {
      if (s.a < 0) throw new RangeError('a must be >= 0');
      return s.a * 2;
    },
    (e) => errors.push(e.message),
  );
  assert.equal(get(), 2);
  settings.a = -1;
  assert.equal(get(), 2);
  assert.equal(get(), 2);
  assert.deepEqual(errors, ['a must be >= 0']);
  settings.a = 4;
  assert.equal(get(), 8);
});
