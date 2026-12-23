export type BrickMaterial = 'glass' | 'steel' | 'ceramic' | 'energy';

export interface BrickShard {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rotation: number;
  vRot: number;
  color: string;
  age: number;
  maxAge: number;
}

export interface GridRipple {
  active: boolean;
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  age: number;
  maxAge: number;
}

export interface ImpactDecal {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  color: string;
  age: number;
  maxAge: number;
}

export interface BounceRing {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  color: string;
  age: number;
  maxAge: number;
  radius: number;
}

export interface BallSquashState {
  amount: number; // 0..1
  angle: number;
}

export interface BreakoutBiomePalette {
  id: string;
  bgTop: string;
  bgMid: string;
  bgBot: string;
  gridColor: string;
  frameColor: string;
  accent: string;
  glowA: string;
  glowB: string;
  floorTint: string;
}

export const BREAKOUT_BIOMES: BreakoutBiomePalette[] = [
  {
    id: 'cyber-arcade',
    bgTop: '#060916',
    bgMid: '#0C142B',
    bgBot: '#070C1B',
    gridColor: '#38BDF8',
    frameColor: '#38BDF8',
    accent: '#F59E0B',
    glowA: 'rgba(56, 189, 248, 0.16)',
    glowB: 'rgba(244, 63, 94, 0.12)',
    floorTint: 'rgba(56, 189, 248, 0.18)',
  },
  {
    id: 'solar-forge',
    bgTop: '#160A09',
    bgMid: '#241215',
    bgBot: '#12080A',
    gridColor: '#FB923C',
    frameColor: '#F59E0B',
    accent: '#FDE047',
    glowA: 'rgba(251, 146, 60, 0.18)',
    glowB: 'rgba(244, 63, 94, 0.16)',
    floorTint: 'rgba(251, 146, 60, 0.18)',
  },
  {
    id: 'prism-vault',
    bgTop: '#090D1C',
    bgMid: '#181434',
    bgBot: '#0B1124',
    gridColor: '#A78BFA',
    frameColor: '#818CF8',
    accent: '#2DD4BF',
    glowA: 'rgba(167, 139, 250, 0.18)',
    glowB: 'rgba(45, 212, 191, 0.14)',
    floorTint: 'rgba(167, 139, 250, 0.18)',
  },
  {
    id: 'emerald-core',
    bgTop: '#041412',
    bgMid: '#082422',
    bgBot: '#041010',
    gridColor: '#10B981',
    frameColor: '#34D399',
    accent: '#38BDF8',
    glowA: 'rgba(16, 185, 129, 0.18)',
    glowB: 'rgba(56, 189, 248, 0.12)',
    floorTint: 'rgba(16, 185, 129, 0.18)',
  },
];

export const MAX_SHARDS = 96;
export const MAX_RIPPLES = 12;
export const MAX_DECALS = 32;
export const MAX_BOUNCE_RINGS = 16;

