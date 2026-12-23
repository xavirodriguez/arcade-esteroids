import { z } from 'zod';

export const AsteroidsBiomeIdSchema = z.enum([
  'deep-indigo',
  'cobalt-nebula',
  'solar-ember',
  'emerald-rift',
  'amber-dust',
  'void-violet',
]);

export type AsteroidsBiomeId = z.infer<typeof AsteroidsBiomeIdSchema>;

export const ScenarioFamilySchema = z.enum([
  'space',
  'enemies',
  'structures',
  'physics',
]);

export type ScenarioFamily = z.infer<typeof ScenarioFamilySchema>;

export const ObjectiveKindSchema = z.enum([
  'destroy_all',
  'sabotage',
  'survival',
  'boss_parts',
]);

export type ObjectiveKind = z.infer<typeof ObjectiveKindSchema>;

export const FieldSpecSchema = z.object({
  kind: z.enum(['gravity', 'current', 'magnet', 'time_zone', 'nebula']),
  x: z.number(),
  y: z.number(),
  radius: z.number().positive(),
  strength: z.number(),
  dirX: z.number().optional(),
  dirY: z.number().optional(),
  polarity: z.union([z.literal(1), z.literal(-1)]).optional(),
  invertInterval: z.number().min(0).optional(),
  dtScale: z.number().positive().optional(),
  nebulaKind: z.enum(['drag', 'blind', 'volatile']).optional(),
});

export type FieldSpec = z.infer<typeof FieldSpecSchema>;

export const PortalSpecSchema = z.object({
  pairId: z.number().int().min(1),
  ax: z.number(),
  ay: z.number(),
  bx: z.number(),
  by: z.number(),
  radius: z.number().positive(),
});

export type PortalSpec = z.infer<typeof PortalSpecSchema>;

export const StructureSpecSchema = z.object({
  kind: z.enum(['wall', 'reflector', 'crystal_pillar', 'wreck', 'planet_chunk']),
  x: z.number(),
  y: z.number(),
  radius: z.number().positive(),
  hp: z.number().int().min(1),
  destructible: z.boolean(),
  vx: z.number().optional(),
  vy: z.number().optional(),
});

export type StructureSpec = z.infer<typeof StructureSpecSchema>;

export const InteractableSpecSchema = z.object({
  kind: z.enum(['mine', 'turret', 'reactor', 'generator', 'core']),
  x: z.number(),
  y: z.number(),
  radius: z.number().positive(),
  hp: z.number().int().min(1),
  blastRadius: z.number().positive().optional(),
  fireInterval: z.number().positive().optional(),
  moving: z.boolean().optional(),
});

export type InteractableSpec = z.infer<typeof InteractableSpecSchema>;

export const EnemyWaveSpecSchema = z.object({
  kind: z.enum(['kamikaze', 'sniper', 'interceptor', 'divisor', 'cloaked', 'mirror']),
  count: z.number().int().min(1).max(12),
});

export type EnemyWaveSpec = z.infer<typeof EnemyWaveSpecSchema>;

export const AsteroidsLevelConfigSchema = z.object({
  level: z.number().int().min(1).max(20),
  name: z.string().min(1),
  family: ScenarioFamilySchema,
  subtitle: z.string().min(1),
  tags: z.array(z.string().min(1)).min(1),
  largeCount: z.number().int().min(0).max(16),
  speedScale: z.number().positive(),
  variantWeights: z
    .object({
      rock: z.number().min(0),
      iron: z.number().min(0),
      crystal: z.number().min(0),
    })
    .default({ rock: 0.6, iron: 0.25, crystal: 0.15 }),
  saucerInterval: z.number().min(0),
  saucerFireRate: z.number().min(0),
  biome: AsteroidsBiomeIdSchema,
  objective: z.object({
    kind: ObjectiveKindSchema,
    label: z.string().min(1),
    targetSeconds: z.number().positive().optional(),
  }),
  fields: z.array(FieldSpecSchema).default([]),
  portals: z.array(PortalSpecSchema).default([]),
  structures: z.array(StructureSpecSchema).default([]),
  interactables: z.array(InteractableSpecSchema).default([]),
  enemies: z.array(EnemyWaveSpecSchema).default([]),
  rules: z
    .object({
      solarStormInterval: z.number().positive().optional(),
      fractureInterval: z.number().positive().optional(),
      hasLeviathan: z.boolean().optional(),
      leviathanPartHp: z.number().int().min(1).optional(),
    })
    .default({}),
});

export type AsteroidsLevelConfig = z.infer<typeof AsteroidsLevelConfigSchema>;

export const AsteroidsConfigSchema = z.object({
  arena: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
    padding: z.number().min(0),
  }),
  player: z.object({
    radius: z.number().positive(),
    thrust: z.number().positive(),
    rotationSpeed: z.number().positive(),
    friction: z.number().min(0).max(5),
    maxSpeed: z.number().positive(),
    brakeDrag: z.number().min(0),
    fireCooldown: z.number().positive(),
    bulletSpeed: z.number().positive(),
    bulletTtl: z.number().positive(),
    bulletRadius: z.number().positive(),
    maxBullets: z.number().int().positive(),
    startingLives: z.number().int().positive(),
    invulnerableDuration: z.number().min(0),
    shieldMax: z.number().positive(),
    shieldDrainPerSec: z.number().positive(),
    shieldRegenPerSec: z.number().min(0),
    hyperspaceCooldown: z.number().positive(),
    comboWindow: z.number().positive(),
  }),
  asteroids: z.object({
    largeRadius: z.number().positive(),
    mediumRadius: z.number().positive(),
    smallRadius: z.number().positive(),
    largeSpeed: z.number().positive(),
    mediumSpeed: z.number().positive(),
    smallSpeed: z.number().positive(),
    largeScore: z.number().int().positive(),
    mediumScore: z.number().int().positive(),
    smallScore: z.number().int().positive(),
    safeSpawnDistance: z.number().positive(),
    shardDropChance: z.number().min(0).max(1),
    shardTtl: z.number().positive(),
    shardRadius: z.number().positive(),
    shardScore: z.number().int().positive(),
    shardShieldGain: z.number().min(0),
  }),
  saucer: z.object({
    radius: z.number().positive(),
    speed: z.number().positive(),
    score: z.number().int().positive(),
    bulletSpeed: z.number().positive(),
    bulletTtl: z.number().positive(),
    bulletRadius: z.number().positive(),
  }),
  waves: z.object({
    waveClearDelay: z.number().positive(),
    maxLevels: z.number().int().positive(),
    levels: z.array(AsteroidsLevelConfigSchema).min(1),
  }),
});

export type AsteroidsConfig = z.infer<typeof AsteroidsConfigSchema>;

export function getLevelConfig(config: AsteroidsConfig, level: number): AsteroidsLevelConfig {
  const clamped = Math.max(1, Math.min(config.waves.levels.length, Math.trunc(level)));
  return config.waves.levels[clamped - 1];
}
