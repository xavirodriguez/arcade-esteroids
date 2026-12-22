/**
 * Viewport utilities for renderer implementations.
 * Pure functions for resolving logical viewport dimensions and letterbox fitting.
 */

/**
 * Aspect-ratio policy for mapping a logical viewport onto a render surface.
 * - `contain`: uniform scale (smaller axis); may leave letterbox bands.
 * - `cover`: uniform scale (larger axis); may crop the logical design area.
 * - `stretch`: independent X/Y scales; no crop, may distort proportions.
 */
export type AspectRatioPolicy = "contain" | "cover" | "stretch";

export interface ViewportFitResult {
  /** Uniform scale factor from logical viewport units to render-surface units (contain/cover). For stretch, equals scaleX. */
  scale: number;
  /** Horizontal scale factor (independent for stretch). */
  scaleX: number;
  /** Vertical scale factor (independent for stretch). */
  scaleY: number;
  /** Horizontal letterbox offset in render-surface units. */
  offsetX: number;
  /** Vertical pillarbox offset in render-surface units. */
  offsetY: number;
}

export interface ViewportDimensions {
  width: number;
  height: number;
}

function isPositiveFinite(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * Computes the uniform viewport-to-surface transform, preserving aspect ratio.
 * surfacePoint = offset + scale * viewportPoint.
 * Invalid dimensions produce an identity transform to prevent NaN, Infinity,
 * and division by zero from entering renderer transforms.
 */
export function computeViewportFit(
  screenConfig: ViewportDimensions | undefined,
  viewportWidth: number,
  viewportHeight: number,
  policy: AspectRatioPolicy = "contain"
): ViewportFitResult {
  if (
    !screenConfig ||
    !isPositiveFinite(screenConfig.width) ||
    !isPositiveFinite(screenConfig.height) ||
    !isPositiveFinite(viewportWidth) ||
    !isPositiveFinite(viewportHeight)
  ) {
    return { scale: 1, scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 };
  }

  const screenW = screenConfig.width;
  const screenH = screenConfig.height;

  if (policy === "stretch") {
    const scaleX = screenW / viewportWidth;
    const scaleY = screenH / viewportHeight;
    return {
      scale: scaleX,
      scaleX,
      scaleY,
      offsetX: 0,
      offsetY: 0
    };
  }

  const ratioX = screenW / viewportWidth;
  const ratioY = screenH / viewportHeight;
  const scale =
    policy === "cover" ? Math.max(ratioX, ratioY) : Math.min(ratioX, ratioY);

  return {
    scale,
    scaleX: scale,
    scaleY: scale,
    offsetX: (screenW - viewportWidth * scale) / 2,
    offsetY: (screenH - viewportHeight * scale) / 2
  };
}

/**
 * Converts physical canvas dimensions to logical dimensions using a device pixel ratio.
 * Invalid dimensions or a non-positive/non-finite DPR resolve to zero dimensions.
 */
export function computeLogicalDimensions(
  canvasWidth: number,
  canvasHeight: number,
  dpr: number
): { logicalWidth: number; logicalHeight: number } {
  if (
    !isPositiveFinite(canvasWidth) ||
    !isPositiveFinite(canvasHeight) ||
    !isPositiveFinite(dpr)
  ) {
    return { logicalWidth: 0, logicalHeight: 0 };
  }

  return {
    logicalWidth: canvasWidth / dpr,
    logicalHeight: canvasHeight / dpr
  };
}

// ---------------------------------------------------------------------------
// Unified Viewport Architecture (ADR-016 .. ADR-021)
// ---------------------------------------------------------------------------

export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface ScreenViewport {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly safeArea: Insets;
  readonly revision: number;
}

export interface PhysicalSurface {
  readonly pixelWidth: number;
  readonly pixelHeight: number;
  readonly pixelRatio: number;
}

export interface GameViewport {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly letterboxOffsetX: number;
  readonly letterboxOffsetY: number;
  readonly referenceWidth: number;
  readonly referenceHeight: number;
  readonly revision: number;
}

export interface ViewportSnapshot {
  readonly revision: number;
  readonly screen: ScreenViewport;
  readonly surface: PhysicalSurface;
  readonly game: GameViewport;
}

export interface GameViewportConfig {
  readonly referenceWidth: number;
  readonly referenceHeight: number;
  readonly aspectRatioPolicy: AspectRatioPolicy;
}

export interface ViewportResolveInput {
  readonly revision: number;
  readonly screen: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly safeArea: Insets;
  };
  readonly surface: PhysicalSurface;
  readonly availableRegion: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly gameConfig: GameViewportConfig;
}

