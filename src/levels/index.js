// Every level file in levels/, bundled by Vite (import.meta.glob, so this
// module is browser-only; tests read the files directly). Adding a level means
// adding a file. The key is the file name without .json.

import { LEVEL_ORDER } from './progress.js';

const files = import.meta.glob('../../levels/*.json', { eager: true, import: 'default' });

export const LEVEL_FILES = Object.fromEntries(
  Object.entries(files).map(([path, data]) => [path.split('/').pop().replace(/\.json$/, ''), data]),
);

/** The level played when none is chosen (?level=<name> chooses one): the first in the run. */
export const DEFAULT_LEVEL = LEVEL_ORDER[0];
