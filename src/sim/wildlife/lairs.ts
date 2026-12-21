// Legowiska raz na sekundę: zamieszkane → puste → przejęte przez gracza albo zasiedlone na nowo przez dzicz.
// Tu zapadają też decyzje sfory o łowach, rośnie stado na pastwisku, działa Psiarnia i wraca Omszały Tur.
// Nagrodą za oczyszczenie legowiska jest samo miejsce do przejęcia, nie premia za zabicie mieszkańców.
import { BEAST_FACTION } from '../../content/factions';
import { UNITS } from '../../content/units';
import { AUROCHS_RULES, HERD, NEST, PACK, SHARE_MIN, SNARE_RULES } from '../../content/wildlife';
import { spawnUnit } from '../build';
import { chronicleEvent } from '../chronicle';
import { humanIds, isHuman } from '../player';
import { holderOf, resonates } from '../resonance';
import { commandCap, commandUsed } from '../specs';
import type { FactionId, GameState, Site, Unit } from '../types';
import { orderUnit, setPath, unitsWithin } from '../units';
import { dist, flooded, inMap, log, passable, says, unitName } from '../world';
import { allyHurt, allyLair, alliesTick, allySlain } from './allies';
import { denRest, homeOf } from './behavior';
import { ringSpot, sees, settle, tell, warn } from './common';
import { trackerTick } from './tracker';
import { LEVIATHAN, leviathanHurt } from '../leviathan';
import { AMBER, AUROCHS, CRAG, CRAWLER, DEN, GROVE, HOUND, isLair, LAIR_BROKEN, LAIR_EMPTY, LAIR_OCCUPIED, LURKER, PACK_MOTHER, PALEHORN, PASTURE, SNARE, TREANT, TROLL, wildlifeOn, wrand } from './state';

export { settle } from './common';

/** mieszkańcy legowisk policzeni w jednym przejściu po jednostkach */
function residents(s: GameState): Map<number, Unit[]> {
  const m = new Map<number, Unit[]>();
  for (const u of s.units) {
    if (u.hp <= 0 || u.faction !== BEAST_FACTION || !u.wild || u.wild.home < 0) continue;
    let list = m.get(u.wild.home);
    if (!list) m.set(u.wild.home, (list = []));
    list.push(u);
  }
  return m;
}

/** raz na sekundę */
export function wildlifeTick(s: GameState): void {
  if (!wildlifeOn(s)) return;
  const by = residents(s);
  for (const site of s.sites) {
    if (!isLair(site)) continue;
    const list = by.get(site.id) ?? [];
    site.data.ls ??= LAIR_OCCUPIED;
    site.data.n = list.length;
    if (site.type === PASTURE) pasture(s, site, list);
    else if (site.type === DEN) den(s, site, list);
    else if (site.type === AMBER) nest(s, site, list);
    else if (site.type === CRAG || site.type === GROVE) allyLair(s, site, list);
    else if (site.type === SNARE && site.data.ls === LAIR_OCCUPIED && !list.length && !site.data.cleared) {
      site.data.cleared = 1;
      tell(s, site.x, site.y, 'Szkło wokół Szklanych Sideł przestało lśnić. Można podejść do uwięzionej istoty.', 'info');
    }
  }
  aurochsReturn(s);
  alliesTick(s);
  trackerTick(s);
}

// ---------------------------------------------------------------- pastwisko

