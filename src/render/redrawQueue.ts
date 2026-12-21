import type { TerrainRegion } from './terrainArt';

/** Small, coalesced jobs. Updating the same patch replaces pending work, never appends it. */
export class RedrawQueue {
  private readonly pending = new Set<number>();
  readonly columns: number;
  constructor(readonly w: number, readonly h: number, readonly side = 4) {
    this.columns = Math.ceil(w / side);
  }
  get size(): number { return this.pending.size; }
  clear(): void { this.pending.clear(); }
  hasTile(i: number): boolean {
    return this.pending.has(Math.floor(Math.floor(i / this.w) / this.side) * this.columns + Math.floor((i % this.w) / this.side));
  }
  mark(r: TerrainRegion): void {
    const x0 = Math.max(0, Math.floor(r.x0 / this.side)), y0 = Math.max(0, Math.floor(r.y0 / this.side));
    const x1 = Math.min(this.columns, Math.ceil(r.x1 / this.side)), y1 = Math.min(Math.ceil(this.h / this.side), Math.ceil(r.y1 / this.side));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) this.pending.add(y * this.columns + x);
  }
  tile(i: number, padding: number): void {
    if (!Number.isInteger(i) || i < 0 || i >= this.w * this.h) return;
    const x = i % this.w, y = Math.floor(i / this.w);
    this.mark({ x0: x - padding, y0: y - padding, x1: x + padding + 1, y1: y + padding + 1 });
  }
  /** Visible work first, then nearest background. A pending job reads the latest state. */
  take(view: TerrainRegion): TerrainRegion | undefined {
    let best = -1, score = Infinity;
    const cx = (view.x0 + view.x1) / 2, cy = (view.y0 + view.y1) / 2;
    for (const id of this.pending) {
      const x = (id % this.columns) * this.side, y = Math.floor(id / this.columns) * this.side;
      const visible = x < view.x1 && y < view.y1 && x + this.side > view.x0 && y + this.side > view.y0;
      const d = (visible ? 0 : this.w + this.h + this.side) + Math.abs(x + this.side / 2 - cx) + Math.abs(y + this.side / 2 - cy);
      if (d < score) { score = d; best = id; }
    }
    if (best < 0) return;
    this.pending.delete(best);
    const x0 = (best % this.columns) * this.side, y0 = Math.floor(best / this.columns) * this.side;
    return { x0, y0, x1: Math.min(this.w, x0 + this.side), y1: Math.min(this.h, y0 + this.side) };
  }
}
