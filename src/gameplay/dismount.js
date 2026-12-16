// Dismounting: the top square drops off its partner (US-2.3).
//
// Down + jump while standing on the partner drops off to one side instead of
// jumping. During the dismount the two squares pass through each other (no
// collision, standing or carrying between them), so the square slips
// diagonally off the partner's corner instead of sliding along the top and
// catching on the edge, and the partner below isn't blocked, lifted or
// slowed by it. The pass-through ends the moment the square is horizontally
// clear of its partner, so they can't be left overlapping.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

import { isOnPartner } from './stacking.js';

// Safety net: if a dismount hasn't cleared the partner after this many steps
// (e.g. pinned against a wall the partner is walking toward), put the square
// back on top of its partner rather than leave them passing through.
export const MAX_DISMOUNT_STEPS = 30;

/** Per-player dismount state; one per square. */
export function createDismountState() {
  return {
    active: false,
    dir: 0, // -1 left, 1 right
    partner: null,
    steps: 0,
  };
}

/**
 * The side to drop off: the held direction, else the side the square already
 * hangs over, else the side its partner is moving away from (drop behind
 * them), else right, else left. Only sides with room count; 0 if neither has.
 * @param {object} body the top square
 * @param {object} partner the square it stands on
 * @param {number} moveX the player's horizontal input
 * @param {import('../physics/World.js').World} world
 * @param {number} dt
 */
export function dismountSide(body, partner, moveX, world, dt) {
  const hasRoom = (dir) => hasRoomBeside(body, partner, dir, world);
  const offset = body.x + body.w / 2 - (partner.x + partner.w / 2);
  const partnerMotion = (partner.x - partner.prevX) / dt;
  const preferences = [Math.sign(moveX), Math.sign(offset), -Math.sign(partnerMotion), 1, -1];
  for (const dir of preferences) {
    if (dir !== 0 && hasRoom(dir)) return dir;
  }
  return 0;
}

/**
 * Starts a dismount if the player presses jump while holding down and
 * standing on their partner. Call for both players before anyone moves.
 * @returns {boolean} true if the jump press was used for dismounting (even
 *   if there was no room to drop off), so it must not also jump
 */
export function startDismount(body, actions, state, world, dt) {
  if (state.active || !isOnPartner(body) || !actions.down.held || !actions.jump.pressed) {
    return false;
  }
  const partner = body.groundBody;
  const dir = dismountSide(body, partner, actions.moveX, world, dt);
  if (dir !== 0) beginDismount(body, partner, dir, state);
  return true;
}

/**
 * Falling off (US-2.4): the top square leaned past the threshold and drops
 * off its partner on the side it leans to, the same way as dropping off on
 * purpose. False if there is no room on that side (a wall), so it can't fall.
 */
export function fallOff(body, dir, state, world) {
  if (state.active || !isOnPartner(body)) return false;
  const partner = body.groundBody;
  if (!hasRoomBeside(body, partner, dir, world)) return false;
  beginDismount(body, partner, dir, state);
  return true;
}

function beginDismount(body, partner, dir, state) {
  state.active = true;
  state.dir = dir;
  state.partner = partner;
  state.steps = 0;
  body.passThrough = partner;
}

// Room beside the partner, from the top square's top down to the partner's bottom.
function hasRoomBeside(body, partner, dir, world) {
  const x = dir > 0 ? partner.x + partner.w : partner.x - body.w;
  return world.isAreaFree(x, body.y, body.w, partner.y + partner.h - body.y, [body, partner]);
}

/**
 * Drives an active dismount: moves the square sideways at the dismount speed
 * relative to its partner until it is horizontally clear of them, then
 * matches the partner's speed so it drops straight down beside them instead
 * of sailing on.
 * @param {object} body
 * @param {ReturnType<typeof createDismountState>} state
 * @param {{ dismountSpeed: number }} m movement params
 * @param {number} dt
 * @param {import('../physics/World.js').World} world
 * @returns {boolean} true while the dismount is still in control of the square
 */
export function updateDismount(body, state, m, dt, world) {
  if (!state.active) return false;
  const p = state.partner;
  const partnerSpeed = (p.x - p.prevX) / dt;

  if (body.x >= p.x + p.w || body.x + body.w <= p.x) {
    endDismount(body, state);
    body.vx = partnerSpeed;
    return false;
  }

  state.steps += 1;
  if (state.steps > MAX_DISMOUNT_STEPS && world.isAreaFree(body.x, p.y - body.h, body.w, body.h, [body, p])) {
    // Stuck: back on top of the partner.
    body.y = p.y - body.h;
    body.vy = p.vy;
    endDismount(body, state);
    return false;
  }

  // Not riding while passing through, so this is a world speed.
  body.vx = partnerSpeed + state.dir * m.dismountSpeed;
  return true;
}

function endDismount(body, state) {
  body.passThrough = null;
  state.active = false;
  state.partner = null;
}