function pasture(s: GameState, site: Site, herd: Unit[]): void {
  const cx = site.x + 0.5, cy = site.y + 0.5;
  // puste pastwisko widać na mapie: wydeptana, zryta łąka
  site.data.ls = herd.length ? LAIR_OCCUPIED : LAIR_EMPTY;
  // wypas dla tego, kto trzyma pastwisko: tyle, ile bladorogów pasie się w pobliżu
  const holder = holderOf(site);
  if (holder >= 0 && resonates(s, site, holder)) {
    const near = herd.filter((u) => dist(u.x, u.y, cx, cy) <= HERD.pastureR).length;
    s.factions[holder].res.food += HERD.pastureRate * near;
  }
  if (herd.length >= HERD.size) return;
  if (!herd.length && site.data.wiped === undefined) {
    site.data.wiped = 1;
    site.data.next = s.time + HERD.wipedRegrow;
    tell(s, site.x, site.y, 'Pastwisko Bladorogów opustoszało. Nowe stado przyjdzie dopiero za kilka minut.', 'info');
  }
  site.data.next ??= s.time + HERD.regrow;
  if (s.time < site.data.next) return;
  // stado wraca tylko na spokojne pastwisko: bez wojska i drapieżników w pobliżu
  const busy = unitsWithin(s, cx, cy, 6).some((o) => (o.faction !== BEAST_FACTION && UNITS[o.type].dmg > 0) || o.type === HOUND || o.type === PACK_MOTHER);
  if (busy) { site.data.next = s.time + 15; return; }
  const p = ringSpot(s, cx, cy, 5, 8);
  if (!p) return;
  const u = settle(s, site, PALEHORN, p[0] + 0.5, p[1] + 0.5, 'home');
  u.wild!.until = s.time + 25;
  setPath(s, u, site.x, site.y);
  site.data.next = s.time + HERD.regrow;
  if (site.data.wiped) {
    delete site.data.wiped;
    tell(s, site.x, site.y, 'Na Pastwisko Bladorogów wraca stado.', 'info');
  }
}

// ---------------------------------------------------------------- nora

function den(s: GameState, site: Site, pack: Unit[]): void {
  if (emptyOrBack(s, site, pack, 'Nora pod Korzeniami opustoszała. Kto ją obejmie wojskiem albo granicą, ten oswoi szczenięta.', 'Do Nory pod Korzeniami wprowadza się nowa sfora.')) {
    kennel(s, site);
    return;
  }
  if (!pack.length) return;
  // przerzedzona sfora odrasta powoli o młode ogary (Wadera nie wraca)
  const hounds = pack.filter((u) => u.type === HOUND).length;
  if (hounds < PACK.size && pack.every((u) => u.wild!.mode === 'rest')) {
    site.data.pup ??= s.time + PACK.pups;
    if (s.time >= site.data.pup) {
      delete site.data.pup;
      const [x, y] = denRest(s, site);
      settle(s, site, HOUND, x + 0.5, y + 0.5, 'rest');
    }
  } else if (hounds >= PACK.size) delete site.data.pup;
  if (s.time < (site.data.hunt ??= s.time + PACK.huntEvery[0] * 0.6)) return;
  if (pack.some((u) => u.wild!.mode === 'hunt' || u.wild!.mode === 'guard' || u.wild!.mode === 'flee')) return;
  if (s.time < (site.data.rest ?? 0)) return;
  const prey = choosePrey(s, site);
  if (!prey) {
    site.data.hunt = s.time + 30;
    return;
  }
  site.data.hunt = s.time + PACK.huntEvery[0] + wrand(s) * (PACK.huntEvery[1] - PACK.huntEvery[0]);
  site.data.lost = 0;
  for (const u of pack) {
    u.wild!.mode = 'hunt';
    u.wild!.prey = prey.id;
    u.wild!.until = s.time + 45;
    u.retargetAt = s.time;
  }
  if (prey.faction !== BEAST_FACTION) warn(s, prey.faction, 'houndWarnAt', 45, `Ogary Zmierzchu wyszły z nory na łowy i gonią: ${unitName(s, prey.faction, prey.type)}. Samotne jednostki poza osadami są ich ofiarą.`, 'bad', prey.x, prey.y);
}

/** Ofiara obławy: najpierw bladorogi, a gdy ich brak, samotna jednostka poza ziemiami osad. */
function choosePrey(s: GameState, site: Site): Unit | null {
  const cx = site.x + 0.5, cy = site.y + 0.5;
  let best: Unit | null = null, bd = Infinity;
  const around = unitsWithin(s, cx, cy, PACK.huntR);
  for (const o of around) {
    if (o.type !== PALEHORN || o.faction !== BEAST_FACTION) continue;
    const d = dist(cx, cy, o.x, o.y);
    if (d < bd) (bd = d), (best = o);
  }
  if (best) return best;
  for (const o of around) {
    if (o.faction === BEAST_FACTION || !s.factions[o.faction]?.alive) continue;
    const def = UNITS[o.type];
    // sfora nie rzuca się na olbrzymy, bohaterów i ciężkie jednostki
    if (def.size >= 1.5 || def.hero || o.hp > 90 || def.tags.includes('siege')) continue;
    if (s.map.owner[Math.floor(o.y) * s.map.w + Math.floor(o.x)] >= 0) continue;
    if (unitsWithin(s, o.x, o.y, PACK.aloneR).some((m) => m !== o && m.faction === o.faction)) continue;
    const d = dist(cx, cy, o.x, o.y);
    if (d < bd) (bd = d), (best = o);
  }
  return best;
}

