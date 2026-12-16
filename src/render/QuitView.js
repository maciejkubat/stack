import { HUD, VIEW } from '../config.js';
import { DEPTH } from './depth.js';
import { holdProgress } from '../gameplay/holdButton.js';

// Hold-to-quit progress (US-6.1): while a player holds pause, a panel at the
// top of the level says so, with a bar filling in their color; at full, the
// game goes back to the title. Fixed on screen, rectangles only.

const PANEL = { w: 280, h: 46, y: HUD.top + 12 };
const BAR = { h: 6, margin: 12 };

export class QuitView {
  /**
   * @param {import('phaser').Scene} scene
   * @param {object} textStyle
   */
  constructor(scene, textStyle) {
    this.graphics = scene.add.graphics().setDepth(DEPTH.ui);
    this.text = scene.add
      .text(VIEW.width / 2, PANEL.y + 8, 'quitting to the title...', textStyle)
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.ui + 1)
      .setVisible(false);
  }

  /**
   * @param {ReturnType<typeof import('../gameplay/holdButton.js').createHold>[]} holds
   * @param {number} holdTime s
   * @param {{ players: number[], background: number, exit: number }} palette
   * @param {string} textColor css
   */
  render(holds, holdTime, palette, textColor) {
    const g = this.graphics;
    g.clear();
    // The player furthest along.
    let player = -1;
    let progress = 0;
    holds.forEach((hold, i) => {
      const p = holdProgress(hold, holdTime);
      if (p > progress) (progress = p), (player = i);
    });
    this.text.setVisible(player !== -1);
    if (player === -1) return;

    const x = (VIEW.width - PANEL.w) / 2;
    g.fillStyle(palette.exit);
    g.fillRect(x - 2, PANEL.y - 2, PANEL.w + 4, PANEL.h + 4);
    g.fillStyle(palette.background);
    g.fillRect(x, PANEL.y, PANEL.w, PANEL.h);
    g.fillStyle(palette.players[player]);
    const barW = PANEL.w - 2 * BAR.margin;
    g.fillRect(x + BAR.margin, PANEL.y + PANEL.h - BAR.margin - BAR.h, Math.round(barW * progress), BAR.h);
    this.text.setColor(textColor);
  }
}
