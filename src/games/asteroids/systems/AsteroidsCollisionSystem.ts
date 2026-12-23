import { System, type Entity } from '@tiny-aster/core';
import type {
  AsteroidSize,
  AsteroidsComponentRegistry,
} from '../types/components';
import type { AsteroidsConfig } from '../types/config';
import { getLevelConfig } from '../types/config';
import type { AsteroidsEvents } from '../types/events';
import { reflectVelocity } from '../scenarioMath';
import {
  asteroidParams,
  spawnAsteroid,
  spawnBurstVfx,
  spawnEnemy,
  spawnShard,
  spawnVfx,
  triggerScreenShake,
  type AsteroidsWorld,
} from '../EntityFactory';

/**
 * Resolves all CollisionEvents populated by core CollisionSystem2D plus
 * volatile nebula ignition checks. Supports recursive BFS chain explosions
 * for mines/reactors, elastic reflections off crystals/reflectors, divisor
 * enemy splits, Leviathan organ damage, and shielded fortress cores.
 *
 * Invariants & engine notes:
 * - Requires `CollisionEvents` on querying entities (`player` and `bullet`).
 * - Maintains a per-tick `destroyed` Set and defers removals via `world.getCommandBuffer()`
 *   so simultaneous impacts or chain blasts never double-score or double-remove an entity.
 * - The BFS chain-explosion queue is a promotion candidate for `@tiny-aster/gameplay-kit`.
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
        if (count > gameState.maxCombo) gameState.maxCombo = count;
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

    const damagePlayer = (playerEntity: Entity, px: number, py: number) => {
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

      gameState.lives = Math.max(0, gameState.lives - 1);
      gameState.hitsTaken += 1;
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

    const destroyAsteroid = (astEntity: Entity, astX: number, astY: number) => {
      if (destroyed.has(astEntity)) return;
      const asteroid = world.getComponent(astEntity, 'AsteroidsAsteroid');
      if (!asteroid) return;
      destroyed.add(astEntity);
      cmd.removeEntity(astEntity);

      const gained = awardScore(asteroid.pointsValue);
      gameState.asteroidsDestroyed += 1;

      const nextSize: AsteroidSize | null =
        asteroid.size === 'large' ? 'medium' : asteroid.size === 'medium' ? 'small' : null;

      if (nextSize) {
        const childCfg = asteroidParams(config, nextSize);
        for (let k = 0; k < 2; k++) {
          const angle = world.gameplayRandom.range(0, Math.PI * 2);
          const spd = childCfg.baseSpeed * levelCfg.speedScale * world.gameplayRandom.range(0.85, 1.3);
          spawnAsteroid(world, config, {
            x: astX + Math.cos(angle) * 8,
            y: astY + Math.sin(angle) * 8,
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
        spawnShard(world, config, astX, astY);
      }

      const hue =
        asteroid.variant === 'crystal'
          ? 'cyan'
          : asteroid.size === 'large'
            ? 'amber'
            : 'white';
      spawnBurstVfx(world, astX, astY, hue, asteroid.size === 'large' ? 14 : 9, asteroid.radius * 1.45);
      triggerScreenShake(world, asteroid.size === 'large' ? 5.5 : 3, 0.16);
      bus?.emitDeferred('asteroids:asteroid_destroyed', {
        entity: astEntity,
        x: astX,
        y: astY,
        size: asteroid.size,
        points: gained,
      });
      bus?.emitDeferred('PlaySFX', {
        name: asteroid.size === 'small' ? 'pop' : 'explosion',
        volume: asteroid.size === 'large' ? 0.72 : 0.55,
        pitchRange: 0.12,
      });
    };

    const destroyEnemy = (enemyEntity: Entity, ex: number, ey: number) => {
      if (destroyed.has(enemyEntity)) return;
      const enemy = world.getComponent(enemyEntity, 'AsteroidsEnemy');
      if (!enemy || enemy.kind === 'leviathan_body') return;
      destroyed.add(enemyEntity);
      cmd.removeEntity(enemyEntity);

      const gained = awardScore(enemy.pointsValue);
      gameState.enemiesDestroyed += 1;

      if (enemy.kind === 'divisor' && enemy.splitTier === 0) {
        for (let k = 0; k < 2; k++) {
          const ang = world.gameplayRandom.range(0, Math.PI * 2);
          spawnEnemy(world, config, {
            kind: 'divisor',
            x: ex + Math.cos(ang) * 14,
            y: ey + Math.sin(ang) * 14,
            vx: Math.cos(ang) * 98,
            vy: Math.sin(ang) * 98,
            splitTier: 1,
            orbitDir: k === 0 ? 1 : -1,
            deferred: true,
          });
        }
      }

      if (world.gameplayRandom.next() < 0.48 || enemy.kind === 'leviathan_part') {
        spawnShard(world, config, ex, ey);
      }

      const hue =
        enemy.kind === 'divisor'
          ? 'emerald'
          : enemy.kind === 'cloaked'
            ? 'violet'
            : enemy.kind === 'leviathan_part'
              ? 'amber'
              : 'crimson';
      spawnBurstVfx(world, ex, ey, hue, enemy.kind === 'leviathan_part' ? 22 : 14, enemy.radius * 2.4);
      triggerScreenShake(world, enemy.kind === 'leviathan_part' ? 8.5 : 5, 0.24);
      bus?.emitDeferred('asteroids:enemy_destroyed', {
        entity: enemyEntity,
        kind: enemy.kind,
        x: ex,
        y: ey,
        points: gained,
      });
      bus?.emitDeferred('PlaySFX', { name: 'explosion', volume: 0.72 });
    };

    const triggerChainExplosion = (originX: number, originY: number, initialRadius: number) => {
      const queue: Array<{ x: number; y: number; radius: number }> = [
        { x: originX, y: originY, radius: initialRadius },
      ];
      let chainCount = 0;

      while (queue.length > 0) {
        const blast = queue.shift()!;
        chainCount++;
        const rSq = blast.radius * blast.radius;

        spawnVfx(world, 'ring', blast.x, blast.y, 0, 0, 0.45, 10, blast.radius, 'amber');
        spawnVfx(world, 'flare', blast.x, blast.y, 0, 0, 0.28, blast.radius * 0.45, 4, 'white');
        spawnBurstVfx(world, blast.x, blast.y, 'amber', 14, blast.radius * 0.85);

        // Damage nearby asteroids
        const asts = world.query('AsteroidsAsteroid', 'Transform');
        for (let i = 0; i < asts.length; i++) {
          const ae = asts[i];
          if (destroyed.has(ae)) continue;
          const at = world.getComponent(ae, 'Transform');
          if (!at) continue;
          const dx = at.x - blast.x;
          const dy = at.y - blast.y;
          if (dx * dx + dy * dy <= rSq) {
            destroyAsteroid(ae, at.x, at.y);
          }
        }

        // Damage nearby enemies
        const enemies = world.query('AsteroidsEnemy', 'Transform');
        for (let i = 0; i < enemies.length; i++) {
          const ee = enemies[i];
          if (destroyed.has(ee)) continue;
          const eComp = world.getMutableComponent(ee, 'AsteroidsEnemy');
          const et = world.getComponent(ee, 'Transform');
          if (!eComp || !et || eComp.kind === 'leviathan_body') continue;
          const dx = et.x - blast.x;
          const dy = et.y - blast.y;
          if (dx * dx + dy * dy <= rSq) {
            eComp.hp -= 2;
            if (eComp.hp <= 0) destroyEnemy(ee, et.x, et.y);
          }
        }

        // Chain into nearby interactables (mines, reactors, turrets, generators, unshielded cores)
        const interactables = world.query('AsteroidsInteractable', 'Transform');
        for (let i = 0; i < interactables.length; i++) {
          const ie = interactables[i];
          if (destroyed.has(ie)) continue;
          const item = world.getMutableComponent(ie, 'AsteroidsInteractable');
          const it = world.getComponent(ie, 'Transform');
          if (!item || !it) continue;
          const dx = it.x - blast.x;
          const dy = it.y - blast.y;
          if (dx * dx + dy * dy <= rSq) {
            if (item.kind === 'core' && item.shielded) continue;
            destroyed.add(ie);
            cmd.removeEntity(ie);
            const gained = awardScore(item.pointsValue);
            bus?.emitDeferred('asteroids:interactable_destroyed', {
              entity: ie,
              kind: item.kind,
              x: it.x,
              y: it.y,
              points: gained,
            });
            if ((item.kind === 'mine' || item.kind === 'reactor') && item.blastRadius > 0) {
              queue.push({ x: it.x, y: it.y, radius: item.blastRadius });
            }
          }
        }

        // Damage destructible structures inside blast
        const structs = world.query('AsteroidsStructure', 'Transform');
        for (let i = 0; i < structs.length; i++) {
          const se = structs[i];
          if (destroyed.has(se)) continue;
          const st = world.getMutableComponent(se, 'AsteroidsStructure');
          const stT = world.getComponent(se, 'Transform');
          if (!st || !stT || !st.destructible) continue;
          const dx = stT.x - blast.x;
          const dy = stT.y - blast.y;
          if (dx * dx + dy * dy <= rSq) {
            st.hp -= 2;
            if (st.hp <= 0) {
              destroyed.add(se);
              cmd.removeEntity(se);
              spawnShard(world, config, stT.x, stT.y);
              spawnBurstVfx(world, stT.x, stT.y, 'cyan', 12, st.radius * 1.6);
            }
          }
        }

        // Check player inside blast
        const players = world.query('AsteroidsPlayer', 'Transform');
        if (players.length > 0) {
          const pe = players[0];
          const pt = world.getComponent(pe, 'Transform');
          if (pt) {
            const dx = pt.x - blast.x;
            const dy = pt.y - blast.y;
            if (dx * dx + dy * dy <= Math.pow(blast.radius * 0.72, 2)) {
              damagePlayer(pe, pt.x, pt.y);
            }
          }
        }
      }

      triggerScreenShake(world, Math.min(12, 6 + chainCount * 1.5), 0.36);
      bus?.emitDeferred('asteroids:chain_explosion', {
        x: originX,
        y: originY,
        radius: initialRadius,
        count: chainCount,
      });
      bus?.emitDeferred('PlaySFX', { name: 'explosion', volume: 0.9 });
    };

    // Volatile nebula ignition check (bullets entering volatile nebula clouds)
    const fields = world.query('AsteroidsField', 'Transform');
    const bullets = world.query('AsteroidsBullet', 'Transform');
    for (let f = 0; f < fields.length; f++) {
      const fe = fields[f];
      const field = world.getMutableComponent(fe, 'AsteroidsField');
      const ft = world.getComponent(fe, 'Transform');
      if (!field || !ft || field.kind !== 'nebula' || field.nebulaKind !== 'volatile' || field.ignited) {
        continue;
      }
      for (let b = 0; b < bullets.length; b++) {
        const be = bullets[b];
        if (destroyed.has(be)) continue;
        const bc = world.getComponent(be, 'AsteroidsBullet');
        const bt = world.getComponent(be, 'Transform');
        if (!bc || !bt || bc.owner !== 'player') continue;
        const dx = bt.x - ft.x;
        const dy = bt.y - ft.y;
        if (dx * dx + dy * dy <= Math.pow(field.radius * 0.78, 2)) {
          field.ignited = true;
          destroyed.add(be);
          cmd.removeEntity(be);
          triggerChainExplosion(ft.x, ft.y, field.radius * 1.2);
          break;
        }
      }
    }

    const eventEntities = world.query('CollisionEvents', 'Transform');
    for (let i = 0; i < eventEntities.length; i++) {
      const entity = eventEntities[i];
      if (destroyed.has(entity)) continue;

      const ce = world.getComponent(entity, 'CollisionEvents');
      if (!ce || ce.collisions.length === 0) continue;

      const player = world.getComponent(entity, 'AsteroidsPlayer');
      const bullet = world.getMutableComponent(entity, 'AsteroidsBullet');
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
          if (enemyBullet && enemyBullet.owner !== 'player') {
            destroyed.add(other);
            cmd.removeEntity(other);
            damagePlayer(entity, tA.x, tA.y);
            continue;
          }

          const interactable = world.getComponent(other, 'AsteroidsInteractable');
          if (interactable) {
            const it = world.getComponent(other, 'Transform') ?? tA;
            if (interactable.kind === 'mine') {
              destroyed.add(other);
              cmd.removeEntity(other);
              triggerChainExplosion(it.x, it.y, interactable.blastRadius);
            } else {
              // Bounce player smoothly off solid turret/reactor/generator/core
              const mutT = world.getMutableComponent(entity, 'Transform');
              const mutV = world.getMutableComponent(entity, 'Velocity');
              const dx = tA.x - it.x;
              const dy = tA.y - it.y;
              const dist = Math.max(1, Math.hypot(dx, dy));
              const nx = dx / dist;
              const ny = dy / dist;
              if (mutT) {
                mutT.x = it.x + nx * (interactable.radius + config.player.radius + 2);
                mutT.y = it.y + ny * (interactable.radius + config.player.radius + 2);
                mutT.dirty = true;
              }
              if (mutV) {
                const bounced = reflectVelocity(mutV.vx, mutV.vy, nx, ny);
                mutV.vx = bounced.x * 0.72;
                mutV.vy = bounced.y * 0.72;
              }
            }
            continue;
          }

          const struct = world.getComponent(other, 'AsteroidsStructure');
          if (struct) {
            const st = world.getComponent(other, 'Transform') ?? tA;
            const mutT = world.getMutableComponent(entity, 'Transform');
            const mutV = world.getMutableComponent(entity, 'Velocity');
            const dx = tA.x - st.x;
            const dy = tA.y - st.y;
            const dist = Math.max(1, Math.hypot(dx, dy));
            const nx = dx / dist;
            const ny = dy / dist;
            if (mutT) {
              mutT.x = st.x + nx * (struct.radius + config.player.radius + 2);
              mutT.y = st.y + ny * (struct.radius + config.player.radius + 2);
              mutT.dirty = true;
            }
            if (mutV) {
              const bounced = reflectVelocity(mutV.vx, mutV.vy, nx, ny);
              mutV.vx = bounced.x * 0.78;
              mutV.vy = bounced.y * 0.78;
            }
            continue;
          }

          const asteroid = world.getComponent(other, 'AsteroidsAsteroid');
          const saucer = world.getComponent(other, 'AsteroidsSaucer');
          const enemy = world.getComponent(other, 'AsteroidsEnemy');
          if (asteroid || saucer || (enemy && enemy.kind !== 'leviathan_body')) {
            if (enemy && enemy.kind === 'kamikaze') {
              const et = world.getComponent(other, 'Transform') ?? tA;
              destroyEnemy(other, et.x, et.y);
            }
            damagePlayer(entity, tA.x, tA.y);
          }
          continue;
        }

        // Player bullet collisions
        if (bullet && bullet.owner === 'player') {
          const asteroid = world.getComponent(other, 'AsteroidsAsteroid');
          if (asteroid) {
            destroyed.add(entity);
            cmd.removeEntity(entity);
            const otherT = world.getComponent(other, 'Transform') ?? tA;
            destroyAsteroid(other, otherT.x, otherT.y);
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
            continue;
          }

          const enemy = world.getMutableComponent(other, 'AsteroidsEnemy');
          if (enemy && enemy.kind !== 'leviathan_body') {
            destroyed.add(entity);
            cmd.removeEntity(entity);
            const otherT = world.getComponent(other, 'Transform') ?? tA;
            enemy.hp -= bullet.damage;
            if (enemy.kind === 'cloaked') {
              enemy.revealedTimer = 1.6;
              enemy.cloakAlpha = 1;
            }
            if (enemy.hp <= 0) {
              destroyEnemy(other, otherT.x, otherT.y);
            } else {
              spawnBurstVfx(world, otherT.x, otherT.y, 'white', 6, 20);
              bus?.emitDeferred('PlaySFX', { name: 'pop', volume: 0.48 });
            }
            continue;
          }

          const interactable = world.getMutableComponent(other, 'AsteroidsInteractable');
          if (interactable) {
            const otherT = world.getComponent(other, 'Transform') ?? tA;
            if (interactable.kind === 'core' && interactable.shielded) {
              // Reflect bullet off shielded core
              const mutV = world.getMutableComponent(entity, 'Velocity');
              const mutT = world.getMutableComponent(entity, 'Transform');
              if (mutV && bullet.bouncesLeft > 0) {
                const dx = tA.x - otherT.x;
                const dy = tA.y - otherT.y;
                const dist = Math.max(1, Math.hypot(dx, dy));
                const rVel = reflectVelocity(mutV.vx, mutV.vy, dx / dist, dy / dist);
                mutV.vx = rVel.x;
                mutV.vy = rVel.y;
                if (mutT) {
                  mutT.x = otherT.x + (dx / dist) * (interactable.radius + 6);
                  mutT.y = otherT.y + (dy / dist) * (interactable.radius + 6);
                  mutT.rotation = Math.atan2(rVel.y, rVel.x);
                  mutT.dirty = true;
                }
                bullet.bouncesLeft -= 1;
                spawnVfx(world, 'ring', tA.x, tA.y, 0, 0, 0.22, 4, 22, 'cyan');
                bus?.emitDeferred('asteroids:reflect', { x: tA.x, y: tA.y });
              } else {
                destroyed.add(entity);
                cmd.removeEntity(entity);
              }
              continue;
            }

            destroyed.add(entity);
            cmd.removeEntity(entity);
            interactable.hp -= bullet.damage;
            if (interactable.hp <= 0) {
              destroyed.add(other);
              cmd.removeEntity(other);
              const gained = awardScore(interactable.pointsValue);
              bus?.emitDeferred('asteroids:interactable_destroyed', {
                entity: other,
                kind: interactable.kind,
                x: otherT.x,
                y: otherT.y,
                points: gained,
              });
              if ((interactable.kind === 'mine' || interactable.kind === 'reactor') && interactable.blastRadius > 0) {
                triggerChainExplosion(otherT.x, otherT.y, interactable.blastRadius);
              } else {
                spawnShard(world, config, otherT.x, otherT.y);
                spawnBurstVfx(
                  world,
                  otherT.x,
                  otherT.y,
                  interactable.kind === 'core' ? 'amber' : 'cyan',
                  interactable.kind === 'core' ? 24 : 14,
                  interactable.radius * 2.2,
                );
                triggerScreenShake(world, interactable.kind === 'core' ? 10 : 5.5, 0.28);
                bus?.emitDeferred('PlaySFX', { name: 'explosion', volume: 0.78 });
              }
            } else {
              spawnBurstVfx(world, otherT.x, otherT.y, 'amber', 6, 20);
              bus?.emitDeferred('PlaySFX', { name: 'pop', volume: 0.5 });
            }
            continue;
          }

          const struct = world.getMutableComponent(other, 'AsteroidsStructure');
          if (struct) {
            const otherT = world.getComponent(other, 'Transform') ?? tA;
            const dx = tA.x - otherT.x;
            const dy = tA.y - otherT.y;
            const dist = Math.max(1, Math.hypot(dx, dy));
            const nx = dx / dist;
            const ny = dy / dist;

            if ((struct.kind === 'reflector' || struct.kind === 'crystal_pillar') && bullet.bouncesLeft > 0) {
              const mutV = world.getMutableComponent(entity, 'Velocity');
              const mutT = world.getMutableComponent(entity, 'Transform');
              if (mutV) {
                const rVel = reflectVelocity(mutV.vx, mutV.vy, nx, ny);
                mutV.vx = rVel.x;
                mutV.vy = rVel.y;
                if (mutT) {
                  mutT.x = otherT.x + nx * (struct.radius + 6);
                  mutT.y = otherT.y + ny * (struct.radius + 6);
                  mutT.rotation = Math.atan2(rVel.y, rVel.x);
                  mutT.dirty = true;
                }
                bullet.bouncesLeft -= 1;
                spawnVfx(world, 'spark', tA.x, tA.y, nx * 40, ny * 40, 0.22, 6, 1, 'cyan');
                bus?.emitDeferred('asteroids:reflect', { x: tA.x, y: tA.y });
              }
            } else {
              destroyed.add(entity);
              cmd.removeEntity(entity);
            }

            if (struct.destructible) {
              struct.hp -= bullet.damage;
              if (struct.hp <= 0) {
                destroyed.add(other);
                cmd.removeEntity(other);
                awardScore(struct.kind === 'wreck' ? 220 : 180);
                spawnShard(world, config, otherT.x, otherT.y);
                spawnBurstVfx(
                  world,
                  otherT.x,
                  otherT.y,
                  struct.kind === 'crystal_pillar' ? 'cyan' : 'amber',
                  14,
                  struct.radius * 1.7,
                );
                triggerScreenShake(world, 5.2, 0.2);
                bus?.emitDeferred('PlaySFX', { name: 'explosion', volume: 0.65 });
              }
            }
          }
          continue;
        }

        // Enemy / turret / saucer bullet vs structures
        if (bullet && bullet.owner !== 'player') {
          const struct = world.getComponent(other, 'AsteroidsStructure');
          if (struct) {
            const otherT = world.getComponent(other, 'Transform') ?? tA;
            if ((struct.kind === 'reflector' || struct.kind === 'crystal_pillar') && bullet.bouncesLeft > 0) {
              const mutV = world.getMutableComponent(entity, 'Velocity');
              const mutT = world.getMutableComponent(entity, 'Transform');
              const dx = tA.x - otherT.x;
              const dy = tA.y - otherT.y;
              const dist = Math.max(1, Math.hypot(dx, dy));
              if (mutV) {
                const rVel = reflectVelocity(mutV.vx, mutV.vy, dx / dist, dy / dist);
                mutV.vx = rVel.x;
                mutV.vy = rVel.y;
                if (mutT) {
                  mutT.x = otherT.x + (dx / dist) * (struct.radius + 6);
                  mutT.y = otherT.y + (dy / dist) * (struct.radius + 6);
                  mutT.rotation = Math.atan2(rVel.y, rVel.x);
                  mutT.dirty = true;
                }
                bullet.bouncesLeft -= 1;
                bus?.emitDeferred('asteroids:reflect', { x: tA.x, y: tA.y });
              }
            } else {
              destroyed.add(entity);
              cmd.removeEntity(entity);
            }
          }
        }
      }
    }
  }
}
