// Test helper: simulates both players in a real World with the same player
// control as the game (gameplay/players.js), each driven by a per-step input
// script. It defines no tests; `node --test` loads every .js file under
// test/, which is harmless here.
import { JUMP, MOVEMENT, PHYSICS } from '../src/config.js';
import { ActionState, neutralSample } from '../src/input/actions.js';
import { createDismountState } from '../src/gameplay/dismount.js';
import { createPullState } from '../src/gameplay/pullUp.js';
import { createCheckpointState } from '../src/gameplay/respawn.js';
import { createWobbleState } from '../src/gameplay/wobble.js';
import { createJumpState, jumpParams } from '../src/gameplay/jump.js';
import { movementParams } from '../src/gameplay/movement.js';
import { updatePlayers } from '../src/gameplay/players.js';
import { TileMap } from '../src/physics/TileMap.js';
import { World } from '../src/physics/World.js';
import { createBody } from '../src/physics/Body.js';
import { sizeJumpParams, sizeMovementParams, spawnPositions } from '../src/gameplay/sizes.js';

export const DT = 1 / PHYSICS.stepHz;
export const TS = PHYSICS.tileSize;

/**
 * @param {string[]} lines tile map
 * @param {{ x: number, y: number }[]} starts top-left of player 1 and 2, in
 *   the order they are added to the world
 * @param {(step: number, bodies) => ({ moveX?: number, jump?: boolean, down?: boolean } | undefined)[]} script
 *   returns one input per player for each step
 * @param {number} steps
 * @param {object} [jumpFeel] defaults to JUMP
 * @param {{ afterStep?: (step: number, ctx: { world, players }) => void, wobble?: object, events?: object[] }} [options]
 *   afterStep runs after each World.step, as the game does its checkpoint and fall checks; wobble
 *   (wobbleParams) turns on stack wobble (US-2.4); events collects gameplay events such as fallOff
 * @returns {{ world, bodies, states, players, history: { x, y, vx, vy, onGround, groundBody, rider, groundWasPartner, dismounting, pulled }[][] }}
 *   history[step][player]; groundBody / rider are body indices, or null
 */
export function simulatePair(lines, starts, script, steps, jumpFeel = JUMP, { afterStep = null, wobble = null, events = null, sizes = null } = {}) {
  const p = jumpParams(jumpFeel, DT);
  const m = movementParams(MOVEMENT);
  const world = new World({
    tileMap: TileMap.fromStrings(lines, TS),
    gravity: p.gravity,
    maxFallSpeed: p.maxFallSpeed,
  });
  // sizes (US-2.5): a size profile per player (starts are then tile top-lefts).
  const placed = sizes ? spawnPositions(starts, sizes, TS) : starts;
  const bodies = starts.map((s, i) => {
    const size = sizes ? sizes[i] : null;
    const at = size ? { ...placed[i], w: size.w, h: size.h } : s;
    const body = world.addBody(createBody({ ...at, id: i + 1 }));
    if (size) body.wobbleScale = size.wobbleScale;
    return body;
  });
  const players = bodies.map((body, i) => ({
    body,
    actions: new ActionState(),
    jumpState: createJumpState(),
    dismountState: createDismountState(),
    pullState: createPullState(),
    checkpointState: createCheckpointState(),
    wobbleState: createWobbleState(),
    ...(sizes ? { movement: sizeMovementParams(MOVEMENT, sizes[i]), jump: sizeJumpParams(jumpFeel, sizes[i], DT) } : {}),
  }));
  const history = [];

  for (let i = 0; i < steps; i++) {
    const inputs = script(i, bodies) || [];
    players.forEach((pl, k) => {
      const input = inputs[k] || {};
      pl.actions.update({
        ...neutralSample(),
        moveX: input.moveX || 0,
        jump: Boolean(input.jump),
        down: Boolean(input.down),
      });
    });
    updatePlayers(players, world, m, p, DT, undefined, wobble, events);
    world.step(DT);
    if (afterStep) afterStep(i, { world, players });
    history.push(
      players.map(({ body: b, jumpState, dismountState, pullState, wobbleState }) => ({
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        onGround: b.onGround,
        groundBody: b.groundBody ? bodies.indexOf(b.groundBody) : null,
        rider: b.rider ? bodies.indexOf(b.rider) : null,
        groundWasPartner: jumpState.groundWasPartner,
        dismounting: dismountState.active,
        pulled: pullState.active,
        lean: wobbleState.lean,
        warning: wobbleState.warning,
      })),
    );
  }
  return { world, bodies, states: players.map((pl) => pl.jumpState), players, history };
}

/** True if any two bodies in a history entry overlap by more than `eps`. */
export function overlapping([a, b], eps = 1e-6) {
  return (
    a.x + 32 - b.x > eps && b.x + 32 - a.x > eps && a.y + 32 - b.y > eps && b.y + 32 - a.y > eps
  );
}
