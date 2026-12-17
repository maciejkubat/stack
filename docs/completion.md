# Stack: Level Complete Screen (US-6.3)

The summary shown after both squares stand in the exit: time taken, restart count, and a small menu of what to do next (Next level, and the way back). Pure logic is in `src/gameplay/completion.js`, drawing in `src/render/CompleteView.js`, and scene integration in `src/scenes/GameScene.js`.

## Tracking (T-6.3.1)

Each level starts with `{ time: 0, restarts: 0, finished: false }` from `createLevelStats()`.

- **time:** `tickLevelStats(stats, dt)` adds one fixed-step `dt` on every simulated step. Paused time does not count (the loop does not step while the pause menu is open), and the timer freezes with `finishLevelStats` when the exit is reached. Restarting continues the same timer (total time for the level, including retries).
- **restarts:** every restart counts. `countRestart` runs in `GameScene.resetLevel` (hold-to-restart, pause menu Restart, and a death with no checkpoint, which resets the level) and when a death after a checkpoint restarts the squares from it. Checkpoint respawns used to be left out; with checkpoints in most levels from 16 on, most deaths are respawns, so the screen kept showing `restarts: 0`.

`formatTime(seconds)` shows `12.3 s` under a minute and `1:05.2` after.

## Summary and prompt (T-6.3.2)

When both squares are in the exit, `completeLevel()` freezes the simulation, plays the win sound, saves progress and builds `buildCompletion(...)` from the stats and flow context. The panel shows the title, `time: 12.3 s     restarts: 2`, a line saying what's next, and a row of options:

| Case | Title | Line | Options |
|---|---|---|---|
| Normal run with a next level | `<Level>: complete!` | `next level: <Next>` | **Next level**, Title |
| Launched from level select, with a next level | `<Level>: complete!` | `next level: <Next>` | **Next level**, Level select |
| Launched from level select, the last level | `<Level>: complete!` | `back to level select` | **Level select** |
| Last level of the run | `All levels complete!` | `back to the title` | **Title** |

The first option is selected (filled in the exit color). Any player's left/right (`A D`, `← →`, stick or d-pad) moves the selection, once per press; jump (`W`, `↑`, gamepad A) or pause (`Enter`, `Esc`, Start) confirms it; clicking an option chooses it. Directions and buttons already held when the screen appears don't act, so holding a key through the win doesn't skip it (`createCompletionMenu`, `updateCompletionMenu`). Next level starts it, keeping where the run came from (a level launched from level select still leads back there); Level select returns to the grid with the level selected; Title clears the player slots and goes to the title. Next level from level select is open because completing a level unlocks the next one.

It is drawn on the fixed UI camera in palette colors at `DEPTH.banner`; the scene behind it stays frozen. When a level starts, buttons already held only count once let go and pressed again, so the Enter that launched a level from level select (also player 2's pause button) no longer opens the pause menu at once.

The old auto-advancing banner and `LEVEL_FLOW` delays were removed.

## Tests

`test/completion.test.js` covers timer/restart accounting, freezing after completion, time formatting (seconds and minutes), the options in every case, the menu (a held direction doesn't move it, one move per press, clamped at the ends, jump or pause confirms) and press-edge confirmation with `ActionState`.

Browser checks, with real key presses and clicks:

- On 17 Stepping Stones: a death after reaching the checkpoint counted 1, holding R counted 2, and the summary showed `restarts: 2` with **Next level** and Title. `D` selected Title, `←` went back, `W` started 18 Lift Off with its counter back at 0.
- Holding R, holding Backspace, pause menu Restart and a fall with no checkpoint each counted one.
- From level select (launched with Enter, now without the pause menu opening): 01 Move offered **Next level** and Level select; clicking Next level started 02 Stack (still from level select); clicking Level select there returned to the grid with 02 Stack selected.
- Enter on the summary of 05 Swap started 06 Spikes, not paused.
