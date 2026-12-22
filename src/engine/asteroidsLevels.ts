import type { SpaceParallaxConfig, VisualThemeId } from './sharedVisuals';

export type AsteroidVariant = 'rock' | 'crystal' | 'metal' | 'volatile' | 'swarm';

export interface AsteroidsLevelSpec {
  id: number; // 1..10
  name: string;
  subtitle: string;
  themeId: VisualThemeId;
  asteroidCount: number;
  asteroidSpeedMult: number;
  variantWeights: Partial<Record<AsteroidVariant, number>>;
  ufoChance: number; // 0..1 periodic scout/hunter UFO spawn rate
  ufoInterval: number; // seconds
  mineCount: number;
  bossName?: string;
  bossHp?: number;
  unlockLabel: string;
  unlockHint: string;
  parallax: SpaceParallaxConfig;
  solarPulse?: boolean;
}

export const ASTEROIDS_LEVELS: AsteroidsLevelSpec[] = [
  {
    id: 1,
    name: 'Cinturón Exterior',
    subtitle: 'Rocas clásicas · Zona de calibración',
    themeId: 'neon-classic',
    asteroidCount: 4,
    asteroidSpeedMult: 0.9,
    variantWeights: { rock: 1 },
    ufoChance: 0,
    ufoInterval: 99,
    mineCount: 0,
    unlockLabel: 'Escudo [E]',
    unlockHint: 'Pulsa E/K para activar un escudo que refleja impactos.',
    parallax: { showNebula: false, showMilkyWay: true, showBelt: true, showStation: false, showPlanet: false },
  },
  {
    id: 2,
    name: 'Nebulosa Ámbar',
    subtitle: 'Polvo denso y primeros saltos hiperespaciales',
    themeId: 'paper-dusk',
    asteroidCount: 5,
    asteroidSpeedMult: 1.0,
    variantWeights: { rock: 0.75, crystal: 0.25 },
    ufoChance: 0.2,
    ufoInterval: 16,
    mineCount: 0,
    unlockLabel: 'Hiper-dash [Shift/J]',
    unlockHint: 'Pulsa Shift o J para impulsar la nave con invulnerabilidad breve.',
    parallax: { showNebula: true, showMilkyWay: true, showBelt: true, showStation: false, showPlanet: false },
  },
  {
    id: 3,
    name: 'Arrecife de Cristal',
    subtitle: 'Asteroides de energía que recargan el núcleo',
    themeId: 'iceberg',
    asteroidCount: 5,
    asteroidSpeedMult: 1.08,
    variantWeights: { rock: 0.45, crystal: 0.55 },
    ufoChance: 0.35,
    ufoInterval: 14,
    mineCount: 0,
    unlockLabel: 'Cristal = +Energía',
    unlockHint: 'Destruir rocas de cristal rellena escudo y Bomba Nova.',
    parallax: { showNebula: true, showMilkyWay: false, showBelt: true, showStation: false, showPlanet: true },
  },
  {
    id: 4,
    name: 'Corredor de Chatarra',
    subtitle: 'Rocas metálicas blindadas y patrullas OVNI',
    themeId: 'nautical',
    asteroidCount: 6,
    asteroidSpeedMult: 1.12,
    variantWeights: { rock: 0.45, metal: 0.35, crystal: 0.2 },
    ufoChance: 0.55,
    ufoInterval: 12,
    mineCount: 1,
    unlockLabel: 'Bomba Nova [X/L]',
    unlockHint: 'Al llenar 80% de energía, pulsa X/L para detonar una onda.',
    parallax: { showNebula: true, showMilkyWay: true, showBelt: true, showStation: true, showPlanet: false },
  },
  {
    id: 5,
    name: 'Estación Abandonada',
    subtitle: 'Duelo contra la Fragata Corsaria',
    themeId: 'neon-classic',
    asteroidCount: 4,
    asteroidSpeedMult: 1.0,
    variantWeights: { rock: 0.5, crystal: 0.3, metal: 0.2 },
    ufoChance: 0.3,
    ufoInterval: 15,
    mineCount: 1,
    bossName: 'Fragata Corsaria',
    bossHp: 18,
    unlockLabel: 'Mini-Jefe',
    unlockHint: 'Esquiva sus abanicos láser y golpea su núcleo central.',
    parallax: { showNebula: true, showMilkyWay: true, showBelt: false, showStation: true, showPlanet: true },
  },
  {
    id: 6,
    name: 'Vía Láctea Interior',
    subtitle: 'Tinta estelar y enjambres veloces',
    themeId: 'sumi-e',
    asteroidCount: 6,
    asteroidSpeedMult: 1.2,
    variantWeights: { rock: 0.35, swarm: 0.4, crystal: 0.25 },
    ufoChance: 0.55,
    ufoInterval: 11,
    mineCount: 2,
    unlockLabel: 'Combo x5',
    unlockHint: 'Encadena destrucciones rápido para multiplicar puntuación.',
    parallax: { showNebula: true, showMilkyWay: true, showBelt: true, showStation: false, showPlanet: true },
  },
  {
    id: 7,
    name: 'Campo de Minas',
    subtitle: 'Minas iónicas y asteroides volátiles',
    themeId: 'nautical',
    asteroidCount: 6,
    asteroidSpeedMult: 1.22,
    variantWeights: { rock: 0.3, metal: 0.25, volatile: 0.3, crystal: 0.15 },
    ufoChance: 0.65,
    ufoInterval: 10,
    mineCount: 3,
    unlockLabel: 'Reacción en cadena',
    unlockHint: 'Los asteroides volátiles explotan dañando rocas cercanas.',
    parallax: { showNebula: true, showMilkyWay: false, showBelt: true, showStation: true, showPlanet: false },
  },
  {
    id: 8,
    name: 'Órbita Anillada',
    subtitle: 'Anillos helados, metal y cazadores rápidos',
    themeId: 'iceberg',
    asteroidCount: 7,
    asteroidSpeedMult: 1.28,
    variantWeights: { crystal: 0.3, metal: 0.3, volatile: 0.25, swarm: 0.15 },
    ufoChance: 0.72,
    ufoInterval: 9.5,
    mineCount: 3,
    unlockLabel: 'Control térmico',
    unlockHint: 'Vigila la barra de calor del láser para no sobrecalentar.',
    parallax: { showNebula: true, showMilkyWay: true, showBelt: true, showStation: true, showPlanet: true },
  },
  {
    id: 9,
    name: 'Tormenta Solar',
    subtitle: 'Ráfagas de calor y enjambre total',
    themeId: 'paper-dusk',
    asteroidCount: 8,
    asteroidSpeedMult: 1.35,
    variantWeights: { rock: 0.2, metal: 0.25, volatile: 0.3, swarm: 0.25 },
    ufoChance: 0.85,
    ufoInterval: 8.5,
    mineCount: 4,
    solarPulse: true,
    unlockLabel: 'Pulso Solar',
    unlockHint: 'Sobrevive a los destellos de viento solar y dispara con precisión.',
    parallax: { showNebula: true, showMilkyWay: true, showBelt: true, showStation: false, showPlanet: true },
  },
  {
    id: 10,
    name: 'Núcleo de Singularidad',
    subtitle: 'Batalla final contra el Acorazado Omega',
    themeId: 'neon-classic',
    asteroidCount: 5,
    asteroidSpeedMult: 1.26,
    variantWeights: { crystal: 0.3, metal: 0.25, volatile: 0.25, swarm: 0.2 },
    ufoChance: 0.5,
    ufoInterval: 12,
    mineCount: 2,
    bossName: 'Acorazado Omega',
    bossHp: 32,
    unlockLabel: 'Jefe Final',
    unlockHint: 'Destruye sus escudos con Bomba Nova y disparos sostenidos.',
    parallax: { showNebula: true, showMilkyWay: true, showBelt: true, showStation: true, showPlanet: true },
  },
];

