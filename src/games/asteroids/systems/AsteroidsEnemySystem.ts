import { System } from '@tiny-aster/core';
import type { AsteroidsComponentRegistry } from '../types/components';
import type { AsteroidsConfig } from '../types/config';
import type { AsteroidsEvents } from '../types/events';
import { computeLeadAngle } from '../scenarioMath';
import { spawnBullet, type AsteroidsWorld } from '../EntityFactory';

/**
 * Drives all tactical enemy behaviors: kamikaze, sniper (telegraphed laser aim),
 * interceptor (velocity-leading prediction), divisor, cloaked hunter, mirror drone,
 * and the multi-part Leviathan boss.
 *
 * Engine note (see `/ENGINE_FEEDBACK.md` §2):
 * Core `EnemyBehaviorRegistry` targets side-scrolling platformers (`GroundDetector`/`Patrol`).
 * These 360° inertial archetypes are candidates for a top-down AI registry in `@tiny-aster/core`.
 */
export class AsteroidsEnemySystem extends System<AsteroidsComponentRegistry, AsteroidsEvents> {
  public update(world: AsteroidsWorld, deltaTime: number): void {
    if (world.getResource('IsPaused') === true) return;
    const config = world.getResource<AsteroidsConfig>('AsteroidsConfig');
    if (!config) return;

    const states = world.query('AsteroidsGameState');
    if (states.length === 0) return;
    const gameState = world.getComponent(states[0], 'AsteroidsGameState');
    if (!gameState || gameState.phase !== 'playing') return;

    const players = world.query('AsteroidsPlayer', 'Transform', 'Velocity', 'AsteroidsInput');
    const pt = players.length > 0 ? world.getComponent(players[0], 'Transform') : undefined;
    const pv = players.length > 0 ? world.getComponent(players[0], 'Velocity') : undefined;
    const ps = players.length > 0 ? world.getComponent(players[0], 'AsteroidsPlayer') : undefined;
    const pi = players.length > 0 ? world.getComponent(players[0], 'AsteroidsInput') : undefined;
    const playerAlive = Boolean(pt && ps && ps.respawnTimer <= 0);

    const enemyEntities = world.query('AsteroidsEnemy', 'Transform', 'Velocity');
    const leviathanOffsets = [
      { dx: -56, dy: -8 },
      { dx: -22, dy: 28 },
      { dx: 22, dy: 28 },
      { dx: 56, dy: -8 },
    ];

    for (let i = 0; i < enemyEntities.length; i++) {
      const entity = enemyEntities[i];
      const enemy = world.getMutableComponent(entity, 'AsteroidsEnemy');
      const t = world.getMutableComponent(entity, 'Transform');
      const v = world.getMutableComponent(entity, 'Velocity');
      const ts = world.getComponent(entity, 'AsteroidsTimeScale');
      if (!enemy || !t || !v) continue;

      const dt = deltaTime * (ts?.scale ?? 1);
      enemy.phase += dt;
      if (enemy.revealedTimer > 0) enemy.revealedTimer = Math.max(0, enemy.revealedTimer - dt);

      if (enemy.kind === 'leviathan_body') {
        if (t.x < 120) v.vx = Math.abs(v.vx || 64);
        if (t.x > config.arena.width - 120) v.vx = -Math.abs(v.vx || 64);
        t.y = 128 + Math.sin(enemy.phase * 1.1) * 22;
        t.dirty = true;
        continue;
      }

      if (enemy.kind === 'leviathan_part') {
        const hostT = enemy.hostEntity !== undefined ? world.getComponent(enemy.hostEntity, 'Transform') : undefined;
        if (hostT) {
          const off = leviathanOffsets[enemy.partIndex % leviathanOffsets.length];
          t.x = hostT.x + off.dx;
          t.y = hostT.y + off.dy + Math.sin(enemy.phase * 2.1 + enemy.partIndex) * 4;
          t.dirty = true;
          v.vx = 0;
          v.vy = 0;
        }
        if (playerAlive && pt) {
          enemy.fireCooldown -= dt;
          if (enemy.fireCooldown <= 0.5 && enemy.fireCooldown > 0) {
            enemy.telegraph = 1 - enemy.fireCooldown / 0.5;
            enemy.aimAngle = Math.atan2(pt.y - t.y, pt.x - t.x);
          } else {
            enemy.telegraph = 0;
          }
          if (enemy.fireCooldown <= 0) {
            enemy.fireCooldown = 2.6 + (enemy.partIndex % 2) * 0.65;
            const aim = Math.atan2(pt.y - t.y, pt.x - t.x);
            spawnBullet(world, config, 'enemy', t.x, t.y + 10, aim, 0, 0, 245);
            world.getEventBus()?.emitDeferred('PlaySFX', { name: 'enemy_laser', volume: 0.4 });
          }
        }
        continue;
      }

      if (!playerAlive || !pt || !pv) continue;

      const dx = pt.x - t.x;
      const dy = pt.y - t.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const toPlayer = Math.atan2(dy, dx);

      switch (enemy.kind) {
        case 'kamikaze': {
          const accel = 185;
          v.vx += (dx / dist) * accel * dt;
          v.vy += (dy / dist) * accel * dt;
          const spd = Math.hypot(v.vx, v.vy);
          const maxSpd = 195;
          if (spd > maxSpd) {
            v.vx = (v.vx / spd) * maxSpd;
            v.vy = (v.vy / spd) * maxSpd;
          }
          t.rotation = Math.atan2(v.vy, v.vx);
          t.dirty = true;
          break;
        }

        case 'sniper': {
          const desired = 250;
          const push = dist < desired - 40 ? -85 : dist > desired + 45 ? 85 : 0;
          const tx = -dy / dist;
          const ty = dx / dist;
          v.vx = (dx / dist) * push + tx * 48 * enemy.orbitDir;
          v.vy = (dy / dist) * push + ty * 48 * enemy.orbitDir;
          enemy.aimAngle = toPlayer;
          t.rotation = toPlayer;
          t.dirty = true;

          enemy.fireCooldown -= dt;
          if (enemy.fireCooldown <= 0.72 && enemy.fireCooldown > 0) {
            enemy.telegraph = 1 - enemy.fireCooldown / 0.72;
          } else {
            enemy.telegraph = 0;
          }
          if (enemy.fireCooldown <= 0) {
            enemy.fireCooldown = 3.2;
            enemy.telegraph = 0;
            spawnBullet(world, config, 'enemy', t.x + Math.cos(toPlayer) * 18, t.y + Math.sin(toPlayer) * 18, toPlayer, 0, 0, 380);
            world.getEventBus()?.emitDeferred('PlaySFX', { name: 'enemy_laser', volume: 0.48 });
          }
          break;
        }

        case 'interceptor': {
          const lead = computeLeadAngle(t.x, t.y, pt.x, pt.y, pv.vx, pv.vy, 300);
          const strafeX = -dy / dist;
          const strafeY = dx / dist;
          const desiredVx = Math.cos(lead) * 95 + strafeX * 68 * enemy.orbitDir;
          const desiredVy = Math.sin(lead) * 95 + strafeY * 68 * enemy.orbitDir;
          v.vx += (desiredVx - v.vx) * Math.min(1, 2.5 * dt);
          v.vy += (desiredVy - v.vy) * Math.min(1, 2.5 * dt);
          t.rotation = lead;
          enemy.aimAngle = lead;
          t.dirty = true;

          enemy.fireCooldown -= dt;
          if (enemy.fireCooldown <= 0) {
            enemy.fireCooldown = 2.0;
            spawnBullet(world, config, 'enemy', t.x + Math.cos(lead) * 16, t.y + Math.sin(lead) * 16, lead, 0, 0, 300);
            world.getEventBus()?.emitDeferred('PlaySFX', { name: 'enemy_laser', volume: 0.42 });
          }
          break;
        }

        case 'divisor': {
          const spd = enemy.splitTier > 0 ? 118 : 76;
          const weave = Math.sin(enemy.phase * 2.4) * 0.55;
          const ang = toPlayer + weave;
          v.vx += (Math.cos(ang) * spd - v.vx) * Math.min(1, 1.8 * dt);
          v.vy += (Math.sin(ang) * spd - v.vy) * Math.min(1, 1.8 * dt);
          break;
        }

        case 'cloaked': {
          const strafeX = -dy / dist;
          const strafeY = dx / dist;
          v.vx = (dx / dist) * 58 + strafeX * 62 * enemy.orbitDir;
          v.vy = (dy / dist) * 58 + strafeY * 62 * enemy.orbitDir;
          t.rotation = toPlayer;
          enemy.aimAngle = toPlayer;
          t.dirty = true;

          const nearReveal = dist < 135;
          if (nearReveal) enemy.revealedTimer = Math.max(enemy.revealedTimer, 0.45);
          const targetAlpha = enemy.revealedTimer > 0 ? 0.95 : 0.14;
          enemy.cloakAlpha += (targetAlpha - enemy.cloakAlpha) * Math.min(1, 5.5 * dt);

          enemy.fireCooldown -= dt;
          if (enemy.fireCooldown <= 0.4 && enemy.fireCooldown > 0) {
            enemy.revealedTimer = Math.max(enemy.revealedTimer, 0.65);
            enemy.telegraph = 1 - enemy.fireCooldown / 0.4;
          } else {
            enemy.telegraph = 0;
          }
          if (enemy.fireCooldown <= 0) {
            enemy.fireCooldown = 2.8;
            enemy.revealedTimer = 1.1;
            spawnBullet(world, config, 'enemy', t.x + Math.cos(toPlayer) * 16, t.y + Math.sin(toPlayer) * 16, toPlayer, 0, 0, 290);
            world.getEventBus()?.emitDeferred('PlaySFX', { name: 'enemy_laser', volume: 0.45 });
          }
          break;
        }

        case 'mirror': {
          // Mirrors player velocity inverted across arena center
          v.vx = -pv.vx * 0.72;
          v.vy = -pv.vy * 0.72;
          t.rotation = pt.rotation + Math.PI;
          t.dirty = true;
          enemy.fireCooldown -= dt;
          if (pi?.firePressed && enemy.fireCooldown <= 0) {
            enemy.fireCooldown = 0.85;
            spawnBullet(world, config, 'enemy', t.x + Math.cos(t.rotation) * 16, t.y + Math.sin(t.rotation) * 16, t.rotation, 0, 0, 285);
            world.getEventBus()?.emitDeferred('PlaySFX', { name: 'enemy_laser', volume: 0.35 });
          }
          break;
        }
      }
    }
  }
}
