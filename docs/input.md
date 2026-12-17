# Stack: Input, Title, Lobby and Keyboard Test

Devices and controls for US-7.2 (input), the title and scene flow for US-6.1, the lobby for US-3.1 (join the game), and the shared keyboard for US-3.2. The code is in `src/input/`, `src/lobby/` and `src/scenes/`.

## Controls

| Action | Left keyboard half | Right keyboard half | Gamepad |
|---|---|---|---|
| Move | A / D | ← / → | Left stick or d-pad |
| Jump | W | ↑ | A (Cross) |
| Down (drop off with jump) | S | ↓ | D-pad down or stick down |
| Restart: hold 0.5 s (in the lobby: press to leave, or with nobody in, to go back to the title) | R | Backspace | Back / Select |
| Pause: open the pause menu (Resume / Restart / Quit) | Esc | Enter | Start |
| Mute/unmute music (or click the music label) | M | M | — |

Keys are bound by physical position (`KeyboardEvent.code`), so the halves stay in the same place on AZERTY and other layouts. The two halves share no keys. The names shown in the game come from `buttonNames` in `src/input/bindings.js`.

## From launch to the first level (US-6.1)

```
title ──any button──▶ lobby ──both in, 1.5 s countdown──▶ levels ──last level done──▶ title
  ▲                     │                                    │
  └──R / Bksp / Back────┘ (with nobody in)                   └──pause menu: Quit──▶ title
```

- **Title** (`src/scenes/TitleScene.js`, rule in `src/lobby/Title.js`): the name, the two squares stacked, and one prompt, "press any button to start". Any button on any device starts, and **joins that device as player 1**, so the press isn't wasted. C changes the palette here too. L (or clicking `level select`) opens the level grid (US-4.6), which can also be opened from the lobby with L; its back action returns there.
- **Two presses to play:** player 1's press on the title, player 2's press to join in the lobby, and the countdown starts the first level with no further presses. The story allows three.
- **Back from the lobby:** the restart button backs out one step at a time. With someone in, it makes them leave. With nobody in, it goes back to the title. With one player in, a second device's restart button joins as usual.
- **Back from a level:** press pause (Esc, Enter or Start) to open the pause menu, then choose **Quit** (US-6.2, `docs/pause.md`). After the last level, the game also goes back to the title. Going back to the title always empties both player slots, so the next pair starts fresh.
- **No leaked presses:** a button held when arriving at the title doesn't start the game until it is let go and pressed again.
- **Controller disconnect (US-3.4):** unplugging a gamepad mid-level pauses the game and shows which player needs to reconnect; reconnecting that gamepad or pressing a button on another free device resumes (see docs/disconnect.md).

## Lobby

The lobby's rules (`src/lobby/Lobby.js`):

- **Join:** any button on a free device (a gamepad, or either half of the keyboard) joins the first free slot. Slot 1 is player 1 (yellow in the default palette, circle marker) and slot 2 is player 2 (blue, triangle marker). Players are told apart by the marker as well as the color.
- **Leave:** a player's restart button (R, Backspace, or Back) leaves their slot. The press used to leave can't also rejoin; a new press rejoins. Unplugging a controller frees its slot.
- **Start:** when both slots are filled *and nobody is holding a button*, the game starts after a 1.5 s countdown (`LOBBY.startDelay` in `src/config.js`). Leaving cancels it. Holding any button holds the countdown at the start, so players can use the key test for as long as they like, and nobody is holding anything when the game starts.
- **No leaked presses:** a button already held when a device joins only counts once it is released and pressed again (`ActionState.prime`). The lobby and the game share one input manager (`src/services.js`), so a button held across the start can't fire a jump either.
- **Sizes (US-2.5):** the line under the slots shows the size choice: `same size`, `P1 big, P2 small` or `P1 small, P2 big`. A joined player's left or right (A / D, ← / →, stick or d-pad) cycles it, once per press. The squares in the slots are drawn at their sizes, the headers read `P1 · big` and `P2 · small`, and the choice is remembered between sessions (`SizeStore`, local storage `stack.sizes`). It holds for every level, and in a level each player's label shows `(big)` or `(small)`. `?sizes=equal`, `p1-big` or `p2-big` in the URL picks it for development. See docs/movement.md.
- **Key test:** each filled slot shows which of that player's buttons are held right now (`held: D W S`). Use it to check a keyboard for ghosting (below).

`?play` in the URL skips the title and lobby with both players on the keyboard, for development and automated browser checks. It skips them only once: quitting or finishing the run shows the title.

### Checks

`test/title.test.js` covers the title: any button on any device starts and joins as player 1, and the start press doesn't leak into the lobby as a leave. It also counts presses from launch to the first level: two on the keyboard, two with gamepads or mixed, and at most three for every pair of starting keys. `test/lobby.test.js` covers going back: the restart button with nobody in (keyboard and gamepad), backing out one step at a time, and a second device's restart button joining with someone in.

Browser check of the whole flow, with real key presses from launch: W on the title opened the lobby with the left half in, and ↑ joined player 2. 2 s later, with no more presses, the first level (Pits) was running. Holding Esc for 0.5 s showed the quit panel half full, letting go did nothing, and holding it 1.3 s went back to the title with both slots empty. The still-held Esc didn't start the game. Backspace on the title opened the lobby with the right half in, Backspace left, and Backspace again went back to the title. Finishing the last level showed "All levels complete!" and went back to the title 4 s later. Replaying the four levels' solutions in a row ended on the title, completing each level on exactly the same step as the Node simulation.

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

Done by hand (T-3.2.4); no failing combinations were reported.

3. Note any combination where a key is missing, with the keyboard model. If a combination fails, the options are to change one half's layout (for example to IJKL) or to recommend a gamepad for one player.

## History

- Before the lobby, both players started on the keyboard and a gamepad took over a slot by pressing any button. The press used to join also counted as that player's first press, a jump. The lobby replaced that rule and fixed the leak.
- While building the lobby, the press used to leave would also have rejoined the same device in the same update, so leaving was impossible. A test reproduced it before the fix.
- The first lobby started 1.5 s after both players joined, which left no time to use the key test together. The countdown now waits while anyone holds a button.
