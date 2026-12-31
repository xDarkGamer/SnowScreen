export interface RectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Computes the axis-aligned bounding box of a Konva rectangle rotated around
 * its top-left origin `(x, y)` by `rotationDeg` degrees.
 */
export function getRotatedRectBounds(
  x: number,
  y: number,
  width: number,
  height: number,
  rotationDeg = 0,
): RectBounds {
  const w = Math.max(0, width);
  const h = Math.max(0, height);
  if (!Number.isFinite(rotationDeg) || Math.abs(rotationDeg % 360) < 0.001) {
    return { x, y, width: w, height: h };
  }

  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const corners: Array<[number, number]> = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const [cx, cy] of corners) {
    const rx = x + cx * cos - cy * sin;
    const ry = y + cx * sin + cy * cos;
    if (rx < minX) minX = rx;
    if (ry < minY) minY = ry;
    if (rx > maxX) maxX = rx;
    if (ry > maxY) maxY = ry;
  }

  return {
    x: minX,
    y: minY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}
