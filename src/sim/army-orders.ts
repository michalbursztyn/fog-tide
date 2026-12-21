// Planning is resumable; paths are committed at an explicit host boundary between simulation steps.
// The normal singleplayer/AI order API remains synchronous unless the host opts into deferral.
import type { GameState, Unit } from './types';
import { CostField, navigationComponents, navigationGoal, navigationGrid, navigationKey, RouteSearch, RouteWorkspace,
  type MovementClass, type NavigationGrid } from './navigation';

export interface ArmyOrder {
  unit: Unit; order: NonNullable<Unit['order']>; x: number; y: number; profile: MovementClass;
}
interface Entry extends ArmyOrder { start?: number; path?: number[]; key?: string }
interface Job {
  entries: Entry[]; x: number; y: number; profile: MovementClass; key?: string;
  grid?: NavigationGrid; terrain?: number[]; field?: CostField; labels?: Int32Array; roots?: number[];
  workspace?: RouteWorkspace; search?: RouteSearch; current?: Entry;
  prefix?: number[];
}
interface Planner {
  jobs: Job[]; ready: Entry[]; nodes: number; planned: number; replaced: number; restarts: number;
}
const planners = new WeakMap<GameState, Planner>();
const deferred = new WeakSet<GameState>();
const pending = new WeakMap<Unit, Unit['order']>();
export const canDeferArmyOrders = (s: GameState): boolean => deferred.has(s);
const active = (entry: Entry) => entry.unit.hp > 0 && entry.unit.faction === entry.profile.faction && entry.unit.order === entry.order;
export const routePending = (unit: Unit): boolean => !!unit.order && pending.get(unit) === unit.order;

export function withDeferredArmyOrders<T>(s: GameState, run: () => T): T {
  const already = deferred.has(s);
  deferred.add(s);
  try { return run(); } finally { if (!already) deferred.delete(s); }
}

export function deferArmyOrders(s: GameState, entries: ArmyOrder[], x: number, y: number): boolean {
  if (!deferred.has(s) || !entries.length) return false;
  let planner = planners.get(s);
  if (!planner) { planner = { jobs: [], ready: [], nodes: 0, planned: 0, replaced: 0, restarts: 0 }; planners.set(s, planner); }
  const groups = new Map<string, Entry[]>();
  for (const input of entries) {
    const { unit, order, profile } = input;
    if (routePending(unit)) planner.replaced++;
    // Keep the committed march until its replacement is ready. Rapidly superseded
    // requests must not repeatedly erase movement or starve the army of any route.
    unit.order = order; unit.autoTarget = null; unit.breach = undefined;
    if (order.kind === 'move' || order.kind === 'amove' || order.kind === 'found') { unit.guardX = order.x + .5; unit.guardY = order.y + .5; }
    pending.set(unit, order);
    const key = `${profile.faction}:${profile.avoidMist}:${profile.breach}`, group = groups.get(key) ?? [];
    group.push({ ...input }); groups.set(key, group);
  }
  for (const entries of groups.values()) planner.jobs.push({ entries, x, y, profile: entries[0].profile });
  return true;
}

