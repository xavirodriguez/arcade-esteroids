import {
  System,
  computeShipPhysics,
  getForwardVector,
} from '@tiny-aster/core';
import type { AsteroidsComponentRegistry } from '../types/components';
import type { AsteroidsConfig } from '../types/config';
import type { AsteroidsEvents } from '../types/events';
import {
  spawnBullet,
  spawnVfx,
  type AsteroidsWorld,
} from '../EntityFactory';

/**
 * Updates player ship controls, thrust/rotation via core computeShipPhysics,
 * shield energy, hyperspace jump, and primary weapon firing.
 */
export class AsteroidsShipSystem extends System<AsteroidsComponentRegistry, AsteroidsEvents> {
  public update(world: AsteroidsWorld, deltaTime: number): void {
    if (world.getResource('IsPaused') === true) return;
    const config = world.getResource<AsteroidsConfig>('AsteroidsConfig');
    if (!config) return;

    const states = world.query('AsteroidsGameState');
    const gameState = states.length > 0 ? world.getComponent(states[0], 'AsteroidsGameState') : undefined;
    if (!gameState || gameState.phase === 'gameover' || gameState.phase === 'victory') return;

    const players = world.query('AsteroidsPlayer', 'AsteroidsInput', 'Transform', 'Velocity');
    const playerBullets = world.query('AsteroidsBullet');
    let activePlayerBullets = 0;
    for (let i = 0; i < playerBullets.length; i++) {
      const b = world.getComponent(playerBullets[i], 'AsteroidsBullet');
      if (b && b.owner === 'player') activePlayerBullets++;
    }

    const shipPhysicsCfg = {
      SHIP_THRUST: config.player.thrust,
      SHIP_ROTATION_SPEED: config.player.rotationSpeed,
      SHIP_FRICTION: config.player.friction,
    };

    for (let i = 0; i < players.length; i++) {
      const entity = players[i];
      const player = world.getMutableComponent(entity, 'AsteroidsPlayer');
      const input = world.getComponent(entity, 'AsteroidsInput');
      const transform = world.getMutableComponent(entity, 'Transform');
      const velocity = world.getMutableComponent(entity, 'Velocity');
      if (!player || !input || !transform || !velocity) continue;

      if (player.fireCooldown > 0) player.fireCooldown = Math.max(0, player.fireCooldown - deltaTime);
      if (player.hyperspaceCooldown > 0) player.hyperspaceCooldown = Math.max(0, player.hyperspaceCooldown - deltaTime);
      if (player.invulnerableTimer > 0) player.invulnerableTimer = Math.max(0, player.invulnerableTimer - deltaTime);

      const render = world.getMutableComponent(entity, 'Render');
      if (render) {
        render.visible = player.respawnTimer <= 0;
      }

      if (player.respawnTimer > 0) {
        player.respawnTimer = Math.max(0, player.respawnTimer - deltaTime);
        player.thrusting = false;
        player.shieldActive = false;
        if (player.respawnTimer === 0) {
          transform.x = config.arena.width / 2;
          transform.y = config.arena.height / 2;
          transform.rotation = -Math.PI / 2;
          transform.dirty = true;
          velocity.vx = 0;
          velocity.vy = 0;
          player.invulnerableTimer = config.player.invulnerableDuration;
          player.shieldEnergy = config.player.shieldMax;
          const col = world.getMutableComponent(entity, 'Collider');
          if (col) col.enabled = true;
          spawnVfx(world, 'warp', transform.x, transform.y, 0, 0, 0.35, 36, 6, 'cyan');
        }
        continue;
      }

      // Shield management
      const wantsShield = input.shieldHeld && player.shieldEnergy > 2;
      player.shieldActive = wantsShield;
      if (wantsShield) {
        player.shieldEnergy = Math.max(0, player.shieldEnergy - config.player.shieldDrainPerSec * deltaTime);
      } else {
        player.shieldEnergy = Math.min(
          player.shieldMax,
          player.shieldEnergy + config.player.shieldRegenPerSec * deltaTime,
        );
      }

      // Core ship rotation + thrust + friction
      const next = computeShipPhysics(
        transform,
        velocity,
        {
          actions: [],
          axes: { horizontal: input.rotateAxis },
          thrust: input.thrust,
        },
        shipPhysicsCfg,
        deltaTime,
      );

      let vx = next.vx;
      let vy = next.vy;

      // Retro-brake
      if (input.brake) {
        const brakeFactor = Math.max(0, 1 - config.player.brakeDrag * deltaTime);
        vx *= brakeFactor;
        vy *= brakeFactor;
      }

      // Clamp max velocity
      const speedSq = vx * vx + vy * vy;
      const maxSpd = config.player.maxSpeed;
      if (speedSq > maxSpd * maxSpd) {
        const scale = maxSpd / Math.sqrt(speedSq);
        vx *= scale;
        vy *= scale;
      }

      transform.rotation = next.rotation;
      transform.dirty = true;
      velocity.vx = vx;
      velocity.vy = vy;
      player.thrusting = input.thrust;
      player.braking = input.brake;

      // Hyperspace warp jump
      if (input.hyperspacePressed && player.hyperspaceCooldown <= 0) {
        const fromX = transform.x;
        const fromY = transform.y;
        const margin = 56;
        const toX = world.gameplayRandom.range(margin, config.arena.width - margin);
        const toY = world.gameplayRandom.range(margin, config.arena.height - margin);
        spawnVfx(world, 'warp', fromX, fromY, 0, 0, 0.34, 18, 42, 'cyan');
        transform.x = toX;
        transform.y = toY;
        transform.dirty = true;
        velocity.vx *= 0.25;
        velocity.vy *= 0.25;
        player.hyperspaceCooldown = config.player.hyperspaceCooldown;
        player.invulnerableTimer = Math.max(player.invulnerableTimer, 0.55);
        spawnVfx(world, 'warp', toX, toY, 0, 0, 0.34, 42, 14, 'cyan');
        const bus = world.getEventBus();
        bus?.emitDeferred('asteroids:hyperspace', { fromX, fromY, toX, toY });
        bus?.emitDeferred('PlaySFX', { name: 'hyperspace', volume: 0.65 });
      }

      // Fire blaster
      if (
        (input.firePressed || input.fireHeld) &&
        player.fireCooldown <= 0 &&
        activePlayerBullets < config.player.maxBullets
      ) {
        const forward = getForwardVector(transform.rotation);
        const noseX = transform.x + forward.x * (config.player.radius + 5);
        const noseY = transform.y + forward.y * (config.player.radius + 5);
        spawnBullet(world, config, 'player', noseX, noseY, transform.rotation, velocity.vx, velocity.vy);
        activePlayerBullets++;
        player.fireCooldown = config.player.fireCooldown;
        world.getEventBus()?.emitDeferred('PlaySFX', { name: 'laser', volume: 0.5, pitchRange: 0.08 });
      }
    }
  }
}
