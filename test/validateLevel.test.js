// T-7.3.3: validating level files, with clear errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateLevel, parseLevel, LevelError } from '../src/levels/validateLevel.js';
import { levelNames, readLevelFile } from './levelFiles.js';

const GOOD = {
  format: 1,
  name: 'Good',
  map: [
    '########',
    '#....EE#',
    '#1.2.C.#',
    '########',
  ],
};
const withMap = (map) => ({ ...GOOD, map });
const problemsOf = (data) => validateLevel(data);

test('a valid level has no problems, and parseLevel loads it', () => {
  assert.deepEqual(problemsOf(GOOD), []);
  assert.equal(parseLevel(GOOD, 'good.json').name, 'Good');
});

test('every level file in levels/ is valid', () => {
  const names = levelNames();
  assert.ok(names.includes('sandbox'));
  for (const name of names) {
    assert.deepEqual(problemsOf(readLevelFile(name)), [], `levels/${name}.json`);
  }
});

test('not exactly two spawns: missing and duplicated, with positions', () => {
  const problems = problemsOf(withMap(['########', '#1...EE#', '#1.....#', '########']));
  assert.deepEqual(problems, [
    '2 player 1 spawns ("1") at row 2 column 2, row 3 column 2: there must be exactly one',
    'no player 2 spawn ("2") in the map: there must be exactly one',
  ]);
});

test('an unknown tile is reported with its row and column, and the legend', () => {
  const [problem] = problemsOf(withMap(['########', '#..x.EE#', '#1.2...#', '########']));
  assert.match(problem, /^map row 2, column 4: unknown tile "x" \(allowed: # solid, \. empty, 1 player 1 spawn/);
});

test('lots of unknown tiles are summarized after the first ten', () => {
  const problems = problemsOf(withMap(['xxxxxxxxxxxxxxx', '#1.2.......EE.#']));
  assert.equal(problems.filter((p) => p.startsWith('map row 1')).length, 10);
  assert.ok(problems.includes('... and 5 more unknown tiles'));
});

test('rows of different widths are reported', () => {
  const problems = problemsOf(withMap(['########', '#1.2.EE#', '#......', '########']));
  assert.deepEqual(problems, ['map row 3 is 7 tiles wide, but row 1 is 8: every row must be the same width']);
});

test('the exit needs at least two tiles', () => {
  const problems = problemsOf(withMap(['########', '#1.2..E#', '########']));
  assert.deepEqual(problems, ['the exit ("E") needs at least 2 tiles so both squares fit; found 1']);
});

test('the exit tiles must be connected (diagonal does not count)', () => {
  const problems = problemsOf(withMap(['########', '#E....E#', '#1.2..E#', '#E.....#', '########']));
  assert.deepEqual(problems, [
    'the exit tiles ("E") must all be connected; found 3 separate groups, starting at row 2 column 2, row 2 column 7, row 4 column 2',
  ]);
  assert.deepEqual(problemsOf(withMap(['########', '#1.2.E.#', '#....E.#', '########'])), [], 'one above the other is fine');
  assert.equal(problemsOf(withMap(['########', '#1.2.E.#', '#.....E#', '########'])).length, 1, 'diagonal is two groups');
});

test('a level must fit on screen at the minimum zoom: at most 50 × 25 tiles (US-5.3)', () => {
  const box = (cols, rows) => [
    '#'.repeat(cols),
    '#1.2' + '.'.repeat(cols - 7) + 'EE#',
    ...Array.from({ length: rows - 3 }, () => '#' + '.'.repeat(cols - 2) + '#'),
    '#'.repeat(cols),
  ];
  assert.deepEqual(problemsOf(withMap(box(50, 25))), []);
  assert.deepEqual(problemsOf(withMap(box(51, 25))), [
    'the map is 51 × 25 tiles, but at most 50 × 25 fit on screen with the squares still readable',
  ]);
  assert.equal(problemsOf(withMap(box(50, 26))).length, 1);
});

test('checkpoints must stand on a solid tile (US-4.4)', () => {
  const problems = problemsOf(withMap(['########', '#.C..EE#', '#1.2..C#', '###.####']));
  assert.deepEqual(problems, [
    'checkpoints ("C") must stand on a solid tile ("#"), so a respawned square lands there; not at row 2 column 3',
  ]);
  // Above a gap in the bottom edge, there is nothing to stand on either.
  assert.equal(problemsOf(withMap(['########', '#....EE#', '#1.2C..#', '####.###'])).length, 1);
});

test('format, name and unknown fields', () => {
  assert.deepEqual(problemsOf({ name: 'x', map: GOOD.map }), ['"format" is missing (this game reads format 1)']);
  assert.deepEqual(problemsOf({ ...GOOD, format: 2 }), ['"format" is 2, but this game reads format 1']);
  assert.deepEqual(problemsOf({ ...GOOD, name: '  ' }), ['"name" must be a non-empty string']);
  const { name, ...noName } = GOOD;
  assert.deepEqual(problemsOf({ ...noName, nmae: name }), [
    'unknown field "nmae" (fields are: format, name, map)',
    '"name" must be a non-empty string',
  ]);
});

test('a missing or malformed map stops further map checks', () => {
  assert.deepEqual(problemsOf({ format: 1, name: 'x' }), ['"map" must be a non-empty list of rows (strings)']);
  assert.deepEqual(problemsOf({ ...GOOD, map: [] }), ['"map" must be a non-empty list of rows (strings)']);
  assert.deepEqual(problemsOf({ ...GOOD, map: ['####', 7, '####'] }), ['"map" rows must be strings: row 2 is not']);
});

test('not a JSON object at all', () => {
  for (const bad of [null, [], 'level', 42]) {
    assert.deepEqual(problemsOf(bad), ['the file must contain a JSON object with "format", "name" and "map"']);
  }
});

test('all problems are reported together', () => {
  const problems = problemsOf({ format: 3, map: ['#####', '#..x#', '#####'] });
  assert.equal(problems.length, 6); // format, name, unknown tile, spawn 1, spawn 2, exit
});

test('parseLevel throws a LevelError naming the file and listing every problem', () => {
  const bad = withMap(['########', '#1...EE#', '########']);
  assert.throws(
    () => parseLevel(bad, 'levels/bad.json'),
    (e) =>
      e instanceof LevelError &&
      e.source === 'levels/bad.json' &&
      e.problems.length === 1 &&
      e.message === 'Level levels/bad.json has 1 problem:\n  - no player 2 spawn ("2") in the map: there must be exactly one',
  );
});
