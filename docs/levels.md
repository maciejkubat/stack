# Stack: Level Format

Levels for US-7.3 (level format and editor workflow). Each level is one JSON file in `levels/`, with the map drawn as text, so a level can be made in any text editor. The format constants are in `src/levels/format.js`.

## Format

```json
{
  "format": 1,
  "name": "Sandbox",
  "map": [
    "##############################",
    "#............................#",
    "#.1.2.....###.....C.......EE.#",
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

1. Create `levels/<name>.json`, for example by copying `levels/sandbox.json`. The file name (without `.json`) is the level's id.
2. Draw the map with the legend above.
3. Run the game (`npm run dev`) and open `http://localhost:5173/?play&level=<name>`. `?play` skips the lobby with both players on the keyboard. Add `&debug` to see tile outlines, the exit zone (magenta) and checkpoints (green).
4. Save the file to reload the game with your changes.
5. Run `npm run levels` to check every level, and `npm test` before committing. A test fails if any file in `levels/` is invalid.

New files in `levels/` are picked up automatically (`src/levels/index.js` bundles them all). To make a level part of the run, add its name to `LEVEL_ORDER` (see [Level order](#level-order-and-completing-a-level)). Without `?level`, the game plays the first level in the run.

## Level order and completing a level

The run is the list `LEVEL_ORDER` in `src/levels/progress.js`: Pits (`pits`), Low Ceiling (`ceiling`), The Wall (`wall`), The Gap (`gap`), then Hazards (`hazards`), Sandbox (`sandbox`) and Big (`big`, the camera test). Every file in `levels/` is in the list (checked by `test/progress.test.js`), so each level is played in order.

- **In the exit:** a square counts as in when its center is inside the exit zone and it is standing (on the floor or on its partner), so jumping through the zone doesn't count. A stack standing in the exit counts as both in.
- **Complete:** when both squares are in at once (`isLevelComplete`). The game freezes and shows a banner, "<level>: complete!" with the next level's name, and 1.5 s later the next level starts (`LEVEL_FLOW.completeDelay` in `src/config.js`).
- **The end of the run:** after the last level the banner says "All levels complete!", and 4 s later the game goes back to the title (`LEVEL_FLOW.allDoneDelay`, US-6.1). A level opened with `?level=` that isn't in the run is followed by the first level.

Saving progress is T-4.3.5, and the full level-complete screen is US-6.3.

## Restart, falling out and checkpoints (US-4.4)

The code is in `src/gameplay/restart.js` and `src/gameplay/respawn.js`, and the settings in `RESTART` in `src/config.js`.

- **Restart:** either player holds their restart button (R, Backspace, or Back) for 0.5 s (`RESTART.holdTime`) and the level resets: both squares back at their spawns, checkpoints forgotten. A tap does nothing, so a stray press can't wipe out the pair's progress. After a restart the button must be let go before it counts again, so holding on doesn't restart over and over. If both hold, it restarts once.
- **Checkpoints are per square:** a square standing at a flag (on the ground, touching its tile) makes it *its* checkpoint, the last one it stood at. Jumping past a flag doesn't count. Per square, so a square can't skip a challenge by respawning at a flag only its partner has reached: in a level like The Gap, the first across would otherwise bring the other over for free.
- **Falling out:** a square whose top is 32 px below the bottom of the map (`RESTART.fallMargin`) has fallen out. It respawns at its checkpoint, standing still. If it hasn't reached one yet, the level resets for both, which is always a safe place to start again from.
- **Where it respawns:** on the flag's tile. If the partner is standing there, on top of the partner; if that is blocked too, beside the flag, else the first free spot above it.

Place checkpoints where both squares will pass, after a part of the level you wouldn't want to replay. The level **Pits** (`?play&level=pits`, now the first in the run) has a checkpoint between two pits.

## Hazards (US-4.5)

Full details are in [hazards.md](hazards.md). In a level file:

- **Spikes:** put `^` in the map. They are empty tiles with a hazard: a square that overlaps one dies exactly like falling out (respawns at its own checkpoint, or resets the level if it has none).
- **Pressure buttons and doors:** put `B` for a button (in an empty tile directly above `#`) and `D` for a door tile. Doors are solid until any button has a grounded square standing on it. With two buttons (one either side of a door, for example), either one holds the doors open; this lets the pair split up: one holds a button while the other goes through, then the second holds a button on the far side. A door stays open while a square overlaps its tile, so it never closes on a player.
- **Moving platforms:** add a `platforms` list. Each platform is `{ "x": col, "y": row, "w": tilesWide, "dx": tilesRight, "dy": tilesDown, "period": seconds }`, with optional `"phase": 0..1`. It starts at the top-left tile `(x, y)`, moves back and forth to `(x + dx, y + dy)`, and takes `period` seconds for one full round trip. It eases in and out at both ends, carries whole stacks standing on it, and counts as ground but not as a partner (normal jump height, no wobble). If a square stands in its way, the platform waits rather than overlapping it.

`levels/hazards.json` has all four hazards and is part of `LEVEL_ORDER` after The Gap; it can also be opened directly with `?play&level=hazards`. Add hazards to real levels in T-4.3.3.

### Checks

`test/restart.test.js` covers the hold: the exact step it fires on, either player, a tap or early release doing nothing, no repeat while held on, and one restart when both hold. `test/respawn.test.js` runs the real physics: a square falling after standing at a flag respawns there standing still, one that never reached a flag resets the level (also in The Gap), only standing at a flag counts, the last flag wins, each square has its own, respawning on top of or beside a partner, both falling at once, and links with the partner (drop-off, pull-up, pass-through) undone. It also checks that the Pits level is fair: a square can run and jump both pits alone.

Browser checks, with real key presses:

- **Restart:** holding R for 0.25 s showed the bar half full and moved nothing, and letting go did nothing. Holding again reset the level 485 ms after the key went down. Still holding R afterwards, player 2 walked away and the level didn't reset again.
- **Respawn (Pits):** player 2 walked past the flag, which raised a pennant in player 2's color, fell out of the second pit at x 634, and came back standing on the flag at (416, 448).
- **Reset on a fall:** player 1, with no checkpoint, walked into the first pit. The level reset: both squares back at their spawns and the flag lowered again.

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

- the file is a JSON object with only the fields `format`, `name` and `map` (so a typo like `nmae` is caught)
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

`test/levelFormat.test.js`, `test/loadLevel.test.js` and `test/validateLevel.test.js` cover the legend, the sandbox conversion (same terrain and spawn positions as the old hard-coded sandbox), loading (tile map, spawns, exit, checkpoints), and each validation rule with its exact message.

Browser checks in the running game: the sandbox loads from its file, with the exit and checkpoint marked in the debug overlay. A new file added to `levels/` while the game was running was playable straight away with `?level=`, including stacked spawns (`2` above `1`), which start the players as a stack. A broken file showed its five problems on screen, an unknown name listed the existing levels, and a JSON syntax error showed Vite's overlay naming the file and position.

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

## Test levels (US-4.2)

Three levels, each built around one idea. `test/testLevels.test.js` checks in the real physics that each can be solved by the pair, and that it needs the intended move. The scripted solutions are in `test/levelSolvers.js`. `test/progress.test.js` checks that each solution completes its level by the US-4.1 rule, and not before both squares are in.

| Level | File | The obstacle | Solution | What the tests prove |
|---|---|---|---|---|
| The Wall | `wall.json` | A 4-tile wall, the exit on top | Player 2 stands against the wall, player 1 climbs on and jumps off boosted onto the top, steps back from the edge and reaches down, and player 2 jumps against the wall to be pulled up | Solved together. Neither player gets up alone in any of about 160 run-and-jump attempts each. Without the pull-up, player 2 can't follow. |
| The Gap | `gap.json` | A 3-tile bottomless pit, the far side 3 tiles higher | As The Wall, from the pit's edge: player 1 boosts across, then player 2 takes a run-up, jumps into the far wall and is pulled up | Solved together. Neither player gets across alone in any of about 130 attempts each. Walking into the pit falls out of the level. |
| Low Ceiling | `ceiling.json` | The players start stacked, and the only way on is a 1-tile-high tunnel | Player 2 drops off (down + jump), then both walk through | Solved after a drop. A stack walking in never gets inside the tunnel: the top is scraped off at its mouth. |

Browser check: each solution's inputs were recorded from the Node simulation and replayed as key presses in the running game (`?play&level=<name>`). All three ended with both squares in the exit, at exactly the same positions as in Node, down to the last decimal.

Run check: replaying all three solutions in a row from `?play`, each level completed, showed its banner and loaded the next (ceiling, wall, gap), and after the all-done banner the run started over at ceiling, with the counter back at `exit 0/2` each time.

Play one directly with `?play&level=wall`, `?play&level=gap` or `?play&level=ceiling`. Choosing levels in the game is US-4.6.
