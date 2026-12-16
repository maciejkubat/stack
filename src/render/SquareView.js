import { DEPTH } from './depth.js';

// A player's square: one flat rectangle that follows a physics body.
export class SquareView {
  /**
   * @param {import('phaser').Scene} scene
   * @param {ReturnType<import('../physics/Body.js').createBody>} body
   * @param {number} color 0xRRGGBB from the palette
   */
  constructor(scene, body, color) {
    this.body = body;
    this.rect = scene.add.rectangle(0, 0, body.w, body.h, color).setOrigin(0).setDepth(DEPTH.squares);
    this.render(1);
  }

  /**
   * Draw between the previous and current physics state, snapped to whole
   * pixels so edges stay crisp (fractional positions blend the edge pixels
   * with the background, giving colors outside the palette).
   * @param {number} alpha 0..1 from the fixed-step loop
   */
  render(alpha) {
    const b = this.body;
    this.rect.x = Math.round(b.prevX + (b.x - b.prevX) * alpha);
    this.rect.y = Math.round(b.prevY + (b.y - b.prevY) * alpha);
  }

  setColor(color) {
    this.rect.setFillStyle(color);
  }

  destroy() {
    this.rect.destroy();
  }
}
