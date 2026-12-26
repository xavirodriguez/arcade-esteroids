import type { CanvasRenderer } from '@tiny-aster/renderer-canvas';
import rawConfig from './config/asteroids.json';
import { AsteroidsGame, ASTEROIDS_INPUT_BITS, type AsteroidsGameOptions } from './AsteroidsGame';
import { registerAsteroidsVisuals } from './rendering/AsteroidsCanvasVisuals';
import {
  AsteroidsConfigSchema,
  type AsteroidsBiomeId,
  type AsteroidsConfig,
  type AsteroidsLevelConfig,
  type ObjectiveKind,
  type ScenarioFamily,
} from './types/config';
import type {
  AsteroidsComponentRegistry,
  AsteroidsPhase,
  AsteroidsPlayMode,
} from './types/components';
import type { AsteroidsEvents } from './types/events';
import type { AsteroidsInputMap, AsteroidsStateSnapshot } from './types/state';

/**
 * Canonical game ID used to register this portable package in `ArcadeGames`.
 */
export const ASTEROIDS_GAME_ID = 'asteroids' as const;

/**
 * Parsed default configuration validated with `AsteroidsConfigSchema`.
 */
export const DEFAULT_ASTEROIDS_CONFIG: AsteroidsConfig = AsteroidsConfigSchema.parse(rawConfig);

/**
 * Self-contained registration contract so a host (`ArcadeGames` or Tiny Aster Studio)
 * can mount this game with a single import from `src/games/asteroids`.
 */
export interface PortableGameDescriptor {
  readonly id: typeof ASTEROIDS_GAME_ID;
  readonly title: string;
  readonly subtitle: string;
  readonly version: string;
  readonly arena: Readonly<{ width: number; height: number }>;
  readonly configSchema: typeof AsteroidsConfigSchema;
  readonly defaultConfig: AsteroidsConfig;
  readonly scenarios: readonly AsteroidsLevelConfig[];
  createGame(options?: AsteroidsGameOptions): AsteroidsGame;
  registerVisuals(renderer: CanvasRenderer<AsteroidsComponentRegistry>): void;
}

/**
 * Single entry-point descriptor for registering Asteroids ECS in any compatible host.
 */
export const asteroidsGameDescriptor: PortableGameDescriptor = {
  id: ASTEROIDS_GAME_ID,
  title: 'Asteroids ECS',
  subtitle: '20 escenarios combinatorios sobre Tiny Aster',
  version: '2.0.0',
  arena: {
    width: DEFAULT_ASTEROIDS_CONFIG.arena.width,
    height: DEFAULT_ASTEROIDS_CONFIG.arena.height,
  },
  configSchema: AsteroidsConfigSchema,
  defaultConfig: DEFAULT_ASTEROIDS_CONFIG,
  scenarios: DEFAULT_ASTEROIDS_CONFIG.waves.levels,
  createGame: (options?: AsteroidsGameOptions) => new AsteroidsGame(options),
  registerVisuals: (renderer: CanvasRenderer<AsteroidsComponentRegistry>) => {
    registerAsteroidsVisuals(renderer);
  },
};

export {
  AsteroidsGame,
  ASTEROIDS_INPUT_BITS,
  AsteroidsConfigSchema,
  registerAsteroidsVisuals,
};

export type {
  AsteroidsBiomeId,
  AsteroidsComponentRegistry,
  AsteroidsConfig,
  AsteroidsEvents,
  AsteroidsGameOptions,
  AsteroidsInputMap,
  AsteroidsLevelConfig,
  AsteroidsPhase,
  AsteroidsPlayMode,
  AsteroidsStateSnapshot,
  ObjectiveKind,
  ScenarioFamily,
};
