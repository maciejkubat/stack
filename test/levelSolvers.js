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

  // 6. Spikes: hop the three spikes, one player at a time.
  '06-spikes': (level) => {
    const spikes = [{ x: 8 * TS, width: TS }, { x: 14 * TS, width: TS }, { x: 20 * TS, width: TS }];
    const run1 = new Runner();
    const run2 = new Runner();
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

  // 7. Platform: wait for the platform, both ride across the pit, walk to exit.
  '07-platform': (level) => {
    const run1 = new Runner();
    const run2 = new Runner();
    const def = level.platforms[0];
    const { x, w } = level.exit.bounds;
    const near = x;
    const far = x + Math.max(TS, w - 2 * TS);
    let crosser = null;
    let phase = 'ride';
    let leftTargets = [256, 288];
    const log = [];
    const script = (i, bodies, ctx) => {
      const platform = ctx.hazards.platforms[0].body;
      if (!crosser) crosser = makeCrosser(def, { leftTargets, offsets: [4, 40] });
      if (phase === 'ride') {
        const inputs = crosser.input(bodies, platform);
        if (crosser.done) {
          phase = 'exit';
          log.push(`${i}:exit`);
        }
        return inputs;
      }
      return [run1.input(bodies[0], near), run2.input(bodies[1], far)];
    };
    script.log = log;
    return script;
  },

  // 8. Doors: pressure-button split across the 5-tile door.
  '08-doors': (level) => doorSplitSolver(level),

  // 9. Gauntlet: spike, platform ride, then a double spike.
  '09-gauntlet': (level) => {
    const def = level.platforms[0];
    const { x, w } = level.exit.bounds;
    const near = x;
    const far = x + Math.max(TS, w - 2 * TS);
    const leftSpikes = [{ x: 6 * TS, width: TS }];
    const rightSpikes = [{ x: 21 * TS, width: TS * 2 }];
    const left1 = new Runner();
    const left2 = new Runner();
    const right1 = new Runner({ lead: 30 });
    const right2 = new Runner({ lead: 30 });
    let crosser = null;
    let phase = 'to-edge';
    const log = [];
    const script = (i, bodies, ctx) => {
      const platform = ctx.hazards.platforms[0].body;
      if (!crosser) {
        crosser = makeCrosser(def, { leftTargets: [256, 288], offsets: [4, 40] });
      }
      const [p1, p2] = bodies;
      if (phase === 'to-edge') {
        const inp2 = left2.input(p2, 288, leftSpikes);
        const inp1 = left1.input(p1, 256, leftSpikes);
        if (
          p1.onGround && p2.onGround &&
          Math.abs(p1.x - 256) <= 5 && Math.abs(p2.x - 288) <= 5
        ) {
          phase = 'platform';
          log.push(`${i}:platform`);
        }
        return [inp1, inp2];
      }
      if (phase === 'platform') {
        const inputs = crosser.input(bodies, platform);
        if (crosser.done) {
          phase = 'exit';
          log.push(`${i}:exit`);
        }
        return inputs;
      }
      return [right1.input(p1, near, rightSpikes), right2.input(p2, far, rightSpikes)];
    };
    script.log = log;
    return script;
  },

  // 10. Split: one spike, then the button/door split.
  '10-split': (level) => doorSplitSolver(level, { preSpikes: [7 * TS] }),

  // 11. Wobble: carry the top square up three steps.
  '11-wobble': (level) => carryStepsSolver(level, [7 * TS, 13 * TS, 19 * TS]),

  // 12. Ferry: cross two platforms, walking through the low tunnel between.
  '12-ferry': (level) => {
    const [def1, def2] = level.platforms;
    let c1 = null;
    let c2 = null;
    let phase = 'stage1';
    const log = [];
    const script = (i, bodies, ctx) => {
      const platforms = ctx.hazards.platforms.map((p) => p.body);
      if (!c1) {
        c1 = makeCrosser(def1, { leftTargets: [160, 192], offsets: [4, 40] });
        c2 = makeCrosser(def2, { leftTargets: [512, 544], offsets: [4, 40] });
      }
      const [p1, p2] = bodies;
      if (phase === 'stage1') {
        const inputs = c1.input(bodies, platforms[0]);
        if (c1.done) {
          phase = 'middle';
          log.push(`${i}:middle`);
        }
        return inputs;
      }
      if (phase === 'middle') {
        const in1 = { moveX: toward(p1, 512, 2) };
        const in2 = { moveX: toward(p2, 544, 2) };
        if (
          p1.onGround && p2.onGround &&
          Math.abs(p1.x - 512) <= 4 && Math.abs(p2.x - 544) <= 4 &&
          Math.abs(p1.vx) < 12 && Math.abs(p2.vx) < 12
        ) {
          phase = 'stage2';
          log.push(`${i}:stage2`);
        }
        return [in1, in2];
      }
      if (phase === 'stage2') {
        const inputs = c2.input(bodies, platforms[1]);
        if (c2.done) {
          phase = 'exit';
          log.push(`${i}:exit`);
        }
        return inputs;
      }
      return walkIntoExit(level, bodies);
    };
    script.log = log;
    return script;
  },

  // 13. Switchback: button split, then restack for the 4-tile wall.
  '13-switchback': (level) => {
    const [b1, b2] = level.buttons;
    const run1 = new Runner();
    const run2 = new Runner();
    let phase = 'p2-to-button1';
    const log = [];
    const inner = makeBoostPull(level, {
      wallX: 20 * TS,
      ledgeY: 10 * TS,
      bottomStart: 19 * TS,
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
      if (phase === 'p2-to-button1') {
        const inp2 = run2.input(p2, b1.x);
        if (p2.onGround && Math.abs(p2.x - b1.x) < 4 && Math.abs(p2.vx) < 8 && ctx.level.buttons[0].pressed) {
          set('p1-to-button2');
        }
        return [{}, inp2];
      }
      if (phase === 'p1-to-button2') {
        const inp1 = run1.input(p1, b2.x, [{ x: p2.x, width: TS }]);
        if (p1.onGround && Math.abs(p1.x - b2.x) < 4 && Math.abs(p1.vx) < 8 && ctx.level.buttons[1].pressed) {
          set('p2-to-wall');
        }
        return [inp1, {}];
      }
      if (phase === 'p2-to-wall') {
        const inp2 = run2.input(p2, 19 * TS, [{ x: p1.x, width: TS }]);
        if (p2.onGround && p2.x >= 19 * TS - 3 && Math.abs(p2.vx) < 8) {
          set('stack');
        }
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

  // 14. Tower: wait at the edge, ride the vertical platform up, step onto the ledge.
  '14-tower': (level) => {
    const def = level.platforms[0];
    const { x, w } = level.exit.bounds;
    const near = x;
    const far = x + Math.max(TS, w - 2 * TS);
    let phase = 'edge';
    let jump1 = 0;
    let jump2 = 0;
    const log = [];
    const script = (i, bodies, ctx) => {
      const platform = ctx.hazards.platforms[0].body;
      const [p1, p2] = bodies;
      if (phase === 'edge') {
        const at1 = Math.abs(p1.x - 312) <= 3 && Math.abs(p1.vx) < 12;
        const at2 = Math.abs(p2.x - 344) <= 3 && Math.abs(p2.vx) < 12;
        if (at1 && at2 && p1.onGround && p2.onGround && platform.y >= def.fromY - 2) {
          phase = 'board';
          log.push(`${i}:board`);
        }
        return [{ moveX: toward(p1, 312, 2) }, { moveX: toward(p2, 344, 2) }];
      }
      if (phase === 'board') {
        const t1 = platform.x;
        const t2 = platform.x + TS;
        const on1 = p1.groundBody === platform;
        const on2 = p2.groundBody === platform;
        if (on1 && on2 && Math.abs(p1.x - t1) <= 4 && Math.abs(p2.x - t2) <= 4) {
          phase = 'ride';
          log.push(`${i}:ride`);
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
        if (platform.y <= def.toY + 4) {
          phase = 'exit';
          log.push(`${i}:exit`);
        }
        return [{}, {}];
      }
      const ahead1 = p1.x > p2.x;
      return [
        { moveX: toward(p1, ahead1 ? far : near, 2) },
        { moveX: toward(p2, ahead1 ? near : far, 2) },
      ];
    };
    script.log = log;
    return script;
  },

  // 15. Finale: double spike, platform, button/door split, then boost + pull up.
  '15-finale': (level) => {
    const [b1, b2] = level.buttons;
    const spikes = [{ x: 7 * TS, width: 2 * TS }];
    const run1 = new Runner({ lead: 30 });
    const run2 = new Runner({ lead: 30 });
    const runP1 = new Runner();
    const runP2 = new Runner();
    let crosser = null;
    let phase = 'spike-to-edge';
    const log = [];
    const inner = makeBoostPull(level, {
      wallX: 32 * TS,
      ledgeY: 10 * TS,
      bottomStart: 31 * TS,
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
      const platform = ctx.hazards.platforms[0].body;
      if (!crosser) crosser = makeCrosser(level.platforms[0], { leftTargets: [320, 352], offsets: [4, 40] });
      if (phase === 'spike-to-edge') {
        const inp2 = run2.input(p2, 352, spikes);
        const inp1 = run1.input(p1, 320, spikes);
        if (
          p1.onGround && p2.onGround &&
          Math.abs(p1.x - 320) <= 5 && Math.abs(p2.x - 352) <= 5
        ) {
          set('platform');
        }
        return [inp1, inp2];
      }
      if (phase === 'platform') {
        const inputs = crosser.input(bodies, platform);
        if (crosser.done) set('after-platform');
        return inputs;
      }
      if (phase === 'after-platform') {
        const inp2 = { moveX: toward(p2, b1.x, 2) };
        const inp1 = { moveX: toward(p1, 21 * TS, 2) };
        if (
          p2.onGround && Math.abs(p2.x - b1.x) < 4 && Math.abs(p2.vx) < 8 &&
          ctx.level.buttons[0].pressed
        ) {
          set('p1-to-button2');
        }
        return [inp1, inp2];
      }
      if (phase === 'p1-to-button2') {
        const inp1 = runP1.input(p1, b2.x, [{ x: p2.x, width: TS }]);
        if (
          p1.onGround && Math.abs(p1.x - b2.x) < 4 && Math.abs(p1.vx) < 8 &&
          ctx.level.buttons[1].pressed
        ) {
          set('p2-to-wall');
        }
        return [inp1, {}];
      }
      if (phase === 'p2-to-wall') {
        const inp2 = runP2.input(p2, 31 * TS, [{ x: p1.x, width: TS }]);
        if (p2.onGround && p2.x >= 31 * TS - 3 && Math.abs(p2.vx) < 8) {
          set('stack');
        }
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
