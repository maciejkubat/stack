// Player actions, independent of the device that produces them.
//
// A device produces a raw sample each physics step:
//   { moveX: -1..1, jump, down, restart, pause }  (booleans for buttons)
// ActionState turns consecutive samples into held / pressed / released, so
// gameplay code never looks at keys or gamepad buttons directly.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

export const BUTTON_ACTIONS = Object.freeze(['jump', 'down', 'restart', 'pause']);

/** A sample with nothing pressed. */
export function neutralSample() {
  return { moveX: 0, jump: false, down: false, restart: false, pause: false };
}

export class ActionState {
  constructor() {
    this.reset();
  }

  reset() {
    /** Horizontal movement, -1 (left) to 1 (right). */
    this.moveX = 0;
    for (const name of BUTTON_ACTIONS) {
      // held: down this step. pressed/released: changed this step.
      this[name] = { held: false, pressed: false, released: false };
    }
  }

  /**
   * Take on the device's current state without any pressed or released
   * edges, e.g. when a device joins: a button already held (like the one
   * pressed to join) only counts once it is released and pressed again.
   */
  prime(sample) {
    this.update(sample);
    for (const name of BUTTON_ACTIONS) {
      this[name].pressed = false;
      this[name].released = false;
    }
  }

  /** Advance one step with a new raw sample from the player's device. */
  update(sample) {
    this.moveX = Math.max(-1, Math.min(1, sample.moveX || 0));
    for (const name of BUTTON_ACTIONS) {
      const button = this[name];
      const was = button.held;
      button.held = Boolean(sample[name]);
      button.pressed = button.held && !was;
      button.released = !button.held && was;
    }
  }
}
