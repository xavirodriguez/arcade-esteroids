import { World, CoreComponentRegistry, Juice, type RenderComponent } from "@tiny-aster/core";
import { colors } from "../theme/colors";
import { requestHitStop, HitStopPriority } from "./HitStopSystem";
import type { SharedVFXPrimitiveName } from "./VFXPrimitives";

/** Ids de perfil visual VFX (alineados con la capa de presentación de la app). */
export type VFXVisualProfileId = "arcade-neon" | "sumi-e";
/** Familia semántica de un efecto VFX. */
export type VFXFamily = "combat" | "traversal" | "interaction" | "temporal";

/**
 * Estado mínimo de juice por mundo (nivel de intensidad + low-stimulation).
 * La app comparte este estado con su capa VFX vía el WeakMap del módulo:
 * el servidor headless siempre usa los valores por defecto (1.0 / false).
 */
export interface JuiceWorldState {
  juiceLevel: number;
  lowStimulationMode: boolean;
}

const juiceStateByWorld = new WeakMap<object, JuiceWorldState>();

export function getJuiceState(world: object): JuiceWorldState {
  let state = juiceStateByWorld.get(world);
  if (!state) {
    state = { juiceLevel: 1.0, lowStimulationMode: false };
    juiceStateByWorld.set(world, state);
  }
  return state;
}

/** Clave del recurso opcional que la app puede registrar para resolver el perfil VFX activo. */
export const JUICE_PROFILE_RESOLVER_RESOURCE = "JuiceProfileResolver";
export type JuiceProfileResolver = () => VFXVisualProfileId | undefined;

export type { SharedVFXPrimitiveName };

/**
 * Base configuration options shared across Juice spawn calls and catalog profiles.
 * @public
 */
export interface BaseJuiceOptions {
  tint?: string;
  scale?: number;
  intensity?: number;
  ttl?: number;
  /** Visual animation duration in seconds; independent from entity lifetime. */
  animDuration?: number;
  text?: string;
  hitStopMs?: number;
  hitStopPriority?: HitStopPriority | number;
  shakeIntensity?: number;
  shakeDurationMs?: number;
  /** Optional visual profile override (`"arcade-neon"` | `"sumi-e"`). */
  profile?: VFXVisualProfileId;
  /** Optional semantic VFX family (`"combat"` | `"traversal"` | `"interaction"` | `"temporal"`). */
  family?: VFXFamily;
  /** Optional telegraph cue emitted alongside the effect (suppressed in Low Stimulation / rollback). */
  telegraph?: {
    readonly effect?: SharedVFXPrimitiveName;
    readonly ttl?: number;
    readonly scale?: number;
  };
}

/**
 * Runtime options passed when spawning a visual juice effect.
 * @public
 */
export interface JuiceSpawnOptions extends BaseJuiceOptions {
  x?: number;
  y?: number;
  rotation?: number;
}

/**
 * Catalog profile definition binding a juice effect primitive with default options.
 * @public
 */
export interface JuiceProfile extends BaseJuiceOptions {
  effect: SharedVFXPrimitiveName;
  pixelFxId?: string;
}

export type SupportedGameId =
  | "pong"
  | "asteroids"
  | "space-invaders"
  | "arkanoid"
  | "flappybird"
  | "frogger"
  | "geometry-wars"
  | "platformer"
  | "echo-runner"
  | "vertical-shmup";

