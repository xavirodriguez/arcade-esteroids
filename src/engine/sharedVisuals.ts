import { VfxEngine, drawFastGlow, type VfxKind } from './vfxEngine';

/**
 * Shared visual theme / concept pack identifier (#9).
 * Swapping a pack changes palettes, stroke style, background atmosphere,
 * and glow behavior without touching physics or gameplay rules.
 */
export type VisualThemeId = 'neon-classic' | 'sumi-e' | 'paper-dusk' | 'nautical' | 'iceberg';

export const VISUAL_THEME_ORDER: VisualThemeId[] = [
  'neon-classic',
  'sumi-e',
  'paper-dusk',
  'nautical',
  'iceberg',
];

export interface VisualThemePack {
  id: VisualThemeId;
  index: number;
  label: string;
  shortDesc: string;
  organic: boolean;
  bgTop: string;
  bgMid: string;
  bgBot: string;
  starColor: string;
  nebulaA: string;
  nebulaB: string;
  milkyWay: string;
  planetBody: string;
  planetRing: string;
  stationColor: string;
  shipFill: string;
  shipStroke: string;
  shipCore: string;
  thrusterColor: string;
  laserColor: string;
  enemyColor: string;
  rockFill: string;
  rockLargeStroke: string;
  rockMedStroke: string;
  rockSmallStroke: string;
  crystalColor: string;
  metalColor: string;
  volatileColor: string;
  shieldColor: string;
  accent: string;
  secondary: string;
  hudText: string;
  hudPanelBg: string;
  hudBorder: string;
  scanlineAlpha: number;
  vignetteColor: string;
  vignetteStrength: number;
}

