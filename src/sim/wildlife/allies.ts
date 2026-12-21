// Istoty do pozyskania (drugi etap życia między osadami): Troll Głazownik z Głazowiska i Drzewiec
// z Śpiącego Gaju. Tu jest ich cykl: najem i służba trolla, przebudzenie drzewca, odejście, śmierć
// i powrót do siedliska. Zachowanie w każdym kroku (sim/wildlife/behavior) i wpływ na ruch oraz rany
// (sim/units) czytają tylko stan stworzenia i pomocnicze pytania z tego modułu.
import { BEAST_FACTION } from '../../content/factions';
import { TREANT as TREANT_RULES, TROLL as TROLL_RULES } from '../../content/wildlife';
import { UNITS } from '../../content/units';
import { spawnUnit } from '../build';
import { chronicleEvent } from '../chronicle';
import { worldRole } from '../factions/roles';
import { factionRelation } from '../factions/relations';
import { isHuman } from '../player';
import { commandCap, commandUsed } from '../specs';
import type { FactionId, GameState, Site, Unit } from '../types';
import { setPath, unitsWithin } from '../units';
import { derived, dist, hostile, log, rebuildIndex, says } from '../world';
import { homeOf } from './behavior';
import { ringSpot, settle, tell, warn } from './common';
import { CRAG, GROVE, LAIR_EMPTY, LAIR_OCCUPIED, LAIR_SERVING, TREANT, TROLL, wildlifeOn, type WildState } from './state';

/** Ta sama istota pod inną władzą: nowa jednostka w tym samym miejscu i z tymi samymi ranami. */
function swap(s: GameState, u: Unit, faction: FactionId, wild?: WildState): Unit {
  const n = spawnUnit(s, u.type, faction, u.x, u.y);
  n.hp = Math.max(1, Math.min(UNITS[u.type].hp, u.hp));
  if (wild) n.wild = wild;
  u.hp = 0;
  s.units = s.units.filter((o) => o !== u);
  rebuildIndex(s);
  return n;
}

function unitById(s: GameState, id: number | undefined): Unit | null {
  if (id === undefined) return null;
  const u = derived(s).byId.get(id) as Unit | undefined;
  return u && 'type' in u && u.hp > 0 ? u : null;
}

/** wolne miejsce w dowodzeniu na istotę tego typu */
function commandFree(s: GameState, f: FactionId, type: string): boolean {
  return commandUsed(s, f) + UNITS[type].pop <= commandCap(s, f);
}

// ---------------------------------------------------------------- Troll Głazownik

/** dziki troll odpoczywający przy Głazowisku (do najęcia) */
function trollAtHome(s: GameState, site: Site): Unit | null {
  for (const u of unitsWithin(s, site.x + 0.5, site.y + 0.5, 3)) {
    if (u.type === TROLL && u.faction === BEAST_FACTION && u.wild?.home === site.id && u.wild.mode === 'rest') return u;
  }
  return null;
}

/** Dlaczego gracz nie może teraz nająć trolla; null, gdy może. */
export function trollHireBlock(s: GameState, f: FactionId, site: Site): string | null {
  const fl = s.factions[f].flags;
  if (site.data.ls === LAIR_EMPTY) return 'Głazowisko jest puste. Nowy troll przyjdzie tu dopiero za jakiś czas.';
  if (site.data.ls === LAIR_SERVING) return 'Troll z tego Głazowiska służy teraz komuś innemu.';
  if (fl.trollId !== undefined) return 'Masz już na służbie trolla. Drugiego nie utrzymasz.';
  if ((site.data[`g${f}`] ?? 0) > s.time) return 'Troll pamięta, kto go zranił. Nie przyjmie od ciebie zapłaty.';
  const t = trollAtHome(s, site);
  if (!t) return 'Trolla nie ma przy Głazowisku albo jest rozjuszony. Wróci, gdy ochłonie.';
  if ((site.data.rest ?? 0) > s.time) return 'Troll odpoczywa po służbie i nie da się teraz nająć.';
  if (!commandFree(s, f, TROLL)) return `Brak miejsca w dowodzeniu: troll zajmuje ${UNITS[TROLL].pop}.`;
  return null;
}

/** Najem: dziki troll przechodzi pod władzę gracza na czas służby. Zapłatę pobiera zdarzenie. */
export function hireTroll(s: GameState, f: FactionId, site: Site): Unit | null {
  if (trollHireBlock(s, f, site)) return null;
  const wild = trollAtHome(s, site)!;
  const u = swap(s, wild, f);
  u.stance = 'aggressive';
  u.guardX = u.x;
  u.guardY = u.y;
  const fl = s.factions[f].flags;
  fl.trollId = u.id;
  fl.trollCrag = site.id;
  fl.trollUntil = s.time + TROLL_RULES.service;
  delete fl.trollWarned;
  site.data.ls = LAIR_SERVING;
  site.data.n = 0;
  return u;
}

