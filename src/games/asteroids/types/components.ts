import type { Component, CoreComponentRegistry } from '@tiny-aster/core';
import type { AsteroidsBiomeId } from './config';

export type AsteroidsPhase = 'playing' | 'wave_clear' | 'victory' | 'gameover';

export type AsteroidSize = 'large' | 'medium' | 'small';

export interface AsteroidsGameStateComponent extends Component {
  type: 'AsteroidsGameState';
  phase: AsteroidsPhase;
  score: number;
  bestScore: number;
  lives: number;
  maxLives: number;
  level: number;
  maxLevels: number;
  levelName: string;
  biome: AsteroidsBiomeId;
  waveTimer: number;
  saucerTimer: number;
  elapsedTime: number;
  asteroidsDestroyed: number;
  saucersDestroyed: number;
  shardsCollected: number;
}

export interface AsteroidsPlayerComponent extends Component {
  type: 'AsteroidsPlayer';
  fireCooldown: number;
  hyperspaceCooldown: number;
  shieldEnergy: number;
  shieldMax: number;
  shieldActive: boolean;
  thrusting: boolean;
  braking: boolean;
  respawnTimer: number;
  invulnerableTimer: number;
}

export interface AsteroidsInputComponent extends Component {
  type: 'AsteroidsInput';
  rotateAxis: number;
  thrust: boolean;
  brake: boolean;
  fireHeld: boolean;
  firePressed: boolean;
  shieldHeld: boolean;
  hyperspacePressed: boolean;
  prevFireHeld: boolean;
  prevHyperspaceHeld: boolean;
}

export interface AsteroidsAsteroidComponent extends Component {
  type: 'AsteroidsAsteroid';
  size: AsteroidSize;
  radius: number;
  shapeSeed: number;
  pointsValue: number;
  variant: 'rock' | 'iron' | 'crystal';
}

export interface AsteroidsBulletComponent extends Component {
  type: 'AsteroidsBullet';
  owner: 'player' | 'saucer';
  damage: number;
}

export interface AsteroidsSaucerComponent extends Component {
  type: 'AsteroidsSaucer';
  fireCooldown: number;
  steerTimer: number;
  direction: -1 | 1;
  pointsValue: number;
}

export interface AsteroidsShardComponent extends Component {
  type: 'AsteroidsShard';
  pointsValue: number;
  shieldGain: number;
  pulsePhase: number;
}

export interface AsteroidsVfxComponent extends Component {
  type: 'AsteroidsVfx';
  kind: 'ring' | 'spark' | 'warp';
  maxDuration: number;
  startRadius: number;
  endRadius: number;
  hueKey: 'cyan' | 'amber' | 'crimson' | 'emerald' | 'white';
}

export interface AsteroidsComponentRegistry extends CoreComponentRegistry {
  AsteroidsGameState: AsteroidsGameStateComponent;
  AsteroidsPlayer: AsteroidsPlayerComponent;
  AsteroidsInput: AsteroidsInputComponent;
  AsteroidsAsteroid: AsteroidsAsteroidComponent;
  AsteroidsBullet: AsteroidsBulletComponent;
  AsteroidsSaucer: AsteroidsSaucerComponent;
  AsteroidsShard: AsteroidsShardComponent;
  AsteroidsVfx: AsteroidsVfxComponent;
}
