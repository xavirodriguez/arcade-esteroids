import { World } from "../ecs/World";
import { Component } from "../ecs/Component";
import { Entity, ReleaseContext } from "../ecs/CoreComponents";
import { ComponentSetPool } from "./ComponentSetPool";

/**
 * Configuration for a PrefabPool.
 *
 * @public
 */
export interface PrefabConfig<T extends Record<string, Component>, I> {
  /** Component set instantiation factory callback. */
  factory: () => T;
  /** Component set reset handler callback run prior to pool recycling. */
  reset: (data: T) => void;
  /** Initialization callback configuring components when acquired for an entity. */
  initializer: (components: T, params: I, world: World, entity: Entity) => void;
  /** Pre-allocated initial capacity size of the component set pool. */
  initialSize?: number;
  /**
   * Optional cap on idle instances retained by the underlying ObjectPool.
   * When set, excess releases are discarded instead of growing the idle pool.
   */
  maxSize?: number;
}

/**
 * A PrefabPool provides a declarative way to manage pools of complex entities.
 * It combines an ComponentSetPool with a specific initialization logic.
 *
 * @public
 */
export class PrefabPool<T extends Record<string, Component>, I> {
  private pool: ComponentSetPool<T>;
  private initializer: (components: T, params: I, world: World, entity: Entity) => void;

  constructor(config: PrefabConfig<T, I>) {
    this.pool = new ComponentSetPool<T>(
      config.factory,
      config.reset,
      config.initialSize || 0,
      config.maxSize
    );
    this.initializer = config.initializer;
  }

  /**
   * Acquires a new entity from the pool and initializes it with the provided parameters.
   */
  public acquire(world: World, params: I): Entity {
    // We use getMutableComponent internally during initialization to ensure
    // state versioning is triggered even for new entities, while allowing
    // the initializer to work with raw-like access.
    const commands = typeof world.getCommandBuffer === "function" ? world.getCommandBuffer() : undefined;
    const commandMark = typeof commands?.pendingCount === "number" ? commands.pendingCount : undefined;
    const { entity, components } = this.pool.acquire(world);

    // The components are already in the world (or command buffer).
    // If initialization throws, roll back the queued commands / created entity
    // and return the component set to the pool so no orphans leak.
    try {
      this.initializer(components, params, world, entity);
    } catch (err) {
      if (world.isUpdating) {
        if (commandMark !== undefined && typeof commands?.truncate === "function") {
          commands.truncate(commandMark);
        }
        this.pool.rollbackAcquire(entity, components);
      } else {
        if (typeof world.isAlive === "function" && world.isAlive(entity)) {
          world.removeEntity(entity);
        }
        this.pool.rollbackAcquire(entity, components);
      }
      throw err;
    }

    // Force a state sync for all components added
    if (world.isAlive(entity)) {
      for (const key in components) {
          world.mutateComponent(entity, components[key].type, () => {});
      }
    }

    return entity;
  }

  /**
   * Releases an entity back to the pool.
   */
  public release(context: ReleaseContext): void {
    this.pool.release(context);
  }

  /**
   * Returns true when the underlying pool already released `entity` in the current timeline.
   */
  public hasReleased(entity: Entity): boolean {
    return this.pool.hasReleased(entity);
  }

  /**
   * Forwards the world-restore lifecycle hook to the underlying component set pool.
   */
  public onWorldRestore(): void {
    this.pool.onWorldRestore();
  }

  /**
   * Clears all pooled instances.
   */
  public clear(): void {
    this.pool.clear();
  }

  /**
   * Current size of the underlying pool.
   */
  public get size(): number {
    return this.pool.size;
  }

  /**
   * Configured idle capacity limit, or undefined when unbounded.
   */
  public get capacity(): number | undefined {
    return this.pool.capacity;
  }
}
