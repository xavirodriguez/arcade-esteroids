/**
 * Typed audio contracts shared by the engine and its platform backends.
 *
 * @remarks
 * Audio asset **sources** (what to load/play) are distinct from **playback options**
 * (how to play an already loaded sound). Keeping them as separate types prevents
 * passing playback options where a source is expected.
 *
 * @packageDocumentation
 */

export type AssetSource = string | number | { uri: string };

/**
 * Source accepted when loading or playing an audio asset.
 *
 * @remarks
 * Alias of the shared {@link AssetSource} contract so asset and audio loading agree:
 * - `string`: URL or asset path (web resolves it directly; native resolves it through
 *   the bundled native audio manifest).
 * - `number`: bundler module ID produced by `require()` (native only).
 * - object: descriptor with a locator (`uri`, `localUri`, `src`, `default`, `path`,
 *   or `source`) holding a string or module ID.
 *
 * @public
 */
export type AudioAssetSource = AssetSource;

/**
 * Definition of an audio asset entry in the central audio registry.
 * @public
 */
export interface AudioAssetDefinition {
  /** Unique string key or identifier for the audio clip. */
  id: string;
  /** File path, URI, or URL to the audio asset. */
  path: string;
}

/**
 * Options for playing a sound effect with game feel / juice parameters.
 * @public
 */
export interface AudioPlayOptions {
  /** Relative volume scalar between 0.0 and 1.0. */
  volume?: number;
  /** Pitch variation percentage (e.g., 0.05 for ±5%). */
  pitchRange?: number;
  /** Minimum elapsed time in milliseconds before sound re-triggering. */
  cooldownMs?: number;
  /** Frequency offset detune value in cents. */
  detune?: number;
  /** Playback rate multiplier. */
  playbackRate?: number;
}

/**
 * Playback options for a running loop (used by `playLoop` and `updateLoop`).
 * @public
 */
export type LoopPlayOptions = Pick<AudioPlayOptions, "volume" | "playbackRate">;
