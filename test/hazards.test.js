// US-4.5: hazards (spikes, moving platforms, pressure buttons and doors).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JUMP, MOVEMENT, RESTART, WOBBLE } from '../src/config.js';
import { loadLevel } from '../src/levels/loadLevel.js';
import { createBody } from '../src/physics/Body.js';
import { World, overlaps } from '../src/physics/World.js';
import { ActionState, neutralSample } from '../src/input/actions.js';
import { createDismountState } from '../src/gameplay/dismount.js';
import { createJumpState, jumpParams } from '../src/gameplay/jump.js';
import { movementParams } from '../src/gameplay/movement.js';
import { updatePlayers } from '../src/gameplay/players.js';
import { createPullState } from '../src/gameplay/pullUp.js';
import { createCheckpointState, updateCheckpoints } from '../src/gameplay/respawn.js';
import { createWobbleState, wobbleParams } from '../src/gameplay/wobble.js';
import {
  afterWorldStep,
  beforeWorldStep,
  createHazards,
  handleHazards,
  hitsSpikes,
  platformPosition,
  resetHazards,
  updateDoors,
} from '../src/gameplay/hazards.js';

const TS = 32;
const DT = 1 / 60;

function makeSim(level, starts) {
  const jp = jumpParams(JUMP, DT);
  const mp = movementParams(MOVEMENT);
  const wp = wobbleParams(WOBBLE);
  const world = new World({ tileMap: level.tileMap, gravity: jp.gravity, maxFallSpeed: jp.maxFallSpeed });
  const hazards = createHazards(level, world);
  const bodies = starts.map((s, i) => world.addBody(createBody({ ...s, id: i + 1 })));
  const players = bodies.map((body) => ({
    body,
    actions: new ActionState(),
    jumpState: createJumpState(),
    dismountState: createDismountState(),
    pullState: createPullState(),
    checkpointState: createCheckpointState(),
    wobbleState: createWobbleState(),
  }));
  return {
    level,
    world,
    hazards,
    bodies,
    players,
    step(inputs = []) {
      players.forEach((p, k) => {
        const input = inputs[k] || {};
        p.actions.update({
          ...neutralSample(),
          moveX: input.moveX || 0,
          jump: Boolean(input.jump),
          down: Boolean(input.down),
        });
      });
      beforeWorldStep(hazards, players, DT);
      updatePlayers(players, world, mp, jp, DT, undefined, wp);
      world.step(DT);
      afterWorldStep(hazards);
      updateCheckpoints(level, players);
      return handleHazards(level, players, world, RESTART.fallMargin);
    },
  };
}

// --- Spikes (T-4.5.1) ---

const SPIKES = {
  name: 'Spikes',
  map: ['###########', '#.........#', '#.........#', '#12C.^..EE#', '###########'],
};

test('T-4.5.1: touching a spike kills the square; it respawns at its checkpoint', () => {
  const sim = makeSim(loadLevel(SPIKES), [{ x: TS, y: 3 * TS }, { x: 2 * TS, y: 3 * TS }]);
  let outcome = null;
  let hitAt = -1;
  for (let i = 0; i < 200 && hitAt === -1; i++) {
    const result = sim.step([{}, { moveX: 1 }]);
    if (result) {
      outcome = result;
      hitAt = i;
    }
  }
  assert.equal(outcome, 'respawned');
  assert.ok(hitAt > 0, 'walked into the spikes');
  assert.equal(sim.players[1].checkpointState.index, 0, 'passed the flag first');
  const p2 = sim.players[1].body;
  assert.deepEqual([p2.x, p2.y], [3 * TS, 3 * TS], 'back at the checkpoint before the spikes');
  assert.equal(hitsSpikes(sim.level, p2), false);
  for (let i = 0; i < 10; i++) sim.step([{}, {}]);
  assert.deepEqual([p2.x, p2.y], [3 * TS, 3 * TS], 'stays there, clear of the spikes');
});

