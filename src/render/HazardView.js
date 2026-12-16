import { DEPTH } from './depth.js';

// Hazards (US-4.5), drawn as flat shapes in palette colors:
// - spikes: a row of triangles filling the tile;
// - pressure buttons: a small plate near the floor that sinks when pressed;
// - doors: a filled panel while closed, an open frame while open;
// - moving platforms: a terrain-colored slab with an exit-colored top edge.
export class HazardView {
  /**
   * @param {import('phaser').Scene} scene
   * @param {import('../levels/loadLevel.js').Level} level
   * @param {ReturnType<typeof import('../gameplay/hazards.js').createHazards>} hazards
   */
  constructor(scene, level, hazards) {
    this.level = level;
    this.hazards = hazards;
    this.graphics = scene.add.graphics().setDepth(DEPTH.hazards);
    this.palette = null;
  }

  /** @param {{ terrain: number, exit: number, background: number }} palette */
  setColors(palette) {
    this.palette = palette;
  }

  /** @param {number} alpha interpolation between previous and current physics positions */
  render(alpha) {
    if (!this.palette) return;
    const g = this.graphics;
    const { terrain, exit, background } = this.palette;
    const ts = this.level.tileMap.tileSize;
    g.clear();

    // Spikes.
    g.fillStyle(exit);
    for (const spike of this.level.spikes) {
      const { x, y } = spike;
      const teeth = 4;
      const w = ts / teeth;
      for (let i = 0; i < teeth; i++) {
        g.fillTriangle(x + i * w, y + ts, x + (i + 0.5) * w, y, x + (i + 1) * w, y + ts);
      }
    }

    // Pressure buttons: a plate on the floor; pressed sinks it into the floor.
    for (const button of this.level.buttons) {
      const { x, y } = button;
      const plateW = ts - 12;
      const h = button.pressed ? 4 : 8;
      g.fillStyle(exit);
      g.fillRect(x + 6, y + ts - h, plateW, h);
      g.fillStyle(background);
      g.fillRect(x + 8, y + ts - h + 1, plateW - 4, 2);
    }

    // Doors: filled when closed, open frame when open.
    for (const door of this.level.doors) {
      const { x, y } = door;
      g.fillStyle(exit);
      if (door.open) {
        const posts = 3;
        g.fillRect(x, y, posts, ts);
        g.fillRect(x + ts - posts, y, posts, ts);
        g.fillRect(x, y, ts, posts);
      } else {
        g.fillRect(x, y, ts, ts);
        g.fillStyle(background);
        g.fillRect(x + 4, y + 8, ts - 8, 3);
        g.fillRect(x + 4, y + ts - 11, ts - 8, 3);
      }
    }

    // Moving platforms, interpolated between physics steps.
    for (const { body } of this.hazards.platforms) {
      const x = Math.round(body.prevX + (body.x - body.prevX) * alpha);
      const y = Math.round(body.prevY + (body.y - body.prevY) * alpha);
      g.fillStyle(terrain);
      g.fillRect(x, y, body.w, body.h);
      g.fillStyle(exit);
      g.fillRect(x, y, body.w, 2);
    }
  }

  destroy() {
    this.graphics.destroy();
  }
}