/** Koniec służby: troll wraca na Głazowisko jako dziki i przez chwilę odpoczywa. */
function trollLeaves(s: GameState, f: FactionId, u: Unit, site: Site | null, why: string): void {
  clearTroll(s, f);
  const home = site?.id ?? -1;
  const n = swap(s, u, BEAST_FACTION, { home, mode: 'home', until: s.time + 90 });
  n.bound = true;
  n.stance = 'defensive';
  if (site) {
    n.guardX = site.x + 0.5;
    n.guardY = site.y + 0.5;
    setPath(s, n, site.x, site.y);
    site.data.ls = LAIR_OCCUPIED;
    site.data.rest = s.time + TROLL_RULES.rest;
  }
  if (isHuman(s, f) && s.factions[f].alive) log(s, why, 'info', n.x, n.y, true, [f]);
}

function clearTroll(s: GameState, f: FactionId): void {
  const fl = s.factions[f].flags;
  delete fl.trollId;
  delete fl.trollCrag;
  delete fl.trollUntil;
  delete fl.trollWarned;
}

/** Służba trolla: ostrzeżenie przed końcem, koniec po czasie, przy głodzie albo upadku właściciela. */
function trollService(s: GameState, f: FactionId): void {
  const fac = s.factions[f], fl = fac.flags;
  const site = s.sites.find((x) => x.id === fl.trollCrag) ?? null;
  const u = unitById(s, fl.trollId);
  if (!u || u.faction !== f) {
    clearTroll(s, f);
    if (site) {
      site.data.ls = LAIR_EMPTY;
      site.data.back = s.time + TROLL_RULES.back;
    }
    if (isHuman(s, f) && fac.alive) log(s, 'Twój Troll Głazownik padł. Głazowisko opustoszało; nowy troll przyjdzie tam dopiero po długim czasie.', 'bad', site?.x, site?.y, true, [f]);
    return;
  }
  if (!fac.alive) return trollLeaves(s, f, u, site, '');
  if (fac.res.food <= 0) return trollLeaves(s, f, u, site, 'Skończyła się żywność: głodny Troll Głazownik porzuca służbę i wraca na Głazowisko.');
  const left = (fl.trollUntil ?? 0) - s.time;
  if (left <= 0) return trollLeaves(s, f, u, site, 'Służba Trolla Głazownika dobiegła końca. Troll odchodzi na Głazowisko; po odpoczynku znów da się go nająć.');
  if (left <= TROLL_RULES.warnAt && !fl.trollWarned) {
    fl.trollWarned = 1;
    if (isHuman(s, f)) log(s, `Troll Głazownik zostanie jeszcze ${Math.ceil(left)} s, potem wróci na Głazowisko.`, 'info', u.x, u.y, true, [f]);
  }
}

/** Głazowisko raz na sekundę: pusty krąg zasiedla po czasie nowy troll. */
function crag(s: GameState, site: Site, list: Unit[]): void {
  site.data.ls ??= LAIR_OCCUPIED;
  if (site.data.ls === LAIR_SERVING) {
    if (!s.factions.some((x) => x.flags.trollCrag === site.id)) site.data.ls = list.length ? LAIR_OCCUPIED : LAIR_EMPTY;
    return;
  }
  if (site.data.ls === LAIR_OCCUPIED) {
    if (list.length) {
      crowded(s, site, list);
      return;
    }
    site.data.ls = LAIR_EMPTY;
    site.data.back ??= s.time + TROLL_RULES.back;
    return;
  }
  site.data.back ??= s.time + TROLL_RULES.back;
  if (s.time < site.data.back || list.length) return;
  if (unitsWithin(s, site.x + 0.5, site.y + 0.5, 8).some((o) => o.faction !== BEAST_FACTION)) return;
  const p = ringSpot(s, site.x + 0.5, site.y + 0.5, 6, 8);
  if (!p) return;
  const u = settle(s, site, TROLL, p[0] + 0.5, p[1] + 0.5, 'home');
  u.wild!.until = s.time + 60;
  u.guardX = site.x + 0.5;
  u.guardY = site.y + 0.5;
  setPath(s, u, site.x, site.y);
  site.data.ls = LAIR_OCCUPIED;
  delete site.data.back;
  tell(s, site.x, site.y, 'Na Głazowisko wraca Troll Głazownik.', 'info');
}

