import { World, BlueprintRegistryMap } from "../ecs/World";
import { EventRegistry } from "../events/EventBus";
import type { ComponentRegistry } from "../ecs/Component";
import type { CoreComponentRegistry } from "../ecs/CoreComponents";

/**
 * Abstract base class for all game scenes.
 * A scene represents a specific logical state (e.g., Menu, Gameplay, Game Over).
 * It manages its own ECS World context and provides lifecycle hooks.
 *
 * @responsibility Orchestrate the initialization and cleanup of entities and systems for a specific game state.
 * @responsibility Provide an isolated {@link World} context to prevent state leakage between scenes.
 *
 * @remarks
 * Scenes allow segmenting game logic into independent modules.
 * Each scene typically has its own set of systems and entities,
 * simplifying memory management and reducing architectural coupling.
 *
 * ### Lifecycle Hooks:
 * 1. **`init`**: Asynchronous setup (e.g., loading assets). Called before `onEnter`.
 * 2. **`onEnter`**: Triggered when the scene becomes active. Used for initial entity spawning.
 * 3. **`onUpdate`**: Executed every fixed tick. Defaults to updating the scene's ECS World.
 * 4. **`onRender`**: Executed every frame for visual effects and interpolation.
 * 5. **`onExit`**: Triggered before transitioning to a new scene. Used for cleanup.
 *
 * @public
 */
export abstract class Scene<
  TComponents extends ComponentRegistry = CoreComponentRegistry,
  TEvents extends EventRegistry = EventRegistry
> {
  /**
   * The ECS world associated with this scene.
   *
   * @remarks
   * Each scene is designed to possess a unique World instance unless
   * explicitly shared.
   */
  protected world: World<TComponents, TEvents, BlueprintRegistryMap<TComponents>>;

  constructor(world: World<TComponents, TEvents, BlueprintRegistryMap<TComponents>>) {
    this.world = world;
  }

  /** Identifier name for the scene, used for debugging and transitions. */
  public name: string = "Unnamed Scene";

  /**
   * Executed when the scene becomes the active scene in the {@link SceneManager}.
   *
   * @param _world - Reference to the scene's ECS world.
   *
   * @remarks
   * Recommended to initialize scene-specific entities and register systems here.
   *
   * @conceptualRisk [ASYNC_INIT] If logic is asynchronous, ensure systems are
   * fully registered before the first update tick to avoid null references.
   */
  public onEnter(_world: World<TComponents, TEvents, BlueprintRegistryMap<TComponents>>): void | Promise<void> {}

  /**
   * Executed when the scene is no longer the active scene.
   *
   * @param _world - Reference to the scene's ECS world.
   *
   * @remarks
   * Recommended to release heavy resources, cancel timers, or unregister global listeners here.
   */
  public onExit(_world: World<TComponents, TEvents, BlueprintRegistryMap<TComponents>>): void | Promise<void> {}

  /**
   * Executed when the engine is paused while this scene is active.
   */
  public onPause(): void {}

  /**
   * Executed when the engine is resumed.
   */
  public onResume(): void {}

  /**
   * Hook for scene-specific asynchronous initialization (loading assets, etc).
   */
  public async init(_world: World<TComponents, TEvents, BlueprintRegistryMap<TComponents>>): Promise<void> {}

  /**
   * Hook for restarting the scene state.
   */
  public async restart(): Promise<void> {}

  /**
   * Internal hook called during the restart transition to clear shared/stale resources.
   */
  public onRestartCleanup(): void {}

  /**
   * Executed during the simulation update tick (Fixed Step).
   *
   * @param dt - [ms] Elapsed time since last tick (fixedDeltaTime).
   * @param world - The {@link World} associated with the scene.
   *
   * @remarks
   * By default, delegates the update to `world.update(dt)`. Scenes may override
   * this to add orchestration logic before or after system execution.
   */
  public onUpdate(dt: number, world: World<TComponents, TEvents, BlueprintRegistryMap<TComponents>>): void {
    world.update(dt);
  }

  /**
   * Executed during the rendering pass.
   * @param _alpha - [0, 1] Interpolation factor for smooth visuals.
   */
  public onRender(_alpha: number): void {}

  /**
   * Returns the ECS World of this scene.
   */
  public getWorld(): World<TComponents, TEvents, BlueprintRegistryMap<TComponents>> {
    return this.world;
  }

}
