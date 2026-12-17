// US-6.3: level complete summary — time/restart tracking and prompt data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCompletion,
  confirmCompletion,
  countRestart,
  createCompletionMenu,
  createLevelStats,
  finishLevelStats,
  formatTime,
  tickLevelStats,
  updateCompletionMenu,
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
  assert.deepEqual(info.options.map((o) => o.label), ['Next level', 'Title']);
  assert.match(info.prompt, /choose/);
});

test('T-6.3.2: after the last level the summary prompts back to the title', () => {
  const stats = createLevelStats();
  const info = buildCompletion({ levelName: '15-crossroads', levelTitle: 'Crossroads', stats, nextName: null });
  assert.equal(info.title, 'All levels complete!');
  assert.equal(info.action, 'title');
  assert.equal(info.next, null);
  assert.equal(info.nextLine, 'back to the title');
  assert.deepEqual(info.options.map((o) => o.id), ['title'], 'no next level to offer');
  assert.match(info.prompt, /title/);
});

test('a level launched from level select offers the next level, and the way back to level select', () => {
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
  assert.deepEqual(info.options.map((o) => [o.id, o.label]), [['next', 'Next level'], ['select', 'Level select']]);
  assert.equal(info.action, 'next', 'Next level is the default');
  assert.equal(info.next, '04-dismount');
  assert.equal(info.nextLine, 'next level: Dismount');
  // The last level launched from level select: only the way back.
  const last = buildCompletion({ levelName: '33-heavy-lifting', levelTitle: 'Heavy Lifting', stats, fromSelect: true });
  assert.equal(last.title, 'Heavy Lifting: complete!');
  assert.deepEqual(last.options.map((o) => o.id), ['select']);
  assert.equal(last.nextLine, 'back to level select');
  assert.match(last.prompt, /level select/);
});

test('the summary menu: left/right choose (once per press, clamped), jump or pause confirms', () => {
  const options = buildCompletion({ levelName: 'a', levelTitle: 'A', stats: createLevelStats(), nextId: 'b', nextName: 'B' }).options;
  const a = [new ActionState(), new ActionState()];
  const step = (p, sample) => {
    a[p].update({ ...neutralSample(), ...sample });
    a[1 - p].update(neutralSample());
  };
  // Player 1 was holding right as the level ended: that doesn't move the selection.
  a[0].update({ ...neutralSample(), moveX: 1 });
  const menu = createCompletionMenu(a);
  assert.equal(updateCompletionMenu(menu, options, a), null);
  assert.equal(menu.index, 0);
  step(0, {});
  step(1, { moveX: 1 });
  assert.equal(updateCompletionMenu(menu, options, a), null);
  assert.equal(menu.index, 1, 'a new right press moves to the second option');
  step(1, { moveX: 1 });
  updateCompletionMenu(menu, options, a);
  assert.equal(menu.index, 1, 'holding does not move again');
  step(1, {});
  updateCompletionMenu(menu, options, a);
  step(1, { moveX: 1 });
  updateCompletionMenu(menu, options, a);
  assert.equal(menu.index, 1, 'clamped at the last option');
  step(0, { moveX: -1 });
  updateCompletionMenu(menu, options, a);
  assert.equal(menu.index, 0);
  step(0, { jump: true });
  assert.equal(updateCompletionMenu(menu, options, a), 'next');
  step(1, {});
  step(0, {});
  step(1, { moveX: 1 });
  updateCompletionMenu(menu, options, a);
  step(1, { pause: true });
  assert.equal(updateCompletionMenu(menu, options, a), 'title', 'pause (Enter) confirms too');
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