/** A quantum counts heap pops, including stale nodes: no unbounded duplicate-pop loop. */
export function advanceArmyOrders(s: GameState, budget = 512): number {
  const planner = planners.get(s);
  if (!planner) return 0;
  let spent = 0;
  while (planner.jobs.length && spent < budget) {
    const job = planner.jobs.shift()!;
    job.entries = job.entries.filter(active);
    if (!job.entries.length) continue;
    const key = navigationKey(s, job.profile.faction);
    if (job.key !== key) {
      if (job.key !== undefined) planner.restarts++;
      job.grid = undefined; job.field = undefined; job.search = undefined; job.current = undefined;
      job.labels = undefined; job.roots = undefined;
      job.key = key;
    }
    if (!job.grid) {
      job.grid = navigationGrid(s, job.profile); job.terrain = s.map.terrain.slice();
      const goal = navigationGoal(job.grid, Math.floor(job.x), Math.floor(job.y));
      if (job.entries.length >= 8 && goal >= 0) {
        const components = navigationComponents(job.grid, goal);
        job.labels = components.labels; job.roots = components.roots;
        job.field = new CostField(job.grid, job.terrain, goal, components.roots);
      }
      job.workspace = new RouteWorkspace(job.grid.w * job.grid.h);
      // Grid setup is one bounded map pass; yield before doing searches as well.
      planner.jobs.push(job); planner.nodes += spent; return spent;
    }
    const quantum = Math.min(256, budget - spent);
    if (job.field && !job.field.done) spent += job.field.step(quantum);
    else {
      if (!job.current || !active(job.current)) { job.current = job.entries[0]; job.search = undefined; }
      const entry = job.current, unit = entry.unit, start = Math.floor(unit.y) * s.map.w + Math.floor(unit.x);
      if (!job.search || entry.start !== start) {
        entry.start = start;
        let goal = navigationGoal(job.grid, Math.floor(entry.x), Math.floor(entry.y));
        // Disconnected groups approach their own nearest frontier, rather than each exploring a whole sealed region.
        const component = job.labels?.[start];
        if (component !== undefined && component >= 0 && goal >= 0 && job.labels![goal] !== component) goal = job.roots![component];
        // Shared corridor for the long leg; branch at the closest point to this unit's own formation slot.
        const corridor = job.field?.path(start) ?? [];
        let best = -1, nearest = Math.hypot(start % s.map.w - goal % s.map.w, Math.floor(start / s.map.w) - Math.floor(goal / s.map.w));
        for (let i = 0; i < corridor.length; i++) {
          const cell = corridor[i], distance = Math.hypot(cell % s.map.w - goal % s.map.w, Math.floor(cell / s.map.w) - Math.floor(goal / s.map.w));
          if (distance < nearest) { best = i; nearest = distance; }
        }
        job.prefix = best < 0 ? [] : corridor.slice(0, best + 1);
        const join = job.prefix.length ? job.prefix[job.prefix.length - 1] : start;
        job.search = new RouteSearch(job.grid, job.terrain!, join, goal, job.field ? 512 : 9000, job.field, job.workspace);
      }
      spent += Math.max(1, job.search.step(quantum));
      if (job.search.done) {
        if (!job.search.complete && job.prefix?.length) {
          // A short connector may face a long detour. Resume a full, budgeted search instead of inventing a crossing.
          job.prefix = [];
          job.search = new RouteSearch(job.grid, job.terrain!, start, job.search.goal, 9000, job.field, job.workspace);
        } else {
          entry.path = eraseLoops(start, [...job.prefix ?? [], ...job.search.path()]); entry.key = job.key; planner.ready.push(entry); planner.planned++;
          job.entries = job.entries.filter(e => e !== entry); job.current = undefined; job.search = undefined;
        }
      }
    }
    if (job.entries.length) planner.jobs.push(job);
  }
  planner.nodes += spent;
  return spent;
}

/** Called at the host's order boundary or before updateUnits, never in the middle of a simulation step. */
export function applyReadyArmyOrders(s: GameState): void {
  const planner = planners.get(s);
  if (!planner?.ready.length) return;
  const live = new Set(s.units), ready = planner.ready;
  const grids = new Map<string, NavigationGrid>();
  planner.ready = [];
  for (const entry of ready) {
    if (!active(entry) || !live.has(entry.unit)) continue;
    const unit = entry.unit;
    // A wall/ownership/terrain change while work was queued must not resurrect a stale route.
    const key = navigationKey(s, entry.profile.faction);
    const start = Math.floor(unit.y) * s.map.w + Math.floor(unit.x);
    let valid = true;
    if (entry.key !== key) {
      const classKey = `${entry.profile.faction}:${entry.profile.avoidMist}:${entry.profile.breach}`;
      let grid = grids.get(classKey);
      if (!grid) { grid = navigationGrid(s, entry.profile); grids.set(classKey, grid); }
      let previous = start;
      for (const cell of entry.path ?? []) {
        const x = previous % grid.w, y = Math.floor(previous / grid.w), nx = cell % grid.w, ny = Math.floor(cell / grid.w);
        if (!grid.open[cell] || x !== nx && y !== ny && (!grid.corner[y * grid.w + nx] || !grid.corner[ny * grid.w + x])) { valid = false; break; }
        previous = cell;
      }
    }
    if (start !== entry.start || !valid) {
      planner.restarts++;
      planner.jobs.push({ entries: [entry], x: entry.x, y: entry.y, profile: entry.profile });
      continue;
    }
    unit.path = entry.path ?? []; unit.pathIdx = 0; pending.delete(unit);
  }
}

export function armyPlanningStats(s: GameState) {
  const planner = planners.get(s);
  return { nodes: planner?.nodes ?? 0, planned: planner?.planned ?? 0, replaced: planner?.replaced ?? 0, restarts: planner?.restarts ?? 0,
    jobs: planner?.jobs.length ?? 0, ready: planner?.ready.filter(active).length ?? 0,
    pending: s.units.reduce((count, unit) => count + Number(routePending(unit)), 0) };
}
export function hasArmyWork(s: GameState): boolean { return !!planners.get(s)?.jobs.length; }

/** Persist the new intent, never the previous committed route paired with the new destination. */
export function armySaveState(s: GameState): GameState {
  if (!s.units.some(routePending)) return s;
  return { ...s, units: s.units.map(unit => routePending(unit) ? { ...unit, path: [], pathIdx: 0 } : unit) };
}

function eraseLoops(start: number, path: number[]): number[] {
  const result: number[] = [], seen = new Map<number, number>([[start, -1]]);
  for (const cell of path) {
    const previous = seen.get(cell);
    if (previous !== undefined) { while (result.length > previous + 1) seen.delete(result.pop()!); }
    else { seen.set(cell, result.length); result.push(cell); }
  }
  return result;
}
