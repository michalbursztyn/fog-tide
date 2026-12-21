// Hodowla i zaopatrzenie jazdy Ludzi w nowych światach (content/herds, flaga `mounts`).
// Łańcuch: dzikie stado na Pastwisku Bladorogów → odłów (pastusi zaganiają prawdziwe bladorogi ze stada)
// → przeprowadzane stado (jedna jednostka z poganiaczem, do eskorty i rozbicia) → wybieg konkretnych Stajni
// z ograniczonym miejscem → ujeżdżanie → rezerwacja wierzchowca w kolejce szkolenia → Jeździec na Bladorogu.
// Stadnina (specjalizacja Grodu) rozmnaża bladorogi w Stajniach Hodowlanych, a Dwór Stadniny w Warowni
// sam przeprowadza nadwyżkę do Stajni innych osad. Ograniczoną alternatywą są ujeżdżone bladorogi Orków.
// Zwierzęta nigdy nie znikają w liczniku: rozbite stado, zniszczone Stajnie i głód wypuszczają je do dziczy,
// a anulowane szkolenie oddaje wierzchowca tylko do Stajni właściciela.
import { BEAST_FACTION } from '../content/factions';
import { DRIVE, HERDS } from '../content/herds';
import { HERD } from '../content/wildlife';
import { spawnUnit } from './build';
import { hasContact } from './factions/known';
import { factionRelation } from './factions/relations';
import { exploredFor, humanIds, isHuman } from './player';
import { canReach } from './regions';
import { holderOf, resonates } from './resonance';
import { breedingOn, forwardingOn, mountsFree, mountsRules, needsMount, penAnimals, penCap, penFor, penRoom, penUsed, stableOf, stableTier, staffed, animalsWord } from './herds-rules';
import { departure } from './supply';
import type { Building, Delivery, FactionId, GameState, Settlement, Site, TrainOrder, Unit } from './types';
import { orderUnit, setPath } from './units';
import { canAfford, derived, dist, hasDisc, log, newId, pay } from './world';
import { PALEHORN, PASTURE, wildlifeOn } from './wildlife/state';
import { settle } from './wildlife/common';

const ACTIVE = (d: Delivery) => d.cargo === 'mounts' && (d.status === 'preparing' || d.status === 'travelling');

function building(s: GameState, id: number | undefined): Building | undefined {
  if (id === undefined) return undefined;
  const b = derived(s).byId.get(id) as Building | undefined;
  return b && 'progress' in b && s.buildings.includes(b) ? b : undefined;
}

/** Stajnie, które przyjmą stado danej cywilizacji (istnieją, są jej i są ukończone) */
function validStable(s: GameState, f: FactionId, id: number | undefined): Building | undefined {
  const b = building(s, id);
  return b && b.type === 'stables' && b.faction === f && b.progress >= 1 ? b : undefined;
}

function townOf(s: GameState, b: Building): Settlement | undefined {
  return s.settlements.find((st) => st.id === b.settlementId);
}

const stableName = (s: GameState, b: Building) => `Stajnie w osadzie ${townOf(s, b)?.name ?? '?'}`;

// ------------------------------------------------------------ dzikie bladorogi

/** bladorogi stada przy pastwisku, które pastusi mogą zagonić (bez już zaganianych) */
function herdOf(s: GameState, site: Site): Unit[] {
  return s.units.filter((u) => u.hp > 0 && u.type === PALEHORN && u.faction === BEAST_FACTION && u.wild?.home === site.id && u.wild.caught === undefined);
}

/** ile bladorogów pastwiska widzi gracz (w multiplayerze: jawne `n`; zaganiane przez niego samego odejmuje dostawa) */
function herdCount(s: GameState, site: Site): number {
  if (!s.network) return herdOf(s, site).length;
  const caught = (s.deliveries ?? []).filter((d) => ACTIVE(d) && d.status === 'preparing' && d.sourceSiteId === site.id).reduce((n, d) => n + d.amount, 0);
  return Math.max(0, (site.data.n ?? 0) - caught);
}

/**
 * Zwierzęta, które uciekły z Stajni albo z rozbitego stada, wracają do dziczy: biegną na najbliższe pastwisko.
 * Przepełnione pastwisko ich nie przyjmuje (rozbiegają się po kraju).
 */
