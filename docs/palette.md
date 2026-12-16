# Stack: Palettes

The palettes for US-5.1 (minimal visual style) and US-5.6 (palette choice). Everything in the game is drawn in flat colors from the active palette, with no textures or gradients. The palettes are defined once in `PALETTES` in `src/config.js`, and the first one is the default. A test (`test/palette.test.js`) fails if game code uses any color outside the palettes. Debug drawing is exempt.

## Palettes

| Palette | Background | Terrain | Player 1 | Player 2 | Exit | UI text |
|---|---|---|---|---|---|---|
| Night (default) | `#0b0c0f` | `#5a6170` | `#ffc53d` | `#6ec6ff` | `#f5f3ee` | `#e6e6e6` |
| Paper | `#f4f1ea` | `#1a1c21` | `#e8590c` | `#1971c2` | `#8a8178` | `#1a1c21` |
| Forest | `#0a120f` | `#4c6a5c` | `#ffb86b` | `#7cc8ff` | `#f3f6ee` | `#e3ebe6` |
| Dusk | `#120e1a` | `#6a5f82` | `#ffc46b` | `#8ec5ff` | `#f7f7f2` | `#ece6f5` |

Each palette has six roles:
- **Background:** empty space, and the page around the game.
- **Terrain:** solid tiles (walls, floors, platforms).
- **Player 1 and player 2:** each player's square, and the swatch next to their label.
- **Exit:** the exit zone (US-4.1).
- **UI text:** all text, including the player labels.

Paper is the only light palette. Night, Forest and Dusk are dark.

## Switching palettes

Click the `palette: <name> [C]` label in the top-left corner, or press **C**, to switch to the next palette. The choice is saved in the browser's `localStorage` (key `stack.palette`, stored by palette name), so the game starts with it next time. If storage is unavailable, switching still works but the choice isn't remembered. The code is in `src/render/PaletteStore.js`, and `GameScene.applyPalette` recolors the game.

To add a palette, add an entry to `PALETTES`, run `npm test`, and run `npm run palette` to see how it measures.

## Criteria

Every palette must meet these criteria. `test/palette.test.js` checks all of them, using the shared definitions in `src/render/paletteCriteria.js`.

1. **Contrast** uses the WCAG 2 contrast ratio:
   - UI text against the background: at least **4.5:1** (the normal-text requirement).
   - Terrain, both players, and the exit against the colors they sit next to (background and terrain): at least **3:1** (the requirement for graphics needed to understand the content).
2. **The two players must be clearly different, including for color-blind players.** Color difference is measured as distance in the OKLab color space, where about 0.02 is just noticeable. The worst case across normal vision and simulated protanopia, deuteranopia and tritanopia (Machado et al., 2009) must be at least **0.15**.
3. **The exit can't be mistaken for a player.** The same worst-case distance from each player must be at least **0.1**.

The colors can't all have 3:1 contrast against each other, because there isn't enough range between black and white for that. So the two players are told apart by hue, plus a small brightness difference. Every palette pairs a warm player 1 (yellow or orange) with a blue player 2, because that pairing stays distinct across all three types of color blindness. Other pairings tried, such as salmon with cyan or orange with mint, failed criterion 2. As well as color, each square carries its player's marker shape cut out in the palette background color: player 1 a circle, player 2 a triangle (T-5.5.1).

## Measurements

Generated with `npm run palette`. Run it again after changing or adding a palette.