/** Troll toleruje posłańców, ale liczne wojsko jednej cywilizacji w kręgu Głazowiska bierze za napaść. */
function crowded(s: GameState, site: Site, list: Unit[]): void {
  const t = list.find((u) => u.type === TROLL && u.wild!.mode === 'rest');
  if (!t) return;
  const count = new Map<FactionId, number>();
  for (const o of unitsWithin(s, site.x + 0.5, site.y + 0.5, TROLL_RULES.ringR)) {
    if (o.faction === BEAST_FACTION || o.hp <= 0 || UNITS[o.type].dmg <= 0 || UNITS[o.type].tags.includes('civil')) continue;
    const n = (count.get(o.faction) ?? 0) + 1;
    count.set(o.faction, n);
    if (n >= TROLL_RULES.crowd) {
      trollAnger(s, t, o.faction, site.x + 0.5, site.y + 0.5, true);
      return;
    }
  }
}

/** troll rozjuszony na cywilizację: bije jej wojsko w kręgu, dopóki nie ochłonie */
export function trollAnger(s: GameState, u: Unit, foe: FactionId, cx: number, cy: number, crowd: boolean): void {
  const w = u.wild!;
  const fresh = w.mode !== 'guard' || w.foe !== foe;
  w.mode = 'guard';
  w.foe = foe;
  w.until = s.time + TROLL_RULES.calm;
  u.guardX = cx;
  u.guardY = cy;
  u.retargetAt = 0;
  if (fresh) warn(s, foe, 'trollWarnAt', 30, crowd
    ? 'Troll Głazownik nie znosi tłumu przy Głazowisku. Twoje wojsko podeszło zbyt licznie i troll rusza do ataku.'
    : 'Troll Głazownik jest rozjuszony i bije twoje wojsko, dopóki nie ochłonie.', 'war', u.x, u.y);
}

// ---------------------------------------------------------------- Drzewiec

/** śpiący drzewiec zakorzeniony przy gaju (do przebudzenia) */
function dormantAt(s: GameState, site: Site): Unit | null {
  for (const u of unitsWithin(s, site.x + 0.5, site.y + 0.5, 3)) {
    if (u.type === TREANT && u.faction === BEAST_FACTION && u.wild?.home === site.id && u.wild.mode === 'rooted') return u;
  }
  return null;
}

/** strażnicy Starego Boru (Elfy), jeśli są w świecie */
function wardens(s: GameState): FactionId[] {
  return s.factions.filter((x) => x.alive && worldRole(s, x.id) === 'warden').map((x) => x.id);
}

/** Aktywna wojna ze strażnikami Starego Boru; historyczny war.* nie unieważnia pokoju. */
function forestFoe(s: GameState, f: FactionId): boolean {
  return wardens(s).some((w) => factionRelation(s, f, w) === 'war');
}

/** Dlaczego gracz nie może teraz przebudzić drzewca; null, gdy może. */
export function treantAwakenBlock(s: GameState, f: FactionId, site: Site): string | null {
  if (site.data.ls === LAIR_EMPTY) return 'Gaj jest pusty. Nowy drzewiec dopiero kiełkuje.';
  if (s.units.some((u) => u.faction === f && u.type === TREANT && u.hp > 0)) return 'Jeden drzewiec już idzie z tobą. Gaj nie odda drugiego.';
  if (forestFoe(s, f)) return 'Elfy Starego Boru są z tobą w wojnie o wyrąb. Gaj nie przebudzi się dla ciebie.';
  if ((site.data[`w${f}`] ?? 0) > s.time) return 'Twoi ludzie zranili śpiącego drzewca. Gaj pamięta i milczy.';
  if (s.buildings.some((b) => b.faction === f && (b.type === 'lumber' || b.type === 'sawmill') && dist(b.x, b.y, site.x, site.y) <= TREANT_RULES.cutR)) return 'Twoi drwale pracują tuż przy gaju. Drzewiec nie przebudzi się przy siekierach.';
  if (!dormantAt(s, site)) return 'Śpiący drzewiec jest rozbudzony gniewem. Poczekaj, aż się uspokoi.';
  if (!commandFree(s, f, TREANT)) return `Brak miejsca w dowodzeniu: drzewiec zajmuje ${UNITS[TREANT].pop}.`;
  return null;
}

