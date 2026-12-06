// Built-in synthesised songs (rendered once with OfflineAudioContext) and
// playback with a sample-accurate song clock.

import { mulberry32 } from './game.js';

/** Time of beat 0 inside the built-in songs. */
export const TRACK_OFFSET = 0.05;

// Chords: [semitones from the key note, 'm' minor | 'M' major], one per bar.
export const TRACKS = [
  {
    id: 'warmup', name: 'Bemelegítő', bpm: 96, bars: 28, key: 57, seed: 11, style: 'groove',
    chords: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M']],
  },
  {
    id: 'disco', name: 'Diszkóláz', bpm: 120, bars: 36, key: 62, seed: 23, style: 'disco',
    chords: [[0, 'm'], [5, 'M'], [-2, 'M'], [-5, 'm']],
  },
  {
    id: 'turbo', name: 'Turbó', bpm: 140, bars: 44, key: 52, seed: 37, style: 'drive',
    chords: [[0, 'm'], [-2, 'M'], [-4, 'M'], [-2, 'M']],
  },
];

export function trackDuration(track) {
  return TRACK_OFFSET + (track.bars * 4 * 60) / track.bpm + 1.5;
}

const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);

function envGain(ctx, out, t, peak, decay, attack = 0.003) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
}

function kick(ctx, out, t, vol = 1) {
  const osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(160, t);
  osc.frequency.exponentialRampToValueAtTime(45, t + 0.11);
  osc.connect(envGain(ctx, out, t, vol, 0.26, 0.002));
  osc.start(t);
  osc.stop(t + 0.32);
}

function noiseHit(ctx, out, noise, t, { vol, decay, type, cutoff, q = 0.8 }) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = cutoff;
  filter.Q.value = q;
  src.connect(filter);
  filter.connect(envGain(ctx, out, t, vol, decay, 0.001));
  src.start(t, Math.random() * 0.5);
  src.stop(t + decay + 0.05);
}

function snare(ctx, out, noise, t, vol = 0.5) {
  noiseHit(ctx, out, noise, t, { vol, decay: 0.16, type: 'bandpass', cutoff: 1900 });
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(210, t);
  osc.frequency.exponentialRampToValueAtTime(150, t + 0.08);
  osc.connect(envGain(ctx, out, t, vol * 0.6, 0.1));
  osc.start(t);
  osc.stop(t + 0.15);
}

function hat(ctx, out, noise, t, vol = 0.15, open = false) {
  noiseHit(ctx, out, noise, t, { vol, decay: open ? 0.18 : 0.04, type: 'highpass', cutoff: 7500 });
}

function tone(ctx, out, t, midi, dur, { type = 'sawtooth', vol = 0.2, cutoff = 2000, attack = 0.005 } = {}) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq(midi);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  osc.connect(filter);
  filter.connect(envGain(ctx, out, t, vol, dur, attack));
  osc.start(t);
  osc.stop(t + dur + attack + 0.05);
}

