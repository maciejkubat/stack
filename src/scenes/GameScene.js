import Phaser from 'phaser';
import { JUMP, MOVEMENT, PHYSICS, VIEW } from '../config.js';
import { createDismountState } from '../gameplay/dismount.js';
import { createJumpState, jumpParams } from '../gameplay/jump.js';
import { liveDerived } from '../gameplay/liveTuning.js';
import { isCarrying, isOnPartner } from '../gameplay/stacking.js';
import { measureFeel, movementParams } from '../gameplay/movement.js';
import { updatePlayers } from '../gameplay/players.js';
import { cssColor } from '../render/color.js';
import { FixedStepLoop } from '../physics/FixedStepLoop.js';
import { World } from '../physics/World.js';
import { createBody } from '../physics/Body.js';
import { DebugOverlay } from '../debug/DebugOverlay.js';
import { InputDebug } from '../debug/InputDebug.js';
import { DEFAULT_LEVEL, LEVEL_FILES } from '../levels/index.js';
import { LevelError, parseLevel } from '../levels/validateLevel.js';
import { DEPTH } from '../render/depth.js';
import { drawMarker } from '../render/markers.js';
import { SquareView } from '../render/SquareView.js';
import { TerrainView } from '../render/TerrainView.js';

// Text color comes from the palette (see applyPalette).
const TEXT_STYLE = { fontFamily: 'monospace', fontSize: '13px' };

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  create() {
    const params = new URLSearchParams(window.location.search);
    this.palettes = this.registry.get('palettes');

    // ?level=<name> picks a level file from levels/.
    this.level = this.loadChosenLevel(params.get('level') || DEFAULT_LEVEL);
    if (!this.level) return;
    const { tileMap } = this.level;
    this.terrainView = new TerrainView(this, tileMap, this.palettes.current.terrain);

    // Settings re-derived whenever they change, so they can be tuned live
    // from the browser console (window.stack in main.js).
    const dt = 1 / PHYSICS.stepHz;
    const warn = (what) => (error) => console.warn(`${what} settings not applied: ${error.message}`);
    this.tuning = {
      movement: liveDerived(
        MOVEMENT,
        (s) => {
          const params = movementParams(s);
          return { params, feel: measureFeel(params, dt) };
        },
        warn('Movement'),
      ),
      jump: liveDerived(JUMP, (s) => jumpParams(s, dt), warn('Jump')),
    };

    const jump = this.tuning.jump();
    this.world = new World({ tileMap, gravity: jump.gravity, maxFallSpeed: jump.maxFallSpeed });
    this.playerBodies = [];
    this.jumpStates = [];
    this.dismountStates = [];
    this.squareViews = [];
    this.spawnPlayers();

    this.createInput();

    this.loop = new FixedStepLoop({
      stepMs: 1000 / PHYSICS.stepHz,
      maxStepsPerFrame: PHYSICS.maxStepsPerFrame,
      onStep: (dt) => this.step(dt),
    });

    this.debug = new DebugOverlay(this, {
      world: this.world,
      loop: this.loop,
      inputLines: () => [...this.inputDebug.lines(), ...this.movementLines()],
      level: this.level,
    });
    this.debug.setVisible(params.has('debug'));
    this.input.keyboard.on('keydown-BACKTICK', () => this.debug.toggle());

    this.uiTexts = [
      this.add
        .text(VIEW.width - 40, 40, 'move: A D / ← →   jump: W / ↑   drop off: S+W / ↓+↑   reset: R / Bksp   debug: `', TEXT_STYLE)
        .setOrigin(1, 0)
        .setDepth(DEPTH.ui),
    ];
    this.createPlayerBar();
    this.createPaletteButton();
    this.applyPalette(this.palettes.current);

    // Debug: ?warp=N fast-forwards N physics ticks at startup.
    const warp = Number(params.get('warp')) || 0;
    for (let i = 0; i < warp; i++) this.loop.advance(this.loop.stepMs);
  }

  // The input manager is shared with the lobby, which filled the player
  // slots. Started directly (?play), both players get the keyboard.
  createInput() {
    this.playerInput = this.registry.get('playerInput');
    if (this.playerInput.slots.devices.every((d) => d === null)) {
      this.playerInput.assignKeyboardDefaults();
    }
    this.inputDebug = new InputDebug(this.playerInput);
  }

  // Shows which device controls each player.
  createPlayerBar() {
    // Label text uses the UI text color (player colors can be too light for
    // text on some palettes); the player's marker in their color marks it.
    this.playerMarkers = this.add.graphics().setDepth(DEPTH.ui);
    this.playerLabels = this.playerInput.players.map((_, i) =>
      this.add.text(56 + i * 300, VIEW.height - 22, '', TEXT_STYLE).setDepth(DEPTH.ui),
    );
    this.uiTexts.push(...this.playerLabels);
  }

  // Click the label or press C to cycle palettes. The choice is remembered.
  createPaletteButton() {
    this.paletteButton = this.add
      .text(40, 40, '', TEXT_STYLE)
      .setDepth(DEPTH.ui)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.palettes.next());
    this.uiTexts.push(this.paletteButton);
    this.input.keyboard.on('keydown-C', () => this.palettes.next());

    const unsubscribe = this.palettes.onChange((palette) => this.applyPalette(palette));
    this.events.once('shutdown', unsubscribe);
  }

  applyPalette(palette) {
    this.cameras.main.setBackgroundColor(palette.background);
    document.body.style.background = cssColor(palette.background);
    this.terrainView.setColor(palette.terrain);
    this.squareViews.forEach((view, i) => view.setColor(palette.players[i]));
    for (const text of this.uiTexts) text.setColor(cssColor(palette.text));
    this.playerMarkers.clear();
    palette.players.forEach((color, i) => drawMarker(this.playerMarkers, i, 46 + i * 300, VIEW.height - 15, 12, color));
    this.paletteButton.setText(`palette: ${palette.name}  [C]`);
  }

  step(dt) {
    const t0 = performance.now();
    this.playerInput.poll();
    this.inputDebug.record();
    // Deferred: resetting the loop inside its own step would corrupt it.
    if (this.playerInput.players.some((p) => p.restart.pressed)) this.pendingReset = true;
    const movement = this.tuning.movement().params;
    const jump = this.tuning.jump();
    this.world.gravity = jump.gravity;
    this.world.maxFallSpeed = jump.maxFallSpeed;
    const players = this.playerBodies.map((body, i) => ({
      body,
      actions: this.playerInput.players[i],
      jumpState: this.jumpStates[i],
      dismountState: this.dismountStates[i],
    }));
    updatePlayers(players, this.world, movement, jump, dt);
    this.world.step(dt);
    this.debug.recordStep(performance.now() - t0);
  }

  spawnPlayers() {
    this.level.spawns.forEach((spawn, i) => {
      const body = this.world.addBody(createBody({ ...spawn, id: i + 1 }));
      this.playerBodies.push(body);
      this.jumpStates.push(createJumpState());
      this.dismountStates.push(createDismountState());
      this.squareViews.push(new SquareView(this, body, this.palettes.current.players[i]));
    });
  }

  resetLevel() {
    for (const view of this.squareViews) view.destroy();
    this.squareViews = [];
    this.playerBodies = [];
    this.jumpStates = [];
    this.dismountStates = [];
    this.world.removeAllBodies();
    this.loop.reset();
    this.spawnPlayers();
  }

  movementLines() {
    const signed = (v) => `${v >= 0 ? '+' : '-'}${Math.abs(v).toFixed(1).padStart(5)}`;
    const role = (b, i) =>
      this.dismountStates[i].active ? '  dismounting' : isOnPartner(b) ? '  top' : isCarrying(b) ? '  bottom' : '';
    const lines = this.playerBodies.map(
      (b, i) =>
        `P${i + 1} x ${b.x.toFixed(1).padStart(6)} y ${b.y.toFixed(1).padStart(5)}` +
        `  vx ${signed(b.vx)} vy ${signed(b.vy)}  ${b.onGround ? 'ground' : 'air'}${role(b, i)}`,
    );
    const { params: m, feel: f } = this.tuning.movement();
    lines.push(
      `move: max ${m.maxSpeed} px/s  full ${f.fullSpeed.toFixed(3)}s` +
        `  stop ${f.stop.toFixed(3)}s/${f.stopDistance.toFixed(1)}px  reverse ${f.reverse.toFixed(3)}s`,
    );
    const j = this.tuning.jump();
    lines.push(
      `jump: gravity ${j.gravity.toFixed(0)} px/s² (fall x${j.fallGravityScale})` +
        `  take-off ${j.jumpVelocity.toFixed(0)} px/s, off partner ${j.boostJumpVelocity.toFixed(0)} px/s`,
    );
    return lines;
  }

  /** The named level, or null after showing why it can't be played. */
  loadChosenLevel(name) {
    const source = `levels/${name}.json`;
    try {
      if (!(name in LEVEL_FILES)) {
        throw new LevelError(source, [`there is no such file (levels: ${Object.keys(LEVEL_FILES).join(', ')})`]);
      }
      return parseLevel(LEVEL_FILES[name], source);
    } catch (error) {
      if (!(error instanceof LevelError)) throw error;
      this.showLevelError(error);
      return null;
    }
  }

  // A broken level shows what is wrong with it instead of crashing. Saving a
  // fixed file reloads the page (Vite), which tries again.
  showLevelError(error) {
    console.error(error.message);
    const palette = this.palettes.current;
    this.cameras.main.setBackgroundColor(palette.background);
    const text = [error.message, '', 'Fix the file and save it: the game reloads.  (npm run levels checks every level.)'];
    this.add.text(40, 40, text.join('\n'), {
      ...TEXT_STYLE,
      color: cssColor(palette.text),
      wordWrap: { width: VIEW.width - 80 },
    });
  }

  update(time, delta) {
    if (!this.level) return;
    const { steps, alpha } = this.loop.advance(delta);
    if (this.pendingReset) {
      this.pendingReset = false;
      this.resetLevel();
    }

    for (const view of this.squareViews) view.render(alpha);

    this.playerLabels.forEach((label, i) => {
      const device = this.playerInput.slots.deviceFor(i);
      label.setText(`P${i + 1}: ${device ? device.label : '(empty)'}`);
    });

    this.debug.update({ delta, steps, alpha });
  }
}
