import Phaser from 'phaser';
import { FEEDBACK, HUD, JUMP, MOVEMENT, PHYSICS, PULL_UP, RENDER_SCALE, RESTART, VIEW, WOBBLE } from '../config.js';
import { createDismountState } from '../gameplay/dismount.js';
import { createPullState } from '../gameplay/pullUp.js';
import { createHold, updateHolds } from '../gameplay/holdButton.js';
import { createWobbleState, isWarning, wobbleParams } from '../gameplay/wobble.js';
import { clearSlots } from '../lobby/Title.js';
import { createCheckpointState, updateCheckpoints } from '../gameplay/respawn.js';
import { afterWorldStep, beforeWorldStep, createHazards, handleHazards, resetHazards } from '../gameplay/hazards.js';
import { collectFeedbackEvents, createFeedbackTracker } from '../gameplay/feedback.js';
import { createSquashState, squashOnLand, stretchOnJump, updateSquash } from '../gameplay/squash.js';
import { closePause, createPauseMenu, updatePauseMenu } from '../gameplay/pauseMenu.js';
import {
  buildCompletion,
  countRestart,
  createCompletionMenu,
  createLevelStats,
  finishLevelStats,
  tickLevelStats,
  updateCompletionMenu,
} from '../gameplay/completion.js';
import {
  createControllerWatch,
  isWaitingToReconnect,
  updateControllerWatch,
} from '../input/controllerWatch.js';
import { createJumpState, jumpParams } from '../gameplay/jump.js';
import { liveDerived } from '../gameplay/liveTuning.js';
import { playerSizes, sizeJumpParams, sizeMovementParams, spawnPositions } from '../gameplay/sizes.js';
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
import { LEVEL_ORDER, countInExit, isLevelComplete, nextLevel } from '../levels/progress.js';
import { LevelError, parseLevel } from '../levels/validateLevel.js';
import { DEPTH } from '../render/depth.js';
import { drawMarker } from '../render/markers.js';
import { SquareView } from '../render/SquareView.js';
import { TerrainView } from '../render/TerrainView.js';
import { RopeView } from '../render/RopeView.js';
import { MarkersView } from '../render/MarkersView.js';
import { HazardView } from '../render/HazardView.js';
import { RestartView } from '../render/RestartView.js';
import { PauseView } from '../render/PauseView.js';
import { DisconnectView } from '../render/DisconnectView.js';
import { CompleteView } from '../render/CompleteView.js';
import { CameraRig } from '../render/CameraRig.js';

// The wobble warning's flash: this long in each color.
const FLASH_MS = 90;

