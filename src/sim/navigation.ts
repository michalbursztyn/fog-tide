// Immutable movement grid and resumable searches. No clock, DOM, random draws or live-state writes.
import { TERRAIN } from '../content/terrain';
import type { GameState } from './types';
import { derived, gateOpen, hostile } from './world';

export interface MovementClass { faction: number; avoidMist: boolean; breach: number }
export interface NavigationGrid {
  w: number; h: number; open: Uint8Array; corner: Uint8Array; cost: Float64Array;
}
export function navigationKey(s: GameState, faction: number): string {
  const d = derived(s);
  let relations = '';
  for (let f = 0; f < s.factions.length; f++) relations += hostile(s, faction, f) ? 'h' : gateOpen(s, faction, f) ? 'o' : 'c';
  return `${s.map.w}:${s.map.h}:${d.terrainVersion}:${d.wallVersion}:${relations}`;
}
export function navigationGrid(s: GameState, profile: MovementClass): NavigationGrid {
  const { w, h, terrain, elev } = s.map, d = derived(s), n = w * h;
  const open = new Uint8Array(n), corner = new Uint8Array(n), cost = new Float64Array(n);
  const relation = s.factions.map((_, f) => hostile(s, profile.faction, f) ? 2 : gateOpen(s, profile.faction, f) ? 0 : 1);
  for (let i = 0; i < n; i++) {
    const def = TERRAIN[terrain[i]], owner = d.wallOwner[i];
    const block = owner < 0 ? 0 : relation[owner] === 2 ? 2 : d.wallGate[i] && relation[owner] === 0 ? 0 : 1;
    open[i] = def.passable && (block === 0 || block === 2 && profile.breach > 0) ? 1 : 0;
    corner[i] = def.passable && block === 0 ? 1 : 0;
    // Diagonal movement multiplies terrain cost, but not mist or breach penalties (legacy path rule).
    cost[i] = (profile.avoidMist && elev[i] < s.tide.level + .02 && !d.anchor[i] ? 4 : 0)
      + (block === 2 ? profile.breach * (d.wallGate[i] ? .7 : 1) : 0);
  }
  return { w, h, open, corner, cost };
}

const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
const DIAG = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];

/** Separate per-search heaps allow interleaving and cancelling jobs without corrupting another search. */
class Heap {
  private keys: number[] = [];
  private priorities: number[] = [];
  get size(): number { return this.keys.length; }
  push(key: number, priority: number): void {
    let i = this.keys.length;
    this.keys.push(key); this.priorities.push(priority);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.priorities[p] <= priority) break;
      this.keys[i] = this.keys[p]; this.priorities[i] = this.priorities[p]; i = p;
    }
    this.keys[i] = key; this.priorities[i] = priority;
  }
  pop(): number {
    const top = this.keys[0], key = this.keys.pop()!, priority = this.priorities.pop()!;
    if (this.keys.length) {
      let i = 0;
      while (i * 2 + 1 < this.keys.length) {
        let child = i * 2 + 1;
        if (child + 1 < this.keys.length && this.priorities[child + 1] < this.priorities[child]) child++;
        if (this.priorities[child] >= priority) break;
        this.keys[i] = this.keys[child]; this.priorities[i] = this.priorities[child]; i = child;
      }
      this.keys[i] = key; this.priorities[i] = priority;
    }
    return top;
  }
}

