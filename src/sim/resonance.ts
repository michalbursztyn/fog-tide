// Rezonans miejsc mocy. Miejsce działa dla tego, kto je trzyma: wojskiem stojącym przy nim albo
// granicą osady, której nikt nie odpiera. Odebranie cudzego miejsca ma dwa etapy: najpierw trzeba
// zbić wpływ właściciela do zera, potem zbudować własny. Dopóki przy miejscu stoi wróg właściciela,
// rezonans milczy. Właściciel widzi okolicę miejsca, a jego wojsko leczy się przy nim.
// Miejsca strzeżone przez stwory (Oko Głębi, Śpiący Legion) da się przejąć dopiero po pokonaniu straży.
import { BEAST_FACTION } from '../content/factions';
import { SITES, type Resonance, type ResonancePower } from '../content/sites';
import { UNITS } from '../content/units';
import { chronicleEvent } from './chronicle';
import { isHuman } from './player';
import type { FactionId, GameState, Site, SiteHold, Unit } from './types';
import { dist, hostile, log } from './world';
import { isStronghold, strongholdTaken, WATCHTOWER_CAPTURE } from './strongholds';
import { isLair, lairGuarded, wildPeaceful } from './wildlife/state';

/** promień wokół miejsca, w którym wojsko je trzyma */
export const HOLD_R = 2.5;
/** napór granicy: miejsce na ziemiach osady, przy którym nikt nie stoi, przechodzi na jej właściciela w minutę */
export const BORDER_RATE = 1 / 60;
/** zasięg widoku z trzymanego miejsca */
export const HOLD_SIGHT = 4.5;
/** leczenie wojska właściciela przy działającym miejscu (ułamek zdrowia na sekundę) */
export const HOLD_HEAL = 0.015;
/** stwory związane z miejscem w tym promieniu nie dają go przejąć */
export const GUARD_R = 7;
/** Latarnia: krąg bez Mgławców i krąg światła chroniący wojsko w mgle */
export const BEACON_R = 10;
export const BEACON_SHELTER = 4;

/** wpływ liczony krokami po ułamku: drobny zapas, by 10 kroków po 0,1 dawało pełne przejęcie */
const EPS = 1e-6;

/** wpływ na sekundę od oddziału przy miejscu: jeden wojownik potrzebuje 25 s, czterech i więcej 10 s */
export function holdRate(n: number): number {
  return (1 + Math.min(n, 4)) / 50;
}

/**
 * Co miejsce daje tej frakcji. W światach bez Rytuałów Mgły gracza (UI-04) zniżki na rytuały
 * byłyby martwe, więc gracz dostaje wariant `noRites`; społeczności SI zachowują pierwotny rezonans.
 */
export function siteResonance(s: GameState, type: string, f: FactionId): Resonance | undefined {
  const r = SITES[type]?.resonance;
  return r?.noRites && s.flags.retiredRites === 1 && isHuman(s, f) ? r.noRites : r;
}

/** miejsce mocy, które można trzymać */
export function holdable(site: Site): boolean {
  return !!SITES[site.type]?.resonance;
}

/** wojownik, który trzyma miejsce (nie machina, nie cywil, nie stwór) */
export function claimant(u: Unit): boolean {
  if (u.hp <= 0 || u.faction === BEAST_FACTION) return false;
  const d = UNITS[u.type];
  return d.dmg > 0 && !d.structuresOnly && !d.tags.includes('civil') && !d.tags.includes('siege');
}

/** kto trzyma miejsce (-1: nikt) */
export function holderOf(site: Site): FactionId {
  return site.hold?.held ? site.hold.f : -1;
}

/** czy miejsce działa dla frakcji: trzyma je, przy miejscu nie stoi jej wróg i Latarnia nie jest ciemna */
export function resonates(s: GameState, site: Site, f: FactionId): boolean {
  return holdable(site) && holderOf(site) === f && !site.hold!.quiet && !(site.type === 'beacon' && site.data.dark);
}

/** stwory związane z miejscem (strażnicy) jeszcze żyją */
export function guarded(s: GameState, site: Site): boolean {
  // legowisko strzegą jego mieszkańcy, a dzikie stworzenia nie strzegą cudzych miejsc (sim/wildlife)
  if (isLair(site)) return lairGuarded(s, site);
  for (const u of s.units)
    if (u.bound && u.hp > 0 && u.faction === BEAST_FACTION && !u.wild && u.type !== 'shellback' && u.type !== 'caravan' && dist(u.x, u.y, site.x + 0.5, site.y + 0.5) < GUARD_R) return true;
  return false;
}

