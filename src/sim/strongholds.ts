// Opuszczone Strażnice: kamienne wieże z resztkami murów, rozstawione między osadami graczy.
// Ruinę obsadza się wojskiem stojącym przy wieży (jak miejsce mocy). Obsadzona Strażnica ma załogę:
// strzela do wrogów, widzi okolicę, obejmuje ziemie (można ją umocnić murami i wieżami) i daje
// władzę na jedną osadę więcej. Wróg nie zbije wpływu, dopóki wieża stoi: musi ją skruszyć
// (zwykła broń zadaje 30% obrażeń, machiny pełne). Skruszona wieża wraca do ruiny i można ją
// obsadzić od nowa. Bez wroga w pobliżu załoga łata mury za materiały.
import { chronicleEvent } from './chronicle';
import { isHuman } from './player';
import type { FactionId, GameState, Site } from './types';
import { blocksTile, derived, dist, log, nearestSettlement, refreshWalls, settlementRadius } from './world';
import { FRONTIER, SETTLEMENT_REACH_REALM } from './fortification-rules';
import { factionBuilding } from './factions/buildings';

export const WATCHTOWER = 'watchtower';
/** pełna wytrzymałość obsadzonej wieży */
export const WATCHTOWER_HP = 900;
/** świeżo obsadzona ruina ma tylko część wytrzymałości */
export const WATCHTOWER_TAKEN_HP = 0.35;
/** zwykła broń zadaje wieży tylko ten ułamek obrażeń (jak murom), machiny oblężnicze pełne */
export const WATCHTOWER_FORTIFIED = 0.3;
/** promień ziem obsadzonej Strażnicy */
export const WATCHTOWER_CLAIM = 3;
/** ostrzał załogi (na wzgórzu o pole dalej, jak wieża) */
export const WATCHTOWER_ATTACK = { dmg: 9, range: 5, cooldown: 1.3 };
/** obsadzanie ruiny trwa dwa razy dłużej niż przejęcie zwykłego miejsca mocy */
export const WATCHTOWER_CAPTURE = 0.5;
/** łatanie: punkty na sekundę po tylu sekundach spokoju, 1 materiał za REPAIR_HP_PER_MAT punktów */
export const WATCHTOWER_REPAIR = 5;
export const WATCHTOWER_CALM = 15;
export const WATCHTOWER_HP_PER_MAT = 40;

export function isStronghold(site: Site): boolean {
  return site.type === WATCHTOWER;
}

/** kto obsadza Strażnicę (-1: ruina) */
export function garrisonOf(site: Site): FactionId {
  return isStronghold(site) && site.hold?.held ? site.hold.f : -1;
}

/** czy Strażnica stoi obsadzona i ma całą wieżę (przy zerze wraca do ruiny) */
export function manned(site: Site): boolean {
  return garrisonOf(site) >= 0 && site.hp > 0;
}

export function strongholdsHeld(s: GameState, f: FactionId): number {
  let n = 0;
  for (const site of s.sites) if (isStronghold(site) && garrisonOf(site) === f) n++;
  return n;
}

/** Własne zaplecze osady ma pierwszeństwo: nie zabieramy jej murów z pobliską Strażnicą. */
export function supportingStronghold(s: GameState, f: FactionId, x: number, y: number, legacy = false): Site | null {
  if (!s.flags.realm || !isHuman(s, f)) return null;
  if (s.settlements.some(st => st.faction === f && dist(st.x, st.y, x, y) <= (legacy ? SETTLEMENT_REACH_REALM : settlementRadius(st, s) + FRONTIER + 0.35))) return null;
  let best: Site | null = null, distance = WATCHTOWER_CLAIM + FRONTIER + 0.5;
  for (const site of s.sites) {
    if (!isStronghold(site) || (!legacy && garrisonOf(site) !== f)) continue;
    const d = dist(site.x, site.y, x, y);
    if (d < distance || (d === distance && (!best || site.id < best.id))) { best = site; distance = d; }
  }
  return best;
}

/** Uzupełnia związek w starszych zapisach, zanim właściciel lub jego osada się zmieni. */
export function bindStrongholdFortifications(s: GameState): void {
  for (const b of s.buildings) {
    if (b.strongholdId !== undefined || !blocksTile(b.type)) continue;
    const site = supportingStronghold(s, b.faction, b.x, b.y, true);
    if (site) b.strongholdId = site.id;
  }
}

/** wołane, gdy wpływ dojdzie do pełna: załoga wchodzi do ruiny */
export function strongholdTaken(s: GameState, site: Site, f: FactionId): void {
  bindStrongholdFortifications(s);
  const support = nearestSettlement(s, f, site.x, site.y);
  if (support) for (const b of s.buildings) if (b.strongholdId === site.id) {
    b.origin ??= s.factions[b.faction].defId;
    b.faction = f;
    b.settlementId = support.id;
    b.hp = Math.min(b.hp, factionBuilding(s, f, b.type, b.origin).hp);
    b.workers = 0;
  }
  refreshWalls(s);
  site.hp = Math.round(WATCHTOWER_HP * WATCHTOWER_TAKEN_HP);
  site.data.hit = s.time;
  derived(s).territoryDirty = true;
  chronicleEvent(s, `${s.factions[f].name} obsadza Opuszczoną Strażnicę.`, f);
  if (isHuman(s, f)) log(s, 'Obsadzasz Opuszczoną Strażnicę: +1 władzy, ziemie, ostrzał i powiązane umocnienia. Ich wieże korzystają z limitu najbliższej osady. Bez wroga załoga łata Strażnicę za materiały.', 'good', site.x, site.y, true, [f]);
}

/** wieża skruszona do zera: załoga ginie albo ucieka, Strażnica wraca do ruiny */
export function strongholdBreached(s: GameState, site: Site, by: FactionId): void {
  bindStrongholdFortifications(s);
  const was = garrisonOf(site);
  site.hp = 0;
  site.hold = { f: -1, p: 0, held: false, by: -1, quiet: false };
  delete site.data.cd;
  derived(s).territoryDirty = true;
  if (was < 0) return;
  chronicleEvent(s, `${by >= 0 && s.factions[by] ? s.factions[by].name : 'Wróg'} kruszy Strażnicę (${s.factions[was].name}).`, was);
  if (isHuman(s, was)) log(s, 'Twoja Strażnica padła. Wieża jest znowu ruiną: odbij ją wojskiem, zanim obsadzi ją wróg.', 'war', site.x, site.y, true, [was]);
  if (by >= 0 && by !== was && isHuman(s, by)) log(s, 'Strażnica skruszona. Postaw przy niej wojsko, aby ją obsadzić.', 'good', site.x, site.y, true, [by]);
}

/** raz na sekundę: załoga łata wieżę, gdy nikt jej nie atakuje */
export function strongholdTick(s: GameState): void {
  for (const site of s.sites) {
    if (!isStronghold(site)) continue;
    const f = garrisonOf(site);
    if (f < 0) {
      if (site.hp > 0) site.hp = 0;
      continue;
    }
    if (site.hp <= 0 || site.hp >= WATCHTOWER_HP || s.time - (site.data.hit ?? -99) < WATCHTOWER_CALM) continue;
    const fac = s.factions[f];
    const hp = Math.min(WATCHTOWER_HP - site.hp, WATCHTOWER_REPAIR);
    const cost = hp / WATCHTOWER_HP_PER_MAT;
    if (!fac?.alive || fac.res.mat < cost) continue;
    fac.res.mat -= cost;
    site.hp += hp;
  }
}
