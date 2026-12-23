import type { EffectDrawer, ShapeDrawer } from '@tiny-aster/core';
import type { CanvasRenderer } from '@tiny-aster/renderer-canvas';
import type { AsteroidsComponentRegistry } from '../types/components';
import type { AsteroidsConfig } from '../types/config';
import { unitFromSeed } from '../EntityFactory';
import { ASTEROIDS_BIOMES, ASTEROIDS_TOKENS } from './AsteroidsVisualTokens';

/**
 * Pure read-only `CanvasRenderer` drawers for the 20-scenario Asteroids ECS game.
 *
 * Contracts:
 * - Zero world mutation and zero `Math.random()` / `Date.now()`; animations derive from `world.tick`
 *   and component state (`pulsePhase`, `telegraph`, `solarPhase`, `cloakAlpha`).
 * - 100% of color strings live in `AsteroidsVisualTokens.ts` (zero inline hex/rgba literals here).
 * - Whenever a drawer clips via `ctx.clip()` / `ctx.restore()`, it rebuilds the polygon path
 *   before calling `ctx.stroke()` so outer borders never get clipped.
 */
function tracePolygon(
  ctx: CanvasRenderingContext2D,
  radius: number,
  seed: number,
  vertices = 11,
  minJitter = 0.76,
  spread = 0.36,
): void {
  ctx.beginPath();
  for (let i = 0; i < vertices; i++) {
    const angle = (i / vertices) * Math.PI * 2;
    const jitter = minJitter + unitFromSeed(seed, i * 17 + 3) * spread;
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

function drawHpBar(
  ctx: CanvasRenderingContext2D,
  width: number,
  yOffset: number,
  hp: number,
  maxHp: number,
): void {
  if (maxHp <= 1 || hp >= maxHp) return;
  const pct = Math.max(0, Math.min(1, hp / maxHp));
  const h = 4;
  ctx.fillStyle = ASTEROIDS_TOKENS.hpTrack;
  ctx.fillRect(-width / 2, yOffset, width, h);
  ctx.fillStyle = pct > 0.55 ? ASTEROIDS_TOKENS.hpGood : pct > 0.25 ? ASTEROIDS_TOKENS.hpFill : ASTEROIDS_TOKENS.hpLow;
  ctx.fillRect(-width / 2, yOffset, width * pct, h);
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

    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, biome.bgTop);
    sky.addColorStop(1, biome.bgBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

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

    const driftA = Math.sin(tick * 0.004) * 28;
    const nebA = ctx.createRadialGradient(
      width * 0.24 + driftA,
      height * 0.3,
      18,
      width * 0.24 + driftA,
      height * 0.3,
      270,
    );
    nebA.addColorStop(0, biome.nebulaA);
    nebA.addColorStop(1, ASTEROIDS_TOKENS.transparent);
    ctx.fillStyle = nebA;
    ctx.fillRect(0, 0, width, height);

    const driftB = Math.cos(tick * 0.003) * 32;
    const nebB = ctx.createRadialGradient(
      width * 0.78 - driftB,
      height * 0.68,
      22,
      width * 0.78 - driftB,
      height * 0.68,
      300,
    );
    nebB.addColorStop(0, biome.nebulaB);
    nebB.addColorStop(1, ASTEROIDS_TOKENS.transparent);
    ctx.fillStyle = nebB;
    ctx.fillRect(0, 0, width, height);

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

    const players = world.query('AsteroidsPlayer', 'Transform');
    const pt = players.length > 0 ? world.getComponent(players[0], 'Transform') : undefined;
    const camShiftX = pt ? (pt.x - width / 2) * 0.04 : 0;
    const camShiftY = pt ? (pt.y - height / 2) * 0.04 : 0;

    for (let i = 0; i < 92; i++) {
      const layer = i % 3 === 0 ? 1 : 0.45;
      const sx = (((unitFromSeed(9001, i * 5 + 1) * width - camShiftX * layer) % width) + width) % width;
      const sy = (((unitFromSeed(9001, i * 5 + 2) * height - camShiftY * layer) % height) + height) % height;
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

    // Subtle link lines between paired portals
    const portals = world.query('AsteroidsPortal', 'Transform');
    const drawnPairs = new Set<number>();
    ctx.save();
    ctx.setLineDash([5, 8]);
    ctx.lineWidth = 1.4;
    for (let i = 0; i < portals.length; i++) {
      const p = world.getComponent(portals[i], 'AsteroidsPortal');
      const t = world.getComponent(portals[i], 'Transform');
      if (!p || !t || drawnPairs.has(p.pairId)) continue;
      drawnPairs.add(p.pairId);
      const palette = ASTEROIDS_TOKENS.portalColors[(p.pairId - 1) % ASTEROIDS_TOKENS.portalColors.length];
      ctx.strokeStyle = palette.link;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      ctx.lineTo(p.targetX, p.targetY);
      ctx.stroke();
    }
    ctx.restore();
  },
};

const foregroundDrawer: EffectDrawer<CanvasRenderingContext2D, AsteroidsComponentRegistry> = {
  draw(ctx, world) {
    const config = world.getResource<AsteroidsConfig>('AsteroidsConfig');
    const width = config?.arena.width ?? 800;
    const height = config?.arena.height ?? 540;
    const states = world.query('AsteroidsGameState');
    const gs = states.length > 0 ? world.getComponent(states[0], 'AsteroidsGameState') : undefined;

    // World-space laser telegraph lines for snipers and turrets
    const enemies = world.query('AsteroidsEnemy', 'Transform');
    for (let i = 0; i < enemies.length; i++) {
      const e = world.getComponent(enemies[i], 'AsteroidsEnemy');
      const t = world.getComponent(enemies[i], 'Transform');
      if (!e || !t || e.telegraph <= 0.01) continue;
      if (e.kind !== 'sniper' && e.kind !== 'leviathan_part') continue;
      ctx.save();
      ctx.strokeStyle = ASTEROIDS_TOKENS.sniperLaser;
      ctx.globalAlpha = 0.25 + e.telegraph * 0.7;
      ctx.lineWidth = 1 + e.telegraph * 1.4;
      ctx.setLineDash(e.kind === 'sniper' ? [8, 6] : [4, 6]);
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      ctx.lineTo(t.x + Math.cos(e.aimAngle) * 520, t.y + Math.sin(e.aimAngle) * 520);
      ctx.stroke();
      ctx.restore();
    }

    const interactables = world.query('AsteroidsInteractable', 'Transform');
    for (let i = 0; i < interactables.length; i++) {
      const item = world.getComponent(interactables[i], 'AsteroidsInteractable');
      const t = world.getComponent(interactables[i], 'Transform');
      if (!item || !t || item.kind !== 'turret' || item.telegraph <= 0.01) continue;
      ctx.save();
      ctx.strokeStyle = ASTEROIDS_TOKENS.sniperLaser;
      ctx.globalAlpha = 0.2 + item.telegraph * 0.65;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      ctx.lineTo(t.x + Math.cos(item.aimAngle) * 320, t.y + Math.sin(item.aimAngle) * 320);
      ctx.stroke();
      ctx.restore();
    }

    // Blind nebula veil when player enters a blind cloud
    const players = world.query('AsteroidsPlayer', 'Transform');
    if (players.length > 0) {
      const pt = world.getComponent(players[0], 'Transform');
      if (pt) {
        const fields = world.query('AsteroidsField', 'Transform');
        for (let i = 0; i < fields.length; i++) {
          const f = world.getComponent(fields[i], 'AsteroidsField');
          const ft = world.getComponent(fields[i], 'Transform');
          if (!f || !ft || f.kind !== 'nebula' || f.nebulaKind !== 'blind') continue;
          const dist = Math.hypot(pt.x - ft.x, pt.y - ft.y);
          if (dist < f.radius) {
            ctx.save();
            const vg = ctx.createRadialGradient(pt.x, pt.y, 48, pt.x, pt.y, 260);
            vg.addColorStop(0, ASTEROIDS_TOKENS.transparent);
            vg.addColorStop(1, ASTEROIDS_TOKENS.blindOverlay);
            ctx.fillStyle = vg;
            ctx.fillRect(0, 0, width, height);
            ctx.restore();
            break;
          }
        }
      }
    }

    // Solar storm warn corridor / active flare sweep beam
    if (gs && gs.solarPhase !== 'calm') {
      const beamW = 92;
      const sx = gs.solarX - beamW / 2;
      if (gs.solarPhase === 'warn') {
        ctx.save();
        ctx.fillStyle = ASTEROIDS_TOKENS.solarWarnFill;
        ctx.fillRect(sx, 0, beamW, height);
        ctx.strokeStyle = ASTEROIDS_TOKENS.solarWarnStroke;
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, height);
        ctx.moveTo(sx + beamW, 0);
        ctx.lineTo(sx + beamW, height);
        ctx.stroke();
        ctx.restore();
      } else if (gs.solarPhase === 'flare') {
        ctx.save();
        const beamGrad = ctx.createLinearGradient(sx, 0, sx + beamW, 0);
        beamGrad.addColorStop(0, ASTEROIDS_TOKENS.transparent);
        beamGrad.addColorStop(0.25, ASTEROIDS_TOKENS.solarFlareOuter);
        beamGrad.addColorStop(0.5, ASTEROIDS_TOKENS.solarFlareCore);
        beamGrad.addColorStop(0.75, ASTEROIDS_TOKENS.solarFlareOuter);
        beamGrad.addColorStop(1, ASTEROIDS_TOKENS.transparent);
        ctx.fillStyle = beamGrad;
        ctx.fillRect(sx - 18, 0, beamW + 36, height);
        ctx.restore();
      }
    }
  },
};

const fieldDrawer: ShapeDrawer<CanvasRenderingContext2D, AsteroidsComponentRegistry> = {
  draw(ctx, world, entity) {
    const field = world.getComponent(entity, 'AsteroidsField');
    if (!field) return;
    const r = field.radius;
    const pulse = 0.5 + 0.5 * Math.sin(field.pulsePhase * 2.4);

    if (field.kind === 'gravity') {
      const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, r);
      grad.addColorStop(0, ASTEROIDS_TOKENS.gravityCore);
      grad.addColorStop(0.18, ASTEROIDS_TOKENS.gravityGlow);
      grad.addColorStop(1, ASTEROIDS_TOKENS.transparent);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = ASTEROIDS_TOKENS.gravityRing;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        const ringR = ((field.pulsePhase * 0.45 + i / 3) % 1) * r;
        ctx.globalAlpha = 1 - ringR / r;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(12, r - ringR), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      ctx.fillStyle = ASTEROIDS_TOKENS.gravityCore;
      ctx.strokeStyle = ASTEROIDS_TOKENS.gravityRim;
      ctx.lineWidth = 2.4;
      ctx.shadowColor = ASTEROIDS_TOKENS.gravityRim;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(0, 0, 16 + pulse * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      return;
    }

    if (field.kind === 'current') {
      ctx.fillStyle = ASTEROIDS_TOKENS.currentFill;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      const ang = Math.atan2(field.dirY, field.dirX);
      ctx.save();
      ctx.rotate(ang);
      ctx.strokeStyle = ASTEROIDS_TOKENS.currentLine;
      ctx.lineWidth = 2;
      for (let row = -2; row <= 2; row++) {
        const y = row * (r * 0.28);
        const shift = ((field.pulsePhase * 72 + row * 31) % 90) - 45;
        ctx.globalAlpha = 0.28 + 0.35 * (1 - Math.abs(row) / 3);
        ctx.beginPath();
        ctx.moveTo(shift - 18, y - 5);
        ctx.lineTo(shift + 6, y);
        ctx.lineTo(shift - 18, y + 5);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      return;
    }

    if (field.kind === 'magnet') {
      const isPos = field.polarity === 1;
      const stroke = isPos ? ASTEROIDS_TOKENS.magnetPosStroke : ASTEROIDS_TOKENS.magnetNegStroke;
      const fill = isPos ? ASTEROIDS_TOKENS.magnetPosFill : ASTEROIDS_TOKENS.magnetNegFill;

      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.94 + pulse * 0.04), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Core pole badge (+ / -)
      ctx.fillStyle = ASTEROIDS_TOKENS.portalVoid;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(7, 0);
      if (isPos) {
        ctx.moveTo(0, -7);
        ctx.lineTo(0, 7);
      }
      ctx.stroke();
      return;
    }

    if (field.kind === 'time_zone') {
      const isSlow = field.dtScale < 1;
      const fill = isSlow ? ASTEROIDS_TOKENS.timeSlowFill : ASTEROIDS_TOKENS.timeFastFill;
      const stroke = isSlow ? ASTEROIDS_TOKENS.timeSlowStroke : ASTEROIDS_TOKENS.timeFastStroke;

      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.setLineDash([12, 8]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Clock hands hint inside zone
      const speed = isSlow ? 0.55 : 2.6;
      const handAng = world.tick * 0.02 * speed;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(handAng) * 20, Math.sin(handAng) * 20);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(handAng * 0.25) * 12, Math.sin(handAng * 0.25) * 12);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      return;
    }

    // Nebula cloud
    if (field.ignited) {
      ctx.fillStyle = ASTEROIDS_TOKENS.nebulaIgnited;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const base =
      field.nebulaKind === 'volatile'
        ? ASTEROIDS_TOKENS.nebulaVolatile
        : field.nebulaKind === 'blind'
          ? ASTEROIDS_TOKENS.nebulaBlind
          : ASTEROIDS_TOKENS.nebulaDrag;
    const grad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    grad.addColorStop(0, base);
    grad.addColorStop(1, ASTEROIDS_TOKENS.transparent);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    if (field.nebulaKind === 'volatile') {
      ctx.strokeStyle = ASTEROIDS_TOKENS.nebulaVolatileStroke;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.68 + pulse * 0.06), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (field.nebulaKind === 'blind') {
      ctx.strokeStyle = ASTEROIDS_TOKENS.nebulaBlindEdge;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      ctx.stroke();
    }
  },
};

const portalDrawer: ShapeDrawer<CanvasRenderingContext2D, AsteroidsComponentRegistry> = {
  draw(ctx, world, entity) {
    const portal = world.getComponent(entity, 'AsteroidsPortal');
    if (!portal) return;
    const palette =
      ASTEROIDS_TOKENS.portalColors[(portal.pairId - 1) % ASTEROIDS_TOKENS.portalColors.length];
    const r = portal.radius;
    const rot = world.tick * 0.045 + portal.pulsePhase;

    ctx.fillStyle = palette.inner;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(rot);
    ctx.strokeStyle = palette.outer;
    ctx.lineWidth = 2.6;
    ctx.shadowColor = palette.outer;
    ctx.shadowBlur = 14;
    ctx.setLineDash([12, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.fillStyle = ASTEROIDS_TOKENS.portalVoid;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  },
};

const structureDrawer: ShapeDrawer<CanvasRenderingContext2D, AsteroidsComponentRegistry> = {
  draw(ctx, world, entity) {
    const st = world.getComponent(entity, 'AsteroidsStructure');
    if (!st) return;
    const r = st.radius;

    if (st.kind === 'reflector') {
      tracePolygon(ctx, r, st.shapeSeed, 6, 0.94, 0.08);
      ctx.fillStyle = ASTEROIDS_TOKENS.reflectorFill;
      ctx.fill();
      ctx.strokeStyle = ASTEROIDS_TOKENS.reflectorStroke;
      ctx.lineWidth = 2.6;
      ctx.shadowColor = ASTEROIDS_TOKENS.reflectorStroke;
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.strokeStyle = ASTEROIDS_TOKENS.reflectorFacet;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, 0);
      ctx.lineTo(r * 0.55, 0);
      ctx.moveTo(0, -r * 0.55);
      ctx.lineTo(0, r * 0.55);
      ctx.stroke();
      return;
    }

    if (st.kind === 'crystal_pillar') {
      const grad = ctx.createLinearGradient(-r, -r, r, r);
      grad.addColorStop(0, ASTEROIDS_TOKENS.crystalPillarFill);
      grad.addColorStop(1, ASTEROIDS_TOKENS.crystalPillarDeep);
      tracePolygon(ctx, r, st.shapeSeed, 7, 0.85, 0.25);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = ASTEROIDS_TOKENS.crystalPillarStroke;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = ASTEROIDS_TOKENS.crystalStroke;
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.shadowBlur = 0;
      drawHpBar(ctx, r * 1.3, r + 6, st.hp, st.maxHp);
      return;
    }

    if (st.kind === 'wreck') {
      ctx.fillStyle = ASTEROIDS_TOKENS.wreckFill;
      ctx.strokeStyle = ASTEROIDS_TOKENS.wreckStroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-r * 0.85, -r * 0.6, r * 1.7, r * 1.2, 5);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = ASTEROIDS_TOKENS.wreckHazard;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.3);
      ctx.lineTo(r * 0.55, r * 0.3);
      ctx.stroke();
      drawHpBar(ctx, r * 1.4, r + 6, st.hp, st.maxHp);
      return;
    }

    if (st.kind === 'planet_chunk') {
      const grad = ctx.createLinearGradient(-r, -r, r, r);
      grad.addColorStop(0, ASTEROIDS_TOKENS.planetChunkTop);
      grad.addColorStop(1, ASTEROIDS_TOKENS.planetChunkBottom);
      tracePolygon(ctx, r, st.shapeSeed, 10, 0.82, 0.26);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = ASTEROIDS_TOKENS.planetChunkStroke;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      return;
    }

    // Solid metallic wall
    ctx.fillStyle = ASTEROIDS_TOKENS.wallFill;
    ctx.strokeStyle = ASTEROIDS_TOKENS.wallStroke;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ASTEROIDS_TOKENS.wallBolt;
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * r * 0.62, Math.sin(ang) * r * 0.62, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};

const interactableDrawer: ShapeDrawer<CanvasRenderingContext2D, AsteroidsComponentRegistry> = {
  draw(ctx, world, entity) {
    const item = world.getComponent(entity, 'AsteroidsInteractable');
    if (!item) return;
    const r = item.radius;
    const pulse = 0.5 + 0.5 * Math.sin(world.tick * (item.armed ? 0.42 : 0.14));

    if (item.kind === 'mine') {
      ctx.strokeStyle = ASTEROIDS_TOKENS.mineStroke;
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r * 0.6, Math.sin(ang) * r * 0.6);
        ctx.lineTo(Math.cos(ang) * (r + 5), Math.sin(ang) * (r + 5));
        ctx.stroke();
      }
      ctx.fillStyle = ASTEROIDS_TOKENS.mineBody;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = item.armed ? ASTEROIDS_TOKENS.mineArmed : ASTEROIDS_TOKENS.mineIdle;
      ctx.shadowColor = item.armed ? ASTEROIDS_TOKENS.mineArmed : ASTEROIDS_TOKENS.mineIdle;
      ctx.shadowBlur = 8 + pulse * 8;
      ctx.beginPath();
      ctx.arc(0, 0, 4.5 + pulse * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      return;
    }

    if (item.kind === 'turret') {
      ctx.fillStyle = ASTEROIDS_TOKENS.turretBase;
      ctx.strokeStyle = ASTEROIDS_TOKENS.turretStroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.rotate(item.aimAngle);
      ctx.fillStyle = ASTEROIDS_TOKENS.turretAccent;
      ctx.fillRect(0, -3.5, r + 9, 7);
      ctx.restore();

      ctx.fillStyle = ASTEROIDS_TOKENS.turretAccent;
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      drawHpBar(ctx, r * 1.6, r + 6, item.hp, item.maxHp);
      return;
    }

    if (item.kind === 'reactor') {
      ctx.fillStyle = ASTEROIDS_TOKENS.reactorBody;
      ctx.strokeStyle = ASTEROIDS_TOKENS.reactorGlow;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ASTEROIDS_TOKENS.reactorCore;
      ctx.shadowColor = ASTEROIDS_TOKENS.reactorGlow;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.48 + pulse * 0.14), 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      drawHpBar(ctx, r * 1.6, r + 6, item.hp, item.maxHp);
      return;
    }

    if (item.kind === 'generator') {
      ctx.fillStyle = ASTEROIDS_TOKENS.generatorBody;
      ctx.strokeStyle = ASTEROIDS_TOKENS.generatorStroke;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ASTEROIDS_TOKENS.generatorCore;
      ctx.shadowColor = ASTEROIDS_TOKENS.generatorStroke;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.36 + pulse * 0.12), 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      drawHpBar(ctx, r * 1.7, r + 6, item.hp, item.maxHp);
      return;
    }

    // Fortress Core
    ctx.fillStyle = ASTEROIDS_TOKENS.coreBody;
    ctx.strokeStyle = ASTEROIDS_TOKENS.coreStroke;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ASTEROIDS_TOKENS.coreStroke;
    ctx.shadowColor = ASTEROIDS_TOKENS.coreStroke;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.42 + pulse * 0.14), 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    if (item.shielded) {
      ctx.fillStyle = ASTEROIDS_TOKENS.coreShield;
      ctx.strokeStyle = ASTEROIDS_TOKENS.coreShieldStroke;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawHpBar(ctx, r * 2.1, r + 14, item.hp, item.maxHp);
  },
};

