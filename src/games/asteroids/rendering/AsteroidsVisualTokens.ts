import type { AsteroidsBiomeId } from '../types/config';

export interface BiomePalette {
  bgTop: string;
  bgBottom: string;
  nebulaA: string;
  nebulaB: string;
  planetRim: string;
  planetBody: string;
  planetRing: string;
  starTint: string;
  gridLine: string;
}

export const ASTEROIDS_BIOMES: Record<AsteroidsBiomeId, BiomePalette> = {
  'deep-indigo': {
    bgTop: '#060913',
    bgBottom: '#10182d',
    nebulaA: 'rgba(56, 189, 248, 0.10)',
    nebulaB: 'rgba(99, 102, 241, 0.11)',
    planetRim: 'rgba(125, 211, 252, 0.42)',
    planetBody: '#0c1528',
    planetRing: 'rgba(148, 163, 184, 0.22)',
    starTint: '#e2e8f0',
    gridLine: 'rgba(148, 163, 184, 0.045)',
  },
  'cobalt-nebula': {
    bgTop: '#050b18',
    bgBottom: '#0c2340',
    nebulaA: 'rgba(34, 211, 238, 0.13)',
    nebulaB: 'rgba(59, 130, 246, 0.14)',
    planetRim: 'rgba(34, 211, 238, 0.48)',
    planetBody: '#0a1e38',
    planetRing: 'rgba(103, 232, 249, 0.24)',
    starTint: '#cffafe',
    gridLine: 'rgba(56, 189, 248, 0.055)',
  },
  'solar-ember': {
    bgTop: '#14080a',
    bgBottom: '#2d1216',
    nebulaA: 'rgba(251, 146, 60, 0.14)',
    nebulaB: 'rgba(244, 63, 94, 0.11)',
    planetRim: 'rgba(253, 186, 116, 0.48)',
    planetBody: '#251013',
    planetRing: 'rgba(251, 146, 60, 0.22)',
    starTint: '#ffedd5',
    gridLine: 'rgba(251, 146, 60, 0.05)',
  },
  'emerald-rift': {
    bgTop: '#051212',
    bgBottom: '#0b2626',
    nebulaA: 'rgba(45, 212, 191, 0.12)',
    nebulaB: 'rgba(16, 185, 129, 0.12)',
    planetRim: 'rgba(94, 234, 212, 0.45)',
    planetBody: '#081d1d',
    planetRing: 'rgba(110, 231, 183, 0.22)',
    starTint: '#ccfbf1',
    gridLine: 'rgba(45, 212, 191, 0.05)',
  },
};

export const ASTEROIDS_TOKENS = {
  shipHull: '#f8fafc',
  shipTrim: '#38bdf8',
  shipCockpit: '#0c4a6e',
  shipCore: '#e0f2fe',
  thrustOuter: 'rgba(245, 158, 11, 0.78)',
  thrustInner: '#fef3c7',
  brakeJet: 'rgba(56, 189, 248, 0.72)',
  shieldFill: 'rgba(56, 189, 248, 0.16)',
  shieldStroke: 'rgba(125, 211, 252, 0.9)',
  bulletPlayerCore: '#ffffff',
  bulletPlayerGlow: '#38bdf8',
  bulletSaucerCore: '#ffe4e6',
  bulletSaucerGlow: '#f43f5e',
  rockFillTop: '#475569',
  rockFillBottom: '#1e293b',
  rockStroke: '#94a3b8',
  rockCrater: 'rgba(15, 23, 42, 0.55)',
  ironFillTop: '#64748b',
  ironFillBottom: '#273449',
  ironStroke: '#cbd5e1',
  ironHighlight: 'rgba(248, 250, 252, 0.28)',
  crystalFillTop: '#0ea5e9',
  crystalFillBottom: '#1e3a8a',
  crystalStroke: '#7dd3fc',
  crystalVein: 'rgba(224, 242, 254, 0.58)',
  saucerBody: '#334155',
  saucerRim: '#f43f5e',
  saucerDome: 'rgba(251, 113, 133, 0.55)',
  saucerCore: '#ffffff',
  shardFill: '#10b981',
  shardCore: '#ecfdf5',
  shardGlow: 'rgba(52, 211, 153, 0.5)',
  vfx: {
    cyan: '#38bdf8',
    amber: '#f59e0b',
    crimson: '#f43f5e',
    emerald: '#34d399',
    white: '#f8fafc',
  },
  starWhite: '#ffffff',
  shadowSoft: 'rgba(0, 0, 0, 0.4)',
} as const;
