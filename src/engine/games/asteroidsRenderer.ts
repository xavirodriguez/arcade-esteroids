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

export interface AsteroidsRenderActor {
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
  boss: (AsteroidsRenderActor & { name: string }) | null;
  shipClipFrame: number;
}

// #5 Hybrid sprite-or-procedural registry (guarantees zero invisible shapes)
export const asteroidsShapeRegistry = new HybridShapeRegistry<CanvasRenderingContext2D>();

function drawShipShape(
  ctx: CanvasRenderingContext2D,
  size: number,
  theme: VisualThemePack,
  elapsed: number,
): void {
  drawNeonShape(
    ctx,
    elapsed * 60,
    theme.shipStroke,
    theme.shipFill,
    theme.shipCore,
    theme.organic,
    (g, sx, sy) => {
      g.moveTo(size * 1.25 * sx, 0);
      g.lineTo(-size * 0.9 * sx, -size * 0.8 * sy);
      g.lineTo(-size * 0.45 * sx, 0);
      g.lineTo(-size * 0.9 * sx, size * 0.8 * sy);
      g.closePath();
    },
    (g) => {
      g.moveTo(size * 0.55, 0);
      g.lineTo(-size * 0.2, -size * 0.28);
      g.lineTo(-size * 0.05, 0);
      g.lineTo(-size * 0.2, size * 0.28);
      g.closePath();
    },
  );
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
        theme.organic ? 'rgba(124,45,18,0.22)' : 'rgba(244,63,94,0.22)',
        theme.shipCore,
        theme.organic,
        (g, sx, sy) => {
          g.ellipse(0, 0, size * sx, size * 0.44 * sy, 0, 0, Math.PI * 2);
        },
        (g) => {
          g.ellipse(0, -size * 0.22, size * 0.46, size * 0.26, 0, 0, Math.PI * 2);
        },
      );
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

