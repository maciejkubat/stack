# Stack: Camera and Screen Layout

The shared camera for US-5.3: one view that keeps both squares on screen. The framing math is in `src/render/camera.js` (pure JS, tested), the Phaser side in `src/render/CameraRig.js`, and the settings in `CAMERA` and `HUD` in `src/config.js`.

## Screen layout

| Part | Where | What |
|---|---|---|
| Top bar | y 0 to 28 | The controls, in one line (the debug overlay is still on `` ` ``) |
| Level | y 28 to 512 (960 × 484 px) | Drawn by the world camera, which pans and zooms |
| Bottom bar | y 512 to 540 | Each player's marker and device, and the palette button on the right |

The level has the space between the bars to itself, so the hints never cover the level. Before, they were drawn over it and overlapped the terrain on Low Ceiling.

Two Phaser cameras draw the scene. The **world camera** draws the level, panned and zoomed. The **UI camera** draws the bars, text, the exit's `exit n/2` label and the level-complete banner, fixed at 1:1, so text stays the same size at any zoom. An object's depth decides which camera draws it: from `SCREEN_DEPTH` (`src/render/depth.js`) up, it is fixed on screen. Below that, it is part of the level. Views don't need to know about cameras.

## Framing

Each frame (`frameView`):

1. **The box (T-5.3.1):** the smallest rectangle around both squares, as drawn.
2. **The zoom (T-5.3.2):** the zoom that fits the box with padding around it: 160 px to the sides and 96 px above and below (`CAMERA.padding`), so you can see where you're going. It is limited:
   - never closer than **1:1** (`maxZoom`), so squares are never blown up past their 32 px;
   - never further out than **0.5** (`minZoom`), where squares are 16 px (crisp, since the game renders at the screen's full resolution);
   - never further out than it takes to show the whole level, since zooming out past that would only show more empty space.
3. **Clamped to the level (T-5.3.3):** the view is moved so nothing outside the level shows. If the level is smaller than the screen along one axis, the level is centred along it.

The camera then eases toward that view (`followView`). It covers about 63% of the distance in 0.12 s when panning (`panTime`) and in 0.3 s when zooming (`zoomTime`). The easing is frame-rate independent, and it lands exactly on the target once within a hair of it, so a camera at rest sits at exactly 1:1. It jumps straight to the squares when a level starts or is reset.

**Both squares always in view:** easing lags behind fast movement. Falling at full speed, a square would get 11 px past the bottom of the screen. So after easing, the camera zooms out and moves just enough to keep both squares fully on screen (`keepInView`). The one exception: a square that has fallen out of the level, during the moment before it respawns.

The camera only affects drawing. It follows the drawn positions and the frame time, never the physics, so the game stays deterministic.

## The readable limit

**Levels fit within a limit that keeps squares readable:** every level must fit on screen at the minimum zoom, so the camera can always show both squares wherever they are. That is at most **60 × 30 tiles** (`MAX_LEVEL_TILES` in `src/levels/format.js`, worked out from the screen size and `minZoom`), and `validateLevel` rejects bigger maps. (It was 50 × 25 at a minimum zoom of 0.6; it was raised to make room for the bigger levels 16-30.) Levels 1–5 are 30 × 16 tutorial rooms. Levels 6–15 are larger (44–50 tiles wide, 18–25 tall), and levels 16–30 larger still (52–60 wide, 24–30 tall; Summit and the Finale are the full 60 × 30), so the camera pans and zooms out to keep both squares framed as they cross them.

## Crisp drawing at any zoom

Zooming draws rectangles at fractional screen positions. With WebGL's multisampling on, their edges blended into colors outside the palette, about 5,700 pixels at zoom 0.6. Multisampling is off (`antialiasGL: false` in `src/main.js`), so edges stay hard and every pixel of the level is a palette color at any zoom. Text is drawn by the UI camera at 1:1, so it is unaffected.

### HiDPI / Retina text

On HiDPI displays (for example Chrome on macOS with a Retina screen), a 960 × 540 canvas scaled to fit the window blurs small text. `RENDER_SCALE` in `src/config.js` sizes the canvas backing store for the display's pixel density (capped at 4×), and every camera zooms by that factor while game code keeps using logical 960 × 540 coordinates. Text objects set `resolution: RENDER_SCALE`, so their offscreen canvases are rendered at the same density instead of being upscaled. `CameraRig` scales viewports and `toScreen` / `isOnScreen` for the same factor so the HUD and level stay aligned.

## Checks

`test/camera.test.js` covers:

- **The box:** either order, and Phaser rectangles as input.
- **Zoom:** 1:1 when close together; zooming out steadily as the squares part, with both always in view and the padding kept; the minimum zoom; and never further out than the whole level, so a small level is centred at 1:1.
- **Clamping:** nothing outside the level shows, even with squares in the corners.
- **Easing:** frame-rate independent smoothing that settles on the target and lands on it exactly.
- **Keeping both in view:** both squares stay on screen through a cross-level teleport and a full-speed fall. Without `keepInView`, the fall test fails by 11 px.
- **The size limit:** 60 × 30 tiles. `test/validateLevel.test.js` checks that the validator rejects 61 × 30 and 60 × 31.

Browser checks (Big, Night palette, play area sampled between the bars):

| Moment | Zoom | Both in view | Off-palette pixels |
|---|---|---|---|
| Together at the start | 1 | yes | 0 |
| Mid-ease, just after player 2 was moved to the top platform | 0.68 | yes | 0 (1,154 with multisampling on, and both squares off screen before `keepInView`) |
| Settled, far apart | 0.6, the whole level | yes | 0 (5,722 with multisampling on) |
| Back together | 1 | yes | 0 |

In every case, the bars, hints, `exit 0/2` label, level-complete banner and debug text stayed fixed and full size. The debug overlay's tile outlines and boxes zoomed with the level. Replaying the whole run (Pits, Low Ceiling, The Wall, The Gap, then back to the start) went through every level with both cameras in place after each restart.

## Known limitations

- **Above the top edge:** squares can jump above the top of the map, which counts as empty. The camera doesn't follow them there, since that would show outside the level. Levels so far have a solid top row.
- **Small text at 0.6:** the hint text in the top bar is 13 px whatever the zoom, but in-level marks (flags, the rope, the restart bar) shrink with it.
