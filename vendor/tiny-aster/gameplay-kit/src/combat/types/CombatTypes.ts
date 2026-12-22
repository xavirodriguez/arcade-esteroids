import { Entity } from "@tiny-aster/core";

/**
 * Payload for the 'combat:hit' deferred event.
 * @public
 */
export interface CombatHitEvent {
  targetEntity: Entity;
  sourceEntity?: Entity;
  amount: number;
  remainingHealth: number;
  category?: string;
  /**
   * Attacker velocity sampled at damage-resolution time, before any consumption
   * policy reclaims or resets the attacker. Optional so hand-emitted events stay
   * backward compatible; consumers should fall back to reading `Velocity`.
   */
  sourceVelocity?: { vx: number; vy: number };
}

/**
 * Payload for the 'combat:death' deferred event.
 * @public
 */
export interface CombatDeathEvent {
  entity: Entity;
  sourceEntity?: Entity;
  category?: string;
}
