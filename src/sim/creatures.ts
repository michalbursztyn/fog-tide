// Dźwigacz: olbrzymi, łagodny żółw z zarośniętymi ruinami na grzbiecie. Od 20. minuty
// raz na jakiś czas wychodzi z mgły i wędruje przez świat od postoju do postoju.
// Na postoju z jego grzbietu zbiera plon ta cywilizacja, która ma przy nim najwięcej wojska,
// o ile nikt inny nie stoi obok z oddziałem (spór o eskortę). Można go też zabić dla
// jednorazowego łupu, ale jego śmierć wylewa mgłę i budzi Mgławce.
import { BEAST_FACTION } from '../content/factions';
import { UNITS } from '../content/units';
import { freeTileNear, spawnUnit } from './build';
import { chronicleEvent } from './chronicle';
import { humanIds, isHuman } from './player';
import { rand } from './rng';
import { tidePhase } from './tide';
import type { FactionId, GameState, Site, Unit } from './types';
import { guarded, holderOf, resonates } from './resonance';
import { dist, emit, flooded, inMap, log, passable, settlementRadius, says } from './world';
import { orderUnit } from './units';
import { wildPassive } from './wildlife/state';

export const SHELLBACK = 'shellback';
/** od kiedy Dźwigacz może się pojawić */
export const SHELLBACK_FROM = 1200;
/** przerwa między wędrówkami */
export const SHELLBACK_GAP = 720;
/** długość postoju */
export const SHELLBACK_REST = 45;
/** ile postojów, zanim odejdzie w mgłę */
export const SHELLBACK_STOPS = 4;
/** promień, w którym oddział zbiera plon */
export const SHELLBACK_REACH = 3.5;
export const SHELLBACK_MIN_ESCORT = 2;
export const SHELLBACK_FULL_ESCORT = 6;
/** plon z grzbietu na sekundę postoju */
export const SHELLBACK_YIELD = { food: 1.6, mat: 1, ess: 0.9 };
export const SHELLBACK_BOUNTY = { mat: 220, ess: 260 };

export function shellback(s: GameState): Unit | undefined {
  return s.units.find((u) => u.type === SHELLBACK && u.hp > 0);
}

/** czy jednostkę omija samoczynne celowanie (Dźwigacza i karawanę atakuje się tylko na rozkaz) */
/** łagodne stworzenia do eskorty; dzikie zwierzęta (stado, spokojny Tur) prawy klik atakuje, jak polowanie */
export function escortable(u: Unit): boolean { return (passiveTarget(u) && !u.wild) || u.type === 'dwarf_caravan' || u.type === 'supply_cart' || u.type === 'herd_drive'; }

export function passiveTarget(u: Unit): boolean {
  return u.type === SHELLBACK || u.type === CARAVAN || wildPassive(u);
}

/** Te same warunki zbioru dla symulacji, opisu i znacznika na mapie. */
export function shellbackHarvest(s: GameState, sb: Unit) {
  const counts = new Map<FactionId, number>();
  for (const u of s.units) {
    if (u.hp <= 0 || u.faction === BEAST_FACTION || !s.factions[u.faction]?.alive || UNITS[u.type].dmg <= 0) continue;
    if (dist(u.x, u.y, sb.x, sb.y) <= SHELLBACK_REACH) counts.set(u.faction, (counts.get(u.faction) ?? 0) + 1);
  }
  const present = [...counts].filter(([, n]) => n >= SHELLBACK_MIN_ESCORT);
  const resting = (s.flags.shellbackRestUntil ?? 0) > s.time;
  const owner = resting && present.length === 1 ? present[0][0] : -1;
  return { counts, resting, contested: resting && present.length > 1, owner,
    factor: owner >= 0 ? Math.min(1, counts.get(owner)! / SHELLBACK_FULL_ESCORT) : 0 };
}

// --- Karawana Bez Twarzy: pochód przez mapę do jednej stolicy ---
export const CARAVAN = 'caravan';
export const CARAVAN_FROM = 720;
export const CARAVAN_GAP = 480;
/** Klątwa Masek: tyle sekund słabszego wojska po napadzie */
export const MASK_CURSE = 120;

