# Stack: Task Breakdown

Tasks derived from [user-stories.md](user-stories.md). Each task is small enough to finish in one sitting (roughly 1 to 4 hours). Priorities match the stories: **P0** prototype, **P1** complete game, **P2** polish.

Task IDs use the form `T-<story>.<n>`. Tasks marked *(dep: ...)* depend on earlier tasks.

The game is for exactly two players, so a stack is at most two squares: one on top, one carrying.

---

## Phase 0: Foundations (P0)

### US-7.1 Deterministic physics
- [x] T-7.1.1 Set up the project, engine or framework, and a window with a main loop.
- [x] T-7.1.2 Implement a fixed-timestep update loop, decoupled from rendering.
- [x] T-7.1.3 Implement an axis-aligned box collision system against static tiles.
- [x] T-7.1.4 Implement box-vs-box collision between squares, with no overlap.
- [x] T-7.1.5 Add a debug overlay to draw collision boxes and show step timing.

### US-7.2 Input abstraction
- [x] T-7.2.1 Define player actions: move axis, jump, down, restart, pause.
- [x] T-7.2.2 Implement gamepad polling and map it to actions, per device.
- [x] T-7.2.3 Implement keyboard mapping to the same actions, as two independent keyboard halves.
- [x] T-7.2.4 Add a device-to-player assignment table for player 1 and player 2.

### US-5.1 Minimal visual style
- [x] T-5.1.1 Choose a palette (background, terrain, 2 contrasting player colors, exit).
- [x] T-5.1.2 Render terrain tiles and squares as flat rectangles.

---

## Phase 1: Core Gameplay Prototype (P0)

### US-1.1 Move my square
- [x] T-1.1.1 Horizontal movement with acceleration and deceleration. *(dep: 7.1.3, 7.2.2)*
- [x] T-1.1.2 Tune movement constants and expose them in one config file.

### US-1.2 Jump
- [x] T-1.2.1 Gravity and a ground check.
- [x] T-1.2.2 Basic jump on button press.
- [x] T-1.2.3 Variable jump height (cut velocity on early release).
- [x] T-1.2.4 Coyote time.
- [x] T-1.2.5 Jump input buffering.

### US-1.3 Land on my partner
- [x] T-1.3.1 Treat the partner beneath as ground for the grounded check. *(dep: 7.1.4)*
- [x] T-1.3.2 Carry the top square horizontally with the bottom one.
- [x] T-1.3.3 Update the bottom square before the top one, so a falling stack stays together.
- [x] T-1.3.4 Test: the two squares stacked, resting and moving, with no jitter or sinking.

### US-2.1 Top square jumps higher
- [x] T-2.1.1 Detect when a square is standing on its partner.
- [x] T-2.1.2 Apply the boosted jump when jumping off the partner, and expose the multiplier in config.

