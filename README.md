# Stack

A minimalist 2D couch co-op game for exactly two players. Each player is a square: one can stand on the other to boost its jump, the bottom square carries the top one, and the pair must reach the exit together. Progress, hazards, moving platforms, pressure buttons, doors, stack wobble, square sizes (one big and one small, or the same), pause, level select and saved progress are included across 33 levels.

Built with [Phaser 3](https://phaser.io/) for rendering/input/scenes and a custom deterministic fixed-timestep physics loop (Phaser's built-in physics is not used). Vite handles development and web builds; Electron packages a desktop app.

## Requirements

- Node.js **22.12+** and npm (the Electron dev dependency requires Node 22.12+).
- A modern browser for development (Chrome, Firefox, Safari, Edge) or a gamepad.
- For desktop packaging: internet access on the first run so Electron can be downloaded/cached.

## Run

```sh
npm install
npm run dev
```

Open the printed URL, normally http://localhost:5173/.

Useful development URLs:

- `http://localhost:5173/?play` — skip title/lobby with both players on the keyboard, starting at saved progress.
- `http://localhost:5173/?play&level=06-spikes` — jump straight to a level by file id (`levels/<name>.json`).
- `http://localhost:5173/?levels` — open level select directly.
- Add `&sizes=p1-big` (or `p2-big`, `equal`) to pick the square sizes without the lobby.
- Add `&debug` to show collision boxes, velocities and step timings.
- Add `&warp=N` to fast-forward N physics ticks at startup.

## Controls

Two players can share one keyboard (left/right halves have no shared keys), or use gamepads, or mix them.

| Action | Left keyboard half | Right keyboard half | Gamepad |
|---|---|---|---|
| Move left / right | `A` / `D` | `←` / `→` | Left stick or d-pad |
| Jump | `W` | `↑` | A (Cross) |
| Drop off partner (while on top) | `S` + `W` | `↓` + `↑` | Down + A |
| Pull partner up (hold near ledge edge) | `S` | `↓` | Down / down on stick |
| Restart level (hold 0.5 s) | `R` | `Backspace` | Back / Select |
| Pause menu | `Esc` | `Enter` | Start |
| Mute / unmute music | `M` | `M` | — (or click the music label) |
| Change palette | `C` | `C` | — (or click the palette label) |
| Open level select | `L` | `L` | — (or click the level select label) |

### Menus

- **Title / Lobby:** any button joins/start a player; the lobby starts after both players join and nobody holds a button. Either player's Back/leave button leaves the lobby. In the lobby, a joined player's left/right picks the square sizes: same size, P1 big / P2 small, or P1 small / P2 big (the big square carries better, the small one jumps better; remembered between sessions).
- **Pause menu:** either player opens it with their pause button. `←` / `→` or `A` / `D` selects **Resume**, **Restart** or **Quit**; jump (`W` / `↑` / gamepad A), `Enter` or clicking confirms; pause again resumes. The simulation and gameplay input freeze while open.
- **Level select:** `←` / `→` or `A` / `D` (or stick/d-pad) chooses between the 33 levels, shown in pages of 15 (`Q` / `E`, `Page Up` / `Page Down` or the arrows beside the grid change page); `↓` moves down a row; jump/Enter/Space/click launches an unlocked level; `Esc`/Backspace/Back cancels. Completed levels unlock the next; progress is saved in browser/Electron local storage.
- **Level complete screen:** shows the level time and restart count (every restart, including restarting from a checkpoint after a death), then the options **Next level** and the way back (**Level select** when launched from it, else **Title**). `←` / `→` or `A` / `D` choose, jump or pause (`Enter`) confirms, or click an option.
- **Controller disconnect:** unplugging an assigned gamepad freezes the level and names the player who needs to reconnect; reconnecting that gamepad or pressing a button on another free device resumes.
- **Shared keyboard tips:** if a keyboard struggles with many simultaneous keys (ghosting), try another keyboard or give one player a gamepad.

## Levels

33 levels in play order are defined in `src/levels/progress.js`; level files live in `levels/` (`01-move.json` … `33-heavy-lifting.json`). Levels 1–5 are tutorial rooms (move, stack, carry, dismount, swap); levels 6–15 are larger multi-stage hazard, platform, door and combined challenges; levels 16–30 are bigger, vertical levels (ledges to jump between, moving platforms and lifts) that get harder level by level, ending with the Finale; levels 31–33 are built on the square sizes (each has a shortcut for a big and small pair, and a way for same-size squares). See `docs/levels.md` and `docs/audio.md` for design details.

## Test and checks

```sh
npm test          # Node unit/integration tests, including scripted solutions for all 33 levels, with every size choice
npm run levels    # validate every level file with plain-word error messages
npm run palette   # check palettes against contrast/color-blindness criteria
```

## Builds

### Web build (T-7.4.2)

```sh
npm run build:web
```

Outputs a self-contained static site in `dist/` (relative asset paths, so it can be hosted in any subfolder). Preview it locally with:

```sh
npm run preview
```

Deploy the contents of `dist/` to any static web host.

### Desktop build (T-7.4.1)

```sh
npm run build:desktop
```

This one command:

1. Runs the web build (`vite build` into `dist/`).
2. Stages `dist/` with `desktop/main.cjs` (an Electron window loading the built game).
3. Packages the app for the current platform/architecture using Electron Packager into `release/Stack-<platform>-<arch>/`.

Output examples:

- macOS: `release/Stack-darwin-arm64/Stack.app` — open with `open "release/Stack-darwin-arm64/Stack.app"`.
- Windows: `release/Stack-win32-x64/Stack.exe`.
- Linux: `release/Stack-linux-x64/Stack`.

The first packaging run downloads Electron for the current platform (cached by Electron Packager for later runs). Builds are unsigned; macOS may require right-click → Open the first time. `release/` and `.desktop-stage/` are ignored by git.

To run the desktop shell directly from the repo after a web build:

```sh
npm run build:web
npx electron .
```

## Project layout

| Path | What |
|---|---|
| `src/config.js` | View, physics/movement/jump/wobble/feedback constants and palettes |
| `src/physics/` | Fixed-step loop, boxes/world collision, tile maps, moving-platform kinematics |
| `src/gameplay/` | Movement, jump, stacking, dismount, pull-up, wobble, hazards, respawn, feedback, pause, completion, disconnect watch |
| `src/input/` | Keyboard halves, gamepads, player slots, action mapping, controller disconnect watch |
| `src/levels/` | Level format/loader/validator, level order, progress store, level-select rules |
| `src/render/` | Phaser views (terrain, squares, markers, hazards, camera, feedback/pause/complete/disconnect views) |
| `src/scenes/` | Title, Lobby, LevelSelect, Game scenes |
| `src/audio/` | Web Audio synthesized SFX and looping music |
| `levels/` | JSON level maps (`format: 1`) |
| `scripts/` | Level validation, palette report, desktop build script |
| `desktop/main.cjs` | Electron desktop shell |
| `test/` | Node tests and scripted level solvers |
| `docs/` | Design notes for each feature/user story |
