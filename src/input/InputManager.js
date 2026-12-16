import { ActionState, neutralSample } from './actions.js';
import { KEYBOARD_LAYOUTS } from './bindings.js';
import { GamepadDevice, connectedGamepadIndices } from './GamepadDevice.js';
import { KeyboardDevice } from './KeyboardDevice.js';
import { PlayerSlots } from './PlayerSlots.js';

// Owns all input devices and the player slots, and turns device input into
// one ActionState per player. One instance is shared by every scene (created
// in main.js), so the lobby's slot assignment carries into the game. Call
// poll() once per update (once per physics step in the game); gameplay then
// reads `players[0]` and `players[1]`.

export class InputManager {
  /**
   * @param {object} options
   * @param {import('./KeyboardDevice.js').KeyboardState} options.keyboard
   * @param {() => ArrayLike<Gamepad | null>} options.getGamepads
   * @param {number} [options.playerCount]
   */
  constructor({ keyboard, getGamepads, playerCount = 2 }) {
    this.keyboard = keyboard;
    this.getGamepads = getGamepads;
    this.keyboardHalves = [
      new KeyboardDevice('keyboard:left', KEYBOARD_LAYOUTS.left, keyboard),
      new KeyboardDevice('keyboard:right', KEYBOARD_LAYOUTS.right, keyboard),
    ];
    this.gamepads = new Map(); // browser index -> GamepadDevice
    this.slots = new PlayerSlots(playerCount);
    this.players = Array.from({ length: playerCount }, () => new ActionState());
    // Whether each device (by id) had any button down at the last poll, and
    // the devices that went from no button to some button at the last poll.
    this.anyHeld = new Map();
    this.justPressed = [];
  }

  /** Key codes used by the keyboard halves (their browser default is suppressed). */
  keyboardCodes() {
    return this.keyboardHalves.flatMap((d) => d.codes());
  }

  /** Every known device that is currently connected. */
  connectedDevices() {
    return [...this.keyboardHalves, ...this.gamepads.values()].filter((d) => d.connected);
  }

  /** Puts a device in a slot, primed so buttons it already holds don't count as pressed. */
  assign(slot, device) {
    this.slots.assign(slot, device);
    this.players[slot].prime(device.connected ? device.sample() : neutralSample());
  }

  unassign(slot) {
    this.slots.unassign(slot);
    this.players[slot].reset();
  }

  /** Both players on the shared keyboard: for skipping the lobby (?play) and tests. */
  assignKeyboardDefaults() {
    this.keyboardHalves.forEach((device, i) => {
      if (i < this.slots.count) this.assign(i, device);
    });
  }

  /**
   * Fill any empty player slots with keyboard halves that are not already
   * assigned (e.g. launching a level straight from level select). Keeps any
   * already assigned gamepads/keyboards in place.
   */
  fillFreeSlotsWithKeyboard() {
    const used = new Set(this.slots.devices.filter(Boolean));
    for (const device of this.keyboardHalves) {
      const slot = this.slots.freeSlot();
      if (slot === -1) break;
      if (!used.has(device)) {
        this.assign(slot, device);
        used.add(device);
      }
    }
  }

  poll() {
    this.keyboard.beginStep();
    this.discoverGamepads();

    this.justPressed = [];
    for (const device of this.connectedDevices()) {
      const held = device.anyButtonPressed();
      if (held && !this.anyHeld.get(device.id)) this.justPressed.push(device);
      this.anyHeld.set(device.id, held);
    }

    this.players.forEach((state, slot) => {
      const device = this.slots.deviceFor(slot);
      state.update(device && device.connected ? device.sample() : neutralSample());
    });
  }

  /** Free devices that pressed a button at the last poll: candidates to join. */
  joinRequests() {
    return this.justPressed.filter((d) => !this.slots.isAssigned(d.id));
  }

  discoverGamepads() {
    for (const index of connectedGamepadIndices(this.getGamepads)) {
      if (!this.gamepads.has(index)) {
        this.gamepads.set(index, new GamepadDevice(index, this.getGamepads));
      }
    }
  }
}
