import type { World } from "../ecs/World";
import type { ComponentRegistry } from "../ecs/Component";

/**
 * Aggregated frame-time percentiles and count measured by a renderer.
 * @public
 */
export interface FrameTimeStats {
  /** Median frame duration in milliseconds. */
  p50: number;
  /** 95th percentile frame duration in milliseconds. */
  p95: number;
  /** 99th percentile frame duration in milliseconds. */
  p99: number;
  /** Number of recorded frames currently held in the ring buffer. */
  count: number;
  /** Most recently recorded frame duration in milliseconds. */
  lastFrameMs: number;
}

/**
 * Non-snapshot world resource key storing the active renderer's frame-time stats.
 * @public
 */
export const RENDER_FRAME_STATS_RESOURCE = "RenderFrameStats";

let activeRenderP95Ms = 0;

/**
 * Returns the latest p95 frame time (in ms) reported by a renderer.
 * @public
 */
export function getActiveRenderP95Ms(): number {
  return activeRenderP95Ms;
}

/**
 * Updates the active p95 frame time (in ms) used by adaptive presentation systems.
 * @public
 */
export function setActiveRenderP95Ms(p95Ms: number): void {
  activeRenderP95Ms = Number.isFinite(p95Ms) && p95Ms >= 0 ? p95Ms : 0;
}

/**
 * Ring-buffer frame-time meter computing p50, p95, and p99 percentiles without
 * allocating on every `getStats()` call once initialized.
 * @public
 */
export class FrameTimeMeter {
  private readonly buffer: Float64Array;
  private readonly sortScratch: Float64Array;
  private pointer = 0;
  private count = 0;

  constructor(size = 300) {
    this.buffer = new Float64Array(size);
    this.sortScratch = new Float64Array(size);
  }

  /**
   * Records a frame duration sample in milliseconds.
   */
  public record(durationMs: number): void {
    this.buffer[this.pointer] = durationMs;
    this.pointer = (this.pointer + 1) % this.buffer.length;
    if (this.count < this.buffer.length) {
      this.count++;
    }
  }

  /**
   * Computes current frame-time percentiles, optionally writing into `out` to avoid allocation.
   */
  public getStats(out?: FrameTimeStats): FrameTimeStats {
    const target: FrameTimeStats = out ?? { p50: 0, p95: 0, p99: 0, count: 0, lastFrameMs: 0 };
    if (this.count === 0) {
      target.p50 = 0;
      target.p95 = 0;
      target.p99 = 0;
      target.count = 0;
      target.lastFrameMs = 0;
      return target;
    }

    const view = this.sortScratch.subarray(0, this.count);
    for (let i = 0; i < this.count; i++) {
      view[i] = this.buffer[i];
    }
    view.sort();

    const getPercentile = (p: number): number => {
      const idx = Math.min(Math.floor(this.count * p), this.count - 1);
      return view[idx];
    };

    const lastIdx = (this.pointer - 1 + this.buffer.length) % this.buffer.length;
    target.p50 = getPercentile(0.5);
    target.p95 = getPercentile(0.95);
    target.p99 = getPercentile(0.99);
    target.count = this.count;
    target.lastFrameMs = this.buffer[lastIdx] ?? 0;
    return target;
  }

  /**
   * Returns the number of samples currently stored.
   */
  public getCount(): number {
    return this.count;
  }

  /**
   * Clears all recorded samples.
   */
  public reset(): void {
    this.pointer = 0;
    this.count = 0;
  }
}

/**
 * Records an adaptive frame-time sample and periodically publishes `RenderFrameStats`
 * and `activeRenderP95Ms` (once enough samples exist to avoid warmup spikes).
 * @public
 */
export function recordAdaptiveRenderSample<TRegistry extends ComponentRegistry>(
  world: World<TRegistry>,
  meter: FrameTimeMeter,
  durationMs: number,
  outStats: FrameTimeStats,
  sampleTick: number
): number {
  meter.record(durationMs);
  const nextTick = sampleTick + 1;
  // Recompute percentiles every 15 frames to keep sorting cost negligible.
  if (nextTick % 15 === 0) {
    meter.getStats(outStats);
    world.setResource(RENDER_FRAME_STATS_RESOURCE, outStats);
    if (outStats.count >= 15) {
      setActiveRenderP95Ms(outStats.p95);
    }
  }
  return nextTick;
}
