import { System } from '@tiny-aster/core';
import type { AsteroidsComponentRegistry } from '../types/components';
import type { AsteroidsConfig } from '../types/config';
import { getLevelConfig } from '../types/config';
import type { AsteroidsEvents } from '../types/events';
import {
  spawnBullet,
  spawnSaucer,
  type AsteroidsWorld,
} from '../EntityFactory';

/**
 * Spawns and steers enemy saucers from level 2 onward using gameplayRandom.
 */
export class AsteroidsSaucerSystem extends System<AsteroidsComponentRegistry, AsteroidsEvents> {
  public update(world: AsteroidsWorld, deltaTime: number): void {
    if (world.getResource('IsPaused') === true) return;
    const config = world.getResource<AsteroidsConfig>('AsteroidsConfig');
    if (!config) return;

    const states = world.query('AsteroidsGameState');
    if (states.length === 0) return;
    const gameState = world.getMutableComponent(states[0], 'AsteroidsGameState');
    if (!gameState || gameState.phase !== 'playing') return;

    const levelCfg = getLevelConfig(config, gameState.level);
    const saucers = world.query('AsteroidsSaucer', 'Transform', 'Velocity');

    // Spawn logic when no saucer is active and level allows saucers
    if (saucers.length === 0 && levelCfg.saucerInterval > 0) {
      gameState.saucerTimer -= deltaTime;
      if (gameState.saucerTimer <= 0) {
        spawnSaucer(world, config, gameState.level);
        gameState.saucerTimer = levelCfg.saucerInterval;
        world.getEventBus()?.emitDeferred('PlaySFX', { name: 'saucer_spawn', volume: 0.45 });
      }
    }

    const players = world.query('AsteroidsPlayer', 'Transform');
    const playerTransform = players.length > 0 ? world.getComponent(players[0], 'Transform') : undefined;
    const playerState = players.length > 0 ? world.getComponent(players[0], 'AsteroidsPlayer') : undefined;

    for (let i = 0; i < saucers.length; i++) {
      const entity = saucers[i];
      const saucer = world.getMutableComponent(entity, 'AsteroidsSaucer');
      const transform = world.getComponent(entity, 'Transform');
      const velocity = world.getMutableComponent(entity, 'Velocity');
      if (!saucer || !transform || !velocity) continue;

      saucer.steerTimer -= deltaTime;
      if (saucer.steerTimer <= 0) {
        saucer.steerTimer = world.gameplayRandom.range(1.1, 2.3);
        const speed = config.saucer.speed * Math.min(1.5, levelCfg.speedScale);
        const vertDir = world.gameplayRandom.nextInt(-1, 2);
        velocity.vx = saucer.direction * speed;
        velocity.vy = vertDir * speed * 0.55;
      }

      if (levelCfg.saucerFireRate > 0 && playerTransform && playerState && playerState.respawnTimer <= 0) {
        saucer.fireCooldown -= deltaTime;
        if (saucer.fireCooldown <= 0) {
          saucer.fireCooldown = Math.max(0.75, levelCfg.saucerFireRate);
          const aimBase = Math.atan2(playerTransform.y - transform.y, playerTransform.x - transform.x);
          const spread = Math.max(0.06, 0.32 - gameState.level * 0.025);
          const shotAngle = aimBase + world.gameplayRandom.range(-spread, spread);
          spawnBullet(
            world,
            config,
            'saucer',
            transform.x + Math.cos(shotAngle) * (config.saucer.radius + 4),
            transform.y + Math.sin(shotAngle) * (config.saucer.radius + 4),
            shotAngle,
            0,
            0,
          );
          world.getEventBus()?.emitDeferred('PlaySFX', { name: 'enemy_laser', volume: 0.45 });
        }
      }
    }
  }
}
