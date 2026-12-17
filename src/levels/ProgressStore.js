// Saved level progression (T-4.3.5): which levels have been completed,
// persisted between sessions as JSON in local storage (normally
// window.localStorage), with serialize/loadSerialized for a local file.
//
// Pure JS (no Phaser) so it can be unit tested in Node. Storage is injected;
// null disables persistence.

export const STORAGE_KEY = 'stack.progress';

/** Levels that were renamed: saved progress under the old name still counts. */
export const RENAMED_LEVELS = Object.freeze({ '15-finale': '15-crossroads' });
export const PROGRESS_VERSION = 1;

export class ProgressStore {
  /**
   * @param {string[]} order level names in play order
   * @param {Pick<Storage, 'getItem' | 'setItem'> | null} [storage]
   */
  constructor(order, storage = null) {
    if (!Array.isArray(order) || order.length === 0) {
      throw new Error('ProgressStore: level order must not be empty');
    }
    if (new Set(order).size !== order.length) {
      throw new Error('ProgressStore: duplicate level names in order');
    }
    this.order = [...order];
    this.storage = storage;
    this.completed = [];
    this.listeners = new Set();
    this.read();
  }

  /** Completed level names, in the order they were completed. */
  get completedLevels() {
    return this.completed.slice();
  }

  isCompleted(name) {
    return this.completed.includes(name);
  }

  /**
   * Levels unlock in order: the first level is always open, and completing a
   * level unlocks the next one (the level itself stays unlocked).
   */
  isUnlocked(name) {
    const i = this.order.indexOf(name);
    if (i === -1) return false;
    if (i === 0) return true;
    return this.completed.includes(name) || this.completed.includes(this.order[i - 1]);
  }

  /** The first level not completed yet, or the first level after all are done. */
  currentLevel() {
    return this.order.find((name) => !this.completed.includes(name)) ?? this.order[0];
  }

  /**
   * Mark a level complete and save. Returns true if it was newly completed.
   * Unknown level names are ignored.
   */
  complete(name) {
    if (!this.order.includes(name) || this.completed.includes(name)) return false;
    this.completed.push(name);
    this.write(this.serialize());
    this.notify();
    return true;
  }

  /** Clear all completed levels and save. */
  reset() {
    this.completed = [];
    this.write(this.serialize());
    this.notify();
  }

  /** Plain-data progress, suitable for JSON. */
  toJSON() {
    return { version: PROGRESS_VERSION, completed: this.completed.slice() };
  }

  serialize() {
    return JSON.stringify(this.toJSON());
  }

  /**
   * Load progress from a serialized string (for example the contents of a
   * local file). Invalid data is ignored and returns false.
   */
  loadSerialized(text) {
    const next = parseProgress(text, this.order);
    if (next === null) return false;
    this.completed = next;
    this.write(this.serialize());
    this.notify();
    return true;
  }

  /** @returns {() => void} unsubscribe */
  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const listener of this.listeners) listener(this);
  }

  read() {
    try {
      const text = this.storage ? this.storage.getItem(STORAGE_KEY) : null;
      const parsed = parseProgress(text, this.order);
      if (parsed !== null) this.completed = parsed;
    } catch {
      // Private browsing / disabled storage: start fresh, keep working.
    }
  }

  write(text) {
    try {
      if (this.storage) this.storage.setItem(STORAGE_KEY, text);
    } catch {
      // Ignored, see read().
    }
  }
}

/**
 * Parse stored progress JSON. Returns completed level names (known ones, no
 * duplicates, in play order), or null if the data is missing or malformed.
 */
export function parseProgress(text, order) {
  if (typeof text !== 'string' || text.trim() === '') return null;
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data.version !== PROGRESS_VERSION) return null;
  if (!Array.isArray(data.completed)) return null;
  const known = new Set(order);
  const done = [];
  for (const saved of data.completed) {
    const name = RENAMED_LEVELS[saved] ?? saved;
    if (typeof name === 'string' && known.has(name) && !done.includes(name)) done.push(name);
  }
  return done;
}
