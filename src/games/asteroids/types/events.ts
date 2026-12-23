import type { Entity, EventRegistry } from '@tiny-aster/core';
import type { AsteroidSize, AsteroidsPlayMode, EnemyKind, InteractableKind } from './components';
import type { AsteroidsBiomeId } from './config';

export interface AsteroidsEvents extends EventRegistry {
  'asteroids:score': {
    points: number;
    totalScore: number;
    combo: number;
    multiplier: number;
  };
  'asteroids:asteroid_destroyed': {
    entity: Entity;
    x: number;
    y: number;
    size: AsteroidSize;
    points: number;
  };
  'asteroids:enemy_destroyed': {
    entity: Entity;
    kind: EnemyKind;
    x: number;
    y: number;
    points: number;
  };
  'asteroids:interactable_destroyed': {
    entity: Entity;
    kind: InteractableKind;
    x: number;
    y: number;
    points: number;
  };
  'asteroids:saucer_destroyed': {
    entity: Entity;
    x: number;
    y: number;
    points: number;
  };
  'asteroids:shard_collected': {
    entity: Entity;
    x: number;
    y: number;
    points: number;
    shieldGain: number;
  };
  'asteroids:chain_explosion': {
    x: number;
    y: number;
    radius: number;
    count: number;
  };
  'asteroids:portal_warp': {
    pairId: number;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
  };
  'asteroids:reflect': {
    x: number;
    y: number;
  };
  'asteroids:player_hit': {
    livesRemaining: number;
    x: number;
    y: number;
  };
  'asteroids:hyperspace': {
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
  };
  'asteroids:wave_start': {
    level: number;
    name: string;
    biome: AsteroidsBiomeId;
  };
  'asteroids:wave_clear': {
    level: number;
  };
  'asteroids:scenario_cleared': {
    level: number;
    stars: number;
    score: number;
    mode: AsteroidsPlayMode;
  };
  'asteroids:victory': {
    score: number;
    elapsedTime: number;
  };
}
