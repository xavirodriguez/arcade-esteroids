import type { BaseGame } from "./BaseGame";
import type { ComponentRegistry, BlueprintRegistryMap } from "../ecs/World";
import type { EventRegistry } from "../events/EventBus";
import { SceneManager } from "../scenes/SceneManager";
import { IAudioPlayer, NullAudioPlayer } from "../audio/IAudioPlayer";
import {
  resolveViewport,
  type ViewportResolveInput,
  type ViewportResolveResult,
  type ViewportSnapshot,
} from "../renderer/shared/Viewport";

/**
 * Safe window resize event listener registration helper.
 * @internal
 */
export function bindWindowResizeListener(
  currentBound: (() => void) | undefined,
  onResize: () => void
): (() => void) | undefined {
  if (typeof window === "undefined" || typeof window.addEventListener !== "function") return undefined;
  unbindWindowResizeListener(currentBound);
  const listener = () => onResize();
  window.addEventListener("resize", listener);
  return listener;
}

/**
 * Safe window resize event listener cleanup helper.
 * @internal
 */
export function unbindWindowResizeListener(listener?: () => void): void {
  if (typeof window !== "undefined" && typeof window.removeEventListener === "function" && listener) {
    window.removeEventListener("resize", listener);
  }
}

/**
 * Safe area insets used when computing screen config, so the logical viewport
 * accounts for native safe insets (notch, status bar, bottom bar) and CSS env()
 * fallbacks. When provided, the returned width/height are the inner content area
 * after subtracting insets, which is what the game render pipeline expects.
 */
export interface ScreenConfigInsets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/**
 * Pure calculation function for screen configuration based on canvas dimensions
 * or window viewport defaults, optionally subtracting safe area insets.
 *
 * When `insets` are provided, the returned `width` and `height` represent the
 * inner content area (canvas client dimensions minus insets), which is the area
 * the game logical viewport and `ViewportSnapshot.game` should operate in.
 * This prevents the "half-right clipping" and HUD misalignment bugs where the
 * game viewport and safe-area insets were computed independently.
 *
 * If `insets` are omitted, the function falls back to checking CSS
 * `--safe-area-inset-*` custom properties on the document element (set by
 * the app's SafeAreaProvider), so the function
 * works automatically on the web when the app uses `SafeAreaProvider`.
 *
 * @param canvas - Optional HTML Canvas element target.
 * @param insets - Optional safe area insets. If provided, these are subtracted
 *   from canvas dimensions. If omitted, CSS `--safe-area-inset-*` properties
 *   are checked as fallback. Default behavior (no insets) is when both are
 *   omitted.
 * @returns Screen configuration object `{ width, height, pixelRatio }`.
 * @public
 */
export function calculateScreenConfig(
  canvas?: HTMLCanvasElement,
  insets?: ScreenConfigInsets | null
): { width: number; height: number; pixelRatio: number } {
  let width = 800;
  let height = 600;
  let pixelRatio = 1;

  // Helper: subtract insets from raw dimensions, ensuring non-negative result.
  const subtractInsets = (rawW: number, rawH: number, insets: ScreenConfigInsets | null | undefined) => {
    const left = insets?.left ?? 0;
    const right = insets?.right ?? 0;
    const top = insets?.top ?? 0;
    const bottom = insets?.bottom ?? 0;
    // If no explicit insets provided (null or undefined), try CSS custom properties fallback
    const useCssFallback = insets == null;
    if (useCssFallback && typeof document !== "undefined") {
      try {
        const style = getComputedStyle(document.documentElement);
        const cssTop = parseInt(style.getPropertyValue("--safe-area-inset-top") || "0", 10);
        const cssRight = parseInt(style.getPropertyValue("--safe-area-inset-right") || "0", 10);
        const cssBottom = parseInt(style.getPropertyValue("--safe-area-inset-bottom") || "0", 10);
        const cssLeft = parseInt(style.getPropertyValue("--safe-area-inset-left") || "0", 10);
        return {
          width: rawW - cssLeft - cssRight,
          height: rawH - cssTop - cssBottom
        };
      } catch {
        // fall through to raw dimensions
      }
    }
    return {
      width: rawW - left - right,
      height: rawH - top - bottom
    };
  };

  if (canvas) {
    const rawWidth = canvas.clientWidth || canvas.width || 800;
    const rawHeight = canvas.clientHeight || canvas.height || 600;
    const insetDims = subtractInsets(rawWidth, rawHeight, insets);
    // Assign to the outer `let` bindings. The previous destructured `const`
    // shadowed them, so subtracted dimensions never propagated to the caller.
    width = Math.max(0, insetDims.width);
    height = Math.max(0, insetDims.height);
  } else if (typeof window !== "undefined") {
    width = window.innerWidth || 800;
    height = window.innerHeight || 600;
    pixelRatio = window.devicePixelRatio || 1;
    // When no canvas and no explicit insets, still try CSS fallback for window dims
    if (insets === undefined) {
      try {
        const style = getComputedStyle(document.documentElement);
        const cssTop = parseInt(style.getPropertyValue("--safe-area-inset-top") || "0", 10);
        const cssRight = parseInt(style.getPropertyValue("--safe-area-inset-right") || "0", 10);
        const cssBottom = parseInt(style.getPropertyValue("--safe-area-inset-bottom") || "0", 10);
        const cssLeft = parseInt(style.getPropertyValue("--safe-area-inset-left") || "0", 10);
        width -= cssLeft + cssRight;
        height -= cssTop + cssBottom;
        width = Math.max(0, width);
        height = Math.max(0, height);
      } catch {
        // fall through to raw window dimensions
      }
    }
  }

  return { width, height, pixelRatio };
}

