// Stack stability (US-2.4): the top square leans when the square it stands on
// changes speed sharply, and falls off if the lean passes the threshold.
//
// The lean is a damped spring. Each step, the bottom square's change in
// horizontal speed kicks it (inertia: the top tips back when the stack
// starts, forward when it stops), the spring pulls it back upright, and the
// damping lets a wobble die away within a second or so. Lean is measured in
// units of the threshold: 1 (or -1) is falling off, so 0.5 is halfway there.
// Positive leans right.
//
// Fairness: a fall always comes after a visible warning. The warning cue
// comes on when the lean passes warnAt and stays on until the lean has been
// back under it for cueHold. A lean that reaches the threshold before the cue
// has been on for minWarning teeters at the edge and swings back instead of
// falling: you can only be knocked off by wobbling that was already flashing.
//
// The physics boxes don't tilt: the lean is game state, drawn as a tilt
// (render/SquareView.js) and turned into a fall at the threshold.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

import { isOnPartner } from './stacking.js';

/**
 * Derives the spring from how the wobble should feel (WOBBLE in config.js).
 * @param {{ period: number, damping: number, sensitivity: number, warnAt: number,
 *   minWarning: number, cueHold: number, maxTilt: number }} feel
 */
export function wobbleParams(feel) {
  for (const key of ['period', 'sensitivity', 'warnAt', 'cueHold', 'maxTilt']) {
    if (!(feel[key] > 0)) throw new Error(`WOBBLE.${key} must be positive`);
  }
  if (!(feel.damping >= 0 && feel.damping < 1)) throw new Error('WOBBLE.damping must be from 0 to under 1');
  if (!(feel.minWarning >= 0)) throw new Error('WOBBLE.minWarning must not be negative');
  if (!(feel.warnAt < 1)) throw new Error('WOBBLE.warnAt must be under 1 (the threshold)');
  return {
    omega: (2 * Math.PI) / feel.period,
    damping: feel.damping,
    kick: feel.sensitivity,
    warnAt: feel.warnAt,
    minWarning: feel.minWarning,
    cueHold: feel.cueHold,
    maxTilt: feel.maxTilt,
  };
}

/** Per-player wobble state, for the square on top. */
export function createWobbleState() {
  return {
    lean: 0, // -1..1: the threshold is at ±1
    rate: 0, // lean per second
    partnerVx: null, // the partner's speed at the last update, to measure its change
    warning: null, // s the warning cue has been on, or null while it is off
    calm: 0, // s the lean has been back under warnAt while the cue is on
  };
}

/**
 * One step of the top square's lean. Call at the start of the step, before
 * anyone moves: the partner's speed then is its speed after the last step,
 * so the change includes stops against walls.
 * @returns {number} the side to fall off (-1 left, 1 right), or 0
 */
export function updateWobble(body, state, params, dt) {
  if (!isOnPartner(body)) {
    resetWobble(state);
    return 0;
  }
  const partner = body.groundBody;
  const dv = state.partnerVx === null ? 0 : partner.vx - state.partnerVx;
  state.partnerVx = partner.vx;

  const { omega, damping, kick } = params;
  // Semi-implicit Euler: the speed first, then the lean with the new speed.
  // A big carrier rocks its rider less, a small one more (US-2.5).
  const k = kick * (partner.wobbleScale ?? 1);
  state.rate += -k * dv + (-omega * omega * state.lean - 2 * damping * omega * state.rate) * dt;
  state.lean += state.rate * dt;

  if (Math.abs(state.lean) >= params.warnAt) {
    state.warning = state.warning === null ? 0 : state.warning + dt;
    state.calm = 0;
  } else if (state.warning !== null) {
    state.warning += dt;
    state.calm += dt;
    if (state.calm >= params.cueHold) state.warning = null;
  }

  if (Math.abs(state.lean) < 1) return 0;
  if (state.warning !== null && state.warning >= params.minWarning - 1e-9) return Math.sign(state.lean);
  // Not warned long enough: teeter at the edge and swing back.
  holdAtThreshold(state);
  return 0;
}

/** Upright and still, e.g. once off the partner. */
export function resetWobble(state) {
  state.lean = 0;
  state.rate = 0;
  state.partnerVx = null;
  state.warning = null;
  state.calm = 0;
}

/**
 * Hold the lean just short of the threshold, still: when the square can't
 * fall yet (not warned long enough) or can't fall that way (a wall beside its
 * partner). The spring then swings it back.
 */
export function holdAtThreshold(state) {
  state.lean = Math.sign(state.lean) * 0.999;
  state.rate = 0;
}

/** True while the warning cue should show. */
export function isWarning(state) {
  return state.warning !== null;
}
