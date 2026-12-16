import { DEPTH } from './depth.js';

// The level's exit and checkpoints. The exit is a doorway framing the whole
// exit zone (posts and a lintel), with a label above it showing how many
// squares are in (US-4.1); each checkpoint is a flag (a pole and a pennant).
// Both use the palette's exit color, in rectangles only, so they stay crisp
// (whole pixels, palette colors only).

const FRAME = 3; // px, door posts and lintel
const LEAF = 10; // px, the open door seen edge-on
const POLE = 2; // px
const PENNANT = { w: 14, h: 9 }; // px

export class MarkersView {
  /**
   * @param {import('phaser').Scene} scene
   * @param {import('../levels/loadLevel.js').Level} level
   * @param {object} textStyle
   */
  constructor(scene, level, textStyle) {
    this.level = level;
    this.graphics = scene.add.graphics().setDepth(DEPTH.markers);
    const { x, y, w } = level.exit.bounds;
    this.label = scene.add
      .text(x + w / 2, y - 6, '', textStyle)
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.markers);
    this.setProgress(0);
  }

  /** @param {number} inside how many squares are in the exit */
  setProgress(inside) {
    this.label.setText(`exit ${inside}/2`);
  }

  /** @param {{ exit: number, text: number, background: number }} palette */
  setColors(palette, cssColor) {
    const g = this.graphics;
    const ts = this.level.tileMap.tileSize;
    g.clear();
    g.fillStyle(palette.exit);

    const { x, y, w, h } = this.level.exit.bounds;
    g.fillRect(x, y, FRAME, h); // left post
    g.fillRect(x + w - FRAME, y, FRAME, h); // right post
    g.fillRect(x, y, w, FRAME); // lintel
    // The door, swung open against the right post, with its knob.
    const leafX = x + w - FRAME - LEAF;
    g.fillRect(leafX, y + FRAME, LEAF, h - FRAME);
    g.fillStyle(palette.background);
    g.fillRect(leafX + 2, y + FRAME + Math.round((h - FRAME) / 2), 3, 3);
    g.fillStyle(palette.exit);

    for (const c of this.level.checkpoints) {
      const poleX = c.x + 8;
      g.fillRect(poleX, c.y + 4, POLE, ts - 4); // pole, standing on the floor
      g.fillRect(poleX + POLE, c.y + 4, PENNANT.w, PENNANT.h); // pennant
    }

    this.label.setColor(cssColor(palette.text));
  }

  destroy() {
    this.graphics.destroy();
    this.label.destroy();
  }
}
