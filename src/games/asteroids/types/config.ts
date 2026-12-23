import { z } from 'zod';

export const AsteroidsBiomeIdSchema = z.enum([
  'deep-indigo',
  'cobalt-nebula',
  'solar-ember',
  'emerald-rift',
]);

export type AsteroidsBiomeId = z.infer<typeof AsteroidsBiomeIdSchema>;

export const AsteroidsLevelConfigSchema = z.object({
  level: z.number().int().min(1),
  name: z.string().min(1),
  largeCount: z.number().int().min(1).max(16),
  speedScale: z.number().positive(),
  saucerInterval: z.number().min(0),
  saucerFireRate: z.number().min(0),
  biome: AsteroidsBiomeIdSchema,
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
