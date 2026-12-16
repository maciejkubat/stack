// US-5.4: looping quiet base music and per-player layers that crossfade into
// harmony when stacked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MUSIC,
  MusicPlayer,
  createMusicMix,
  midiToFrequency,
  mixGains,
  updateMusicMix,
} from '../src/audio/music.js';

test('T-5.4.1: a quiet cheerful base loop runs about a minute with pad and arpeggio', () => {
  assert.equal(MUSIC.loopBeats, 128);
  assert.equal(MUSIC.beat * MUSIC.loopBeats, 64, '64 second loop (~1 minute)');
  assert.equal(MUSIC.base.length, 32, '32 bars of 4 beats');
  assert.deepEqual(
    MUSIC.base.map((c) => c.beat),
    Array.from({ length: 32 }, (_, i) => i * 4),
  );
  const names = new Set(MUSIC.base.map((c) => c.name));
  assert.ok(names.has('C') && names.has('F') && names.has('G'), 'bright major chords');
  for (const chord of MUSIC.base) {
    assert.equal(chord.notes.length, 4);
    for (const midi of chord.notes) assert.ok(midi >= 40 && midi <= 60, 'low pad register');
    assert.equal(chord.arp.length, 4);
    for (const midi of chord.arp) assert.ok(midi >= 60 && midi <= 90, 'bright arpeggio register');
  }
  assert.ok(MUSIC.gains.base > 0 && MUSIC.gains.base <= 0.03, 'base is quiet');
  assert.ok(MUSIC.gains.arp > 0 && MUSIC.gains.arp <= 0.03, 'arpeggio is quiet');
  assert.ok(MUSIC.gains.player > 0 && MUSIC.gains.player <= 0.03, 'layers are quiet');
});

test('T-5.4.2: each player has a layer; stacked lines harmonize, solo lines alternate apart', () => {
  const p1Solo = MUSIC.layers.p1.solo;
  const p1Harm = MUSIC.layers.p1.harmony;
  const p2Solo = MUSIC.layers.p2.solo;
  const p2Harm = MUSIC.layers.p2.harmony;
  assert.equal(MUSIC.layerLoopBeats, 32);
  for (const list of [p1Solo, p1Harm, p2Harm]) {
    assert.equal(list.length, 16);
    assert.deepEqual(list.map((n) => n.beat), Array.from({ length: 16 }, (_, i) => i * 2));
  }
  assert.equal(p2Solo.length, 16);
  assert.deepEqual(p2Solo.map((n) => n.beat), Array.from({ length: 16 }, (_, i) => i * 2 + 1));
  // Solo lines take turns (odd vs even beats), so apart they do not clash.
  for (const n of p2Solo) assert.ok(!p1Solo.some((p) => p.beat === n.beat), 'solo lines overlap');
  const consonant = new Set([3, 4, 5, 7, 8, 9]);
  for (let i = 0; i < 16; i++) {
    const harmonyInterval = Math.abs(p1Harm[i].midi - p2Harm[i].midi) % 12;
    assert.ok(consonant.has(harmonyInterval), `harmony step ${i}: interval ${harmonyInterval} should be consonant`);
  }
});

