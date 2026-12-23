import { System } from '@tiny-aster/core';
import type { AsteroidsComponentRegistry, AsteroidsFieldComponent } from '../types/components';
import type { AsteroidsConfig } from '../types/config';
import { getLevelConfig } from '../types/config';
import type { AsteroidsEvents } from '../types/events';
import {
  computeCurrentForce,
  computeDtScaleAt,
  computeGravityForce,
  computeMagnetForce,
  isPointShelteredFromSolar,
} from '../scenarioMath';
import {
  spawnBurstVfx,
  spawnVfx,
  triggerScreenShake,
  type AsteroidsWorld,
} from '../EntityFactory';

/**
 * Applies combinatorial environmental physics (gravity wells, Saturn ring currents,
 * polarity-inverting magnets, nebula drag, time distortion zones), linked portals,
 * solar storm sweeps with shelter checks, and fractured-space obstacle shifts.
 *
 * Engine design notes (see `/ARCADEGAMES_ROADMAP.md`):
 * - Local `dtScale` zones apply displacement compensation (`t += v * (scale - 1) * deltaTime`)
 *   instead of mutating the global `deltaTime`, keeping `PhysicsIntegrateSystem` deterministic.
 * - Gravity/magnet/current fields and linked portals are direct candidates to promote into
 *   `@tiny-aster/gameplay-kit` as reusable `ForceFieldSystem` and `PortalSystem`.
 */
