// Sends floor frames to the LED controller (firmware/) over Bluetooth LE.
//
// Protocol: one write of 18 bytes = 9 pads x RGB565 (big endian), pad 0 first.
// It fits the smallest BLE packet, so it works without MTU negotiation.

import { padRgb } from './frames.js';

export const LED_SERVICE = '8f5a0001-3c1e-4b7a-9d2f-6a1b0c5e7d10';
export const LED_FRAME_CHARACTERISTIC = '8f5a0002-3c1e-4b7a-9d2f-6a1b0c5e7d10';
export const LED_NAME_PREFIX = 'Lepesfeny';

const MIN_INTERVAL_MS = 30;
const KEEPALIVE_MS = 800;

export function encodeFrame(frame) {
  const bytes = new Uint8Array(frame.pads.length * 2);
  frame.pads.forEach((pad, i) => {
    const [r, g, b] = padRgb(pad);
    const v = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
    bytes[i * 2] = v >> 8;
    bytes[i * 2 + 1] = v & 0xff;
  });
  return bytes;
}

export class LedLink {
  constructor() {
    this.device = null;
    this.characteristic = null;
    this.busy = false;
    this.lastSent = 0;
    this.lastKey = '';
    this.onchange = () => {};
  }

  get supported() {
    return typeof navigator !== 'undefined' && !!navigator.bluetooth;
  }

  get connected() {
    return !!this.characteristic;
  }

  get name() {
    return this.device?.name || 'LED';
  }

  /** Must be called from a user gesture. */
  async connect() {
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [LED_SERVICE] }, { namePrefix: LED_NAME_PREFIX }],
      optionalServices: [LED_SERVICE],
    });
    device.addEventListener('gattserverdisconnected', () => {
      this.characteristic = null;
      this.onchange();
    });
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(LED_SERVICE);
    this.characteristic = await service.getCharacteristic(LED_FRAME_CHARACTERISTIC);
    this.device = device;
    this.lastKey = '';
    this.onchange();
  }

  disconnect() {
    this.device?.gatt?.disconnect();
  }

  /** Call every animation frame; unchanged frames and overlapping writes are skipped. */
  send(frame) {
    if (!this.characteristic || this.busy) return;
    const now = performance.now();
    if (now - this.lastSent < MIN_INTERVAL_MS) return;
    const bytes = encodeFrame(frame);
    const key = bytes.join(',');
    if (key === this.lastKey && now - this.lastSent < KEEPALIVE_MS) return;
    this.busy = true;
    this.lastSent = now;
    this.lastKey = key;
    this.characteristic
      .writeValueWithoutResponse(bytes)
      .catch(() => {
        this.lastKey = '';
      })
      .finally(() => {
        this.busy = false;
      });
  }
}