export function releaseToWild(s: GameState, x: number, y: number, n: number): number {
  if (n <= 0 || !wildlifeOn(s)) return 0;
  let best: Site | null = null, bd = Infinity;
  for (const site of s.sites) {
    if (site.type !== PASTURE) continue;
    const d = dist(site.x, site.y, x, y);
    if (d < bd && canReach(s, BEAST_FACTION, false, Math.floor(x), Math.floor(y), site.x, site.y)) (bd = d), (best = site);
  }
  if (!best) return 0;
  const room = HERD.size + 2 - s.units.filter((u) => u.hp > 0 && u.type === PALEHORN && u.wild?.home === best!.id).length;
  const k = Math.max(0, Math.min(n, room, 4));
  for (let i = 0; i < k; i++) {
    const u = settle(s, best, PALEHORN, x + (i % 2) * 0.6 - 0.3, y + Math.floor(i / 2) * 0.6 - 0.3, 'home');
    u.wild!.until = s.time + 45;
    setPath(s, u, best.x, best.y);
  }
  return k;
}

// ------------------------------------------------------------ odłów

export function captureError(s: GameState, actor: FactionId, siteId: number, stableId: number): string | null {
  if (!mountsRules(s, actor) || !s.factions[actor]?.alive || s.outcome) return 'Hodowla jest niedostępna w tej partii.';
  if (!hasDisc(s, actor, 'riding')) return 'Wymaga odkrycia: Jeździectwo.';
  const site = s.sites.find((x) => x.id === siteId);
  if (!site || site.type !== PASTURE || !exploredFor(s, actor)[site.y * s.map.w + site.x]) return 'Najpierw odkryj Pastwisko Bladorogów.';
  if (holderOf(site) !== actor) return 'Obejmij pastwisko wojskiem albo granicą osady.';
  if (!resonates(s, site, actor)) return 'Wrogowie przy pastwisku płoszą stado.';
  if ((s.deliveries ?? []).some((d) => ACTIVE(d) && d.status === 'preparing' && d.sourceSiteId === site.id)) return 'Pastusi już zaganiają stado z tego pastwiska.';
  const next = s.factions[actor].flags[`captureAt.${site.id}`] ?? 0;
  if (next > s.time) return `Stado się uspokaja: następny odłów za ${Math.ceil(next - s.time)} s.`;
  const herd = herdCount(s, site);
  if (herd <= HERDS.capture.leave) return `Przy pastwisku zostaje para, żeby stado odrastało (${herd} ${herd === 1 ? 'sztuka' : 'sztuki'}).`;
  const b = validStable(s, actor, stableId);
  if (!b) return 'Wybierz własne ukończone Stajnie.';
  if (penRoom(s, b) < 1) return `Brak miejsca na wybiegu (${penUsed(s, b)}/${penCap(s, b)}).`;
  if (!canAfford(s.factions[actor], HERDS.capture.cost)) return `Odłów wymaga ${HERDS.capture.cost.food} żywności.`;
  if (!s.network && !departure(s, site.x, site.y, actor, b)) return 'Brak drogi z pastwiska do Stajni.';
  return null;
}

/** ile bladorogów weźmie odłów do tych Stajni */
export function captureBatch(s: GameState, site: Site, b: Building): number {
  return Math.max(0, Math.min(HERDS.capture.batch, herdCount(s, site) - HERDS.capture.leave, penRoom(s, b)));
}

export function orderCapture(s: GameState, actor: FactionId, siteId: number, stableId: number, quiet = false): string | null {
  const error = captureError(s, actor, siteId, stableId);
  if (error) return error;
  const site = s.sites.find((x) => x.id === siteId)!;
  const b = validStable(s, actor, stableId)!;
  const n = captureBatch(s, site, b);
  // pastusi biorą najbliższe kamienia sztuki; para najdalej od niego zostaje przy pastwisku
  const herd = herdOf(s, site).sort((a, c) => dist(a.x, a.y, site.x, site.y) - dist(c.x, c.y, site.x, site.y) || a.id - c.id).slice(0, n);
  pay(s.factions[actor], HERDS.capture.cost);
  const id = newId(s);
  for (const u of herd) {
    u.wild!.caught = id;
    u.wild!.mode = 'home';
    u.wild!.until = s.time + HERDS.capture.time;
    setPath(s, u, site.x, site.y + 1);
  }
  s.factions[actor].flags[`captureAt.${site.id}`] = s.time + HERDS.capture.time + HERDS.capture.cooldown;
  (s.deliveries ??= []).push({ id, customer: actor, supplier: actor, cargo: 'mounts', origin: 'wild', sourceSiteId: site.id, stableId: b.id, settlementId: b.settlementId,
    animals: herd.map((u) => u.id), amount: n, unitId: 0, status: 'preparing', startedAt: s.time, readyAt: s.time + HERDS.capture.time });
  if (!quiet) log(s, `Pastusi zaganiają ${animalsWord(n)} z pastwiska. Za ${HERDS.capture.time} s stado ruszy do: ${stableName(s, b)}. Utrzymaj pastwisko.`, 'good', site.x, site.y, true, [actor]);
  return null;
}

