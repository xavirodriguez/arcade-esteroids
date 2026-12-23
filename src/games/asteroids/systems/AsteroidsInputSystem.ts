import { System, type TouchInputState } from '@tiny-aster/core';
import type { AsteroidsComponentRegistry } from '../types/components';
import type { AsteroidsEvents } from '../types/events';
import type { AsteroidsWorld } from '../EntityFactory';

/**
 * Reads host-supplied TouchInputState (keyboard + touch) into the player's
 * serializable AsteroidsInput component with deterministic edge detection.
 */
export class AsteroidsInputSystem extends System<AsteroidsComponentRegistry, AsteroidsEvents> {
  public update(world: AsteroidsWorld, _deltaTime: number): void {
    if (world.getResource('IsPaused') === true) return;
    const touch = world.getResource<TouchInputState>('TouchInputState');
    const players = world.query('AsteroidsPlayer', 'AsteroidsInput');

    for (let i = 0; i < players.length; i++) {
      const entity = players[i];
      const input = world.getMutableComponent(entity, 'AsteroidsInput');
      if (!input) continue;

      if (!touch) {
        input.rotateAxis = 0;
        input.thrust = false;
        input.brake = false;
        input.fireHeld = false;
        input.firePressed = false;
        input.shieldHeld = false;
        input.hyperspacePressed = false;
        input.prevFireHeld = false;
        input.prevHyperspaceHeld = false;
        continue;
      }

      const moveLeft = touch.getButton('left') ? -1 : 0;
      const moveRight = touch.getButton('right') ? 1 : 0;
      const axis = Math.abs(touch.moveX) > 0.05 ? touch.moveX : moveLeft + moveRight;
      const fireHeld = touch.getButton('fire');
      const hyperspaceHeld = touch.getButton('hyperspace');

      input.rotateAxis = Math.max(-1, Math.min(1, axis));
      input.thrust = touch.getButton('thrust') || touch.moveY < -0.25;
      input.brake = touch.getButton('brake') || touch.moveY > 0.25;
      input.shieldHeld = touch.getButton('shield');
      input.firePressed = fireHeld && !input.prevFireHeld;
      input.fireHeld = fireHeld;
      input.hyperspacePressed = hyperspaceHeld && !input.prevHyperspaceHeld;
      input.prevFireHeld = fireHeld;
      input.prevHyperspaceHeld = hyperspaceHeld;
    }
  }
}
