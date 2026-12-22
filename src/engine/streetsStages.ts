import { LANE_MAX_Z, LANE_MIN_Z } from './streetsRules';

export type StageBackdropStyle =
  | 'city'
  | 'bridge'
  | 'bar'
  | 'alley'
  | 'arcade'
  | 'dock'
  | 'factory'
  | 'dojo'
  | 'elevator'
  | 'penthouse';

export type EnemyArchetype = 'galsia' | 'signal' | 'donovan' | 'boss';

export interface StageZoneSpec {
  lockX: number;
  triggerX: number;
  enemies: Array<{ archetype: EnemyArchetype; offsetX: number; z: number }>;
}

export interface StagePropSpec {
  x: number;
  z: number;
  kind: 'crate' | 'barrel';
  drop: 'chicken' | 'pipe' | 'cash' | 'none';
}

export interface StageSignSpec {
  x: number;
  w: number;
  h: number;
  text: string;
  bg: string;
  fg: string;
  glow: string;
}

export interface StagePalette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  horizonGlow: string;
  horizonSecondary: string;
  skylineTint: string;
  wallBg: string;
  wallAlt: string;
  wallAccent: string;
  cornice: string;
  sidewalk: string;
  curbTop: string;
  curbSide: string;
  roadTop: string;
  roadMid: string;
  roadBottom: string;
  laneStripe: string;
  lampPole: string;
  lampBulb: string;
  lampPool: string;
  bottomCurb: string;
  bottomBg: string;
  bossAccent: string;
  accent: string;
}

export interface StreetStageSpec {
  id: number; // 1..10
  name: string;
  subtitle: string;
  backdrop: StageBackdropStyle;
  bossName: string;
  bossHp: number;
  bossDmg: number;
  bossSpeedMult: number;
  enemyHpScale: number;
  enemyDmgScale: number;
  palette: StagePalette;
  signs: StageSignSpec[];
  props: StagePropSpec[];
  zones: [StageZoneSpec, StageZoneSpec, StageZoneSpec];
}

function zLane(frac: number): number {
  return Math.round(LANE_MIN_Z + (LANE_MAX_Z - LANE_MIN_Z) * frac);
}

