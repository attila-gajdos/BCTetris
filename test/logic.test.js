import test from 'node:test';
import assert from 'node:assert/strict';

import { makeFloorMapping, isConvexQuad } from '../js/homography.js';
import { FootTracker, padAt } from '../js/feet.js';
import { Game, makeChart, DIFFICULTIES, WINDOW, stepBeat } from '../js/game.js';
import { playFrame, cornerFrame, COLORS } from '../js/frames.js';
import { encodeFrame } from '../js/led.js';
import { detectTempo } from '../js/tempo.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('homography maps the marked corners onto the floor square and back', () => {
  // A floor seen in perspective: far edge narrower than the near edge.
  const corners = [[0.35, 0.4], [0.65, 0.42], [0.9, 0.85], [0.1, 0.8]];
  const m = makeFloorMapping(corners);
  const expected = [[0, 0], [1, 0], [1, 1], [0, 1]];
  corners.forEach(([x, y], i) => {
    const [u, v] = m.imageToFloor(x, y);
    near(u, expected[i][0]);
    near(v, expected[i][1]);
    const [bx, by] = m.floorToImage(...expected[i]);
    near(bx, x);
    near(by, y);
  });
  // Lines stay lines: the midpoint of the far edge maps to the middle of it.
  const [u, v] = m.imageToFloor(0.5, 0.41);
  near(u, 0.5, 0.02);
  near(v, 0, 0.02);
  // Round trip of an interior point.
  const [ix, iy] = m.floorToImage(0.3, 0.7);
  const [ru, rv] = m.imageToFloor(ix, iy);
  near(ru, 0.3);
  near(rv, 0.7);
});

test('homography rejects corner orders that do not form a quadrilateral', () => {
  assert.equal(isConvexQuad([[0, 0], [1, 0], [1, 1], [0, 1]]), true);
  assert.equal(makeFloorMapping([[0, 0], [1, 1], [1, 0], [0, 1]]), null); // crossed
  assert.equal(makeFloorMapping([[0, 0], [0.5, 0], [1, 0], [0, 1]]), null); // three in a line
});

test('padAt maps floor positions to pads, with a margin around the edge', () => {
  assert.equal(padAt(0.1, 0.1), 0);
  assert.equal(padAt(0.5, 0.5), 4);
  assert.equal(padAt(0.9, 0.5), 5);
  assert.equal(padAt(0.5, 1.05), 7);
  assert.equal(padAt(0.5, 1.3), -1);
});

test('foot tracker ignores jitter on a pad border and reports the latest arrival', () => {
  const tracker = new FootTracker();
  tracker.update(0, [0.5, 0.5], 0);
  tracker.update(1, [0.5, 0.5], 0);
  assert.deepEqual([...tracker.occupancy()], [[4, 0]]);

  // Right foot hovers on the border between centre (4) and right (5): stays put.
  for (let t = 10; t < 100; t += 10) tracker.update(1, [0.667 + (t % 20 ? 0.01 : -0.01), 0.5], t);
  assert.equal(tracker.feet[1].pad, 4);

  // A real step to the right pad.
  for (let t = 100; t <= 160; t += 20) tracker.update(1, [0.85, 0.5], t);
  const occ = tracker.occupancy();
  assert.equal(occ.get(4), 0);
  assert.ok(occ.get(5) >= 100 && occ.get(5) <= 140);

  // The foot disappears from view: dropped after a short grace period.
  tracker.update(1, null, 300);
  assert.equal(tracker.feet[1].pad, 5);
  tracker.update(1, null, 600);
  assert.equal(tracker.feet[1].pad, -1);
});

test('charts are deterministic, on the beat, inside the song and never repeat a pad', () => {
  for (const difficulty of Object.keys(DIFFICULTIES)) {
    const opts = { bpm: 120, offset: 0.05, duration: 72, difficulty, seed: 7 };
    const chart = makeChart(opts);
    assert.deepEqual(chart, makeChart(opts));
    assert.ok(chart.length > 20, `${difficulty}: ${chart.length} notes`);
    assert.ok(chart[0].t >= 4);
    assert.ok(chart.at(-1).t <= 72 - 1.5);
    for (let i = 0; i < chart.length; i++) {
      const { t, pad } = chart[i];
      assert.notEqual(pad, 4, 'centre is never a target');
      near((((t - 0.05) / 0.25) % 1 + 1) % 1 < 0.5 ? ((t - 0.05) / 0.25) % 1 : 1 - (((t - 0.05) / 0.25) % 1), 0, 1e-6);
      if (i > 0) {
        assert.ok(t >= chart[i - 1].t);
        if (t - chart[i - 1].t < 0.6) assert.notEqual(pad, chart[i - 1].pad);
      }
    }
    if (difficulty === 'easy') assert.ok(chart.every((n) => [1, 3, 5, 7].includes(n.pad)));
  }
  assert.ok(makeChart({ bpm: 120, duration: 72, difficulty: 'hard' }).length > makeChart({ bpm: 120, duration: 72, difficulty: 'easy' }).length * 1.8);
});

