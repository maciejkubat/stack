// Level select rules (US-4.6): a grid of all levels in play order, showing
// which are locked, unlocked and completed. Selecting a locked level is
// allowed so players can see it, but only unlocked levels can be played.
// The grid is split into pages of SELECT_COLUMNS × SELECT_ROWS levels; the
// page shown is the one holding the selected level.
//
// Pure JS (no Phaser) so it can be unit tested in Node. The Phaser grid screen
// is src/scenes/LevelSelectScene.js.

export const SELECT_COLUMNS = 5;
export const SELECT_ROWS = 3; // rows per page

export class LevelSelect {
  /**
   * @param {readonly string[]} order level names in play order
   * @param {import('./ProgressStore.js').ProgressStore} progress
   * @param {{ columns?: number, rowsPerPage?: number, selected?: string | null }} [options]
   */
  constructor(order, progress, { columns = SELECT_COLUMNS, rowsPerPage = SELECT_ROWS, selected = null } = {}) {
    if (!Array.isArray(order) || order.length === 0) {
      throw new Error('LevelSelect: level order must not be empty');
    }
    this.order = [...order];
    this.progress = progress;
    this.columns = columns;
    this.pageSize = columns * rowsPerPage;
    const initial = selected !== null ? this.order.indexOf(selected) : -1;
    this.selectedIndex = initial !== -1 ? initial : Math.max(0, this.indexByName(progress.currentLevel()));
  }

  indexByName(name) {
    return this.order.indexOf(name);
  }

  nameAt(index) {
    return this.order[index];
  }

  get count() {
    return this.order.length;
  }

  /** Rows used on the current page. */
  get rows() {
    return Math.ceil(this.pageIndices().length / this.columns);
  }

  get pageCount() {
    return Math.ceil(this.count / this.pageSize);
  }

  /** The page (from 0) holding the selected level. */
  get page() {
    return Math.floor(this.selectedIndex / this.pageSize);
  }

  /** The level indices on a page (default: the current one). */
  pageIndices(page = this.page) {
    const start = page * this.pageSize;
    const end = Math.min(this.count, start + this.pageSize);
    return Array.from({ length: Math.max(0, end - start) }, (_, i) => start + i);
  }

  /**
   * Show the next (1) or previous (-1) page, wrapping, keeping the selection
   * at the same place on the grid (or the last level, on a shorter page).
   */
  changePage(delta) {
    if (this.pageCount < 2 || delta === 0) return this.selectedIndex;
    const offset = this.selectedIndex % this.pageSize;
    const page = (this.page + Math.sign(delta) + this.pageCount) % this.pageCount;
    this.selectedIndex = Math.min(this.count - 1, page * this.pageSize + offset);
    return this.selectedIndex;
  }

  get selectedName() {
    return this.order[this.selectedIndex];
  }

  isUnlocked(index) {
    const name = this.nameAt(index);
    return name !== undefined && this.progress.isUnlocked(name);
  }

  isCompleted(index) {
    const name = this.nameAt(index);
    return name !== undefined && this.progress.isCompleted(name);
  }

  /** The cell at a grid position on the current page, or undefined if it does not exist. */
  cellAt(row, col) {
    if (row < 0 || col < 0 || col >= this.columns) return undefined;
    const index = this.page * this.pageSize + row * this.columns + col;
    return index < this.count && row * this.columns + col < this.pageSize ? index : undefined;
  }

  /** Select an index; returns true if it exists (locked levels can be selected). */
  select(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.count) return false;
    this.selectedIndex = index;
    return true;
  }

  /**
   * Move the selection. Horizontal moves wrap through the whole list, on to
   * the next or previous page (so a gamepad can reach every level with
   * left/right); vertical moves stay in the same column on the same page and
   * clamp to existing rows.
   */
  move(dx, dy = 0) {
    if (dy !== 0) {
      const offset = this.selectedIndex % this.pageSize;
      const row = Math.floor(offset / this.columns);
      const col = offset % this.columns;
      const maxRow = this.rows - 1;
      const nextRow = Math.max(0, Math.min(maxRow, row + Math.sign(dy)));
      const idx = this.cellAt(nextRow, col);
      if (idx !== undefined) this.selectedIndex = idx;
      return this.selectedIndex;
    }
    if (dx !== 0) {
      this.selectedIndex = (this.selectedIndex + Math.sign(dx) + this.count) % this.count;
    }
    return this.selectedIndex;
  }

  canPlay() {
    return this.isUnlocked(this.selectedIndex);
  }

  /** The level to launch, or null while a locked level is selected. */
  play() {
    return this.canPlay() ? this.selectedName : null;
  }

  /** All cells for drawing, in grid order; row and col are on the cell's page. */
  get cells() {
    return this.order.map((name, index) => ({
      name,
      index,
      page: Math.floor(index / this.pageSize),
      row: Math.floor((index % this.pageSize) / this.columns),
      col: index % this.columns,
      unlocked: this.isUnlocked(index),
      completed: this.isCompleted(index),
      selected: index === this.selectedIndex,
    }));
  }
}