/** stały odłów: pastusi wracają po kolejne sztuki, gdy stado odrośnie i jest miejsce na wybiegu */
export function setCaptureOrder(s: GameState, actor: FactionId, siteId: number, stableId: number | null): string | null {
  const fl = s.factions[actor]?.flags;
  if (!fl || !mountsRules(s, actor)) return 'Hodowla jest niedostępna w tej partii.';
  const site = s.sites.find((x) => x.id === siteId && x.type === PASTURE);
  if (!site || !exploredFor(s, actor)[site.y * s.map.w + site.x]) return 'Najpierw odkryj Pastwisko Bladorogów.';
  if (stableId === null) {
    delete fl[`herdOrder.${siteId}`];
    return null;
  }
  if (!validStable(s, actor, stableId)) return 'Wybierz własne ukończone Stajnie.';
  fl[`herdOrder.${siteId}`] = stableId;
  return null;
}

export function captureOrders(s: GameState, f: FactionId): { siteId: number; stableId: number }[] {
  const out: { siteId: number; stableId: number }[] = [];
  for (const [k, v] of Object.entries(s.factions[f]?.flags ?? {})) if (k.startsWith('herdOrder.')) out.push({ siteId: Number(k.slice(10)), stableId: v });
  return out;
}

// ------------------------------------------------------------ Orkowie

export function orcMountsError(s: GameState, actor: FactionId, supplier: number, settlementId: number): string | null {
  if (!mountsRules(s, actor) || !s.factions[actor]?.alive || s.outcome) return 'Hodowla jest niedostępna w tej partii.';
  const f = s.factions[supplier];
  if (!f?.alive || f.defId !== 'orcs' || !f.ai || !hasContact(s, actor, supplier)) return 'Najpierw odkryj obóz Orków.';
  if (factionRelation(s, actor, supplier) === 'war') return 'Łupieżcy handlują tylko w czasie rozejmu: najpierw uzgodnij okup.';
  const st = s.settlements.find((x) => x.id === settlementId && x.faction === actor);
  const b = st ? stableOf(s, st) : undefined;
  if (!b) return 'Ta osada nie ma ukończonych Stajni.';
  if (penRoom(s, b) < HERDS.orcs.batch) return `Brak miejsca na wybiegu (${penUsed(s, b)}/${penCap(s, b)}).`;
  const wait = (s.factions[actor].flags[`orcMountsAt.${supplier}`] ?? 0) - s.time;
  if (wait > 0) return `Następne stado za ${Math.ceil(wait)} s.`;
  if ((f.flags.herdStock ?? HERDS.orcs.stock) < HERDS.orcs.batch) return 'Obóz nie ma teraz ujeżdżonych bladorogów na sprzedaż.';
  if (!canAfford(s.factions[actor], HERDS.orcs.cost)) return `Stado kosztuje ${HERDS.orcs.cost.food} żywności i ${HERDS.orcs.cost.mat} materiałów.`;
  const home = s.settlements.find((x) => x.faction === supplier && x.isCapital);
  if (!home) return 'Obóz łupieżców upadł.';
  if (!s.network && !departure(s, home.x, home.y, supplier, b)) return 'Brak drogi z obozu do Stajni.';
  return null;
}