// Text color comes from the palette (see applyPalette).
const TEXT_STYLE = { fontFamily: 'monospace', fontSize: '13px', resolution: RENDER_SCALE };

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  /** @param {{ level?: string }} [data] the level to play, when moving on to the next one */
  create(data = {}) {
    const params = new URLSearchParams(window.location.search);
    this.palettes = this.registry.get('palettes');
    this.progress = this.registry.get('progress');
    this.sfx = this.registry.get('sound');
    this.music = this.registry.get('music');
    this.fromSelect = Boolean(data.fromSelect);
    this.returnScene = data.returnScene || 'TitleScene';

    // The next level when moving on; else ?level=<name>; else resume saved progress.
    const savedLevel = this.progress ? this.progress.currentLevel() : DEFAULT_LEVEL;
    this.levelName = data.level || params.get('level') || savedLevel;
    this.completed = false;
    this.completion = null;
    this.completionMenu = null;
    this.completionLeaving = false;
    this.levelStats = createLevelStats();
    this.level = this.loadChosenLevel(this.levelName);
    if (!this.level) return;
    // Music (US-5.4): base track loops everywhere; player layers play in levels.
    this.music?.setLevelActive(true);
    this.music?.start();
    this.events.once('shutdown', () => this.music?.setLevelActive(false));
    const { tileMap } = this.level;
    this.terrainView = new TerrainView(this, tileMap, this.palettes.current.terrain);
    this.cameraRig = new CameraRig(this, { w: tileMap.cols * tileMap.tileSize, h: tileMap.rows * tileMap.tileSize });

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
      wobble: liveDerived(WOBBLE, wobbleParams, warn('Wobble')),
    };
    // Each player's size (US-2.5): chosen in the lobby (or ?sizes=equal,
    // p1-big or p2-big), the same for every level. Each size has its own
    // movement and jump settings, derived live from MOVEMENT and JUMP.
    this.sizeModeId = params.get('sizes') || this.registry.get('sizes')?.mode || 'equal';
    this.sizes = playerSizes(this.sizeModeId);
    this.tuning.players = this.sizes.map((size, i) => ({
      movement: liveDerived(MOVEMENT, (s) => sizeMovementParams(s, size), warn(`Player ${i + 1} movement`)),
      jump: liveDerived(JUMP, (s) => sizeJumpParams(s, size, dt), warn(`Player ${i + 1} jump`)),
    }));

    const jump = this.tuning.jump();
    this.world = new World({ tileMap, gravity: jump.gravity, maxFallSpeed: jump.maxFallSpeed });
    this.hazards = createHazards(this.level, this.world);
    this.ropeView = new RopeView(this, this.world, PULL_UP);
    this.markersView = new MarkersView(this, this.level, TEXT_STYLE);
    this.hazardView = new HazardView(this, this.level, this.hazards);
    this.playerBodies = [];
    this.jumpStates = [];
    this.dismountStates = [];
    this.pullStates = [];
    this.checkpointStates = [];
    this.wobbleStates = [];
    this.squashStates = [];
    this.squareViews = [];
    this.spawnPlayers();

    this.createInput();
    // Controller disconnect watch (US-3.4): any unplugged player freezes the game.
    this.controllerWatch = createControllerWatch(this.playerInput.players.length);
    this.disconnectView = new DisconnectView(this, TEXT_STYLE);
    // Kept through resets, so holding on after a restart doesn't restart again.
    this.restartHolds = this.playerInput.players.map(() => createHold());
    this.restartView = new RestartView(this);
    // Pause menu (US-6.2): either player opens it; simulation freezes while open.
    this.pauseMenu = createPauseMenu(this.playerInput.players.length);
    this.pauseView = new PauseView(this, TEXT_STYLE, (option) => this.choosePauseOption(option));
    // Level-complete summary screen (US-6.3).
    this.completeView = new CompleteView(this, TEXT_STYLE, (id) => this.chooseCompletion(id));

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

    // The bars above and below the level (filled in applyPalette).
    this.hudBars = this.add.graphics().setDepth(DEPTH.hud);
    this.uiTexts = [
      this.add
        .text(
          VIEW.width - 16,
          HUD.top / 2,
          'move A D / ← →  jump W / ↑  drop off S+W / ↓+↑  pull up: hold S / ↓  restart: hold R / Bksp  pause: Esc / Enter',
          TEXT_STYLE,
        )
        .setOrigin(1, 0.5)
        .setDepth(DEPTH.ui),
    ];
    this.createPlayerBar();
    this.createMusicButton();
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
    // Buttons already down as the level starts only count once let go and
    // pressed again: Enter launches a level from level select but is also
    // player 2's pause button, and would otherwise open the pause menu at once.
    this.playerInput.poll();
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

  // Click the label or press M to mute/unmute the music.
  createMusicButton() {
    this.musicButton = this.add
      .text(VIEW.width - 230, VIEW.height - HUD.bottom / 2, '', TEXT_STYLE)
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.ui)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.toggleMusic());
    this.uiTexts.push(this.musicButton);
    this.input.keyboard.on('keydown-M', () => this.toggleMusic());
    this.updateMusicLabel();
  }

  updateMusicLabel() {
    this.musicButton.setText(`music: ${this.music?.muted ? 'off' : 'on'}  [M]`);
  }

  toggleMusic() {
    this.music?.toggleMuted();
    this.updateMusicLabel();
  }

  // Click the label or press C to cycle palettes. The choice is remembered.
  createPaletteButton() {
    this.paletteButton = this.add
      // In the bottom bar, at the right (the top bar is full of controls).
      .text(VIEW.width - 16, VIEW.height - HUD.bottom / 2, '', TEXT_STYLE)
      .setOrigin(1, 0.5)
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
    this.hudBars.clear();
    this.hudBars.fillStyle(palette.background);
    this.hudBars.fillRect(0, 0, VIEW.width, HUD.top);
    this.hudBars.fillRect(0, VIEW.height - HUD.bottom, VIEW.width, HUD.bottom);
    this.markersView.setColors(palette, cssColor);
    this.hazardView.setColors(palette);
    this.squareViews.forEach((view, i) => {
      view.setColor(palette.players[i]);
      view.setMarkerColor(palette.background);
    });
    for (const text of this.uiTexts) text.setColor(cssColor(palette.text));
    this.playerMarkers.clear();
    palette.players.forEach((color, i) => drawMarker(this.playerMarkers, i, 46 + i * 300, VIEW.height - 15, 12, color));
    this.paletteButton.setText(`palette: ${palette.name}  [C]`);
  }

  step(dt) {
    // The pause menu or a disconnected controller freezes simulation and
    // gameplay input: no fixed step runs while either is active (US-6.2, US-3.4).
    if (this.pauseMenu.active || isWaitingToReconnect(this.controllerWatch)) return;
    const t0 = performance.now();
    this.playerInput.poll();
    this.inputDebug.record();
    // A controller unplugged: pause before simulating this step (US-3.4).
    updateControllerWatch(this.controllerWatch, this.playerInput);
    if (isWaitingToReconnect(this.controllerWatch)) return;
    // Either player's pause button opens the menu instead of running this step.
    if (updatePauseMenu(this.pauseMenu, this.playerInput.players) === 'opened') return;
    // Per-level timer (US-6.3): only simulated gameplay time counts (no pause,
    // no completion screen).
    tickLevelStats(this.levelStats, dt);
    // Deferred: resetting the loop inside its own step would corrupt it.
    const restartButtons = this.playerInput.players.map((p) => p.restart);
    if (updateHolds(this.restartHolds, restartButtons, dt, RESTART.holdTime)) this.pendingReset = true;
    const movement = this.tuning.movement().params;
    const jump = this.tuning.jump();
    this.world.gravity = jump.gravity;
    this.world.maxFallSpeed = jump.maxFallSpeed;
    const players = this.playerControls();
    const stepEvents = [];
    beforeWorldStep(this.hazards, players, dt);
    updatePlayers(players, this.world, movement, jump, dt, PULL_UP, this.tuning.wobble(), stepEvents);
    this.world.step(dt);
    afterWorldStep(this.hazards);
    // Checkpoints and falling out (US-4.4).
    if (updateCheckpoints(this.level, players)) this.markersView.setCheckpoints(this.checkpointStates);
    // Falling out or touching spikes (US-4.4, US-4.5): the square that died
    // restarts from its checkpoint or its starting point; that counts as a restart.
    if (handleHazards(this.level, players, this.world, RESTART.fallMargin) === 'respawned') {
      countRestart(this.levelStats);
    }
    // Feedback (US-5.2): squash/stretch, sounds and fall-off shake.
    const feedbackEvents = collectFeedbackEvents(this.feedback, players, stepEvents);
    this.applyFeedback(feedbackEvents, dt);
    // Music layers (US-5.4): harmonize with a crossfade while stacked.
    this.music?.setStacked(this.playerBodies.some((b) => isOnPartner(b)), dt);
    this.debug.recordStep(performance.now() - t0);
  }

  /** Apply feedback events from one physics step (US-5.2). */
  applyFeedback(events, dt) {
    for (const event of events) {
      const state = event.player !== undefined ? this.squashStates[event.player] : null;
      if (event.type === 'jump') {
        if (state) stretchOnJump(state);
        this.sfx?.play('jump');
      } else if (event.type === 'land') {
        if (state) squashOnLand(state);
        this.sfx?.play('land');
      } else if (event.type === 'stack') {
        if (state) squashOnLand(state);
        this.sfx?.play('stack');
      } else if (event.type === 'fallOff') {
        this.sfx?.play('fallOff');
        // The world camera is the main camera; UI stays fixed. Phaser's shake
        // intensity scales with camera width and zoom, so take out RENDER_SCALE.
        this.cameras.main.shake(FEEDBACK.shake.duration, FEEDBACK.shake.intensity / RENDER_SCALE);
      }
    }
    for (const state of this.squashStates) updateSquash(state, dt);
  }

  spawnPlayers() {
    const starts = spawnPositions(this.level.spawns, this.sizes, this.level.tileMap.tileSize);
    this.level.spawns.forEach((spawn, i) => {
      const size = this.sizes[i];
      const body = this.world.addBody(createBody({ ...starts[i], w: size.w, h: size.h, id: i + 1 }));
      body.wobbleScale = size.wobbleScale;
      this.playerBodies.push(body);
      this.jumpStates.push(createJumpState());
      this.dismountStates.push(createDismountState());
      this.pullStates.push(createPullState());
      this.checkpointStates.push(createCheckpointState());
      this.wobbleStates.push(createWobbleState());
      this.squashStates.push(createSquashState());
      this.squareViews.push(
        new SquareView(this, body, this.palettes.current.players[i], {
          player: i,
          markerColor: this.palettes.current.background,
        }),
      );
    });
    this.feedback = createFeedbackTracker(this.playerBodies.length);
  }

  resetLevel() {
    closePause(this.pauseMenu);
    countRestart(this.levelStats);
    for (const view of this.squareViews) view.destroy();
    this.squareViews = [];
    this.playerBodies = [];
    this.jumpStates = [];
    this.dismountStates = [];
    this.pullStates = [];
    this.checkpointStates = [];
    this.wobbleStates = [];
    this.squashStates = [];
    this.world.removeAllBodies();
    resetHazards(this.hazards, this.world);
    this.loop.reset();
    this.spawnPlayers();
    this.markersView.setCheckpoints(this.checkpointStates);
    this.cameraRig.snap();
  }

  movementLines() {
    const signed = (v) => `${v >= 0 ? '+' : '-'}${Math.abs(v).toFixed(1).padStart(5)}`;
    const role = (b, i) =>
      this.pullStates[i].active
        ? '  pulled up'
        : this.dismountStates[i].active
          ? '  dismounting'
          : isOnPartner(b)
            ? `  top, lean ${Math.round(this.wobbleStates[i].lean * 100)}%${isWarning(this.wobbleStates[i]) ? ' !' : ''}`
            : isCarrying(b)
              ? '  bottom'
              : '';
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

  /** Each player's body, input and per-player state, for player control and drawing. */
  playerControls() {
    return this.playerBodies.map((body, i) => ({
      body,
      actions: this.playerInput.players[i],
      jumpState: this.jumpStates[i],
      dismountState: this.dismountStates[i],
      pullState: this.pullStates[i],
      checkpointState: this.checkpointStates[i],
      wobbleState: this.wobbleStates[i],
      movement: this.tuning.players[i].movement(),
      jump: this.tuning.players[i].jump(),
    }));
  }

  // Both squares are in the exit (US-4.1): freeze, save progress and show the
  // summary screen (US-6.3) with time, restarts and a prompt for what's next.
  completeLevel() {
    this.completed = true;
    finishLevelStats(this.levelStats);
    this.sfx?.play('win');
    if (this.progress) this.progress.complete(this.levelName);
    // The next level in the run, also when launched from level select
    // (completing this one has just unlocked it).
    let nextId = null;
    let nextName = null;
    const inRun = LEVEL_ORDER.includes(this.levelName);
    const next = inRun ? nextLevel(this.levelName) : this.fromSelect ? null : LEVEL_ORDER[0];
    if (next) {
      nextId = next;
      nextName = LEVEL_FILES[next]?.name ?? next;
    }
    this.completion = buildCompletion({
      levelName: this.levelName,
      levelTitle: this.level.name,
      stats: this.levelStats,
      fromSelect: this.fromSelect,
      nextId,
      nextName,
    });
    this.completionMenu = createCompletionMenu(this.playerInput.players);
    this.cameraRig.assignCameras();
  }

  /** Leave the complete screen with the chosen option: next level, level select, or title. */
  chooseCompletion(id) {
    if (this.completionLeaving || !this.completion) return;
    this.completionLeaving = true;
    if (id === 'next') {
      // Keep where the run came from, so the way back still leads there.
      this.scene.restart({ level: this.completion.next, fromSelect: this.fromSelect, returnScene: this.returnScene });
    } else if (id === 'select') this.returnToLevelSelect();
    else this.quitToTitle();
  }

  /** While completed: poll for the continue prompt, keep the frozen summary drawn. */
  updateCompleted(time, delta) {
    this.playerInput.poll();
    this.inputDebug.record();
    updateControllerWatch(this.controllerWatch, this.playerInput);
    if (isWaitingToReconnect(this.controllerWatch)) {
      const frozenAlpha = this.loop.accumulator / this.loop.stepMs;
      this.renderFrame(time, delta, 0, frozenAlpha, true);
      return;
    }
    const choice = updateCompletionMenu(this.completionMenu, this.completion.options, this.playerInput.players);
    if (choice) {
      this.chooseCompletion(choice);
      return;
    }
    const frozenAlpha = this.loop.accumulator / this.loop.stepMs;
    this.renderFrame(time, delta, 0, frozenAlpha, true);
  }

  /** A controller is disconnected (US-3.4): freeze and wait for reconnect. */
  updateDisconnect(time, delta) {
    closePause(this.pauseMenu);
    this.playerInput.poll();
    this.inputDebug.record();
    updateControllerWatch(this.controllerWatch, this.playerInput);
    const frozenAlpha = this.loop.accumulator / this.loop.stepMs;
    this.renderFrame(time, delta, 0, frozenAlpha, true);
  }

  /**
   * Draw the squares, a leaning top square tilted (US-2.4), flashing between
   * its color and the exit color while the wobble warning is on.
   * @param {number} alpha
   * @param {number} time ms, for the flashing
   */
  renderSquares(alpha, time) {
    const wobble = this.tuning.wobble();
    const palette = this.palettes.current;
    this.squareViews.forEach((view, i) => {
      const state = this.wobbleStates[i];
      view.render(alpha, state.lean * wobble.maxTilt, this.squashStates[i]);
      const flash = isWarning(state) && Math.floor(time / FLASH_MS) % 2 === 1;
      view.setColor(flash ? palette.exit : palette.players[i]);
    });
  }

  /** Back to the title (US-6.1), with the player slots emptied for the next pair. */
  quitToTitle() {
    clearSlots(this.playerInput);
    this.scene.start('TitleScene');
  }

  /** Back to the level grid (US-4.6), preserving the selected level and players. */
  returnToLevelSelect() {
    this.scene.start('LevelSelectScene', {
      returnScene: this.returnScene,
      selected: this.levelName,
    });
  }

  /** Run a chosen pause-menu option (US-6.2). */
  choosePauseOption(option) {
    closePause(this.pauseMenu);
    if (option === 'restart') {
      this.resetLevel();
    } else if (option === 'quit') {
      if (this.fromSelect) this.returnToLevelSelect();
      else this.quitToTitle();
    }
    // 'resume': menu closes and the simulation continues next frame.
  }

  /** Draw the current scene state, optionally with the pause overlay frozen. */
  renderFrame(time, delta, steps, alpha, paused = false) {
    this.renderSquares(alpha, time);
    this.hazardView.render(alpha);
    this.ropeView.render(this.playerControls(), this.squareViews, this.palettes.current);
    this.restartView.render(this.restartHolds, this.squareViews, RESTART.holdTime, this.palettes.current);
    this.cameraRig.update(this.squareViews.map((v) => v.box), paused ? 0 : delta / 1000);
    this.markersView.placeLabel(this.cameraRig);

    this.playerLabels.forEach((label, i) => {
      const device = this.playerInput.slots.deviceFor(i);
      const size = this.sizeModeId === 'equal' ? '' : `  (${this.sizes[i].name})`;
      label.setText(`P${i + 1}: ${device ? device.label : '(empty)'}${size}`);
    });

    this.debug.update({ delta: paused ? 0 : delta, steps, alpha });
    const textColor = cssColor(this.palettes.current.text);
    this.pauseView.render(this.pauseMenu, this.palettes.current, textColor);
    this.completeView.render(
      this.completed ? this.completion : null,
      this.palettes.current,
      textColor,
      this.completionMenu ? this.completionMenu.index : 0,
      cssColor,
    );
    this.disconnectView.render(
      this.controllerWatch.waiting,
      this.playerInput.slots.devices.map((d) => (d ? d.label : '')),
      this.palettes.current,
      textColor,
    );
  }

  update(time, delta) {
    if (!this.level) return;
    // A disconnected controller pauses everything, including the summary
    // screen, until that player reconnects or a free device takes the slot.
    if (isWaitingToReconnect(this.controllerWatch)) {
      this.updateDisconnect(time, delta);
      return;
    }
    if (this.completed) {
      this.updateCompleted(time, delta);
      return;
    }

    // Paused (US-6.2): no fixed steps, no gameplay input, no timers; only the
    // menu reads the players' controls and the frozen world is redrawn.
    if (this.pauseMenu.active) {
      this.playerInput.poll();
      this.inputDebug.record();
      updateControllerWatch(this.controllerWatch, this.playerInput);
      if (isWaitingToReconnect(this.controllerWatch)) {
        closePause(this.pauseMenu);
        const frozenAlpha = this.loop.accumulator / this.loop.stepMs;
        this.renderFrame(time, delta, 0, frozenAlpha, true);
        return;
      }
      const choice = updatePauseMenu(this.pauseMenu, this.playerInput.players);
      if (choice === 'restart' || choice === 'quit') {
        this.choosePauseOption(choice);
        return;
      }
      // 'resume' has already closed the menu; null means still paused.
      const frozenAlpha = this.loop.accumulator / this.loop.stepMs;
      this.renderFrame(time, delta, 0, frozenAlpha, this.pauseMenu.active);
      return;
    }

    const { steps, alpha } = this.loop.advance(delta);
    // A disconnect or pause press during a step stopped the step before simulating it.
    if (isWaitingToReconnect(this.controllerWatch)) {
      this.renderFrame(time, delta, steps, alpha, true);
      return;
    }
    if (this.pauseMenu.active) {
      this.renderFrame(time, delta, steps, alpha, true);
      return;
    }
    if (this.pendingReset) {
      this.pendingReset = false;
      this.resetLevel();
    }

    this.renderFrame(time, delta, steps, alpha, false);
    this.markersView.setProgress(countInExit(this.level, this.playerBodies));
    if (isLevelComplete(this.level, this.playerBodies)) this.completeLevel();
  }
}
