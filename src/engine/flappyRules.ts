export type FlappySkillId =
  | 'double_flap'
  | 'dash'
  | 'glide'
  | 'shield'
  | 'slowmo'
  | 'magnet'
  | 'meteor'
  | 'solar_charge'
  | 'super_chain'
  | 'sky_crown';

export type FlappyWeather =
  | 'clear'
  | 'breeze'
  | 'wind_gusts'
  | 'mist'
  | 'storm'
  | 'clouds'
  | 'fireflies'
  | 'embers'
  | 'snow'
  | 'aurora_sun';

export interface FlappyLevelSpec {
  id: number; // 1..10
  name: string;
  subtitle: string;
  targetPipes: number;
  pipeSpeed: number;
  pipeGap: number;
  gravity: number;
  windForce: number; // horizontal/vertical gust base
  movingPipeAmp: number; // px vertical oscillation
  movingPipeFreq: number;
  crystalChance: number; // 0..1 breakable crystal gate inside gap
  ringChance: number; // 0..1 turbo/trick ring inside gap
  featherChance: number; // 0..1 collectible feather coin
  timedGate: boolean; // closing/opening shutter pipes
  skyTop: string;
  skyMid: string;
  skyBot: string;
  hillFar: string;
  hillNear: string;
  pipeBody: string;
  pipeDark: string;
  pipeRim: string;
  groundTop: string;
  groundBody: string;
  accent: string;
  weather: FlappyWeather;
  unlockSkill: FlappySkillId;
  unlockLabel: string;
  unlockHint: string;
  birdTint: string;
  nightLight?: boolean;
}

