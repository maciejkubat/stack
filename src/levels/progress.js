// Winning a level (US-4.1) and the order levels are played in.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

/**
 * Every level in play order, by file name (levels/<name>.json): the test
 * levels, the hazards playground, then the sandbox and Big camera level.
 * All files in levels/ must appear here (checked by test/progress.test.js).
 */
export const LEVEL_ORDER = Object.freeze(['pits', 'ceiling', 'wall', 'gap', 'hazards', 'sandbox', 'big']);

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
