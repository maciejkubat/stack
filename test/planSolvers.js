// Test helper: scripted solutions for levels 16-30, written as plans: a list
// of steps (walk, hop, ride a platform, take a lift, boost and pull up, hold
// a button...) played one after another in the real physics. Each step
// reacts to the squares' positions, like players would. The building blocks
// are in test/solverKit.js. It defines no tests.
import { SMALL_HOP_HOLD, TS, makeBoostPull, makeCrosser, makeVerticalCrosser, nearLock, toward, walkIntoExit } from './solverKit.js';

/**
 * Plays steps one after another: each step is a factory `(level, ctx, bodies,
 * log) => ({ name, input(bodies, ctx, step), done(bodies, ctx) })`, created
 * when its turn comes. The script's log records when each step started; `script.finished`
 * is true once every step is done.
 */
export function plan(level, steps, log = []) {
  let k = 0;
  let current = null;
  const script = (i, bodies, ctx) => {
    while (k < steps.length) {
      if (!current) {
        current = steps[k](level, ctx, bodies, log);
        log.push(`${i}:${current.name}`);
      }
      if (current.done(bodies, ctx)) {
        k += 1;
        current = null;
        continue;
      }
      return current.input(bodies, ctx, i) || [{}, {}];
    }
    return [{}, {}];
  };
  script.log = log;
  Object.defineProperty(script, 'finished', { get: () => k >= steps.length });
  return script;
}

/**
 * Steps chosen by the squares' sizes (US-2.5): `choose(small, big)` gets the
 * index of the small and the big square (both null when they are the same
 * size) and returns the steps to play.
 */
export const bySize = (choose) => (level, ctx, [p1, p2], log) => {
  const small = p1.w < p2.w ? 0 : p2.w < p1.w ? 1 : null;
  const inner = plan(level, choose(small, small === null ? null : 1 - small), log);
  return {
    name: small === null ? 'same size' : `p${small + 1} small`,
    input: (bodies, c, i) => inner(i, bodies, c),
    done: () => inner.finished,
  };
};

/**
 * Walks a square toward a target in either direction, jumping (holding jump
 * for `hold` steps) when an obstacle `{ x, width }` (spikes, a gap) is
 * within `lead` px ahead.
 */
class Mover {
  constructor({ lead = 30, hold = 12 } = {}) {
    this.lead = lead;
    this.hold = hold;
    this.jumpHold = 0;
  }

  input(body, target, obstacles = [], tol = 2) {
    const dir = toward(body, target, tol);
    let jump = false;
    if (this.jumpHold > 0) {
      this.jumpHold -= 1;
      jump = true;
    } else if (body.onGround && dir !== 0) {
      for (const o of obstacles) {
        const ahead = dir > 0 ? o.x - (body.x + body.w) : body.x - (o.x + o.width);
        // Ahead, not passed, and before the target.
        const beyondTarget = dir > 0 ? o.x >= target + body.w : o.x + o.width <= target;
        if (ahead >= -1 && ahead <= this.lead && !beyondTarget) {
          // A small square (US-2.5) jumps higher and runs faster: it lets go of
          // jump early, for a hop like a regular square's, or it would land in
          // the next spikes.
          this.jumpHold = body.w < TS ? Math.min(this.hold, SMALL_HOP_HOLD) : this.hold;
          jump = true;
          break;
        }
      }
    }
    return { moveX: dir, jump };
  }
}

const settled = (body, x, tol = 4) => nearLock(body, x, tol);

/** Both walk to x targets (null: that player stays put), hopping their obstacles. */
export const walk = (t1, t2, { obs1 = [], obs2 = [], tol = 4, hold = 8, lead = 30, name = 'walk' } = {}) => () => {
  const m1 = new Mover({ hold, lead });
  const m2 = new Mover({ hold, lead });
  return {
    name,
    input([p1, p2]) {
      return [t1 === null ? {} : m1.input(p1, t1, obs1), t2 === null ? {} : m2.input(p2, t2, obs2)];
    },
    done([p1, p2]) {
      return (t1 === null || settled(p1, t1, tol)) && (t2 === null || settled(p2, t2, tol));
    },
  };
};

