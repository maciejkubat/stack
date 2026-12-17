// US-2.5: the levels with square sizes. Every level is still solved with one
// big and one small square, either way round (same-size squares: see
// progress.test.js), and levels 31-33 are built on what the sizes change:
// the small square jumps higher, the small square boosted off the big one
// reaches highest, and only the big square carries its partner over a spike.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVEL_ORDER, isLevelComplete } from '../src/levels/progress.js';
import { SOLVERS, simulateLevel } from './levelSolvers.js';
import { boostUp, go, hop, plan, span } from './planSolvers.js';
import { TS } from './solverKit.js';
import { loadLevelFile } from './levelFiles.js';

const px = (col) => col * TS;

/** Plays a level's solution: the step it is completed on (-1: never) and the deaths. */
function solve(name, sizes) {
  const level = loadLevelFile(name);
  const { history, events } = simulateLevel(level, SOLVERS[name](level), 3600, { sizes });
  return { done: history.findIndex((h) => isLevelComplete(level, h)), deaths: events.length };
}

for (const sizes of ['p1-big', 'p2-big']) {
  test(`every level is solved with sizes ${sizes}, without dying`, () => {
    for (const name of LEVEL_ORDER) {
      const { done, deaths } = solve(name, sizes);
      assert.ok(done > 0, `${name} (${sizes}) never completed`);
      assert.equal(deaths, 0, `${name} (${sizes}): the solution died`);
    }
  });
}

test("a big and small pair that plays to its sizes takes the shortcuts in Who's on Top and Heavy Lifting", () => {
  for (const name of ['32-whos-on-top', '33-heavy-lifting']) {
    const same = solve(name, 'equal').done;
    for (const sizes of ['p1-big', 'p2-big']) assert.ok(solve(name, sizes).done < same, `${name} (${sizes})`);
  }
});

/** Plays a plan in a level with these sizes (and spawns, if given), for a number of steps. */
function play(name, sizes, steps, n, spawns = null) {
  const level = loadLevelFile(name);
  if (spawns) level.spawns = spawns;
  return simulateLevel(level, plan(level, steps), n, { sizes });
}

test('Big and Small: the small square hops onto the 3-tile ledge alone; a big or same-size square cannot', () => {
  const ledgeTop = px(17);
  // Player 1 (the hopper; player 2 waits behind), from every launch point.
  const spawns = [{ x: px(5), y: px(19) }, { x: px(2), y: px(19) }];
  const reaches = (sizes) =>
    Array.from({ length: 17 }, (_, k) => px(5) + 4 * k).filter((launch) => {
      const { history } = play('31-big-and-small', sizes, [hop(0, launch, px(12), { hold: 30 })], 150, spawns);
      return history.some((h) => h[0].onGround && h[0].y + h[0].h === ledgeTop);
    });
  assert.ok(reaches('p2-big').length > 0, 'the small square (player 1) makes it');
  assert.deepEqual(reaches('p1-big'), [], 'the big square never does');
  assert.deepEqual(reaches('equal'), [], 'a same-size square never does');
});

test("Who's on Top: only the small square boosted off the big one reaches the top of the 5-tile block", () => {
  const blockTop = px(17);
  // Player 1 climbs on player 2 against the block and jumps.
  const onTop = (sizes) => {
    const { history, events } = play('32-whos-on-top', sizes, [boostUp({ wallX: px(30), ledgeY: px(16), top: 0, bottom: 1 })], 600);
    assert.equal(events.length, 0);
    assert.ok(history.some((h) => h[0].groundBody === 1), `${sizes}: player 1 never stood on player 2`);
    return history.some((h) => h[0].onGround && h[0].groundBody === null && h[0].y + h[0].h === blockTop);
  };
  assert.equal(onTop('p2-big'), true, 'small on big');
  assert.equal(onTop('p1-big'), false, 'big on small');
  assert.equal(onTop('equal'), false, 'same size');
});

test('Heavy Lifting: only the big square carries its partner over the spike in one hop', () => {
  // Player 1 stacked on player 2 on the cliff before the spike.
  const spawns = [{ x: px(17), y: px(15) }, { x: px(17), y: px(16) }];
  const carries = (sizes) =>
    Array.from({ length: 31 }, (_, k) => 2 * k).filter((lead) => {
      const { history, events } = play('33-heavy-lifting', sizes, [go(1, px(25), { obs: [span(21, 21)], lead })], 150, spawns);
      const end = history.at(-1);
      return events.length === 0 && end[1].x > px(22) && end[0].groundBody === 1;
    });
  assert.ok(carries('p2-big').length > 0, 'the big square carrying the small one');
  assert.deepEqual(carries('equal'), [], 'a same-size square: none of the takeoff points works');
  assert.deepEqual(carries('p1-big'), [], 'the small square carrying the big one: none works');
});