export const FLAPPY_LEVELS: readonly FlappyLevelSpec[] = [
  {
    id: 1,
    name: 'Pradera Matinal',
    subtitle: 'Vuelo clásico y doble aleteo aéreo',
    targetPipes: 6,
    pipeSpeed: 205,
    pipeGap: 162,
    gravity: 960,
    windForce: 0,
    movingPipeAmp: 0,
    movingPipeFreq: 0,
    crystalChance: 0,
    ringChance: 0.45,
    featherChance: 0.75,
    timedGate: false,
    skyTop: '#1E5F8C',
    skyMid: '#48A2C9',
    skyBot: '#F7D89E',
    hillFar: '#4B8296',
    hillNear: '#2F6F58',
    pipeBody: '#2EB864',
    pipeDark: '#125A31',
    pipeRim: '#7BE89A',
    groundTop: '#3E8E41',
    groundBody: '#8C6239',
    accent: '#FACC15',
    weather: 'clear',
    unlockSkill: 'double_flap',
    unlockLabel: 'Aleteo Doble',
    unlockHint: 'Espacio / ↑ / W para elevarse con impulso extra.',
    birdTint: '#FACC15',
  },
  {
    id: 2,
    name: 'Valle de los Molinos',
    subtitle: 'Anillos turbo y embestida sónica',
    targetPipes: 7,
    pipeSpeed: 222,
    pipeGap: 154,
    gravity: 980,
    windForce: 0,
    movingPipeAmp: 10,
    movingPipeFreq: 1.2,
    crystalChance: 0.28,
    ringChance: 0.65,
    featherChance: 0.8,
    timedGate: false,
    skyTop: '#144B7A',
    skyMid: '#3B97C7',
    skyBot: '#C6F0FF',
    hillFar: '#4E82A8',
    hillNear: '#367A4B',
    pipeBody: '#22A88B',
    pipeDark: '#0D4B40',
    pipeRim: '#76F7D8',
    groundTop: '#4A9638',
    groundBody: '#7B5B3A',
    accent: '#38BDF8',
    weather: 'breeze',
    unlockSkill: 'dash',
    unlockLabel: 'Embestida [Shift/J]',
    unlockHint: 'Cruza barreras de cristal y haz piruetas en anillos.',
    birdTint: '#38BDF8',
  },
  {
    id: 3,
    name: 'Acantilados de Viento',
    subtitle: 'Ráfagas cambiantes y planeo de seda',
    targetPipes: 8,
    pipeSpeed: 235,
    pipeGap: 148,
    gravity: 1010,
    windForce: 140,
    movingPipeAmp: 18,
    movingPipeFreq: 1.4,
    crystalChance: 0.3,
    ringChance: 0.6,
    featherChance: 0.8,
    timedGate: false,
    skyTop: '#5C3048',
    skyMid: '#B95E45',
    skyBot: '#F7C97E',
    hillFar: '#6E4554',
    hillNear: '#4B2E36',
    pipeBody: '#C26D3A',
    pipeDark: '#592B14',
    pipeRim: '#FBBF68',
    groundTop: '#8C4E2A',
    groundBody: '#4F2C19',
    accent: '#FB923C',
    weather: 'wind_gusts',
    unlockSkill: 'glide',
    unlockLabel: 'Planeo [↓/S]',
    unlockHint: 'Mantén ↓/S para planear suave en ráfagas fuertes.',
    birdTint: '#FDBA74',
  },
  {
    id: 4,
    name: 'Pantano de Cristal',
    subtitle: 'Tuberías móviles y escudo de pluma',
    targetPipes: 9,
    pipeSpeed: 242,
    pipeGap: 146,
    gravity: 940,
    windForce: 0,
    movingPipeAmp: 36,
    movingPipeFreq: 1.75,
    crystalChance: 0.42,
    ringChance: 0.6,
    featherChance: 0.85,
    timedGate: false,
    skyTop: '#0F2B2E',
    skyMid: '#1C5752',
    skyBot: '#6BB8A1',
    hillFar: '#1E4C4A',
    hillNear: '#133130',
    pipeBody: '#16A394',
    pipeDark: '#093B36',
    pipeRim: '#6EE7D8',
    groundTop: '#246B5A',
    groundBody: '#1A3832',
    accent: '#2DD4BF',
    weather: 'mist',
    unlockSkill: 'shield',
    unlockLabel: 'Escudo [E/C]',
    unlockHint: 'Cuesta 50 energía y absorbe 1 impacto mortal.',
    birdTint: '#5EEAD4',
  },
  {
    id: 5,
    name: 'Cañón del Relámpago',
    subtitle: 'Tormenta eléctrica y foco temporal',
    targetPipes: 10,
    pipeSpeed: 256,
    pipeGap: 142,
    gravity: 1020,
    windForce: 170,
    movingPipeAmp: 28,
    movingPipeFreq: 1.9,
    crystalChance: 0.55,
    ringChance: 0.65,
    featherChance: 0.85,
    timedGate: false,
    skyTop: '#111827',
    skyMid: '#24344D',
    skyBot: '#536885',
    hillFar: '#1E293B',
    hillNear: '#0F172A',
    pipeBody: '#6366F1',
    pipeDark: '#1E1B4B',
    pipeRim: '#A5B4FC',
    groundTop: '#334155',
    groundBody: '#1E293B',
    accent: '#818CF8',
    weather: 'storm',
    unlockSkill: 'slowmo',
    unlockLabel: 'Foco [K/X]',
    unlockHint: 'Mantén K/X para ralentizar el tiempo al 45%.',
    birdTint: '#C4B5FD',
  },
  {
    id: 6,
    name: 'Ciudad de las Nubes',
    subtitle: 'Altitud dorada e imán de plumas',
    targetPipes: 10,
    pipeSpeed: 266,
    pipeGap: 140,
    gravity: 910,
    windForce: -110,
    movingPipeAmp: 42,
    movingPipeFreq: 2.0,
    crystalChance: 0.45,
    ringChance: 0.78,
    featherChance: 0.95,
    timedGate: false,
    skyTop: '#4A2B69',
    skyMid: '#C06C84',
    skyBot: '#FFE0B5',
    hillFar: '#A56C91',
    hillNear: '#F8D4E6',
    pipeBody: '#F59E0B',
    pipeDark: '#78350F',
    pipeRim: '#FDE68A',
    groundTop: '#FDE2E4',
    groundBody: '#C48FB5',
    accent: '#F472B6',
    weather: 'clouds',
    unlockSkill: 'magnet',
    unlockLabel: 'Imán de Plumas',
    unlockHint: 'Atrae automáticamente plumas y recarga energía.',
    birdTint: '#F9A8D4',
  },
  {
    id: 7,
    name: 'Bosque Nocturno',
    subtitle: 'Luciérnagas, foco nocturno y picado meteoro',
    targetPipes: 11,
    pipeSpeed: 274,
    pipeGap: 138,
    gravity: 1010,
    windForce: 90,
    movingPipeAmp: 44,
    movingPipeFreq: 2.15,
    crystalChance: 0.52,
    ringChance: 0.72,
    featherChance: 0.88,
    timedGate: false,
    skyTop: '#060B1E',
    skyMid: '#12224A',
    skyBot: '#25426B',
    hillFar: '#0C1732',
    hillNear: '#091224',
    pipeBody: '#15803D',
    pipeDark: '#052E16',
    pipeRim: '#86EFAC',
    groundTop: '#166534',
    groundBody: '#0D2419',
    accent: '#A3E635',
    weather: 'fireflies',
    unlockSkill: 'meteor',
    unlockLabel: 'Picado Meteoro',
    unlockHint: 'Mantén ↓/S y suelta para atravesar anillos y cristales.',
    birdTint: '#BEF264',
    nightLight: true,
  },
  {
    id: 8,
    name: 'Templo de Lava',
    subtitle: 'Compuertas volcánicas y recarga solar',
    targetPipes: 12,
    pipeSpeed: 282,
    pipeGap: 136,
    gravity: 1040,
    windForce: -130,
    movingPipeAmp: 34,
    movingPipeFreq: 2.3,
    crystalChance: 0.58,
    ringChance: 0.75,
    featherChance: 0.9,
    timedGate: true,
    skyTop: '#240808',
    skyMid: '#6E1D14',
    skyBot: '#E86A27',
    hillFar: '#4C1310',
    hillNear: '#2E0A09',
    pipeBody: '#B91C1C',
    pipeDark: '#450A0A',
    pipeRim: '#FDE047',
    groundTop: '#DC2626',
    groundBody: '#3B0F0C',
    accent: '#F97316',
    weather: 'embers',
    unlockSkill: 'solar_charge',
    unlockLabel: 'Recarga Solar',
    unlockHint: 'Cada anillo perfecto regenera energía y potencia el escudo.',
    birdTint: '#FB923C',
  },
  {
    id: 9,
    name: 'Abismo Glacial',
    subtitle: 'Ventisca polar, hielo rompible y super-cadena',
    targetPipes: 12,
    pipeSpeed: 292,
    pipeGap: 134,
    gravity: 950,
    windForce: 210,
    movingPipeAmp: 46,
    movingPipeFreq: 2.45,
    crystalChance: 0.68,
    ringChance: 0.78,
    featherChance: 0.9,
    timedGate: true,
    skyTop: '#061529',
    skyMid: '#133C55',
    skyBot: '#6EDCD9',
    hillFar: '#164E63',
    hillNear: '#0E2E42',
    pipeBody: '#0EA5E9',
    pipeDark: '#0C4A6E',
    pipeRim: '#E0F2FE',
    groundTop: '#BAE6FD',
    groundBody: '#1E3A5F',
    accent: '#38BDF8',
    weather: 'snow',
    unlockSkill: 'super_chain',
    unlockLabel: 'Super-Cadena x5',
    unlockHint: 'Encadena trucos seguidos para multiplicar puntos hasta x5.',
    birdTint: '#7DD3FC',
  },
  {
    id: 10,
    name: 'Cima Celestial',
    subtitle: 'Gran desafío final hacia el Portal Solar',
    targetPipes: 14,
    pipeSpeed: 306,
    pipeGap: 132,
    gravity: 1000,
    windForce: 190,
    movingPipeAmp: 50,
    movingPipeFreq: 2.6,
    crystalChance: 0.65,
    ringChance: 0.85,
    featherChance: 1.0,
    timedGate: true,
    skyTop: '#160B36',
    skyMid: '#7A205C',
    skyBot: '#F5B041',
    hillFar: '#3B185F',
    hillNear: '#1F1147',
    pipeBody: '#EAB308',
    pipeDark: '#713F12',
    pipeRim: '#FEF08A',
    groundTop: '#F59E0B',
    groundBody: '#3B1D5A',
    accent: '#FDE047',
    weather: 'aurora_sun',
    unlockSkill: 'sky_crown',
    unlockLabel: 'Corona Celestial',
    unlockHint: 'Domina todas las habilidades y cruza el Portal Solar.',
    birdTint: '#FEF08A',
  },
];

