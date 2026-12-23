import {
  ASTEROIDS_SHAPES,
  type AsteroidVariant,
  type AsteroidsLevelSpec,
} from '../asteroidsLevels';
import {
  HybridShapeRegistry,
  drawGlowOrb,
  drawNeonShape,
  drawShieldBubble,
  drawWarpLines,
  renderSpaceParallaxLayers,
  type VisualThemePack,
} from '../sharedVisuals';
import {
  buildThemeAtmosphere,
  computeAsteroidCraterSeeds,
  computeShipVisualState,
  computeTransitionSweep,
  getCachedNoiseTexture,
  getCachedPaperTexture,
  hashUnit,
  type BulletTrailSample,
  type DashGhost,
  type DynamicCameraState,
  type ScorchDecal,
  type ThemeAtmosphere,
  type TrailPoint,
} from './asteroidsFx';

export interface AsteroidsRenderActor {
  id?: number;
  x: number;
  y: number;
  rotation: number;
  radius: number;
  vertices?: number[];
  tier?: number;
  variant?: AsteroidVariant;
  hp?: number;
  maxHp?: number;
  owner?: 'player' | 'enemy';
  kind?: string;
  fireTelegraph?: number;
}

export interface AsteroidsRenderState {
  width: number;
  height: number;
  tick: number;
  elapsed: number;
  level: AsteroidsLevelSpec;
  theme: VisualThemePack;
  camX: number;
  camY: number;
  isTitle: boolean;
  isPlaying: boolean;
  ship: AsteroidsRenderActor | null;
  shipVisible: boolean;
  shipAlpha?: number;
  shipThrusting: boolean;
  shipDashTimer: number;
  shipShieldTimer: number;
  shipSpeedRatio: number;
  shipTurnDir?: number;
  shipRecoil?: number;
  muzzleFlash?: number;
  heat: number; // 0..100
  overheated: boolean;
  energy: number; // 0..100
  comboCount: number;
  comboMult: number;
  lives: number;
  maxLives: number;
  bannerText: string;
  bannerSub: string;
  bannerTimer: number;
  solarPulseAlpha: number;
  asteroids: AsteroidsRenderActor[];
  bullets: AsteroidsRenderActor[];
  ufos: AsteroidsRenderActor[];
  mines: AsteroidsRenderActor[];
  powerups: AsteroidsRenderActor[];
  boss: (AsteroidsRenderActor & { name: string; ghostHp?: number; telegraph?: number; aimAngle?: number }) | null;
  shipClipFrame: number;
  decals?: ScorchDecal[];
  shipTrail?: TrailPoint[];
  dashGhosts?: DashGhost[];
  bulletTrails?: BulletTrailSample[];
  camera?: DynamicCameraState;
  transitionTimer?: number;
  transitionDuration?: number;
}

// #5 Hybrid sprite-or-procedural registry (guarantees zero invisible shapes)
export const asteroidsShapeRegistry = new HybridShapeRegistry<CanvasRenderingContext2D>();