export class AsteroidsEnvironmentSystem extends System<AsteroidsComponentRegistry, AsteroidsEvents> {
  public update(world: AsteroidsWorld, deltaTime: number): void {
    if (world.getResource('IsPaused') === true) return;
    const config = world.getResource<AsteroidsConfig>('AsteroidsConfig');
    if (!config) return;

    const states = world.query('AsteroidsGameState');
    if (states.length === 0) return;
    const stateEntity = states[0];
    const gameState = world.getMutableComponent(stateEntity, 'AsteroidsGameState');
    if (!gameState || gameState.phase !== 'playing') return;

    const levelCfg = getLevelConfig(config, gameState.level);
    const bus = world.getEventBus();

    // Update field timers (magnet polarity inversion, pulse phase)
    const fieldEntities = world.query('AsteroidsField', 'Transform');
    const fields: Array<{ x: number; y: number; field: AsteroidsFieldComponent }> = [];
    for (let i = 0; i < fieldEntities.length; i++) {
      const fe = fieldEntities[i];
      const field = world.getMutableComponent(fe, 'AsteroidsField');
      const ft = world.getComponent(fe, 'Transform');
      if (!field || !ft) continue;

      field.pulsePhase += deltaTime;
      if (field.kind === 'magnet' && field.invertInterval > 0) {
        field.invertTimer -= deltaTime;
        if (field.invertTimer <= 0) {
          field.polarity = field.polarity === 1 ? -1 : 1;
          field.invertTimer = field.invertInterval;
          spawnVfx(
            world,
            'ring',
            ft.x,
            ft.y,
            0,
            0,
            0.42,
            18,
            field.radius * 0.55,
            field.polarity === 1 ? 'cyan' : 'amber',
          );
        }
      }
      fields.push({ x: ft.x, y: ft.y, field });
    }

    // Collect portals
    const portalEntities = world.query('AsteroidsPortal', 'Transform');
    const portals = [];
    for (let i = 0; i < portalEntities.length; i++) {
      const pe = portalEntities[i];
      const p = world.getComponent(pe, 'AsteroidsPortal');
      const pt = world.getComponent(pe, 'Transform');
      if (p && pt) portals.push({ x: pt.x, y: pt.y, portal: p });
    }

    // Collect solid structures for solar storm shelter
    const structEntities = world.query('AsteroidsStructure', 'Transform');
    const structures = [];
    for (let i = 0; i < structEntities.length; i++) {
      const se = structEntities[i];
      const comp = world.getComponent(se, 'AsteroidsStructure');
      const st = world.getComponent(se, 'Transform');
      if (comp && st) structures.push({ x: st.x, y: st.y, comp });
    }

    // Apply fields, local time scale, and portal warping to all affected actors
    const movers = world.query('Transform', 'Velocity', 'AsteroidsTimeScale');
    for (let i = 0; i < movers.length; i++) {
      const entity = movers[i];
      const t = world.getMutableComponent(entity, 'Transform');
      const v = world.getMutableComponent(entity, 'Velocity');
      const ts = world.getMutableComponent(entity, 'AsteroidsTimeScale');
      if (!t || !v || !ts) continue;

      const player = world.getMutableComponent(entity, 'AsteroidsPlayer');
      const asteroid = world.getMutableComponent(entity, 'AsteroidsAsteroid');
      const bullet = world.getMutableComponent(entity, 'AsteroidsBullet');
      const enemy = world.getMutableComponent(entity, 'AsteroidsEnemy');

      if (player && player.respawnTimer > 0) continue;
      if (enemy && (enemy.kind === 'leviathan_body' || enemy.kind === 'leviathan_part')) continue;

      // Update portal cooldowns
      if (player && player.portalCooldown > 0) player.portalCooldown = Math.max(0, player.portalCooldown - deltaTime);
      if (asteroid && asteroid.portalCooldown > 0) asteroid.portalCooldown = Math.max(0, asteroid.portalCooldown - deltaTime);
      if (bullet && bullet.portalCooldown > 0) bullet.portalCooldown = Math.max(0, bullet.portalCooldown - deltaTime);
      if (enemy && enemy.portalCooldown > 0) enemy.portalCooldown = Math.max(0, enemy.portalCooldown - deltaTime);

      // Local time distortion multiplier
      const scale = computeDtScaleAt(t.x, t.y, fields);
      ts.scale = scale;

      const massScale = bullet ? 0.55 : asteroid ? (asteroid.size === 'large' ? 0.45 : 0.72) : 1;

      for (let f = 0; f < fields.length; f++) {
        const { x: fx, y: fy, field } = fields[f];
        const dx = fx - t.x;
        const dy = fy - t.y;
        const dist = Math.hypot(dx, dy);
        if (dist > field.radius) continue;

        if (field.kind === 'gravity') {
          const force = computeGravityForce(dx, dy, field.radius, field.strength);
          v.vx += force.x * massScale * deltaTime;
          v.vy += force.y * massScale * deltaTime;
        } else if (field.kind === 'magnet') {
          if (!bullet) {
            const magWeight = asteroid?.variant === 'iron' ? 1.45 : player ? 1.0 : 0.65;
            const force = computeMagnetForce(dx, dy, field.radius, field.strength, field.polarity);
            v.vx += force.x * magWeight * deltaTime;
            v.vy += force.y * magWeight * deltaTime;
          }
        } else if (field.kind === 'current') {
          const force = computeCurrentForce(dist, field.radius, field.dirX, field.dirY, field.strength);
          v.vx += force.x * (bullet ? 0.35 : 0.85) * deltaTime;
          v.vy += force.y * (bullet ? 0.35 : 0.85) * deltaTime;
        } else if (field.kind === 'nebula' && field.nebulaKind === 'drag' && !bullet) {
          const drag = Math.max(0.2, 1 - field.strength * deltaTime);
          v.vx *= drag;
          v.vy *= drag;
        }
      }

      // Apply local time zone displacement adjustment without mutating global deltaTime
      if (Math.abs(scale - 1) > 0.01) {
        t.x += v.vx * (scale - 1) * deltaTime;
        t.y += v.vy * (scale - 1) * deltaTime;
        t.dirty = true;
      }

      // Portal teleportation with anti-loop cooldown
      const canWarp = player
        ? player.portalCooldown <= 0
        : asteroid
          ? asteroid.portalCooldown <= 0
          : bullet
            ? bullet.portalCooldown <= 0
            : enemy
              ? enemy.portalCooldown <= 0
              : false;

      if (canWarp && portals.length > 0) {
        for (let pIdx = 0; pIdx < portals.length; pIdx++) {
          const node = portals[pIdx];
          const dx = t.x - node.x;
          const dy = t.y - node.y;
          if (dx * dx + dy * dy <= node.portal.radius * node.portal.radius) {
            const fromX = t.x;
            const fromY = t.y;
            t.x = node.portal.targetX;
            t.y = node.portal.targetY;
            t.dirty = true;
            if (player) player.portalCooldown = 0.65;
            if (asteroid) asteroid.portalCooldown = 0.9;
            if (bullet) bullet.portalCooldown = 0.45;
            if (enemy) enemy.portalCooldown = 0.85;

            spawnVfx(world, 'warp', fromX, fromY, 0, 0, 0.28, 8, node.portal.radius * 1.15, 'emerald');
            spawnVfx(world, 'warp', t.x, t.y, 0, 0, 0.28, node.portal.radius * 1.15, 8, 'cyan');
            bus?.emitDeferred('asteroids:portal_warp', {
              pairId: node.portal.pairId,
              fromX,
              fromY,
              toX: t.x,
              toY: t.y,
            });
            break;
          }
        }
      }
    }

    // Solar storm cycle (Scenario 18)
    const solarInterval = levelCfg.rules.solarStormInterval;
    if (solarInterval && solarInterval > 0) {
      gameState.solarTimer -= deltaTime;
      if (gameState.solarPhase === 'calm' && gameState.solarTimer <= 0) {
        gameState.solarPhase = 'warn';
        gameState.solarTimer = 1.65;
        gameState.solarX = world.gameplayRandom.range(120, config.arena.width - 120);
        gameState.solarDir = world.gameplayRandom.nextBoolean(0.5) ? 1 : -1;
      } else if (gameState.solarPhase === 'warn' && gameState.solarTimer <= 0) {
        gameState.solarPhase = 'flare';
        gameState.solarTimer = 2.0;
        triggerScreenShake(world, 4, 0.45);
        bus?.emitDeferred('PlaySFX', { name: 'explosion', volume: 0.55 });
      } else if (gameState.solarPhase === 'flare') {
        gameState.solarX += gameState.solarDir * 92 * deltaTime;
        if (gameState.solarX < 60 || gameState.solarX > config.arena.width - 60) {
          gameState.solarDir = gameState.solarDir === 1 ? -1 : 1;
        }
        // Check if player is caught unsheltered in the flare beam
        const players = world.query('AsteroidsPlayer', 'Transform');
        if (players.length > 0) {
          const pe = players[0];
          const pl = world.getMutableComponent(pe, 'AsteroidsPlayer');
          const pt = world.getComponent(pe, 'Transform');
          if (pl && pt && pl.respawnTimer <= 0 && pl.invulnerableTimer <= 0) {
            const safe = isPointShelteredFromSolar(pt.x, pt.y, gameState.solarX, 92, structures);
            if (!safe) {
              if (pl.shieldActive && pl.shieldEnergy > 8) {
                pl.shieldEnergy = Math.max(0, pl.shieldEnergy - 45 * deltaTime);
              } else {
                gameState.lives = Math.max(0, gameState.lives - 1);
                gameState.hitsTaken += 1;
                pl.invulnerableTimer = config.player.invulnerableDuration;
                spawnBurstVfx(world, pt.x, pt.y, 'amber', 16, 48);
                triggerScreenShake(world, 7, 0.25);
                bus?.emitDeferred('asteroids:player_hit', {
                  livesRemaining: gameState.lives,
                  x: pt.x,
                  y: pt.y,
                });
                if (gameState.lives <= 0) {
                  gameState.phase = 'gameover';
                  pl.respawnTimer = 999;
                }
              }
            }
          }
        }
        if (gameState.solarTimer <= 0) {
          gameState.solarPhase = 'calm';
          gameState.solarTimer = solarInterval;
        }
      }
    }

    // Fractured space obstacle shift (Scenario 20)
    const fractureInterval = levelCfg.rules.fractureInterval;
    if (fractureInterval && fractureInterval > 0) {
      gameState.fractureTimer -= deltaTime;
      if (gameState.fractureTimer <= 0) {
        gameState.fractureTimer = fractureInterval;
        gameState.fractureStep += 1;
        const players = world.query('AsteroidsPlayer', 'Transform');
        const px = players.length > 0 ? (world.getComponent(players[0], 'Transform')?.x ?? 400) : 400;
        const py = players.length > 0 ? (world.getComponent(players[0], 'Transform')?.y ?? 270) : 270;

        for (let i = 0; i < structEntities.length; i++) {
          const st = world.getMutableComponent(structEntities[i], 'Transform');
          if (!st) continue;
          const oldX = st.x;
          const oldY = st.y;
          let nx = oldX;
          let ny = oldY;
          for (let attempt = 0; attempt < 8; attempt++) {
            nx = world.gameplayRandom.range(110, config.arena.width - 110);
            ny = world.gameplayRandom.range(95, config.arena.height - 95);
            if (Math.hypot(nx - px, ny - py) > 120) break;
          }
          spawnVfx(world, 'warp', oldX, oldY, 0, 0, 0.4, 34, 6, 'violet');
          st.x = nx;
          st.y = ny;
          st.dirty = true;
          spawnVfx(world, 'warp', nx, ny, 0, 0, 0.4, 6, 36, 'violet');
        }
        triggerScreenShake(world, 3.5, 0.18);
      }
    }
  }
}
