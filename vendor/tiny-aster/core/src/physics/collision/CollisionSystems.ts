import { World } from "../../ecs/World";
import { System } from "../../ecs/System";
import { ComponentRegistry } from "../../ecs/Component";
import { Entity } from "../../ecs/Entity";
import { CollisionManifold } from "./CollisionTypes";
import { BroadPhase, BroadPhaseScratch } from "./BroadPhase";
import { NarrowPhase } from "./NarrowPhase";
import { CoreComponentRegistry, CollisionEventsComponent } from "../../ecs/CoreComponents";
import { ShapeType } from "../shapes/Shapes";
import { SpatialCullingSystem } from "../../systems/SpatialCullingSystem";
import { toShapeDefinition } from "../utils/ColliderShapeUtils";
import { asCoreWorld } from "../../utils/guards";

/**
 * Signature for a callback invoked when a physical collision occurs between two entities.
 * @public
 */
export type CollisionCallback<
  TRegistry extends ComponentRegistry = CoreComponentRegistry
> = (
  world: World<TRegistry>,
  entityA: Entity,
  entityB: Entity,
  manifold: CollisionManifold
) => void;

/**
 * Signature for a callback invoked when a trigger boundary is entered or exited.
 * @public
 */
export type TriggerCallback<
  TRegistry extends ComponentRegistry = CoreComponentRegistry
> = (world: World<TRegistry>, entityA: Entity, entityB: Entity) => void;

interface ResolvedCollider {
  shape: import("../shapes/Shapes").Shape;
  layer: number;
  mask: number;
  enabled: boolean;
  isTrigger: boolean;
  offsetX: number;
  offsetY: number;
}

function createResolvedColliderScratch(): ResolvedCollider {
  return {
    shape: null!,
    layer: 0,
    mask: 0,
    enabled: false,
    isTrigger: false,
    offsetX: 0,
    offsetY: 0
  };
}

function resolveEntityCollider(
  world: World<CoreComponentRegistry>,
  entity: Entity,
  out: ResolvedCollider
): boolean {
  const collider = world.getComponent(entity, "Collider");
  if (collider) {
    out.shape = collider.shape;
    out.layer = collider.layer;
    out.mask = collider.mask;
    out.enabled = collider.enabled;
    out.isTrigger = collider.isTrigger;
    out.offsetX = collider.offsetX ?? 0;
    out.offsetY = collider.offsetY ?? 0;
    return true;
  }
  const collider2D = world.getComponent(entity, "Collider2D");
  if (collider2D) {
    out.shape = toShapeDefinition(collider2D);
    out.layer = collider2D.layer;
    out.mask = collider2D.mask;
    out.enabled = collider2D.enabled;
    out.isTrigger = collider2D.isTrigger;
    out.offsetX = collider2D.offsetX ?? 0;
    out.offsetY = collider2D.offsetY ?? 0;
    return true;
  }
  return false;
}

function shouldCollideLayers(
  layerA: number,
  maskB: number,
  layerB: number,
  maskA: number
): boolean {
  return (layerA & maskB) !== 0 && (layerB & maskA) !== 0;
}

/**
 * Detects and resolves 2D collisions between entities using a broad-phase / narrow-phase pipeline.
 *
 * @remarks
 * **Reconstructible Cache Contract ("Reconstructible in 1 tick")**:
 * Internal fields `activePairs`, `currentFramePairs`, `candidateEntities`, `tempQuery`, `seenEntities`, and `broadPhaseScratch`
 * are ephemeral scratch buffers and transient tracking sets used strictly for frame-local contact evaluation.
 * They are deliberately excluded from `WorldSnapshot` state serialization.
 * Following a `world.restore(snapshot)` call, `CollisionSystem2D` completely clears and rebuilds these transient
 * scratch structures within a single update tick using canonical entity component state (`Transform`, `Collider`, `CollisionEvents`),
 * producing identical contact manifolds and state hashes between restored and fresh worlds.
 *
 * @public
 */
export class CollisionSystem2D<
  TRegistry extends CoreComponentRegistry = CoreComponentRegistry
