import { System } from "../ecs/System";
import { World } from "../ecs/World";
import { CoreComponentRegistry, TrailComponent } from "../ecs/CoreComponents";

const DEFAULT_TRAIL_LENGTH = 12;
const DEFAULT_MIN_DISTANCE_SQ = 4;
const DEFAULT_MAX_DISCONTINUITY_SQ = 40000;

/**
 * Configuration options for creating a pre-allocated {@link TrailComponent}.
 * @public
 */
export interface TrailComponentOptions {
  /** Maximum capacity of the pre-allocated ring buffer (defaults to 12). */
  maxLength?: number;
  /** Head stroke width in world units. */
  width?: number;
  /** Primary hex color override for the trail ribbon. */
  color?: string;
  /** Optional bright inner core hex color. */
  innerColor?: string;
  /** Minimum squared movement delta required before sampling a new point (defaults to 4). */
  minDistanceSq?: number;
  /** Maximum squared jump threshold before clearing on wrap/teleport discontinuity (defaults to 40000). */
  maxDiscontinuitySq?: number;
  /** Whether the bright inner core may use additive blending under dark neon profiles. */
  hotBlend?: boolean;
}

/**
 * Creates a zero-runtime-allocation {@link TrailComponent} ring buffer.
 * @public
 */
export function createTrailComponent(options: TrailComponentOptions = {}): TrailComponent {
  const maxLength = Math.max(2, Math.floor(options.maxLength ?? DEFAULT_TRAIL_LENGTH));
  const points: { x: number; y: number }[] = new Array(maxLength);
  for (let i = 0; i < maxLength; i++) {
    points[i] = { x: 0, y: 0 };
  }
  return {
    type: "Trail",
    points,
    maxLength,
    currentIndex: -1,
    count: 0,
    ...(options.width !== undefined ? { width: options.width } : {}),
    ...(options.color !== undefined ? { color: options.color } : {}),
    ...(options.innerColor !== undefined ? { innerColor: options.innerColor } : {}),
    ...(options.minDistanceSq !== undefined ? { minDistanceSq: options.minDistanceSq } : {}),
    ...(options.maxDiscontinuitySq !== undefined ? { maxDiscontinuitySq: options.maxDiscontinuitySq } : {}),
    ...(options.hotBlend !== undefined ? { hotBlend: options.hotBlend } : {})
  };
}

/**
 * Clears recorded history points on a {@link TrailComponent} without reallocating its ring buffer.
 * @public
 */
export function resetTrailComponent(trail: TrailComponent): void {
  trail.currentIndex = -1;
  trail.count = 0;
}

/**
 * Clears all active trail histories across the world (useful on screen transitions or teleports).
 * @public
 */
export function clearAllTrails(world: World<CoreComponentRegistry>): void {
  const entities = world.query("Trail");
  for (let i = 0; i < entities.length; i++) {
    const trail = world.getMutableComponent(entities[i], "Trail");
    if (trail) {
      resetTrailComponent(trail);
    }
  }
}

/**
 * System responsible for updating the position history of Trail components.
 * Runs during the Presentation or Simulation phase while skipping rollback resimulation.
 * @public
 */
export class TrailSystem extends System<CoreComponentRegistry> {
  /**
   * Records current entity transform coordinates into trail ring buffer history points.
   * Skips duplicate sub-threshold samples and breaks the ribbon on large discontinuities (e.g. screen wrap).
   *
   * @param world - The ECS world containing active entities.
   * @param _deltaTime - Elapsed frame duration in seconds.
   */
  public update(world: World<CoreComponentRegistry>, _deltaTime: number): void {
    if (world.isReSimulating) return;
    if (world.getResource("IsPaused") === true) return;

    const trailEntities = world.query("Transform", "Trail");
    const len = trailEntities.length;
    for (let i = 0; i < len; i++) {
      const entity = trailEntities[i];
      const transform = world.getComponent(entity, "Transform");
      const trail = world.getMutableComponent(entity, "Trail");
      if (!transform || !trail) continue;

      const capacity = Math.min(trail.maxLength, trail.points.length);
      if (capacity <= 0) continue;

      const x = transform.worldX ?? transform.x;
      const y = transform.worldY ?? transform.y;

      if (trail.count > 0 && trail.currentIndex >= 0 && trail.currentIndex < capacity) {
        const prev = trail.points[trail.currentIndex];
        if (prev) {
          const dx = x - prev.x;
          const dy = y - prev.y;
          const distSq = dx * dx + dy * dy;
          const minDistSq = trail.minDistanceSq ?? DEFAULT_MIN_DISTANCE_SQ;
          const maxDiscSq = trail.maxDiscontinuitySq ?? DEFAULT_MAX_DISCONTINUITY_SQ;

          if (distSq < minDistSq) {
            continue;
          }
          if (distSq > maxDiscSq) {
            trail.count = 0;
            trail.currentIndex = -1;
          }
        }
      }

      const nextIndex = trail.currentIndex < 0 ? 0 : (trail.currentIndex + 1) % capacity;
      const point = trail.points[nextIndex];
      if (point) {
        point.x = x;
        point.y = y;
        trail.currentIndex = nextIndex;
        if (trail.count < capacity) {
          trail.count++;
        }
      }
    }
  }
}
