import { DEPTH } from './depth.js';

// The level's exit and checkpoints. The exit is a doorway framing the whole
// exit zone (posts and a lintel), with a label above it showing how many
// squares are in (US-4.1); each checkpoint is a flag (a pole and a pennant).
// A flag nobody has reached has its pennant lowered, in the exit color. Once
// it is a square's checkpoint (US-4.4), a pennant in that square's color is
// raised to the top, one per square. Rectangles only, so they stay crisp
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
    // For each checkpoint, the players whose checkpoint it is.
    this.owners = level.checkpoints.map(() => []);
    this.graphics = scene.add.graphics().setDepth(DEPTH.markers);
    // Fixed on screen (readable at any zoom), placed above the door each frame.
    this.label = scene.add.text(0, 0, '', textStyle).setOrigin(0.5, 1).setDepth(DEPTH.ui);
    this.setProgress(0);
  }

  /**
   * Put the label above the door, wherever the camera has it on screen;
   * hidden when the door is out of view.
   * @param {import('./CameraRig.js').CameraRig} rig
   */
  placeLabel(rig) {
    const { x, y, w } = this.level.exit.bounds;
    const at = rig.toScreen(x + w / 2, y);
    this.label.setPosition(Math.round(at.x), Math.round(at.y) - 6);
    this.label.setVisible(rig.isOnScreen(at.x, at.y));
  }

  /** @param {number} inside how many squares are in the exit */
  setProgress(inside) {
    this.label.setText(`exit ${inside}/2`);
  }

  /** @param {{ exit: number, text: number, background: number, players: number[] }} palette */
  setColors(palette, cssColor) {
    this.palette = palette;
    this.label.setColor(cssColor(palette.text));
    this.draw();
  }

  /** @param {{ index: number | null }[]} states each player's checkpoint */
  setCheckpoints(states) {
    this.owners = this.level.checkpoints.map((_, c) => states.flatMap((s, i) => (s.index === c ? [i] : [])));
    if (this.palette) this.draw();
  }

  draw() {
    const g = this.graphics;
    const palette = this.palette;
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

    this.level.checkpoints.forEach((c, k) => {
      const poleX = c.x + 8;
      const top = c.y + 4;
      g.fillStyle(palette.exit);
      g.fillRect(poleX, top, POLE, ts - 4); // pole, standing on the floor
      const owners = this.owners[k];
      if (owners.length === 0) {
        g.fillRect(poleX + POLE, c.y + ts - PENNANT.h - 3, PENNANT.w, PENNANT.h); // lowered
      }
      owners.forEach((player, slot) => {
        g.fillStyle(palette.players[player]);
        g.fillRect(poleX + POLE, top + slot * (PENNANT.h + 1), PENNANT.w, PENNANT.h); // raised
      });
    });
  }

  destroy() {
    this.graphics.destroy();
    this.label.destroy();
  }
}
