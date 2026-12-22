/**
 * Zero-dependency browser entry point re-exporting the real Tiny Aster
 * (xavirodriguez/ArcadeGames) ECS, EventBus, RNG, and Snapshot modules.
 */
export { World } from '../../vendor/tiny-aster/core/src/ecs/World';
export type { Entity } from '../../vendor/tiny-aster/core/src/ecs/Entity';
export type { Component, ComponentRegistry } from '../../vendor/tiny-aster/core/src/ecs/Component';
export type {
  CoreComponentRegistry,
  TransformComponent,
  VelocityComponent,
} from '../../vendor/tiny-aster/core/src/ecs/CoreComponents';
export { EventBus } from '../../vendor/tiny-aster/core/src/events/EventBus';
export { SnapshotSerializer } from '../../vendor/tiny-aster/core/src/snapshots/SnapshotSerializer';
export { SnapshotRestore } from '../../vendor/tiny-aster/core/src/snapshots/SnapshotRestore';
export { hashWorldSnapshot } from '../../vendor/tiny-aster/core/src/snapshots/SnapshotHash';
export type { WorldSnapshot } from '../../vendor/tiny-aster/core/src/snapshots/WorldSnapshot';
export { SeededRandom } from '../../vendor/tiny-aster/core/src/random/SeededRandom';
