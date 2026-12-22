/**
 * Simulation speed scaling resource.
 *
 * @remarks
 * `scale=1` is normal speed, `0.5` halves scaled-system deltas, and `0`
 * suspends authoritative simulation progression. Presentation and explicitly
 * unscaled systems continue with real delta time. This is deterministic
 * scheduler state and the plain `{ scale, remainingDuration? }` shape is
 * included in snapshots/rollback. It does not replace `IsPaused` or
 * `GameplayFreeze`, whose lifecycle and ownership semantics remain distinct.
 *
 * The class is retained for API compatibility; snapshot-bound state should use
 * the structurally identical plain-data shape.
 *
 * @public
 */
export interface TimeScaleState {
  scale: number;
  remainingDuration?: number;
}

export class TimeScale implements TimeScaleState {
  public scale: number = 1.0;
  public remainingDuration?: number;

  constructor(scale: number = 1.0, remainingDuration?: number) {
    this.scale = scale;
    this.remainingDuration = remainingDuration;
  }

  /**
   * Resets time scale back to standard 1.0 speed.
   */
  public reset(): void {
    this.scale = 1.0;
    this.remainingDuration = undefined;
  }

  /**
   * Pauses simulation by setting scale to 0.0.
   */
  public pause(): void {
    this.scale = 0.0;
  }

  /**
   * Applies a temporary time scale factor for a specified duration in seconds.
   */
  public setTemporary(scale: number, durationSeconds: number): void {
    this.scale = scale;
    this.remainingDuration = durationSeconds;
  }
}