export const STREET_STAGES: StreetStageSpec[] = [
  // 1. Avenida Central (Classic SoR2 twilight downtown)
  {
    id: 1,
    name: 'Avenida Central',
    subtitle: 'Distrito comercial · Anochecer',
    backdrop: 'city',
    bossName: 'El Carnicero',
    bossHp: 210,
    bossDmg: 15,
    bossSpeedMult: 0.94,
    enemyHpScale: 0.95,
    enemyDmgScale: 0.95,
    palette: {
      skyTop: '#0D1020', skyMid: '#1E1B3A', skyBottom: '#4C1D3D',
      horizonGlow: 'rgba(245, 158, 11, 0.24)', horizonSecondary: 'rgba(244, 63, 94, 0.1)',
      skylineTint: '#121724',
      wallBg: '#1B1F29', wallAlt: '#231C26', wallAccent: '#1A232D', cornice: '#2D3546',
      sidewalk: '#272E3B', curbTop: '#3B4559', curbSide: '#141820',
      roadTop: '#222836', roadMid: '#191E29', roadBottom: '#121620',
      laneStripe: 'rgba(245, 158, 11, 0.34)',
      lampPole: '#334155', lampBulb: '#FEF3C7', lampPool: 'rgba(251, 191, 36, 0.16)',
      bottomCurb: '#252C3B', bottomBg: '#0D1017',
      bossAccent: '#F43F5E', accent: '#F59E0B',
    },
    signs: [
      { x: 110, w: 118, h: 30, text: 'BAR AZUL', bg: '#1D283A', fg: '#38BDF8', glow: 'rgba(56,189,248,0.22)' },
      { x: 420, w: 134, h: 32, text: 'ARCADE 92', bg: '#2C1420', fg: '#F43F5E', glow: 'rgba(244,63,94,0.24)' },
      { x: 770, w: 128, h: 30, text: 'GIMNASIO', bg: '#2B2012', fg: '#F59E0B', glow: 'rgba(245,158,11,0.22)' },
      { x: 1130, w: 146, h: 32, text: 'CLUB NOCHE', bg: '#2B1424', fg: '#FB7185', glow: 'rgba(251,113,133,0.24)' },
      { x: 1520, w: 132, h: 30, text: 'MUELLE 04', bg: '#132422', fg: '#10B981', glow: 'rgba(16,185,129,0.2)' },
      { x: 1860, w: 150, h: 34, text: 'ALMACÉN SUR', bg: '#2B1D10', fg: '#FBBF24', glow: 'rgba(251,191,36,0.24)' },
    ],
    props: [
      { x: 430, z: zLane(0.14), kind: 'crate', drop: 'pipe' },
      { x: 660, z: zLane(0.84), kind: 'barrel', drop: 'cash' },
      { x: 1060, z: zLane(0.16), kind: 'crate', drop: 'chicken' },
      { x: 1310, z: zLane(0.82), kind: 'barrel', drop: 'cash' },
      { x: 1720, z: zLane(0.16), kind: 'crate', drop: 'chicken' },
      { x: 1940, z: zLane(0.8), kind: 'barrel', drop: 'pipe' },
    ],
    zones: [
      { lockX: 0, triggerX: 0, enemies: [
        { archetype: 'galsia', offsetX: 540, z: zLane(0.36) },
        { archetype: 'galsia', offsetX: 650, z: zLane(0.69) },
        { archetype: 'signal', offsetX: 740, z: zLane(0.24) },
      ]},
      { lockX: 700, triggerX: 900, enemies: [
        { archetype: 'galsia', offsetX: -70, z: zLane(0.48) },
        { archetype: 'signal', offsetX: 840, z: zLane(0.26) },
        { archetype: 'donovan', offsetX: 880, z: zLane(0.73) },
        { archetype: 'galsia', offsetX: 920, z: zLane(0.38) },
      ]},
      { lockX: 1460, triggerX: 1640, enemies: [
        { archetype: 'boss', offsetX: 840, z: zLane(0.5) },
        { archetype: 'signal', offsetX: -60, z: zLane(0.28) },
        { archetype: 'galsia', offsetX: 900, z: zLane(0.78) },
      ]},
    ],
  },

  // 2. Puente del Puerto (Steel trusses, bay water reflection)
  {
    id: 2,
    name: 'Puente del Puerto',
    subtitle: 'Tramo metálico · Bahía nocturna',
    backdrop: 'bridge',
    bossName: 'Tormenta',
    bossHp: 235,
    bossDmg: 16,
    bossSpeedMult: 1.0,
    enemyHpScale: 1.02,
    enemyDmgScale: 1.0,
    palette: {
      skyTop: '#08121E', skyMid: '#0F2538', skyBottom: '#1B3A4B',
      horizonGlow: 'rgba(56, 189, 248, 0.22)', horizonSecondary: 'rgba(251, 191, 36, 0.1)',
      skylineTint: '#0C1B2A',
      wallBg: '#162230', wallAlt: '#1E2D3D', wallAccent: '#13202B', cornice: '#33485E',
      sidewalk: '#293545', curbTop: '#475B73', curbSide: '#111923',
      roadTop: '#1F2836', roadMid: '#171E29', roadBottom: '#101620',
      laneStripe: 'rgba(56, 189, 248, 0.36)',
      lampPole: '#475569', lampBulb: '#E0F2FE', lampPool: 'rgba(56, 189, 248, 0.15)',
      bottomCurb: '#2E3D4F', bottomBg: '#090F17',
      bossAccent: '#38BDF8', accent: '#38BDF8',
    },
    signs: [
      { x: 160, w: 136, h: 30, text: 'PUENTE SUR', bg: '#0E2433', fg: '#38BDF8', glow: 'rgba(56,189,248,0.2)' },
      { x: 640, w: 122, h: 30, text: 'PEAJE 02', bg: '#262010', fg: '#FBBF24', glow: 'rgba(251,191,36,0.2)' },
      { x: 1200, w: 144, h: 30, text: 'CARRIL B', bg: '#0F2826', fg: '#2DD4BF', glow: 'rgba(45,212,191,0.2)' },
      { x: 1760, w: 140, h: 32, text: 'SALIDA ESTE', bg: '#1E293B', fg: '#F8FAFC', glow: 'rgba(248,250,252,0.16)' },
    ],
    props: [
      { x: 390, z: zLane(0.18), kind: 'barrel', drop: 'pipe' },
      { x: 760, z: zLane(0.84), kind: 'crate', drop: 'cash' },
      { x: 1120, z: zLane(0.2), kind: 'barrel', drop: 'chicken' },
      { x: 1410, z: zLane(0.76), kind: 'crate', drop: 'cash' },
      { x: 1800, z: zLane(0.15), kind: 'barrel', drop: 'chicken' },
    ],
    zones: [
      { lockX: 0, triggerX: 0, enemies: [
        { archetype: 'signal', offsetX: 560, z: zLane(0.32) },
        { archetype: 'galsia', offsetX: 660, z: zLane(0.66) },
        { archetype: 'galsia', offsetX: 740, z: zLane(0.45) },
      ]},
      { lockX: 700, triggerX: 900, enemies: [
        { archetype: 'signal', offsetX: -65, z: zLane(0.3) },
        { archetype: 'donovan', offsetX: 840, z: zLane(0.62) },
        { archetype: 'galsia', offsetX: 890, z: zLane(0.28) },
        { archetype: 'signal', offsetX: 930, z: zLane(0.76) },
      ]},
      { lockX: 1460, triggerX: 1640, enemies: [
        { archetype: 'boss', offsetX: 830, z: zLane(0.48) },
        { archetype: 'donovan', offsetX: -65, z: zLane(0.72) },
        { archetype: 'signal', offsetX: 900, z: zLane(0.25) },
      ]},
    ],
  },

  // 3. Club Neón (Nightclub crimson & magenta spotlights)
  {
    id: 3,
    name: 'Club Neón',
    subtitle: 'Zona de copas · Medianoche',
    backdrop: 'bar',
    bossName: 'Dama Roja',
    bossHp: 255,
    bossDmg: 17,
    bossSpeedMult: 1.06,
    enemyHpScale: 1.08,
    enemyDmgScale: 1.05,
    palette: {
      skyTop: '#160818', skyMid: '#2D0F2E', skyBottom: '#59163B',
      horizonGlow: 'rgba(236, 72, 153, 0.28)', horizonSecondary: 'rgba(168, 85, 247, 0.16)',
      skylineTint: '#1D0C21',
      wallBg: '#261426', wallAlt: '#32182D', wallAccent: '#1E1124', cornice: '#502646',
      sidewalk: '#2E1F2D', curbTop: '#4D3248', curbSide: '#170E18',
      roadTop: '#241926', roadMid: '#1C141E', roadBottom: '#140E16',
      laneStripe: 'rgba(244, 114, 182, 0.4)',
      lampPole: '#4B2C49', lampBulb: '#FBCFE8', lampPool: 'rgba(236, 72, 153, 0.18)',
      bottomCurb: '#3A2337', bottomBg: '#100912',
      bossAccent: '#F472B6', accent: '#EC4899',
    },
    signs: [
      { x: 140, w: 138, h: 32, text: 'CLUB NEÓN', bg: '#311028', fg: '#F472B6', glow: 'rgba(244,114,182,0.28)' },
      { x: 520, w: 126, h: 30, text: 'VIP LOUNGE', bg: '#261233', fg: '#C084FC', glow: 'rgba(192,132,252,0.25)' },
      { x: 1020, w: 128, h: 30, text: 'DISCO 88', bg: '#36121F', fg: '#FB7185', glow: 'rgba(251,113,133,0.26)' },
      { x: 1580, w: 142, h: 32, text: 'PISTA CENTRAL', bg: '#2E170F', fg: '#FBBF24', glow: 'rgba(251,191,36,0.24)' },
    ],
    props: [
      { x: 460, z: zLane(0.16), kind: 'crate', drop: 'cash' },
      { x: 790, z: zLane(0.84), kind: 'crate', drop: 'chicken' },
      { x: 1180, z: zLane(0.18), kind: 'barrel', drop: 'pipe' },
      { x: 1510, z: zLane(0.82), kind: 'crate', drop: 'cash' },
      { x: 1850, z: zLane(0.18), kind: 'crate', drop: 'chicken' },
    ],
    zones: [
      { lockX: 0, triggerX: 0, enemies: [
        { archetype: 'galsia', offsetX: 520, z: zLane(0.3) },
        { archetype: 'signal', offsetX: 650, z: zLane(0.72) },
        { archetype: 'donovan', offsetX: 730, z: zLane(0.46) },
      ]},
      { lockX: 700, triggerX: 900, enemies: [
        { archetype: 'signal', offsetX: -70, z: zLane(0.55) },
        { archetype: 'signal', offsetX: 830, z: zLane(0.24) },
        { archetype: 'donovan', offsetX: 870, z: zLane(0.68) },
        { archetype: 'galsia', offsetX: 920, z: zLane(0.42) },
      ]},
      { lockX: 1460, triggerX: 1640, enemies: [
        { archetype: 'boss', offsetX: 835, z: zLane(0.48) },
        { archetype: 'signal', offsetX: -60, z: zLane(0.28) },
        { archetype: 'signal', offsetX: 910, z: zLane(0.76) },
        { archetype: 'galsia', offsetX: 880, z: zLane(0.62) },
      ]},
    ],
  },

  // 4. Callejón de la Lluvia (Rainy indigo back alley)
  {
    id: 4,
    name: 'Callejón de la Lluvia',
    subtitle: 'Barrio bajo · Tormenta',
    backdrop: 'alley',
    bossName: 'Sombra',
    bossHp: 280,
    bossDmg: 18,
    bossSpeedMult: 1.12,
    enemyHpScale: 1.14,
    enemyDmgScale: 1.08,
    palette: {
      skyTop: '#070A12', skyMid: '#111827', skyBottom: '#1F2937',
      horizonGlow: 'rgba(129, 140, 248, 0.2)', horizonSecondary: 'rgba(45, 212, 191, 0.1)',
      skylineTint: '#0C111C',
      wallBg: '#171C24', wallAlt: '#1D222B', wallAccent: '#13171F', cornice: '#2F3847',
      sidewalk: '#202631', curbTop: '#333E4F', curbSide: '#0F131A',
      roadTop: '#1A202C', roadMid: '#131822', roadBottom: '#0C1017',
      laneStripe: 'rgba(129, 140, 248, 0.3)',
      lampPole: '#334155', lampBulb: '#E0E7FF', lampPool: 'rgba(129, 140, 248, 0.16)',
      bottomCurb: '#222A38', bottomBg: '#080B10',
      bossAccent: '#818CF8', accent: '#818CF8',
    },
    signs: [
      { x: 180, w: 122, h: 30, text: 'MOTEL 66', bg: '#1E1B33', fg: '#A5B4FC', glow: 'rgba(129,140,248,0.22)' },
      { x: 690, w: 130, h: 30, text: 'DESGUACE', bg: '#172524', fg: '#5EEAD4', glow: 'rgba(94,234,212,0.2)' },
      { x: 1290, w: 128, h: 30, text: 'TALLER 24H', bg: '#2B1F12', fg: '#FBBF24', glow: 'rgba(251,191,36,0.2)' },
      { x: 1790, w: 136, h: 30, text: 'CALLEJÓN', bg: '#1E2430', fg: '#CBD5E1', glow: 'rgba(148,163,184,0.18)' },
    ],
    props: [
      { x: 420, z: zLane(0.18), kind: 'barrel', drop: 'pipe' },
      { x: 820, z: zLane(0.84), kind: 'barrel', drop: 'chicken' },
      { x: 1210, z: zLane(0.22), kind: 'crate', drop: 'cash' },
      { x: 1580, z: zLane(0.82), kind: 'barrel', drop: 'chicken' },
      { x: 1930, z: zLane(0.2), kind: 'crate', drop: 'pipe' },
    ],
    zones: [
      { lockX: 0, triggerX: 0, enemies: [
        { archetype: 'galsia', offsetX: 540, z: zLane(0.45) },
        { archetype: 'donovan', offsetX: 640, z: zLane(0.74) },
        { archetype: 'signal', offsetX: 740, z: zLane(0.22) },
        { archetype: 'galsia', offsetX: 780, z: zLane(0.6) },
      ]},
      { lockX: 700, triggerX: 900, enemies: [
        { archetype: 'donovan', offsetX: -70, z: zLane(0.4) },
        { archetype: 'signal', offsetX: 840, z: zLane(0.22) },
        { archetype: 'donovan', offsetX: 880, z: zLane(0.75) },
        { archetype: 'signal', offsetX: 930, z: zLane(0.48) },
      ]},
      { lockX: 1460, triggerX: 1640, enemies: [
        { archetype: 'boss', offsetX: 830, z: zLane(0.48) },
        { archetype: 'donovan', offsetX: -60, z: zLane(0.32) },
        { archetype: 'signal', offsetX: 900, z: zLane(0.76) },
      ]},
    ],
  },

  // 5. Salón Arcade (Electric cyan & indigo retro cabinets)
  {
    id: 5,
    name: 'Salón Arcade',
    subtitle: 'Galería recreativa · Neón',
    backdrop: 'arcade',
    bossName: 'Ciber-K',
    bossHp: 305,
    bossDmg: 19,
    bossSpeedMult: 1.1,
    enemyHpScale: 1.2,
    enemyDmgScale: 1.12,
    palette: {
      skyTop: '#080D1F', skyMid: '#121E42', skyBottom: '#1F1B4B',
      horizonGlow: 'rgba(34, 211, 238, 0.28)', horizonSecondary: 'rgba(168, 85, 247, 0.2)',
      skylineTint: '#0D142E',
      wallBg: '#141B34', wallAlt: '#1D2246', wallAccent: '#111A30', cornice: '#2F3D73',
      sidewalk: '#212947', curbTop: '#36457A', curbSide: '#0F1528',
      roadTop: '#1B223C', roadMid: '#141930', roadBottom: '#0E1224',
      laneStripe: 'rgba(34, 211, 238, 0.42)',
      lampPole: '#38467A', lampBulb: '#A5F3FC', lampPool: 'rgba(34, 211, 238, 0.18)',
      bottomCurb: '#28345C', bottomBg: '#090D1A',
      bossAccent: '#22D3EE', accent: '#22D3EE',
    },
    signs: [
      { x: 130, w: 142, h: 32, text: 'TURBO ZONE', bg: '#0E2433', fg: '#22D3EE', glow: 'rgba(34,211,238,0.28)' },
      { x: 580, w: 120, h: 30, text: 'PINBALL', bg: '#2A1438', fg: '#E879F9', glow: 'rgba(232,121,249,0.26)' },
      { x: 1120, w: 136, h: 32, text: 'HI-SCORE', bg: '#2B2210', fg: '#FDE047', glow: 'rgba(253,224,71,0.26)' },
      { x: 1680, w: 136, h: 30, text: 'GAME OVER', bg: '#301222', fg: '#FB7185', glow: 'rgba(251,113,133,0.24)' },
    ],
    props: [
      { x: 480, z: zLane(0.15), kind: 'crate', drop: 'pipe' },
      { x: 740, z: zLane(0.84), kind: 'crate', drop: 'cash' },
      { x: 1150, z: zLane(0.16), kind: 'crate', drop: 'chicken' },
      { x: 1480, z: zLane(0.82), kind: 'barrel', drop: 'cash' },
      { x: 1840, z: zLane(0.15), kind: 'crate', drop: 'chicken' },
    ],
    zones: [
      { lockX: 0, triggerX: 0, enemies: [
        { archetype: 'signal', offsetX: 520, z: zLane(0.28) },
        { archetype: 'signal', offsetX: 650, z: zLane(0.72) },
        { archetype: 'donovan', offsetX: 730, z: zLane(0.48) },
        { archetype: 'galsia', offsetX: 790, z: zLane(0.32) },
      ]},
      { lockX: 700, triggerX: 900, enemies: [
        { archetype: 'galsia', offsetX: -70, z: zLane(0.35) },
        { archetype: 'donovan', offsetX: 830, z: zLane(0.7) },
        { archetype: 'signal', offsetX: 880, z: zLane(0.24) },
        { archetype: 'donovan', offsetX: 940, z: zLane(0.48) },
      ]},
      { lockX: 1460, triggerX: 1640, enemies: [
        { archetype: 'boss', offsetX: 830, z: zLane(0.48) },
        { archetype: 'signal', offsetX: -65, z: zLane(0.3) },
        { archetype: 'signal', offsetX: 900, z: zLane(0.74) },
        { archetype: 'galsia', offsetX: 940, z: zLane(0.25) },
      ]},
    ],
  },

  // 6. Muelles de Carga (Teal harbor mist & shipping containers)
  {
    id: 6,
    name: 'Muelles de Carga',
    subtitle: 'Terminal marítima · Niebla',
    backdrop: 'dock',
    bossName: 'Mazo',
    bossHp: 335,
    bossDmg: 20,
    bossSpeedMult: 0.96,
    enemyHpScale: 1.26,
    enemyDmgScale: 1.15,
    palette: {
      skyTop: '#081517', skyMid: '#0F292B', skyBottom: '#1B4040',
      horizonGlow: 'rgba(16, 185, 129, 0.24)', horizonSecondary: 'rgba(245, 158, 11, 0.12)',
      skylineTint: '#0C2021',
      wallBg: '#162829', wallAlt: '#26211B', wallAccent: '#1B232B', cornice: '#2F4D4E',
      sidewalk: '#253133', curbTop: '#3C4F52', curbSide: '#111819',
      roadTop: '#1E2729', roadMid: '#161D1F', roadBottom: '#0F1517',
      laneStripe: 'rgba(52, 211, 153, 0.34)',
      lampPole: '#334E4F', lampBulb: '#D1FAE5', lampPool: 'rgba(52, 211, 153, 0.15)',
      bottomCurb: '#28383A', bottomBg: '#090F10',
      bossAccent: '#10B981', accent: '#10B981',
    },
    signs: [
      { x: 150, w: 130, h: 30, text: 'MUELLE 04', bg: '#0E2622', fg: '#34D399', glow: 'rgba(52,211,153,0.24)' },
      { x: 640, w: 126, h: 30, text: 'ADUANA', bg: '#2B2012', fg: '#FBBF24', glow: 'rgba(251,191,36,0.2)' },
      { x: 1220, w: 146, h: 30, text: 'CONTENEDOR B', bg: '#1E242E', fg: '#E2E8F0', glow: 'rgba(226,232,240,0.16)' },
      { x: 1760, w: 132, h: 32, text: 'GRÚA 09', bg: '#2C1814', fg: '#FB923C', glow: 'rgba(251,146,60,0.24)' },
    ],
    props: [
      { x: 400, z: zLane(0.18), kind: 'barrel', drop: 'pipe' },
      { x: 760, z: zLane(0.84), kind: 'crate', drop: 'chicken' },
      { x: 1140, z: zLane(0.18), kind: 'barrel', drop: 'cash' },
      { x: 1490, z: zLane(0.82), kind: 'crate', drop: 'pipe' },
      { x: 1840, z: zLane(0.16), kind: 'crate', drop: 'chicken' },
    ],
    zones: [
      { lockX: 0, triggerX: 0, enemies: [
        { archetype: 'donovan', offsetX: 540, z: zLane(0.38) },
        { archetype: 'galsia', offsetX: 650, z: zLane(0.72) },
        { archetype: 'signal', offsetX: 730, z: zLane(0.24) },
        { archetype: 'donovan', offsetX: 790, z: zLane(0.62) },
      ]},
      { lockX: 700, triggerX: 900, enemies: [
        { archetype: 'donovan', offsetX: -70, z: zLane(0.45) },
        { archetype: 'donovan', offsetX: 840, z: zLane(0.28) },
        { archetype: 'signal', offsetX: 880, z: zLane(0.74) },
        { archetype: 'galsia', offsetX: 920, z: zLane(0.56) },
      ]},
      { lockX: 1460, triggerX: 1640, enemies: [
        { archetype: 'boss', offsetX: 830, z: zLane(0.5) },
        { archetype: 'donovan', offsetX: -65, z: zLane(0.34) },
        { archetype: 'donovan', offsetX: 900, z: zLane(0.74) },
      ]},
    ],
  },

  // 7. Fábrica de Acero (Molten furnace orange & industrial beams)
  {
    id: 7,
    name: 'Fábrica de Acero',
    subtitle: 'Fundición pesada · Altos hornos',
    backdrop: 'factory',
    bossName: 'Vulcano',
    bossHp: 365,
    bossDmg: 21,
    bossSpeedMult: 1.05,
    enemyHpScale: 1.32,
    enemyDmgScale: 1.2,
    palette: {
      skyTop: '#160A08', skyMid: '#30140C', skyBottom: '#61210E',
      horizonGlow: 'rgba(249, 115, 22, 0.34)', horizonSecondary: 'rgba(239, 68, 68, 0.2)',
      skylineTint: '#1F0F0B',
      wallBg: '#261A16', wallAlt: '#301F19', wallAccent: '#1F1816', cornice: '#523428',
      sidewalk: '#2E2521', curbTop: '#4F3E36', curbSide: '#17110F',
      roadTop: '#241E1C', roadMid: '#1C1614', roadBottom: '#14100E',
      laneStripe: 'rgba(251, 146, 60, 0.4)',
      lampPole: '#4D382E', lampBulb: '#FED7AA', lampPool: 'rgba(249, 115, 22, 0.19)',
      bottomCurb: '#3A2C26', bottomBg: '#100B09',
      bossAccent: '#F97316', accent: '#F97316',
    },
    signs: [
      { x: 150, w: 126, h: 30, text: 'FORJA 07', bg: '#30170C', fg: '#FB923C', glow: 'rgba(251,146,60,0.28)' },
      { x: 640, w: 132, h: 30, text: 'CALDERAS', bg: '#33120E', fg: '#F87171', glow: 'rgba(248,113,113,0.26)' },
      { x: 1200, w: 140, h: 30, text: 'PELIGRO 900°', bg: '#30240C', fg: '#FACC15', glow: 'rgba(250,204,21,0.24)' },
      { x: 1750, w: 132, h: 32, text: 'TURBINA B', bg: '#2B1810', fg: '#FDBA74', glow: 'rgba(253,186,116,0.24)' },
    ],
    props: [
      { x: 430, z: zLane(0.16), kind: 'barrel', drop: 'pipe' },
      { x: 780, z: zLane(0.84), kind: 'barrel', drop: 'chicken' },
      { x: 1180, z: zLane(0.18), kind: 'crate', drop: 'chicken' },
      { x: 1510, z: zLane(0.82), kind: 'barrel', drop: 'cash' },
      { x: 1860, z: zLane(0.16), kind: 'barrel', drop: 'pipe' },
    ],
    zones: [
      { lockX: 0, triggerX: 0, enemies: [
        { archetype: 'donovan', offsetX: 540, z: zLane(0.32) },
        { archetype: 'signal', offsetX: 650, z: zLane(0.72) },
        { archetype: 'donovan', offsetX: 740, z: zLane(0.48) },
        { archetype: 'galsia', offsetX: 800, z: zLane(0.24) },
      ]},
      { lockX: 700, triggerX: 900, enemies: [
        { archetype: 'signal', offsetX: -70, z: zLane(0.36) },
        { archetype: 'donovan', offsetX: 830, z: zLane(0.68) },
        { archetype: 'donovan', offsetX: 880, z: zLane(0.26) },
        { archetype: 'signal', offsetX: 930, z: zLane(0.54) },
      ]},
      { lockX: 1460, triggerX: 1640, enemies: [
        { archetype: 'boss', offsetX: 830, z: zLane(0.48) },
        { archetype: 'donovan', offsetX: -65, z: zLane(0.26) },
        { archetype: 'signal', offsetX: 900, z: zLane(0.74) },
        { archetype: 'donovan', offsetX: 935, z: zLane(0.42) },
      ]},
    ],
  },

  // 8. Dojo del Dragón (Lacquer crimson, shoji screens & lanterns)
  {
    id: 8,
    name: 'Dojo del Dragón',
    subtitle: 'Templo antiguo · Linternas rojas',
    backdrop: 'dojo',
    bossName: 'Shiva X',
    bossHp: 395,
    bossDmg: 22,
    bossSpeedMult: 1.22,
    enemyHpScale: 1.38,
    enemyDmgScale: 1.24,
    palette: {
      skyTop: '#1A0A0D', skyMid: '#36121A', skyBottom: '#5E1A22',
      horizonGlow: 'rgba(244, 63, 94, 0.28)', horizonSecondary: 'rgba(251, 191, 36, 0.16)',
      skylineTint: '#240E13',
      wallBg: '#2C1816', wallAlt: '#3D2620', wallAccent: '#211412', cornice: '#7F1D1D',
      sidewalk: '#3B2820', curbTop: '#5E3E30', curbSide: '#1C120E',
      roadTop: '#2E2019', roadMid: '#241813', roadBottom: '#1A110E',
      laneStripe: 'rgba(251, 191, 36, 0.3)',
      lampPole: '#7F1D1D', lampBulb: '#FEF08A', lampPool: 'rgba(245, 158, 11, 0.17)',
      bottomCurb: '#4A2C22', bottomBg: '#120C0A',
      bossAccent: '#FB7185', accent: '#F43F5E',
    },
    signs: [
      { x: 160, w: 122, h: 30, text: 'DOJO SUR', bg: '#3B1117', fg: '#FDE68A', glow: 'rgba(251,191,36,0.24)' },
      { x: 700, w: 118, h: 30, text: 'HONOR', bg: '#3B1117', fg: '#FDA4AF', glow: 'rgba(244,63,94,0.24)' },
      { x: 1280, w: 124, h: 30, text: 'MAESTRO', bg: '#2B1F0F', fg: '#FBBF24', glow: 'rgba(251,191,36,0.24)' },
      { x: 1790, w: 132, h: 30, text: 'DRAGÓN', bg: '#3B1117', fg: '#FDE047', glow: 'rgba(253,224,71,0.26)' },
    ],
    props: [
      { x: 450, z: zLane(0.16), kind: 'crate', drop: 'pipe' },
      { x: 790, z: zLane(0.84), kind: 'crate', drop: 'chicken' },
      { x: 1160, z: zLane(0.18), kind: 'crate', drop: 'cash' },
      { x: 1520, z: zLane(0.82), kind: 'crate', drop: 'chicken' },
      { x: 1850, z: zLane(0.16), kind: 'crate', drop: 'pipe' },
    ],
    zones: [
      { lockX: 0, triggerX: 0, enemies: [
        { archetype: 'signal', offsetX: 520, z: zLane(0.32) },
        { archetype: 'signal', offsetX: 650, z: zLane(0.74) },
        { archetype: 'donovan', offsetX: 730, z: zLane(0.46) },
        { archetype: 'signal', offsetX: 790, z: zLane(0.24) },
      ]},
      { lockX: 700, triggerX: 900, enemies: [
        { archetype: 'signal', offsetX: -70, z: zLane(0.3) },
        { archetype: 'signal', offsetX: 830, z: zLane(0.74) },
        { archetype: 'donovan', offsetX: 880, z: zLane(0.42) },
        { archetype: 'donovan', offsetX: 930, z: zLane(0.62) },
      ]},
      { lockX: 1460, triggerX: 1640, enemies: [
        { archetype: 'boss', offsetX: 830, z: zLane(0.48) },
        { archetype: 'signal', offsetX: -65, z: zLane(0.28) },
        { archetype: 'signal', offsetX: 900, z: zLane(0.76) },
        { archetype: 'donovan', offsetX: 940, z: zLane(0.55) },
      ]},
    ],
  },

  // 9. Torre Sindicato (High-altitude glass elevator)
  {
    id: 9,
    name: 'Torre Sindicato',
    subtitle: 'Ascensor panorámico · Piso 42',
    backdrop: 'elevator',
    bossName: 'Centinela',
    bossHp: 425,
    bossDmg: 23,
    bossSpeedMult: 1.14,
    enemyHpScale: 1.44,
    enemyDmgScale: 1.28,
    palette: {
      skyTop: '#040914', skyMid: '#0A1930', skyBottom: '#142C52',
      horizonGlow: 'rgba(96, 165, 250, 0.28)', horizonSecondary: 'rgba(226, 232, 240, 0.12)',
      skylineTint: '#081326',
      wallBg: '#121E33', wallAlt: '#1A2840', wallAccent: '#0E1729', cornice: '#3B4F73',
      sidewalk: '#233045', curbTop: '#4A5E80', curbSide: '#101724',
      roadTop: '#1F2A3D', roadMid: '#182130', roadBottom: '#111824',
      laneStripe: 'rgba(96, 165, 250, 0.38)',
      lampPole: '#475C80', lampBulb: '#DBEAFE', lampPool: 'rgba(96, 165, 250, 0.17)',
      bottomCurb: '#2E3F59', bottomBg: '#0B101A',
      bossAccent: '#60A5FA', accent: '#60A5FA',
    },
    signs: [
      { x: 160, w: 120, h: 30, text: 'PISO 42', bg: '#10203A', fg: '#93C5FD', glow: 'rgba(147,197,253,0.24)' },
      { x: 680, w: 132, h: 30, text: 'ASCENSOR', bg: '#13243B', fg: '#E2E8F0', glow: 'rgba(226,232,240,0.2)' },
      { x: 1240, w: 126, h: 30, text: 'PISO 68', bg: '#10203A', fg: '#60A5FA', glow: 'rgba(96,165,250,0.24)' },
      { x: 1790, w: 132, h: 30, text: 'AZOTEA →', bg: '#2B1F10', fg: '#FBBF24', glow: 'rgba(251,191,36,0.26)' },
    ],
    props: [
      { x: 420, z: zLane(0.18), kind: 'barrel', drop: 'pipe' },
      { x: 770, z: zLane(0.84), kind: 'crate', drop: 'chicken' },
      { x: 1170, z: zLane(0.18), kind: 'barrel', drop: 'chicken' },
      { x: 1520, z: zLane(0.82), kind: 'crate', drop: 'cash' },
      { x: 1850, z: zLane(0.16), kind: 'barrel', drop: 'pipe' },
    ],
    zones: [
      { lockX: 0, triggerX: 0, enemies: [
        { archetype: 'donovan', offsetX: 520, z: zLane(0.32) },
        { archetype: 'donovan', offsetX: 650, z: zLane(0.74) },
        { archetype: 'signal', offsetX: 730, z: zLane(0.46) },
        { archetype: 'signal', offsetX: 800, z: zLane(0.24) },
      ]},
      { lockX: 700, triggerX: 900, enemies: [
        { archetype: 'donovan', offsetX: -70, z: zLane(0.35) },
        { archetype: 'signal', offsetX: 830, z: zLane(0.22) },
        { archetype: 'donovan', offsetX: 880, z: zLane(0.74) },
        { archetype: 'donovan', offsetX: 940, z: zLane(0.48) },
      ]},
      { lockX: 1460, triggerX: 1640, enemies: [
        { archetype: 'boss', offsetX: 830, z: zLane(0.48) },
        { archetype: 'donovan', offsetX: -65, z: zLane(0.3) },
        { archetype: 'signal', offsetX: 900, z: zLane(0.74) },
        { archetype: 'signal', offsetX: 940, z: zLane(0.24) },
      ]},
    ],
  },

  // 10. Ático del Jefe (Grand golden-crimson finale vs Sr. X)
  {
    id: 10,
    name: 'Ático del Jefe',
    subtitle: 'Cumbre del Sindicato · Batalla final',
    backdrop: 'penthouse',
    bossName: 'Sr. X',
    bossHp: 520,
    bossDmg: 25,
    bossSpeedMult: 1.24,
    enemyHpScale: 1.5,
    enemyDmgScale: 1.32,
    palette: {
      skyTop: '#0F070B', skyMid: '#260E16', skyBottom: '#4A181F',
      horizonGlow: 'rgba(251, 191, 36, 0.34)', horizonSecondary: 'rgba(244, 63, 94, 0.2)',
      skylineTint: '#170B10',
      wallBg: '#241418', wallAlt: '#301A1D', wallAccent: '#1C1114', cornice: '#92400E',
      sidewalk: '#382022', curbTop: '#B45309', curbSide: '#1C1012',
      roadTop: '#2B161B', roadMid: '#211115', roadBottom: '#160B0E',
      laneStripe: 'rgba(251, 191, 36, 0.48)',
      lampPole: '#B45309', lampBulb: '#FEF08A', lampPool: 'rgba(251, 191, 36, 0.2)',
      bottomCurb: '#78350F', bottomBg: '#10080A',
      bossAccent: '#FBBF24', accent: '#FBBF24',
    },
    signs: [
      { x: 160, w: 138, h: 32, text: 'SINDICATO', bg: '#2B180B', fg: '#FBBF24', glow: 'rgba(251,191,36,0.3)' },
      { x: 700, w: 128, h: 32, text: 'SALÓN ORO', bg: '#301218', fg: '#FDE68A', glow: 'rgba(253,230,138,0.28)' },
      { x: 1260, w: 124, h: 32, text: 'EL TRONO', bg: '#381016', fg: '#FB7185', glow: 'rgba(251,113,133,0.28)' },
      { x: 1790, w: 120, h: 32, text: 'SR. X', bg: '#2B1608', fg: '#FDE047', glow: 'rgba(253,224,71,0.32)' },
    ],
    props: [
      { x: 420, z: zLane(0.16), kind: 'crate', drop: 'pipe' },
      { x: 760, z: zLane(0.84), kind: 'crate', drop: 'chicken' },
      { x: 1140, z: zLane(0.16), kind: 'crate', drop: 'chicken' },
      { x: 1490, z: zLane(0.82), kind: 'crate', drop: 'chicken' },
      { x: 1850, z: zLane(0.16), kind: 'crate', drop: 'pipe' },
    ],
    zones: [
      { lockX: 0, triggerX: 0, enemies: [
        { archetype: 'donovan', offsetX: 520, z: zLane(0.32) },
        { archetype: 'signal', offsetX: 640, z: zLane(0.74) },
        { archetype: 'donovan', offsetX: 730, z: zLane(0.46) },
        { archetype: 'signal', offsetX: 800, z: zLane(0.24) },
      ]},
      { lockX: 700, triggerX: 900, enemies: [
        { archetype: 'signal', offsetX: -70, z: zLane(0.3) },
        { archetype: 'donovan', offsetX: 830, z: zLane(0.72) },
        { archetype: 'donovan', offsetX: 880, z: zLane(0.26) },
        { archetype: 'signal', offsetX: 930, z: zLane(0.5) },
        { archetype: 'galsia', offsetX: 960, z: zLane(0.68) },
      ]},
      { lockX: 1460, triggerX: 1640, enemies: [
        { archetype: 'boss', offsetX: 840, z: zLane(0.48) },
        { archetype: 'donovan', offsetX: -65, z: zLane(0.3) },
        { archetype: 'signal', offsetX: 900, z: zLane(0.76) },
        { archetype: 'donovan', offsetX: 940, z: zLane(0.24) },
      ]},
    ],
  },
];

export function getTotalStreetStages(): number {
  return STREET_STAGES.length;
}

export function clampStageIndex(index: number): number {
  if (!Number.isFinite(index)) return 0;
  const rounded = Math.trunc(index);
  if (rounded < 0) return 0;
  if (rounded >= STREET_STAGES.length) return STREET_STAGES.length - 1;
  return rounded;
}

export function getStreetStage(index: number): StreetStageSpec {
  return STREET_STAGES[clampStageIndex(index)];
}
