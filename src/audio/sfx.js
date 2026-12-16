// Sound effects (US-5.2, T-5.2.2), synthesized with the Web Audio API so the
// game needs no audio assets. Pure definitions can be checked in Node; a
// SoundBoard can be given an injected AudioContext factory in tests.

export const SFX_NAMES = Object.freeze(['jump', 'land', 'stack', 'fallOff', 'win']);

/**
 * Each sound is one or more short sine/triangle tones with a quick attack and
 * decay. `type: 'tone'` sweeps from `from` to `to`; `type: 'notes'` plays an
 * arpeggio `notes` spaced by `step` seconds.
 */
export const SFX_DEFINITIONS = Object.freeze({
  jump: Object.freeze({
    type: 'tone',
    wave: 'triangle',
    from: 420,
    to: 760,
    duration: 0.09,
    gain: 0.06,
  }),
  land: Object.freeze({
    type: 'tone',
    wave: 'sine',
    from: 170,
    to: 80,
    duration: 0.09,
    gain: 0.10,
  }),
  stack: Object.freeze({
    type: 'notes',
    wave: 'sine',
    notes: Object.freeze([440, 660]),
    step: 0.055,
    duration: 0.08,
    gain: 0.07,
  }),
  fallOff: Object.freeze({
    type: 'tone',
    wave: 'triangle',
    from: 620,
    to: 150,
    duration: 0.28,
    gain: 0.09,
  }),
  win: Object.freeze({
    type: 'notes',
    wave: 'triangle',
    notes: Object.freeze([523.25, 659.25, 783.99, 1046.5]),
    step: 0.09,
    duration: 0.16,
    gain: 0.08,
  }),
});

function defaultAudioContext() {
  const Class = typeof globalThis !== 'undefined' && (globalThis.AudioContext || globalThis.webkitAudioContext);
  if (!Class) return null;
  return new Class();
}

function scheduleTone(ctx, def, t0, from, to) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = def.wave;
  osc.frequency.setValueAtTime(from, t0);
  if (to !== from) osc.frequency.linearRampToValueAtTime(to, t0 + def.duration);
  const peak = Math.max(0.0002, def.gain);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.01, def.duration / 4));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + def.duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + def.duration);
}

export class SoundBoard {
  /**
   * @param {{ createContext?: () => AudioContext | null }} [options]
   */
  constructor({ createContext = defaultAudioContext } = {}) {
    this.createContext = createContext;
    this.ctx = null;
  }

  /** Lazily create the AudioContext (browsers allow it after a key press). */
  context() {
    if (this.ctx) return this.ctx;
    try {
      this.ctx = this.createContext ? this.createContext() : null;
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  /** Create/resume audio from a user gesture (browser autoplay policy). */
  unlock() {
    const ctx = this.context();
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        ctx.resume();
      } catch {
        // Audio stays off; the game keeps working.
      }
    }
    return Boolean(ctx);
  }

  /**
   * Play a named sound effect. Silently does nothing when audio is unavailable
   * or the browser blocks it (the game keeps working).
   * @returns {boolean} true if sound nodes were scheduled
   */
  play(name) {
    const def = SFX_DEFINITIONS[name];
    if (!def) return false;
    const ctx = this.context();
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') ctx.resume();
      const now = ctx.currentTime || 0;
      if (def.type === 'notes') {
        def.notes.forEach((freq, i) => {
          scheduleTone(ctx, def, now + i * def.step, freq, freq);
        });
      } else {
        scheduleTone(ctx, def, now, def.from, def.to);
      }
      return true;
    } catch {
      return false;
    }
  }
}
