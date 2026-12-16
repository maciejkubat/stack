// US-4.1: winning a level, and moving on to the next one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVEL_ORDER, nextLevel, isInExit, countInExit, isLevelComplete } from '../src/levels/progress.js';
import { SOLVERS, runLevel } from './levelSolvers.js';
import { levelNames, loadLevelFile } from './levelFiles.js';

const level = loadLevelFile('wall'); // exit bounds x 800..928, y 288..352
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

test('every level with a scripted solution is completed, and not before both are in', () => {
  for (const name of Object.keys(SOLVERS)) {
    assert.ok(LEVEL_ORDER.includes(name), `${name} has a solver but is not in LEVEL_ORDER`);
    const lvl = loadLevelFile(name);
    const { history } = runLevel(name, SOLVERS[name](lvl), 900);
    const doneAt = history.findIndex((h) => isLevelComplete(lvl, h.map((s) => ({ ...s, w: 32, h: 32 }))));
    assert.ok(doneAt > 0, `${name} never completed`);
    const counts = history.slice(0, doneAt).map((h) => countInExit(lvl, h.map((s) => ({ ...s, w: 32, h: 32 }))));
    assert.ok(counts.every((c) => c < 2), `${name}: counted complete early`);
  }
});

test('the level order: all level files are called, no repeats, and nextLevel walks it to the end', () => {
  const files = levelNames().sort();
  assert.deepEqual(LEVEL_ORDER.slice().sort(), files, 'every level file must be in LEVEL_ORDER');
  assert.equal(new Set(LEVEL_ORDER).size, LEVEL_ORDER.length);
  assert.deepEqual(LEVEL_ORDER, ['pits', 'ceiling', 'wall', 'gap', 'hazards', 'sandbox', 'big']);
  assert.equal(nextLevel('pits'), 'ceiling');
  assert.equal(nextLevel('ceiling'), 'wall');
  assert.equal(nextLevel('wall'), 'gap');
  assert.equal(nextLevel('gap'), 'hazards');
  assert.equal(nextLevel('hazards'), 'sandbox');
  assert.equal(nextLevel('sandbox'), 'big');
  assert.equal(nextLevel('big'), null, 'the last level has no next');
  assert.equal(nextLevel('unknown'), null, 'a level not in the run has no next');
});