### US-2.2 Bottom square carries its partner
- [x] T-2.2.1 Detect when a square is carrying its partner.
- [x] T-2.2.2 Apply the carry speed and jump penalties, and expose them in config.
- [x] T-2.2.3 Let the bottom square jump while carrying, lifting the top square with it. (Found in US-1.3: the bottom square's jump is currently blocked by its rider and rises 0 px.)

### US-2.3 Dismount
- [x] T-2.3.1 Down plus jump drops the top square off its partner.
- [x] T-2.3.2 Add a short ignore-collision window so it falls through cleanly. (Built as dropping off to the side: falling straight through a same-size partner would leave the squares overlapping on the floor. The window ends as soon as the square is clear; see docs/movement.md.)
- [x] T-2.3.3 Make sure the bottom square is not nudged by a dismount.

### US-2.6 Pull up (added for US-4.2)
- [x] T-2.6.1 Detect a pull-up: helper holding down on a ledge near its edge, partner in the air against the wall just below, within reach.
- [x] T-2.6.2 Lift the partner up the wall face and onto the ledge, through checked free space, without input fighting it.
- [x] T-2.6.3 Tune the reach to match the boost (4-tile walls yes, 5-tile walls no), and test it with both orders of adding the squares.

### US-3.1 Join the game
- [x] T-3.1.1 Build a lobby scene with two player slots and "press any button to join".
- [x] T-3.1.2 Assign each slot its color and marker.
- [x] T-3.1.3 Support leaving a slot, and start when both slots are filled.

### US-3.2 Shared keyboard
- [x] T-3.2.1 Define two keyboard layouts (WASD side and arrow-keys side) with no shared keys.
- [x] T-3.2.2 Allow joining a lobby slot with either keyboard half.
- [x] T-3.2.3 Check that both players can hold keys at the same time without lost input (keyboard ghosting): software tested with every bound key held at once, and a live key test in the lobby for checking real keyboards.
- [x] T-3.2.4 Hands-on ghosting check on real keyboards (at least one laptop and one desktop keyboard), using the lobby key test and the combinations in docs/input.md. (Done by the user, by hand.)

---

## Phase 2: Levels and Flow (P0)

### US-7.3 Level format (needed early, so it is pulled forward from P1)
- [x] T-7.3.1 Define a text/JSON tilemap format (walls, 2 spawns, exit, checkpoints).
- [x] T-7.3.2 Write a loader that builds the level from a file.
- [x] T-7.3.3 Validate levels on load, with clear errors for malformed files (for example, not exactly 2 spawns).

### US-4.2 Gaps and ledges
- [x] T-4.2.1 Author a test level with a high wall that needs a stack.
- [x] T-4.2.2 Author a test level with a wide gap.
- [x] T-4.2.3 Author a test level with a low ceiling.

### US-4.1 Reach the exit together
- [x] T-4.1.1 Implement the exit zone trigger.
- [x] T-4.1.2 Track which squares are inside, and win when both are.
- [x] T-4.1.3 Render progress ("1 of 2") on the exit.

Notes: done together with drawing the exit as a door and checkpoints as flags. Winning froze the game and showed a short banner before moving on to the next level in `LEVEL_ORDER`; US-6.3 replaced that banner with the level-complete summary screen and its next-level prompt.

### US-4.4 Restart and checkpoints
- [x] T-4.4.1 Instant level reset on restart.
- [x] T-4.4.2 Hold-to-restart with a progress indicator.
- [x] T-4.4.3 Kill zone for falling below the level, with respawn.
- [x] T-4.4.4 Checkpoint tiles that save the respawn point.

Notes: restart is a 0.5 s hold; the reset itself happens within the frame (485 ms from key down to reset in the browser). Checkpoints are per square: a square that dies respawns at its own checkpoint, or at its own starting point if it has none, and only that square moves; a death never resets the level. (At first a death before any flag reset the level, throwing away the partner's progress; changed on request.) Levels are now validated to have each checkpoint standing on a solid tile. Added the Pits level to try it (since moved to the start of the run).

### US-5.3 Camera
- [x] T-5.3.1 Compute a bounding box around both squares.
- [x] T-5.3.2 Smooth pan and zoom to fit, with a minimum and maximum zoom.
- [x] T-5.3.3 Clamp the camera to the level bounds.

Notes: zoom 0.6 to 1, padding around the pair, and a hard rule that both squares are always fully in view however the easing lags. The level is drawn between a top bar (hints) and a bottom bar (players), by its own camera; the UI has a fixed camera, so the hints no longer overlap the level. Levels are limited to 50 × 25 tiles (what fits at the minimum zoom) and validated. Multisampling is off so zoomed edges stay in the palette. Added the Big test level (50 × 25). See docs/camera.md.

### US-6.1 Title and lobby
- [x] T-6.1.1 Title screen with a single "start" prompt.
- [x] T-6.1.2 Scene flow: title, lobby, level, back.
- [x] T-6.1.3 Check that launch to level takes 3 presses or fewer.

Notes: the press that starts on the title also joins that device as player 1, so launch to level is two presses (tested for every pair of starting keys, and checked in the browser). Back: the restart button in an empty lobby, the pause menu's Quit option in a level (US-6.2 replaced the original hold-pause-to-quit), and the end of the run. The palette button moved to the bottom bar. See docs/input.md.

**Milestone A: Playable prototype.** Two players, on gamepads or a shared keyboard, can stack, reach the exit in a test level, and restart.

---

## Phase 3: Complete Game (P1)

### US-2.4 Stack stability
- [x] T-2.4.1 Track the top square's lean from the bottom square's acceleration.
- [x] T-2.4.2 Render the tilt visually.
- [x] T-2.4.3 Add a warning cue (color pulse or shake) near the threshold.
- [x] T-2.4.4 Make the top square fall off past the threshold, with a separating impulse.
- [ ] T-2.4.5 Playtest and tune so it is fair. (Tuned to measured targets, and made fair by rule: a fall needs at least 0.3 s of warning. Still needs people playing; every value is live-tunable via `stack.WOBBLE`.)

Notes: the lean is a damped spring kicked by the bottom square's change in speed, drawn as a tilt about the bottom corner. The warning flashes between the square's color and the exit color. The fall reuses the drop-off (sideways push and pass-through). Ordinary driving, including full reversals, never drops the partner; shaking in rhythm with the wobble does. See docs/movement.md.

### US-3.3 Levels need both players
- [ ] T-3.3.1 Review every level to check that one player cannot finish it alone.
- [ ] T-3.3.2 Make sure later levels require swapping who is on top at least once.

### US-4.5 Hazards
- [x] T-4.5.1 Spikes (kill and respawn).
- [x] T-4.5.2 Moving platforms (carry squares on top).
- [x] T-4.5.3 Pressure buttons and doors.
- [x] T-4.5.4 Add the hazards to the level format and validate.

Notes: see docs/hazards.md. Spikes are `^` map tiles and kill on overlap, reusing the checkpoint/reset rule; moving platforms are optional `"platforms"` entries that ping-pong smoothly and carry whole stacks; `B` buttons open all `D` doors while a square stands on any button, and a door will not close on a square in its doorway. The hazards are used in levels 06–10 and 12–15.

### US-4.3 Level progression
- [x] T-4.3.1 Define the level order list.
- [x] T-4.3.2 Author levels 1 to 5 (tutorial: move, stack, carry, dismount, swap).
- [x] T-4.3.3 Author levels 6 to 10 (hazards and doors).
- [x] T-4.3.4 Author levels 11 to 15 (wobble and combined challenges).
- [x] T-4.3.5 Save and load progress to a local file.

Notes: the 15 levels are `levels/01-move.json` through `levels/15-finale.json`, all listed in `LEVEL_ORDER` in `src/levels/progress.js`. Tutorial: 01 Move, 02 Stack (boost + pull-up), 03 Carry (stacked hop), 04 Dismount (low tunnel), 05 Swap (dismount then restack with the other on top). Levels 6–15 are larger multi-stage challenges: 06 Spikes (48 × 18 spike gauntlet), 07 Platform (46 × 20, three platforms), 08 Doors (46 × 22, three-button relay across two doors), 09 Gauntlet (48 × 22, spikes + two platform pits), 10 Split (50 × 22, spikes + door split), 11 Wobble (44 × 24, six carry steps), 12 Ferry (50 × 20, four platforms + tunnel + spikes), 13 Switchback (48 × 22, spikes + split + wall), 14 Tower (46 × 25, two vertical platforms + spikes), 15 Crossroads (50 × 25, all mechanics; called Finale until levels 16-30 were added). `test/levelSolvers.js` plays every level with the real physics and hazards; `test/testLevels.test.js` checks the key mechanic of each lesson; `test/progress.test.js` verifies all 15 solve without dying and complete only with both squares in the exit. Progress is saved in `ProgressStore` (`src/levels/ProgressStore.js`) as JSON in local storage under `stack.progress`, with `serialize()`/`loadSerialized()` for a local progress file; the game resumes at the first uncompleted level and unlocks levels in order.

Added later, on request: levels 16-30 (Ascent, Stepping Stones, Lift Off, Overhang, Shuttle Run, Zigzag, Relay Heights, Lift Shaft, Canopy, Spire, Crosswinds, Machinery, Freight, Summit, Finale), bigger (52-60 × 24-30; the size limit rose to 60 × 30 with a minimum zoom of 0.5) and vertical, with ledges to jump between, moving platforms and lifts, harder level by level. Each has a scripted solution in `test/planSolvers.js`; `test/newLevels.test.js` checks they are bigger, more vertical and harder. Level 15 was renamed Crossroads (saved progress carries over). See docs/levels.md.

### US-4.6 Level select
- [x] T-4.6.1 Build a grid screen showing the locked and unlocked levels.
- [x] T-4.6.2 Launch the selected level and return to the grid.

Notes: `LevelSelect` (`src/levels/LevelSelect.js`) holds the pure grid rules (5 × 3 cells, locked/open/completed, wrap left/right, launch only unlocked) and `LevelSelectScene` draws it, reachable from the title or lobby with L or by clicking the on-screen label. Arrow keys / A D / left stick or d-pad choose, jump / Enter / Space / click launches, and Esc / Backspace / gamepad Back or Start returns to where the grid was opened from. Completing or quitting a level launched from the grid returns to the grid with that level selected; progress unlocks the next level. With 33 levels the grid has three pages of 15 (page label, arrows beside the grid, Q / E or Page Up / Page Down; left/right run on across pages). See docs/levels.md.

### US-5.2 Feedback
- [x] T-5.2.1 Squash and stretch on jump and land.
- [x] T-5.2.2 Sound effects: jump, land, stack, fall off, win.
- [x] T-5.2.3 Screen shake on falling off.

Notes: see docs/feedback.md. Squash/stretch scales each square about its bottom center (`src/gameplay/squash.js`, `SquareView.render`) on jump/land/stack. Feedback events (`src/gameplay/feedback.js`) detect jump, land, stack and win; wobble fall-off raises `fallOff` from `updatePlayers`. Sound effects are synthesized with Web Audio (`src/audio/sfx.js`, no assets) and unlocked on first user gesture. Only fall-off shakes the world camera, lightly.

### US-5.5 Accessibility
- [x] T-5.5.1 Add a unique pattern or icon to each of the two squares.
- [ ] T-5.5.2 Build a remappable controls screen.
- [ ] T-5.5.3 Persist control settings.

Notes: each player square now has its unique UI marker cut into it in the palette's background color: player 1 a circle, player 2 a triangle (`PLAYER_MARKERS`, drawn by `SquareView` via `drawMarker`). The marker follows the square's position, lean tilt and squash/stretch, and recolors with the palette; `test/squareView.test.js` checks the two distinct shapes and transforms.

### US-6.2 Pause
- [x] T-6.2.1 Pause menu (resume, restart, quit), openable by either player.
- [x] T-6.2.2 Freeze the simulation and input to gameplay while paused.

Notes: see docs/pause.md. Either player's pause button opens the menu; left/right chooses Resume / Restart / Quit, jump confirms, pause again resumes, and clicking an option works too. While open, `GameScene` does not advance the fixed-step loop or run gameplay simulation, and only the menu reads input; resuming next frame cannot leak a jump or other held press. This replaces the old hold-pause-to-quit indicator (US-6.1); Quit is now a menu option and returns to the title or level select depending on where the level was launched.

### US-6.3 Level complete screen
- [x] T-6.3.1 Track the time and restart count per level.
- [x] T-6.3.2 Show the summary and a "next level" prompt.

Notes: see docs/completion.md. `src/gameplay/completion.js` tracks simulated level time (pauses and the summary excluded) and resets (hold restart, pause Restart, hazard resets), builds the summary data and confirms the prompt. `CompleteView` draws the summary panel (`time: 12.3 s`, `restarts: 2`, next-level/level-select/title line and prompt) for either player's jump/pause press or a click. Completing a level freezes the game on this screen instead of auto-advancing; the prompt decides between the next level, back to level select (US-4.6) or back to title after the last level.

**Milestone B: Complete game.** 15 levels, hazards, stability, menus, accessibility, and saved progress.

---

## Phase 4: Polish (P2)

### US-2.5 Differentiated square sizes
- [x] T-2.5.1 Add size as a per-player property (collider, speed, jump).
- [x] T-2.5.2 Add a size selection to the lobby, so the two players pick different sizes.
- [x] T-2.5.3 Rebalance the levels, and add levels that use sizes.

Notes: see docs/movement.md (Square sizes) and docs/levels.md.
- **Sizes:** `SIZES` and `SIZE_MODES` are in `src/config.js`, the rules in `src/gameplay/sizes.js`. Each player gets its own collider (big 32 px, small 24 px: no bigger than a tile, so tunnels still fit), speed, jump and carrying settings. These are derived live from MOVEMENT and JUMP, with one shared gravity. Same size plays exactly as before.
- **What changes:** the big square carries better: it isn't slowed by its partner, hops 60 px with it (over a spike), and its rider wobbles less. The small square jumps better: 100 px (a 3-tile ledge alone), and 182 px boosted off the big one (a 5-tile wall).
- **Lobby:** a joined player's left/right cycles same size, P1 big / P2 small, or P1 small / P2 big. The choice is remembered between sessions (`SizeStore`), and the squares are drawn at their sizes in the lobby and in the game, where the labels read `(big)` / `(small)`.
- **Rebalance:** every level's solution is played with every size choice without dying (`test/sizeLevels.test.js`, `test/progress.test.js`). No map needed changing; the scripted solutions were fixed to play the way a small square needs.
- **New levels:** 31 Big and Small, 32 Who's on Top and 33 Heavy Lifting are built on the sizes. Each has a shortcut for a big and small pair, and a way for same-size squares.

### US-3.4 Controller disconnect
- [x] T-3.4.1 Detect a gamepad disconnecting mid-level.
- [x] T-3.4.2 Pause and show which player needs to reconnect.
- [x] T-3.4.3 Resume when that player reconnects or presses a button on another free device.

Notes: see docs/disconnect.md. `controllerWatch` detects an assigned disconnected gamepad after each input poll and freezes the level (fixed steps and gameplay input stop, including paused/completed screens). The disconnect overlay names the player and device needing reconnection; reconnecting the same gamepad resumes automatically, or a button press on a free gamepad or unused keyboard half takes over the slot. Devices are primed on reconnect so the press never leaks as a jump.

### US-5.4 Audio
- [x] T-5.4.1 Compose or source a quiet looping base track.
- [x] T-5.4.2 Add a musical layer per player that harmonizes when stacked, with a crossfade.

Notes: see docs/audio.md. Music is synthesized with Web Audio (no assets): a cheerful 64 s C-major loop (`src/audio/music.js`, 32 bars at 120 BPM) with a quiet chord pad and bright plucked arpeggio plays everywhere once the first user gesture unlocks audio. During a level each player has a 32-beat musical layer; apart, the solo layers alternate even/odd beats, and while one square is standing on the partner both layers crossfade over 0.8 s into consonant harmony (thirds/fourths/fifths). Player layers mute outside levels while the base pad and arpeggio keep looping. `test/music.test.js` checks the loop length/timing, arpeggio, interval harmony, crossfade gains and scheduling with a fake AudioContext.

### US-5.6 Palette choice (built early, on request)
- [x] T-5.6.1 Design three more palettes (one light) that pass the palette criteria, and check every palette in the tests.
- [x] T-5.6.2 Cycle palettes by clicking the palette label or pressing C, and recolor the whole game.
- [x] T-5.6.3 Remember the chosen palette between sessions.
- [x] T-5.6.4 Draw player labels in the UI text color with a player-color swatch, so labels meet text contrast in every palette.

### US-7.4 Build and distribution
- [x] T-7.4.1 Script a one-command desktop build.
- [x] T-7.4.2 Optional: a web build.
- [x] T-7.4.3 Write a README with controls and build steps.

Notes: `npm run build:desktop` runs `scripts/build-desktop.js`, which builds the web bundle, stages it with the Electron shell `desktop/main.cjs`, and packages it with `@electron/packager` into `release/Stack-<platform>-<arch>/` (verified on darwin-arm64: `release/Stack-darwin-arm64/Stack.app`). `npm run build:web` / `npm run build` produces the static site in `dist/`; `npm run preview` serves it. `README.md` documents controls, menus, levels, tests/checks, development URLs, web build and desktop build steps. Electron/Packager are dev dependencies and `release/` + `.desktop-stage/` are gitignored.

**Milestone C: Release candidate.**

---

## Notes

- **Two players only:** with at most two squares in a stack, the original "stack depth" and "load" tasks became simple on-top and carrying checks. The 2 to 4 player scaling and drop-in/drop-out work was replaced by "levels need both players" (US-3.3) and controller disconnect handling (US-3.4).
- **Keyboard promoted to P0:** a shared keyboard is a main way to play a two-player couch game, so US-3.2 moved from P1 to the prototype.
- **Pulled forward:** US-7.3 (level format) is a P1 story but is scheduled in Phase 2, because the prototype's levels depend on it.
- **Riskiest tasks:** T-1.3.2 to T-1.3.4 (carrying through stacked collisions) and T-2.4.x (wobble and falling off). Prototype these early, since the rest of the game relies on stacking feeling right.
- **Joining (resolved):** the temporary join rule from US-7.2 (both players on the keyboard, a gamepad taking over a slot) was replaced by the lobby (US-3.1). A button already held when a device joins, or when the game starts, only counts once released and pressed again, so the press used to join can no longer leak through as a jump.
- **Engine:** Phaser 3 for rendering, input, and scenes, with custom deterministic physics in `src/physics/` (US-7.1). Phaser's built-in physics is not used.
