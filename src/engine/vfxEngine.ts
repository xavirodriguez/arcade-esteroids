import type { GameId } from './types';

export type VfxKind = 'spark' | 'circle' | 'feather' | 'shard' | 'smoke' | 'ember' | 'bubble';

export type AmbientKind = 'none' | 'stars' | 'motes' | 'rain' | 'embers' | 'snow' | 'scanlines' | 'petals';

export interface VfxThemeProfile {
  accent: string;
  secondary: string;
  glowStrength: number; // 0..1
  vignetteStrength: number; // 0..1
  vignetteColor: string;
  scanlineAlpha: number; // 0..0.15
  ambient: AmbientKind;
  ambientCount: number;
  ambientColor: string;
  chromaticOnHit: boolean;
  /** Disable heavy neon overlays for painterly/woodblock games */
  organicStyle?: boolean;
}

export const VFX_PROFILES: Record<GameId, VfxThemeProfile> = {
  shogun: {
    accent: '#C23B2B',
    secondary: '#E6CFA2',
    glowStrength: 0.14,
    vignetteStrength: 0.24,
    vignetteColor: 'rgba(18, 12, 8, 0.55)',
    scanlineAlpha: 0,
    ambient: 'none',
    ambientCount: 0,
    ambientColor: 'rgba(240, 224, 190, 0.35)',
    chromaticOnHit: false,
    organicStyle: true,
  },
  streets: {
    accent: '#F59E0B',
    secondary: '#38BDF8',
    glowStrength: 0.35,
    vignetteStrength: 0.32,
    vignetteColor: 'rgba(8, 10, 18, 0.6)',
    scanlineAlpha: 0.035,
    ambient: 'motes',
    ambientCount: 22,
    ambientColor: 'rgba(255, 200, 120, 0.24)',
    chromaticOnHit: true,
  },
  hitandrun: {
    accent: '#FB923C',
    secondary: '#38BDF8',
    glowStrength: 0.36,
    vignetteStrength: 0.34,
    vignetteColor: 'rgba(12, 8, 16, 0.62)',
    scanlineAlpha: 0.04,
    ambient: 'motes',
    ambientCount: 20,
    ambientColor: 'rgba(251, 146, 60, 0.26)',
    chromaticOnHit: true,
  },
  breakout: {
    accent: '#38BDF8',
    secondary: '#F59E0B',
    glowStrength: 0.52,
    vignetteStrength: 0.36,
    vignetteColor: 'rgba(6, 12, 24, 0.62)',
    scanlineAlpha: 0.045,
    ambient: 'stars',
    ambientCount: 28,
    ambientColor: 'rgba(125, 211, 252, 0.3)',
    chromaticOnHit: true,
  },
  asteroids: {
    accent: '#F59E0B',
    secondary: '#93C5FD',
    glowStrength: 0.58,
    vignetteStrength: 0.42,
    vignetteColor: 'rgba(4, 6, 14, 0.68)',
    scanlineAlpha: 0.055,
    ambient: 'stars',
    ambientCount: 44,
    ambientColor: 'rgba(226, 232, 240, 0.42)',
    chromaticOnHit: true,
  },
  centipede: {
    accent: '#84CC16',
    secondary: '#F472B6',
    glowStrength: 0.48,
    vignetteStrength: 0.36,
    vignetteColor: 'rgba(8, 16, 8, 0.62)',
    scanlineAlpha: 0.05,
    ambient: 'motes',
    ambientCount: 24,
    ambientColor: 'rgba(163, 230, 53, 0.28)',
    chromaticOnHit: true,
  },
  echorunner: {
    accent: '#2DD4BF',
    secondary: '#38BDF8',
    glowStrength: 0.56,
    vignetteStrength: 0.36,
    vignetteColor: 'rgba(4, 14, 22, 0.64)',
    scanlineAlpha: 0.045,
    ambient: 'motes',
    ambientCount: 28,
    ambientColor: 'rgba(45, 212, 191, 0.32)',
    chromaticOnHit: true,
  },
  flappybird: {
    accent: '#FACC15',
    secondary: '#38BDF8',
    glowStrength: 0.34,
    vignetteStrength: 0.22,
    vignetteColor: 'rgba(10, 18, 32, 0.48)',
    scanlineAlpha: 0,
    ambient: 'none', // Level renderer draws biome-specific weather
    ambientCount: 0,
    ambientColor: 'rgba(255, 255, 255, 0.3)',
    chromaticOnHit: true,
    organicStyle: true,
  },
  frogger: {
    accent: '#22C55E',
    secondary: '#38BDF8',
    glowStrength: 0.34,
    vignetteStrength: 0.3,
    vignetteColor: 'rgba(6, 16, 12, 0.55)',
    scanlineAlpha: 0.035,
    ambient: 'motes',
    ambientCount: 16,
    ambientColor: 'rgba(134, 239, 172, 0.26)',
    chromaticOnHit: true,
  },
  galaxian: {
    accent: '#A855F7',
    secondary: '#38BDF8',
    glowStrength: 0.62,
    vignetteStrength: 0.42,
    vignetteColor: 'rgba(10, 4, 22, 0.68)',
    scanlineAlpha: 0.055,
    ambient: 'stars',
    ambientCount: 46,
    ambientColor: 'rgba(216, 180, 254, 0.45)',
    chromaticOnHit: true,
  },
  geometrywars: {
    accent: '#06B6D4',
    secondary: '#F43F5E',
    glowStrength: 0.72,
    vignetteStrength: 0.42,
    vignetteColor: 'rgba(4, 10, 20, 0.66)',
    scanlineAlpha: 0.04,
    ambient: 'motes',
    ambientCount: 34,
    ambientColor: 'rgba(34, 211, 238, 0.34)',
    chromaticOnHit: true,
  },
  outrun: {
    accent: '#EC4899',
    secondary: '#FDE047',
    glowStrength: 0.54,
    vignetteStrength: 0.34,
    vignetteColor: 'rgba(18, 6, 24, 0.56)',
    scanlineAlpha: 0.045,
    ambient: 'motes',
    ambientCount: 22,
    ambientColor: 'rgba(244, 114, 182, 0.26)',
    chromaticOnHit: true,
  },
  platformer: {
    accent: '#F97316',
    secondary: '#38BDF8',
    glowStrength: 0.36,
    vignetteStrength: 0.28,
    vignetteColor: 'rgba(12, 10, 18, 0.5)',
    scanlineAlpha: 0.02,
    ambient: 'motes',
    ambientCount: 20,
    ambientColor: 'rgba(253, 186, 116, 0.28)',
    chromaticOnHit: true,
  },
  pong: {
    accent: '#10B981',
    secondary: '#38BDF8',
    glowStrength: 0.54,
    vignetteStrength: 0.36,
    vignetteColor: 'rgba(4, 14, 12, 0.62)',
    scanlineAlpha: 0.05,
    ambient: 'stars',
    ambientCount: 18,
    ambientColor: 'rgba(52, 211, 153, 0.26)',
    chromaticOnHit: false,
  },
  racing: {
    accent: '#EF4444',
    secondary: '#FACC15',
    glowStrength: 0.38,
    vignetteStrength: 0.32,
    vignetteColor: 'rgba(12, 8, 8, 0.58)',
    scanlineAlpha: 0.03,
    ambient: 'motes',
    ambientCount: 18,
    ambientColor: 'rgba(254, 202, 202, 0.24)',
    chromaticOnHit: true,
  },
  invaders: {
    accent: '#F43F5E',
    secondary: '#34D399',
    glowStrength: 0.58,
    vignetteStrength: 0.42,
    vignetteColor: 'rgba(12, 4, 12, 0.68)',
    scanlineAlpha: 0.06,
    ambient: 'stars',
    ambientCount: 42,
    ambientColor: 'rgba(253, 164, 175, 0.38)',
    chromaticOnHit: true,
  },
  towerdefense: {
    accent: '#14B8A6',
    secondary: '#FACC15',
    glowStrength: 0.42,
    vignetteStrength: 0.32,
    vignetteColor: 'rgba(4, 14, 16, 0.58)',
    scanlineAlpha: 0.03,
    ambient: 'motes',
    ambientCount: 22,
    ambientColor: 'rgba(94, 234, 212, 0.26)',
    chromaticOnHit: true,
  },
  shmup: {
    accent: '#E11D48',
    secondary: '#38BDF8',
    glowStrength: 0.68,
    vignetteStrength: 0.42,
    vignetteColor: 'rgba(14, 4, 18, 0.66)',
    scanlineAlpha: 0.05,
    ambient: 'stars',
    ambientCount: 52,
    ambientColor: 'rgba(251, 113, 133, 0.42)',
    chromaticOnHit: true,
  },
};

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  maxAge: number;
  color: string;
  kind: VfxKind;
  gravity: number;
  drag: number;
  angle: number;
  spin: number;
  additive: boolean;
}

