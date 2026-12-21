import { factionBuilding } from './factions/buildings';
import { hasResonance } from './resonance';
// Rytuały Mgły: zasady i skutki. Stan rytuałów frakcji trzymamy w jej flagach
// (`rit:<id>` = chwila gotowości, `ritn:<id>` = liczba użyć), więc zapis nie zmienia kształtu.
// Trwające skutki na mapie są w `s.rituals`.
import { RITUALS, RITUALS_FROM } from '../content/rituals';
import { BEAST_FACTION } from '../content/factions';
import { UNITS } from '../content/units';
import { spawnUnit, freeTileNear } from './build';
import { chronicleEvent } from './chronicle';
import { exploredFor, isHuman } from './player';
import type { FactionId, GameState } from './types';
import { derived, dist, emit, garrisonMax, hostile, inMap, log, says } from './world';
import { orderUnit } from './units';

export function ritualCost(s: GameState, f: FactionId, id: string): number {
  const def = RITUALS[id];
  const n = s.factions[f].flags[`ritn:${id}`] ?? 0;
  return Math.round(def.cost * (1 + 0.5 * n) * (hasResonance(s, f, 'stars') ? 0.8 : 1));
}

export function ritualReadyAt(s: GameState, f: FactionId, id: string): number {
  return s.factions[f].flags[`rit:${id}`] ?? 0;
}

/**
 * Nowe światy (flaga `retiredRites`, UI-04) nie dają graczom Rytuałów Mgły. Społeczności SI i dawne zapisy
 * zachowują rytuały, a trwające skutki na mapie wygasają zwykłym czasem. Pielgrzymki Szklanych to osobna umowa.
 */
export function playerRitesRetired(s: GameState, f: FactionId): boolean {
  return s.flags.retiredRites === 1 && isHuman(s, f);
}

/** Powód, dla którego nie można odprawić rytuału, albo null. `x, y` dla rytuałów celowanych. */
export function ritualError(s: GameState, f: FactionId, id: string, x?: number, y?: number): string | null {
  const def = RITUALS[id];
  if (!def) return 'Nieznany rytuał';
  const fac = s.factions[f];
  if (!fac?.alive) return 'Twoja cywilizacja upadła';
  if (playerRitesRetired(s, f)) return 'Rytuały Mgły nie są dostępne w tym świecie';
  if (def.cultures && !def.cultures.includes(fac.defId)) return 'Niedostępne dla twojej kultury';
  if (s.time < RITUALS_FROM) return `Mgła odpowie dopiero po ${Math.round(RITUALS_FROM / 60)}. minucie`;
  const ready = ritualReadyAt(s, f, id);
  if (ready > s.time) return `Odnawia się jeszcze ${Math.ceil(ready - s.time)} s`;
  if (fac.res.ess < ritualCost(s, f, id)) return 'Za mało Esencji';
  if (def.target === 'none') return null;
  if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y) || !inMap(s, Math.floor(x), Math.floor(y))) return 'Wskaż miejsce na mapie';
  if (isHuman(s, f) && !exploredFor(s, f)[Math.floor(y) * s.map.w + Math.floor(x)]) return 'Najpierw zbadaj to miejsce';
  if (id === 'bloom') {
    const i = Math.floor(y) * s.map.w + Math.floor(x);
    if (s.map.owner[i] !== f && s.map.creep[i] !== f) return 'Tylko na twojej ziemi albo grzybni';
  }
  if (def.target === 'enemySettlement') {
    const st = beckonTarget(s, f, x, y);
    if (!st) return 'Wskaż wrogą osadę';
  }
  return null;
}

function beckonTarget(s: GameState, f: FactionId, x: number, y: number) {
  let best = null;
  let bd = 3;
  for (const st of s.settlements) {
    if (!hostile(s, f, st.faction) || st.faction === BEAST_FACTION) continue;
    const d = dist(st.x + 0.5, st.y + 0.5, x, y);
    if (d < bd) {
      bd = d;
      best = st;
    }
  }
  return best;
}

