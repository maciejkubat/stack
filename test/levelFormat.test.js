// T-7.3.1: the level file format, and the sandbox converted to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FORMAT_VERSION, TILES, TILE_NAMES } from '../src/levels/format.js';

// The sandbox as it was hard-coded before the level format (src/levels/sandbox.js),
// kept as the reference for checking the conversion.
const SANDBOX = [
  '##############################',
  '#............................#',
  '#............................#',
  '#............................#',
  '#............................#',
  '#.........######.............#',
  '#............................#',
  '#............................#',
  '#...................#........#',
  '#......####.........#........#',
  '#...................#........#',
  '#...................#....###.#',
  '#............................#',
  '#..........##................#',
  '#.........###................#',
  '##############################',
];
const SANDBOX_SPAWNS = [
  { x: 64, y: 448 },
  { x: 128, y: 448 },
];

const sandbox = JSON.parse(readFileSync(new URL('../levels/sandbox.json', import.meta.url), 'utf8'));

test('the legend has a name for every tile character, and no character is used twice', () => {
  const chars = Object.values(TILES);
  assert.equal(new Set(chars).size, chars.length);
  for (const c of chars) {
    assert.equal(c.length, 1);
    assert.ok(TILE_NAMES[c], `no name for '${c}'`);
  }
});

test('sandbox.json uses the current format', () => {
  assert.equal(sandbox.format, FORMAT_VERSION);
  assert.equal(sandbox.name, 'Sandbox');
  assert.ok(Array.isArray(sandbox.map));
});

test('sandbox.json has the same terrain as the old sandbox (markers aside)', () => {
  const markers = new RegExp(`[${TILES.SPAWN_1}${TILES.SPAWN_2}${TILES.EXIT}${TILES.CHECKPOINT}]`, 'g');
  assert.deepEqual(
    sandbox.map.map((row) => row.replace(markers, TILES.EMPTY)),
    SANDBOX,
  );
});

test('sandbox.json spawns are where the old sandbox spawned the players', () => {
  const find = (ch) => {
    const row = sandbox.map.findIndex((r) => r.includes(ch));
    return { x: sandbox.map[row].indexOf(ch) * 32, y: row * 32 };
  };
  assert.deepEqual([find(TILES.SPAWN_1), find(TILES.SPAWN_2)], SANDBOX_SPAWNS);
});