export function orderOrcMounts(s: GameState, actor: FactionId, supplier: number, settlementId: number): string | null {
  const error = orcMountsError(s, actor, supplier, settlementId);
  if (error) return error;
  const f = s.factions[supplier];
  const b = stableOf(s, s.settlements.find((x) => x.id === settlementId)!)!;
  const home = s.settlements.find((x) => x.faction === supplier && x.isCapital)!;
  const pos = departure(s, home.x, home.y, supplier, b)!;
  const n = HERDS.orcs.batch;
  pay(s.factions[actor], HERDS.orcs.cost);
  f.res.food += HERDS.orcs.cost.food;
  f.res.mat += HERDS.orcs.cost.mat;
  f.flags.herdStock = (f.flags.herdStock ?? HERDS.orcs.stock) - n;
  f.flags.herdRestockAt ??= s.time + HERDS.orcs.restock;
  s.factions[actor].flags[`orcMountsAt.${supplier}`] = s.time + HERDS.orcs.cooldown;
  const u = drive(s, supplier, pos, n, b);
  (s.deliveries ??= []).push({ id: newId(s), supplier, customer: actor, cargo: 'mounts', origin: 'orcs', stableId: b.id, settlementId: b.settlementId, amount: n,
    unitId: u.id, status: 'travelling', startedAt: s.time, at: [u.x, u.y] });
  log(s, `Łupieżcy pędzą ${animalsWord(n)} do: ${stableName(s, b)}. Zwierzęta są ujeżdżone; trafią na wybieg po dotarciu.`, 'good', home.x, home.y, true, [actor]);
  return null;
}

// ------------------------------------------------------------ polecenia gracza

export function setBreeding(s: GameState, actor: FactionId, stableId: number, on: boolean): string | null {
  const b = validStable(s, actor, stableId);
  if (!b || !mountsRules(s, actor)) return 'Wybierz własne Stajnie.';
  if (stableTier(s, b) < 2) return 'Rozród wymaga Stajni Hodowlanych w Stadninie.';
  const p = penFor(b);
  if (on) delete p.hold;
  else p.hold = 1;
  return null;
}

export function setForwarding(s: GameState, actor: FactionId, stableId: number, on: boolean): string | null {
  const b = validStable(s, actor, stableId);
  if (!b || !mountsRules(s, actor)) return 'Wybierz własne Stajnie.';
  if (stableTier(s, b) < 3) return 'Zaopatrzenie jazdy prowadzi Dwór Stadniny.';
  const p = penFor(b);
  if (on) delete p.keep;
  else p.keep = 1;
  return null;
}

// ------------------------------------------------------------ szkolenie

/** rezerwacja przy zleceniu szkolenia: wierzchowiec schodzi z wybiegu do kolejki, miejsce zostaje zajęte */
export function takeMount(s: GameState, st: Settlement, unit: string, order: TrainOrder): void {
  if (!needsMount(s, st.faction, unit)) return;
  const b = stableOf(s, st);
  if (!b || mountsFree(s, b) <= 0) return;
  penFor(b).ready--;
  order.mount = b.id;
}

/**
 * Anulowane szkolenie: wierzchowiec wraca na wybieg swoich Stajni (miejsce było zarezerwowane).
 * Gdy tych Stajni już nie ma albo należą do kogoś innego, zwierzę ucieka do dziczy, nie do obcego.
 */
export function returnMount(s: GameState, st: Settlement, order: TrainOrder): void {
  if (order.mount === undefined) return;
  const b = validStable(s, st.faction, order.mount);
  if (b && b.settlementId === st.id) penFor(b).ready++;
  else releaseToWild(s, st.x + 0.5, st.y + 1.5, 1);
  delete order.mount;
}

/** Stajnie zniszczone albo rozebrane: zwierzęta z wybiegu uciekają do dziczy (rozbiórka niczego nie zwraca) */
export function stableLost(s: GameState, b: Building): void {
  if (b.type !== 'stables' || !b.pen) return;
  const n = penAnimals(b);
  delete b.pen;
  if (!n) return;
  releaseToWild(s, b.x + 0.5, b.y + 1.5, n);
  if (isHuman(s, b.faction)) log(s, `${n === 1 ? 'Bladoróg z utraconych Stajni uciekł' : `${animalsWord(n)} z utraconych Stajni uciekło`} na pastwisko.`, 'bad', b.x, b.y, true, [b.faction]);
}

// ------------------------------------------------------------ przeprowadzane stado

function drive(s: GameState, owner: FactionId, pos: [number, number], n: number, to: Building): Unit {
  const u = spawnUnit(s, DRIVE, owner, pos[0] + 0.5, pos[1] + 0.5);
  u.stance = 'defensive';
  u.herd = n;
  orderUnit(s, u, { kind: 'move', x: to.x, y: to.y + 1 });
  return u;
}

