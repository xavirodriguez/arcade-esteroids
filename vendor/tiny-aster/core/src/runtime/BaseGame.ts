import { World, ComponentRegistry, BlueprintRegistryMap } from "../ecs/World";
import { ComponentType } from "../ecs/Component";
import { Entity } from "../ecs/Entity";
import { EventRegistry, EventBus } from "../events/EventBus";
import { BlueprintRegistry } from "../ecs/BlueprintRegistry";
import { IGame } from "./IGame";
import { GameLoop } from "../loop/GameLoop";
import { Simulation } from "./Simulation";
import { CompactInputFrame } from "../input/InputFrame";
import { WorldSnapshot } from "../snapshots/WorldSnapshot";
import { hashWorldSnapshot } from "../snapshots/SnapshotHash";
import { IInputSystem } from "../input/InputSystem";
import { NullInputSystem } from "../input/NullInputSystem";
import { Schedule } from "../ecs/Schedule";
import { SceneManager } from "../scenes/SceneManager";
import { IAudioPlayer, NullAudioPlayer } from "../audio/IAudioPlayer";
import { resolveAudioOptions } from "../audio/AudioEventMap";
import { IAssetProvider } from "../assets/AssetLoader";
import { ArcadeKernel, ArcadeState } from "./ArcadeKernel";
import { Theme } from "../theme/Theme";
import { MiniGameResult } from "../story/ArcadeIntegrationTypes";
import { createDeferredEntity } from "../ecs/EntityHelpers";
import { computeDebugManager, DebugManager } from "./DebugManager";
import { calculateScreenConfig, bindWindowResizeListener, unbindWindowResizeListener } from "./GamePresentationShell";
import {
  enterGameplayFreeze,
  exitGameplayFreeze,
  isGameplayFrozen,
  getGameplayFreezeRemaining,
  type GameplayFreezeOwner
} from "./GameplayFreezeMixin";
import {
  GameErrorReporter,
  ConsoleGameErrorReporter,
  normalizeError,
  ENGINE_VERSION,
  GameErrorPhase
} from "../diagnostics";

export const GameLifecycleState = {
  /** Uninitialized game instance before `init()` execution. */
  UNINITIALIZED: "UNINITIALIZED",
  /** Initialization completed and ready to run. */
  READY: "READY",
  /** Active running state with game loop ticker running. */
  RUNNING: "RUNNING",
  /** Paused state with game loop paused. */
  PAUSED: "PAUSED",
  /** Game loop stopped. */
  STOPPED: "STOPPED",
  /** All systems destroyed and event handlers cleared. */
  DESTROYED: "DESTROYED",
  /** Initialization timed out or threw an unhandled error. */
  ERROR: "ERROR"
} as const;

/**
 * Enumeration of lifecycle execution states for a `BaseGame` instance.
 * @public
 */
export type GameLifecycleState = typeof GameLifecycleState[keyof typeof GameLifecycleState];

/**
 * Configuration options for initializing a `BaseGame` instance.
 *
 * @typeParam TComponents - Component registry type.
 * @typeParam TEvents - Event registry type.
 * @typeParam TInput - Input action dictionary type.
 * @typeParam TBlueprints - Blueprint registry map type.
 *
 * @public
 */
export interface BaseGameConfig<
  TComponents extends ComponentRegistry = ComponentRegistry,
  TEvents extends EventRegistry = EventRegistry,
  TInput extends object = Record<string, unknown>,
  TBlueprints extends BlueprintRegistryMap<TComponents> = BlueprintRegistryMap<TComponents>
> {
  /** Key code to toggle pause state (e.g. `"KeyP"`). */
  pauseKey?: string;
  /** Key code to trigger restart (e.g. `"KeyR"`). */
  restartKey?: string;
  /** Enables multiplayer-specific synchronization logic and manual ticking. */
  isMultiplayer?: boolean;
  /** Global game options map, including optional initial random seed. */
  gameOptions?: Record<string, unknown>;
  /** Runs the game headlessly without loading visual/audio assets. Ideal for server-side environments. */
  headless?: boolean;
  /** Optional custom `Schedule` instance for execution phase ordering. */
  schedule?: Schedule<TComponents, TEvents, TBlueprints>;
  /** Initial gameplay seed (for backward compatibility). */
  seed?: number;
  /**
   * Optional audio player injection implementing `IAudioPlayer`. Defaults to `NullAudioPlayer`.
   *
   * @remarks
   * Ownership: injecting a player transfers its ownership to the game
   * instance once construction completes successfully. `destroy()` is then
   * the sole disposer (`dispose()`, falling back to `releaseAll()`);
   * `restart()` never disposes it, so the same instance stays usable across
   * repeated restarts. If construction throws, ownership never transfers
   * and the creator retains sole responsibility for disposing the player.
   * Do not inject a shared/borrowed player that other owners must keep
   * using after the game is destroyed.
   */
  audio?: IAudioPlayer;
  /** Optional asset provider injection implementing `IAssetProvider`. */
  assetProvider?: IAssetProvider;
  /** Timeout for `init()` execution in milliseconds. Defaults to 10000ms. */
  initTimeout?: number;
  /**
   * Optional custom input system instance implementing `IInputSystem<TInput>`. Defaults to `NullInputSystem`.
   *
   * @remarks
   * Ownership follows the same contract as `audio`: injection transfers
   * ownership to the game instance on successful construction, `destroy()`
   * is the sole disposer, `restart()` never disposes it, and a failed
   * construction leaves disposal responsibility with the creator. Do not
   * inject a shared/borrowed input system that other owners must keep
   * using after the game is destroyed.
   */
  inputSystem?: IInputSystem<TInput>;
  /** Factory callback to construct a custom `SceneManager` instance. */
  sceneManagerFactory?: (world: World<TComponents, TEvents, TBlueprints>, eventBus: EventBus<TEvents>) => SceneManager<TComponents, TEvents>;
  /** Optional `ArcadeKernel` state machine instance. Defaults to a new `ArcadeKernel`. */
  arcadeKernel?: ArcadeKernel;
  /** Disables the automatic loop ticker when true, delegating frame updates to an external driver (such as `GameSession`). */
  manualLoop?: boolean;
  /** Optional theme configuration for decoupling sprite asset keys, color palettes, and lore texts. */
  theme?: Theme;
  /** Optional HTML Canvas Element target for rendering and viewport dimensions. */
  canvas?: HTMLCanvasElement;
  /** Game identifier for telemetry and diagnostics. Defaults to `constructor.name` or "unknown". */
  gameId?: string;
  /** Custom error reporter instance. Defaults to `ConsoleGameErrorReporter`. */
  errorReporter?: GameErrorReporter;
  /** Optional deployment git commit hash for diagnostic context. */
  gitCommit?: string;
  /** Optional deployment ID for diagnostic context. */
  deploymentId?: string;
  /** Optional deployment environment (e.g. "production", "staging", "development"). */
  environment?: string;
}

