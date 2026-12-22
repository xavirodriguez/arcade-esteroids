/**
 * Xoshiro128** seeded PRNG (Blackman & Vigna), translated from xoshiro128starstar.c.
 *
 * @remarks
 * Deterministic across JS engines (uses only 32-bit integer ops via Math.imul and shifts).
 * State is 4× u32. Not cryptographically secure.
 * @public
 */

const rotl = (x: number, k: number): number => ((x << k) | (x >>> (32 - k))) >>> 0;

const JUMP = [0x8764000b, 0xf542d2d3, 0x6fa035c3, 0x77f2db5b] as const;

/** splitmix32 step used to expand a numeric seed into 4 state words. */
function splitmix32(state: { v: number }): number {
  state.v = (state.v + 0x9e3779b9) >>> 0;
  let z = state.v;
  z = (z ^ (z >>> 16)) >>> 0;
  z = Math.imul(z, 0x21f0aaad) >>> 0;
  z = (z ^ (z >>> 15)) >>> 0;
  z = Math.imul(z, 0x735a2d97) >>> 0;
  z = (z ^ (z >>> 15)) >>> 0;
  return z >>> 0;
}

export class SeededRandom {
  private s: Uint32Array;
  private lastSeed = 0;
  private locked = false;

  constructor(seed: number | Uint32Array = 1) {
    if (seed instanceof Uint32Array) {
      if (seed.length !== 4) throw new Error("SeededRandom: state must be Uint32Array(4)");
      this.s = new Uint32Array(seed); // copy on entry
      this.lastSeed = 0;
    } else {
      this.lastSeed = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 0;
      this.s = SeededRandom.expandSeed(this.lastSeed);
    }
    if (this.s[0] === 0 && this.s[1] === 0 && this.s[2] === 0 && this.s[3] === 0) {
      throw new Error("SeededRandom: all-zero state is invalid");
    }
  }

  private static expandSeed(seed: number): Uint32Array {
    const st = { v: seed >>> 0 };
    return new Uint32Array([splitmix32(st), splitmix32(st), splitmix32(st), splitmix32(st)]);
  }

  /** Raw u32 output (unsigned). Reference-algorithm output. */
  nextUint32(): number {
    if (this.locked) {
      throw new Error("SeededRandom: Gameplay context is locked. Random cannot be generated during this phase.");
    }
    const s = this.s;
    const result = (rotl(Math.imul(s[0], 5) >>> 0, 7) * 9) >>> 0;
    const t = (s[1] << 9) >>> 0;
    s[0] = (s[0] ^ s[3]) >>> 0;
    s[1] = (s[1] ^ s[0]) >>> 0;
    s[2] = (s[2] ^ s[1]) >>> 0;
    s[3] = (s[3] ^ s[2]) >>> 0;
    s[2] = (s[2] ^ t) >>> 0;
    s[3] = rotl(s[3], 11);
    return result >>> 0;
  }

  /** Float in [0, 1) — backward-compatible with RandomService.next(). */
  next(): number {
    return this.nextUint32() / 4294967296;
  }

  /** Float in [0, 1) with 32-bit resolution (double). Alias of next(). */
  nextFloat(): number {
    return this.next();
  }

  /** Float in [min, max). Backward-compatible with RandomService.range. */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Alias of range(). */
  nextRange(min: number, max: number): number {
    return this.range(min, max);
  }

  /** Integer in [min, max) — exclusive max, matching RandomService.rangeInt. */
  nextInt(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min));
  }

  /** Alias of nextInt(). */
  rangeInt(min: number, max: number): number {
    return this.nextInt(min, max);
  }

  /** Boolean with probability p (default 0.5). */
  nextBoolean(p = 0.5): boolean {
    return this.next() < p;
  }

  /** Lock gameplay RNG (throws on next()). */
  lock(): void { this.locked = true; }
  /** Unlock gameplay RNG. */
  unlock(): void { this.locked = false; }
  /** Whether locked. */
  isLocked(): boolean { return this.locked; }

  /** Last numeric seed used (compat with RandomService.getSeed). */
  getSeed(): number { return this.lastSeed; }
  /** Re-seed from a numeric seed via splitmix32 (compat with RandomService.setSeed). */
  setSeed(seed: number): void {
    this.lastSeed = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 0;
    this.s = SeededRandom.expandSeed(this.lastSeed);
  }

  /** Returns a copy of the internal state. */
  getState(): Uint32Array {
    return new Uint32Array(this.s);
  }

  /** Sets state (copied). Rejects all-zero state. */
  setState(state: Uint32Array): void {
    if (!(state instanceof Uint32Array) || state.length !== 4) {
      throw new Error("SeededRandom: state must be Uint32Array(4)");
    }
    if (state[0] === 0 && state[1] === 0 && state[2] === 0 && state[3] === 0) {
      throw new Error("SeededRandom: all-zero state is invalid");
    }
    this.s = new Uint32Array(state);
  }

  /**
   * Forks a child stream: child takes current state, parent jumps 2^64.
   * Each fork reserves a non-overlapping 2^64 block. Fork order is deterministic.
   */
  fork(): SeededRandom {
    const child = new SeededRandom(this.getState());
    this.jump();
    return child;
  }

  /** Advances state by 2^64 steps (jump). */
  jump(): void {
    const s = this.s;
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
    for (let i = 0; i < 4; i++) {
      for (let b = 0; b < 32; b++) {
        if ((JUMP[i] & (1 << b)) !== 0) {
          s0 = (s0 ^ s[0]) >>> 0;
          s1 = (s1 ^ s[1]) >>> 0;
          s2 = (s2 ^ s[2]) >>> 0;
          s3 = (s3 ^ s[3]) >>> 0;
        }
        this.nextUint32();
      }
    }
    this.s = new Uint32Array([s0, s1, s2, s3]);
  }
}
