import { VIEW } from '../config.js';
import { DEPTH } from './depth.js';
import { formatTime } from '../gameplay/completion.js';

// Level-complete screen (US-6.3): shows the level name, time taken and
// restarts, then a row of options (Next level, and Level select or Title).
// The selected option is filled; left/right choose, jump / Enter confirm, and
// clicking an option chooses it. Drawn on the fixed UI camera in palette colors.

const PANEL = { w: 520, h: 236, y: 146 };
const BUTTON = { w: 168, h: 32, gap: 24, y: 142 }; // y: from the panel top
const MAX_OPTIONS = 2;

export class CompleteView {
  /**
   * @param {import('phaser').Scene} scene
   * @param {object} textStyle
   * @param {(id: string) => void} onChoose called with the clicked option's id
   */
  constructor(scene, textStyle, onChoose) {
    this.onChoose = onChoose;
    this.info = null;
    const cx = VIEW.width / 2;
    const y = PANEL.y;
    const text = (ty, size) =>
      scene.add
        .text(cx, ty, '', { ...textStyle, fontSize: size })
        .setOrigin(0.5, 0)
        .setDepth(DEPTH.banner + 1)
        .setVisible(false);
    this.graphics = scene.add.graphics().setDepth(DEPTH.banner);
    this.title = text(y + 22, '24px');
    this.summary = text(y + 72, '14px');
    this.next = text(y + 104, '14px');
    this.prompt = text(y + 196, '12px');
    this.buttons = Array.from({ length: MAX_OPTIONS }, (_, i) => {
      const label = scene.add
        .text(0, y + BUTTON.y + BUTTON.h / 2, '', { ...textStyle, fontSize: '14px' })
        .setOrigin(0.5, 0.5)
        .setDepth(DEPTH.banner + 1)
        .setVisible(false);
      const zone = scene.add
        .zone(0, y + BUTTON.y + BUTTON.h / 2, BUTTON.w, BUTTON.h)
        .setDepth(DEPTH.banner)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          const option = this.info?.options[i];
          if (option) this.onChoose(option.id);
        });
      return { label, zone };
    });
  }

  /** Left edge x of option i of n, centred in the panel. */
  buttonX(i, n) {
    const total = n * BUTTON.w + (n - 1) * BUTTON.gap;
    return (VIEW.width - total) / 2 + i * (BUTTON.w + BUTTON.gap);
  }

  /**
   * @param {ReturnType<import('../gameplay/completion.js').buildCompletion> | null} info
   * @param {{ exit: number, background: number }} palette
   * @param {string} textColor css
   * @param {number} [selected] index of the selected option
   * @param {(color: number) => string} [css] palette color to css, for the selected label
   */
  render(info, palette, textColor, selected = 0, css = null) {
    this.info = info;
    const active = Boolean(info);
    const g = this.graphics;
    g.clear();
    for (const t of [this.title, this.summary, this.next, this.prompt]) t.setVisible(active);
    this.buttons.forEach(({ label, zone }, i) => {
      const shown = active && i < info.options.length;
      label.setVisible(shown);
      if (zone.input) zone.input.enabled = shown;
    });
    if (!active) return;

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

    const n = info.options.length;
    info.options.forEach((option, i) => {
      const bx = this.buttonX(i, n);
      const by = y + BUTTON.y;
      const { label, zone } = this.buttons[i];
      const isSelected = i === selected;
      // Selected: filled in the exit color, its label in the background color.
      // Otherwise: an exit-colored frame.
      g.fillStyle(palette.exit);
      if (isSelected) g.fillRect(bx, by, BUTTON.w, BUTTON.h);
      else {
        g.fillRect(bx, by, BUTTON.w, 2);
        g.fillRect(bx, by + BUTTON.h - 2, BUTTON.w, 2);
        g.fillRect(bx, by, 2, BUTTON.h);
        g.fillRect(bx + BUTTON.w - 2, by, 2, BUTTON.h);
      }
      label.setText(option.label);
      label.setX(bx + BUTTON.w / 2);
      label.setColor(isSelected && css ? css(palette.background) : textColor);
      zone.setPosition(bx + BUTTON.w / 2, by + BUTTON.h / 2);
    });
  }

  destroy() {
    this.graphics.destroy();
    for (const t of [this.title, this.summary, this.next, this.prompt]) t.destroy();
    for (const { label, zone } of this.buttons) {
      label.destroy();
      zone.destroy();
    }
  }
}
