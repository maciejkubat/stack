# Stack: Level Format

Levels for US-7.3 (level format and editor workflow). Each level is one JSON file in `levels/`, with the map drawn as text, so a level can be made in any text editor. The format constants are in `src/levels/format.js`.

## Format

```json
{
  "format": 1,
  "name": "Move",
  "map": [
    "##############################",
    "#............................#",
    "#.1.2.....................EE.#",
    "##############################"
  ],
  "platforms": [
    { "x": 5, "y": 3, "w": 2, "dx": 4, "dy": 0, "period": 4 }
  ]
}
```

| Field | Meaning |
|---|---|
| `format` | The format version. This game reads version 1. Bump it if the format changes incompatibly. |
| `name` | The level's name, shown to players. |
| `map` | One string per row of tiles, top to bottom. Every row must be the same length, and the map at most 50 × 25 tiles (so the camera can always show both squares, still readable; see [camera.md](camera.md)). Each tile is 32 × 32 px, the size of a player's square. |
| `platforms` | Optional list of moving platforms (US-4.5). See [Hazards](#hazards-us-45) below. |

## Map legend

| Character | Tile | Rules |
|---|---|---|
| `#` | Solid | Walls, floors and platforms |
| `.` | Empty | Open space |
| `1` | Player 1 spawn | Exactly one. Player 1's square starts here, top-left corner on the tile. The tile itself is empty. |
| `2` | Player 2 spawn | Exactly one, as above |
| `E` | Exit | At least two tiles, all connected (side by side or one above the other), so both squares fit. The level is won when both squares are inside the exit (US-4.1). The tiles are empty. |
| `C` | Checkpoint | Any number. Where a fallen square respawns (US-4.4). Each must stand on a solid tile, so a respawned square lands there. The tiles are empty. |
| `^` | Spikes | Any number. Non-solid; a square that overlaps the tile dies and respawns at its checkpoint (or the level resets), like falling out (US-4.5). |
| `B` | Pressure button | Any number. Non-solid, and each must stand on a solid tile. While a square stands on a button, all doors stay open. Needs at least one door in the level. |
| `D` | Door | Any number. Solid while closed; opens while any button is pressed. Needs at least one button in the level. A door stays open while a square overlaps its tile. |

Any other character is an error. That keeps a typo from silently becoming empty space.

Outside the map, the columns to the left and right count as solid walls, and the rows above and below count as empty. So a square can jump above the top edge, and falls out through a gap in the bottom edge (the kill zone, US-4.4).

## Making a level

1. Create `levels/<name>.json`, for example by copying `levels/01-move.json`. The file name (without `.json`) is the level's id.
2. Draw the map with the legend above.
3. Run the game (`npm run dev`) and open `http://localhost:5173/?play&level=<name>`. `?play` skips the lobby with both players on the keyboard. Add `&debug` to see tile outlines, the exit zone (magenta) and checkpoints (green).
4. Save the file to reload the game with your changes.
5. Run `npm run levels` to check every level, and `npm test` before committing. A test fails if any file in `levels/` is invalid.

New files in `levels/` are picked up automatically (`src/levels/index.js` bundles them all). To make a level part of the run, add its name to `LEVEL_ORDER` (see [Level order](#level-order-and-completing-a-level)). Without `?level`, the game plays the first level in the run.

## Level order and completing a level

The run is the list `LEVEL_ORDER` in `src/levels/progress.js`: 01 Move, 02 Stack, 03 Carry, 04 Dismount, 05 Swap, 06 Spikes, 07 Platform, 08 Doors, 09 Gauntlet, 10 Split, 11 Wobble, 12 Ferry, 13 Switchback, 14 Tower, 15 Crossroads, then levels 16-30 and 31-33 (below). Every file in `levels/` is in the list (checked by `test/progress.test.js`), so each level is played in order. Progress is saved between sessions by `ProgressStore`; the run resumes at the first uncompleted level.

- **In the exit:** a square counts as in when its center is inside the exit zone and it is standing (on the floor or on its partner), so jumping through the zone doesn't count. A stack standing in the exit counts as both in.
- **Complete:** when both squares are in at once (`isLevelComplete`). The game freezes and shows the level-complete screen (US-6.3): the level name, `time: ...` and `restarts: ...`, and a prompt with the next level's name. Press jump (`W` / `↑` / gamepad A), pause (`Enter` / `Esc` / Start) or click to continue; the next level starts only after that confirmation.
- **The end of the run:** after the last level the summary says "All levels complete!" and its prompt returns to the title. A level opened with `?level=` that isn't in the run is followed by the first level.

Saving progress is T-4.3.5; the full level-complete screen is US-6.3 (see docs/completion.md).

## Restart, falling out and checkpoints (US-4.4)

The code is in `src/gameplay/restart.js` and `src/gameplay/respawn.js`, and the settings in `RESTART` in `src/config.js`.

- **Restart:** either player holds their restart button (R, Backspace, or Back) for 0.5 s (`RESTART.holdTime`) and the level resets: both squares back at their spawns, checkpoints forgotten. A tap does nothing, so a stray press can't wipe out the pair's progress. After a restart the button must be let go before it counts again, so holding on doesn't restart over and over. If both hold, it restarts once.
- **Checkpoints:** a square standing at a flag (on the ground, touching its tile) makes it *its* checkpoint, the last one it stood at. Jumping past a flag doesn't count.
- **Falling out:** a square whose top is 32 px below the bottom of the map (`RESTART.fallMargin`) has fallen out. It respawns at its own checkpoint, standing still, or at its own starting point if it hasn't reached a flag yet. Only the square that died moves: its partner keeps its place and its checkpoint, and a death never resets the level (holding restart does). (At first a square without a flag of its own reset the level for both, which threw away the partner's progress; then, briefly, it respawned at its partner's flag, somewhere it had never been. Both were changed on request.)
- **Where it respawns:** on the flag's tile. If the partner is standing there, on top of the partner; if that is blocked too, beside the flag, else the first free spot above it.

Place checkpoints where both squares will pass, after a part of the level you wouldn't want to replay. Level 06 Spikes has checkpoints between its spikes; 09 Gauntlet and 12–15 use them after hazards and platforms.

## Hazards (US-4.5)

Full details are in [hazards.md](hazards.md). In a level file:

- **Spikes:** put `^` in the map. They are empty tiles with a hazard: a square that overlaps one dies exactly like falling out (respawns at its own checkpoint, or its own starting point if it has none).
- **Pressure buttons and doors:** put `B` for a button (in an empty tile directly above `#`) and `D` for a door tile. Doors are solid until any button has a grounded square standing on it. With two buttons (one either side of a door, for example), either one holds the doors open; this lets the pair split up: one holds a button while the other goes through, then the second holds a button on the far side. A door stays open while a square overlaps its tile, so it never closes on a player.
- **Moving platforms:** add a `platforms` list. Each platform is `{ "x": col, "y": row, "w": tilesWide, "dx": tilesRight, "dy": tilesDown, "period": seconds }`, with optional `"phase": 0..1`. It starts at the top-left tile `(x, y)`, moves back and forth to `(x + dx, y + dy)`, and takes `period` seconds for one full round trip. It eases in and out at both ends, carries whole stacks standing on it, and counts as ground but not as a partner (normal jump height, no wobble). If a square stands in its way, the platform waits rather than overlapping it.

Levels 06–10 teach the hazards and doors: `06-spikes`, `07-platform`, `08-doors`, `09-gauntlet` and `10-split`. Levels 12–15 combine them with tunnels and walls.

### Checks

`test/restart.test.js` covers the hold: the exact step it fires on, either player, a tap or early release doing nothing, no repeat while held on, and one restart when both hold. `test/respawn.test.js` runs the real physics: a square falling after standing at a flag respawns there standing still, one that never reached a flag restarts from its own starting point while its partner stays put (also in 07-platform), never at its partner's flag, and a death never resets the level, only standing at a flag counts, the last flag wins, each square has its own, respawning on top of or beside a partner, both falling at once, and links with the partner (drop-off, pull-up, pass-through) undone.

Browser checks, with real key presses, confirmed the restart bar/hold timing, checkpoint flags raising in player colors, respawning at the flag, and a fall before any checkpoint resetting the level.

## What the game draws

All in flat rectangles in the palette's exit color (`src/render/MarkersView.js`), behind the squares:

- **Exit:** a door, posts and lintel framing the exit tiles, with the door leaf standing open against the right post. Above it, `exit 0/2` counts the squares in (T-4.1.3).
- **Checkpoint:** a flag on each checkpoint tile. Its pennant is lowered, in the exit color, until a square reaches it. Then a pennant in that square's color is raised to the top: one per square whose checkpoint it is.
- **Restart:** while a player holds restart, a bar above their square fills in their color.

## Loading

`loadLevel` (`src/levels/loadLevel.js`) turns a level file into:

- `tileMap`: the solid tiles, for the physics
- `spawns`: the top-left of player 1's and player 2's squares, in px
- `exit`: the exit tiles, and the px rectangle around them
- `checkpoints`: each checkpoint's tile and px position
- `spikes`, `buttons`, `doors`: each hazard tile, with px position; buttons and doors also have `pressed` / `open` state, and closed door tiles are solid in `tileMap`
- `platforms`: moving platform px rectangles, start/end points, period and phase

The game always loads through `parseLevel` (`src/levels/validateLevel.js`), which validates first.

## Validation

`validateLevel` lists **every** problem in a file, in plain words, so a broken level can be fixed in one go. Positions count from 1, as a text editor shows them. It checks that:

- the file is a JSON object with only the fields `format`, `name`, `map` and optional `platforms` (so a typo like `nmae` is caught)
- `format` is 1, and `name` is a non-empty string
- `map` is a non-empty list of strings, with every row the same width, and at most 50 × 25 tiles
- every map character is in the legend (the first ten unknown ones are listed, the rest counted)
- there is exactly one `1` and exactly one `2`
- the exit has at least 2 tiles, all connected side by side or one above the other (diagonal doesn't count)
- every checkpoint stands on a solid tile
- every pressure button stands on a solid tile, and buttons and doors both appear if either does
- every moving platform is a valid object with integer tile coordinates, `w >= 1`, a positive `period`, optional `phase` from 0 up to 1, a non-zero `(dx, dy)`, stays inside the map at both ends, and its whole swept rectangle passes through no `#` or `D` tiles

Where the problems show up:

| Where | What happens |
|---|---|
| In the game | A broken level shows its problems on screen instead of crashing. An unknown `?level` name lists the levels that exist. |
| `npm run levels` | Lists every file as `ok` or `FAIL` with its problems, and exits with code 1 if any fail. Also reports files that aren't valid JSON. |
| `npm test` | Fails if any file in `levels/` is invalid. |
| A JSON syntax error | In development, Vite's error overlay names the file and the position. `npm run build` fails. |

For example, a file with five problems shows:

```
Level levels/zz-broken.json has 5 problems:
  - map row 4 is 7 tiles wide, but row 1 is 8: every row must be the same width
  - map row 2, column 3: unknown tile "x" (allowed: # solid, . empty, 1 player 1 spawn, 2 player 2 spawn, E exit, C checkpoint, ^ spikes, B pressure button, D door)
  - 2 player 1 spawns ("1") at row 2 column 2, row 3 column 2: there must be exactly one
  - no player 2 spawn ("2") in the map: there must be exactly one
  - the exit ("E") needs at least 2 tiles so both squares fit; found 1
```

### Checks

`test/levelFormat.test.js`, `test/loadLevel.test.js` and `test/validateLevel.test.js` cover the legend, loading (tile map, spawns, exit, checkpoints and hazards), and each validation rule with its exact message. `test/validateLevel.test.js` also checks that all 15 files in `levels/` are valid.

Browser checks in the running game confirmed that level files load with the exit, checkpoints and hazards marked in the debug overlay, that stacked spawns (`2` above `1`) start the players as a stack, and that broken files show their problems on screen or in Vite's overlay.

## Designing with the rules of movement

With the current settings (see [movement.md](movement.md)):

| Situation | Clears | Doesn't clear |
|---|---|---|
| Jump from the ground | 2-tile wall | 3-tile wall |
| Carrying jump, with the partner aboard | 1-tile step | 2-tile wall |
| Jump off a standing partner | 4-tile wall | 5-tile wall |
| Pulled up by a partner on the ledge (US-2.6) | 4-tile wall | 5-tile wall |

A gap of exactly one tile in height lets one square through but scrapes a top square off its partner.

**Both players have to get through.** The boost only ever gets the *top* player past an obstacle: the other one is left alone with no one to stand on. So any wall or gap that needs a stack must also let the first player across pull the second one up (a ledge they can stand near the edge of, with the wall face below it). A flat gap that's too wide can't be done by both: give the far side a wall face to be pulled up.

## The 15 progression levels (US-4.3)

`test/levelSolvers.js` plays every level in the real physics (including hazards, doors, checkpoints and wobble) with a scripted co-op solution. `test/testLevels.test.js` checks the key mechanic of each lesson, and `test/progress.test.js` checks that every level is solved without dying and completes only when both squares are in the exit.

| # | File | Name | Teaches / combines |
|---|---|---|---|
| 1 | `01-move.json` | Move | Both walk to the exit. |
| 2 | `02-stack.json` | Stack | 4-tile wall: jump off the partner, then pull the partner up. |
| 3 | `03-carry.json` | Carry | Start stacked and carry the partner up a 1-tile step. |
| 4 | `04-dismount.json` | Dismount | Start stacked; drop off to pass through a 1-tile-high tunnel. |
| 5 | `05-swap.json` | Swap | Drop off at a tunnel, then restack with the other square on top for a wall. |
| 6 | `06-spikes.json` | Spikes | 48 × 18: long gauntlet of seven single/double spike groups and five checkpoints. |
| 7 | `07-platform.json` | Platform | 46 × 20: three moving platforms over three pits with two checkpoint islands. |
| 8 | `08-doors.json` | Doors | 46 × 22: three-button relay across two 5-tile doors, then spikes to the exit. |
| 9 | `09-gauntlet.json` | Gauntlet | 48 × 22: spikes, two moving-platform pits, island spikes and final double spikes. |
| 10 | `10-split.json` | Split | 50 × 22: multiple spike groups before and after a two-button door split. |
| 11 | `11-wobble.json` | Wobble | 44 × 24: carrying the stack up a six-step staircase with checkpoints. |
| 12 | `12-ferry.json` | Ferry | 50 × 20: four moving platforms, a low tunnel and island spikes. |
| 13 | `13-switchback.json` | Switchback | 48 × 22: spikes, button/door split, then restack to boost and pull up a 4-tile wall. |
| 14 | `14-tower.json` | Tower | 46 × 25: spikes, a vertical platform, mid-ledge spikes, second vertical platform to the exit. |
| 15 | `15-crossroads.json` | Crossroads | 50 × 25: spikes, platform pit, button/door split, then wall boost and pull-up. (Called Finale until levels 16-30 were added.) |

Levels 1–5 are the 30 × 16 tutorial levels. Levels 6–15 are larger and multi-stage, so the scripted-solution tests run them with a larger step budget.

All level files are in `LEVEL_ORDER`; progress is saved by `ProgressStore` (`src/levels/ProgressStore.js`) in local storage as JSON, and the run resumes at the first uncompleted level.

## Levels 16-30: Heights

Fifteen more levels after the first fifteen: bigger (52-60 tiles wide, 24-30 tall, every one larger than any of levels 1-15), built vertically from floating ledges to jump between, moving platforms and lifts, with spikes, buttons and doors, boosts and pull-ups, and checkpoints. They get harder level by level: longer routes, narrower ledges, faster platforms, bottomless drops, and more mechanics combined, ending with the Finale. Level 15 was renamed from Finale to **Crossroads** (`15-crossroads.json`; saved progress under the old name carries over, `RENAMED_LEVELS` in `src/levels/ProgressStore.js`).

| # | File | Name | Size | What it asks of the pair |
|---|---|---|---|---|
| 16 | `16-ascent.json` | Ascent | 54 × 26 | A staircase of floating ledges up to a moving platform, then a drop to the exit. Falls land on the floor. |
| 17 | `17-stepping-stones.json` | Stepping Stones | 54 × 24 | Narrow stones over a bottomless pit, climbing, dropping and climbing again; a spike at the start. |
| 18 | `18-lift-off.json` | Lift Off | 54 × 28 | Ledges up to the first lift, a moving platform high over the void, then drops to the exit. |
| 19 | `19-overhang.json` | Overhang | 56 × 26 | Ledges up to a 4-tile wall at height (boost and pull up), a platform off its top, a spiked ledge, a climb to the exit. |
| 20 | `20-shuttle-run.json` | Shuttle Run | 56 × 26 | Two faster platforms at different heights, a spiked island and a two-ledge climb between, over the void. |
| 21 | `21-zigzag.json` | Zigzag | 54 × 30 | Switchbacks: nine ledges right and up, then back left and up, over a spiked floor to an exit high above the start. |
| 22 | `22-relay-heights.json` | Relay Heights | 56 × 28 | A low button lets one through the door, a high button (after a climb over spikes) lets the other follow, then boost up a wall. |
| 23 | `23-lift-shaft.json` | Lift Shaft | 56 × 30 | Two lifts chained up the level, a spiked ledge and a climb between, a spiked top ledge. |
| 24 | `24-canopy.json` | Canopy | 58 × 28 | Starting high: two platforms (the second faster) over the void, a spiked island and a climb, then a stepped descent. |
| 25 | `25-spire.json` | Spire | 56 × 30 | Boost up a wall, climb, take a lift, boost up a second wall with the roles swapped, hop to the exit. |
| 26 | `26-crosswinds.json` | Crosswinds | 60 × 26 | Fast platforms (3 s round trips): a climb, a fast platform at height, a spiked island, a drop to the exit pillar. |
| 27 | `27-machinery.json` | Machinery | 58 × 30 | A button relay through the door with each player taking the lift up alone in turn, a platform, a boost up the wall. |
| 28 | `28-freight.json` | Freight | 60 × 28 | Start stacked: carry the partner up three steps, drop off at a low tunnel and crawl through, a platform, a lift, a spiked top ledge. |
| 29 | `29-summit.json` | Summit | 60 × 30 | Bottom-left to top-right: ledges over spikes, a boost, a fast platform, a lift, a spiked ledge and a last boost onto the summit. |
| 30 | `30-finale.json` | Finale | 60 × 30 | Everything: a button relay and lifts in turn, a fast platform, a boost, then a switchback climb back left to the exit high above the start. |

Their scripted solutions are written as step-by-step plans in `test/planSolvers.js` (walk, hop, ride, lift, boost, press a button, drop off), from the building blocks in `test/solverKit.js`; `test/progress.test.js` plays every one in the real physics, without dying. `test/newLevels.test.js` checks the brief: every new level is bigger than any of levels 1-15; every one is played on at least 4 heights spread over at least 4 tiles (most old levels are played on one); most have moving platforms or lifts; and the last five are bigger, more vertical and take longer than the first five, with the Finale the longest. Replaying the recorded solutions of levels 16, 23 and 30 as key presses in the browser completed them on exactly the same step as in Node.

Design rules the levels keep, found while building them: no stopping place right beside a spike or an edge; when rising, gaps of at most 2 tiles (3 is the physical limit, too tight to be fair); near hazards the players move one at a time; lifts are 3 tiles wide and stop a tile above their arrival ledge, so riders can step off before it sinks; nothing overhead in a jump's path.

## Square sizes in the levels (US-2.5)

The pair can pick same-size squares, or one big and one small (docs/movement.md). Every level can be solved with every choice. `test/sizeLevels.test.js` plays every level's scripted solution with P1 big / P2 small and with P1 small / P2 big, without dying; `test/progress.test.js` does the same with same-size squares.

**Rebalancing levels 1-30:** no map needed changing. The big square keeps the regular collider and the regular jump, so nothing that fit before stops fitting. The small square jumps higher, so no gap or wall becomes impossible. The fixes were in the scripted solutions, which now play the way a small square needs:
- A small square lets go of jump early when hopping spikes, or its higher, faster jump lands in the next spikes.
- Stacked starts put the top square right on its partner.
- On a lift, a small square stands centred in its slot, clear of its partner.
- Near hazards the players cross one at a time. In 08 Doors and 09 Gauntlet a faster small square would otherwise catch up with its partner mid-hop and be knocked into the spikes.

**Levels 31-33** are built on what sizes change. Each has a shortcut for a big and small pair that plays to its sizes, and a way for same-size squares (or the other way round). They come after the Finale, so saved progress carries on to them.

| # | File | Name | Size | What it asks of the pair |
|---|---|---|---|---|
| 31 | `31-big-and-small.json` | Big and Small | 50 × 22 | A button on a ledge 3 tiles up opens the door. The small square hops up alone (100 px); a big or same-size square can't (80 px), so same-size squares boost. A button past the door lets the ledge-holder follow, then spikes and a 4-tile wall to boost and pull up, either way round. |
| 32 | `32-whos-on-top.json` | Who's on Top | 52 × 24 | A 5-tile block with a button on top that opens a tunnel door at its base. Only the small square boosted off the big one gets up there (182 px; big on small 144, same size 152), and it opens the tunnel for its partner. The long way round, for every pair: a slow lift to a walkway, and a hop down onto the block. |
| 33 | `33-heavy-lifting.json` | Heavy Lifting | 54 × 26 | Two lifts one tile wide, up cliffs too tall to climb. The bottom square carries its partner on, and the pair rides up stacked (or they take turns). Between the lifts there is a spike, and only the big square carries its partner over it in one hop. Other pairs split up, hop one at a time and stack again. |

`test/sizeLevels.test.js` checks each rule in the level, against every takeoff point. In 31, the small square reaches the ledge alone and a big or same-size square never does. In 32, only small-on-big reaches the top of the block. In 33, the big carrier gets its rider over the spike, and a same-size or small carrier never does. With sizes, the scripted solutions of 32 and 33 take the shortcut and finish sooner than with same-size squares. Replaying them as key presses in the browser (31 P1 small, 32 P1 big and same size, 33 both ways round) completed on exactly the same step as in Node.

Rules these levels add: a lift one tile wide sits in a hole one tile deep, flush with the floor at the bottom. The carrier walks on as it arrives: a lift waits for anything in its way, so nobody can wait over the hole. The scripted solutions in `test/planSolvers.js` choose their steps by size (`bySize`), and add `boostUp` (a boost without the pull-up), `stack` (climb on from either side) and `liftCarry`.

## Level select (US-4.6)

Open the level grid from the title or lobby with **L** or by clicking the `level select: L` label. The grid (`src/scenes/LevelSelectScene.js`, rules in `src/levels/LevelSelect.js`) shows the levels in pages of 5 × 3, so 33 levels make three pages (the third holds levels 31-33); the page shown is the one with the selected level, with `page 1 / 3` above the grid and arrows beside it:

- **Locked** levels have a terrain-colored border, a padlock and a `locked` label; they can be highlighted but not launched.
- **Unlocked** levels have an exit-colored border and `open`; **completed** levels also show a filled bar and `completed`.
- The selected cell has a thick exit-colored border and corner marks; the line below the grid names it and its state, or says it is locked.

Controls: `← →` / `A D` or stick/d-pad left/right choose (wrapping through the whole list, so moving on from the last level of a page shows the next page); `Q` / `E`, `Page Up` / `Page Down` or clicking the arrows beside the grid change page, keeping the place on the grid; `S` / `↓` down moves a row; jump (`W`, `↑`, gamepad A) or `Enter` / `Space` / clicking an unlocked cell launches; `Esc` / `Backspace` / gamepad Back or Start returns to the title or lobby where the grid was opened; `C` or clicking the palette label changes palette. Launching fills any empty player slots with free keyboard halves without replacing assigned gamepads.

Completing a level launched from the grid saves progress/unlocks the next level and shows the complete screen with a prompt to return to level select (US-6.3); quitting via the pause menu (US-6.2) also returns to the grid. `?levels` in the URL opens the level select directly (development shortcut). `test/levelSelect.test.js` covers the grid states, selection/navigation, pages (15 a page, moving on across a page, changing page, up and down staying on the page), locked launch refusal and slot filling. Browser check: `?levels` showed `page 1 / 2` with levels 1-15; `E` showed page 2 with levels 16-30; the left arrow went back; `→` from level 15 showed page 2 with level 16 selected. With levels 31-33 added and levels 1-30 completed, the grid opened on `page 3 / 3` with level 31 open and 32-33 locked.
