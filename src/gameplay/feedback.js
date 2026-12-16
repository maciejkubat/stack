// Feedback events (US-5.2): detects jumps, landings, newly stacked squares,
// fall-offs (from updatePlayers) and wins, so the scene can trigger squash/
// stretch, sounds and screen shake. Pure JS so it can be unit tested.
//
// A square counts as "landed" when it was airborne on the previous step, is
// on the ground now, and was falling fast enough (not the tiny settle on the
// first step after spawning). Landing on its partner is a "stack", landing on
// terrain or a moving platform is a "land".

export const LAND_MIN_SPEED = 80; // px/s falling before landing makes a sound
export const STACK_MIN_SPEED = 80;

/** Per-player previous-step state for event detection. */
export function createFeedbackTracker(count = 2) {
  return {
    prev: Array.from({ length: count }, () => ({ onGround: false, partner: null, vy: 0 })),
  };
}

function partnerOf(body) {
  return body.groundBody && !body.groundBody.isPlatform ? body.groundBody : null;
}

/**
 * Work out this step's feedback events from the post-step player states.
 * @param {ReturnType<typeof createFeedbackTracker>} tracker
 * @param {{ body: object, jumpState: { justJumped?: boolean } }[]} players
 * @param {{ type: string, player?: number }[]} [stepEvents] events already raised
 *   by gameplay (e.g. wobble fallOff from updatePlayers)
 * @param {{ win?: boolean }} [flags]
 * @returns {{ type: 'jump' | 'land' | 'stack' | 'fallOff' | 'win', player?: number }[]}
 */
export function collectFeedbackEvents(tracker, players, stepEvents = [], flags = {}) {
  const events = [];
  players.forEach((p, i) => {
    const b = p.body;
    const prev = tracker.prev[i] ?? { onGround: false, partner: null, vy: 0 };
    const partner = partnerOf(b);
    if (p.jumpState && p.jumpState.justJumped) {
      events.push({ type: 'jump', player: i });
    }
    if (!prev.onGround && b.onGround && prev.vy > LAND_MIN_SPEED) {
      if (partner && prev.partner !== partner && prev.vy > STACK_MIN_SPEED) {
        events.push({ type: 'stack', player: i });
      } else if (!partner) {
        events.push({ type: 'land', player: i });
      }
    }
    tracker.prev[i] = { onGround: b.onGround, partner, vy: b.vy };
  });
  for (const event of stepEvents) {
    if (event && event.type === 'fallOff') events.push(event);
  }
  if (flags.win) events.push({ type: 'win' });
  return events;
}
