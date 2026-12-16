// Squash and stretch (US-5.2, T-5.2.1): a quick non-uniform scale pulse on a
// square when it jumps (stretched tall) or lands (squashed wide), easing back
// to 1:1. Drawn by SquareView around the bottom center so its feet stay put.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

import { FEEDBACK } from '../config.js';

export function createSquashState() {
  return { sx: 1, sy: 1 };
}

/** Stretch tall when jumping. */
export function stretchOnJump(state, cfg = FEEDBACK.squash) {
  state.sx = cfg.jump.x;
  state.sy = cfg.jump.y;
}

/** Squash wide when landing. */
export function squashOnLand(state, cfg = FEEDBACK.squash) {
  state.sx = cfg.land.x;
  state.sy = cfg.land.y;
}

/** Ease the squash/stretch back toward 1:1 over time. */
export function updateSquash(state, dt, cfg = FEEDBACK.squash) {
  if (dt <= 0) return state;
  const k = 1 - Math.exp(-dt / cfg.time);
  state.sx += (1 - state.sx) * k;
  state.sy += (1 - state.sy) * k;
  if (Math.abs(1 - state.sx) < cfg.epsilon) state.sx = 1;
  if (Math.abs(1 - state.sy) < cfg.epsilon) state.sy = 1;
  return state;
}
