// Checks jumping with the real JUMP config, in a real World, against the
// targets in docs/movement.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JUMP } from '../src/config.js';
import { simulate, apex, TS } from './jumpSim.js';

// Open room, floor top at row 9 (y 288); a body standing on it has y 256.
const ROOM = ['#..........#', ...Array(8).fill('#..........#'), '############'];
const GROUND_Y = 8 * TS;
const START = { x: 2 * TS, y: GROUND_Y };

// A wall `tiles` high in column 6, with the floor at row 9.
function wallRoom(tiles) {
  return ROOM.map((row, r) => (r < 9 && r >= 9 - tiles ? row.slice(0, 6) + '#' + row.slice(7) : row));
}

const holdJumpFrom = (first) => (i) => ({ jump: i >= first });

test(`a full jump reaches the configured height (${JUMP.height} px) in the game's fixed steps`, () => {
  const { history } = simulate(ROOM, START, holdJumpFrom(0), 90);
  const rise = apex(history, GROUND_Y);
  assert.ok(Math.abs(rise - JUMP.height) < 0.5, `rose ${rise.toFixed(2)} px`);
});

test('a jump lands back on the ground', () => {
  const { history } = simulate(ROOM, START, holdJumpFrom(0), 120);
  assert.equal(history[0].onGround, false);
  const last = history.at(-1);
  assert.equal(last.onGround, true);
  assert.equal(last.y, GROUND_Y);
});

test('jumping without the button held only happens once per press', () => {
  // Hold jump for 2 seconds: one jump, then stays on the ground after landing.
  const { history } = simulate(ROOM, START, holdJumpFrom(0), 120);
  const takeOffs = history.filter((h, i) => i > 0 && !h.onGround && history[i - 1].onGround);
  assert.equal(takeOffs.length, 0, 'no second take-off while holding');
  assert.equal(history.at(-1).onGround, true);
});

test('pressing jump in the air does nothing', () => {
  // Start in the air, press repeatedly while falling.
  const { history } = simulate(ROOM, { x: 2 * TS, y: 2 * TS }, (i) => ({ jump: i % 2 === 0 }), 20);
  for (let i = 1; i < history.length; i++) {
    if (!history[i - 1].onGround) assert.ok(history[i].vy >= 0, `step ${i} jumped in the air`);
  }
});

test('a jump clears a 2-tile wall', () => {
  const { history } = simulate(wallRoom(2), START, (i) => ({ moveX: 1, jump: i >= 4 }), 120);
  assert.ok(history.at(-1).x > 7 * TS, `stuck at x ${history.at(-1).x}`);
});

test('a jump does not clear a 3-tile wall (that needs stacking)', () => {
  const { history } = simulate(wallRoom(3), START, (i) => ({ moveX: 1, jump: i >= 4 }), 120);
  assert.ok(history.at(-1).x + 32 <= 6 * TS, `got over to x ${history.at(-1).x}`);
});

test('jumping into a low ceiling stops at the ceiling and comes back down', () => {
  // Ceiling 2 tiles above the floor: room for the square and 1 tile of jump.
  const low = ROOM.map((row, r) => (r === 6 ? '############' : row));
  const { history } = simulate(low, START, holdJumpFrom(0), 90);
  const top = Math.min(...history.map((h) => h.y));
  assert.equal(top, 7 * TS, 'stops flush under the ceiling');
  assert.equal(history.at(-1).y, GROUND_Y);
});

test('a full jump takes between 0.5 and 0.9 seconds, ground to ground', () => {
  const { history } = simulate(ROOM, START, holdJumpFrom(0), 120);
  const airSteps = history.findIndex((h, i) => i > 0 && h.onGround);
  const seconds = airSteps / 60;
  assert.ok(seconds >= 0.5 && seconds <= 0.9, `${seconds.toFixed(3)} s`);
});

// Variable jump height (T-1.2.3).

const holdJumpFor = (steps) => (i) => ({ jump: i < steps });

test(`a tap (jump held for one step) rises the configured minimum height (${JUMP.minHeight} px)`, () => {
  const { history } = simulate(ROOM, START, holdJumpFor(1), 90);
  const rise = apex(history, GROUND_Y);
  assert.ok(Math.abs(rise - JUMP.minHeight) < 0.5, `rose ${rise.toFixed(2)} px`);
});

test('holding longer jumps higher, up to the full height', () => {
  const rises = [1, 3, 6, 9, 12, 30].map((steps) => apex(simulate(ROOM, START, holdJumpFor(steps), 90).history, GROUND_Y));
  for (let i = 1; i < rises.length; i++) {
    assert.ok(rises[i] >= rises[i - 1], `holding longer went lower: ${rises.map((r) => r.toFixed(1))}`);
  }
  assert.ok(rises[0] < rises.at(-1) - 30, 'tap and full jump differ clearly');
  assert.ok(Math.abs(rises.at(-1) - JUMP.height) < 0.5);
});

test('letting go after the top of the jump changes nothing', () => {
  const full = simulate(ROOM, START, holdJumpFor(200), 90).history;
  const lateRelease = simulate(ROOM, START, holdJumpFor(25), 90).history; // apex is ~19 steps
  assert.deepEqual(lateRelease, full);
});

test('a tap clears a 1-tile step', () => {
  // Walk right and tap jump once, close to the step (column 6, x 192).
  let tapped = false;
  const script = (i, body) => {
    const tap = !tapped && body.x + 32 >= 6 * TS - 12;
    if (tap) tapped = true;
    return { moveX: 1, jump: tap };
  };
  const { history } = simulate(wallRoom(1), START, script, 120);
  assert.ok(tapped);
  assert.ok(history.at(-1).x > 7 * TS, `stuck at x ${history.at(-1).x}`);
});