export const VISUAL_THEME_PACKS: Record<VisualThemeId, VisualThemePack> = {
  'neon-classic': {
    id: 'neon-classic',
    index: 0,
    label: 'Neón Clásico',
    shortDesc: 'Arcade vectorial oscuro con glow cian/ámbar.',
    organic: false,
    bgTop: '#050814',
    bgMid: '#0A1024',
    bgBot: '#060913',
    starColor: '#E2E8F0',
    nebulaA: 'rgba(56, 189, 248, 0.16)',
    nebulaB: 'rgba(168, 85, 247, 0.14)',
    milkyWay: 'rgba(147, 197, 253, 0.08)',
    planetBody: '#1E293B',
    planetRing: 'rgba(245, 158, 11, 0.45)',
    stationColor: '#64748B',
    shipFill: 'rgba(245, 158, 11, 0.28)',
    shipStroke: '#F59E0B',
    shipCore: '#FFFBEB',
    thrusterColor: '#38BDF8',
    laserColor: '#FDE047',
    enemyColor: '#F43F5E',
    rockFill: 'rgba(30, 41, 59, 0.72)',
    rockLargeStroke: '#CBD5E1',
    rockMedStroke: '#7DD3FC',
    rockSmallStroke: '#F59E0B',
    crystalColor: '#38BDF8',
    metalColor: '#94A3B8',
    volatileColor: '#FB7185',
    shieldColor: '#2DD4BF',
    accent: '#F59E0B',
    secondary: '#38BDF8',
    hudText: '#F8FAFC',
    hudPanelBg: 'rgba(7, 11, 20, 0.76)',
    hudBorder: 'rgba(245, 158, 11, 0.3)',
    scanlineAlpha: 0.05,
    vignetteColor: 'rgba(2, 4, 12, 0.7)',
    vignetteStrength: 0.42,
  },
  'sumi-e': {
    id: 'sumi-e',
    index: 1,
    label: 'Sumi-e',
    shortDesc: 'Papel washi, tinta china y acento bermellón.',
    organic: true,
    bgTop: '#EFE6D2',
    bgMid: '#E3D5BA',
    bgBot: '#D6C4A1',
    starColor: '#4A3F35',
    nebulaA: 'rgba(74, 63, 53, 0.08)',
    nebulaB: 'rgba(194, 59, 43, 0.07)',
    milkyWay: 'rgba(42, 34, 27, 0.06)',
    planetBody: '#C23B2B',
    planetRing: 'rgba(42, 34, 27, 0.32)',
    stationColor: '#5C4D3C',
    shipFill: 'rgba(28, 25, 23, 0.16)',
    shipStroke: '#1C1917',
    shipCore: '#C23B2B',
    thrusterColor: '#C23B2B',
    laserColor: '#B91C1C',
    enemyColor: '#7C2D12',
    rockFill: 'rgba(87, 75, 62, 0.25)',
    rockLargeStroke: '#292524',
    rockMedStroke: '#44403C',
    rockSmallStroke: '#C23B2B',
    crystalColor: '#0F766E',
    metalColor: '#44403C',
    volatileColor: '#C23B2B',
    shieldColor: '#0F766E',
    accent: '#C23B2B',
    secondary: '#1C1917',
    hudText: '#1C1917',
    hudPanelBg: 'rgba(244, 237, 222, 0.84)',
    hudBorder: 'rgba(41, 37, 36, 0.35)',
    scanlineAlpha: 0,
    vignetteColor: 'rgba(58, 42, 26, 0.42)',
    vignetteStrength: 0.26,
  },
  'paper-dusk': {
    id: 'paper-dusk',
    index: 2,
    label: 'Paper Dusk',
    shortDesc: 'Atardecer editorial en papel crema, ciruela y oro.',
    organic: true,
    bgTop: '#2E233F',
    bgMid: '#6E455B',
    bgBot: '#D99173',
    starColor: '#FEF3C7',
    nebulaA: 'rgba(251, 191, 36, 0.16)',
    nebulaB: 'rgba(131, 56, 108, 0.18)',
    milkyWay: 'rgba(254, 243, 199, 0.1)',
    planetBody: '#FCE7F3',
    planetRing: 'rgba(251, 191, 36, 0.5)',
    stationColor: '#43284A',
    shipFill: 'rgba(254, 243, 199, 0.3)',
    shipStroke: '#FDE68A',
    shipCore: '#FFFFFF',
    thrusterColor: '#FB7185',
    laserColor: '#FEF08A',
    enemyColor: '#4C1D95',
    rockFill: 'rgba(46, 35, 63, 0.6)',
    rockLargeStroke: '#FDE68A',
    rockMedStroke: '#FDBA74',
    rockSmallStroke: '#FDA4AF',
    crystalColor: '#FDE68A',
    metalColor: '#C4B5FD',
    volatileColor: '#F43F5E',
    shieldColor: '#5EEAD4',
    accent: '#FBBF24',
    secondary: '#FDE68A',
    hudText: '#FFFBEB',
    hudPanelBg: 'rgba(34, 22, 46, 0.74)',
    hudBorder: 'rgba(253, 230, 138, 0.35)',
    scanlineAlpha: 0,
    vignetteColor: 'rgba(30, 16, 40, 0.52)',
    vignetteStrength: 0.3,
  },
  nautical: {
    id: 'nautical',
    index: 3,
    label: 'Náutico',
    shortDesc: 'Carta marina nocturna en azul abisal, latón y turquesa.',
    organic: false,
    bgTop: '#041C2C',
    bgMid: '#072D44',
    bgBot: '#093B54',
    starColor: '#CCFBF1',
    nebulaA: 'rgba(45, 212, 191, 0.15)',
    nebulaB: 'rgba(14, 165, 233, 0.12)',
    milkyWay: 'rgba(204, 251, 241, 0.08)',
    planetBody: '#0F4C5C',
    planetRing: 'rgba(217, 179, 95, 0.55)',
    stationColor: '#52796F',
    shipFill: 'rgba(217, 179, 95, 0.28)',
    shipStroke: '#E9C46A',
    shipCore: '#FEF9C3',
    thrusterColor: '#2DD4BF',
    laserColor: '#5EEAD4',
    enemyColor: '#E76F51',
    rockFill: 'rgba(11, 45, 66, 0.78)',
    rockLargeStroke: '#84A98C',
    rockMedStroke: '#2DD4BF',
    rockSmallStroke: '#E9C46A',
    crystalColor: '#2DD4BF',
    metalColor: '#94A3B8',
    volatileColor: '#E76F51',
    shieldColor: '#67E8F9',
    accent: '#E9C46A',
    secondary: '#2DD4BF',
    hudText: '#F0FDFA',
    hudPanelBg: 'rgba(4, 22, 34, 0.78)',
    hudBorder: 'rgba(233, 196, 106, 0.35)',
    scanlineAlpha: 0.025,
    vignetteColor: 'rgba(2, 12, 22, 0.65)',
    vignetteStrength: 0.38,
  },
  iceberg: {
    id: 'iceberg',
    index: 4,
    label: 'Iceberg',
    shortDesc: 'Ártico luminoso con cristal glaciar, escarcha y aurora.',
    organic: false,
    bgTop: '#0C1E35',
    bgMid: '#183654',
    bgBot: '#29577A',
    starColor: '#F0F9FF',
    nebulaA: 'rgba(125, 211, 252, 0.18)',
    nebulaB: 'rgba(52, 211, 153, 0.14)',
    milkyWay: 'rgba(224, 242, 254, 0.12)',
    planetBody: '#BAE6FD',
    planetRing: 'rgba(52, 211, 153, 0.48)',
    stationColor: '#94A3B8',
    shipFill: 'rgba(224, 242, 254, 0.3)',
    shipStroke: '#7DD3FC',
    shipCore: '#FFFFFF',
    thrusterColor: '#34D399',
    laserColor: '#E0F2FE',
    enemyColor: '#FB7185',
    rockFill: 'rgba(14, 42, 71, 0.66)',
    rockLargeStroke: '#E0F2FE',
    rockMedStroke: '#7DD3FC',
    rockSmallStroke: '#34D399',
    crystalColor: '#67E8F9',
    metalColor: '#CBD5E1',
    volatileColor: '#F472B6',
    shieldColor: '#6EE7B7',
    accent: '#7DD3FC',
    secondary: '#34D399',
    hudText: '#F0F9FF',
    hudPanelBg: 'rgba(8, 22, 38, 0.74)',
    hudBorder: 'rgba(125, 211, 252, 0.38)',
    scanlineAlpha: 0.02,
    vignetteColor: 'rgba(4, 14, 28, 0.56)',
    vignetteStrength: 0.32,
  },
};

