// Player markers (US-3.1): each player has a shape as well as a color, so the
// two can be told apart without relying on color.

import { PLAYER_MARKERS } from '../config.js';

/**
 * Draws a player's marker centered at (cx, cy), `size` px across.
 * @param {import('phaser').GameObjects.Graphics} g
 * @param {number} player 0 or 1
 * @param {number} cx
 * @param {number} cy
 * @param {number} size
 * @param {number} color 0xRRGGBB from the palette
 */
export function drawMarker(g, player, cx, cy, size, color) {
  const r = size / 2;
  g.fillStyle(color);
  switch (PLAYER_MARKERS[player]) {
    case 'circle':
      g.fillCircle(cx, cy, r);
      break;
    case 'triangle':
      g.fillTriangle(cx, cy - r, cx + r, cy + r, cx - r, cy + r);
      break;
    default:
      throw new Error(`Unknown marker for player ${player + 1}: ${PLAYER_MARKERS[player]}`);
  }
}
