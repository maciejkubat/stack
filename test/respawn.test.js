// US-4.4: falling out of the level, checkpoints and respawning.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESTART } from '../src/config.js';
import { loadLevel } from '../src/levels/loadLevel.js';
import { createBody } from '../src/physics/Body.js';
import { World } from '../src/physics/World.js';
import { createDismountState } from '../src/gameplay/dismount.js';
import { createJumpState } from '../src/gameplay/jump.js';
import { createPullState } from '../src/gameplay/pullUp.js';
import {
  checkpointAt,
  createCheckpointState,
  handleFalls,
  hasFallenOut,
  respawnPoint,
  respawnSpot,
  updateCheckpoints,
} from '../src/gameplay/respawn.js';
import { handleHazards } from '../src/gameplay/hazards.js';
import { readLevelFile } from './levelFiles.js';
import { overlapping, simulatePair } from './pairSim.js';

// A 3-tile pit (columns 7 to 9) through the bottom edge, a checkpoint at
// column 5 (px 160, 192) before it. The map's bottom is at 256 px.
const pitRows = (row6) => [
  '##############',
  '#............#',
  '#............#',
  '#............#',
  '#............#',
  '#.........EE.#',
  row6,
  '#######...####',
];
const ROW_PAST_FLAG = '#1.2.C.......#'; // player 2 walks past the flag, into the pit
const ROW_SKIP_FLAG = '#2...C1......#'; // player 1 starts past the flag
const pitLevel = (row6) => loadLevel({ name: 'Pit', map: pitRows(row6) });
const CHECKPOINT = { x: 160, y: 192 };

/** Runs the pair with the game's checkpoint and fall checks after each step. */
function play(rows, script, steps) {
  const level = loadLevel({ name: 'Test', map: rows });
  const results = [];
  const run = simulatePair(rows, level.spawns, script, steps, undefined, { afterStep: (i, { world, players }) => {
    updateCheckpoints(level, players);
    const result = handleFalls(level, players, world, RESTART.fallMargin);
    if (result) results.push([i, result]);
  } });
  return { ...run, results };
}

test('a square that falls into a pit after standing at a flag respawns there, standing still', () => {
  const { results, players, history } = play(pitRows(ROW_PAST_FLAG), (i) => [{}, { moveX: i < 40 ? 1 : 0 }], 200);
  assert.deepEqual(results.map((r) => r[1]), ['respawned'], 'one fall, one respawn, no reset');
  assert.equal(players[1].checkpointState.index, 0);
  assert.equal(players[0].checkpointState.index, null, 'the partner never reached the flag');
  const p2 = players[1].body;
  assert.deepEqual([p2.x, p2.y, p2.vx, p2.vy, p2.onGround], [CHECKPOINT.x, CHECKPOINT.y, 0, 0, true]);
  // It had fallen out: the step before the respawn, it was below the map.
  const [step] = results[0];
  assert.ok(history[step - 1][1].y > 256, 'below the bottom of the map');
  for (const s of history) assert.equal(overlapping(s), false);
});

test('a square that falls without having reached a checkpoint restarts from its own starting point', () => {
  const { results, players } = play(pitRows(ROW_SKIP_FLAG), (i) => [{ moveX: i < 40 ? 1 : 0 }, {}], 200);
  assert.ok(results.length > 0 && results.every((r) => r[1] === 'respawned'));
  assert.equal(players[0].checkpointState.index, null, 'walking away from a flag never touched it');
  const [p1, p2] = players.map((p) => p.body);
  assert.deepEqual([p1.x, p1.y, p1.onGround], [192, 192, true], 'back at its start (column 6)');
  assert.deepEqual([p2.x, p2.y], [32, 192], 'the partner was not moved');
});

test('in 07-platform (a pit before any checkpoint), walking into the pit restarts from the start, alone', () => {
  const { results } = play(readLevelFile('07-platform').map, () => [{}, { moveX: 1 }], 240);
  assert.ok(results.length > 0, 'fell out');
  assert.equal(results[0][1], 'respawned');
});

test('only standing at a flag counts, not jumping past it', () => {
  const level = pitLevel(ROW_PAST_FLAG);
  const at = (x, y, onGround) => checkpointAt(level, { x, y, w: 32, h: 32, onGround });
  assert.equal(at(160, 192, true), 0);
  assert.equal(at(140, 192, true), 0, 'touching the tile is enough');
  assert.equal(at(192, 192, true), -1, 'just past it');
  assert.equal(at(160, 150, false), -1, 'jumping over it');
  assert.equal(at(160, 160, true), -1, 'on top of a partner at the flag');
});

