// Tempo (BPM) and first-beat estimation for the player's own music files.
// Pure maths on raw samples so it can be tested outside the browser.

const MAX_SECONDS = 180;

/**
 * Onset strength: how much the (log) loudness rises from one ~10 ms frame to
 * the next, lightly smoothed. Returns the envelope and its frame rate.
 */
export function onsetEnvelope(samples, sampleRate) {
  const hop = Math.round(sampleRate / 100);
  const fps = sampleRate / hop;
  const frames = Math.min(Math.floor(samples.length / hop), Math.floor(MAX_SECONDS * fps));
  const raw = new Float32Array(frames);
  let prev = 0;
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    const start = i * hop;
    for (let j = 0; j < hop; j++) {
      const s = samples[start + j];
      sum += s * s;
    }
    const level = Math.log1p((1000 * sum) / hop);
    raw[i] = i > 0 ? Math.max(0, level - prev) : 0;
    prev = level;
  }
  // Triangular smoothing (+-2 frames) so slightly-off tempo candidates still overlap.
  const env = new Float32Array(frames);
  for (let i = 2; i < frames - 2; i++) {
    env[i] = (raw[i - 2] + 2 * raw[i - 1] + 3 * raw[i] + 2 * raw[i + 1] + raw[i + 2]) / 9;
  }
  return { env, fps };
}

function sample(env, pos) {
  const i = Math.floor(pos);
  if (i < 0 || i + 1 >= env.length) return 0;
  const f = pos - i;
  return env[i] * (1 - f) + env[i + 1] * f;
}

/** Mean onset strength on the beats of a period, at its best phase. */
function combScore(env, period, phaseStep = 1) {
  const beats = Math.floor(env.length / period) - 1;
  if (beats < 4) return { score: -Infinity, phase: 0 };
  let best = -Infinity;
  let bestPhase = 0;
  for (let phase = 0; phase < period; phase += phaseStep) {
    let on = 0;
    for (let k = 0; k < beats; k++) on += sample(env, phase + k * period);
    if (on > best) {
      best = on;
      bestPhase = phase;
    }
  }
  return { score: best / beats, phase: bestPhase };
}

/**
 * @param {Float32Array} samples mono audio
 * @returns {{bpm: number, offset: number} | null} offset = time of the first beat in seconds
 */
export function detectTempo(samples, sampleRate) {
  const { env, fps } = onsetEnvelope(samples, sampleRate);
  const n = env.length;
  if (n < 5 * fps) return null;

  // 1. Rough tempo from the autocorrelation of the onset envelope.
  const minLag = Math.floor((60 * fps) / 185);
  const maxLag = Math.ceil((60 * fps) / 70);
  const acf = (lag) => {
    let sum = 0;
    for (let i = 0; i + lag < n; i++) sum += env[i] * env[i + lag];
    return sum / (n - lag);
  };
  const prior = (bpm) => Math.exp(-0.5 * (Math.log2(bpm / 118) / 0.6) ** 2);
  let roughLag = 0;
  let roughScore = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    // Mild preference for dance tempos to settle half/double-time ambiguity.
    const score = (acf(lag) + 0.5 * acf(2 * lag)) * prior((60 * fps) / lag);
    if (score > roughScore) {
      roughScore = score;
      roughLag = lag;
    }
  }
  if (!(roughScore > 0)) return null;
  let rough = (60 * fps) / roughLag;
  // A "beat" that divides into three pulses rather than two is usually one and
  // a half real beats (kick - hat - kick): step down or up to the real beat.
  const thirds = acf(Math.round(roughLag / 3));
  if (thirds > 1.5 * acf(Math.round(roughLag / 2)) && thirds > 0.3 * acf(roughLag)) {
    const options = [rough * 1.5, rough * 0.75].filter((bpm) => bpm >= 70 && bpm <= 185);
    if (options.length) rough = options.reduce((x, y) => (prior(y) > prior(x) ? y : x));
  }

  // 2. Refine with a beat comb over the whole song: a long song needs the
  //    tempo to a few thousandths of a BPM or the steps drift off the beat.
  const evaluate = (bpm, phaseStep) => ({ bpm, period: (60 * fps) / bpm, ...combScore(env, (60 * fps) / bpm, phaseStep) });
  let best = evaluate(rough, 1);
  const search = (from, to, step, phaseStep) => {
    for (let bpm = from; bpm <= to; bpm += step) {
      const cand = evaluate(bpm, phaseStep);
      if (cand.score > best.score) best = cand;
    }
  };
  search(rough * 0.96, rough * 1.04, 0.02, 2);
  search(best.bpm - 0.03, best.bpm + 0.03, 0.002, 1);
  const rounded = evaluate(Math.round(best.bpm), 1);
  if (Math.abs(best.bpm - rounded.bpm) < 0.12 && rounded.score >= best.score * 0.97) best = rounded;
  if (!(best.score > 0)) return null;

  // 3. Sub-frame phase of the beat.
  let phase = best.phase;
  let top = -Infinity;
  const beats = Math.floor(n / best.period) - 1;
  for (let p = best.phase - 1; p <= best.phase + 1; p += 0.1) {
    let on = 0;
    for (let k = 0; k < beats; k++) on += sample(env, p + k * best.period);
    if (on > top) {
      top = on;
      phase = p;
    }
  }
  const beatSeconds = 60 / best.bpm;
  const offset = (((phase / fps) % beatSeconds) + beatSeconds) % beatSeconds;
  return { bpm: Math.round(best.bpm * 100) / 100, offset };
}

export function toMono(audioBuffer) {
  const mono = new Float32Array(audioBuffer.length);
  for (let c = 0; c < audioBuffer.numberOfChannels; c++) {
    const data = audioBuffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) mono[i] += data[i] / audioBuffer.numberOfChannels;
  }
  return mono;
}