export function getThemePackByIndex(index: number): VisualThemePack {
  const safe = Math.max(0, Math.min(VISUAL_THEME_ORDER.length - 1, Math.round(index)));
  return VISUAL_THEME_PACKS[VISUAL_THEME_ORDER[safe]];
}

// ===== #1 Unified Juice Catalog & Orchestrator =====

export type JuiceEventId =
  | 'impact'
  | 'explosion_small'
  | 'explosion_large'
  | 'crystal_shatter'
  | 'boss_hit'
  | 'boss_defeat'
  | 'player_hit'
  | 'shield_pulse'
  | 'warp_dash'
  | 'nova_blast'
  | 'powerup'
  | 'combo_up'
  | 'level_clear'
  | 'overheat';

export interface JuicePreset {
  family: 'spark' | 'shard' | 'smoke' | 'ember' | 'bubble';
  count: number;
  speedMin: number;
  speedMax: number;
  maxAge: number;
  trauma: number;
  hitstop: number;
  flashAlpha: number;
  ringRadius: number;
  ringLineWidth: number;
  speedlines?: number;
  tintKey: 'accent' | 'secondary' | 'crystalColor' | 'volatileColor' | 'shieldColor' | 'enemyColor' | 'laserColor';
}

export const JUICE_CATALOG: Record<JuiceEventId, JuicePreset> = {
  impact: {
    family: 'spark',
    count: 8,
    speedMin: 60,
    speedMax: 180,
    maxAge: 0.28,
    trauma: 0.1,
    hitstop: 0,
    flashAlpha: 0,
    ringRadius: 24,
    ringLineWidth: 2,
    tintKey: 'laserColor',
  },
  explosion_small: {
    family: 'spark',
    count: 14,
    speedMin: 70,
    speedMax: 240,
    maxAge: 0.44,
    trauma: 0.22,
    hitstop: 0.015,
    flashAlpha: 0.06,
    ringRadius: 42,
    ringLineWidth: 2.5,
    tintKey: 'accent',
  },
  explosion_large: {
    family: 'shard',
    count: 22,
    speedMin: 80,
    speedMax: 290,
    maxAge: 0.62,
    trauma: 0.42,
    hitstop: 0.038,
    flashAlpha: 0.14,
    ringRadius: 78,
    ringLineWidth: 3.5,
    tintKey: 'accent',
  },
  crystal_shatter: {
    family: 'shard',
    count: 20,
    speedMin: 90,
    speedMax: 270,
    maxAge: 0.55,
    trauma: 0.3,
    hitstop: 0.028,
    flashAlpha: 0.12,
    ringRadius: 64,
    ringLineWidth: 3,
    tintKey: 'crystalColor',
  },
  boss_hit: {
    family: 'ember',
    count: 12,
    speedMin: 60,
    speedMax: 220,
    maxAge: 0.38,
    trauma: 0.25,
    hitstop: 0.022,
    flashAlpha: 0.08,
    ringRadius: 46,
    ringLineWidth: 2.5,
    tintKey: 'enemyColor',
  },
  boss_defeat: {
    family: 'spark',
    count: 42,
    speedMin: 90,
    speedMax: 380,
    maxAge: 0.9,
    trauma: 0.85,
    hitstop: 0.085,
    flashAlpha: 0.35,
    ringRadius: 180,
    ringLineWidth: 5,
    speedlines: 0.7,
    tintKey: 'accent',
  },
  player_hit: {
    family: 'shard',
    count: 26,
    speedMin: 90,
    speedMax: 310,
    maxAge: 0.68,
    trauma: 0.72,
    hitstop: 0.065,
    flashAlpha: 0.28,
    ringRadius: 96,
    ringLineWidth: 4,
    tintKey: 'volatileColor',
  },
  shield_pulse: {
    family: 'bubble',
    count: 16,
    speedMin: 70,
    speedMax: 210,
    maxAge: 0.45,
    trauma: 0.18,
    hitstop: 0,
    flashAlpha: 0.08,
    ringRadius: 112,
    ringLineWidth: 4,
    tintKey: 'shieldColor',
  },
  warp_dash: {
    family: 'spark',
    count: 14,
    speedMin: 120,
    speedMax: 310,
    maxAge: 0.34,
    trauma: 0.18,
    hitstop: 0,
    flashAlpha: 0.07,
    ringRadius: 60,
    ringLineWidth: 3,
    speedlines: 0.85,
    tintKey: 'secondary',
  },
  nova_blast: {
    family: 'spark',
    count: 38,
    speedMin: 130,
    speedMax: 420,
    maxAge: 0.72,
    trauma: 0.76,
    hitstop: 0.055,
    flashAlpha: 0.32,
    ringRadius: 260,
    ringLineWidth: 6,
    speedlines: 0.65,
    tintKey: 'secondary',
  },
  powerup: {
    family: 'spark',
    count: 16,
    speedMin: 70,
    speedMax: 220,
    maxAge: 0.5,
    trauma: 0.1,
    hitstop: 0,
    flashAlpha: 0.12,
    ringRadius: 58,
    ringLineWidth: 3,
    tintKey: 'secondary',
  },
  combo_up: {
    family: 'spark',
    count: 8,
    speedMin: 50,
    speedMax: 160,
    maxAge: 0.34,
    trauma: 0.08,
    hitstop: 0,
    flashAlpha: 0,
    ringRadius: 34,
    ringLineWidth: 2,
    tintKey: 'accent',
  },
  level_clear: {
    family: 'spark',
    count: 34,
    speedMin: 90,
    speedMax: 340,
    maxAge: 0.85,
    trauma: 0.32,
    hitstop: 0.04,
    flashAlpha: 0.24,
    ringRadius: 160,
    ringLineWidth: 4,
    speedlines: 0.9,
    tintKey: 'secondary',
  },
  overheat: {
    family: 'smoke',
    count: 10,
    speedMin: 35,
    speedMax: 110,
    maxAge: 0.55,
    trauma: 0.12,
    hitstop: 0,
    flashAlpha: 0.06,
    ringRadius: 36,
    ringLineWidth: 2,
    tintKey: 'volatileColor',
  },
};

