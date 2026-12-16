import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TileMap } from '../src/physics/TileMap.js';
import { World, overlaps } from '../src/physics/World.js';
import { createBody } from '../src/physics/Body.js';
import { readLevelFile, loadLevelFile } from './levelFiles.js';

const SANDBOX = readLevelFile('01-move').map;
const SANDBOX_SPAWNS = loadLevelFile('01-move').spawns;

const TS = 32;
const DT = 1 / 60;

// 20 x 10 open room.
const ROOM = [
  '####################',
  ...Array(8).fill('#..................#'),
  '####################',
];
const FLOOR_Y = 9 * TS;

function makeWorld(lines = ROOM) {
  return new World({
    tileMap: TileMap.fromStrings(lines, TS),
    gravity: 1800,
    maxFallSpeed: 900,
  });
}

function run(world, steps) {
  for (let i = 0; i < steps; i++) world.step(DT);
}

function assertNoOverlaps(world, label = '') {
  const bs = world.bodies;
  for (let i = 0; i < bs.length; i++) {
    for (let j = i + 1; j < bs.length; j++) {
      assert.ok(!overlaps(bs[i], bs[j]), `${label} bodies ${bs[i].id} and ${bs[j].id} overlap`);
    }
  }
}

function assertNotInTiles(world, label = '') {
  const { tileMap: m } = world;
  for (const b of world.bodies) {
    const c0 = Math.floor(b.x / TS);
    const c1 = Math.ceil((b.x + b.w) / TS) - 1;
    const r0 = Math.floor(b.y / TS);
    const r1 = Math.ceil((b.y + b.h) / TS) - 1;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        assert.ok(!m.isSolid(c, r), `${label} body ${b.id} is inside tile ${c},${r}`);
      }
    }
  }
}

test('overlaps() treats touching edges and sub-epsilon contact as not overlapping', () => {
  const a = { x: 0, y: 0, w: 32, h: 32 };
  assert.equal(overlaps(a, { x: 32, y: 0, w: 32, h: 32 }), false);
  assert.equal(overlaps(a, { x: 0, y: 32, w: 32, h: 32 }), false);
  assert.equal(overlaps(a, { x: 0, y: 32 - 1e-9, w: 32, h: 32 }), false);
  assert.equal(overlaps(a, { x: 31, y: 31, w: 32, h: 32 }), true);
});

test('two bodies sliding toward each other stop flush', () => {
  const world = makeWorld();
  const a = world.addBody(createBody({ id: 1, x: 64, y: FLOOR_Y - 32, vx: 300 }));
  const b = world.addBody(createBody({ id: 2, x: 400, y: FLOOR_Y - 32, vx: -300 }));
  run(world, 120);
  assert.equal(a.x + a.w, b.x);
  assert.equal(a.vx, 0);
  assert.equal(b.vx, 0);
  assertNoOverlaps(world);
});

test('a body moving into a resting body stops against it', () => {
  const world = makeWorld();
  const wall = world.addBody(createBody({ id: 1, x: 300, y: FLOOR_Y - 32 }));
  const mover = world.addBody(createBody({ id: 2, x: 64, y: FLOOR_Y - 32, vx: 500 }));
  run(world, 60);
  assert.equal(mover.x + mover.w, wall.x);
  assert.equal(mover.touching.right, false); // stopped earlier, no longer pushing
  assert.equal(wall.x, 300); // no pushing
});

test('a body falling onto another lands exactly on top', () => {
  const world = makeWorld();
  const base = world.addBody(createBody({ id: 1, x: 160, y: FLOOR_Y - 32 }));
  const top = world.addBody(createBody({ id: 2, x: 170, y: 32 }));
  let landed = false;
  for (let i = 0; i < 120; i++) {
    world.step(DT);
    if (top.touching.down) landed = true;
  }
  assert.equal(landed, true);
  assert.equal(top.y + top.h, base.y);
  assert.equal(top.vy, 0);
  assertNoOverlaps(world);
});

test('a resting stack of two does not jitter', () => {
  const world = makeWorld();
  world.addBody(createBody({ id: 1, x: 160, y: FLOOR_Y - 32 }));
  world.addBody(createBody({ id: 2, x: 160, y: FLOOR_Y - 64 }));
  run(world, 10);
  const before = world.snapshot().map((s) => s.y);
  run(world, 300);
  assert.deepEqual(
    world.snapshot().map((s) => s.y),
    before,
  );
  assertNoOverlaps(world);
});