/** Psiarnia: przejęta, pusta nora daje oswojone ogary temu, kto ją trzyma. */
function kennel(s: GameState, site: Site): void {
  const owner = holderOf(site);
  if (owner < 0 || !resonates(s, site, owner)) return;
  const fl = s.factions[owner].flags;
  const key = `kennel${site.id}`;
  if (fl[key] === undefined) {
    fl[key] = s.time + 30;
    warn(s, owner, `kennelHello${site.id}`, 9999, 'Szczenięta w Norze pod Korzeniami przestają się chować. Wkrótce pierwszy oswojony Ogar Zmierzchu dołączy do ciebie.', 'good', site.x, site.y);
    return;
  }
  if (s.time < fl[key]) return;
  fl[key] = s.time + PACK.kennelEvery;
  if (s.units.filter((u) => u.faction === owner && u.type === HOUND && u.hp > 0).length >= PACK.kennelCap) return;
  if (commandUsed(s, owner) + UNITS[HOUND].pop > commandCap(s, owner)) {
    warn(s, owner, `kennelFull${site.id}`, 300, 'Oswojony ogar czeka w norze: brak miejsca w dowodzeniu.', 'info', site.x, site.y, false);
    return;
  }
  const p = ringSpot(s, site.x + 0.5, site.y + 0.5, 1, 2.5, false);
  if (!p) return;
  const u = spawnUnit(s, HOUND, owner, p[0] + 0.5, p[1] + 0.5);
  u.stance = 'defensive';
  if (isHuman(s, owner)) log(s, 'Oswojony Ogar Zmierzchu wychodzi z Nory pod Korzeniami i dołącza do twojego wojska.', 'good', site.x, site.y, false, [owner]);
}

// ---------------------------------------------------------------- gniazdo

function nest(s: GameState, site: Site, crawlers: Unit[]): void {
  emptyOrBack(s, site, crawlers, 'Bursztynowe Gniazdo opustoszało. Żyła jest wolna: kto ją obejmie, ten zbiera bursztyn.', 'W żwirze Bursztynowego Gniazda znowu coś się rusza. Wróciły Żwirołazy.');
}

/**
 * Wspólny cykl legowisk: gdy wszyscy mieszkańcy zginą, legowisko pustoszeje i można je przejąć.
 * Puste i przez nikogo nie trzymane legowisko zasiedla dzicz po kilku minutach, jeśli nikt nie stoi
 * w pobliżu, a pole nie należy do żadnej osady. Zwraca true, gdy legowisko jest teraz puste.
 */
function emptyOrBack(s: GameState, site: Site, list: Unit[], emptied: string, returned: string): boolean {
  if (site.data.ls === LAIR_OCCUPIED) {
    if (list.length) return false;
    site.data.ls = LAIR_EMPTY;
    site.data.back = s.time + (site.type === DEN ? PACK.back : NEST.back);
    tell(s, site.x, site.y, emptied, 'good');
    return true;
  }
  const back = site.type === DEN ? PACK.back : NEST.back;
  const h = site.hold;
  if (holderOf(site) >= 0 || (h && h.f >= 0)) {
    site.data.back = s.time + back;
    return true;
  }
  if (s.time < (site.data.back ?? 0)) return true;
  if (s.map.owner[site.y * s.map.w + site.x] >= 0) return true;
  if (unitsWithin(s, site.x + 0.5, site.y + 0.5, 8).some((o) => o.faction !== BEAST_FACTION)) return true;
  repopulate(s, site);
  site.data.ls = LAIR_OCCUPIED;
  delete site.data.back;
  tell(s, site.x, site.y, returned, 'bad');
  return false;
}

