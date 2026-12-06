// Draws a floor frame (see frames.js) on a canvas: used for the phone screen,
// a mirrored projector and the separate projector window (display.html).

import { GRID, PADS, CENTER } from './feet.js';
import { COLORS } from './frames.js';

export function gridLayout(w, h) {
  const size = Math.min(w, h) * 0.97;
  return { x: (w - size) / 2, y: (h - size) / 2, size, cell: size / GRID };
}

/** Pad under a screen point, or -1. */
export function padFromPoint(w, h, px, py) {
  const { x, y, size, cell } = gridLayout(w, h);
  if (px < x || py < y || px >= x + size || py >= y + size) return -1;
  return Math.floor((py - y) / cell) * GRID + Math.floor((px - x) / cell);
}

const rgba = ([r, g, b], a = 1) => `rgba(${r}, ${g}, ${b}, ${a})`;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function centredText(ctx, cx, cy, rotation, draw) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  draw();
  ctx.restore();
}

function fitFont(ctx, text, weight, size, maxWidth) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  const width = ctx.measureText(text).width;
  if (width > maxWidth) ctx.font = `${weight} ${(size * maxWidth) / width}px system-ui, sans-serif`;
}

export function drawFloor(ctx, w, h, frame) {
  const { x, y, size, cell } = gridLayout(w, h);
  const rotation = frame.textRotation || 0;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);

  const gap = cell * 0.035;
  const inner = cell - 2 * gap;
  const radius = cell * 0.06;

  for (let i = 0; i < PADS; i++) {
    const pad = frame.pads[i];
    const px = x + (i % GRID) * cell + gap;
    const py = y + Math.floor(i / GRID) * cell + gap;

    if (pad.progress === null) {
      if (pad.level > 0.01) {
        roundRect(ctx, px, py, inner, inner, radius);
        ctx.fillStyle = rgba(pad.color, pad.level);
        ctx.fill();
      }
    } else {
      // Growing square: step when it fills the pad.
      const s = inner * Math.max(0.1, pad.progress);
      roundRect(ctx, px + (inner - s) / 2, py + (inner - s) / 2, s, s, radius * Math.max(0.3, pad.progress));
      ctx.fillStyle = rgba(pad.color, 0.35 + 0.65 * pad.progress);
      ctx.fill();
    }

    roundRect(ctx, px, py, inner, inner, radius);
    if (pad.progress !== null) {
      ctx.lineWidth = cell * 0.035;
      ctx.strokeStyle = rgba(pad.color, 1);
    } else {
      ctx.lineWidth = Math.max(1.5, cell * 0.008);
      ctx.strokeStyle = i === CENTER ? 'rgba(255, 255, 255, 0.1)' : 'rgba(255, 255, 255, 0.22)';
    }
    ctx.stroke();

    if (pad.foot) {
      const m = inner * 0.12;
      roundRect(ctx, px + m, py + m, inner - 2 * m, inner - 2 * m, radius);
      ctx.lineWidth = Math.max(2, cell * 0.012);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.stroke();
    }
  }

  if (frame.corners) {
    ctx.lineWidth = Math.max(3, cell * 0.02);
    ctx.strokeStyle = '#fff';
    ctx.strokeRect(x, y, size, size);
    const marks = [[x, y], [x + size, y], [x + size, y + size], [x, y + size]];
    marks.forEach(([mx, my], i) => {
      const dx = mx === x ? 1 : -1;
      const dy = my === y ? 1 : -1;
      const m = cell * 0.22;
      ctx.fillStyle = '#fff';
      ctx.fillRect(Math.min(mx, mx + dx * m), Math.min(my, my + dy * m), m, m);
      centredText(ctx, mx + dx * cell * 0.5, my + dy * cell * 0.5, rotation, () => {
        ctx.font = `800 ${cell * 0.45}px system-ui, sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.fillText(String(i + 1), 0, 0);
      });
    });
  }

  if (frame.center && (frame.center.text || frame.center.sub)) {
    const { text, sub } = frame.center;
    const color = frame.center.color || COLORS.foot;
    const cx = x + size / 2;
    const cy = y + size / 2;
    centredText(ctx, cx, cy, rotation, () => {
      const big = text.length <= 3;
      if (text) {
        fitFont(ctx, text, 800, big ? cell * 0.5 : cell * 0.2, inner * 0.9);
        ctx.fillStyle = rgba(color);
        ctx.fillText(text, 0, sub ? -cell * 0.1 : 0);
      }
      if (sub) {
        fitFont(ctx, sub, 600, cell * 0.14, inner * 0.9);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.fillText(sub, 0, text ? cell * (big ? 0.3 : 0.14) : 0);
      }
    });
  }
}
