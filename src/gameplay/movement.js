// Horizontal movement for a player's square (US-1.1).
//
// Each physics step, the square's horizontal velocity moves toward
// `moveX * maxSpeed` at a rate that depends on the situation, so starting,
// stopping and turning each feel snappy without being instant.
//
// Pure JS (no Phaser) and only + - * / and min/max, so it is deterministic.

import { isCarrying } from './stacking.js';

/**
 * @typedef {object} MovementParams all in px/s or px/s^2
 * @property {number} maxSpeed
 * @property {number} [carrySpeedScale] top speed multiplier while carrying the partner (default 1)
 * @property {number} groundAccel speeding up on the ground
 * @property {number} groundDecel slowing down on the ground with no input
 * @property {number} turnAccel on the ground, input against current motion
 * @property {number} airAccel speeding up or turning in the air
 * @property {number} airDecel slowing down in the air with no input
 */

/**
 * Updates `body.vx` for one step. Call before `World.step`, which then moves
 * the body and stops it at walls.
 * @param {{ vx: number, onGround: boolean, rider?: object | null }} body
 * @param {number} moveX player input, -1 (left) to 1 (right)
 * @param {number} dt step length in seconds
 * @param {MovementParams} m
 */
export function applyHorizontalMovement(body, moveX, dt, m) {
  const v = body.vx;
  // Carrying the partner is slower (US-2.2).
  const maxSpeed = isCarrying(body) ? m.maxSpeed * (m.carrySpeedScale ?? 1) : m.maxSpeed;
  const target = moveX * maxSpeed;
  const ground = body.onGround;

  let rate;
  if (moveX === 0) {
    rate = ground ? m.groundDecel : m.airDecel;
  } else if (v !== 0 && v > 0 !== moveX > 0) {
    rate = ground ? m.turnAccel : m.airAccel;
  } else if (Math.abs(v) > Math.abs(target)) {
    // Same direction but faster than the input asks for (stick eased back).
    rate = ground ? m.groundDecel : m.airDecel;
  } else {
    rate = ground ? m.groundAccel : m.airAccel;
  }

  body.vx = approach(v, target, rate * dt);
}

/**
 * @typedef {object} MovementFeel how movement should feel; see MOVEMENT in config.js
 * @property {number} maxSpeed px/s
 * @property {number} timeToMaxSpeed s, standing to full speed on the ground
 * @property {number} stopTime s, full speed to standing on the ground, no input
 * @property {number} turnTime s, cancelling full speed by pushing the other way
 * @property {number} airControl air acceleration as a fraction of ground (0..1]
 * @property {number} airStopTime s, full speed to standing in the air, no input
 * @property {number} carrySpeedScale top speed multiplier while carrying the partner (0..1]
 * @property {number} dismountSpeed px/s sideways when dropping off the partner
 */

/**
 * Derives accelerations from the feel settings.
 * @param {MovementFeel} feel
 * @returns {MovementParams}
 */
export function movementParams(feel) {
  for (const key of ['maxSpeed', 'timeToMaxSpeed', 'stopTime', 'turnTime', 'airStopTime', 'dismountSpeed']) {
    if (!(feel[key] > 0)) throw new RangeError(`MOVEMENT.${key} must be > 0, got ${feel[key]}`);
  }
  for (const key of ['airControl', 'carrySpeedScale']) {
    if (!(feel[key] > 0 && feel[key] <= 1)) {
      throw new RangeError(`MOVEMENT.${key} must be in (0, 1], got ${feel[key]}`);
    }
  }
  const groundAccel = feel.maxSpeed / feel.timeToMaxSpeed;
  return {
    maxSpeed: feel.maxSpeed,
    carrySpeedScale: feel.carrySpeedScale,
    dismountSpeed: feel.dismountSpeed,
    groundAccel,
    groundDecel: feel.maxSpeed / feel.stopTime,
    turnAccel: feel.maxSpeed / feel.turnTime,
    airAccel: groundAccel * feel.airControl,
    airDecel: feel.maxSpeed / feel.airStopTime,
  };
}

/**
 * Measures how movement actually plays at a fixed step: the times are whole
 * steps, so they can be slightly longer than the feel settings.
 * @param {MovementParams} m
 * @param {number} dt step length in seconds
 * @returns {{ fullSpeed: number, stop: number, stopDistance: number, reverse: number }}
 *   seconds, and px for stopDistance
 */
export function measureFeel(m, dt) {
  const stepsUntil = (body, moveX, done, onStep = () => {}) => {
    for (let n = 1; n <= 10000; n++) {
      applyHorizontalMovement(body, moveX, dt, m);
      onStep(body);
      if (done(body)) return n;
    }
    return Infinity;
  };

  const fullSpeed = stepsUntil({ vx: 0, onGround: true }, 1, (b) => b.vx === m.maxSpeed);
  let stopDistance = 0;
  const stop = stepsUntil(
    { vx: m.maxSpeed, onGround: true },
    0,
    (b) => b.vx === 0,
    (b) => (stopDistance += b.vx * dt),
  );
  const reverse = stepsUntil({ vx: -m.maxSpeed, onGround: true }, 1, (b) => b.vx === m.maxSpeed);

  return { fullSpeed: fullSpeed * dt, stop: stop * dt, stopDistance, reverse: reverse * dt };
}

/** Moves `value` toward `target` by at most `step`, without overshooting. */
export function approach(value, target, step) {
  return value < target ? Math.min(value + step, target) : Math.max(value - step, target);
}
