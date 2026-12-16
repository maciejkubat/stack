// The title screen's rule (US-6.1): any button on any device starts, and that
// device joins as player 1, so the press that starts isn't wasted. From
// launch to the first level is then two presses: this one, and the second
// player joining in the lobby (the lobby's countdown needs none).
//
// Pure JS (no Phaser) so it can be unit tested in Node. Call update() once per
// frame, right after input.poll().

export class Title {
  /** @param {import('../input/InputManager.js').InputManager} input */
  constructor(input) {
    this.input = input;
    this.started = false;
  }

  update() {
    if (this.started) return;
    const [device] = this.input.joinRequests();
    if (!device) return;
    clearSlots(this.input);
    this.input.assign(0, device);
    this.started = true;
  }
}

/** Empty every player slot, e.g. on the way back to the title. */
export function clearSlots(input) {
  for (let slot = 0; slot < input.slots.count; slot++) input.unassign(slot);
}