| Criterion | Minimum | Night | Paper | Forest | Dusk |
|---|---|---|---|---|---|
| UI text / background | 4.5:1 | 15.67:1 | 15.11:1 | 15.63:1 | 15.59:1 |
| Terrain / background | 3:1 | 3.15:1 | 15.11:1 | 3.18:1 | 3.24:1 |
| Player 1 / background | 3:1 | 12.39:1 | 3.17:1 | 11.14:1 | 12.11:1 |
| Player 2 / background | 3:1 | 10.42:1 | 4.45:1 | 10.45:1 | 10.49:1 |
| Player 1 / terrain | 3:1 | 3.94:1 | 4.76:1 | 3.50:1 | 3.74:1 |
| Player 2 / terrain | 3:1 | 3.31:1 | 3.39:1 | 3.28:1 | 3.24:1 |
| Exit / background | 3:1 | 17.64:1 | 3.39:1 | 17.38:1 | 17.71:1 |
| Exit / terrain | 3:1 | 5.61:1 | 4.46:1 | 5.46:1 | 5.47:1 |
| Player 1 / player 2 | 0.15 | 0.229 | 0.244 | 0.197 | 0.196 |
| Exit / player 1 | 0.1 | 0.154 | 0.111 | 0.167 | 0.160 |
| Exit / player 2 | 0.1 | 0.167 | 0.125 | 0.163 | 0.171 |
| Player 1 / player 2 (brightness only) | none | 1.19:1 | 1.40:1 | 1.07:1 | 1.15:1 |

The distance rows show the worst case across normal vision and the three simulated color vision deficiencies.

## Rendering rules

- **Flat rectangles only:** no textures, gradients, outlines or shadows. Terrain and squares are solid rectangles in their palette color. A wobbling top square (US-2.4) is still a flat rectangle, drawn rotated. With multisampling off, its diagonal edges stay in the palette: a browser check with it tilted at −5.9° and 15.7° found no other colors. Its warning flash alternates between two palette colors, its own and the exit color.
- **Player colors only on shapes, never on text:** player colors meet 3:1 (enough for shapes) but not always 4.5:1 (needed for text). On Paper, player 1's orange is only 3.17:1 against the background. So all text uses the palette's UI text color, and each player label has a small square swatch in the player's color.
- **Whole pixels:** squares are drawn at whole-pixel positions (`SquareView`). At fractional positions the edge pixels blend with the background into colors outside the palette. A browser check of the play area found 128 blended pixels per frame on moving squares before snapping and 0 after, in every palette. HiDPI rendering multiplies logical pixels by the integer `RENDER_SCALE`, so whole logical pixels stay whole backing-store pixels.
- **Merged terrain:** solid tiles are merged into as few rectangles as possible before drawing (`mergeTiles`, `TerrainView`). Level 02 Stack's terrain draws as a handful of rectangles rather than one per tile, so there are no seams between tiles when the camera zooms.
- **No multisampling** (`antialiasGL: false`): the camera zooms to fractional scales (US-5.3), and multisampled edges blended into colors outside the palette (5,722 pixels at zoom 0.6). Without it, every pixel of the level is a palette color at any zoom. See [camera.md](camera.md).
- **Markers and ropes are rectangles too:** the exit door, the checkpoint flags and the `exit n/2` counter use the exit color (the counter uses the UI text color); the knob on the door is cut out in the background color. The pull-up rope, the raised checkpoint pennants and the restart bar are a player's own color, drawn as horizontal and vertical bars only, so they stay on whole pixels.
- **Hazards (US-4.5):** spikes and doors are drawn in the exit color (door openings in the background color), pressure button plates in the exit color, and moving platforms as terrain-colored slabs with an exit-colored top stripe. No extra colors are introduced (`render/HazardView.js`).
- **Draw order** (`src/render/depth.js`): terrain, then hazards, then the exit and checkpoint markers, then ropes, then squares and their restart bars, then the debug overlay's outlines. Those are drawn by the world camera. Fixed on screen above them: the bars, UI text, banners and the debug text.

## History

- The placeholder palette used before Night (`#1b1d23` background, `#3a3f4b` terrain) failed criterion 1: terrain against the background was only 1.60:1, so level layouts were faint.
- When palette switching was added, the player labels were drawn in the player colors. On Paper that text failed the 4.5:1 text requirement, so labels switched to the UI text color with a colored swatch.