/** One player walks to x (the other stays), hopping obstacles. */
export const go = (player, x, opts = {}) =>
  player === 0 ? walk(x, null, { obs1: opts.obs, ...opts, name: opts.name ?? `p1 to ${x}` }) : walk(null, x, { obs2: opts.obs, ...opts, name: opts.name ?? `p2 to ${x}` });

/**
 * One player hops from a standing start: walks to `launch`, then runs toward
 * `target` holding jump for `hold` steps (steering toward the target in the
 * air), lands, and settles on `target`. Several hops chain a climb.
 */
export const hop = (player, launch, target, { hold = 14, name } = {}) => () => {
  let phase = 'launch';
  let left = 0;
  let airborne = false;
  return {
    name: name ?? `p${player + 1} hop ${launch}→${target}`,
    input(bodies) {
      const b = bodies[player];
      const out = [{}, {}];
      if (phase === 'launch') {
        if (settled(b, launch, 2) && Math.abs(b.vx) < 6) {
          phase = 'jump';
          left = hold;
          airborne = false;
        } else {
          out[player] = { moveX: toward(b, launch, 1) };
          return out;
        }
      }
      if (phase === 'jump') {
        if (!b.onGround) airborne = true;
        if (airborne && b.onGround) phase = 'settle';
        else {
          const jump = left > 0;
          if (left > 0) left -= 1;
          out[player] = { moveX: toward(b, target, 2) || Math.sign(target - launch), jump };
          return out;
        }
      }
      out[player] = { moveX: toward(b, target, 1) };
      return out;
    },
    done(bodies) {
      return phase === 'settle' && settled(bodies[player], target, 3);
    },
  };
};

/** Both ride a horizontal moving platform (index in the level), boarding from t1/t2 at its start. */
export const ride = (index, t1, t2, { offsets = [4, 40] } = {}) => (level) => {
  const crosser = makeCrosser(level.platforms[index], { leftTargets: [t1, t2], offsets });
  return {
    name: `ride platform ${index}`,
    input(bodies, ctx) {
      return crosser.input(bodies, ctx.hazards.platforms[index].body);
    },
    done: () => crosser.done,
  };
};

/** Both take a vertical moving platform (index in the level) up, boarding from t1/t2 at its bottom. */
export const lift = (index, t1, t2, { offsets = [0, TS] } = {}) => (level) => {
  const crosser = makeVerticalCrosser(level.platforms[index], { leftTargets: [t1, t2], offsets });
  return {
    name: `lift ${index}`,
    input(bodies, ctx) {
      return crosser.input(bodies, ctx.hazards.platforms[index].body);
    },
    done: () => crosser.done,
  };
};

/**
 * One player takes a vertical moving platform up alone: waits at `wait` until
 * the platform is at the bottom, boards it (standing `offset` px from its
 * left end) and rides to the top.
 */
export const liftOne = (player, index, wait, offset = TS) => (level) => {
  const def = level.platforms[index];
  let phase = 'wait';
  let hold = 0;
  return {
    name: `p${player + 1} lift ${index}`,
    input(bodies, ctx) {
      const b = bodies[player];
      const p = ctx.hazards.platforms[index].body;
      const out = [{}, {}];
      if (phase === 'wait') {
        if (settled(b, wait, 3) && p.y >= def.fromY - 2) phase = 'board';
        else {
          out[player] = { moveX: toward(b, wait, 2) };
          return out;
        }
      }
      if (phase === 'board') {
        const t = p.x + offset;
        const on = b.groundBody === p;
        if (on && Math.abs(b.x - t) <= 3) {
          phase = 'ride';
          return out;
        }
        let jump = false;
        if (on) hold = 0;
        else if (hold > 0) {
          hold -= 1;
          jump = true;
        } else if (b.onGround) {
          hold = 9;
          jump = true;
        }
        out[player] = { moveX: toward(b, t, 1), jump };
      }
      return out;
    },
    done: (bodies, ctx) => phase === 'ride' && ctx.hazards.platforms[index].body.y <= def.toY + 4,
  };
};

