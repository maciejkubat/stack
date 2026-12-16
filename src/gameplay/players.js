// One physics step of player control for both squares: dismounting,
// movement and jumping, in the order that keeps the result independent of
// which player is processed first. Shared by the game scene and the tests.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

import { startDismount, updateDismount } from './dismount.js';
import { updateJump } from './jump.js';
import { applyHorizontalMovement } from './movement.js';

/**
 * @typedef {object} PlayerControl
 * @property {object} body the player's physics body
 * @property {import('../input/actions.js').ActionState} actions
 * @property {ReturnType<typeof import('./jump.js').createJumpState>} jumpState
 * @property {ReturnType<typeof import('./dismount.js').createDismountState>} dismountState
 */

/**
 * Applies player input for one step. Call after input is polled and before
 * `World.step`.
 * @param {PlayerControl[]} players
 * @param {import('../physics/World.js').World} world
 * @param {import('./movement.js').MovementParams & { dismountSpeed: number }} movement
 * @param {import('./jump.js').JumpParams} jump
 * @param {number} dt
 */
export function updatePlayers(players, world, movement, jump, dt) {
  // Dismounts first, for everyone, so the partner below already knows this
  // step whatever player order is used.
  const usedJumpPress = players.map((p) =>
    startDismount(p.body, p.actions, p.dismountState, world, dt),
  );

  players.forEach((p, i) => {
    const dismounting = updateDismount(p.body, p.dismountState, movement, dt, world);
    if (!dismounting) applyHorizontalMovement(p.body, p.actions.moveX, dt, movement);
    // A press used for dismounting must not also jump (or be buffered).
    const jumpAction = usedJumpPress[i] ? { ...p.actions.jump, pressed: false } : p.actions.jump;
    updateJump(p.body, jumpAction, p.jumpState, jump);
  });
}