export const SKILL_ORDER: FlappySkillId[] = [
  'double_flap',
  'dash',
  'glide',
  'shield',
  'slowmo',
  'magnet',
  'meteor',
  'solar_charge',
  'super_chain',
  'sky_crown',
];

export const DASH_ENERGY_COST = 35;
export const SHIELD_ENERGY_COST = 50;
export const SLOWMO_ENERGY_DRAIN_PER_SEC = 34;

export function getFlappyLevelSpec(levelIndex1Based: number): FlappyLevelSpec {
  const idx = Math.max(0, Math.min(FLAPPY_LEVELS.length - 1, Math.round(levelIndex1Based) - 1));
  return FLAPPY_LEVELS[idx];
}

/**
 * Returns the set of skills unlocked when playing at a given level (inclusive).
 * Also guarantees core movement skills feel responsive right away from level 1.
 */
export function getUnlockedSkillsForLevel(level1Based: number): Set<FlappySkillId> {
  const set = new Set<FlappySkillId>();
  const lvl = Math.max(1, Math.min(FLAPPY_LEVELS.length, Math.round(level1Based)));
  for (let i = 0; i < lvl; i++) {
    set.add(FLAPPY_LEVELS[i].unlockSkill);
  }
  return set;
}

export function isSkillUnlocked(level1Based: number, skill: FlappySkillId): boolean {
  return getUnlockedSkillsForLevel(level1Based).has(skill);
}

export type FlappyTrickId =
  | 'near_miss'
  | 'perfect_center'
  | 'turbo_ring'
  | 'smash_crystal'
  | 'barrel_roll'
  | 'meteor_dive'
  | 'shield_save';