function lost(s: GameState, d: Delivery, text: string, release = true): void {
  d.status = 'lost';
  d.endedAt = s.time;
  const u = s.units.find((x) => x.id === d.unitId && x.hp > 0);
  const at = u ? [u.x, u.y] : d.at;
  if (u) u.hp = 0;
  for (const id of d.animals ?? []) {
    const w = s.units.find((x) => x.id === id)?.wild;
    if (w?.caught === d.id) delete w.caught;
  }
  if (release && at && d.unitId) releaseToWild(s, at[0], at[1], d.amount);
  log(s, text, 'bad', at?.[0], at?.[1], true, [d.customer]);
}

/** inne Stajnie cywilizacji z miejscem na całe stado (najbliższe) */
function otherStable(s: GameState, d: Delivery, x: number, y: number): Building | undefined {
  return s.buildings.filter((b) => b.type === 'stables' && b.faction === d.customer && b.progress >= 1 && b.id !== d.stableId && penRoom(s, b) >= d.amount)
    .sort((a, b) => dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y) || a.id - b.id)[0];
}

function travel(s: GameState, d: Delivery): void {
  const u = s.units.find((x) => x.id === d.unitId && x.hp > 0);
  if (!u) {
    lost(s, d, 'Przeprowadzane stado zostało rozbite. Bladorogi uciekają na najbliższe pastwisko.');
    return;
  }
  d.at = [u.x, u.y];
  if (d.supplier !== d.customer && factionRelation(s, d.supplier, d.customer) === 'war') {
    lost(s, d, 'Wojna z łupieżcami: Orkowie zawracają stado do obozu.', false);
    return;
  }
  if (s.time - d.startedAt > HERDS.drive.timeout) {
    lost(s, d, 'Przeprowadzane stado zbyt długo błądziło. Bladorogi rozbiegły się.');
    return;
  }
  let b = validStable(s, d.customer, d.stableId);
  if (!b) {
    const alt = otherStable(s, d, u.x, u.y);
    if (alt) {
      d.stableId = alt.id;
      d.settlementId = alt.settlementId;
      delete d.waitFrom;
      orderUnit(s, u, { kind: 'move', x: alt.x, y: alt.y + 1 });
      log(s, `Stajnie odbioru utracone. Stado zawraca do: ${stableName(s, alt)}.`, 'info', u.x, u.y, true, [d.customer]);
      b = alt;
    } else {
      if (d.waitFrom === undefined) {
        d.waitFrom = s.time;
        if (u.order) orderUnit(s, u, null);
        log(s, `Stado nie ma dokąd iść: postaw albo zwolnij Stajnie na ${d.amount} ${d.amount === 1 ? 'miejsce' : 'miejsca'}, zanim zwierzęta się rozbiegną.`, 'bad', u.x, u.y, true, [d.customer]);
      } else if (s.time - d.waitFrom > HERDS.drive.wait) lost(s, d, 'Stado nie znalazło miejsca w Stajniach i rozbiegło się.');
      return;
    }
  }
  if (dist(u.x, u.y, b.x + 0.5, b.y + 0.5) <= 2.5) {
    const p = penFor(b);
    if (d.origin === 'wild') for (let k = 0; k < d.amount; k++) p.prep.push(s.time + HERDS.breakIn);
    else p.ready += d.amount;
    d.status = 'delivered';
    d.endedAt = s.time;
    u.hp = 0;
    log(s, d.origin === 'wild' ? `${animalsWord(d.amount)} na wybiegu: ${stableName(s, b)}. Stajenni ujeżdżają je (${HERDS.breakIn} s).` : `${animalsWord(d.amount)} gotowych pod siodło: ${stableName(s, b)}.`, 'good', b.x, b.y, true, [d.customer]);
  } else if (!u.order) orderUnit(s, u, { kind: 'move', x: b.x, y: b.y + 1 });
}

