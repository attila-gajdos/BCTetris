// Planar homography helpers: map camera-image points onto the floor grid.

/**
 * Homography H (row-major 3x3, h22 = 1) with dst ~ H * src for four point pairs.
 * Returns null when the points are degenerate (e.g. three on one line).
 */
export function computeHomography(src, dst) {
  const A = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  // Gauss-Jordan elimination with partial pivoting on the 8x9 augmented matrix.
  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let row = col + 1; row < 8; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) pivot = row;
    }
    if (Math.abs(A[pivot][col]) < 1e-10) return null;
    [A[col], A[pivot]] = [A[pivot], A[col]];
    for (let row = 0; row < 8; row++) {
      if (row === col) continue;
      const f = A[row][col] / A[col][col];
      if (f === 0) continue;
      for (let k = col; k < 9; k++) A[row][k] -= f * A[col][k];
    }
  }
  const h = A.map((row, i) => row[8] / row[i]);
  return [...h, 1];
}

export function applyHomography(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}

/** True when the four points form a convex quadrilateral in the given order. */
export function isConvexQuad(pts) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % 4];
    const [cx, cy] = pts[(i + 2) % 4];
    const cross = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
    if (Math.abs(cross) < 1e-9) return false;
    const s = Math.sign(cross);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

export const UNIT_SQUARE = [[0, 0], [1, 0], [1, 1], [0, 1]];

/**
 * Build both directions of the camera <-> floor mapping from the four corner
 * points the user marked in the camera image (normalised 0..1 image coords,
 * in the order of floor corners 1..4 = UNIT_SQUARE).
 */
export function makeFloorMapping(imagePoints) {
  if (!imagePoints || imagePoints.length !== 4 || !isConvexQuad(imagePoints)) return null;
  const toFloor = computeHomography(imagePoints, UNIT_SQUARE);
  const toImage = computeHomography(UNIT_SQUARE, imagePoints);
  if (!toFloor || !toImage) return null;
  return {
    imageToFloor: (x, y) => applyHomography(toFloor, x, y),
    floorToImage: (u, v) => applyHomography(toImage, u, v),
  };
}
