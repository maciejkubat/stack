// Hold a button to act (US-4.4, US-6.1): either player holds their restart
// button for RESTART.holdTime to reset the level, or their pause button for
// QUIT.holdTime to quit to the title. Letting go early cancels it, and after
// it fires the button must be let go before it counts again, so holding on
// doesn't fire over and over.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

/** Per-player hold state. */
export function createHold() {
  return {
    time: 0, // s held so far
    waitRelease: false, // held through a restart: ignored until let go
  };
}

/**
 * Advance every player's hold by one step.
 * @param {ReturnType<typeof createHold>[]} holds one per player
 * @param {{ held: boolean }[]} buttons each player's button
 * @param {number} dt
 * @param {number} holdTime s
 * @returns {boolean} true on the step it fires
 */
export function updateHolds(holds, buttons, dt, holdTime) {
  let fire = false;
  holds.forEach((hold, i) => {
    if (!buttons[i].held) {
      hold.time = 0;
      hold.waitRelease = false;
      return;
    }
    if (hold.waitRelease) return;
    hold.time += dt;
    // Summed steps fall a hair short of round numbers (30 × 1/60 < 0.5).
    if (hold.time >= holdTime - 1e-9) fire = true;
  });
  // It fires once for everyone: a partner holding too starts again from zero.
  if (fire) {
    holds.forEach((hold, i) => {
      hold.time = 0;
      hold.waitRelease = buttons[i].held;
    });
  }
  return fire;
}

/** How far along a hold is, 0..1, for drawing. */
export function holdProgress(hold, holdTime) {
  return Math.min(1, hold.time / holdTime);
}
