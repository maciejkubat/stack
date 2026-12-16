import { DEPTH } from './depth.js';

// A player's square: one flat rectangle that follows a physics body. A top
// square that leans (US-2.4) is drawn tilted about the bottom corner it leans
// over, like a box tipping off its partner's edge.
export class SquareView {
  /**
   * @param {import('phaser').Scene} scene
   * @param {ReturnType<import('../physics/Body.js').createBody>} body
   * @param {number} color 0xRRGGBB from the palette
   */
  constructor(scene, body, color) {
    this.body = body;
    this.rect = scene.add.rectangle(0, 0, body.w, body.h, color).setOrigin(0).setDepth(DEPTH.squares);
    // Where the square is drawn, untilted (top-left and size), for the views
    // and the camera that follow it.
    this.box = { x: 0, y: 0, width: body.w, height: body.h };
    this.render(1);
  }

  /**
   * Draw between the previous and current physics state, snapped to whole
   * pixels so edges stay crisp (fractional positions blend the edge pixels
   * with the background, giving colors outside the palette).
   * @param {number} alpha 0..1 from the fixed-step loop
   * @param {number} [tilt] degrees, positive tipping right (clockwise)
   * @param {{ sx: number, sy: number }} [squash] US-5.2 squash/stretch scale;
   *   when not 1:1 the square scales about its bottom center so its feet stay put
   */
  render(alpha, tilt = 0, squash = null) {
    const b = this.body;
    const box = this.box;
    box.x = Math.round(b.prevX + (b.x - b.prevX) * alpha);
    box.y = Math.round(b.prevY + (b.y - b.prevY) * alpha);
    const r = this.rect;
    const sx = squash ? squash.sx : 1;
    const sy = squash ? squash.sy : 1;
    if (tilt === 0) {
      if (sx !== 1 || sy !== 1) {
        r.setOrigin(0.5, 1).setPosition(box.x + box.width / 2, box.y + box.height);
      } else {
        r.setOrigin(0, 0).setPosition(box.x, box.y);
      }
    } else if (tilt > 0) {
      r.setOrigin(1, 1).setPosition(box.x + box.width, box.y + box.height);
    } else {
      r.setOrigin(0, 1).setPosition(box.x, box.y + box.height);
    }
    r.setAngle(tilt);
    if (typeof r.setScale === 'function') r.setScale(sx, sy);
  }

  setColor(color) {
    this.rect.setFillStyle(color);
  }

  destroy() {
    this.rect.destroy();
  }
}
