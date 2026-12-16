# Stack: Input, Lobby and Keyboard Test

Devices and controls for US-7.2 (input), the lobby for US-3.1 (join the game), and the shared keyboard for US-3.2. The code is in `src/input/`, `src/lobby/Lobby.js` and `src/scenes/LobbyScene.js`.

## Controls

| Action | Left keyboard half | Right keyboard half | Gamepad |
|---|---|---|---|
| Move | A / D | ← / → | Left stick or d-pad |
| Jump | W | ↑ | A (Cross) |
| Down (drop off with jump) | S | ↓ | D-pad down or stick down |
| Restart: hold 0.5 s (in the lobby: press to leave) | R | Backspace | Back / Select |
| Pause | Esc | Enter | Start |

Keys are bound by physical position (`KeyboardEvent.code`), so the halves stay in the same place on AZERTY and other layouts. The two halves share no keys. The names shown in the game come from `buttonNames` in `src/input/bindings.js`.

## Lobby

The game opens in the lobby. Its rules (`src/lobby/Lobby.js`):

- **Join:** any button on a free device (a gamepad, or either half of the keyboard) joins the first free slot. Slot 1 is player 1 (yellow in the default palette, circle marker) and slot 2 is player 2 (blue, triangle marker). Players are told apart by the marker as well as the color.
- **Leave:** a player's restart button (R, Backspace, or Back) leaves their slot. The press used to leave can't also rejoin; a new press rejoins. Unplugging a controller frees its slot.
- **Start:** when both slots are filled *and nobody is holding a button*, the game starts after a 1.5 s countdown (`LOBBY.startDelay` in `src/config.js`). Leaving cancels it. Holding any button holds the countdown at the start, so players can use the key test for as long as they like, and nobody is holding anything when the game starts.
- **No leaked presses:** a button already held when a device joins only counts once it is released and pressed again (`ActionState.prime`). The lobby and the game share one input manager (`src/services.js`), so a button held across the start can't fire a jump either.
- **Key test:** each filled slot shows which of that player's buttons are held right now (`held: D W S`). Use it to check a keyboard for ghosting (below).

`?play` in the URL skips the lobby with both players on the keyboard, for development and automated browser checks.

### Checks

`test/lobby.test.js`, `test/inputManager.test.js`, `test/markers.test.js` and `test/simultaneousKeys.test.js` cover joining (gamepad, either keyboard half with any of its keys, mixed, full lobby, holding a button), leaving (each device's button, no instant rejoin, joining with the leave key), unplugging, the countdown (starts only when full, cancelled by leaving, held while a button is held, starts over after a press), markers (two shapes, readable in every palette), and many simultaneous keys.

Browser checks in the running game, with real key presses unless noted:

- W joined player 1 on the left half. A simulated gamepad's A joined player 2. ↑ alone joined player 1's slot (the first free one).
- With both in, Backspace removed player 2 and cancelled the countdown. Player 2 rejoined.
- Both players holding keys for 2.5 s kept the lobby waiting. After both let go, the game started between 1.0 and 1.9 s later.
- A button held from before the game started never made either square jump (watched from the game's first step). In the game, both players' controls worked.

## Keyboard ghosting (two players on one keyboard)

Many keyboards can't report some combinations of keys held at the same time: a key is silently dropped (ghosting or blocking). This depends on the physical keyboard, so it can only be checked by hand.

The software side is tested: with every bound key of both halves held at once, each player sees all of theirs, and one player releasing never affects the other's keys. In the browser, all 12 bound keys registered together, as did six-key combinations. These checks use software key events, which bypass the physical keyboard.

### Hands-on check

On each keyboard the game should work with (at least one laptop keyboard and one desktop keyboard):

1. Open the game, join both players on the keyboard (W and ↑), and keep holding keys so the countdown waits.
2. Hold each combination below and check that every key appears in the slots' `held:` lines.

| Combination | What it is | Left slot should show | Right slot should show |
|---|---|---|---|
| D W + → ↑ | Both players running right and jumping | D W | → ↑ |
| A W + ← ↑ | Both players running left and jumping | A W | ← ↑ |
| D S W + ← ↓ ↑ | Both players dropping off while moving | D W S | ← ↑ ↓ |
| A D W + ← → ↑ | Turning while jumping (both) | A D W | ← → ↑ |

3. Note any combination where a key is missing, with the keyboard model. If a combination fails, the options are to change one half's layout (for example to IJKL) or to recommend a gamepad for one player.

## History

- Before the lobby, both players started on the keyboard and a gamepad took over a slot by pressing any button. The press used to join also counted as that player's first press, a jump. The lobby replaced that rule and fixed the leak.
- While building the lobby, the press used to leave would also have rejoined the same device in the same update, so leaving was impossible. A test reproduced it before the fix.
- The first lobby started 1.5 s after both players joined, which left no time to use the key test together. The countdown now waits while anyone holds a button.
