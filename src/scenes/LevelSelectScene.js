import Phaser from 'phaser';
import { RENDER_SCALE, VIEW } from '../config.js';
import { LEVEL_FILES } from '../levels/index.js';
import { LEVEL_ORDER } from '../levels/progress.js';
import { SELECT_COLUMNS, SELECT_ROWS, LevelSelect } from '../levels/LevelSelect.js';
import { cssColor } from '../render/color.js';

// resolution renders the text canvas at the backing-store density so it stays
// sharp on HiDPI screens.
const TEXT = { fontFamily: 'monospace', fontSize: '14px', resolution: RENDER_SCALE };

const GRID = {
  cellW: 150,
  cellH: 90,
  gapX: 20,
  gapY: 12,
  top: 112,
};
const GRID_W = SELECT_COLUMNS * GRID.cellW + (SELECT_COLUMNS - 1) * GRID.gapX;
const GRID_X = (VIEW.width - GRID_W) / 2;

const PAGE_SIZE = SELECT_COLUMNS * SELECT_ROWS;
const GRID_MID_Y = GRID.top + (SELECT_ROWS * (GRID.cellH + GRID.gapY) - GRID.gapY) / 2;

// The level select grid (US-4.6): pages of 5 columns x 3 rows. Locked levels
// show a padlock and cannot be launched; completed levels show a filled bar.
// Arrow keys / A D (or a gamepad stick/d-pad) choose, running on to the next
// or previous page at the ends; Q / E, Page Up / Page Down or the arrows
// beside the grid change page. Jump / Enter / Space / click play, Esc /
// Backspace / gamepad Back or Start goes back, and C (or clicking the palette
// label) cycles palettes.
export class LevelSelectScene extends Phaser.Scene {
  constructor() {
    super('LevelSelectScene');
  }

  /**
   * @param {{ returnScene?: string, selected?: string }} [data]
   *   returnScene: where Esc/back goes (TitleScene or LobbyScene)
   *   selected: level to highlight (e.g. returning from a played level)
   */
  create(data = {}) {
    this.playerInput = this.registry.get('playerInput');
    this.palettes = this.registry.get('palettes');
    this.progress = this.registry.get('progress');
    this.music = this.registry.get('music');
    this.returnScene = data.returnScene || 'TitleScene';
    this.state = new LevelSelect(LEVEL_ORDER, this.progress, { selected: data.selected ?? null });
    this.done = false;
    this.cameras.main.setZoom(RENDER_SCALE);
    this.cameras.main.centerOn(VIEW.width / 2, VIEW.height / 2);

    this.texts = [
      this.add
        .text(VIEW.width / 2, 36, 'LEVELS', { ...TEXT, fontSize: '36px' })
        .setOrigin(0.5, 0),
      this.add
        .text(VIEW.width / 2, 80, 'choose an unlocked level', { ...TEXT, fontSize: '13px' })
        .setOrigin(0.5, 0),
    ];
    this.pageLabel = this.add.text(VIEW.width / 2, 96, '', { ...TEXT, fontSize: '12px' }).setOrigin(0.5, 0);
    const arrow = (x, label, delta) =>
      this.add
        .text(x, GRID_MID_Y, label, { ...TEXT, fontSize: '28px' })
        .setOrigin(0.5, 0.5)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.changePage(delta));
    this.prevArrow = arrow(GRID_X / 2, '◀', -1);
    this.nextArrow = arrow(VIEW.width - GRID_X / 2, '▶', 1);
    this.texts.push(this.pageLabel, this.prevArrow, this.nextArrow);