/**
 * Options for initializing a `GamePresentationShell`.
 *
 * @public
 */
export interface GamePresentationShellOptions {
  /** Platform-agnostic audio player instance. */
  audio?: IAudioPlayer;
  /** HTML Canvas Element target for rendering and viewport dimensions. */
  canvas?: HTMLCanvasElement;
}

/**
 * Presentation shell encapsulating audio, scene management, rendering viewport,
 * and window resize lifecycle around a game simulation instance.
 *
 * @typeParam TComponents - Component registry type.
 * @typeParam TEvents - Event registry type.
 * @typeParam TInput - Input action dictionary type.
 * @typeParam TBlueprints - Blueprint registry map type.
 *
 * @public
 */
export class GamePresentationShell<
  TComponents extends ComponentRegistry = ComponentRegistry,
  TEvents extends EventRegistry = EventRegistry,
  TInput extends object = Record<string, unknown>,
  TBlueprints extends BlueprintRegistryMap<TComponents> = BlueprintRegistryMap<TComponents>
> {
  /** The underlying game simulation instance. */
  public readonly game: BaseGame<unknown, TInput, TComponents, TEvents, TBlueprints>;
  /** Audio player service instance. */
  public audio: IAudioPlayer;
  /** Scene manager for data-driven scene lifecycle and narrative transitions. */
  public sceneManager: SceneManager<TComponents>;
  /** Target HTML canvas element when running in browser environment. */
  public canvas?: HTMLCanvasElement;
  /** Resolved viewport snapshot in presentation scope (ADR-021: not a snapshot resource). */
  public viewportSnapshot?: ViewportSnapshot;
  private lastViewportInputKey?: string;
  private resizeListenerBound?: () => void;

  /**
   * Constructs a `GamePresentationShell` wrapping a `BaseGame` instance.
   *
   * @param game - The game simulation instance to wrap.
   * @param options - Presentation shell configuration options.
   */
  constructor(
    game: BaseGame<unknown, TInput, TComponents, TEvents, TBlueprints>,
    options: GamePresentationShellOptions = {}
  ) {
    this.game = game;
    this.audio = options.audio ?? game.audio ?? new NullAudioPlayer();
    this.sceneManager = game.sceneManager;
    this.canvas = options.canvas;
  }

  /**
   * Calculates current screen configuration based on canvas dimensions, window inner size, or default fallback (800x600).
   *
   * @returns `ScreenConfig` object `{ width, height, pixelRatio }`.
   */
  public calculateScreenConfig(): { width: number; height: number; pixelRatio: number } {
    // Pass null for insets; the module-level calculateScreenConfig will fall back
    // to checking CSS --safe-area-inset-* custom properties (set by the app's
    // SafeAreaProvider), so the function works automatically on the web.
    return calculateScreenConfig(this.canvas, null);
  }

  /**
   * Recalculates screen config and updates the `"ScreenConfig"` resource on the game's world.
   * When running on the web with SafeAreaProvider, CSS --safe-area-inset-* properties
   * are automatically subtracted, so the logical viewport matches the inner content area.
   */
  public handleScreenResize(): void {
    const config = this.calculateScreenConfig();
    this.game.world.setResource("ScreenConfig", config);
  }

  /**
   * Resolves and publishes a ViewportSnapshot in presentation scope.
   *
   * Churn control: if the input (excluding revision) is identical to the last
   * accepted input, no new snapshot is published and the previous snapshot is
   * returned. Revisions are assigned by the caller via `input.revision`.
   *
   * Per ADR-021 the snapshot is published as a (non-snapshot) World resource
   * for renderer/input access, consistent with "ScreenConfig". It is NOT
   * registered as a snapshot resource, so it stays outside rollback state.
   */
  public updateViewport(input: ViewportResolveInput): ViewportResolveResult {
    const { revision: _revision, ...rest } = input;
    const key = JSON.stringify(rest);
    if (this.lastViewportInputKey === key && this.viewportSnapshot) {
      return { status: "success", snapshot: this.viewportSnapshot };
    }

    const result = resolveViewport(input);
    if (result.status === "success") {
      this.viewportSnapshot = result.snapshot;
      this.lastViewportInputKey = key;
      this.game.world.setResource("ViewportSnapshot", result.snapshot);
    }
    return result;
  }

  public getViewportSnapshot(): ViewportSnapshot | undefined {
    return this.viewportSnapshot;
  }

  /**
   * Attaches a window resize event listener that delegates to `handleScreenResize()`.
   */
  public registerResizeListener(): void {
    this.resizeListenerBound = bindWindowResizeListener(this.resizeListenerBound, () => this.handleScreenResize());
  }

  /**
   * Removes the window resize event listener if previously registered.
   */
  public unregisterResizeListener(): void {
    unbindWindowResizeListener(this.resizeListenerBound);
    this.resizeListenerBound = undefined;
  }

  /**
   * Common setup helper for arcade minigame presentation. Sets screen config, registers resize listener, and saves canvas reference.
   *
   * @param canvas - Optional HTML canvas element.
   */
  public setupCommonArcadeResources(canvas?: HTMLCanvasElement): void {
    if (canvas) {
      this.canvas = canvas;
    }
    this.handleScreenResize();
    this.registerResizeListener();
  }

  /**
   * Unregisters event listeners and disposes presentation shell resources.
   */
  public destroy(): void {
    this.unregisterResizeListener();
  }
}
