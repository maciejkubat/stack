// Jumping and gravity for a player's square (US-1.2).
//
// The settings describe the jump (heights, time to the top); gravity and the
// jump speeds are derived from them, so changing the jump height doesn't
// change how long a jump takes.
//
// Pure JS (no Phaser). Only + - * /, min/max and Math.sqrt are used, all
// exactly rounded in IEEE 754, so it is deterministic.

import { isCarrying, isOnPartner } from './stacking.js';

/**
 * @typedef {object} JumpFeel see JUMP in config.js
 * @property {number} height px, full jump from the ground
 * @property {number} minHeight px, a tap: jump pressed for a single step
 * @property {number} timeToApex s, ground to the top of a full jump
 * @property {number} fallGravityScale gravity multiplier while falling (>= 1)
 * @property {number} maxFallSpeed px/s
 * @property {number} coyoteTime s, can still jump this long after leaving the ground
 * @property {number} bufferTime s, a jump pressed this long before landing still happens
 * @property {number} partnerBoost jump height multiplier when jumping off the partner (>= 1)
 * @property {number} carryJumpScale jump height multiplier while carrying the partner (0..1]
 */

/**
 * @typedef {object} JumpParams
 * @property {number} gravity px/s^2, world gravity
 * @property {number} jumpVelocity px/s, upward speed at take-off
 * @property {number} cutVelocity px/s, upward speed is capped to this once
 *   the jump button is released
 * @property {number} boostJumpVelocity px/s, take-off speed off the partner
 * @property {number} boostCutVelocity px/s, cut speed for a jump off the partner
 * @property {number} carryJumpVelocity px/s, take-off speed while carrying the
 *   partner (a fixed hop: never cut)
 * @property {number} fallGravityScale
 * @property {number} maxFallSpeed px/s
 * @property {number} coyoteSteps physics steps after leaving the ground that
 *   a jump is still allowed
 * @property {number} bufferSteps physics steps a jump press is remembered
 *   while it can't be used yet
 */

/** Seconds to whole physics steps (0 when dt is 0). */
function toSteps(seconds, dt) {
  return dt > 0 ? Math.round(seconds / dt) : 0;
}

/**
 * Upward speed needed to rise `h` px under gravity `g`. A body thrown up at v
 * rises v^2 / 2g, but with fixed steps of dt (velocity updated before
 * position) it rises v^2 / 2g - v dt / 2; solving that for v gives
 * v = g dt / 2 + sqrt((g dt / 2)^2 + 2 g h). With dt = 0 this is sqrt(2 g h).
 */
function speedToRise(h, g, dt) {
  const half = (g * dt) / 2;
  return half + Math.sqrt(half * half + 2 * g * h);
}

/**
 * Take-off and cut speeds for a jump that rises `height` when held and
 * `minHeight` when tapped. A tap rises for one step at full speed, then is cut
 * on the next step; the cut speed must cover the rest of minHeight.
 */
function riseSpeeds(height, minHeight, g, dt, label) {
  const jumpVelocity = speedToRise(height, g, dt);
  const firstStepRise = (jumpVelocity - g * dt) * dt;
  if (!(minHeight > firstStepRise && minHeight < height)) {
    throw new RangeError(
      `${label} must be between ${firstStepRise.toFixed(1)} and ${height}, got ${minHeight}`,
    );
  }
  return { jumpVelocity, cutVelocity: speedToRise(minHeight - firstStepRise, g, dt) };
}

/**
 * Derives gravity and jump speeds from the jump settings. Gravity comes from
 * the full jump: g = 2h / t^2. Passing the physics step dt makes the jumps in
 * the game reach exactly `height` and `minHeight`.
 * @param {JumpFeel} feel
 * @param {number} [dt] physics step in seconds; 0 for the continuous formulas
 * @returns {JumpParams}
 */