/** Odprawia rytuał (zakłada, że `ritualError` zwróciło null). */
export function castRitual(s: GameState, f: FactionId, id: string, x = 0, y = 0): void {
  const def = RITUALS[id];
  const fac = s.factions[f];
  fac.res.ess -= ritualCost(s, f, id);
  fac.flags[`ritn:${id}`] = (fac.flags[`ritn:${id}`] ?? 0) + 1;
  fac.flags[`rit:${id}`] = s.time + def.cooldown * (hasResonance(s, f, 'echo') ? 0.75 : 1);
  const own = [f];
  switch (id) {
    case 'silence': {
      s.tide.calmUntil = Math.max(s.tide.calmUntil, s.time + (def.duration ?? 60));
      log(s, `${says(s, f, 'odprawia', 'odprawiają')} Ciszę. Mgła zamiera w miejscu.`, 'tide', undefined, undefined, true);
      chronicleEvent(s, `${says(s, f, 'odprawia', 'odprawiają')} Ciszę.`, f);
      break;
    }
    case 'flood': {
      (s.rituals ??= []).push({ kind: 'flood', faction: f, x, y, r: def.radius ?? 4, until: s.time + (def.duration ?? 30) });
      emit({ kind: 'burst', x, y, radius: def.radius ?? 4 });
      log(s, 'Mgła wzbiera tam, gdzie nikt się jej nie spodziewał!', 'tide', x, y, true);
      break;
    }
    case 'beckon': {
      const st = beckonTarget(s, f, x, y)!;
      const n = 3 + Math.min(6, Math.floor(s.time / 600));
      for (let k = 0; k < n; k++) {
        const p = freeTileNear(s, st.x + ((k % 3) - 1) * 3, st.y + 3 + Math.floor(k / 3), 4);
        if (!p) continue;
        const u = spawnUnit(s, 'mistbeast', BEAST_FACTION, p[0] + 0.5, p[1] + 0.5);
        orderUnit(s, u, { kind: 'attack', targetId: st.id });
      }
      emit({ kind: 'burst', x: st.x + 0.5, y: st.y + 0.5, radius: 3 });
      log(s, `Mgławce wychodzą z mgły pod osadą ${st.name}!`, 'bad', st.x, st.y, true, [st.faction]);
      if (isHuman(s, f)) log(s, `Mgławce idą na ${st.name}.`, 'tide', st.x, st.y, false, own);
      chronicleEvent(s, `${says(s, f, 'wzywa', 'wzywają')} Mgławce na osadę ${st.name}.`, f);
      break;
    }
    case 'lanterns': {
      (s.rituals ??= []).push({ kind: 'reveal', faction: f, x, y, r: def.radius ?? 8, until: s.time + (def.duration ?? 40) });
      emit({ kind: 'reveal', x, y });
      break;
    }
    case 'bloom': {
      for (let k = 0; k < 6; k++) {
        const p = freeTileNear(s, Math.floor(x) + (k % 3) - 1, Math.floor(y) + Math.floor(k / 3), 3);
        if (p) spawnUnit(s, 'sporeling', f, p[0] + 0.5, p[1] + 0.5);
      }
      emit({ kind: 'burst', x, y, radius: 2 });
      if (isHuman(s, f)) log(s, 'Wysyp: z ziemi wyrastają Zarodniki.', 'good', x, y, false, own);
      break;
    }
    case 'eternal': {
      const r = def.radius ?? 6;
      for (const b of s.buildings) {
        if (b.faction !== f || dist(b.x + 0.5, b.y + 0.5, x, y) > r) continue;
        b.hp = Math.min(factionBuilding(s,b.faction,b.type,b.origin).hp, b.hp + factionBuilding(s,b.faction,b.type,b.origin).hp * 0.4);
      }
      for (const st of s.settlements) if (st.faction === f && dist(st.x + 0.5, st.y + 0.5, x, y) <= r) st.garrison = Math.min(garrisonMax(s, st), st.garrison + garrisonMax(s, st) * 0.5);
      emit({ kind: 'built', x, y });
      if (isHuman(s, f)) log(s, 'Wieczne Szkło: kryształ odrasta w murach.', 'good', x, y, false, own);
      break;
    }
    case 'purify': {
      const r = def.radius ?? 5;
      for (const u of s.units) {
        if (u.faction !== f || u.hp <= 0 || dist(u.x, u.y, x, y) > r) continue;
        const max = UNITS[u.type].hp;
        u.hp = Math.min(max, u.hp + max * 0.5);
      }
      (s.rituals ??= []).push({ kind: 'purify', faction: f, x, y, r, until: s.time + (def.duration ?? 20) });
      emit({ kind: 'heal', x, y });
      if (isHuman(s, f)) log(s, 'Oczyszczenie: rany się zamykają.', 'good', x, y, false, own);
      break;
    }
  }
}

/** Skutki trwające: leczenie Oczyszczenia i sprzątanie wygasłych stref. Raz na sekundę. */
export function ritualsTick(s: GameState): void {
  const z = s.rituals;
  if (!z?.length) return;
  for (const r of z) {
    if (r.kind !== 'purify' || r.until <= s.time) continue;
    for (const u of s.units) {
      if (u.faction !== r.faction || u.hp <= 0 || dist(u.x, u.y, r.x, r.y) > r.r) continue;
      u.hp = Math.min(UNITS[u.type].hp, u.hp + 2);
    }
  }
  if(z.some(r=>r.kind==='sanctuary'&&r.until<=s.time))derived(s).anchorDirty=true;
  if (z.some((r) => r.until <= s.time)) s.rituals = z.filter((r) => r.until > s.time);
}
