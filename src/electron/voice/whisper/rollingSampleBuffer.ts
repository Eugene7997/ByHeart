export class RollingSampleBuffer {
  private readonly ring: Float32Array;
  private totalSamplesAppended = 0;

  constructor(capacity: number) {
    this.ring = new Float32Array(capacity);
  }

  append(chunk: Float32Array) {
    for (let i = 0; i < chunk.length; i++) {
      this.ring[this.toRingIndex(this.totalSamplesAppended + i)] = chunk[i];
    }
    this.totalSamplesAppended += chunk.length;
  }

  /** Returns up to `count` of the newest samples, chronologically. */
  mostRecentChrono(count: number): Float32Array {
    const available = Math.min(this.totalSamplesAppended, this.ring.length);
    const n = Math.min(count, available);
    const firstIndex = this.totalSamplesAppended - n;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = this.ring[this.toRingIndex(firstIndex + i)];
    }
    return out;
  }

  private toRingIndex(sampleIndex: number): number {
    return sampleIndex % this.ring.length;
  }
}