/** Nowe światy wycofują neutralnych kupców; brak flagi zachowuje dawne zapisy i eksponaty pracowni. */
export function neutralCaravansOn(s: GameState): boolean {
  return s.flags.retiredCaravans !== 1;
}

export function caravanGoods(s: GameState): { food: number; mat: number; ess: number } {
  const k = 1 + Math.min(3, s.time / 1200);
  return { food: Math.round(60 * k), mat: Math.round(80 * k), ess: Math.round(50 * k) };
}

function caravanTick(s: GameState): void {
  if (!neutralCaravansOn(s)) return;
  const cv = s.units.find((u) => u.type === CARAVAN && u.hp > 0);
  if (!cv) {
    s.flags.caravanNext ??= CARAVAN_FROM;
    if (s.time < s.flags.caravanNext) return;
    s.flags.caravanNext = s.time + CARAVAN_GAP;
    const capitals = s.settlements.filter((st) => st.isCapital && s.factions[st.faction]?.alive);
    if (!capitals.length) return;
    // kolejne karawany odwiedzają różne cywilizacje
    const n = (s.flags.caravanCount = (s.flags.caravanCount ?? 0) + 1);
    const goal = capitals.sort((a, b) => a.faction - b.faction)[n % capitals.length];
    const spot = edgeSpot(s, goal.x, goal.y);
    if (!spot) return;
    const u = spawnUnit(s, CARAVAN, BEAST_FACTION, spot[0] + 0.5, spot[1] + 0.5);
    u.bound = true;
    s.flags.caravanGoal = goal.id;
    orderUnit(s, u, { kind: 'move', x: goal.x, y: goal.y + 2 });
    chronicleEvent(s, `Karawana Bez Twarzy rusza do osady ${goal.name}.`);
    for (const f of humanIds(s)) {
      if (!s.factions[f].alive) continue;
      const mine = goal.faction === f;
      log(s, mine ? `Karawana Bez Twarzy idzie do twojej stolicy ${goal.name} z towarami. Strzeż jej drogi.` : `Karawana Bez Twarzy idzie do osady ${goal.name} (${s.factions[goal.faction].name}). Można ją przechwycić, ale maski pamiętają.`, 'info', undefined, undefined, true, [f]);
    }
    return;
  }
  const goal = s.settlements.find((st) => st.id === s.flags.caravanGoal);
  if (!goal || !s.factions[goal.faction]?.alive) {
    // cel upadł: kupcy zawracają w mgłę
    cv.hp = 0;
    emit({ kind: 'death', x: cv.x, y: cv.y, faction: BEAST_FACTION });
    return;
  }
  // dociera do ogniska albo, gdy osadę zamyka mur, staje pod nim i handluje przy bramie
  const blocked = !cv.order && cv.pathIdx >= cv.path.length && dist(cv.x, cv.y, goal.x + 0.5, goal.y + 0.5) <= settlementRadius(goal, s) + 3;
  if (dist(cv.x, cv.y, goal.x + 0.5, goal.y + 0.5) <= 3.5 || blocked) {
    const g = caravanGoods(s);
    const res = s.factions[goal.faction].res;
    res.food += g.food;
    res.mat += g.mat;
    res.ess += g.ess;
    cv.hp = 0;
    emit({ kind: 'built', x: cv.x, y: cv.y });
    chronicleEvent(s, `Karawana Bez Twarzy dociera do osady ${goal.name}.`, goal.faction);
    if (isHuman(s, goal.faction)) log(s, `Karawana dotarła do ${goal.name}: +${g.food} żywności, +${g.mat} materiałów, +${g.ess} Esencji.`, 'good', goal.x, goal.y, true, [goal.faction]);
    return;
  }
  if (!cv.order) orderUnit(s, cv, { kind: 'move', x: goal.x, y: goal.y + 2 });
}

