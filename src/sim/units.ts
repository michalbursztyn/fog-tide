import { peacefulNeighbor } from './factions/relations';
import { makeRoomForCapture } from './factions/expansion';
import { factionBuilding } from './factions/buildings';
import { hiddenInForest } from './vision';
import { catapultShot, throwTarget, towerShot, towerThrows } from './siege';
import { THROWER } from '../content/siege';
import { spawnUnit } from './build';
import { HERO_RESPAWN, heroAura, heroes, rebirthHero } from './heroes';
import { beaconShelter, hasResonance } from './resonance';
import { finishMatch, isHuman, isMultiplayer } from './player';
// Ruch, autonomia jednostek, walka, obrona osad i przejmowanie terytoriów.
import { BUILDINGS } from '../content/buildings';
import { BEAST_FACTION, FACTIONS } from '../content/factions';
import { SITES } from '../content/sites';
import { T, TERRAIN } from '../content/terrain';
import { UNITS } from '../content/units';
import { createSettlement, foundError, freeTileNear } from './build';
import { eclipseActive, visitSite } from './events';
import { findPath } from './path';
import { routePending } from './army-orders';
import { canReach } from './regions';
import { stepPath } from './movement';
import { flavor } from './tide';
import { changeOpinion } from './diplomacy';
import { chronicleEvent } from './chronicle';
import { recordCaptureAudit } from './match-audit';
import { LEVIATHAN, slayLeviathan } from './leviathan';
import { CARAVAN, SHELLBACK, passiveTarget, escortable, slayCaravan, slayDrowned, slayShellback } from './creatures';
import { rootGuard, rootPace, wildControl, wildHurt, wildSlain } from './wildlife/index';
import { coreSiege } from './supply-rules';
import { stableLost } from './herds';
import { hubFor, specMult } from './specs';
import { rand } from './rng';
import { bindStrongholdFortifications, garrisonOf, isStronghold, manned, strongholdBreached, WATCHTOWER_ATTACK, WATCHTOWER_FORTIFIED } from './strongholds';
import { buildingGrid, nearOut, query, surelyFarther, unitGrid, type Grid } from './spatial';
import type { Building, FactionId, GameState, Settlement, Site, Unit } from './types';
import {
  derived,
  dist,
  effect,
  emit,
  fdef,
  flooded,
  garrisonMax,
  hostile,
  hasDisc,
  idx,
  log,
  nearestSettlement,
  passable,
  rebuildIndex,
  refreshWalls,
  wallBlock,
  unitName,
  says,
} from './world';

type Target = Unit | Building | Settlement | Site;

function isUnit(t: Target): t is Unit {
  return (t as Unit).hp !== undefined && (t as Unit).type !== undefined && (t as Unit).order !== undefined;
}
function isSettlement(t: Target): t is Settlement {
  return (t as Settlement).garrison !== undefined;
}
function isSite(t: Target): t is Site {
  return (t as Site).visited !== undefined;
}

function targetPos(t: Target): [number, number] {
  if (isUnit(t)) return [t.x, t.y];
  return [t.x + 0.5, t.y + 0.5];
}

function targetFaction(t: Target): FactionId {
  // obsadzona Strażnica należy do załogi; reszta wrogich miejsc (gniazda) to dzicz
  if (isSite(t)) return isStronghold(t) ? garrisonOf(t) : BEAST_FACTION;
  return (t as Unit | Building | Settlement).faction;
}

function targetAlive(s: GameState, t: Target | undefined): t is Target {
  if (!t) return false;
  if (isSite(t)) return t.hp > 0 && s.sites.includes(t);
  if (isSettlement(t)) return s.settlements.includes(t);
  // indeks identyfikatorów jest przebudowywany przy każdym usunięciu budowli lub poległych,
  // więc obecność w nim oznacza obecność w tablicy stanu (bez przeglądania całej tablicy)
  if (isUnit(t)) return t.hp > 0 && derived(s).byId.get(t.id) === t;
  return derived(s).byId.get(t.id) === t;
}

/** jednostki w siatce przestrzennej bieżącej fazy kroku (ruch, obrona, aury) */
let liveUnits: Grid<Unit> | null = null;
/** budowle nie zmieniają położenia: siatka żyje, dopóki nie zmieni się ich lista */
let liveBuildings: Grid<Building> | null = null;

function unitsNear(s: GameState): Grid<Unit> {
  // tablica podmieniona w trakcie kroku: nowa siatka z zapasem na dalszy ruch w tym kroku
  if (!liveUnits || liveUnits.items !== s.units) liveUnits = unitGrid(s.units, s.map.w, s.map.h, moveMargin(0.1));
  return liveUnits;
}

/** jednostka przesuwa się w kroku najwyżej raz (o prędkość razy dt), stąd zapas siatki */
function moveMargin(dt: number): number {
  return MAX_SPEED * dt * 1.5 + 0.05;
}

function buildingsNear(s: GameState): Grid<Building> {
  const g = liveBuildings;
  if (!g || g.items !== s.buildings || g.n !== s.buildings.length) liveBuildings = buildingGrid(s.buildings, s.map.w, s.map.h);
  return liveBuildings!;
}

/** najszybsza jednostka w grze (pola na sekundę), zapas siatki w trakcie ruchu */
const MAX_SPEED = Math.max(...Object.values(UNITS).map((u) => u.speed));
const MAX_SHELTER = Math.max(0, ...Object.values(BUILDINGS).map((b) => b.shelter ?? 0)) + 0.5;

export function mistImmune(s: GameState, u: Unit): boolean {
  return !!UNITS[u.type].mistImmune || !!fdef(s, u.faction).mods.mistImmune || heartHolder(s, u.faction);
}

/**
 * Multiplayer: frakcja z ukończonym Sercem Ciszy ucisza przypływ wokół siebie.
 * Lista jest liczona raz na krok symulacji (stan nie zmienia się w jego trakcie).
 */
export function heartHolder(s: GameState, f: FactionId): boolean {
  if (!isMultiplayer(s)) return false;
  const d = derived(s);
  if (d.calm?.time !== s.time || d.calm.count !== s.buildings.length) {
    const factions: number[] = [];
    for (const b of s.buildings) if (factionBuilding(s, b.faction, b.type, b.origin).victory && b.progress >= 1) factions.push(b.faction);
    d.calm = { time: s.time, count: s.buildings.length, factions };
  }
  return d.calm.factions.includes(f);
}

/**
 * Ile pól objazdu jednostka woli od kruszenia wrogiego muru. Machiny kruszą chętnie, wojsko
 * niechętnie, osadnicy nigdy (omijają mury). Wsparcie bez broni idzie za wojskiem i czeka pod murem.
 */
export function breachCost(type: string): number {
  const def = UNITS[type];
  // osadnicy i stwory bez ataku (Dźwigacz, karawana) niczego nie skruszą: obchodzą mury
  if (def.canFound || def.dmg <= 0) return 0;
  if (def.structuresOnly || (def.siege ?? 1) >= 2) return 5;
  return 12;
}

export function setPath(s: GameState, u: Unit, tx: number, ty: number): boolean {
  const p = findPath(s, Math.floor(u.x), Math.floor(u.y), Math.floor(tx), Math.floor(ty), !mistImmune(s, u), 9000, u.faction, breachCost(u.type));
  u.path = p;
  u.pathIdx = 0;
  return p.length > 0;
}

export function orderUnit(s: GameState, u: Unit, order: Unit['order']): void {
  u.order = order;
  u.autoTarget = null;
  u.path = [];
  u.pathIdx = 0;
  if (!order) return;
  if (order.kind === 'move' || order.kind === 'amove' || order.kind === 'found') {
    setPath(s, u, order.x, order.y);
    u.guardX = order.x + 0.5;
    u.guardY = order.y + 0.5;
  } else if (order.kind === 'visit') {
    const site = s.sites.find((x) => x.id === order.siteId);
    if (site) setPath(s, u, site.x, site.y);
  } else if (order.kind === 'attack' || order.kind === 'escort') {
    const t = derived(s).byId.get(order.targetId) as Target | undefined;
    if (t) {
      const [x, y] = targetPos(t);
      setPath(s, u, x, y);
    }
  }
}

/** Żywe jednostki w promieniu (zachowania dzikich stworzeń). Nowa tablica; nie wołać wewnątrz innego zapytania. */
export function unitsWithin(s: GameState, x: number, y: number, r: number): Unit[] {
  const units = s.units;
  const n = query(unitsNear(s), units, x, y, r);
  const ids = nearOut();
  const out: Unit[] = [];
  for (let k = 0; k < n; k++) {
    const o = units[ids[k]];
    if (o.hp > 0 && dist(x, y, o.x, o.y) <= r) out.push(o);
  }
  return out;
}

