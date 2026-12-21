/** Ograniczona historia rzeczywistych klatek; używana tylko przy otwartym F8. */
export class FrameWindow {
  private samples = new Float64Array(240);
  private cursor = 0;
  private size = 0;
  clear(): void { this.cursor = this.size = 0; }
  record(ms: number): void {
    if (!Number.isFinite(ms) || ms <= 0) return;
    this.samples[this.cursor] = ms;
    this.cursor = (this.cursor + 1) % this.samples.length;
    this.size = Math.min(this.size + 1, this.samples.length);
  }
  stats(): { median: number; p95: number; p99: number; max: number; over50: number; count: number } {
    const sorted = this.samples.slice(0, this.size).sort();
    const at = (p: number) => sorted[Math.min(this.size - 1, Math.floor(this.size * p))] ?? 0;
    return { median: at(.5), p95: at(.95), p99: at(.99), max: at(1), over50: sorted.filter(ms => ms > 50).length, count: this.size };
  }
}