export const JUICE_CATALOG = {
  pong: {
    "ball:rally": { effect: "warp_lines", tint: colors.cyan, intensity: 1.0, scale: 1.0 },
    "paddle:hit": { effect: "pixelfx_paddle_impact", tint: colors.cyan, scale: 0.9, ttl: 0.22, hitStopMs: 60, hitStopPriority: HitStopPriority.LOW, shakeIntensity: 0, shakeDurationMs: 40 },
    "goal:scored": { effect: "shockwave", tint: colors.danger, scale: 1.5, ttl: 0.5, hitStopMs: 100, hitStopPriority: HitStopPriority.HIGH, shakeIntensity: 4.0, shakeDurationMs: 120 }
  },
  asteroids: {
    "rock:destroyed": { effect: "pixelfx_explosion", tint: colors.warning, scale: 1.2, ttl: 0.42, hitStopMs: 40, hitStopPriority: HitStopPriority.NORMAL, shakeIntensity: 2.5, shakeDurationMs: 80 },
    "ship:damage": { effect: "screen_border_glow", tint: colors.danger, scale: 1.0, ttl: 0.3, hitStopMs: 150, hitStopPriority: HitStopPriority.CRITICAL, shakeIntensity: 5.0, shakeDurationMs: 150 },
    "ship:fire": { effect: "thruster_flame", tint: colors.cyan, scale: 0.7, ttl: 0.15 }
  },
  "space-invaders": {
    "shield:degraded": { effect: "hologram_glitch", tint: colors.green, scale: 1.0, ttl: 0.3, hitStopMs: 30, hitStopPriority: HitStopPriority.LOW },
    "alien:hit": { effect: "pixelfx_impact", tint: colors.magenta, scale: 0.8, ttl: 0.2, hitStopMs: 20, hitStopPriority: HitStopPriority.LOW, shakeIntensity: 1.0, shakeDurationMs: 40 },
    "alien:destroyed": { effect: "shockwave", tint: colors.magenta, scale: 1.0, ttl: 0.3, hitStopMs: 40, hitStopPriority: HitStopPriority.NORMAL, shakeIntensity: 2.0, shakeDurationMs: 60 },
    "ufo:destroyed": { effect: "shockwave", tint: colors.yellow, scale: 1.8, ttl: 0.6, hitStopMs: 120, hitStopPriority: HitStopPriority.HIGH, shakeIntensity: 4.5, shakeDurationMs: 140 },
    "boss:hit": { effect: "pixelfx_critical_hit", tint: colors.danger, scale: 1.25, ttl: 0.3, hitStopMs: 50, hitStopPriority: HitStopPriority.HIGH, shakeIntensity: 3.0, shakeDurationMs: 80 },
    "invader:warning": { effect: "pixelfx_target_warning", tint: colors.warning, scale: 1.0, ttl: 0.3, family: "combat" },
    "boss:charge": { effect: "pixelfx_charge", tint: colors.danger, scale: 1.35, ttl: 0.42, family: "temporal", telegraph: { effect: "pixelfx_target_warning", ttl: 0.14, scale: 0.9 } }
  },
  arkanoid: {
    "brick:shatter": { effect: "pixelfx_brick_shatter", tint: colors.danger, scale: 0.95, ttl: 0.32, hitStopMs: 30, hitStopPriority: HitStopPriority.NORMAL, shakeIntensity: 1.5, shakeDurationMs: 50 },
    "brick:hit": { effect: "shockwave", tint: colors.cyan, scale: 0.6, ttl: 0.15, hitStopMs: 30, hitStopPriority: HitStopPriority.LOW, shakeIntensity: 1.0, shakeDurationMs: 30 },
    "paddle:bounce": { effect: "shield_bubble", tint: colors.cyan, scale: 0.9, ttl: 0.2 },
    "boss:hit": { effect: "hologram_glitch", tint: colors.redHot, scale: 1.5, ttl: 0.4, hitStopMs: 80, hitStopPriority: HitStopPriority.HIGH, shakeIntensity: 3.5, shakeDurationMs: 100 }
  },
  flappybird: {
    "pipe:passed": { effect: "floating_text", tint: colors.yellow, scale: 1.0, ttl: 0.5, text: "+1" },
    "bird:flap": { effect: "pixelfx_flap_gust", tint: colors.cyan, scale: 0.65, ttl: 0.2 },
    "bird:crash": { effect: "shockwave", tint: colors.danger, scale: 1.4, ttl: 0.4, hitStopMs: 150, hitStopPriority: HitStopPriority.CRITICAL, shakeIntensity: 5.0, shakeDurationMs: 150 }
  },
  frogger: {
    "goal:reached": { effect: "shield_bubble", tint: colors.cyan, scale: 1.4, ttl: 0.6, hitStopMs: 80, hitStopPriority: HitStopPriority.HIGH },
    "frog:hop": { effect: "pixelfx_hop", tint: colors.green, scale: 0.55, ttl: 0.18 },
    "frog:splat": { effect: "shockwave", tint: colors.danger, scale: 1.2, ttl: 0.4, hitStopMs: 150, hitStopPriority: HitStopPriority.CRITICAL, shakeIntensity: 4.0, shakeDurationMs: 120 }
  },
  "geometry-wars": {
    "enemy:destroyed": { effect: "shockwave", tint: colors.magenta, scale: 1.5, ttl: 0.4, hitStopMs: 50, hitStopPriority: HitStopPriority.NORMAL, shakeIntensity: 3.0, shakeDurationMs: 80 },
    "bomb:trigger": { effect: "singularity", tint: colors.cyan, scale: 2.5, ttl: 0.8, hitStopMs: 200, hitStopPriority: HitStopPriority.CRITICAL, shakeIntensity: 7.0, shakeDurationMs: 200 },
    "player:death": { effect: "shockwave", tint: colors.danger, scale: 2.0, ttl: 0.6, hitStopMs: 250, hitStopPriority: HitStopPriority.CRITICAL, shakeIntensity: 8.0, shakeDurationMs: 250 }
  },
  platformer: {
    "player:damage": { effect: "pixelfx_impact", tint: colors.danger, scale: 1.0, ttl: 0.3, hitStopMs: 120, hitStopPriority: HitStopPriority.CRITICAL, shakeIntensity: 4.0, shakeDurationMs: 120 },
    "coin:collected": { effect: "floating_text", tint: colors.yellow, scale: 0.9, ttl: 0.4, text: "+10" },
    "enemy:stomp": { effect: "pixelfx_impact", tint: colors.green, scale: 1.0, ttl: 0.28, hitStopMs: 40, hitStopPriority: HitStopPriority.NORMAL, shakeIntensity: 2.0, shakeDurationMs: 60 },
    "player:dash": { effect: "pixelfx_phase_dash", tint: colors.magenta, scale: 1.05, ttl: 0.24 },
    "player:slide": { effect: "pixelfx_surface_skid", tint: colors.yellow, scale: 0.9, ttl: 0.2 },
    "platform:reversed": { effect: "pixelfx_mechanical_motion", tint: colors.cyan, scale: 0.85, ttl: 0.28 }
  },
  "echo-runner": {
    "echo:ghost": { effect: "hologram_glitch", tint: colors.cyan, scale: 1.0, ttl: 0.3 },
    "dash:boost": { effect: "comet_trail", tint: colors.magenta, scale: 1.2, ttl: 0.25 },
    "obstacle:hit": { effect: "screen_border_glow", tint: colors.danger, scale: 1.0, ttl: 0.3, hitStopMs: 100, hitStopPriority: HitStopPriority.CRITICAL, shakeIntensity: 3.5, shakeDurationMs: 100 },
    "player:slide": { effect: "pixelfx_surface_skid", tint: colors.cyan, scale: 0.9, ttl: 0.2 },
    "platform:reversed": { effect: "pixelfx_mechanical_motion", tint: colors.green, scale: 0.85, ttl: 0.28 }
  },
  "vertical-shmup": {
    "weapon:muzzle": { effect: "pixelfx_muzzle", tint: colors.cyan, scale: 0.72, ttl: 0.16, family: "combat" },
    "enemy:destroyed": { effect: "pixelfx_explosion", tint: colors.warning, scale: 1.15, ttl: 0.38, family: "combat", shakeIntensity: 2.5, shakeDurationMs: 80 },
    "boss:telegraph": { effect: "pixelfx_critical_hit", tint: colors.danger, scale: 1.25, ttl: 0.34, family: "combat", telegraph: { effect: "pixelfx_target_warning", ttl: 0.16, scale: 0.95 } }
  }
} as const satisfies Record<SupportedGameId, Record<string, JuiceProfile>>;

