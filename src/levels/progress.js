// Winning a level (US-4.1) and the order levels are played in.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

/**
 * The 15 levels in play order, by file name (levels/<name>.json).
 * Tutorial (1-5): move, stack, carry, dismount, swap.
 * Hazards and doors (6-10).
 * Wobble and combined challenges (11-15).
 * Every file in levels/ must appear here (checked by test/progress.test.js).
 */
export const LEVEL_ORDER = Object.freeze([
  '01-move',
  '02-stack',
  '03-carry',
  '04-dismount',
  '05-swap',
  '06-spikes',
  '07-platform',
  '08-doors',
  '09-gauntlet',
  '10-split',
  '11-wobble',
  '12-ferry',
  '13-switchback',
  '14-tower',
  '15-finale',
]);

/** The level after `name` in LEVEL_ORDER, or null after the last (or for one not in it). */
export function nextLevel(name) {
  const i = LEVEL_ORDER.indexOf(name);
  return i === -1 || i === LEVEL_ORDER.length - 1 ? null : LEVEL_ORDER[i + 1];
}

/**
 * A square is in the exit when its center is inside the exit zone and it is
 * standing (on the floor or on its partner), so jumping through the zone
 * doesn't count.
 */
export function isInExit(level, body) {
  const { x, y, w, h } = level.exit.bounds;
  const cx = body.x + body.w / 2;
  const cy = body.y + body.h / 2;
  return body.onGround && cx >= x && cx <= x + w && cy >= y && cy <= y + h;
}

/** How many of the squares are in the exit. */
export function countInExit(level, bodies) {
  return bodies.filter((b) => isInExit(level, b)).length;
}

/** The level is won when every square is in the exit. */
export function isLevelComplete(level, bodies) {
  return bodies.length > 0 && countInExit(level, bodies) === bodies.length;
}