/**
 * Boost and pull up a wall: `bottom` walks to `bottomStart` (against the wall
 * face at `wallX`), `top` climbs on from the left and jumps onto the ledge at
 * `ledgeY`, then pulls the bottom up.
 */
export const boost = ({ wallX, ledgeY, top = 0, bottom = 1 }) => (level) => {
  const inner = makeBoostPull(level, {
    wallX,
    ledgeY,
    bottomStart: wallX - TS,
    bottomJump: () => ({ jump: true, moveX: 1 }),
    top,
    bottom,
  });
  return {
    name: `boost p${top + 1} over x ${wallX}`,
    input: (bodies, ctx) => inner(0, bodies, ctx),
    done: () => inner.log.some((entry) => entry.endsWith(':exit')),
  };
};

/**
 * Boost onto a ledge without the pull-up: `bottom` stands `back` px from the
 * face at `wallX` (a floating ledge needs room to rise before its underside),
 * `top` climbs on and jumps onto the ledge (standing at `ledgeY`).
 */
export const boostUp = ({ wallX, ledgeY, top = 0, bottom = 1, back = 0 }) => (level) => {
  const inner = makeBoostPull(level, { wallX, ledgeY, bottomStart: wallX - TS - back, bottomJump: () => ({}), top, bottom });
  return {
    name: `p${top + 1} boosted onto x ${wallX}`,
    input: (bodies, ctx) => inner(0, bodies, ctx),
    done: () => inner.log.some((entry) => entry.endsWith(':pull')),
  };
};

/** A player walks onto a button (index in the level) and waits until it is pressed. */
export const press = (player, index, opts = {}) => (level, ctx) => {
  const x = level.buttons[index].x;
  const step = go(player, x, opts)(level, ctx);
  return {
    name: `p${player + 1} on button ${index}`,
    input: step.input,
    done: (bodies, c) => step.done(bodies, c) && c.level.buttons[index].pressed,
  };
};

/**
 * `top` climbs onto `bottom`: the bottom walks to `at`, the top comes up
 * beside it (on whichever side it is), jumps on and stands centred.
 */
export const stack = (top, bottom, at) => () => {
  let phase = 'place';
  let side = 0;
  return {
    name: `p${top + 1} onto p${bottom + 1}`,
    input(bodies) {
      const t = bodies[top];
      const b = bodies[bottom];
      const out = [{}, {}];
      if (phase === 'place') {
        if (!settled(b, at, 2) || Math.abs(b.vx) > 6) {
          out[bottom] = { moveX: toward(b, at, 1) };
          return out;
        }
        phase = 'approach';
        side = t.x < b.x ? -1 : 1;
      }
      if (phase === 'approach') {
        const spot = side < 0 ? b.x - t.w - 2 : b.x + b.w + 2;
        if (!settled(t, spot, 2) || Math.abs(t.vx) > 6) {
          out[top] = { moveX: toward(t, spot, 1) };
          return out;
        }
        phase = 'climb';
      }
      if (phase === 'climb') {
        if (t.groundBody === b && t.onGround) phase = 'settle';
        else {
          out[top] = { jump: true, moveX: t.y + t.h < b.y ? toward(t, b.x + (b.w - t.w) / 2, 2) : 0 };
          return out;
        }
      }
      out[top] = { moveX: toward(t, b.x + (b.w - t.w) / 2, 1) };
      return out;
    },
    done: (bodies) => {
      const [t, b] = [bodies[top], bodies[bottom]];
      return phase === 'settle' && t.groundBody === b && Math.abs(t.x - (b.x + (b.w - t.w) / 2)) <= 2 && Math.abs(t.vx - b.vx) < 6;
    },
  };
};