/**
 * Strictly typed mapping of supported games to their valid semantic Juice event keys,
 * derived directly from JUICE_CATALOG.
 * @public
 */
export type GameJuiceEventMap = {
  [G in SupportedGameId]: keyof (typeof JUICE_CATALOG)[G];
};

export interface JuiceEventContext {
  x?: number;
  y?: number;
  rotation?: number;
  overrideTint?: string;
}

export class JuiceSpawner<TComponents extends CoreComponentRegistry = CoreComponentRegistry> {
  protected world: World<TComponents, any, any>;

  constructor(world: World<TComponents, any, any>) {
    this.world = world;
  }

  /**
   * Spawns a visual effect primitive with zero-allocation deferral during system ticks.
   * FR-1: High-level single-line API.
   */
  public spawn(effectName: SharedVFXPrimitiveName, options?: JuiceSpawnOptions): number | null {
    return this.spawnInternal(effectName, options, false);
  }

  /**
   * Rebuilds an ECS-backed effect during replay when its components participate
   * in authoritative World snapshots and deterministic hashes.
   */
  public spawnDeterministically(effectName: SharedVFXPrimitiveName, options?: JuiceSpawnOptions): number | null {
    return this.spawnInternal(effectName, options, true);
  }

  private createVisualEntity(
    effectName: SharedVFXPrimitiveName,
    options: JuiceSpawnOptions | undefined,
    state: JuiceWorldState,
    scale: number,
    ttlSeconds: number
  ): number {
    const isUpdating = this.world.isUpdating === true;
    const x = options?.x ?? 0;
    const y = options?.y ?? 0;

    const entity = isUpdating
      ? (() => {
          const id = this.world.reserveEntityId();
          this.world.getCommandBuffer().createEntity(id);
          return id;
        })()
      : this.world.createEntity();

    const addComp = (comp: unknown): void => {
      if (isUpdating) {
        const cmd = this.world.getCommandBuffer();
        Reflect.apply(cmd.addComponent, cmd, [entity, comp]);
      } else {
        Reflect.apply(this.world.addComponent, this.world, [entity, comp]);
      }
    };

    addComp({
      type: "Transform",
      x,
      y,
      rotation: options?.rotation ?? 0,
      scaleX: scale,
      scaleY: scale,
      worldX: x,
      worldY: y,
      worldRotation: options?.rotation ?? 0,
      worldScaleX: scale,
      worldScaleY: scale,
      dirty: true
    });

    const animDuration =
      typeof options?.animDuration === "number" &&
      Number.isFinite(options.animDuration) &&
      options.animDuration > 0
        ? options.animDuration
        : ttlSeconds;

    const renderComp: RenderComponent = {
      type: "Render",
      shape: effectName,
      size: 20 * scale,
      color: options?.tint,
      visible: true,
      opacity: state.lowStimulationMode ? 0.4 : 1.0,
      order: 100,
      rotation: 0,
      angularVelocity: 0,
      hitFlashFrames: 0,
      vfxAnimDuration: animDuration
    };

    if (options?.profile) {
      renderComp.vfxProfile = options.profile;
    }
    if (options?.family) {
      renderComp.vfxFamily = options.family;
    }
    if (effectName === "floating_text" && options?.text) {
      renderComp.text = options.text;
    }

    addComp(renderComp);

    addComp({
      type: "TTL",
      remaining: ttlSeconds,
      timeLeft: ttlSeconds
    });

    return entity;
  }