export interface TrickReward {
  id: FlappyTrickId;
  label: string;
  basePoints: number;
  energyGain: number;
  color: string;
}

export const TRICK_REWARDS: Record<FlappyTrickId, TrickReward> = {
  near_miss: { id: 'near_miss', label: 'ROZADURA', basePoints: 50, energyGain: 10, color: '#38BDF8' },
  perfect_center: { id: 'perfect_center', label: 'CENTRO PERFECTO', basePoints: 80, energyGain: 12, color: '#FACC15' },
  turbo_ring: { id: 'turbo_ring', label: 'ANILLO TURBO', basePoints: 100, energyGain: 20, color: '#FDE047' },
  smash_crystal: { id: 'smash_crystal', label: 'ROTURA', basePoints: 150, energyGain: 14, color: '#7DD3FC' },
  barrel_roll: { id: 'barrel_roll', label: '¡PIRUETA!', basePoints: 220, energyGain: 26, color: '#F472B6' },
  meteor_dive: { id: 'meteor_dive', label: '¡METEORO!', basePoints: 190, energyGain: 22, color: '#FB923C' },
  shield_save: { id: 'shield_save', label: 'ESCUDO', basePoints: 40, energyGain: 0, color: '#5EEAD4' },
};

export function computeComboMultiplier(comboCount: number, hasSuperChain: boolean): number {
  const maxMult = hasSuperChain ? 5 : 4;
  return Math.max(1, Math.min(maxMult, 1 + Math.floor(comboCount / 2)));
}

export function evaluatePipePassTrick(
  birdY: number,
  gapTop: number,
  gapHeight: number,
): FlappyTrickId | null {
  const gapCenter = gapTop + gapHeight * 0.5;
  const distFromCenter = Math.abs(birdY - gapCenter);
  const marginTop = birdY - gapTop;
  const marginBot = gapTop + gapHeight - birdY;
  const minMargin = Math.min(marginTop, marginBot);

  if (minMargin >= 0 && minMargin <= 24) {
    return 'near_miss';
  }
  if (distFromCenter <= gapHeight * 0.16) {
    return 'perfect_center';
  }
  return null;
}

export function computeLevelStars(tricksCount: number, feathersCollected: number, hitShield: boolean): 1 | 2 | 3 {
  let score = 1;
  if (tricksCount >= 3 || feathersCollected >= 3) score = 2;
  if (tricksCount >= 5 && feathersCollected >= 4 && !hitShield) score = 3;
  return score as 1 | 2 | 3;
}

export interface FlappyProgression {
  highestLevel: number;
  totalFeathers: number;
  totalTricks: number;
  bestScore: number;
  starsByLevel: Record<number, number>;
}

const PROGRESSION_KEY = 'tiny-aster-flappy-progress-v2';

export function createEmptyProgression(): FlappyProgression {
  return {
    highestLevel: 1,
    totalFeathers: 0,
    totalTricks: 0,
    bestScore: 0,
    starsByLevel: {},
  };
}

export function loadFlappyProgression(): FlappyProgression {
  try {
    const raw = localStorage.getItem(PROGRESSION_KEY);
    if (!raw) return createEmptyProgression();
    const parsed = JSON.parse(raw);
    return {
      highestLevel: Math.max(1, Math.min(10, Number(parsed?.highestLevel) || 1)),
      totalFeathers: Math.max(0, Number(parsed?.totalFeathers) || 0),
      totalTricks: Math.max(0, Number(parsed?.totalTricks) || 0),
      bestScore: Math.max(0, Number(parsed?.bestScore) || 0),
      starsByLevel: typeof parsed?.starsByLevel === 'object' && parsed.starsByLevel ? parsed.starsByLevel : {},
    };
  } catch {
    return createEmptyProgression();
  }
}

export function saveFlappyProgression(p: FlappyProgression): void {
  try {
    localStorage.setItem(PROGRESSION_KEY, JSON.stringify(p));
  } catch {
    // ignore storage errors
  }
}

export function recordLevelCompletion(
  current: FlappyProgression,
  levelId: number,
  stars: number,
  score: number,
  feathers: number,
  tricks: number,
): FlappyProgression {
  const prevStars = current.starsByLevel[levelId] ?? 0;
  return {
    highestLevel: Math.max(current.highestLevel, Math.min(10, levelId + 1)),
    totalFeathers: current.totalFeathers + Math.max(0, feathers),
    totalTricks: current.totalTricks + Math.max(0, tricks),
    bestScore: Math.max(current.bestScore, Math.max(0, score)),
    starsByLevel: {
      ...current.starsByLevel,
      [levelId]: Math.max(prevStars, Math.min(3, stars)),
    },
  };
}
