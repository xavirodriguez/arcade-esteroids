import { System } from '@tiny-aster/core';
import type { AsteroidsComponentRegistry } from '../types/components';
import type { AsteroidsConfig } from '../types/config';
import type { AsteroidsEvents } from '../types/events';
import { spawnBullet, type AsteroidsWorld } from '../EntityFactory';

/**
 * Updates interactable objects: auto-turrets (track & fire with telegraph),
 * shield generators (keep orbital fortress cores shielded while alive),
 * and proximity mines (arm when the player draws near).
 *
 * Promotion candidate for `@tiny-aster/gameplay-kit`: generic `ShieldLink` and
 * `TelegraphedTurret` patterns usable across Shmup, Tower Defense, and Boss arenas.
 */
export class AsteroidsInteractableSystem extends System<AsteroidsComponentRegistry, AsteroidsEvents> {
  public update(world: AsteroidsWorld, deltaTime: number): void {
    if (world.getResource('IsPaused') === true) return;
    const config = world.getResource<AsteroidsConfig>('AsteroidsConfig');
    if (!config) return;

    const states = world.query('AsteroidsGameState');
    if (states.length === 0) return;
    const gameState = world.getComponent(states[0], 'AsteroidsGameState');
    if (!gameState || gameState.phase !== 'playing') return;

    const players = world.query('AsteroidsPlayer', 'Transform');
    const pt = players.length > 0 ? world.getComponent(players[0], 'Transform') : undefined;
    const ps = players.length > 0 ? world.getComponent(players[0], 'AsteroidsPlayer') : undefined;
    const playerAlive = Boolean(pt && ps && ps.respawnTimer <= 0);

    const entities = world.query('AsteroidsInteractable', 'Transform');
    let activeGenerators = 0;
    for (let i = 0; i < entities.length; i++) {
      const comp = world.getComponent(entities[i], 'AsteroidsInteractable');
      if (comp?.kind === 'generator') activeGenerators++;
    }

    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      const item = world.getMutableComponent(entity, 'AsteroidsInteractable');
      const t = world.getComponent(entity, 'Transform');
      if (!item || !t) continue;

      if (item.kind === 'core') {
        item.shielded = activeGenerators > 0;
        continue;
      }

      if (item.kind === 'mine') {
        if (playerAlive && pt) {
          const dist = Math.hypot(pt.x - t.x, pt.y - t.y);
          item.armed = dist < 115;
        } else {
          item.armed = false;
        }
        continue;
      }

      if (item.kind === 'turret' && playerAlive && pt && item.fireInterval > 0) {
        const aim = Math.atan2(pt.y - t.y, pt.x - t.x);
        item.aimAngle = aim;
        item.fireCooldown -= deltaTime;

        if (item.fireCooldown <= 0.45 && item.fireCooldown > 0) {
          item.telegraph = 1 - item.fireCooldown / 0.45;
        } else {
          item.telegraph = 0;
        }

        if (item.fireCooldown <= 0) {
          item.fireCooldown = item.fireInterval;
          item.telegraph = 0;
          spawnBullet(
            world,
            config,
            'turret',
            t.x + Math.cos(aim) * (item.radius + 6),
            t.y + Math.sin(aim) * (item.radius + 6),
            aim,
            0,
            0,
            285,
          );
          world.getEventBus()?.emitDeferred('PlaySFX', { name: 'enemy_laser', volume: 0.4 });
        }
      }
    }
  }
}
