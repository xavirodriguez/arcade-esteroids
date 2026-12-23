import { System } from '@tiny-aster/core';
import type { AsteroidsComponentRegistry } from '../types/components';
import type { AsteroidsConfig } from '../types/config';
import { getLevelConfig } from '../types/config';
import type { AsteroidsEvents } from '../types/events';
import { spawnWaveUsingGameplayRng, type AsteroidsWorld } from '../EntityFactory';

/**
 * Tracks elapsed run time, detects wave completion, transitions through levels 1-10,
 * and triggers victory when level 10 is cleared.
 */
export class AsteroidsRulesSystem extends System<AsteroidsComponentRegistry, AsteroidsEvents> {
  public update(world: AsteroidsWorld, deltaTime: number): void {
    if (world.getResource('IsPaused') === true) return;
    const config = world.getResource<AsteroidsConfig>('AsteroidsConfig');
    if (!config) return;

    const states = world.query('AsteroidsGameState');
    if (states.length === 0) return;
    const gameState = world.getMutableComponent(states[0], 'AsteroidsGameState');
    if (!gameState || gameState.phase === 'gameover' || gameState.phase === 'victory') return;

    gameState.elapsedTime += deltaTime;

    const asteroidCount = world.query('AsteroidsAsteroid').length;
    const saucerCount = world.query('AsteroidsSaucer').length;
    const bus = world.getEventBus();

    if (gameState.phase === 'playing') {
      if (asteroidCount === 0 && saucerCount === 0) {
        if (gameState.level >= gameState.maxLevels) {
          gameState.phase = 'victory';
          bus?.emitDeferred('asteroids:victory', {
            score: gameState.score,
            elapsedTime: gameState.elapsedTime,
          });
          bus?.emitDeferred('PlaySFX', { name: 'victory', volume: 0.85 });
          return;
        }
        gameState.phase = 'wave_clear';
        gameState.waveTimer = config.waves.waveClearDelay;
        bus?.emitDeferred('asteroids:wave_clear', { level: gameState.level });
        bus?.emitDeferred('PlaySFX', { name: 'wave_clear', volume: 0.7 });
      }
      return;
    }

    if (gameState.phase === 'wave_clear') {
      gameState.waveTimer -= deltaTime;
      if (gameState.waveTimer <= 0) {
        const nextLevel = gameState.level + 1;
        const levelCfg = getLevelConfig(config, nextLevel);
        gameState.level = nextLevel;
        gameState.levelName = levelCfg.name;
        gameState.biome = levelCfg.biome;
        gameState.saucerTimer = levelCfg.saucerInterval > 0 ? Math.max(4, levelCfg.saucerInterval * 0.65) : 0;
        gameState.phase = 'playing';

        const players = world.query('AsteroidsPlayer', 'Transform');
        const pTransform = players.length > 0 ? world.getComponent(players[0], 'Transform') : undefined;
        const avoidX = pTransform?.x ?? config.arena.width / 2;
        const avoidY = pTransform?.y ?? config.arena.height / 2;

        spawnWaveUsingGameplayRng(world, config, nextLevel, avoidX, avoidY);
        bus?.emitDeferred('asteroids:wave_start', {
          level: nextLevel,
          name: levelCfg.name,
          biome: levelCfg.biome,
        });
      }
    }
  }
}
