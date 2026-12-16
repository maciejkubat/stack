// Which palette is active. Cycles through the palettes, notifies listeners,
// and remembers the choice (by name) in storage across sessions.
//
// Pure JS (no Phaser) so it can be unit tested in Node. Storage is injected
// (normally `window.localStorage`); null disables persistence.

export const STORAGE_KEY = 'stack.palette';

export class PaletteStore {
  /**
   * @param {object[]} palettes each with a unique `name`; the first is the default
   * @param {Pick<Storage, 'getItem' | 'setItem'> | null} [storage]
   */
  constructor(palettes, storage = null) {
    if (palettes.length === 0) throw new Error('PaletteStore: no palettes');
    this.palettes = palettes;
    this.storage = storage;
    this.listeners = new Set();
    const saved = this.read();
    this.index = Math.max(0, palettes.findIndex((p) => p.name === saved));
  }

  get current() {
    return this.palettes[this.index];
  }

  next() {
    this.select((this.index + 1) % this.palettes.length);
  }

  previous() {
    this.select((this.index - 1 + this.palettes.length) % this.palettes.length);
  }

  select(index) {
    if (index === this.index) return;
    this.index = index;
    this.write(this.current.name);
    for (const listener of this.listeners) listener(this.current);
  }

  /** @returns {() => void} unsubscribe */
  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // Storage can throw (private browsing, quota, disabled cookies); the game
  // should still work, just without remembering the palette.
  read() {
    try {
      return this.storage ? this.storage.getItem(STORAGE_KEY) : null;
    } catch {
      return null;
    }
  }

  write(name) {
    try {
      if (this.storage) this.storage.setItem(STORAGE_KEY, name);
    } catch {
      // Ignored, see read().
    }
  }
}
