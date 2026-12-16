// Objects shared by every scene for the whole session: the input manager (so
// the lobby's player slots carry into the game) and the palette store. Created
// once in main.js and put in Phaser's registry.

import { PALETTES } from './config.js';
import { InputManager } from './input/InputManager.js';
import { KeyboardState } from './input/KeyboardDevice.js';
import { PaletteStore } from './render/PaletteStore.js';
import { LEVEL_ORDER } from './levels/progress.js';
import { ProgressStore } from './levels/ProgressStore.js';
import { SoundBoard } from './audio/sfx.js';

// localStorage can be missing or throw (privacy settings); then the palette
// choice just isn't remembered.
function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createServices() {
  const keyboard = new KeyboardState();
  const playerInput = new InputManager({
    keyboard,
    getGamepads: () => (navigator.getGamepads ? navigator.getGamepads() : []),
  });
  keyboard.attach(window, playerInput.keyboardCodes());
  const storage = browserStorage();
  return {
    playerInput,
    palettes: new PaletteStore(PALETTES, storage),
    progress: new ProgressStore(LEVEL_ORDER, storage),
    sound: new SoundBoard(),
  };
}
