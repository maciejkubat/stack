// Controller disconnect handling (US-3.4). Watches the devices assigned to
// the players: if an assigned controller disconnects, its slot waits for the
// same controller to reconnect or for a free device (gamepad or unused
// keyboard half) to press a button. Reassigning primes the device so the
// press used to reconnect doesn't leak into gameplay.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

export function createControllerWatch(playerCount = 2) {
  return {
    // Slot indexes whose assigned device is disconnected, sorted.
    waiting: [],
    playerCount,
  };
}

/**
 * Call after InputManager.poll(). Detects newly disconnected assigned
 * devices, resolves reconnected devices (same slot device), and lets a free
 * device that just pressed a button take over a waiting player's slot.
 * @param {ReturnType<typeof createControllerWatch>} watch
 * @param {import('./InputManager.js').InputManager} input
 * @returns {{ disconnected: number[], resumed: number[] }}
 */
export function updateControllerWatch(watch, input) {
  const disconnected = [];
  const resumed = [];
  const count = input.slots.count;

  // Newly unplugged devices still assigned to a slot.
  for (let slot = 0; slot < count; slot++) {
    const device = input.slots.deviceFor(slot);
    if (device && !device.connected && !watch.waiting.includes(slot)) {
      watch.waiting.push(slot);
      watch.waiting.sort((a, b) => a - b);
      disconnected.push(slot);
    }
  }

  // The same controller reconnected: take it back (and prime held buttons).
  for (let i = watch.waiting.length - 1; i >= 0; i--) {
    const slot = watch.waiting[i];
    const device = input.slots.deviceFor(slot);
    if (device && device.connected) {
      input.assign(slot, device);
      watch.waiting.splice(i, 1);
      resumed.push(slot);
    }
  }

  // A free device pressed a button: give it to the first waiting player.
  for (const device of input.joinRequests()) {
    if (watch.waiting.length === 0) break;
    if (input.slots.isAssigned(device.id)) continue;
    const slot = watch.waiting.shift();
    input.assign(slot, device);
    resumed.push(slot);
  }

  return { disconnected, resumed };
}

/** True while any player needs to reconnect (game is paused). */
export function isWaitingToReconnect(watch) {
  return watch.waiting.length > 0;
}

/** Title and detail text for the reconnect overlay. */
export function reconnectMessage(waiting, deviceLabels = []) {
  if (waiting.length === 0) return null;
  const players = waiting.map((slot) => `Player ${slot + 1}`);
  const who = waiting.length === 1 ? players[0] : `${players.slice(0, -1).join(', ')} and ${players.at(-1)}`;
  const devices = waiting.map((slot) => deviceLabels[slot]).filter(Boolean);
  const deviceText = devices.length ? ` (${devices.join(', ')})` : '';
  const verb = waiting.length === 1 ? 'needs' : 'need';
  return {
    title: `${who} disconnected${deviceText}`,
    detail: `${who} ${verb} to reconnect — reconnect the controller or press a button on another free device`,
  };
}
