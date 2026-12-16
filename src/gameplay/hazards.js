// Hazards (US-4.5): spikes, moving platforms, pressure buttons and doors.
//
// Pure JS (no Phaser) so it can be unit tested in Node.
//
// - Spikes kill a square that touches them: it respawns at its checkpoint, or
//   the level resets if it has none, just like falling out of the level.
// - Moving platforms are kinematic physics bodies that travel back and forth
//   between two tile points and carry the squares standing on top.
// - Pressure buttons are floor tiles; while a square stands on one (or any
//   button, if there are several), every door stays open. A door never closes
//   on a square standing in its doorway.

import { createBody } from '../physics/Body.js';
import { overlaps } from '../physics/World.js';
import { hasFallenOut, respawn } from './respawn.js';

/** Body ids for moving platforms, kept apart from the players' ids (1, 2). */
export const PLATFORM_ID_BASE = 101;

/** Triangle wave: 0 at u=0, 1 at u=0.5, 0 at u=1, repeating. */
function pingPong(u) {
  const f = ((u % 1) + 1) % 1;
  return f <= 0.5 ? f * 2 : 2 - f * 2;
}

/** Top-left of a moving platform at `time` seconds after the level starts. */
export function platformPosition(def, time) {
  const f = pingPong(time / def.period + def.phase);
  // Ease in and out at both ends, so it starts and reverses smoothly.
  const s = f * f * (3 - 2 * f);
  return {
    x: def.fromX + (def.toX - def.fromX) * s,
    y: def.fromY + (def.toY - def.fromY) * s,
  };
}

function tileRect(tile, tileSize) {
  return { x: tile.x, y: tile.y, w: tileSize, h: tileSize };
}

function bothOverlap(body, tile, ts) {
  return overlaps(body, tileRect(tile, ts));
}

/**
 * Build the hazard state for a level and add its moving platform bodies to
 * the world. Doors start closed.
 * @param {import('../levels/loadLevel.js').Level} level
 * @param {import('../physics/World.js').World} world
 */
export function createHazards(level, world) {
  closeDoors(level);
  const platforms = level.platforms.map((def, i) => {
    const body = createBody({
      id: PLATFORM_ID_BASE + i,
      x: def.fromX,
      y: def.fromY,
      w: def.w,
      h: def.h,
    });
    body.isPlatform = true;
    body.blocked = false;
    world.addBody(body);
    return { def, body, time: 0, pendingTime: 0 };
  });
  return { level, world, platforms };
}

/** Put platforms back at their start, close doors, and re-add platforms to a cleared world. */
export function resetHazards(hazards, world = hazards.world) {
  hazards.world = world;
  for (const p of hazards.platforms) {
    const { body, def } = p;
    body.x = body.prevX = def.fromX;
    body.y = body.prevY = def.fromY;
    body.vx = 0;
    body.vy = 0;
    body.blocked = false;
    body.onGround = true;
    p.time = 0;
    p.pendingTime = 0;
    if (!world.bodies.includes(body)) world.addBody(body);
  }
  closeDoors(hazards.level);
}

/** Close every door and release every button (level start and restart). */
export function closeDoors(level) {
  for (const button of level.buttons) button.pressed = false;
  for (const door of level.doors) {
    door.open = false;
    level.tileMap.setSolid(door.col, door.row, true);
  }
}

/** Which buttons currently have a grounded square standing on them. */
export function pressedButtons(level, players) {
  const ts = level.tileMap.tileSize;
  return level.buttons.map((button) =>
    players.some((p) => p.body.onGround && bothOverlap(p.body, button, ts)),
  );
}

/**
 * Update buttons and doors for the upcoming step. Any pressed button opens
 * all doors; a door stays open while a square overlaps its tile so it never
 * closes on someone standing in the doorway.
 * @returns {boolean} true if any door's open state changed
 */
export function updateDoors(level, players) {
  const ts = level.tileMap.tileSize;
  const pressed = pressedButtons(level, players);
  level.buttons.forEach((button, i) => {
    button.pressed = pressed[i];
  });
  const anyPressed = pressed.some(Boolean);
  let changed = false;
  for (const door of level.doors) {
    const occupied = players.some((p) => bothOverlap(p.body, door, ts));
    const open = anyPressed || occupied;
    if (open !== door.open) {
      door.open = open;
      level.tileMap.setSolid(door.col, door.row, !open);
      changed = true;
    }
  }
  return changed;
}

/** True if the body overlaps any spike tile (US-4.5). */
export function hitsSpikes(level, body) {
  const ts = level.tileMap.tileSize;
  return level.spikes.some((spike) => bothOverlap(body, spike, ts));
}

/**
 * Called before World.step: work out each moving platform's velocity for
 * this step and update buttons and doors.
 * @param {ReturnType<typeof createHazards>} hazards
 * @param {{ body: object }[]} players
 * @param {number} dt
 */
export function beforeWorldStep(hazards, players, dt) {
  updateDoors(hazards.level, players);
  for (const p of hazards.platforms) {
    const next = p.time + dt;
    const a = platformPosition(p.def, p.time);
    const b = platformPosition(p.def, next);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    p.pendingTime = next;
    p.expectedDx = dx;
    p.expectedDy = dy;
    p.body.vx = dt > 0 ? dx / dt : 0;
    p.body.vy = dt > 0 ? dy / dt : 0;
  }
}

/**
 * Called after World.step. The platform clock only advances if the platform
 * actually moved this step: a platform blocked by a square waits instead of
 * skipping ahead along its path.
 */
export function afterWorldStep(hazards) {
  for (const p of hazards.platforms) {
    if (p.body.blocked) {
      p.body.blocked = false;
    } else {
      p.time = p.pendingTime;
    }
  }
}

/**
 * Fall out or touch spikes: a square with a checkpoint respawns there; one
 * without resets the level for both. Call after World.step.
 * @returns {'reset' | 'respawned' | null}
 */
export function handleHazards(level, players, world, margin) {
  const killed = players.filter(
    (p) => hasFallenOut(p.body, world.tileMap, margin) || hitsSpikes(level, p.body),
  );
  if (killed.length === 0) return null;
  if (killed.some((p) => p.checkpointState.index === null)) return 'reset';
  for (const p of killed) respawn(p, level.checkpoints[p.checkpointState.index], players, world);
  return 'respawned';
}