/** Najbliższa wroga budowla obronna (wieża) w promieniu. */
function nearestDefense(s: GameState, u: Unit, r: number): Building | null {
  let best: Building | null = null;
  let bd = r;
  let bi = -1;
  const list = s.buildings;
  const n = query(buildingsNear(s), list, u.x, u.y, r);
  const ids = nearOut();
  for (let k = 0; k < n; k++) {
    const i = ids[k];
    const b = list[i];
    if (!factionBuilding(s, b.faction, b.type, b.origin).attack || b.progress < 1 || !hostile(s, u.faction, b.faction)) continue;
    if (surelyFarther(u.x - b.x - 0.5, u.y - b.y - 0.5, bd)) continue;
    const d = dist(u.x, u.y, b.x + 0.5, b.y + 0.5);
    if (d < bd || (d === bd && bi >= 0 && i < bi)) {
      bd = d;
      best = b;
      bi = i;
    }
  }
  return best;
}

/** Najbliższy wrogi cel w promieniu. Machiny oblężnicze najpierw szukają wież. */
function acquire(s: GameState, u: Unit, r: number, structures: boolean): Target | null {
  const only = !!UNITS[u.type].structuresOnly;
  if ((structures || only) && (only || (UNITS[u.type].siege ?? 1) >= 2)) {
    const tower = nearestDefense(s, u, r + 1) ?? hostileStronghold(s, u, r + 1);
    if (tower) return tower;
  }
  if (only) return nearestStructure(s, u, r);
  let best: Target | null = null;
  let bd = r;
  let bi = -1;
  // cel za murem albo za głębią, do którego nie ma przejścia ani wyłomu, odpada, chyba że jest już w zasięgu
  const range = Math.max(UNITS[u.type].range, 1) + highGround(s, u) + rampart(s, u);
  // wynik jak przy przeglądzie od początku tablicy: najbliższy, a przy remisie pierwszy w tablicy
  const units = s.units;
  const n = query(unitsNear(s), units, u.x, u.y, r);
  const ids = nearOut();
  for (let k = 0; k < n; k++) {
    const i = ids[k];
    const o = units[i];
    if (o.hp <= 0 || !hostile(s, u.faction, o.faction) || passiveTarget(o)) continue;
    if (surelyFarther(u.x - o.x, u.y - o.y, bd)) continue;
    const d = dist(u.x, u.y, o.x, o.y);
    if (hiddenInForest(s, o, d, u.faction)) continue;
    if (d < bd || (d === bd && bi >= 0 && i < bi)) {
      if (d > range + 0.35 && !reachable(s, u, Math.floor(o.x), Math.floor(o.y))) continue;
      bd = d;
      best = o;
      bi = i;
    }
  }
  if (best || !structures) return best;
  for (const st of s.settlements) {
    if (!hostile(s, u.faction, st.faction)) continue;
    const d = dist(u.x, u.y, st.x + 0.5, st.y + 0.5);
    if (d < bd && d > range + 0.85 && !reachable(s, u, st.x, st.y)) continue;
    if (d < bd) {
      bd = d;
      best = st;
    }
  }
  if (best) return best;
  const tower = hostileStronghold(s, u, bd);
  if (tower) return tower;
  const list = s.buildings;
  const m = query(buildingsNear(s), list, u.x, u.y, bd);
  const bids = nearOut();
  bi = -1;
  for (let k = 0; k < m; k++) {
    const i = bids[k];
    const b = list[i];
    // mury to przeszkody: kruszy się je przy wyłomie albo na rozkaz, nie po drodze
    if (b.type === 'hearth' || factionBuilding(s, b.faction, b.type, b.origin).wall || !hostile(s, u.faction, b.faction)) continue;
    if (surelyFarther(u.x - b.x - 0.5, u.y - b.y - 0.5, bd)) continue;
    const d = dist(u.x, u.y, b.x + 0.5, b.y + 0.5);
    if (d < bd || (d === bd && bi >= 0 && i < bi)) {
      if (d > range + 0.85 && !reachable(s, u, b.x, b.y)) continue;
      bd = d;
      best = b;
      bi = i;
    }
  }
  return best;
}

/** Czy jednostka dojdzie do pola celu albo stanie tuż przy nim (z kruszeniem wrogich murów, jeśli umie). */
function reachable(s: GameState, u: Unit, tx: number, ty: number): boolean {
  return canReach(s, u.faction, breachCost(u.type) > 0, Math.floor(u.x), Math.floor(u.y), tx, ty);
}

/** najbliższa obsadzona przez wroga Strażnica w promieniu (cel machin i marszu z atakiem) */
function hostileStronghold(s: GameState, u: Unit, r: number): Site | null {
  let best: Site | null = null;
  let bd = r;
  for (const site of s.sites) {
    if (!manned(site) || !hostile(s, u.faction, garrisonOf(site))) continue;
    const d = dist(u.x, u.y, site.x + 0.5, site.y + 0.5);
    if (d < bd) {
      bd = d;
      best = site;
    }
  }
  return best;
}

/** Taran i Pękacz: najbliższa wroga osada albo budowla (z murami), bez wojska. */
function nearestStructure(s: GameState, u: Unit, r: number): Target | null {
  let best: Target | null = null;
  let bd = r;
  for (const st of s.settlements) {
    if (!hostile(s, u.faction, st.faction)) continue;
    const d = dist(u.x, u.y, st.x + 0.5, st.y + 0.5);
    if (d < bd) {
      bd = d;
      best = st;
    }
  }
  if (best) return best;
  const tower = hostileStronghold(s, u, bd);
  if (tower) return tower;
  const list = s.buildings;
  const m = query(buildingsNear(s), list, u.x, u.y, bd);
  const ids = nearOut();
  let bi = -1;
  for (let k = 0; k < m; k++) {
    const i = ids[k];
    const b = list[i];
    if (b.type === 'hearth' || factionBuilding(s, b.faction, b.type, b.origin).wall || !hostile(s, u.faction, b.faction)) continue;
    if (surelyFarther(u.x - b.x - 0.5, u.y - b.y - 0.5, bd)) continue;
    const d = dist(u.x, u.y, b.x + 0.5, b.y + 0.5);
    if (d < bd || (d === bd && bi >= 0 && i < bi)) {
      bd = d;
      best = b;
      bi = i;
    }
  }
  return best;
}

function reach(s: GameState, u: Unit, t: Target): number {
  const r = Math.max(UNITS[u.type].range, 1);
  return r + highGround(s, u) + rampart(s, u) + (isUnit(t) ? 0.35 : 0.85);
}

/**
 * Jednostka tuż za własnym murem albo bramą (na jednym z 8 sąsiednich pól; wieża strzela sama, nie osłania).
 * Strzelec na blankach sięga o pole dalej, a pociski wroga ranią obrońców słabiej.
 */
export function behindWall(s: GameState, u: Unit): boolean {
  const d = derived(s);
  if (!d.wallCount || u.faction === BEAST_FACTION) return false;
  const { w, h } = s.map;
  const tx = Math.floor(u.x);
  const ty = Math.floor(u.y);
  const own = d.wallOwner;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const x = tx + dx;
      const y = ty + dy;
      if (x < 0 || y < 0 || x >= w || y >= h || own[y * w + x] !== u.faction) continue;
      const b = d.tileBuilding.get(y * w + x);
      if (b && factionBuilding(s, b.faction, b.type, b.origin).wall) return true;
    }
  return false;
}
/** premia zasięgu strzelca na blankach */
export const RAMPART_RANGE = 1;
/** ułamek obrażeń od pocisków, który dociera do obrońcy za murem */
export const RAMPART_COVER = 0.75;

export function rampart(s: GameState, u: Unit): number {
  const def = UNITS[u.type];
  if (def.range <= 1.5 || def.structuresOnly || def.tags.includes('siege')) return 0;
  return behindWall(s, u) ? RAMPART_RANGE : 0;
}

/** wysoka pozycja: strzelec na wzgórzu sięga o 1 pole dalej (jak wieża na wzgórzu) */
export function highGround(s: GameState, u: Unit): number {
  if (UNITS[u.type].range <= 1.5) return 0;
  const tx = Math.floor(u.x), ty = Math.floor(u.y);
  return tx >= 0 && ty >= 0 && tx < s.map.w && ty < s.map.h && s.map.terrain[ty * s.map.w + tx] === T.HILLS ? 1 : 0;
}

/** ranga weterana (0–3) z doświadczenia zdobytego w walce */
export function rank(u: Unit): number {
  const xp = u.xp ?? 0;
  return xp >= RANKS[2] ? 3 : xp >= RANKS[1] ? 2 : xp >= RANKS[0] ? 1 : 0;
}
/** próg doświadczenia kolejnych rang */
export const RANKS = [3, 8, 16];
/** każda ranga: +12% obrażeń i -8% otrzymywanych obrażeń */
export const RANK_DMG = 0.12;
export const RANK_GUARD = 0.08;

