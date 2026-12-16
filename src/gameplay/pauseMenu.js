// Pause menu rules (US-6.2). Either player's pause button opens the menu; its
// three options are Resume, Restart and Quit. Left/right chooses (with a
// press-edge so holding a direction moves only once), jump confirms, and
// pause again resumes. While the menu is active the game scene does not run
// the fixed-step simulation, so gameplay input and physics are frozen.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

export const PAUSE_OPTIONS = Object.freeze([
  { id: 'resume', label: 'Resume' },
  { id: 'restart', label: 'Restart' },
  { id: 'quit', label: 'Quit' },
]);

/** Per-player pause menu state. */
export function createPauseMenu(playerCount = 2) {
  return {
    active: false,
    index: 0,
    // Last horizontal direction per player, for press-edge navigation.
    prevX: Array.from({ length: playerCount }, () => 0),
  };
}

function directionOf(x) {
  if (x <= -0.5) return -1;
  if (x >= 0.5) return 1;
  return 0;
}

/** Open the menu on Resume, without a held direction moving the selection. */
export function openPause(menu, actions = []) {
  menu.active = true;
  menu.index = 0;
  menu.prevX = menu.prevX.map((_, i) => directionOf(actions[i]?.moveX ?? 0));
}

export function closePause(menu) {
  menu.active = false;
}

export function selectedOption(menu) {
  return PAUSE_OPTIONS[menu.index];
}

/**
 * Feed one poll's player actions into the pause menu.
 * @param {ReturnType<typeof createPauseMenu>} menu
 * @param {import('../input/actions.js').ActionState[]} actions one per player
 * @returns {'opened' | 'resume' | 'restart' | 'quit' | null}
 *   'opened' when the menu was inactive and a pause button was just pressed;
 *   an option id when it was chosen (the menu closes); null otherwise
 */
export function updatePauseMenu(menu, actions = []) {
  if (!menu.active) {
    if (actions.some((a) => a?.pause?.pressed)) {
      openPause(menu, actions);
      return 'opened';
    }
    return null;
  }

  let move = 0;
  actions.forEach((action, i) => {
    const dir = directionOf(action?.moveX ?? 0);
    if (dir !== 0 && menu.prevX[i] !== dir && move === 0) move = dir;
    menu.prevX[i] = dir;
  });
  if (move !== 0) {
    menu.index = (menu.index + move + PAUSE_OPTIONS.length) % PAUSE_OPTIONS.length;
  }

  if (actions.some((a) => a?.jump?.pressed)) {
    const id = PAUSE_OPTIONS[menu.index].id;
    closePause(menu);
    return id;
  }
  if (actions.some((a) => a?.pause?.pressed)) {
    closePause(menu);
    return 'resume';
  }
  return null;
}