> extends System<TRegistry> {
  private onCollisionCallbacks: CollisionCallback<TRegistry>[] = [];
  private onTriggerEnterCallbacks: TriggerCallback<TRegistry>[] = [];
  private onTriggerExitCallbacks: TriggerCallback<TRegistry>[] = [];
  private activePairs = new Set<number>();
  private currentFramePairs = new Set<number>();
  private scratchColA: ResolvedCollider = createResolvedColliderScratch();
  private scratchColB: ResolvedCollider = createResolvedColliderScratch();
  private candidateEntities: Entity[] | null = null;
  private tempQuery: Entity[] = [];
  private seenEntities = new Set<Entity>();
  private broadPhaseScratch: BroadPhaseScratch = BroadPhase.createScratch();

  public onCollision(callback: CollisionCallback<TRegistry>): () => void {
    this.onCollisionCallbacks.push(callback);
    return () => {
      this.onCollisionCallbacks = this.onCollisionCallbacks.filter(cb => cb !== callback);
    };
  }

  public onTriggerEnter(callback: TriggerCallback<TRegistry>): () => void {
    this.onTriggerEnterCallbacks.push(callback);
    return () => {
      this.onTriggerEnterCallbacks = this.onTriggerEnterCallbacks.filter(cb => cb !== callback);
    };
  }

  public onTriggerExit(callback: TriggerCallback<TRegistry>): () => void {
    this.onTriggerExitCallbacks.push(callback);
    return () => {
      this.onTriggerExitCallbacks = this.onTriggerExitCallbacks.filter(cb => cb !== callback);
    };
  }

  public override dispose(): void {
    this.onCollisionCallbacks = [];
    this.onTriggerEnterCallbacks = [];
    this.onTriggerExitCallbacks = [];
    this.activePairs.clear();
  }

  public setCandidates(entities: Entity[] | null): void {
    this.candidateEntities = entities;
  }

  public update(
    world: World<TRegistry>,
    _deltaTime: number,
    candidatesOverride?: Entity[]
  ): void {
    if (world.getResource("IsPaused") === true) return;

    const w = asCoreWorld(world);
    const resourceCandidates = world.getResource<Entity[]>("SpatialCullingCandidates");
    const candidatesInput =
      candidatesOverride !== undefined ? candidatesOverride : this.candidateEntities;
    let candidatesList: ReadonlyArray<Entity> | null =
      candidatesInput !== null
        ? candidatesInput
        : resourceCandidates !== undefined
          ? resourceCandidates
          : null;

    if (candidatesList === null && world.getResource("SpatialCullingEnabled") === true) {
      const margin = world.getResource<number>("SpatialCullingMargin") ?? 100;
      const entities = w.query("Transform", "Collider");
      candidatesList = SpatialCullingSystem.filterInViewport(world, entities, margin);
    }

    let query: ReadonlyArray<Entity>;
    if (candidatesList !== null) {
      this.tempQuery.length = 0;
      const len = candidatesList.length;
      for (let i = 0; i < len; i++) {
        const entity = candidatesList[i];
        if (w.hasComponent(entity, "Transform") && this.hasAnyCollider(w, entity)) {
          this.tempQuery.push(entity);
        }
      }
      query = this.tempQuery;
    } else {
      const withCollider = w.query("Transform", "Collider");
      const withCollider2D = w.query("Transform", "Collider2D");
      this.tempQuery.length = 0;
      this.seenEntities.clear();
      for (let i = 0; i < withCollider.length; i++) {
        const e = withCollider[i];
        if (!this.seenEntities.has(e)) {
          this.seenEntities.add(e);
          this.tempQuery.push(e);
        }
      }
      for (let i = 0; i < withCollider2D.length; i++) {
        const e = withCollider2D[i];
        if (!this.seenEntities.has(e)) {
          this.seenEntities.add(e);
          this.tempQuery.push(e);
        }
      }
      query = this.tempQuery;
    }

    this.currentFramePairs.clear();

    const eventQuery = w.query("CollisionEvents");
    const eqLen = eventQuery.length;
    for (let i = 0; i < eqLen; i++) {
      const entity = eventQuery[i];
      const component = w.getComponent(entity, "CollisionEvents") as CollisionEventsComponent | undefined;
      if (component) {
        if (component.activeTriggers.length > 0) {
          for (let j = 0; j < component.activeTriggers.length; j++) {
            const other = component.activeTriggers[j];
            if (w.isAlive(other)) {
              this.activePairs.add(this.getPairId(entity, other));
            }
          }
        }
        if (
          component.collisions.length > 0 ||
          component.triggersEntered.length > 0 ||
          component.triggersExited.length > 0
        ) {
          component.collisions.length = 0;
          component.triggersEntered.length = 0;
          component.triggersExited.length = 0;
        }
      }
    }

    const broadPhasePairs = BroadPhase.sweepAndPrune(query, w, this.broadPhaseScratch);
    const bpLen = broadPhasePairs.length;
    for (let i = 0; i < bpLen; i++) {
      const [entityA, entityB] = broadPhasePairs[i];
      if (!resolveEntityCollider(w, entityA, this.scratchColA)) continue;
      if (!resolveEntityCollider(w, entityB, this.scratchColB)) continue;
      const colA = this.scratchColA;
      const colB = this.scratchColB;

      if (!colA.enabled || !colB.enabled) continue;
      if (!shouldCollideLayers(colA.layer, colB.mask, colB.layer, colA.mask)) continue;

      const transA = w.getComponent(entityA, "Transform")!;
      const transB = w.getComponent(entityB, "Transform")!;
      const manifold = NarrowPhase.test(
        colA.shape,
        (transA.worldX ?? transA.x) + (colA.offsetX ?? 0),
        (transA.worldY ?? transA.y) + (colA.offsetY ?? 0),
        transA.worldRotation ?? transA.rotation,
        colB.shape,
        (transB.worldX ?? transB.x) + (colB.offsetX ?? 0),
        (transB.worldY ?? transB.y) + (colB.offsetY ?? 0),
        transB.worldRotation ?? transB.rotation
      );

      if (manifold.colliding) {
        const pairId = this.getPairId(entityA, entityB);
        this.currentFramePairs.add(pairId);

        if (colA.isTrigger || colB.isTrigger) {
          if (!this.activePairs.has(pairId)) {
            this.onTriggerEnterCallbacks.forEach(cb => cb(world, entityA, entityB));
            this.notifyTriggerEvent(w, entityA, entityB, "enter");
          }
        } else {
          this.onCollisionCallbacks.forEach(cb => cb(world, entityA, entityB, manifold));
          this.notifyCollisionEvent(w, entityA, entityB, manifold);
        }
      }
    }

    for (const pairId of this.activePairs) {
      if (!this.currentFramePairs.has(pairId)) {
        const idA = Math.floor(pairId / 0x100000000);
        const idB = pairId - idA * 0x100000000;
        this.onTriggerExitCallbacks.forEach(cb => cb(world, idA, idB));
        this.notifyTriggerEvent(w, idA, idB, "exit");
      }
    }
    this.activePairs.clear();
    for (const pair of this.currentFramePairs) {
      this.activePairs.add(pair);
    }
  }

  private hasAnyCollider(world: World<CoreComponentRegistry>, entity: Entity): boolean {
    return world.hasComponent(entity, "Collider") || world.hasComponent(entity, "Collider2D");
  }

  private shouldCollide(
    layerA: number,
    maskB: number,
    layerB: number,
    maskA: number
  ): boolean {
    return shouldCollideLayers(layerA, maskB, layerB, maskA);
  }

  private getPairId(a: Entity, b: Entity): number {
    return a < b ? a * 0x100000000 + b : b * 0x100000000 + a;
  }

  private notifyCollisionEvent(
    world: World<CoreComponentRegistry>,
    a: Entity,
    b: Entity,
    manifold: CollisionManifold
  ): void {
    this.addCollisionToComponent(world, a, b, manifold, false);
    this.addCollisionToComponent(world, b, a, manifold, true);
  }

  private addCollisionToComponent(
    world: World<CoreComponentRegistry>,
    entity: Entity,
    other: Entity,
    manifold: CollisionManifold,
    flipNormal: boolean
  ): void {
    const eComp = world.getComponent(entity, "CollisionEvents") as CollisionEventsComponent | undefined;
    if (eComp) {
      eComp.collisions.push({
        otherEntity: other,
        normalX: flipNormal ? -manifold.normalX : manifold.normalX,
        normalY: flipNormal ? -manifold.normalY : manifold.normalY,
        depth: manifold.depth,
        contactPoints: manifold.contactPoints
      });
    }
  }

  private notifyTriggerEvent(
    world: World<CoreComponentRegistry>,
    a: Entity,
    b: Entity,
    phase: "enter" | "exit"
  ): void {
    this.addTriggerToComponent(world, a, b, phase);
    this.addTriggerToComponent(world, b, a, phase);
  }

  private addTriggerToComponent(
    world: World<CoreComponentRegistry>,
    entity: Entity,
    other: Entity,
    phase: "enter" | "exit"
  ): void {
    const eComp = world.getComponent(entity, "CollisionEvents") as CollisionEventsComponent | undefined;
    if (eComp) {
      if (phase === "enter") {
        eComp.triggersEntered.push(other);
        if (!eComp.activeTriggers.includes(other)) {
          eComp.activeTriggers.push(other);
        }
      } else {
        eComp.triggersExited.push(other);
        const idx = eComp.activeTriggers.indexOf(other);
        if (idx !== -1) {
          eComp.activeTriggers.splice(idx, 1);
        }
      }
    }
  }
}

