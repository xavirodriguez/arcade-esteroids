import type { AsteroidsFieldComponent, AsteroidsStructureComponent } from './types/components';

/**
 * Pure deterministic physics & scoring math for the 20-scenario combinatorial engine.
 *
 * Promotion candidate for `ArcadeGames` (`@tiny-aster/gameplay-kit/src/physics/fieldMath.ts`):
 * every function is side-effect free, zero-DOM, zero-RNG, and trivially unit-testable.
 */
export interface Vec2 {
  x: number;
  y: number;
}

/**
 * Computes softened inverse-square gravitational acceleration toward a well center.
 */
export function computeGravityForce(
  dx: number,
  dy: number,
  radius: number,
  strength: number,
): Vec2 {
  const distSq = dx * dx + dy * dy;
  if (distSq <= 0.0001 || distSq > radius * radius) {
    return { x: 0, y: 0 };
  }
  const dist = Math.sqrt(distSq);
  const falloff = 1 - dist / radius;
  const softened = Math.max(24, dist);
  const mag = (strength * falloff * radius) / (softened * 1.45);
  return {
    x: (dx / dist) * mag,
    y: (dy / dist) * mag,
  };
}

/**
 * Computes magnetic attraction (+1) or repulsion (-1) force inside a field radius.
 */
export function computeMagnetForce(
  dx: number,
  dy: number,
  radius: number,
  strength: number,
  polarity: 1 | -1,
): Vec2 {
  const distSq = dx * dx + dy * dy;
  if (distSq <= 0.0001 || distSq > radius * radius) {
    return { x: 0, y: 0 };
  }
  const dist = Math.sqrt(distSq);
  const falloff = 1 - dist / radius;
  const mag = strength * falloff * polarity;
  return {
    x: (dx / dist) * mag,
    y: (dy / dist) * mag,
  };
}

/**
 * Computes directional particle stream acceleration (e.g. Saturn rings).
 */
export function computeCurrentForce(
  dist: number,
  radius: number,
  dirX: number,
  dirY: number,
  strength: number,
): Vec2 {
  if (dist > radius) return { x: 0, y: 0 };
  const len = Math.hypot(dirX, dirY);
  if (len <= 0.0001) return { x: 0, y: 0 };
  const falloff = 0.45 + 0.55 * (1 - dist / radius);
  return {
    x: (dirX / len) * strength * falloff,
    y: (dirY / len) * strength * falloff,
  };
}

/**
 * Elastic reflection of velocity (vx, vy) against normalized contact normal (nx, ny).
 */
export function reflectVelocity(vx: number, vy: number, nx: number, ny: number): Vec2 {
  const nLen = Math.hypot(nx, ny);
  if (nLen <= 0.0001) return { x: vx, y: vy };
  const ux = nx / nLen;
  const uy = ny / nLen;
  const dot = vx * ux + vy * uy;
  return {
    x: vx - 2 * dot * ux,
    y: vy - 2 * dot * uy,
  };
}

/**
 * Predictive aiming angle for interceptor enemies leading a moving target.
 */
export function computeLeadAngle(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  tvx: number,
  tvy: number,
  projSpeed: number,
): number {
  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.hypot(dx, dy);
  if (projSpeed <= 0.01) return Math.atan2(dy, dx);
  const t = Math.min(1.2, dist / projSpeed);
  const predX = tx + tvx * t * 0.65;
  const predY = ty + tvy * t * 0.65;
  return Math.atan2(predY - sy, predX - sx);
}

/**
 * Returns local time scale at position (x, y) from all active time distortion zones.
 */
export function computeDtScaleAt(
  x: number,
  y: number,
  zones: ReadonlyArray<{ x: number; y: number; field: AsteroidsFieldComponent }>,
): number {
  let scale = 1;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (z.field.kind !== 'time_zone') continue;
    const dx = x - z.x;
    const dy = y - z.y;
    if (dx * dx + dy * dy <= z.field.radius * z.field.radius) {
      scale = z.field.dtScale;
    }
  }
  return scale;
}

/**
 * Checks whether a point is sheltered from a vertical solar flare beam by any solid structure.
 */
export function isPointShelteredFromSolar(
  px: number,
  py: number,
  solarX: number,
  solarWidth: number,
  structures: ReadonlyArray<{ x: number; y: number; comp: AsteroidsStructureComponent }>,
): boolean {
  if (Math.abs(px - solarX) > solarWidth * 0.5) return true;
  for (let i = 0; i < structures.length; i++) {
    const st = structures[i];
    const dx = px - st.x;
    const dy = py - st.y;
    if (Math.abs(dx) <= st.comp.radius * 1.15 && Math.abs(dy) <= st.comp.radius * 1.45) {
      return true;
    }
  }
  return false;
}

/**
 * Computes 1..3 star rating for clearing a scenario.
 */
export function computeScenarioStars(hitsTaken: number, maxCombo: number): number {
  if (hitsTaken === 0 && maxCombo >= 4) return 3;
  if (hitsTaken <= 1) return 2;
  return 1;
}
