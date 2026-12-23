import type { AsteroidsBiomeId } from './config';
import type { AsteroidsPhase } from './components';

export interface AsteroidsInputMap {
  left: boolean;
  right: boolean;
  thrust: boolean;
  brake: boolean;
  fire: boolean;
  shield: boolean;
  hyperspace: boolean;
}

export interface AsteroidsStateSnapshot {
  phase: AsteroidsPhase;
  score: number;
  bestScore: number;
  lives: number;
  maxLives: number;
  level: number;
  maxLevels: number;
  levelName: string;
  biome: AsteroidsBiomeId;
  combo: number;
  multiplier: number;
  shieldEnergy: number;
  shieldMax: number;
  shieldActive: boolean;
  hyperspaceCooldown: number;
  asteroidsRemaining: number;
  asteroidsDestroyed: number;
  saucersDestroyed: number;
  shardsCollected: number;
  elapsedTime: number;
  tick: number;
  entityCount: number;
  isVictory: boolean;
  isGameOver: boolean;
}
