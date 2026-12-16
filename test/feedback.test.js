// US-5.2: feedback — squash/stretch, sound effects and fall-off events.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEEDBACK, WOBBLE } from '../src/config.js';
import {
  collectFeedbackEvents,
  createFeedbackTracker,
  LAND_MIN_SPEED,
} from '../src/gameplay/feedback.js';
import {
  createSquashState,
  squashOnLand,
  stretchOnJump,
  updateSquash,
} from '../src/gameplay/squash.js';
import { SFX_DEFINITIONS, SFX_NAMES, SoundBoard } from '../src/audio/sfx.js';
import { simulatePair } from './pairSim.js';
import { wobbleParams } from '../src/gameplay/wobble.js';

test('T-5.2.1: jump stretches the square tall and land squashes it wide, then both ease back to 1:1', () => {
  const s = createSquashState();
  assert.deepEqual(s, { sx: 1, sy: 1 });
  stretchOnJump(s);
  assert.ok(s.sy > 1 && s.sx < 1, 'stretched tall on jump');
  for (let i = 0; i < 60; i++) updateSquash(s, 1 / 60);
  assert.deepEqual(s, { sx: 1, sy: 1 }, 'back upright after a second');
  squashOnLand(s);
  assert.ok(s.sx > 1 && s.sy < 1, 'squashed wide on land');
  updateSquash(s, 1 / 60);
  assert.ok(Math.abs(s.sx - 1) < 0.25, 'eases back');
  for (let i = 0; i < 60; i++) updateSquash(s, 1 / 60);
  assert.deepEqual(s, { sx: 1, sy: 1 });
  assert.ok(FEEDBACK.squash.jump.y > 1 && FEEDBACK.squash.land.y < 1);
});

test('T-5.2.2: jump, land and stack events are detected from state changes', () => {
  const tracker = createFeedbackTracker(1);
  const body = { onGround: true, groundBody: null, vy: 0 };
  const player = { body, jumpState: { justJumped: false } };
  assert.deepEqual(collectFeedbackEvents(tracker, [player]), [], 'resting');

  // Initial settle after spawn is not a landing.
  tracker.prev[0] = { onGround: false, partner: null, vy: 0 };
  assert.deepEqual(collectFeedbackEvents(tracker, [player]), [], 'tiny spawn settle ignored');

  // Jump.
  player.jumpState.justJumped = true;
  body.onGround = false;
  body.vy = -300;
  assert.deepEqual(collectFeedbackEvents(tracker, [player]), [{ type: 'jump', player: 0 }]);

  // Falling, then landing on terrain.
  player.jumpState.justJumped = false;
  body.vy = 300;
  assert.deepEqual(collectFeedbackEvents(tracker, [player]), []);
  body.onGround = true;
  body.vy = 0;
  assert.deepEqual(collectFeedbackEvents(tracker, [player]), [{ type: 'land', player: 0 }]);

  // Slow drop is silent.
  body.onGround = false;
  body.vy = 10;
  collectFeedbackEvents(tracker, [player]);
  body.onGround = true;
  body.vy = 0;
  tracker.prev[0].vy = LAND_MIN_SPEED - 1;
  assert.deepEqual(collectFeedbackEvents(tracker, [player]), []);
});

test('T-5.2.2: landing on the partner is a stack event instead of a land event', () => {
  const tracker = createFeedbackTracker(1);
  const partner = { onGround: true, isPlatform: false };
  const body = { onGround: true, groundBody: partner, vy: 0 };
  tracker.prev[0] = { onGround: false, partner: null, vy: 260 };
  const player = { body, jumpState: { justJumped: false } };
  assert.deepEqual(collectFeedbackEvents(tracker, [player]), [{ type: 'stack', player: 0 }]);

  // A moving platform landing is a normal land, not a stack.
  const platform = { isPlatform: true, onGround: true };
  const p2 = { body: { onGround: true, groundBody: platform, vy: 0 }, jumpState: {} };
  tracker.prev[0] = { onGround: false, partner: null, vy: 260 };
  assert.deepEqual(collectFeedbackEvents(tracker, [p2]), [{ type: 'land', player: 0 }]);
});