function prepare(s: GameState, d: Delivery): void {
  const site = s.sites.find((x) => x.id === d.sourceSiteId);
  if (!site || holderOf(site) !== d.customer) {
    lost(s, d, 'Odłów przerwany: utracono pastwisko. Stado zostaje w dziczy.', false);
    return;
  }
  const herd = (d.animals ?? []).map((id) => derived(s).byId.get(id) as Unit | undefined).filter((u): u is Unit => !!u && 'hp' in u && u.hp > 0 && u.wild?.caught === d.id);
  if (!herd.length) {
    lost(s, d, 'Odłów przerwany: zaganiane bladorogi uciekły albo zostały upolowane.', false);
    return;
  }
  d.amount = herd.length;
  d.animals = herd.map((u) => u.id);
  if (!resonates(s, site, d.customer)) {
    d.readyAt = (d.readyAt ?? s.time) + 1;
    return;
  }
  let b = validStable(s, d.customer, d.stableId);
  if (!b) {
    b = otherStable(s, d, site.x, site.y);
    if (!b) {
      lost(s, d, 'Odłów przerwany: Stajnie odbioru utracone, a inne nie mają miejsca.', false);
      return;
    }
    d.stableId = b.id;
    d.settlementId = b.settlementId;
  }
  for (const u of herd) if (u.wild!.mode !== 'flee' && dist(u.x, u.y, site.x + 0.5, site.y + 0.5) > 2) { u.wild!.mode = 'home'; u.wild!.until = s.time + 10; if (u.pathIdx >= u.path.length) setPath(s, u, site.x, site.y + 1); }
  if (s.time < (d.readyAt ?? 0)) return;
  const pos = departure(s, site.x, site.y, d.customer, b);
  if (!pos) return; // wyjazd zablokowany: pastusi czekają, zwierzęta niczego nie przeskakują
  for (const a of herd) {
    delete a.wild!.caught;
    a.hp = 0;
  }
  const u = drive(s, d.customer, pos, herd.length, b);
  d.unitId = u.id;
  d.status = 'travelling';
  d.at = [u.x, u.y];
  delete d.animals;
  log(s, `Stado (${animalsWord(herd.length)}) rusza do: ${stableName(s, b)}. Możesz je eskortować; rozbite stado ucieknie na pastwisko.`, 'good', site.x, site.y, true, [d.customer]);
}

// ------------------------------------------------------------ wybieg

function penTick(s: GameState, b: Building): void {
  const f = s.factions[b.faction];
  const p = b.pen;
  // głód jak w gospodarce: spichlerze puste, a bilans ujemny (drobny wypas z pastwiska nie syci stada)
  const starving = f.res.food < 1 && (derived(s).rates[b.faction]?.food ?? 0) < 0;
  const works = staffed(b) && !starving;
  if (p) {
    // bez stajennych albo w głodzie ujeżdżanie i dorastanie stoją
    if (!works) {
      for (let i = 0; i < p.prep.length; i++) p.prep[i] += 1;
      for (let i = 0; i < p.young.length; i++) p.young[i] += 1;
      if (p.breed !== undefined) p.breed += 1;
    }
    let ready = 0;
    p.prep = p.prep.filter((t) => (t <= s.time ? (ready++, false) : true));
    p.young = p.young.filter((t) => (t <= s.time ? (ready++, false) : true));
    if (ready) {
      p.ready += ready;
      if (isHuman(s, b.faction)) log(s, `${stableName(s, b)}: ${ready === 1 ? 'kolejny wierzchowiec gotowy' : `${ready} wierzchowce gotowe`} pod siodło.`, 'good', b.x, b.y, false, [b.faction]);
    }
    if (p.breed !== undefined && s.time >= p.breed) {
      delete p.breed;
      p.young.push(s.time + HERDS.mature);
      if (isHuman(s, b.faction)) log(s, `${stableName(s, b)}: na wybiegu przyszło na świat młode.`, 'good', b.x, b.y, false, [b.faction]);
    }
    if (starving && penAnimals(b) > 0 && s.time - (p.starve ?? -1e9) >= HERDS.starve) {
      p.starve = s.time;
      if (p.ready > 0) p.ready--;
      else if (p.prep.length) p.prep.pop();
      else p.young.pop();
      releaseToWild(s, b.x + 0.5, b.y + 1.5, 1);
      if (isHuman(s, b.faction)) log(s, `Głód: bladoróg uciekł ze Stajni w osadzie ${townOf(s, b)?.name ?? '?'}. Bez żywności zwierzęta będą uciekać dalej.`, 'bad', b.x, b.y, true, [b.faction]);
    }
  }
  const tier = stableTier(s, b);
  if (p && p.breed === undefined && works && breedingOn(s, b) && p.ready >= HERDS.pair && penRoom(s, b) >= 1 && canAfford(f, { food: HERDS.breedFood })) {
    pay(f, { food: HERDS.breedFood });
    p.breed = s.time + HERDS.breedEvery[tier - 1];
  }
  if (p && forwardingOn(s, b) && works && s.time >= (p.sendAt ?? 0)) forward(s, b);
}

