import type { AudioAssetSource, AudioPlayOptions, LoopPlayOptions } from "./AudioTypes";

/**
 * Contract interface for audio playback services across platforms (web, mobile, headless).
 *
 * @remarks
 * Implementations manage sound effect (SFX) loading and playback, background music (BGM) playback state,
 * volume settings, and 2D spatial audio positioning.
 *
 * Promises returned by asynchronous operations like `loadSFX` resolve when the underlying audio resources
 * are buffered and ready for low-latency triggering.
 *
 * Asset sources (`loadSFX`, `playBGM`) and playback options (`playSFX`, `playLoop`, `updateLoop`) are
 * distinct contracts: a source identifies *what* to load, while playback options tune *how* a loaded
 * sound is triggered.
 *
 * @example
 * ```ts
 * const audioPlayer: IAudioPlayer = new NullAudioPlayer();
 * await audioPlayer.loadSFX("laser", { uri: "assets/sfx/laser.wav" });
 * audioPlayer.playSFX("laser");
 * ```
 *
 * @public
 */
export interface IAudioPlayer {
  /**
   * Asynchronously preloads a sound effect resource.
   *
   * @param id - Unique identifier for the sound effect.
   * @param source - Audio asset source: URL/path string, native module ID, or `{ uri | path | source }` descriptor.
   * @returns A promise that resolves when the audio clip is fully loaded and ready for playback.
   *
   * @example
   * ```ts
   * await audio.loadSFX("explosion", { uri: "assets/sfx/explosion.wav" });
   * ```
   */
  loadSFX(id: string, source: AudioAssetSource): Promise<void>;

  /**
   * Plays a preloaded sound effect.
   *
   * @param id - Unique identifier of the sound effect to trigger.
   * @param options - Optional playback configuration options (e.g. volume, pitch, cooldown).
   * @returns Void.
   *
   * @example
   * ```ts
   * audio.playSFX("laser", { volume: 0.8 });
   * ```
   */
  playSFX(id: string, options?: AudioPlayOptions): void;

  /**
   * Starts playback of a background music track.
   *
   * @param id - Unique identifier of the background music track.
   * @param source - Optional audio asset source (URL/path string, native module ID, or `{ uri | path | source }` descriptor).
   * Defaults to resolving `id` through the player's manifest/asset lookup.
   * @returns Void.
   *
   * @example
   * ```ts
   * audio.playBGM("stage1_theme", "/assets/audio/stage1_theme.mp3");
   * ```
   */
  playBGM(id: string, source?: AudioAssetSource): void;

  /**
   * Stops active background music playback completely.
   *
   * @returns Void.
   *
   * @example
   * ```ts
   * audio.stopBGM();
   * ```
   */
  stopBGM(): void;

  /**
   * Pauses active background music playback at its current position.
   *
   * @returns Void.
   *
   * @example
   * ```ts
   * audio.pauseBGM();
   * ```
   */
  pauseBGM(): void;

  /**
   * Adjusts the global master volume level.
   *
   * @param v - Volume ratio between 0.0 (silent) and 1.0 (full output).
   * @returns Void.
   *
   * @example
   * ```ts
   * audio.setMasterVolume(0.5);
   * ```
   */
  setMasterVolume(v: number): void;

  /**
   * Adjusts the sound effects (SFX) bus volume level.
   *
   * @param v - Volume ratio between 0.0 (silent) and 1.0 (full output).
   * @returns Void.
   *
   * @example
   * ```ts
   * audio.setSFXVolume(0.8);
   * ```
   */
  setSFXVolume(v: number): void;

  /**
   * Adjusts the background music (BGM) bus volume level.
   *
   * @param v - Volume ratio between 0.0 (silent) and 1.0 (full output).
   * @returns Void.
   *
   * @example
   * ```ts
   * audio.setBGMVolume(0.6);
   * ```
   */
  setBGMVolume(v: number): void;

  /**
   * Plays a sound effect with 2D spatial panning and distance attenuation.
   *
   * @param id - Unique identifier of the sound effect.
   * @param x - Sound emitter X coordinate in world space.
   * @param y - Sound emitter Y coordinate in world space.
   * @param listenerX - Audio listener X coordinate in world space.
   * @param listenerY - Audio listener Y coordinate in world space.
   * @param maxDistance - Maximum distance beyond which the audio is completely attenuated.
   * @returns Void.
   *
   * @example
   * ```ts
   * audio.playSpatialSFX("engine_hum", 100, 200, 150, 200, 500);
   * ```
   */
  playSpatialSFX(
    id: string,
    x: number,
    y: number,
    listenerX: number,
    listenerY: number,
    maxDistance: number
  ): void;

