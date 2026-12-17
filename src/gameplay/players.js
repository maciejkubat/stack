// One physics step of player control for both squares: dismounting,
// pulling up, movement and jumping, in an order that keeps the result
// independent of which player is processed first. Shared by the game scene
// and the tests.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

import { PULL_UP } from '../config.js';
import { fallOff, startDismount, updateDismount } from './dismount.js';
import { updateJump } from './jump.js';
import { applyHorizontalMovement } from './movement.js';
import { isSteppingBack, tryStartPull, updatePull } from './pullUp.js';
import { holdAtThreshold, resetWobble, updateWobble } from './wobble.js';

const NO_PRESS = { held: false, pressed: false, released: false };

/**
 * @typedef {object} PlayerControl
 * @property {object} body the player's physics body
 * @property {import('../input/actions.js').ActionState} actions
 * @property {ReturnType<typeof import('./jump.js').createJumpState>} jumpState
 * @property {ReturnType<typeof import('./dismount.js').createDismountState>} dismountState
 * @property {ReturnType<typeof import('./pullUp.js').createPullState>} pullState
 * @property {ReturnType<typeof import('./wobble.js').createWobbleState>} [wobbleState] none: no wobble
 */

/**
 * Applies player input for one step. Call after input is polled and before
 * `World.step`. Each player's partner is the other one.
 * @param {PlayerControl[]} players
 * @param {import('../physics/World.js').World} world
 * @param {import('./movement.js').MovementParams & { dismountSpeed: number }} movement
 * @param {import('./jump.js').JumpParams} jump
 * @param {number} dt
 * @param {typeof PULL_UP} [pull]
 * @param {ReturnType<typeof import('./wobble.js').wobbleParams>} [wobble] none: the stack never wobbles
 * @param {{ type: string, player?: number }[] | null} [events] optional sink for gameplay events (e.g. fallOff)
 */
export function updatePlayers(players, world, movement, jump, dt, pull = PULL_UP, wobble = null, events = null) {
  // Decisions first, for everyone, so neither player's update depends on
  // whether the other was processed before it: falling off a wobbling
  // stack (US-2.4)...
  if (wobble) {
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (!p.wobbleState) continue;
      const fall = updateWobble(p.body, p.wobbleState, wobble, dt);
      if (fall === 0) continue;
      if (fallOff(p.body, fall, p.dismountState, world)) {
        resetWobble(p.wobbleState);
        if (events) events.push({ type: 'fallOff', player: i });
      } else {
        holdAtThreshold(p.wobbleState);
      }
    }
  }
  // ...dismounts...
  const usedJumpPress = players.map((p) =>
    startDismount(p.body, p.actions, p.dismountState, world, dt),
  );
  // ...and pull-ups.
  players.forEach((p, i) => {
    const helper = players[1 - i];
    if (helper) tryStartPull(p.body, helper.body, helper.actions, p.pullState, world, pull);
  });

  const pullStates = players.map((p) => p.pullState);
  players.forEach((p, i) => {
    // A player's own settings (its size, US-2.5), else the shared ones.
    const m = p.movement ?? movement;
    const j = p.jump ?? jump;
    const dismounting = updateDismount(p.body, p.dismountState, m, dt, world);
    const pulled = p.pullState.active;
    // A helper stepping back to make room is moved by the pull-up.
    const steppingBack = isSteppingBack(p.body, pullStates);
    if (!dismounting && !pulled && !steppingBack) {
      applyHorizontalMovement(p.body, p.actions.moveX, dt, m);
    }
    // A press used for dismounting must not also jump (or be buffered), and a
    // square being pulled up doesn't jump.
    const jumpAction = pulled ? NO_PRESS : usedJumpPress[i] ? { ...p.actions.jump, pressed: false } : p.actions.jump;
    updateJump(p.body, jumpAction, p.jumpState, j);
  });

  // The lifts last: they override both squares' velocities (and the
  // climber's gravity) set above.
  for (const p of players) updatePull(p.body, p.pullState, pull, dt);
}
