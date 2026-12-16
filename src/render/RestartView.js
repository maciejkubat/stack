import { DEPTH } from './depth.js';
import { restartProgress } from '../gameplay/restart.js';

// Hold-to-restart progress (US-4.4): while a player holds restart, a bar
// above their square fills in their color; the level resets when it is full.
// Two end marks show how far it has to go. Rectangles at whole pixels, in
// palette colors only.

const GAP = 6; // px between the bar and the top of the square
const BAR_H = 6; // px
const MARK_W = 2; // px

export class RestartView {
  /** @param {import('phaser').Scene} scene */
  constructor(scene) {
    this.graphics = scene.add.graphics().setDepth(DEPTH.restartBars);
  }

  /**
   * @param {ReturnType<typeof import('../gameplay/restart.js').createRestartHold>[]} holds
   * @param {{ rect: { x: number, y: number, width: number } }[]} views the squares as drawn this frame
   * @param {number} holdTime s
   * @param {{ players: number[] }} palette
   */
  render(holds, views, holdTime, palette) {
    const g = this.graphics;
    g.clear();
    holds.forEach((hold, i) => {
      const progress = restartProgress(hold, holdTime);
      const view = views[i];
      if (progress <= 0 || !view) return;
      const { x, y, width } = view.rect;
      const top = y - GAP - BAR_H;
      g.fillStyle(palette.players[i]);
      g.fillRect(x, top, MARK_W, BAR_H);
      g.fillRect(x + width - MARK_W, top, MARK_W, BAR_H);
      g.fillRect(x, top + 1, Math.round(width * progress), BAR_H - 2);
    });
  }
}