test('T-4.5.1: a square that hits spikes before any checkpoint restarts from its starting point', () => {
  const noCheckpoint = {
    name: 'Spikes',
    map: ['###########', '#.........#', '#.........#', '#12..^..EE#', '###########'],
  };
  const sim = makeSim(loadLevel(noCheckpoint), [{ x: TS, y: 3 * TS }, { x: 2 * TS, y: 3 * TS }]);
  let outcome = null;
  for (let i = 0; i < 200 && !outcome; i++) outcome = sim.step([{}, { moveX: 1 }]);
  assert.equal(outcome, 'respawned');
});

test('T-4.5.1: spikes kill on overlap, not when only touching the edge or jumping clear above', () => {
  const level = loadLevel(SPIKES);
  const at = (x, y) => ({ x, y, w: TS, h: TS });
  assert.equal(hitsSpikes(level, at(5 * TS, 3 * TS)), true);
  assert.equal(hitsSpikes(level, at(4 * TS, 3 * TS)), false, 'flush against the left edge');
  assert.equal(hitsSpikes(level, at(5 * TS, 2 * TS)), false, 'clear above the tile');
});

// --- Moving platforms (T-4.5.2) ---

const ROOM = [
  '##############',
  '#............#',
  '#............#',
  '#............#',
  '#............#',
  '#............#',
  '#1.2......EE.#',
  '##############',
];

const platformLevel = (platform) => loadLevel({ name: 'Platforms', map: ROOM, platforms: [platform] });

test('T-4.5.2: a moving platform travels back and forth between its endpoints', () => {
  const def = { x: 2, y: 4, w: 2, dx: 4, dy: 0, period: 4 };
  const level = platformLevel(def);
  const sim = makeSim(level, []);
  const platform = sim.hazards.platforms[0].body;
  assert.deepEqual(platformPosition(level.platforms[0], 0), { x: 64, y: 128 });
  assert.deepEqual(platformPosition(level.platforms[0], 2), { x: 192, y: 128 }, 'other end at half a period');
  assert.deepEqual(platformPosition(level.platforms[0], 4), { x: 64, y: 128 }, 'back at the start');
  for (let i = 0; i < 120; i++) sim.step();
  assert.ok(Math.abs(platform.x - 192) < 1e-6, `at the far end after 2 s, x=${platform.x}`);
  for (let i = 0; i < 120; i++) sim.step();
  assert.ok(Math.abs(platform.x - 64) < 1e-6, `back at the start after 4 s, x=${platform.x}`);
  assert.equal(platform.y, 128, 'does not fall');
});

test('T-4.5.2: a square standing on a horizontal platform is carried with it, flush on top', () => {
  const level = platformLevel({ x: 2, y: 4, w: 2, dx: 4, dy: 0, period: 4 });
  const sim = makeSim(level, [{ x: 70, y: 96 }]);
  const [body] = sim.bodies;
  const platform = sim.hazards.platforms[0].body;
  const offset = body.x - platform.x;
  for (let i = 0; i < 120; i++) {
    sim.step();
    assert.ok(Math.abs(body.x - platform.x - offset) < 0.5, `slipped at step ${i}`);
    assert.equal(body.y + body.h, platform.y, `left the surface at step ${i}`);
    assert.equal(body.groundBody, platform);
    assert.equal(body.onGround, true);
    assert.ok(!overlaps(body, platform));
  }
  assert.ok(body.x > 150, 'was carried a long way');
});

test('T-4.5.2: a whole stack stays together on a horizontal platform', () => {
  const level = platformLevel({ x: 2, y: 4, w: 2, dx: 4, dy: 0, period: 4 });
  const sim = makeSim(level, [
    { x: 70, y: 96 },
    { x: 70, y: 64 },
  ]);
  const [bottom, top] = sim.bodies;
  const platform = sim.hazards.platforms[0].body;
  for (let i = 0; i < 120; i++) {
    sim.step();
    assert.equal(bottom.y + bottom.h, platform.y, `bottom left the platform at step ${i}`);
    assert.equal(top.y + top.h, bottom.y, `top left the bottom at step ${i}`);
    assert.ok(Math.abs(top.x - bottom.x) < 1e-6, `top slid at step ${i}`);
    assert.equal(top.groundBody, bottom);
    assert.equal(bottom.groundBody, platform);
    assert.ok(!overlaps(bottom, top));
  }
  assert.ok(bottom.x > 150, 'the stack was carried');
});

