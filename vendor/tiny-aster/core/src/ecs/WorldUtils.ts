import { World } from "./World";
import { Entity } from "./Entity";
import { Component, ComponentRegistry, ComponentType } from "./Component";
import type { EventRegistry } from "../events/EventBus";
import { asCoreWorld } from "../utils/guards";

/**
 * Authoritative logical world dimensions resolved from `GameConfig`.
 * @public
 */
export interface WorldSize {
  width: number;
  height: number;
}

const DEFAULT_WORLD_WIDTH = 800;
const DEFAULT_WORLD_HEIGHT = 600;

function resolvePositiveWorldDimension(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Resolves authoritative world dimensions from `GameConfig.worldWidth` and
 * `GameConfig.worldHeight`, falling back to `800×600` when missing or invalid.
 * Never reads DOM/viewport `ScreenConfig`.
 *
 * @param world - The ECS World instance.
 * @returns The authoritative world `{ width, height }`.
 * @public
 */
export function getWorldSize<
  TComponents extends ComponentRegistry = ComponentRegistry,
  TEvents extends EventRegistry = EventRegistry
>(world: World<TComponents, TEvents>): WorldSize {
  const gameConfig = world.getResource<{ worldWidth?: number; worldHeight?: number }>("GameConfig");
  return {
    width: resolvePositiveWorldDimension(gameConfig?.worldWidth, DEFAULT_WORLD_WIDTH),
    height: resolvePositiveWorldDimension(gameConfig?.worldHeight, DEFAULT_WORLD_HEIGHT),
  };
}

interface WorldLike {
  hasEntity?: (entity: Entity) => boolean;
  isAlive?: (entity: Entity) => boolean;
}

/**
 * Utility functions for ECS World entity activity and lifecycle tracking.
 * @public
 */
export class WorldUtils {
  /**
   * Resolves authoritative world dimensions from `GameConfig`.
   * @see {@link getWorldSize}
   */
  static getWorldSize = getWorldSize;
  /**
   * Checks if an entity is active in the world by verifying `world.hasEntity` or `Transform` component presence.
   * The passed World must register a Transform component.
   *
   * @param world - The ECS World instance.
   * @param entity - The target entity ID.
   * @returns `true` if the entity exists and is active in the world.
   */
  static isEntityActive<TComponents extends ComponentRegistry & { Transform: Component } = ComponentRegistry & { Transform: Component }>(
    world: World<TComponents>,
    entity: Entity
  ): boolean {
    const w = world as WorldLike;
    if (typeof w.hasEntity === "function") {
      return w.hasEntity(entity);
    }
    return world.hasComponent(entity, "Transform" as Extract<keyof TComponents, string>);
  }

  /**
   * Checks if an entity is alive (not marked for reclamation) and active in the world.
   * The passed World must register a Transform component.
   *
   * @param world - The ECS World instance.
   * @param entity - The target entity ID.
   * @returns `true` if the entity is alive and active.
   */
  static isAliveAndTracked<TComponents extends ComponentRegistry & { Transform: Component } = ComponentRegistry & { Transform: Component }>(
    world: World<TComponents>,
    entity: Entity
  ): boolean {
    const w = world as WorldLike;
    if (typeof w.isAlive === "function" && !w.isAlive(entity)) {
      return false;
    }
    return WorldUtils.isEntityActive(world, entity);
  }

  /**
   * Safely checks if an entity is alive, active, and has a Transform component, then reclaims or removes it.
   * The passed World must register a Transform component.
   *
   * @param world - The ECS World instance.
   * @param entity - The target entity ID to remove or reclaim.
   * @public
   */
  static removeOrReclaim<TComponents extends ComponentRegistry & { Transform: Component } = ComponentRegistry & { Transform: Component }>(
    world: World<TComponents>,
    entity: Entity
  ): void {
    if (!WorldUtils.isAliveAndTracked(world, entity) || !world.hasComponent(entity, "Transform" as Extract<keyof TComponents, string>)) {
      return;
    }
    const reclaimable = world.getComponent(entity, "Reclaimable" as Extract<keyof TComponents, string>) as {
      onReclaim?: (ctx: { world: World<TComponents>; entity: Entity }) => void;
      poolId?: string;
    } | undefined;

    if (reclaimable) {
      if (typeof reclaimable.onReclaim === "function") {
        reclaimable.onReclaim({ world, entity });
      } else if (reclaimable.poolId) {
        const pool = world.getResource<{ release?: (ctx: { world: World<TComponents>; entity: Entity }) => void }>(reclaimable.poolId);
        if (pool && typeof pool.release === "function") {
          pool.release({ world, entity });
        }
      }
    }
    world.getCommandBuffer().removeEntity(entity);
  }

  /**
   * Checks if two entities contain a matching pair of component types regardless of order.
   *
   * @param world - The ECS World instance.
   * @param entityA - First entity ID.
   * @param entityB - Second entity ID.
   * @param type1 - First component type.
   * @param type2 - Second component type.
   * @returns An object with keys `type1` and `type2` mapping to matching entities, or `undefined`.
   * @public
   */
  static matchPair<
    TComponents extends ComponentRegistry,
    T1 extends ComponentType<TComponents>,
    T2 extends ComponentType<TComponents>
  >(
    world: World<TComponents>,
    entityA: Entity,
    entityB: Entity,
    type1: T1,
    type2: T2
  ): Record<T1 | T2, Entity> | undefined {
    if (world.hasComponent(entityA, type1) && world.hasComponent(entityB, type2)) {
      return { [type1]: entityA, [type2]: entityB } as Record<T1 | T2, Entity>;
    }
    if (world.hasComponent(entityB, type1) && world.hasComponent(entityA, type2)) {
      return { [type1]: entityB, [type2]: entityA } as Record<T1 | T2, Entity>;
    }
    return undefined;
  }
}
