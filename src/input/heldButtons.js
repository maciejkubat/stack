// Which of a device's buttons are held right now, by their display names:
// for the lobby's live key test (T-3.2.3), so players can check that their
// keyboard registers every key they need at the same time.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

export const TEST_ACTIONS = Object.freeze(['left', 'right', 'jump', 'down', 'restart', 'pause']);

/**
 * @param {object} device a KeyboardDevice or GamepadDevice
 * @returns {string[]} display names of the held buttons, in TEST_ACTIONS order
 */
export function heldButtonNames(device) {
  let held;
  if (typeof device.isHeld === 'function') {
    // Keyboard half: each key separately, so left and right held together both show.
    held = (action) => device.isHeld(action);
  } else {
    const s = device.sample();
    held = (action) =>
      action === 'left' ? s.moveX < 0 : action === 'right' ? s.moveX > 0 : Boolean(s[action]);
  }
  return TEST_ACTIONS.filter(held).map((action) => device.buttonNames[action]);
}