test('T-4.5.2: a vertical platform carries its rider up and down without losing contact', () => {
  const level = platformLevel({ x: 2, y: 5, w: 2, dx: 0, dy: -2, period: 4 });
  const sim = makeSim(level, [{ x: 70, y: 128 }]);
  const [body] = sim.bodies;
  const platform = sim.hazards.platforms[0].body;
  let minY = body.y;
  for (let i = 0; i < 240; i++) {
    sim.step();
    minY = Math.min(minY, body.y);
    assert.equal(body.y + body.h, platform.y, `left the platform at step ${i}`);
    assert.equal(body.groundBody, platform);
    assert.ok(!overlaps(body, platform));
  }
  assert.ok(minY <= 96, 'carried up two tiles');
  assert.ok(Math.abs(platform.y - 160) < 1e-6, 'back at the bottom');
});

test('T-4.5.2: standing on a platform is ground, but not a partner: no boosted jump', () => {
  const level = platformLevel({ x: 2, y: 5, w: 2, dx: 4, dy: 0, period: 4 });
  const sim = makeSim(level, [{ x: 70, y: 128 }]);
  const [body] = sim.bodies;
  sim.step();
  assert.equal(body.onGround, true);
  assert.equal(body.groundBody, sim.hazards.platforms[0].body);
  // A normal jump from a platform rises JUMP.height (80 px), not the boosted one.
  const startY = body.y;
  let top = startY;
  for (let i = 0; i < 50; i++) {
    sim.step([{ jump: i < 20 }]);
    top = Math.min(top, body.y);
  }
  const rise = startY - top;
  assert.ok(Math.abs(rise - JUMP.height) < 2, `rose ${rise.toFixed(1)} px, expected about ${JUMP.height}`);
});

test('T-4.5.2: a moving platform waits instead of overlapping a square in its way', () => {
  // The platform slides along the floor, where a square is standing in its path.
  const level = platformLevel({ x: 2, y: 6, w: 1, dx: 3, dy: 0, period: 2 });
  const sim = makeSim(level, [{ x: 4 * TS, y: 6 * TS }]);
  const platform = sim.hazards.platforms[0].body;
  const blocker = sim.bodies[0];
  for (let i = 0; i < 60; i++) {
    sim.step();
    assert.ok(!overlaps(platform, blocker), `platform overlapped the blocker at step ${i}`);
  }
  assert.ok(platform.x < 4 * TS, 'stopped before the blocker');
});

test('T-4.5.2: resetHazards puts platforms back at the start', () => {
  const level = platformLevel({ x: 2, y: 4, w: 2, dx: 4, dy: 0, period: 4 });
  const sim = makeSim(level, []);
  for (let i = 0; i < 90; i++) sim.step();
  const platform = sim.hazards.platforms[0].body;
  assert.ok(platform.x > 100, 'moved');
  sim.world.removeAllBodies();
  resetHazards(sim.hazards, sim.world);
  assert.equal(platform.x, 64);
  assert.equal(platform.y, 128);
  assert.ok(sim.world.bodies.includes(platform));
  for (let i = 0; i < 120; i++) sim.step();
  assert.ok(Math.abs(platform.x - 192) < 1e-6, 'moves on its fresh clock');
});

// --- Pressure buttons and doors (T-4.5.3) ---

const DOORS = {
  name: 'Doors',
  map: ['################', '#..............#', '#..............#', '#12.B...D....EE#', '################'],
};

const onButton = { x: 4 * TS, y: 3 * TS };