// Coyote time (T-1.2.4).

// A 2-tile ledge on the left (top at row 7, y 224), floor at row 9 (y 288).
const LEDGE = ROOM.map((row, r) => (r >= 7 && r < 9 ? '#####' + row.slice(5) : row));
const ON_LEDGE = { x: 2 * TS, y: 6 * TS };

/** Walks right off the ledge and presses jump once, `k` steps after leaving the ground. */
function walkOffAndJumpAfter(k, feel = JUMP) {
  let air = 0;
  let pressed = false;
  const script = (i, body) => {
    air = body.onGround ? 0 : air + 1;
    const press = !pressed && air === k;
    if (press) pressed = true;
    return { moveX: 1, jump: press };
  };
  const { history } = simulate(LEDGE, ON_LEDGE, script, 90, feel);
  // Only look at the fall from the ledge: once it lands on the floor, a
  // buffered press may (correctly) jump from there.
  const left = history.findIndex((h) => !h.onGround);
  const landed = history.findIndex((h, i) => i > left && h.onGround);
  const jumped = history.slice(left, landed).some((h) => h.vy < -200);
  return { pressed, jumped };
}

const coyoteSteps = Math.round(JUMP.coyoteTime * 60);

test(`coyote time: can still jump up to ${coyoteSteps} steps (${JUMP.coyoteTime} s) after walking off a ledge`, () => {
  for (let k = 1; k <= coyoteSteps; k++) {
    const r = walkOffAndJumpAfter(k);
    assert.ok(r.pressed, `never ${k} steps in the air`);
    assert.ok(r.jumped, `no jump ${k} steps after leaving the ledge`);
  }
});

test('coyote time: no jump once the window has passed', () => {
  for (const k of [coyoteSteps + 1, coyoteSteps + 5]) {
    const r = walkOffAndJumpAfter(k);
    assert.ok(r.pressed);
    assert.equal(r.jumped, false, `jumped ${k} steps after leaving the ledge`);
  }
});

test('coyote time: does not give a second jump after a normal jump', () => {
  // Jump from the ground, then press again 2 steps later (inside the window).
  const { history } = simulate(ROOM, START, (i) => ({ jump: i === 0 || i === 2 }), 90);
  // A mid-air jump would show as a sudden upward kick while airborne.
  const takeOffSpeeds = history.filter((h, i) => i > 0 && !h.onGround && h.vy < history[i - 1].vy - 100);
  assert.equal(takeOffSpeeds.length, 0, 'velocity jumped upward mid-air');
  assert.ok(Math.abs(apex(history, GROUND_Y) - JUMP.minHeight) < 20, 'one short jump only');
});

test('coyote time of 0 turns it off', () => {
  assert.equal(walkOffAndJumpAfter(1, { ...JUMP, coyoteTime: 0 }).jumped, false);
});

// Input buffering (T-1.2.5).

const HIGH = { x: 2 * TS, y: 2 * TS }; // in the air above the floor
const bufferSteps = Math.round(JUMP.bufferTime * 60);

// Without input, the square lands (onGround after the world step) at this
// history index; the next update is the first one that can jump.
const landedAt = simulate(ROOM, HIGH, () => ({}), 90).history.findIndex((h) => h.onGround);

/** Presses jump `k` steps before the first update on the ground; holds until `holdUntil`. */
function pressBeforeLanding(k, { hold = false } = {}) {
  const pressAt = landedAt + 1 - k;
  const { history } = simulate(ROOM, HIGH, (i) => ({ jump: hold ? i >= pressAt : i === pressAt }), 120);
  const after = history.slice(landedAt + 1);
  return {
    jumped: after.some((h) => h.vy < -200),
    jumpedOnLanding: history[landedAt + 1].vy < -200,
    rise: GROUND_Y - Math.min(...after.map((h) => h.y)),
  };
}

test(`buffering: a jump pressed up to ${bufferSteps} steps (${JUMP.bufferTime} s) before landing happens on landing`, () => {
  assert.ok(landedAt > bufferSteps, 'falls long enough to test the window');
  for (let k = 1; k <= bufferSteps; k++) {
    const r = pressBeforeLanding(k);
    assert.ok(r.jumpedOnLanding, `pressed ${k} steps early: no jump on landing`);
  }
});

test('buffering: a press made earlier than the window is ignored', () => {
  for (const k of [bufferSteps + 1, bufferSteps + 6]) {
    assert.equal(pressBeforeLanding(k).jumped, false, `pressed ${k} steps early still jumped`);
  }
});

test('buffering: holding jump through the landing gives a full jump, a tap gives a short hop', () => {
  const held = pressBeforeLanding(4, { hold: true });
  const tapped = pressBeforeLanding(4);
  assert.ok(Math.abs(held.rise - JUMP.height) < 0.5, `held rose ${held.rise.toFixed(1)}`);
  assert.ok(Math.abs(tapped.rise - JUMP.minHeight) < 8, `tapped rose ${tapped.rise.toFixed(1)}`);
});

test('buffering: holding jump on the ground does not keep jumping', () => {
  const { history } = simulate(ROOM, HIGH, () => ({ jump: true }), 200);
  // Held from mid-air: the press is long expired when it lands, so no jump.
  assert.ok(history.slice(landedAt + 1).every((h) => h.onGround));
});

test('buffering and coyote time together still allow only one jump', () => {
  // Press repeatedly in the air after a jump: lands, buffered jump, never a mid-air jump.
  const { history } = simulate(ROOM, START, (i) => ({ jump: i % 3 === 0 }), 120);
  const midAirKicks = history.filter((h, i) => i > 0 && !h.onGround && !history[i - 1].onGround && h.vy < history[i - 1].vy - 100);
  assert.equal(midAirKicks.length, 0);
});