test('T-5.4.2: the crossfade moves solo layers to harmony layers over time', () => {
  const mix = createMusicMix();
  assert.equal(mix.blend, 0);
  let gains = updateMusicMix(mix, false, 0.1) && mixGains(mix.blend);
  assert.equal(gains.p1Solo, MUSIC.gains.player);
  assert.equal(gains.p1Harmony, 0);
  assert.equal(gains.p2Solo, MUSIC.gains.player);
  assert.equal(gains.p2Harmony, 0);
  assert.equal(gains.base, MUSIC.gains.base);
  assert.equal(gains.arp, MUSIC.gains.arp);

  updateMusicMix(mix, true, MUSIC.crossfadeTime / 2);
  assert.ok(Math.abs(mix.blend - 0.5) < 1e-9);
  gains = mixGains(mix.blend);
  assert.ok(Math.abs(gains.p1Solo - MUSIC.gains.player / 2) < 1e-12);
  assert.ok(Math.abs(gains.p1Harmony - MUSIC.gains.player / 2) < 1e-12);
  assert.ok(Math.abs(gains.p2Solo - MUSIC.gains.player / 2) < 1e-12);
  assert.ok(Math.abs(gains.p2Harmony - MUSIC.gains.player / 2) < 1e-12);
  assert.equal(gains.arp, MUSIC.gains.arp);

  updateMusicMix(mix, true, MUSIC.crossfadeTime / 2);
  assert.equal(mix.blend, 1);
  gains = mixGains(mix.blend);
  assert.equal(gains.p1Solo, 0);
  assert.equal(gains.p1Harmony, MUSIC.gains.player);
  assert.equal(gains.p2Solo, 0);
  assert.equal(gains.p2Harmony, MUSIC.gains.player);

  // Unstacking fades back the other way; dt 0 changes nothing.
  updateMusicMix(mix, false, 0);
  assert.equal(mix.blend, 1);
  updateMusicMix(mix, false, MUSIC.crossfadeTime / 2);
  assert.ok(Math.abs(mix.blend - 0.5) < 1e-9);
  updateMusicMix(mix, false, MUSIC.crossfadeTime);
  assert.equal(mix.blend, 0);
});

test('midiToFrequency converts A4 and octaves exactly', () => {
  assert.equal(midiToFrequency(69), 440);
  assert.ok(Math.abs(midiToFrequency(81) - 880) < 1e-9);
});

function fakeAudioContext() {
  const state = { currentTime: 0, oscillators: [], gains: [] };
  const param = () => ({
    events: [],
    setValueAtTime(v, t) {
      this.events.push([v, t]);
    },
    linearRampToValueAtTime(v, t) {
      this.events.push(['linear', v, t]);
    },
    exponentialRampToValueAtTime(v, t) {
      this.events.push(['exp', v, t]);
    },
  });
  const ctx = {
    state,
    currentTime: 0,
    destination: {},
    createGain() {
      const g = { gain: param(), connect() {} };
      state.gains.push(g);
      return g;
    },
    createOscillator() {
      const o = { type: 'sine', frequency: param(), connect() {}, start(t) { o.started = t; }, stop(t) { o.stopped = t; } };
      state.oscillators.push(o);
      return o;
    },
  };
  Object.defineProperty(ctx, 'currentTime', {
    get: () => state.currentTime,
    set: (v) => (state.currentTime = v),
  });
  // Expose state via a property without confusing the AudioContext shape.
  ctx.testState = state;
  return ctx;
}

const lastValue = (param) => param.events.at(-1)[0];