test('a body standing on another can still move sideways', () => {
  const world = makeWorld();
  world.addBody(createBody({ id: 1, x: 160, y: FLOOR_Y - 32 }));
  const top = world.addBody(createBody({ id: 2, x: 160, y: FLOOR_Y - 64 }));
  run(world, 5);
  top.vx = 120;
  world.step(DT);
  assert.ok(top.x > 160, `expected top to move right, x=${top.x}`);
  assert.equal(top.touching.right, false);
});

test('a body moving up stops under a body above it', () => {
  const world = makeWorld();
  // Both in mid-air: the upper one is falling, the lower one is launched up.
  const above = world.addBody(createBody({ id: 1, x: 160, y: 2 * TS }));
  const below = world.addBody(createBody({ id: 2, x: 160, y: 5 * TS, vy: -900 }));
  let hit = false;
  for (let i = 0; i < 10 && !hit; i++) {
    world.step(DT);
    assertNoOverlaps(world, `tick ${i}:`);
    hit = below.touching.up;
  }
  assert.equal(hit, true);
  assert.equal(below.y, above.y + above.h);
  assert.equal(below.vy, 0);
});

test('a very fast body does not tunnel through another body', () => {
  const world = makeWorld();
  const wall = world.addBody(createBody({ id: 1, x: 300, y: FLOOR_Y - 32 }));
  const bullet = world.addBody(createBody({ id: 2, x: 64, y: FLOOR_Y - 32, vx: 30000 }));
  world.step(DT);
  assert.equal(bullet.x + bullet.w, wall.x);
});

// The game has two players, but the physics should hold up with many more
// bodies interacting at once; this catches resolution bugs two can't.
test('stress: 12 bodies never overlap each other or tiles', () => {
  // Deterministic pseudo-random numbers (LCG).
  let seed = 12345;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

  const world = makeWorld();
  for (let i = 0; i < 12; i++) {
    world.addBody(
      createBody({
        id: i + 1,
        x: 48 + (i % 6) * 96,
        y: 48 + Math.floor(i / 6) * 96,
        vx: (rand() - 0.5) * 1600,
        vy: (rand() - 0.5) * 1600,
      }),
    );
  }
  assertNoOverlaps(world, 'start:');
  for (let t = 0; t < 900; t++) {
    world.step(DT);
    assertNoOverlaps(world, `tick ${t}:`);
    assertNotInTiles(world, `tick ${t}:`);
  }
});

test('01-move: two launched squares end up side by side without overlapping', () => {
  const world = makeWorld(SANDBOX);
  const launched = [
    { x: 64, y: 64, vx: 260, vy: 0 },
    { x: 120, y: 380, vx: 500, vy: -900 },
  ];
  launched.forEach((s, i) => world.addBody(createBody({ ...s, id: i + 1 })));
  for (let t = 0; t < 600; t++) {
    world.step(DT);
    assertNoOverlaps(world, `tick ${t}:`);
  }
  const [p1, p2] = world.bodies;
  assert.equal(p1.y, p2.y);
  assert.equal(Math.abs(p1.x - p2.x), 32);
});

test('01-move spawns: two players start on the ground, free of tiles and each other', () => {
  const world = makeWorld(SANDBOX);
  assert.equal(SANDBOX_SPAWNS.length, 2);
  SANDBOX_SPAWNS.forEach((s, i) => world.addBody(createBody({ ...s, id: i + 1 })));
  assertNoOverlaps(world);
  assertNotInTiles(world);
  const start = world.snapshot();
  world.step(DT);
  for (const [i, b] of world.bodies.entries()) {
    assert.equal(b.onGround, true, `player ${i + 1} should start on the ground`);
    assert.equal(b.y, start[i].y, `player ${i + 1} should not fall`);
  }
});

test('collisions between bodies are deterministic', () => {
  function scenario() {
    const world = makeWorld();
    world.addBody(createBody({ id: 1, x: 40, y: 40, vx: 333.3, vy: -500 }));
    world.addBody(createBody({ id: 2, x: 250, y: 60, vx: -777.7, vy: 100 }));
    run(world, 600);
    return world.snapshot();
  }
  assert.deepEqual(scenario(), scenario());
});
