import { DEPTH } from './depth.js';
import { drawMarker } from './markers.js';

// The shape cut into each square so the two players can be told apart without
// color (US-5.5, T-5.5.1); matches the UI player markers.
const MARKER_SIZE = 14;

// A player's square: one flat rectangle that follows a physics body, with a
// player marker cut into it in the palette's background color. A top square
// that leans (US-2.4) is drawn tilted about the bottom corner it leans over,
// like a box tipping off its partner's edge; its marker tilts with it.
export class SquareView {
  /**
   * @param {import('phaser').Scene} scene
   * @param {ReturnType<import('../physics/Body.js').createBody>} body
   * @param {number} color 0xRRGGBB from the palette
   * @param {{ player?: number, markerColor?: number }} [options]
   *   player: 0 or 1, choosing the circle/triangle marker; markerColor: the
   *   palette background color used for the marker
   */
  constructor(scene, body, color, { player = 0, markerColor = 0 } = {}) {
    this.body = body;
    this.player = player;
    this.markerColor = markerColor;
    this.rect = scene.add.rectangle(0, 0, body.w, body.h, color).setOrigin(0).setDepth(DEPTH.squares);
    this.marker = scene.add.graphics().setDepth(DEPTH.squares + 0.5);
    this.drawMarker();
    // Where the square is drawn, untilted (top-left and size), for the views
    // and the camera that follow it.
    this.box = { x: 0, y: 0, width: body.w, height: body.h };
    this.render(1);
  }

  drawMarker() {
    this.marker.clear();
    drawMarker(this.marker, this.player, 0, 0, MARKER_SIZE, this.markerColor);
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
    let pivotX;
    let pivotY;
    let localX;
    let localY;
    if (tilt === 0) {
      if (sx !== 1 || sy !== 1) {
        r.setOrigin(0.5, 1).setPosition(box.x + box.width / 2, box.y + box.height);
      } else {
        r.setOrigin(0, 0).setPosition(box.x, box.y);
      }
      pivotX = box.x + box.width / 2;
      pivotY = box.y + box.height;
      localX = 0;
      localY = -box.height / 2;
    } else if (tilt > 0) {
      r.setOrigin(1, 1).setPosition(box.x + box.width, box.y + box.height);
      pivotX = box.x + box.width;
      pivotY = box.y + box.height;
      localX = -box.width / 2;
      localY = -box.height / 2;
    } else {
      r.setOrigin(0, 1).setPosition(box.x, box.y + box.height);
      pivotX = box.x;
      pivotY = box.y + box.height;
      localX = box.width / 2;
      localY = -box.height / 2;
    }
    r.setAngle(tilt);
    if (typeof r.setScale === 'function') r.setScale(sx, sy);

    // Marker center follows the same pivot, squash and tilt as the rectangle.
    const rad = (tilt * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = localX * sx;
    const dy = localY * sy;
    this.marker
      .setPosition(pivotX + dx * cos - dy * sin, pivotY + dx * sin + dy * cos)
      .setAngle(tilt)
      .setScale(sx, sy);
  }

  setColor(color) {
    this.rect.setFillStyle(color);
  }

  /** Change the marker cutout color (when the palette changes). */
  setMarkerColor(color) {
    this.markerColor = color;
    this.drawMarker();
  }

  destroy() {
    this.rect.destroy();
    this.marker.destroy();
  }
}
