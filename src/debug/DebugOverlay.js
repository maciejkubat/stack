import { HUD, RENDER_SCALE } from '../config.js';
import { DEPTH } from '../render/depth.js';

// Rolling window for step timing stats.
const SAMPLES = 120;

const STYLE = {
  tile: 0x00aaff,
  box: 0x00ff66,
  contact: 0xff3b30,
  ground: 0xffd60a,
  velocity: 0xffffff,
  exit: 0xff4fd8,
  checkpoint: 0x4fff8a,
  spike: 0xff8800,
  button: 0xffd60a,
  door: 0xaa66ff,
  velocityScale: 0.1, // px drawn per px/s
};

// Draws physics state (collision boxes, contacts, velocities, tile outlines)
// and step timing on top of the game. Boxes are drawn at the true physics
// positions, not the interpolated render positions.
export class DebugOverlay {
  /**
   * @param {import('phaser').Scene} scene
   * @param {object} deps
   * @param {import('../physics/World.js').World} deps.world
   * @param {import('../physics/FixedStepLoop.js').FixedStepLoop} deps.loop
   * @param {() => string[]} [deps.inputLines] extra lines describing input
   * @param {import('../levels/loadLevel.js').Level} [deps.level] to mark its exit and checkpoints
   */
  constructor(scene, { world, loop, inputLines = () => [], level = null }) {
    this.level = level;
    this.scene = scene;
    this.world = world;
    this.loop = loop;
    this.inputLines = inputLines;
    this.stepTimes = [];

    this.tileLayer = scene.add.graphics().setDepth(DEPTH.debugWorld);
    this.bodyLayer = scene.add.graphics().setDepth(DEPTH.debugWorld + 1);
    this.text = scene.add
      // Fixed on screen, below the top bar.
      .text(16, HUD.top + 12, '', {
        fontFamily: 'monospace',
        fontSize: '13px',
        resolution: RENDER_SCALE,
        color: '#e6e6e6',
        backgroundColor: '#000000b0',
        padding: { x: 8, y: 6 },
      })
      .setDepth(DEPTH.debugText);

    this.drawTileOutlines();
    this.setVisible(false);
  }

  /** @param {number} ms wall-clock duration of one physics step */
  recordStep(ms) {
    this.stepTimes.push(ms);
    if (this.stepTimes.length > SAMPLES) this.stepTimes.shift();
  }

  toggle() {
    this.setVisible(!this.visible);
  }

  setVisible(visible) {
    this.visible = visible;
    this.tileLayer.setVisible(visible);
    this.bodyLayer.setVisible(visible);
    this.text.setVisible(visible);
  }

  drawTileOutlines() {
    const { tileMap } = this.world;
    const ts = tileMap.tileSize;
    const g = this.tileLayer;
    g.clear();
    g.lineStyle(1, STYLE.tile, 0.5);
    for (let r = 0; r < tileMap.rows; r++) {
      for (let c = 0; c < tileMap.cols; c++) {
        if (tileMap.isSolid(c, r)) g.strokeRect(c * ts + 0.5, r * ts + 0.5, ts - 1, ts - 1);
      }
    }

    // The level's exit zone, checkpoint and hazard tiles.
    if (!this.level) return;
    g.lineStyle(2, STYLE.exit, 1);
    for (const { col, row } of this.level.exit.tiles) g.strokeRect(col * ts + 2, row * ts + 2, ts - 4, ts - 4);
    g.lineStyle(2, STYLE.checkpoint, 1);
    for (const { x, y } of this.level.checkpoints) g.strokeCircle(x + ts / 2, y + ts / 2, ts / 3);
    g.lineStyle(2, STYLE.spike, 1);
    for (const { x, y } of this.level.spikes) g.strokeRect(x + 2, y + 2, ts - 4, ts - 4);
    g.lineStyle(2, STYLE.button, 1);
    for (const { x, y } of this.level.buttons) g.strokeCircle(x + ts / 2, y + ts / 2, ts / 4);
    g.lineStyle(2, STYLE.door, 1);
    for (const { x, y } of this.level.doors) g.strokeRect(x + 1, y + 1, ts - 2, ts - 2);
  }

  /**
   * Call once per rendered frame, after the loop has advanced.
   * @param {{ delta: number, steps: number, alpha: number }} frame
   */
  update({ delta, steps, alpha }) {
    if (!this.visible) return;
    this.drawBodies();
    this.drawStats({ delta, steps, alpha });
  }

  drawBodies() {
    const g = this.bodyLayer;
    g.clear();
    for (const b of this.world.bodies) {
      g.lineStyle(1, STYLE.box, 1);
      g.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);

      g.lineStyle(3, STYLE.contact, 1);
      const { touching: t } = b;
      if (t.left) g.lineBetween(b.x, b.y, b.x, b.y + b.h);
      if (t.right) g.lineBetween(b.x + b.w, b.y, b.x + b.w, b.y + b.h);
      if (t.up) g.lineBetween(b.x, b.y, b.x + b.w, b.y);
      if (t.down) g.lineBetween(b.x, b.y + b.h, b.x + b.w, b.y + b.h);

      if (b.onGround) {
        g.fillStyle(STYLE.ground, 1);
        g.fillCircle(b.x + b.w / 2, b.y + b.h - 4, 2.5);
      }

      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      g.lineStyle(1, STYLE.velocity, 0.8);
      g.lineBetween(cx, cy, cx + b.vx * STYLE.velocityScale, cy + b.vy * STYLE.velocityScale);
    }
  }

  drawStats({ delta, steps, alpha }) {
    const times = this.stepTimes;
    const avg = times.length ? times.reduce((s, t) => s + t, 0) / times.length : 0;
    const max = times.length ? Math.max(...times) : 0;
    const budget = (avg / this.loop.stepMs) * 100;

    this.text.setText(
      [
        'DEBUG (` to toggle)',
        `fps:        ${this.scene.game.loop.actualFps.toFixed(1)}`,
        `frame:      ${delta.toFixed(2)} ms`,
        `tick:       ${this.loop.tick}`,
        `steps/frame ${steps}   alpha ${alpha.toFixed(2)}`,
        `step avg:   ${avg.toFixed(3)} ms (${budget.toFixed(2)}% of ${this.loop.stepMs.toFixed(2)} ms)`,
        `step max:   ${max.toFixed(3)} ms`,
        `dropped:    ${this.loop.droppedMs.toFixed(0)} ms`,
        `bodies:     ${this.world.bodies.length}`,
        '',
        ...this.inputLines(),
      ].join('\n'),
    );
  }

  destroy() {
    this.tileLayer.destroy();
    this.bodyLayer.destroy();
    this.text.destroy();
  }
}