function gainXp(s: GameState, u: Unit, xp: number): void {
  if (u.hp <= 0 || UNITS[u.type].tags.includes('civil')) return;
  const before = rank(u);
  u.xp = (u.xp ?? 0) + xp;
  const now = rank(u);
  if (now > before) {
    emit({ kind: 'rank', id: u.id, x: u.x, y: u.y, rank: now });
    if (isHuman(s, u.faction) && now === 3) log(s, `${unitName(s, u.faction, u.type)}: weteran najwyższej rangi.`, 'good', u.x, u.y, false, [u.faction]);
  }
}

function killUnit(s: GameState, u: Unit, killer: FactionId | null, by?: Unit | null): void {
  u.hp = 0;
  if (u.wild) wildSlain(s, u, killer);
  if (by) gainXp(s, by, u.type === LEVIATHAN ? 12 : Math.max(1, UNITS[u.type].pop));
  if (u.type === LEVIATHAN) slayLeviathan(s, killer);
  if (u.type === SHELLBACK) slayShellback(s, u, killer);
  if (u.type === CARAVAN) slayCaravan(s, u, killer);
  if (u.type === 'drowned' && killer !== null && killer !== BEAST_FACTION) slayDrowned(s, u);
  if (UNITS[u.type].hero) {
    s.factions[u.faction].flags[`hero:${u.type}`] = s.time + HERO_RESPAWN;
    chronicleEvent(s, `Ginie ${unitName(s, u.faction, u.type)} (${s.factions[u.faction].name}).`, u.faction);
    if (isHuman(s, u.faction)) log(s, `${unitName(s, u.faction, u.type)} pada! Bohatera wyszkolisz ponownie za ${HERO_RESPAWN / 60} min.`, 'bad', u.x, u.y, true, [u.faction]);
  } else if (UNITS[u.type].dmg > 0 && u.type !== 'sporeling' && u.faction !== BEAST_FACTION) {
    const mother = rebirthHero(s, u);
    if (mother && rand(s) < UNITS[mother.type].hero!.rebirth!) {
      const z = spawnUnit(s, 'sporeling', u.faction, u.x, u.y);
      if (mother.order) z.order = { ...mother.order };
    }
  }
  if (killer !== null && killer >= 0) changeOpinion(s, u.faction, killer, -1.5);
  emit({ kind: 'death', x: u.x, y: u.y, faction: u.faction });
  if (killer !== null && killer >= 0 && s.factions[killer]) s.factions[killer].stats.kills++;
  s.factions[u.faction].stats.unitsLost++;
}

export function damage(s: GameState, attacker: Unit | null, attFaction: FactionId, t: Target, amount: number, source?: Building | Settlement | Site, raw = false): void {
  if (isUnit(t)) {
    const ti = idx(s, Math.floor(t.x), Math.floor(t.y));
    const ter = s.map.terrain[ti];
    // ziemia ojczysta: obrońcy na własnym terytorium otrzymują mniej obrażeń
    const home = s.map.owner[ti] === t.faction ? 0.85 : 1;
    // wieże i garnizony strzelają pociskami, więc pancerz działa także na nie
    const armor = source ? UNITS[t.type].rangedArmor ?? 1 : 1;
    // obrońca za własnym murem: blanki zatrzymują część pocisków (walka wręcz bez zmian)
    const missile = !!source || (!!attacker && UNITS[attacker.type].range > 1.5);
    const cover = missile && behindWall(s, t) ? RAMPART_COVER : 1;
    const before = t.hp;
    // zakorzeniony drzewiec przyjmuje tylko część ran, poza ciosami machin (sim/wildlife/allies)
    t.hp -= amount * TERRAIN[ter].defense * home * armor * cover * (1 - RANK_GUARD * rank(t)) * (1 - heroAura(s, t, 'guard')) * rootGuard(t, attacker);
    emit({ kind: 'hit', x: t.x, y: t.y, id: t.id });
    if (t.wild || t.type === LEVIATHAN) wildHurt(s, t, attacker, attFaction, before - Math.max(0, t.hp));
    if (t.hp <= 0) killUnit(s, t, attFaction, attacker);
    else if (UNITS[t.type].structuresOnly) return;
    else if (!t.order && !t.autoTarget && attacker && t.stance !== 'defensive') t.autoTarget = attacker.id;
    else if (!t.order && !t.autoTarget && attacker && dist(t.x, t.y, attacker.x, attacker.y) < Math.max(UNITS[t.type].range, 1) + 1) t.autoTarget = attacker.id;
    else if (source && !t.autoTarget && UNITS[t.type].dmg > 0 && (!t.order || t.order.kind === 'amove')) {
      // ostrzelany przez wieżę lub garnizon odpowiada ogniem, jeśli strzelec jest blisko
      const near = dist(t.x, t.y, source.x + 0.5, source.y + 0.5) <= reach(s, t, source) + (t.stance === 'defensive' && !t.order ? 0.5 : 3);
      if (near) t.autoTarget = source.id;
    }
    return;
  }
  const siege = raw ? 1 : attacker ? (UNITS[attacker.type].siege ?? 1) * coreSiege(attacker) : 1;
  let v = amount * siege;
  // mury i bramy: zwykła broń ledwie je drapie, machiny oblężnicze kruszą je w pełni
  const fort = !isSettlement(t) && !isSite(t) ? factionBuilding(s, t.faction, t.type, t.origin).fortified : undefined;
  if (fort && !raw && siege < 2) v *= fort;
  if (isSite(t) && isStronghold(t)) {
    // Strażnica to umocnienie: zwykła broń ledwie ją drapie, machiny kruszą w pełni
    if (!raw && siege < 2) v *= WATCHTOWER_FORTIFIED;
    const holder = garrisonOf(t);
    if (holder < 0 || attFaction === holder) return;
    t.hp -= v;
    t.data.hit = s.time;
    emit({ kind: 'hit', x: t.x + 0.5, y: t.y + 0.5 });
    if (isHuman(s, holder) && (s.flags[`warnTower${t.id}`] ?? -99) < s.time - 30) {
      s.flags[`warnTower${t.id}`] = s.time;
      log(s, 'Twoja Strażnica jest atakowana!', 'bad', t.x, t.y, true, [holder]);
    }
    if (t.hp <= 0) strongholdBreached(s, t, attFaction);
    return;
  }
  if (isSite(t)) {
    t.hp -= v;
    emit({ kind: 'hit', x: t.x + 0.5, y: t.y + 0.5 });
    if (t.hp <= 0) {
      s.sites = s.sites.filter((x) => x !== t);
      rebuildIndex(s);
      emit({ kind: 'death', x: t.x + 0.5, y: t.y + 0.5, faction: BEAST_FACTION });
      if (attFaction >= 0 && s.factions[attFaction]) s.factions[attFaction].res.ess += 30;
      if (isHuman(s, attFaction)) log(s, `Zniszczono: ${SITES[t.type].name}. (+30 Esencji)`, 'good', t.x, t.y, true, [attFaction]);
    }
    return;
  }
  if (isSettlement(t)) {
    t.garrison -= v;
    t.lastAttacked = s.time;
    t.lastAttacker = attFaction;
    emit({ kind: 'hit', x: t.x + 0.5, y: t.y + 0.5 });
    if (isHuman(s, t.faction) && (s.flags[`warn${t.id}`] ?? -99) < s.time - 25) {
      s.flags[`warn${t.id}`] = s.time;
      log(s, `Osada ${t.name} jest atakowana!`, 'bad', t.x, t.y, true, [t.faction]);
    }
    if (t.garrison <= 0) {
      // machiny same osady nie zajmą: potrzebny jest wojownik napastnika tuż przy ognisku;
      // świeżo zdobytej osady nie da się odbić, zanim nowa załoga się w niej okopie
      if (holdLeft(s, t) > 0 || !canOccupy(s, attFaction, t)) {
        t.garrison = 0;
        return;
      }
      if (attacker) gainXp(s, attacker, 3);
      captureSettlement(s, t, attFaction);
    }
    return;
  }
  // budynek
  t.hp -= v;
  t.lastAttacked = s.time;
  emit({ kind: 'hit', x: t.x + 0.5, y: t.y + 0.5 });
  if (t.hp <= 0) {
    // wybieg zniszczonych Stajni: zwierzęta uciekają do dziczy (sim/herds)
    stableLost(s, t);
    s.buildings = s.buildings.filter((b) => b !== t);
    rebuildIndex(s);
    emit({ kind: 'death', x: t.x + 0.5, y: t.y + 0.5, faction: t.faction });
    const d = derived(s);
    if (BUILDINGS[t.type].claim) d.territoryDirty = true;
    if (BUILDINGS[t.type].anchor) d.anchorDirty = true;
    if (isHuman(s, t.faction) && BUILDINGS[t.type].wall) {
      // wyrwa w murze: jedno ostrzeżenie na pół minuty, nie przy każdym odcinku
      if ((s.flags[`breach${t.faction}`] ?? -99) < s.time - 30) {
        s.flags[`breach${t.faction}`] = s.time;
        log(s, `Wróg przebił się przez ${fdef(s, t.faction).buildingNames?.[t.type] ?? BUILDINGS[t.type].name}!`, 'bad', t.x, t.y, true, [t.faction]);
      }
    } else if (isHuman(s, t.faction)) log(s, `Zniszczono twój budynek: ${BUILDINGS[t.type].name}`, 'bad', t.x, t.y, false, [t.faction]);
  }
}

