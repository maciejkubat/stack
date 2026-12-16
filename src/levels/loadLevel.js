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
 * @property {{ col: number, row: number, x: number, y: number }[]} spikes
 * @property {{ col: number, row: number, x: number, y: number, pressed: boolean }[]} buttons
 * @property {{ col: number, row: number, x: number, y: number, open: boolean }[]} doors
 *   door tiles are solid in the tileMap while closed
 * @property {{ x: number, y: number, w: number, h: number, fromX: number, fromY: number,
 *   toX: number, toY: number, period: number, phase: number }[]} platforms
 *   moving platforms: top-left/size in px, endpoints in px, period s for a round trip
 */

/**
 * @param {{ name: string, map: string[], platforms?: object[] }} data a parsed level file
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

  // TileMap.fromStrings treats '#' as solid and every other character as
  // empty. Doors start closed, so they are solid terrain to the physics until
  // a pressure button opens them (US-4.5).
  const terrain = map.map((row) => row.replaceAll(TILES.DOOR, TILES.SOLID));

  return {
    name: data.name,
    tileMap: TileMap.fromStrings(terrain, tileSize),
    spawns: [TILES.SPAWN_1, TILES.SPAWN_2].map((ch) => px(tilesOf(ch)[0])),
    exit: { tiles: exitTiles, bounds },
    checkpoints: tilesOf(TILES.CHECKPOINT).map((t) => ({ ...t, ...px(t) })),
    spikes: tilesOf(TILES.SPIKE).map((t) => ({ ...t, ...px(t) })),
    buttons: tilesOf(TILES.BUTTON).map((t) => ({ ...t, ...px(t), pressed: false })),
    doors: tilesOf(TILES.DOOR).map((t) => ({ ...t, ...px(t), open: false })),
    platforms: (data.platforms ?? []).map((p) => ({
      x: p.x * tileSize,
      y: p.y * tileSize,
      w: p.w * tileSize,
      h: tileSize,
      fromX: p.x * tileSize,
      fromY: p.y * tileSize,
      toX: (p.x + p.dx) * tileSize,
      toY: (p.y + p.dy) * tileSize,
      period: p.period,
      phase: p.phase ?? 0,
    })),
  };
}