export function navigationGoal(grid: NavigationGrid, x: number, y: number): number {
  const { w, h, open } = grid;
  const valid = (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < w && ty < h && open[ty * w + tx];
  if (valid(x, y)) return y * w + x;
  for (let r = 1; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (valid(x + dx, y + dy)) return (y + dy) * w + x + dx;
  return -1;
}

/** Every edge uses precisely the existing terrain/corner/gate/breach rules. */
function neighbours(grid: NavigationGrid, cell: number, visit: (next: number, diagonal: number) => void): void {
  const { w, h, open, corner } = grid, x = cell % w, y = Math.floor(cell / w);
  for (let k = 0; k < 8; k++) {
    const nx = x + DX[k], ny = y + DY[k];
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    const next = ny * w + nx;
    if (!open[next] || k >= 4 && (!corner[y * w + nx] || !corner[ny * w + x])) continue;
    visit(next, DIAG[k]);
  }
}

/** One reverse cost tree serves all starts in a movement class, including scattered units. */
export class CostField {
  readonly distance: Float64Array;
  readonly next: Int32Array;
  readonly closed: Uint8Array;
  private heap = new Heap();
  done = false;
  work = 0;
  constructor(readonly grid: NavigationGrid, readonly terrain: readonly number[], readonly goal: number, roots: readonly number[] = [goal]) {
    const n = grid.w * grid.h;
    this.distance = new Float64Array(n).fill(Infinity); this.next = new Int32Array(n).fill(-1); this.closed = new Uint8Array(n);
    if (goal < 0) { this.done = true; return; }
    for (const root of roots) if (root >= 0) { this.distance[root] = 0; this.heap.push(root, 0); }
  }
  step(budget: number): number {
    let spent = 0;
    while (this.heap.size && spent < budget) {
      const cur = this.heap.pop(); spent++; this.work++;
      if (this.closed[cur]) continue;
      this.closed[cur] = 1;
      neighbours(this.grid, cur, (previous, diagonal) => {
        if (this.closed[previous]) return;
        // Reverse edge previous -> cur: destination terrain and penalties, not previous's.
        const candidate = this.distance[cur] + TERRAIN[this.terrain[cur]].cost * diagonal + this.grid.cost[cur];
        if (candidate >= this.distance[previous]) return;
        this.distance[previous] = candidate; this.next[previous] = cur; this.heap.push(previous, candidate);
      });
    }
    this.done = !this.heap.size;
    return spent;
  }
  path(start: number): number[] {
    if (!this.closed[start]) return [];
    const out: number[] = [];
    for (let i = start, limit = this.next.length; i !== this.goal && limit-- > 0;) {
      i = this.next[i]; if (i < 0) break; out.push(i);
    }
    return out;
  }
}

/** Components of the actual movement graph, including diagonal corner restrictions. */
export function navigationComponents(grid: NavigationGrid, target: number): { labels: Int32Array; roots: number[] } {
  const n = grid.w * grid.h, labels = new Int32Array(n).fill(-1), queue = new Int32Array(n), roots: number[] = [];
  for (let start = 0; start < n; start++) {
    if (!grid.open[start] || labels[start] >= 0) continue;
    const label = roots.length;
    let head = 0, tail = 1, nearest = start, best = Infinity;
    queue[0] = start; labels[start] = label;
    while (head < tail) {
      const cell = queue[head++], distance = (cell % grid.w - target % grid.w) ** 2 + (Math.floor(cell / grid.w) - Math.floor(target / grid.w)) ** 2;
      if (distance < best) { best = distance; nearest = cell; }
      neighbours(grid, cell, next => { if (labels[next] < 0) { labels[next] = label; queue[tail++] = next; } });
    }
    roots.push(nearest);
  }
  return { labels, roots };
}

/** One scratch space per interleaved job, reused across all its individual routes. */
export class RouteWorkspace {
  readonly distance: Float64Array;
  readonly previous: Int32Array;
  readonly seen: Uint32Array;
  readonly closed: Uint32Array;
  generation = 0;
  constructor(size: number) {
    this.distance = new Float64Array(size); this.previous = new Int32Array(size);
    this.seen = new Uint32Array(size); this.closed = new Uint32Array(size);
  }
}

/** Resumable local A*; also returns a safe partial approach when no complete route exists. */
export class RouteSearch {
  private heap = new Heap();
  private generation: number;
  private closest: number;
  private closestH = Infinity;
  done = false;
  work = 0;
  constructor(readonly grid: NavigationGrid, readonly terrain: readonly number[], readonly start: number, readonly goal: number, readonly limit = 9000,
    readonly guide?: CostField, private space = new RouteWorkspace(grid.w * grid.h)) {
    const n = grid.w * grid.h;
    this.generation = ++space.generation; this.closest = start;
    if (space.generation >= 0xffffffff) { space.seen.fill(0); space.closed.fill(0); space.generation = this.generation = 1; }
    if (goal < 0 || start < 0 || start >= n) { this.done = true; return; }
    space.distance[start] = 0; space.previous[start] = -1; space.seen[start] = this.generation; this.heap.push(start, 0);
  }
  step(budget: number): number {
    const { distance, previous, seen, closed } = this.space, gen = this.generation;
    let spent = 0;
    while (this.heap.size && spent < budget && this.work < this.limit) {
      const cur = this.heap.pop(); spent++; this.work++;
      if (closed[cur] === gen) continue;
      closed[cur] = gen;
      if (cur === this.goal) { this.done = true; return spent; }
      const h = this.heuristic(cur);
      if (h < this.closestH) { this.closestH = h; this.closest = cur; }
      neighbours(this.grid, cur, (next, diagonal) => {
        if (closed[next] === gen) return;
        const candidate = distance[cur] + TERRAIN[this.terrain[next]].cost * diagonal + this.grid.cost[next];
        if (seen[next] === gen && candidate >= distance[next]) return;
        seen[next] = gen; distance[next] = candidate; previous[next] = cur; this.heap.push(next, candidate + this.heuristic(next));
      });
    }
    this.done = !this.heap.size || this.work >= this.limit;
    return spent;
  }
  private heuristic(cell: number): number {
    const direct = Math.hypot(cell % this.grid.w - this.goal % this.grid.w, Math.floor(cell / this.grid.w) - Math.floor(this.goal / this.grid.w));
    const potential = this.guide ? this.guide.distance[cell] - this.guide.distance[this.goal] : 0;
    return Number.isFinite(potential) ? Math.max(direct, potential) : direct;
  }
  get complete(): boolean { return this.goal >= 0 && this.space.closed[this.goal] === this.generation; }
  path(): number[] {
    const out: number[] = [];
    let end = this.complete ? this.goal : this.closest;
    for (let limit = this.space.previous.length; end !== this.start && end >= 0 && limit-- > 0; end = this.space.previous[end]) out.push(end);
    return out.reverse();
  }
}