test('T-5.2.2/5.2.3: fall-off events from wobble pass through, and win can be flagged', () => {
  const tracker = createFeedbackTracker(1);
  const body = { onGround: true, groundBody: null, vy: 0 };
  const player = { body, jumpState: {} };
  collectFeedbackEvents(tracker, [player]);
  const events = collectFeedbackEvents(tracker, [player], [{ type: 'fallOff', player: 0 }], { win: true });
  assert.deepEqual(events, [
    { type: 'fallOff', player: 0 },
    { type: 'win' },
  ]);
});

test('T-5.2.2/5.2.3: shaking a stack raises a fallOff event from updatePlayers', () => {
  const W = 60;
  const FLOOR = ['#'.repeat(W), ...Array.from({ length: 4 }, () => '#' + '.'.repeat(W - 2) + '#'), '#'.repeat(W)];
  const starts = [
    { x: 320, y: 96 },
    { x: 320, y: 128 },
  ];
  const events = [];
  const script = (i) => {
    const mx = Math.floor(i / 18) % 2 ? -1 : 1;
    return [{}, { moveX: mx }];
  };
  simulatePair(FLOOR, starts, script, 360, undefined, {
    wobble: wobbleParams(WOBBLE),
    events,
  });
  assert.ok(events.some((e) => e.type === 'fallOff' && e.player === 0), 'wobble fall raised fallOff');
});

function fakeAudio() {
  const calls = { oscillators: [], gains: [], resumes: 0 };
  const param = () => ({
    events: [],
    setValueAtTime(v, t) {
      this.events.push(['set', v, t]);
    },
    linearRampToValueAtTime(v, t) {
      this.events.push(['linear', v, t]);
    },
    exponentialRampToValueAtTime(v, t) {
      this.events.push(['exp', v, t]);
    },
  });
  const ctx = {
    state: 'suspended',
    currentTime: 2,
    destination: {},
    resume() {
      calls.resumes += 1;
      this.state = 'running';
    },
    createOscillator() {
      const osc = { type: 'sine', frequency: param(), started: null, stopped: null };
      osc.connect = () => {};
      osc.start = (t) => (osc.started = t);
      osc.stop = (t) => (osc.stopped = t);
      calls.oscillators.push(osc);
      return osc;
    },
    createGain() {
      const gain = { gain: param() };
      gain.connect = () => {};
      calls.gains.push(gain);
      return gain;
    },
  };
  return { ctx, calls };
}

test('T-5.2.2: every required sound has a definition and schedules Web Audio nodes', () => {
  assert.deepEqual([...SFX_NAMES].sort(), ['fallOff', 'jump', 'land', 'stack', 'win']);
  for (const name of SFX_NAMES) {
    assert.ok(SFX_DEFINITIONS[name], `missing definition for ${name}`);
  }
  const { ctx, calls } = fakeAudio();
  const sound = new SoundBoard({ createContext: () => ctx });
  assert.equal(sound.play('jump'), true);
  assert.equal(calls.resumes, 1, 'resumes a suspended context');
  assert.equal(calls.oscillators.length, 1);
  const jump = calls.oscillators[0];
  assert.equal(jump.type, 'triangle');
  assert.deepEqual(jump.frequency.events[0], ['set', 420, 2]);
  assert.deepEqual(jump.frequency.events[1], ['linear', 760, 2.09]);
  assert.equal(jump.started, 2);
  assert.equal(jump.stopped, 2.09);

  sound.play('stack');
  assert.equal(calls.oscillators.length, 3, 'stack is a two-note chime');
  assert.deepEqual(calls.oscillators[1].frequency.events[0], ['set', 440, 2]);
  assert.deepEqual(calls.oscillators[2].frequency.events[0], ['set', 660, 2.055]);

  sound.play('win');
  assert.equal(calls.oscillators.length, 7, 'win is a four-note arpeggio');
  assert.equal(calls.oscillators[6].stopped, 2 + 3 * 0.09 + 0.16);
});

test('T-5.2.2: SoundBoard does nothing when audio is missing, blocked or unknown', () => {
  assert.equal(new SoundBoard({ createContext: () => null }).play('jump'), false);
  assert.equal(
    new SoundBoard({
      createContext: () => {
        throw new Error('denied');
      },
    }).play('jump'),
    false,
  );
  const { ctx } = fakeAudio();
  const sound = new SoundBoard({ createContext: () => ctx });
  assert.equal(sound.play('nope'), false);
  const brokenCtx = { ...ctx, createOscillator: () => { throw new Error('broken'); } };
  assert.equal(new SoundBoard({ createContext: () => brokenCtx }).play('land'), false);
});