interface RingSlot {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  age: number;
  maxAge: number;
  color: string;
  lineWidth: number;
}

interface CalloutSlot {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  age: number;
  maxAge: number;
  scale: number;
}

interface TrailSlot {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  color: string;
  age: number;
  maxAge: number;
  angle: number;
}

interface AmbientSeed {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  alpha: number;
}

const PARTICLE_CAP = 320;
const RING_CAP = 32;
const CALLOUT_CAP = 24;
const TRAIL_CAP = 48;
const AMBIENT_CAP = 64;

/**
 * Deterministic PRNG for purely visual particles so VFX never consumes
 * gameplayRandom state and never breaks simulation determinism/rollback.
 */
function nextVisualRand(state: { s: number }): number {
  state.s = (state.s * 1664525 + 1013904223) >>> 0;
  return state.s / 4294967296;
}

/**
 * Zero-GC pooled visual effects engine for Canvas2D arcade games.
 * All particles, shockwave rings, trails, and floating callouts live in fixed
 * ring buffers updated in place. Never touches gameplayRandom.
 */
export class VfxEngine {
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  private rings: RingSlot[] = [];
  private ringCursor = 0;

  private callouts: CalloutSlot[] = [];
  private calloutCursor = 0;

  private trails: TrailSlot[] = [];
  private trailCursor = 0;