/**
 * Czy frakcja może zająć osadę: ma przy ognisku wojownika (nie machinę, nie cywila) w zasięgu
 * jego ataku, a przy ognisku nie stoi już żaden wojownik właściciela. Machiny kruszą garnizon,
 * ale osady nie obsadzą; dopóki obrońcy trzymają plac, osada nie przechodzi z rąk do rąk.
 */
export function canOccupy(s: GameState, f: FactionId, st: Settlement): boolean {
  const profile = FACTIONS[s.factions[f].defId]?.ai;
  if (profile?.mode === 'raider') return false;
  if (f === BEAST_FACTION) return true;
  if (occupyBlocker(s, st)) return false;
  for (const u of s.units) if (u.faction === f && u.hp > 0 && !UNITS[u.type].noCapture && holdsHearth(u, st)) return true;
  return false;
}

/** wojownik (nie machina, nie cywil) w zasięgu własnego ataku od ogniska osady */
function holdsHearth(u: Unit, st: Settlement): boolean {
  const d = UNITS[u.type];
  if (d.structuresOnly || d.dmg <= 0 || d.tags.includes('civil') || d.tags.includes('siege')) return false;
  return dist(u.x, u.y, st.x + 0.5, st.y + 0.5) <= Math.max(d.range, 1) + 1.35;
}

/** obrońca, który trzyma plac przy ognisku (najbliższy); liczony raz na krok dla każdej osady */
const blockers = new WeakMap<GameState, Map<number, { t: number; u: Unit | null }>>();
export function occupyBlocker(s: GameState, st: Settlement): Unit | null {
  let m = blockers.get(s);
  if (!m) blockers.set(s, (m = new Map()));
  const c = m.get(st.id);
  if (c && c.t === s.time && (!c.u || (c.u.hp > 0 && c.u.faction === st.faction))) return c.u;
  let best: Unit | null = null;
  let bd = Infinity;
  for (const u of s.units) {
    if (u.faction !== st.faction || u.hp <= 0 || !holdsHearth(u, st)) continue;
    const d = dist(u.x, u.y, st.x + 0.5, st.y + 0.5);
    if (d < bd) {
      bd = d;
      best = u;
    }
  }
  m.set(st.id, { t: s.time, u: best });
  return best;
}

/** niepokój po zdobyciu osady, w sekundach */
const UNREST = 180;
/** sekundy ochrony świeżo zdobytej osady przed ponownym przejęciem (dawniej osady przechodziły z rąk do rąk co kilka sekund) */
export const CAPTURE_GRACE = 20;

/**
 * Ile sekund jeszcze świeżo zdobyta osada jest nie do odbicia (0: można ją zająć).
 * Chwila zdobycia leży we fladze `taken<id>`, a nie w `unrestUntil`, bo niepokój przedłużają też zdarzenia.
 */
export function holdLeft(s: GameState, st: Settlement): number {
  const at = s.flags[`taken${st.id}`];
  return at === undefined ? 0 : Math.max(0, at + CAPTURE_GRACE - s.time);
}

export function captureSettlement(s: GameState, st: Settlement, by: FactionId): void {
  if (by === BEAST_FACTION || by < 0) {
    st.pop = Math.max(1, st.pop * 0.6);
    st.garrison = garrisonMax(s, st) * 0.25;
    if (isHuman(s, st.faction)) log(s, `Mgławce spustoszyły osadę ${st.name}.`, 'bad', st.x, st.y, true, [st.faction]);
    return;
  }
  if (!makeRoomForCapture(s, by, st)) return;
  const old = st.faction;
  bindStrongholdFortifications(s);
  changeOpinion(s, old, by, -40);
  st.faction = by;
  st.unrestUntil = s.time + UNREST;
  st.pop = Math.max(2, st.pop * 0.6);
  st.queue = [];
  // rusztowania niedokończonej rozbudowy przepadają razem z zapłaconym kosztem
  delete st.raise;
  // nowa załoga: ponad jedna trzecia pełnego garnizonu (przy niepokoju), co najmniej 25
  st.garrison = Math.max(25, garrisonMax(s, st) * 0.35);
  s.flags[`taken${st.id}`] = s.time;
  const wasCapital = st.isCapital;
  st.isCapital = false;
  for (const b of s.buildings) if (b.settlementId === st.id) {
    if (b.strongholdId !== undefined) {
      const support = nearestSettlement(s, old, b.x, b.y);
      if (support) b.settlementId = support.id;
      continue;
    }
    if (!b.origin) {
      const culture = s.factions[old].defId;
      const required = factionBuilding(s, old, b.type).cultureTerrain?.[culture]?.requires;
      if (required && s.factions[old].discoveries.includes(required)) b.originAdapted = 1;
      b.origin = culture;
    }
    b.faction = by; b.hp = Math.min(b.hp, factionBuilding(s, by, b.type, b.origin).hp);
    // rusztowania rozbudowy zakładu przepadają jak rozbudowa osady; ukończony poziom zostaje
    delete b.upgrade;
  }
  refreshWalls(s);
  s.factions[by].stats.captured++;
  recordCaptureAudit(s, by, st.name, s.factions[old].name, st.pop, derived(s).rates[by]?.food);
  derived(s).territoryDirty = true;
  emit({ kind: 'capture', x: st.x + 0.5, y: st.y + 0.5, faction: by });
  log(s, `${says(s, by, 'zdobywa', 'zdobywają')} osadę ${st.name}!`, 'war', st.x, st.y);
  chronicleEvent(s, `${says(s, by, 'zdobywa', 'zdobywają')} osadę ${st.name} (${s.factions[old].name}).`, by);
  if(isHuman(s,by))emit({kind:'toast',text:`Zdobyto osadę ${st.name}!`,tone:'good',audience:[by]});
  if(isHuman(s,old))emit({kind:'toast',text:`Utracono osadę ${st.name}!`,tone:'bad',audience:[old]});

  const rest = s.settlements.filter((x) => x.faction === old);
  if (rest.length === 0) {
    eliminate(s, old);
  } else if (wasCapital) {
    rest.sort((a, b) => b.pop - a.pop)[0].isCapital = true;
  }
}

/**
 * Poddanie się: osady i budowle cywilizacji rozpadają się w mgle (zostaje wolny teren do zajęcia),
 * a gracz przegrywa jak przy utracie ostatniej osady. Partia toczy się dalej, dopóki zostały co najmniej dwie strony.
 */
export function surrender(s: GameState, f: FactionId): void {
  const fac = s.factions[f];
  if (!fac?.alive || f === BEAST_FACTION) return;
  log(s, `${says(s, f, 'składa', 'składają')} broń. Mieszkańcy porzucają osady i odchodzą w mgłę.`, 'war', undefined, undefined, true);
  chronicleEvent(s, `${says(s, f, 'poddaje', 'poddają')} się.`, f);
  for (const st of s.settlements) if (st.faction === f) emit({ kind: 'death', x: st.x + 0.5, y: st.y + 0.5, faction: f });
  s.settlements = s.settlements.filter((st) => st.faction !== f);
  s.buildings = s.buildings.filter((b) => b.faction !== f);
  rebuildIndex(s);
  const d = derived(s);
  d.territoryDirty = true;
  d.anchorDirty = true;
  eliminate(s, f);
  if (s.multiplayer?.players[f]) s.multiplayer.players[f].outcome = { win: false, reason: 'Poddałeś się.' };
}

