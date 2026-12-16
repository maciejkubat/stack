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
  respawnSpot,
  updateCheckpoints,
} from '../src/gameplay/respawn.js';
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

test('a square that falls without having reached a checkpoint resets the level', () => {
  const { results, players } = play(pitRows(ROW_SKIP_FLAG), (i) => [{ moveX: i < 40 ? 1 : 0 }, {}], 200);
  assert.ok(results.length > 0 && results.every((r) => r[1] === 'reset'));
  assert.equal(players[0].checkpointState.index, null, 'walking away from a flag never touched it');
});

test('in The Gap (no checkpoints), walking into the pit resets the level', () => {
  const { results } = play(readLevelFile('gap').map, () => [{}, { moveX: 1 }], 240);
  assert.ok(results.length > 0, 'fell out');
  assert.equal(results[0][1], 'reset');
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

test('falling out means the top is fallMargin below the map bottom', () => {
  const { tileMap } = pitLevel(ROW_PAST_FLAG); // bottom at 256 px
  assert.equal(hasFallenOut({ y: 256 + RESTART.fallMargin - 1 }, tileMap, RESTART.fallMargin), false);
  assert.equal(hasFallenOut({ y: 256 + RESTART.fallMargin }, tileMap, RESTART.fallMargin), true);
});

test('Pits (the checkpoint test level): a square can run and jump both pits alone', () => {
  const rows = readLevelFile('pits').map;
  // Player 2 runs right, jumping just before each pit's edge (x 224 and 576).
  const jumpAt = (x) => (x > 196 && x < 224) || (x > 548 && x < 576);
  const { results, players } = play(rows, (i, bodies) => [{}, { moveX: 1, jump: jumpAt(bodies[1].x) }], 240);
  assert.deepEqual(results, [], 'never fell');
  assert.equal(players[1].checkpointState.index, 0, 'passed the flag');
  assert.ok(players[1].body.x > 672, 'past the second pit');
});