test("each square's checkpoint is the last flag it stood at", () => {
  const level = loadLevel({ name: 'Two flags', map: ['##########', '#1.C..C.2#', '##########'] });
  const player = { body: { x: 96, y: 32, w: 32, h: 32, onGround: true }, checkpointState: createCheckpointState() };
  const partner = { body: { x: 256, y: 32, w: 32, h: 32, onGround: true }, checkpointState: createCheckpointState() };
  assert.equal(updateCheckpoints(level, [player, partner]), true);
  assert.equal(player.checkpointState.index, 0);
  player.body.x = 192;
  assert.equal(updateCheckpoints(level, [player, partner]), true);
  assert.equal(player.checkpointState.index, 1);
  assert.equal(updateCheckpoints(level, [player, partner]), false, 'no change while standing there');
  player.body.x = 96;
  updateCheckpoints(level, [player, partner]);
  assert.equal(player.checkpointState.index, 0, 'back to the first flag');
  assert.equal(partner.checkpointState.index, null, 'the partner has its own');
});

test('a square respawns on top of its partner if the partner is standing at the flag, else beside it', () => {
  const level = pitLevel(ROW_PAST_FLAG);
  const world = new World({ tileMap: level.tileMap, gravity: 0, maxFallSpeed: 0 });
  const fallen = world.addBody(createBody({ x: 250, y: 400 }));
  world.addBody(createBody({ x: CHECKPOINT.x, y: CHECKPOINT.y }));
  assert.deepEqual(respawnSpot(CHECKPOINT, fallen, world), { x: CHECKPOINT.x, y: CHECKPOINT.y - 32 });

  const low = loadLevel({ name: 'Low', map: ['#######', '###.###', '#1.C.2#', '#######'] });
  const lowWorld = new World({ tileMap: low.tileMap, gravity: 0, maxFallSpeed: 0 });
  const f2 = lowWorld.addBody(createBody({ x: 0, y: 400 }));
  lowWorld.addBody(createBody({ x: 96, y: 64 })); // the partner on the flag
  lowWorld.addBody(createBody({ x: 96, y: 32 })); // and a square in the only space above it
  assert.deepEqual(respawnSpot({ x: 96, y: 64 }, f2, lowWorld), { x: 64, y: 64 }, 'beside it');
});

test('both falling at once both respawn, without overlapping', () => {
  const level = pitLevel(ROW_PAST_FLAG);
  const world = new World({ tileMap: level.tileMap, gravity: 0, maxFallSpeed: 0 });
  const players = [300, 400].map((y) => ({
    body: world.addBody(createBody({ x: 240, y })),
    checkpointState: { index: 0 },
    jumpState: createJumpState(),
    dismountState: createDismountState(),
    pullState: createPullState(),
  }));
  assert.equal(handleFalls(level, players, world, RESTART.fallMargin), 'respawned');
  const [a, b] = players.map((p) => p.body);
  assert.deepEqual([a.x, a.y, b.x, b.y], [160, 192, 160, 160]);
  assert.deepEqual([a.prevX, a.prevY], [160, 192], 'no streak from the pit');
});

test('respawning undoes links with the partner and clears per-player states', () => {
  const level = pitLevel(ROW_PAST_FLAG);
  const world = new World({ tileMap: level.tileMap, gravity: 0, maxFallSpeed: 0 });
  const mk = (x, y, index) => ({
    body: world.addBody(createBody({ x, y })),
    checkpointState: { index },
    jumpState: createJumpState(),
    dismountState: createDismountState(),
    pullState: createPullState(),
  });
  const fallen = mk(240, 320, 0);
  const partner = mk(32, 192, null);
  fallen.body.vy = 900;
  fallen.body.gravityScale = 1.6;
  fallen.jumpState.jumped = true;
  partner.body.passThrough = fallen.body;
  Object.assign(partner.dismountState, { active: true, partner: fallen.body });
  Object.assign(partner.pullState, { active: true, helper: fallen.body });
  partner.body.gravityScale = 0;

  assert.equal(handleFalls(level, [fallen, partner], world, RESTART.fallMargin), 'respawned');
  assert.deepEqual([fallen.body.vy, fallen.body.gravityScale, fallen.jumpState.jumped], [0, 1, false]);
  assert.equal(partner.body.passThrough, null);
  assert.equal(partner.dismountState.active, false);
  assert.equal(partner.pullState.active, false);
  assert.equal(partner.body.gravityScale, 1);
});

