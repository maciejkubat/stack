// Falling out of the level, and checkpoints (US-4.4).
//
// Each square has its own checkpoint: the last checkpoint flag it stood at.
// A square that dies (falls out of the level, or touches spikes) respawns at
// its own checkpoint, or at its own starting point if it hasn't reached a
// flag yet. Only the square that died moves: its partner keeps its place and
// its checkpoint, and the level is never reset by a death (holding restart
// still restarts the whole level).
//
// (Before: a square without a flag of its own reset the level for both, which
// threw away the partner's progress; then, briefly, it respawned at its
// partner's flag, which put it somewhere it had never been.)
//
// Pure JS (no Phaser) so it can be unit tested in Node.

import { createDismountState } from './dismount.js';
import { createJumpState } from './jump.js';
import { createPullState } from './pullUp.js';
import { placeOnTile } from './sizes.js';

/** Per-player checkpoint: an index into level.checkpoints, or null for none yet. */
export function createCheckpointState() {
  return { index: null };
}

/**
 * The checkpoint a square is standing at (overlapping the checkpoint's tile,
 * on the ground), or -1. Jumping past a flag doesn't count.
 */
export function checkpointAt(level, body) {
  if (!body.onGround) return -1;
  const ts = level.tileMap.tileSize;
  return level.checkpoints.findIndex(
    (c) => body.x < c.x + ts && body.x + body.w > c.x && body.y < c.y + ts && body.y + body.h > c.y,
  );
}

/**
 * Give each square the checkpoint it is standing at, if any.
 * @param {{ body: object, checkpointState: { index: number | null } }[]} players
 * @returns {boolean} true if any square's checkpoint changed (to redraw the flags)
 */
export function updateCheckpoints(level, players) {
  let changed = false;
  for (const p of players) {
    const i = checkpointAt(level, p.body);
    if (i !== -1 && i !== p.checkpointState.index) {
      p.checkpointState.index = i;
      changed = true;
    }
  }
  return changed;
}

/** True once a square's top is `margin` px below the bottom of the map. */
export function hasFallenOut(body, tileMap, margin) {
  return body.y >= tileMap.rows * tileMap.tileSize + margin;
}

/**
 * Where a square respawning at `point` goes: the point itself if free, else
 * on top of whoever is standing there, else beside it, else the first free
 * spot above.
 */
export function respawnSpot(point, body, world) {
  const { w, h } = body;
  const candidates = [
    [point.x, point.y],
    [point.x, point.y - h],
    [point.x - w, point.y],
    [point.x + w, point.y],
  ];
  for (let y = point.y - 2 * h; y > -h; y -= h) candidates.push([point.x, y]);
  const free = candidates.find(([x, y]) => world.isAreaFree(x, y, w, h, [body]));
  return free ? { x: free[0], y: free[1] } : { x: point.x, y: point.y };
}

/**
 * Put a square back at `point`, standing still, with its jump, drop-off and
 * pull-up states cleared, and any link between it and its partner undone.
 */
export function respawn(player, point, players, world) {
  const b = player.body;
  const spot = respawnSpot(point, b, world);
  // prevX/prevY too, so drawing doesn't streak from the pit to the flag.
  b.x = b.prevX = spot.x;
  b.y = b.prevY = spot.y;
  b.vx = 0;
  b.vy = 0;
  b.gravityScale = 1;
  b.passThrough = null;
  b.onGround = false;
  b.groundBody = null;
  b.rider = null;
  Object.assign(player.jumpState, createJumpState());
  Object.assign(player.dismountState, createDismountState());
  Object.assign(player.pullState, createPullState());

  for (const other of players) {
    if (other === player) continue;
    const o = other.body;
    if (o.passThrough === b) o.passThrough = null;
    if (o.groundBody === b) o.groundBody = null;
    if (o.rider === b) o.rider = null;
    if (other.dismountState.partner === b) Object.assign(other.dismountState, createDismountState());
    if (other.pullState.active && other.pullState.helper === b) {
      Object.assign(other.pullState, createPullState());
      o.gravityScale = 1;
    }
  }
}

/**
 * Where a dying square respawns: its own last checkpoint, else its own
 * starting point (`players` is in player order, matching level.spawns).
 * @returns {{ x: number, y: number }} px
 */
export function respawnPoint(level, player, players) {
  const index = player.checkpointState.index;
  const tile = index !== null ? level.checkpoints[index] : level.spawns[players.indexOf(player)];
  // A smaller square (US-2.5) stands centred on the tile's floor.
  return placeOnTile(tile, player.body, level.tileMap.tileSize);
}

/** Respawn the killed squares, each at its own respawn point (`respawnPoint`). */
export function respawnAll(level, killed, players, world) {
  for (const p of killed) respawn(p, respawnPoint(level, p, players), players, world);
  return 'respawned';
}

/**
 * Deal with squares that have fallen out of the level. Call after
 * `World.step`.
 * @returns {'respawned' | null} 'respawned': fallen squares were put back at
 *   their checkpoint (or starting point); null: nobody fell
 */
export function handleFalls(level, players, world, margin) {
  const fallen = players.filter((p) => hasFallenOut(p.body, world.tileMap, margin));
  if (fallen.length === 0) return null;
  return respawnAll(level, fallen, players, world);
}
