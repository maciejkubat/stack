// US-4.2: the test levels are solvable together, and need the intended move.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOLVERS, runLevel, inExit } from './levelSolvers.js';
import { simulatePair, TS } from './pairSim.js';
import { readLevelFile, loadLevelFile } from './levelFiles.js';

/** Plays a level's solver; returns the level, history and phase log. */
function solve(name) {
  const level = loadLevelFile(name);
  const script = SOLVERS[name](level);
  const { history } = runLevel(name, script, 900);
  return { level, history, phases: script.log };
}

/**
 * Every solo attempt: one square alone from `start`, running right and
 * jumping (held or tapped) at each x along the way. Returns the lowest y it
 * ever stood on the ground at (smaller = higher up).
 */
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

// T-4.2.1: the wall.

test('The Wall: together, boosting and pulling up, both squares reach the exit', () => {
  const { level, history, phases } = solve('wall');
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)), `phases: ${phases.join(' ')}`);
  assert.ok(phases.some((p) => p.endsWith(':boost')), 'used the boosted jump');
  assert.ok(history.some((h) => h[1].pulled), 'player 2 was pulled up');
});

test('The Wall: neither player can get up the wall alone, however they jump', () => {
  const level = loadLevelFile('wall');
  const ledgeY = 10 * TS;
  for (const start of level.spawns) {
    const best = bestSoloHeight('wall', start, 13 * TS);
    assert.ok(best > ledgeY, `a lone square stood at y ${best} (the wall top is y ${ledgeY})`);
  }
});

test('The Wall: after the boost, the bottom player cannot follow without a pull-up', () => {
  const level = loadLevelFile('wall');
  const script = SOLVERS.wall(level);
  // Same solution, but the top never reaches down.
  const noPull = (i, bodies) => {
    const inputs = script(i, bodies);
    if (inputs[0]) inputs[0] = { ...inputs[0], down: false };
    return inputs;
  };
  const { history } = runLevel('wall', noPull, 900);
  assert.ok(!history.at(-1).every((sq) => inExit(level, sq)));
  assert.ok(history.every((h) => !h[1].pulled));
});

// T-4.2.2: the gap.

test('The Gap: together, boosting across and pulling up, both squares reach the exit', () => {
  const { level, history, phases } = solve('gap');
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)), `phases: ${phases.join(' ')}`);
  assert.ok(phases.some((p) => p.endsWith(':boost')), 'used the boosted jump');
  assert.ok(history.some((h) => h[1].pulled), 'player 2 was pulled up from the far wall');
});

test('The Gap: neither player can get across alone, however they jump', () => {
  const level = loadLevelFile('gap');
  const farLedgeY = 11 * TS;
  for (const start of level.spawns) {
    const best = bestSoloHeight('gap', start, 11 * TS);
    assert.ok(best > farLedgeY, `a lone square stood at y ${best} (the far side is y ${farLedgeY})`);
  }
});

test('The Gap: the pit is bottomless, so a failed jump falls out of the level', () => {
  const level = loadLevelFile('gap');
  const start = level.spawns[0];
  const { history } = simulatePair(readLevelFile('gap').map, [start], () => [{ moveX: 1 }], 200);
  assert.ok(history.at(-1)[0].y > 16 * TS, 'walked into the pit and fell out');
});

// T-4.2.3: the low ceiling.

test('Low Ceiling: dropping off and walking through one at a time, both reach the exit', () => {
  const { level, history } = solve('ceiling');
  assert.ok(history.at(-1).every((sq) => inExit(level, sq)));
  assert.ok(history.some((h) => h[1].dismounting), 'player 2 dropped off player 1');
});

test('Low Ceiling: the players start stacked', () => {
  const level = loadLevelFile('ceiling');
  const [p1, p2] = level.spawns;
  assert.equal(p2.x, p1.x);
  assert.equal(p2.y, p1.y - TS);
});

test('Low Ceiling: the stack cannot get through the tunnel; the top is scraped off at its mouth', () => {
  const level = loadLevelFile('ceiling');
  const tunnelStart = 10 * TS;
  // Player 1 (the bottom) walks right carrying player 2, who does nothing.
  const { history } = runLevel('ceiling', () => [{ moveX: 1 }, {}], 400);
  for (const [bottom, top] of history) {
    if (top.groundBody === 0) assert.ok(top.x + TS <= tunnelStart, 'the stack entered the tunnel');
  }
  const [bottom, top] = history.at(-1);
  assert.ok(bottom.x > tunnelStart, 'the bottom went through');
  assert.ok(top.x + TS <= tunnelStart, 'the top was left at the mouth');
  assert.ok(inExit(level, bottom) || bottom.x > tunnelStart);
});
