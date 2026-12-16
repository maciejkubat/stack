// Pull up (US-2.6): a square standing near the top edge of a wall, holding
// down, lifts its partner up onto the ledge when the partner jumps against
// the wall just below it.
//
// The helper can stand anywhere from right at the edge (even hanging over
// it) to a couple of squares back. If it is standing where the climber will
// land, it steps back to make room during the lift.
//
// The lift is a short scripted move, up the wall face and then over onto the
// ledge, through space checked to be free before it starts. It moves the
// squares by setting their velocities (the climber's gravity off), so the
// physics still moves them and drawing stays smooth.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

/** Per-player pull-up state, for the square being lifted. */
export function createPullState() {
  return {
    active: false,
    phase: 'up', // 'up' the wall face, then 'over' onto the ledge
    liftY: 0, // top-left y when standing on the ledge
    targetX: 0, // top-left x on the ledge
    helper: null, // the square doing the pulling
    helperTargetX: null, // where the helper steps back to, or null if it needn't
  };
}

/**
 * Where a helper reaching down from where it stands would catch a climber:
 * the wall face of the nearest edge of its ledge in direction `dir`, within
 * reach of the helper. Used for the pull-up itself and for drawing the rope.
 * @returns {{ face: number, col: number, row: number, ledgeTop: number } | null}
 */
export function reachingEdge(helper, dir, world, params) {
  if (!helper.onGround || helper.groundBody) return null;
  const tm = world.tileMap;
  const ts = tm.tileSize;
  const ledgeTop = helper.y + helper.h;
  const row = ledgeTop / ts;
  if (!Number.isInteger(row)) return null;
  // The edge column: the last solid column under the ledge in direction dir.
  // Walk outward from under the helper's trailing side (always over solid
  // ground, even when the helper hangs over the edge), up to helperRange
  // beyond its leading side.
  const startCol = dir > 0 ? Math.floor(helper.x / ts) : Math.floor((helper.x + helper.w - 1) / ts);
  for (let k = 0; k <= Math.ceil((params.helperRange + helper.w) / ts) + 1; k++) {
    const col = startCol + dir * k;
    if (!tm.isSolid(col, row) || tm.isSolid(col, row - 1)) return null; // not a flat ledge
    const next = col + dir;
    if (!tm.isSolid(next, row)) {
      const face = dir > 0 ? (col + 1) * ts : col * ts;
      // Too far back from the edge to reach down.
      const distance = dir > 0 ? face - (helper.x + helper.w) : helper.x - face;
      if (distance > params.helperRange) return null;
      return { face, col, row, ledgeTop };
    }
  }
  return null;
}

/**
 * The lift plan if `helper` can pull `climber` up right now, else null.
 * @param {object} climber
 * @param {object} helper
 * @param {{ down: { held: boolean } }} helperActions
 * @param {import('../physics/World.js').World} world
 * @param {typeof import('../config.js').PULL_UP} params
 * @returns {{ liftY: number, targetX: number, helperTargetX: number | null } | null}
 */
export function findPullUp(climber, helper, helperActions, world, params) {
  // The helper reaches down from solid ground (not from on top of its partner).
  if (!helperActions.down.held || !helper.onGround || helper.groundBody) return null;
  // The climber is in the air, on its own.
  if (climber.onGround || climber.groundBody || climber.passThrough) return null;

  // The edge on the climber's side of the helper.
  const dir = climber.x + climber.w / 2 < helper.x + helper.w / 2 ? -1 : 1;
  const edge = reachingEdge(helper, dir, world, params);
  if (!edge) return null;
  const { face, col, row, ledgeTop } = edge;

  // Not already above the ledge, and its top within reach below the ledge top.
  if (climber.y + climber.h <= ledgeTop || climber.y - ledgeTop > params.reach) return null;

  // Up against that wall face (within maxGap), on the open side.
  const gap = dir > 0 ? climber.x - face : face - (climber.x + climber.w);
  if (gap < 0 || gap > params.maxGap) return null;
  const ts = world.tileMap.tileSize;
  const feetRow = Math.floor((climber.y + climber.h - 1) / ts);
  if (!world.tileMap.isSolid(col, feetRow)) return null; // a wall below the edge, not a gap

  // The climber lands on the edge column. If the helper stands there, it
  // steps back to just beyond that spot.
  const targetX = col * ts;
  const liftY = ledgeTop - climber.h;
  const overlapsSpot = helper.x < targetX + climber.w && helper.x + helper.w > targetX;
  let helperTargetX = null;
  if (overlapsSpot) {
    helperTargetX = dir > 0 ? targetX - helper.w : targetX + climber.w;
    if (!world.isAreaFree(helperTargetX, helper.y, helper.w, helper.h, [helper, climber])) return null;
  }

  // The whole path is free: straight up beside the wall, then over. A helper
  // hanging over the edge may be in the way up; it steps back first.
  const up = world.isAreaFree(climber.x, liftY, climber.w, climber.y + climber.h - liftY, [climber, helper]);
  const left = Math.min(climber.x, targetX);
  const over = world.isAreaFree(left, liftY, Math.abs(targetX - climber.x) + climber.w, climber.h, [climber, helper]);
  if (!up || !over) return null;

  return { liftY, targetX, helperTargetX };
}

