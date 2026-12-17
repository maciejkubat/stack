// Level completion summary (US-6.3): per-level time and restart count, the
// completion screen data, and its small menu (Next level, and the way back:
// Level select or Title), chosen with left/right and confirmed with jump.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

/** Per-level counters, created when a level starts. */
export function createLevelStats() {
  return {
    time: 0, // seconds of gameplay simulation (pauses and the summary screen excluded)
    // Every restart: of the whole level (hold restart, pause Restart, a death
    // with no checkpoint) or from a checkpoint (a death after reaching one).
    restarts: 0,
    finished: false,
  };
}

/** Add one simulated step's dt to the level time; stops once finished. */
export function tickLevelStats(stats, dt) {
  if (!stats.finished) stats.time += dt;
  return stats.time;
}

/** Count one restart (of the level, or from a checkpoint). */
export function countRestart(stats) {
  stats.restarts += 1;
  return stats.restarts;
}

/** Freeze the level time (called when both squares reach the exit). */
export function finishLevelStats(stats) {
  stats.finished = true;
  return stats;
}

/** Format seconds as "12.3 s" or "1:05.2" for the summary screen. */
export function formatTime(seconds) {
  const s = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const rounded = Math.round(s * 10) / 10;
  if (rounded < 60) return `${rounded.toFixed(1)} s`;
  const minutes = Math.floor(rounded / 60);
  const rest = rounded - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

/**
 * Build what the complete screen shows.
 * @param {object} options
 * @param {string} options.levelName level file id
 * @param {string} options.levelTitle display name, e.g. "Stack"
 * @param {ReturnType<typeof createLevelStats>} options.stats
 * @param {boolean} [options.fromSelect] launched from level select
 * @param {string | null} [options.nextName] next level display name, or null
 * @param {string | null} [options.nextId] next level id, for GameScene
 * @returns {{ levelName: string, title: string, time: number, restarts: number,
 *   options: { id: 'next' | 'select' | 'title', label: string }[],
 *   action: 'next' | 'select' | 'title', next: string | null, nextName: string | null,
 *   nextLine: string, prompt: string }}
 *   options: the menu, Next level first when there is one, then the way back
 *   (Level select when launched from it, else Title); action: the default
 */
export function buildCompletion({ levelName, levelTitle, stats, fromSelect = false, nextName = null, nextId = null }) {
  const hasNext = Boolean(nextId);
  const back = fromSelect ? { id: 'select', label: 'Level select' } : { id: 'title', label: 'Title' };
  const options = hasNext ? [{ id: 'next', label: 'Next level' }, back] : [back];
  const title = !hasNext && !fromSelect ? 'All levels complete!' : `${levelTitle}: complete!`;
  const nextLine = hasNext
    ? `next level: ${nextName ?? nextId}`
    : fromSelect
      ? 'back to level select'
      : 'back to the title';
  const prompt =
    options.length > 1
      ? '← → / A D: choose    jump W ↑ A / Enter / click: confirm'
      : `jump W ↑ A / Enter / click: ${back.label.toLowerCase()}`;
  return {
    levelName,
    title,
    time: stats.time,
    restarts: stats.restarts,
    options,
    action: options[0].id,
    next: hasNext ? nextId : null,
    nextName: hasNext ? (nextName ?? nextId) : null,
    nextLine,
    prompt,
  };
}

/** True if any player pressed jump or pause to continue past the summary. */
export function confirmCompletion(actions = []) {
  return actions.some((a) => Boolean(a?.jump?.pressed || a?.pause?.pressed));
}

function directionOf(x) {
  if (x <= -0.5) return -1;
  if (x >= 0.5) return 1;
  return 0;
}

/**
 * The summary's menu state: the selected option (the first, Next level when
 * there is one). Directions already held when the screen appears don't move it.
 */
export function createCompletionMenu(actions = []) {
  return { index: 0, prevX: actions.map((a) => directionOf(a?.moveX ?? 0)) };
}

/**
 * Feed one poll's player actions into the summary's menu: left/right move the
 * selection (once per press), jump or pause confirms it.
 * @param {ReturnType<typeof createCompletionMenu>} menu
 * @param {{ id: string }[]} options
 * @returns {string | null} the chosen option id, or null
 */
export function updateCompletionMenu(menu, options, actions = []) {
  let move = 0;
  actions.forEach((action, i) => {
    const dir = directionOf(action?.moveX ?? 0);
    if (dir !== 0 && menu.prevX[i] !== dir && move === 0) move = dir;
    menu.prevX[i] = dir;
  });
  if (move !== 0) menu.index = Math.max(0, Math.min(options.length - 1, menu.index + move));
  return confirmCompletion(actions) ? options[menu.index].id : null;
}
