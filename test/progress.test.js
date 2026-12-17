// US-4.1, US-4.3: winning a level, moving on, and the level order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVEL_ORDER, nextLevel, isInExit, countInExit, isLevelComplete } from '../src/levels/progress.js';
import { SOLVERS, runLevel } from './levelSolvers.js';
import { levelNames, loadLevelFile } from './levelFiles.js';

const level = { exit: { bounds: { x: 800, y: 288, w: 128, h: 64 } } };
const sq = (x, y, onGround = true) => ({ x, y, w: 32, h: 32, onGround });

test('a square standing with its center inside the exit zone is in', () => {
  assert.equal(isInExit(level, sq(832, 320)), true);
  assert.equal(isInExit(level, sq(780, 320)), false, 'center left of the zone');
  assert.equal(isInExit(level, sq(790, 320)), true, 'center just inside');
});

test('a square in the air inside the zone does not count', () => {
  assert.equal(isInExit(level, sq(832, 300, false)), false);
});

test('the level is complete only when both squares are in', () => {
  assert.equal(countInExit(level, [sq(832, 320), sq(100, 448)]), 1);
  assert.equal(isLevelComplete(level, [sq(832, 320), sq(100, 448)]), false);
  assert.equal(isLevelComplete(level, [sq(832, 320), sq(864, 320)]), true);
  assert.equal(isLevelComplete(level, []), false);
});

test('a stack standing in the exit counts as both in', () => {
  assert.equal(isLevelComplete(level, [sq(832, 320), sq(832, 288)]), true);
});

test('every progression level has a scripted solution, and is completed only when both are in', () => {
  assert.deepEqual(Object.keys(SOLVERS).sort(), LEVEL_ORDER.slice().sort());
  for (const name of LEVEL_ORDER) {
    const lvl = loadLevelFile(name);
    const { history, events } = runLevel(name, SOLVERS[name](lvl), 3600);
    assert.deepEqual(events, [], `${name}: the scripted solution should not die or reset`);
    const doneAt = history.findIndex((h) => isLevelComplete(lvl, h.map((s) => ({ ...s, w: 32, h: 32 }))));
    assert.ok(doneAt > 0, `${name} never completed`);
    const counts = history.slice(0, doneAt).map((h) => countInExit(lvl, h.map((s) => ({ ...s, w: 32, h: 32 }))));
    assert.ok(counts.every((c) => c < 2), `${name}: counted complete early`);
  }
});

test('the 33-level order: every level file is called, no repeats, and nextLevel walks it', () => {
  const files = levelNames().sort();
  assert.equal(LEVEL_ORDER.length, 33, '15 progression levels (US-4.3), 15 more (16-30) and 3 for square sizes (US-2.5)');
  assert.deepEqual(LEVEL_ORDER.slice().sort(), files, 'every level file must be in LEVEL_ORDER');
  assert.equal(new Set(LEVEL_ORDER).size, LEVEL_ORDER.length);
  assert.deepEqual(LEVEL_ORDER, [
    '01-move',
    '02-stack',
    '03-carry',
    '04-dismount',
    '05-swap',
    '06-spikes',
    '07-platform',
    '08-doors',
    '09-gauntlet',
    '10-split',
    '11-wobble',
    '12-ferry',
    '13-switchback',
    '14-tower',
    '15-crossroads',
    '16-ascent',
    '17-stepping-stones',
    '18-lift-off',
    '19-overhang',
    '20-shuttle-run',
    '21-zigzag',
    '22-relay-heights',
    '23-lift-shaft',
    '24-canopy',
    '25-spire',
    '26-crosswinds',
    '27-machinery',
    '28-freight',
    '29-summit',
    '30-finale',
    '31-big-and-small',
    '32-whos-on-top',
    '33-heavy-lifting',
  ]);
  for (let i = 0; i < LEVEL_ORDER.length - 1; i++) {
    assert.equal(nextLevel(LEVEL_ORDER[i]), LEVEL_ORDER[i + 1]);
  }
  assert.equal(nextLevel(LEVEL_ORDER.at(-1)), null, 'the last level has no next');
  assert.equal(nextLevel('unknown'), null, 'a level not in the run has no next');
});
