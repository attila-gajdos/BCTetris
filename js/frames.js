// A "floor frame" describes what the nine pads should show right now. The same
// frame is drawn on screen / projector (floor.js) and sent to the LEDs (led.js).
//
//   { pads: [{ color: [r, g, b], level: 0..1, progress: null | 0..1 }, x9],
//     center: { text, sub } | null, corners: boolean }
//
// `level` is the brightness (this is all the LEDs get); `progress` is the
// approach indicator on screen: the inner square grows until it fills the pad
// exactly on the beat.

import { PADS } from './feet.js';

export const COLORS = {
  next: [255, 60, 170],
  later: [40, 150, 255],
  perfect: [110, 255, 140],
  good: [255, 215, 60],
  miss: [255, 45, 45],
  foot: [255, 255, 255],
  corner: [[255, 50, 50], [60, 230, 90], [70, 120, 255], [255, 215, 40]],
};

/** Pads touching floor corners 1..4 (see homography.UNIT_SQUARE). */
export const CORNER_PADS = [0, 2, 8, 6];

const FLASH_SECONDS = 0.28;
const GRADE_TEXT = { perfect: 'Tökéletes!', good: 'Jó!', miss: 'Mellé' };

function emptyPads() {
  return Array.from({ length: PADS }, () => ({ color: [0, 0, 0], level: 0, progress: null }));
}

export function blankFrame(center = null) {
  return { pads: emptyPads(), center, corners: false };
}

/** Calibration pattern: numbered, coloured corners. */
export function cornerFrame(center = null) {
  const frame = blankFrame(center);
  frame.corners = true;
  CORNER_PADS.forEach((pad, i) => {
    frame.pads[pad] = { color: COLORS.corner[i], level: 0.6, progress: null };
  });
  return frame;
}

/** Lights the pads that currently have a foot on them (tracking test). */
export function occupancyFrame(occupancy, center = null) {
  const frame = blankFrame(center);
  for (const pad of occupancy.keys()) {
    frame.pads[pad] = { color: COLORS.foot, level: 0.85, progress: null };
  }
  return frame;
}

/** Slow colour chase around the edge while nothing else is going on. */
export function idleFrame(seconds) {
  const frame = blankFrame();
  const ring = [0, 1, 2, 5, 8, 7, 6, 3];
  const pos = (seconds * 2) % ring.length;
  ring.forEach((pad, i) => {
    const dist = Math.min((pos - i + ring.length) % ring.length, 3) / 3;
    frame.pads[pad] = { color: i % 2 ? COLORS.next : COLORS.later, level: 0.35 * (1 - dist), progress: null };
  });
  return frame;
}

/**
 * @param {import('./game.js').Game} game
 * @param {number} t song time in seconds
 * @param {number} approach seconds a step is announced before its beat
 */
export function playFrame(game, t, approach) {
  const frame = blankFrame();

  let nextTime = null;
  for (let i = game.head; i < game.notes.length; i++) {
    const note = game.notes[i];
    if (note.t - approach > t) break;
    if (note.state !== 'pending') continue;
    if (nextTime === null) nextTime = note.t;
    const progress = Math.min(1, Math.max(0, (t - (note.t - approach)) / approach));
    const pad = frame.pads[note.pad];
    if (pad.progress !== null && pad.progress >= progress) continue;
    frame.pads[note.pad] = {
      color: note.t <= nextTime + 1e-6 ? COLORS.next : COLORS.later,
      level: 0.06 + 0.94 * progress * progress,
      progress,
    };
  }

  let lastEvent = null;
  for (const event of game.events) {
    const age = t - event.at;
    if (age < 0 || age > 0.7) continue;
    lastEvent = event;
    if (age <= FLASH_SECONDS) {
      frame.pads[event.pad] = { color: COLORS[event.grade], level: 1 - age / FLASH_SECONDS, progress: null };
    }
  }

  const combo = game.combo >= 3 ? `${game.combo}×` : '';
  frame.center = lastEvent
    ? { text: GRADE_TEXT[lastEvent.grade], sub: combo, color: COLORS[lastEvent.grade] }
    : { text: combo, sub: '', color: [255, 255, 255] };
  return frame;
}

export function approachSeconds(beat) {
  return Math.min(1.7, Math.max(0.9, beat * 2));
}

/** Brightness-scaled RGB for one pad, 0..255 each. */
export function padRgb(pad) {
  return pad.color.map((c) => Math.round(c * Math.min(1, Math.max(0, pad.level))));
}
