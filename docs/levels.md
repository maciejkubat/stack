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
  ]
}
```

| Field | Meaning |
|---|---|
| `format` | The format version. This game reads version 1. Bump it if the format changes incompatibly. |
| `name` | The level's name, shown to players. |
| `map` | One string per row of tiles, top to bottom. Every row must be the same length. Each tile is 32 × 32 px, the size of a player's square. |

## Map legend

| Character | Tile | Rules |
|---|---|---|
| `#` | Solid | Walls, floors and platforms |
| `.` | Empty | Open space |
| `1` | Player 1 spawn | Exactly one. Player 1's square starts here, top-left corner on the tile. The tile itself is empty. |
| `2` | Player 2 spawn | Exactly one, as above |
| `E` | Exit | At least two tiles, all connected (side by side or one above the other), so both squares fit. The level is won when both squares are inside the exit (US-4.1). The tiles are empty. |
| `C` | Checkpoint | Any number. Where a fallen square respawns (US-4.4). The tiles are empty. |

Any other character is an error. That keeps a typo from silently becoming empty space, and keeps characters free for future tiles such as hazards (US-4.5).

Outside the map, the columns to the left and right count as solid walls, and the rows above and below count as empty. So a square can jump above the top edge, and falls out through a gap in the bottom edge (the kill zone, US-4.4).

## Making a level

1. Create `levels/<name>.json`, for example by copying `levels/sandbox.json`. The file name (without `.json`) is the level's id.
2. Draw the map with the legend above.
3. Run the game (`npm run dev`) and open `http://localhost:5173/?play&level=<name>`. `?play` skips the lobby with both players on the keyboard. Add `&debug` to see tile outlines, the exit (magenta) and checkpoints (green); the game doesn't draw those yet (US-4.1, US-4.4).
4. Save the file to reload the game with your changes.
5. Run `npm run levels` to check every level, and `npm test` before committing. A test fails if any file in `levels/` is invalid.

New files in `levels/` are picked up automatically (`src/levels/index.js` bundles them all). Without `?level`, the game plays `sandbox`.

## Loading

`loadLevel` (`src/levels/loadLevel.js`) turns a level file into:

- `tileMap`: the solid tiles, for the physics
- `spawns`: the top-left of player 1's and player 2's squares, in px
- `exit`: the exit tiles, and the px rectangle around them
- `checkpoints`: each checkpoint's tile and px position

The game always loads through `parseLevel` (`src/levels/validateLevel.js`), which validates first.

## Validation

`validateLevel` lists **every** problem in a file, in plain words, so a broken level can be fixed in one go. Positions count from 1, as a text editor shows them. It checks that:

- the file is a JSON object with only the fields `format`, `name` and `map` (so a typo like `nmae` is caught)
- `format` is 1, and `name` is a non-empty string
- `map` is a non-empty list of strings, with every row the same width
- every map character is in the legend (the first ten unknown ones are listed, the rest counted)
- there is exactly one `1` and exactly one `2`
- the exit has at least 2 tiles, all connected side by side or one above the other (diagonal doesn't count)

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
  - map row 2, column 3: unknown tile "x" (allowed: # solid, . empty, 1 player 1 spawn, 2 player 2 spawn, E exit, C checkpoint)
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

Three levels, each built around one idea. `test/testLevels.test.js` checks in the real physics that each can be solved by the pair, and that it needs the intended move. The scripted solutions are in `test/levelSolvers.js`. A square counts as in the exit when its center is inside the exit zone; US-4.1 makes that the formal rule.

| Level | File | The obstacle | Solution | What the tests prove |
|---|---|---|---|---|
| The Wall | `wall.json` | A 4-tile wall, the exit on top | Player 2 stands against the wall, player 1 climbs on and jumps off boosted onto the top, steps back from the edge and reaches down, and player 2 jumps against the wall to be pulled up | Solved together. Neither player gets up alone in any of about 160 run-and-jump attempts each. Without the pull-up, player 2 can't follow. |
| The Gap | `gap.json` | A 3-tile bottomless pit, the far side 3 tiles higher | As The Wall, from the pit's edge: player 1 boosts across, then player 2 takes a run-up, jumps into the far wall and is pulled up | Solved together. Neither player gets across alone in any of about 130 attempts each. Walking into the pit falls out of the level. |
| Low Ceiling | `ceiling.json` | The players start stacked, and the only way on is a 1-tile-high tunnel | Player 2 drops off (down + jump), then both walk through | Solved after a drop. A stack walking in never gets inside the tunnel: the top is scraped off at its mouth. |

Browser check: each solution's inputs were recorded from the Node simulation and replayed as key presses in the running game (`?play&level=<name>`). All three ended with both squares in the exit, at exactly the same positions as in Node, down to the last decimal.

Play them with `?play&level=wall`, `?play&level=gap` and `?play&level=ceiling`. Choosing levels in the game is US-4.6, and their order is US-4.3.