/** Starts a pull-up if possible. @returns {boolean} true if one started */
export function tryStartPull(climber, helper, helperActions, state, world, params) {
  if (state.active) return false;
  const plan = findPullUp(climber, helper, helperActions, world, params);
  if (!plan) return false;
  Object.assign(state, { active: true, phase: 'up', helper, ...plan });
  return true;
}

/** True while `body` is stepping back to make room for a pull-up it is doing. */
export function isSteppingBack(body, pullStates) {
  return pullStates.some((s) => s.active && s.helper === body && s.helperTargetX !== null);
}

const near = (a, b) => Math.abs(a - b) < 1e-6;

/**
 * Drives an active pull-up for one step: the helper steps back if needed,
 * and the climber rises up the wall face, waits until the spot is clear,
 * then moves over onto the ledge. Call after both squares' jump updates, so
 * it overrides them, and before `World.step`.
 * @returns {boolean} true while the pull-up is still in control of the climber
 */
export function updatePull(climber, state, params, dt) {
  if (!state.active) return false;
  const step = params.speed * dt;
  const { helper } = state;

  // The helper stepping back.
  if (state.helperTargetX !== null) {
    if (near(helper.x, state.helperTargetX)) {
      helper.x = state.helperTargetX;
      helper.vx = 0;
      state.helperTargetX = null;
    } else if (helper.touching.left || helper.touching.right) {
      return abort(climber, state);
    } else {
      const dx = state.helperTargetX - helper.x;
      helper.vx = (Math.sign(dx) * Math.min(step, Math.abs(dx))) / dt;
    }
  }

  if (state.phase === 'up') {
    if (near(climber.y, state.liftY)) {
      climber.y = state.liftY; // remove floating point dust before moving over the edge
      if (state.helperTargetX === null) state.phase = 'over';
    } else if (climber.y < state.liftY || climber.touching.up) {
      return abort(climber, state); // knocked off the path
    }
  }
  if (state.phase === 'over' && near(climber.x, state.targetX)) {
    climber.x = state.targetX;
    climber.vx = 0;
    climber.vy = 0;
    state.active = false; // standing on the ledge; normal control from the next step
    return false;
  }
  if (state.phase === 'over' && (climber.touching.left || climber.touching.right)) {
    return abort(climber, state); // something moved into the way
  }

  climber.gravityScale = 0;
  if (state.phase === 'up') {
    // Held in place while a helper hanging over the edge is still above it,
    // then rises to the ledge top and holds there until the spot is clear.
    const helperAbove = helper.x < climber.x + climber.w && helper.x + helper.w > climber.x;
    climber.vx = 0;
    climber.vy = helperAbove ? 0 : -Math.min(step, climber.y - state.liftY) / dt;
  } else {
    const dx = state.targetX - climber.x;
    climber.vx = (Math.sign(dx) * Math.min(step, Math.abs(dx))) / dt;
    climber.vy = 0;
  }
  return true;
}

function abort(climber, state) {
  state.active = false;
  state.helperTargetX = null;
  climber.vx = 0;
  climber.vy = 0;
  return false;
}
