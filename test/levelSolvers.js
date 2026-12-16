// Test helper: scripted co-op solutions for the test levels (US-4.2), played
// in the real physics with the game's player control. Each solver is a small
// state machine that reacts to the squares' positions, like players would.
// It defines no tests; `node --test` loads every .js file under test/.
import { simulatePair, TS } from './pairSim.js';
import { WOBBLE } from '../src/config.js';
import { wobbleParams } from '../src/gameplay/wobble.js';
import { readLevelFile, loadLevelFile } from './levelFiles.js';

/** Plays a level from its spawns with a per-step script, with the stack wobbling as in the game. */
export function runLevel(name, script, steps = 900) {
  const level = loadLevelFile(name);
  const { history } = simulatePair(readLevelFile(name).map, level.spawns, script, steps, undefined, {
    wobble: wobbleParams(WOBBLE),
  });
  return { level, history };
}

/** A square counts as in the exit when its center is inside the exit zone. */
export function inExit(level, sq) {
  const { x, y, w, h } = level.exit.bounds;
  const cx = sq.x + 16;
  const cy = sq.y + 16;
  return cx >= x && cx <= x + w && cy >= y && cy <= y + h;
}

/** Input that walks a square toward x, stopping within `tol` px. */
const toward = (body, x, tol = 3) => (Math.abs(x - body.x) > tol ? Math.sign(x - body.x) : 0);

/** Walk both into the exit: whoever is in front takes the far spot. */
function walkIntoExit(level, [p1, p2]) {
  const { x, w } = level.exit.bounds;
  // Side by side, one tile in from the far end (a 2-tile exit: exactly filling it).
  const far = x + Math.max(TS, w - 2 * TS);
  const near = far - TS;
  const p1Ahead = p1.x > p2.x;
  return [{ moveX: toward(p1, p1Ahead ? far : near) }, { moveX: toward(p2, p1Ahead ? near : far) }];
}

/**
 * Boost then pull: `bottom` stands against the wall face at `wallX` (its
 * right edge), the top climbs on and jumps over onto the ledge at `ledgeY`
 * (a standing square's y), steps back to pulling range, reaches down, and
 * the bottom jumps against the wall to be pulled up. Then both go to the exit.
 * `bottomJump` is the bottom's approach to the wall before jumping.
 */
function boostThenPull(level, { wallX, ledgeY, bottomStart, bottomJump }) {
  let phase = 'approach';
  const log = [];
  const script = (i, bodies) => {
    const [top, bottom] = bodies; // player 1 climbs, player 2 is the bottom
    const set = (next) => {
      phase = next;
      log.push(`${i}:${next}`);
    };
    switch (phase) {
      case 'approach': {
        // Bottom to its starting spot; top waits.
        const mx = toward(bottom, bottomStart, 1);
        if (mx === 0 && Math.abs(bottom.vx) < 1) set('mount');
        return [{}, { moveX: mx }];
      }
      case 'mount': {
        // Top walks up beside the bottom and stops there.
        const mx = toward(top, bottom.x - TS - 2, 1);
        if (mx === 0 && Math.abs(top.vx) < 1) set('climb');
        return [{ moveX: mx }, {}];
      }
      case 'climb':
        // Jumps straight up, then steers over the bottom once above it.
        if (top.groundBody === bottom && top.onGround) set('settle');
        return [{ jump: true, moveX: top.y + TS < bottom.y ? toward(top, bottom.x, 2) : 0 }, {}];
      case 'settle': {
        // Lines up on the bottom and lets go of jump, ready for a new press.
        const mx = toward(top, bottom.x, 1);
        if (mx === 0 && Math.abs(top.vx) < 1) set('boost');
        return [{ moveX: mx }, {}];
      }
      case 'boost':
        // Off the partner, boosted, steering onto the ledge.
        if (top.onGround && !top.groundBody && top.y === ledgeY) set('position');
        return [{ jump: true, moveX: 1 }, {}];
      case 'position': {
        // One square back from the edge spot, then stand still.
        const target = wallX + TS + 4;
        const mx = toward(top, target, 2);
        if (mx === 0 && Math.abs(top.vx) < 1) set('pull');
        return [{ moveX: mx }, {}];
      }
      case 'pull':
        // Top reaches down; bottom jumps against the wall.
        if (bottom.onGround && bottom.y === ledgeY) set('exit');
        return [{ down: true }, bottomJump(bottom)];
      default:
        return walkIntoExit(level, bodies);
    }
  };
  script.log = log;
  return script;
}

export const SOLVERS = {
  // The Wall: 4 tiles high, face at x 448 (column 14), ledge standing y 320.
  wall: (level) =>
    boostThenPull(level, {
      wallX: 14 * TS,
      ledgeY: 10 * TS,
      bottomStart: 13 * TS,
      bottomJump: () => ({ jump: true, moveX: 1 }),
    }),

  // The Gap: 3-tile pit (columns 11 to 13), far face at x 448, far ledge
  // standing y 352. The bottom waits at the near edge, then takes a run-up
  // and jumps across into the far wall to be pulled up.
  gap: (level) => {
    let runUp = 'back';
    return boostThenPull(level, {
      wallX: 14 * TS,
      ledgeY: 11 * TS,
      bottomStart: 10 * TS,
      bottomJump: (bottom) => {
        if (runUp === 'back') {
          if (bottom.x <= 6 * TS) runUp = 'run';
          return { moveX: -1 };
        }
        return { moveX: 1, jump: bottom.x >= 10 * TS - 8 };
      },
    });
  },

  // Low Ceiling: player 2 starts on player 1; the only way on is a 1-tile
  // tunnel. Player 2 drops off (down + jump), then both walk through.
  ceiling: (level) => {
    let phase = 'drop';
    const log = [];
    const script = (i, bodies) => {
      const [, top] = bodies;
      if (phase === 'drop') {
        if (i > 3 && top.groundBody === null && top.onGround) {
          phase = 'exit';
          log.push(`${i}:exit`);
        }
        return [{}, { down: i >= 3 && i < 6, jump: i === 3 }];
      }
      return walkIntoExit(level, bodies);
    };
    script.log = log;
    return script;
  },

  // Pits: two 3-tile pits (columns 7 to 9 and 18 to 20), a checkpoint
  // between them. Each square runs and jumps both, one at a time: player 2
  // (in front) first, then player 1 once player 2 is past the second pit.
  pits: (level) => {
    const log = [];
    const PAST = 21 * TS;
    // Jump just before each pit's edge (x 224 and 576).
    const run = (body) => ({ moveX: 1, jump: (body.x > 196 && body.x < 224) || (body.x > 548 && body.x < 576) });
    let phase = 'p2';
    const script = (i, bodies) => {
      const [p1, p2] = bodies;
      if (phase === 'p2' && p2.x > PAST && p2.onGround) (phase = 'p1'), log.push(`${i}:p1`);
      if (phase === 'p1' && p1.x > PAST && p1.onGround) (phase = 'exit'), log.push(`${i}:exit`);
      if (phase === 'p2') return [{}, run(p2)];
      if (phase === 'p1') return [run(p1), walkIntoExit(level, bodies)[1]];
      return walkIntoExit(level, bodies);
    };
    script.log = log;
    return script;
  },
};
