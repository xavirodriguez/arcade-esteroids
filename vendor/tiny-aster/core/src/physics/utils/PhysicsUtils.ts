import type {
  CoreComponentRegistry
} from "../../ecs/CoreComponents";
import type { Entity } from "../../ecs/Entity";
import type {
  World
} from "../../ecs/World";
import type { TransformComponent, VelocityComponent } from "../../ecs/CoreComponents";

/**
 * Collection of generic physics and collision utility functions.
 * @public
 */
export class PhysicsUtils {
  /**
   * Checks if two circles overlap in 2D space.
   *
   * @param x1 - Center X of first circle.
   * @param y1 - Center Y of first circle.
   * @param r1 - Radius of first circle.
   * @param x2 - Center X of second circle.
   * @param y2 - Center Y of second circle.
   * @param r2 - Radius of second circle.
   * @returns `true` if distance between centers is less than or equal to the sum of radii.
   */
  public static circleOverlap(x1: number, y1: number, r1: number, x2: number, y2: number, r2: number): boolean {
    const dx = x1 - x2;
    const dy = y1 - y2;
    const distanceSq = dx * dx + dy * dy;
    const radiusSum = r1 + r2;
    return distanceSq <= radiusSum * radiusSum;
  }

  /**
   * Clamps a numerical value within specified lower and upper bounds.
   *
   * @param value - Value to clamp.
   * @param min - Lower bound.
   * @param max - Upper bound.
   * @returns Clamped scalar value.
   */
  public static clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
  }

  /**
   * Linearly interpolates between two scalar values.
   *
   * @param a - Start value.
   * @param b - Target value.
   * @param t - Interpolation factor between 0 and 1.
   * @returns Interpolated scalar value.
   */
  public static lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
  }

  /**
   * Decrements a remaining duration timer by deltaTime down to a lower bound of 0.
   *
   * @param remaining - Current remaining duration timer in seconds.
   * @param deltaTime - Elapsed frame time step in seconds.
   * @returns Decremented remaining time clamped to 0.
   */
  public static tickTimer(remaining: number, deltaTime: number): number {
    return remaining > 0 ? Math.max(0, remaining - deltaTime) : 0;
  }

  /**
   * Calculates the linear velocity at an offset point (rx, ry) on a 2D rigid body.
   *
   * @param vx - Linear velocity X component of body center.
   * @param vy - Linear velocity Y component of body center.
   * @param w - Angular velocity of body in radians per second.
   * @param rx - X offset of target point relative to body center.
   * @param ry - Y offset of target point relative to body center.
   * @param out - Target object to populate with resultant velocity components.
   */
  public static computePointVelocity(
    vx: number,
    vy: number,
    w: number,
    rx: number,
    ry: number,
    out: { x: number; y: number }
  ): void {
    out.x = vx - w * ry;
    out.y = vy + w * rx;
  }

  /**
   * Calculates the relative velocity vector (vB - vA) between points on two interacting bodies.
   *
   * @param velA - Velocity component or state of Body A.
   * @param rxA - X offset of contact point relative to Body A center.
   * @param ryA - Y offset of contact point relative to Body A center.
   * @param velB - Velocity component or state of Body B.
   * @param rxB - X offset of contact point relative to Body B center.
   * @param ryB - Y offset of contact point relative to Body B center.
   * @param out - Target object to populate with relative velocity components (relVx, relVy).
   */
  public static computeRelativePointVelocity(
    velA: { vx: number; vy: number; angularVelocity: number } | undefined | null,
    rxA: number,
    ryA: number,
    velB: { vx: number; vy: number; angularVelocity: number } | undefined | null,
    rxB: number,
    ryB: number,
    out: { x: number; y: number }
  ): void {
    const vxA = velA ? velA.vx : 0;
    const vyA = velA ? velA.vy : 0;
    const wA = velA ? velA.angularVelocity : 0;

    const vxB = velB ? velB.vx : 0;
    const vyB = velB ? velB.vy : 0;
    const wB = velB ? velB.angularVelocity : 0;

    const vpAx = vxA - wA * ryA;
    const vpAy = vyA + wA * rxA;
    const vpBx = vxB - wB * ryB;
    const vpBy = vyB + wB * rxB;

    out.x = vpBx - vpAx;
    out.y = vpBy - vpAy;
  }

  /**
   * Applies positional displacement to a body's Transform component if the body is non-static.
   *
   * @param world - Simulation world containing the entity.
   * @param entity - Target entity ID.
   * @param isStatic - True if body is static or immobile.
   * @param hasTransform - Truthy if body possesses a Transform component.
   * @param corrX - X displacement vector component.
   * @param corrY - Y displacement vector component.
   * @param weight - Mass weighting factor (e.g. invMass / totalInvMass).
   */
  public static applyPositionCorrection(
    world: World<CoreComponentRegistry>,
    entity: Entity,
    isStatic: boolean,
    hasTransform: TransformComponent | undefined | null,
    corrX: number,
    corrY: number,
    weight: number
  ): void {
    if (!isStatic && hasTransform) {
      const t = world.getMutableComponent(entity, "Transform");
      if (t) {
        t.x += corrX * weight;
        t.y += corrY * weight;
        t.dirty = true;
      }
    }
  }

  /**
   * Applies equal and opposite linear/angular impulses or forces to two interacting rigid bodies.
   *
   * @param world - Simulation world containing the entities.
   * @param entityA - Target entity A ID.
   * @param velA - Velocity component or state of Body A.
   * @param isStaticA - True if body A is static.
   * @param invMassA - Inverse mass of body A.
   * @param invInertiaA - Inverse inertia of body A.
   * @param rxA - X offset relative to body A center.
   * @param ryA - Y offset relative to body A center.
   * @param entityB - Target entity B ID.
   * @param velB - Velocity component or state of Body B.
   * @param isStaticB - True if body B is static.
   * @param invMassB - Inverse mass of body B.
   * @param invInertiaB - Inverse inertia of body B.
   * @param rxB - X offset relative to body B center.
   * @param ryB - Y offset relative to body B center.
   * @param fx - Impulse or force X component.
   * @param fy - Impulse or force Y component.
   * @param scaleA - Scale factor for body A (default -1.0).
   * @param scaleB - Scale factor for body B (default 1.0).
   */
  public static applyBodyPairImpulse(
    world: World<CoreComponentRegistry>,
    entityA: Entity,
    velA: VelocityComponent | undefined | null,
    isStaticA: boolean,
    invMassA: number,
    invInertiaA: number,
    rxA: number,
    ryA: number,
    entityB: Entity,
    velB: VelocityComponent | undefined | null,
    isStaticB: boolean,
    invMassB: number,
    invInertiaB: number,
    rxB: number,
    ryB: number,
    fx: number,
    fy: number,
    scaleA: number = -1.0,
    scaleB: number = 1.0
  ): void {
    PhysicsUtils.applyBodyImpulse(world, entityA, velA, isStaticA, invMassA, invInertiaA, rxA, ryA, fx, fy, scaleA);
    PhysicsUtils.applyBodyImpulse(world, entityB, velB, isStaticB, invMassB, invInertiaB, rxB, ryB, fx, fy, scaleB);
  }

  /**
   * Applies a linear impulse and angular impulse to a velocity state, mutating it in place.
   *
   * @remarks
   * The arithmetic order is identical to the historical inline implementation in
   * `applyBodyImpulse`. There is no early return for `invMass === 0` because that
   * would change the result bit-for-bit when `vx` is `-0`.
   *
   * @param v - Velocity state `{ vx, vy, angularVelocity }`, or `undefined`/`null` to no-op.
   * @param invMass - Inverse mass of the body (0 if static).
   * @param invInertia - Inverse rotational inertia of the body (0 if static/infinite).
   * @param rx - X offset of force/impulse application point relative to center of mass.
   * @param ry - Y offset of force/impulse application point relative to center of mass.
   * @param fx - Force or impulse X component.
   * @param fy - Force or impulse Y component.
   * @param scale - Scaling factor (e.g. `+deltaTime` / `-deltaTime` for forces, or `+1.0` / `-1.0` for impulses).
   */
  public static applyImpulseToVelocity(
    v: { vx: number; vy: number; angularVelocity: number } | undefined | null,
    invMass: number,
    invInertia: number,
    rx: number,
    ry: number,
    fx: number,
    fy: number,
    scale: number
  ): void {
    if (!v) return;
    v.vx += fx * invMass * scale;
    v.vy += fy * invMass * scale;
    if (invInertia > 0) {
      v.angularVelocity += (rx * fy - ry * fx) * invInertia * scale;
    }
  }

  /**
   * Applies a linear and angular force or impulse to a rigid body's velocity component.
   *
   * @remarks
   * Zero heap allocation helper that safely checks body status and mutates `Velocity`.
   * Delegates the arithmetic to `applyImpulseToVelocity`.
   *
   * @param world - Simulation world containing the entity.
   * @param entity - Target entity ID.
   * @param hasVelocity - Velocity component or `undefined`/`null` if the body has none.
   * @param isStatic - True if body is static or has zero inverse mass.
   * @param invMass - Inverse mass of the body (0 if static).
   * @param invInertia - Inverse rotational inertia of the body (0 if static/infinite).
   * @param rx - X offset of force/impulse application point relative to center of mass.
   * @param ry - Y offset of force/impulse application point relative to center of mass.
   * @param fx - Force or impulse X component.
   * @param fy - Force or impulse Y component.
   * @param scale - Scaling factor (e.g. `+deltaTime` / `-deltaTime` for forces, or `+1.0` / `-1.0` for impulses).
   */
  public static applyBodyImpulse(
    world: World<CoreComponentRegistry>,
    entity: Entity,
    hasVelocity: VelocityComponent | undefined | null,
    isStatic: boolean,
    invMass: number,
    invInertia: number,
    rx: number,
    ry: number,
    fx: number,
    fy: number,
    scale: number
  ): void {
    if (hasVelocity && !isStatic) {
      const v = world.getMutableComponent(entity, "Velocity");
      if (v) {
        PhysicsUtils.applyImpulseToVelocity(v, invMass, invInertia, rx, ry, fx, fy, scale);
      }
    }
  }
}
