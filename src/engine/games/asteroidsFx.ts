import type { AsteroidVariant, AsteroidsLevelSpec } from '../asteroidsLevels';
import type { VisualThemePack } from '../sharedVisuals';

export interface ScorchDecal {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  rotation: number;
  age: number;
  maxAge: number;
  color: string;
  kind: 'scorch' | 'crystal' | 'ink' | 'boss';
  seed: number;
}

export interface TrailPoint {
  active: boolean;
  x: number;
  y: number;
  rotation: number;
  age: number;
  maxAge: number;
  color: string;
  width: number;
}

export interface DashGhost {
  active: boolean;
  x: number;
  y: number;
  rotation: number;
  age: number;
  maxAge: number;
  color: string;
}

export interface BulletTrailSample {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  color: string;
  owner: 'player' | 'enemy';
}

export interface CraterSpec {
  x: number; // normalized -1..1 relative to radius
  y: number;
  r: number;
}

export interface DynamicCameraState {
  offsetX: number;
  offsetY: number;
  zoom: number;
  lookX: number;
  lookY: number;
}

export interface ThemeAtmosphere {
  lightDirX: number;
  lightDirY: number;
  fogColor: string;
  fogAlpha: number;
  gradeColor: string;
  gradeAlpha: number;
  moteKind: 'stardust' | 'ember' | 'ice' | 'ink' | 'brass';
  moteCount: number;
  cometCount: number;
  starTintWarm: string;
  starTintCool: string;
  sunXRatio: number;
  sunYRatio: number;
  sunRadius: number;
  sunColor: string;
}

export const MAX_DECALS = 36;
export const MAX_TRAIL_POINTS = 64;
export const MAX_DASH_GHOSTS = 12;
export const MAX_BULLET_TRAILS = 180;

/**
 * Deterministic fast hash for per-asteroid craters, fractures, and bevel seeds.
 */
