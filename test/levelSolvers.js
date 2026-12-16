// Test helper: scripted co-op solutions for the 15 progression levels
// (US-4.3), played in the real physics with the game's player control and
// hazards. Each solver is a small state machine that reacts to the squares'
// positions, like players would. It defines no tests; `node --test` loads
// every .js file under test/.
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
import { readLevelFile, loadLevelFile } from './levelFiles.js';

export const DT = 1 / PHYSICS.stepHz;
export const TS = PHYSICS.tileSize;

/**
 * Simulates a loaded level (with its hazards, checkpoints, spikes and doors)
 * for both players with the game's control and physics. `script(step, bodies,
 * ctx)` returns one input per player.
 */
export function simulateLevel(level, script, steps = 900) {
  const jump = jumpParams(JUMP, DT);
  const movement = movementParams(MOVEMENT);
  const wobble = wobbleParams(WOBBLE);
  const world = new World({ tileMap: level.tileMap, gravity: jump.gravity, maxFallSpeed: jump.maxFallSpeed });
  const hazards = createHazards(level, world);
  const bodies = level.spawns.map((s, i) => world.addBody(createBody({ ...s, id: i + 1 })));
  const players = bodies.map((body) => ({
    body,
    actions: new ActionState(),
    jumpState: createJumpState(),
    dismountState: createDismountState(),
    pullState: createPullState(),
    checkpointState: createCheckpointState(),
    wobbleState: createWobbleState(),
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
export function runLevel(name, script, steps = 900) {
  const level = loadLevelFile(name);
  const result = simulateLevel(level, script, steps);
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
function walkIntoExit(level, [p1, p2]) {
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
class Runner {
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
        if (o.x > front) {
          if (o.x - front <= this.lead) {
            this.jumpHold = this.hold;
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
function makeCrosser(def, { leftTargets, offsets, endTol = 4 }) {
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
function makeBoostPull(level, { wallX, ledgeY, bottomStart, bottomJump, top = 0, bottom = 1 }) {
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
        const mx = toward(t, b.x - TS - 2, 1);
        if (mx === 0 && Math.abs(t.vx) < 1) set('climb');
        return setInputs({ moveX: mx }, {});
      }
      case 'climb':
        if (t.groundBody === b && t.onGround) set('settle');
        return setInputs(
          { jump: true, moveX: t.y + TS < b.y ? toward(t, b.x, 2) : 0 },
          {},
        );
      case 'settle': {
        const mx = toward(t, b.x, 1);
        if (mx === 0 && Math.abs(t.vx) < 1) set('boost');
        return setInputs({ moveX: mx }, {});
      }
      case 'boost':
        if (t.onGround && !t.groundBody && t.y === ledgeY) set('position');
        return setInputs({ jump: true, moveX: 1 }, {});
      case 'position': {
        const target = wallX + TS + 4;
        const mx = toward(t, target, 2);
        if (mx === 0 && Math.abs(t.vx) < 1) set('pull');
        return setInputs({ moveX: mx }, {});
      }
      case 'pull':
        if (b.onGround && b.y === ledgeY) set('exit');
        return setInputs({ down: true }, bottomJump(b));
      default:
        return walkIntoExit(level, bodies);
    }
  };
  script.log = log;
  return script;
}

/** Tutorial carry: bottom walks right and hops each step face; top rides. */
function carryStepsSolver(level, faces) {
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
function doorSplitSolver(level, { preSpikes = [] } = {}) {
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


const nearLock = (body, x, tol = 4) =>
  body.onGround && Math.abs(body.x - x) <= tol && Math.abs(body.vx) < 12;
const nearTarget = (body, x, tol = 4) => body.onGround && Math.abs(body.x - x) <= tol;

/** Crosses a vertical moving platform: wait, board two squares, ride to the top. */
function makeVerticalCrosser(def, { leftTargets, offsets = [0, TS], endTol = 4 }) {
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
        const t1 = platform.x + offsets[0];
        const t2 = platform.x + offsets[1];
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

export const SOLVERS = {
  // 1. Move: both walk side by side into the exit.
  '01-move': (level) => {
    const script = (i, bodies) => walkIntoExit(level, bodies);
    script.log = [];
    return script;
  },

  // 2. Stack: boost and pull up the 4-tile wall (face x 448, ledge y 320).
  '02-stack': (level) =>
    makeBoostPull(level, {
      wallX: 14 * TS,
      ledgeY: 10 * TS,
      bottomStart: 13 * TS,
      bottomJump: () => ({ jump: true, moveX: 1 }),
    }),

  // 3. Carry: carry the top square up one step.
  '03-carry': (level) => carryStepsSolver(level, [14 * TS]),

  // 4. Dismount: top drops off, then both walk through the low tunnel.
  '04-dismount': (level) => {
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

  // 5. Swap: drop off before the tunnel, walk through, then restack with the
  // other square on top for the 4-tile wall (face x 544, ledge y 320).
  '05-swap': (level) => {
    let phase = 'drop';
    const log = [];
    const inner = makeBoostPull(level, {
      wallX: 17 * TS,
      ledgeY: 10 * TS,
      bottomStart: 16 * TS,
      bottomJump: () => ({ jump: true, moveX: 1 }),
      top: 0,
      bottom: 1,
    });
    const script = (i, bodies) => {
      const [p1, p2] = bodies;
      if (phase === 'drop') {
        if (i > 3 && p2.groundBody === null && p2.onGround) {
          phase = 'through';
          log.push(`${i}:through`);
        }
        return [{}, { down: i >= 3 && i < 6, jump: i === 3 }];
      }
      if (phase === 'through') {
        const in1 = { moveX: toward(p1, 470, 2) };
        const in2 = { moveX: toward(p2, 512, 1) };
        if (p1.x > 13 * TS && p2.x > 13 * TS) {
          phase = 'stack';
          log.push(`${i}:stack`);
        }
        return [in1, in2];
      }
      const before = inner.log.length;
      const out = inner(i, bodies);
      for (let k = before; k < inner.log.length; k++) log.push(inner.log[k]);
      return out;
    };
    script.log = log;
    return script;
  },

  // 6. Spikes: a longer gauntlet of single and double spikes with checkpoints.
  '06-spikes': (level) => {
    const spikes = [
      { x: 7 * TS, width: TS },
      { x: 13 * TS, width: 2 * TS },
      { x: 20 * TS, width: TS },
      { x: 25 * TS, width: 2 * TS },
      { x: 32 * TS, width: TS },
      { x: 38 * TS, width: 2 * TS },
    ];
    const run1 = new Runner({ lead: 30 });
    const run2 = new Runner({ lead: 30 });
    const { x, w } = level.exit.bounds;
    const near = x;
    const far = x + Math.max(TS, w - 2 * TS);
    let phase = 'p2';
    const log = [];
    const script = (i, bodies) => {
      const [p1, p2] = bodies;
      if (phase === 'p2') {
        const inp2 = run2.input(p2, far, spikes);
        if (p2.onGround && p2.x >= far - 10) {
          phase = 'p1';
          log.push(`${i}:p1`);
        }
        return [{}, inp2];
      }
      return [run1.input(p1, near, spikes), {}];
    };
    script.log = log;
    return script;
  },

  // 7. Platform: three moving platforms across three pits and two islands.
  '07-platform': (level) => {
    const defs = level.platforms;
    const crossers = [
      makeCrosser(defs[0], { leftTargets: [192, 224], offsets: [4, 40] }),
      makeCrosser(defs[1], { leftTargets: [544, 576], offsets: [4, 40] }),
      makeCrosser(defs[2], { leftTargets: [992, 1024], offsets: [4, 40] }),
    ];
    let phase = 'ride0';
    const log = [];
    const script = (i, bodies, ctx) => {
      const platforms = ctx.hazards.platforms.map((p) => p.body);
      const [p1, p2] = bodies;
      if (phase === 'ride0') {
        const inp = crossers[0].input(bodies, platforms[0]);
        if (crossers[0].done) {
          phase = 'walk1';
          log.push(`${i}:toB`);
        }
        return inp;
      }
      if (phase === 'walk1') {
        const inp = [{ moveX: toward(p1, 544, 2) }, { moveX: toward(p2, 576, 2) }];
        if (nearLock(p1, 544) && nearLock(p2, 576)) {
          phase = 'ride1';
          log.push(`${i}:rideB`);
        }
        return inp;
      }
      if (phase === 'ride1') {
        const inp = crossers[1].input(bodies, platforms[1]);
        if (crossers[1].done) {
          phase = 'walk2';
          log.push(`${i}:toC`);
        }
        return inp;
      }
      if (phase === 'walk2') {
        const inp = [{ moveX: toward(p1, 992, 2) }, { moveX: toward(p2, 1024, 2) }];
        if (nearLock(p1, 992) && nearLock(p2, 1024)) {
          phase = 'ride2';
          log.push(`${i}:rideC`);
        }
        return inp;
      }
      if (phase === 'ride2') {
        const inp = crossers[2].input(bodies, platforms[2]);
        if (crossers[2].done) {
          phase = 'exit';
          log.push(`${i}:exit`);
        }
        return inp;
      }
      return walkIntoExit(level, bodies);
    };
    script.log = log;
    return script;
  },

  // 8. Doors: three-button relay across two doors, then spikes to the exit.
  '08-doors': (level) => {
    const [b1, b2, b3] = level.buttons;
    const { x, w } = level.exit.bounds;
    const near = x;
    const far = x + Math.max(TS, w - 2 * TS);
    const spikes = [{ x: 32 * TS, width: 2 * TS }, { x: 38 * TS, width: TS }];
    const runP2B1 = new Runner({ lead: 30 });
    const runP1B2 = new Runner({ lead: 30 });
    const runP2B3 = new Runner({ lead: 30 });
    const runP1Exit = new Runner({ lead: 30 });
    const runP2Exit = new Runner({ lead: 30 });
    let phase = 'p2-b1';
    const log = [];
    const script = (i, bodies, ctx) => {
      const [p1, p2] = bodies;
      const set = (next) => {
        phase = next;
        log.push(`${i}:${next}`);
      };
      if (phase === 'p2-b1') {
        const inp2 = runP2B1.input(p2, b1.x);
        if (nearLock(p2, b1.x) && ctx.level.buttons[0].pressed) set('p1-b2');
        return [{}, inp2];
      }
      if (phase === 'p1-b2') {
        const inp1 = runP1B2.input(p1, b2.x, [{ x: p2.x, width: TS }]);
        if (nearLock(p1, b2.x) && ctx.level.buttons[1].pressed) set('p2-b3');
        return [inp1, {}];
      }
      if (phase === 'p2-b3') {
        const inp2 = runP2B3.input(p2, b3.x, [{ x: p1.x, width: TS }]);
        if (nearLock(p2, b3.x) && ctx.level.buttons[2].pressed) set('p1-exit');
        return [{}, inp2];
      }
      if (phase === 'p1-exit') {
        const inp1 = runP1Exit.input(p1, far, [{ x: p2.x, width: TS }, ...spikes]);
        if (p1.x > p2.x + 40) set('p2-exit');
        return [inp1, {}];
      }
      const inp1 = runP1Exit.input(p1, far, spikes);
      const inp2 = runP2Exit.input(p2, near, spikes);
      return [inp1, inp2];
    };
    script.log = log;
    return script;
  },

  // 9. Gauntlet: spikes, platform, spikes, platform, spikes.
  '09-gauntlet': (level) => {
    const { x, w } = level.exit.bounds;
    const near = x;
    const far = x + Math.max(TS, w - 2 * TS);
    const leftSpikes = [{ x: 6 * TS, width: TS }, { x: 12 * TS, width: 2 * TS }];
    const midSpikes = [{ x: 25 * TS, width: 2 * TS }];
    const rightSpikes = [{ x: 41 * TS, width: 2 * TS }];
    const runL1 = new Runner({ lead: 30 });
    const runL2 = new Runner({ lead: 30 });
    const runM1 = new Runner({ lead: 30 });
    const runM2 = new Runner({ lead: 30 });
    const runR1 = new Runner({ lead: 30 });
    const runR2 = new Runner({ lead: 30 });
    const crossA = makeCrosser(level.platforms[0], { leftTargets: [15 * TS, 16 * TS], offsets: [4, 40] });
    const crossB = makeCrosser(level.platforms[1], { leftTargets: [28 * TS, 29 * TS], offsets: [4, 40] });
    let phase = 'pre';
    const log = [];
    const script = (i, bodies, ctx) => {
      const platforms = ctx.hazards.platforms.map((p) => p.body);
      const [p1, p2] = bodies;
      const set = (next) => {
        phase = next;
        log.push(`${i}:${next}`);
      };
      if (phase === 'pre') {
        const inp1 = runL1.input(p1, 15 * TS, leftSpikes);
        const inp2 = runL2.input(p2, 16 * TS, leftSpikes);
        if (nearLock(p1, 15 * TS) && nearLock(p2, 16 * TS)) set('platformA');
        return [inp1, inp2];
      }
      if (phase === 'platformA') {
        const inp = crossA.input(bodies, platforms[0]);
        if (crossA.done) set('mid');
        return inp;
      }
      if (phase === 'mid') {
        const inp1 = runM1.input(p1, 28 * TS, midSpikes);
        const inp2 = runM2.input(p2, 29 * TS, midSpikes);
        if (nearLock(p1, 28 * TS) && nearLock(p2, 29 * TS)) set('platformB');
        return [inp1, inp2];
      }
      if (phase === 'platformB') {
        const inp = crossB.input(bodies, platforms[1]);
        if (crossB.done) set('exit');
        return inp;
      }
      return [runR1.input(p1, near, rightSpikes), runR2.input(p2, far, rightSpikes)];
    };
    script.log = log;
    return script;
  },

  // 10. Split: spikes before and after the two-button door split.
  '10-split': (level) => {
    const [b1, b2] = level.buttons;
    const { x, w } = level.exit.bounds;
    const near = x;
    const far = x + Math.max(TS, w - 2 * TS);
    const leftSpikes = [{ x: 6 * TS, width: TS }, { x: 11 * TS, width: 2 * TS }];
    const midSpikes = [{ x: 24 * TS, width: 2 * TS }];
    const endSpikes = [{ x: 35 * TS, width: 2 * TS }];
    const runP2B1 = new Runner({ lead: 30 });
    const runP1B2 = new Runner({ lead: 30 });
    const runP2Exit = new Runner({ lead: 30 });
    const runP1Exit = new Runner({ lead: 30 });
    let phase = 'p2-b1';
    const log = [];
    const script = (i, bodies, ctx) => {
      const [p1, p2] = bodies;
      const set = (next) => {
        phase = next;
        log.push(`${i}:${next}`);
      };
      if (phase === 'p2-b1') {
        const inp2 = runP2B1.input(p2, b1.x, leftSpikes);
        if (nearLock(p2, b1.x) && ctx.level.buttons[0].pressed) set('p1-b2');
        return [{}, inp2];
      }
      if (phase === 'p1-b2') {
        const obst = [...leftSpikes, { x: p2.x, width: TS }, ...midSpikes];
        const inp1 = runP1B2.input(p1, b2.x, obst);
        if (nearLock(p1, b2.x) && ctx.level.buttons[1].pressed) set('p2-exit');
        return [inp1, {}];
      }
      if (phase === 'p2-exit') {
        const obst = [...midSpikes, { x: p1.x, width: TS }, ...endSpikes];
        const inp2 = runP2Exit.input(p2, far, obst);
        if (p2.onGround && p2.x > p1.x + TS) set('both-exit');
        return [{}, inp2];
      }
      const inp1 = runP1Exit.input(p1, near, endSpikes);
      const inp2 = runP2Exit.input(p2, far, endSpikes);
      return [inp1, inp2];
    };
    script.log = log;
    return script;
  },

  // 11. Wobble: carry the top square up a six-step staircase.
  '11-wobble': (level) =>
    carryStepsSolver(level, [6 * TS, 11 * TS, 16 * TS, 21 * TS, 26 * TS, 31 * TS]),

  // 12. Ferry: four moving platforms, a low tunnel and island spikes.
  '12-ferry': (level) => {
    const defs = level.platforms;
    const crossers = [
      makeCrosser(defs[0], { leftTargets: [128, 160], offsets: [4, 40] }),
      makeCrosser(defs[1], { leftTargets: [480, 512], offsets: [4, 40] }),
      makeCrosser(defs[2], { leftTargets: [864, 896], offsets: [4, 40] }),
      makeCrosser(defs[3], { leftTargets: [1216, 1248], offsets: [4, 40] }),
    ];
    const islandRun1 = new Runner({ lead: 52 });
    const islandRun2 = new Runner({ lead: 20 });
    const islandSpike = [{ x: 35 * TS, width: TS }];
    let phase = 'ride0';
    const log = [];
    const script = (i, bodies, ctx) => {
      const platforms = ctx.hazards.platforms.map((p) => p.body);
      const [p1, p2] = bodies;
      const set = (next) => {
        phase = next;
        log.push(`${i}:${next}`);
      };
      if (phase === 'ride0') {
        const inp = crossers[0].input(bodies, platforms[0]);
        if (crossers[0].done) set('walk1');
        return inp;
      }
      if (phase === 'walk1') {
        const inp = [{ moveX: toward(p1, 480, 2) }, { moveX: toward(p2, 512, 2) }];
        if (nearLock(p1, 480) && nearLock(p2, 512)) set('ride1');
        return inp;
      }
      if (phase === 'ride1') {
        const inp = crossers[1].input(bodies, platforms[1]);
        if (crossers[1].done) set('walk2');
        return inp;
      }
      if (phase === 'walk2') {
        const inp = [{ moveX: toward(p1, 864, 2) }, { moveX: toward(p2, 896, 2) }];
        if (nearLock(p1, 864) && nearLock(p2, 896)) set('ride2');
        return inp;
      }
      if (phase === 'ride2') {
        const inp = crossers[2].input(bodies, platforms[2]);
        if (crossers[2].done) set('walk3');
        return inp;
      }
      if (phase === 'walk3') {
        const inp1 = islandRun1.input(p1, 1216, islandSpike);
        const inp2 = islandRun2.input(p2, 1248, islandSpike);
        if (nearLock(p1, 1216) && nearLock(p2, 1248)) set('ride3');
        return [inp1, inp2];
      }
      if (phase === 'ride3') {
        const inp = crossers[3].input(bodies, platforms[3]);
        if (crossers[3].done) set('exit');
        return inp;
      }
      return walkIntoExit(level, bodies);
    };
    script.log = log;
    return script;
  },

  // 13. Switchback: spikes, button split, then restack for the 4-tile wall.
  '13-switchback': (level) => {
    const [b1, b2] = level.buttons;
    const leftSpikes = [{ x: 6 * TS, width: TS }, { x: 12 * TS, width: 2 * TS }];
    const runP2B1 = new Runner({ lead: 30 });
    const runP1B2 = new Runner({ lead: 30 });
    const runP2Wall = new Runner({ lead: 30 });
    let phase = 'p2-b1';
    const log = [];
    const inner = makeBoostPull(level, {
      wallX: 29 * TS,
      ledgeY: 16 * TS,
      bottomStart: 28 * TS,
      bottomJump: () => ({ jump: true, moveX: 1 }),
      top: 0,
      bottom: 1,
    });
    const script = (i, bodies, ctx) => {
      const [p1, p2] = bodies;
      const set = (next) => {
        phase = next;
        log.push(`${i}:${next}`);
      };
      if (phase === 'p2-b1') {
        const inp2 = runP2B1.input(p2, b1.x, leftSpikes);
        if (nearLock(p2, b1.x) && ctx.level.buttons[0].pressed) set('p1-b2');
        return [{}, inp2];
      }
      if (phase === 'p1-b2') {
        const inp1 = runP1B2.input(p1, b2.x, [...leftSpikes, { x: p2.x, width: TS }]);
        if (nearLock(p1, b2.x) && ctx.level.buttons[1].pressed) set('p2-wall');
        return [inp1, {}];
      }
      if (phase === 'p2-wall') {
        const inp2 = runP2Wall.input(p2, 28 * TS, [{ x: p1.x, width: TS }]);
        if (p2.onGround && p2.x >= 28 * TS - 3 && Math.abs(p2.vx) < 8) set('stack');
        return [{}, inp2];
      }
      const before = inner.log.length;
      const out = inner(i, bodies, ctx);
      for (let k = before; k < inner.log.length; k++) log.push(inner.log[k]);
      return out;
    };
    script.log = log;
    return script;
  },

  // 14. Tower: spikes, vertical platform, mid spikes, second vertical platform.
  '14-tower': (level) => {
    const v1 = makeVerticalCrosser(level.platforms[0], { leftTargets: [16 * TS - 8, 17 * TS - 8] });
    const v2 = makeVerticalCrosser(level.platforms[1], { leftTargets: [30 * TS - 8, 31 * TS - 8] });
    const preSpikes = [{ x: 6 * TS, width: TS }, { x: 11 * TS, width: 2 * TS }];
    const midSpikes = [{ x: 26 * TS, width: 2 * TS }];
    const runPre1 = new Runner({ lead: 30 });
    const runPre2 = new Runner({ lead: 30 });
    const runMid1 = new Runner({ lead: 30 });
    const runMid2 = new Runner({ lead: 30 });
    let phase = 'pre';
    const log = [];
    const script = (i, bodies, ctx) => {
      const platforms = ctx.hazards.platforms.map((p) => p.body);
      const [p1, p2] = bodies;
      const set = (next) => {
        phase = next;
        log.push(`${i}:${next}`);
      };
      if (phase === 'pre') {
        const t1 = 16 * TS - 8;
        const t2 = 17 * TS - 8;
        const inp1 = runPre1.input(p1, t1, preSpikes);
        const inp2 = runPre2.input(p2, t2, preSpikes);
        if (nearLock(p1, t1) && nearLock(p2, t2)) set('platform1');
        return [inp1, inp2];
      }
      if (phase === 'platform1') {
        const inp = v1.input(bodies, platforms[0]);
        if (v1.done) set('mid');
        return inp;
      }
      if (phase === 'mid') {
        const t1 = 30 * TS - 8;
        const t2 = 31 * TS - 8;
        const inp1 = runMid1.input(p1, t1, midSpikes);
        const inp2 = runMid2.input(p2, t2, midSpikes);
        if (nearLock(p1, t1) && nearLock(p2, t2)) set('platform2');
        return [inp1, inp2];
      }
      if (phase === 'platform2') {
        const inp = v2.input(bodies, platforms[1]);
        if (v2.done) set('exit');
        return inp;
      }
      return walkIntoExit(level, bodies);
    };
    script.log = log;
    return script;
  },

  // 15. Finale: spikes, platform, door split, then wall boost + pull-up.
  '15-finale': (level) => {
    const [b1, b2] = level.buttons;
    const leftSpikes = [
      { x: 6 * TS, width: TS },
      { x: 11 * TS, width: 2 * TS },
    ];
    const run1 = new Runner({ lead: 30 });
    const run2 = new Runner({ lead: 30 });
    const runP1 = new Runner({ lead: 30 });
    const runP2 = new Runner({ lead: 30 });
    let crosser = null;
    let phase = 'to-platform';
    const log = [];
    const inner = makeBoostPull(level, {
      wallX: 44 * TS,
      ledgeY: 19 * TS,
      bottomStart: 43 * TS,
      bottomJump: () => ({ jump: true, moveX: 1 }),
      top: 0,
      bottom: 1,
    });
    const script = (i, bodies, ctx) => {
      const [p1, p2] = bodies;
      const set = (next) => {
        phase = next;
        log.push(`${i}:${next}`);
      };
      if (!crosser) {
        crosser = makeCrosser(level.platforms[0], { leftTargets: [18 * TS, 19 * TS], offsets: [4, 40] });
      }
      if (phase === 'to-platform') {
        const inp1 = run1.input(p1, 18 * TS, leftSpikes);
        const inp2 = run2.input(p2, 19 * TS, leftSpikes);
        if (nearLock(p1, 18 * TS) && nearLock(p2, 19 * TS)) set('platform');
        return [inp1, inp2];
      }
      if (phase === 'platform') {
        const inp = crosser.input(bodies, ctx.hazards.platforms[0].body);
        if (crosser.done) set('after-platform');
        return inp;
      }
      if (phase === 'after-platform') {
        const inp2 = { moveX: toward(p2, b1.x, 2) };
        const inp1 = { moveX: toward(p1, 27 * TS, 2) };
        if (nearLock(p2, b1.x) && ctx.level.buttons[0].pressed) set('p1-to-b2');
        return [inp1, inp2];
      }
      if (phase === 'p1-to-b2') {
        const inp1 = runP1.input(p1, b2.x, [{ x: p2.x, width: TS }]);
        if (nearLock(p1, b2.x) && ctx.level.buttons[1].pressed) set('p2-to-wall');
        return [inp1, {}];
      }
      if (phase === 'p2-to-wall') {
        const inp2 = runP2.input(p2, 43 * TS, [{ x: p1.x, width: TS }]);
        if (p2.onGround && p2.x >= 43 * TS - 3 && Math.abs(p2.vx) < 8) set('stack');
        return [{}, inp2];
      }
      const before = inner.log.length;
      const out = inner(i, bodies, ctx);
      for (let k = before; k < inner.log.length; k++) log.push(inner.log[k]);
      return out;
    };
    script.log = log;
    return script;
  },
};