function eliminate(s: GameState, f: FactionId): void {
  const fac = s.factions[f];
  fac.alive = false;
  for (const site of s.sites) if (garrisonOf(site) === f) strongholdBreached(s, site, -1);
  s.buildings = s.buildings.filter(b => b.faction !== f);
  rebuildIndex(s);
  for (const u of s.units) if (u.faction === f) killUnit(s, u, null);
  for (let i = 0; i < s.map.creep.length; i++) if (s.map.creep[i] === f) s.map.creep[i] = -1;
  derived(s).territoryDirty = true;
  if (!s.multiplayer && f === 0) {
    chronicleEvent(s, `${says(s, f, 'przestaje', 'przestają')} istnieć.`, f);
    if(!s.showcase)s.outcome = { win: false, reason: 'Ostatnia osada upadła.' };
    return;
  }
  if (s.multiplayer?.players[f]) s.multiplayer.players[f].outcome = { win: false, reason: 'Twoja ostatnia osada upadła.' };
  log(s, `${says(s, f, 'przestaje', 'przestają')} istnieć.`, 'war', undefined, undefined, true);
  chronicleEvent(s, `${says(s, f, 'przestaje', 'przestają')} istnieć.`, f);
  const remaining = s.factions.filter(x => x.id !== BEAST_FACTION && x.alive);
  const lastHuman = remaining.filter(x => isHuman(s, x.id));
  if (s.flags.worldFactions && lastHuman.length === 1 && remaining.every(x => x.id === lastHuman[0].id || (x.ai && peacefulNeighbor(s,lastHuman[0].id,x.id)))) {
    finishMatch(s, lastHuman[0].id, 'Pokonano wrogie cywilizacje. Przyjazne siedziby pozostają częścią świata.');
    return;
  }
  if (remaining.length === 1) finishMatch(s, remaining[0].id, `${says(s, remaining[0].id, 'pokonuje', 'pokonują')} wszystkich rywali.`);
}

function attack(s: GameState, u: Unit, t: Target, dt: number): void {
  const def = UNITS[u.type];
  u.cooldown -= dt;
  if (u.cooldown > 0) return;
  u.cooldown = def.cooldown;
  if (def.dmg <= 0) return;
  if (def.burst) {
    burst(s, u, t);
    return;
  }
  const [tx, ty] = targetPos(t);
  let amount = def.dmg * attackMult(s, u) * (0.85 + rand(s) * 0.3);
  if (isUnit(t)) amount *= counterMult(u, t);
  // katapulta (sim/siege): kamień leci łukiem i rani dopiero po lądowaniu, w promieniu uderzenia
  if (def.lob) {
    catapultShot(s, u, tx, ty, amount);
    return;
  }
  if (def.range > 1.5) emit({ kind: 'shot', fromX: u.x, fromY: u.y, toX: tx, toY: ty, faction: u.faction, id: u.id });
  else {
    const dd = Math.hypot(tx - u.x, ty - u.y) || 1;
    emit({ kind: 'swing', id: u.id, dx: (tx - u.x) / dd, dy: (ty - u.y) / dd });
  }
  damage(s, u, u.faction, t, amount);
  // rezonans: trafiona budowla przenosi część obrażeń na sąsiednie wrogie budowle
  if (def.splash && !isUnit(t) && !isSite(t)) {
    const [cx, cy] = targetPos(t);
    for (const b of s.buildings.slice()) {
      if (b === t || b.type === 'hearth' || !hostile(s, u.faction, b.faction)) continue;
      if (dist(cx, cy, b.x + 0.5, b.y + 0.5) <= def.splash) damage(s, u, u.faction, b, amount * 0.6);
    }
  }
}

/** Pękacz: wybuch przy budowli rani wszystkie wrogie budowle, garnizon i wojsko w promieniu; sam ginie. */
function burst(s: GameState, u: Unit, t: Target): void {
  const b = UNITS[u.type].burst!;
  const [cx, cy] = targetPos(t);
  const mult = attackMult(s, u);
  emit({ kind: 'burst', x: cx, y: cy, radius: b.radius });
  killUnit(s, u, null);
  for (const o of s.buildings.slice()) {
    if (o.type === 'hearth' || !hostile(s, u.faction, o.faction)) continue;
    if (dist(cx, cy, o.x + 0.5, o.y + 0.5) <= b.radius) damage(s, null, u.faction, o, b.dmg * mult, undefined, true);
  }
  for (const st of s.settlements.slice()) {
    if (!hostile(s, u.faction, st.faction) || dist(cx, cy, st.x + 0.5, st.y + 0.5) > b.radius) continue;
    damage(s, null, u.faction, st, b.garrison * mult, undefined, true);
  }
  const units = s.units;
  const n = query(unitsNear(s), units, cx, cy, b.radius);
  const ids = nearOut();
  const hit: Unit[] = [];
  for (let k = 0; k < n; k++) {
    const o = units[ids[k]];
    if (o.hp > 0 && hostile(s, u.faction, o.faction) && dist(cx, cy, o.x, o.y) <= b.radius) hit.push(o);
  }
  for (const o of hit) damage(s, null, u.faction, o, b.unitDmg * mult);
}

/** stałe mnożniki ataku jednostki: odkrycia, ranga weterana i Pieśń Przypływu (gdy mgła stoi wysoko) */
export function attackMult(s: GameState, u: Unit): number {
  let m = effect(s, u.faction, 'unitDmgMult') * (1 + RANK_DMG * rank(u));
  if (s.tide.level >= TIDESONG_LEVEL && hasDisc(s, u.faction, 'tidesong')) m *= 1.25;
  if (hasResonance(s, u.faction, 'leviathan')) m *= 1.08;
  m *= 1 + heroAura(s, u, 'dmg');
  if ((s.factions[u.faction]?.flags.maskCurse ?? 0) > s.time) m *= 0.85;
  // szkło w mgle mętnieje: Szklani walczą w zalanych polach bez strat, ale słabiej (Pieśń Przypływu to znosi)
  if (fdef(s, u.faction).mods.mistImmune && u.faction !== BEAST_FACTION && !hasDisc(s, u.faction, 'tidesong') && flooded(s, Math.floor(u.x), Math.floor(u.y))) m *= 0.75;
  return m;
}

/** poziom mgły, od którego działa Pieśń Przypływu */
export const TIDESONG_LEVEL = 0.34;

/** przewagi typów jednostek: premie przeciw kategoriom i pancerz przeciw pociskom */
export function counterMult(a: Unit, t: Unit): number {
  const ad = UNITS[a.type];
  const td = UNITS[t.type];
  let m = 1;
  if (ad.bonus) for (const tag of td.tags) m *= ad.bonus[tag] ?? 1;
  if (ad.range > 1.5 && td.rangedArmor && !ad.pierce) m *= td.rangedArmor;
  return m;
}

export function movementSpeed(s: GameState, u: Unit): number {
  const ter = s.map.terrain[idx(s, Math.floor(u.x), Math.floor(u.y))];
  let sp = UNITS[u.type].speed * Math.max(0.5, TERRAIN[ter].speed);
  if (!mistImmune(s, u) && flooded(s, Math.floor(u.x), Math.floor(u.y))) sp *= 0.7;
  // korzenie drzewców: zakorzeniony stoi, wrogowie w jego kręgu idą wolniej (sim/wildlife/allies)
  return sp * rootPace(s, u);
}

export function moveAlong(s: GameState, u: Unit, dt: number): boolean {
  if (u.pathIdx >= u.path.length) return false;
  if (derived(s).wallCount && wallAhead(s, u)) return true;
  return stepPath(u,u.path,s.map.w,movementSpeed(s,u),dt);
}

/**
 * Mur na następnym polu trasy. Wrogi: jednostka zatrzymuje się i go kruszy (bez broni czeka).
 * Własny lub sojuszniczy, który wyrósł na trasie: nowa droga, najwyżej raz na sekundę.
 */
function wallAhead(s: GameState, u: Unit): boolean {
  const w = s.map.w;
  const next = u.path[u.pathIdx];
  const cx = Math.floor(u.x);
  const cy = Math.floor(u.y);
  if (next === cy * w + cx) return false;
  let b = wallBlock(s, next, u.faction);
  const nx = next % w;
  const ny = (next - nx) / w;
  // krok po skosie między dwoma polami, z których jedno zamknął nowy mur: nie przeciskamy się rogiem
  if (!b && nx !== cx && ny !== cy && Math.abs(nx - cx) <= 1 && Math.abs(ny - cy) <= 1 && (wallBlock(s, cy * w + nx, u.faction) || wallBlock(s, ny * w + cx, u.faction))) b = 1;
  if (!b) return false;
  if (b === 2 && breachCost(u.type) > 0) {
    const wall = derived(s).tileBuilding.get(next);
    if (wall) u.breach = wall.id;
    return true;
  }
  // Ściana mogła powstać po wyznaczeniu drogi. Cywil ani Dźwigacz jej nie skruszy:
  // szuka objazdu tak samo jak przy własnym murze, zamiast wiecznie czekać na wyłom.
  u.breach = undefined;
  if (s.time >= u.retargetAt) {
    u.retargetAt = s.time + 1;
    const end = u.path[u.path.length - 1];
    setPath(s, u, end % w, Math.floor(end / w));
  }
  return true;
}

