# Stack: Hazards (US-4.5)

Spikes, moving platforms, pressure buttons and doors. The gameplay code is in `src/gameplay/hazards.js`, the moving-platform physics in `src/physics/World.js`, the format in `src/levels/format.js`, `loadLevel.js` and `validateLevel.js`, and the drawing in `src/render/HazardView.js`.

## Format

| In the map | Meaning |
|---|---|
| `^` | Spikes. Non-solid; overlapping the tile kills. |
| `B` | Pressure button. Non-solid; must stand on a `#` tile so a square can stand on it. |
| `D` | Door. Solid while closed. |

Moving platforms are an optional top-level `"platforms"` list:

```json
"platforms": [
  { "x": 14, "y": 13, "w": 2, "dx": 4, "dy": 0, "period": 4, "phase": 0 }
]
```

- `x`, `y`: top-left tile at the start.
- `w`: width in tiles (height is one tile).
- `dx`, `dy`: end offset in tiles; not both 0.
- `period`: seconds for one full round trip (start → end → start).
- `phase` (optional, 0 up to 1): starting point along the trip, 0 = start, 0.5 = far end.

Validation requires integer tile coordinates, `w >= 1`, `period > 0`, `phase` in `[0, 1)`, both end footprints inside the map, and the entire swept route clear of `#` and `D` tiles. Buttons must be supported by `#`, and buttons and doors must both be present if either is (buttons open all doors in the level).

## Rules

### Spikes (T-4.5.1)

A square whose physics box overlaps a spike tile by more than the overlap epsilon dies. This uses the same rule as falling out of the level (US-4.4): the square respawns standing still at its own checkpoint, or at its own starting point if it has none; its partner is not moved, and the level is not reset. Touching only the tile edge, or being clear above it, is safe. `handleHazards` replaces `handleFalls` in the game scene and checks both falls and spikes.

### Moving platforms (T-4.5.2)

A moving platform is a kinematic body (`isPlatform: true`, id 101+) added to the world by `createHazards`. Each step, `beforeWorldStep` computes its position from a triangle wave eased with smoothstep (`f * f * (3 - 2f)`), so it eases in and out at both ends instead of reversing abruptly. The world moves it after the ordinary bodies and before recomputing contacts:

- Any body standing on it, directly or through a stack (top square on bottom square on platform), is translated by the platform's exact displacement, with collision against terrain. Upward moves handle the top of a stack first; downward moves handle the bottom first.
- A platform stopped by another body waits that step: it does not overlap the blocker, and its clock does not advance (`afterWorldStep` only advances if the platform actually moved).
- Standing on a platform counts as `onGround` and sets `groundBody` to the platform body, but `isOnPartner` / `isCarrying` ignore platform bodies. So a normal jump from a platform is 80 px, not the partner-boosted jump, and the stack wobble sees only the partner, not the platform.
- The player standing on a platform has horizontal velocity relative to it, as on a moving partner; getting off or landing converts momentum through the world's existing carrier-speed logic.
- `resetHazards` puts all platforms back at their start, resets their clocks, closes doors and re-adds platform bodies after a level reset.

### Pressure buttons and doors (T-4.5.3)

`updateDoors` runs before each physics step:

- A button is pressed while any player's body is `onGround` and overlaps its tile. Pressed buttons are stored on `level.buttons[i].pressed` for drawing.
- If any button is pressed, all doors open: their tile becomes non-solid via `tileMap.setSolid(...)`, and `door.open` is true.
- If a square overlaps a door tile when the button is released, the door stays open until the square leaves it, so it never closes on a player.
- `closeDoors` resets all buttons and doors to closed/solid at level start and on reset.

## Drawing

`HazardView` draws everything as flat shapes in palette colors only (at `DEPTH.hazards`, just above terrain and below markers/squares):

- Spikes: a row of four triangles filling the tile, in the exit color.
- Buttons: a plate in the exit color, sinking lower when pressed, with a background-color slit.
- Doors: a solid exit-colored panel with background slits when closed; an exit-colored open frame when open.
- Moving platforms: a terrain-colored slab with a 2 px exit-colored top stripe, interpolated between physics steps at whole pixels.

## Tests

`test/hazards.test.js` covers:

- Spikes: killing on overlap, respawning at a checkpoint, resetting without one, and safe edge/above contact.
- Moving platforms: ping-pong travel and timing, carrying a single square, carrying a full stack, vertical carrying without contact loss, normal (unboosted) jump height off a platform, waiting instead of overlapping a blocker, and resetting after a level reset.
- Buttons and doors: initial solid state, pressing/opening while standing on a button, blocking a square while closed, walking through while held, closing after release, staying open with a square in the doorway, and requiring `onGround`.

`test/validateLevel.test.js` and `test/loadLevel.test.js` cover the new tile symbols, the optional `platforms` list, every validation error message, and loading spikes/buttons/doors/platforms into px data and a solid-closed `TileMap`.

Levels 06–10 teach hazards and doors (`06-spikes`, `07-platform`, `08-doors`, `09-gauntlet`, `10-split`); levels 12–15 combine them with walls, tunnels and moving platforms. All are validated by `npm run levels` and tested with scripted physics solutions in `test/levelSolvers.js`.