/**
 * Abstract base class for all game implementations built on the TinyAster ECS engine.
 *
 * @remarks
 * `BaseGame` provides a template-method lifecycle (`init`, `start`, `pause`, `resume`, `restart`, `destroy`),
 * manages central resources (`World`, `EventBus`, `SceneManager`, `ArcadeKernel`, `IAudioPlayer`), and implements
 * snapshot hash calculation and step execution required by `Simulation` and `IGame`.
 *
 * @typeParam TState - The representation of the game state.
 * @typeParam TInput - The representation of the input dictionary.
 * @typeParam TComponents - The registry of components available in this game.
 * @typeParam TEvents - The registry of events that can be emitted.
 * @typeParam TBlueprints - The registry of blueprints that can be spawned.
 *
 * @public
 */
export abstract class BaseGame<
  TState = unknown,
  TInput extends object = Record<string, unknown>,
  TComponents extends ComponentRegistry = ComponentRegistry,
  TEvents extends EventRegistry = EventRegistry,
  TBlueprints extends BlueprintRegistryMap<TComponents> = BlueprintRegistryMap<TComponents>
> implements IGame<TState, TInput, TComponents, TEvents, TBlueprints>, Simulation {
  /** Current simulation tick from the underlying ECS `World`. */
  public get tick(): number {
    return this.world.tick;
  }

  /** High-level game state representation. */
  public get state(): TState {
    return this.getGameState();
  }

  /**
   * Advances the game simulation by exactly one step (1/60th second) with the given input frame.
   *
   * @param input - Compact input frame containing tick number and action bitmasks.
   */
  public step(input: CompactInputFrame): void {
    this.onApplyInputFrame(input);
    this.runDeterministicStep(1 / 60);
  }

  /**
   * Runs a single deterministic simulation step with gameplayRandom unlocking and locking.
   *
   * @param deltaTime - Delta time in seconds.
   * @param targetWorld - Optional world instance override (defaults to `this.world`).
   */
  protected runDeterministicStep(deltaTime: number, targetWorld?: World<TComponents, TEvents, TBlueprints>): void {
    const activeWorld = targetWorld ?? this.world;
    const random = activeWorld.gameplayRandom;
    const wasLocked = random ? random.isLocked() : false;

    if (random) {
      random.unlock();
    }

    try {
      activeWorld.update(deltaTime);
      activeWorld.getEventBus()?.flushDeferred();
    } finally {
      if (random && wasLocked) {
        random.lock();
      }
    }
  }

  /**
   * Internal hook for decoding compact input bitmasks into input system actions.
   *
   * @param input - Compact input frame to process.
   */
  protected onApplyInputFrame(input: CompactInputFrame): void {
    // Fallback/Default implementation. Subclasses can override to decode bitmasks.
  }

  /**
   * Captures a serializable `WorldSnapshot` of the current ECS state.
   *
   * @returns `WorldSnapshot` instance.
   */
  public snapshot(): WorldSnapshot {
    return this.world.snapshot();
  }

  /**
   * Restores the game simulation state from a `WorldSnapshot`.
   *
   * @param snapshot - The snapshot to restore.
   */
  public restore(snapshot: WorldSnapshot): void {
    this.world.restore(snapshot);
  }

  /**
   * Computes a deterministic hexadecimal FNV-1a hash of the current simulation state.
   *
   * @remarks
   * Both AoS and SoA snapshots are hashed through `hashWorldSnapshot`, which always
   * includes the registered-resource keys and values. Hashing the two layouts through
   * separate field lists previously let AoS silently drop `GameplayFreeze` and other
   * registered simulation resources.
   *
   * @returns 8-character hex hash string.
   */
  public hash(): string {
    return hashWorldSnapshot(this.snapshot());
  }

  /** The primary ECS `World` container. */
  public world: World<TComponents, TEvents, TBlueprints>;
  /** Central `EventBus` for typed event dispatching. */
  public eventBus: EventBus<TEvents>;
  /** Blueprint registry for entity creation and prefab spawning. */
  public blueprints: BlueprintRegistry<
    TComponents,
    TEvents,
    [TBlueprints] extends [BlueprintRegistryMap<TComponents, TEvents>] ? TBlueprints : BlueprintRegistryMap<TComponents, TEvents>
  >;
  /**
   * Whether the game runs without browser presentation and asset preloading.
   *
   * @remarks
   * Headless mode is selected from `BaseGameConfig.headless`, or inferred from
   * the absence of a browser `window` when the option is omitted.
   */
  public readonly isHeadless: boolean;
  public readonly gameId: string;
  public readonly sessionId: string;
  public readonly errorReporter: GameErrorReporter;
  protected readonly gitCommit?: string;
  protected readonly deploymentId?: string;
  protected readonly environment?: string;

  /**
   * Fixed-step ticker that drives updates while the game lifecycle is running.
   *
   * @remarks
   * Subclasses can access the loop to coordinate lifecycle behavior. Prefer the
   * public `getGameLoop()` accessor when external consumers need the loop.
   */
  protected loop: GameLoop;
  protected unifiedInput: IInputSystem<TInput>;
  protected _config: BaseGameConfig<TComponents, TEvents, TInput, TBlueprints>;
  private lifecycleState: GameLifecycleState = GameLifecycleState.UNINITIALIZED;
  /** Reentrancy guard: at most one `restart()` may be in flight at a time. */
  private isRestarting = false;
  /**
   * Set once `destroy()` has run its terminal disposal (input/audio).
   * Distinct from the `DESTROYED` lifecycle state, which `restart()` also
   * passes through transiently: a failed restart can leave the instance
   * `DESTROYED` with providers not yet released, and a later `destroy()`
   * must still be able to release them exactly once.
   */
  private destroyFinalized = false;
  /** Seed used to initialize this game's deterministic random streams. */
  private initialSeed: number;
  private isPaused = false;

  /**
   * Returns the diagnostic context for this game instance.
   * Reuses the existing `GameLoopErrorContext` shape.
   */
  private getDiagnosticContext() {
    return {
      gameId: this.gameId,
      sessionId: this.sessionId,
      gitCommit: this.gitCommit,
      deploymentId: this.deploymentId,
      environment: this.environment
    };
  }

  /**
   * Returns whether the game lifecycle is in `DESTROYED` state.
   * Avoids type-narrowing casts across `await` boundaries.
   */
  private isDestroyed(): boolean {
    return this.lifecycleState === GameLifecycleState.DESTROYED;
  }
  /** High-level state machine kernel for flow and session transition management. */
  public readonly kernel: ArcadeKernel;
  private boundStateChangedListener?: () => void;
  private boundGameOverListener?: () => void;
  private boundPlaySfxListener?: () => void;
  private sessionStartTimeMs: number = Date.now();

  /** Scene manager for data-driven scene lifecycle and narrative transitions. */
  public sceneManager: SceneManager<TComponents, TEvents>;
  /** Platform-agnostic audio player instance. */
  public audio: IAudioPlayer;
  /** Target HTML canvas element when running in browser environment. */
  protected canvas?: HTMLCanvasElement;
  private resizeListenerBound?: () => void;
  private _debugEventLog: Array<{ timestamp: number; event: string; payload: unknown }> = [];

  /**
   * Diagnostics and debug manager interface consumed by developer overlays.
   */
  public get debugManager(): DebugManager {
    return computeDebugManager(this.world, this._debugEventLog);
  }

  /**
   * Constructs a `BaseGame` instance.
   *
   * @param config - Game configuration options.
   */
  constructor(config: BaseGameConfig<TComponents, TEvents, TInput, TBlueprints> = {}) {
    this._config = config;
    this.gameId = config.gameId ?? this.constructor.name ?? "unknown";
    this.errorReporter = config.errorReporter ?? new ConsoleGameErrorReporter();
    this.gitCommit = config.gitCommit;
    this.deploymentId = config.deploymentId;
    this.environment = config.environment;
    this.sessionId = `session_${Date.now()}_${Math.floor(Math.random() * 1000000)}`;

    this.world = new World<TComponents, TEvents, TBlueprints>(config.schedule);
    this.world.schedule.setErrorReporter(this.errorReporter, this.getDiagnosticContext());

    this.eventBus = new EventBus<TEvents>();
    this.kernel = config.arcadeKernel ?? new ArcadeKernel(this.eventBus);
    this.blueprints = new BlueprintRegistry<
      TComponents,
      TEvents,
      [TBlueprints] extends [BlueprintRegistryMap<TComponents, TEvents>] ? TBlueprints : BlueprintRegistryMap<TComponents, TEvents>
    >();
    this.loop = new GameLoop({
      step: 1 / 60,
      maxDelta: 0.25,
      manual: config.isMultiplayer || config.manualLoop || false,
      errorReporter: this.errorReporter,
      ...this.getDiagnosticContext()
    });
    this.unifiedInput = config.inputSystem || new NullInputSystem<TInput>();
    this.sceneManager = config.sceneManagerFactory
      ? config.sceneManagerFactory(this.world, this.eventBus)
      : new SceneManager<TComponents, TEvents>(this.world, this.eventBus);
    this.audio = config.audio || new NullAudioPlayer();
    this.isHeadless = config.headless !== undefined ? config.headless : (typeof window === "undefined");

    // Set the initial gameplay random seed from config/options
    const initialSeed = (config.gameOptions?.seed as number) ?? config.seed ?? Math.floor(Math.random() * 0xFFFFFFFF);
    this.initialSeed = initialSeed;
    this.world.gameplayRandom.unlock();
    this.world.gameplayRandom.setSeed(initialSeed);
    this.world.gameplayRandom.lock();

    const originalEmit = this.eventBus.emit.bind(this.eventBus);
    this.eventBus.emit = (event: string, payload?: unknown) => {
      this._debugEventLog.push({
        timestamp: performance.now(),
        event: String(event),
        payload
      });
      if (this._debugEventLog.length > 100) {
        this._debugEventLog.shift();
      }
      return originalEmit(event as Parameters<typeof originalEmit>[0], payload as Parameters<typeof originalEmit>[1]);
    };

    this.registerInternalResources();
    this.registerEventBusListeners();

    // Subscribe loop to update (runs during RUNNING or PAUSED for presentation/UI rendering)
    this.loop.subscribeUpdate((dt) => {
      if (this.lifecycleState === GameLifecycleState.RUNNING || this.lifecycleState === GameLifecycleState.PAUSED) {
        this.update(dt);
      }
    });
  }

  private registerInternalResources(): void {
    // Register the blueprint registry as a world resource for the command buffer
    this.world.setResource("BlueprintRegistry", this.blueprints);
    this.world.setResource("EventBus", this.eventBus);
    this.world.setResource("InputSystem", this.unifiedInput);
    this.world.setResource("Audio", this.audio);
    this.world.setResource("SceneManager", this.sceneManager);
    this.world.setResource("headless", this.isHeadless);
    this.world.setResource("ArcadeKernel", this.kernel);
    this.world.setResource("Theme", this._config.theme ?? { spriteMap: {}, colorMap: {} });
  }

  private registerEventBusListeners(): void {
    // Unsubscribe existing listeners if they exist to prevent duplicates
    if (this.boundStateChangedListener) {
      this.boundStateChangedListener();
      this.boundStateChangedListener = undefined;
    }
    if (this.boundGameOverListener) {
      this.boundGameOverListener();
      this.boundGameOverListener = undefined;
    }
    if (this.boundPlaySfxListener) {
      this.boundPlaySfxListener();
      this.boundPlaySfxListener = undefined;
    }

    // Subscribe and store unsubscribe functions
    this.boundStateChangedListener = this.eventBus.on("arcade:state_changed", (data) => {
      const stateData = data as { to?: ArcadeState };
      if (stateData.to === ArcadeState.PAUSED && !this.isPaused) {
        this.pause();
      } else if (stateData.to === ArcadeState.PLAYING && this.isPaused) {
        this.resume();
      }
    });

    // Subscribe to game over events to transition the kernel
    this.boundGameOverListener = this.eventBus.on("game:over", (payload) => {
      if (this.kernel.getState() === ArcadeState.PLAYING) {
        const score = (payload as { state?: { score?: number } } | undefined)?.state?.score;
        this.kernel.transitionTo(ArcadeState.GAME_OVER, { score });
      }
    });

    // Route global PlaySFX EventBus events to the configured audio player.
    // Re-registered on every restart() via registerEventBusListeners() so the
    // listener survives destroy()/init() cycles (destroy clears the EventBus).
    this.boundPlaySfxListener = this.eventBus.on("PlaySFX", (payload) => {
      if (this.world.isReSimulating) return;
      if (payload && (payload as { name?: string }).name) {
        const sfxName = (payload as { name: string }).name;
        const options = resolveAudioOptions(sfxName, payload as Record<string, unknown>);
        this.audio.playSFX(sfxName, options);
      }
    });
  }

  /**
   * Returns the primary ECS `World` container instance.
   *
   * @returns The `World` instance.
   */
  getWorld(): World<TComponents, TEvents, TBlueprints> {
    return this.world;
  }

  /**
   * Returns the `EventBus` instance used for typed event emissions.
   *
   * @returns The `EventBus` instance.
   */
  getEventBus(): EventBus<TEvents> {
    return this.eventBus;
  }

  /**
   * Returns the `IInputSystem` instance managing local player input state.
   *
   * @returns The input system instance.
   */
  getInputSystem(): IInputSystem<TInput> {
    return this.unifiedInput;
  }

  /**
   * Returns the underlying `GameLoop` instance.
   *
   * @returns The `GameLoop` instance.
   */
  public getGameLoop(): GameLoop {
    return this.loop;
  }

  /**
   * Returns the last error caught by the game loop ticker, or `null` if none occurred.
   *
   * @returns The last `Error` or `null`.
   */
  public getLastError(): Error | null {
    return this.loop.getLastError();
  }

  /**
   * Subscribes a listener to unhandled exceptions encountered during game loop execution.
   *
   * @param callback - Function invoked when an exception occurs.
   * @returns Unsubscribe function.
   */
  public subscribeError(callback: (err: Error) => void): () => void {
    return this.loop.subscribeError(callback);
  }

  /**
   * Asynchronously initializes the game instance using the Template Method pattern.
   *
   * @remarks
   * Sequence of execution:
   * 1. Invokes `onRegisterSystems()` hook to populate system schedules.
   * 2. Invokes `onInitializeEntities()` hook to populate initial entities and scenes.
   * 3. Transitions lifecycle state to `READY` and triggers `start()`.
   *
   * If execution exceeds `initTimeout`, the operation rejects and sets lifecycle state to `ERROR`.
   * If destroyed during initialization, startup sequence aborts gracefully.
   *
   * @throws Error - If initialization times out or an unhandled exception occurs in hooks.
   */
  public async init(): Promise<void> {
    if (this.lifecycleState !== GameLifecycleState.UNINITIALIZED) {
      return;
    }

    const timeoutMs = this._config.initTimeout ?? 10000;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error("Game initialization timed out"));
      }, timeoutMs);
    });

    const initPromise = (async () => {
      await this.runPhase("registration", async () => {
        await this.onRegisterSystems();
      });

      if (this.isDestroyed()) {
        return;
      }

      if (!this.isHeadless) {
        await this.runPhase("initialization", async () => {
          await this.onPreloadAssets();
        });
        if (this.isDestroyed()) {
          return;
        }
      }

      await this.runPhase("initialization", async () => {
        await this.onInitializeEntities();
      });

      if (this.isDestroyed()) {
        return;
      }
    })();

    try {
      await Promise.race([initPromise, timeoutPromise]);
      if (!this.isDestroyed()) {
        this.lifecycleState = GameLifecycleState.READY;
        this.start();
      }
    } catch (error) {
      if (!this.isDestroyed()) {
        this.lifecycleState = GameLifecycleState.ERROR;
      }
      throw error;
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
  }

  /**
   * Starts game loop execution if in `READY` or `STOPPED` state.
   */
  public start(): void {
    if (
      this.lifecycleState !== GameLifecycleState.READY &&
      this.lifecycleState !== GameLifecycleState.STOPPED
    ) {
      return;
    }
    this.sessionStartTimeMs = Date.now();
    this.lifecycleState = GameLifecycleState.RUNNING;
    this.loop.start();
    this.onStart();
  }

  /**
   * Pauses authoritative simulation and sets `IsPaused` without stopping the loop.
   *
   * @remarks
   * Fixed updates and Presentation systems continue so UI/animation remains live,
   * but `World.tick`, gameplay phases and the GameplayFreeze countdown do not
   * advance. Use `stop()` to suspend all update and render callbacks. For complete
   * loop suspension without changing game lifecycle, use `getGameLoop().pause()`.
   */
  public pause(): void {
    if (this.isPaused) return;
    this.isPaused = true;
    this.lifecycleState = GameLifecycleState.PAUSED;
    this.world.setResource("IsPaused", true);

    if (this.kernel.getState() === ArcadeState.PLAYING) {
      this.kernel.transitionTo(ArcadeState.PAUSED);
    }
    this.onPause();
  }

  /**
   * Resumes authoritative simulation after `pause()` and clears `IsPaused`.
   *
   * @remarks
   * Normal fixed-tick progression resumes on the next scheduler update; the
   * GameLoop accumulator policy is unchanged.
   */
  public resume(): void {
    if (!this.isPaused) return;
    this.isPaused = false;
    this.lifecycleState = GameLifecycleState.RUNNING;
    this.world.deleteResource("IsPaused");

    if (this.kernel.getState() === ArcadeState.PAUSED) {
      this.kernel.transitionTo(ArcadeState.PLAYING);
    }
    this.onResume();
  }

  /**
   * Returns whether the game loop is currently in a paused state.
   *
   * @returns `true` if paused, `false` otherwise.
   */
  public isPausedState(): boolean {
    return this.isPaused;
  }

  /**
   * Enters soft pause / gameplay freeze state, setting the `GameplayFreeze` world resource.
   *
   * @param duration - Optional freeze duration in seconds. If omitted, freeze persists until manually exited.
   * @param owner - Freeze ownership source. `"general"` (default) for external/cutscene freezes;
   *   `"juice"` for catalog-driven hit-stop. A general freeze never overrides an active Juice freeze.
   */
  public enterGameplayFreeze(duration?: number, owner: GameplayFreezeOwner = "general"): void {
    enterGameplayFreeze(this.world, duration, owner);
  }

  /**
   * Exits soft pause / gameplay freeze state, deleting the `GameplayFreeze` world resource.
   */
  public exitGameplayFreeze(): void {
    exitGameplayFreeze(this.world);
  }

  /**
   * Returns whether gameplay simulation is currently frozen.
   *
   * @returns `true` if frozen, `false` otherwise.
   */
  public isGameplayFrozen(): boolean {
    return isGameplayFrozen(this.world);
  }

  /**
   * Returns remaining gameplay freeze duration in seconds, or `undefined` if not frozen or infinite.
   *
   * @returns Remaining freeze duration in seconds or `undefined`.
   */
  public getGameplayFreezeRemaining(): number | undefined {
    return getGameplayFreezeRemaining(this.world);
  }

  /**
   * Returns the current `GameLifecycleState` of the game instance.
   *
   * @returns Current lifecycle state enum value.
   */
  public getLifecycleState(): GameLifecycleState {
    return this.lifecycleState;
  }

  /**
   * Stops the complete game loop and sets lifecycle state to `STOPPED`.
   * Neither fixed updates nor render callbacks run until `start()` is called.
   */
  public stop(): void {
    if (this.lifecycleState !== GameLifecycleState.RUNNING && this.lifecycleState !== GameLifecycleState.PAUSED) return;
    this.lifecycleState = GameLifecycleState.STOPPED;
    this.loop.stop();
    this.onStop();
  }

  /**
   * Calculates current screen configuration based on canvas dimensions, window inner size, or the 800×600 fallback.
   *
   * @returns The logical screen width and height with the resolved pixel ratio.
   */
  protected calculateScreenConfig(): { width: number; height: number; pixelRatio: number } {
    return calculateScreenConfig(this.canvas);
  }

  /**
   * Recalculates screen config and updates the `"ScreenConfig"` resource in the world.
   */
  protected handleScreenResize(): void {
    const config = this.calculateScreenConfig();
    this.world.setResource("ScreenConfig", config);
  }

  /**
   * Attaches a window resize event listener that delegates to `handleScreenResize()`.
   */
  protected registerResizeListener(): void {
    this.resizeListenerBound = bindWindowResizeListener(this.resizeListenerBound, () => this.handleScreenResize());
  }

  /**
   * Removes the window resize event listener if previously registered.
   */
  protected unregisterResizeListener(): void {
    unbindWindowResizeListener(this.resizeListenerBound);
    this.resizeListenerBound = undefined;
  }

  /**
   * Common setup helper for arcade minigames. Sets screen config, registers resize listener, and saves canvas reference.
   *
   * @param canvas - Optional HTML canvas element.
   */
  protected setupCommonArcadeResources(canvas?: HTMLCanvasElement): void {
    if (canvas) {
      this.canvas = canvas;
    } else if (this._config.canvas) {
      this.canvas = this._config.canvas;
    }
    this.handleScreenResize();
    this.registerResizeListener();
  }

  /**
   * Applies mutators to base config, registers GameConfig in world, and sets up common arcade resources.
   *
   * @param baseConfig - Base game configuration object.
   * @param mutatorFn - Optional custom mutator application function.
   * @returns Resolved and mutated configuration.
   */
  protected setupArcadeGameConfig<T>(
    baseConfig: T,
    mutatorFn?: (base: T, options?: Record<string, unknown>) => T
  ): T {
    const resolvedConfig = mutatorFn
      ? mutatorFn(baseConfig, this._config.gameOptions)
      : baseConfig;
    this.world.setResource("GameConfig", resolvedConfig);
    this.setupCommonArcadeResources();
    this._config.gameOptions = { ...this._config.gameOptions, ...(resolvedConfig as object) };
    return resolvedConfig;
  }

  /**
   * Applies server state update payload to world entities and immediately flushes queued command buffer mutations.
   *
   * @remarks
   * Critical for network netcode: flushing command buffer out-of-band ensures new network entities are fully materialized prior to next frame tick or rendering query.
   *
   * @param update - Server state payload containing entities or resources.
   */
  public applyServerStateUpdate(update: WorldSnapshot | { resources?: Record<string, unknown> }): void {
    if ("tick" in update && "entities" in update) {
      this.world.restore(update as WorldSnapshot);
    }
    if ("resources" in update && update.resources && typeof update.resources === "object" && update.resources !== null) {
      Object.entries(update.resources as Record<string, unknown>).forEach(([key, val]) => {
        this.world.setResource(key, val);
      });
    }
    this.world.flush();
  }

  /**
   * Executes a lifecycle phase function, reporting errors with the given phase
   * and re-throwing the original error.
   *
   * @param phase - The lifecycle phase name.
   * @param fn - The async function to execute.
   */
  private async runPhase(phase: GameErrorPhase, fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch (err) {
      this.reportLifecycleError(err, phase);
      throw err;
    }
  }

  /**
   * Executes a fallible cleanup action, reporting any error but not re-throwing.
   * Used for dispose/clearSystems steps in shutdown where cleanup must continue
   * even if one step fails.
   *
   * @param phase - The lifecycle phase name.
   * @param fn - The synchronous function to execute.
   */
  private safely(phase: GameErrorPhase, fn: () => void): void {
    try {
      fn();
    } catch (err) {
      this.reportLifecycleError(err, phase);
    }
  }

  private reportLifecycleError(error: unknown, phase: GameErrorPhase): void {
    const err = normalizeError(error);
    this.errorReporter.report({
      timestamp: Date.now(),
      error: err,
      context: {
        ...this.getDiagnosticContext(),
        engineVersion: ENGINE_VERSION,
        phase
      }
    });
  }

  /**
   * Tears down the current simulation only: stops the loop, clears systems
   * and event handlers, and runs the subclass {@link onTeardown} hook.
   *
   * @remarks
   * Shared by `destroy()` and `restart()`. It deliberately does NOT dispose
   * the input system or audio player: ownership transferred to this game
   * instance at construction and they must stay alive across simulation
   * restarts; only `destroy()` releases them. The
   * lifecycle is marked `DESTROYED` first so an in-flight `init()` aborts.
   * The `onTeardown()` hook runs last, after the loop stopped and the
   * schedule/event bus were cleared, matching the historical order where
   * subclass overrides cleaned up after `super.destroy()`; at that point
   * `this.world` is still the outgoing world. Errors from `clearSystems`
   * are reported without interrupting the remaining cleanup; errors thrown
   * by `onTeardown()` propagate to the caller, as subclass cleanup errors
   * did when they ran after `super.destroy()`.
   */
  protected teardownSimulation(): void {
    this.lifecycleState = GameLifecycleState.DESTROYED;
    this.loop.stop();

    this.unregisterResizeListener();

    this.safely("shutdown", () => {
      this.world.schedule.clearSystems();
    });

    this.eventBus.clear();

    this.onTeardown();
  }

  /**
   * Template method hook for subclasses to release simulation-owned state
   * (entity pools, presentation sessions, ...) when the current simulation
   * is torn down by `restart()` or `destroy()`.
   *
   * @remarks
   * Runs exactly once per `teardownSimulation()`, after the loop stopped
   * and systems/event handlers were cleared, while `this.world` is still
   * the outgoing world. Implementations must be idempotent and must not
   * dispose the audio player or input system owned by this game instance:
   * those instances are reused across restarts and only `destroy()`
   * releases them.
   *
   * @remarks
   * Extension contract (ST-010): this hook is the only sanctioned place for
   * subclass simulation cleanup. Subclasses must NOT override `destroy()` —
   * `restart()` never calls it, so cleanup placed there would be skipped on
   * restart. `scripts/check-basegame-lifecycle.ts` enforces this in
   * `check:agent-guardrails`.
   */
  protected onTeardown(): void {
    // Overridden by subclasses that own simulation-scoped resources
  }

  /**
   * Stops the game loop and releases systems, event handlers, input resources, and other lifecycle-managed state.
   *
   * @remarks
   * This operation marks the instance as `DESTROYED`, stops future loop ticks,
   * clears the ECS schedule, removes event listeners, and disposes input/audio
   * resources where supported. Shutdown errors are reported through the configured
   * error reporter so cleanup can continue. Unlike `restart()`, it releases the
   * input system and audio player owned by this game instance after
   * `teardownSimulation()` — input first, and audio `dispose()` taking
   * priority over `releaseAll()`. `destroy()` is the sole disposer of those
   * instances: creators that transferred ownership by injecting them (or by
   * letting a subclass create them) must not dispose them independently.
   *
   * @remarks
   * Subclasses must not override this method (see {@link onTeardown}): it is
   * the terminal, instance-wide release owned by `BaseGame`, and
   * `restart()` deliberately bypasses it.
   *
   * @remarks
   * Idempotent: once terminal disposal has run, further calls are no-ops,
   * so neither `onTeardown()` nor the provider disposers run twice. It is
   * also safe after a failed `init()` and before any `init()` call. If
   * `onTeardown()` throws, the input/audio disposal still runs (in a
   * `finally` block) before the error propagates to the caller.
   */
  public destroy(): void {
    if (this.destroyFinalized) {
      return;
    }
    this.destroyFinalized = true;

    try {
      this.teardownSimulation();
    } finally {
      if (typeof this.unifiedInput?.dispose === "function") {
        this.safely("shutdown", () => {
          this.unifiedInput.dispose?.();
        });
      }

      if (typeof this.audio?.dispose === "function") {
        this.safely("shutdown", () => {
          this.audio.dispose?.();
        });
      } else if (typeof this.audio?.releaseAll === "function") {
        this.safely("shutdown", () => {
          this.audio.releaseAll?.();
        });
      }
    }
  }

  /**
   * Asynchronously restarts the entire game session by tearing down the current world and re-executing `init()`.
   *
   * @remarks
   * Sequence:
   * 1. Invokes `onBeforeRestart()` lifecycle hook.
   * 2. Calls `teardownSimulation()` to stop the loop, clear systems/event
   *    handlers, and run the subclass `onTeardown()` hook — without
   *    disposing the injected audio player or input system, which stay
   *    alive and are reused by the new simulation.
   * 3. Instantiates a fresh `World` and `SceneManager`, re-applying the
   *    `Schedule` error reporter (with this game's diagnostic context) to
   *    the new world's schedule.
   * 4. Re-executes `init()` to re-register systems and initialize initial entities.
   * 5. Reconciles the session-bound kernel states: if the `ArcadeKernel` is
   *    in `GAME_OVER` or `PAUSED`, it transitions to `PLAYING` (ADR-014).
   *    Navigation states (`BOOT`, `LOADING`, `TITLE`, `MENU`, `STORY`) are
   *    left untouched — they belong to the host/orchestrator.
   *
   * @remarks
   * The input system and audio player owned by this instance are reused by
   * every new session and are never disposed here. Concurrent calls while a
   * restart is already in flight are ignored, and a restart requested after
   * `destroy()` is a no-op. Repeated sequential restarts are supported. If
   * the re-`init()` fails, the kernel state is left untouched.
   *
   * @param seed - Optional random seed override for the new simulation instance.
   */
  public async restart(seed?: number): Promise<void> {
    if (this.isRestarting || this.lifecycleState === GameLifecycleState.DESTROYED) {
      return;
    }
    this.isRestarting = true;

    try {
      if (seed !== undefined) {
        this.initialSeed = seed;
        this._config.gameOptions = { ...this._config.gameOptions, seed };
      }

      await this.onBeforeRestart();
      if (this.isDestroyed()) {
        return;
      }
      this.teardownSimulation();

      this.lifecycleState = GameLifecycleState.UNINITIALIZED;
      this.isPaused = false;

      // Reset world and re-register resources. The fresh world's schedule
      // must receive the same error reporter/context as the constructor
      // applied, otherwise schedule errors after a restart lose the
      // gameId/sessionId diagnostic context (or are not reported at all).
      this.world = new World<TComponents, TEvents, TBlueprints>(this._config.schedule);
      this.world.schedule.setErrorReporter(this.errorReporter, this.getDiagnosticContext());
      this.world.gameplayRandom.unlock();
      this.world.gameplayRandom.setSeed(this.initialSeed);
      this.world.gameplayRandom.lock();
      this.sceneManager = this._config.sceneManagerFactory
        ? this._config.sceneManagerFactory(this.world, this.eventBus)
        : new SceneManager<TComponents, TEvents>(this.world, this.eventBus);
      this.registerInternalResources();
      this.registerEventBusListeners();

      // Re-register systems and initialize entities by running init()
      await this.init();
      this.syncKernelAfterRestart();
    } finally {
      this.isRestarting = false;
    }
  }

  /**
   * Reconciles session-bound `ArcadeKernel` states after a successful
   * `restart()` (ADR-014): `GAME_OVER` and `PAUSED` return to `PLAYING`
   * because the rebuilt session is actively running. Navigation states
   * owned by the host/orchestrator are left untouched, and nothing runs
   * when the instance was destroyed while the re-`init()` was in flight.
   */
  private syncKernelAfterRestart(): void {
    if (this.isDestroyed()) {
      return;
    }
    const kernelState = this.kernel.getState();
    if (kernelState === ArcadeState.GAME_OVER || kernelState === ArcadeState.PAUSED) {
      this.kernel.transitionTo(ArcadeState.PLAYING);
    }
  }

  /**
   * Subscribes a listener function to receive state updates on render ticks.
   *
   * @param cb - Callback function receiving current game state.
   * @returns Unsubscribe function.
   */
  public subscribe(cb: (state: TState) => void): () => void {
    return this.loop.subscribeRender(() => {
      cb(this.getGameState());
    });
  }

  /**
   * Updates game systems for a single tick duration `dt`. Subclasses must implement gameplay logic here.
   *
   * @param dt - Delta time in seconds.
   */
  public abstract update(dt: number): void;

  /**
   * Template method hook for subclasses to register ECS systems. Executed during `init()`.
   */
  protected async onRegisterSystems(): Promise<void> {
    // Overridden by subclasses to register systems
  }

  /**
   * Template method hook for subclasses to preload audio/visual assets. Executed during `init()` if not headless.
   */
  protected async onPreloadAssets(): Promise<void> {
    // Overridden by subclasses to preload assets
  }

  /**
   * Template method hook for subclasses to initialize initial entities and scenes. Executed during `init()`.
   */
  protected async onInitializeEntities(): Promise<void> {
    // Overridden by subclasses to initialize entities
  }

  /**
   * Template method hook for subclasses to execute teardown or persistence logic prior to restarting.
   * Executed at the beginning of `restart()`.
   */
  protected async onBeforeRestart(): Promise<void> {
    // Overridden by subclasses if needed
  }

  /**
   * Template method hook for subclasses to execute custom logic when starting the game loop.
   */
  protected onStart(): void {
    if (!this.isHeadless && this.audio) {
      this.audio.playBGM("ambient_loop");
    }
  }

  /**
   * Template method hook for subclasses to execute custom logic when pausing the game loop.
   */
  protected onPause(): void {
    if (this.audio) {
      this.audio.pauseBGM();
    }
  }

  /**
   * Template method hook for subclasses to execute custom logic when resuming the game loop.
   */
  protected onResume(): void {
    if (!this.isHeadless && this.audio) {
      this.audio.playBGM("ambient_loop");
    }
  }

  /**
   * Template method hook for subclasses to execute custom logic when stopping the game loop.
   */
  protected onStop(): void {
    if (this.audio) {
      this.audio.stopBGM();
    }
  }

  /**
   * Returns a representation of the current game state payload.
   */
  public abstract getGameState(): TState;

  /**
   * Returns the random seed used to initialize the game world simulation.
   */
  public getSeed(): number {
    return this.initialSeed;
  }

  /**
   * Returns whether the game has reached a terminal game-over state.
   */
  public abstract isGameOver(): boolean;

  /**
   * Constructs a structured MiniGameResult payload from actual game state, metrics, secrets, and session duration.
   *
   * @param options - Optional runId and gameId overrides.
   * @returns Real MiniGameResult payload.
   */
  public getMiniGameResult(options?: { runId?: string; gameId?: string }): MiniGameResult {
    const gameState = (this.getGameState() as Record<string, unknown> | null) ?? {};
    const score = typeof gameState.score === "number" ? gameState.score : 0;
    const isGameOver = this.isGameOver();
    const isVictory = Boolean(gameState.isVictory ?? gameState.victory ?? false);
    const completed = isVictory || (!isGameOver && score > 0);
    const durationMs = Math.max(0, Date.now() - this.sessionStartTimeMs);
    const metrics = (gameState.metrics as Record<string, number> | undefined) ?? {};
    const secretsFound = Array.isArray(gameState.unlockedSecrets)
      ? (gameState.unlockedSecrets as string[])
      : Array.isArray(gameState.secretsFound)
        ? (gameState.secretsFound as string[])
        : [];

    return {
      runId: options?.runId ?? `run_${Date.now()}`,
      gameId: options?.gameId ?? "unknown",
      score,
      completed,
      durationMs,
      metrics,
      secretsFound
    };
  }

  /**
   * Decoupled input bridge to set local action overrides in the unified input system.
   *
   * @param input - Partial map of action names to boolean pressed states.
   */
  public setInputState(input: Partial<TInput>): void {
    if (this.unifiedInput) {
      Object.entries(input).forEach(([action, pressed]) => {
        this.unifiedInput.setOverride(action as keyof TInput & string, !!pressed);
      });
    }
  }

  /**
   * Helper to instantiate a new entity and return an attachment function for components,
   * automatically using deferred command buffer allocation if called during system update ticks.
   *
   * @param deferred - Force deferred creation via command buffer.
   * @returns Object containing reserved `entity` ID and `add` helper function.
   */
  protected createBaseEntity(deferred?: boolean): { entity: Entity; add: <K extends ComponentType<TComponents>>(comp: TComponents[K] & { type: K }) => void } {
    return createDeferredEntity(this.world, deferred);
  }
}