const cache = new WeakMap<GameState, { t: number; powers: Map<FactionId, Set<ResonancePower>> }>();

/** czy frakcja ma daną zdolność z rezonansu (liczone raz na chwilę symulacji) */
export function hasResonance(s: GameState, f: FactionId, power: ResonancePower): boolean {
  let c = cache.get(s);
  if (!c || c.t !== s.time) {
    const powers = new Map<FactionId, Set<ResonancePower>>();
    for (const site of s.sites) {
      const h = holderOf(site);
      const p = h >= 0 ? siteResonance(s, site.type, h)?.power : undefined;
      if (!p || h < 0 || !resonates(s, site, h)) continue;
      if (!powers.has(h)) powers.set(h, new Set());
      powers.get(h)!.add(p);
    }
    c = { t: s.time, powers };
    cache.set(s, c);
  }
  return !!c.powers.get(f)?.has(power);
}

/** ziemie pod miejscem (bez stworów i martwych frakcji) */
function landOwner(s: GameState, site: Site): FactionId {
  const o = s.map.owner[site.y * s.map.w + site.x];
  return o >= 0 && o !== BEAST_FACTION && s.factions[o]?.alive ? o : -1;
}

/** najliczniejszy oddział przy miejscu (remis: niższy numer frakcji, by wynik był powtarzalny) */
function strongest(count: Map<FactionId, number>, among: FactionId[]): FactionId {
  let best = -1, n = -1;
  for (const f of among) {
    const k = count.get(f)!;
    if (k > n || (k === n && f < best)) (best = f), (n = k);
  }
  return best;
}

/** Raz na sekundę: kto stoi przy miejscach mocy, wpływ, przejęcia, utraty i leczenie przy miejscu. */
export function holdTick(s: GameState, dt: number): void {
  for (const site of s.sites) {
    if (!holdable(site)) continue;
    const hold = (site.hold ??= initialHold(s, site));
    if (hold.f >= 0 && !s.factions[hold.f]?.alive) Object.assign(hold, { f: -1, p: 0, held: false });
    const cx = site.x + 0.5, cy = site.y + 0.5;
    const count = new Map<FactionId, number>();
    let beasts = false;
    for (const u of s.units) {
      if (u.hp <= 0 || Math.abs(u.x - cx) > HOLD_R || Math.abs(u.y - cy) > HOLD_R || dist(u.x, u.y, cx, cy) > HOLD_R) continue;
      if (u.faction === BEAST_FACTION) beasts ||= u.type !== 'shellback' && u.type !== 'caravan' && !wildPeaceful(u);
      else if (claimant(u)) count.set(u.faction, (count.get(u.faction) ?? 0) + 1);
    }
    const present = [...count.keys()];
    const was = hold.held ? hold.f : -1;
    const wasQuiet = hold.quiet;
    hold.by = -1;
    if (guarded(s, site)) {
      hold.quiet = false;
      continue;
    }
    const H = was;
    const foes = H >= 0 ? present.filter((f) => hostile(s, f, H)) : [];
    hold.quiet = foes.length > 0;
    // obsadzona Strażnica: wroga przy wieży nie zbija wpływu, dopóki jej nie skruszy (sim/strongholds)
    if (H >= 0 && isStronghold(site) && site.hp > 0) {
      if (foes.length) hold.by = -2;
      else if (count.has(H)) hold.p = Math.min(1, hold.p + holdRate(count.get(H)!) * dt);
      continue;
    }
    // ruinę obsadza się wolniej niż zwykłe miejsce mocy
    const pace = isStronghold(site) ? WATCHTOWER_CAPTURE : 1;
    if (H >= 0) {
      if (count.has(H)) {
        if (foes.length) hold.by = -2;
        else hold.p = Math.min(1, hold.p + holdRate(count.get(H)!) * dt);
      } else if (foes.length) {
        const C = strongest(count, foes);
        if (foes.some((f) => f !== C && hostile(s, f, C)) || beasts) hold.by = -2;
        else {
          hold.by = C;
          hold.p -= holdRate(count.get(C)!) * dt;
        }
      } else {
        const T = landOwner(s, site);
        if (T >= 0 && T !== H && hostile(s, T, H)) {
          hold.by = T;
          hold.p -= BORDER_RATE * dt;
        } else hold.p = Math.min(1, hold.p + BORDER_RATE * dt);
      }
      if (hold.p <= EPS) {
        Object.assign(hold, { f: -1, p: 0, held: false, quiet: false });
        lost(s, site, H);
      }
    } else {
      // nikt nie trzyma: wpływ buduje ten, kto stoi przy miejscu, a bez wojska granica osady
      let C = -1, rate = 0;
      if (present.length) {
        C = strongest(count, present);
        if (present.some((f) => f !== C && hostile(s, f, C)) || beasts) {
          hold.by = -2;
          C = -1;
        } else rate = holdRate(count.get(C)!) * pace;
      } else {
        C = landOwner(s, site);
        rate = BORDER_RATE * pace;
      }
      if (C >= 0) {
        hold.by = C;
        if (hold.f >= 0 && hold.f !== C) {
          // cudzy, niedokończony wpływ trzeba najpierw zetrzeć
          hold.p -= rate * dt;
          if (hold.p <= EPS) Object.assign(hold, { f: C, p: 0 });
        } else {
          hold.f = C;
          hold.p += rate * dt;
          if (hold.p >= 1 - EPS) {
            Object.assign(hold, { p: 1, held: true });
            taken(s, site, C);
          }
        }
      } else if (hold.by !== -2 && hold.f >= 0) {
        // porzucony, niedokończony wpływ powoli się rozwiewa
        hold.p -= BORDER_RATE * 0.5 * dt;
        if (hold.p <= EPS) Object.assign(hold, { f: -1, p: 0 });
      }
    }
    if (hold.held && hold.quiet && !wasQuiet && hold.f === H) silenced(s, site, H);
    // postój: wojsko właściciela przy działającym miejscu leczy się
    if (hold.held && !hold.quiet && count.has(hold.f))
      for (const u of s.units)
        if (u.faction === hold.f && claimant(u) && dist(u.x, u.y, cx, cy) <= HOLD_R) u.hp = Math.min(UNITS[u.type].hp, u.hp + UNITS[u.type].hp * HOLD_HEAL * dt);
  }
}

