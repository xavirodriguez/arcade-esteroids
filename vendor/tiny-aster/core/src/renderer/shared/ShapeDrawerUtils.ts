/**
 * Shape drawer utilities for renderer implementations.
 * Shared fallback logic and polygon vertex extraction.
 */

import { World } from "../../ecs/World";
import type { Entity } from "../../ecs/Entity";
import type { ShapeDrawer } from "../../rendering/Renderer";
import {
  CoreComponentRegistry,
  ColliderComponent,
  RenderComponent,
} from "../../ecs/CoreComponents";
import {
  ShapeType,
  ConvexPolygonShape,
  BoxShape,
  CircleShape,
} from "../../physics/shapes/Shapes";

/**
 * Extracts polygon vertices from either the render component (custom vertices)
 * or the collider component (physics shape).
 */
export interface PolygonVerticesResult {
  vertices: Array<{ x: number; y: number }> | undefined;
  offsetX: number;
  offsetY: number;
}

export function getPolygonVertices<TRegistry extends CoreComponentRegistry>(
  world: World<TRegistry>,
  entity: Entity,
  render: RenderComponent | undefined,
  colliderType: Extract<keyof TRegistry, string>
): PolygonVerticesResult {
  let vertices: Array<{ x: number; y: number }> | undefined;
  let offsetX = 0;
  let offsetY = 0;

  // 1. Check render component for custom vertices
  if (render) {
    const renderWithVertices = render as RenderComponent & {
      vertices?: Array<{ x: number; y: number }>;
    };
    if (renderWithVertices.vertices) {
      vertices = renderWithVertices.vertices;
    }
  }

  // 2. Fall back to collider polygon shape
  if (!vertices) {
    const collider = world.getComponent(entity, colliderType) as ColliderComponent | undefined;
    if (collider && collider.enabled && collider.shape.type === ShapeType.Polygon) {
      vertices = (collider.shape as ConvexPolygonShape).vertices;
      offsetX = collider.offsetX ?? 0;
      offsetY = collider.offsetY ?? 0;
    }
  }

  return { vertices, offsetX, offsetY };
}

/**
 * Gets circle radius from collider or render component.
 */
export function getCircleRadius<TRegistry extends CoreComponentRegistry>(
  world: World<TRegistry>,
  entity: Entity,
  render: RenderComponent | undefined,
  colliderType: Extract<keyof TRegistry, string>
): { radius: number; offsetX: number; offsetY: number } {
  const collider = world.getComponent(entity, colliderType) as ColliderComponent | undefined;

  if (collider && collider.enabled && collider.shape.type === ShapeType.Circle) {
    return {
      radius: (collider.shape as CircleShape).radius,
      offsetX: collider.offsetX ?? 0,
      offsetY: collider.offsetY ?? 0,
    };
  }

  // Fallback to render.size
  const radius = render?.size ? render.size / 2 : 5;
  return { radius, offsetX: 0, offsetY: 0 };
}

/**
 * Gets box dimensions from collider or render component.
 */
export function getBoxDimensions<TRegistry extends CoreComponentRegistry>(
  world: World<TRegistry>,
  entity: Entity,
  render: RenderComponent | undefined,
  colliderType: Extract<keyof TRegistry, string>
): { width: number; height: number; offsetX: number; offsetY: number } {
  const collider = world.getComponent(entity, colliderType) as ColliderComponent | undefined;

  if (collider && collider.enabled && collider.shape.type === ShapeType.Box) {
    const shape = collider.shape as BoxShape;
    return {
      width: shape.width,
      height: shape.height,
      offsetX: collider.offsetX ?? 0,
      offsetY: collider.offsetY ?? 0,
    };
  }

  // Fallback to render.size
  const size = render?.size ?? 10;
  return { width: size, height: size, offsetX: 0, offsetY: 0 };
}

/**
 * Shape drawer fallback chain:
 * 1. Custom registered shape drawer (by render.shape)
 * 2. Collider-based default drawer (Circle, Box, Polygon)
 * 3. Placeholder (magenta square)
 *
 * Platform-specific drawing is delegated to callbacks.
 */
export interface DrawFallbackCallbacks<TRegistry extends CoreComponentRegistry, TContext> {
  /** Draw using a custom registered drawer */
  drawCustom: (ctx: TContext, world: World<TRegistry>, entity: Entity, drawer: ShapeDrawer<TContext, TRegistry>) => void;
  /** Draw using a collider-based default drawer */
  drawDefault: (ctx: TContext, world: World<TRegistry>, entity: Entity, shapeTypeStr: string, drawer: ShapeDrawer<TContext, TRegistry>) => void;
  /** Draw placeholder for missing/unusable shape */
  drawPlaceholder: (ctx: TContext, size: number) => void;
  /** Warn about invalid drawer (once per key) */
  warnInvalidDrawer: (kind: string, name: string, drawer: unknown) => void;
}

export function drawWithFallback<TRegistry extends CoreComponentRegistry, TContext>(
  ctx: TContext,
  world: World<TRegistry>,
  entity: Entity,
  render: RenderComponent,
  shapeDrawers: Map<string, ShapeDrawer<TContext, TRegistry>>,
  colliderType: Extract<keyof TRegistry, string>,
  callbacks: DrawFallbackCallbacks<TRegistry, TContext>
): void {
  // 1. Try custom registered shape drawer
  const customDrawer = render.shape ? shapeDrawers.get(render.shape) : undefined;

  if (customDrawer) {
    if (typeof customDrawer.draw === "function") {
      callbacks.drawCustom(ctx, world, entity, customDrawer);
      return;
    }
    callbacks.warnInvalidDrawer("shape", render.shape ?? "<unknown>", customDrawer);
  }

  // 2. Try default physical collider shape drawer
  const collider = world.getComponent(entity, colliderType) as ColliderComponent | undefined;

  if (collider && collider.enabled) {
    const shapeTypeStr = ShapeType[collider.shape.type];
    const drawer = shapeDrawers.get(shapeTypeStr);

    if (drawer) {
      if (typeof drawer.draw === "function") {
        callbacks.drawDefault(ctx, world, entity, shapeTypeStr, drawer);
        return;
      }
      callbacks.warnInvalidDrawer("shape", shapeTypeStr, drawer);
    }
  }

  // 3. Draw fallback placeholder
  const placeholderSize = Math.max(4, render.size ?? 12);
  callbacks.drawPlaceholder(ctx, placeholderSize);
}