/**
 * `bottom` carries its partner onto a lift one tile wide (index in the level)
 * and rides it up: it waits at the edge of the hole the lift sinks into (a
 * lift waits for anything in its way), walks on as the lift arrives at the
 * bottom, and stops on it.
 */
export const liftCarry = (bottom, index) => (level) => {
  const def = level.platforms[index];
  const edge = def.fromX - TS;
  let phase = 'wait';
  return {
    name: `p${bottom + 1} carries onto lift ${index}`,
    input(bodies, ctx) {
      const b = bodies[bottom];
      const p = ctx.hazards.platforms[index].body;
      const out = [{}, {}];
      if (phase === 'wait') {
        if (b.x <= edge && edge - b.x <= 2 && Math.abs(b.vx) < 6 && p.y >= def.fromY - 0.5) phase = 'board';
        else {
          out[bottom] = { moveX: b.x > edge ? -1 : toward(b, edge - 1, 1) };
          return out;
        }
      }
      out[bottom] = { moveX: toward(b, p.x + (p.w - b.w) / 2, 1) };
      return out;
    },
    done: (bodies, ctx) => phase === 'board' && ctx.hazards.platforms[index].body.y <= def.toY + 4,
  };
};

/** The top square drops off its partner (down + jump) toward `dir`, and lands. */
export const dismount = (top, dir = -1) => () => {
  let n = 0;
  return {
    name: `p${top + 1} drops off`,
    input() {
      n += 1;
      const out = [{}, {}];
      out[top] = { down: n <= 3, jump: n === 1, moveX: dir };
      return out;
    },
    done: (bodies) => n > 3 && bodies[top].onGround && bodies[top].groundBody === null,
  };
};

/** Wait a number of steps. */
export const wait = (steps) => () => {
  let n = 0;
  return { name: `wait ${steps}`, input: () => ((n += 1), [{}, {}]), done: () => n >= steps };
};

/** Both walk into the exit. */
export const exit = () => (level) => ({
  name: 'exit',
  input: (bodies) => walkIntoExit(level, bodies),
  done: () => false,
});

/** A gap or spikes between two x positions, as an obstacle. */
export const span = (fromCol, toCol) => ({ x: fromCol * TS, width: (toCol - fromCol + 1) * TS });

const px = (col) => col * TS;
/** Where two squares stand on a 3-tile lift: both fully on it. */
const WIDE_LIFT = [8, 56];
/** Launch x for a hop off the right end of a ledge whose last tile is `col` (2 px short of the edge). */
const edgeR = (col) => px(col + 1) - TS - 2;
/** Launch x for a hop off the left end of a ledge whose first tile is `col`. */
const edgeL = (col) => px(col) + 2;