/** nowa gra albo stary zapis: miejsca mocy na czyichś ziemiach od razu należą do nich */
export function initHolds(s: GameState): void {
  for (const site of s.sites) if (holdable(site)) site.hold ??= initialHold(s, site);
}

function initialHold(s: GameState, site: Site): SiteHold {
  // Strażnica zawsze zaczyna jako ruina: obsadza ją dopiero wojsko albo granica
  if (isStronghold(site)) return { f: -1, p: 0, held: false, by: -1, quiet: false };
  const T = landOwner(s, site);
  return T >= 0 && !guarded(s, site) ? { f: T, p: 1, held: true, by: -1, quiet: false } : { f: -1, p: 0, held: false, by: -1, quiet: false };
}

function taken(s: GameState, site: Site, f: FactionId): void {
  if (isStronghold(site)) return strongholdTaken(s, site, f);
  const def = SITES[site.type];
  chronicleEvent(s, `${s.factions[f].name} obejmuje: ${def.name}.`, f);
  if (isHuman(s, f)) log(s, `Obejmujesz miejsce mocy: ${def.name}. ${siteResonance(s, site.type, f)!.label}.`, 'good', site.x, site.y, true, [f]);
}

function lost(s: GameState, site: Site, f: FactionId): void {
  const def = SITES[site.type];
  if (isHuman(s, f)) log(s, `Tracisz miejsce mocy: ${def.name}. Obcy zbili twój wpływ.`, 'war', site.x, site.y, true, [f]);
}

function silenced(s: GameState, site: Site, f: FactionId): void {
  if (!isHuman(s, f)) return;
  const key = `quiet${site.id}`;
  const fl = s.factions[f].flags;
  if ((fl[key] ?? -99) > s.time - 30) return;
  fl[key] = s.time;
  log(s, `Obce wojsko stoi przy miejscu ${SITES[site.type].name}. Rezonans milknie, a twój wpływ słabnie.`, 'war', site.x, site.y, true, [f]);
}

/** Latarnia płonie dla kogoś w pobliżu: tu Mgławce nie wychodzą z mgły */
export function beaconWard(s: GameState, x: number, y: number): boolean {
  for (const site of s.sites)
    if (site.type === 'beacon' && holderOf(site) >= 0 && resonates(s, site, holderOf(site)) && dist(x, y, site.x, site.y) <= BEACON_R) return true;
  return false;
}

/** wojsko w blasku Latarni swojej cywilizacji nie cierpi w mgle */
export function beaconShelter(s: GameState, u: Unit): boolean {
  for (const site of s.sites)
    if (site.type === 'beacon' && resonates(s, site, u.faction) && dist(u.x, u.y, site.x + 0.5, site.y + 0.5) <= BEACON_SHELTER) return true;
  return false;
}
