import Phaser from 'phaser';
import { PHYSICS, RENDER_SCALE, VIEW } from '../config.js';
import { Lobby } from '../lobby/Lobby.js';
import { playerSizes, sizeCycleDirection, sizeMode } from '../gameplay/sizes.js';
import { heldButtonNames } from '../input/heldButtons.js';
import { cssColor } from '../render/color.js';
import { drawMarker } from '../render/markers.js';

const TEXT = { fontFamily: 'monospace', fontSize: '14px', resolution: RENDER_SCALE };
const SLOT = { width: 300, height: 220, gap: 60, y: 150 };
// The player square shown in each slot.
const SQUARE = { size: 64, y: 50, marker: 28 };

// The lobby (US-3.1): two player slots; press any button on a gamepad or a
// keyboard half to join, your restart button to leave (with nobody in, it goes
// back to the title, US-6.1). With both slots filled, the game starts after a
// short countdown. Each slot shows its player's square in their color
// with their marker: an outline while empty, filled in once someone joins.
export class LobbyScene extends Phaser.Scene {
  constructor() {
    super('LobbyScene');
  }

  create() {
    this.playerInput = this.registry.get('playerInput');
    this.palettes = this.registry.get('palettes');
    this.music = this.registry.get('music');
    this.cameras.main.setZoom(RENDER_SCALE);
    this.cameras.main.centerOn(VIEW.width / 2, VIEW.height / 2);

    this.lobby = new Lobby(this.playerInput);
    // Square sizes (US-2.5): a joined player's left/right cycles the choice.
    this.sizes = this.registry.get('sizes');
    this.sizePrev = this.playerInput.players.map(() => 0);
    this.texts = [];
    this.title = this.addText(VIEW.width / 2, 60, 'JOIN', { fontSize: '40px' }).setOrigin(0.5, 0);
    this.addText(VIEW.width / 2, 110, 'two players, one stack', {}).setOrigin(0.5, 0);
    this.frames = this.add.graphics();
    this.squares = this.add.graphics();
    this.slots = [0, 1].map((i) => this.createSlot(i));
    this.sizeLine = this.addText(VIEW.width / 2, SLOT.y + SLOT.height + 14, '', {}).setOrigin(0.5, 0);
    this.hint = this.addText(VIEW.width / 2, SLOT.y + SLOT.height + 40, '', {}).setOrigin(0.5, 0);
    this.backHint = this.addText(VIEW.width / 2, VIEW.height - 40, '', { fontSize: '12px' }).setOrigin(0.5, 0);
    this.levelSelectLabel = this.addText(VIEW.width / 2 - 140, VIEW.height - 64, 'level select: L  (or click here)', {
      fontSize: '12px',
    })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.openLevelSelect());
    this.musicLabel = this.addText(VIEW.width / 2 + 140, VIEW.height - 64, '', { fontSize: '12px' })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.toggleMusic());

    this.updateMusicLabel();
    this.applyPalette(this.palettes.current);
    const unsubscribe = this.palettes.onChange((p) => this.applyPalette(p));
    this.events.once('shutdown', unsubscribe);
    this.input.keyboard.on('keydown-L', () => this.openLevelSelect());
    this.input.keyboard.on('keydown-M', () => this.toggleMusic());
  }

  slotX(i) {
    const total = 2 * SLOT.width + SLOT.gap;
    return (VIEW.width - total) / 2 + i * (SLOT.width + SLOT.gap);
  }

  createSlot(i) {
    const x = this.slotX(i);
    const cx = x + SLOT.width / 2;
    return {
      header: this.addText(cx, SLOT.y + 16, `P${i + 1}`, { fontSize: '20px' }).setOrigin(0.5, 0),
      status: this.addText(cx, SLOT.y + 130, '', {}).setOrigin(0.5, 0),
      detail: this.addText(cx, SLOT.y + 156, '', { fontSize: '12px' }).setOrigin(0.5, 0),
      // Live key test (T-3.2.3): which of this player's buttons are held now.
      keys: this.addText(cx, SLOT.y + 182, '', { fontSize: '12px' }).setOrigin(0.5, 0),
    };
  }

  addText(x, y, text, style) {
    const t = this.add.text(x, y, text, { ...TEXT, ...style });
    this.texts.push(t);
    return t;
  }

  openLevelSelect() {
    this.scene.start('LevelSelectScene', { returnScene: 'LobbyScene' });
  }

  updateMusicLabel() {
    this.musicLabel.setText(`music: ${this.music?.muted ? 'off' : 'on'}  [M]`);
  }

  toggleMusic() {
    this.music?.toggleMuted();
    this.updateMusicLabel();
  }

  applyPalette(palette) {
    this.palette = palette;
    this.cameras.main.setBackgroundColor(palette.background);
    document.body.style.background = cssColor(palette.background);
    for (const t of this.texts) t.setColor(cssColor(palette.text));
    this.drawFrames();
  }

  drawFrames() {
    this.frames.clear();
    this.frames.lineStyle(2, this.palette.terrain);
    for (let i = 0; i < 2; i++) this.frames.strokeRect(this.slotX(i), SLOT.y, SLOT.width, SLOT.height);
  }

  drawSquares() {
    const g = this.squares;
    const { players, background } = this.palette;
    const sizes = playerSizes(this.sizes?.mode);
    g.clear();
    this.lobby.devices.forEach((device, i) => {
      // Drawn at the player's size (US-2.5), standing on the same floor.
      const size = Math.round((SQUARE.size * sizes[i].w) / PHYSICS.tileSize);
      const x = this.slotX(i) + (SLOT.width - size) / 2;
      const y = SLOT.y + SQUARE.y + SQUARE.size - size;
      const cx = x + size / 2;
      const cy = y + size / 2;
      const marker = Math.round((SQUARE.marker * size) / SQUARE.size);
      if (device) {
        g.fillStyle(players[i]);
        g.fillRect(x, y, size, size);
        drawMarker(g, i, cx, cy, marker, background);
      } else {
        g.lineStyle(2, players[i]);
        g.strokeRect(x + 1, y + 1, size - 2, size - 2);
        drawMarker(g, i, cx, cy, marker, players[i]);
      }
    });
  }

  update(time, delta) {
    this.playerInput.poll();
    this.lobby.update(delta / 1000);
    if (this.lobby.started) {
      this.scene.start('GameScene');
      return;
    }
    if (this.lobby.back) {
      this.scene.start('TitleScene');
      return;
    }

    const dir = sizeCycleDirection(this.sizePrev, this.playerInput.players, this.lobby.devices.map(Boolean));
    if (dir !== 0 && this.sizes) this.sizes.cycle(dir);
    const mode = sizeMode(this.sizes?.mode);
    const sizes = playerSizes(mode.id);
    this.sizeLine.setText(`sizes: ${mode.label}    (← → / A D to change)`);

    this.lobby.devices.forEach((device, i) => {
      const view = this.slots[i];
      view.header.setText(mode.id === 'equal' ? `P${i + 1}` : `P${i + 1} · ${sizes[i].name}`);
      if (device) {
        view.status.setText(device.label);
        view.detail.setText(`leave: ${device.buttonNames.restart}`);
        const held = heldButtonNames(device);
        view.keys.setText(held.length ? `held: ${held.join(' ')}` : 'key test: hold your keys');
      } else {
        view.status.setText('press any button to join');
        view.detail.setText('keyboard: W or ↑   gamepad: any button');
        view.keys.setText('');
      }
    });
    const { countdown } = this.lobby;
    this.hint.setText(
      countdown === null
        ? 'waiting for players'
        : this.lobby.anyoneHolding
          ? 'both players in: let go of all buttons to start'
          : `starting in ${countdown.toFixed(1)}   (leave to cancel)`,
    );
    this.backHint.setText(
      this.lobby.empty ? 'back to the title: R / Backspace / gamepad Back' : 'leave: R / Backspace / gamepad Back',
    );
    this.drawSquares();
  }
}