/** A player for the respawn helpers: a body at (x, y) and a checkpoint index (or null). */
function squareIn(world, x, y, index) {
  return {
    body: world.addBody(createBody({ x, y })),
    checkpointState: { index },
    jumpState: createJumpState(),
    dismountState: createDismountState(),
    pullState: createPullState(),
  };
}

test("a square with no checkpoint of its own restarts from its own starting point, not its partner's flag", () => {
  const level = pitLevel(ROW_PAST_FLAG); // spawns: player 1 at column 1, player 2 at column 3
  const world = new World({ tileMap: level.tileMap, gravity: 0, maxFallSpeed: 0 });
  const fallen = squareIn(world, 240, 300, null); // player 1, fell into the pit before any flag
  const partner = squareIn(world, 320, 192, 0); // player 2, reached the flag, now further on
  assert.equal(handleFalls(level, [fallen, partner], world, RESTART.fallMargin), 'respawned');
  assert.deepEqual([fallen.body.x, fallen.body.y], [32, 192], "at player 1's start");
  assert.equal(fallen.checkpointState.index, null, 'still no checkpoint of its own');
  assert.deepEqual([partner.body.x, partner.body.y], [320, 192], 'the partner stays where it is');
  assert.equal(partner.checkpointState.index, 0, 'and keeps its checkpoint');
});

test('a square with a checkpoint restarts there; each player starts from their own start', () => {
  const level = loadLevel({ name: 'Two flags', map: ['##############', '#............#', '#1C2.......C.#', '#######...####'] });
  const world = new World({ tileMap: level.tileMap, gravity: 0, maxFallSpeed: 0 });
  const p1 = squareIn(world, 240, 300, 0); // its flag: column 2
  const p2 = squareIn(world, 384, 64, 1); // its flag: column 11
  assert.deepEqual(respawnPoint(level, p1, [p1, p2]), { x: level.checkpoints[0].x, y: level.checkpoints[0].y });
  assert.equal(handleFalls(level, [p1, p2], world, RESTART.fallMargin), 'respawned');
  assert.deepEqual([p1.body.x, p1.body.y], [64, 64]);
  p2.checkpointState.index = null;
  assert.deepEqual(respawnPoint(level, p2, [p1, p2]), level.spawns[1], "player 2's own start");
  // A smaller square (US-2.5) stands centred on the tile's floor.
  p2.body.w = p2.body.h = 24;
  assert.deepEqual(respawnPoint(level, p2, [p1, p2]), { x: level.spawns[1].x + 4, y: level.spawns[1].y + 8 });
});

test('a death never resets the level, even before either square has reached a flag', () => {
  const level = pitLevel(ROW_PAST_FLAG);
  const world = new World({ tileMap: level.tileMap, gravity: 0, maxFallSpeed: 0 });
  const fallen = squareIn(world, 240, 300, null);
  const partner = squareIn(world, 320, 192, null);
  assert.equal(handleFalls(level, [fallen, partner], world, RESTART.fallMargin), 'respawned');
  assert.deepEqual([fallen.body.x, fallen.body.y], [32, 192]);
  assert.deepEqual([partner.body.x, partner.body.y], [320, 192], 'the partner keeps its place');
});

test('spikes too: a square with no checkpoint of its own restarts from its own start', () => {
  const level = loadLevel({ name: 'Spikes', map: ['##########', '#........#', '#1.2^.C..#', '##########'] });
  const world = new World({ tileMap: level.tileMap, gravity: 0, maxFallSpeed: 0 });
  const spiked = squareIn(world, 128, 64, null); // player 1, on the spike
  const partner = squareIn(world, 256, 64, 0); // player 2, past it, has the flag
  assert.equal(handleHazards(level, [spiked, partner], world, RESTART.fallMargin), 'respawned');
  assert.deepEqual([spiked.body.x, spiked.body.y], [32, 64]);
  assert.deepEqual([partner.body.x, partner.body.y], [256, 64]);
});

test('falling out means the top is fallMargin below the map bottom', () => {
  const { tileMap } = pitLevel(ROW_PAST_FLAG); // bottom at 256 px
  assert.equal(hasFallenOut({ y: 256 + RESTART.fallMargin - 1 }, tileMap, RESTART.fallMargin), false);
  assert.equal(hasFallenOut({ y: 256 + RESTART.fallMargin }, tileMap, RESTART.fallMargin), true);
});
