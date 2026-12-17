// Levels 16-30: bigger than levels 1-15, more varied vertically (ledges to jump
// between, moving platforms and lifts), and harder level by level. Measured on
// the maps and on the scripted solutions played in the real physics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVEL_ORDER, isLevelComplete } from '../src/levels/progress.js';
import { SOLVERS, runLevel } from './levelSolvers.js';
import { loadLevelFile, readLevelFile } from './levelFiles.js';

const OLD = LEVEL_ORDER.slice(0, 15);
const NEW = LEVEL_ORDER.slice(15, 30);
const tiles = (name) => {
  const { map } = readLevelFile(name);
  return map[0].length * map.length;
};

/** Plays a level's solution: how long it takes, and the heights (in tiles) the squares stood on. */
function played(name) {
  const level = loadLevelFile(name);
  const { history } = runLevel(name, SOLVERS[name](level), 3600);
  const done = history.findIndex((h) => isLevelComplete(level, h));
  const heights = new Set();
  for (const h of history) for (const b of h) if (b.onGround && b.groundBody === null) heights.add(Math.round(b.y / 32));
  const rows = [...heights];
  return { seconds: done / 60, heights: rows.length, spread: Math.max(...rows) - Math.min(...rows) };
}
const stats = Object.fromEntries([...OLD, ...NEW].map((name) => [name, { tiles: tiles(name), ...played(name) }]));
const mean = (names, key) => names.reduce((sum, n) => sum + stats[n][key], 0) / names.length;

test('there are 15 new levels, 16 to 30, after the first 15', () => {
  assert.equal(NEW.length, 15);
  assert.equal(NEW[0], '16-ascent');
  assert.equal(NEW.at(-1), '30-finale');
});

test('every new level is bigger than every one of levels 1-15', () => {
  const biggestOld = Math.max(...OLD.map((n) => stats[n].tiles));
  for (const name of NEW) assert.ok(stats[name].tiles > biggestOld, `${name}: ${stats[name].tiles} tiles, not over ${biggestOld}`);
});

test('every new level is played on several heights (at least 4, spread over at least 4 tiles)', () => {
  for (const name of NEW) {
    const { heights, spread } = stats[name];
    assert.ok(heights >= 4 && spread >= 4, `${name}: ${heights} heights over ${spread} tiles`);
  }
  // Far more vertical than the first 15, where most levels are played on one height.
  assert.ok(mean(NEW, 'spread') > 3 * mean(OLD, 'spread'));
});

test('moving platforms and lifts feature throughout the new levels', () => {
  const withPlatforms = NEW.filter((n) => (readLevelFile(n).platforms || []).length > 0);
  assert.ok(withPlatforms.length >= 10, `only ${withPlatforms.length} of 15`);
  const lifts = NEW.flatMap((n) => (readLevelFile(n).platforms || []).filter((p) => p.dy !== 0));
  assert.ok(lifts.length >= 5, `only ${lifts.length} lifts`);
});

test('the new levels get harder: the last five are bigger, more vertical and longer than the first five', () => {
  const first = NEW.slice(0, 5);
  const last = NEW.slice(-5);
  for (const key of ['tiles', 'spread', 'seconds']) {
    assert.ok(mean(last, key) > mean(first, key), `${key}: ${mean(last, key).toFixed(1)} vs ${mean(first, key).toFixed(1)}`);
  }
  // And the finale is the longest of all.
  assert.ok(NEW.every((n) => stats[n].seconds <= stats['30-finale'].seconds));
});
