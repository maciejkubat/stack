import { CAMERA, HUD, VIEW, WORLD_VIEW } from '../config.js';
import { boundingBox, followView, frameView } from './camera.js';
import { SCREEN_DEPTH } from './depth.js';

// The shared camera (US-5.3). Two Phaser cameras:
//
// - the world camera draws the level between the top and bottom bars, and
//   pans and zooms to frame both squares (framing in render/camera.js);
// - the UI camera draws the bars, text and banners on top, fixed at 1:1.
//
// Each object is drawn by one of them, chosen by its depth (SCREEN_DEPTH in
// render/depth.js), so views don't need to know about cameras.
export class CameraRig {
  /**
   * @param {import('phaser').Scene} scene
   * @param {{ w: number, h: number }} levelSize px
   */
  constructor(scene, levelSize) {
    this.scene = scene;
    this.levelSize = levelSize;
    this.world = scene.cameras.main.setViewport(0, HUD.top, WORLD_VIEW.w, WORLD_VIEW.h);
    this.ui = scene.cameras.add(0, 0, VIEW.width, VIEW.height);
    this.view = null;
  }

  /**
   * Call once per rendered frame, after the squares are drawn.
   * @param {{ x: number, y: number, width: number, height: number }[]} rects the squares as drawn
   * @param {number} dt s since the last frame
   */
  update(rects, dt) {
    const box = boundingBox(rects);
    const target = frameView(box, this.levelSize, WORLD_VIEW, CAMERA);
    // The first frame (and after snap) jumps straight there.
    this.view = this.view ? followView(this.view, target, box, dt, this.levelSize, WORLD_VIEW, CAMERA) : target;
    this.world.setZoom(this.view.zoom);
    this.world.centerOn(this.view.x, this.view.y);
    this.assignCameras();
  }

  /** A level point's position on screen, in px. */
  toScreen(x, y) {
    const cam = this.world;
    return { x: cam.x + (x - cam.worldView.x) * cam.zoom, y: cam.y + (y - cam.worldView.y) * cam.zoom };
  }

  /** True if a screen point is inside the world camera's part of the screen. */
  isOnScreen(x, y) {
    const cam = this.world;
    return x >= cam.x && x <= cam.x + cam.width && y >= cam.y && y <= cam.y + cam.height;
  }

  /** Jump to the squares on the next update instead of easing, e.g. after a reset. */
  snap() {
    this.view = null;
  }

  /** Each object is drawn by the world camera or the UI camera, by depth. */
  assignCameras() {
    for (const obj of this.scene.children.list) {
      // cameraFilter: the cameras that skip the object.
      obj.cameraFilter = obj.depth >= SCREEN_DEPTH ? this.world.id : this.ui.id;
    }
  }
}
