import { IAssetProvider } from "./AssetLoader";
import type { AssetSource } from "./AssetTypes";

/**
 * Normalizes any {@link AssetSource} into the locator string understood by web APIs.
 * Web has no bundler module IDs, so numeric and descriptor sources resolve to their locator string.
 */
function normalizeAssetSource(source: AssetSource): string {
  if (typeof source !== "object" || !source) {
    return String(source);
  }

  const locator =
    source.uri ?? source.localUri ?? source.src ?? source.default ?? source.path ?? source.source;
  return locator !== undefined ? String(locator) : String(source);
}

/**
 * Default browser and HTML5 implementation of {@link IAssetProvider}.
 *
 * @remarks
 * Uses standard browser APIs (`HTMLImageElement`, `HTMLAudioElement`, `FontFace`, and `fetch`) when executing
 * in web browser contexts, with fallback object stubs when running in Node.js, unit tests, or server environments.
 *
 * @example
 * ```ts
 * const provider = new WebAssetProvider();
 * const img = await provider.loadImage("assets/sprites/ship.png");
 * const audio = await provider.loadAudio("assets/audio/laser.wav");
 * ```
 *
 * @public
 */
export class WebAssetProvider implements IAssetProvider {
  /**
   * Loads an image using the browser `Image` constructor or returns a mock handle in non-browser contexts.
   *
   * @param source - Unified asset source (path/URI string, module ID, or descriptor object).
   * @returns Promise resolving to an `HTMLImageElement` in browser or mock image object in server/headless contexts.
   */
  public async loadImage(source: AssetSource): Promise<unknown> {
    const normalized = normalizeAssetSource(source);
    if (typeof Image === "undefined") {
      return { src: normalized, width: 64, height: 64, complete: true };
    }

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(new Error(`WebAssetProvider: Failed to load image asset at ${normalized}: ${err}`));
      img.src = normalized;
    });
  }

  /**
   * Loads an audio element using the browser `Audio` constructor or fallback object.
   *
   * @param source - Unified asset source (path/URI string, module ID, or descriptor object).
   * @returns Promise resolving to an `HTMLAudioElement` in browser or mock audio handle in server/headless contexts.
   */
  public async loadAudio(source: AssetSource): Promise<unknown> {
    const normalized = normalizeAssetSource(source);
    if (typeof Audio === "undefined") {
      return { src: normalized, type: "audio" };
    }

    return new Promise((resolve, reject) => {
      const audio = new Audio();
      audio.oncanplaythrough = () => resolve(audio);
      audio.onerror = (err) => reject(new Error(`WebAssetProvider: Failed to load audio asset at ${normalized}: ${err}`));
      audio.src = normalized;
    });
  }

  /**
   * Loads a font using the browser `FontFace` API and registers it with `document.fonts`.
   *
   * @param source - Unified asset source (path/URI string, module ID, or descriptor object).
   * @returns Promise resolving to the loaded `FontFace` instance or fallback handle.
   */
  public async loadFont(source: AssetSource): Promise<unknown> {
    const normalized = normalizeAssetSource(source);
    if (typeof document === "undefined" || !("FontFace" in window)) {
      return { font: normalized };
    }

    try {
      const fontName = normalized.split("/").pop()?.split(".")[0] || "CustomFont";
      const fontUrl = `url(${normalized})`;
      if (typeof FontFace === "undefined") {
        return { font: normalized };
      }
      const fontFace = new FontFace(fontName, fontUrl);
      const loaded = await fontFace.load();
      // FontFaceSet.add() is a standard browser API (MDN) that TS lib.dom does not
      // declare; narrow with an intersection instead of weakening the whole set.
      (document.fonts as FontFaceSet & { add(font: FontFace): void }).add(loaded);
      return loaded;
    } catch {
      return { font: normalized };
    }
  }

  /**
   * Generic resource loader that fetches and parses JSON resources from specified paths.
   *
   * @param source - Unified asset source (path/URI string, module ID, or descriptor object).
   * @returns Promise resolving to parsed JSON data object or empty object if fetch is unavailable.
   */
  public async load(source: AssetSource): Promise<unknown> {
    if (typeof fetch === "undefined") {
      return {};
    }
    const url = normalizeAssetSource(source);
    const response = await fetch(url);
    return response.json();
  }
}
