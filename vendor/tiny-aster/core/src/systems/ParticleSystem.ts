import { System } from "../ecs/System";
import { World, BlueprintRegistryMap } from "../ecs/World";
import { EventRegistry } from "../events/EventBus";
import { ParticleEmitterComponent, ParticleEmitterConfig, Entity, CoreComponentRegistry } from "../ecs/CoreComponents";
import { createDeferredEntity } from "../ecs/EntityHelpers";
import { asCoreWorld } from "../utils/guards";

/**  
 * Shape of the params passed to the particle pool's `acquire()` on each spawn.  
 * @public  
 */  
export interface ParticleParams {
  /** Spawn X coordinate in world space. */
  x: number;
  /** Spawn Y coordinate in world space. */
  y: number;
  /** Initial horizontal velocity vector component. */
  vx: number;
  /** Initial vertical velocity vector component. */
  vy: number;
  /** Particle size in pixels. */
  size: number;
  /** Render color string. */
  color: string;
  /** Particle lifetime duration in seconds. */
  ttl: number;
}

/**  
 * Minimal pooling contract this system depends on.
 * @public  
 */  
export interface IPrefabPool<TParams> {
    acquire(world: World, params: TParams): Entity;
}

/**  
 * Simulation-side driver for `ParticleEmitter` components.
 * @public  
 */  
export class ParticleSystem extends System<CoreComponentRegistry> {
  public override runsWhileFrozen = true;
  private particlePool: IPrefabPool<ParticleParams>;

  constructor(particlePool: IPrefabPool<ParticleParams>) {
    super();
    this.particlePool = particlePool;
  }

  public update(world: World<CoreComponentRegistry>, deltaTime: number): void {
    if (world.isReSimulating) return;
    if (world.getResource("IsPaused") === true) return;

    const emitters = world.query("ParticleEmitter");
    const len = emitters.length;

    for (let i = 0; i < len; i++) {
      const entity = emitters[i];

      const node = world.getComponent(entity, "SpatialNode");
      if (node && node.active === false) continue;

      const emitterCheck = world.getComponent(entity, "ParticleEmitter");
      if (!emitterCheck || !emitterCheck.active) continue;

      const emitter = world.getMutableComponent(entity, "ParticleEmitter")!;
      const config = emitter.config;

      if (emitter.elapsed === 0 && config.burst) {
        for (let j = 0; j < config.count; j++) {
          this.spawnParticle(world, config);
        }
        if (!config.loop && config.rate === 0) {
          emitter.active = false;
        }
      }

      if (config.rate > 0) {
        emitter.elapsed += deltaTime;
        const particlesToSpawn = Math.floor(emitter.elapsed * config.rate);
        for (let j = 0; j < particlesToSpawn; j++) {
          this.spawnParticle(world, config);
        }
        emitter.elapsed %= (1 / config.rate);
      } else {
        emitter.elapsed += deltaTime;
      }
    }
  }

  public emit<
    TComponents extends CoreComponentRegistry = CoreComponentRegistry,
    TEvents extends EventRegistry = EventRegistry,
    TBlueprints extends BlueprintRegistryMap<TComponents> = BlueprintRegistryMap<TComponents>
  >(world: World<TComponents, TEvents, TBlueprints>, config: ParticleEmitterConfig): Entity {
    return createEmitter(world, config);
  }

  private spawnParticle(world: World<CoreComponentRegistry>, config: ParticleEmitterConfig): void {
    const renderRandom = world.renderRandom;

    const angleRange = config.angle || [0, 360];
    const angle = renderRandom.nextRange(angleRange[0], angleRange[1]) * (Math.PI / 180);

    const speedRange = config.speed || [0, 100];
    const speed = renderRandom.nextRange(speedRange[0], speedRange[1]);

    const lifetimeRange = config.lifetime || [1, 1];
    const lifetime = renderRandom.nextRange(lifetimeRange[0], lifetimeRange[1]);

    const sizeRange = config.size || [1, 1];
    const size = renderRandom.nextRange(sizeRange[0], sizeRange[1]);

    let color = "white";
    if (config.color) {
        if (Array.isArray(config.color)) {
            color = config.color[renderRandom.nextInt(0, config.color.length)];
        } else {
            color = config.color;
        }
    }

    let x = config.x;
    let y = config.y;

    if (config.position) {
        if (Array.isArray(config.position)) {
             x += renderRandom.nextRange(config.position[0], config.position[2]);
             y += renderRandom.nextRange(config.position[1], config.position[3]);
        } else {
             x += config.position.x;
             y += config.position.y;
        }
    }

    this.particlePool.acquire(world, {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size,
      color,
      ttl: lifetime,
    });
  }
}

export function createEmitter<
  TComponents extends CoreComponentRegistry = CoreComponentRegistry,
  TEvents extends EventRegistry = EventRegistry,
  TBlueprints extends BlueprintRegistryMap<TComponents> = BlueprintRegistryMap<TComponents>
>(world: World<TComponents, TEvents, TBlueprints>, config: ParticleEmitterConfig): Entity {
  const component = {
    type: "ParticleEmitter",
    config,
    active: true,
    elapsed: 0,
  } as ParticleEmitterComponent;

  const { entity, add } = createDeferredEntity(asCoreWorld(world));
  add(component);
  return entity;
}