test('very fast and very slow tempos are folded into a steppable beat', () => {
  near(stepBeat(120), 0.5);
  near(stepBeat(200), 0.6);
  near(stepBeat(55), 60 / 110);
});

test('judging: perfect, good, already standing, miss, combo and camera lag', () => {
  const chart = [{ t: 5, pad: 1 }, { t: 6, pad: 3 }, { t: 7, pad: 5 }, { t: 8, pad: 7 }, { t: 9, pad: 1 }];
  const game = new Game(chart);

  // Nothing is judged before its window opens.
  assert.deepEqual(game.update(4.5, new Map([[1, 4.0]])), []);

  // Arrived 50 ms late -> perfect.
  let events = game.update(5.06, new Map([[1, 5.05]]));
  assert.equal(events[0].grade, 'perfect');

  // Arrived 200 ms early -> good, judged right away.
  events = game.update(5.81, new Map([[3, 5.8]]));
  assert.equal(events[0].grade, 'good');
  assert.equal(game.combo, 2);

  // Standing on the pad since long before: accepted on the beat only.
  assert.deepEqual(game.update(6.9, new Map([[5, 6.0]])), []);
  events = game.update(7.0, new Map([[5, 6.0]]));
  assert.equal(events[0].grade, 'good');

  // Never stepped: with 150 ms camera lag the miss waits for late input.
  assert.deepEqual(game.update(8 + WINDOW.good + 0.1, new Map(), 0.15), []);
  events = game.update(8 + WINDOW.good + 0.2, new Map(), 0.15);
  assert.equal(events[0].grade, 'miss');
  assert.equal(game.combo, 0);

  // Wrong pad does not count.
  game.update(9.0, new Map([[7, 9.0]]));
  assert.equal(game.notes[4].state, 'pending');
  game.update(9.5, new Map([[7, 9.0]]));
  assert.equal(game.notes[4].state, 'miss');

  const result = game.results();
  assert.deepEqual([result.perfect, result.good, result.miss, result.maxCombo], [1, 2, 2, 3]);
  assert.equal(result.score, 100 + 60 + 60);
  assert.ok(game.finished);
});

test('play frame announces steps, the next one in the "next" colour, and LEDs get it as RGB565', () => {
  const game = new Game([{ t: 5, pad: 1 }, { t: 5.5, pad: 5 }]);
  const frame = playFrame(game, 4.75, 1);
  near(frame.pads[1].progress, 0.75);
  near(frame.pads[5].progress, 0.25);
  assert.deepEqual(frame.pads[1].color, COLORS.next);
  assert.deepEqual(frame.pads[5].color, COLORS.later);
  assert.ok(frame.pads[1].level > frame.pads[5].level);
  assert.equal(frame.pads[0].level, 0);

  const bytes = encodeFrame({ pads: [{ color: [255, 0, 0], level: 1 }, { color: [0, 255, 0], level: 1 }, { color: [0, 0, 255], level: 0.5 }] });
  assert.deepEqual([...bytes], [0xf8, 0x00, 0x07, 0xe0, 0x00, 0x10]);
  assert.equal(encodeFrame(cornerFrame()).length, 18);
});

test('tempo detection finds BPM and first beat of a click track', () => {
  const sampleRate = 22050;
  const make = (bpm, offset, seconds = 40) => {
    const samples = new Float32Array(sampleRate * seconds);
    const beat = 60 / bpm;
    for (let k = 0; offset + k * beat < seconds - 0.2; k++) {
      // Kick on the beat, quieter hat halfway.
      for (const [time, gain, f] of [[offset + k * beat, 0.9, 80], [offset + (k + 0.5) * beat, 0.25, 3000]]) {
        const start = Math.round(time * sampleRate);
        for (let i = 0; i < 2000 && start + i < samples.length; i++) {
          samples[start + i] += gain * Math.sin((2 * Math.PI * f * i) / sampleRate) * Math.exp(-i / 400);
        }
      }
    }
    return samples;
  };
  for (const [bpm, offset] of [[96, 0.05], [120, 0.3], [128, 0.11], [140.5, 0.2]]) {
    const result = detectTempo(make(bpm, offset), sampleRate);
    assert.ok(result, `no result for ${bpm}`);
    near(result.bpm, bpm, 0.08);
    const beat = 60 / bpm;
    const diff = Math.abs(((result.offset - offset + beat / 2) % beat + beat) % beat - beat / 2);
    assert.ok(diff < 0.025, `${bpm} BPM: offset ${result.offset} vs ${offset}`);
  }
  assert.equal(detectTempo(new Float32Array(sampleRate * 10), sampleRate), null);
});
