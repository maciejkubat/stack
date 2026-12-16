// Checks a level file against the format (US-7.3, docs/levels.md) and lists
// every problem in plain words, with map positions counted from 1 as a text
// editor shows them.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

import {
  FORMAT_VERSION,
  MAX_LEVEL_TILES,
  MIN_EXIT_TILES,
  PLATFORM_FIELDS,
  TILES,
  TILE_NAMES,
} from './format.js';
import { loadLevel } from './loadLevel.js';

const FIELDS = ['format', 'name', 'map', 'platforms'];
// Unknown characters past this many are summarized, not listed one by one.
const MAX_LISTED = 10;
const MAX_LISTED_PLATFORM_TILES = 5;

/** A level file that doesn't follow the format; `problems` lists why. */
export class LevelError extends Error {
  constructor(source, problems) {
    const count = problems.length === 1 ? '1 problem' : `${problems.length} problems`;
    super(`Level ${source} has ${count}:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'LevelError';
    this.source = source;
    this.problems = problems;
  }
}

/**
 * @param {unknown} data a parsed level file
 * @returns {string[]} problems; empty if the level is valid
 */
export function validateLevel(data) {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return ['the file must contain a JSON object with "format", "name" and "map"'];
  }
  const problems = [];

  for (const key of Object.keys(data)) {
    if (!FIELDS.includes(key)) problems.push(`unknown field "${key}" (fields are: ${FIELDS.join(', ')})`);
  }

  if (!('format' in data)) {
    problems.push(`"format" is missing (this game reads format ${FORMAT_VERSION})`);
  } else if (data.format !== FORMAT_VERSION) {
    problems.push(`"format" is ${JSON.stringify(data.format)}, but this game reads format ${FORMAT_VERSION}`);
  }

  if (typeof data.name !== 'string' || data.name.trim() === '') {
    problems.push('"name" must be a non-empty string');
  }

  const { map } = data;
  if (!Array.isArray(map) || map.length === 0) {
    problems.push('"map" must be a non-empty list of rows (strings)');
    return problems;
  }
  const badRows = map.map((row, i) => (typeof row === 'string' ? null : i + 1)).filter(Boolean);
  if (badRows.length) {
    problems.push(`"map" rows must be strings: row ${badRows.join(', ')} ${badRows.length === 1 ? 'is' : 'are'} not`);
    return problems;
  }

  const width = map[0].length;
  map.forEach((row, i) => {
    if (row.length !== width) {
      problems.push(`map row ${i + 1} is ${row.length} tiles wide, but row 1 is ${width}: every row must be the same width`);
    }
  });

  // The camera can always show both squares only if the whole level fits on
  // screen at its minimum zoom (US-5.3).
  const widest = Math.max(...map.map((row) => row.length));
  if (widest > MAX_LEVEL_TILES.cols || map.length > MAX_LEVEL_TILES.rows) {
    problems.push(
      `the map is ${widest} × ${map.length} tiles, but at most ${MAX_LEVEL_TILES.cols} × ${MAX_LEVEL_TILES.rows} fit on screen with the squares still readable`,
    );
  }

  const allowed = Object.values(TILES);
  const unknown = [];
  map.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (!allowed.includes(row[c])) unknown.push({ ch: row[c], row: r + 1, col: c + 1 });
    }
  });
  if (unknown.length) {
    const legend = allowed.map((ch) => `${ch} ${TILE_NAMES[ch]}`).join(', ');
    for (const u of unknown.slice(0, MAX_LISTED)) {
      problems.push(`map row ${u.row}, column ${u.col}: unknown tile ${JSON.stringify(u.ch)} (allowed: ${legend})`);
    }
    if (unknown.length > MAX_LISTED) problems.push(`... and ${unknown.length - MAX_LISTED} more unknown tiles`);
  }

  const positions = (ch) => {
    const found = [];
    map.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) if (row[c] === ch) found.push({ row: r, col: c });
    });
    return found;
  };
  const at = (list) => list.map((p) => `row ${p.row + 1} column ${p.col + 1}`).join(', ');

  for (const ch of [TILES.SPAWN_1, TILES.SPAWN_2]) {
    const found = positions(ch);
    if (found.length === 0) {
      problems.push(`no ${TILE_NAMES[ch]} ("${ch}") in the map: there must be exactly one`);
    } else if (found.length > 1) {
      problems.push(`${found.length} ${TILE_NAMES[ch]}s ("${ch}") at ${at(found)}: there must be exactly one`);
    }
  }

  const exit = positions(TILES.EXIT);
  if (exit.length < MIN_EXIT_TILES) {
    problems.push(
      `the exit ("${TILES.EXIT}") needs at least ${MIN_EXIT_TILES} tiles so both squares fit; found ${exit.length}`,
    );
  } else {
    const groups = connectedGroups(exit);
    if (groups.length > 1) {
      const starts = groups.map((g) => `row ${g[0].row + 1} column ${g[0].col + 1}`).join(', ');
      problems.push(
        `the exit tiles ("${TILES.EXIT}") must all be connected; found ${groups.length} separate groups, starting at ${starts}`,
      );
    }
  }

  // A square respawning at a checkpoint must land on it, not fall again.
  const floating = positions(TILES.CHECKPOINT).filter((p) => map[p.row + 1]?.[p.col] !== TILES.SOLID);
  if (floating.length > 0) {
    problems.push(
      `checkpoints ("${TILES.CHECKPOINT}") must stand on a solid tile ("${TILES.SOLID}"), so a respawned square lands there; not at ${at(floating)}`,
    );
  }

  // A pressure button (US-4.5) is a tile a square stands in, on solid floor.
  const buttons = positions(TILES.BUTTON);
  const unsupported = buttons.filter((p) => map[p.row + 1]?.[p.col] !== TILES.SOLID);
  if (unsupported.length > 0) {
    problems.push(
      `pressure buttons ("${TILES.BUTTON}") must stand on a solid tile ("${TILES.SOLID}"), so a square can stand on them; not at ${at(unsupported)}`,
    );
  }
  const doors = positions(TILES.DOOR);
  if (doors.length > 0 && buttons.length === 0) {
    problems.push(`doors ("${TILES.DOOR}") need at least one pressure button ("${TILES.BUTTON}") to open them`);
  }
  if (buttons.length > 0 && doors.length === 0) {
    problems.push(`pressure buttons ("${TILES.BUTTON}") need at least one door ("${TILES.DOOR}") to open`);
  }

  // Moving platforms (US-4.5): optional top-level list. Their whole route
  // must stay inside the map and out of solid terrain (or closed doors).
  if ('platforms' in data) {
    if (!Array.isArray(data.platforms)) {
      problems.push('"platforms" must be a list of moving platforms');
    } else {
      data.platforms.forEach((p, i) => {
        problems.push(...validatePlatform(p, i + 1, map, width));
      });
    }
  }

  return problems;
}

/** Problems with one moving-platform entry (all in plain words). */
function validatePlatform(p, n, map, width) {
  const label = `moving platform ${n}`;
  const rows = map.length;
  if (p === null || typeof p !== 'object' || Array.isArray(p)) {
    return [`${label} must be an object with fields: ${PLATFORM_FIELDS.join(', ')}`];
  }
  const problems = [];
  for (const key of Object.keys(p)) {
    if (!PLATFORM_FIELDS.includes(key)) {
      problems.push(`${label}: unknown field "${key}" (fields are: ${PLATFORM_FIELDS.join(', ')})`);
    }
  }
  for (const key of ['x', 'y', 'dx', 'dy']) {
    if (!Number.isInteger(p[key])) problems.push(`${label}: "${key}" must be an integer number of tiles`);
  }
  if (!Number.isInteger(p.w) || p.w < 1) {
    problems.push(`${label}: "w" must be a positive integer number of tiles`);
  }
  if (typeof p.period !== 'number' || !Number.isFinite(p.period) || p.period <= 0) {
    problems.push(`${label}: "period" must be a positive number of seconds`);
  }
  if ('phase' in p && (typeof p.phase !== 'number' || !Number.isFinite(p.phase) || p.phase < 0 || p.phase >= 1)) {
    problems.push(`${label}: "phase" must be a number from 0 up to (not including) 1`);
  }
  const ints = ['x', 'y', 'w', 'dx', 'dy'].every((k) => Number.isInteger(p[k])) && p.w >= 1;
  if (!ints) return problems;
  if (p.dx === 0 && p.dy === 0) {
    problems.push(`${label}: "dx" and "dy" cannot both be 0, or it would not move`);
    return problems;
  }
  const inside = (x, y) => x >= 0 && y >= 0 && x + p.w <= width && y + 1 <= rows;
  if (!inside(p.x, p.y) || !inside(p.x + p.dx, p.y + p.dy)) {
    problems.push(
      `${label} is outside the map: its footprint must stay within columns 1-${width} and rows 1-${rows}`,
    );
    return problems;
  }
  const c0 = Math.min(p.x, p.x + p.dx);
  const c1 = Math.max(p.x, p.x + p.dx) + p.w - 1;
  const r0 = Math.min(p.y, p.y + p.dy);
  const r1 = Math.max(p.y, p.y + p.dy);
  const blocked = [];
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (map[r][c] === TILES.SOLID || map[r][c] === TILES.DOOR) blocked.push({ row: r, col: c });
    }
  }
  if (blocked.length > 0) {
    const shown = blocked
      .slice(0, MAX_LISTED_PLATFORM_TILES)
      .map((b) => `row ${b.row + 1} column ${b.col + 1}`)
      .join(', ');
    const extra = blocked.length > MAX_LISTED_PLATFORM_TILES ? `, and ${blocked.length - MAX_LISTED_PLATFORM_TILES} more` : '';
    problems.push(`${label} passes through solid tiles ("${TILES.SOLID}" or "${TILES.DOOR}") at ${shown}${extra}`);
  }
  return problems;
}

/** Splits tiles into groups connected side by side or one above the other. */
function connectedGroups(tiles) {
  const key = (t) => `${t.row},${t.col}`;
  const remaining = new Map(tiles.map((t) => [key(t), t]));
  const groups = [];
  for (const start of tiles) {
    if (!remaining.has(key(start))) continue;
    const group = [];
    const queue = [start];
    remaining.delete(key(start));
    while (queue.length) {
      const t = queue.shift();
      group.push(t);
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${t.row + dr},${t.col + dc}`;
        if (remaining.has(k)) {
          queue.push(remaining.get(k));
          remaining.delete(k);
        }
      }
    }
    groups.push(group);
  }
  return groups;
}

/**
 * Validates and loads a level file.
 * @param {unknown} data a parsed level file
 * @param {string} source what to call it in errors, e.g. 'levels/sandbox.json'
 * @returns {import('./loadLevel.js').Level}
 * @throws {LevelError} listing every problem, if the level is invalid
 */
export function parseLevel(data, source) {
  const problems = validateLevel(data);
  if (problems.length) throw new LevelError(source, problems);
  return loadLevel(data);
}