/** Dwór Stadniny przeprowadza gotowe wierzchowce do Stajni innych osad, w których ich brakuje */
function forward(s: GameState, b: Building): void {
  const p = penFor(b);
  if ((s.deliveries ?? []).some((d) => ACTIVE(d) && d.origin === 'stud' && d.fromId === b.id)) return;
  const spare = mountsFree(s, b) - HERDS.forward.keep;
  if (spare <= 0) return;
  const want = s.buildings.filter((o) => o.type === 'stables' && o.faction === b.faction && o.progress >= 1 && o.settlementId !== b.settlementId && penRoom(s, o) > 0 && mountsFree(s, o) < HERDS.forward.below)
    .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y) || a.id - c.id);
  for (const o of want) {
    const pos = departure(s, b.x, b.y, b.faction, o);
    if (!pos) continue;
    const n = Math.min(HERDS.forward.batch, spare, penRoom(s, o));
    p.ready -= n;
    p.sendAt = s.time + HERDS.forward.cooldown;
    const u = drive(s, b.faction, pos, n, o);
    (s.deliveries ??= []).push({ id: newId(s), customer: b.faction, supplier: b.faction, cargo: 'mounts', origin: 'stud', fromId: b.id, stableId: o.id, settlementId: o.settlementId,
      amount: n, unitId: u.id, status: 'travelling', startedAt: s.time, at: [u.x, u.y] });
    log(s, `Dwór Stadniny przeprowadza ${animalsWord(n)} do: ${stableName(s, o)}.`, 'info', b.x, b.y, false, [b.faction]);
    return;
  }
  p.sendAt = s.time + 10;
}

// ------------------------------------------------------------ raz na sekundę

export function herdsTick(s: GameState): void {
  if (s.flags.mounts !== 1) return;
  // zapas Orków odrasta powoli: jeden bladoróg co kilka minut
  for (const f of s.factions) {
    if (f.defId !== 'orcs' || !f.alive) continue;
    const stock = f.flags.herdStock ?? HERDS.orcs.stock;
    if (stock >= HERDS.orcs.stock) { delete f.flags.herdRestockAt; continue; }
    f.flags.herdRestockAt ??= s.time + HERDS.orcs.restock;
    if (s.time >= f.flags.herdRestockAt) {
      f.flags.herdStock = stock + 1;
      f.flags.herdRestockAt = s.time + HERDS.orcs.restock;
    }
  }
  for (const d of s.deliveries ?? []) {
    if (!ACTIVE(d)) continue;
    if (!s.factions[d.customer]?.alive) { lost(s, d, 'Stado przepadło.', false); continue; }
    if (d.status === 'preparing') prepare(s, d);
    else travel(s, d);
  }
  // stado bez dostawy (np. po uszkodzonym zapisie) nie zostaje na mapie jako pusta jednostka,
  // a bladoróg zaganiany do nieistniejącego odłowu wraca do zwykłego życia stada
  const live = (s.deliveries ?? []).filter(ACTIVE);
  const driven = new Set(live.filter((d) => d.status === 'travelling').map((d) => d.unitId));
  const herding = new Set(live.filter((d) => d.status === 'preparing').map((d) => d.id));
  for (const u of s.units) {
    if (u.type === DRIVE && u.hp > 0 && !driven.has(u.id)) {
      releaseToWild(s, u.x, u.y, u.herd ?? 0);
      u.hp = 0;
    } else if (u.wild?.caught !== undefined && !herding.has(u.wild.caught)) delete u.wild.caught;
  }
  for (const b of s.buildings) if (b.type === 'stables' && b.progress >= 1 && mountsRules(s, b.faction)) penTick(s, b);
  for (const f of s.factions) {
    if (!f.alive || !mountsRules(s, f.id)) continue;
    if (f.ai && !isHuman(s, f.id)) herdsAI(s, f.id);
    standing(s, f.id);
  }
  hints(s);
}