/** Przebudzenie: śpiący drzewiec wyrywa korzenie i idzie z graczem. Zapłatę pobiera zdarzenie. */
export function awakenTreant(s: GameState, f: FactionId, site: Site): Unit | null {
  if (treantAwakenBlock(s, f, site)) return null;
  const sleeper = dormantAt(s, site)!;
  const u = swap(s, sleeper, f, { home: site.id, mode: 'uproot', until: s.time + TREANT_RULES.uproot });
  u.stance = 'defensive';
  u.guardX = u.x;
  u.guardY = u.y;
  if (!s.units.some((o) => o.type === TREANT && o.faction === BEAST_FACTION && o.wild?.home === site.id && o.hp > 0)) {
    site.data.ls = LAIR_EMPTY;
    site.data.grow = s.time + TREANT_RULES.regrow;
  }
  return u;
}

/** Śpiący Gaj raz na sekundę: pusty gaj po czasie wypuszcza nowego, śpiącego drzewca. */
function grove(s: GameState, site: Site, list: Unit[]): void {
  site.data.ls ??= LAIR_OCCUPIED;
  if (site.data.ls === LAIR_OCCUPIED) {
    if (list.length) return;
    site.data.ls = LAIR_EMPTY;
    site.data.grow ??= s.time + TREANT_RULES.regrow;
    return;
  }
  if (list.length) {
    // drzewiec, który odszedł od gracza, wrócił i zakorzenił się w gaju
    if (list.some((u) => u.wild!.mode === 'rooted')) {
      site.data.ls = LAIR_OCCUPIED;
      delete site.data.grow;
    }
    return;
  }
  site.data.grow ??= s.time + TREANT_RULES.regrow;
  if (s.time < site.data.grow) return;
  // nowy drzewiec kiełkuje tylko w spokoju: bez obcego wojska tuż przy gaju
  if (unitsWithin(s, site.x + 0.5, site.y + 0.5, 4).some((o) => o.faction !== BEAST_FACTION && UNITS[o.type].dmg > 0)) return;
  const u = settle(s, site, TREANT, site.x + 0.5, site.y + 1.5, 'rooted');
  u.wild!.until = 0;
  site.data.ls = LAIR_OCCUPIED;
  delete site.data.grow;
  tell(s, site.x, site.y, 'W Śpiącym Gaju wyrósł nowy drzewiec. Śpi, wrośnięty w ziemię.', 'info');
}

/** Oswojony drzewiec odchodzi do gaju, gdy właściciel upadł albo wszedł w wojnę ze Starym Borem. */
function treantLeaves(s: GameState, u: Unit, why: string): void {
  const f = u.faction;
  const home = u.wild?.home ?? -1;
  const site = s.sites.find((x) => x.id === home && x.type === GROVE) ?? null;
  const n = swap(s, u, BEAST_FACTION, { home: site ? site.id : -1, mode: 'home', until: s.time + 600 });
  n.bound = true;
  n.stance = 'defensive';
  if (site) {
    n.guardX = site.x + 0.5;
    n.guardY = site.y + 1.5;
    setPath(s, n, site.x, site.y + 1);
  }
  if (why && isHuman(s, f) && s.factions[f].alive) log(s, why, 'bad', n.x, n.y, true, [f]);
}

// ---------------------------------------------------------------- raz na sekundę

/** wołane z wildlifeTick dla Głazowiska i gaju */
export function allyLair(s: GameState, site: Site, list: Unit[]): void {
  if (site.type === CRAG) crag(s, site, list);
  else if (site.type === GROVE) grove(s, site, list);
}

/** raz na sekundę: służba trolli i wierność drzewców */
export function alliesTick(s: GameState): void {
  if (!wildlifeOn(s)) return;
  for (const fac of s.factions) if (fac.flags.trollId !== undefined) trollService(s, fac.id);
  for (const u of s.units) {
    if (u.type !== TREANT || u.hp <= 0 || u.faction === BEAST_FACTION) continue;
    const fac = s.factions[u.faction];
    if (!fac?.alive) treantLeaves(s, u, '');
    else if (forestFoe(s, u.faction)) treantLeaves(s, u, 'Wojna z Elfami o wyrąb: twój drzewiec nie stanie przeciw Staremu Borowi. Wyrywa korzenie i wraca do Śpiącego Gaju.');
  }
}

// ---------------------------------------------------------------- rany i śmierć

