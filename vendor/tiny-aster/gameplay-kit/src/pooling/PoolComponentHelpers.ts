import {
  TransformComponent,
  VelocityComponent,
  RenderComponent,
  ColliderComponent,
  ShapeType,
  CollisionEventsComponent,
  ReclaimableComponent,
  TTLComponent,
  ProjectileParams,
  ProjectileComponents
} from "@tiny-aster/core";

export interface BasePooledComponentOptions {
  shape: string;
  order: number;
  isTrigger: boolean;
  poolId: string;
  colliderEnabled: boolean;
  layer?: number;
  mask?: number;
}

/**
 * Base component set produced for every pooled projectile/particle.
 * Extends the canonical core ProjectileComponents with collisionEvents,
 * which the runtime factory always creates.
 * @public
 */
export interface BasePooledComponents extends ProjectileComponents {
  collisionEvents: CollisionEventsComponent;
}

/**
 * Component set a pooled entity carries inside `createProjectilePoolConfig`
 * hooks: the consumer's `TData` overlaid with the base components the shared
 * factory always creates.
 *
 * `collisionEvents` is optional here (required on {@link BasePooledComponents})
 * because consumer `TData` types — e.g. core's `ProjectileComponents` — may not
 * declare it, and under `strictFunctionTypes` the config hooks must remain
 * assignable to `PrefabConfig<TData, ...>` for any `TData`. Config hooks guard
 * `collisionEvents` at every use site.
 * @public
 */
export type PooledDataView<TData extends Record<string, unknown>> =
  TData & ProjectileComponents & { collisionEvents?: CollisionEventsComponent };

/**
 * Creates the shared base ECS component record for pooled particles and projectiles.
 *
 * Each component is declared as a typed const before assembly: `BasePooledComponents`
 * inherits the `Record<string, Component>` index signature from core's
 * `ProjectileComponents`, and TypeScript excess-property-checks freshly inlined
 * nested literals against that index signature (`satisfies` included), rejecting
 * every valid component field beyond `type`. Typed consts check each literal
 * against its own component interface and keep the assembled object non-fresh.
 */
export function createBasePooledComponents(
  options: BasePooledComponentOptions
): BasePooledComponents {
  const position: TransformComponent = {
    type: "Transform",
    x: 0,
    y: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    worldX: 0,
    worldY: 0,
    worldRotation: 0,
    worldScaleX: 1,
    worldScaleY: 1,
    dirty: false
  };

  const velocity: VelocityComponent = {
    type: "Velocity",
    vx: 0,
    vy: 0,
    angularVelocity: 0
  };

  const render: RenderComponent = {
    type: "Render",
    shape: options.shape,
    size: 0,
    color: "",
    rotation: 0,
    visible: true,
    opacity: 1,
    order: options.order,
    hitFlashFrames: 0,
    angularVelocity: 0
  };

  const collider: ColliderComponent = {
    type: "Collider",
    shape: { type: ShapeType.Circle, radius: 0 },
    layer: options.layer ?? 0,
    mask: options.mask ?? 0,
    offsetX: 0,
    offsetY: 0,
    isTrigger: options.isTrigger,
    enabled: options.colliderEnabled
  };

  const ttl: TTLComponent = {
    type: "TTL",
    remaining: 0,
    timeLeft: 0
  };

  const reclaimable: ReclaimableComponent = {
    type: "Reclaimable",
    poolId: options.poolId,
    poolName: options.poolId
  };

  const collisionEvents: CollisionEventsComponent = {
    type: "CollisionEvents",
    collisions: [],
    activeTriggers: [],
    triggersEntered: [],
    triggersExited: []
  };

  return { position, velocity, render, collider, ttl, reclaimable, collisionEvents };
}

/**
 * Shallow-clones any frozen component entries on a pooled entity before mutation.
 *
 * Unfrozen (or missing) entries are left untouched; frozen entries are replaced
 * by shallow clones so downstream resets can mutate them.
 */
export function unfreezePoolData<
  T extends Record<string, object | undefined>,
  K extends Extract<keyof T, string>
>(data: T, keys: readonly K[]): void {
  for (const key of keys) {
    const entry = data[key];
    if (entry && Object.isFrozen(entry)) {
      // No assertion needed: TS types the generic spread as assignable to T[K].
      data[key] = { ...entry };
    }
  }
}

/**
 * Resets common transform, velocity, and TTL fields on a pooled entity.
 *
 * Constrained to `ProjectileComponents` rather than `BasePooledComponents`
 * because `createProjectilePoolConfig` hooks pass `PooledDataView<TData>`,
 * whose `collisionEvents` is optional; this helper only touches
 * position/velocity/ttl fields.
 */
export function resetBasePooledComponents<T extends ProjectileComponents>(
  data: T
): void {
  data.position.x = 0;
  data.position.y = 0;
  data.position.worldX = 0;
  data.position.worldY = 0;
  data.position.dirty = true;

  data.velocity.vx = 0;
  data.velocity.vy = 0;

  data.ttl.remaining = 0;
  data.ttl.timeLeft = 0;
}

/**
 * Initializes common transform, velocity, render, and TTL fields on a pooled entity.
 *
 * Constrained to `ProjectileComponents` rather than `BasePooledComponents`
 * because `createProjectilePoolConfig` hooks pass `PooledDataView<TData>`,
 * whose `collisionEvents` is optional; this helper only touches
 * position/velocity/render/ttl fields.
 */
export function initBasePooledComponents<T extends ProjectileComponents>(
  data: T,
  params: ProjectileParams
): void {
  data.position.x = params.x;
  data.position.y = params.y;
  data.position.worldX = params.x;
  data.position.worldY = params.y;
  data.position.dirty = true;

  data.velocity.vx = params.dx;
  data.velocity.vy = params.dy;

  data.render.size = params.size;
  data.render.color = params.color;

  data.ttl.remaining = params.ttl;
  data.ttl.timeLeft = params.ttl;
}