import { VIEW } from '../config.js';
import { DEPTH } from './depth.js';
import { PAUSE_OPTIONS } from '../gameplay/pauseMenu.js';

// The pause menu overlay (US-6.2): a centered panel with Resume, Restart and
// Quit. Drawn on the fixed UI camera (above the HUD/banner) in palette colors,
// flat rectangles and text; clickable option boxes.

const PANEL = { w: 540, h: 236, y: 150 };
const OPTION = { w: 140, h: 52, gap: 20, yOffset: 94 };
const HINT = '← → / A D: choose   jump W ↑ A / click: select   Esc Enter Start: resume';

export class PauseView {
  /**
   * @param {import('phaser').Scene} scene
   * @param {object} textStyle
   * @param {(option: 'resume' | 'restart' | 'quit') => void} onChoose
   */
  constructor(scene, textStyle, onChoose) {
    this.onChoose = onChoose;
    this.active = false;
    this.graphics = scene.add.graphics().setDepth(DEPTH.pause);
    const y = PANEL.y;
    this.title = scene.add
      .text(VIEW.width / 2, y + 32, 'PAUSED', { ...textStyle, fontSize: '28px' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.pause + 1)
      .setVisible(false);
    this.hint = scene.add
      .text(VIEW.width / 2, y + 190, HINT, { ...textStyle, fontSize: '11px' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.pause + 1)
      .setVisible(false);

    const total = PAUSE_OPTIONS.length * OPTION.w + (PAUSE_OPTIONS.length - 1) * OPTION.gap;
    const startX = (VIEW.width - total) / 2;
    this.options = PAUSE_OPTIONS.map((opt, i) => {
      const cx = startX + i * (OPTION.w + OPTION.gap) + OPTION.w / 2;
      const cy = y + OPTION.yOffset + OPTION.h / 2;
      const text = scene.add
        .text(cx, cy, opt.label, textStyle)
        .setOrigin(0.5, 0.5)
        .setDepth(DEPTH.pause + 1)
        .setVisible(false);
      const zone = scene.add
        .zone(cx, cy, OPTION.w, OPTION.h)
        .setDepth(DEPTH.pause)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          if (this.active) this.onChoose(opt.id);
        });
      return { id: opt.id, text, zone, x: cx - OPTION.w / 2, y: cy - OPTION.h / 2 };
    });
  }

  /**
   * @param {{ active: boolean, index: number }} menu
   * @param {{ exit: number, terrain: number, background: number }} palette
   * @param {string} textColor css color
   */
  render(menu, palette, textColor) {
    this.active = Boolean(menu && menu.active);
    const g = this.graphics;
    g.clear();
    this.title.setVisible(this.active);
    this.hint.setVisible(this.active);
    this.options.forEach((opt) => opt.text.setVisible(this.active));
    if (!this.active) return;

    const x = (VIEW.width - PANEL.w) / 2;
    const y = PANEL.y;
    g.fillStyle(palette.exit);
    g.fillRect(x - 3, y - 3, PANEL.w + 6, PANEL.h + 6);
    g.fillStyle(palette.background);
    g.fillRect(x, y, PANEL.w, PANEL.h);

    this.title.setColor(textColor);
    this.hint.setColor(textColor);
    for (let i = 0; i < this.options.length; i++) {
      const opt = this.options[i];
      const selected = i === menu.index;
      g.lineStyle(selected ? 4 : 2, selected ? palette.exit : palette.terrain);
      g.strokeRect(opt.x + 2, opt.y + 2, OPTION.w - 4, OPTION.h - 4);
      if (selected) {
        g.fillStyle(palette.exit);
        g.fillRect(opt.x + 8, opt.y + 7, 7, 7);
        g.fillRect(opt.x + OPTION.w - 15, opt.y + 7, 7, 7);
        g.fillRect(opt.x + 8, opt.y + OPTION.h - 14, 7, 7);
        g.fillRect(opt.x + OPTION.w - 15, opt.y + OPTION.h - 14, 7, 7);
      }
      opt.text.setColor(textColor);
    }
  }

  destroy() {
    this.graphics.destroy();
    this.title.destroy();
    this.hint.destroy();
    for (const opt of this.options) {
      opt.text.destroy();
      opt.zone.destroy();
    }
  }
}
