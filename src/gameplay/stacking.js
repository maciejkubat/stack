// Stacking relationships between the two players' squares (US-2.1, US-2.2).
// The physics records who stands on whom each step (World.bodyBelow); these
// helpers name the two roles. With exactly two players, the other square is
// always the partner.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

// Missing fields (plain objects in tests and measurements) count as "no".
// A square dropping off its partner (passing through them, US-2.3) is
// already off: from the step the dismount starts, neither role applies, so
// the partner below isn't slowed or given a carrying hop by it.

/** True if the square is standing on its partner (the top of a stack). */
export function isOnPartner(body) {
  return Boolean(body.groundBody) && !body.groundBody.isPlatform && body.passThrough !== body.groundBody;
}

/** True if the partner is standing on this square (the bottom of a stack). */
export function isCarrying(body) {
  return !body.isPlatform && Boolean(body.rider) && !body.rider.isPlatform && body.rider.passThrough !== body;
}