export function hashUnit(seed: number, index: number): number {
  let h = (Math.imul(seed | 0, 0x27d4eb2d) ^ Math.imul((index + 1) | 0, 0x165667b1)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  return (h >>> 0) / 4294967295;
}

/**
 * Computes deterministic crater descriptors inside an asteroid silhouette.
 */
export function computeAsteroidCraterSeeds(seed: number, tier: number): CraterSpec[] {
  const count = tier >= 3 ? 4 : tier === 2 ? 2 : 1;
  const craters: CraterSpec[] = [];
  for (let i = 0; i < count; i++) {
    const angle = hashUnit(seed, i * 3) * Math.PI * 2;
    const dist = 0.16 + hashUnit(seed, i * 3 + 1) * 0.4;
    const r = (tier >= 3 ? 0.12 : 0.16) + hashUnit(seed, i * 3 + 2) * 0.13;
    craters.push({
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      r,
    });
  }
  return craters;
}

/**
 * Derives a cohesive color-grading, lighting, fog, and weather preset
 * from the active theme pack and sector.
 */
export function buildThemeAtmosphere(theme: VisualThemePack, level: AsteroidsLevelSpec): ThemeAtmosphere {
  if (theme.id === 'sumi-e') {
    return {
      lightDirX: -0.62,
      lightDirY: -0.78,
      fogColor: 'rgba(235, 224, 200, 0.3)',
      fogAlpha: 0.24,
      gradeColor: '#C23B2B',
      gradeAlpha: level.solarPulse ? 0.08 : 0.03,
      moteKind: 'ink',
      moteCount: 22,
      cometCount: 1,
      starTintWarm: '#7C2D12',
      starTintCool: '#4A3F35',
      sunXRatio: 0.19,
      sunYRatio: 0.34,
      sunRadius: 46,
      sunColor: '#C23B2B',
    };
  }
  if (theme.id === 'paper-dusk') {
    return {
      lightDirX: -0.58,
      lightDirY: -0.81,
      fogColor: 'rgba(217, 145, 115, 0.24)',
      fogAlpha: 0.22,
      gradeColor: '#FBBF24',
      gradeAlpha: level.solarPulse ? 0.11 : 0.05,
      moteKind: 'ember',
      moteCount: 26,
      cometCount: 2,
      starTintWarm: '#FDE68A',
      starTintCool: '#FBCFE8',
      sunXRatio: 0.74,
      sunYRatio: 0.76,
      sunRadius: 68,
      sunColor: '#FBBF24',
    };
  }
  if (theme.id === 'iceberg') {
    return {
      lightDirX: -0.68,
      lightDirY: -0.73,
      fogColor: 'rgba(125, 211, 252, 0.14)',
      fogAlpha: 0.2,
      gradeColor: '#34D399',
      gradeAlpha: 0.045,
      moteKind: 'ice',
      moteCount: 30,
      cometCount: 2,
      starTintWarm: '#E0F2FE',
      starTintCool: '#67E8F9',
      sunXRatio: 0.2,
      sunYRatio: 0.18,
      sunRadius: 52,
      sunColor: '#BAE6FD',
    };
  }
  if (theme.id === 'nautical') {
    return {
      lightDirX: -0.64,
      lightDirY: -0.77,
      fogColor: 'rgba(14, 165, 233, 0.12)',
      fogAlpha: 0.2,
      gradeColor: '#E9C46A',
      gradeAlpha: 0.035,
      moteKind: 'brass',
      moteCount: 24,
      cometCount: 2,
      starTintWarm: '#FEF3C7',
      starTintCool: '#5EEAD4',
      sunXRatio: 0.22,
      sunYRatio: 0.2,
      sunRadius: 48,
      sunColor: '#E9C46A',
    };
  }
  // neon-classic
  return {
    lightDirX: -0.65,
    lightDirY: -0.76,
    fogColor: 'rgba(56, 189, 248, 0.1)',
    fogAlpha: 0.18,
    gradeColor: level.id === 10 ? '#A855F7' : level.id === 5 ? '#F43F5E' : '#38BDF8',
    gradeAlpha: level.id === 10 ? 0.065 : 0.035,
    moteKind: 'stardust',
    moteCount: 28,
    cometCount: 2,
    starTintWarm: '#FDE68A',
    starTintCool: '#7DD3FC',
    sunXRatio: 0.84,
    sunYRatio: 0.18,
    sunRadius: 44,
    sunColor: '#F59E0B',
  };
}

/**
 * Computes ship squash-and-stretch, wing banking, recoil kick, and thruster pulse.
 */
export function computeShipVisualState(params: {
  thrusting: boolean;
  dashTimer: number;
  speedRatio: number;
  turnDir: number; // -1, 0, 1
  recoil: number; // 0..1
}): { scaleX: number; scaleY: number; bankTilt: number; recoilPx: number } {
  const stretchBoost = params.dashTimer > 0 ? 0.2 : params.thrusting ? 0.08 + params.speedRatio * 0.06 : 0;
  const scaleX = 1 + stretchBoost - params.recoil * 0.12;
  const scaleY = 1 - stretchBoost * 0.55 + params.recoil * 0.08;
  const bankTilt = params.turnDir * (0.2 + params.speedRatio * 0.12);
  const recoilPx = params.recoil * 4.5;
  return { scaleX, scaleY, bankTilt, recoilPx };
}

/**
 * Computes a smooth, alive camera offset (look-ahead lead + speed/boss zoom-out).
 */
export function computeDynamicCamera(
  prev: DynamicCameraState,
  targetVx: number,
  targetVy: number,
  speedRatio: number,
  dashActive: boolean,
  hasBoss: boolean,
  dt: number,
): DynamicCameraState {
  const k = Math.min(1, dt * 4.5);
  const desiredLookX = Math.max(-28, Math.min(28, targetVx * 0.055));
  const desiredLookY = Math.max(-22, Math.min(22, targetVy * 0.055));
  const desiredZoom = dashActive ? 0.945 : hasBoss ? 0.96 : 1 - speedRatio * 0.025;
  const lookX = prev.lookX + (desiredLookX - prev.lookX) * k;
  const lookY = prev.lookY + (desiredLookY - prev.lookY) * k;
  const zoom = prev.zoom + (desiredZoom - prev.zoom) * Math.min(1, dt * 3.8);
  return {
    offsetX: -lookX * 0.45,
    offsetY: -lookY * 0.45,
    zoom,
    lookX,
    lookY,
  };
}

/**
 * Computes boss attack telegraph intensity (0 = idle, 0..1 = charging aim lines).
 */
export function computeBossTelegraph(fireTimer: number, windowSeconds = 0.65): number {
  if (fireTimer <= 0 || fireTimer > windowSeconds) return 0;
  return Math.max(0, Math.min(1, 1 - fireTimer / windowSeconds));
}

/**
 * Smoothly trails a delayed ghost HP bar behind actual boss HP.
 */
export function computeGhostHp(prevGhostHp: number, actualHp: number, maxHp: number, dt: number): number {
  if (prevGhostHp <= actualHp) return actualHp;
  const drainRate = Math.max(maxHp * 0.28, (prevGhostHp - actualHp) * 2.6);
  return Math.max(actualHp, prevGhostHp - drainRate * dt);
}

/**
 * Computes cinematic transition sweep alpha & radius progress (0..1).
 */
export function computeTransitionSweep(timer: number, duration: number): { progress: number; alpha: number } {
  if (timer <= 0 || duration <= 0) return { progress: 1, alpha: 0 };
  const progress = Math.max(0, Math.min(1, 1 - timer / duration));
  const alpha = (1 - progress) * (1 - progress);
  return { progress, alpha };
}

/**
 * Manages zero-GC ring buffers for persistent decals, ship ribbons, dash ghosts,
 * and laser motion trails. Kept strictly outside ECS snapshots for rollback safety.
 */
export class AsteroidsFxBuffers {
  public readonly decals: ScorchDecal[];
  public readonly shipTrail: TrailPoint[];
  public readonly dashGhosts: DashGhost[];
  public readonly bulletTrails: BulletTrailSample[];
  private decalCursor = 0;
  private trailCursor = 0;
  private ghostCursor = 0;
  private bulletTrailCursor = 0;
  public muzzleFlash = 0;
  public shipRecoil = 0;
  public transitionTimer = 0;
  public readonly transitionDuration = 0.72;
  public bossGhostHp = 0;
  public camera: DynamicCameraState = { offsetX: 0, offsetY: 0, zoom: 1, lookX: 0, lookY: 0 };

  constructor() {
    this.decals = Array.from({ length: MAX_DECALS }, () => ({
      active: false,
      x: 0,
      y: 0,
      radius: 16,
      rotation: 0,
      age: 0,
      maxAge: 4,
      color: '#F59E0B',
      kind: 'scorch',
      seed: 1,
    }));
    this.shipTrail = Array.from({ length: MAX_TRAIL_POINTS }, () => ({
      active: false,
      x: 0,
      y: 0,
      rotation: 0,
      age: 0,
      maxAge: 0.35,
      color: '#38BDF8',
      width: 4,
    }));
    this.dashGhosts = Array.from({ length: MAX_DASH_GHOSTS }, () => ({
      active: false,
      x: 0,
      y: 0,
      rotation: 0,
      age: 0,
      maxAge: 0.32,
      color: '#38BDF8',
    }));
    this.bulletTrails = Array.from({ length: MAX_BULLET_TRAILS }, () => ({
      x: 0,
      y: 0,
      age: 99,
      maxAge: 0.16,
      color: '#FDE047',
      owner: 'player',
    }));
  }

  public reset(): void {
    for (const d of this.decals) d.active = false;
    for (const t of this.shipTrail) t.active = false;
    for (const g of this.dashGhosts) g.active = false;
    for (const b of this.bulletTrails) b.age = 99;
    this.muzzleFlash = 0;
    this.shipRecoil = 0;
    this.transitionTimer = 0.65;
    this.bossGhostHp = 0;
    this.camera = { offsetX: 0, offsetY: 0, zoom: 1, lookX: 0, lookY: 0 };
  }

  public triggerSectorSweep(): void {
    this.transitionTimer = this.transitionDuration;
  }

  public pushDecal(
    x: number,
    y: number,
    radius: number,
    color: string,
    kind: ScorchDecal['kind'],
    seed: number,
  ): void {
    const slot = this.decals[this.decalCursor];
    this.decalCursor = (this.decalCursor + 1) % MAX_DECALS;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.radius = radius;
    slot.rotation = hashUnit(seed, 7) * Math.PI * 2;
    slot.age = 0;
    slot.maxAge = kind === 'boss' ? 8.5 : kind === 'ink' ? 7.2 : 4.8;
    slot.color = color;
    slot.kind = kind;
    slot.seed = seed;
  }

  public pushTrailPoint(x: number, y: number, rotation: number, color: string, width: number, maxAge = 0.34): void {
    const slot = this.shipTrail[this.trailCursor];
    this.trailCursor = (this.trailCursor + 1) % MAX_TRAIL_POINTS;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.rotation = rotation;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.color = color;
    slot.width = width;
  }

  public pushDashGhost(x: number, y: number, rotation: number, color: string): void {
    const slot = this.dashGhosts[this.ghostCursor];
    this.ghostCursor = (this.ghostCursor + 1) % MAX_DASH_GHOSTS;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.rotation = rotation;
    slot.age = 0;
    slot.maxAge = 0.3;
    slot.color = color;
  }

  public pushBulletTrail(x: number, y: number, color: string, owner: 'player' | 'enemy'): void {
    const slot = this.bulletTrails[this.bulletTrailCursor];
    this.bulletTrailCursor = (this.bulletTrailCursor + 1) % MAX_BULLET_TRAILS;
    slot.x = x;
    slot.y = y;
    slot.age = 0;
    slot.maxAge = owner === 'enemy' ? 0.2 : 0.14;
    slot.color = color;
    slot.owner = owner;
  }

  public update(dt: number): void {
    if (this.muzzleFlash > 0) this.muzzleFlash = Math.max(0, this.muzzleFlash - dt * 11);
    if (this.shipRecoil > 0) this.shipRecoil = Math.max(0, this.shipRecoil - dt * 7.5);
    if (this.transitionTimer > 0) this.transitionTimer = Math.max(0, this.transitionTimer - dt);

    for (const d of this.decals) {
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.maxAge) d.active = false;
    }
    for (const t of this.shipTrail) {
      if (!t.active) continue;
      t.age += dt;
      if (t.age >= t.maxAge) t.active = false;
    }
    for (const g of this.dashGhosts) {
      if (!g.active) continue;
      g.age += dt;
      if (g.age >= g.maxAge) g.active = false;
    }
    for (const b of this.bulletTrails) {
      if (b.age >= b.maxAge) continue;
      b.age += dt;
    }
  }
}

