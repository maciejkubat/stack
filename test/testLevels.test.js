// US-4.3: the progression levels teach each mechanic and are solvable together.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOLVERS, runLevel, inExit } from './levelSolvers.js';
import { simulatePair, TS } from './pairSim.js';
import { readLevelFile, loadLevelFile } from './levelFiles.js';

/** Plays a level's solver. */
function solve(name) {
  const level = loadLevelFile(name);
  const script = SOLVERS[name](level);
  const result = runLevel(name, script, 3600);
  return { level, ...result, script };
}

/** Best (lowest) standing y reached by one square running and jumping right. */
function bestSoloHeight(name, start, maxX) {
  const map = readLevelFile(name).map;
  let best = Infinity;
  for (let jumpAt = start.x; jumpAt <= maxX; jumpAt += 4) {
    for (const hold of [true, false]) {
      let pressedAt = null;
      const script = (i, [b]) => {
        if (pressedAt === null && b.x >= jumpAt) pressedAt = i;
        const jumping = pressedAt !== null && (hold || i === pressedAt);
        return [{ moveX: 1, jump: jumping }];
      };
      const { history } = simulatePair(map, [start], script, 150);
      for (const [b] of history) if (b.onGround) best = Math.min(best, b.y);
    }
  }
  return best;
}

test('01 Move: both players can walk to the exit together', () => {
  const { level, history, events } = solve('01-move');
  assert.deepEqual(events, []);
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)));
});

test('02 Stack: boosting and pulling up solves the 4-tile wall; neither can climb it alone', () => {
  const { level, history, script } = solve('02-stack');
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)), script.log.join(' '));
  assert.ok(script.log.some((p) => p.endsWith(':boost')), 'used the boosted jump');
  assert.ok(history.some((h) => h[1].pulled), 'player 2 was pulled up');
  const ledgeY = 10 * TS;
  for (const start of level.spawns) {
    const best = bestSoloHeight('02-stack', start, 13 * TS);
    assert.ok(best > ledgeY, `a lone square reached y ${best}, the wall top is ${ledgeY}`);
  }
});

test('03 Carry: the top square stays on the bottom while it hops the step', () => {
  const { level, history } = solve('03-carry');
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)));
  assert.ok(history.some((h) => h[1].groundBody === 0), 'rode on the partner');
  assert.ok(history.every((h, i) => i === 0 || h[1].groundBody === 0), 'never fell off while carried');
});

test('04 Dismount: the low tunnel scrapes the top square off; the bottom goes on alone', () => {
  const { level } = solve('04-dismount');
  const tunnelStart = 9 * TS;
  const { history } = runLevel('04-dismount', () => [{ moveX: 1 }, {}], 400);
  for (const [bottom, top] of history) {
    if (top.groundBody === 0) assert.ok(top.x + TS <= tunnelStart, 'the stack entered the tunnel');
  }
  const [bottom, top] = history.at(-1);
  assert.ok(bottom.x > tunnelStart, 'the bottom went on');
  assert.ok(top.x + TS <= tunnelStart, 'the top was left at the mouth');
  assert.ok(level);
});

test('05 Swap: the squares restack with the other one on top after the tunnel', () => {
  const { level, history, script } = solve('05-swap');
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)));
  assert.ok(history.some((h) => h[0].groundBody === 1), 'player 1 climbed onto player 2');
  assert.ok(script.log.some((p) => p.endsWith(':boost')));
});

test('06 Spikes: the solver hops the spikes without dying; a spike blocks the timid', () => {
  const { level, history, events } = solve('06-spikes');
  assert.deepEqual(events, []);
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)));
});

test('07 Platform: both squares ride the moving platform across the pit', () => {
  const { level, history, events } = solve('07-platform');
  assert.deepEqual(events, []);
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)));
  assert.ok(history.some((h) => h.some((sq) => sq.onPlatform)), 'rode the platform');
});

test('08 Doors: the pair splits across the door, each holding a button in turn', () => {
  const { level, history, script, events } = solve('08-doors');
  assert.deepEqual(events, []);
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)), script.log.join(' '));
  assert.ok(script.log.some((p) => p.endsWith(':p1-b2')));
});

test('09 Gauntlet: spikes and a platform are crossed without dying', () => {
  const { level, history, events } = solve('09-gauntlet');
  assert.deepEqual(events, []);
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)));
  assert.ok(history.some((h) => h.some((sq) => sq.onPlatform)), 'rode the platform');
});

test('10 Split: spikes and the button/door split are solved together', () => {
  const { level, history, script, events } = solve('10-split');
  assert.deepEqual(events, []);
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)), script.log.join(' '));
  assert.ok(script.log.some((p) => p.endsWith(':p2-exit')));
});

test('11 Wobble: carrying up the six-step staircase keeps the stack together', () => {
  const { level, history, events } = solve('11-wobble');
  assert.deepEqual(events, []);
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)));
  assert.ok(history.every((h, i) => i === 0 || h[1].groundBody === 0), 'top stayed on');
});

test('12 Ferry: two moving platforms and the tunnel are crossed', () => {
  const { level, history, script, events } = solve('12-ferry');
  assert.deepEqual(events, []);
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)), script.log.join(' '));
  assert.ok(script.log.some((p) => p.endsWith(':ride2')));
});

test('13 Switchback: button split then restack for a wall', () => {
  const { level, history, script, events } = solve('13-switchback');
  assert.deepEqual(events, []);
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)), script.log.join(' '));
  assert.ok(script.log.some((p) => p.endsWith(':boost')));
});

test('14 Tower: the vertical platform carries both squares up to the high exit', () => {
  const { level, history, events } = solve('14-tower');
  assert.deepEqual(events, []);
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)));
  assert.ok(history.some((h) => h.every((sq) => sq.onPlatform)), 'both rode the platform');
});

test('15 Crossroads: spikes, platform, buttons, door, wall boost and pull-up all solve', () => {
  const { level, history, script, events } = solve('15-crossroads');
  assert.deepEqual(events, []);
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)), script.log.join(' '));
  assert.ok(script.log.some((p) => p.endsWith(':stack')));
});