/** Mieszkańcy legowiska: przy tworzeniu świata stoją w nim, później nadchodzą z okolicy. */
export function repopulate(s: GameState, site: Site, atStart = false): void {
  const cx = site.x + 0.5, cy = site.y + 0.5;
  const place = (r0: number, r1: number): [number, number] => {
    const p = atStart ? ringSpot(s, cx, cy, r0, r1) : ringSpot(s, cx, cy, 6, 8);
    return p ? [p[0] + 0.5, p[1] + 0.5] : [cx, cy];
  };
  if (site.type === DEN) {
    const members: string[] = [...(site.data.mother ? [PACK_MOTHER] : []), ...Array(PACK.size).fill(HOUND)];
    for (const type of members) {
      const [x, y] = atStart ? denRest(s, site).map((v) => v + 0.5) : place(0, 0);
      const u = settle(s, site, type, x, y, atStart ? 'rest' : 'home');
      if (!atStart) { u.wild!.until = s.time + 30; setPath(s, u, site.x, site.y); }
    }
  } else if (site.type === PASTURE) {
    for (let k = 0; k < HERD.size; k++) {
      const [x, y] = place(0.8, 3);
      settle(s, site, PALEHORN, x, y, 'graze');
    }
  } else if (site.type === CRAG) {
    const u = settle(s, site, TROLL, cx, cy + 1, 'rest');
    u.guardX = cx;
    u.guardY = cy;
  } else if (site.type === GROVE) {
    settle(s, site, TREANT, cx, cy + 1, 'rooted').wild!.until = 0;
  } else if (site.type === AMBER || site.type === SNARE) {
    const type = site.type === AMBER ? CRAWLER : LURKER;
    const n = site.type === AMBER ? NEST.size : SNARE_RULES.size;
    for (let k = 0; k < n; k++) {
      // kryjówki rozstawione wokół miejsca; nowe pełzacze przekopują się prosto do nich
      const a = (k / n) * Math.PI * 2 + wrand(s) * 0.6, r = 1.4 + wrand(s) * 1.4;
      let x = Math.floor(cx + Math.cos(a) * r), y = Math.floor(cy + Math.sin(a) * r);
      if (!inMap(s, x, y) || !passable(s, x, y)) [x, y] = [site.x, site.y];
      const u = settle(s, site, type, x + 0.5, y + 0.5, 'buried');
      u.wild!.until = 0;
    }
  }
  site.data.n = s.units.filter((u) => u.wild?.home === site.id && u.hp > 0).length;
}

// ---------------------------------------------------------------- Omszały Tur

function aurochsReturn(s: GameState): void {
  if (s.units.some((u) => u.type === AUROCHS && u.hp > 0 && u.faction === BEAST_FACTION)) return;
  if (s.flags.aurochsNext === undefined || s.time < s.flags.aurochsNext) return;
  s.flags.aurochsNext = s.time + 120;
  const spot = wildEdge(s);
  if (!spot) return;
  const u = spawnUnit(s, AUROCHS, BEAST_FACTION, spot[0] + 0.5, spot[1] + 0.5);
  u.bound = true;
  u.stance = 'defensive';
  u.wild = { home: -1, mode: 'graze', until: s.time + 2 };
  delete s.flags.aurochsNext;
  for (const f of humanIds(s)) if (s.factions[f]?.alive) log(s, 'Ziemia drży pod ciężkimi krokami: na łąki wraca Omszały Tur.', 'info', undefined, undefined, false, [f]);
}

/** brzeg świata daleko od osad, na suchej łące albo w borze */
export function wildEdge(s: GameState): [number, number] | null {
  let best: [number, number] | null = null, bd = -1;
  for (let k = 0; k < 40; k++) {
    const side = Math.floor(wrand(s) * 4), t = wrand(s);
    const x = side === 0 ? 4 : side === 1 ? s.map.w - 5 : Math.floor(t * (s.map.w - 8)) + 4;
    const y = side === 2 ? 4 : side === 3 ? s.map.h - 5 : Math.floor(t * (s.map.h - 8)) + 4;
    if (!passable(s, x, y) || flooded(s, x, y)) continue;
    let near = Infinity;
    for (const st of s.settlements) near = Math.min(near, dist(st.x, st.y, x, y));
    if (near > bd) (bd = near), (best = [x, y]);
  }
  return best;
}