/**
 * Czy jednostka może przejść ze swojego miejsca do punktu (x, y): pole docelowe przejezdne i otwarte,
 * a przy przejściu po skosie na sąsiednie pole także oba pola boczne (jak w wyszukiwaniu dróg),
 * żeby nikt nie przecisnął się między dwoma odcinkami muru albo skałami stykającymi się rogami.
 */
function canEnter(s: GameState, u: Unit, x: number, y: number): boolean {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const cx = Math.floor(u.x);
  const cy = Math.floor(u.y);
  if (fx === cx && fy === cy) return true;
  if (!tileOpen(s, u, fx, fy)) return false;
  if (fx !== cx && fy !== cy) return tileOpen(s, u, fx, cy) && tileOpen(s, u, cx, fy);
  return true;
}

function tileOpen(s: GameState, u: Unit, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= s.map.w || y >= s.map.h) return false;
  const i = y * s.map.w + x;
  if (!TERRAIN[s.map.terrain[i]].passable) return false;
  return !derived(s).wallCount || wallBlock(s, i, u.faction) === 0;
}

function chase(s: GameState, u: Unit, t: Target, dt: number): void {
  const [tx, ty] = targetPos(t);
  const d = dist(u.x, u.y, tx, ty);
  if (d <= reach(s, u, t)) {
    // kruszenie muru na trasie nie kasuje drogi: po wyłomie jednostka idzie dalej
    if (t.id !== u.breach) u.path = [];
    attack(s, u, t, dt);
    return;
  }
  if (t.id === u.breach) {
    // mur tuż obok: podejście wprost, bez nowej trasy (trasa za murem zostaje)
    const step = UNITS[u.type].speed * dt;
    const nx = u.x + ((tx - u.x) / d) * Math.min(step, d - reach(s, u, t) + 0.05);
    const ny = u.y + ((ty - u.y) / d) * Math.min(step, d - reach(s, u, t) + 0.05);
    if (canEnter(s, u, nx, ny)) {
      u.x = nx;
      u.y = ny;
    }
    return;
  }
  const end = u.path.length ? u.path[u.path.length - 1] : -1;
  const ex = (end % s.map.w) + 0.5;
  const ey = Math.floor(end / s.map.w) + 0.5;
  if (end < 0 || u.pathIdx >= u.path.length || dist(ex, ey, tx, ty) > 1.6) {
    if (s.time >= u.retargetAt) {
      u.retargetAt = s.time + 0.6;
      // cel za zamkniętym murem albo za głębią: zamiast bez końca szukać drogi, jednostka odpuszcza
      if (!reachable(s, u, Math.floor(tx), Math.floor(ty))) {
        giveUp(s, u, t);
        return;
      }
      setPath(s, u, tx, ty);
    }
  }
  if (!moveAlong(s, u, dt)) {
    // ostatni odcinek prosto do celu
    const step = UNITS[u.type].speed * dt;
    const nx = u.x + ((tx - u.x) / d) * Math.min(step, d);
    const ny = u.y + ((ty - u.y) / d) * Math.min(step, d);
    if (canEnter(s, u, nx, ny)) {
      u.x = nx;
      u.y = ny;
    } else if (wallBlock(s, idx(s, Math.floor(nx), Math.floor(ny)), u.faction) === 2) {
      const wall = derived(s).tileBuilding.get(idx(s, Math.floor(nx), Math.floor(ny)));
      if (wall) u.breach = wall.id;
    }
  }
}

/** cel nieosiągalny: koniec pościgu (rozkaz ataku wygasa z krótką informacją dla gracza) */
function giveUp(s: GameState, u: Unit, t: Target): void {
  if (u.autoTarget === t.id) u.autoTarget = null;
  if (u.order?.kind === 'attack' && u.order.targetId === t.id) {
    u.order = null;
    if (isHuman(s, u.faction) && (s.factions[u.faction].flags.unreachableAt ?? -99) < s.time - 10) {
      s.factions[u.faction].flags.unreachableAt = s.time;
      log(s, 'Nie ma drogi do celu: zamyka ją mur albo teren.', 'info', u.x, u.y, false, [u.faction]);
    }
  }
  u.path = [];
  u.pathIdx = 0;
  u.guardX = u.x;
  u.guardY = u.y;
  u.retargetAt = s.time + 1.5;
}