function hashUnit(seed: number, idx: number): number {
  let h = (Math.imul(seed | 0, 0x27d4eb2d) ^ Math.imul((idx + 1) | 0, 0x165667b1)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  return (h >>> 0) / 4294967295;
}

export function getBreakoutBiome(wave: number): BreakoutBiomePalette {
  const idx = Math.max(0, (Math.round(wave) - 1) % BREAKOUT_BIOMES.length);
  return BREAKOUT_BIOMES[idx];
}

export function pickBrickMaterial(row: number, maxHp: number): BrickMaterial {
  if (maxHp >= 2) return 'steel';
  if (row === 0 || row === 3) return 'energy';
  if (row === 1 || row === 4) return 'glass';
  return 'ceramic';
}

export function computeBallComboColor(combo: number, defaultColor = '#38BDF8'): string {
  if (combo >= 8) return '#F43F5E';
  if (combo >= 5) return '#F59E0B';
  if (combo >= 3) return '#FDE047';
  return defaultColor;
}

export function computeDangerLineIntensity(lowestBallY: number, worldHeight: number): number {
  const threshold = worldHeight - 175;
  if (lowestBallY <= threshold) return 0;
  return Math.max(0, Math.min(1, (lowestBallY - threshold) / (worldHeight - threshold)));
}

export function computeWaveRevealScale(waveTimer: number, row: number, col: number): { scale: number; alpha: number; sheen: number } {
  if (waveTimer <= 0) return { scale: 1, alpha: 1, sheen: 0 };
  const delay = row * 0.055 + col * 0.028;
  const elapsed = 0.85 - waveTimer;
  const local = (elapsed - delay) / 0.24;
  if (local <= 0) return { scale: 0.15, alpha: 0, sheen: 0 };
  if (local >= 1) return { scale: 1, alpha: 1, sheen: 0 };
  const ease = 1 - (1 - local) * (1 - local);
  return { scale: 0.65 + ease * 0.35, alpha: Math.min(1, local * 1.4), sheen: 1 - local };
}

/**
 * Bounded presentation-only FX buffers for Arkanoid (zero ECS/rollback impact).
 */
export class BreakoutFxBuffers {
  public readonly shards: BrickShard[];
  public readonly ripples: GridRipple[];
  public readonly decals: ImpactDecal[];
  public readonly bounceRings: BounceRing[];
  private shardCursor = 0;
  private rippleCursor = 0;
  private decalCursor = 0;
  private ringCursor = 0;
  public paddleSquash = 0; // 0..1 elastic dip on bounce
  public waveRevealTimer = 0.85;
  public ballSquash = new Map<number, BallSquashState>();
  public seq = 1;

  constructor() {
    this.shards = Array.from({ length: MAX_SHARDS }, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, w: 6, h: 4, rotation: 0, vRot: 0, color: '#FFF', age: 0, maxAge: 0.8,
    }));
    this.ripples = Array.from({ length: MAX_RIPPLES }, () => ({
      active: false, x: 0, y: 0, maxRadius: 120, color: '#38BDF8', age: 0, maxAge: 0.65,
    }));
    this.decals = Array.from({ length: MAX_DECALS }, () => ({
      active: false, x: 0, y: 0, radius: 24, color: '#38BDF8', age: 0, maxAge: 4.5,
    }));
    this.bounceRings = Array.from({ length: MAX_BOUNCE_RINGS }, () => ({
      active: false, x: 0, y: 0, angle: 0, color: '#FFF', age: 0, maxAge: 0.25, radius: 24,
    }));
  }

  public reset(): void {
    for (const s of this.shards) s.active = false;
    for (const r of this.ripples) r.active = false;
    for (const d of this.decals) d.active = false;
    for (const b of this.bounceRings) b.active = false;
    this.paddleSquash = 0;
    this.waveRevealTimer = 0.85;
    this.ballSquash.clear();
  }

  public triggerWaveReveal(): void {
    this.waveRevealTimer = 0.85;
  }

  public spawnBrickShards(x: number, y: number, w: number, h: number, color: string, seed: number): void {
    const count = 6;
    for (let i = 0; i < count; i++) {
      const slot = this.shards[this.shardCursor];
      this.shardCursor = (this.shardCursor + 1) % MAX_SHARDS;
      const rx = hashUnit(seed + this.seq, i * 4) - 0.5;
      const ry = hashUnit(seed + this.seq, i * 4 + 1) - 0.5;
      const ang = hashUnit(seed + this.seq, i * 4 + 2) * Math.PI * 2;
      const spd = 75 + hashUnit(seed + this.seq, i * 4 + 3) * 165;
      slot.active = true;
      slot.x = x + rx * w * 0.7;
      slot.y = y + ry * h * 0.7;
      slot.vx = Math.cos(ang) * spd;
      slot.vy = Math.sin(ang) * spd - 65;
      slot.w = 6 + (i % 3) * 3;
      slot.h = 4 + (i % 2) * 2.5;
      slot.rotation = ang;
      slot.vRot = (rx >= 0 ? 1 : -1) * (5 + (i % 4) * 2.5);
      slot.color = color;
      slot.age = 0;
      slot.maxAge = 0.58 + (i % 3) * 0.14;
    }
    this.seq += 1;
  }

  public pushRipple(x: number, y: number, color: string, maxRadius = 155): void {
    const slot = this.ripples[this.rippleCursor];
    this.rippleCursor = (this.rippleCursor + 1) % MAX_RIPPLES;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.color = color;
    slot.maxRadius = maxRadius;
    slot.age = 0;
    slot.maxAge = 0.65;
  }

  public pushDecal(x: number, y: number, color: string, radius = 32): void {
    const slot = this.decals[this.decalCursor];
    this.decalCursor = (this.decalCursor + 1) % MAX_DECALS;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.color = color;
    slot.radius = radius;
    slot.age = 0;
    slot.maxAge = 3.8;
  }

  public pushBounceRing(x: number, y: number, angle: number, color: string, radius = 26): void {
    const slot = this.bounceRings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % MAX_BOUNCE_RINGS;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.angle = angle;
    slot.color = color;
    slot.radius = radius;
    slot.age = 0;
    slot.maxAge = 0.24;
  }

  public squashBall(ballId: number, angle: number): void {
    this.ballSquash.set(ballId, { amount: 1, angle });
  }

  public update(dt: number): void {
    if (this.paddleSquash > 0) this.paddleSquash = Math.max(0, this.paddleSquash - dt * 5.2);
    if (this.waveRevealTimer > 0) this.waveRevealTimer = Math.max(0, this.waveRevealTimer - dt);

    for (const s of this.shards) {
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) { s.active = false; continue; }
      s.vy += 420 * dt;
      s.vx *= 0.985;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rotation += s.vRot * dt;
    }
    for (const r of this.ripples) {
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.maxAge) r.active = false;
    }
    for (const d of this.decals) {
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.maxAge) d.active = false;
    }
    for (const b of this.bounceRings) {
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.maxAge) b.active = false;
    }
    for (const [id, st] of this.ballSquash.entries()) {
      st.amount -= dt * 6.5;
      if (st.amount <= 0) this.ballSquash.delete(id);
    }
  }
}
