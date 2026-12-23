import type { Entity, EventRegistry } from '@tiny-aster/core';
import type { AsteroidSize } from './components';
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
  'asteroids:victory': {
    score: number;
    elapsedTime: number;
  };
}