test('T-5.4.1/5.4.2: MusicPlayer loops the base track and applies layer crossfade gains', () => {
  const ctx = fakeAudioContext();
  const callbacks = [];
  let cleared = false;
  const player = new MusicPlayer({
    getContext: () => ctx,
    setIntervalFn: (fn) => {
      callbacks.push(fn);
      return 42;
    },
    clearIntervalFn: () => {
      cleared = true;
    },
    intervalMs: 100,
    lookahead: 0.4,
  });
  assert.equal(player.start(), true);
  assert.equal(callbacks.length, 1);
  // At t=0, step 0 is scheduled at t=0.1: 4 pad notes + 1 arp + 3 even-beat
  // layer notes (P1 solo, P1 harmony, P2 harmony) = 8.
  assert.equal(ctx.testState.oscillators.length, 8);
  assert.ok(ctx.testState.oscillators.every((o) => Math.abs(o.started - 0.1) < 1e-9));
  const baseFreq = midiToFrequency(48);
  assert.ok(
    ctx.testState.oscillators.some((o) => Math.abs(o.frequency.events[0][0] - baseFreq) < 1e-6),
    'C major root scheduled',
  );
  const arpFreq = midiToFrequency(72);
  assert.ok(
    ctx.testState.oscillators.some((o) => o.type === 'triangle' && Math.abs(o.frequency.events[0][0] - arpFreq) < 1e-6),
    'bright arpeggio note scheduled',
  );

  // Advance time: the following beats schedule arpeggio and player notes.
  ctx.testState.currentTime = 0.8;
  player.tick();
  assert.ok(ctx.testState.oscillators.length > 8);

  // Looping wraps the base loop from step 127 back to 0.
  const steps = [];
  player.scheduleStep = (step) => steps.push(step);
  player.nextStep = 127;
  player.nextTime = 2.0;
  player.lookahead = 1.0;
  ctx.testState.currentTime = 2.0;
  player.tick();
  assert.deepEqual(steps.slice(0, 2), [127, 0]);

  // Voices: base and arp are always on; player layers are muted outside a level.
  const voices = ctx.testState.gains.slice(0, 6);
  assert.equal(voices.length, 6);
  assert.ok(Math.abs(lastValue(voices[0].gain) - MUSIC.gains.base) < 1e-12);
  assert.ok(Math.abs(lastValue(voices[1].gain) - MUSIC.gains.arp) < 1e-12);
  assert.equal(lastValue(voices[2].gain), 0);
  assert.equal(lastValue(voices[4].gain), 0);

  player.setLevelActive(true);
  assert.ok(Math.abs(lastValue(voices[2].gain) - MUSIC.gains.player) < 1e-12);
  assert.ok(Math.abs(lastValue(voices[4].gain) - MUSIC.gains.player) < 1e-12);
  assert.equal(lastValue(voices[3].gain), 0);
  assert.equal(lastValue(voices[5].gain), 0);

  player.setStacked(true, MUSIC.crossfadeTime / 2);
  assert.ok(Math.abs(lastValue(voices[2].gain) - MUSIC.gains.player / 2) < 1e-12);
  assert.ok(Math.abs(lastValue(voices[3].gain) - MUSIC.gains.player / 2) < 1e-12);
  player.setStacked(true, MUSIC.crossfadeTime / 2);
  assert.equal(lastValue(voices[2].gain), 0);
  assert.ok(Math.abs(lastValue(voices[3].gain) - MUSIC.gains.player) < 1e-12);
  assert.equal(lastValue(voices[4].gain), 0);
  assert.ok(Math.abs(lastValue(voices[5].gain) - MUSIC.gains.player) < 1e-12);

  player.setLevelActive(false);
  assert.equal(lastValue(voices[2].gain), 0);
  assert.equal(lastValue(voices[3].gain), 0);
  assert.ok(Math.abs(lastValue(voices[0].gain) - MUSIC.gains.base) < 1e-12, 'base keeps playing');
  assert.ok(Math.abs(lastValue(voices[1].gain) - MUSIC.gains.arp) < 1e-12, 'arp keeps playing');

  // Muting silences every music voice; unmuting restores the mix.
  player.setLevelActive(true);
  player.setStacked(true, MUSIC.crossfadeTime);
  assert.equal(player.toggleMuted(), true);
  for (const voice of voices) assert.equal(lastValue(voice.gain), 0, 'muted');
  assert.equal(player.toggleMuted(), false);
  assert.ok(Math.abs(lastValue(voices[0].gain) - MUSIC.gains.base) < 1e-12);
  assert.ok(Math.abs(lastValue(voices[1].gain) - MUSIC.gains.arp) < 1e-12);
  assert.ok(Math.abs(lastValue(voices[2].gain) - 0) < 1e-12, 'still solo 0 at full harmony blend');
  assert.ok(Math.abs(lastValue(voices[3].gain) - MUSIC.gains.player) < 1e-12);
  assert.equal(player.setMuted(true), true);
  assert.equal(player.toggleMuted(), false);
  player.setMuted(false);

  player.stop();
  assert.equal(cleared, true);
  assert.equal(player.start(), true, 'can restart with a context');
  assert.equal(callbacks.length, 2);
  player.stop();
});

test('MusicPlayer does nothing when audio is unavailable', () => {
  assert.equal(new MusicPlayer({ getContext: () => null }).start(), false);
  assert.equal(
    new MusicPlayer({
      getContext: () => {
        throw new Error('denied');
      },
    }).start(),
    false,
  );
});
