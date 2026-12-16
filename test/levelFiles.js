// Test helper: reads level files from levels/ (the browser gets them through
// Vite instead). It defines no tests; `node --test` loads every .js file under
// test/, which is harmless here.
import { readFileSync, readdirSync } from 'node:fs';
import { loadLevel } from '../src/levels/loadLevel.js';

const LEVELS_DIR = new URL('../levels/', import.meta.url);

/** The parsed JSON of levels/<name>.json. */
export function readLevelFile(name) {
  return JSON.parse(readFileSync(new URL(`${name}.json`, LEVELS_DIR), 'utf8'));
}

/** The loaded level for levels/<name>.json. */
export function loadLevelFile(name) {
  return loadLevel(readLevelFile(name));
}

/** Names of all level files. */
export function levelNames() {
  return readdirSync(LEVELS_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace(/\.json$/, ''));
}