export interface JuiceIntensityMultipliers {
  id: 'subtle' | 'balanced' | 'intense';
  label: string;
  particles: number;
  trauma: number;
  hitstop: number;
  flash: number;
  ring: number;
}

export const JUICE_INTENSITY_PROFILES: Record<'subtle' | 'balanced' | 'intense', JuiceIntensityMultipliers> = {
  subtle: {
    id: 'subtle',
    label: 'Sutil',
    particles: 0.55,
    trauma: 0.45,
    hitstop: 0.35,
    flash: 0.3,
    ring: 0.82,
  },
  balanced: {
    id: 'balanced',
    label: 'Arcade',
    particles: 1.0,
    trauma: 1.0,
    hitstop: 1.0,
    flash: 1.0,
    ring: 1.0,
  },
  intense: {
    id: 'intense',
    label: 'Intenso',
    particles: 1.45,
    trauma: 1.35,
    hitstop: 1.25,
    flash: 1.25,
    ring: 1.18,
  },
};

export function scaleJuicePreset(
  preset: JuicePreset,
  intensity: 'subtle' | 'balanced' | 'intense',
  organic: boolean,
): {
  count: number;
  trauma: number;
  hitstop: number;
  flashAlpha: number;
  ringRadius: number;
  ringLineWidth: number;
  speedlines: number;
} {
  const m = JUICE_INTENSITY_PROFILES[intensity];
  return {
    count: Math.max(2, Math.min(64, Math.round(preset.count * m.particles))),
    trauma: Math.min(1, preset.trauma * m.trauma),
    hitstop: Math.min(0.11, preset.hitstop * m.hitstop),
    flashAlpha: organic ? 0 : Math.min(0.45, preset.flashAlpha * m.flash),
    ringRadius: preset.ringRadius > 0 ? Math.max(12, Math.round(preset.ringRadius * m.ring)) : 0,
    ringLineWidth: preset.ringLineWidth,
    speedlines: preset.speedlines ? Math.min(1, preset.speedlines * (organic ? 0.45 : m.flash)) : 0,
  };
}