export const PLAN_SOLVERS = {
  // 16. Ascent: three ledges up, a moving platform, then drop to the exit.
  '16-ascent': (level) =>
    plan(level, [
      walk(px(5), px(7)),
      hop(1, px(7), px(12)),
      hop(0, px(7), px(10)),
      hop(1, edgeR(13), px(19)),
      hop(0, edgeR(13), px(17)),
      hop(1, edgeR(20), px(26)),
      hop(0, edgeR(20), px(24)),
      walk(px(26), px(27)),
      ride(0, px(26), px(27)),
      walk(px(38), px(40)),
      hop(1, edgeR(42), px(49)),
      hop(0, edgeR(42), px(47)),
      exit(),
    ]),

  // 17. Stepping Stones: narrow stones over a bottomless pit.
  '17-stepping-stones': (level) =>
    plan(level, [
      go(1, px(8), { obs: [span(4, 4)] }),
      go(0, px(7), { obs: [span(4, 4)] }),
      hop(1, edgeR(8), px(13)),
      hop(0, edgeR(8), px(11)),
      hop(1, edgeR(13), px(18)),
      hop(0, edgeR(13), px(16)),
      hop(1, edgeR(18), px(24)),
      hop(0, edgeR(18), px(22)),
      hop(1, edgeR(24), px(30)),
      hop(0, edgeR(24), px(28)),
      hop(1, edgeR(30), px(35)),
      hop(0, edgeR(30), px(33)),
      hop(1, edgeR(35), px(41)),
      hop(0, edgeR(35), px(39)),
      hop(1, edgeR(41), px(48)),
      hop(0, edgeR(41), px(46)),
      exit(),
    ]),

  // 18. Lift Off: ledges up to a lift, a high moving platform, drops to the exit.
  '18-lift-off': (level) =>
    plan(level, [
      walk(px(4), px(6)),
      hop(1, px(6), px(11)),
      hop(0, px(6), px(9)),
      hop(1, edgeR(11), px(17)),
      hop(0, edgeR(11), px(15)),
      lift(0, px(15), px(17)),
      walk(px(25), px(27)),
      walk(px(27), px(28)),
      ride(1, px(27), px(28)),
      walk(px(38), px(40)),
      hop(1, edgeR(42), px(47)),
      hop(0, edgeR(42), px(45)),
      hop(1, edgeR(47), px(52)),
      hop(0, edgeR(47), px(50)),
      exit(),
    ]),

  // 19. Overhang: ledges up to a 4-tile wall at height, a platform off its top.
  '19-overhang': (level) =>
    plan(level, [
      go(1, px(11), { obs: [span(8, 8)] }),
      go(0, px(10), { obs: [span(8, 8)] }),
      hop(1, edgeR(12), px(17)),
      hop(0, edgeR(12), px(15)),
      hop(1, edgeR(18), px(24)),
      hop(0, edgeR(18), px(22)),
      boost({ wallX: px(31), ledgeY: px(13), top: 0, bottom: 1 }),
      walk(px(36), px(35)),
      ride(0, px(36), px(35), { offsets: [40, 4] }),
      walk(px(46), px(45)),
      go(0, px(51), { obs: [span(48, 48)] }),
      go(1, px(50), { obs: [span(48, 48)] }),
      hop(0, edgeR(51), px(54)),
      hop(1, edgeR(51), px(53)),
      exit(),
    ]),

  // 20. Shuttle Run: two faster platforms at different heights, an island with a spike between.
  '20-shuttle-run': (level) =>
    plan(level, [
      ride(0, px(5), px(6)),
      walk(px(17), px(18)),
      go(1, px(23), { obs: [span(20, 20)] }),
      go(0, px(22), { obs: [span(20, 20)] }),
      hop(1, edgeR(24), px(29)),
      hop(0, edgeR(24), px(27)),
      hop(1, edgeR(29), px(34)),
      hop(0, edgeR(29), px(32)),
      walk(px(33), px(34)),
      ride(1, px(33), px(34)),
      walk(px(47), px(49)),
      hop(1, edgeR(50), px(54)),
      hop(0, edgeR(50), px(53)),
      exit(),
    ]),

  // 21. Zigzag: switchbacks right, then back left, over a spiked floor to a high exit.
  '21-zigzag': (level) =>
    plan(level, [
      hop(1, px(3), px(8)),
      hop(0, px(3), px(6)),
      ...[
        [9, 15, 13],
        [16, 22, 20],
        [23, 29, 27],
        [30, 37, 35],
      ].flatMap(([edge, far, near]) => [hop(1, edgeR(edge), px(far)), hop(0, edgeR(edge), px(near))]),
      // Turning back left: player 1 leads.
      ...[
        [32, 25, 27],
        [25, 18, 20],
        [18, 11, 13],
        [11, 5, 7],
      ].flatMap(([edge, far, near]) => [hop(0, edgeL(edge), px(far)), hop(1, edgeL(edge), px(near))]),
      exit(),
    ]),

  // 22. Relay Heights: a low button lets player 1 through the door, a high button lets
  // player 2 follow, then boost and pull up the wall. Buttons: 0 high, 1 low.
  '22-relay-heights': (level) =>
    plan(level, [
      press(1, 1),
      go(0, px(21)),
      hop(0, px(21), px(25)),
      hop(0, edgeR(27), px(31)),
      hop(0, edgeR(32), px(35)),
      hop(0, edgeR(36), px(41)),
      press(0, 0),
      go(1, px(21)),
      hop(1, px(21), px(24)),
      hop(1, edgeR(27), px(30)),
      hop(1, edgeR(32), px(35)),
      hop(1, edgeR(36), px(39)),
      boost({ wallX: px(44), ledgeY: px(13), top: 1, bottom: 0 }),
      exit(),
    ]),

  // 23. Lift Shaft: two lifts up the level, with spikes and hops between.
  '23-lift-shaft': (level) =>
    plan(level, [
      go(1, px(12), { obs: [span(8, 8)] }),
      go(0, px(10), { obs: [span(8, 8)] }),
      lift(0, px(10), px(12), { offsets: WIDE_LIFT }),
      walk(px(18), px(19)),
      go(1, px(24), { obs: [span(21, 21)] }),
      go(0, px(23), { obs: [span(21, 21)] }),
      hop(1, edgeR(25), px(30)),
      hop(0, edgeR(25), px(28)),
      hop(1, edgeR(30), px(34)),
      hop(0, edgeR(30), px(33)),
      lift(1, px(33), px(34), { offsets: WIDE_LIFT }),
      walk(px(39), px(40)),
      go(1, px(45), { obs: [span(42, 42)] }),
      go(0, px(44), { obs: [span(42, 42)] }),
      hop(1, edgeR(46), px(54)),
      hop(0, edgeR(46), px(52)),
      exit(),
    ]),

  // 24. Canopy: two platforms over the void, a spiked island and a climb, then down.
  '24-canopy': (level) =>
    plan(level, [
      ride(0, px(5), px(6)),
      walk(px(16), px(17)),
      go(1, px(22), { obs: [span(19, 19)] }),
      go(0, px(21), { obs: [span(19, 19)] }),
      hop(1, edgeR(23), px(28)),
      hop(0, edgeR(23), px(26)),
      hop(1, edgeR(28), px(33)),
      hop(0, edgeR(28), px(31)),
      walk(px(32), px(33)),
      ride(1, px(32), px(33)),
      walk(px(45), px(46)),
      hop(1, edgeR(49), px(52)),
      hop(0, edgeR(49), px(50)),
      hop(1, edgeR(52), px(56)),
      hop(0, edgeR(52), px(55)),
      exit(),
    ]),

  // 25. Spire: boost up a wall, climb, a lift, boost up a second wall with the roles swapped.
  '25-spire': (level) =>
    plan(level, [
      go(1, px(12), { obs: [span(9, 9)] }),
      go(0, px(11), { obs: [span(9, 9)] }),
      boost({ wallX: px(15), ledgeY: px(22), top: 0, bottom: 1 }),
      hop(0, edgeR(20), px(25)),
      hop(1, edgeR(20), px(23)),
      hop(0, edgeR(25), px(29)),
      hop(1, edgeR(25), px(28)),
      lift(0, px(29), px(28), { offsets: [56, 8] }),
      walk(px(37), px(35)),
      boost({ wallX: px(41), ledgeY: px(6), top: 1, bottom: 0 }),
      hop(1, edgeR(46), px(54)),
      hop(0, edgeR(46), px(52)),
      exit(),
    ]),

  // 26. Crosswinds: a climb, a fast platform at height, a spiked island, then down.
  '26-crosswinds': (level) =>
    plan(level, [
      ride(0, px(4), px(5)),
      walk(px(15), px(16)),
      hop(1, edgeR(18), px(23)),
      hop(0, edgeR(18), px(21)),
      hop(1, edgeR(23), px(28)),
      hop(0, edgeR(23), px(26)),
      walk(px(27), px(28)),
      ride(1, px(27), px(28)),
      walk(px(38), px(39)),
      go(1, px(44), { obs: [span(41, 41)] }),
      go(0, px(43), { obs: [span(41, 41)] }),
      hop(1, edgeR(45), px(50)),
      hop(0, edgeR(45), px(48)),
      hop(1, edgeR(51), px(58)),
      hop(0, edgeR(51), px(56)),
      exit(),
    ]),

  // 27. Machinery: a button relay through the door, each taking the lift up in turn,
  // then a platform and a boost. Buttons: 0 high, 1 low. Platforms: 0 lift, 1 horizontal.
  '27-machinery': (level) =>
    plan(level, [
      press(1, 1),
      go(0, px(25), { obs: [span(22, 22)] }),
      liftOne(0, 0, px(25)),
      press(0, 0),
      go(1, px(25), { obs: [span(22, 22)] }),
      liftOne(1, 0, px(25)),
      go(1, px(31)),
      walk(px(36), px(35)),
      ride(1, px(36), px(35), { offsets: [40, 4] }),
      walk(px(48), px(47)),
      boost({ wallX: px(51), ledgeY: px(12), top: 1, bottom: 0 }),
      exit(),
    ]),

  // 28. Freight: carry the partner up three steps, drop off at the low tunnel, crawl
  // through, then a platform, a lift and the spiked top ledge.
  '28-freight': (level) =>
    plan(level, [
      hop(0, px(6), px(10)),
      hop(0, edgeR(12), px(15)),
      hop(0, edgeR(17), px(21)),
      dismount(1, -1),
      go(0, px(33)),
      go(1, px(32)),
      walk(px(34), px(33)),
      ride(0, px(34), px(33), { offsets: [40, 4] }),
      walk(px(46), px(45)),
      lift(1, px(46), px(45), { offsets: [56, 8] }),
      walk(px(53), px(52)),
      go(0, px(58), { obs: [span(55, 55)] }),
      go(1, px(57), { obs: [span(55, 55)] }),
      exit(),
    ]),

  // 29. Summit: ledges, a boost, a fast platform, a lift, a spiked ledge and a last boost.
  '29-summit': (level) =>
    plan(level, [
      go(1, px(9), { obs: [span(6, 6)] }),
      go(0, px(8), { obs: [span(6, 6)] }),
      hop(1, edgeR(10), px(15)),
      hop(0, edgeR(10), px(13)),
      hop(1, edgeR(15), px(20)),
      hop(0, edgeR(15), px(18)),
      hop(1, edgeR(20), px(25)),
      hop(0, edgeR(20), px(23)),
      boost({ wallX: px(29), ledgeY: px(17), top: 0, bottom: 1 }),
      walk(px(33), px(32)),
      ride(0, px(33), px(32), { offsets: [40, 4] }),
      walk(px(44), px(43)),
      lift(1, px(44), px(43), { offsets: [56, 8] }),
      walk(px(50), px(49)),
      go(0, px(55), { obs: [span(52, 52)] }),
      go(1, px(54), { obs: [span(52, 52)] }),
      boost({ wallX: px(56), ledgeY: px(4), top: 1, bottom: 0 }),
      exit(),
    ]),

  // 30. Finale: button relay and lifts in turn, a fast platform, a boost, then the
  // switchback climb back left. Buttons: 0 high, 1 low. Platforms: 0 lift, 1 fast.
  '30-finale': (level) =>
    plan(level, [
      press(1, 1),
      go(0, px(25), { obs: [span(21, 21)] }),
      liftOne(0, 0, px(25)),
      press(0, 0),
      go(1, px(25), { obs: [span(21, 21)] }),
      liftOne(1, 0, px(25)),
      go(1, px(31)),
      walk(px(35), px(34)),
      ride(1, px(35), px(34), { offsets: [40, 4] }),
      walk(px(46), px(45)),
      boost({ wallX: px(49), ledgeY: px(14), top: 1, bottom: 0 }),
      // The climb back left: player 1 (pulled up onto the edge) leads.
      ...[
        [49, 44, 46],
        [44, 39, 41],
        [39, 33, 35],
        [33, 26, 28],
      ].flatMap(([edge, far, near]) => [hop(0, edgeL(edge), px(far)), hop(1, edgeL(edge), px(near))]),
      exit(),
    ]),

  // 31. Big and Small: the ledge button opens the door, the far button lets the
  // ledge-holder follow, then a 4-tile wall. Buttons: 0 ledge, 1 far.
  '31-big-and-small': (level) =>
    plan(level, [
      bySize((small, big) =>
        small === null
          ? [boostUp({ wallX: px(10), ledgeY: px(16), top: 0, bottom: 1, back: TS }), press(0, 0), press(1, 1), go(0, px(21))]
          : // The small square hops up alone: no stacking needed.
            [
              // Player 2 starts ahead: a big one steps out of the small one's way.
              ...(small === 0 ? [go(big, px(17))] : []),
              hop(small, px(7), px(11), { hold: 30 }),
              press(small, 0),
              press(big, 1),
              go(small, px(21)),
            ],
      ),
      bySize((small, big) => {
        const [top, bottom] = small === null ? [0, 1] : [small, big];
        return [
          go(bottom, px(32), { obs: [span(27, 28)] }),
          go(top, px(30), { obs: [span(27, 28)] }),
          boost({ wallX: px(33), ledgeY: px(15), top, bottom }),
          hop(top, edgeR(38), px(43)),
          hop(bottom, edgeR(38), px(42)),
        ];
      }),
      exit(),
    ]),

  // 32. Who's on Top: the small square boosted off the big one reaches the button
  // on the block, which opens the tunnel for the big one. Same-size squares take
  // the lift and the walkway instead. Platform 0: the lift.
  '32-whos-on-top': (level) =>
    plan(level, [
      bySize((small, big) =>
        small === null
          ? [
              lift(0, px(3), px(5), { offsets: WIDE_LIFT }),
              walk(px(24), px(25)),
              hop(1, edgeR(26), px(33)),
              hop(0, edgeR(26), px(31)),
              walk(px(37), px(38)),
              hop(1, edgeR(39), px(41)),
              go(1, px(47), { obs: [span(43, 44)] }),
              hop(0, edgeR(39), px(41)),
              go(0, px(46), { obs: [span(43, 44)] }),
            ]
          : [
              // A big player 1 hops over the small player 2 (who starts ahead).
              ...(small === 1 ? [go(1, px(14)), hop(0, px(10), px(19))] : []),
              go(big, px(29)),
              boostUp({ wallX: px(30), ledgeY: px(16), top: small, bottom: big }),
              press(small, 0),
              go(big, px(47), { obs: [span(43, 44)] }),
              hop(small, edgeR(39), px(41)),
              go(small, px(46), { obs: [span(43, 44)] }),
            ],
      ),
      exit(),
    ]),

  // 33. Heavy Lifting: carry your partner onto each 1-tile lift. Between the
  // lifts, the big square carries its partner over the spike in one hop;
  // others split up, hop one at a time and stack again.
  '33-heavy-lifting': (level) =>
    plan(level, [
      bySize((small, big) => {
        // The big square carries; same-size squares: player 2 (who starts ahead).
        const [top, bottom] = small === null ? [0, 1] : [small, big];
        const spike = [span(21, 21)];
        return [
          go(1, px(12), { obs: [span(8, 8)] }),
          go(0, px(10), { obs: [span(8, 8)] }),
          stack(top, bottom, bottom === 1 ? px(12) : px(10)),
          liftCarry(bottom, 0),
          go(bottom, px(18)),
          ...(small !== null
            ? [go(bottom, px(25), { obs: spike })]
            : [
                dismount(top, -1),
                go(bottom, px(25), { obs: spike }),
                go(top, px(23), { obs: spike }),
                stack(top, bottom, px(25)),
              ]),
          liftCarry(bottom, 1),
          go(bottom, px(37)),
          dismount(top, -1),
          go(bottom, px(46), { obs: [span(41, 41)] }),
          go(top, px(45), { obs: [span(41, 41)] }),
        ];
      }),
      exit(),
    ]),
};
