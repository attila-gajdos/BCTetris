// Step charts and judging. Pure logic, no browser APIs (see test/).

/** Timing windows in seconds, measured from the beat. */
export const WINDOW = { perfect: 0.13, good: 0.3 };
export const POINTS = { perfect: 100, good: 60 };

/** Seconds of music before the first step, so the player can get ready. */
const LEAD_IN = 4;

const CARDINALS = [1, 3, 5, 7];
const DIAGONALS = [0, 2, 6, 8];
const JUMPS = [[3, 5], [1, 7], [0, 2], [6, 8], [0, 6], [2, 8]];

export const DIFFICULTIES = {
  easy: { label: 'Könnyű', every: 2, rest: 0.08, diagonal: 0, offbeat: 0, jump: 0 },
  medium: { label: 'Közepes', every: 1, rest: 0.2, diagonal: 0.25, offbeat: 0, jump: 0.05 },
  hard: { label: 'Nehéz', every: 1, rest: 0.08, diagonal: 0.4, offbeat: 0.2, jump: 0.12 },
};

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Length of one step-beat: very fast or very slow tempos are halved/doubled. */
export function stepBeat(bpm) {
  let beat = 60 / bpm;
  while (beat < 0.36) beat *= 2;
  while (beat > 0.95) beat /= 2;
  return beat;
}

/**
 * Generate the steps for a song.
 * @returns {{t: number, pad: number}[]} sorted by time
 */
export function makeChart({ bpm, offset = 0, duration, difficulty = 'easy', seed = 1 }) {
  const cfg = DIFFICULTIES[difficulty] ?? DIFFICULTIES.easy;
  const beat = stepBeat(bpm);
  const rng = mulberry32(seed);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const pickPad = (avoid) => {
    const pool = (rng() < cfg.diagonal ? DIAGONALS : CARDINALS).filter((p) => !avoid.includes(p));
    return pick(pool);
  };

  // Start on a bar line (multiple of 4 beats) after the lead-in.
  let first = Math.max(0, Math.ceil((LEAD_IN - offset) / beat));
  first = Math.ceil(first / 4) * 4;
  const end = duration - 1.5;

  const notes = [];
  let last = [];
  for (let b = first; offset + b * beat <= end; b += cfg.every) {
    const t = offset + b * beat;
    if (notes.length > 0 && rng() < cfg.rest) {
      last = [];
      continue;
    }
    if (rng() < cfg.jump) {
      const options = JUMPS.filter((pair) => !pair.some((p) => last.includes(p)));
      const pair = pick(options.length ? options : JUMPS);
      notes.push({ t, pad: pair[0] }, { t, pad: pair[1] });
      last = pair;
      continue;
    }
    const pad = pickPad(last);
    notes.push({ t, pad });
    last = [pad];
    if (rng() < cfg.offbeat && t + beat / 2 <= end) {
      const extra = pickPad(last);
      notes.push({ t: t + beat / 2, pad: extra });
      last = [pad, extra];
    }
  }
  return notes;
}

export class Game {
  /** @param {{t: number, pad: number}[]} chart */
  constructor(chart) {
    this.notes = chart.map((n, id) => ({ ...n, id, state: 'pending', grade: null }));
    this.head = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.counts = { perfect: 0, good: 0, miss: 0 };
    /** Recent judgements, newest last: {pad, grade, at} */
    this.events = [];
  }

  get total() {
    return this.notes.length;
  }

  get finished() {
    return this.head >= this.notes.length;
  }

  get lastNoteTime() {
    return this.notes.length ? this.notes[this.notes.length - 1].t : 0;
  }

  /**
   * @param {number} now song time in seconds
   * @param {Map<number, number>} occupancy pad -> song time a foot arrived on it
   * @param {number} lag seconds the input may be delayed (camera latency):
   *        a step is only declared missed once late input can no longer arrive
   * @returns judgements made during this update
   */
  update(now, occupancy, lag = 0) {
    const out = [];
    for (let i = this.head; i < this.notes.length; i++) {
      const note = this.notes[i];
      if (note.t - WINDOW.good > now) break;
      if (note.state !== 'pending') continue;

      const arrived = occupancy.get(note.pad);
      if (arrived !== undefined) {
        const delta = arrived - note.t;
        if (Math.abs(delta) <= WINDOW.good) {
          this.#judge(note, Math.abs(delta) <= WINDOW.perfect ? 'perfect' : 'good', now, out);
          continue;
        }
        // Already standing on the pad from before: accept on the beat, without the bonus.
        if (delta < 0 && now >= note.t) {
          this.#judge(note, 'good', now, out);
          continue;
        }
      }
      if (now - lag > note.t + WINDOW.good) this.#judge(note, 'miss', now, out);
    }
    while (this.head < this.notes.length && this.notes[this.head].state !== 'pending') this.head++;
    if (this.events.length > 24) this.events.splice(0, this.events.length - 24);
    return out;
  }

  #judge(note, grade, now, out) {
    note.state = grade === 'miss' ? 'miss' : 'hit';
    note.grade = grade;
    this.counts[grade]++;
    if (grade === 'miss') {
      this.combo = 0;
    } else {
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.score += Math.round(POINTS[grade] * comboMultiplier(this.combo));
    }
    const event = { pad: note.pad, grade, at: now };
    this.events.push(event);
    out.push(event);
  }

  results() {
    const { perfect, good, miss } = this.counts;
    const total = this.total || 1;
    const accuracy = (perfect + 0.6 * good) / total;
    const stars = accuracy >= 0.95 ? 5 : accuracy >= 0.85 ? 4 : accuracy >= 0.7 ? 3 : accuracy >= 0.5 ? 2 : accuracy >= 0.25 ? 1 : 0;
    return { score: this.score, perfect, good, miss, total: this.total, maxCombo: this.maxCombo, accuracy, stars };
  }
}

export function comboMultiplier(combo) {
  return 1 + Math.min(3, Math.floor(combo / 10) * 0.5);
}