  private spawnInternal(
    effectName: SharedVFXPrimitiveName,
    options: JuiceSpawnOptions | undefined,
    replayDeterministicState: boolean
  ): number | null {
    const state = getJuiceState(this.world);

    // 1. Authoritative hit-stop changes simulation state, so replay it during rollback.
    if (options?.hitStopMs && options.hitStopMs > 0) {
      requestHitStop(this.world, options.hitStopMs, options.hitStopPriority ?? HitStopPriority.NORMAL);
    }

    // 2. Presentation admission boundary: suppress non-deterministic effects during rollback.
    if (this.world.isReSimulating && !replayDeterministicState) return null;

    const juiceLevel = state.juiceLevel ?? 1.0;

    // 3. Accessibility & intensity scaling (Low Stimulation disables shake & screen-filling FX).
    const scale = (options?.scale ?? 1.0) * juiceLevel;
    const ttlSeconds = (options?.ttl ?? 0.4) * Math.max(0.2, juiceLevel);

    if (options?.shakeIntensity && options.shakeIntensity > 0 && !state.lowStimulationMode) {
      const intensity = options.shakeIntensity * juiceLevel;
      const duration = (options.shakeDurationMs ?? 100) * juiceLevel;
      if (intensity > 0 && duration > 0) {
        Juice.shake(this.world, intensity, duration);
      }
    }

    if (effectName === "screen_border_glow") {
      // Border glow mutates world state or renders directly via background drawer
      return null;
    }

    // 4. Optional telegraph cue (suppressed in Low Stimulation mode & replay-only paths).
    if (options?.telegraph && !state.lowStimulationMode && !this.world.isReSimulating) {
      const telegraphScale = (options.telegraph.scale ?? 1.0) * scale;
      const telegraphTtl = (options.telegraph.ttl ?? 0.14) * Math.max(0.2, juiceLevel);
      this.createVisualEntity(
        options.telegraph.effect ?? "pixelfx_target_warning",
        {
          x: options.x,
          y: options.y,
          rotation: options.rotation,
          tint: options.tint,
          profile: options.profile,
          family: options.family
        },
        state,
        telegraphScale,
        telegraphTtl
      );
    }

    return this.createVisualEntity(effectName, options, state, scale, ttlSeconds);
  }

