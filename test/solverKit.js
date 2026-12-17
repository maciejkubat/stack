// Test helper: the building blocks of the scripted level solutions
// (test/levelSolvers.js, test/planSolvers.js): simulating a level in the real
// physics with its hazards, and small controllers that walk, hop spikes, ride
// moving platforms, boost and pull up, and relay buttons, like players would.
// It defines no tests; `node --test` loads every .js file under test/.
import { JUMP, MOVEMENT, PHYSICS, RESTART, WOBBLE } from '../src/config.js';
import { ActionState, neutralSample } from '../src/input/actions.js';
import { createDismountState } from '../src/gameplay/dismount.js';
import { createJumpState, jumpParams } from '../src/gameplay/jump.js';
import { movementParams } from '../src/gameplay/movement.js';
import { updatePlayers } from '../src/gameplay/players.js';
import { createPullState } from '../src/gameplay/pullUp.js';
import { createCheckpointState, updateCheckpoints } from '../src/gameplay/respawn.js';
import { createWobbleState, wobbleParams } from '../src/gameplay/wobble.js';
import {
  afterWorldStep,
  beforeWorldStep,
  createHazards,
  handleHazards,
} from '../src/gameplay/hazards.js';
import { createBody } from '../src/physics/Body.js';
import { World } from '../src/physics/World.js';
import { playerSizes, sizeJumpParams, sizeMovementParams, spawnPositions } from '../src/gameplay/sizes.js';
import { readLevelFile, loadLevelFile } from './levelFiles.js';

export const DT = 1 / PHYSICS.stepHz;
export const TS = PHYSICS.tileSize;
/**
 * Steps a small square (US-2.5) holds jump for a spike hop: released then, its
 * jump is cut to about 81 px high, like a regular square's full jump.
 */
export const SMALL_HOP_HOLD = 4;

/**
 * Simulates a loaded level (with its hazards, checkpoints, spikes and doors)
 * for both players with the game's control and physics. `script(step, bodies,
 * ctx)` returns one input per player. `sizes`: the size mode (US-2.5), as in
 * the game: 'equal' (default), 'p1-big' or 'p2-big'.
 */
export function simulateLevel(level, script, steps = 900, { sizes = 'equal' } = {}) {
  const jump = jumpParams(JUMP, DT);
  const movement = movementParams(MOVEMENT);
  const wobble = wobbleParams(WOBBLE);
  const world = new World({ tileMap: level.tileMap, gravity: jump.gravity, maxFallSpeed: jump.maxFallSpeed });
  const hazards = createHazards(level, world);
  const profiles = playerSizes(sizes);
  const starts = spawnPositions(level.spawns, profiles, TS);
  const bodies = level.spawns.map((s, i) => {
    const size = profiles[i];
    const body = world.addBody(createBody({ ...starts[i], w: size.w, h: size.h, id: i + 1 }));
    body.wobbleScale = size.wobbleScale;
    return body;
  });
  const players = bodies.map((body, i) => ({
    body,
    actions: new ActionState(),
    jumpState: createJumpState(),
    dismountState: createDismountState(),
    pullState: createPullState(),
    checkpointState: createCheckpointState(),
    wobbleState: createWobbleState(),
    movement: sizeMovementParams(MOVEMENT, profiles[i]),
    jump: sizeJumpParams(JUMP, profiles[i], DT),
  }));
  const history = [];
  const events = [];

  for (let i = 0; i < steps; i++) {
    const ctx = { level, world, hazards, players, history, events };
    const inputs = script(i, bodies, ctx) || [];
    players.forEach((pl, k) => {
      const input = inputs[k] || {};
      pl.actions.update({
        ...neutralSample(),
        moveX: input.moveX || 0,
        jump: Boolean(input.jump),
        down: Boolean(input.down),
      });
    });
    beforeWorldStep(hazards, players, DT);
    updatePlayers(players, world, movement, jump, DT, undefined, wobble);
    world.step(DT);
    afterWorldStep(hazards);
    updateCheckpoints(level, players);
    const outcome = handleHazards(level, players, world, RESTART.fallMargin);
    if (outcome) events.push({ step: i, type: outcome });
    history.push(
      players.map(({ body: b, jumpState, dismountState, pullState, wobbleState }) => {
        const groundIndex = b.groundBody ? bodies.indexOf(b.groundBody) : -1;
        return {
          x: b.x,
          y: b.y,
          w: b.w,
          h: b.h,
          vx: b.vx,
          vy: b.vy,
          onGround: b.onGround,
          groundBody: groundIndex === -1 ? null : groundIndex,
          onPlatform: Boolean(b.groundBody && b.groundBody.isPlatform),
          rider: b.rider ? bodies.indexOf(b.rider) : null,
          groundWasPartner: jumpState.groundWasPartner,
          dismounting: dismountState.active,
          pulled: pullState.active,
          lean: wobbleState.lean,
          warning: wobbleState.warning,
        };
      }),
    );
  }
  return { level, world, hazards, bodies, players, history, events };
}

