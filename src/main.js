import Phaser from 'phaser';
import { VIEW, RENDER_SCALE, PALETTES, MOVEMENT, JUMP, WOBBLE } from './config.js';
import { createServices } from './services.js';
import { TitleScene } from './scenes/TitleScene.js';
import { LobbyScene } from './scenes/LobbyScene.js';
import { LevelSelectScene } from './scenes/LevelSelectScene.js';
import { GameScene } from './scenes/GameScene.js';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  // Backing store at high-DPI resolution; cameras zoom by RENDER_SCALE so
  // all game code and scene layout stay in logical VIEW pixels.
  width: VIEW.width * RENDER_SCALE,
  height: VIEW.height * RENDER_SCALE,
  // Default palette; scenes apply the player's chosen palette on start.
  backgroundColor: PALETTES[0].background,
  // No multisampling: the camera zooms to fractional scales (US-5.3), and
  // blended edge pixels would be colors outside the palette (docs/palette.md).
  antialiasGL: false,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  // Phaser's built-in physics is intentionally not used: the game runs its
  // own deterministic fixed-step physics (US-7.1).
  // The first scene starts automatically: the title (?play skips to the game).
  // Then the lobby, then the levels; quitting or finishing goes back to the title.
  scene: [TitleScene, LobbyScene, LevelSelectScene, GameScene],
});

// Shared by every scene: the input manager (the lobby's slots carry into the
// game) and the palette store.
const services = createServices();
game.registry.set('playerInput', services.playerInput);
game.registry.set('palettes', services.palettes);
game.registry.set('progress', services.progress);
game.registry.set('sound', services.sound);
game.registry.set('music', services.music);
game.registry.set('sizes', services.sizes);
// Unlock Web Audio and start the looping music on the first user gesture
// (browsers block autoplay).
const unlockAudio = () => {
  services.sound.unlock();
  services.music.start();
};
window.addEventListener('keydown', unlockAudio, { once: true });
window.addEventListener('pointerdown', unlockAudio, { once: true });

// Exposed for debugging from the browser console.
window.game = game;
// Live tuning, e.g. `stack.MOVEMENT.maxSpeed = 300`, `stack.JUMP.height = 96` or
// `stack.WOBBLE.sensitivity = 0.03`.
// Applies immediately; reload to go back to the values in config.js.
window.stack = { MOVEMENT, JUMP, WOBBLE };
