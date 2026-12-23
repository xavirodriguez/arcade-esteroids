import type { EffectDrawer, ShapeDrawer, World } from '@tiny-aster/core';
import type { CanvasRenderer } from '@tiny-aster/renderer-canvas';
import type { AsteroidsComponentRegistry } from '../types/components';
import type { AsteroidsConfig } from '../types/config';
import { unitFromSeed } from '../EntityFactory';
import { ASTEROIDS_BIOMES, ASTEROIDS_TOKENS } from './AsteroidsVisualTokens';

function traceAsteroidPolygon(
  ctx: CanvasRenderingContext2D,
  radius: number,
  seed: number,
  vertices = 11,
): void {
  ctx.beginPath();
  for (let i = 0; i < vertices; i++) {
    const angle = (i / vertices) * Math.PI * 2;
    const jitter = 0.76 + unitFromSeed(seed, i * 17 + 3) * 0.36;
    const px = Math.cos(angle) * radius * jitter;
    const py = Math.sin(angle) * radius * jitter;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outer: number,
  inner: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y - outer);
  ctx.lineTo(x + inner, y - inner);
  ctx.lineTo(x + outer, y);
  ctx.lineTo(x + inner, y + inner);
  ctx.lineTo(x, y + outer);
  ctx.lineTo(x - inner, y + inner);
  ctx.lineTo(x - outer, y);
  ctx.lineTo(x - inner, y - inner);
  ctx.closePath();
  ctx.fill();
}

const backgroundDrawer: EffectDrawer<CanvasRenderingContext2D, AsteroidsComponentRegistry> = {
  draw(ctx, world) {
    const config = world.getResource<AsteroidsConfig>('AsteroidsConfig');
    const width = config?.arena.width ?? 800;
    const height = config?.arena.height ?? 540;
    const states = world.query('AsteroidsGameState');
    const gs = states.length > 0 ? world.getComponent(states[0], 'AsteroidsGameState') : undefined;
    const biome = ASTEROIDS_BIOMES[gs?.biome ?? 'deep-indigo'];
    const tick = world.tick;

    // Deep-space sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, biome.bgTop);
    sky.addColorStop(1, biome.bgBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Subtle tactical radar grid
    ctx.strokeStyle = biome.gridLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 60; x < width; x += 80) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 50; y < height; y += 80) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Drifting nebula pools
    const driftA = Math.sin(tick * 0.004) * 28;
    const nebA = ctx.createRadialGradient(width * 0.24 + driftA, height * 0.3, 18, width * 0.24 + driftA, height * 0.3, 270);
    nebA.addColorStop(0, biome.nebulaA);
    nebA.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = nebA;
    ctx.fillRect(0, 0, width, height);

    const driftB = Math.cos(tick * 0.003) * 32;
    const nebB = ctx.createRadialGradient(width * 0.78 - driftB, height * 0.68, 22, width * 0.78 - driftB, height * 0.68, 300);
    nebB.addColorStop(0, biome.nebulaB);
    nebB.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = nebB;
    ctx.fillRect(0, 0, width, height);

    // Distant ringed planet in upper-right quadrant
    const px = width * 0.81;
    const py = height * 0.24;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.28);
    ctx.strokeStyle = biome.planetRing;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, 74, 15, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const pGrad = ctx.createRadialGradient(px - 14, py - 14, 6, px, py, 44);
    pGrad.addColorStop(0, biome.planetRim);
    pGrad.addColorStop(0.55, biome.planetBody);
    pGrad.addColorStop(1, biome.bgTop);
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(px, py, 40, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.28);
    ctx.strokeStyle = biome.planetRing;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, 74, 15, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();

    // Multi-layer deterministic starfield
    const players = world.query('AsteroidsPlayer', 'Transform');
    const pt = players.length > 0 ? world.getComponent(players[0], 'Transform') : undefined;
    const camShiftX = pt ? (pt.x - width / 2) * 0.04 : 0;
    const camShiftY = pt ? (pt.y - height / 2) * 0.04 : 0;

    for (let i = 0; i < 92; i++) {
      const layer = i % 3 === 0 ? 1 : 0.45;
      const sx = ((unitFromSeed(9001, i * 5 + 1) * width - camShiftX * layer) % width + width) % width;
      const sy = ((unitFromSeed(9001, i * 5 + 2) * height - camShiftY * layer) % height + height) % height;
      const twinkle = 0.45 + 0.55 * Math.sin(tick * (0.015 + (i % 5) * 0.008) + i * 1.9);
      ctx.globalAlpha = twinkle * (layer > 0.5 ? 0.85 : 0.42);
      ctx.fillStyle = i % 7 === 0 ? ASTEROIDS_TOKENS.starWhite : biome.starTint;

      if (i % 13 === 0) {
        drawFourPointStar(ctx, sx, sy, 4.5 + twinkle * 2, 0.9);
      } else {
        const r = layer > 0.5 ? 1.55 : 1.05;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  },
};