  /**
   * Optional teardown method to release native or web audio resources.
   */
  dispose?(): void;

  /**
   * Optional teardown method alias to release native or web audio resources.
   */
  releaseAll?(): void;

  /**
   * Optional method to start a looping sound effect (e.g., engine idle, skid).
   * @param id - Sound effect identifier.
   * @param options - Loop playback options (volume and playbackRate).
   */
  playLoop?(id: string, options?: LoopPlayOptions): void;

  /**
   * Optional method to stop a looping sound effect.
   * @param id - Sound effect identifier.
   */
  stopLoop?(id: string): void;

  /**
   * Optional method to update a running loop's playback rate and/or volume.
   * @param id - Sound effect identifier.
   * @param options - Updated loop playback options (volume and playbackRate).
   */
  updateLoop?(id: string, options?: LoopPlayOptions): void;
}

/**
 * A fallback implementation of {@link IAudioPlayer} that performs no operations.
 * Suitable for headless environments, server execution, or unit testing.
 *
 * @remarks
 * All playback and volume control methods execute as no-ops. `loadSFX` returns an instantly resolving promise.
 *
 * @example
 * ```ts
 * const nullAudio = new NullAudioPlayer();
 * nullAudio.playSFX("explosion"); // Safe no-op in headless/server tests
 * ```
 *
 * @public
 */
export class NullAudioPlayer implements IAudioPlayer {
  /**
   * No-op implementation of sound effect preloading.
   *
   * @param _id - Ignored sound identifier.
   * @param _source - Ignored audio asset source.
   * @returns A promise that resolves immediately.
   *
   * @example
   * ```ts
   * await nullAudio.loadSFX("shot", "assets/sfx/shot.wav");
   * ```
   */
  public async loadSFX(_id: string, _source: AudioAssetSource): Promise<void> {}

  /**
   * No-op implementation of sound effect trigger.
   *
   * @param _id - Ignored sound identifier.
   * @param _options - Ignored playback options.
   * @returns Void.
   *
   * @example
   * ```ts
   * nullAudio.playSFX("shot");
   * ```
   */
  public playSFX(_id: string, _options?: AudioPlayOptions): void {}

  /**
   * No-op implementation of background music playback.
   *
   * @param _id - Ignored track identifier.
   * @param _source - Ignored audio asset source.
   * @returns Void.
   *
   * @example
   * ```ts
   * nullAudio.playBGM("bgm_main");
   * ```
   */
  public playBGM(_id: string, _source?: AudioAssetSource): void {}

  /**
   * No-op implementation of background music stopping.
   *
   * @returns Void.
   *
   * @example
   * ```ts
   * nullAudio.stopBGM();
   * ```
   */
  public stopBGM(): void {}

  /**
   * No-op implementation of background music pausing.
   *
   * @returns Void.
   *
   * @example
   * ```ts
   * nullAudio.pauseBGM();
   * ```
   */
  public pauseBGM(): void {}

  /**
   * No-op implementation of master volume adjustment.
   *
   * @param _v - Ignored volume level.
   * @returns Void.
   *
   * @example
   * ```ts
   * nullAudio.setMasterVolume(1.0);
   * ```
   */
  public setMasterVolume(_v: number): void {}

  /**
   * No-op implementation of SFX bus volume adjustment.
   *
   * @param _v - Ignored volume level.
   * @returns Void.
   *
   * @example
   * ```ts
   * nullAudio.setSFXVolume(1.0);
   * ```
   */
  public setSFXVolume(_v: number): void {}

  /**
   * No-op implementation of BGM bus volume adjustment.
   *
   * @param _v - Ignored volume level.
   * @returns Void.
   *
   * @example
   * ```ts
   * nullAudio.setBGMVolume(1.0);
   * ```
   */
  public setBGMVolume(_v: number): void {}

  /**
   * No-op implementation of spatial sound effect playback.
   *
   * @param _id - Ignored sound identifier.
   * @param _x - Ignored sound X position.
   * @param _y - Ignored sound Y position.
   * @param _listenerX - Ignored listener X position.
   * @param _listenerY - Ignored listener Y position.
   * @param _maxDistance - Ignored distance threshold.
   * @returns Void.
   *
   * @example
   * ```ts
   * nullAudio.playSpatialSFX("footstep", 0, 0, 0, 0, 100);
   * ```
   */
  public playSpatialSFX(
    _id: string,
    _x: number,
    _y: number,
    _listenerX: number,
    _listenerY: number,
    _maxDistance: number
  ): void {}

  public playLoop(_id: string, _options?: LoopPlayOptions): void {}
  public stopLoop(_id: string): void {}
  public updateLoop(_id: string, _options?: LoopPlayOptions): void {}
}