const enemyDrawer: ShapeDrawer<CanvasRenderingContext2D, AsteroidsComponentRegistry> = {
  draw(ctx, world, entity) {
    const enemy = world.getComponent(entity, 'AsteroidsEnemy');
    if (!enemy) return;
    const r = enemy.radius;

    if (enemy.kind === 'cloaked') {
      ctx.globalAlpha *= enemy.cloakAlpha;
    }

    switch (enemy.kind) {
      case 'kamikaze': {
        ctx.fillStyle = ASTEROIDS_TOKENS.kamikazeFill;
        ctx.strokeStyle = ASTEROIDS_TOKENS.kamikazeStroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(r * 1.15, 0);
        ctx.lineTo(-r * 0.9, -r * 0.85);
        ctx.lineTo(-r * 0.4, 0);
        ctx.lineTo(-r * 0.9, r * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ASTEROIDS_TOKENS.kamikazeCore;
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'sniper': {
        ctx.fillStyle = ASTEROIDS_TOKENS.sniperFill;
        ctx.strokeStyle = ASTEROIDS_TOKENS.sniperStroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(r * 1.3, 0);
        ctx.lineTo(-r * 0.7, -r * 0.55);
        ctx.lineTo(-r * 0.9, 0);
        ctx.lineTo(-r * 0.7, r * 0.55);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'interceptor': {
        ctx.fillStyle = ASTEROIDS_TOKENS.interceptorFill;
        ctx.strokeStyle = ASTEROIDS_TOKENS.interceptorStroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(r * 1.1, 0);
        ctx.lineTo(0, -r * 0.95);
        ctx.lineTo(-r * 0.9, -r * 0.55);
        ctx.lineTo(-r * 0.55, 0);
        ctx.lineTo(-r * 0.9, r * 0.55);
        ctx.lineTo(0, r * 0.95);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ASTEROIDS_TOKENS.interceptorAccent;
        ctx.beginPath();
        ctx.arc(2, 0, 3, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'divisor': {
        ctx.fillStyle = ASTEROIDS_TOKENS.divisorFill;
        ctx.strokeStyle = ASTEROIDS_TOKENS.divisorStroke;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ASTEROIDS_TOKENS.divisorCore;
        ctx.beginPath();
        ctx.arc(-r * 0.32, 0, r * 0.25, 0, Math.PI * 2);
        ctx.arc(r * 0.32, 0, r * 0.25, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'cloaked': {
        ctx.fillStyle = ASTEROIDS_TOKENS.cloakedFill;
        ctx.strokeStyle = ASTEROIDS_TOKENS.cloakedStroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(r * 1.1, 0);
        ctx.lineTo(-r * 0.5, -r * 0.9);
        ctx.lineTo(-r * 1.0, 0);
        ctx.lineTo(-r * 0.5, r * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'mirror': {
        ctx.fillStyle = ASTEROIDS_TOKENS.mirrorFill;
        ctx.strokeStyle = ASTEROIDS_TOKENS.mirrorStroke;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(r * 1.1, 0);
        ctx.lineTo(-r * 0.75, -r * 0.85);
        ctx.lineTo(-r * 0.35, 0);
        ctx.lineTo(-r * 0.75, r * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'leviathan_body': {
        ctx.fillStyle = ASTEROIDS_TOKENS.leviathanBody;
        ctx.strokeStyle = ASTEROIDS_TOKENS.leviathanStroke;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, 82, 34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ASTEROIDS_TOKENS.leviathanArmor;
        ctx.beginPath();
        ctx.ellipse(0, -6, 52, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'leviathan_part': {
        const pulse = 0.5 + 0.5 * Math.sin(world.tick * 0.22 + enemy.partIndex);
        ctx.fillStyle = ASTEROIDS_TOKENS.leviathanPartFill;
        ctx.strokeStyle = ASTEROIDS_TOKENS.leviathanPartStroke;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = ASTEROIDS_TOKENS.leviathanPartStroke;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.fillStyle = ASTEROIDS_TOKENS.leviathanPartCore;
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.4 + pulse * 0.14), 0, Math.PI * 2);
        ctx.fill();
        drawHpBar(ctx, r * 2, r + 6, enemy.hp, enemy.maxHp);
        break;
      }
    }
  },
};

const shipDrawer: ShapeDrawer<CanvasRenderingContext2D, AsteroidsComponentRegistry> = {
  draw(ctx, world, entity) {
    const player = world.getComponent(entity, 'AsteroidsPlayer');
    if (!player) return;

    const blinking =
      player.invulnerableTimer > 0 && Math.floor(world.tick / 4) % 2 === 0;
    if (blinking) ctx.globalAlpha *= 0.42;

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

    ctx.shadowBlur = 0;
    ctx.fillStyle = ASTEROIDS_TOKENS.shipCockpit;
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-2, -4.5);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-2, 4.5);
    ctx.closePath();
    ctx.fill();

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

    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, bottomColor);

    tracePolygon(ctx, r, ast.shapeSeed);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    tracePolygon(ctx, r, ast.shapeSeed);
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

    tracePolygon(ctx, r, ast.shapeSeed);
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
    ctx.shadowColor = ASTEROIDS_TOKENS.saucerRim;
    ctx.shadowBlur = 14;
    ctx.fillStyle = ASTEROIDS_TOKENS.saucerBody;
    ctx.strokeStyle = ASTEROIDS_TOKENS.saucerRim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 2, 18, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = ASTEROIDS_TOKENS.saucerDome;
    ctx.beginPath();
    ctx.arc(0, -1, 8.5, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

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
    } else if (vfx.kind === 'flare') {
      const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, Math.max(4, radius));
      grad.addColorStop(0, color);
      grad.addColorStop(1, ASTEROIDS_TOKENS.transparent);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, radius), 0, Math.PI * 2);
      ctx.fill();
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
  renderer.registerForegroundEffect('asteroids_fg', foregroundDrawer);
  renderer.registerShape('asteroids_field', fieldDrawer);
  renderer.registerShape('asteroids_portal', portalDrawer);
  renderer.registerShape('asteroids_structure', structureDrawer);
  renderer.registerShape('asteroids_interactable', interactableDrawer);
  renderer.registerShape('asteroids_enemy', enemyDrawer);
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
