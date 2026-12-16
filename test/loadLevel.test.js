// T-7.3.2: building a level from a level file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadLevel } from '../src/levels/loadLevel.js';
import { loadLevelFile } from './levelFiles.js';

const SMALL = {
  format: 1,
  name: 'Small',
  map: [
    '########',
    '#..C..E#',
    '#1.2..E#',
    '########',
  ],
};

test('builds the tile map: only # is solid', () => {
  const { tileMap } = loadLevel(SMALL, 32);
  assert.equal(tileMap.cols, 8);
  assert.equal(tileMap.rows, 4);
  assert.equal(tileMap.isSolid(0, 0), true);
  assert.equal(tileMap.isSolid(1, 2), false, 'spawn tile is empty');
  assert.equal(tileMap.isSolid(6, 1), false, 'exit tile is empty');
  assert.equal(tileMap.isSolid(3, 1), false, 'checkpoint tile is empty');
});

test('spawns are the px top-left of the 1 and 2 tiles, in player order', () => {
  assert.deepEqual(loadLevel(SMALL, 32).spawns, [{ x: 32, y: 64 }, { x: 96, y: 64 }]);
});

test('the exit lists its tiles and the px rectangle around them', () => {
  const { exit } = loadLevel(SMALL, 32);
  assert.deepEqual(exit.tiles, [{ col: 6, row: 1 }, { col: 6, row: 2 }]);
  assert.deepEqual(exit.bounds, { x: 192, y: 32, w: 32, h: 64 });
});

test('checkpoints are listed with tile and px positions', () => {
  assert.deepEqual(loadLevel(SMALL, 32).checkpoints, [{ col: 3, row: 1, x: 96, y: 32 }]);
});

test('the name comes from the file', () => {
  assert.equal(loadLevel(SMALL).name, 'Small');
});

test('the sandbox level file loads: spawns, exit and a checkpoint', () => {
  const level = loadLevelFile('sandbox');
  assert.equal(level.name, 'Sandbox');
  assert.deepEqual(level.spawns, [{ x: 64, y: 448 }, { x: 128, y: 448 }]);
  assert.equal(level.exit.tiles.length, 2);
  assert.equal(level.checkpoints.length, 1);
  assert.equal(level.tileMap.cols, 30);
  assert.equal(level.tileMap.rows, 16);
});
