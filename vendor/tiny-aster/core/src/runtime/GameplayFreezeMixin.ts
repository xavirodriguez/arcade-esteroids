import { World } from "../ecs/World";
import { ComponentRegistry } from "../ecs/Component";
import { EventRegistry } from "../events/EventBus";

/**
 * Ownership source of a `GameplayFreeze` resource.
 * - `"general"`: external/cutscene freeze requested through `enterGameplayFreeze`.
 * - `"juice"`: catalog-driven hit-stop requested through `requestHitStop`.
 * @public
 */
export type GameplayFreezeOwner = "general" | "juice";

/**
 * Common mixin/helper for gameplay freeze management on an ECS World instance.
 * @public
 */
export function enterGameplayFreeze<TComponents extends ComponentRegistry = ComponentRegistry, TEvents extends EventRegistry = EventRegistry>(world: World<TComponents, TEvents>, duration?: number, owner: GameplayFreezeOwner = "general"): void {
  const existing = world.getResource<{ remaining?: number; source?: GameplayFreezeOwner }>("GameplayFreeze");

  // A general freeze must never silently override an active Juice-owned freeze.
  // Juice freezes are arbitrated by requestHitStop with priority/cooldown policy.
  if (owner === "general" && existing && existing.source === "juice" && typeof existing.remaining === "number" && existing.remaining > 0) {
    return;
  }

  world.setResource("GameplayFreeze", {
    remaining: duration !== undefined ? duration : undefined,
    source: owner
  });
}

/**
 * Exits soft pause / gameplay freeze state, deleting the `GameplayFreeze` world resource.
 * @public
 */
export function exitGameplayFreeze<TComponents extends ComponentRegistry = ComponentRegistry, TEvents extends EventRegistry = EventRegistry>(world: World<TComponents, TEvents>): void {
  world.deleteResource("GameplayFreeze");
}

/**
 * Returns whether gameplay simulation is currently frozen on the world.
 * @public
 */
export function isGameplayFrozen<TComponents extends ComponentRegistry = ComponentRegistry, TEvents extends EventRegistry = EventRegistry>(world: World<TComponents, TEvents>): boolean {
  return world.getResource("GameplayFreeze") !== undefined;
}

/**
 * Returns remaining gameplay freeze duration in seconds, or `undefined` if not frozen or infinite.
 * @public
 */
export function getGameplayFreezeRemaining<TComponents extends ComponentRegistry = ComponentRegistry, TEvents extends EventRegistry = EventRegistry>(world: World<TComponents, TEvents>): number | undefined {
  const freeze = world.getResource<{ remaining?: number }>("GameplayFreeze");
  return freeze ? freeze.remaining : undefined;
}
