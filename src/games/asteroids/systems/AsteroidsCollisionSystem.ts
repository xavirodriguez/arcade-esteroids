import { System, type Entity } from '@tiny-aster/core';
import type {
  AsteroidSize,
  AsteroidsComponentRegistry,
} from '../types/components';
import type { AsteroidsConfig } from '../types/config';
import { getLevelConfig } from '../types/config';
import type { AsteroidsEvents } from '../types/events';
import {
  asteroidParams,
  spawnAsteroid,
  spawnBurstVfx,
  spawnShard,
  triggerScreenShake,
  type AsteroidsWorld,
} from '../EntityFactory';

/**
 * Resolves all CollisionEvents populated by core CollisionSystem2D.
 * Uses a local per-tick destroyed set + WorldCommandBuffer so simultaneous
 * collisions can never double-remove or double-score the same entity.
 */
export class AsteroidsCollisionSystem extends System<AsteroidsComponentRegistry, AsteroidsEvents> {
  public update(world: AsteroidsWorld, _deltaTime: number): void {
    if (world.getResource('IsPaused') === true) return;
    const config = world.getResource<AsteroidsConfig>('AsteroidsConfig');
    if (!config) return;

    const states = world.query('AsteroidsGameState');
    if (states.length === 0) return;
    const stateEntity = states[0];
    const gameState = world.getMutableComponent(stateEntity, 'AsteroidsGameState');
    const combo = world.getMutableComponent(stateEntity, 'Combo');
    if (!gameState || (gameState.phase !== 'playing' && gameState.phase !== 'wave_clear')) return;

    const levelCfg = getLevelConfig(config, gameState.level);
    const destroyed = new Set<Entity>();
    const cmd = world.getCommandBuffer();
    const bus = world.getEventBus();

    const awardScore = (basePoints: number): number => {
      let mult = 1;
      let count = 1;
      if (combo) {
        combo.combo += 1;
        combo.timerRemaining = combo.timerDuration;
        combo.multiplier = Math.min(8, 1 + Math.floor(combo.combo / 3));
        mult = combo.multiplier;
        count = combo.combo;
      }
      const total = basePoints * mult;
      gameState.score += total;
      if (gameState.score > gameState.bestScore) gameState.bestScore = gameState.score;
      bus?.emitDeferred('asteroids:score', {
        points: total,
        totalScore: gameState.score,
        combo: count,
        multiplier: mult,
      });
      return total;
    };

    const damagePlayer = (playerEntity: Entity, px: number, py: number, playerComp: AsteroidsComponentRegistry['AsteroidsPlayer']) => {
      const player = world.getMutableComponent(playerEntity, 'AsteroidsPlayer');
      if (!player || player.respawnTimer > 0 || player.invulnerableTimer > 0) return;

      if (player.shieldActive && player.shieldEnergy > 8) {
        player.shieldEnergy = Math.max(0, player.shieldEnergy - 38);
        player.invulnerableTimer = 0.65;
        spawnBurstVfx(world, px, py, 'cyan', 10, 38);
        triggerScreenShake(world, 4.5, 0.16);
        bus?.emitDeferred('PlaySFX', { name: 'shield_hit', volume: 0.7 });
        return;
      }

      if (playerComp.respawnTimer > 0) return;

      gameState.lives = Math.max(0, gameState.lives - 1);
      if (combo) {
        combo.combo = 0;
        combo.multiplier = 1;
        combo.timerRemaining = 0;
      }

      spawnBurstVfx(world, px, py, 'crimson', 20, 62);
      triggerScreenShake(world, 9, 0.34);
      bus?.emitDeferred('asteroids:player_hit', {
        livesRemaining: gameState.lives,
        x: px,
        y: py,
      });
      bus?.emitDeferred('PlaySFX', { name: 'player_hit', volume: 0.85 });

      const col = world.getMutableComponent(playerEntity, 'Collider');
      if (col) col.enabled = false;
      const render = world.getMutableComponent(playerEntity, 'Render');
      if (render) render.visible = false;

      if (gameState.lives <= 0) {
        gameState.phase = 'gameover';
        player.respawnTimer = 999;
        bus?.emitDeferred('game:over', {
          score: gameState.score,
          level: gameState.level,
          state: { score: gameState.score },
        });
      } else {
        player.respawnTimer = 1.25;
      }
    };

    const eventEntities = world.query('CollisionEvents', 'Transform');
    for (let i = 0; i < eventEntities.length; i++) {
      const entity = eventEntities[i];
      if (destroyed.has(entity)) continue;

      const ce = world.getComponent(entity, 'CollisionEvents');
      if (!ce || ce.collisions.length === 0) continue;

      const player = world.getComponent(entity, 'AsteroidsPlayer');
      const bullet = world.getComponent(entity, 'AsteroidsBullet');
      const tA = world.getComponent(entity, 'Transform');
      if (!tA) continue;

      for (let j = 0; j < ce.collisions.length; j++) {
        const other = ce.collisions[j].otherEntity;
        if (destroyed.has(other) || destroyed.has(entity)) continue;

        // Player collisions
        if (player) {
          const shard = world.getComponent(other, 'AsteroidsShard');
          if (shard) {
            destroyed.add(other);
            cmd.removeEntity(other);
            const mutPlayer = world.getMutableComponent(entity, 'AsteroidsPlayer');
            if (mutPlayer) {
              mutPlayer.shieldEnergy = Math.min(mutPlayer.shieldMax, mutPlayer.shieldEnergy + shard.shieldGain);
            }
            gameState.shardsCollected += 1;
            const gained = awardScore(shard.pointsValue);
            const otherT = world.getComponent(other, 'Transform');
            spawnBurstVfx(world, otherT?.x ?? tA.x, otherT?.y ?? tA.y, 'emerald', 8, 28);
            bus?.emitDeferred('asteroids:shard_collected', {
              entity: other,
              x: otherT?.x ?? tA.x,
              y: otherT?.y ?? tA.y,
              points: gained,
              shieldGain: shard.shieldGain,
            });
            bus?.emitDeferred('PlaySFX', { name: 'pickup', volume: 0.7 });
            continue;
          }

          const enemyBullet = world.getComponent(other, 'AsteroidsBullet');
          if (enemyBullet && enemyBullet.owner === 'saucer') {
            destroyed.add(other);
            cmd.removeEntity(other);
            damagePlayer(entity, tA.x, tA.y, player);
            continue;
          }

          const asteroid = world.getComponent(other, 'AsteroidsAsteroid');
          const saucer = world.getComponent(other, 'AsteroidsSaucer');
          if (asteroid || saucer) {
            damagePlayer(entity, tA.x, tA.y, player);
          }
          continue;
        }

        // Player bullet collisions
        if (bullet && bullet.owner === 'player') {
          const asteroid = world.getComponent(other, 'AsteroidsAsteroid');
          if (asteroid) {
            destroyed.add(entity);
            destroyed.add(other);
            cmd.removeEntity(entity);
            cmd.removeEntity(other);

            const otherT = world.getComponent(other, 'Transform') ?? tA;
            const gained = awardScore(asteroid.pointsValue);
            gameState.asteroidsDestroyed += 1;

            // Split large -> 2 medium, medium -> 2 small
            const nextSize: AsteroidSize | null =
              asteroid.size === 'large' ? 'medium' : asteroid.size === 'medium' ? 'small' : null;

            if (nextSize) {
              const childCfg = asteroidParams(config, nextSize);
              for (let k = 0; k < 2; k++) {
                const angle = world.gameplayRandom.range(0, Math.PI * 2);
                const spd = childCfg.baseSpeed * levelCfg.speedScale * world.gameplayRandom.range(0.85, 1.3);
                spawnAsteroid(world, config, {
                  x: otherT.x + Math.cos(angle) * 8,
                  y: otherT.y + Math.sin(angle) * 8,
                  vx: Math.cos(angle) * spd,
                  vy: Math.sin(angle) * spd,
                  angularVelocity: world.gameplayRandom.range(-2.2, 2.2),
                  size: nextSize,
                  shapeSeed: world.gameplayRandom.nextUint32(),
                  variant: asteroid.variant,
                  deferred: true,
                });
              }
            } else if (world.gameplayRandom.next() < config.asteroids.shardDropChance) {
              spawnShard(world, config, otherT.x, otherT.y);
            }

            const hue =
              asteroid.variant === 'crystal'
                ? 'cyan'
                : asteroid.size === 'large'
                  ? 'amber'
                  : 'white';
            spawnBurstVfx(
              world,
              otherT.x,
              otherT.y,
              hue,
              asteroid.size === 'large' ? 14 : 9,
              asteroid.radius * 1.45,
            );
            triggerScreenShake(world, asteroid.size === 'large' ? 5.5 : 3, 0.16);
            bus?.emitDeferred('asteroids:asteroid_destroyed', {
              entity: other,
              x: otherT.x,
              y: otherT.y,
              size: asteroid.size,
              points: gained,
            });
            bus?.emitDeferred('PlaySFX', {
              name: asteroid.size === 'small' ? 'pop' : 'explosion',
              volume: asteroid.size === 'large' ? 0.72 : 0.55,
              pitchRange: 0.12,
            });
            continue;
          }

          const saucer = world.getComponent(other, 'AsteroidsSaucer');
          if (saucer) {
            destroyed.add(entity);
            destroyed.add(other);
            cmd.removeEntity(entity);
            cmd.removeEntity(other);

            const otherT = world.getComponent(other, 'Transform') ?? tA;
            const gained = awardScore(saucer.pointsValue);
            gameState.saucersDestroyed += 1;
            spawnShard(world, config, otherT.x, otherT.y);
            spawnBurstVfx(world, otherT.x, otherT.y, 'crimson', 18, 52);
            triggerScreenShake(world, 7.5, 0.25);
            bus?.emitDeferred('asteroids:saucer_destroyed', {
              entity: other,
              x: otherT.x,
              y: otherT.y,
              points: gained,
            });
            bus?.emitDeferred('PlaySFX', { name: 'explosion', volume: 0.8 });
          }
        }
      }
    }
  }
}
