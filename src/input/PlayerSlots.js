// Device-to-player assignment table. Slot 0 is player 1, slot 1 is player 2.
// A device can be assigned to at most one slot.

export class PlayerSlots {
  constructor(count = 2) {
    this.devices = new Array(count).fill(null);
  }

  get count() {
    return this.devices.length;
  }

  /** Put a device in a slot, removing it from any other slot first. */
  assign(slot, device) {
    this.checkSlot(slot);
    const previous = this.slotOf(device.id);
    if (previous !== -1) this.devices[previous] = null;
    this.devices[slot] = device;
  }

  unassign(slot) {
    this.checkSlot(slot);
    this.devices[slot] = null;
  }

  deviceFor(slot) {
    this.checkSlot(slot);
    return this.devices[slot];
  }

  /** Slot index holding the device, or -1. */
  slotOf(deviceId) {
    return this.devices.findIndex((d) => d !== null && d.id === deviceId);
  }

  isAssigned(deviceId) {
    return this.slotOf(deviceId) !== -1;
  }

  /** First empty slot, or -1. */
  freeSlot() {
    return this.devices.indexOf(null);
  }

  checkSlot(slot) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= this.devices.length) {
      throw new RangeError(`PlayerSlots: no slot ${slot}`);
    }
  }
}