/** Plays a level from its spawns with a per-step script. */
export function runLevel(name, script, steps = 900, options = {}) {
  const level = loadLevelFile(name);
  const result = simulateLevel(level, script, steps, options);
  return { ...result, level };
}

/** A square counts as in the exit when its center is inside the exit zone. */
export function inExit(level, sq) {
  const { x, y, w, h } = level.exit.bounds;
  const cx = sq.x + 16;
  const cy = sq.y + 16;
  return cx >= x && cx <= x + w && cy >= y && cy <= y + h;
}

/** Input that walks a square toward x, stopping within `tol` px. */
export const toward = (body, x, tol = 3) => (Math.abs(x - body.x) > tol ? Math.sign(x - body.x) : 0);

/** Walk both into the exit: whoever is in front takes the far spot. */
export function walkIntoExit(level, [p1, p2]) {
  const { x, w } = level.exit.bounds;
  const far = x + Math.max(TS, w - 2 * TS);
  const near = far - TS;
  const p1Ahead = p1.x > p2.x;
  return [{ moveX: toward(p1, p1Ahead ? far : near) }, { moveX: toward(p2, p1Ahead ? near : far) }];
}

/**
 * Moves right/left toward a target while jumping over obstacles `{x, width}`
 * (spikes, or a partner standing in the way).
 */
export class Runner {
  constructor({ lead = 24, hold = 12 } = {}) {
    this.jumpHold = 0;
    this.lead = lead;
    this.hold = hold;
  }

  input(body, target, obstacles = []) {
    let jump = false;
    if (this.jumpHold > 0) {
      this.jumpHold -= 1;
      jump = true;
    } else if (body.onGround) {
      const front = body.x + body.w;
      for (const o of obstacles) {
        if (o.x + o.width <= body.x + 1) continue;
        // Ahead, or already touching it (landing right against a partner).
        if (o.x >= front - 1) {
          if (o.x - front <= this.lead) {
            // A small square (US-2.5) jumps higher and runs faster: it lets go
            // of jump early, for a hop like a regular square's, or it would
            // land in the next spikes.
            this.jumpHold = body.w < TS ? Math.min(this.hold, SMALL_HOP_HOLD) : this.hold;
            jump = true;
          }
          break;
        }
      }
    }
    return { moveX: toward(body, target, 2), jump };
  }
}

/**
 * Crosses a horizontal moving platform: waits at the edge, boards when the
 * platform is back at its start, rides to the far end, then is done.
 */
export function makeCrosser(def, { leftTargets, offsets, endTol = 4 }) {
  let phase = 'edge';
  return {
    get phase() {
      return phase;
    },
    get done() {
      return phase === 'done';
    },
    input([p1, p2], platform) {
      if (phase === 'edge') {
        const at1 = Math.abs(p1.x - leftTargets[0]) <= 3 && Math.abs(p1.vx) < 12;
        const at2 = Math.abs(p2.x - leftTargets[1]) <= 3 && Math.abs(p2.vx) < 12;
        if (at1 && at2 && p1.onGround && p2.onGround && platform.x <= def.fromX + 4) {
          phase = 'board';
        }
        return [{ moveX: toward(p1, leftTargets[0], 2) }, { moveX: toward(p2, leftTargets[1], 2) }];
      }
      if (phase === 'board') {
        const t1 = platform.x + offsets[0];
        const t2 = platform.x + offsets[1];
        const ok1 = p1.groundBody === platform;
        const ok2 = p2.groundBody === platform;
        if (ok1 && ok2 && Math.abs(p1.x - t1) <= 4 && Math.abs(p2.x - t2) <= 4) {
          phase = 'ride';
        }
        return [{ moveX: toward(p1, t1, 1) }, { moveX: toward(p2, t2, 1) }];
      }
      if (phase === 'ride') {
        if (platform.x >= def.toX - endTol) phase = 'done';
        return [{}, {}];
      }
      return [{}, {}];
    },
  };
}