export type ViewportResolveResult =
  | { readonly status: "success"; readonly snapshot: ViewportSnapshot }
  | { readonly status: "unavailable" };

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function validateInsets(insets: Insets): void {
  if (
    !isFiniteNumber(insets.top) ||
    !isFiniteNumber(insets.right) ||
    !isFiniteNumber(insets.bottom) ||
    !isFiniteNumber(insets.left) ||
    insets.top < 0 ||
    insets.right < 0 ||
    insets.bottom < 0 ||
    insets.left < 0
  ) {
    throw new Error("ViewportResolveInput: safeArea insets must be finite non-negative numbers.");
  }
}

/**
 * Resolves an immutable ViewportSnapshot from host measurements and game config.
 *
 * - Returns `{ status: "unavailable" }` when a dimension is zero (habitual case,
 *   e.g. container not yet laid out). No snapshot is published.
 * - Throws on contract violations: negative, non-finite (NaN/Infinity), or
 *   invalid (<=0) reference dimensions, surface pixelRatio, or insets.
 *
 * The resolver is pure: it does not mutate inputs, read globals, or assign revisions
 * beyond echoing `input.revision` into the snapshot.
 */
export function resolveViewport(input: ViewportResolveInput): ViewportResolveResult {
  const { revision, screen, surface, availableRegion, gameConfig } = input;

  if (!isFiniteNumber(revision) || revision < 0) {
    throw new Error("ViewportResolveInput: revision must be a finite non-negative number.");
  }
  if (!isFiniteNumber(screen.x) || !isFiniteNumber(screen.y)) {
    throw new Error("ViewportResolveInput: screen origin must be finite.");
  }
  if (!isFiniteNumber(screen.width) || !isFiniteNumber(screen.height)) {
    throw new Error("ViewportResolveInput: screen dimensions must be finite.");
  }
  if (screen.width < 0 || screen.height < 0) {
    throw new Error("ViewportResolveInput: screen dimensions must not be negative.");
  }
  validateInsets(screen.safeArea);

  if (!isFiniteNumber(surface.pixelWidth) || !isFiniteNumber(surface.pixelHeight)) {
    throw new Error("ViewportResolveInput: surface dimensions must be finite.");
  }
  if (surface.pixelWidth < 0 || surface.pixelHeight < 0) {
    throw new Error("ViewportResolveInput: surface dimensions must not be negative.");
  }
  if (!isFiniteNumber(surface.pixelRatio) || surface.pixelRatio <= 0) {
    throw new Error("ViewportResolveInput: surface pixelRatio must be a positive finite number.");
  }

  if (!isFiniteNumber(availableRegion.x) || !isFiniteNumber(availableRegion.y)) {
    throw new Error("ViewportResolveInput: availableRegion origin must be finite.");
  }
  if (!isFiniteNumber(availableRegion.width) || !isFiniteNumber(availableRegion.height)) {
    throw new Error("ViewportResolveInput: availableRegion dimensions must be finite.");
  }
  if (availableRegion.width < 0 || availableRegion.height < 0) {
    throw new Error("ViewportResolveInput: availableRegion dimensions must not be negative.");
  }

  if (!isFiniteNumber(gameConfig.referenceWidth) || gameConfig.referenceWidth <= 0) {
    throw new Error("ViewportResolveInput: gameConfig.referenceWidth must be a positive finite number.");
  }
  if (!isFiniteNumber(gameConfig.referenceHeight) || gameConfig.referenceHeight <= 0) {
    throw new Error("ViewportResolveInput: gameConfig.referenceHeight must be a positive finite number.");
  }

  // Unavailable: any zero dimension in screen / surface / available region.
  if (
    screen.width === 0 ||
    screen.height === 0 ||
    surface.pixelWidth === 0 ||
    surface.pixelHeight === 0 ||
    availableRegion.width === 0 ||
    availableRegion.height === 0
  ) {
    return { status: "unavailable" };
  }

  const fit = computeViewportFit(
    { width: availableRegion.width, height: availableRegion.height },
    gameConfig.referenceWidth,
    gameConfig.referenceHeight,
    gameConfig.aspectRatioPolicy
  );

  const gameViewport: GameViewport = {
    x: availableRegion.x + fit.offsetX,
    y: availableRegion.y + fit.offsetY,
    width: gameConfig.referenceWidth * fit.scaleX,
    height: gameConfig.referenceHeight * fit.scaleY,
    scale: fit.scale,
    scaleX: fit.scaleX,
    scaleY: fit.scaleY,
    letterboxOffsetX: fit.offsetX,
    letterboxOffsetY: fit.offsetY,
    referenceWidth: gameConfig.referenceWidth,
    referenceHeight: gameConfig.referenceHeight,
    revision
  };

  const screenViewport: ScreenViewport = {
    x: screen.x,
    y: screen.y,
    width: screen.width,
    height: screen.height,
    safeArea: screen.safeArea,
    revision
  };

  const snapshot: ViewportSnapshot = {
    revision,
    screen: screenViewport,
    surface,
    game: gameViewport
  };

  return { status: "success", snapshot };
}