export function updateUnits(s: GameState, dt: number): void {
  const d = derived(s);
  liveUnits = unitGrid(s.units, s.map.w, s.map.h, moveMargin(dt), liveUnits ?? undefined);
  for (const u of s.units) {
    if (u.hp <= 0) continue;
    const def = UNITS[u.type];
    const tx = Math.floor(u.x);
    const ty = Math.floor(u.y);
    const fl = flooded(s, tx, ty);

    // mgła
    if (fl) {
      if (def.mistHeal) u.hp = Math.min(def.hp, u.hp + 3 * dt);
      else if (!mistImmune(s, u) && !sheltered(s, u) && !beaconShelter(s, u)) {
        u.hp -= 2.5 * flavor(s).mistDamage * dt;
        if (u.hp <= 0) {
          killUnit(s, u, null);
          if (isHuman(s, u.faction)) log(s, `${def.name} zaginął w mgle.`, 'bad', tx, ty, false, [u.faction]);
          continue;
        }
      }
    }
    if (u.faction === BEAST_FACTION && !u.bound && u.type !== LEVIATHAN) {
      u.dryTime = fl || eclipseActive(s) ? 0 : u.dryTime + dt * (s.tide.level < 0.31 ? 3 : 1);
      if (u.dryTime > 12) {
        u.hp = 0;
        emit({ kind: 'death', x: u.x, y: u.y, faction: u.faction });
        continue;
      }
    }

    // dzikie stworzenia (sim/wildlife) prowadzą się same; walczą zwykłą logiką tylko z rozkazem ataku
    if (u.wild && wildControl(s, u, dt)) continue;

    // cel
    let target: Target | undefined;
    if (routePending(u)) { moveAlong(s, u, dt); continue; }
    const o = u.order;
    if (o?.kind === 'attack') {
      target = d.byId.get(o.targetId) as Target | undefined;
      if (!targetAlive(s, target) || ((!isSite(target) || isStronghold(target)) && !hostile(s, u.faction, targetFaction(target)))) {
        u.order = null;
        target = undefined;
      }
    }
    if (!target && u.autoTarget !== null) {
      const t = d.byId.get(u.autoTarget) as Target | undefined;
      const leash = u.stance === 'defensive' ? 5 : 11;
      if (targetAlive(s, t) && hostile(s, u.faction, targetFaction(t)) && (o?.kind === 'amove' || dist(u.x, u.y, u.guardX, u.guardY) < leash)) target = t;
      else u.autoTarget = null;
    }
    // taran i pękacz nie walczą z wojskiem
    if (target && def.structuresOnly && isUnit(target)) {
      if (o?.kind === 'attack') u.order = null;
      u.autoTarget = null;
      target = undefined;
    }
    const idle = !o || o.kind === 'amove';
    if (!target && idle && def.dmg > 0 && s.time >= u.retargetAt) {
      u.retargetAt = s.time + 0.4 + rand(s) * 0.3;
      // katapulta (sim/siege) szuka celów na cały swój zasięg, nie tylko tak daleko, jak widzi
      const r = u.stance === 'defensive' ? Math.max(def.range, 1) + 2.5 : Math.max(def.vision + 1, def.lob ? def.range + highGround(s, u) : 0);
      const t = acquire(s, u, r, u.stance === 'aggressive' || o?.kind === 'amove');
      if (t) {
        u.autoTarget = t.id;
        target = t;
      }
    }

    // garnizon rozbity, ale przy ognisku stoją obrońcy: najpierw trzeba ich pokonać
    if (target && isSettlement(target) && target.garrison <= 0.5 && def.dmg > 0 && !def.structuresOnly && hostile(s, u.faction, target.faction)) {
      const guard = occupyBlocker(s, target);
      if (guard) target = guard;
    }

    // wyłom: mur zagradzający trasę ma pierwszeństwo, chyba że właściwy cel jest już w zasięgu
    if (u.breach !== undefined) {
      const wall = d.byId.get(u.breach) as Building | undefined;
      if (!wall || !targetAlive(s, wall) || !hostile(s, u.faction, wall.faction) || dist(u.x, u.y, wall.x + 0.5, wall.y + 0.5) > 2.6) u.breach = undefined;
      else if (def.dmg > 0) {
        const [gx, gy] = target ? targetPos(target) : [0, 0];
        if (!target || dist(u.x, u.y, gx, gy) > reach(s, u, target)) target = wall;
      }
    }

    // uzdrowiciele
    if (def.healer && s.time >= u.retargetAt - 0.3) {
      let best: Unit | null = null;
      let worst = 1;
      let bi = -1;
      const all = s.units;
      const n = query(unitsNear(s), all, u.x, u.y, def.range);
      const ids = nearOut();
      for (let k = 0; k < n; k++) {
        const i = ids[k];
        const o = all[i];
        if (o === u || o.faction !== u.faction || o.hp <= 0) continue;
        const f = o.hp / UNITS[o.type].hp;
        if ((f < worst || (f === worst && bi >= 0 && i < bi)) && dist(u.x, u.y, o.x, o.y) <= def.range) {
          worst = f;
          best = o;
          bi = i;
        }
      }
      if (best) {
        best.hp = Math.min(UNITS[best.type].hp, best.hp + def.healer * dt);
        if (Math.random() < dt * 2) emit({ kind: 'heal', x: best.x, y: best.y, id: u.id });
      }
    }

    if (o?.kind === 'escort') {
      const leader = s.units.find(t => t.id === o.targetId && t.hp > 0 && escortable(t));
      const vis = d.visions[u.faction];
      if (!leader || (leader.type === 'dwarf_caravan' && hostile(s, u.faction, leader.faction)) || !vis?.[Math.floor(leader.y) * s.map.w + Math.floor(leader.x)]) {
        orderUnit(s, u, null);
        u.guardX = u.x; u.guardY = u.y;
        continue;
      }
      u.guardX = u.x; u.guardY = u.y;
      const threat = def.dmg > 0 ? acquire(s, u, Math.max(def.range, 1) + 2, false) : null;
      if (threat && dist(u.x, u.y, leader.x, leader.y) < 5) chase(s, u, threat, dt);
      else if (dist(u.x, u.y, leader.x, leader.y) > 2.2) {
        if (s.time >= u.retargetAt) {
          u.retargetAt = s.time + 1;
          setPath(s, u, leader.x, leader.y);
        }
        moveAlong(s, u, dt);
      } else { u.path = []; u.pathIdx = 0; }
      continue;
    }

    if (target) {
      chase(s, u, target, dt);
    } else if (o) {
      // Soczewnica w marszu z atakiem staje, gdy ma wrogą wieżę w zasięgu oślepienia
      const hold = !!def.dazzle && o.kind === 'amove' && !!nearestDefense(s, u, def.dazzle.radius - 1);
      const moving = hold || moveAlong(s, u, dt);
      // marsz z atakiem: po walce trasa prowadzi do pokonanego celu, więc wracamy na drogę do celu marszu
      // (pusta trasa po wyznaczeniu oznacza cel nieosiągalny, wtedy rozkaz się kończy)
      if (!moving && o.kind === 'amove' && dist(u.x, u.y, o.x + 0.5, o.y + 0.5) > 2.5) {
        if (!setPath(s, u, o.x, o.y)) u.order = null;
        continue;
      }
      if (!moving) {
        if (o.kind === 'found') {
          const err = foundError(s, u.faction, o.x, o.y);
          if (!err && Math.floor(u.x) === o.x && Math.floor(u.y) === o.y) {
            const st = createSettlement(s, u.faction, o.x, o.y, false);
            chronicleEvent(s, `${says(s, u.faction, 'zakłada', 'zakładają')} osadę ${st.name}.`, u.faction);
            u.hp = 0;
            log(s, `${says(s, u.faction, 'zakłada', 'zakładają')} osadę ${st.name}.`, isHuman(s,u.faction) ? 'good' : 'war', o.x, o.y, isHuman(s,u.faction), [u.faction]);
            continue;
          }
          if (isHuman(s, u.faction)) log(s, `Nie można tu osiąść: ${err ?? 'nie dotarli na miejsce'}`, 'bad', o.x, o.y, true, [u.faction]);
          u.order = null;
        } else if (o.kind === 'visit') {
          const site = s.sites.find((x) => x.id === o.siteId);
          u.order = null;
          if (site && dist(u.x, u.y, site.x + 0.5, site.y + 0.5) < 1.8) visitSite(s, u, site);
        } else {
          u.order = null;
        }
        u.guardX = u.x;
        u.guardY = u.y;
      }
    } else if (dist(u.x, u.y, u.guardX, u.guardY) > 1.2 && u.faction !== BEAST_FACTION) {
      // powrót na posterunek po pościgu; posterunek, do którego nie ma już drogi, przenosi się tu
      if (u.pathIdx >= u.path.length && s.time >= u.retargetAt) {
        u.retargetAt = s.time + 1;
        if (!setPath(s, u, u.guardX, u.guardY)) {
          u.guardX = u.x;
          u.guardY = u.y;
        }
      }
      moveAlong(s, u, dt);
    } else if (u.faction === BEAST_FACTION) {
      wander(s, u, dt);
    } else {
      // leczenie na własnej ziemi
      if (s.map.owner[idx(s, tx, ty)] === u.faction) u.hp = Math.min(def.hp, u.hp + fdef(s, u.faction).mods.territoryHeal * dt);
    }
  }

  // rozpychanie jednostek
  const units = s.units;
  for (let i = 0; i < units.length; i++) {
    const a = units[i];
    if (a.hp <= 0) continue;
    for (let j = i + 1; j < units.length; j++) {
      const b = units[j];
      if (b.hp <= 0) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) continue;
      const dd = Math.hypot(dx, dy) || 0.01;
      if (dd < 0.42) {
        const push = ((0.42 - dd) / 2) * 0.5;
        const nx = (dx / dd) * push;
        const ny = (dy / dd) * push;
        tryShift(s, a, -nx, -ny);
        tryShift(s, b, nx, ny);
      }
    }
  }

  // sprzątanie
  if (units.some((u) => u.hp <= 0)) {
    s.units = units.filter((u) => u.hp > 0);
    rebuildIndex(s);
  }
}

function tryShift(s: GameState, u: Unit, dx: number, dy: number): void {
  const nx = u.x + dx;
  const ny = u.y + dy;
  if (canEnter(s, u, nx, ny)) {
    u.x = nx;
    u.y = ny;
  }
}

/** Ukończony mur, brama albo wieża wypycha jednostki, które stoją na jego polu, na najbliższe wolne pole. */
export function clearWallTile(s: GameState, b: Building): void {
  for (const u of s.units) {
    if (u.hp <= 0 || Math.floor(u.x) !== b.x || Math.floor(u.y) !== b.y) continue;
    const spot = freeTileNear(s, b.x, b.y, 3);
    if (!spot) continue;
    u.x = spot[0] + 0.5;
    u.y = spot[1] + 0.5;
    if (u.order) orderUnit(s, u, u.order);
    else {
      u.path = [];
      u.pathIdx = 0;
    }
  }
}

/** Mgławce krążą po mgle i polują na wszystko w pobliżu. */
function wander(s: GameState, u: Unit, dt: number): void {
  if (u.pathIdx < u.path.length) {
    moveAlong(s, u, dt);
    return;
  }
  if (u.type === SHELLBACK || u.type === CARAVAN) return;
  // własny rytm włóczęgi (średnio co 3 s): retargetAt przesuwa co chwilę szukanie celów,
  // więc stwór czekający na niego nigdy by nie ruszył i stał na brzegu, aż się rozpłynie
  if (rand(s) > dt / 3) return;
  if (u.bound) {
    const r = 2;
    setPath(s, u, u.guardX + (rand(s) - 0.5) * r * 2, u.guardY + (rand(s) - 0.5) * r * 2);
    return;
  }
  // stwór krąży po zalanym lądzie (głębia jest nieprzechodnia, więc tam by tylko stał na brzegu)
  for (let t = 0; t < 8; t++) {
    const x = Math.floor(u.x + (rand(s) - 0.5) * 10);
    const y = Math.floor(u.y + (rand(s) - 0.5) * 10);
    if (flooded(s, x, y) && passable(s, x, y)) {
      setPath(s, u, x, y);
      return;
    }
  }
}

/** Latarnia: jednostki w jej świetle nie cierpią w mgle. */
function sheltered(s: GameState, u: Unit): boolean {
  const list = s.buildings;
  const n = query(buildingsNear(s), list, u.x, u.y, MAX_SHELTER);
  const ids = nearOut();
  for (let k = 0; k < n; k++) {
    const b = list[ids[k]];
    const r = factionBuilding(s, b.faction, b.type, b.origin).shelter;
    if (r && b.faction === u.faction && b.progress >= 1 && dist(u.x, u.y, b.x + 0.5, b.y + 0.5) <= r + 0.5) return true;
  }
  return false;
}

