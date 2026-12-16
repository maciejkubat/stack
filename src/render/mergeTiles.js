// Merges solid tiles into as few rectangles as possible (greedy: extend
// right, then down). Drawing a few large rectangles instead of one per tile
// means no seams between tiles when the camera zooms (T-5.3).
//
// Pure JS (no Phaser) so it can be unit tested in Node.

/**
 * @param {import('../physics/TileMap.js').TileMap} tileMap
 * @returns {{ col: number, row: number, w: number, h: number }[]} in tiles
 */
export function mergeTiles(tileMap) {
  const { cols, rows, solids } = tileMap;
  const used = new Uint8Array(cols * rows);
  const free = (c, r) => solids[r * cols + c] === 1 && used[r * cols + c] === 0;
  const rects = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!free(c, r)) continue;

      let w = 1;
      while (c + w < cols && free(c + w, r)) w++;

      let h = 1;
      while (r + h < rows) {
        let full = true;
        for (let k = 0; k < w && full; k++) full = free(c + k, r + h);
        if (!full) break;
        h++;
      }

      for (let y = r; y < r + h; y++) used.fill(1, y * cols + c, y * cols + c + w);
      rects.push({ col: c, row: r, w, h });
    }
  }
  return rects;
}
