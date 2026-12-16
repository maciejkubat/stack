import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TileMap } from '../src/physics/TileMap.js';
import { World } from '../src/physics/World.js';
import { createBody } from '../src/physics/Body.js';

const TS = 32;
const DT = 1 / 60;

// 10 x 8 room: walls on both sides, a floor, a ceiling and a thin pillar.
const ROOM = [
  '##########',
  '#........#',
  '#........#',
  '#.....#..#',
  '#.....#..#',
  '#........#',
  '#........#',
  '##########',
];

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

test('TileMap reads solids and treats side columns outside the map as solid', () => {
  const map = TileMap.fromStrings(ROOM, TS);
  assert.equal(map.cols, 10);
  assert.equal(map.rows, 8);
  assert.equal(map.isSolid(0, 3), true);
  assert.equal(map.isSolid(1, 1), false);
  assert.equal(map.isSolid(6, 3), true);
  assert.equal(map.isSolid(-1, 3), true);
  assert.equal(map.isSolid(10, 3), true);
  assert.equal(map.isSolid(3, -1), false);
  assert.equal(map.isSolid(3, 8), false);
});

test('a falling body lands exactly on the floor', () => {
  const world = makeWorld();
  const b = world.addBody(createBody({ x: 64, y: 40 }));
  run(world, 120);
  assert.equal(b.y + b.h, 7 * TS);
  assert.equal(b.vy, 0);
  assert.equal(b.onGround, true);
  assert.equal(b.touching.down, true);
});

test('a resting body does not jitter', () => {
  const world = makeWorld();
  const b = world.addBody(createBody({ x: 64, y: 40 }));
  run(world, 120);
  const y = b.y;
  for (let i = 0; i < 300; i++) {
    world.step(DT);
    assert.equal(b.y, y);
    assert.equal(b.onGround, true);
  }
});

test('a body moving right stops flush against a wall', () => {
  const world = makeWorld();
  const b = world.addBody(createBody({ x: 224, y: 160, vx: 400 }));
  run(world, 60);
  assert.equal(b.x + b.w, 9 * TS);
  assert.equal(b.vx, 0);
});

test('a body moving left stops flush against the pillar', () => {
  const world = makeWorld();
  // Starts right of the pillar (column 6) at pillar height.
  const b = world.addBody(createBody({ x: 7 * TS + 8, y: 3 * TS, vx: -400 }));
  world.step(DT);
  world.step(DT);
  assert.equal(b.x, 7 * TS);
  assert.equal(b.vx, 0);
  assert.equal(b.touching.left, true);
});

test('a body moving up stops at the ceiling', () => {
  const world = makeWorld();
  const b = world.addBody(createBody({ x: 64, y: 100, vy: -800 }));
  let hit = false;
  for (let i = 0; i < 20 && !hit; i++) {
    world.step(DT);
    hit = b.touching.up;
  }
  assert.equal(hit, true);
  assert.equal(b.y, 1 * TS);
});

test('a very fast body does not tunnel through a one-tile pillar', () => {
  const world = makeWorld();
  const b = world.addBody(createBody({ x: 64, y: 3 * TS, vx: 20000 }));
  world.step(DT);
  assert.equal(b.x + b.w, 6 * TS);
  assert.equal(b.touching.right, true);
});

test('the invisible side walls stop a body at the map edge', () => {
  // Open room: no wall tiles on the sides.
  const world = makeWorld(['.....', '.....', '#####']);
  const b = world.addBody(createBody({ x: 64, y: 32, vx: 2000 }));
  run(world, 30);
  assert.equal(b.x + b.w, 5 * TS);
});

test('a body falls out of the bottom of the map through a pit', () => {
  const world = makeWorld(['.....', '.....', '##.##']);
  const b = world.addBody(createBody({ x: 64, y: 0 }));
  run(world, 60);
  assert.ok(b.y > 3 * TS);
  assert.equal(b.onGround, false);
});

test('the same scenario produces bit-identical results', () => {
  function scenario() {
    const world = makeWorld();
    world.addBody(createBody({ id: 1, x: 40, y: 40, vx: 333.3, vy: -500 }));
    world.addBody(createBody({ id: 2, x: 250, y: 60, vx: -123.45 }));
    run(world, 600);
    return world.snapshot();
  }
  assert.deepEqual(scenario(), scenario());
});