/**
 * Converts a point from ScreenViewport logical units to GameViewport logical units
 * (before camera/projection). Returns null when the point is outside the game rect
 * or the snapshot is unavailable.
 */
export function screenToGame(
  point: { x: number; y: number },
  snapshot: ViewportSnapshot
): { x: number; y: number } | null {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const g = snapshot.game;
  if (g.scaleX <= 0 || g.scaleY <= 0) return null;
  const localX = (point.x - g.x) / g.scaleX;
  const localY = (point.y - g.y) / g.scaleY;
  // Documented contract: points outside the game rect map to null so input
  // handlers can ignore touches in letterbox bands or outside the surface.
  // A tiny edge epsilon keeps exact-border points from being rejected by
  // floating-point error; in-range results are clamped to the reference rect.
  const edge = 1e-6;
  if (
    !Number.isFinite(localX) ||
    !Number.isFinite(localY) ||
    localX < -edge ||
    localX > g.referenceWidth + edge ||
    localY < -edge ||
    localY > g.referenceHeight + edge
  ) {
    return null;
  }
  return {
    x: Math.min(g.referenceWidth, Math.max(0, localX)),
    y: Math.min(g.referenceHeight, Math.max(0, localY))
  };
}

export function gameToScreen(
  point: { x: number; y: number },
  snapshot: ViewportSnapshot
): { x: number; y: number } | null {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const g = snapshot.game;
  return {
    x: g.x + point.x * g.scaleX,
    y: g.y + point.y * g.scaleY
  };
}

/** Logical-dimension tolerance (px) for treating a snapshot as current. */
const FRESH_SCREEN_DIMENSION_EPSILON = 0.5;
/** Tolerance for comparing the snapshot surface pixel ratio with the live DPR. */
const FRESH_DPR_EPSILON = 1e-6;

/**
 * Resolves the viewport fit used by renderers to letterbox/clip the logical
 * game area onto the current render surface.
 *
 * A `ViewportSnapshot` is preferred only when it is **fresh**: it was resolved
 * for the same logical screen dimensions the renderer is drawing into (within
 * layout epsilon) and the same device pixel ratio as the live surface. Stale
 * snapshots — left behind by a resize, a scene transition, or a publisher using
 * different coordinate conventions — would otherwise feed outdated scales or
 * letterbox offsets into `clipRect`, cropping the rendered game area. When the
 * snapshot is missing or stale, the fit is recomputed from `screenConfig` so
 * the transform always stays within the canvas bounds.
 *
 * Pure: does not mutate inputs or read globals beyond its arguments.
 */
export function resolveRenderViewportFit(
  snapshot: ViewportSnapshot | undefined,
  screenConfig: { width: number; height: number } | undefined,
  viewportWidth: number,
  viewportHeight: number,
  devicePixelRatio: number
): ViewportFitResult {
  if (
    snapshot !== undefined &&
    screenConfig !== undefined &&
    isPositiveFinite(screenConfig.width) &&
    isPositiveFinite(screenConfig.height) &&
    isPositiveFinite(devicePixelRatio)
  ) {
    const { game, screen, surface } = snapshot;
    const fresh =
      // Malformed/partial snapshots (legacy or external producers) are
      // treated as stale rather than throwing during the render loop.
      screen !== undefined &&
      surface !== undefined &&
      isPositiveFinite(screen.width) &&
      isPositiveFinite(screen.height) &&
      Math.abs(screen.width - screenConfig.width) <= FRESH_SCREEN_DIMENSION_EPSILON &&
      Math.abs(screen.height - screenConfig.height) <= FRESH_SCREEN_DIMENSION_EPSILON &&
      Number.isFinite(surface.pixelRatio) &&
      surface.pixelRatio > 0 &&
      Math.abs(surface.pixelRatio - devicePixelRatio) <= FRESH_DPR_EPSILON;

    if (fresh) {
      return {
        scale: game.scale,
        scaleX: game.scaleX,
        scaleY: game.scaleY,
        offsetX: game.letterboxOffsetX,
        offsetY: game.letterboxOffsetY
      };
    }
  }

  return computeViewportFit(screenConfig, viewportWidth, viewportHeight);
}
