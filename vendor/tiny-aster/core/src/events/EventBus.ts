/** @public */
import type { Entity } from "../ecs/Entity";
import type { StoryNode, StoryState, StoryObjective } from "../story/StoryTypes";

/**
 * Registry type constraint mapping event names to payload structures.
 * @public
 */
export type EventRegistry = Record<string, unknown>;

/**
 * Registry of core engine framework events and their payloads.
 * @public
 */
export interface CoreEvents {
  /** Emitted when simulation engine pauses. */
  "engine:paused": { tick: number; timestamp: number };
  /** Emitted when simulation engine resumes. */
  "engine:resumed": { tick: number; timestamp: number };
  /** Emitted when simulation engine is destroyed. */
  "engine:destroyed": { timestamp: number };
  /** Emitted when network sequence version is acknowledged. */
  "net:ack_version": { version: number; tick: number };

  /** Emitted when an achievement is unlocked. */
  "achievement:unlocked": { achievement: unknown; [key: string]: unknown };

  /** Emitted when an obstacle rock is destroyed. */
  "rock:destroyed": { amount?: number; [key: string]: unknown };

  /** Emitted after an entity velocity is reflected by a world boundary. */
  "boundary:bounce": { entity: Entity; axis: "x" | "y"; x: number; y: number };
  /** Emitted once when a locomotion entity successfully enters slide posture. */
  "locomotion:slide_started": { entity: Entity; x: number; y: number; velocityX: number; velocityY: number };
  /** Emitted when an autonomous moving platform reverses its travel direction. */
  "locomotion:platform_reversed": { entity: Entity; x: number; y: number; velocityX: number; velocityY: number };

  /** Emitted to trigger audio sound effect playback. */
  "PlaySFX": {
    name: string;
    volume?: number;
    pitchRange?: number;
    cooldownMs?: number;
    detune?: number;
    playbackRate?: number;
  };

  /** Emitted upon enemy kill combo. */
  "si:kill": { chain: number; [key: string]: unknown };
  /** Emitted when an entity is destroyed. */
  "entity:destroyed": { type: string; entity?: Entity; [key: string]: unknown };
  /** Emitted when player entity dies. */
  "PlayerDied": { playerEntity?: Entity; [key: string]: unknown };
  /** Emitted when player entity is respawned. */
  "PlayerRespawned": { playerEntity: Entity; x: number; y: number };
  /** Emitted when game over state triggers. */
  "game:over": { state?: unknown; score?: number; level?: number; [key: string]: unknown };
  /** Emitted when an entity contacts spike hazards. */
  "spike:hit": { entity: Entity };
  /** Emitted when a player enters a lethal level-authored zone. */
  "DeathZoneEntered": { zoneEntity: Entity; zoneId: string; playerEntity: Entity };
  /** Emitted when a Pulse attack activates a state trigger. */
  "StateTriggerActivated": { triggerEntity: Entity; triggerId: string; targetId: string; attacker?: Entity };
  /** Emitted when a hitbox hits a hurtbox. */
  "hitbox:hit": {
    hitboxEntity?: Entity;
    hurtboxEntity?: Entity;
    attacker?: Entity;
    victim?: Entity;
    /** @deprecated The hit detection system emits `victim`; use it instead. */
    defender?: Entity;
    damage?: number;
    [key: string]: unknown;
  };
  /** Emitted when a checkpoint is activated. */
  "CheckpointActivated": { checkpointEntity: Entity; playerEntity: Entity; checkpointId?: string; x?: number; y?: number; position?: { x: number; y: number }; [key: string]: unknown };
  /** Emitted when a racer crosses a checkpoint. */
  "checkpoint:passed": { entity?: Entity; checkpointIndex: number; nextCheckpointIndex?: number; [key: string]: unknown };
  /** Emitted when a collectible item is picked up. */
  "CollectiblePickedUp": { collectibleEntity?: Entity; collectibleId?: string; playerEntity?: Entity; value?: number; collectibleType?: string; [key: string]: unknown };
  /** Emitted to spawn loot items. */
  "loot:spawn": { x: number; y: number; lootType?: string; [key: string]: unknown };
  /** Emitted when a wave starts. */
  "spawn:wave_start": { waveIndex?: number; waveId?: string; isBossWave?: boolean; [key: string]: unknown };
  /** Emitted when a wave is completed. */
  "spawn:wave_complete": { wave?: number; [key: string]: unknown };

  /** Emitted when kinetic energy burst is activated (shockwave). */
  "kinetic:burst": { entity: number; x: number; y: number; radius: number };

  /** Emitted on a graze / near-miss against a hostile target. */
  "kinetic:graze": { entity: number; hostileEntity: number; x: number; y: number };
  /** Emitted when a hierarchy cycle or error is detected. */
  "hierarchy:warning": { message: string };
  /** Emitted when simulation stalls. */
  "simulation:stalled": { duration: number };
  /** Emitted when simulation recovers from stall. */
  "simulation:unstalled": Record<string, unknown>;
  /** Emitted when player continues game. */
  "player:continue": Record<string, unknown>;