const shipDrawer: ShapeDrawer<CanvasRenderingContext2D, AsteroidsComponentRegistry> = {
  draw(ctx, world, entity) {
    const player = world.getComponent(entity, 'AsteroidsPlayer');
    if (!player) return;

    const blinking =
      player.invulnerableTimer > 0 && Math.floor(world.tick / 4) % 2 === 0;
    if (blinking) ctx.globalAlpha *= 0.42;

    // Main thruster plume
    if (player.thrusting) {
      const flicker = 0.78 + 0.32 * Math.sin(world.tick * 0.9);
      ctx.fillStyle = ASTEROIDS_TOKENS.thrustOuter;
      ctx.beginPath();
      ctx.moveTo(-11, -5.5);
      ctx.lineTo(-27 * flicker, 0);
      ctx.lineTo(-11, 5.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = ASTEROIDS_TOKENS.thrustInner;
      ctx.beginPath();
      ctx.moveTo(-10, -3);
      ctx.lineTo(-19 * flicker, 0);
      ctx.lineTo(-10, 3);
      ctx.closePath();
      ctx.fill();
    }

    // Retro-brake side jets
    if (player.braking) {
      ctx.fillStyle = ASTEROIDS_TOKENS.brakeJet;
      ctx.beginPath();
      ctx.moveTo(8, -8);
      ctx.lineTo(18, -11);
      ctx.lineTo(10, -4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(8, 8);
      ctx.lineTo(18, 11);
      ctx.lineTo(10, 4);
      ctx.closePath();
      ctx.fill();
    }

    // Interceptor vector hull (nose points +X per ForwardVector.ts)
    ctx.shadowColor = ASTEROIDS_TOKENS.shipTrim;
    ctx.shadowBlur = 12;
    ctx.fillStyle = ASTEROIDS_TOKENS.shipHull;
    ctx.strokeStyle = ASTEROIDS_TOKENS.shipTrim;
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(-10, -11.5);
    ctx.lineTo(-13, -7);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-13, 7);
    ctx.lineTo(-10, 11.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cockpit canopy
    ctx.shadowBlur = 0;
    ctx.fillStyle = ASTEROIDS_TOKENS.shipCockpit;
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-2, -4.5);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-2, 4.5);
    ctx.closePath();
    ctx.fill();

    // Active energy shield bubble
    if (player.shieldActive) {
      const pulse = 1 + 0.06 * Math.sin(world.tick * 0.25);
      ctx.fillStyle = ASTEROIDS_TOKENS.shieldFill;
      ctx.strokeStyle = ASTEROIDS_TOKENS.shieldStroke;
      ctx.lineWidth = 2;
      ctx.shadowColor = ASTEROIDS_TOKENS.shipTrim;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 0, 22 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  },
};

const asteroidDrawer: ShapeDrawer<CanvasRenderingContext2D, AsteroidsComponentRegistry> = {
  draw(ctx, world, entity) {
    const ast = world.getComponent(entity, 'AsteroidsAsteroid');
    if (!ast) return;

    const r = ast.radius;
    const isCrystal = ast.variant === 'crystal';
    const isIron = ast.variant === 'iron';

    const topColor = isCrystal
      ? ASTEROIDS_TOKENS.crystalFillTop
      : isIron
        ? ASTEROIDS_TOKENS.ironFillTop
        : ASTEROIDS_TOKENS.rockFillTop;
    const bottomColor = isCrystal
      ? ASTEROIDS_TOKENS.crystalFillBottom
      : isIron
        ? ASTEROIDS_TOKENS.ironFillBottom
        : ASTEROIDS_TOKENS.rockFillBottom;
    const strokeColor = isCrystal
      ? ASTEROIDS_TOKENS.crystalStroke
      : isIron
        ? ASTEROIDS_TOKENS.ironStroke
        : ASTEROIDS_TOKENS.rockStroke;

    // Fill body
    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, bottomColor);

    traceAsteroidPolygon(ctx, r, ast.shapeSeed);
    ctx.fillStyle = grad;
    ctx.fill();

    // Clip interior details (craters or crystal veins)
    ctx.save();
    traceAsteroidPolygon(ctx, r, ast.shapeSeed);
    ctx.clip();

    if (isCrystal) {
      ctx.strokeStyle = ASTEROIDS_TOKENS.crystalVein;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, -r * 0.4);
      ctx.lineTo(0, 0);
      ctx.lineTo(r * 0.65, r * 0.25);
      ctx.moveTo(0, 0);
      ctx.lineTo(-r * 0.15, r * 0.72);
      ctx.stroke();
    } else {
      const craterCount = ast.size === 'large' ? 3 : ast.size === 'medium' ? 2 : 1;
      for (let i = 0; i < craterCount; i++) {
        const cx = (unitFromSeed(ast.shapeSeed, i * 19 + 41) - 0.5) * r * 1.1;
        const cy = (unitFromSeed(ast.shapeSeed, i * 19 + 42) - 0.5) * r * 1.1;
        const cr = r * (0.14 + unitFromSeed(ast.shapeSeed, i * 19 + 43) * 0.14);
        ctx.fillStyle = ASTEROIDS_TOKENS.rockCrater;
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.fill();
      }
      if (isIron) {
        ctx.fillStyle = ASTEROIDS_TOKENS.ironHighlight;
        ctx.beginPath();
        ctx.arc(-r * 0.28, -r * 0.3, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Rebuild polygon path after clip/restore before stroking outer rim
    traceAsteroidPolygon(ctx, r, ast.shapeSeed);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = isCrystal ? 2.2 : 1.9;
    if (isCrystal) {
      ctx.shadowColor = ASTEROIDS_TOKENS.crystalStroke;
      ctx.shadowBlur = 10;
    }
    ctx.stroke();
  },
};

function makeBulletDrawer(
  coreColor: string,
  glowColor: string,
  length: number,
): ShapeDrawer<CanvasRenderingContext2D, AsteroidsComponentRegistry> {
  return {
    draw(ctx) {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 12;
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, length, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = coreColor;
      ctx.beginPath();
      ctx.ellipse(1, 0, length * 0.65, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
    },
  };
}

const saucerDrawer: ShapeDrawer<CanvasRenderingContext2D, AsteroidsComponentRegistry> = {
  draw(ctx, world) {
    // Saucer base hull
    ctx.shadowColor = ASTEROIDS_TOKENS.saucerRim;
    ctx.shadowBlur = 14;
    ctx.fillStyle = ASTEROIDS_TOKENS.saucerBody;
    ctx.strokeStyle = ASTEROIDS_TOKENS.saucerRim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 2, 18, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glass dome
    ctx.shadowBlur = 0;
    ctx.fillStyle = ASTEROIDS_TOKENS.saucerDome;
    ctx.beginPath();
    ctx.arc(0, -1, 8.5, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sweeping rim lights
    const phase = Math.floor(world.tick / 6) % 3;
    for (let i = -1; i <= 1; i++) {
      ctx.fillStyle = i + 1 === phase ? ASTEROIDS_TOKENS.saucerCore : ASTEROIDS_TOKENS.saucerRim;
      ctx.beginPath();
      ctx.arc(i * 8, 2.5, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};

const shardDrawer: ShapeDrawer<CanvasRenderingContext2D, AsteroidsComponentRegistry> = {
  draw(ctx, world, entity) {
    const shard = world.getComponent(entity, 'AsteroidsShard');
    const pulse = 1 + 0.14 * Math.sin(world.tick * 0.14 + (shard?.pulsePhase ?? 0));

    ctx.shadowColor = ASTEROIDS_TOKENS.shardFill;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = ASTEROIDS_TOKENS.shardGlow;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 12 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = ASTEROIDS_TOKENS.shardFill;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(7, 0);
    ctx.lineTo(0, 9);
    ctx.lineTo(-7, 0);
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = ASTEROIDS_TOKENS.shardCore;
    ctx.beginPath();
    ctx.moveTo(0, -4.5);
    ctx.lineTo(3, 0);
    ctx.lineTo(0, 4.5);
    ctx.lineTo(-3, 0);
    ctx.closePath();
    ctx.fill();
  },
};

const vfxDrawer: ShapeDrawer<CanvasRenderingContext2D, AsteroidsComponentRegistry> = {
  draw(ctx, world, entity) {
    const vfx = world.getComponent(entity, 'AsteroidsVfx');
    const ttl = world.getComponent(entity, 'TTL');
    if (!vfx || !ttl) return;

    const progress = 1 - Math.max(0, Math.min(1, ttl.remaining / vfx.maxDuration));
    const alpha = Math.max(0, 1 - progress);
    const radius = vfx.startRadius + (vfx.endRadius - vfx.startRadius) * progress;
    const color = ASTEROIDS_TOKENS.vfx[vfx.hueKey];

    ctx.globalAlpha *= alpha;
    if (vfx.kind === 'ring' || vfx.kind === 'warp') {
      ctx.strokeStyle = color;
      ctx.lineWidth = vfx.kind === 'warp' ? 2.6 : 2.1 * alpha + 0.6;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1, radius), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.8, radius), 0, Math.PI * 2);
      ctx.fill();
    }
  },
};

export function registerAsteroidsVisuals(
  renderer: CanvasRenderer<AsteroidsComponentRegistry>,
): void {
  renderer.registerBackgroundEffect('asteroids_bg', backgroundDrawer);
  renderer.registerShape('asteroids_ship', shipDrawer);
  renderer.registerShape('asteroids_rock', asteroidDrawer);
  renderer.registerShape(
    'asteroids_bullet',
    makeBulletDrawer(ASTEROIDS_TOKENS.bulletPlayerCore, ASTEROIDS_TOKENS.bulletPlayerGlow, 8),
  );
  renderer.registerShape(
    'asteroids_enemy_bullet',
    makeBulletDrawer(ASTEROIDS_TOKENS.bulletSaucerCore, ASTEROIDS_TOKENS.bulletSaucerGlow, 6.5),
  );
  renderer.registerShape('asteroids_saucer', saucerDrawer);
  renderer.registerShape('asteroids_shard', shardDrawer);
  renderer.registerShape('asteroids_vfx', vfxDrawer);
}