/** stałe zlecenia odłowu: kolejny raz, gdy stado odrośnie, jest miejsce, żywność i nikt nie płoszy stada */
function standing(s: GameState, f: FactionId): void {
  if (!s.factions[f]?.alive || !mountsRules(s, f)) return;
  for (const o of captureOrders(s, f)) {
    if (!validStable(s, f, o.stableId)) {
      delete s.factions[f].flags[`herdOrder.${o.siteId}`];
      if (isHuman(s, f)) log(s, 'Stały odłów odwołany: Stajnie odbioru utracone.', 'info', undefined, undefined, false, [f]);
      continue;
    }
    if (!captureError(s, f, o.siteId, o.stableId)) orderCapture(s, f, o.siteId, o.stableId, !isHuman(s, f));
  }
}

/** boty grające Ludźmi: stały odłów z trzymanego pastwiska do najbliższych Stajni z miejscem */
function herdsAI(s: GameState, f: FactionId): void {
  if (!mountsRules(s, f) || !hasDisc(s, f, 'riding') || captureOrders(s, f).length) return;
  for (const site of s.sites) {
    if (site.type !== PASTURE || holderOf(site) !== f) continue;
    const b = s.buildings.filter((x) => x.type === 'stables' && x.faction === f && x.progress >= 1).sort((a, c) => dist(a.x, a.y, site.x, site.y) - dist(c.x, c.y, site.x, site.y))[0];
    if (b) setCaptureOrder(s, f, site.id, b.id);
    return;
  }
}

/** jednorazowa podpowiedź: gotowe Stajnie bez zwierząt */
function hints(s: GameState): void {
  for (const f of humanIds(s)) {
    const fl = s.factions[f]?.flags;
    if (!fl || fl.mountsHint || !s.factions[f].alive || !mountsRules(s, f)) continue;
    const b = s.buildings.find((x) => x.type === 'stables' && x.faction === f && x.progress >= 1);
    if (!b) continue;
    fl.mountsHint = 1;
    log(s, 'Stajnie czekają na bladorogi. Każdy jeździec potrzebuje ujeżdżonego wierzchowca: obejmij Pastwisko Bladorogów i zleć odłów w jego panelu albo kup stado u Orków w czasie rozejmu.', 'info', b.x, b.y, true, [f]);
  }
}

// ------------------------------------------------------------ zapis

/** porządkuje stan hodowli wczytany z zapisu: wybiegi, rezerwacje, stada w drodze i zaganiane zwierzęta */
export function sanitizeHerds(s: GameState): void {
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const times = (v: unknown) => (Array.isArray(v) ? v.filter(num).slice(0, 16) as number[] : []);
  for (const b of s.buildings) {
    if (b.pen === undefined) continue;
    const p = b.pen as unknown as Record<string, unknown>;
    if (b.type !== 'stables' || !p || typeof p !== 'object') { delete b.pen; continue; }
    b.pen = { ready: Number.isInteger(p.ready) && (p.ready as number) >= 0 ? Math.min(16, p.ready as number) : 0, prep: times(p.prep), young: times(p.young),
      ...(num(p.breed) ? { breed: p.breed as number } : {}), ...(p.hold === 1 ? { hold: 1 as const } : {}), ...(p.keep === 1 ? { keep: 1 as const } : {}),
      ...(num(p.sendAt) ? { sendAt: p.sendAt as number } : {}), ...(num(p.starve) ? { starve: p.starve as number } : {}) };
  }
  for (const st of s.settlements) for (const q of st.queue) if (q.mount !== undefined && !Number.isSafeInteger(q.mount)) delete q.mount;
  if (s.deliveries) s.deliveries = s.deliveries.filter((d) => {
    if (d.cargo !== 'mounts') return true;
    const okOrigin = d.origin === 'wild' || d.origin === 'stud' || d.origin === 'orcs';
    return okOrigin && Number.isSafeInteger(d.stableId) && Number.isInteger(d.amount) && d.amount >= 1 && d.amount <= 8 && (d.animals === undefined || (Array.isArray(d.animals) && d.animals.every((x) => Number.isSafeInteger(x))));
  });
  for (const u of s.units) {
    if (u.herd !== undefined && !(Number.isInteger(u.herd) && u.herd >= 0 && u.herd <= 8)) delete u.herd;
    if (u.wild?.caught !== undefined && !Number.isSafeInteger(u.wild.caught)) delete u.wild.caught;
  }
}
