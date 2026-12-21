// Kontroler sesji: trzyma stan gry, prędkość, zaznaczenie i tryby wskaźnika.
// Renderer (Phaser) i interfejs (DOM) czytają z niego i wołają jego metody.
import { createWorld } from './sim/mapgen';
import { loadGame, saveGame, type Slot } from './sim/save';
import { prime } from './sim/sim';
import type { GameState } from './sim/types';
import { derived } from './sim/world';
import type { GameEvents } from './contracts/events';
import { clearShowcaseHistory, type ShowcaseBrush } from './sim/showcase-edit';

export type PointerMode = { kind: 'select' } | { kind: 'build'; type: string } | { kind: 'found'; unitId: number } | { kind: 'amove' } | { kind: 'ritual'; id: string } | { kind: 'planRally' } | { kind:'showcase'; brush:ShowcaseBrush };

export interface Selection {
  units: number[];
  settlement: number | null;
  building: number | null;
  site: number | null;
  /** zaznaczona obca jednostka (tylko podgląd) */
  foreignUnit: number | null;
}

export const DIFFICULTIES = [
  { id: 'easy', name: 'Łagodny', value: 0.65 },
  { id: 'normal', name: 'Normalny', value: 0.85 },
  { id: 'hard', name: 'Surowy', value: 1.1 },
];

class GameController {
  /** sesja multiplayer: zapis i wyjście idą do serwera; tempem steruje wyłącznie serwer */
  remote: null | { save(): void; quit(): void } = null;
  state: GameState | null = null;
  speed = 1;
  private lastSpeed = 1;
  selection: Selection = { units: [], settlement: null, building: null, site: null, foreignUnit: null };
  mode: PointerMode = { kind: 'select' };
  private listeners = new Map<keyof GameEvents, Array<(args: unknown[]) => void>>();
  lastAutosave = 0;

  on<K extends keyof GameEvents>(ev: K, fn: (...args: GameEvents[K]) => void): void {
    const l = this.listeners.get(ev) ?? [];
    // Typ krotki ginie tylko w magazynie; on/emit wiążą ją z tą samą nazwą zdarzenia.
    l.push((args) => fn(...args as GameEvents[K]));
    this.listeners.set(ev, l);
  }

  emit<K extends keyof GameEvents>(ev: K, ...args: GameEvents[K]): void {
    for (const fn of this.listeners.get(ev) ?? []) fn(args);
  }

  newGame(seed: number, difficulty: number): void {
    const s = createWorld(seed, difficulty);
    this.start(s);
  }

  start(s: GameState): void {
    if (!s.network) prime(s);
    this.state = s;
    this.speed = s.showcase ? 0 : 1;
    this.lastAutosave = s.time;
    this.clearSelection();
    this.mode = { kind: 'select' };
    this.emit('state');
  }

  load(slot: Slot): boolean {
    const s = loadGame(slot);
    if (!s) return false;
    this.start(s);
    return true;
  }

  save(slot: Slot): boolean {
    if (this.remote) { this.remote.save(); return true; }
    return !!this.state && saveGame(this.state, slot);
  }

  quit(): void {
    this.remote?.quit();
    this.remote = null;
    this.state = null;
    this.emit('state');
  }

  setSpeed(v: number, server = false): void {
    if (this.state?.outcome && !server) return;
    // multiplayer: brak pauzy i zmiany tempa z interfejsu ani skrótów (decyzja projektu, UI-02)
    if (this.remote && !server) return;
    if (v > 0 && this.state?.showcase) {
      this.state.showcase.mode = 'simulate';clearShowcaseHistory(this.state);
      if(this.mode.kind==='showcase')this.setMode({kind:'select'});
    }
    if (v > 0) this.lastSpeed = v;
    this.speed = v;
    this.emit('speed');
  }

  togglePause(): void {
    this.setSpeed(this.speed === 0 ? this.lastSpeed : 0);
  }

  clearSelection(): void {
    this.selection = { units: [], settlement: null, building: null, site: null, foreignUnit: null };
    this.emit('selection');
  }

  select(sel: Partial<Selection>): void {
    this.selection = { units: [], settlement: null, building: null, site: null, foreignUnit: null, ...sel };
    this.emit('selection');
  }

  setMode(m: PointerMode): void {
    if (this.state?.outcome && m.kind !== 'select') return;
    this.mode = m;
    this.emit('mode');
  }

  /** usuwa z zaznaczenia byty, które zniknęły */
  pruneSelection(): void {
    const s = this.state;
    if (!s) return;
    const d = derived(s);
    const sel = this.selection;
    const units = sel.units.filter((id) => d.byId.has(id));
    let changed = units.length !== sel.units.length;
    sel.units = units;
    if (sel.building !== null && !d.byId.has(sel.building)) (sel.building = null), (changed = true);
    if (sel.site !== null && !d.byId.has(sel.site)) (sel.site = null), (changed = true);
    if (sel.foreignUnit !== null && !d.byId.has(sel.foreignUnit)) (sel.foreignUnit = null), (changed = true);
    if (changed) this.emit('selection');
  }

  /** prośba o przesunięcie kamery (obsługuje renderer) */
  focus(x: number, y: number): void {
    this.emit('focus', x, y);
  }
}

export const game = new GameController();
