// US-6.3: level complete summary — time/restart tracking and prompt data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCompletion,
  confirmCompletion,
  countRestart,
  createLevelStats,
  finishLevelStats,
  formatTime,
  tickLevelStats,
} from '../src/gameplay/completion.js';
import { ActionState, neutralSample } from '../src/input/actions.js';

test('T-6.3.1: level stats track simulated time and restarts, and freeze when finished', () => {
  const stats = createLevelStats();
  assert.deepEqual(stats, { time: 0, restarts: 0, finished: false });
  for (let i = 0; i < 60; i++) tickLevelStats(stats, 1 / 60);
  assert.ok(Math.abs(stats.time - 1) < 1e-9);
  assert.equal(countRestart(stats), 1);
  assert.equal(countRestart(stats), 2);
  finishLevelStats(stats);
  assert.equal(stats.finished, true);
  tickLevelStats(stats, 5);
  assert.ok(Math.abs(stats.time - 1) < 1e-9, 'time stops after completion');
  assert.equal(stats.restarts, 2);
});

test('T-6.3.1: formatTime shows seconds with one decimal and minutes after 60 s', () => {
  assert.equal(formatTime(0), '0.0 s');
  assert.equal(formatTime(12.34), '12.3 s');
  assert.equal(formatTime(59.94), '59.9 s');
  assert.equal(formatTime(60), '1:00.0');
  assert.equal(formatTime(65.2), '1:05.2');
  assert.equal(formatTime(125.05), '2:05.1');
  assert.equal(formatTime(-3), '0.0 s');
});

test('T-6.3.2: completion summary has time, restarts and a next-level prompt', () => {
  const stats = createLevelStats();
  tickLevelStats(stats, 12.34);
  countRestart(stats);
  const info = buildCompletion({
    levelName: '01-move',
    levelTitle: 'Move',
    stats,
    nextId: '02-stack',
    nextName: 'Stack',
  });
  assert.equal(info.title, 'Move: complete!');
  assert.equal(info.time, 12.34);
  assert.equal(info.restarts, 1);
  assert.equal(info.action, 'next');
  assert.equal(info.next, '02-stack');
  assert.equal(info.nextName, 'Stack');
  assert.equal(info.nextLine, 'next level: Stack');
  assert.match(info.prompt, /next level/);
});

test('T-6.3.2: after the last level the summary prompts back to the title', () => {
  const stats = createLevelStats();
  const info = buildCompletion({ levelName: '15-finale', levelTitle: 'Finale', stats, nextName: null });
  assert.equal(info.title, 'All levels complete!');
  assert.equal(info.action, 'title');
  assert.equal(info.next, null);
  assert.equal(info.nextLine, 'back to the title');
  assert.match(info.prompt, /title/);
});

test('T-6.3.2: a level launched from level select prompts back to level select', () => {
  const stats = createLevelStats();
  const info = buildCompletion({
    levelName: '03-carry',
    levelTitle: 'Carry',
    stats,
    fromSelect: true,
    nextId: '04-dismount',
    nextName: 'Dismount',
  });
  assert.equal(info.title, 'Carry: complete!');
  assert.equal(info.action, 'select');
  assert.equal(info.next, null);
  assert.equal(info.nextLine, 'back to level select');
  assert.match(info.prompt, /level select/);
});

test('T-6.3.2: jump or pause confirms the summary; held inputs do not repeat', () => {
  const a = [new ActionState(), new ActionState()];
  assert.equal(confirmCompletion(a), false);
  a[0].update({ ...neutralSample(), jump: true });
  assert.equal(confirmCompletion(a), true);
  a[0].update({ ...neutralSample(), jump: true });
  assert.equal(confirmCompletion(a), false, 'holding jump is not a new confirm');
  a[1].update({ ...neutralSample(), pause: true });
  assert.equal(confirmCompletion(a), true);
});
