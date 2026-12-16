# Stack: Level Complete Screen (US-6.3)

The summary shown after both squares stand in the exit: time taken, restart count, and what happens next. Pure logic is in `src/gameplay/completion.js`, drawing in `src/render/CompleteView.js`, and scene integration in `src/scenes/GameScene.js`.

## Tracking (T-6.3.1)

Each level starts with `{ time: 0, restarts: 0, finished: false }` from `createLevelStats()`.

- **time:** `tickLevelStats(stats, dt)` adds one fixed-step `dt` on every simulated step. Paused time does not count (the loop does not step while the pause menu is open), and the timer freezes with `finishLevelStats` when the exit is reached. Restarting continues the same timer (total time for the level, including retries).
- **restarts:** `countRestart` increments in `GameScene.resetLevel`, so it counts hold-to-restart, pause menu Restart, and automatic resets from falling out/toxic hazards without a checkpoint. Checkpoint respawns are not restarts.

`formatTime(seconds)` shows `12.3 s` under a minute and `1:05.2` after.

## Summary and prompt (T-6.3.2)

When both squares are in the exit, `completeLevel()` freezes the simulation, plays the win sound, saves progress and builds `buildCompletion(...)` from the stats and flow context:

| Case | Title | Line | Prompt |
|---|---|---|---|
| Normal run with a next level | `<Level>: complete!` | `next level: <Next>` | jump / Enter / click: next level |
| Launched from level select | `<Level>: complete!` | `back to level select` | jump / Enter / click: level select |
| Last level of the run | `All levels complete!` | `back to the title` | jump / Enter / click: title |

The panel also shows `time: 12.3 s     restarts: 2`. It is drawn on the fixed UI camera in palette colors at `DEPTH.banner`; the scene behind it stays frozen. Confirm with any player's jump or pause press (consumed as a press edge so holding a key through the win does not skip the screen) or by clicking the panel. The prompt then starts the next level, returns to level select, or clears slots and goes to the title.

The old auto-advancing banner and `LEVEL_FLOW` delays were removed.

## Tests

`test/completion.test.js` covers timer/restart accounting, freezing after completion, time formatting (seconds and minutes), all three prompt cases, and press-edge confirmation with `ActionState`.
