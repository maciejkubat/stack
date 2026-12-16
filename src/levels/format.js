// The level file format (US-7.3, US-4.5). See docs/levels.md.
//
// A level is a JSON file in levels/:
//   {
//     "format": 1,
//     "name": "Sandbox",
//     "map": ["#####", "#1.2#", ...],   one string per row of tiles
//     "platforms": [ ... ]             optional moving platforms (US-4.5)
//   }

import { CAMERA, PHYSICS, WORLD_VIEW } from '../config.js';
import { maxLevelTiles } from '../render/camera.js';

/** The only format version this game reads. */
export const FORMAT_VERSION = 1;

/** Map characters. Anything else in a map is an error. */
export const TILES = Object.freeze({
  SOLID: '#',
  EMPTY: '.',
  SPAWN_1: '1',
  SPAWN_2: '2',
  EXIT: 'E',
  CHECKPOINT: 'C',
  SPIKE: '^',
  BUTTON: 'B',
  DOOR: 'D',
});

/** What each character means, for error messages and the docs. */
export const TILE_NAMES = Object.freeze({
  [TILES.SOLID]: 'solid',
  [TILES.EMPTY]: 'empty',
  [TILES.SPAWN_1]: 'player 1 spawn',
  [TILES.SPAWN_2]: 'player 2 spawn',
  [TILES.EXIT]: 'exit',
  [TILES.CHECKPOINT]: 'checkpoint',
  [TILES.SPIKE]: 'spikes',
  [TILES.BUTTON]: 'pressure button',
  [TILES.DOOR]: 'door',
});

/** The fewest exit tiles a level may have: both squares must fit in the exit. */
export const MIN_EXIT_TILES = 2;

/** Fields a moving platform entry may have (US-4.5). */
export const PLATFORM_FIELDS = Object.freeze(['x', 'y', 'w', 'dx', 'dy', 'period', 'phase']);

/**
 * The largest map, in tiles: what fits on screen at the camera's minimum
 * zoom (US-5.3), so both squares can always be in view, still readable.
 */
export const MAX_LEVEL_TILES = Object.freeze(maxLevelTiles(WORLD_VIEW, CAMERA, PHYSICS.tileSize));
