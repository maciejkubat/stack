// Builds a playable level from a level file (US-7.3). See docs/levels.md.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

import { PHYSICS } from '../config.js';
import { TileMap } from '../physics/TileMap.js';
import { TILES } from './format.js';

/**
 * @typedef {object} Level
 * @property {string} name
 * @property {TileMap} tileMap solid tiles for the physics
 * @property {{ x: number, y: number }[]} spawns top-left of player 1 and 2, in px
 * @property {{ tiles: { col: number, row: number }[], bounds: { x: number, y: number, w: number, h: number } }} exit
 *   the exit tiles and the px rectangle around them
 * @property {{ col: number, row: number, x: number, y: number }[]} checkpoints
 */

/**
 * @param {{ name: string, map: string[] }} data a parsed level file
 * @param {number} [tileSize]
 * @returns {Level}
 */
export function loadLevel(data, tileSize = PHYSICS.tileSize) {
  const { map } = data;
  const tilesOf = (ch) => {
    const found = [];
    map.forEach((line, row) => {
      for (let col = 0; col < line.length; col++) {
        if (line[col] === ch) found.push({ col, row });
      }
    });
    return found;
  };
  const px = ({ col, row }) => ({ x: col * tileSize, y: row * tileSize });

  const exitTiles = tilesOf(TILES.EXIT);
  const cols = exitTiles.map((t) => t.col);
  const rows = exitTiles.map((t) => t.row);
  const bounds = exitTiles.length
    ? {
        x: Math.min(...cols) * tileSize,
        y: Math.min(...rows) * tileSize,
        w: (Math.max(...cols) - Math.min(...cols) + 1) * tileSize,
        h: (Math.max(...rows) - Math.min(...rows) + 1) * tileSize,
      }
    : null;

  return {
    name: data.name,
    // TileMap.fromStrings treats every character but '#' as empty.
    tileMap: TileMap.fromStrings(map, tileSize),
    spawns: [TILES.SPAWN_1, TILES.SPAWN_2].map((ch) => px(tilesOf(ch)[0])),
    exit: { tiles: exitTiles, bounds },
    checkpoints: tilesOf(TILES.CHECKPOINT).map((t) => ({ ...t, ...px(t) })),
  };
}