/**
 * Decoupled presentation orchestrator mirroring ArcadeGames' JuiceOrchestrator.
 * Simulation emits semantic event IDs without touching canvas, colors, or RNG.
 */
export class JuiceOrchestrator {
  constructor(private readonly vfx: VfxEngine) {}

  public dispatch(
    eventId: JuiceEventId,
    x: number,
    y: number,
    theme: VisualThemePack,
    opts?: {
      colorOverride?: string;
      label?: string;
      scale?: number;
      intensity?: 'subtle' | 'balanced' | 'intense';
      visualSeed?: number;
    },
  ): void {
    const preset = JUICE_CATALOG[eventId];
    const scaled = scaleJuicePreset(preset, opts?.intensity ?? 'balanced', Boolean(theme.organic));
    const tint = opts?.colorOverride ?? theme[preset.tintKey];
    if (opts?.visualSeed !== undefined) {
      this.vfx.setVisualSeed(opts.visualSeed);
    }
    this.vfx.burst(x, y, tint, scaled.count, {
      kind: preset.family as VfxKind,
      speedMin: preset.speedMin,
      speedMax: preset.speedMax,
      maxAge: preset.maxAge,
      gravity: theme.organic && preset.family === 'shard' ? 140 : 0,
      drag: preset.family === 'smoke' ? 0.92 : 0.95,
    });
    if (scaled.ringRadius > 0) {
      this.vfx.ring(x, y, tint, scaled.ringRadius, Math.max(0.24, preset.maxAge * 0.72), scaled.ringLineWidth);
    }
    if (scaled.trauma > 0) {
      this.vfx.addTrauma(scaled.trauma);
    }
    if (scaled.hitstop > 0) {
      this.vfx.triggerHitstop(scaled.hitstop);
    }
    if (scaled.flashAlpha > 0) {
      this.vfx.flash(tint, scaled.flashAlpha);
    }
    if (scaled.speedlines > 0) {
      this.vfx.setSpeedlines(scaled.speedlines);
    }
    if (opts?.label) {
      this.vfx.floatText(x, y - 16, opts.label, tint, opts.scale ?? 1.0, 0.88);
    }
    this.vfx.triggerPulseGlow(Math.min(0.95, scaled.trauma * 1.4 + (theme.organic ? 0.08 : 0.2)));
  }
}

// ===== #2 & #4 Shared Procedural Math & Neon/Glow Primitives =====

export function computeNeonPulse(tick: number): number {
  return 1 + 0.06 * Math.sin(tick * 0.14);
}

export function computeCRTScanlineAlpha(timePhase: number, lineY: number): number {
  return 0.15 + 0.05 * Math.sin(timePhase * 5 + lineY * 0.1);
}

export interface WarpLineSeed {
  angle: number;
  radius: number;
  speed: number;
}

export function computeWarpLineState(
  line: WarpLineSeed,
  timePhase: number,
  maxRadius: number,
): { x: number; y: number; alpha: number } {
  const currentRadius = ((line.radius + timePhase * line.speed) % maxRadius + maxRadius) % maxRadius;
  const x = Math.cos(line.angle) * currentRadius;
  const y = Math.sin(line.angle) * currentRadius;
  const alpha = Math.min(1, currentRadius / Math.max(1, maxRadius * 0.3));
  return { x, y, alpha };
}

