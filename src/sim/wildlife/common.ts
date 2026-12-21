// Wspólne drobiazgi legowisk i istot do pozyskania: wiadomości dla ludzi, miejsca w pobliżu, nowi mieszkańcy.
import { BEAST_FACTION } from '../../content/factions';
import { spawnUnit } from '../build';
import { humanIds, isHuman } from '../player';
import type { FactionId, GameState, Site, Unit } from '../types';
import { derived, dist, flooded, inMap, log, passable } from '../world';
import { wrand, type WildMode } from './state';

/** czy cywilizacja widzi teraz dane pole */
export function sees(s: GameState, f: FactionId, x: number, y: number): boolean {
  return !!derived(s).visions[f]?.[Math.floor(y) * s.map.w + Math.floor(x)];
}

/** wiadomość dla ludzi, którzy widzą miejsce */
export function tell(s: GameState, x: number, y: number, text: string, kind: 'info' | 'good' | 'bad' | 'war' | 'tide' = 'info'): void {
  for (const f of humanIds(s)) if (s.factions[f]?.alive && sees(s, f, x, y)) log(s, text, kind, x, y, false, [f]);
}

/** jedna wiadomość na jakiś czas dla danej cywilizacji */
export function warn(s: GameState, f: FactionId, key: string, every: number, text: string, kind: 'info' | 'good' | 'bad' | 'war', x?: number, y?: number, toast = true): void {
  if (!isHuman(s, f)) return;
  const fl = s.factions[f].flags;
  if (fl[key] !== undefined && fl[key] > s.time - every) return;
  fl[key] = s.time;
  log(s, text, kind, x, y, toast, [f]);
}

/** suche, przejezdne pole w pierścieniu wokół punktu (do nadejścia nowych mieszkańców) */
export function ringSpot(s: GameState, cx: number, cy: number, r0: number, r1: number, wild = true): [number, number] | null {
  for (let t = 0; t < 24; t++) {
    const a = wrand(s) * Math.PI * 2, r = r0 + wrand(s) * (r1 - r0);
    const x = Math.floor(cx + Math.cos(a) * r), y = Math.floor(cy + Math.sin(a) * r);
    if (!inMap(s, x, y) || !passable(s, x, y) || flooded(s, x, y)) continue;
    if (wild && s.settlements.some((st) => dist(st.x, st.y, x, y) < 5)) continue;
    return [x, y];
  }
  return null;
}

/** Nowe stworzenie przypisane do legowiska. */
export function settle(s: GameState, site: Site, type: string, x: number, y: number, mode: WildMode): Unit {
  const u = spawnUnit(s, type, BEAST_FACTION, x, y);
  u.bound = true;
  u.stance = 'defensive';
  u.guardX = x;
  u.guardY = y;
  u.wild = { home: site.id, mode, until: s.time + 2 };
  return u;
}