  /** Emitted when a destructible tile is destroyed on a tilemap. */
  "tile:destroyed": { entity: number; row: number; col: number; destroyedTileId: number; replacementTileId: number };

  /** Emitted when a tile falls due to gravity on a tilemap. */
  "tile:fallen": { entity: number; fromRow: number; fromCol: number; toRow: number; toCol: number; tileId: number };

  /** Emitted when a cutscene starts. */
  "cutscene:started": { lines: string[] };
  /** Emitted when a cutscene advances a dialogue line. */
  "cutscene:line_advanced": { index: number; line: string };
  /** Emitted when a cutscene completes. */
  "cutscene:completed": Record<string, unknown>;
  /** Emitted when scene transition starts. */
  "scene:transition:start": { scene: unknown };
  /** Emitted during scene transition progress. */
  "scene:transition:progress": { progress: number };
  /** Emitted when scene transition succeeds. */
  "scene:transition:success": { scene: unknown };
  /** Emitted when scene transition times out. */
  "scene:transition:timeout": { scene: unknown; error?: unknown };
  /** Emitted when scene transition encounters an error. */
  "scene:transition:error": { scene: unknown; error?: unknown };
  /** Emitted on scene error. */
  "scene:error": { action: string; error?: unknown };
  /** Emitted on scene warning. */
  "scene:warning": { message: string };

  /** Emitted on narrative scene change request. */
  "story:scene_change": { sceneToLoad: string; nodeId?: string; node?: StoryNode; [key: string]: unknown };
  /** Emitted when narrative node changes. */
  "story:node_changed": { graphId?: string; currentNodeId?: string; previousNodeId?: string | null; node?: StoryNode; nodeId?: string; title?: string; text?: string; choices?: unknown[]; [key: string]: unknown };
  /** Emitted when story runtime state updates. */
  "story:state_changed": { graphId?: string | null; state: StoryState; currentNode?: StoryNode; [key: string]: unknown };
  /** Emitted when evidence is discovered. */
  "story:evidence_discovered": { evidenceId: string; [key: string]: unknown };
  /** Emitted when a story beat is reached. */
  "story:beat_reached": { beatId: string; dialogueReference?: string; payload?: unknown; [key: string]: unknown };
  /** Emitted when a narrative choice is selected. */
  "story:choice_selected": { choiceId: string; targetNodeId: string; nodeId?: string; [key: string]: unknown };
  /** Emitted when a story objective is completed. */
  "story:objective_completed": { objectiveId: string; objective?: StoryObjective; [key: string]: unknown };
  /** Emitted when dialogue completes. */
  "dialogue:completed": Record<string, unknown>;
  /** Emitted when dialogue advances. */
  "dialogue:line_advanced": { index: number; line: string };
  /** Emitted when a level is completed. */
  "level:completed": { level: number; nextLevel?: number; [key: string]: unknown };

  /** Emitted when an arcade minigame match is completed. */
  "match:completed": { score?: number; completed?: boolean; [key: string]: unknown };

  /** Emitted when narrative torch is acquired. */
  "adventure:torch_acquired": Record<string, unknown>;

  /** Emitted when arcade kernel state changes. */
  "arcade:state_changed": { from: string; to: string };
  /** Emitted on game session tick update. */
  "session:tick": { tick: number; state: unknown };
}

/**
 * Union of CoreEvents and custom user events.
 * @public
 */
export type CombinedEvents<TEvents extends EventRegistry> = CoreEvents & TEvents;

/**
 * Event handler callback signature.
 * @public
 */
export type EventHandler<TPayload> = (payload: TPayload, event: string) => void;

/**
 * A central event bus for decoupling world events from system logic.
 *
 * @remarks
 * Supports both immediate (`emit`) and deferred (`emitDeferred`) execution.
 * Deferred events are processed when `flushDeferred` is called, typically at
 * the end of a simulation step.
 *
 * Note: Handlers are generally executed in the order they were registered.
 * While the bus itself is synchronous, handlers may trigger side effects
 * (including asynchronous ones) that are not managed, tracked, or awaited by the bus.
 *
 * @typeParam TEvents - The registry of custom events for this bus.
 * @public
 */
export class EventBus<TEvents extends EventRegistry = EventRegistry> {
  private handlers = new Map<string, Set<EventHandler<unknown>>>();
  private primaryBuffer: { event: string; payload: unknown }[] = [];
  private secondaryBuffer: { event: string; payload: unknown }[] = [];
  private isProcessing = false;
  private maxRecursion: number;
  private recursionDepth = 0;
  private handlerBuffer: EventHandler<unknown>[] = [];

  /**
   * Public trace stack representing the path of nested synchronously emitted events.
   */
  public currentEventChain: string[] = [];

