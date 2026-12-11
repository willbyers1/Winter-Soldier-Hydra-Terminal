/**
 * Deterministic Mulberry32 PRNG so telemetry waveforms and unit tests are reproducible.
 */
export class SeededPrng {
  private state: number;

  constructor(seed = 0x57533031) {
    this.state = seed >>> 0;
  }

  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  signed(): number {
    return this.next() * 2 - 1;
  }
}
