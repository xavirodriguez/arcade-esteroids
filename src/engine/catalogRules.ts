/**
 * Pure deterministic gameplay math & pathfinding helpers
 * for the ArcadeGames catalog in Tiny Aster Studio.
 */

export interface GridCell {
  c: number;
  r: number;
}

export function bfsGridPath(
  cols: number,
  rows: number,
  start: GridCell,
  goal: GridCell,
  blocked: Set<string>,
): GridCell[] | null {
  const key = (c: number, r: number) => `${c},${r}`;
  if (blocked.has(key(start.c, start.r)) || blocked.has(key(goal.c, goal.r))) {
    return null;
  }
  const queue: GridCell[] = [start];
  const prev = new Map<string, GridCell | null>();
  prev.set(key(start.c, start.r), null);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.c === goal.c && cur.r === goal.r) {
      const path: GridCell[] = [];
      let p: GridCell | null = cur;
      while (p) {
        path.push(p);
        p = prev.get(key(p.c, p.r)) ?? null;
      }
      return path.reverse();
    }
    for (const [dc, dr] of dirs) {
      const nc = cur.c + dc;
      const nr = cur.r + dr;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const nk = key(nc, nr);
      if (prev.has(nk) || blocked.has(nk)) continue;
      prev.set(nk, cur);
      queue.push({ c: nc, r: nr });
    }
  }
  return null;
}

export function computeGrazeGain(
  playerX: number,
  playerY: number,
  bulletX: number,
  bulletY: number,
  hitRadius: number,
  grazeRadius: number,
): boolean {
  const dx = playerX - bulletX;
  const dy = playerY - bulletY;
  const d2 = dx * dx + dy * dy;
  return d2 > hitRadius * hitRadius && d2 <= grazeRadius * grazeRadius;
}

export function angleToTarget(ax: number, ay: number, bx: number, by: number): number {
  return Math.atan2(by - ay, bx - ax);
}

export function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export function advanceWaypointIndex(
  x: number,
  y: number,
  waypoints: ReadonlyArray<{ x: number; y: number }>,
  currentIdx: number,
  threshold = 38,
): number {
  if (waypoints.length === 0) return 0;
  const wp = waypoints[currentIdx % waypoints.length];
  const dist = Math.hypot(wp.x - x, wp.y - y);
  return dist <= threshold ? (currentIdx + 1) % waypoints.length : currentIdx;
}

export function rectOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function computeFlappyPipeGap(
  baseGap: number,
  score: number,
  minGap = 112,
): number {
  return Math.max(minGap, baseGap - Math.min(48, score * 2));
}

export function computeCentipedeStepX(
  x: number,
  dir: 1 | -1,
  speed: number,
  dt: number,
  minX: number,
  maxX: number,
): { x: number; dir: 1 | -1; turned: boolean } {
  const nx = x + dir * speed * dt;
  if (nx < minX) return { x: minX, dir: 1, turned: true };
  if (nx > maxX) return { x: maxX, dir: -1, turned: true };
  return { x: nx, dir, turned: false };
}

export function computeRacingCircuitWaypoints(): Array<{ x: number; y: number }> {
  // Smooth clockwise oval-chicane circuit inside 800x540 arena
  return [
    { x: 220, y: 440 },
    { x: 560, y: 440 },
    { x: 690, y: 365 },
    { x: 695, y: 185 },
    { x: 585, y: 105 },
    { x: 430, y: 140 },
    { x: 350, y: 100 },
    { x: 185, y: 115 },
    { x: 105, y: 215 },
    { x: 115, y: 370 },
  ];
}
