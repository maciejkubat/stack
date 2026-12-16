import Phaser from 'phaser';
import { RENDER_SCALE, VIEW } from '../config.js';
import { Title } from '../lobby/Title.js';
import { cssColor } from '../render/color.js';
import { drawMarker } from '../render/markers.js';

// resolution renders the text canvas at the backing-store density so it stays
// sharp on HiDPI screens.
const TEXT = { fontFamily: 'monospace', fontSize: '14px', resolution: RENDER_SCALE };
// The logo: player 2's square standing on player 1's.
const LOGO = { size: 48, y: 230, marker: 20 };
const BLINK = 0.6; // s the prompt is shown, then hidden for as long

// The title screen (US-6.1): the game's name and one prompt. Any button on
// any device starts, and joins that device as player 1 (lobby/Title.js).
export class TitleScene extends Phaser.Scene {
  constructor() {
    super('TitleScene');
  }

  create() {
    this.playerInput = this.registry.get('playerInput');
    this.palettes = this.registry.get('palettes');
    this.music = this.registry.get('music');
    this.cameras.main.setZoom(RENDER_SCALE);
    this.cameras.main.centerOn(VIEW.width / 2, VIEW.height / 2);

    // Debug / development: ?play skips the title and lobby with both players
    // on the keyboard, once: coming back here later (quitting, or after the
    // last level) shows the title. ?levels opens the level select directly.
    const params = new URLSearchParams(window.location.search);
    if (params.has('play') && !this.registry.get('skippedTitle')) {
      this.registry.set('skippedTitle', true);
      this.scene.start('GameScene');
      return;
    }
    if (params.has('levels')) {
      this.scene.start('LevelSelectScene', { returnScene: 'TitleScene' });
      return;
    }

    this.title = new Title(this.playerInput);
    // Buttons held on arrival (e.g. still holding pause after quitting) only
    // count once let go and pressed again.
    this.playerInput.poll();
    this.elapsed = 0;

    this.texts = [
      this.add.text(VIEW.width / 2, 110, 'STACK', { ...TEXT, fontSize: '56px' }).setOrigin(0.5, 0),
      this.add.text(VIEW.width / 2, 180, 'a game for two', TEXT).setOrigin(0.5, 0),
    ];
    this.prompt = this.add.text(VIEW.width / 2, 370, 'press any button to start', { ...TEXT, fontSize: '18px' }).setOrigin(0.5, 0);
    this.texts.push(
      this.prompt,
      this.add
        .text(VIEW.width / 2, 410, 'keyboard: W A S D and the arrow keys     gamepads: any button', { ...TEXT, fontSize: '12px' })
        .setOrigin(0.5, 0),
    );
    this.levelSelectLabel = this.add
      .text(VIEW.width / 2, VIEW.height - 66, 'level select: L  (or click here)', { ...TEXT, fontSize: '12px' })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.openLevelSelect());
    this.texts.push(this.levelSelectLabel);
    this.musicLabel = this.add
      .text(VIEW.width / 2 - 150, VIEW.height - 40, '', { ...TEXT, fontSize: '12px' })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.toggleMusic());
    this.paletteLabel = this.add.text(VIEW.width / 2, VIEW.height - 40, '', { ...TEXT, fontSize: '12px' }).setOrigin(0.5, 0);
    this.texts.push(this.musicLabel, this.paletteLabel);
    this.logo = this.add.graphics();

    this.input.keyboard.on('keydown-C', () => this.palettes.next());
    this.input.keyboard.on('keydown-L', () => this.openLevelSelect());
    this.input.keyboard.on('keydown-M', () => this.toggleMusic());
    this.applyPalette(this.palettes.current);
    const unsubscribe = this.palettes.onChange((p) => this.applyPalette(p));
    this.events.once('shutdown', unsubscribe);
  }

  openLevelSelect() {
    this.scene.start('LevelSelectScene', { returnScene: 'TitleScene' });
  }

  updateMusicLabel() {
    this.musicLabel.setText(`music: ${this.music?.muted ? 'off' : 'on'}  [M]`);
  }

  toggleMusic() {
    this.music?.toggleMuted();
    this.updateMusicLabel();
  }

  applyPalette(palette) {
    this.cameras.main.setBackgroundColor(palette.background);
    document.body.style.background = cssColor(palette.background);
    for (const t of this.texts) t.setColor(cssColor(palette.text));
    this.paletteLabel.setText(`palette: ${palette.name}  [C]`);
    this.updateMusicLabel();

    const g = this.logo;
    const x = (VIEW.width - LOGO.size) / 2;
    g.clear();
    [LOGO.y + LOGO.size, LOGO.y].forEach((y, i) => {
      g.fillStyle(palette.players[i]);
      g.fillRect(x, y, LOGO.size, LOGO.size);
      drawMarker(g, i, x + LOGO.size / 2, y + LOGO.size / 2, LOGO.marker, palette.background);
    });
  }

  update(time, delta) {
    this.playerInput.poll();
    this.title.update();
    if (this.title.started) {
      this.scene.start('LobbyScene');
      return;
    }
    this.elapsed += delta / 1000;
    this.prompt.setVisible(Math.floor(this.elapsed / BLINK) % 2 === 0);
  }
}
