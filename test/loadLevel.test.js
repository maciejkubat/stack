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

test('a progression level file loads: 01-move spawns, exit and dimensions', () => {
  const level = loadLevelFile('01-move');
  assert.equal(level.name, 'Move');
  assert.deepEqual(level.spawns, [{ x: 64, y: 448 }, { x: 128, y: 448 }]);
  assert.equal(level.exit.tiles.length, 2);
  assert.equal(level.checkpoints.length, 0);
  assert.equal(level.tileMap.cols, 30);
  assert.equal(level.tileMap.rows, 16);
});

test('US-4.5: hazards load from the map and the optional platforms list', () => {
  const level = loadLevel(
    {
      ...SMALL,
      map: ['###########', '#.........#', '#.^...D...#', '#1B.2.EE..#', '###########'],
      platforms: [{ x: 1, y: 1, w: 2, dx: 3, dy: 0, period: 4, phase: 0.5 }],
    },
    32,
  );
  assert.deepEqual(level.spikes, [{ col: 2, row: 2, x: 64, y: 64 }]);
  assert.deepEqual(level.buttons, [{ col: 2, row: 3, x: 64, y: 96, pressed: false }]);
  assert.deepEqual(level.doors, [{ col: 6, row: 2, x: 192, y: 64, open: false }]);
  assert.deepEqual(level.platforms, [
    { x: 32, y: 32, w: 64, h: 32, fromX: 32, fromY: 32, toX: 128, toY: 32, period: 4, phase: 0.5 },
  ]);
});

test('US-4.5: doors are solid terrain in the tile map; spikes, buttons and platforms are not', () => {
  const { tileMap } = loadLevel(
    {
      ...SMALL,
      map: ['###########', '#.........#', '#.^...D...#', '#1B.2.EE..#', '###########'],
      platforms: [{ x: 1, y: 1, w: 2, dx: 3, dy: 0, period: 4 }],
    },
    32,
  );
  assert.equal(tileMap.isSolid(6, 2), true, 'closed door');
  assert.equal(tileMap.isSolid(2, 2), false, 'spike tile');
  assert.equal(tileMap.isSolid(2, 3), false, 'button tile');
  tileMap.setSolid(6, 2, false);
  assert.equal(tileMap.isSolid(6, 2), false, 'door opened');
});
