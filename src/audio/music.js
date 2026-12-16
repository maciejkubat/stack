// Background music (US-5.4), synthesized with Web Audio so there are no audio
// assets: a quiet looping chord pad plus a bright plucked arpeggio, and a
// musical layer per player. When the squares are stacked, both player layers
// crossfade from their separate solo lines to consonant harmony lines.
//
// Pure music data/mix logic is exported for tests; MusicPlayer schedules the
// loop against an injected AudioContext and timer.

const note = (beat, midi) => Object.freeze({ beat, midi });

// Bright C-major chords for the pad (root, third, fifth, octave).
const CHORDS = Object.freeze({
  C: Object.freeze([48, 52, 55, 60]),
  G: Object.freeze([43, 47, 50, 55]),
  Am: Object.freeze([45, 48, 52, 57]),
  F: Object.freeze([41, 45, 48, 53]),
  Em: Object.freeze([40, 47, 52, 55]),
});

// 32 bars of 4 beats = 128 beats at 0.5 s = 64 seconds (~1 minute).
// Upbeat I-V-vi-IV / I-IV-V-I movement ending each phrase on a major chord.
const PROGRESSION = Object.freeze([
  // Phrase 1: bright I - V - vi - IV, then I - V - IV - V.
  'C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G',
  // Phrase 2: lift with Em and a turnaround back to C.
  'C', 'Em', 'F', 'G', 'Am', 'F', 'G', 'C',
  // Phrase 3: starts on F, circles back brightly.
  'F', 'C', 'G', 'Am', 'F', 'C', 'G', 'G',
  // Phrase 4: IV - I - V - vi, then the cheerful resolution to C.
  'C', 'F', 'C', 'G', 'Am', 'F', 'G', 'C',
]);

// Four arpeggio note-index patterns over a bar's chord tones (one per beat).
const ARP_PATTERNS = Object.freeze([
  Object.freeze([0, 1, 2, 3]),
  Object.freeze([0, 2, 1, 2]),
  Object.freeze([0, 1, 3, 2]),
  Object.freeze([0, 2, 3, 1]),
]);

const BASE = Object.freeze(
  PROGRESSION.map((name, bar) => {
    const notes = CHORDS[name];
    const pattern = ARP_PATTERNS[bar % ARP_PATTERNS.length];
    // Arpeggio notes an octave above the pad: bright and plucky.
    const arp = Object.freeze(pattern.map((i) => notes[i] + 24));
    return Object.freeze({ beat: bar * 4, name, notes, arp });
  }),
);

// Player layers loop every 32 beats (16 s), repeating 4 times per base loop.
const layerNotes = (beats, midis) => Object.freeze(beats.map((beat, i) => note(beat, midis[i])));
const EVEN_BEATS = Object.freeze(Array.from({ length: 16 }, (_, i) => i * 2));
const ODD_BEATS = Object.freeze(Array.from({ length: 16 }, (_, i) => i * 2 + 1));

export const MUSIC = Object.freeze({
  beat: 0.5, // seconds per beat (120 BPM)
  loopBeats: 128, // 64 s base loop (~1 minute)
  layerLoopBeats: 32, // 16 s player-layer loop, repeated over the base
  chordBeats: 4,
  crossfadeTime: 0.8, // s to crossfade solo <-> harmony when stacking changes
  layerNoteSeconds: 0.65,
  layerAttack: 0.04,
  layerRelease: 0.3,
  baseNoteSeconds: 2.0,
  baseAttack: 0.35,
  baseRelease: 0.6,
  arpNoteSeconds: 0.4,
  arpAttack: 0.02,
  arpRelease: 0.25,
  // Quiet levels: pad ~0.016, pluck ~0.014, each player layer ~0.02.
  gains: Object.freeze({ base: 0.016, arp: 0.014, player: 0.02 }),
  base: BASE,
  layers: Object.freeze({
    p1: Object.freeze({
      // Bouncy C-major melody on the even beats.
      solo: layerNotes(EVEN_BEATS, [
        72, 76, 79, 76, 81, 79, 76, 74,
        72, 74, 76, 79, 81, 79, 76, 72,
      ]),
      // Brighter arpeggio duet line used when stacked.
      harmony: layerNotes(EVEN_BEATS, [
        76, 79, 84, 79, 81, 79, 76, 74,
        72, 79, 84, 79, 81, 79, 76, 72,
      ]),
    }),
    p2: Object.freeze({
      // Call-and-response on the odd beats, so apart the layers alternate
      // instead of clashing.
      solo: layerNotes(ODD_BEATS, [
        67, 71, 74, 71, 72, 74, 72, 67,
        64, 67, 71, 74, 76, 74, 71, 67,
      ]),
      // Consonant thirds/fourths/fifths under P1's harmony on the even beats.
      harmony: layerNotes(EVEN_BEATS, [
        72, 76, 79, 76, 76, 76, 72, 71,
        69, 76, 79, 76, 76, 76, 72, 69,
      ]),
    }),
  }),
});

