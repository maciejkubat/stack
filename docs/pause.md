# Stack: Pause (US-6.2)

The pause menu for a break during a level: Resume, Restart or Quit. Rules live in `src/gameplay/pauseMenu.js` (pure JS, unit tested), drawing in `src/render/PauseView.js`, and the freeze/input handling in `src/scenes/GameScene.js`.

## Opening and controls

Either player's pause button opens the menu:

- Left keyboard: **Esc**
- Right keyboard: **Enter / Numpad Enter**
- Gamepad: **Start**

While the menu is open:

| Action | Input |
|---|---|
| Choose option | `← →`, `A D`, left stick / d-pad left/right |
| Confirm highlighted option | `W`, `↑`, gamepad **A**, or click the option |
| Resume / close | Pause button again (`Esc` / `Enter` / Start) |
| Options | **Resume** (default), **Restart**, **Quit** |

Navigation uses press edges, so holding a direction moves one option; direction held when opening the menu does not move it. Confirming closes the menu. Restart resets the level immediately (same reset as hold-to-restart, US-4.4). Quit returns to the title, or to the level-select grid when the level was launched from it (US-4.6).

The menu is drawn above the HUD/banner on the fixed UI camera in palette colors only: a panel with the three option boxes, selected box thicker with corner marks, and a hint line.

## Freezing (T-6.2.2)

While `pauseMenu.active` is true, `GameScene.update`:

- does **not** call `FixedStepLoop.advance`, so physics, hazards, timers, respawn, feedback and camera easing do not advance;
- does **not** read gameplay controls for movement/jump/restart; only `updatePauseMenu` reads the menu controls;
- polls input once per frame so the menu reacts, consuming button press edges while paused. Because `ActionState` edges are consumed during the pause, holding or pressing jump while paused cannot fire a jump when resuming (the next unpaused step sees the jump as already held or released, not newly pressed).

When paused, the world is redrawn every frame from the frozen state (interpolation alpha from the untouched loop accumulator) so palette changes and menu selection update, while the simulation stays exactly where it was. Opening pause during a fixed step skips that step's simulation (`step` returns before physics) and pauses subsequent steps in the same frame.

## Tests

`test/pauseMenu.test.js` covers the three options, opening from either player, wrap-around left/right navigation with press-edge/held-direction handling, jump confirmation, pause-again resume, reopening resets to Resume, and real `ActionState` edges.

The old US-6.1 hold-pause-for-1-second quit progress bar (`QuitView` / `QUIT`) was removed and replaced by this menu.
