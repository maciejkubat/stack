// Level completion summary (US-6.3): per-level time and restart count, the
// completion screen data, and how its continue prompt is confirmed.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

/** Per-level counters, created when a level starts. */
export function createLevelStats() {
  return {
    time: 0, // seconds of gameplay simulation (pauses and the summary screen excluded)
    restarts: 0, // resets of the level (hold restart, pause Restart, hazard resets)
    finished: false,
  };
}

/** Add one simulated step's dt to the level time; stops once finished. */
export function tickLevelStats(stats, dt) {
  if (!stats.finished) stats.time += dt;
  return stats.time;
}

/** Count one level restart/reset. */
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
 *   action: 'next' | 'select' | 'title', next: string | null, nextName: string | null,
 *   nextLine: string, prompt: string }}
 */
export function buildCompletion({ levelName, levelTitle, stats, fromSelect = false, nextName = null, nextId = null }) {
  const action = fromSelect ? 'select' : nextName ? 'next' : 'title';
  const title = action === 'title' ? 'All levels complete!' : `${levelTitle}: complete!`;
  let nextLine;
  let prompt;
  if (action === 'next') {
    nextLine = `next level: ${nextName}`;
    prompt = 'jump W ↑ A / Enter / click: next level';
  } else if (action === 'select') {
    nextLine = 'back to level select';
    prompt = 'jump W ↑ A / Enter / click: level select';
  } else {
    nextLine = 'back to the title';
    prompt = 'jump W ↑ A / Enter / click: title';
  }
  return {
    levelName,
    title,
    time: stats.time,
    restarts: stats.restarts,
    action,
    next: action === 'next' ? nextId : null,
    nextName: action === 'next' ? nextName : null,
    nextLine,
    prompt,
  };
}

/** True if any player pressed jump or pause to continue past the summary. */
export function confirmCompletion(actions = []) {
  return actions.some((a) => Boolean(a?.jump?.pressed || a?.pause?.pressed));
}
