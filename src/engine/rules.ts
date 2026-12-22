/**
 * Pure, deterministic physics and gameplay rules shared across
 * the four Tiny Aster Studio arcade games.
 */

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function wrapCoord(value: number, max: number, margin = 0): number {
  const minBound = -margin;
  const maxBound = max + margin;
  const span = maxBound - minBound;
  if (span <= 0) return 0;
  let result = value;
  while (result < minBound) result += span;
  while (result > maxBound) result -= span;
  return result;
}

export function circlesOverlap(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  const sumR = ar + br;
  return dx * dx + dy * dy <= sumR * sumR;
}

export function circleIntersectsRect(
  cx: number,
  cy: number,
  radius: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): { hit: boolean; nx: number; ny: number; overlap: number } {
  const closestX = clamp(cx, rx, rx + rw);
  const closestY = clamp(cy, ry, ry + rh);
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq > radius * radius) {
    return { hit: false, nx: 0, ny: 0, overlap: 0 };
  }

  const dist = Math.sqrt(distSq);
  if (dist > 0.0001) {
    return { hit: true, nx: dx / dist, ny: dy / dist, overlap: radius - dist };
  }

  // Circle center is inside rect: push out along nearest edge
  const left = Math.abs(cx - rx);
  const right = Math.abs(rx + rw - cx);
  const top = Math.abs(cy - ry);
  const bottom = Math.abs(ry + rh - cy);
  const minEdge = Math.min(left, right, top, bottom);
  if (minEdge === left) return { hit: true, nx: -1, ny: 0, overlap: radius + left };
  if (minEdge === right) return { hit: true, nx: 1, ny: 0, overlap: radius + right };
  if (minEdge === top) return { hit: true, nx: 0, ny: -1, overlap: radius + top };
  return { hit: true, nx: 0, ny: 1, overlap: radius + bottom };
}

/**
 * Computes Pong/Breakout bounce velocity based on where the ball struck the paddle.
 * offsetNorm is clamped to [-1, 1] where 0 is center.
 */
export function computePaddleBounce(
  speed: number,
  offsetNorm: number,
  direction: 'up' | 'left' | 'right',
  maxAngleRad = Math.PI / 3,
): { vx: number; vy: number } {
  const clamped = clamp(offsetNorm, -1, 1);
  const angle = clamped * maxAngleRad;
  if (direction === 'up') {
    return {
      vx: Math.sin(angle) * speed,
      vy: -Math.cos(angle) * speed,
    };
  }
  const signX = direction === 'right' ? 1 : -1;
  return {
    vx: signX * Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
  };
}

export function asteroidSplitCount(size: number): number {
  if (size >= 3) return 2;
  if (size === 2) return 2;
  return 0;
}

export function asteroidPoints(size: number): number {
  if (size >= 3) return 50;
  if (size === 2) return 100;
  return 200;
}

export function computeBrickScore(row: number, totalRows: number, combo: number): number {
  const base = (Math.max(1, totalRows - row)) * 25;
  const multiplier = Math.min(4, 1 + Math.floor(combo / 3));
  return base * multiplier;
}

export function formatScore(value: number): string {
  return Math.round(value).toString().padStart(5, '0');
}

export function hashToShortHex(input: string): string {
  return input.length > 10 ? input.slice(0, 10) : input;
}
