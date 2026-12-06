// Turns noisy foot positions on the floor into "which pad is each foot on".

export const GRID = 3;
export const PADS = GRID * GRID;
export const CENTER = 4;

/** Feet slightly outside the marked square still count for the edge pads. */
const OUTER_MARGIN = 0.1;
/** A foot keeps its pad until it is this far (in floor units) past the border. */
const HYSTERESIS = 0.045;
/** A foot that has not been seen for this long is considered gone. */
const LOST_AFTER_MS = 350;

export function padAt(u, v) {
  if (u < -OUTER_MARGIN || u > 1 + OUTER_MARGIN || v < -OUTER_MARGIN || v > 1 + OUTER_MARGIN) return -1;
  const col = Math.min(GRID - 1, Math.max(0, Math.floor(u * GRID)));
  const row = Math.min(GRID - 1, Math.max(0, Math.floor(v * GRID)));
  return row * GRID + col;
}

function insideWithSlack(pad, u, v, slack) {
  const col = pad % GRID;
  const row = Math.floor(pad / GRID);
  const lo = (i) => (i === 0 ? -OUTER_MARGIN : i / GRID) - slack;
  const hi = (i) => (i === GRID - 1 ? 1 + OUTER_MARGIN : (i + 1) / GRID) + slack;
  return u >= lo(col) && u <= hi(col) && v >= lo(row) && v <= hi(row);
}

export class FootTracker {
  constructor() {
    this.feet = [newFoot(), newFoot()];
  }

  /**
   * @param {number} index 0 = left foot, 1 = right foot
   * @param {[number, number] | null} pos floor position, or null when not visible
   * @param {number} timeMs timestamp of the camera frame
   */
  update(index, pos, timeMs) {
    const foot = this.feet[index];
    if (!pos) {
      if (foot.pad !== -1 && timeMs - foot.seenAt > LOST_AFTER_MS) {
        foot.pad = -1;
        foot.pos = null;
      }
      return;
    }
    foot.seenAt = timeMs;
    // Light smoothing: enough to calm jitter without adding noticeable lag.
    foot.pos = foot.pos
      ? [foot.pos[0] + (pos[0] - foot.pos[0]) * 0.65, foot.pos[1] + (pos[1] - foot.pos[1]) * 0.65]
      : pos;
    const [u, v] = foot.pos;
    if (foot.pad !== -1 && insideWithSlack(foot.pad, u, v, HYSTERESIS)) return;
    const pad = padAt(u, v);
    if (pad !== foot.pad) {
      foot.pad = pad;
      foot.since = timeMs;
    }
  }

  reset() {
    this.feet = [newFoot(), newFoot()];
  }

  /** Map of pad -> time (ms) the most recent foot arrived on it. */
  occupancy() {
    const map = new Map();
    for (const foot of this.feet) {
      if (foot.pad === -1) continue;
      const prev = map.get(foot.pad);
      if (prev === undefined || foot.since > prev) map.set(foot.pad, foot.since);
    }
    return map;
  }
}

function newFoot() {
  return { pad: -1, since: 0, seenAt: 0, pos: null };
}
