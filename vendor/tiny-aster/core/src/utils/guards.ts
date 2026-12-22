import { World } from "../ecs/World";
import type { ComponentRegistry } from "../ecs/Component";
import type { CoreComponentRegistry } from "../ecs/CoreComponents";
import type { IAudioPlayer } from "../audio/IAudioPlayer";

/**
 * Shared, semantically-neutral type-narrowing helpers for the core engine.
 *
 * @remarks
 * `isRecord` here is intentionally permissive: it accepts any non-null object,
 * including arrays. Callers that need to exclude arrays (e.g. visual-composition
 * payloads) should use a dedicated, stricter helper instead of changing this one.
 *
 * @public
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Narrows an unknown value to a defined (non-null, non-undefined) value.
 * @public
 */
export function isDefined<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

/**
 * Narrows an unknown value to a string.
 * @public
 */
export function isString(value: unknown): value is string {
  return typeof value === "string";
}

/**
 * Retrieves the audio player registered on the world as the `"Audio"` resource,
 * typed as `IAudioPlayer`. Centralises the single typed access point so gameplay
 * systems do not need to fall back to `(world as any).audio` or
 * `(world as unknown as { audio?: ... }).audio`.
 *
 * @remarks `BaseGame` registers `this.audio` (an `IAudioPlayer`) as the `"Audio"`
 * resource during `init()`, so this helper is the canonical way for systems to
 * reach the audio player without duck-typing the world.
 * @public
 */
export function getAudioPlayer(world: World): IAudioPlayer | undefined {
  return world.getResource<IAudioPlayer>("Audio");
}

/**
 * Narrows a generically-typed world to `World<CoreComponentRegistry>` so that
 * systems can query core component keys (`"Transform"`, `"Collider"`, …) without
 * repeating `world as unknown as World<CoreComponentRegistry>`.
 *
 * @remarks Many engine systems are declared generic over `TComponents extends
 * ComponentRegistry`, but in practice operate on the core component set.
 * TypeScript rejects `world.query("Transform", "Collider")` on a generic world
 * because `"Transform"` may not be a key of `TComponents`. This helper
 * concentrates the single, documented cast in one place instead of spreading it
 * across every system that needs it.
 * @public
 */
export function asCoreWorld<TComponents extends ComponentRegistry>(
  world: World<TComponents>
): World<CoreComponentRegistry> {
  return world as unknown as World<CoreComponentRegistry>;
}