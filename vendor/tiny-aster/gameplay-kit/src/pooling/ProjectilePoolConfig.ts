import {
  CircleShape,
  ShapeType,
  ProjectileParams,
  ProjectileComponents,
  BoundaryComponent,
  World,
  Entity
} from "@tiny-aster/core";
import { DamageComponent, FactionComponent } from "../combat";
import {
  createBasePooledComponents,
  unfreezePoolData,
  resetBasePooledComponents,
  initBasePooledComponents,
  PooledDataView,
  BasePooledComponents
} from "./PoolComponentHelpers";

/**
 * Concrete component set the shared factory builds for every pooled projectile:
 * the base pooled component set ({@link BasePooledComponents}) plus damage and
 * faction, and the optional bullet/boundary descriptors the factory attaches only
 * when `bulletType`/`boundary` are configured.
 *
 * Declared as an intersection type alias (not an interface extending
 * `BasePooledComponents`) because the inherited `Record<string, Component>` index
 * signature rejects optional properties (their `| undefined` would violate the
 * index signature, TS2411).
 *
 * Consumers whose pooled data declares `bullet`/`boundary` as required, or adds
 * further components (trail, graze state, ...), supply their own `TData`; the
 * factory's single `as TData` merge at the generic boundary is safe because the
 * runtime object always carries this full factory component set.
 * @public
 */
export type ProjectileFactoryComponents = BasePooledComponents & {
  damage: DamageComponent;
  faction: FactionComponent;
  bullet?: { type: string };
  boundary?: BoundaryComponent;
};

export interface ProjectilePoolConfigDefaults<
  TParams extends ProjectileParams = ProjectileParams,
  TData extends ProjectileComponents = ProjectileComponents
> {
  shape: string;
  layer: number;
  mask: number;
  poolId: string;
  damageCategory: string;
  faction: "player" | "enemy";
  isTrigger?: boolean;
  order?: number;
  bulletType?: string;
  boundary?: BoundaryComponent;
  extraComponents?: (data: TData, params: TParams, world: World, entity: Entity) => void;
  resetExtraComponents?: (data: TData) => void;
}

/**
 * Creates a reusable ProjectilePool configuration object for initializing standard arcade projectiles.
 *
 * @param defaults - Projectile configuration options.
 * @returns Object with factory, reset, and initializer hooks for `ProjectilePool`.
 * @public
 */
export function createProjectilePoolConfig<
  TParams extends ProjectileParams = ProjectileParams,
  TData extends ProjectileComponents = ProjectileComponents
>(
  defaults: ProjectilePoolConfigDefaults<TParams, TData>
) {
  const isTrigger = defaults.isTrigger ?? false;
  const order = defaults.order ?? 2;

  return {
    factory: () => {
      // Each component is a typed const so the assembled object is non-fresh:
      // inline literals under ProjectileFactoryComponents' inherited
      // `Record<string, Component>` index signature would be excess-property
      // checked (see PoolComponentHelpers.createBasePooledComponents).
      const damage: DamageComponent = {
        type: "Damage",
        amount: 1,
        category: defaults.damageCategory,
        friendlyFire: false,
        consumption: "destroy-entity"
      };
      const faction: FactionComponent = {
        type: "Faction",
        faction: defaults.faction,
        value: defaults.faction
      };

      const base: ProjectileFactoryComponents = {
        ...createBasePooledComponents({
          shape: defaults.shape,
          order,
          isTrigger,
          poolId: defaults.poolId,
          colliderEnabled: true,
          layer: defaults.layer,
          mask: defaults.mask
        }),
        damage,
        faction
      };

      if (defaults.bulletType) {
        base.bullet = { type: defaults.bulletType };
      }
      if (defaults.boundary) {
        base.boundary = { ...defaults.boundary };
      }

      // Widen to the TData constraint first (plain assignment — ProjectileFactoryComponents
      // is assignable to ProjectileComponents). A direct `base as TData` is rejected
      // (TS2352) because TData could be instantiated with a different subtype of
      // ProjectileComponents; widening to the constraint makes the merge below an
      // overlap-checked cast.
      const pooled: ProjectileComponents = base;

      // Generic-boundary merge (the single allowed assertion in this file — a
      // targeted single-type merge, never a blanket cast): the runtime object
      // always contains the full factory component set (base + damage + faction +
      // optional bullet/boundary), but a consumer's TData may declare some of those
      // fields as required or add further components, so TypeScript cannot prove
      // assignability for an arbitrary `TData extends ProjectileComponents`.
      // Consumers needing extra creation-time components (e.g. asteroids'
      // bullet/trail) wrap this factory.
      return pooled as TData;
    },

    reset: (data: PooledDataView<TData>) => {
      unfreezePoolData(data, ["position", "velocity", "render", "collider", "ttl", "bullet", "boundary"]);
      resetBasePooledComponents(data);

      data.position.rotation = 0;
      data.position.worldRotation = 0;
      data.velocity.angularVelocity = 0;

      data.render.shape = defaults.shape;
      data.render.size = 0;
      data.render.color = "";
      data.render.rotation = 0;
      data.render.visible = true;
      data.render.opacity = 1;

      if (data.collisionEvents) {
        data.collisionEvents.collisions.length = 0;
        data.collisionEvents.activeTriggers.length = 0;
        data.collisionEvents.triggersEntered.length = 0;
        data.collisionEvents.triggersExited.length = 0;
      }

      if (defaults.resetExtraComponents) {
        defaults.resetExtraComponents(data);
      }
    },

    initializer: (data: PooledDataView<TData>, p: TParams, world: World, entity: Entity) => {
      unfreezePoolData(data, ["position", "velocity", "render", "collider", "ttl", "bullet", "boundary"]);
      initBasePooledComponents(data, p);

      data.render.visible = true;
      data.render.opacity = 1;

      if (data.collider.shape.type === ShapeType.Circle) {
        (data.collider.shape as CircleShape).radius = p.size;
      }

      if (defaults.extraComponents) {
        defaults.extraComponents(data, p, world, entity);
      }
    }
  };
}
