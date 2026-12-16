// T-1.3.4: the two squares stacked, resting and moving, with no jitter or
// sinking - in the physics, and in what is drawn on screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulatePair, overlapping, TS } from './pairSim.js';
import { SquareView } from '../src/render/SquareView.js';

const ROOM = ['#..................#', ...Array(8).fill('#..................#'), '####################'];
const FLOOR_Y = 8 * TS;
const BOTTOM = { x: 8 * TS, y: FLOOR_Y };
const TOP = { x: 8 * TS, y: FLOOR_Y - TS };
const SECONDS_10 = 600;

/** Checks every step after `from`: flush (no sinking, no gap) and standing on the partner. */
function assertStacked(history, from = 3) {
  for (let i = from; i < history.length; i++) {
    const [bottom, top] = history[i];
    assert.equal(top.y + 32, bottom.y, `step ${i}: top ${top.y + 32 > bottom.y ? 'sank into' : 'floated above'} the partner`);
    assert.equal(top.groundBody, 0, `step ${i}: top not standing on the partner`);
    assert.equal(top.onGround, true, `step ${i}: top not grounded`);
    assert.equal(overlapping(history[i]), false);
  }
}

test('resting for 10 seconds: no movement at all, flush every step', () => {
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], () => [], SECONDS_10);
  assertStacked(history);
  for (let i = 3; i < history.length; i++) {
    for (const k of [0, 1]) {
      assert.equal(history[i][k].x, history[2][k].x, `step ${i}: square ${k} jittered sideways`);
      assert.equal(history[i][k].y, history[2][k].y, `step ${i}: square ${k} jittered vertically`);
    }
  }
});

test('walking with starts, stops and turns for 10 seconds: never sinks, slides or bobs', () => {
  // The bottom square: right, stop, left, quick turns, analog speeds.
  const pattern = [1, 1, 0, -1, -1, 0.5, -0.3, 1, 0, -1];
  const script = (i) => [{ moveX: i < 3 ? 0 : pattern[Math.floor(i / 60) % pattern.length] }, {}];
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], script, SECONDS_10);
  assertStacked(history);
  for (let i = 3; i < history.length; i++) {
    assert.equal(history[i][1].x, history[i][0].x, `step ${i}: top slid on the partner`);
    assert.equal(history[i][0].y, FLOOR_Y, `step ${i}: bottom bobbed`);
  }
  const xs = history.map((h) => h[0].x);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 100, 'the stack actually moved around');
});

test('the top square walking around on a walking partner stays flush', () => {
  // The top square walks a little each way but never far enough to fall off.
  const script = (i) => [
    { moveX: i < 3 ? 0 : i % 120 < 60 ? 1 : -1 },
    { moveX: i < 3 ? 0 : i % 40 < 6 ? 1 : i % 40 >= 20 && i % 40 < 26 ? -1 : 0 },
  ];
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], script, SECONDS_10);
  assertStacked(history);
});

test('jumping up and landing back on the partner 10 times: flush after every landing', () => {
  const script = (i) => [{}, { jump: i > 3 && i % 50 === 0 }];
  // Jumps at steps 50, 100, ..., 500; each takes about 35 steps to land.
  const { history } = simulatePair(ROOM, [BOTTOM, TOP], script, 560);
  let landings = 0;
  for (let i = 1; i < history.length; i++) {
    const [bottom, top] = history[i];
    if (top.groundBody === 0 && history[i - 1][1].groundBody === null) {
      landings++;
      assert.equal(top.y + 32, bottom.y, `landing ${landings} not flush`);
    }
  }
  assert.equal(landings, 10);
  assert.equal(history.at(-1)[0].y, FLOOR_Y, 'the bottom square never got pushed into the floor');
});

test('what is drawn: the two squares never show a gap or overlap, at any interpolation', () => {
  // Real SquareView drawing code with a stand-in for Phaser's rectangle.
  const fakeScene = {
    add: {
      rectangle: () => {
        const r = { x: 0, y: 0, angle: 0 };
        r.setOrigin = () => r;
        r.setDepth = () => r;
        r.setPosition = (x, y) => Object.assign(r, { x, y });
        r.setAngle = (angle) => Object.assign(r, { angle });
        return r;
      },
      graphics: () => {
        const g = {};
        g.setDepth = () => g;
        g.setPosition = () => g;
        g.setAngle = () => g;
        g.setScale = () => g;
        g.clear = () => g;
        g.fillStyle = () => g;
        g.fillCircle = () => g;
        g.fillTriangle = () => g;
        return g;
      },
    },
  };
  // Falling from a fractional height, walking, stopping: lots of fractional positions.
  const starts = [{ x: 8 * TS + 0.3, y: 3 * TS + 0.7 }, { x: 8 * TS + 0.3, y: 2 * TS + 0.7 }];
  const script = (i) => [{ moveX: i > 50 && i < 200 ? (i < 120 ? 0.7 : -1) : 0 }, {}];
  const run = simulatePair(ROOM, starts, script, 260);
  const views = run.bodies.map((b) => new SquareView(fakeScene, b, 0));
  // Render every step between its previous and current position, as the game does.
  let checked = 0;
  for (let i = 1; i < run.history.length; i++) {
    const prev = run.history[i - 1];
    const cur = run.history[i];
    if (cur[1].groundBody !== 0 || prev[1].groundBody !== 0) continue; // only while stacked
    for (const alpha of [0, 0.25, 0.5, 0.75, 0.999]) {
      views.forEach((v, k) => {
        v.body = { prevX: prev[k].x, prevY: prev[k].y, x: cur[k].x, y: cur[k].y };
        v.render(alpha);
      });
      const [bottom, top] = views.map((v) => v.rect);
      assert.equal(top.y + 32, bottom.y, `step ${i} alpha ${alpha}: drawn ${bottom.y - top.y - 32} px apart`);
      assert.equal(top.x, bottom.x, `step ${i} alpha ${alpha}: drawn offset sideways`);
      checked++;
    }
  }
  // Stacked the whole run: falling, walking, turning and stopping.
  assert.ok(checked > 1000, `only ${checked} frames checked`);
});