export function variantDecalKind(variant: AsteroidVariant, organic: boolean): ScorchDecal['kind'] {
  if (organic) return 'ink';
  if (variant === 'crystal') return 'crystal';
  return 'scorch';
}

// ===== Lazy Offscreen Procedural Texture Cache (#6, #9) =====

let cachedPaperCanvas: HTMLCanvasElement | null = null;
let cachedNoiseCanvas: HTMLCanvasElement | null = null;

function canCreateOffscreen(): boolean {
  return typeof document !== 'undefined' && typeof document.createElement === 'function';
}

/**
 * Returns a cached tileable paper-washi / brush-fiber texture for organic themes.
 */
export function getCachedPaperTexture(): HTMLCanvasElement | null {
  if (!canCreateOffscreen()) return null;
  if (cachedPaperCanvas) return cachedPaperCanvas;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  if (!g) return null;

  g.clearRect(0, 0, 256, 256);
  // Subtle speckles
  for (let i = 0; i < 420; i++) {
    const x = hashUnit(101, i * 2) * 256;
    const y = hashUnit(202, i * 2 + 1) * 256;
    const a = 0.025 + hashUnit(303, i) * 0.045;
    g.fillStyle = i % 3 === 0 ? `rgba(255,248,232,${a})` : `rgba(62,47,33,${a})`;
    g.fillRect(x, y, 1 + (i % 2), 1 + ((i >> 1) % 2));
  }
  // Fine organic fibers
  g.lineWidth = 0.7;
  for (let i = 0; i < 65; i++) {
    const x = hashUnit(404, i * 4) * 256;
    const y = hashUnit(404, i * 4 + 1) * 256;
    const ang = hashUnit(404, i * 4 + 2) * Math.PI * 2;
    const len = 8 + hashUnit(404, i * 4 + 3) * 22;
    g.strokeStyle = i % 2 === 0 ? 'rgba(72,56,42,0.06)' : 'rgba(255,250,238,0.07)';
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(
      x + Math.cos(ang + 0.35) * len * 0.5,
      y + Math.sin(ang + 0.35) * len * 0.5,
      x + Math.cos(ang) * len,
      y + Math.sin(ang) * len,
    );
    g.stroke();
  }
  cachedPaperCanvas = c;
  return c;
}

/**
 * Returns a cached micro-grain film texture for dark arcade themes.
 */
export function getCachedNoiseTexture(): HTMLCanvasElement | null {
  if (!canCreateOffscreen()) return null;
  if (cachedNoiseCanvas) return cachedNoiseCanvas;
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 192;
  const g = c.getContext('2d');
  if (!g) return null;

  for (let i = 0; i < 520; i++) {
    const x = hashUnit(505, i * 2) * 192;
    const y = hashUnit(606, i * 2 + 1) * 192;
    const light = i % 2 === 0;
    g.fillStyle = light ? 'rgba(255,255,255,0.026)' : 'rgba(0,0,0,0.045)';
    g.fillRect(x, y, 1.5, 1.5);
  }
  cachedNoiseCanvas = c;
  return c;
}