  /**
   * Triggers a semantic event mapped in `JuiceMap` for the specified game.
   * FR-4: Semantic per-game mapping.
   */
  public triggerEvent<G extends SupportedGameId>(gameId: G, eventName: GameJuiceEventMap[G], context?: JuiceEventContext): void {
    this.triggerMappedEvent(gameId, eventName, context, false);
  }

  /**
   * Replays a catalog effect whose ECS representation participates in World snapshots/hashes.
   */
  public triggerEventDeterministically<G extends SupportedGameId>(
    gameId: G,
    eventName: GameJuiceEventMap[G],
    context?: JuiceEventContext
  ): void {
    this.triggerMappedEvent(gameId, eventName, context, true);
  }

  private triggerMappedEvent<G extends SupportedGameId>(
    gameId: G,
    eventName: GameJuiceEventMap[G],
    context: { x?: number; y?: number; rotation?: number; overrideTint?: string } | undefined,
    replayDeterministicState: boolean
  ): void {
    const gameMap = JUICE_CATALOG[gameId] as Record<string, JuiceProfile> | undefined;
    if (!gameMap) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(`[JuiceOrchestrator] Missing catalog for game "${gameId}"`);
      }
      return;
    }

    const profile = gameMap[eventName as string] as JuiceProfile | undefined;
    if (!profile) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(
          `[JuiceOrchestrator] Missing profile for event "${String(eventName)}" in game "${gameId}"`
        );
      }
      return;
    }

    const options: JuiceSpawnOptions = {
      x: context?.x,
      y: context?.y,
      rotation: context?.rotation,
      tint: context?.overrideTint || profile.tint,
      scale: profile.scale,
      intensity: profile.intensity,
      ttl: profile.ttl,
      animDuration: profile.animDuration,
      text: profile.text,
      hitStopMs: profile.hitStopMs,
      hitStopPriority: profile.hitStopPriority,
      shakeIntensity: profile.shakeIntensity,
      shakeDurationMs: profile.shakeDurationMs,
      profile: profile.profile ?? this.resolveProfileId(),
      family: profile.family,
      telegraph: profile.telegraph
    };

    if (replayDeterministicState) {
      this.spawnDeterministically(profile.effect, options);
    } else {
      this.spawn(profile.effect, options);
    }
  }

  /**
   * Explosión visual inmediata (pool de partículas de presentación, sin
   * entidades ECS). Base: no-op (headless). La subclase de la app delega en
   * el pool visual del juego. Los callers deben suprimirla en re-simulación.
   */
  public spawnVisualExplosion(_x: number, _y: number, _color: string, _intensity = 1.0): void {}

  protected resolveProfileId(): VFXVisualProfileId | undefined {
    const resolver = this.world.getResource<JuiceProfileResolver>(JUICE_PROFILE_RESOLVER_RESOURCE);
    return resolver ? resolver() : undefined;
  }

  /**
   * Configures global JuiceLevel (0% - 150%) and Low-Stimulation accessibility mode.
   * FR-6: Global accessibility & scaling.
   */
  public setJuiceLevel(level: number, lowStimulationMode = false): void {
    const state = getJuiceState(this.world);
    state.juiceLevel = Math.max(0, Math.min(1.5, level));
    state.lowStimulationMode = lowStimulationMode || level === 0;
  }

  /**
   * Gets current VFX World State settings.
   */
  public getState(): JuiceWorldState {
    return getJuiceState(this.world);
  }
}

/** Clave del recurso opcional con una instancia de spawner registrada por la app. */
export const JUICE_SPAWNER_RESOURCE = "JuiceSpawner";

const spawnerByWorld = new WeakMap<object, JuiceSpawner<any>>();

/**
 * Devuelve el spawner de juice del mundo: la instancia registrada por la app
 * (subclase con perfil VFX) si existe, o una instancia base cacheada por mundo.
 * Seguro en servidor headless: sin resolver de perfil, aplica hit-stop del
 * catálogo y crea las entidades ECS deterministas igual que el cliente.
 */
export function getJuiceSpawner<TComponents extends CoreComponentRegistry = CoreComponentRegistry>(
  world: World<TComponents, any, any>,
): JuiceSpawner<TComponents> {
  const registered = world.getResource<JuiceSpawner<TComponents>>(JUICE_SPAWNER_RESOURCE);
  if (registered) return registered;
  let spawner = spawnerByWorld.get(world as object) as JuiceSpawner<TComponents> | undefined;
  if (!spawner) {
    spawner = new JuiceSpawner<TComponents>(world);
    spawnerByWorld.set(world as object, spawner);
  }
  return spawner;
}