/** Kapliczki leczą jednostki w promieniu. */
export function updateAuras(s: GameState, dt: number): void {
  let grid: Grid<Unit> | null = null;
  for (const hu of heroes(s)) {
    const heal = UNITS[hu.type].hero!.heal;
    if (!heal) continue;
    const r = UNITS[hu.type].hero!.aura;
    for (const u of s.units) {
      if (u.faction !== hu.faction || u.hp <= 0 || dist(u.x, u.y, hu.x, hu.y) > r) continue;
      u.hp = Math.min(UNITS[u.type].hp, u.hp + heal * dt);
    }
  }
  for (const b of s.buildings) {
    const h = factionBuilding(s, b.faction, b.type, b.origin).heal;
    if (!h || b.progress < 1) continue;
    grid ??= unitGrid(s.units, s.map.w, s.map.h, 0);
    const units = s.units;
    const n = query(grid, units, b.x + 0.5, b.y + 0.5, h.radius + 0.5);
    const ids = nearOut();
    for (let k = 0; k < n; k++) {
      const u = units[ids[k]];
      if (u.faction !== b.faction || u.hp <= 0) continue;
      const max = UNITS[u.type].hp;
      if (u.hp < max && dist(u.x, u.y, b.x + 0.5, b.y + 0.5) <= h.radius + 0.5) u.hp = Math.min(max, u.hp + h.hp * dt);
    }
  }
}

/** Wieże i garnizony strzelają do wrogów. */
export function updateDefenses(s: GameState, dt: number): void {
  // po ruchu jednostek położenia są już ostateczne w tym kroku
  liveUnits = unitGrid(s.units, s.map.w, s.map.h, 0, liveUnits ?? undefined);
  for (const b of s.buildings) {
    const atk = factionBuilding(s, b.faction, b.type, b.origin).attack;
    if (!atk || b.progress < 1) continue;
    b.cooldown -= dt;
    if (b.cooldown > 0) continue;
    const st = towerStats(s, b);
    // wieża miotająca (sim/siege): kamień łukiem w największe skupisko wroga, z bliska nie trafia
    if (towerThrows(s, b)) {
      const target = throwTarget(s, b, st.range, st.minRange);
      if (!target) continue;
      b.cooldown = st.cooldown;
      towerShot(s, b, target, towerDamageMult(s, b));
      continue;
    }
    const t = nearestHostileUnit(s, b.faction, b.x + 0.5, b.y + 0.5, st.range);
    if (!t) continue;
    b.cooldown = st.cooldown;
    emit({ kind: 'shot', fromX: b.x + 0.5, fromY: b.y + 0.2, toX: t.x, toY: t.y, faction: b.faction });
    damage(s, null, b.faction, t, atk.dmg * towerDamageMult(s, b), b);
  }
  // załogi obsadzonych Strażnic strzelają jak wieże (na wzgórzu o pole dalej)
  for (const site of s.sites) {
    if (!manned(site)) continue;
    const f = garrisonOf(site);
    const cd = (site.data.cd ?? 0) - dt;
    site.data.cd = cd;
    if (cd > 0) continue;
    const range = WATCHTOWER_ATTACK.range + (s.map.terrain[idx(s, site.x, site.y)] === T.HILLS ? 1 : 0);
    const t = nearestHostileUnit(s, f, site.x + 0.5, site.y + 0.5, range);
    if (!t) continue;
    site.data.cd = WATCHTOWER_ATTACK.cooldown;
    emit({ kind: 'shot', fromX: site.x + 0.5, fromY: site.y - 1.6, toX: t.x, toY: t.y, faction: f });
    damage(s, null, f, t, WATCHTOWER_ATTACK.dmg * effect(s, f, 'towerDmgMult'), site);
  }
  for (const st of s.settlements) {
    const key = `gc${st.id}`;
    const cd = (s.flags[key] ?? 0) - dt;
    s.flags[key] = cd;
    if (cd > 0 || st.garrison < 10) continue;
    const t = nearestHostileUnit(s, st.faction, st.x + 0.5, st.y + 0.5, 3.5);
    if (!t) continue;
    s.flags[key] = 1.3;
    emit({ kind: 'shot', fromX: st.x + 0.5, fromY: st.y + 0.3, toX: t.x, toY: t.y, faction: st.faction });
    damage(s, null, st.faction, t, (3 + Math.min(st.pop, 40) * 0.15) * (1 + (effect(s, st.faction, 'towerDmgMult') - 1) + (specMult(st, 'towerDmg') - 1)), st);
  }
}

const MAX_DAZZLE = Math.max(0, ...Object.values(UNITS).map((u) => u.dazzle?.radius ?? 0));

/** Teren i przeciwnik zmieniają wieżę: wzgórza, zalanie mgłą, oślepienie przez Soczewnicę. */
export interface TowerStats {
  range: number;
  /** wieża miotająca nie trafia celów bliżej niż tyle pól (zwykła: 0) */
  minRange: number;
  /** obrażenia jednego strzału przed premiami wieży */
  dmg: number;
  cooldown: number;
  hill: boolean;
  flooded: boolean;
  dazzled: boolean;
}

export function towerStats(s: GameState, b: Building): TowerStats {
  // wieża miotająca (content/siege) ma własny, dalszy i wolniejszy ostrzał
  const throws = towerThrows(s, b);
  const atk = throws ? THROWER : factionBuilding(s, b.faction, b.type, b.origin).attack!;
  let range = atk.range;
  let cooldown = atk.cooldown;
  const hill = s.map.terrain[idx(s, b.x, b.y)] === T.HILLS;
  if (hill) range += 1;
  // mgła zalewa podstawę wieży: obsługa strzela bliżej i wolniej (Kotwica chroni, kryształ mgle nie ulega)
  const fl = flooded(s, b.x, b.y) && !fdef(s, b.faction).mods.mistImmune && !heartHolder(s, b.faction);
  if (fl) {
    range -= 1.5;
    cooldown *= 1.5;
  }
  const lens = MAX_DAZZLE > 0 ? dazzler(s, b) : null;
  if (lens) {
    range -= lens.range;
    cooldown *= lens.cooldown;
  }
  return { range: Math.max(1.5, range), minRange: throws ? THROWER.minRange : 0, dmg: atk.dmg, cooldown, hill, flooded: fl, dazzled: !!lens };
}

/** najsilniejsze oślepienie wrogiej Soczewnicy, która ma wieżę w zasięgu (nie kumuluje się) */
function dazzler(s: GameState, b: Building): { range: number; cooldown: number } | null {
  const units = s.units;
  const n = query(unitsNear(s), units, b.x + 0.5, b.y + 0.5, MAX_DAZZLE);
  const ids = nearOut();
  let best: { range: number; cooldown: number } | null = null;
  for (let k = 0; k < n; k++) {
    const u = units[ids[k]];
    const z = UNITS[u.type].dazzle;
    if (!z || u.hp <= 0 || !hostile(s, u.faction, b.faction)) continue;
    if (dist(u.x, u.y, b.x + 0.5, b.y + 0.5) > z.radius) continue;
    if (!best || z.range > best.range) best = z;
  }
  return best;
}

/**
 * Mnożnik obrażeń wieży. Premie z odkrycia, Zbrojowni i Twierdzy się sumują,
 * zamiast mnożyć: pełna obrona jest mocna, ale nie trzykrotnie silniejsza.
 */
export function towerDamageMult(s: GameState, b: Building): number {
  const armory = hubFor(s, b.type, b.x, b.y, b.faction);
  const hub = armory ? (BUILDINGS[armory.type].hub!.towerDmg ?? 1) - 1 : 0;
  const disc = effect(s, b.faction, 'towerDmgMult') - 1;
  const spec = specMult(s.settlements.find((x) => x.id === b.settlementId), 'towerDmg') - 1;
  return 1 + hub + disc + spec;
}

function nearestHostileUnit(s: GameState, f: FactionId, x: number, y: number, r: number): Unit | null {
  let best: Unit | null = null;
  let bd = r;
  let bi = -1;
  const units = s.units;
  const n = query(unitsNear(s), units, x, y, r);
  const ids = nearOut();
  for (let k = 0; k < n; k++) {
    const i = ids[k];
    const u = units[i];
    if (u.hp <= 0 || !hostile(s, f, u.faction) || passiveTarget(u)) continue;
    if (surelyFarther(x - u.x, y - u.y, bd)) continue;
    const d = dist(x, y, u.x, u.y);
    if (hiddenInForest(s, u, d, f)) continue;
    if (d < bd || (d === bd && bi >= 0 && i < bi)) {
      bd = d;
      best = u;
      bi = i;
    }
  }
  return best;
}