/** napad na karawanę: łup dla napastnika, klątwa na jego wojsko */
export function slayCaravan(s: GameState, cv: Unit, killer: FactionId | null): void {
  const goal = s.settlements.find((st) => st.id === s.flags.caravanGoal);
  if (killer === null || killer < 0 || killer === BEAST_FACTION || !s.factions[killer]) return;
  const g = caravanGoods(s);
  const f = s.factions[killer];
  f.res.food += Math.round(g.food * 0.8);
  f.res.mat += Math.round(g.mat * 0.8);
  f.res.ess += Math.round(g.ess * 0.8);
  f.flags.maskCurse = s.time + MASK_CURSE;
  chronicleEvent(s, `${says(s, killer, 'łupi', 'łupią')} Karawanę Bez Twarzy.`, killer);
  if (isHuman(s, killer)) log(s, `Złupiono karawanę. Maski pękają z sykiem — przez ${MASK_CURSE / 60} min twoje wojska walczą słabiej.`, 'war', cv.x, cv.y, true, [killer]);
  if (goal && goal.faction !== killer && isHuman(s, goal.faction)) log(s, `${says(s, killer, 'złupił(a)', 'złupili')} karawanę, która szła do ${goal.name}.`, 'bad', cv.x, cv.y, true, [goal.faction]);
}

// --- Śpiący Legion: po pokonaniu strażników krąg budzi wojowników dla tego, kto go trzyma ---
export const LEGION_EVERY = 240;
export const LEGION_CAP = 4;

export function legionGuarded(s: GameState, site: Site): boolean {
  return guarded(s, site);
}

function legionTick(s: GameState): void {
  for (const site of s.sites) {
    if (site.type !== 'legion') continue;
    const owner = holderOf(site);
    if (owner < 0 || !resonates(s, site, owner)) continue;
    const key = `legion${site.id}`;
    const fl = s.factions[owner].flags;
    if (fl[key] === undefined) {
      fl[key] = s.time + 30;
      if (isHuman(s, owner)) log(s, 'Śpiący Legion czuje, że krąg jest twój. Kamienie drgają — wkrótce pierwszy wojownik otworzy oczy.', 'good', site.x, site.y, true, [owner]);
      continue;
    }
    if (s.time < fl[key]) continue;
    fl[key] = s.time + LEGION_EVERY;
    if (s.units.filter((u) => u.faction === owner && u.type === 'stoneguard' && u.hp > 0).length >= LEGION_CAP) continue;
    const p = freeTileNear(s, site.x, site.y + 1, 3);
    if (!p) continue;
    spawnUnit(s, 'stoneguard', owner, p[0] + 0.5, p[1] + 0.5);
    if (isHuman(s, owner)) log(s, 'Kamienny Wojownik budzi się w kręgu Śpiącego Legionu.', 'good', site.x, site.y, false, [owner]);
  }
}

// --- Topielce: Wielki Przypływ budzi umarłych na zalanych polach bez Kotwic ---
export const DROWNED_FROM = 600;
export const DROWNED_MAX = 6;

function drownedTick(s: GameState): void {
  if (s.time < DROWNED_FROM || s.tide.peaks[0] <= 0.47) return;
  const phase = tidePhase(s);
  if (phase < 0.38 || phase > 0.6 || s.flags.drownedCycle === s.tide.cycle) return;
  s.flags.drownedCycle = s.tide.cycle;
  const perFaction = new Map<FactionId, number>();
  for (const b of s.buildings) {
    if (b.type !== 'farm' || b.progress < 1 || !flooded(s, b.x, b.y)) continue;
    const n = perFaction.get(b.faction) ?? 0;
    if (n >= DROWNED_MAX) continue;
    perFaction.set(b.faction, n + 1);
    const u = spawnUnit(s, 'drowned', BEAST_FACTION, b.x + 0.5, b.y + 0.5);
    u.dryTime = 0;
  }
  for (const [f, n] of perFaction) {
    if (isHuman(s, f)) log(s, `Z zalanych pól wstają Topielce (${n})! Kotwice Mgły chronią pola przed zalaniem.`, 'bad', undefined, undefined, true, [f]);
  }
  if (perFaction.size) chronicleEvent(s, 'Wielki Przypływ budzi Topielców na zalanych polach.');
}

/** zabity Topielec zostawia muł */
export function slayDrowned(s: GameState, u: Unit): void {
  const tx = Math.floor(u.x), ty = Math.floor(u.y);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const x = tx + dx, y = ty + dy;
      if (!inMap(s, x, y)) continue;
      const i = y * s.map.w + x;
      s.map.silt[i] = Math.min(1, s.map.silt[i] + (dx === 0 && dy === 0 ? 0.6 : 0.25));
    }
}

