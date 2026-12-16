// Test helper: simulates one player square with movement and jumping in a
// real World, driven by a per-step script of inputs. It defines no tests;
// `node --test` loads every .js file under test/, which is harmless here.
import { JUMP, MOVEMENT, PHYSICS } from '../src/config.js';
import { ActionState, neutralSample } from '../src/input/actions.js';
import { createJumpState, jumpParams, updateJump } from '../src/gameplay/jump.js';
import { applyHorizontalMovement, movementParams } from '../src/gameplay/movement.js';
import { TileMap } from '../src/physics/TileMap.js';
import { World } from '../src/physics/World.js';
import { createBody } from '../src/physics/Body.js';

export const DT = 1 / PHYSICS.stepHz;
export const TS = PHYSICS.tileSize;

/**
 * @param {string[]} lines tile map
 * @param {{ x: number, y: number }} start body top-left
 * @param {(step: number, body) => { moveX?: number, jump?: boolean }} script
 * @param {number} steps
 * @param {object} [jumpFeel] defaults to JUMP
 * @returns {{ body, history: { x, y, vx, vy, onGround }[] }}
 */
export function simulate(lines, start, script, steps, jumpFeel = JUMP) {
  const p = jumpParams(jumpFeel, DT);
  const m = movementParams(MOVEMENT);
  const world = new World({
    tileMap: TileMap.fromStrings(lines, TS),
    gravity: p.gravity,
    maxFallSpeed: p.maxFallSpeed,
  });
  const body = world.addBody(createBody(start));
  const actions = new ActionState();
  const state = createJumpState();
  const history = [];

  world.step(DT); // settle onto the ground
  for (let i = 0; i < steps; i++) {
    const input = script(i, body) || {};
    actions.update({ ...neutralSample(), moveX: input.moveX || 0, jump: Boolean(input.jump) });
    applyHorizontalMovement(body, actions.moveX, DT, m);
    updateJump(body, actions.jump, state, p);
    world.step(DT);
    history.push({ x: body.x, y: body.y, vx: body.vx, vy: body.vy, onGround: body.onGround });
  }
  return { body, history, params: p };
}

/** Highest rise above `groundY` (top-left y while standing) in a history. */
export function apex(history, groundY) {
  return groundY - Math.min(...history.map((h) => h.y));
}