  private ambientSeeds: AmbientSeed[] = [];
  private rng = { s: 0x9e3779b9 };

  private trauma = 0;
  private shakeX = 0;
  private shakeY = 0;
  private flashAlpha = 0;
  private flashColor = '#FFFFFF';
  private hitstopTimer = 0;
  private elapsed = 0;
  private speedlineAlpha = 0;
  private pulseGlow = 0;

  private glowCache = new Map<string, HTMLCanvasElement>();
  private scanlinePatternCanvas: HTMLCanvasElement | null = null;

  constructor(seed = 0x51a7c21d) {
    this.rng.s = seed >>> 0 || 1;
    for (let i = 0; i < PARTICLE_CAP; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        age: 0,
        maxAge: 0.4,
        color: '#FFFFFF',
        kind: 'spark',
        gravity: 0,
        drag: 0.96,
        angle: 0,
        spin: 0,
        additive: false,
      });
    }
    for (let i = 0; i < RING_CAP; i++) {
      this.rings.push({
        active: false,
        x: 0,
        y: 0,
        radius: 6,
        maxRadius: 48,
        age: 0,
        maxAge: 0.35,
        color: '#FFFFFF',
        lineWidth: 2,
      });
    }
    for (let i = 0; i < CALLOUT_CAP; i++) {
      this.callouts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -55,
        text: '',
        color: '#FFFFFF',
        age: 0,
        maxAge: 0.85,
        scale: 1,
      });
    }
    for (let i = 0; i < TRAIL_CAP; i++) {
      this.trails.push({
        active: false,
        x: 0,
        y: 0,
        radius: 10,
        color: '#FFFFFF',
        age: 0,
        maxAge: 0.25,
        angle: 0,
      });
    }
    for (let i = 0; i < AMBIENT_CAP; i++) {
      this.ambientSeeds.push({
        x: nextVisualRand(this.rng),
        y: nextVisualRand(this.rng),
        vx: (nextVisualRand(this.rng) - 0.5) * 0.03,
        vy: 0.015 + nextVisualRand(this.rng) * 0.06,
        size: 1 + nextVisualRand(this.rng) * 2.1,
        phase: nextVisualRand(this.rng) * Math.PI * 2,
        alpha: 0.25 + nextVisualRand(this.rng) * 0.55,
      });
    }
  }

  public reset(): void {
    for (let i = 0; i < this.particles.length; i++) this.particles[i].active = false;
    for (let i = 0; i < this.rings.length; i++) this.rings[i].active = false;
    for (let i = 0; i < this.callouts.length; i++) this.callouts[i].active = false;
    for (let i = 0; i < this.trails.length; i++) this.trails[i].active = false;
    this.trauma = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.flashAlpha = 0;
    this.hitstopTimer = 0;
    this.speedlineAlpha = 0;
    this.pulseGlow = 0;
  }

  public getActiveCount(): number {
    let n = 0;
    for (let i = 0; i < this.particles.length; i++) if (this.particles[i].active) n++;
    for (let i = 0; i < this.rings.length; i++) if (this.rings[i].active) n++;
    for (let i = 0; i < this.callouts.length; i++) if (this.callouts[i].active) n++;
    for (let i = 0; i < this.trails.length; i++) if (this.trails[i].active) n++;
    return n;
  }

  public getShakeOffset(): { x: number; y: number; trauma: number } {
    return { x: this.shakeX, y: this.shakeY, trauma: this.trauma };
  }

  public getHitstop(): number {
    return this.hitstopTimer;
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, Math.max(this.trauma, this.trauma + amount));
  }

  public flash(color = '#FFFFFF', alpha = 0.28): void {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, Math.min(0.65, alpha));
  }

  public triggerHitstop(duration: number): void {
    this.hitstopTimer = Math.max(this.hitstopTimer, Math.min(0.12, duration));
  }

  public triggerPulseGlow(amount = 0.65): void {
    this.pulseGlow = Math.max(this.pulseGlow, Math.min(1, amount));
  }

  public setSpeedlines(alpha: number): void {
    this.speedlineAlpha = Math.max(0, Math.min(1, alpha));
  }

  public setVisualSeed(seed: number): void {
    this.rng.s = (seed >>> 0) || 1;
  }

  public burst(
    x: number,
    y: number,
    color: string,
    count = 10,
    opts?: {
      kind?: VfxKind;
      speedMin?: number;
      speedMax?: number;
      sizeMin?: number;
      sizeMax?: number;
      maxAge?: number;
      gravity?: number;
      drag?: number;
      angleCenter?: number;
      angleSpread?: number;
      additive?: boolean;
    },
  ): void {
    const kind = opts?.kind ?? 'spark';
    const speedMin = opts?.speedMin ?? 55;
    const speedMax = opts?.speedMax ?? 220;
    const sizeMin = opts?.sizeMin ?? 2;
    const sizeMax = opts?.sizeMax ?? 4.8;
    const maxAge = opts?.maxAge ?? 0.45;
    const gravity = opts?.gravity ?? (kind === 'feather' ? 120 : kind === 'shard' ? 320 : 0);
    const drag = opts?.drag ?? (kind === 'feather' ? 0.91 : 0.95);
    const angleCenter = opts?.angleCenter ?? 0;
    const angleSpread = opts?.angleSpread ?? Math.PI * 2;
    const additive = opts?.additive ?? (kind === 'spark' || kind === 'ember');

    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_CAP;

      const angle = angleCenter + (nextVisualRand(this.rng) - 0.5) * angleSpread;
      const spd = speedMin + nextVisualRand(this.rng) * (speedMax - speedMin);
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.vx = Math.cos(angle) * spd;
      slot.vy = Math.sin(angle) * spd;
      slot.size = sizeMin + nextVisualRand(this.rng) * (sizeMax - sizeMin);
      slot.age = 0;
      slot.maxAge = maxAge * (0.65 + nextVisualRand(this.rng) * 0.7);
      slot.color = color;
      slot.kind = kind;
      slot.gravity = gravity;
      slot.drag = drag;
      slot.angle = angle;
      slot.spin = (nextVisualRand(this.rng) - 0.5) * 10;
      slot.additive = additive;
    }
  }

  public ring(
    x: number,
    y: number,
    color: string,
    maxRadius = 56,
    maxAge = 0.34,
    lineWidth = 3,
  ): void {
    const slot = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % RING_CAP;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.radius = 6;
    slot.maxRadius = maxRadius;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.color = color;
    slot.lineWidth = lineWidth;
  }

  public floatText(
    x: number,
    y: number,
    text: string,
    color = '#FACC15',
    scale = 1,
    maxAge = 0.9,
  ): void {
    const slot = this.callouts[this.calloutCursor];
    this.calloutCursor = (this.calloutCursor + 1) % CALLOUT_CAP;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vy = -58 - scale * 16;
    slot.text = text;
    slot.color = color;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.scale = scale;
  }

  public trail(x: number, y: number, color: string, radius = 12, maxAge = 0.22, angle = 0): void {
    const slot = this.trails[this.trailCursor];
    this.trailCursor = (this.trailCursor + 1) % TRAIL_CAP;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.radius = radius;
    slot.color = color;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.angle = angle;
  }

  public update(dt: number): void {
    const clamped = Math.min(0.05, Math.max(0, dt));
    this.elapsed += clamped;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - clamped);
    }

    // Decaying trauma^2 camera shake
    if (this.trauma > 0) {
      const mag = this.trauma * this.trauma * 13;
      this.shakeX = Math.sin(this.elapsed * 93) * mag;
      this.shakeY = Math.cos(this.elapsed * 77 + 1.3) * mag;
      this.trauma = Math.max(0, this.trauma - clamped * 2.4);
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }

    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - clamped * 2.1);
    }
    if (this.pulseGlow > 0) {
      this.pulseGlow = Math.max(0, this.pulseGlow - clamped * 2.4);
    }
    if (this.speedlineAlpha > 0) {
      this.speedlineAlpha = Math.max(0, this.speedlineAlpha - clamped * 2.2);
    }

    const dragPow = clamped * 60;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += clamped;
      if (p.age >= p.maxAge) {
        p.active = false;
        continue;
      }
      const d = Math.pow(p.drag, dragPow);
      p.vx *= d;
      p.vy = p.vy * d + p.gravity * clamped;
      if (p.kind === 'feather') {
        p.vx += Math.sin(this.elapsed * 9 + i) * 18 * clamped;
      }
      p.x += p.vx * clamped;
      p.y += p.vy * clamped;
      p.angle += p.spin * clamped;
    }

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.age += clamped;
      if (r.age >= r.maxAge) {
        r.active = false;
        continue;
      }
      const t = 1 - Math.pow(1 - r.age / r.maxAge, 2.5);
      r.radius = 6 + (r.maxRadius - 6) * t;
    }

    for (let i = 0; i < this.callouts.length; i++) {
      const c = this.callouts[i];
      if (!c.active) continue;
      c.age += clamped;
      if (c.age >= c.maxAge) {
        c.active = false;
        continue;
      }
      c.y += c.vy * clamped;
      c.vy *= Math.pow(0.92, dragPow);
    }

    for (let i = 0; i < this.trails.length; i++) {
      const tr = this.trails[i];
      if (!tr.active) continue;
      tr.age += clamped;
      if (tr.age >= tr.maxAge) {
        tr.active = false;
      }
    }
  }

  private getGlowSprite(color: string): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const cached = this.glowCache.get(color);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    if (!g) return null;
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, color);
    grad.addColorStop(0.35, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.72;
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    this.glowCache.set(color, c);
    return c;
  }

  private getScanlineCanvas(): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    if (this.scanlinePatternCanvas) return this.scanlinePatternCanvas;
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 4;
    const g = c.getContext('2d');
    if (!g) return null;
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(0, 0, 4, 1);
    this.scanlinePatternCanvas = c;
    return c;
  }

  public renderWorldEffects(ctx: CanvasRenderingContext2D): void {
    // 1. Afterimage trails
    for (let i = 0; i < this.trails.length; i++) {
      const tr = this.trails[i];
      if (!tr.active) continue;
      const t = 1 - tr.age / tr.maxAge;
      ctx.save();
      ctx.globalAlpha = t * 0.42;
      ctx.translate(tr.x, tr.y);
      ctx.rotate(tr.angle);
      ctx.fillStyle = tr.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, tr.radius * (0.75 + t * 0.45), tr.radius * 0.55 * t, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Expanding shockwave rings
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      const t = 1 - r.age / r.maxAge;
      ctx.save();
      ctx.globalAlpha = t * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1, r.lineWidth * t);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Particles (normal pass then additive spark pass)
    for (let pass = 0; pass < 2; pass++) {
      const wantAdditive = pass === 1;
      ctx.save();
      if (wantAdditive) ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (!p.active || p.additive !== wantAdditive) continue;
        const t = 1 - p.age / p.maxAge;
        ctx.globalAlpha = Math.max(0, Math.min(1, t));
        ctx.fillStyle = p.color;

        if (p.kind === 'spark') {
          const speed = Math.hypot(p.vx, p.vy);
          const len = Math.max(p.size, Math.min(18, speed * 0.045));
          const a = Math.atan2(p.vy, p.vx);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(a);
          ctx.fillRect(-len * 0.6, -p.size * 0.28, len, Math.max(1.4, p.size * 0.56));
          ctx.restore();
        } else if (p.kind === 'feather') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 1.65, p.size * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.kind === 'shard') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.beginPath();
          ctx.moveTo(p.size * 1.5, 0);
          ctx.lineTo(-p.size * 0.9, p.size * 0.8);
          ctx.lineTo(-p.size * 0.5, -p.size * 0.9);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (p.kind === 'bubble') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.7 + (1 - t) * 0.5), 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.35 + t * 0.65), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 4. Floating callouts (score/trick/combo popups)
    for (let i = 0; i < this.callouts.length; i++) {
      const c = this.callouts[i];
      if (!c.active) continue;
      const p = c.age / c.maxAge;
      const alpha = p < 0.7 ? 1 : Math.max(0, 1 - (p - 0.7) / 0.3);
      const pop = p < 0.14 ? 0.65 + (p / 0.14) * 0.5 : 1.15 - Math.min(0.15, (p - 0.14) * 0.4);
      const fontSize = Math.round(14 * c.scale * pop);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(8, 10, 16, 0.9)';
      ctx.strokeText(c.text, c.x, c.y);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }
  }

  public renderAmbient(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    profile: VfxThemeProfile,
  ): void {
    if (profile.ambient === 'none' || profile.ambientCount <= 0) return;
    const count = Math.min(AMBIENT_CAP, profile.ambientCount);
    ctx.save();
    ctx.fillStyle = profile.ambientColor;
    for (let i = 0; i < count; i++) {
      const seed = this.ambientSeeds[i];
      if (profile.ambient === 'stars') {
        const px = seed.x * w;
        const py = ((seed.y * h + this.elapsed * (6 + seed.size * 6)) % h + h) % h;
        const twinkle = 0.45 + 0.55 * Math.sin(this.elapsed * (2 + seed.size) + seed.phase);
        ctx.globalAlpha = seed.alpha * twinkle;
        ctx.fillRect(px, py, seed.size * 0.95, seed.size * 0.95);
      } else {
        const px = ((seed.x * w + Math.sin(this.elapsed * 0.7 + seed.phase) * 28) % w + w) % w;
        const py = ((seed.y * h - this.elapsed * (12 + seed.vy * 180)) % h + h) % h;
        ctx.globalAlpha = seed.alpha * (0.6 + 0.4 * Math.sin(this.elapsed * 3 + seed.phase));
        ctx.beginPath();
        ctx.arc(px, py, seed.size * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  public renderScreenPostFx(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    profile: VfxThemeProfile,
  ): void {
    // 1. Speed lines (dash / turbo / boost)
    if (this.speedlineAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = this.speedlineAlpha * 0.55;
      ctx.strokeStyle = profile.secondary;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 14; i++) {
        const y = ((i * 41 + this.elapsed * 600) % h);
        const x = ((i * 197 + this.elapsed * 1400) % (w + 180)) - 120;
        ctx.moveTo(x, y);
        ctx.lineTo(x + 70 + (i % 3) * 28, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 2. Reactive corner glow bloom when scoring/hitting
    if (this.pulseGlow > 0.01 && profile.glowStrength > 0.05) {
      const sprite = this.getGlowSprite(profile.accent);
      if (sprite) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = this.pulseGlow * profile.glowStrength * 0.45;
        ctx.drawImage(sprite, -80, -80, 260, 260);
        ctx.drawImage(sprite, w - 180, -80, 260, 260);
        ctx.drawImage(sprite, -80, h - 180, 260, 260);
        ctx.drawImage(sprite, w - 180, h - 180, 260, 260);
        ctx.restore();
      }
    }

    // 3. Soft atmospheric vignette
    if (profile.vignetteStrength > 0.01) {
      const vg = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        Math.min(w, h) * 0.34,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.72,
      );
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, profile.vignetteColor);
      ctx.save();
      ctx.globalAlpha = profile.vignetteStrength * (1 + this.trauma * 0.35);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // 4. Subtle CRT scanline sheen on arcade/neon games only
    if (profile.scanlineAlpha > 0.005) {
      const scanCanvas = this.getScanlineCanvas();
      if (scanCanvas) {
        const pattern = ctx.createPattern(scanCanvas, 'repeat');
        if (pattern) {
          ctx.save();
          ctx.globalAlpha = profile.scanlineAlpha * 2.1;
          ctx.fillStyle = pattern;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }
      }
    }

    // 5. Chromatic edge flash on heavy hits (non-organic games)
    if (profile.chromaticOnHit && this.trauma > 0.25) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(0.22, (this.trauma - 0.25) * 0.32);
      ctx.strokeStyle = '#FF3366';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.restore();
    }

    // 6. Full-screen impact flash overlay
    if (this.flashAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}

/** Shared helper for drawing a fast cached radial glow sprite in any game. */
export function drawFastGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha = 0.55,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, radius * 0.05, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
