import { DEPTH } from './depth.js';
import { mergeTiles } from './mergeTiles.js';

// Static terrain: solid tiles drawn as flat rectangles.
export class TerrainView {
  /**
   * @param {import('phaser').Scene} scene
   * @param {import('../physics/TileMap.js').TileMap} tileMap
   * @param {number} color 0xRRGGBB from the palette
   */
  constructor(scene, tileMap, color) {
    this.tileSize = tileMap.tileSize;
    this.rects = mergeTiles(tileMap);
    this.graphics = scene.add.graphics().setDepth(DEPTH.terrain);
    this.setColor(color);
  }

  setColor(color) {
    const ts = this.tileSize;
    this.graphics.clear();
    this.graphics.fillStyle(color);
    for (const { col, row, w, h } of this.rects) {
      this.graphics.fillRect(col * ts, row * ts, w * ts, h * ts);
    }
  }

  destroy() {
    this.graphics.destroy();
  }
}
