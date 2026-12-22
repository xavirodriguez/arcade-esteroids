import {
  ProjectilePool,
  ProjectileParams,
  World,
  Entity
} from "@tiny-aster/core";
import {
  BasePooledComponents,
  createBasePooledComponents,
  unfreezePoolData,
  resetBasePooledComponents,
  initBasePooledComponents
} from "../pooling/PoolComponentHelpers";

export interface SharedParticlePoolConfig {
  poolId?: string;
  shape?: string;
  order?: number;
  isTrigger?: boolean;
}

/**
 * Reusable, high-performance particle pool across TinyAster games.
 * @public
 */
export class SharedParticlePool extends ProjectilePool<BasePooledComponents, ProjectileParams> {
  constructor(config: SharedParticlePoolConfig = {}) {
    const poolId = config.poolId ?? "ParticlePool";
    const shape = config.shape ?? "particle";
    const order = config.order ?? 10;
    const isTrigger = config.isTrigger ?? true;

    super({
      factory: () =>
        createBasePooledComponents({
          shape,
          order,
          isTrigger,
          poolId,
          colliderEnabled: false
        }),
      reset: (data) => {
        unfreezePoolData(data, ["position", "velocity", "render", "ttl"]);
        resetBasePooledComponents(data);
      },
      initializer: (data, p) => {
        unfreezePoolData(data, ["position", "velocity", "render", "collider", "ttl"]);
        initBasePooledComponents(data, p);
      }
    });
  }

  public override acquire(
    world: World,
    params: { x: number; y: number; vx?: number; dx?: number; vy?: number; dy?: number; size: number; color: string; ttl: number }
  ): Entity {
    const dx = params.dx ?? params.vx ?? 0;
    const dy = params.dy ?? params.vy ?? 0;
    return super.acquire(world, { x: params.x, y: params.y, dx, dy, size: params.size, color: params.color, ttl: params.ttl });
  }

  public acquireParticle(
    world: World,
    x: number,
    y: number,
    dx: number,
    dy: number,
    size: number,
    color: string,
    ttl: number
  ): Entity {
    return this.acquire(world, { x, y, dx, dy, size, color, ttl });
  }

  public clear(): void {}
}