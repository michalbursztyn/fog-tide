/** Motion is independent of state patches, but never of its initial snapshot. */
export class MotionInbox<T extends { base?: number; units?: unknown[]; owned?: unknown; gone?: unknown }> {
  private base: number | null = null;
  private queued: { value: T; size: number }[] = [];
  private numbers = 0;
  reset(): void { this.base = null; this.queued = []; this.numbers = 0; }
  accept(value: T): boolean {
    const base = value.base ?? 0;
    if (!Number.isSafeInteger(base) || base < 0) throw Error('Nieprawidłowa baza ruchu');
    if (this.base !== null && base <= this.base) return base === this.base;
    const owned = Array.isArray(value.owned) ? value.owned : [];
    const size = (value.units?.length ?? 0) * 3 + owned.reduce((sum, row) => sum + (Array.isArray(row) ? row.length : 80), 0)
      + (Array.isArray(value.gone) ? value.gone.length : 0);
    if (this.queued.length >= 64 || this.numbers + size > 1_000_000) throw new MotionInboxOverflow();
    this.queued.push({ value, size }); this.numbers += size;
    return false;
  }
  snapshot(base: number): T[] {
    this.base = base;
    const ready: T[] = [], future: typeof this.queued = [];
    this.numbers = 0;
    for (const entry of this.queued) {
      const epoch = entry.value.base ?? 0;
      if (epoch === base) ready.push(entry.value);
      else if (epoch > base) { future.push(entry); this.numbers += entry.size; }
    }
    this.queued = future; return ready;
  }
}
export class MotionInboxOverflow extends Error {
  constructor() { super('Zbyt dużo ruchu przed migawką'); }
}
