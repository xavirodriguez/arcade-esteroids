import type { AsteroidsBiomeId, ObjectiveKind, ScenarioFamily } from './config';
import type { AsteroidsPhase, AsteroidsPlayMode, SolarPhase } from './components';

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
  mode: AsteroidsPlayMode;
  score: number;
  bestScore: number;
  lives: number;
  maxLives: number;
  level: number;
  maxLevels: number;
  levelName: string;
  levelSubtitle: string;
  family: ScenarioFamily;
  biome: AsteroidsBiomeId;
  objectiveKind: ObjectiveKind;
  objectiveLabel: string;
  objectiveProgress: number;
  objectiveTarget: number;
  survivalRemaining: number;
  combo: number;
  multiplier: number;
  shieldEnergy: number;
  shieldMax: number;
  shieldActive: boolean;
  hyperspaceCooldown: number;
  asteroidsRemaining: number;
  enemiesRemaining: number;
  interactablesRemaining: number;
  asteroidsDestroyed: number;
  saucersDestroyed: number;
  enemiesDestroyed: number;
  shardsCollected: number;
  lastStars: number;
  solarPhase: SolarPhase;
  elapsedTime: number;
  tick: number;
  entityCount: number;
  isVictory: boolean;
  isGameOver: boolean;
}