export function jumpParams(feel, dt = 0) {
  for (const key of ['height', 'minHeight', 'timeToApex', 'maxFallSpeed']) {
    if (!(feel[key] > 0)) throw new RangeError(`JUMP.${key} must be > 0, got ${feel[key]}`);
  }
  if (!(feel.fallGravityScale >= 1)) {
    throw new RangeError(`JUMP.fallGravityScale must be >= 1, got ${feel.fallGravityScale}`);
  }
  for (const key of ['coyoteTime', 'bufferTime']) {
    if (!(feel[key] >= 0)) throw new RangeError(`JUMP.${key} must be >= 0, got ${feel[key]}`);
  }
  if (!(feel.partnerBoost >= 1)) {
    throw new RangeError(`JUMP.partnerBoost must be >= 1, got ${feel.partnerBoost}`);
  }
  if (!(feel.carryJumpScale > 0 && feel.carryJumpScale <= 1)) {
    throw new RangeError(`JUMP.carryJumpScale must be in (0, 1], got ${feel.carryJumpScale}`);
  }
  const t = feel.timeToApex;
  const gravity = (2 * feel.height) / (t * t);
  const normal = riseSpeeds(feel.height, feel.minHeight, gravity, dt, 'JUMP.minHeight');
  // Off the partner (US-2.1): both heights scaled, so taps still work.
  const boost = feel.partnerBoost;
  const boosted = riseSpeeds(feel.height * boost, feel.minHeight * boost, gravity, dt, 'JUMP.minHeight x partnerBoost');

  return {
    gravity,
    jumpVelocity: normal.jumpVelocity,
    cutVelocity: normal.cutVelocity,
    boostJumpVelocity: boosted.jumpVelocity,
    boostCutVelocity: boosted.cutVelocity,
    // While carrying (US-2.2): a lower, fixed hop.
    carryJumpVelocity: speedToRise(feel.height * feel.carryJumpScale, gravity, dt),
    fallGravityScale: feel.fallGravityScale,
    maxFallSpeed: feel.maxFallSpeed,
    coyoteSteps: toSteps(feel.coyoteTime, dt),
    bufferSteps: toSteps(feel.bufferTime, dt),
  };
}

/** Per-player jump state; one per square. */
export function createJumpState() {
  return {
    // Steps since the square was last on the ground (0 while on it).
    airSteps: Infinity,
    // Whether that ground was the partner, so a coyote jump just after
    // walking off the partner still counts as jumping off them.
    groundWasPartner: false,
    // Steps since jump was last pressed and not yet used (0 on the press).
    sincePress: Infinity,
    // True from take-off until landing, so coyote time can't give a second jump.
    jumped: false,
    // True from take-off until the jump is cut or starts falling.
    rising: false,
    // Cut speed for the current jump (boosted jumps have their own).
    cutVelocity: 0,
    // True for the single step a jump starts (for feedback, US-5.2).
    justJumped: false,
  };
}

/**
 * Starts a jump when the jump button is pressed on the ground (or within
 * coyote time of leaving it, or shortly before landing), cuts it short when
 * the button is let go while rising, and sets the fall gravity. Call each step
 * after input is polled and before `World.step`.
 * @param {{ vy: number, onGround: boolean, gravityScale: number, groundBody: object | null }} body
 * @param {{ held: boolean, pressed: boolean, released: boolean }} jump the
 *   player's jump action (see input/actions.js)
 * @param {ReturnType<typeof createJumpState>} state
 * @param {JumpParams} p
 */
export function updateJump(body, jump, state, p) {
  state.justJumped = false;
  if (body.onGround) {
    state.airSteps = 0;
    state.jumped = false;
    state.groundWasPartner = isOnPartner(body);
  } else if (isOnPartner(body)) {
    // Riding a partner who is in the air (e.g. their carrying jump): no
    // coyote time, or the top square could jump off them mid-air and reach
    // heights the level design rules out (150.9 px instead of 120 measured).
    state.airSteps = Infinity;
  } else {
    state.airSteps += 1;
  }

  // Input buffering: a press is remembered for a few steps until it can be used.
  state.sincePress = jump.pressed ? 0 : state.sincePress + 1;
  const wantsJump = state.sincePress <= p.bufferSteps;
  // Coyote time: a jump is still allowed shortly after walking off a ledge.
  const canJump = !state.jumped && state.airSteps <= p.coyoteSteps;

  if (wantsJump && canJump) {
    if (isCarrying(body)) {
      // Carrying the partner: a lower, fixed hop. Never cut, because the
      // partner is lifted at the full take-off speed and would be flung.
      body.vy = -p.carryJumpVelocity;
      state.cutVelocity = Infinity;
    } else if (state.groundWasPartner) {
      // Off the partner (or within coyote time of leaving them): boosted.
      body.vy = -p.boostJumpVelocity;
      state.cutVelocity = p.boostCutVelocity;
    } else {
      body.vy = -p.jumpVelocity;
      state.cutVelocity = p.cutVelocity;
    }
    state.jumped = true;
    state.rising = true;
    state.justJumped = true;
    state.sincePress = Infinity;
  } else if (state.rising) {
    if (body.vy >= 0) {
      state.rising = false;
    } else if (!jump.held) {
      // Variable height: letting go early caps the upward speed.
      body.vy = Math.max(body.vy, -state.cutVelocity);
      state.rising = false;
    }
  }
  applyFallGravity(body, p);
}

/**
 * Falling is heavier than rising, so jumps feel less floaty.
 * @param {{ vy: number, gravityScale: number }} body
 * @param {JumpParams} p
 */
export function applyFallGravity(body, p) {
  body.gravityScale = body.vy > 0 ? p.fallGravityScale : 1;
}
