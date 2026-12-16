# Stack: Controller Disconnect (US-3.4)

If a controller unplugs mid-level the game pauses and shows which player needs to reconnect; it resumes when that player gets a controller back. Rules are in `src/input/controllerWatch.js` (pure, unit-tested), the overlay in `src/render/DisconnectView.js`, and freeze/reconnect wiring in `src/scenes/GameScene.js`.

## Detection (T-3.4.1)

`updateControllerWatch(watch, input)` runs after each `InputManager.poll()`:

- For each player slot, if its assigned device reports `connected === false` and isn't already waiting, that slot is marked as waiting (`disconnected` result). Keyboard halves are always connected; unplugged gamepads report disconnected through the Gamepad API (`GamepadDevice.connected`).
- The watcher returns `{ disconnected: [...slots], resumed: [...slots] }` so newly unplugged players are reported once.

## Pause and reconnect display (T-3.4.2)

While `watch.waiting` is non-empty, `GameScene.update` does not advance the fixed-step loop or run gameplay; only input polling and the reconnect watcher run. `DisconnectView` puts a panel above the HUD/pause/complete layers saying, for example, `Player 2 disconnected (Gamepad 2)` and `Player 2 needs to reconnect — reconnect the controller or press a button on another free device`. If both controllers drop, both players are listed and can reconnect independently. Disconnecting while the pause menu is open also switches to the disconnect overlay.

## Resuming (T-3.4.3)

`updateControllerWatch` resumes a waiting slot in either of two ways:

1. **Same controller reconnects:** the device assigned to the slot reports connected again. It is re-assigned and primed (its currently held buttons do not count as presses).
2. **Another free device presses a button:** `input.joinRequests()` lists free devices with a fresh press (an unassigned gamepad or the unused keyboard half). The first waiting player's slot gets that device via `input.assign(slot, device)`, which primes it.

Once no slots are waiting, the next frame resumes simulation exactly where it froze. Frozen windows cannot leak into gameplay: the reconnect/claim press is primed, and normal gameplay input was not being simulated during the pause.

## Tests

`test/disconnect.test.js` covers detecting a mid-level disconnect, staying waiting without duplicate events, same-controller reconnect (including held-button priming), another free gamepad claiming the slot, a free keyboard half claiming it, both players disconnecting/reconnecting independently, and the reconnect message naming the right player/device.
