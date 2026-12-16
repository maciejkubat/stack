import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeTiles } from '../src/render/mergeTiles.js';
import { TileMap } from '../src/physics/TileMap.js';
import { readLevelFile } from './levelFiles.js';

const SANDBOX = readLevelFile('02-stack').map;

/** Asserts the rectangles cover every solid tile exactly once and nothing else. */
function assertExactCover(map, rects) {
  const count = new Uint8Array(map.cols * map.rows);
  for (const { col, row, w, h } of rects) {
    assert.ok(w > 0 && h > 0);
    for (let r = row; r < row + h; r++) {
      for (let c = col; c < col + w; c++) {
        assert.ok(c >= 0 && c < map.cols && r >= 0 && r < map.rows, `out of bounds ${c},${r}`);
        count[r * map.cols + c] += 1;
      }
    }
  }
  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      const expected = map.isSolid(c, r) ? 1 : 0;
      assert.equal(count[r * map.cols + c], expected, `tile ${c},${r}`);
    }
  }
}

test('an empty map has no rectangles', () => {
  assert.deepEqual(mergeTiles(TileMap.fromStrings(['...', '...'], 32)), []);
});

test('a full map is one rectangle', () => {
  assert.deepEqual(mergeTiles(TileMap.fromStrings(['###', '###'], 32)), [
    { col: 0, row: 0, w: 3, h: 2 },
  ]);
});

test('a horizontal run becomes one rectangle', () => {
  assert.deepEqual(mergeTiles(TileMap.fromStrings(['.###.'], 32)), [{ col: 1, row: 0, w: 3, h: 1 }]);
});

test('an L shape is covered exactly', () => {
  const map = TileMap.fromStrings(['#..', '#..', '###'], 32);
  const rects = mergeTiles(map);
  assertExactCover(map, rects);
  assert.equal(rects.length, 2);
});

test('scattered tiles are covered exactly', () => {
  const map = TileMap.fromStrings(['#.#.#', '.###.', '#.#.#', '##.##'], 32);
  assertExactCover(map, mergeTiles(map));
});

test('a progression level is covered exactly with far fewer rectangles than tiles', () => {
  const map = TileMap.fromStrings(SANDBOX, 32);
  const rects = mergeTiles(map);
  assertExactCover(map, rects);
  const tiles = map.solids.reduce((n, s) => n + s, 0);
  assert.ok(rects.length * 5 < tiles, `${rects.length} rects for ${tiles} tiles`);
});