/**
 * Boost then pull: `bottom` stands against the wall face at `wallX` (its
 * right edge), the top climbs on and jumps over onto the ledge at `ledgeY`
 * (a standing square's y), steps back to pulling range, reaches down, and
 * the bottom jumps against the wall to be pulled up. Then both go to the exit.
 */
export function makeBoostPull(level, { wallX, ledgeY, bottomStart, bottomJump, top = 0, bottom = 1 }) {
  let phase = 'approach';
  const log = [];
  const script = (i, bodies) => {
    const t = bodies[top];
    const b = bodies[bottom];
    const setInputs = (it, ib) => {
      const inputs = [{}, {}];
      inputs[top] = it;
      inputs[bottom] = ib;
      return inputs;
    };
    const set = (next) => {
      phase = next;
      log.push(`${i}:${next}`);
    };
    switch (phase) {
      case 'approach': {
        const mx = toward(b, bottomStart, 1);
        if (mx === 0 && Math.abs(b.vx) < 1) set('mount');
        return setInputs({}, { moveX: mx });
      }
      case 'mount': {
        const mx = toward(t, b.x - t.w - 2, 1);
        if (mx === 0 && Math.abs(t.vx) < 1) set('climb');
        return setInputs({ moveX: mx }, {});
      }
      case 'climb':
        if (t.groundBody === b && t.onGround) set('settle');
        return setInputs(
          { jump: true, moveX: t.y + t.h < b.y ? toward(t, b.x, 2) : 0 },
          {},
        );
      case 'settle': {
        const mx = toward(t, b.x, 1);
        if (mx === 0 && Math.abs(t.vx) < 1) set('boost');
        return setInputs({ moveX: mx }, {});
      }
      case 'boost':
        if (t.onGround && !t.groundBody && t.y + t.h === ledgeY + TS) set('position');
        return setInputs({ jump: true, moveX: 1 }, {});
      case 'position': {
        const target = wallX + TS + 4;
        const mx = toward(t, target, 2);
        if (mx === 0 && Math.abs(t.vx) < 1) set('pull');
        return setInputs({ moveX: mx }, {});
      }
      case 'pull':
        if (b.onGround && b.y + b.h === ledgeY + TS) set('exit');
        return setInputs({ down: true }, bottomJump(b));
      default:
        return walkIntoExit(level, bodies);
    }
  };
  script.log = log;
  return script;
}

/** Tutorial carry: bottom walks right and hops each step face; top rides. */
export function carryStepsSolver(level, faces) {
  let nextFace = 0;
  let jumpHold = 0;
  const targetX = level.exit.bounds.x + 16;
  const script = (i, bodies) => {
    const [bottom] = bodies;
    let jump = false;
    if (jumpHold > 0) {
      jumpHold -= 1;
      jump = true;
    } else if (bottom.onGround && nextFace < faces.length) {
      const gap = faces[nextFace] - (bottom.x + bottom.w);
      if (gap <= 26 && gap > -8) {
        jumpHold = 10;
        jump = true;
        nextFace += 1;
      }
    }
    return [{ moveX: toward(bottom, targetX, 2), jump }, {}];
  };
  script.log = [];
  return script;
}