/** Rana dzikiego trolla albo drzewca (wołane z wildHurt). */
export function allyHurt(s: GameState, t: Unit, attacker: Unit | null, foe: FactionId): void {
  const home = homeOf(s, t);
  if (foe < 0) return;
  if (t.type === TROLL) {
    if (home) home.data[`g${foe}`] = s.time + TROLL_RULES.grudge;
    const atHome = home && dist(t.x, t.y, home.x + 0.5, home.y + 0.5) <= TROLL_RULES.ringR + 1;
    trollAnger(s, t, foe, atHome ? home.x + 0.5 : t.x, atHome ? home.y + 0.5 : t.y, false);
    if (attacker) t.wild!.prey = attacker.id;
    return;
  }
  if (t.type === TREANT) {
    if (home) home.data[`w${foe}`] = s.time + TREANT_RULES.wrath;
    const w = t.wild!;
    const fresh = w.mode !== 'guard' || w.foe !== foe;
    w.mode = 'guard';
    w.foe = foe;
    w.until = s.time + TREANT_RULES.calm;
    if (fresh) warn(s, foe, 'treantWarnAt', 30, 'Śpiący drzewiec budzi się w gniewie. Jego korzenie chwytają i biją każdego z twoich, kto stanie blisko.', 'war', t.x, t.y);
  }
}

/** Śmierć dzikiego trolla albo drzewca (wołane z wildSlain). */
export function allySlain(s: GameState, u: Unit, by: FactionId): void {
  const home = homeOf(s, u);
  if (u.type === TROLL) {
    if (home) {
      home.data.ls = LAIR_EMPTY;
      home.data.back = s.time + TROLL_RULES.back;
    }
    tell(s, u.x, u.y, 'Troll Głazownik pada jak lawina kamieni. Głazowisko pustoszeje na długo.', 'info');
    chronicleEvent(s, by >= 0 ? `${says(s, by, 'powala', 'powalają')} Trolla Głazownika.` : 'Ginie Troll Głazownik.', by >= 0 ? by : undefined);
    return;
  }
  if (u.type === TREANT && home && u.wild?.mode !== 'home') {
    home.data.ls = LAIR_EMPTY;
    home.data.grow = s.time + TREANT_RULES.regrow * 1.5;
    tell(s, u.x, u.y, 'Śpiący drzewiec pada ścięty. Śpiący Gaj milknie; nowy drzewiec wyrośnie nieprędko.', 'info');
  }
}

// ---------------------------------------------------------------- wpływ na ruch i rany (sim/units)

/** zakorzeniony drzewiec: oswojony w trybie korzeni albo dziki, który się broni */
export function holdsRoot(u: Unit): boolean {
  if (u.type !== TREANT) return false;
  const m = u.wild?.mode;
  return m === 'rooted' || (u.faction === BEAST_FACTION && m === 'guard');
}

/** Część obrażeń, którą przyjmuje zakorzeniony drzewiec; machiny oblężnicze (i troll) ranią go w pełni. */
export function rootGuard(t: Unit, attacker: Unit | null): number {
  if (!holdsRoot(t)) return 1;
  if (attacker && (UNITS[attacker.type].siege ?? 1) >= 2) return 1;
  return TREANT_RULES.guard;
}

const tangleCache = new WeakMap<GameState, { t: number; pts: number[] }>();

/** korzenie oplątujące wrogów: oswojony zakorzeniony drzewiec i dziki drzewiec w gniewie */
function tanglers(s: GameState): number[] {
  let c = tangleCache.get(s);
  if (!c || c.t !== s.time) {
    const pts: number[] = [];
    for (const u of s.units) {
      if (u.type !== TREANT || u.hp <= 0) continue;
      const m = u.wild?.mode;
      if (m === 'rooted' ? u.faction !== BEAST_FACTION : m === 'guard' && u.faction === BEAST_FACTION) pts.push(u.x, u.y, u.faction);
    }
    tangleCache.set(s, (c = { t: s.time, pts }));
  }
  return c.pts;
}

/**
 * Mnożnik prędkości z korzeni drzewców (wołane z movementSpeed). Drzewiec w korzeniach albo
 * w trakcie ich zapuszczania i wyrywania stoi w miejscu; wrogowie w kręgu jego korzeni idą wolniej.
 */
export function rootPace(s: GameState, u: Unit): number {
  if (u.type === TREANT) {
    const m = u.wild?.mode;
    if (m === 'rooted' || m === 'rooting' || m === 'uproot') return 0;
  }
  if (!s.flags.wildlife || u.faction === BEAST_FACTION) return 1;
  const pts = tanglers(s);
  if (!pts.length) return 1;
  const r2 = TREANT_RULES.tangleR * TREANT_RULES.tangleR;
  for (let i = 0; i < pts.length; i += 3) {
    if (pts[i + 2] === u.faction || (pts[i] - u.x) ** 2 + (pts[i + 1] - u.y) ** 2 > r2) continue;
    if (hostile(s, pts[i + 2], u.faction)) return TREANT_RULES.tangle;
  }
  return 1;
}