/**
 * Continuous Collision Detection system for fast-moving entities.
 *
 * @remarks
 * **Reconstructible Cache Contract ("Reconstructible in 1 tick")**:
 * Fields `candidateEntities`, `_cachedQueryArray`, and `_cachedCollidablesArray` are ephemeral query buffers used
 * for raycast allocation reduction during high-velocity updates. They are un-serialized transient caches.
 * Upon `world.restore()`, these scratch arrays are re-populated on the next frame update based on active `Velocity`
 * and `Collider` components without affecting state determinism.
 *
 * @public
 */
export class CCDSystem<
  TRegistry extends CoreComponentRegistry = CoreComponentRegistry
> extends System<TRegistry> {
  private candidateEntities: Entity[] | null = null;
  private _cachedQueryArray: Entity[] = [];
  private _cachedCollidablesArray: Entity[] = [];
  private scratchColA: ResolvedCollider = createResolvedColliderScratch();
  private scratchColB: ResolvedCollider = createResolvedColliderScratch();

  public setCandidates(entities: Entity[] | null): void {
    this.candidateEntities = entities;
  }

  public update(world: World<TRegistry>, deltaTime: number): void {
    const w = asCoreWorld(world);
    const resourceCandidates = world.getResource<Entity[]>("SpatialCullingCandidates");
    const candidatesList =
      this.candidateEntities !== null
        ? this.candidateEntities
        : resourceCandidates !== undefined
          ? resourceCandidates
          : null;

    let query: ReadonlyArray<Entity>;
    let collidables: ReadonlyArray<Entity>;

    if (candidatesList !== null) {
      this._cachedQueryArray.length = 0;
      this._cachedCollidablesArray.length = 0;
      for (let i = 0; i < candidatesList.length; i++) {
        const entity = candidatesList[i];
        const hasTransform = w.hasComponent(entity, "Transform");
        const hasCollider =
          w.hasComponent(entity, "Collider") ||
          w.hasComponent(entity, "Collider2D");
        if (hasTransform && hasCollider) {
          this._cachedCollidablesArray.push(entity);
          if (w.hasComponent(entity, "Velocity")) {
            this._cachedQueryArray.push(entity);
          }
        }
      }
      query = this._cachedQueryArray;
      collidables = this._cachedCollidablesArray;
    } else {
      this._cachedQueryArray.length = 0;
      this._cachedCollidablesArray.length = 0;
      const transformedEntities = w.query("Transform");
      for (let i = 0; i < transformedEntities.length; i++) {
        const entity = transformedEntities[i];
        if (!w.hasComponent(entity, "Collider") && !w.hasComponent(entity, "Collider2D")) continue;
        this._cachedCollidablesArray.push(entity);
        if (w.hasComponent(entity, "Velocity")) {
          this._cachedQueryArray.push(entity);
        }
      }
      query = this._cachedQueryArray;
      collidables = this._cachedCollidablesArray;
    }

    const qLen = query.length;
    for (let i = 0; i < qLen; i++) {
      const entity = query[i];
      const trans = w.getComponent(entity, "Transform")!;
      const vel = w.getComponent(entity, "Velocity")!;
      if (!resolveEntityCollider(w, entity, this.scratchColA)) continue;
      const col = this.scratchColA;

      if (!col.enabled || (vel.vx === 0 && vel.vy === 0)) continue;

      const p0x = trans.worldX ?? trans.x;
      const p0y = trans.worldY ?? trans.y;
      const p1x = p0x + vel.vx * deltaTime;
      const p1y = p0y + vel.vy * deltaTime;

      const cLen = collidables.length;
      for (let j = 0; j < cLen; j++) {
        const other = collidables[j];
        if (entity === other) continue;

        if (!resolveEntityCollider(w, other, this.scratchColB)) continue;
        const otherCol = this.scratchColB;
        if (!otherCol.enabled || otherCol.isTrigger) continue;
        if (!shouldCollideLayers(col.layer, otherCol.mask, otherCol.layer, col.mask)) continue;

        const otherTrans = w.getComponent(other, "Transform")!;
        const ox = otherTrans.worldX ?? otherTrans.x;
        const oy = otherTrans.worldY ?? otherTrans.y;

        if (otherCol.shape.type === ShapeType.Circle) {
          const radius = otherCol.shape.radius;
          if (
            this.rayIntersectsCircle(
              p0x,
              p0y,
              p1x,
              p1y,
              ox + (otherCol.offsetX ?? 0),
              oy + (otherCol.offsetY ?? 0),
              radius
            )
          ) {
            this.notifyCollision(w, entity, other);
          }
        } else if (otherCol.shape.type === ShapeType.Box) {
          const { width, height } = otherCol.shape;
          if (
            this.rayIntersectsBox(
              p0x,
              p0y,
              p1x,
              p1y,
              ox + (otherCol.offsetX ?? 0),
              oy + (otherCol.offsetY ?? 0),
              width,
              height
            )
          ) {
            this.notifyCollision(w, entity, other);
          }
        }
      }
    }
  }

  private shouldCollide(
    layerA: number,
    maskB: number,
    layerB: number,
    maskA: number
  ): boolean {
    return shouldCollideLayers(layerA, maskB, layerB, maskA);
  }

  private rayIntersectsCircle(
    p0x: number,
    p0y: number,
    p1x: number,
    p1y: number,
    cx: number,
    cy: number,
    radius: number
  ): boolean {
    const dx = p1x - p0x;
    const dy = p1y - p0y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return false;
    const t = ((cx - p0x) * dx + (cy - p0y) * dy) / lenSq;
    const clampedT = Math.max(0, Math.min(1, t));
    const closestX = p0x + clampedT * dx;
    const closestY = p0y + clampedT * dy;
    return (closestX - cx) ** 2 + (closestY - cy) ** 2 <= radius * radius;
  }

  private rayIntersectsBox(
    p0x: number,
    p0y: number,
    p1x: number,
    p1y: number,
    bx: number,
    by: number,
    width: number,
    height: number
  ): boolean {
    const halfW = width / 2;
    const halfH = height / 2;
    const minX = bx - halfW;
    const maxX = bx + halfW;
    const minY = by - halfH;
    const maxY = by + halfH;

    let tmin = -Infinity;
    let tmax = Infinity;

    if (p1x !== p0x) {
      const tx1 = (minX - p0x) / (p1x - p0x);
      const tx2 = (maxX - p0x) / (p1x - p0x);
      tmin = Math.max(tmin, Math.min(tx1, tx2));
      tmax = Math.min(tmax, Math.max(tx1, tx2));
    } else if (p0x < minX || p0x > maxX) {
      return false;
    }

    if (p1y !== p0y) {
      const ty1 = (minY - p0y) / (p1y - p0y);
      const ty2 = (maxY - p0y) / (p1y - p0y);
      tmin = Math.max(tmin, Math.min(ty1, ty2));
      tmax = Math.min(tmax, Math.max(ty1, ty2));
    } else if (p0y < minY || p0y > maxY) {
      return false;
    }

    return tmax >= tmin && tmax >= 0 && tmin <= 1;
  }

  private notifyCollision(
    world: World<CoreComponentRegistry>,
    entityA: Entity,
    entityB: Entity
  ): void {
    const compA = world.getComponent(entityA, "CollisionEvents") as CollisionEventsComponent | undefined;
    if (compA) {
      compA.collisions.push({
        otherEntity: entityB,
        normalX: 0,
        normalY: 0,
        depth: 0,
        contactPoints: []
      });
    }
    const compB = world.getComponent(entityB, "CollisionEvents") as CollisionEventsComponent | undefined;
    if (compB) {
      compB.collisions.push({
        otherEntity: entityA,
        normalX: 0,
        normalY: 0,
        depth: 0,
        contactPoints: []
      });
    }
  }
}
