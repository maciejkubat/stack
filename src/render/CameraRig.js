import { CAMERA, HUD, RENDER_SCALE, VIEW, WORLD_VIEW } from '../config.js';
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
    // Viewports are in backing-store pixels; camera zoom multiplies logical
    // game coordinates by RENDER_SCALE so scenes keep laying out in VIEW px.
    this.world = scene.cameras.main.setViewport(
      0,
      HUD.top * RENDER_SCALE,
      WORLD_VIEW.w * RENDER_SCALE,
      WORLD_VIEW.h * RENDER_SCALE,
    );
    this.world.setZoom(RENDER_SCALE);
    this.world.centerOn(VIEW.width / 2, VIEW.height / 2);
    this.ui = scene.cameras.add(0, 0, VIEW.width * RENDER_SCALE, VIEW.height * RENDER_SCALE);
    this.ui.setZoom(RENDER_SCALE);
    this.ui.centerOn(VIEW.width / 2, VIEW.height / 2);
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
    this.world.setZoom(this.view.zoom * RENDER_SCALE);
    this.world.centerOn(this.view.x, this.view.y);
    this.assignCameras();
  }

  /** A level point's position on screen, in logical px. */
  toScreen(x, y) {
    const cam = this.world;
    return {
      x: cam.x / RENDER_SCALE + (x - cam.worldView.x) * (cam.zoom / RENDER_SCALE),
      y: cam.y / RENDER_SCALE + (y - cam.worldView.y) * (cam.zoom / RENDER_SCALE),
    };
  }

  /** True if a logical screen point is inside the world camera's part of the screen. */
  isOnScreen(x, y) {
    const cam = this.world;
    const left = cam.x / RENDER_SCALE;
    const top = cam.y / RENDER_SCALE;
    const width = cam.width / RENDER_SCALE;
    const height = cam.height / RENDER_SCALE;
    return x >= left && x <= left + width && y >= top && y <= top + height;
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
