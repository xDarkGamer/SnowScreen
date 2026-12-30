import { nativeImage, type NativeImage } from 'electron';
import { deflateSync } from 'node:zlib';

/**
 * Computes standard IEEE 802.3 CRC32 for PNG chunk integrity.
 */
function crc32(buf: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Buffer {
  const typeBytes = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);

  const crcInput = Buffer.concat([typeBytes, Buffer.from(data)]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);

  return Buffer.concat([lenBuf, typeBytes, Buffer.from(data), crcBuf]);
}

function encodeRgbaToPng(width: number, height: number, rgba: Uint8Array): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type: None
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

/**
 * Draws an anti-aliased line segment onto an RGBA pixel buffer.
 */
function drawSegment(
  rgba: Uint8Array,
  size: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  color: [number, number, number, number],
): void {
  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - thickness - 2));
  const maxX = Math.min(size - 1, Math.ceil(Math.max(x0, x1) + thickness + 2));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - thickness - 2));
  const maxY = Math.min(size - 1, Math.ceil(Math.max(y0, y1) + thickness + 2));

  const dx = x1 - x0;
  const dy = y1 - y0;
  const lenSq = dx * dx + dy * dy;

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      const cx = px + 0.5;
      const cy = py + 0.5;
      const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((cx - x0) * dx + (cy - y0) * dy) / lenSq));
      const projX = x0 + t * dx;
      const projY = y0 + t * dy;
      const dist = Math.hypot(cx - projX, cy - projY);
      const coverage = Math.max(0, Math.min(1, thickness * 0.5 + 0.7 - dist));
      if (coverage <= 0) continue;

      const idx = (py * size + px) * 4;
      const srcA = (color[3] / 255) * coverage;
      const dstA = rgba[idx + 3] / 255;
      const outA = srcA + dstA * (1 - srcA);
      if (outA > 0) {
        rgba[idx] = Math.round((color[0] * srcA + rgba[idx] * dstA * (1 - srcA)) / outA);
        rgba[idx + 1] = Math.round((color[1] * srcA + rgba[idx + 1] * dstA * (1 - srcA)) / outA);
        rgba[idx + 2] = Math.round((color[2] * srcA + rgba[idx + 2] * dstA * (1 - srcA)) / outA);
        rgba[idx + 3] = Math.round(outA * 255);
      }
    }
  }
}

/**
 * Programmatically builds a crisp 32x32 crystalline snowflake icon for the System Tray.
 */
export function createSnowflakeTrayIcon(active = true): NativeImage {
  const size = 32;
  const rgba = new Uint8Array(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;

  // Soft icy backdrop disc for visibility on both dark and light taskbars
  const bgR = 14;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dist = Math.hypot(px + 0.5 - cx, py + 0.5 - cy);
      const alpha = Math.max(0, Math.min(1, bgR + 0.6 - dist));
      if (alpha > 0) {
        const idx = (py * size + px) * 4;
        rgba[idx] = active ? 14 : 51;
        rgba[idx + 1] = active ? 116 : 65;
        rgba[idx + 2] = active ? 184 : 85;
        rgba[idx + 3] = Math.round(alpha * 230);
      }
    }
  }

  const crystal: [number, number, number, number] = active
    ? [240, 249, 255, 255]
    : [186, 230, 253, 220];

  const armLen = 10.5;
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 - Math.PI / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    // Main arm
    drawSegment(rgba, size, cx, cy, cx + cos * armLen, cy + sin * armLen, 1.9, crystal);

    // Two crystalline branches per arm
    const branchBase = 6.2;
    const branchLen = 3.6;
    const bx = cx + cos * branchBase;
    const by = cy + sin * branchBase;
    for (const offset of [-0.62, 0.62]) {
      const ba = angle + offset;
      drawSegment(
        rgba,
        size,
        bx,
        by,
        bx + Math.cos(ba) * branchLen,
        by + Math.sin(ba) * branchLen,
        1.45,
        crystal,
      );
    }
  }

  const png = encodeRgbaToPng(size, size, rgba);
  return nativeImage.createFromBuffer(png).resize({ width: 20, height: 20 });
}
