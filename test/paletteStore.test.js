import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PaletteStore, STORAGE_KEY } from '../src/render/PaletteStore.js';

const PALETTES = [{ name: 'A' }, { name: 'B' }, { name: 'C' }];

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

test('starts on the first palette by default', () => {
  assert.equal(new PaletteStore(PALETTES).current.name, 'A');
});

test('next and previous cycle and wrap around', () => {
  const store = new PaletteStore(PALETTES);
  store.next();
  assert.equal(store.current.name, 'B');
  store.next();
  store.next();
  assert.equal(store.current.name, 'A');
  store.previous();
  assert.equal(store.current.name, 'C');
});

test('notifies listeners with the new palette, and stops after unsubscribe', () => {
  const store = new PaletteStore(PALETTES);
  const seen = [];
  const off = store.onChange((p) => seen.push(p.name));
  store.next();
  store.next();
  off();
  store.next();
  assert.deepEqual(seen, ['B', 'C']);
});

test('selecting the current palette does not notify', () => {
  const store = new PaletteStore(PALETTES);
  let calls = 0;
  store.onChange(() => calls++);
  store.select(0);
  assert.equal(calls, 0);
});

test('remembers the choice by name', () => {
  const storage = memoryStorage();
  new PaletteStore(PALETTES, storage).next();
  assert.equal(storage.data[STORAGE_KEY], 'B');
  assert.equal(new PaletteStore(PALETTES, storage).current.name, 'B');
});

test('falls back to the default for an unknown saved name', () => {
  const storage = memoryStorage({ [STORAGE_KEY]: 'Removed palette' });
  assert.equal(new PaletteStore(PALETTES, storage).current.name, 'A');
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
  const store = new PaletteStore(PALETTES, broken);
  assert.equal(store.current.name, 'A');
  store.next();
  assert.equal(store.current.name, 'B');
});

test('rejects an empty palette list', () => {
  assert.throws(() => new PaletteStore([]));
});