export function midiToFrequency(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Crossfade state: blend 0 = apart/solo layers, 1 = stacked/harmony layers. */
export function createMusicMix() {
  return { blend: 0 };
}

/** Advance the crossfade toward `stacked ? 1 : 0` over MUSIC.crossfadeTime. */
export function updateMusicMix(mix, stacked, dt) {
  const target = stacked ? 1 : 0;
  if (dt > 0) {
    const step = dt / MUSIC.crossfadeTime;
    if (mix.blend < target) mix.blend = Math.min(target, mix.blend + step);
    else if (mix.blend > target) mix.blend = Math.max(target, mix.blend - step);
  }
  return mix;
}

/** Per-voice gains for the current crossfade blend. */
export function mixGains(blend, gains = MUSIC.gains) {
  const b = Math.max(0, Math.min(1, blend));
  return {
    base: gains.base,
    arp: gains.arp,
    p1Solo: gains.player * (1 - b),
    p1Harmony: gains.player * b,
    p2Solo: gains.player * (1 - b),
    p2Harmony: gains.player * b,
  };
}

function scheduleNote(ctx, voice, frequency, time, duration, wave, attack, release) {
  const osc = ctx.createOscillator();
  const envelope = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(frequency, time);
  const gainParam = envelope.gain;
  const end = time + duration;
  const holdUntil = Math.max(time + attack, end - release);
  gainParam.setValueAtTime(0.0001, time);
  gainParam.linearRampToValueAtTime(1, time + attack);
  gainParam.setValueAtTime(1, holdUntil);
  gainParam.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(envelope);
  envelope.connect(voice);
  osc.start(time);
  osc.stop(end + 0.01);
}

export class MusicPlayer {
  /**
   * @param {object} [options]
   * @param {() => AudioContext | null} [options.getContext]
   * @param {(fn: () => void, ms: number) => unknown} [options.setIntervalFn]
   * @param {(id: unknown) => void} [options.clearIntervalFn]
   * @param {number} [options.intervalMs] scheduler wake-up interval
   * @param {number} [options.lookahead] seconds to schedule ahead
   */
  constructor({
    getContext = () => null,
    setIntervalFn = (fn, ms) => setInterval(fn, ms),
    clearIntervalFn = (id) => clearInterval(id),
    intervalMs = 100,
    lookahead = 0.4,
  } = {}) {
    this.getContext = getContext;
    this.setIntervalFn = setIntervalFn;
    this.clearIntervalFn = clearIntervalFn;
    this.intervalMs = intervalMs;
    this.lookahead = lookahead;
    this.running = false;
    this.intervalId = null;
    this.ctx = null;
    this.voices = null;
    this.mix = createMusicMix();
    this.levelActive = false;
    this.stacked = false;
    this.muted = false;
    this.nextStep = 0;
    this.nextTime = 0;
  }

  /** Start the looping base track (and layers, muted until a level starts). */
  start() {
    if (this.running) return true;
    let ctx = null;
    try {
      ctx = this.getContext ? this.getContext() : null;
    } catch {
      ctx = null;
    }
    if (!ctx) return false;
    this.ctx = ctx;
    this.running = true;
    this.createVoices(ctx);
    this.nextStep = 0;
    this.nextTime = (ctx.currentTime || 0) + 0.1;
    this.applyMix();
    this.tick();
    try {
      this.intervalId = this.setIntervalFn(() => this.tick(), this.intervalMs);
    } catch {
      this.intervalId = null;
    }
    return true;
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    if (this.intervalId !== null) {
      try {
        this.clearIntervalFn(this.intervalId);
      } catch {
        // ignore scheduler cleanup errors
      }
      this.intervalId = null;
    }
  }

  createVoices(ctx) {
    this.voices = {};
    for (const name of ['base', 'arp', 'p1Solo', 'p1Harmony', 'p2Solo', 'p2Harmony']) {
      const gain = ctx.createGain();
      gain.connect(ctx.destination);
      this.voices[name] = gain;
    }
  }

  /** Turn the player layers on/off for being in a level (base track continues). */
  setLevelActive(active) {
    const next = Boolean(active);
    if (this.levelActive === next) return;
    this.levelActive = next;
    if (next) this.mix.blend = 0;
    this.applyMix();
  }

  /** Crossfade the player layers when the stack state changes. */
  setStacked(stacked, dt) {
    this.stacked = Boolean(stacked);
    updateMusicMix(this.mix, this.stacked, dt || 0);
    this.applyMix();
  }

  /** Mute or unmute all music voices (the loop keeps its place). */
  setMuted(muted) {
    this.muted = Boolean(muted);
    this.applyMix();
    return this.muted;
  }

  toggleMuted() {
    return this.setMuted(!this.muted);
  }

  applyMix() {
    if (!this.voices || !this.ctx) return;
    const gains = mixGains(this.mix.blend);
    const now = this.ctx.currentTime || 0;
    const set = (name, value) => {
      const param = this.voices[name].gain;
      if (typeof param.setValueAtTime === 'function') param.setValueAtTime(value, now);
      else param.value = value;
    };
    const mute = this.muted ? 0 : 1;
    set('base', gains.base * mute);
    set('arp', gains.arp * mute);
    const layer = this.levelActive ? mute : 0;
    set('p1Solo', gains.p1Solo * layer);
    set('p1Harmony', gains.p1Harmony * layer);
    set('p2Solo', gains.p2Solo * layer);
    set('p2Harmony', gains.p2Harmony * layer);
  }

  /** Schedule any notes starting within the lookahead window. */
  tick() {
    if (!this.running || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime || 0;
    const horizon = now + this.lookahead;
    let guard = 0;
    while (this.nextTime < horizon && guard < 100) {
      this.scheduleStep(this.nextStep, this.nextTime, ctx);
      this.nextStep = (this.nextStep + 1) % MUSIC.loopBeats;
      this.nextTime += MUSIC.beat;
      guard += 1;
    }
  }

  scheduleStep(step, time, ctx) {
    const { base, layers } = MUSIC;
    // Base pad: one chord per 4-beat bar; a plucked arpeggio note every beat.
    const chord = base.find((c) => c.beat === Math.floor(step / 4) * 4);
    if (chord) {
      if (step === chord.beat) {
        for (const midi of chord.notes) {
          scheduleNote(
            ctx,
            this.voices.base,
            midiToFrequency(midi),
            time,
            MUSIC.baseNoteSeconds,
            'sine',
            MUSIC.baseAttack,
            MUSIC.baseRelease,
          );
        }
      }
      const arpMidi = chord.arp[step - chord.beat];
      scheduleNote(
        ctx,
        this.voices.arp,
        midiToFrequency(arpMidi),
        time,
        MUSIC.arpNoteSeconds,
        'triangle',
        MUSIC.arpAttack,
        MUSIC.arpRelease,
      );
    }

    // Player layers repeat on their own shorter loop within the base loop.
    const layerStep = step % MUSIC.layerLoopBeats;
    const layerNotes = [
      ['p1Solo', layers.p1.solo],
      ['p1Harmony', layers.p1.harmony],
      ['p2Solo', layers.p2.solo],
      ['p2Harmony', layers.p2.harmony],
    ];
    for (const [voice, notes] of layerNotes) {
      const n = notes.find((x) => x.beat === layerStep);
      if (n) {
        scheduleNote(
          ctx,
          this.voices[voice],
          midiToFrequency(n.midi),
          time,
          MUSIC.layerNoteSeconds,
          'triangle',
          MUSIC.layerAttack,
          MUSIC.layerRelease,
        );
      }
    }
  }
}
