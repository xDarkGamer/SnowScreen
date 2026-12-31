import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBytes, Buffer.from(data)]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBytes, Buffer.from(data), crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function blendPixel(rgba, size, px, py, r, g, b, a) {
  if (px < 0 || py < 0 || px >= size || py >= size || a <= 0) return;
  const idx = (py * size + px) * 4;
  const srcA = Math.min(1, a);
  const dstA = rgba[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  rgba[idx] = Math.round((r * srcA + rgba[idx] * dstA * (1 - srcA)) / outA);
  rgba[idx + 1] = Math.round((g * srcA + rgba[idx + 1] * dstA * (1 - srcA)) / outA);
  rgba[idx + 2] = Math.round((b * srcA + rgba[idx + 2] * dstA * (1 - srcA)) / outA);
  rgba[idx + 3] = Math.round(outA * 255);
}

function drawSegment(rgba, size, x0, y0, x1, y1, thickness, color) {
  const pad = thickness + 2;
  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - pad));
  const maxX = Math.min(size - 1, Math.ceil(Math.max(x0, x1) + pad));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - pad));
  const maxY = Math.min(size - 1, Math.ceil(Math.max(y0, y1) + pad));

  const dx = x1 - x0;
  const dy = y1 - y0;
  const lenSq = dx * dx + dy * dy;

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      const cx = px + 0.5;
      const cy = py + 0.5;
      const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((cx - x0) * dx + (cy - y0) * dy) / lenSq));
      const dist = Math.hypot(cx - (x0 + t * dx), cy - (y0 + t * dy));
      const cov = Math.max(0, Math.min(1, thickness * 0.5 + 0.7 - dist));
      if (cov > 0) {
        blendPixel(rgba, size, px, py, color[0], color[1], color[2], (color[3] / 255) * cov);
      }
    }
  }
}

function signedRoundedBox(px, py, halfW, halfH, radius) {
  const qx = Math.abs(px) - halfW + radius;
  const qy = Math.abs(py) - halfH + radius;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

function renderSnowflakePng(size) {
  const rgba = new Uint8Array(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const half = size * 0.44;
  const radius = size * 0.22;

  // Frosty ice-blue rounded-square gradient background + luminous rim
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = px + 0.5 - cx;
      const dy = py + 0.5 - cy;
      const d = signedRoundedBox(dx, dy, half, half, radius);
      const cov = Math.max(0, Math.min(1, 0.7 - d));
      if (cov <= 0) continue;

      const t = Math.max(0, Math.min(1, (px + py) / (size * 2)));
      // Deep frost azure (#0369a1) -> bright ice cyan (#38bdf8)
      let r = Math.round(7 + (56 - 7) * t);
      let g = Math.round(89 + (189 - 89) * t);
      let b = Math.round(158 + (248 - 158) * t);

      // Subtle icy highlight border near edge
      if (d > -size * 0.032) {
        r = Math.min(255, r + 65);
        g = Math.min(255, g + 55);
        b = Math.min(255, b + 30);
      }
      blendPixel(rgba, size, px, py, r, g, b, cov);
    }
  }

  // Crisp white crystalline 6-arm snowflake
  const armLen = size * 0.31;
  const mainThick = Math.max(1.5, size * 0.052);
  const branchThick = Math.max(1.1, size * 0.036);
  const white = [248, 252, 255, 255];

  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 - Math.PI / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    drawSegment(rgba, size, cx, cy, cx + cos * armLen, cy + sin * armLen, mainThick, white);

    // Outer & inner branches
    for (const [baseFrac, lenFrac] of [
      [0.44, 0.12],
      [0.7, 0.11],
    ]) {
      const bx = cx + cos * (armLen * baseFrac);
      const by = cy + sin * (armLen * baseFrac);
      const blen = size * lenFrac;
      for (const offset of [-0.62, 0.62]) {
        const ba = angle + offset;
        drawSegment(
          rgba,
          size,
          bx,
          by,
          bx + Math.cos(ba) * blen,
          by + Math.sin(ba) * blen,
          branchThick,
          white,
        );
      }
    }
  }

  // Center jewel dot
  const dotR = size * 0.055;
  for (let py = Math.floor(cy - dotR - 2); py <= Math.ceil(cy + dotR + 2); py++) {
    for (let px = Math.floor(cx - dotR - 2); px <= Math.ceil(cx + dotR + 2); px++) {
      const dist = Math.hypot(px + 0.5 - cx, py + 0.5 - cy);
      const cov = Math.max(0, Math.min(1, dotR + 0.6 - dist));
      if (cov > 0) blendPixel(rgba, size, px, py, 255, 255, 255, cov);
    }
  }

  return encodePng(size, size, rgba);
}

/**
 * Wraps multiple PNG images into a standard Windows ICO container (Vista+ PNG-in-ICO format).
 */
function buildIcoFromPngs(entries) {
  const count = entries.length;
  const headerSize = 6 + count * 16;
  const header = Buffer.alloc(headerSize);

  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: ICO
  header.writeUInt16LE(count, 4);

  let offset = headerSize;
  for (let i = 0; i < count; i++) {
    const { size, png } = entries[i];
    const base = 6 + i * 16;
    header[base] = size >= 256 ? 0 : size;
    header[base + 1] = size >= 256 ? 0 : size;
    header[base + 2] = 0;
    header[base + 3] = 0;
    header.writeUInt16LE(1, base + 4); // planes
    header.writeUInt16LE(32, base + 6); // bpp
    header.writeUInt32LE(png.length, base + 8);
    header.writeUInt32LE(offset, base + 12);
    offset += png.length;
  }

  return Buffer.concat([header, ...entries.map((e) => e.png)]);
}

const buildDir = resolve(process.cwd(), 'build');
const tauriIconsDir = resolve(process.cwd(), 'src-tauri/icons');
mkdirSync(buildDir, { recursive: true });
mkdirSync(tauriIconsDir, { recursive: true });

const sizes = [16, 32, 48, 64, 128, 256];
const rendered = sizes.map((size) => ({ size, png: renderSnowflakePng(size) }));

const png32 = rendered.find((e) => e.size === 32).png;
const png128 = rendered.find((e) => e.size === 128).png;
const png256 = rendered.find((e) => e.size === 256).png;
const icoBuffer = buildIcoFromPngs(rendered);

writeFileSync(resolve(buildDir, 'icon.png'), png256);
writeFileSync(resolve(buildDir, 'icon.ico'), icoBuffer);

writeFileSync(resolve(tauriIconsDir, '32x32.png'), png32);
writeFileSync(resolve(tauriIconsDir, '128x128.png'), png128);
writeFileSync(resolve(tauriIconsDir, '128x128@2x.png'), png256);
writeFileSync(resolve(tauriIconsDir, 'icon.png'), png256);
writeFileSync(resolve(tauriIconsDir, 'icon.ico'), icoBuffer);

console.log('[SnowScreen] Generated build/ and src-tauri/icons/ PNG & ICO assets');