export function renderAsteroidsScene(ctx: CanvasRenderingContext2D, s: AsteroidsRenderState): void {
  const { width: W, height: H, theme, level } = s;

  // #3 Parallax space layers (zero extra ECS entities)
  renderSpaceParallaxLayers(ctx, W, H, s.camX, s.camY, s.elapsed, theme, level.parallax);

  // Subtle solar storm overlay on Level 9
  if (s.solarPulseAlpha > 0.01) {
    ctx.save();
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = s.solarPulseAlpha * 0.22;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // #8 Warp speed lines scaled by ship velocity / dash
  const warpIntensity = s.shipDashTimer > 0 ? 0.95 : Math.max(0, (s.shipSpeedRatio - 0.65) * 0.9);
  drawWarpLines(ctx, W, H, s.elapsed, warpIntensity, theme.secondary);

  // Mines (with pulsing proximity aura)
  for (const m of s.mines) {
    const pulse = 0.55 + 0.45 * Math.sin(s.elapsed * 6 + m.x * 0.1);
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.strokeStyle = theme.volatileColor;
    ctx.globalAlpha = 0.25 + pulse * 0.35;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, m.radius * 2.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    ctx.rotate(s.elapsed * 0.8 + m.rotation);
    ctx.strokeStyle = theme.volatileColor;
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * m.radius * 0.55, Math.sin(a) * m.radius * 0.55);
      ctx.lineTo(Math.cos(a) * m.radius * 1.15, Math.sin(a) * m.radius * 1.15);
      ctx.stroke();
    }
    drawGlowOrb(ctx, 0, 0, m.radius * 0.58, theme.volatileColor, theme.shipCore, theme.organic);
    ctx.restore();
  }

  // Power-up capsules
  for (const p of s.powerups) {
    const col = p.kind === 'shield' ? theme.shieldColor : p.kind === 'nova' ? theme.secondary : theme.accent;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.sin(s.elapsed * 3) * 0.2);
    drawGlowOrb(ctx, 0, 0, 10, col, '#FFFFFF', theme.organic);
    ctx.fillStyle = '#0B1120';
    ctx.font = '800 10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const glyph = p.kind === 'shield' ? 'E' : p.kind === 'nova' ? 'N' : 'T';
    ctx.fillText(glyph, 0, 1);
    ctx.restore();
  }

  // Asteroids (with variant outlines & inner facets)
  for (const a of s.asteroids) {
    const variant: AsteroidVariant = a.variant ?? 'rock';
    const tier = a.tier ?? 3;
    const stroke = variantStroke(variant, tier, theme);
    const verts = a.vertices ?? [1, 0.9, 1.05, 0.85, 1, 0.95, 1.08, 0.88];

    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.rotation);

    if (!theme.organic && variant === 'volatile') {
      ctx.globalAlpha = 0.25 + 0.18 * Math.sin(s.elapsed * 8 + a.x);
      ctx.fillStyle = theme.volatileColor;
      ctx.beginPath();
      ctx.arc(0, 0, a.radius * 1.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.beginPath();
    for (let i = 0; i < verts.length; i++) {
      const ang = (i / verts.length) * Math.PI * 2;
      const r = a.radius * verts[i];
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    ctx.fillStyle =
      variant === 'crystal'
        ? (theme.organic ? 'rgba(15, 118, 110, 0.22)' : 'rgba(56, 189, 248, 0.2)')
        : variant === 'metal'
          ? (theme.organic ? 'rgba(68, 64, 60, 0.34)' : 'rgba(100, 116, 139, 0.42)')
          : theme.rockFill;
    ctx.fill();

    ctx.strokeStyle = stroke;
    ctx.lineWidth = variant === 'metal' ? 2.8 : 2.1;
    ctx.stroke();

    // Inner facet/core clue for special variants
    if (variant === 'crystal') {
      ctx.strokeStyle = theme.shipCore;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-a.radius * 0.45, 0);
      ctx.lineTo(0, -a.radius * 0.45);
      ctx.lineTo(a.radius * 0.45, 0);
      ctx.lineTo(0, a.radius * 0.45);
      ctx.closePath();
      ctx.stroke();
    } else if (variant === 'metal' && (a.hp ?? 1) > 1) {
      ctx.strokeStyle = theme.shipCore;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, a.radius * 0.46, 0, Math.PI * 2);
      ctx.stroke();
    } else if (variant === 'volatile') {
      ctx.fillStyle = theme.volatileColor;
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(s.elapsed * 10);
      ctx.beginPath();
      ctx.arc(0, 0, a.radius * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // UFO enemy saucers
  for (const u of s.ufos) {
    ctx.save();
    ctx.translate(u.x, u.y);
    asteroidsShapeRegistry.draw('ufo', ctx, u.radius * 1.15, theme, s.elapsed);
    // Sweeping light dots driven by clip frame
    for (let i = -1; i <= 1; i++) {
      const lit = (s.shipClipFrame + i + 3) % 3 === 0;
      ctx.fillStyle = lit ? theme.shipCore : theme.accent;
      ctx.beginPath();
      ctx.arc(i * 9, 2, lit ? 2.4 : 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Level 5 & Level 10 Boss ship
  if (s.boss) {
    const b = s.boss;
    ctx.save();
    ctx.translate(b.x, b.y);
    drawNeonShape(
      ctx,
      s.tick,
      theme.enemyColor,
      theme.organic ? 'rgba(124,45,18,0.28)' : 'rgba(244,63,94,0.25)',
      theme.shipCore,
      theme.organic,
      (g, sx, sy) => {
        g.moveTo(b.radius * 1.15 * sx, 0);
        g.lineTo(b.radius * 0.5 * sx, -b.radius * 0.72 * sy);
        g.lineTo(-b.radius * 0.9 * sx, -b.radius * 0.55 * sy);
        g.lineTo(-b.radius * 0.6 * sx, 0);
        g.lineTo(-b.radius * 0.9 * sx, b.radius * 0.55 * sy);
        g.lineTo(b.radius * 0.5 * sx, b.radius * 0.72 * sy);
        g.closePath();
      },
      (g) => {
        g.arc(0, 0, b.radius * 0.3, 0, Math.PI * 2);
      },
    );
    ctx.restore();
  }

  // Bullets (glow orbs!)
  for (const b of s.bullets) {
    const isEnemy = b.owner === 'enemy';
    drawGlowOrb(
      ctx,
      b.x,
      b.y,
      isEnemy ? 4.4 : 3.4,
      isEnemy ? theme.enemyColor : theme.laserColor,
      '#FFFFFF',
      theme.organic,
    );
  }

  // Ship + Thruster + Active Shield Bubble
  if (s.ship && s.shipVisible) {
    const st = s.ship;
    ctx.save();
    ctx.globalAlpha = s.shipAlpha ?? 1;
    ctx.translate(st.x, st.y);
    ctx.rotate(st.rotation);

    // Thruster flame modulated by clip frame
    if ((s.shipThrusting || s.shipDashTimer > 0) && s.isPlaying) {
      const flicker = 14 + (s.shipClipFrame % 3) * 5 + (s.shipDashTimer > 0 ? 12 : 0);
      ctx.fillStyle = s.shipDashTimer > 0 ? theme.secondary : theme.thrusterColor;
      ctx.beginPath();
      ctx.moveTo(-10, -4.5);
      ctx.lineTo(-10 - flicker, 0);
      ctx.lineTo(-10, 4.5);
      ctx.closePath();
      ctx.fill();
    }

    asteroidsShapeRegistry.draw('ship', ctx, 13.5, theme, s.elapsed);
    ctx.restore();

    if (s.shipShieldTimer > 0) {
      drawShieldBubble(ctx, st.x, st.y, 26, s.elapsed, theme.shieldColor);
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
  // Top-left Sector + Asteroid count
  ctx.fillStyle = theme.hudPanelBg;
  ctx.strokeStyle = theme.hudBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(14, 14, 214, 48, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = theme.accent;
  ctx.font = '800 10px system-ui, sans-serif';
  ctx.fillText(`SECTOR ${level.id}/10 · ${level.name.toUpperCase()}`, 24, 31, 194);
  ctx.fillStyle = theme.hudText;
  ctx.font = '600 11px monospace';
  const threatText = s.boss
    ? `JEFE ${Math.max(0, Math.round(s.boss.hp ?? 0))}/${s.boss.maxHp ?? 1}`
    : `${s.asteroids.length} rocas · ${s.ufos.length} OVNI`;
  ctx.fillText(`${threatText} · ${theme.label}`, 24, 49, 194);

  // Top-right Combo badge when active
  if (s.comboCount >= 2) {
    ctx.fillStyle = theme.hudPanelBg;
    ctx.strokeStyle = theme.secondary;
    ctx.beginPath();
    ctx.roundRect(W - 144, 14, 130, 40, 8);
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

  // Boss HP bar near top center
  if (s.boss && s.boss.maxHp) {
    const bw = 300;
    const bx = (W - bw) * 0.5;
    const by = 18;
    const ratio = Math.max(0, Math.min(1, (s.boss.hp ?? 0) / s.boss.maxHp));
    ctx.fillStyle = theme.hudPanelBg;
    ctx.strokeStyle = theme.enemyColor;
    ctx.beginPath();
    ctx.roundRect(bx - 10, by - 4, bw + 20, 30, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = theme.hudText;
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.boss.name.toUpperCase(), W * 0.5, by + 6);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(bx, by + 11, bw, 8);
    ctx.fillStyle = theme.enemyColor;
    ctx.fillRect(bx, by + 11, Math.round(bw * ratio), 8);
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
    ctx.roundRect(W * 0.5 - 245, s.boss ? 58 : 74, 490, 48, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.bannerText, W * 0.5, (s.boss ? 58 : 74) + 21, 464);
    ctx.fillStyle = theme.hudText;
    ctx.font = '500 11px system-ui, sans-serif';
    ctx.fillText(s.bannerSub, W * 0.5, (s.boss ? 58 : 74) + 38, 464);
    ctx.textAlign = 'left';
  }

  ctx.restore();
}