test('T-4.5.3: a door is solid while closed and opens while a square stands on the button', () => {
  const level = loadLevel(DOORS);
  const sim = makeSim(level, [{ x: TS, y: 3 * TS }, { x: 2 * TS, y: 3 * TS }]);
  sim.step();
  assert.equal(level.doors[0].open, false);
  assert.equal(level.tileMap.isSolid(level.doors[0].col, level.doors[0].row), true);
  assert.equal(level.buttons[0].pressed, false);

  // Walk player 2 onto the button.
  for (let i = 0; i < 60 && !level.buttons[0].pressed; i++) sim.step([{}, { moveX: 1 }]);
  assert.equal(level.buttons[0].pressed, true);
  assert.equal(level.doors[0].open, true);
  assert.equal(level.tileMap.isSolid(level.doors[0].col, level.doors[0].row), false);
  assert.ok(sim.bodies[1].x + TS > onButton.x, 'standing on the button');
});

test('T-4.5.3: a closed door blocks a square; with the button held, the other square walks through', () => {
  const level = loadLevel(DOORS);
  const sim = makeSim(level, [{ x: 200, y: 3 * TS }, { x: 2 * TS, y: 3 * TS }]);
  for (let i = 0; i < 80; i++) sim.step([{ moveX: 1 }, {}]);
  assert.equal(sim.bodies[0].x + TS, 8 * TS, 'stopped flush against the closed door');

  // Player 2 stands on the button; player 1 carries on through the doorway.
  sim.bodies[1].x = onButton.x;
  sim.bodies[1].prevX = onButton.x;
  sim.bodies[1].vx = 0;
  sim.step();
  sim.step();
  assert.equal(level.doors[0].open, true);
  for (let i = 0; i < 120; i++) sim.step([{ moveX: 1 }, {}]);
  assert.ok(sim.bodies[0].x > 9 * TS, `walked through the open door (x=${sim.bodies[0].x})`);
});

test('T-4.5.3: the door closes when the button is released and nobody is in the doorway', () => {
  const level = loadLevel(DOORS);
  const sim = makeSim(level, [{ x: 200, y: 3 * TS }, { x: onButton.x, y: 3 * TS }]);
  sim.step();
  sim.step();
  assert.equal(level.doors[0].open, true);
  // Player 2 steps off the button; player 1 is still left of the door.
  sim.bodies[1].x = TS;
  sim.bodies[1].prevX = TS;
  sim.bodies[1].vx = 0;
  sim.step();
  assert.equal(level.buttons[0].pressed, false);
  assert.equal(level.doors[0].open, false);
  assert.equal(level.tileMap.isSolid(level.doors[0].col, level.doors[0].row), true);
});

test('T-4.5.3: a door never closes on a square standing in its doorway', () => {
  const level = loadLevel(DOORS);
  const sim = makeSim(level, [{ x: 200, y: 3 * TS }, { x: onButton.x, y: 3 * TS }]);
  sim.step();
  sim.step();
  assert.equal(level.doors[0].open, true);
  // Put player 1 inside the now-open doorway, then release the button.
  sim.bodies[0].x = 8 * TS;
  sim.bodies[0].prevX = 8 * TS;
  sim.bodies[0].vx = 0;
  sim.bodies[1].x = TS;
  sim.bodies[1].prevX = TS;
  sim.bodies[1].vx = 0;
  sim.step([{}, {}]);
  assert.equal(level.buttons[0].pressed, false);
  assert.equal(level.doors[0].open, true, 'held open by the square in it');
  assert.equal(level.tileMap.isSolid(level.doors[0].col, level.doors[0].row), false);
  // Once the square walks out, the door closes.
  sim.bodies[0].x = 10 * TS;
  sim.bodies[0].prevX = 10 * TS;
  sim.step();
  assert.equal(level.doors[0].open, false);
});

test('T-4.5.3: a button only counts while a square is standing (grounded) on it', () => {
  const level = loadLevel(DOORS);
  const grounded = { body: { x: onButton.x, y: onButton.y, w: TS, h: TS, onGround: true } };
  const airborne = { body: { x: onButton.x, y: onButton.y, w: TS, h: TS, onGround: false } };
  assert.equal(updateDoors(level, [airborne]), false);
  assert.equal(level.buttons[0].pressed, false);
  assert.equal(updateDoors(level, [grounded]), true);
  assert.equal(level.buttons[0].pressed, true);
  assert.equal(updateDoors(level, [airborne]), true, 'released when lifted off');
  assert.equal(level.doors[0].open, false);
});
