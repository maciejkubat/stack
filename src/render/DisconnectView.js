import { VIEW } from '../config.js';
import { DEPTH } from './depth.js';
import { reconnectMessage } from '../input/controllerWatch.js';

// Controller-disconnected overlay (US-3.4): freezes the game and shows which
// player needs to reconnect. Drawn on the fixed UI camera in palette colors.

const PANEL = { w: 580, h: 178, y: 176 };

export class DisconnectView {
  /**
   * @param {import('phaser').Scene} scene
   * @param {object} textStyle
   */
  constructor(scene, textStyle) {
    this.graphics = scene.add.graphics().setDepth(DEPTH.disconnect);
    this.title = scene.add
      .text(VIEW.width / 2, PANEL.y + 26, '', { ...textStyle, fontSize: '20px' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.disconnect + 1)
      .setVisible(false);
    this.detail = scene.add
      .text(VIEW.width / 2, PANEL.y + 78, '', {
        ...textStyle,
        fontSize: '12px',
        align: 'center',
        wordWrap: { width: PANEL.w - 48 },
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.disconnect + 1)
      .setVisible(false);
    this.prompt = scene.add
      .text(VIEW.width / 2, PANEL.y + 136, 'game paused', { ...textStyle, fontSize: '12px' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.disconnect + 1)
      .setVisible(false);
  }

  /**
   * @param {number[]} waiting player slots needing reconnect (empty hides it)
   * @param {string[]} deviceLabels assigned device labels per slot
   * @param {{ exit: number, background: number }} palette
   * @param {string} textColor css
   */
  render(waiting, deviceLabels, palette, textColor) {
    const g = this.graphics;
    g.clear();
    const info = reconnectMessage(waiting, deviceLabels);
    const show = Boolean(info);
    this.title.setVisible(show);
    this.detail.setVisible(show);
    this.prompt.setVisible(show);
    if (!show) return;

    const x = (VIEW.width - PANEL.w) / 2;
    const y = PANEL.y;
    g.fillStyle(palette.exit);
    g.fillRect(x - 3, y - 3, PANEL.w + 6, PANEL.h + 6);
    g.fillStyle(palette.background);
    g.fillRect(x, y, PANEL.w, PANEL.h);

    for (const t of [this.title, this.detail, this.prompt]) t.setColor(textColor);
    this.title.setText(info.title);
    this.detail.setText(info.detail);
  }

  destroy() {
    this.graphics.destroy();
    this.title.destroy();
    this.detail.destroy();
    this.prompt.destroy();
  }
}
