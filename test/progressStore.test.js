// T-4.3.5: saving and loading progress between sessions / via serialized data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProgressStore, STORAGE_KEY, parseProgress } from '../src/levels/ProgressStore.js';

const ORDER = ['a', 'b', 'c'];

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
  };
}

test('starts fresh at the first level with nothing completed', () => {
  const p = new ProgressStore(ORDER);
  assert.equal(p.currentLevel(), 'a');
  assert.equal(p.isCompleted('a'), false);
  assert.equal(p.isUnlocked('a'), true);
  assert.equal(p.isUnlocked('b'), false);
  assert.equal(p.isUnlocked('c'), false);
});

test('completing a level unlocks the next and advances currentLevel', () => {
  const p = new ProgressStore(ORDER);
  assert.equal(p.complete('a'), true);
  assert.equal(p.isCompleted('a'), true);
  assert.equal(p.isUnlocked('b'), true);
  assert.equal(p.isUnlocked('c'), false);
  assert.equal(p.currentLevel(), 'b');
  assert.equal(p.complete('a'), false, 'not newly completed');
  p.complete('b');
  assert.equal(p.currentLevel(), 'c');
  p.complete('c');
  assert.equal(p.currentLevel(), 'a', 'all done: wraps back to the first level');
});

test('saves to storage and loads in a new session', () => {
  const storage = memoryStorage();
  const p = new ProgressStore(ORDER, storage);
  p.complete('a');
  p.complete('b');
  assert.equal(storage.data[STORAGE_KEY], '{"version":1,"completed":["a","b"]}');
  const restored = new ProgressStore(ORDER, storage);
  assert.deepEqual(restored.completedLevels, ['a', 'b']);
  assert.equal(restored.currentLevel(), 'c');
  assert.equal(restored.isUnlocked('c'), true);
});

test('serialize and loadSerialized round-trip a local progress file', () => {
  const p = new ProgressStore(ORDER);
  p.complete('a');
  const text = p.serialize();
  const q = new ProgressStore(ORDER);
  assert.equal(q.loadSerialized(text), true);
  assert.deepEqual(q.completedLevels, ['a']);
  assert.equal(q.currentLevel(), 'b');
});

test('ignores malformed or incompatible saved data', () => {
  for (const bad of ['', 'not json', '[]', '{}', '{"version":2,"completed":["a"]}', '{"version":1,"completed":"a"}']) {
    assert.equal(parseProgress(bad, ORDER), null, bad);
  }
  const storage = memoryStorage({ [STORAGE_KEY]: '{bad' });
  const p = new ProgressStore(ORDER, storage);
  assert.deepEqual(p.completedLevels, []);
  assert.equal(p.loadSerialized('{bad'), false);
  assert.deepEqual(p.completedLevels, []);
});

test('unknown and duplicate names in saved progress are dropped, keeping play order', () => {
  const saved = JSON.stringify({ version: 1, completed: ['c', 'unknown', 'a', 'c'] });
  assert.deepEqual(parseProgress(saved, ORDER), ['c', 'a']);
  const p = new ProgressStore(ORDER);
  assert.equal(p.loadSerialized(saved), true);
  assert.deepEqual(p.completedLevels, ['c', 'a']);
});

test('reset clears progress and notifies listeners', () => {
  const p = new ProgressStore(ORDER);
  p.complete('a');
  let calls = 0;
  const off = p.onChange(() => calls++);
  p.reset();
  assert.deepEqual(p.completedLevels, []);
  assert.equal(calls, 1);
  off();
  p.complete('b');
  assert.equal(calls, 1);
});

test('keeps working when storage throws', () => {
  const broken = {
    getItem() {
      throw new Error('denied');
    },
    setItem() {
      throw new Error('denied');
    },
  };
  const p = new ProgressStore(ORDER, broken);
  assert.equal(p.currentLevel(), 'a');
  assert.equal(p.complete('a'), true);
  assert.equal(p.currentLevel(), 'b');
});

test('rejects an empty or duplicate level order', () => {
  assert.throws(() => new ProgressStore([]));
  assert.throws(() => new ProgressStore(['a', 'a']));
});

test('a renamed level keeps its saved completion (15-finale is now 15-crossroads)', () => {
  const order = ['14-tower', '15-crossroads', '16-next'];
  const saved = JSON.stringify({ version: 1, completed: ['14-tower', '15-finale'] });
  assert.deepEqual(parseProgress(saved, order), ['14-tower', '15-crossroads']);
});
