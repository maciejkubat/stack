import { VIEW } from '../config.js';
import { DEPTH } from './depth.js';
import { formatTime } from '../gameplay/completion.js';

// Level-complete screen (US-6.3): shows the level name, time taken and
// restarts, then the next-level / level-select / title prompt. Drawn on the
// fixed UI camera in palette colors; clickable to continue.

const PANEL = { w: 520, h: 228, y: 150 };

export class CompleteView {
  /**
   * @param {import('phaser').Scene} scene
   * @param {object} textStyle
   * @param {() => void} onContinue
   */
  constructor(scene, textStyle, onContinue) {
    this.onContinue = onContinue;
    this.active = false;
    const cx = VIEW.width / 2;
    const y = PANEL.y;
    this.graphics = scene.add.graphics().setDepth(DEPTH.banner);
    this.title = scene.add
      .text(cx, y + 24, '', { ...textStyle, fontSize: '24px' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.banner + 1)
      .setVisible(false);
    this.summary = scene.add
      .text(cx, y + 76, '', { ...textStyle, fontSize: '14px' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.banner + 1)
      .setVisible(false);
    this.next = scene.add
      .text(cx, y + 112, '', { ...textStyle, fontSize: '14px' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.banner + 1)
      .setVisible(false);
    this.prompt = scene.add
      .text(cx, y + 174, '', { ...textStyle, fontSize: '12px' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.banner + 1)
      .setVisible(false);
    this.zone = scene.add
      .zone(cx, y + PANEL.h / 2, PANEL.w, PANEL.h)
      .setDepth(DEPTH.banner)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (this.active) this.onContinue();
      });
  }

  /**
   * @param {ReturnType<import('../gameplay/completion.js').buildCompletion> | null} info
   * @param {{ exit: number, background: number }} palette
   * @param {string} textColor css
   */
  render(info, palette, textColor) {
    this.active = Boolean(info);
    const g = this.graphics;
    g.clear();
    for (const t of [this.title, this.summary, this.next, this.prompt]) t.setVisible(this.active);
    if (!this.active) return;

    const x = (VIEW.width - PANEL.w) / 2;
    const y = PANEL.y;
    g.fillStyle(palette.exit);
    g.fillRect(x - 3, y - 3, PANEL.w + 6, PANEL.h + 6);
    g.fillStyle(palette.background);
    g.fillRect(x, y, PANEL.w, PANEL.h);

    for (const t of [this.title, this.summary, this.next, this.prompt]) t.setColor(textColor);
    this.title.setText(info.title);
    this.summary.setText(`time: ${formatTime(info.time)}     restarts: ${info.restarts}`);
    this.next.setText(info.nextLine);
    this.prompt.setText(info.prompt);
  }

  destroy() {
    this.graphics.destroy();
    this.title.destroy();
    this.summary.destroy();
    this.next.destroy();
    this.prompt.destroy();
    this.zone.destroy();
  }
}
