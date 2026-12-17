// Test helper: scripted co-op solutions for every level in LEVEL_ORDER,
// played in the real physics with the game's player control and hazards.
// Each solver is a small state machine that reacts to the squares'
// positions, like players would. Levels 1-15 are here; levels 16-30 are
// written as step-by-step plans in test/planSolvers.js. The building blocks
// are in test/solverKit.js. It defines no tests; `node --test` loads every
// .js file under test/.
import {
  DT,
  TS,
  Runner,
  carryStepsSolver,
  doorSplitSolver,
  inExit,
  makeBoostPull,
  makeCrosser,
  makeVerticalCrosser,
  nearLock,
  nearTarget,
  runLevel,
  simulateLevel,
  toward,
  walkIntoExit,
} from './solverKit.js';
import { PLAN_SOLVERS } from './planSolvers.js';

export { DT, TS, inExit, runLevel, simulateLevel, toward };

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
        // P2 follows once P1 is past the last spike (a faster small P2 would catch it mid-hop).
        if (p1.x > 39 * TS) set('p2-exit');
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
        // One at a time over the spikes: hopping right behind the partner, a
        // small square (US-2.5) bumps into it in mid-air and drops onto them.
        const inp2 = runM2.input(p2, 29 * TS, midSpikes);
        // Meanwhile player 1 steps off the platform onto the ground before them.
        const inp1 = nearLock(p2, 29 * TS) ? runM1.input(p1, 28 * TS, midSpikes) : { moveX: toward(p1, 23 * TS, 2) };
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

  // 15. Crossroads: spikes, platform, door split, then wall boost + pull-up.
  '15-crossroads': (level) => {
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
  ...PLAN_SOLVERS,
};
