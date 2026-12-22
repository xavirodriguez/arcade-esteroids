import { Juice, type World, type CoreComponentRegistry, type EventRegistry, type BlueprintRegistryMap } from "@tiny-aster/core";
import { colors } from "../theme/colors";
import { getJuiceState } from "./JuiceSpawner";

/**
 * Perfiles de explosión por capas (datos puros) + spawn determinista de
 * entidades ECS (Transform/Render/TTL) que participan en snapshots/hashes.
 *
 * Movido desde la capa de rendering compartida de la app a gameplay-kit
 * (Fase 2.3 WP-A) para que la simulación pueda spawnear explosiones en
 * servidor headless ejecutando EXACTAMENTE las mismas llamadas a
 * `world.renderRandom` y creando las mismas entidades que antes.
 */

export type ExplosionType = "small" | "enemy" | "alien" | "tech" | "boss" | "ship";

export interface ExplosionProfile {
  type: ExplosionType;
  colorSequence: readonly string[];
  maxRadius: number;
  particleCount: number;
  durationMs: number;
  hasShockwave: boolean;
  hasConcentricRings: boolean;
  residualGlow: boolean;
}

export const EXPLOSION_PROFILES: Record<ExplosionType, ExplosionProfile> = {
  small: {
    type: "small",
    colorSequence: [colors.white, colors.yellow, colors.orange],
    maxRadius: 20,
    particleCount: 8,
    durationMs: 300,
    hasShockwave: false,
    hasConcentricRings: false,
    residualGlow: false
  },
  enemy: {
    type: "enemy",
    colorSequence: [colors.white, colors.yellow, colors.orange, colors.red],
    maxRadius: 40,
    particleCount: 16,
    durationMs: 450,
    hasShockwave: true,
    hasConcentricRings: false,
    residualGlow: true
  },
  alien: {
    type: "alien",
    colorSequence: [colors.white, colors.pink, colors.violetDark, colors.purple],
    maxRadius: 45,
    particleCount: 20,
    durationMs: 500,
    hasShockwave: true,
    hasConcentricRings: false,
    residualGlow: true
  },
  tech: {
    type: "tech",
    colorSequence: [colors.white, colors.cyan, colors.blueLight, colors.purple],
    maxRadius: 38,
    particleCount: 18,
    durationMs: 450,
    hasShockwave: true,
    hasConcentricRings: true,
    residualGlow: true
  },
  boss: {
    type: "boss",
    colorSequence: [colors.white, colors.yellow, colors.orange, colors.pink, colors.red],
    maxRadius: 90,
    particleCount: 40,
    durationMs: 800,
    hasShockwave: true,
    hasConcentricRings: true,
    residualGlow: true
  },
  ship: {
    type: "ship",
    colorSequence: [colors.cyan, colors.orange, colors.white],
    maxRadius: 50,
    particleCount: 24,
    durationMs: 600,
    hasShockwave: true,
    hasConcentricRings: false,
    residualGlow: true
  }
};

export interface LayeredExplosionOptions {
  type?: ExplosionType;
  color?: string;
  scale?: number;
  shakeIntensity?: number;
  shakeDuration?: number;
}

type ParticlePoolLike<
  TComponents extends CoreComponentRegistry,
  TEvents extends EventRegistry,
  TBlueprints extends BlueprintRegistryMap<TComponents>
> = {
  acquire: (
    world: World<TComponents, TEvents, TBlueprints>,
    params: { x: number; y: number; dx?: number; dy?: number; vx?: number; vy?: number; size: number; color: string; ttl: number },
  ) => number;
};

/**
 * Spawns a multi-layered explosion visual effect with structured timings:
 * Core Flash (0.08s) -> Shockwave Ring -> Particle Burst & Debris Shards -> Screen Shake
 *
 * Réplica fiel de la implementación original de la app: mismo consumo de
 * `world.renderRandom` y mismas entidades/componentes (determinismo).
 */
export function spawnLayeredExplosion<
  TComponents extends CoreComponentRegistry = CoreComponentRegistry,
  TEvents extends EventRegistry = EventRegistry,
  TBlueprints extends BlueprintRegistryMap<TComponents> = BlueprintRegistryMap<TComponents>
