// T-7.3.1: the level file format and the legend.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FORMAT_VERSION, TILES, TILE_NAMES } from '../src/levels/format.js';
import { levelNames } from './levelFiles.js';

test('the legend has a name for every tile character, and no character is used twice', () => {
  const chars = Object.values(TILES);
  assert.equal(new Set(chars).size, chars.length);
  for (const c of chars) {
    assert.equal(c.length, 1);
    assert.ok(TILE_NAMES[c], `no name for '${c}'`);
  }
});

test('every level file uses the current format, name and map fields', () => {
  for (const name of levelNames()) {
    const data = JSON.parse(readFileSync(new URL(`../levels/${name}.json`, import.meta.url), 'utf8'));
    assert.equal(data.format, FORMAT_VERSION, name);
    assert.equal(typeof data.name, 'string', name);
    assert.ok(data.name.length > 0, name);
    assert.ok(Array.isArray(data.map) && data.map.length > 0, name);
    assert.ok(data.map.every((row) => typeof row === 'string'), name);
  }
});

test('01-move is the first level in the format', () => {
  const data = JSON.parse(readFileSync(new URL('../levels/01-move.json', import.meta.url), 'utf8'));
  assert.equal(data.name, 'Move');
  assert.equal(data.map.length, 16);
  assert.ok(data.map.every((row) => row.length === 30));
});
