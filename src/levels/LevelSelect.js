// Level select rules (US-4.6): a grid of all levels in play order, showing
// which are locked, unlocked and completed. Selecting a locked level is
// allowed so players can see it, but only unlocked levels can be played.
//
// Pure JS (no Phaser) so it can be unit tested in Node. The Phaser grid screen
// is src/scenes/LevelSelectScene.js.

export const SELECT_COLUMNS = 5;

export class LevelSelect {
  /**
   * @param {readonly string[]} order level names in play order
   * @param {import('./ProgressStore.js').ProgressStore} progress
   * @param {{ columns?: number, selected?: string | null }} [options]
   */
  constructor(order, progress, { columns = SELECT_COLUMNS, selected = null } = {}) {
    if (!Array.isArray(order) || order.length === 0) {
      throw new Error('LevelSelect: level order must not be empty');
    }
    this.order = [...order];
    this.progress = progress;
    this.columns = columns;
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

  get rows() {
    return Math.ceil(this.count / this.columns);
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

  /** The cell at a grid position, or undefined if it does not exist. */
  cellAt(row, col) {
    if (row < 0 || col < 0 || col >= this.columns) return undefined;
    const index = row * this.columns + col;
    return index < this.count ? index : undefined;
  }

  /** Select an index; returns true if it exists (locked levels can be selected). */
  select(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.count) return false;
    this.selectedIndex = index;
    return true;
  }

  /**
   * Move the selection. Horizontal moves wrap through the whole list (so a
   * gamepad can reach every level with left/right); vertical moves stay in
   * the same column and clamp to existing rows.
   */
  move(dx, dy = 0) {
    if (dy !== 0) {
      const row = Math.floor(this.selectedIndex / this.columns);
      const col = this.selectedIndex % this.columns;
      const maxRow = Math.floor((this.count - 1) / this.columns);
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

  /** All cells for drawing, in grid order. */
  get cells() {
    return this.order.map((name, index) => ({
      name,
      index,
      row: Math.floor(index / this.columns),
      col: index % this.columns,
      unlocked: this.isUnlocked(index),
      completed: this.isCompleted(index),
      selected: index === this.selectedIndex,
    }));
  }
}