/** raz na sekundę */
export function creaturesTick(s: GameState): void {
  drownedTick(s);
  legionTick(s);
  caravanTick(s);
  const sb = shellback(s);
  if (!sb) {
    s.flags.shellbackNext ??= SHELLBACK_FROM;
    if (s.time >= s.flags.shellbackNext) emerge(s);
    return;
  }
  const rest = s.flags.shellbackRestUntil ?? 0;
  if (sb.order) return;
  if (rest > s.time) {
    harvest(s, sb);
    return;
  }
  if (rest > 0) {
    // koniec postoju
    s.flags.shellbackRestUntil = 0;
    s.flags.shellbackStops = (s.flags.shellbackStops ?? 0) + 1;
    if (s.flags.shellbackStops >= SHELLBACK_STOPS) {
      depart(s, sb);
      return;
    }
    walk(s, sb);
    return;
  }
  // doszedł do celu: postój
  s.flags.shellbackRestUntil = s.time + SHELLBACK_REST;
  for (const f of humanIds(s)) if (seenBy(s, f, sb)) log(s, 'Dźwigacz przystaje. Na jego grzbiecie dojrzewa plon — kto stanie przy nim z wojskiem, ten zbierze.', 'tide', sb.x, sb.y, false, [f]);
}

function seenBy(s: GameState, f: FactionId, u: Unit): boolean {
  const v = s.multiplayer ? undefined : s.map.explored;
  const ex = s.multiplayer?.players[f]?.explored ?? v;
  return !!ex?.[Math.floor(u.y) * s.map.w + Math.floor(u.x)];
}

function emerge(s: GameState): void {
  const spot = edgeSpot(s);
  s.flags.shellbackNext = s.time + SHELLBACK_GAP;
  if (!spot) return;
  const u = spawnUnit(s, SHELLBACK, BEAST_FACTION, spot[0] + 0.5, spot[1] + 0.5);
  u.bound = true;
  s.flags.shellbackStops = 0;
  s.flags.shellbackRestUntil = 0;
  walk(s, u);
  chronicleEvent(s, 'Z mgły wychodzi Dźwigacz.');
  log(s, 'Ziemia drży miarowo. Z mgły wychodzi Dźwigacz — żółw wielki jak wzgórze, z ogrodem i ruinami na grzbiecie. Idzie przez świat i nie szuka walki.', 'tide', undefined, undefined, true, humanIds(s));
}

/** następny postój: pole w głębi lądu między osadami, losowane deterministycznie */
function walk(s: GameState, u: Unit): void {
  const towns = s.settlements.filter((st) => s.factions[st.faction]?.alive);
  for (let tries = 0; tries < 30; tries++) {
    let x: number, y: number;
    if (towns.length >= 2) {
      const a = towns[Math.floor(rand(s) * towns.length)];
      const b = towns[Math.floor(rand(s) * towns.length)];
      const t = 0.3 + rand(s) * 0.4;
      x = Math.round(a.x + (b.x - a.x) * t + (rand(s) - 0.5) * 10);
      y = Math.round(a.y + (b.y - a.y) * t + (rand(s) - 0.5) * 10);
    } else {
      x = Math.floor(rand(s) * s.map.w);
      y = Math.floor(rand(s) * s.map.h);
    }
    if (!inMap(s, x, y) || !passable(s, x, y) || dist(x, y, u.x, u.y) < 12) continue;
    if (towns.some((st) => dist(st.x, st.y, x, y) < 6)) continue;
    orderUnit(s, u, { kind: 'move', x, y });
    return;
  }
}

function depart(s: GameState, u: Unit): void {
  u.hp = 0;
  emit({ kind: 'death', x: u.x, y: u.y, faction: BEAST_FACTION });
  s.flags.shellbackNext = s.time + SHELLBACK_GAP;
  log(s, 'Dźwigacz schodzi w mgłę i znika. Kiedyś wróci.', 'tide', undefined, undefined, true, humanIds(s));
  chronicleEvent(s, 'Dźwigacz odchodzi w mgłę.');
}