function compose(ctx, track) {
  const beat = 60 / track.bpm;
  const rng = mulberry32(track.seed);
  const master = ctx.createGain();
  master.gain.value = 0.7;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp);
  comp.connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = rng() * 2 - 1;

  const arpPatterns = [[0, 1, 2, 1, 3, 2, 1, 2], [0, 2, 1, 3, 2, 1, 3, 1], [3, 2, 1, 0, 1, 2, 3, 2]];

  for (let bar = 0; bar < track.bars; bar++) {
    const t0 = TRACK_OFFSET + bar * 4 * beat;
    const [shift, quality] = track.chords[bar % track.chords.length];
    const root = track.key + shift;
    const triad = [root, root + (quality === 'm' ? 3 : 4), root + 7, root + 12];
    const intro = bar < 2;
    const outro = bar >= track.bars - 1;
    const section = Math.floor(bar / 8);
    const breakdown = !intro && bar % 8 === 7; // drum fill bar
    const full = !intro && !outro;

    // Drums
    for (let b = 0; b < 4; b++) {
      const t = t0 + b * beat;
      if (track.style === 'groove') {
        if (b === 0 || b === 2) kick(ctx, master, t);
        if (b === 2 && full) kick(ctx, master, t + beat * 0.5, 0.7);
      } else {
        kick(ctx, master, t);
      }
      if (!intro && (b === 1 || b === 3)) snare(ctx, master, noise, t);
      hat(ctx, master, noise, t, 0.1);
      hat(ctx, master, noise, t + beat / 2, track.style === 'disco' ? 0.2 : 0.13, track.style === 'disco');
      if (track.style === 'drive' && full) {
        hat(ctx, master, noise, t + beat / 4, 0.06);
        hat(ctx, master, noise, t + (beat * 3) / 4, 0.06);
      }
      if (breakdown && b === 3) {
        for (let s = 0; s < 4; s++) snare(ctx, master, noise, t + (s * beat) / 4, 0.25 + s * 0.08);
      }
    }
    if (outro) {
      tone(ctx, master, t0, root - 24, beat * 4, { vol: 0.3, cutoff: 500 });
      triad.forEach((n) => tone(ctx, master, t0, n, beat * 4, { type: 'triangle', vol: 0.12 }));
      continue;
    }
    if (intro) continue;

    // Bass: eighth notes, disco bounces the octave.
    for (let e = 0; e < 8; e++) {
      const t = t0 + (e * beat) / 2;
      if (track.style === 'groove' && [1, 4, 6].includes(e)) continue;
      const octave = track.style === 'disco' && e % 2 === 1 ? 12 : 0;
      tone(ctx, master, t, root - 24 + octave, beat * 0.42, { vol: 0.34, cutoff: 650 });
    }

    // Soft chord pad
    triad.slice(0, 3).forEach((n) => tone(ctx, master, t0, n, beat * 3.8, { type: 'triangle', vol: 0.07, attack: 0.05 }));

    // Arpeggio lead; rests in the first section so the song builds up.
    if (section >= 1 || bar >= 4) {
      const pattern = arpPatterns[(section + (bar % 2)) % arpPatterns.length];
      const lift = section % 2 === 1 ? 12 : 0;
      pattern.forEach((step, e) => {
        if (breakdown && e >= 6) return;
        tone(ctx, master, t0 + (e * beat) / 2, triad[step] + 12 + lift, beat * 0.4, {
          type: 'square', vol: 0.07, cutoff: 2600,
        });
      });
    }
  }
}

export class Music {
  constructor() {
    this.ctx = null;
    this.source = null;
    this.startedAt = 0;
    this.duration = 0;
    this.playing = false;
    this.paused = false;
    this.cache = new Map();
  }

  /** Must first be called from a user gesture (tap/click). */
  context() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx({ latencyHint: 'interactive' });
    }
    if (this.ctx.state === 'suspended' && !this.paused) this.ctx.resume();
    return this.ctx;
  }

  async renderTrack(track) {
    if (this.cache.has(track.id)) return this.cache.get(track.id);
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const sampleRate = 44100;
    const ctx = new Offline(1, Math.ceil(trackDuration(track) * sampleRate), sampleRate);
    compose(ctx, track);
    const buffer = await ctx.startRendering();
    this.cache.set(track.id, buffer);
    return buffer;
  }

  async decodeFile(file) {
    const bytes = await file.arrayBuffer();
    const ctx = this.context();
    // Callback form as well, for older Safari.
    return new Promise((resolve, reject) => {
      const p = ctx.decodeAudioData(bytes, resolve, reject);
      if (p && p.then) p.then(resolve, reject);
    });
  }

  play(buffer, delay = 0.2) {
    this.stop();
    const ctx = this.context();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    this.startedAt = ctx.currentTime + delay;
    source.start(this.startedAt);
    this.source = source;
    this.duration = buffer.duration;
    this.playing = true;
    this.paused = false;
  }

  /** Song position of what the player is hearing right now, in seconds. */
  time() {
    if (!this.ctx) return 0;
    const latency = this.ctx.outputLatency || this.ctx.baseLatency || 0;
    return this.ctx.currentTime - this.startedAt - latency;
  }

  async pause() {
    this.paused = true;
    await this.ctx?.suspend();
  }

  async resume() {
    this.paused = false;
    await this.ctx?.resume();
  }

  stop() {
    if (this.source) {
      try {
        this.source.stop();
      } catch {
        // already stopped
      }
      this.source.disconnect();
      this.source = null;
    }
    this.playing = false;
    if (this.paused) {
      this.paused = false;
      this.ctx?.resume();
    }
  }
}
