// Bohaterowie kultur: jeden na cywilizację, szkolony w Grodzie za Esencję. Rośnie jak weteran
// i wzmacnia wojsko wokół siebie (aura). Po śmierci można go wyszkolić ponownie po 3 minutach.
import { UNITS } from '../content/units';
import type { FactionId, GameState, Unit } from './types';
import { dist } from './world';

export const HERO_RESPAWN = 180;

const cache = new WeakMap<GameState, { t: number; heroes: Unit[] }>();

/** żywi bohaterowie (liczone raz na chwilę symulacji) */
export function heroes(s: GameState): Unit[] {
  let c = cache.get(s);
  if (!c || c.t !== s.time) {
    c = { t: s.time, heroes: s.units.filter((u) => u.hp > 0 && UNITS[u.type].hero) };
    cache.set(s, c);
  }
  return c.heroes;
}

/** najsilniejsza aura danego rodzaju działająca na jednostkę (bohater nie wzmacnia sam siebie) */
export function heroAura(s: GameState, u: Unit, kind: 'dmg' | 'guard' | 'heal'): number {
  const hs = heroes(s);
  if (!hs.length) return 0;
  let best = 0;
  for (const h of hs) {
    if (h.faction !== u.faction || h === u || h.hp <= 0) continue;
    const def = UNITS[h.type].hero!;
    const v = def[kind] ?? 0;
    if (v > best && dist(h.x, h.y, u.x, u.y) <= def.aura) best = v;
  }
  return best;
}

/** bohater Grzybni w pobliżu: poległy wojownik może odrodzić się jako Zarodnik */
export function rebirthHero(s: GameState, u: Unit): Unit | null {
  for (const h of heroes(s)) {
    if (h.faction !== u.faction || h === u || h.hp <= 0) continue;
    const def = UNITS[h.type].hero!;
    if (def.rebirth && dist(h.x, h.y, u.x, u.y) <= def.aura) return h;
  }
  return null;
}

export function heroError(s: GameState, f: FactionId, type: string): string | null {
  if (!UNITS[type]?.hero) return null;
  if (s.units.some((u) => u.faction === f && u.type === type && u.hp > 0)) return 'Bohater już żyje';
  if (s.settlements.some((st) => st.faction === f && st.queue.some((q) => q.unit === type))) return 'Bohater już się szkoli';
  const back = s.factions[f].flags[`hero:${type}`] ?? 0;
  if (back > s.time) return `Wróci za ${Math.ceil(back - s.time)} s`;
  return null;
}