/** plon dla tej cywilizacji, która trzyma Dźwigacza sama; przy sporze nikt nie zbiera */
function harvest(s: GameState, sb: Unit): void {
  const status = shellbackHarvest(s, sb);
  if (status.owner < 0) {
    if (status.contested && (s.flags.shellbackContest ?? -99) < s.time - 20) {
      s.flags.shellbackContest = s.time;
      for (const [f, n] of status.counts) if (n >= SHELLBACK_MIN_ESCORT && isHuman(s, f)) log(s, 'Przy Dźwigaczu stoi obce wojsko. Dopóki tam jest, nikt nie zbierze plonu.', 'war', sb.x, sb.y, true, [f]);
    }
    return;
  }
  const k = status.factor;
  const res = s.factions[status.owner].res;
  res.food += SHELLBACK_YIELD.food * k;
  res.mat += SHELLBACK_YIELD.mat * k;
  res.ess += SHELLBACK_YIELD.ess * k;
  if (rand(s) < 0.25) emit({ kind: 'heal', x: sb.x, y: sb.y - 0.5 });
}

/** wywoływane, gdy Dźwigacz ginie */
export function slayShellback(s: GameState, sb: Unit, killer: FactionId | null): void {
  s.flags.shellbackNext = s.time + SHELLBACK_GAP * 1.5;
  s.flags.shellbackRestUntil = 0;
  (s.rituals ??= []).push({ kind: 'flood', faction: BEAST_FACTION, x: sb.x, y: sb.y, r: 6, until: s.time + 60 });
  emit({ kind: 'burst', x: sb.x, y: sb.y, radius: 4 });
  for (let k = 0; k < 6; k++) {
    const p = freeTileNear(s, Math.floor(sb.x) + (k % 3) - 1, Math.floor(sb.y) + Math.floor(k / 3), 4);
    if (p) spawnUnit(s, 'mistbeast', BEAST_FACTION, p[0] + 0.5, p[1] + 0.5);
  }
  if (killer !== null && killer >= 0 && killer !== BEAST_FACTION && s.factions[killer]) {
    const f = s.factions[killer];
    f.res.mat += SHELLBACK_BOUNTY.mat;
    f.res.ess += SHELLBACK_BOUNTY.ess;
    chronicleEvent(s, `${says(s, killer, 'zabija', 'zabijają')} Dźwigacza.`, killer);
    for (const h of humanIds(s))
      log(s, h === killer ? `Dźwigacz pada. Z jego skorupy zabierasz ${SHELLBACK_BOUNTY.mat} materiałów i ${SHELLBACK_BOUNTY.ess} Esencji — ale mgła wylewa się z rany i budzi Mgławce.` : `${says(s, killer, 'zabija', 'zabijają')} Dźwigacza. Mgła wylewa się z jego rany.`, h === killer ? 'good' : 'tide', sb.x, sb.y, true, [h]);
  } else chronicleEvent(s, 'Dźwigacz ginie.');
}

/** brzeg mapy, daleko od osad (albo, z celem, daleko od celu) */
function edgeSpot(s: GameState, gx?: number, gy?: number): [number, number] | null {
  let best: [number, number] | null = null;
  let bd = -1;
  for (let k = 0; k < 40; k++) {
    const side = Math.floor(rand(s) * 4);
    const t = rand(s);
    const x = side === 0 ? 2 : side === 1 ? s.map.w - 3 : Math.floor(t * (s.map.w - 4)) + 2;
    const y = side === 2 ? 2 : side === 3 ? s.map.h - 3 : Math.floor(t * (s.map.h - 4)) + 2;
    if (!passable(s, x, y)) continue;
    let near = Infinity;
    if (gx !== undefined && gy !== undefined) near = Math.min(dist(gx, gy, x, y), 60) + Math.min(...s.settlements.map((st) => dist(st.x, st.y, x, y)), 12);
    else for (const st of s.settlements) near = Math.min(near, dist(st.x, st.y, x, y));
    if (near > bd) {
      bd = near;
      best = [x, y];
    }
  }
  return best;
}
