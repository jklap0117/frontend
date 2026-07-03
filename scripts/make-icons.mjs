#!/usr/bin/env node
// Generates the PWA icons (solid navy tile + white checkmark) without any
// image libraries: pixels are rasterized in JS and written as PNG via zlib.
// Usage: node scripts/make-icons.mjs <output-dir>

import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { join } from "node:path";

const outDir = process.argv[2] || "site";

// --- Tiny PNG encoder (8-bit RGB, filter 0) ---
function crc32(buf) {
  let c,
    table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  c = -1;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * 3);
    raw[row] = 0; // filter: none
    rgb.copy(raw, row + 1, y * width * 3, (y + 1) * width * 3);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// --- Rasterize: navy tile, lighter circle, white checkmark ---
const BG = [0x1c, 0x2b, 0x46];
const CIRCLE = [0x2c, 0x41, 0x63];
const CHECK = [0xff, 0xff, 0xff];

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1,
    dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  const cx = x1 + t * dx,
    cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

function renderIcon(size) {
  const rgb = Buffer.alloc(size * size * 3);
  const cx = size / 2,
    cy = size / 2;
  const circleR = size * 0.34;
  // Checkmark segment endpoints, sized to sit inside the circle.
  const p1 = [size * 0.345, size * 0.51];
  const p2 = [size * 0.455, size * 0.625];
  const p3 = [size * 0.665, size * 0.385];
  const stroke = size * 0.045; // half-thickness

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5,
        py = y + 0.5;
      let c = BG;

      const dCircle = Math.hypot(px - cx, py - cy) - circleR;
      let a = clamp01(0.5 - dCircle); // 1px antialias
      c = mix(c, CIRCLE, a);

      const d = Math.min(
        distToSegment(px, py, p1[0], p1[1], p2[0], p2[1]),
        distToSegment(px, py, p2[0], p2[1], p3[0], p3[1])
      );
      a = clamp01(0.5 + (stroke - d));
      c = mix(c, CHECK, a);

      const o = (y * size + x) * 3;
      rgb[o] = c[0];
      rgb[o + 1] = c[1];
      rgb[o + 2] = c[2];
    }
  }
  return encodePng(size, size, rgb);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}
function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

for (const [name, size] of [
  ["icon-192.png", 192],
  ["icon-512.png", 512],
  ["apple-touch-icon.png", 180],
]) {
  writeFileSync(join(outDir, name), renderIcon(size));
  console.log(`Wrote ${join(outDir, name)} (${size}x${size})`);
}