>(
  world: World<TComponents, TEvents, TBlueprints>,
  x: number,
  y: number,
  options?: LayeredExplosionOptions
): void {
  const state = getJuiceState(world);

  const type = options?.type ?? "enemy";
  const profile = EXPLOSION_PROFILES[type];
  const juiceScale = state.juiceLevel ?? 1.0;
  const scale = (options?.scale ?? 1.0) * juiceScale;
  const size = profile.maxRadius * scale;
  const coreWorld = world;
  const isUpdating = coreWorld.isUpdating === true;

  const createEntity = (): number => {
    if (isUpdating) {
      const id = coreWorld.reserveEntityId();
      coreWorld.getCommandBuffer().createEntity(id);
      return id;
    }
    return coreWorld.createEntity();
  };

  const addComp = (entity: number, comp: unknown): void => {
    if (isUpdating) {
      coreWorld.getCommandBuffer().addComponent(entity, comp as Parameters<typeof coreWorld.addComponent>[1]);
    } else {
      coreWorld.addComponent(entity, comp as Parameters<typeof coreWorld.addComponent>[1]);
    }
  };

  const addTransform = (entity: number): void => {
    addComp(entity, {
      type: "Transform",
      x,
      y,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      worldX: x,
      worldY: y,
      worldRotation: 0,
      worldScaleX: 1,
      worldScaleY: 1,
      dirty: true
    });
  };

  // Layer 1: Core Flash entity (suppressed in Low Stimulation mode)
  if (!state.lowStimulationMode) {
    const flashEntity = createEntity();
    addTransform(flashEntity);
    addComp(flashEntity, {
      type: "Render",
      shape: "shield_bubble",
      size: size * 0.8,
      color: options?.color ?? profile.colorSequence[0],
      visible: true,
      opacity: 1,
      order: 10,
      rotation: 0,
      angularVelocity: 0,
      hitFlashFrames: 0
    });
    addComp(flashEntity, {
      type: "TTL",
      remaining: 0.08,
      timeLeft: 0.08
    });
  }

  // Layer 2: Shockwave Ring
  if (profile.hasShockwave) {
    const shockEntity = createEntity();
    addTransform(shockEntity);
    addComp(shockEntity, {
      type: "Render",
      shape: "shockwave",
      size: size * 1.2,
      color: options?.color ?? profile.colorSequence[1] ?? profile.colorSequence[0],
      visible: true,
      opacity: 1,
      order: 9,
      rotation: 0,
      angularVelocity: 0,
      hitFlashFrames: 0
    });
    addComp(shockEntity, {
      type: "TTL",
      remaining: profile.durationMs / 1000,
      timeLeft: profile.durationMs / 1000
    });
  }

  // Layer 3 & 4: Particle Burst & Debris Shards
  const particlePool = world.getResource<unknown>("ParticlePool") as ParticlePoolLike<TComponents, TEvents, TBlueprints> | undefined;
  if (particlePool) {
    const rng = world.renderRandom;
    const count = Math.round(profile.particleCount * juiceScale);
    const burstColors = profile.colorSequence;

    for (let i = 0; i < count; i++) {
      const angle = rng.next() * Math.PI * 2;
      const speed = rng.nextRange(50, 180) * scale;
      const px = x + (rng.next() - 0.5) * 6;
      const py = y + (rng.next() - 0.5) * 6;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      const pColor = options?.color ?? burstColors[rng.nextInt(0, burstColors.length)];
      const pSize = rng.nextRange(1.5, 4.5) * scale;
      const ttl = rng.nextRange(0.2, profile.durationMs / 1000);
      particlePool.acquire(world, { x: px, y: py, dx: vx, dy: vy, size: pSize, color: pColor, ttl });
    }
  }

  // Layer 5: Screen Shake (suppressed in Low Stimulation Mode)
  if (!state.lowStimulationMode) {
    const intensity = (options?.shakeIntensity ?? (type === "boss" ? 6.0 : type === "ship" ? 5.0 : 2.5)) * juiceScale;
    const duration = (options?.shakeDuration ?? (type === "boss" ? 200 : 100)) * juiceScale;
    if (intensity > 0 && duration > 0) {
      Juice.shake(coreWorld, intensity, duration);
    }
  }
}
