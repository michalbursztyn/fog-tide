import { FACTIONS } from '../../content/factions';
import type { GameState, Settlement } from '../types';
import { derived, dist, log, rebuildIndex, settlementRadius } from '../world';

/** Ile osad utrzyma SI. Władza graczy (sim/realm) jest miękka i nie blokuje zakładania osad. */
export function settlementBudget(s: GameState, faction: number): number {
  if (!s.flags.worldFactions || !s.factions[faction].ai) return Infinity;
  const profile=FACTIONS[s.factions[faction].defId].ai;
  return profile?.realmLimit ?? profile?.maxSettlements ?? Infinity;
}

/**
 * Podbój SI nie omija budżetu. Cywilizacja może przenieść garnizon z odległej, słabszej placówki.
 * Gracz zawsze zajmuje zdobytą osadę; ponad władzą jest ona placówką przygraniczną (sim/realm).
 */
export function makeRoomForCapture(s: GameState, by: number, target: Settlement): boolean {
  if (!s.factions[by].ai) return true;
  const mine = s.settlements.filter(st => st.faction === by);
  if (mine.length < settlementBudget(s, by)) return true;
  const old = mine.filter(st => !st.isCapital && st.id !== target.id)
    .sort((a,b) => a.level-b.level || dist(b.x,b.y,target.x,target.y)-dist(a.x,a.y,target.x,target.y))[0];
  if (!old) return false;
  const r = settlementRadius(old, s) + 2;
  s.settlements = s.settlements.filter(st => st.id !== old.id);
  s.buildings = s.buildings.filter(b => b.settlementId !== old.id);
  for (let y=Math.max(0,old.y-r);y<=Math.min(s.map.h-1,old.y+r);y++) for(let x=Math.max(0,old.x-r);x<=Math.min(s.map.w-1,old.x+r);x++) {
    const i=y*s.map.w+x;
    if(s.map.creep[i]===by && dist(x,y,old.x,old.y)<=r) s.map.creep[i]=-1;
  }
  if (s.factions[by].plan) s.factions[by].plan!.off = s.factions[by].plan!.off.filter(id => id !== old.id);
  const d = derived(s); d.anchorDirty = d.territoryDirty = true; rebuildIndex(s);
  log(s, `${s.factions[by].name} opuszczają placówkę ${old.name}, aby utrzymać zdobyte ziemie.`, 'war', old.x, old.y);
  return true;
}