    this.gridGraphics = this.add.graphics();
    this.cells = this.createCells();
    this.detail = this.add
      .text(VIEW.width / 2, 428, '', { ...TEXT, fontSize: '13px' })
      .setOrigin(0.5, 0);
    this.hint = this.add
      .text(
        VIEW.width / 2,
        464,
        '← → / A D: choose    Q E / PgUp PgDn: page    jump W ↑ A / Enter / click: play    Esc / Backspace: back    C: palette    M: music',
        { ...TEXT, fontSize: '11px' },
      )
      .setOrigin(0.5, 0);
    this.musicLabel = this.add
      .text(VIEW.width / 2 - 110, VIEW.height - 26, '', { ...TEXT, fontSize: '12px' })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.toggleMusic());
    this.paletteLabel = this.add
      .text(VIEW.width / 2 + 100, VIEW.height - 26, '', { ...TEXT, fontSize: '12px' })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.palettes.next());
    this.texts.push(this.detail, this.hint, this.musicLabel, this.paletteLabel);

    // Keyboard-only keys not in the gameplay action set.
    this.input.keyboard.on('keydown-ENTER', () => this.launch());
    this.input.keyboard.on('keydown-SPACE', () => this.launch());
    this.input.keyboard.on('keydown-ESC', () => this.back());
    this.input.keyboard.on('keydown-BACKSPACE', () => this.back());
    this.input.keyboard.on('keydown-C', () => this.palettes.next());
    this.input.keyboard.on('keydown-M', () => this.toggleMusic());
    this.input.keyboard.on('keydown-Q', () => this.changePage(-1));
    this.input.keyboard.on('keydown-E', () => this.changePage(1));
    this.input.keyboard.on('keydown-PAGE_UP', () => this.changePage(-1));
    this.input.keyboard.on('keydown-PAGE_DOWN', () => this.changePage(1));

    this.applyPalette(this.palettes.current);
    const unsubscribe = this.palettes.onChange((p) => this.applyPalette(p));
    this.events.once('shutdown', unsubscribe);

    // Do not act on buttons already held when arriving here.
    this.playerInput.poll();
    this.devicePrev = new Map();
    this.deviceEdges();
    this.refresh();
  }

  /** Where a level's cell is drawn, on its page. */
  cellPos(index) {
    const onPage = index % PAGE_SIZE;
    const row = Math.floor(onPage / SELECT_COLUMNS);
    const col = onPage % SELECT_COLUMNS;
    return {
      x: GRID_X + col * (GRID.cellW + GRID.gapX),
      y: GRID.top + row * (GRID.cellH + GRID.gapY),
    };
  }

  displayName(name) {
    return LEVEL_FILES[name]?.name ?? name;
  }

  createCells() {
    return LEVEL_ORDER.map((name, index) => {
      const { x, y } = this.cellPos(index);
      const cx = x + GRID.cellW / 2;
      const nameText = this.add
        .text(cx, y + 24, `${index + 1}. ${this.displayName(name)}`, { ...TEXT, fontSize: '13px' })
        .setOrigin(0.5, 0);
      const stateText = this.add
        .text(cx, y + 50, '', { ...TEXT, fontSize: '11px' })
        .setOrigin(0.5, 0);
      this.texts.push(nameText, stateText);
      const zone = this.add
        .zone(cx, y + GRID.cellH / 2, GRID.cellW, GRID.cellH)
        .setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        if (this.done) return;
        this.state.select(index);
        this.refresh();
        if (this.state.canPlay()) this.launch();
      });
      return { index, x, y, nameText, stateText, zone };
    });
  }

  applyPalette(palette) {
    this.palette = palette;
    this.cameras.main.setBackgroundColor(palette.background);
    document.body.style.background = cssColor(palette.background);
    for (const text of this.texts) text.setColor(cssColor(palette.text));
    this.paletteLabel.setText(`palette: ${palette.name}  [C]`);
    this.updateMusicLabel();
    this.refresh();
  }

  updateMusicLabel() {
    this.musicLabel.setText(`music: ${this.music?.muted ? 'off' : 'on'}  [M]`);
  }

  toggleMusic() {
    this.music?.toggleMuted();
    this.updateMusicLabel();
  }

  changePage(delta) {
    if (this.done) return;
    this.state.changePage(delta);
    this.refresh();
  }

  refresh() {
    if (!this.palette) return;
    const palette = this.palette;
    const g = this.gridGraphics;
    g.clear();
    const page = this.state.page;
    const pages = this.state.pageCount;
    this.pageLabel.setText(pages > 1 ? `page ${page + 1} / ${pages}` : '');
    this.prevArrow.setVisible(pages > 1);
    this.nextArrow.setVisible(pages > 1);
    for (const cell of this.cells) {
      const info = this.state.cells[cell.index];
      // Only the current page is shown (and clickable).
      const shown = info.page === page;
      cell.nameText.setVisible(shown);
      cell.stateText.setVisible(shown);
      if (cell.zone.input) cell.zone.input.enabled = shown;
      if (!shown) continue;
      const { x, y } = cell;
      const w = GRID.cellW;
      const h = GRID.cellH;
      const selected = info.selected;
      const unlocked = info.unlocked;
      // Border: thick and exit-colored when selected, exit-colored when
      // unlocked, dimmer terrain color when locked.
      g.lineStyle(selected ? 4 : 2, unlocked ? palette.exit : palette.terrain);
      g.strokeRect(x + 2, y + 2, w - 4, h - 4);
      if (selected) {
        g.fillStyle(palette.exit);
        for (const [ox, oy] of [
          [8, 8],
          [w - 14, 8],
          [8, h - 14],
          [w - 14, h - 14],
        ]) {
          g.fillRect(x + ox, y + oy, 6, 6);
        }
      }
      if (info.completed) {
        g.fillStyle(palette.exit);
        g.fillRect(x + 10, y + h - 14, w - 20, 4);
      }
      if (!unlocked) {
        // A simple padlock in terrain color.
        const cx = x + w / 2;
        const by = y + h - 26;
        g.fillStyle(palette.terrain);
        g.fillRect(cx - 7, by, 14, 10);
        g.fillRect(cx - 4, by - 6, 8, 3);
        g.fillRect(cx - 4, by - 6, 2, 7);
        g.fillRect(cx + 2, by - 6, 2, 7);
      }
      cell.stateText.setText(
        info.completed ? 'completed' : unlocked ? 'open' : 'locked',
      );
    }

    const selectedName = this.state.selectedName;
    const status = this.state.isCompleted(this.state.selectedIndex)
      ? 'completed — replay'
      : this.state.canPlay()
        ? 'open'
        : 'locked — complete the previous level first';
    this.detail.setText(`${this.state.selectedIndex + 1}. ${this.displayName(selectedName)}  —  ${status}`);
  }

  deviceEdges() {
    const edge = {};
    for (const device of this.playerInput.connectedDevices()) {
      const s = device.sample();
      const left = s.moveX <= -0.5;
      const right = s.moveX >= 0.5;
      const down = Boolean(s.down);
      const jump = Boolean(s.jump);
      const restart = Boolean(s.restart);
      const pause = Boolean(s.pause);
      const prev = this.devicePrev.get(device.id);
      if (prev) {
        edge.left = edge.left || (left && !prev.left);
        edge.right = edge.right || (right && !prev.right);
        edge.down = edge.down || (down && !prev.down);
        edge.jump = edge.jump || (jump && !prev.jump);
        // Gamepad Back/Start only; keyboard Esc/Backspace/Enter/Space are
        // handled by Phaser key events above.
        if (device.id.startsWith('gamepad:')) {
          edge.back = edge.back || (restart && !prev.restart) || (pause && !prev.pause);
        }
      }
      this.devicePrev.set(device.id, { left, right, down, jump, restart, pause });
    }
    return edge;
  }

  update() {
    if (this.done) return;
    this.playerInput.poll();
    const edge = this.deviceEdges();
    if (edge.left || edge.right || edge.down) {
      if (edge.left) this.state.move(-1);
      if (edge.right) this.state.move(1);
      if (edge.down) this.state.move(0, 1);
      this.refresh();
    }
    if (edge.jump) this.launch();
    if (edge.back) this.back();
  }

  launch() {
    if (this.done) return;
    const level = this.state.play();
    if (!level) {
      this.detail.setText(`${this.state.selectedIndex + 1}. ${this.displayName(this.state.selectedName)}  —  locked — complete the previous level first`);
      return;
    }
    this.done = true;
    this.playerInput.poll();
    this.playerInput.fillFreeSlotsWithKeyboard();
    this.scene.start('GameScene', {
      level,
      fromSelect: true,
      returnScene: this.returnScene,
    });
  }

  back() {
    if (this.done) return;
    this.done = true;
    this.playerInput.poll();
    this.scene.start(this.returnScene);
  }
}