export const ASTEROIDS_SHAPES = [
  'ship',
  'asteroid_rock',
  'asteroid_crystal',
  'asteroid_metal',
  'asteroid_volatile',
  'asteroid_swarm',
  'bullet_player',
  'bullet_enemy',
  'ufo',
  'mine',
  'boss',
  'powerup',
];

export const ASTEROIDS_PROGRESS_KEY = 'tiny-aster-asteroids-progress-v1';

export interface AsteroidsProgress {
  highestUnlocked: number;
  starsByLevel: Record<number, number>;
  bestScore: number;
}

export function createDefaultAsteroidsProgress(): AsteroidsProgress {
  return { highestUnlocked: 10, starsByLevel: {}, bestScore: 0 };
}

export function loadAsteroidsProgress(): AsteroidsProgress {
  try {
    const raw = localStorage.getItem(ASTEROIDS_PROGRESS_KEY);
    if (!raw) return createDefaultAsteroidsProgress();
    const parsed = JSON.parse(raw);
    return {
      highestUnlocked: Math.max(1, Math.min(10, Number(parsed?.highestUnlocked) || 10)),
      starsByLevel: typeof parsed?.starsByLevel === 'object' && parsed.starsByLevel ? parsed.starsByLevel : {},
      bestScore: Number(parsed?.bestScore) || 0,
    };
  } catch {
    return createDefaultAsteroidsProgress();
  }
}

export function saveAsteroidsProgress(prog: AsteroidsProgress): void {
  try {
    localStorage.setItem(ASTEROIDS_PROGRESS_KEY, JSON.stringify(prog));
  } catch {
    // ignore storage errors
  }
}

export function getAsteroidsLevelSpec(levelId: number): AsteroidsLevelSpec {
  const clamped = Math.max(1, Math.min(ASTEROIDS_LEVELS.length, Math.round(levelId)));
  return ASTEROIDS_LEVELS[clamped - 1];
}

export function pickAsteroidVariant(
  weights: Partial<Record<AsteroidVariant, number>>,
  roll01: number,
): AsteroidVariant {
  const entries = Object.entries(weights) as Array<[AsteroidVariant, number]>;
  const total = entries.reduce((sum, [, w]) => sum + (w ?? 0), 0);
  if (total <= 0) return 'rock';
  let cursor = roll01 * total;
  for (const [variant, w] of entries) {
    cursor -= w ?? 0;
    if (cursor <= 0) return variant;
  }
  return entries[entries.length - 1][0];
}

export function computeAsteroidsComboMultiplier(comboCount: number): number {
  if (comboCount >= 12) return 5;
  if (comboCount >= 8) return 4;
  if (comboCount >= 5) return 3;
  if (comboCount >= 2) return 2;
  return 1;
}

export function computeAsteroidsStars(hitsTaken: number, maxCombo: number): number {
  let stars = 1;
  if (hitsTaken === 0) stars += 1;
  if (maxCombo >= 5) stars += 1;
  return Math.min(3, stars);
}

export function recordAsteroidsLevelClear(
  progress: AsteroidsProgress,
  levelId: number,
  stars: number,
  score: number,
): AsteroidsProgress {
  const prevStars = progress.starsByLevel[levelId] ?? 0;
  return {
    highestUnlocked: Math.max(progress.highestUnlocked, Math.min(10, levelId + 1)),
    starsByLevel: {
      ...progress.starsByLevel,
      [levelId]: Math.max(prevStars, Math.max(1, Math.min(3, stars))),
    },
    bestScore: Math.max(progress.bestScore, score),
  };
}