function drawShipShape(
  ctx: CanvasRenderingContext2D,
  size: number,
  theme: VisualThemePack,
  elapsed: number,
): void {
  // Subtle figure-ground separation silhouette (#18)
  ctx.save();
  ctx.fillStyle = theme.organic ? 'rgba(239, 230, 210, 0.55)' : 'rgba(2, 6, 23, 0.6)';
  ctx.beginPath();
  ctx.moveTo(size * 1.38, 0);
  ctx.lineTo(-size * 1.0, -size * 0.96);
  ctx.lineTo(-size * 0.5, 0);
  ctx.lineTo(-size * 1.0, size * 0.96);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawNeonShape(
    ctx,
    elapsed * 60,
    theme.shipStroke,
    theme.shipFill,
    theme.shipCore,
    theme.organic,
    (g, sx, sy) => {
      g.moveTo(size * 1.28 * sx, 0);
      g.lineTo(-size * 0.15 * sx, -size * 0.38 * sy);
      g.lineTo(-size * 0.92 * sx, -size * 0.86 * sy);
      g.lineTo(-size * 0.6 * sx, -size * 0.24 * sy);
      g.lineTo(-size * 0.44 * sx, 0);
      g.lineTo(-size * 0.6 * sx, size * 0.24 * sy);
      g.lineTo(-size * 0.92 * sx, size * 0.86 * sy);
      g.lineTo(-size * 0.15 * sx, size * 0.38 * sy);
      g.closePath();
    },
    (g) => {
      g.moveTo(size * 0.62, 0);
      g.lineTo(-size * 0.08, -size * 0.24);
      g.lineTo(-size * 0.24, 0);
      g.lineTo(-size * 0.08, size * 0.24);
      g.closePath();
    },
  );

  // Wing panel detailing & directional specular cockpit glint (#7, #8)
  ctx.save();
  ctx.strokeStyle = theme.shipCore;
  ctx.globalAlpha = theme.organic ? 0.5 : 0.72;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(size * 0.35, -size * 0.14);
  ctx.lineTo(-size * 0.72, -size * 0.64);
  ctx.moveTo(size * 0.35, size * 0.14);
  ctx.lineTo(-size * 0.72, size * 0.64);
  ctx.stroke();

  // Wingtip nav lights
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = theme.volatileColor;
  ctx.beginPath();
  ctx.arc(-size * 0.82, -size * 0.72, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = theme.shieldColor;
  ctx.beginPath();
  ctx.arc(-size * 0.82, size * 0.72, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Cockpit glass reflection
  ctx.fillStyle = '#FFFFFF';
  ctx.globalAlpha = theme.organic ? 0.4 : 0.78;
  ctx.beginPath();
  ctx.ellipse(size * 0.24, -size * 0.08, size * 0.2, size * 0.07, -0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

for (const shape of ASTEROIDS_SHAPES) {
  asteroidsShapeRegistry.registerProcedural(shape, (ctx, size, theme, elapsed) => {
    if (shape === 'ship') {
      drawShipShape(ctx, size, theme, elapsed);
    } else if (shape === 'ufo' || shape === 'boss') {
      const col = theme.enemyColor;
      drawNeonShape(
        ctx,
        elapsed * 60,
        col,
        theme.organic ? 'rgba(124,45,18,0.28)' : 'rgba(244,63,94,0.24)',
        theme.shipCore,
        theme.organic,
        (g, sx, sy) => {
          g.ellipse(0, 0, size * sx, size * 0.4 * sy, 0, 0, Math.PI * 2);
        },
        (g) => {
          g.ellipse(0, -size * 0.24, size * 0.46, size * 0.28, 0, 0, Math.PI * 2);
        },
      );
      // Specular glass highlight on saucer dome
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.globalAlpha = theme.organic ? 0.35 : 0.65;
      ctx.beginPath();
      ctx.ellipse(-size * 0.14, -size * 0.32, size * 0.18, size * 0.08, -0.3, 0, Math.PI * 2);
      ctx.fill();
      // Undercarriage shadow rim
      ctx.strokeStyle = 'rgba(0,0,0,0.38)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, size * 0.08, size * 0.78, size * 0.22, 0, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.restore();
    } else if (shape === 'mine') {
      drawGlowOrb(ctx, 0, 0, size * 0.5, theme.volatileColor, theme.shipCore, theme.organic);
    } else {
      ctx.strokeStyle = theme.rockLargeStroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, size, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

function variantStroke(variant: AsteroidVariant, tier: number, theme: VisualThemePack): string {
  if (variant === 'crystal') return theme.crystalColor;
  if (variant === 'metal') return theme.metalColor;
  if (variant === 'volatile') return theme.volatileColor;
  if (variant === 'swarm') return theme.secondary;
  return tier >= 3 ? theme.rockLargeStroke : tier === 2 ? theme.rockMedStroke : theme.rockSmallStroke;
}

function drawAtmosphericDecor(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  s: AsteroidsRenderState,
  atm: ThemeAtmosphere,
): void {
  const { theme, elapsed, camX, camY } = s;

  // Distant celestial light source (sun / crimson sun in Sumi-e / low dusk sun) (#1)
  const sunX = W * atm.sunXRatio - camX * 0.025;
  const sunY = H * atm.sunYRatio - camY * 0.025;
  ctx.save();
  if (theme.organic) {
    // Woodblock-inspired crisp haloed disc
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = atm.sunColor;
    ctx.beginPath();
    ctx.arc(sunX, sunY, atm.sunRadius * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = theme.id === 'sumi-e' ? 0.26 : 0.32;
    ctx.beginPath();
    ctx.arc(sunX, sunY, atm.sunRadius, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const corona = ctx.createRadialGradient(sunX, sunY, atm.sunRadius * 0.15, sunX, sunY, atm.sunRadius * 3.8);
    corona.addColorStop(0, atm.sunColor);
    corona.addColorStop(0.28, `${atm.sunColor}55`);
    corona.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.42 + (s.solarPulseAlpha * 0.35);
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(sunX, sunY, atm.sunRadius * 3.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Bright delicate 4-point diamond diffraction star flares (#10)
  ctx.save();
  ctx.fillStyle = theme.organic ? atm.starTintWarm : '#FFFFFF';
  for (let i = 0; i < 6; i++) {
    const sx = (((hashUnit(701, i) * W - camX * 0.06) % W) + W) % W;
    const sy = (((hashUnit(702, i) * H - camY * 0.06) % H) + H) % H;
    const tw = 0.28 + 0.72 * Math.abs(Math.sin(elapsed * (1.1 + i * 0.23) + i * 2.1));
    const len = 4.5 + tw * 5.5;
    const w = 0.7 + tw * 0.8;
    ctx.globalAlpha = (theme.organic ? 0.12 : 0.42) * tw;
    ctx.beginPath();
    ctx.moveTo(sx, sy - len);
    ctx.quadraticCurveTo(sx + w * 0.35, sy - w * 0.35, sx + len, sy);
    ctx.quadraticCurveTo(sx + w * 0.35, sy + w * 0.35, sx, sy + len);
    ctx.quadraticCurveTo(sx - w * 0.35, sy + w * 0.35, sx - len, sy);
    ctx.quadraticCurveTo(sx - w * 0.35, sy - w * 0.35, sx, sy - len);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Diagonal drifting shooting stars / comets (#4, #10)
  ctx.save();
  for (let i = 0; i < atm.cometCount; i++) {
    const period = 9.5 + i * 4.7;
    const t = (elapsed + i * 4.3) % period;
    if (t > 2.1) continue;
    const p = t / 2.1;
    const startX = W * (0.2 + i * 0.48) + 80;
    const startY = -30 + i * 90;
    const cx = startX - p * (W * 0.65);
    const cy = startY + p * (H * 0.52);
    const alpha = Math.sin(p * Math.PI) * (theme.organic ? 0.34 : 0.7);
    const tailLen = 58 + i * 18;
    const grad = ctx.createLinearGradient(cx, cy, cx + tailLen, cy - tailLen * 0.58);
    grad.addColorStop(0, theme.organic ? atm.starTintWarm : '#FFFFFF');
    grad.addColorStop(0.35, theme.secondary);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = grad;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + tailLen, cy - tailLen * 0.58);
    ctx.stroke();
    ctx.fillStyle = theme.organic ? atm.starTintWarm : '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, cy, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Distant atmospheric fog veil separating background from gameplay plane (#3, #18)
  ctx.save();
  const fog = ctx.createLinearGradient(0, 0, 0, H);
  fog.addColorStop(0, 'rgba(0,0,0,0)');
  fog.addColorStop(0.6, atm.fogColor);
  fog.addColorStop(1, atm.fogColor);
  ctx.globalAlpha = atm.fogAlpha;
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // Biome color-grading tint (#2)
  if (atm.gradeAlpha > 0.005) {
    ctx.save();
    ctx.fillStyle = atm.gradeColor;
    ctx.globalAlpha = atm.gradeAlpha;
    if (!theme.organic) ctx.globalCompositeOperation = 'screen';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // Theme-matched drifting ambient motes (#4)
  ctx.save();
  for (let i = 0; i < atm.moteCount; i++) {
    const speedX = (atm.moteKind === 'ember' ? -14 : atm.moteKind === 'ice' ? 10 : -8) * (0.5 + hashUnit(801, i));
    const speedY = (atm.moteKind === 'ember' ? -22 : atm.moteKind === 'ink' ? 14 : 6) * (0.5 + hashUnit(802, i));
    const x = (((hashUnit(803, i) * W + elapsed * speedX - camX * 0.2) % W) + W) % W;
    const y = (((hashUnit(804, i) * H + elapsed * speedY - camY * 0.2) % H) + H) % H;
    const pulse = 0.4 + 0.6 * Math.sin(elapsed * 2 + i * 1.3);
    const sz = 1.2 + hashUnit(805, i) * 2.2;
    ctx.globalAlpha = (theme.organic ? 0.26 : 0.34) * pulse;
    if (atm.moteKind === 'ice') {
      ctx.fillStyle = atm.starTintCool;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4 + elapsed * 0.4 + i);
      ctx.fillRect(-sz * 0.7, -sz * 0.7, sz * 1.4, sz * 1.4);
      ctx.restore();
    } else if (atm.moteKind === 'ember') {
      ctx.fillStyle = i % 2 === 0 ? theme.accent : '#FB7185';
      ctx.beginPath();
      ctx.arc(x, y, sz * 0.75, 0, Math.PI * 2);
      ctx.fill();
    } else if (atm.moteKind === 'ink') {
      ctx.fillStyle = i % 4 === 0 ? theme.accent : theme.starColor;
      ctx.beginPath();
      ctx.ellipse(x, y, sz * 1.2, sz * 0.65, elapsed * 0.5 + i, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = i % 2 === 0 ? atm.starTintCool : atm.starTintWarm;
      ctx.beginPath();
      ctx.arc(x, y, sz * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawDecals(ctx: CanvasRenderingContext2D, decals: ScorchDecal[] | undefined, organic: boolean): void {
  if (!decals) return;
  for (const d of decals) {
    if (!d.active) continue;
    const t = d.age / d.maxAge;
    const alpha = Math.max(0, (1 - t) * (1 - t)) * (d.kind === 'boss' ? 0.55 : organic ? 0.32 : 0.38);
    if (alpha <= 0.01) continue;

    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rotation);
    ctx.globalAlpha = alpha;

    if (d.kind === 'ink') {
      // Sumi-e brush splatter ring
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, d.radius * 0.9, d.radius * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 4; i++) {
        const a = hashUnit(d.seed, i * 2) * Math.PI * 2;
        const dist = d.radius * (0.85 + hashUnit(d.seed, i * 2 + 1) * 0.55);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, 1.5 + hashUnit(d.seed, i + 9) * 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (d.kind === 'crystal') {
      // Crystalline dust shards
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + hashUnit(d.seed, i);
        const r0 = d.radius * 0.25;
        const r1 = d.radius * (0.8 + t * 0.45);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
      }
    } else {
      // Scorch blast halo & radial fractures
      const g = ctx.createRadialGradient(0, 0, d.radius * 0.1, 0, 0, d.radius);
      g.addColorStop(0, d.color);
      g.addColorStop(0.45, 'rgba(15,23,42,0.28)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = d.color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius * (0.55 + t * 0.55), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawShipTrailAndGhosts(
  ctx: CanvasRenderingContext2D,
  trail: TrailPoint[] | undefined,
  ghosts: DashGhost[] | undefined,
  theme: VisualThemePack,
): void {
  if (trail) {
    ctx.save();
    for (const pt of trail) {
      if (!pt.active) continue;
      const life = Math.max(0, 1 - pt.age / pt.maxAge);
      ctx.globalAlpha = life * (theme.organic ? 0.26 : 0.48);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.width * life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (ghosts) {
    ctx.save();
    for (const g of ghosts) {
      if (!g.active) continue;
      const life = Math.max(0, 1 - g.age / g.maxAge);
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.rotation);
      ctx.globalAlpha = life * 0.45;
      ctx.strokeStyle = g.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      const s = 13.5 * (1 + (1 - life) * 0.14);
      ctx.moveTo(s * 1.28, 0);
      ctx.lineTo(-s * 0.92, -s * 0.86);
      ctx.lineTo(-s * 0.44, 0);
      ctx.lineTo(-s * 0.92, s * 0.86);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
}

function drawBulletTrails(ctx: CanvasRenderingContext2D, samples: BulletTrailSample[] | undefined, organic: boolean): void {
  if (!samples) return;
  ctx.save();
  if (!organic) ctx.globalCompositeOperation = 'lighter';
  for (const b of samples) {
    if (b.age >= b.maxAge) continue;
    const life = Math.max(0, 1 - b.age / b.maxAge);
    ctx.globalAlpha = life * (organic ? 0.34 : 0.56);
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, (b.owner === 'enemy' ? 3.2 : 2.3) * life, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function traceAsteroidPolygon(ctx: CanvasRenderingContext2D, verts: number[], radius: number): void {
  ctx.beginPath();
  for (let i = 0; i < verts.length; i++) {
    const ang = (i / verts.length) * Math.PI * 2;
    const r = radius * verts[i];
    const px = Math.cos(ang) * r;
    const py = Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawDetailedAsteroid(
  ctx: CanvasRenderingContext2D,
  a: AsteroidsRenderActor,
  theme: VisualThemePack,
  atm: ThemeAtmosphere,
  elapsed: number,
): void {
  const variant: AsteroidVariant = a.variant ?? 'rock';
  const tier = a.tier ?? 3;
  const stroke = variantStroke(variant, tier, theme);
  const verts = a.vertices ?? [1, 0.9, 1.05, 0.85, 1, 0.95, 1.08, 0.88];
  const seed = (a.id ?? Math.round(a.radius * 37 + verts[0] * 1000)) | 0;

  ctx.save();
  ctx.translate(a.x, a.y);

  // Subtle ambient halo for special threats (#1, #18)
  if (!theme.organic && (variant === 'volatile' || variant === 'crystal')) {
    const pulse = variant === 'volatile' ? 0.22 + 0.16 * Math.sin(elapsed * 8 + seed) : 0.16;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const aura = ctx.createRadialGradient(0, 0, a.radius * 0.2, 0, 0, a.radius * 1.65);
    aura.addColorStop(0, variant === 'volatile' ? theme.volatileColor : theme.crystalColor);
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = pulse;
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, a.radius * 1.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Contact rim shadow offset opposite global light vector (#1)
  ctx.save();
  ctx.rotate(a.rotation);
  traceAsteroidPolygon(ctx, verts, a.radius);

  // Base fill
  ctx.fillStyle =
    variant === 'crystal'
      ? (theme.organic ? 'rgba(15, 118, 110, 0.28)' : 'rgba(56, 189, 248, 0.24)')
      : variant === 'metal'
        ? (theme.organic ? 'rgba(68, 64, 60, 0.42)' : 'rgba(71, 85, 105, 0.72)')
        : variant === 'swarm'
          ? (theme.organic ? 'rgba(41, 37, 36, 0.28)' : 'rgba(30, 58, 138, 0.46)')
          : theme.rockFill;
  ctx.fill();

  // Clip inside silhouette for directional cel-shading, craters & bevels (#7, #9)
  ctx.save();
  ctx.clip();

  // Un-rotate lighting vector so light stays consistent in world space
  ctx.rotate(-a.rotation);
  const lx = atm.lightDirX * a.radius * 0.65;
  const ly = atm.lightDirY * a.radius * 0.65;
  const shade = ctx.createLinearGradient(lx, ly, -lx, -ly);
  if (theme.organic) {
    shade.addColorStop(0, 'rgba(255,252,240,0.22)');
    shade.addColorStop(0.5, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(28,25,23,0.34)');
  } else {
    shade.addColorStop(0, variant === 'crystal' ? 'rgba(224,242,254,0.42)' : 'rgba(255,255,255,0.22)');
    shade.addColorStop(0.52, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(2,6,23,0.58)');
  }
  ctx.fillStyle = shade;
  ctx.fillRect(-a.radius * 1.4, -a.radius * 1.4, a.radius * 2.8, a.radius * 2.8);
  ctx.rotate(a.rotation);

  // Variant-specific internal artwork
  if (variant === 'rock') {
    const craters = computeAsteroidCraterSeeds(seed, tier);
    for (const c of craters) {
      const cx = c.x * a.radius;
      const cy = c.y * a.radius;
      const cr = c.r * a.radius;
      ctx.fillStyle = theme.organic ? 'rgba(28,25,23,0.22)' : 'rgba(2,6,23,0.42)';
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(cx + 0.8, cy + 0.8, cr * 0.92, 0.2, Math.PI * 1.15);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  } else if (variant === 'crystal') {
    ctx.strokeStyle = theme.shipCore;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -a.radius * 0.95);
    ctx.lineTo(a.radius * 0.42, 0);
    ctx.lineTo(0, a.radius * 0.95);
    ctx.lineTo(-a.radius * 0.42, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.26)';
    ctx.beginPath();
    ctx.moveTo(0, -a.radius * 0.9);
    ctx.lineTo(a.radius * 0.35, -a.radius * 0.05);
    ctx.lineTo(-a.radius * 0.1, a.radius * 0.1);
    ctx.closePath();
    ctx.fill();
  } else if (variant === 'metal') {
    // Armor plate seam & corner rivets
    ctx.strokeStyle = theme.organic ? 'rgba(28,25,23,0.45)' : 'rgba(226,232,240,0.38)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-a.radius, 0);
    ctx.lineTo(a.radius, 0);
    ctx.moveTo(0, -a.radius);
    ctx.lineTo(0, a.radius * 0.4);
    ctx.stroke();
    ctx.fillStyle = theme.shipCore;
    ctx.globalAlpha = 0.55;
    for (let r = 0; r < 4; r++) {
      const ra = (r / 4) * Math.PI * 2 + 0.78;
      ctx.beginPath();
      ctx.arc(Math.cos(ra) * a.radius * 0.48, Math.sin(ra) * a.radius * 0.48, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Diegetic armor crack when damaged (hp === 1 of 2) (#17)
    if ((a.maxHp ?? 1) > 1 && (a.hp ?? 1) === 1) {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-a.radius * 0.5, -a.radius * 0.35);
      ctx.lineTo(-a.radius * 0.05, 0.02);
      ctx.lineTo(a.radius * 0.25, -a.radius * 0.18);
      ctx.lineTo(a.radius * 0.52, a.radius * 0.36);
      ctx.stroke();
    }
  } else if (variant === 'volatile') {
    // Glowing molten magma veins pulsing before chain explosion
    const pulse = 0.55 + 0.45 * Math.sin(elapsed * 10 + seed);
    ctx.strokeStyle = theme.volatileColor;
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.5 + pulse * 0.45;
    for (let k = 0; k < 4; k++) {
      const ka = (k / 4) * Math.PI * 2 + seed * 0.3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ka) * a.radius * 0.85, Math.sin(ka) * a.radius * 0.85);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.globalAlpha = 0.65 + pulse * 0.3;
    ctx.beginPath();
    ctx.arc(0, 0, a.radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (variant === 'swarm') {
    // Forward racing chevron markings
    ctx.strokeStyle = theme.shipCore;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(a.radius * 0.45, 0);
    ctx.lineTo(-a.radius * 0.32, -a.radius * 0.32);
    ctx.moveTo(a.radius * 0.45, 0);
    ctx.lineTo(-a.radius * 0.32, a.radius * 0.32);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.restore(); // end clip

  // Rebuild polygon path explicitly because restore() does not restore current path! (#7)
  if (!theme.organic) {
    traceAsteroidPolygon(ctx, verts, a.radius * 1.03);
    ctx.strokeStyle = stroke;
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Outer variable-weight crisp contour (#7)
  traceAsteroidPolygon(ctx, verts, a.radius);
  ctx.strokeStyle = stroke;
  ctx.lineJoin = 'round';
  ctx.lineWidth = variant === 'metal' ? 3.0 : theme.organic ? 2.6 : 2.1;
  ctx.stroke();

  // Subtle lit inner bevel along top-left facet
  traceAsteroidPolygon(ctx, verts, a.radius * 0.88);
  ctx.strokeStyle = theme.shipCore;
  ctx.globalAlpha = theme.organic ? 0.2 : 0.22;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}

function drawShipDiegeticArcs(ctx: CanvasRenderingContext2D, s: AsteroidsRenderState): void {
  if (!s.ship || !s.shipVisible || !s.isPlaying) return;
  const { x, y } = s.ship;
  const r = 31;

  // Heat warning arc on left side of ship when firing (#17)
  if (s.heat > 18 || s.overheated) {
    const ratio = Math.min(1, s.heat / 100);
    ctx.save();
    ctx.strokeStyle = s.overheated ? s.theme.volatileColor : s.heat > 75 ? s.theme.accent : s.theme.shieldColor;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.globalAlpha = s.overheated ? 0.7 + 0.3 * Math.sin(s.elapsed * 18) : 0.55;
    const start = Math.PI * 0.72;
    const span = Math.PI * 0.56 * ratio;
    ctx.beginPath();
    ctx.arc(x, y, r, start, start + span);
    ctx.stroke();
    ctx.restore();
  }

  // Nova readiness halo ring pulse on right side when energy >= 80 (#17)
  if (s.energy >= 80) {
    const pulse = 0.35 + 0.35 * Math.sin(s.elapsed * 7);
    ctx.save();
    ctx.strokeStyle = s.theme.secondary;
    ctx.lineWidth = 2;
    ctx.globalAlpha = pulse;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(x, y, r + 4, -s.elapsed * 1.8, -s.elapsed * 1.8 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Critical low-hull warning crack ring around ship
  if (s.lives <= 1) {
    ctx.save();
    ctx.strokeStyle = s.theme.volatileColor;
    ctx.globalAlpha = 0.25 + 0.25 * Math.sin(s.elapsed * 9);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, 22 + Math.sin(s.elapsed * 9) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export function renderAsteroidsScene(ctx: CanvasRenderingContext2D, s: AsteroidsRenderState): void {
  const { width: W, height: H, theme, level } = s;
  const atm = buildThemeAtmosphere(theme, level);
  const cam = s.camera;

  // #3 Parallax space layers (zero extra ECS entities)
  renderSpaceParallaxLayers(
    ctx,
    W,
    H,
    s.camX + (cam?.lookX ?? 0),
    s.camY + (cam?.lookY ?? 0),
    s.elapsed,
    theme,
    level.parallax,
  );

  // #1, #2, #3, #4, #10 Sun corona, diffraction stars, comets, fog veil, grading, weather motes
  drawAtmosphericDecor(ctx, W, H, s, atm);

  // Subtle solar storm flare on Level 9
  if (s.solarPulseAlpha > 0.01) {
    ctx.save();
    const flare = ctx.createRadialGradient(W * 0.5, -40, 20, W * 0.5, H * 0.35, H * 1.1);
    flare.addColorStop(0, theme.accent);
    flare.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = flare;
    ctx.globalAlpha = s.solarPulseAlpha * 0.32;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // #8 / #14 Warp speed lines scaled by ship velocity / dash
  const warpIntensity = s.shipDashTimer > 0 ? 0.96 : Math.max(0, (s.shipSpeedRatio - 0.62) * 0.92);
  drawWarpLines(ctx, W, H, s.elapsed, warpIntensity, theme.secondary);

  // #20 Alive world camera (subtle speed/boss zoom + look-ahead lead)
  ctx.save();
  if (cam && (Math.abs(cam.zoom - 1) > 0.001 || Math.abs(cam.offsetX) > 0.2 || Math.abs(cam.offsetY) > 0.2)) {
    ctx.translate(W * 0.5 + cam.offsetX, H * 0.5 + cam.offsetY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-W * 0.5, -H * 0.5);
  }

  // #16 Persistent fading decals (scorch / crystal / ink splatters)
  drawDecals(ctx, s.decals, theme.organic);

  // Mines (with pulsing proximity aura + approach danger indicator)
  for (const m of s.mines) {
    const pulse = 0.55 + 0.45 * Math.sin(s.elapsed * 6 + m.x * 0.1);
    const dist = s.ship ? Math.hypot(s.ship.x - m.x, s.ship.y - m.y) : 999;
    const danger = dist < 110;
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.strokeStyle = theme.volatileColor;
    ctx.globalAlpha = danger ? 0.65 : 0.25 + pulse * 0.3;
    ctx.lineWidth = danger ? 2.2 : 1.4;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, m.radius * (danger ? 2.45 + pulse * 0.2 : 2.1), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    ctx.rotate(s.elapsed * (danger ? 2.2 : 0.85) + m.rotation);
    ctx.strokeStyle = theme.volatileColor;
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * m.radius * 0.52, Math.sin(a) * m.radius * 0.52);
      ctx.lineTo(Math.cos(a) * m.radius * 1.18, Math.sin(a) * m.radius * 1.18);
      ctx.stroke();
    }
    drawGlowOrb(ctx, 0, 0, m.radius * 0.58, theme.volatileColor, theme.shipCore, theme.organic);
    ctx.restore();
  }

  // Power-up capsules with rotating halo + specular glint (#8)
  for (const p of s.powerups) {
    const col = p.kind === 'shield' ? theme.shieldColor : p.kind === 'nova' ? theme.secondary : theme.accent;
    const bob = Math.sin(s.elapsed * 4 + p.x * 0.05) * 2;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, 15.5, s.elapsed * 2, s.elapsed * 2 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    drawGlowOrb(ctx, 0, 0, 10.5, col, '#FFFFFF', theme.organic);
    ctx.fillStyle = '#0B1120';
    ctx.font = '800 10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const glyph = p.kind === 'shield' ? 'E' : p.kind === 'nova' ? 'N' : 'T';
    ctx.fillText(glyph, 0, 1);
    ctx.restore();
  }

  // Asteroids with directional lighting, craters, bevels & cracks (#7, #9, #17)
  for (const a of s.asteroids) {
    drawDetailedAsteroid(ctx, a, theme, atm, s.elapsed);
  }

  // UFO enemy saucers
  for (const u of s.ufos) {
    ctx.save();
    ctx.translate(u.x, u.y);
    // Telegraph flash when close to firing
    if ((u.fireTelegraph ?? 0) > 0) {
      ctx.strokeStyle = theme.enemyColor;
      ctx.globalAlpha = (u.fireTelegraph ?? 0) * 0.7;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, u.radius * 1.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    asteroidsShapeRegistry.draw('ufo', ctx, u.radius * 1.2, theme, s.elapsed);
    for (let i = -1; i <= 1; i++) {
      const lit = (s.shipClipFrame + i + 3) % 3 === 0;
      ctx.fillStyle = lit ? theme.shipCore : theme.accent;
      ctx.beginPath();
      ctx.arc(i * 9.5, 2, lit ? 2.6 : 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Level 5 & Level 10 Boss ship with attack telegraph sightlines (#17)
  if (s.boss) {
    const b = s.boss;
    const tele = b.telegraph ?? 0;
    const aim = b.aimAngle ?? Math.PI * 0.5;
    const hpRatio = b.maxHp ? (b.hp ?? 0) / b.maxHp : 1;

    ctx.save();
    ctx.translate(b.x, b.y);

    // Attack telegraph laser fan sightlines before firing!
    if (tele > 0.04) {
      const fan = level.id === 10 ? [-0.36, -0.18, 0, 0.18, 0.36] : [-0.24, 0, 0.24];
      ctx.save();
      ctx.strokeStyle = theme.enemyColor;
      ctx.lineWidth = 1 + tele * 2;
      ctx.globalAlpha = 0.22 + tele * 0.58;
      ctx.setLineDash([7, 7]);
      for (const off of fan) {
        const ang = aim + off;
        ctx.beginPath();
        ctx.moveTo(0, 14);
        ctx.lineTo(Math.cos(ang) * 260, 14 + Math.sin(ang) * 260);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Twin engine glow bays
    const engPulse = 0.65 + 0.35 * Math.sin(s.elapsed * 20);
    drawGlowOrb(ctx, -b.radius * 0.78, -b.radius * 0.28, 7 * engPulse, theme.accent, '#FFFFFF', theme.organic);
    drawGlowOrb(ctx, -b.radius * 0.78, b.radius * 0.28, 7 * engPulse, theme.accent, '#FFFFFF', theme.organic);

    drawNeonShape(
      ctx,
      s.tick,
      tele > 0.5 ? '#FFFFFF' : theme.enemyColor,
      theme.organic ? 'rgba(124,45,18,0.3)' : 'rgba(244,63,94,0.28)',
      tele > 0.3 ? theme.accent : theme.shipCore,
      theme.organic,
      (g, sx, sy) => {
        g.moveTo(b.radius * 1.18 * sx, 0);
        g.lineTo(b.radius * 0.52 * sx, -b.radius * 0.75 * sy);
        g.lineTo(-b.radius * 0.92 * sx, -b.radius * 0.58 * sy);
        g.lineTo(-b.radius * 0.62 * sx, 0);
        g.lineTo(-b.radius * 0.92 * sx, b.radius * 0.58 * sy);
        g.lineTo(b.radius * 0.52 * sx, b.radius * 0.75 * sy);
        g.closePath();
      },
      (g) => {
        g.arc(0, 0, b.radius * (0.3 + tele * 0.12), 0, Math.PI * 2);
      },
    );

    // Armored wing struts & low-HP crack glow
    ctx.strokeStyle = theme.shipCore;
    ctx.globalAlpha = hpRatio < 0.45 ? 0.65 : 0.38;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-b.radius * 0.45, -b.radius * 0.5);
    ctx.lineTo(b.radius * 0.5, 0);
    ctx.lineTo(-b.radius * 0.45, b.radius * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  // #13 Gradient bullet motion trails + glowing orbs
  drawBulletTrails(ctx, s.bulletTrails, theme.organic);
  for (const b of s.bullets) {
    const isEnemy = b.owner === 'enemy';
    drawGlowOrb(
      ctx,
      b.x,
      b.y,
      isEnemy ? 4.6 : 3.6,
      isEnemy ? theme.enemyColor : theme.laserColor,
      '#FFFFFF',
      theme.organic,
    );
  }

  // #13 Ship thruster ribbon trail + dash afterimage silhouettes
  drawShipTrailAndGhosts(ctx, s.shipTrail, s.dashGhosts, theme);

  // Ship + Banking / Squash-Stretch / Muzzle Flash + Shield Bubble (#11, #17)
  if (s.ship && s.shipVisible) {
    const st = s.ship;
    const visual = computeShipVisualState({
      thrusting: s.shipThrusting,
      dashTimer: s.shipDashTimer,
      speedRatio: s.shipSpeedRatio,
      turnDir: s.shipTurnDir ?? 0,
      recoil: s.shipRecoil ?? 0,
    });

    ctx.save();
    ctx.globalAlpha = s.shipAlpha ?? 1;
    ctx.translate(
      st.x - Math.cos(st.rotation) * visual.recoilPx,
      st.y - Math.sin(st.rotation) * visual.recoilPx,
    );
    ctx.rotate(st.rotation + visual.bankTilt * 0.14);
    ctx.scale(visual.scaleX, visual.scaleY * (1 - Math.abs(visual.bankTilt) * 0.22));

    // Dynamic layered thruster plume (outer plasma + white core)
    if ((s.shipThrusting || s.shipDashTimer > 0) && s.isPlaying) {
      const flicker = 16 + (s.shipClipFrame % 3) * 6 + (s.shipDashTimer > 0 ? 15 : 0);
      ctx.fillStyle = s.shipDashTimer > 0 ? theme.secondary : theme.thrusterColor;
      ctx.beginPath();
      ctx.moveTo(-9, -5.5);
      ctx.lineTo(-9 - flicker, 0);
      ctx.lineTo(-9, 5.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(-9, -2.5);
      ctx.lineTo(-9 - flicker * 0.56, 0);
      ctx.lineTo(-9, 2.5);
      ctx.closePath();
      ctx.fill();
    }

    asteroidsShapeRegistry.draw('ship', ctx, 13.5, theme, s.elapsed);

    // Star-shaped muzzle flash when firing (#11)
    if ((s.muzzleFlash ?? 0) > 0.05) {
      const mf = s.muzzleFlash ?? 0;
      ctx.save();
      ctx.translate(19, 0);
      ctx.globalAlpha = Math.min(1, mf * 1.15);
      ctx.fillStyle = theme.laserColor;
      const r = 5 + mf * 8;
      ctx.beginPath();
      ctx.moveTo(r * 1.5, 0);
      ctx.lineTo(0, -r * 0.45);
      ctx.lineTo(-r * 0.4, 0);
      ctx.lineTo(0, r * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, 2.8 * mf, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    if (s.shipShieldTimer > 0) {
      drawShieldBubble(ctx, st.x, st.y, 26, s.elapsed, theme.shieldColor);
    }

    // Diegetic on-ship arcs (#17)
    drawShipDiegeticArcs(ctx, s);
  }

  ctx.restore(); // end world camera transform

  // #6 Cached offscreen procedural paper / film grain texture
  const tex = theme.organic ? getCachedPaperTexture() : getCachedNoiseTexture();
  if (tex) {
    ctx.save();
    ctx.globalAlpha = theme.organic ? 0.55 : 0.35;
    const pat = ctx.createPattern(tex, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  // #19 Cinematic sector transition wipe (iris / ink sweep)
  if ((s.transitionTimer ?? 0) > 0) {
    const sw = computeTransitionSweep(s.transitionTimer ?? 0, s.transitionDuration ?? 0.72);
    if (sw.alpha > 0.01) {
      ctx.save();
      const maxR = Math.hypot(W * 0.5, H * 0.5) * 1.1;
      const ringR = sw.progress * maxR;
      ctx.strokeStyle = theme.organic ? theme.accent : theme.secondary;
      ctx.globalAlpha = sw.alpha * 0.75;
      ctx.lineWidth = theme.organic ? 14 * (1 - sw.progress) + 2 : 8 * (1 - sw.progress) + 2;
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.5, Math.max(12, ringR), 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = theme.organic ? theme.bgTop : '#020617';
      ctx.globalAlpha = sw.alpha * 0.36;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  // Compact diegetic HUD on canvas (skipped on title screen)
  if (!s.isTitle) {
    drawAsteroidsHud(ctx, s);
  }
}

function drawAsteroidsHud(ctx: CanvasRenderingContext2D, s: AsteroidsRenderState): void {
  const { width: W, height: H, theme, level } = s;

  ctx.save();
  // Top-left Sector + Asteroid count + stylized life pips (#17)
  ctx.fillStyle = theme.hudPanelBg;
  ctx.strokeStyle = theme.hudBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(14, 14, 224, 52, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = theme.accent;
  ctx.font = '800 10px system-ui, sans-serif';
  ctx.fillText(`SECTOR ${level.id}/10 · ${level.name.toUpperCase()}`, 24, 31, 204);
  ctx.fillStyle = theme.hudText;
  ctx.font = '600 11px monospace';
  const threatText = s.boss
    ? `JEFE ${Math.max(0, Math.round(s.boss.hp ?? 0))}/${s.boss.maxHp ?? 1}`
    : `${s.asteroids.length} rocas · ${s.ufos.length} OVNI`;
  ctx.fillText(`${threatText}`, 24, 49, 130);

  // Stylized miniature ship life pips
  for (let i = 0; i < s.maxLives; i++) {
    const lx = 180 + i * 16;
    const ly = 46;
    const alive = i < s.lives;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = alive ? theme.shipStroke : 'rgba(148,163,184,0.22)';
    ctx.strokeStyle = alive ? theme.shipCore : 'rgba(148,163,184,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4.5, -4);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-4.5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Top-right Combo badge when active
  if (s.comboCount >= 2) {
    ctx.fillStyle = theme.hudPanelBg;
    ctx.strokeStyle = theme.secondary;
    ctx.beginPath();
    ctx.roundRect(W - 144, 14, 130, 42, 8);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillStyle = s.comboMult >= 4 ? theme.volatileColor : theme.accent;
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText(`COMBO x${s.comboMult}`, W - 26, 36);
    ctx.fillStyle = theme.hudText;
    ctx.font = '600 10px monospace';
    ctx.fillText(`${s.comboCount} impactos`, W - 26, 49);
    ctx.textAlign = 'left';
  }

  // Boss HP bar with delayed trailing ghost damage bar (#17)
  if (s.boss && s.boss.maxHp) {
    const bw = 310;
    const bx = (W - bw) * 0.5;
    const by = 18;
    const hpRatio = Math.max(0, Math.min(1, (s.boss.hp ?? 0) / s.boss.maxHp));
    const ghostRatio = Math.max(hpRatio, Math.min(1, (s.boss.ghostHp ?? s.boss.hp ?? 0) / s.boss.maxHp));
    ctx.fillStyle = theme.hudPanelBg;
    ctx.strokeStyle = theme.enemyColor;
    ctx.beginPath();
    ctx.roundRect(bx - 10, by - 4, bw + 20, 32, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = theme.hudText;
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.boss.name.toUpperCase(), W * 0.5, by + 6);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(bx, by + 12, bw, 9);
    // Ghost rally bar
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(bx, by + 12, Math.round(bw * ghostRatio), 9);
    ctx.globalAlpha = 1;
    // Live HP bar
    ctx.fillStyle = theme.enemyColor;
    ctx.fillRect(bx, by + 12, Math.round(bw * hpRatio), 9);
    ctx.textAlign = 'left';
  }

  // Bottom Energy + Heat bars + 3 compact skill slots
  const barY = H - 52;
  ctx.fillStyle = theme.hudPanelBg;
  ctx.strokeStyle = theme.hudBorder;
  ctx.beginPath();
  ctx.roundRect(14, barY, 174, 38, 7);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = theme.hudText;
  ctx.globalAlpha = 0.78;
  ctx.font = '700 9px system-ui, sans-serif';
  ctx.fillText('ENERGÍA', 24, barY + 13);
  ctx.fillText(s.overheated ? 'CALOR!' : 'LÁSER', 108, barY + 13);
  ctx.globalAlpha = 1;

  // Energy bar
  ctx.fillStyle = 'rgba(148,163,184,0.22)';
  ctx.fillRect(24, barY + 20, 74, 8);
  ctx.fillStyle = s.energy >= 80 ? theme.secondary : theme.accent;
  ctx.fillRect(24, barY + 20, Math.round(74 * (s.energy / 100)), 8);

  // Heat bar
  ctx.fillStyle = 'rgba(148,163,184,0.22)';
  ctx.fillRect(108, barY + 20, 70, 8);
  ctx.fillStyle = s.overheated || s.heat > 80 ? theme.volatileColor : theme.shieldColor;
  ctx.fillRect(108, barY + 20, Math.round(70 * (s.heat / 100)), 8);

  const slots = [
    { key: 'J', label: 'Dash', ready: s.energy >= 20, active: s.shipDashTimer > 0, color: theme.secondary },
    { key: 'E', label: 'Escudo', ready: s.energy >= 25, active: s.shipShieldTimer > 0, color: theme.shieldColor },
    { key: 'X', label: 'Nova', ready: s.energy >= 80, active: false, color: theme.accent },
  ];
  slots.forEach((sl, idx) => {
    const sx = 198 + idx * 80;
    ctx.fillStyle = sl.active ? sl.color : theme.hudPanelBg;
    ctx.strokeStyle = sl.ready || sl.active ? sl.color : theme.hudBorder;
    ctx.lineWidth = sl.active ? 2 : 1;
    ctx.globalAlpha = sl.ready || sl.active ? 1 : 0.52;
    ctx.beginPath();
    ctx.roundRect(sx, barY, 72, 38, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = sl.active ? '#0B1120' : theme.hudText;
    ctx.font = '800 10px monospace';
    ctx.fillText(`[${sl.key}]`, sx + 8, barY + 15);
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.fillText(sl.label, sx + 8, barY + 29);
    ctx.globalAlpha = 1;
  });

  // Low-lives subtle warning border
  if (s.lives <= 1 && s.isPlaying) {
    ctx.strokeStyle = theme.volatileColor;
    ctx.globalAlpha = 0.25 + 0.22 * Math.sin(s.elapsed * 7);
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, W - 4, H - 4);
    ctx.globalAlpha = 1;
  }

  // Non-blocking sector banner
  if (s.bannerTimer > 0) {
    const alpha = Math.min(1, s.bannerTimer * 1.4);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = theme.hudPanelBg;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(W * 0.5 - 245, s.boss ? 60 : 74, 490, 48, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.bannerText, W * 0.5, (s.boss ? 60 : 74) + 21, 464);
    ctx.fillStyle = theme.hudText;
    ctx.font = '500 11px system-ui, sans-serif';
    ctx.fillText(s.bannerSub, W * 0.5, (s.boss ? 60 : 74) + 38, 464);
    ctx.textAlign = 'left';
  }

  ctx.restore();
}