  constructor(config?: { maxRecursion?: number }) {
    this.maxRecursion = config?.maxRecursion ?? 10;
  }

  /**
   * Subscribes a handler to an event.
   *
   * @returns A function to unsubscribe the handler.
   */
  on<K extends keyof CombinedEvents<TEvents> & string>(
    event: K,
    handler: EventHandler<CombinedEvents<TEvents>[K]>
  ): () => void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    this.handlers.get(event)!.add(handler as EventHandler<unknown>);
    return () => this.off(event, handler);
  }

  /**
   * Subscribes a handler that runs at most once for the specified event.
   *
   * @param event - Event name to listen for.
   * @param handler - Callback invoked with the event payload and name.
   * @returns A function that cancels the one-time subscription before it fires.
   */
  once<K extends keyof CombinedEvents<TEvents> & string>(
    event: K,
    handler: EventHandler<CombinedEvents<TEvents>[K]>
  ): () => void {
    const wrapper: EventHandler<CombinedEvents<TEvents>[K]> = (payload, e) => {
      this.off(event, wrapper);
      handler(payload, e);
    };
    return this.on(event, wrapper);
  }

  /**
   * Removes a previously registered handler from an event.
   *
   * @param event - Event name from which to unsubscribe.
   * @param handler - Exact callback reference previously passed to `on` or `once`.
   */
  off<K extends keyof CombinedEvents<TEvents> & string>(
    event: K,
    handler: EventHandler<CombinedEvents<TEvents>[K]>
  ): void {
    this.handlers.get(event)?.delete(handler as EventHandler<unknown>);
  }

  /**
   * Synchronously notifies all handlers of an event.
   *
   * @remarks
   * This method triggers immediate execution of all registered handlers for the event.
   *
   * @warning
   * Immediate `emit` can lead to deeply nested call stacks and side effects that are
   * difficult to trace. Recursion is limited to a maximum depth (default 10) to
   * help prevent infinite loops. For cross-system communication during the update loop,
   * `emitDeferred` is recommended to help maintain simulation predictability.
   */
  emit<K extends keyof CombinedEvents<TEvents> & string>(
    event: K,
    payload: CombinedEvents<TEvents>[K]
  ): void {
    this.recursionDepth++;
    if (this.recursionDepth > this.maxRecursion) {
      console.warn(`EventBus: Max recursion depth reached for event ${event}`);
      this.recursionDepth--;
      return;
    }

    this.currentEventChain.push(event);

    try {
      const handlers = this.handlers.get(event);
      if (handlers) {
        let handlersToIterate: EventHandler<unknown>[];
        if (this.recursionDepth === 1) {
          this.handlerBuffer.length = 0;
          handlers.forEach(h => this.handlerBuffer.push(h));
          handlersToIterate = this.handlerBuffer;
        } else {
          handlersToIterate = Array.from(handlers);
        }
        for (let i = 0; i < handlersToIterate.length; i++) {
          try {
            handlersToIterate[i](payload, event);
          } catch (_e) {
            // Silently catch handler errors to prevent crashing the main loop
          }
        }
      }
    } finally {
      this.currentEventChain.pop();
      this.recursionDepth--;
    }
  }

  /**
   * Queues an event to be processed later during `EventBus.flushDeferred`.
   */
  emitDeferred<K extends keyof CombinedEvents<TEvents> & string>(
    event: K,
    payload: CombinedEvents<TEvents>[K]
  ): void {
    this.primaryBuffer.push({ event, payload });
  }

  /**
   * Executes all deferred events.
   */
  flushDeferred(): void {
    if (this.isProcessing) return;
    this.isProcessing = true;
    try {
      [this.primaryBuffer, this.secondaryBuffer] = [this.secondaryBuffer, this.primaryBuffer];
      for (let i = 0; i < this.secondaryBuffer.length; i++) {
        const { event, payload } = this.secondaryBuffer[i];
        this.emit(event as keyof CombinedEvents<TEvents> & string, payload as CombinedEvents<TEvents>[keyof CombinedEvents<TEvents> & string]);
      }
    } finally {
      this.secondaryBuffer.length = 0;
      this.isProcessing = false;
    }
  }

  /**
   * Clears event handlers and both deferred-event buffers.
   *
   * @param pattern - Optional regular expression source used to select handler names.
   *   When omitted or empty, all handlers are removed.
   *
   * @remarks
   * Deferred events are discarded regardless of whether `pattern` is supplied.
   * Invalid regular expression patterns throw when the pattern is provided.
   */
  clear(pattern?: string): void {
    if (!pattern) {
      this.handlers.clear();
    } else {
      const regex = new RegExp(pattern);
      for (const key of this.handlers.keys()) {
        if (regex.test(key)) {
          this.handlers.delete(key);
        }
      }
    }
    this.primaryBuffer.length = 0;
    this.secondaryBuffer.length = 0;
  }
}