// ---------------------------------------------------------------- rany i śmierć

/** Rana dzikiego stworzenia (wołane z damage po odjęciu zdrowia). */
export function wildHurt(s: GameState, t: Unit, attacker: Unit | null, f: FactionId, dealt: number): void {
  if (t.type === LEVIATHAN) { leviathanHurt(s, f, dealt); return; }
  const w = t.wild;
  if (!w || t.faction !== BEAST_FACTION || dealt <= 0) return;
  const foe = f >= 0 && f !== BEAST_FACTION && s.factions[f] ? f : -1;
  if (t.type === AUROCHS) {
    if (foe < 0) return;
    const hits = (w.hits ??= {});
    hits[foe] = (hits[foe] ?? 0) + dealt;
    if (t.hp <= 0) return;
    const fresh = w.mode !== 'rage' || w.foe !== foe;
    w.mode = 'rage';
    w.foe = foe;
    w.until = s.time + AUROCHS_RULES.rage;
    t.retargetAt = 0;
    if (fresh) {
      warn(s, foe, 'aurochsWarnAt', 30, 'Omszały Tur jest rozjuszony! Szarżuje na twoje wojsko i zabudowania, dopóki nie ochłonie.', 'war', t.x, t.y);
      for (const h of humanIds(s)) if (h !== foe && sees(s, h, t.x, t.y)) log(s, `Omszały Tur szarżuje na: ${s.factions[foe].name}.`, 'info', t.x, t.y, false, [h]);
    }
    return;
  }
  if (t.type === PALEHORN) {
    t.retargetAt = 0;
    return;
  }
  if (t.type === TROLL || t.type === TREANT) {
    if (t.hp > 0) allyHurt(s, t, attacker, foe);
    return;
  }
  if (t.type !== HOUND && t.type !== PACK_MOTHER) return;
  const den = homeOf(s, t);
  if (!den || t.hp <= 0) return;
  const pack = s.units.filter((u) => u.wild?.home === den.id && u.hp > 0 && u.faction === BEAST_FACTION);
  const mother = pack.some((u) => u.type === PACK_MOTHER);
  const nearDen = dist(t.x, t.y, den.x + 0.5, den.y + 0.5) <= PACK.denR + 1;
  if (w.mode === 'guard') return;
  // zaczepieni przy norze bronią się całą sforą
  if (nearDen && attacker && foe >= 0 && dist(attacker.x, attacker.y, den.x + 0.5, den.y + 0.5) <= PACK.denR + 4) {
    for (const u of pack) { u.wild!.mode = 'guard'; u.wild!.prey = attacker.id; u.wild!.until = s.time + 30; }
    return;
  }
  if (w.mode === 'flee') return;
  // poza norą: ranny ogar albo stracony towarzysz łamie sforę, chyba że prowadzi ją Wadera
  if (!mother && (t.hp < UNITS[t.type].hp * 0.35 || den.data.lost)) {
    packFlee(s, den, pack);
    return;
  }
  if (attacker && foe >= 0 && (w.mode === 'home' || w.mode === 'rest')) {
    for (const u of pack) if (u.wild!.mode !== 'hunt' && dist(u.x, u.y, t.x, t.y) < 6) { u.wild!.mode = 'hunt'; u.wild!.prey = attacker.id; u.wild!.until = s.time + 20; }
  }
}

function packFlee(s: GameState, den: Site, pack: Unit[]): void {
  den.data.rest = s.time + PACK.rest;
  den.data.hunt = Math.max(den.data.hunt ?? 0, s.time + PACK.rest + 30);
  for (const u of pack) {
    if (u.order) orderUnit(s, u, null);
    u.autoTarget = null;
    delete u.wild!.prey;
    u.wild!.mode = 'flee';
    u.wild!.until = s.time + 20;
    setPath(s, u, den.x, den.y);
  }
}

