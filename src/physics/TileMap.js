// Grid of static solid tiles.
//
// Outside the map: columns are solid (invisible side walls), rows are empty
// (bodies can jump above the top or fall into pits below the bottom).

export class TileMap {
  /**
   * @param {number} cols
   * @param {number} rows
   * @param {number} tileSize in pixels
   * @param {ArrayLike<number>} solids row-major, 1 = solid, 0 = empty
   */
  constructor(cols, rows, tileSize, solids) {
    if (solids.length !== cols * rows) {
      throw new Error(`TileMap: expected ${cols * rows} tiles, got ${solids.length}`);
    }
    this.cols = cols;
    this.rows = rows;
    this.tileSize = tileSize;
    this.solids = Uint8Array.from(solids);
  }

  /**
   * Minimal text format: '#' = solid, anything else = empty. The full level
   * format (spawns, exit, ...) is T-7.3.1.
   * @param {string[]} lines
   * @param {number} tileSize
   */
  static fromStrings(lines, tileSize) {
    const rows = lines.length;
    const cols = Math.max(...lines.map((l) => l.length));
    const solids = new Uint8Array(cols * rows);
    lines.forEach((line, r) => {
      for (let c = 0; c < line.length; c++) {
        if (line[c] === '#') solids[r * cols + c] = 1;
      }
    });
    return new TileMap(cols, rows, tileSize, solids);
  }

  isSolid(col, row) {
    if (col < 0 || col >= this.cols) return true;
    if (row < 0 || row >= this.rows) return false;
    return this.solids[row * this.cols + col] === 1;
  }

  /** Opens or closes a door tile (US-4.5). */
  setSolid(col, row, solid) {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return;
    this.solids[row * this.cols + col] = solid ? 1 : 0;
  }

  get widthPx() {
    return this.cols * this.tileSize;
  }

  get heightPx() {
    return this.rows * this.tileSize;
  }
}