/** Doors lesson / Split: one player holds each button in turn while the other crosses. */
export function doorSplitSolver(level, { preSpikes = [] } = {}) {
  const [b1, b2] = level.buttons;
  const { x, w } = level.exit.bounds;
  const near = x;
  const far = x + Math.max(TS, w - 2 * TS);
  const spikeObstacles = preSpikes.map((sx) => ({ x: sx, width: TS }));
  const run1 = new Runner();
  const run2 = new Runner();
  let phase = 'p2-to-button1';
  const log = [];

  const script = (i, bodies, ctx) => {
    const [p1, p2] = bodies;
    const set = (next) => {
      phase = next;
      log.push(`${i}:${next}`);
    };
    if (phase === 'p2-to-button1') {
      const inp2 = run2.input(p2, b1.x, spikeObstacles);
      if (
        p2.onGround &&
        Math.abs(p2.x - b1.x) < 4 &&
        Math.abs(p2.vx) < 8 &&
        ctx.level.buttons[0].pressed
      ) {
        set('p1-to-button2');
      }
      return [{}, inp2];
    }
    if (phase === 'p1-to-button2') {
      const obst = [...spikeObstacles, { x: p2.x, width: TS }];
      const inp1 = run1.input(p1, b2.x, obst);
      if (
        p1.onGround &&
        Math.abs(p1.x - b2.x) < 4 &&
        Math.abs(p1.vx) < 8 &&
        ctx.level.buttons[1].pressed
      ) {
        set('p2-to-exit');
      }
      return [inp1, {}];
    }
    if (phase === 'p2-to-exit') {
      const inp2 = run2.input(p2, far, [{ x: p1.x, width: TS }]);
      if (p2.onGround && p2.x > b2.x + 64) set('p1-to-exit');
      return [{}, inp2];
    }
    const inp1 = run1.input(p1, near, []);
    const inp2 = run2.input(p2, far, []);
    return [inp1, inp2];
  };
  script.log = log;
  return script;
}


export const nearLock = (body, x, tol = 4) =>
  body.onGround && Math.abs(body.x - x) <= tol && Math.abs(body.vx) < 12;
export const nearTarget = (body, x, tol = 4) => body.onGround && Math.abs(body.x - x) <= tol;

/** Crosses a vertical moving platform: wait, board two squares, ride to the top. */
export function makeVerticalCrosser(def, { leftTargets, offsets = [0, TS], endTol = 4 }) {
  let phase = 'edge';
  let jump1 = 0;
  let jump2 = 0;
  return {
    get done() {
      return phase === 'done';
    },
    input([p1, p2], platform) {
      if (phase === 'edge') {
        const at1 = Math.abs(p1.x - leftTargets[0]) <= 3 && Math.abs(p1.vx) < 12;
        const at2 = Math.abs(p2.x - leftTargets[1]) <= 3 && Math.abs(p2.vx) < 12;
        if (at1 && at2 && p1.onGround && p2.onGround && platform.y >= def.fromY - 2) {
          phase = 'board';
          jump1 = 0;
          jump2 = 0;
        }
        return [{ moveX: toward(p1, leftTargets[0], 2) }, { moveX: toward(p2, leftTargets[1], 2) }];
      }
      if (phase === 'board') {
        // Each square centred in its tile-wide slot (a small one clear of its partner).
        const t1 = platform.x + offsets[0] + (TS - p1.w) / 2;
        const t2 = platform.x + offsets[1] + (TS - p2.w) / 2;
        const on1 = p1.groundBody === platform;
        const on2 = p2.groundBody === platform;
        if (on1 && on2 && Math.abs(p1.x - t1) <= 3 && Math.abs(p2.x - t2) <= 3) {
          phase = 'ride';
          return [{}, {}];
        }
        let j1 = false;
        if (on1) jump1 = 0;
        else if (jump1 > 0) {
          jump1 -= 1;
          j1 = true;
        } else if (p1.onGround) {
          jump1 = 9;
          j1 = true;
        }
        let j2 = false;
        if (on2) jump2 = 0;
        else if (jump2 > 0) {
          jump2 -= 1;
          j2 = true;
        } else if (p2.onGround) {
          jump2 = 9;
          j2 = true;
        }
        return [
          { moveX: toward(p1, t1, 1), jump: j1 },
          { moveX: toward(p2, t2, 1), jump: j2 },
        ];
      }
      if (phase === 'ride') {
        if (platform.y <= def.toY + endTol) phase = 'done';
        return [{}, {}];
      }
      return [{}, {}];
    },
  };
}