/** Śmierć dzikiego stworzenia (wołane z killUnit). */
export function wildSlain(s: GameState, u: Unit, killer: FactionId | null): void {
  const w = u.wild;
  if (!w || u.faction !== BEAST_FACTION) return;
  const by = killer !== null && killer >= 0 && killer !== BEAST_FACTION && s.factions[killer] ? killer : -1;
  if (u.type === PALEHORN) {
    if (by < 0) return;
    s.factions[by].res.food += HERD.food;
    warn(s, by, 'huntLogAt', 20, `Upolowany bladoróg: +${HERD.food} żywności. Stado ucieka i wraca na swoje pastwisko.`, 'good', u.x, u.y, false);
    // myśliwi, którzy celowali w tę sztukę, biorą następną z tego samego stada
    const next = s.units.filter((o) => o !== u && o.hp > 0 && o.type === PALEHORN && o.wild?.home === w.home && dist(o.x, o.y, u.x, u.y) < 7)
      .sort((a, b) => dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y))[0];
    if (next) for (const h of s.units) if (h.faction === by && h.order?.kind === 'attack' && h.order.targetId === u.id) orderUnit(s, h, { kind: 'attack', targetId: next.id });
    return;
  }
  if (u.type === HOUND || u.type === PACK_MOTHER) {
    const den = homeOf(s, u);
    if (!den) return;
    if (w.mode !== 'guard') den.data.lost = 1;
    if (u.type === PACK_MOTHER) {
      den.data.mother = 0;
      tell(s, u.x, u.y, 'Stara Wadera pada. Sfora traci przewodniczkę i rozbiega się do nory.', 'good');
      chronicleEvent(s, by >= 0 ? `${says(s, by, 'zabija', 'zabijają')} Starą Waderę.` : 'Ginie Stara Wadera.', by >= 0 ? by : undefined);
      const pack = s.units.filter((o) => o !== u && o.wild?.home === den.id && o.hp > 0 && o.faction === BEAST_FACTION);
      if (pack.some((o) => o.wild!.mode !== 'guard')) packFlee(s, den, pack.filter((o) => o.wild!.mode !== 'guard'));
    }
    return;
  }
  if (u.type === AUROCHS) aurochsSlain(s, u, by);
  else if (u.type === TROLL || u.type === TREANT) allySlain(s, u, by);
}

/** Łup z Tura dla tych, którzy zadali mu co najmniej piątą część ran, według udziału. */
function aurochsSlain(s: GameState, u: Unit, by: FactionId): void {
  s.flags.aurochsNext = s.time + AUROCHS_RULES.respawn;
  const hits = Object.entries(u.wild!.hits ?? {}).map(([f, v]) => [Number(f), v] as const).filter(([f]) => s.factions[f]);
  const total = hits.reduce((a, [, v]) => a + v, 0);
  const shares = hits.filter(([, v]) => total > 0 && v / total >= SHARE_MIN);
  const sum = shares.reduce((a, [, v]) => a + v, 0);
  for (const [f, v] of shares) {
    const k = v / sum;
    const food = Math.round(AUROCHS_RULES.reward.food * k), mat = Math.round(AUROCHS_RULES.reward.mat * k);
    s.factions[f].res.food += food;
    s.factions[f].res.mat += mat;
    if (isHuman(s, f)) log(s, `Omszały Tur pada. Twój udział w polowaniu: ${Math.round((v / total) * 100)}%. Mięso i skóra: +${food} żywności, +${mat} materiałów.`, 'good', u.x, u.y, true, [f]);
  }
  for (const h of humanIds(s)) if (!shares.some(([f]) => f === h) && sees(s, h, u.x, u.y)) log(s, 'Omszały Tur pada. Łup biorą ci, którzy go powalili.', 'info', u.x, u.y, false, [h]);
  chronicleEvent(s, by >= 0 ? `${says(s, by, 'powala', 'powalają')} Omszałego Tura.` : 'Ginie Omszały Tur.', by >= 0 ? by : undefined);
}

/** stan legowiska dla Szklanych Sideł po wyborze w zdarzeniu */
export function breakSnare(site: Site): void {
  site.data.ls = LAIR_BROKEN;
}