export function computeShieldBubbleParams(timePhase: number): { pulseFactor: number; pulseAlpha: number } {
  return {
    pulseFactor: 1 + 0.05 * Math.sin(timePhase * 4),
    pulseAlpha: 0.4 + 0.2 * Math.sin(timePhase * 4),
  };
}

/**
 * Standardized 3-pass neon shape renderer (outline pulse + translucent fill + bright core),
 * respecting organic/ink themes (sumi-e, paper-dusk) by swapping additive blur for crisp ink edges.
 */
export function drawNeonShape(
  ctx: CanvasRenderingContext2D,
  tick: number,
  color: string,
  fillColor: string,
  coreColor: string,
  organic: boolean,
  drawOutline: (ctx: CanvasRenderingContext2D, scaleX: number, scaleY: number) => void,
  drawCore: (ctx: CanvasRenderingContext2D) => void,
): void {
  ctx.save();
  const pulse = organic ? 1 : computeNeonPulse(tick);

  if (!organic) {
    // Soft outer glow pass without costly shadowBlur
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = color;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    drawOutline(ctx, pulse, pulse);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Fill body
  ctx.fillStyle = fillColor;
  ctx.beginPath();
  drawOutline(ctx, 1, 1);
  ctx.fill();

  // Primary outline
  ctx.strokeStyle = color;
  ctx.lineWidth = organic ? 2.4 : 2.1;
  ctx.beginPath();
  drawOutline(ctx, pulse, 1);
  ctx.stroke();

  // Inner bright core
  ctx.fillStyle = coreColor;
  ctx.beginPath();
  drawCore(ctx);
  ctx.fill();
  ctx.restore();
}

export function drawGlowOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  coreColor: string,
  organic = false,
): void {
  if (!organic) {
    drawFastGlow(ctx, x, y, radius * 3.2, color, 0.52);
  }
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = coreColor;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawShieldBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  baseRadius: number,
  timePhase: number,
  color: string,
): void {
  const { pulseFactor, pulseAlpha } = computeShieldBubbleParams(timePhase);
  const r = baseRadius * pulseFactor;
  ctx.save();
  ctx.globalAlpha = pulseAlpha * 0.35;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = Math.min(1, pulseAlpha + 0.35);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.arc(x, y, r, timePhase * 1.4, timePhase * 1.4 + Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

export function drawWarpLines(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timePhase: number,
  intensity: number,
  color: string,
): void {
  if (intensity <= 0.04) return;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.hypot(cx, cy);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 20; i++) {
    const seed: WarpLineSeed = {
      angle: (i / 20) * Math.PI * 2 + 0.13,
      radius: (i * 57) % maxR,
      speed: 260 + (i % 4) * 90,
    };
    const st = computeWarpLineState(seed, timePhase, maxR);
    ctx.globalAlpha = st.alpha * intensity * 0.55;
    const len = 18 + intensity * 42;
    ctx.beginPath();
    ctx.moveTo(cx + st.x, cy + st.y);
    ctx.lineTo(
      cx + Math.cos(seed.angle) * (Math.hypot(st.x, st.y) + len),
      cy + Math.sin(seed.angle) * (Math.hypot(st.x, st.y) + len),
    );
    ctx.stroke();
  }
  ctx.restore();
}

// ===== #3 Parallax Space Background Layers (zero ECS entity cost) =====

export interface SpaceParallaxConfig {
  showNebula: boolean;
  showMilkyWay: boolean;
  showBelt: boolean;
  showStation: boolean;
  showPlanet: boolean;
}

export function renderSpaceParallaxLayers(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  camX: number,
  camY: number,
  elapsed: number,
  theme: VisualThemePack,
  layers: SpaceParallaxConfig,
): void {
  // Base gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, theme.bgTop);
  bg.addColorStop(0.55, theme.bgMid);
  bg.addColorStop(1, theme.bgBot);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle paper grain / wash texture for organic themes
  if (theme.organic) {
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = theme.starColor;
    for (let i = 0; i < 42; i++) {
      const gx = ((i * 173 + elapsed * 2) % w);
      const gy = ((i * 97) % h);
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }
    ctx.restore();
  }

  // Layer 1: Diffuse Milky Way band
  if (layers.showMilkyWay) {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(-0.42);
    const mw = ctx.createLinearGradient(0, -140, 0, 140);
    mw.addColorStop(0, 'rgba(0,0,0,0)');
    mw.addColorStop(0.5, theme.milkyWay);
    mw.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mw;
    ctx.fillRect(-w, -140, w * 2, 280);
    ctx.restore();
  }

  // Layer 2: Drifting Nebula clouds
  if (layers.showNebula) {
    const nx1 = (((w * 0.28 - camX * 0.06 + Math.sin(elapsed * 0.14) * 24) % w) + w) % w;
    const ny1 = (((h * 0.32 - camY * 0.05) % h) + h) % h;
    const nx2 = (((w * 0.72 - camX * 0.08 - Math.cos(elapsed * 0.11) * 18) % w) + w) % w;
    const ny2 = (((h * 0.68 - camY * 0.06) % h) + h) % h;
    ctx.save();
    if (!theme.organic) ctx.globalCompositeOperation = 'lighter';
    const g1 = ctx.createRadialGradient(nx1, ny1, 10, nx1, ny1, 210);
    g1.addColorStop(0, theme.nebulaA);
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(nx1 - 210, ny1 - 210, 420, 420);
    const g2 = ctx.createRadialGradient(nx2, ny2, 10, nx2, ny2, 190);
    g2.addColorStop(0, theme.nebulaB);
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(nx2 - 190, ny2 - 190, 380, 380);
    ctx.restore();
  }

  // Layer 3: Multi-depth Scrolling Starfield (3 parallax speeds)
  ctx.save();
  ctx.fillStyle = theme.starColor;
  for (let i = 0; i < 66; i++) {
    const depth = (i % 3) + 1;
    const factor = depth === 1 ? 0.05 : depth === 2 ? 0.11 : 0.18;
    const sx = ((((i * 127.3) - camX * factor - elapsed * (depth * 2.5)) % w) + w) % w;
    const sy = ((((i * 83.7) - camY * factor) % h) + h) % h;
    const twinkle = 0.38 + 0.62 * Math.abs(Math.sin(elapsed * (1.2 + depth * 0.6) + i * 1.9));
    ctx.globalAlpha = (theme.organic ? 0.25 : 0.5) * twinkle * (0.55 + depth * 0.15);
    const sz = depth === 3 ? 2.2 : depth === 2 ? 1.5 : 1;
    ctx.fillRect(sx, sy, sz, sz);
  }
  ctx.restore();

  // Layer 4: Ringed Planet silhouette
  if (layers.showPlanet) {
    const px = (((w * 0.78 - camX * 0.04) % (w + 160)) + (w + 160)) % (w + 160) - 80;
    const py = h * 0.24 + Math.sin(elapsed * 0.2) * 3 - camY * 0.03;
    ctx.save();
    ctx.translate(px, py);
    // Back ring half
    ctx.strokeStyle = theme.planetRing;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 82, 18, -0.22, Math.PI, Math.PI * 2);
    ctx.stroke();

    // Planet sphere
    ctx.fillStyle = theme.planetBody;
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fill();
    if (!theme.organic) {
      const sh = ctx.createRadialGradient(-14, -14, 6, 0, 0, 44);
      sh.addColorStop(0, 'rgba(255,255,255,0.2)');
      sh.addColorStop(0.65, 'rgba(0,0,0,0)');
      sh.addColorStop(1, 'rgba(0,0,0,0.45)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.fill();
    }

    // Front ring half
    ctx.strokeStyle = theme.planetRing;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 82, 18, -0.22, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  // Layer 5: Distant Asteroid Belt silhouette
  if (layers.showBelt) {
    ctx.save();
    ctx.fillStyle = theme.stationColor;
    ctx.globalAlpha = theme.organic ? 0.14 : 0.18;
    for (let i = 0; i < 18; i++) {
      const bx = ((((i * 58) - camX * 0.09 - elapsed * 4) % (w + 60)) + (w + 60)) % (w + 60) - 30;
      const by = h * 0.62 + Math.sin(i * 0.7) * 52 + Math.cos(i * 1.9) * 18 - camY * 0.07;
      const r = 4 + (i % 4) * 2.8;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Layer 6: Distant Space Station silhouette
  if (layers.showStation) {
    const sx = (((w * 0.18 - camX * 0.05) % (w + 180)) + (w + 180)) % (w + 180) - 90;
    const sy = h * 0.72 - camY * 0.04;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(elapsed * 0.08);
    ctx.strokeStyle = theme.stationColor;
    ctx.globalAlpha = theme.organic ? 0.28 : 0.34;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.moveTo(-36, 0); ctx.lineTo(36, 0);
    ctx.moveTo(0, -36); ctx.lineTo(0, 36);
    ctx.stroke();
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.4 + 0.4 * Math.sin(elapsed * 4);
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ===== #5 Hybrid Sprite-or-Procedural Registry =====

export type ProceduralDrawer<TCtx = CanvasRenderingContext2D> = (
  ctx: TCtx,
  size: number,
  theme: VisualThemePack,
  elapsed: number,
) => void;

export class HybridShapeRegistry<TCtx = CanvasRenderingContext2D> {
  private procedural = new Map<string, ProceduralDrawer<TCtx>>();
  private spriteLoadFailed = new Set<string>();

  public registerProcedural(shape: string, drawer: ProceduralDrawer<TCtx>): void {
    this.procedural.set(shape, drawer);
  }

  public hasShape(shape: string): boolean {
    return this.procedural.has(shape);
  }

  public markSpriteFailed(shape: string): void {
    this.spriteLoadFailed.add(shape);
  }

  public listShapes(): string[] {
    return [...this.procedural.keys()];
  }

  public draw(
    shape: string,
    ctx: TCtx,
    size: number,
    theme: VisualThemePack,
    elapsed: number,
    spriteAttempt?: () => boolean,
  ): 'sprite' | 'procedural' | 'placeholder' {
    // Organic themes (sumi-e / paper-dusk) always prefer procedural ink art
    if (!theme.organic && !this.spriteLoadFailed.has(shape) && spriteAttempt) {
      if (spriteAttempt()) return 'sprite';
    }
    const drawer = this.procedural.get(shape);
    if (drawer) {
      drawer(ctx, size, theme, elapsed);
      return 'procedural';
    }
    return 'placeholder';
  }
}

// ===== #6 Clip Animator with Frame Events =====

export interface ClipFrameEvent {
  frame: number;
  kind: 'sfx' | 'vfx' | 'hit';
  name: string;
}

export interface SpriteClipDef {
  id: string;
  frameCount: number;
  fps: number;
  loop: boolean;
  events?: ClipFrameEvent[];
}

export interface ClipAnimatorState {
  clipId: string;
  frame: number;
  elapsed: number;
  finished: boolean;
}

export function createClipAnimator(clipId: string): ClipAnimatorState {
  return { clipId, frame: 0, elapsed: 0, finished: false };
}

export function updateClipAnimator(
  state: ClipAnimatorState,
  clips: Record<string, SpriteClipDef>,
  dt: number,
): ClipFrameEvent[] {
  const def = clips[state.clipId];
  if (!def || state.finished) return [];
  const prevFrame = state.frame;
  state.elapsed += dt;
  const rawFrame = Math.floor(state.elapsed * def.fps);
  if (def.loop) {
    state.frame = rawFrame % def.frameCount;
  } else if (rawFrame >= def.frameCount - 1) {
    state.frame = def.frameCount - 1;
    state.finished = true;
  } else {
    state.frame = rawFrame;
  }

  if (state.frame === prevFrame || !def.events) return [];
  return def.events.filter((ev) => ev.frame === state.frame);
}

// ===== #10 Canvas/Skia Drawer Parity Audit =====

export interface ParityAuditResult {
  ok: boolean;
  missingInCanvas: string[];
  missingInSkia: string[];
  covered: string[];
}

export function auditDrawerParity(
  requiredShapes: string[],
  canvasDrawers: Set<string>,
  skiaDrawers: Set<string>,
): ParityAuditResult {
  const missingInCanvas: string[] = [];
  const missingInSkia: string[] = [];
  const covered: string[] = [];
  for (const s of requiredShapes) {
    const c = canvasDrawers.has(s);
    const k = skiaDrawers.has(s);
    if (!c) missingInCanvas.push(s);
    if (!k) missingInSkia.push(s);
    if (c && k) covered.push(s);
  }
  return {
    ok: missingInCanvas.length === 0 && missingInSkia.length === 0,
    missingInCanvas,
    missingInSkia,
    covered,
  };
}
