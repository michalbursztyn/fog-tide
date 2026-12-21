import { advanceArmyOrders, hasArmyWork, deferArmyOrders, withDeferredArmyOrders, type ArmyOrder } from '../src/sim/army-orders';
import type { GameState } from '../src/sim/types';
import { breachCost, mistImmune } from '../src/sim/units';
import { isHuman } from '../src/sim/player';
import { derived } from '../src/sim/world';

/** A pending order already serializes its target; reconstruct work after a save/restart. */
export function resumeArmyOrders(state: GameState): void {
  const entries: ArmyOrder[] = [];
  for (const unit of state.units) {
    const order = unit.order;
    if (!isHuman(state, unit.faction) || !order || unit.path.length || unit.hp <= 0) continue;
    let x: number, y: number;
    if (order.kind === 'move' || order.kind === 'amove' || order.kind === 'found') { x = order.x; y = order.y; }
    else {
      const target = order.kind === 'visit' ? state.sites.find(site => site.id === order.siteId) : derived(state).byId.get(order.targetId);
      if (!target) continue;
      x = target.x; y = target.y;
    }
    entries.push({ unit, order, x, y, profile: { faction: unit.faction, avoidMist: !mistImmune(state, unit), breach: breachCost(unit.type) } });
  }
  // Shared intent is not part of the save format. Reconstruct nearby target groups,
  // preserving each exact destination instead of allocating a full grid per saved soldier.
  const groups = new Map<string, ArmyOrder[]>();
  for (const entry of entries) {
    const key = `${entry.profile.faction}:${entry.order.kind}:${Math.floor(entry.x / 16)}:${Math.floor(entry.y / 16)}`;
    const group = groups.get(key) ?? []; group.push(entry); groups.set(key, group);
  }
  for (const group of groups.values()) {
    const x = group.reduce((sum, entry) => sum + entry.x, 0) / group.length;
    const y = group.reduce((sum, entry) => sum + entry.y, 0) / group.length;
    withDeferredArmyOrders(state, () => deferArmyOrders(state, group, x, y));
  }
}

/** Work between simulation steps; messages and the other player get event-loop turns. */
export class ArmyPlanner {
  private scheduled = new Map<GameState, NodeJS.Immediate>();
  private closed = false;
  readonly timing = { slices: 0, totalMs: 0, maxMs: 0 };
  constructor(private onError: (state: GameState, error: unknown) => void = (_state, error) => { console.error('Błąd planowania ruchu', error); },
    private onSlice?: (state: GameState, elapsed: number) => void) {}
  schedule(state: GameState): void {
    if (this.closed || this.scheduled.has(state) || !hasArmyWork(state)) return;
    const handle = setImmediate(() => {
      this.scheduled.delete(state);
      if (this.closed || state.outcome) return;
      const begin = performance.now();
      try { do { advanceArmyOrders(state, 256); } while (hasArmyWork(state) && performance.now() - begin < 2); }
      catch (error) { this.onError(state, error); return; }
      const elapsed = performance.now() - begin;
      this.timing.slices++; this.timing.totalMs += elapsed; this.timing.maxMs = Math.max(this.timing.maxMs, elapsed);
      this.onSlice?.(state, elapsed);
      this.schedule(state);
    });
    this.scheduled.set(state, handle);
  }
  close(): void {
    this.closed = true;
    for (const handle of this.scheduled.values()) clearImmediate(handle);
    this.scheduled.clear();
  }
}
