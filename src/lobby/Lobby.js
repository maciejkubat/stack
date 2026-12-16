// Lobby rules (US-3.1): two player slots; any button on a free device joins
// the first free slot, a player's restart button leaves, and once both slots
// are filled and nobody is holding a button, the game starts after a short
// countdown (cancelled if anyone leaves, held while anyone holds a button).
// With nobody in, the restart button goes back to the title (US-6.1): it backs
// out one step at a time, leave and then back.
//
// Pure JS (no Phaser) so it can be unit tested in Node. Call update() once per
// frame, right after input.poll().

import { LOBBY } from '../config.js';

export class Lobby {
  /**
   * @param {import('../input/InputManager.js').InputManager} input
   * @param {{ startDelay: number }} [settings]
   */
  constructor(input, settings = LOBBY) {
    this.input = input;
    this.settings = settings;
    // Seconds left before the game starts; null when not counting down.
    this.countdown = null;
    this.started = false;
    // Set when a player asks to go back to the title.
    this.back = false;
  }

  /** @param {number} dt seconds since the last update */
  update(dt) {
    if (this.started || this.back) return;
    const { input } = this;

    const left = new Set();
    for (let slot = 0; slot < input.slots.count; slot++) {
      const device = input.slots.deviceFor(slot);
      if (!device) continue;
      // A controller unplugged in the lobby frees its slot; so does the
      // player pressing their restart button.
      if (!device.connected || input.players[slot].restart.pressed) {
        input.unassign(slot);
        left.add(device.id);
      }
    }

    // The press used to leave would otherwise also count as a join request
    // for the now-free device and put it straight back in.
    for (const device of input.joinRequests()) {
      if (left.has(device.id)) continue;
      if (this.empty && device.sample().restart) {
        this.back = true;
        return;
      }
      const slot = input.slots.freeSlot();
      if (slot === -1) break;
      input.assign(slot, device);
    }

    if (!this.full) {
      this.countdown = null;
    } else if (this.countdown === null || this.anyoneHolding) {
      // Waits while anyone holds a button: players can try their keys in the
      // lobby's key test for as long as they like, and nobody is holding
      // anything when the game starts.
      this.countdown = this.settings.startDelay;
    } else {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.countdown = 0;
        this.started = true;
      }
    }
  }

  /** The device in each slot, or null. */
  get devices() {
    return this.input.slots.devices;
  }

  get empty() {
    return this.input.slots.devices.every((d) => d === null);
  }

  get full() {
    return this.input.slots.freeSlot() === -1;
  }

  /** True if any joined player is holding a button or a direction. */
  get anyoneHolding() {
    return this.input.players.some(
      (p, slot) =>
        this.input.slots.deviceFor(slot) !== null &&
        (p.moveX !== 0 || p.jump.held || p.down.held || p.restart.held || p.pause.held),
    );
  }
}
