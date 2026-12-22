/**
 * Sprite utilities for renderer implementations.
 * Shared anchor/flip transform computation and draw failure tracking.
 */

import type { Entity } from "../../ecs/Entity";
import {
  SpriteComponent,
  CoreComponentRegistry,
  RenderComponent,
} from "../../ecs/CoreComponents";
import { SPRITE_FAILURE_PLACEHOLDER_COLOR } from "../../theme/VisualTheme";

export interface SpriteTransform {
  anchorX: number;
  anchorY: number;
  flipX: number; // 1 or -1
  flipY: number; // 1 or -1
  spriteScale: number;
}

/**
 * Computes the sprite transform parameters from a SpriteComponent.
 * Pure computation - no side effects.
 */
export function computeSpriteTransform(sprite: SpriteComponent): SpriteTransform {
  return {
    anchorX: sprite.anchor?.x ?? 0.5,
    anchorY: sprite.anchor?.y ?? 0.5,
    flipX: sprite.flipX ? -1 : 1,
    flipY: sprite.flipY ? -1 : 1,
    spriteScale: sprite.scale ?? 1,
  };
}

/**
 * Applies the sprite transform (anchor + flip) to the rendering context.
 * Platform-specific implementation delegated to adapter.
 */
export interface SpriteTransformAdapter<TContext> {
  scale: (ctx: TContext, x: number, y: number) => void;
  translate?: (ctx: TContext, x: number, y: number) => void; // For anchor offset if needed
}

export function applySpriteTransform<TContext>(
  ctx: TContext,
  transform: SpriteTransform,
  adapter: SpriteTransformAdapter<TContext>
): void {
  // Apply flip via scale
  if (transform.flipX !== 1 || transform.flipY !== 1) {
    adapter.scale(ctx, transform.flipX, transform.flipY);
  }
  // Note: Anchor offset is typically handled by the destination rect calculation
  // in calculateSpriteDestinationRect (from @tiny-aster/core)
}

/**
 * Sprite draw failure tracking.
 * Render-only diagnostic state (never gameplay): after threshold draws visible placeholder.
 * Keys are entity ids; pooled worlds reuse ids so the map stays bounded.
 */

const SPRITE_FALLBACK_AFTER_FRAMES = 30;
const SPRITE_WARN_EVERY_FRAMES = 600;

const spriteDrawFailures = new Map<Entity, number>();

/** Test hook: clears per-entity sprite failure counters. */
export function resetSpriteDrawFailures(): void {
  spriteDrawFailures.clear();
}

/**
 * Records a sprite draw failure and returns the current failure count.
 * Short transient gaps (image still loading) stay invisible;
 * persistent failures render a visible placeholder.
 */
export function recordSpriteFailure(entity: Entity): number {
  const frames = (spriteDrawFailures.get(entity) ?? 0) + 1;
  spriteDrawFailures.set(entity, frames);
  return frames;
}

/** Clears the failure count for an entity (called on successful draw). */
export function clearSpriteFailure(entity: Entity): void {
  spriteDrawFailures.delete(entity);
}

/** Returns true if a placeholder should be drawn for this entity. */
export function shouldDrawSpritePlaceholder(entity: Entity): boolean {
  const frames = spriteDrawFailures.get(entity) ?? 0;
  return frames >= SPRITE_FALLBACK_AFTER_FRAMES;
}

/**
 * Returns true if a warning should be logged for this entity's failure.
 * Throttled to avoid console spam.
 */
export function shouldWarnSpriteFailure(entity: Entity, isDev: boolean): boolean {
  if (!isDev) return false;
  const frames = spriteDrawFailures.get(entity) ?? 0;
  return frames === SPRITE_FALLBACK_AFTER_FRAMES || frames % SPRITE_WARN_EVERY_FRAMES === 0;
}

/** Gets the placeholder size based on render component or default. */
export function getSpritePlaceholderSize<TRegistry extends CoreComponentRegistry>(
  world: import("@tiny-aster/core").World<TRegistry>,
  entity: Entity
): number {
  const render = world.getComponent(entity, "Render" as Extract<keyof TRegistry, string>) as RenderComponent | undefined;
  return Math.max(4, render?.size ?? 12);
}

/** Constants for external reference if needed. */
export const SPRITE_FAILURE_CONSTANTS = {
  FALLBACK_AFTER_FRAMES: SPRITE_FALLBACK_AFTER_FRAMES,
  WARN_EVERY_FRAMES: SPRITE_WARN_EVERY_FRAMES,
  PLACEHOLDER_COLOR: SPRITE_FAILURE_PLACEHOLDER_COLOR, // Magenta - canonical core placeholder color
} as const;