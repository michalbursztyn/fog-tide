// Zachowanie dzikich stworzeń w każdym kroku symulacji. Wywoływane z updateUnits dla jednostek
// z polem `wild`; zwraca true, gdy stworzenie zostało w pełni obsłużone (wtedy zwykła logika walki
// jednostki nie działa). Zwraca false, gdy stworzenie ma rozkaz ataku na wroga: pościg i ciosy
// prowadzi wtedy zwykła logika jednostek, a to moduł pilnuje smyczy (krąg legowiska, zasięg łowów).
import { BEAST_FACTION } from '../../content/factions';
import { AUROCHS_RULES, HERD, NEST, PACK, SNARE_RULES, TREANT as TREANT_RULES, TROLL as TROLL_RULES } from '../../content/wildlife';
import { T } from '../../content/terrain';
import { UNITS } from '../../content/units';
import type { GameState, Site, Unit } from '../types';
import { damage, moveAlong, orderUnit, setPath, unitsWithin } from '../units';
import { derived, dist, emit, flooded, hostile, inMap, passable } from '../world';
import { AUROCHS, CRAWLER, HOUND, LURKER, PACK_MOTHER, PALEHORN, TREANT, TROLL, wildPassive, wrand, type WildState } from './state';

export function homeOf(s: GameState, u: Unit): Site | null {
  const id = u.wild?.home ?? -1;
  if (id < 0) return null;
  const t = derived(s).byId.get(id) as Site | undefined;
  return t && 'visited' in t ? t : null;
}

/** uzbrojona jednostka cywilizacji (nie stwór, nie cywil) */
function armed(o: Unit): boolean {
  return o.faction !== BEAST_FACTION && o.hp > 0 && UNITS[o.type].dmg > 0;
}

/** obcy, którego stworzenie może zaatakować w swoim kręgu */
function intruder(s: GameState, o: Unit): boolean {
  return o.hp > 0 && o.faction !== BEAST_FACTION && hostile(s, BEAST_FACTION, o.faction);
}

/** pole przejezdne i suche (stworzenia nie wchodzą same w mgłę) */
function dryTile(s: GameState, x: number, y: number): boolean {
  return inMap(s, x, y) && passable(s, x, y) && !flooded(s, x, y);
}

/** losowy suchy punkt w promieniu wokół środka; null, gdy nie ma miejsca */
function spotNear(s: GameState, cx: number, cy: number, r: number): [number, number] | null {
  for (let t = 0; t < 8; t++) {
    const a = wrand(s) * Math.PI * 2, d = r * Math.sqrt(wrand(s));
    const x = Math.floor(cx + Math.cos(a) * d), y = Math.floor(cy + Math.sin(a) * d);
    if (dryTile(s, x, y)) return [x, y];
  }
  return null;
}

/** legowisko ogara: pole przed wejściem do nory (z przodu rysunku, żeby sfora nie znikała za pniem) */
export function denRest(s: GameState, den: Site): [number, number] {
  for (let t = 0; t < 8; t++) {
    const x = den.x + Math.floor(wrand(s) * 3) - 1, y = den.y + 1 + Math.floor(wrand(s) * 2);
    if (dryTile(s, x, y)) return [x, y];
  }
  return [den.x, den.y];
}

function walk(s: GameState, u: Unit, dt: number, pace = 1): boolean {
  return moveAlong(s, u, dt * pace);
}

function setMode(u: Unit, mode: WildState['mode'], until: number): void {
  const w = u.wild!;
  w.mode = mode;
  w.until = until;
}

/** Bezpośrednie ugryzienie (stwory nie są sobie wrogami, więc zwykły atak ich nie obejmuje). */
function bite(s: GameState, u: Unit, t: Unit, dt: number, mult = 1): void {
  u.cooldown -= dt;
  if (u.cooldown > 0) return;
  const def = UNITS[u.type];
  u.cooldown = def.cooldown;
  const dd = Math.hypot(t.x - u.x, t.y - u.y) || 1;
  emit({ kind: 'swing', id: u.id, dx: (t.x - u.x) / dd, dy: (t.y - u.y) / dd });
  damage(s, u, BEAST_FACTION, t, def.dmg * mult * (0.85 + wrand(s) * 0.3));
}

/** podejście do ruchomego celu: nowa trasa najwyżej co pół sekundy */
function approach(s: GameState, u: Unit, x: number, y: number, dt: number, pace = 1): void {
  if (s.time >= u.retargetAt || u.pathIdx >= u.path.length) {
    u.retargetAt = s.time + 0.5;
    setPath(s, u, x, y);
  }
  walk(s, u, dt, pace);
}

/** Rozkaz ataku prowadzony zwykłą logiką jednostki; stworzenie nie szuka wtedy samo innych celów. */
function strike(s: GameState, u: Unit, t: Unit): false {
  if (u.order?.kind !== 'attack' || u.order.targetId !== t.id) orderUnit(s, u, { kind: 'attack', targetId: t.id });
  u.autoTarget = null;
  u.retargetAt = Math.max(u.retargetAt, s.time + 0.5);
  return false;
}

function release(s: GameState, u: Unit): void {
  if (u.order) orderUnit(s, u, null);
  u.autoTarget = null;
}

export function wildControl(s: GameState, u: Unit, dt: number): boolean {
  // drzewiec (także oswojony) ma własny cykl korzeni
  if (u.type === TREANT) return treant(s, u, dt);
  if (u.faction !== BEAST_FACTION) return false;
  switch (u.type) {
    case PALEHORN: return herd(s, u, dt);
    case HOUND:
    case PACK_MOTHER: return pack(s, u, dt);
    case CRAWLER: return burrower(s, u, dt, NEST.ringR, NEST.leash, NEST.rebury, false);
    case LURKER: return burrower(s, u, dt, SNARE_RULES.trigR, SNARE_RULES.leash, SNARE_RULES.rehide, true);
    case AUROCHS: return aurochs(s, u, dt);
    case TROLL: return troll(s, u, dt);
  }
  return false;
}

// ---------------------------------------------------------------- stado

/** Najbliższe zagrożenie dla bladoroga: uzbrojony oddział albo ogar. */
function herdThreat(s: GameState, u: Unit): Unit | null {
  let best: Unit | null = null, bd = Infinity;
  for (const o of unitsWithin(s, u.x, u.y, HERD.houndFleeR)) {
    const d = dist(u.x, u.y, o.x, o.y);
    // ogar na łowach płoszy z daleka, odpoczywający przy norze dopiero z bliska (stado pasie się w pobliżu nory)
    const hound = o.type === HOUND || o.type === PACK_MOTHER;
    const hunting = hound && (o.faction !== BEAST_FACTION || o.wild?.mode === 'hunt' || o.wild?.mode === 'guard');
    // stojący oddział stado omija i płoszy się dopiero tuż przy nim; nadchodzący płoszy z daleka
    const coming = o.pathIdx < o.path.length || !!o.order;
    const scary = (armed(o) && d <= (coming ? HERD.fleeR : HERD.calmR)) || hunting || (hound && d <= HERD.fleeR);
    if (scary && d < bd) (bd = d), (best = o);
  }
  return best;
}

/** Ucieczka od punktu: w przeciwną stronę, z odchyleniem, gdy droga zamknięta. */
function fleeFrom(s: GameState, u: Unit, fx: number, fy: number, far = 7): boolean {
  let ax = u.x - fx, ay = u.y - fy;
  const len = Math.hypot(ax, ay) || 1;
  ax /= len; ay /= len;
  for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
    const c = Math.cos(turn), sn = Math.sin(turn);
    const dx = ax * c - ay * sn, dy = ax * sn + ay * c;
    const x = Math.floor(u.x + dx * far), y = Math.floor(u.y + dy * far);
    if (dryTile(s, x, y) && setPath(s, u, x, y)) return true;
  }
  return false;
}

function herd(s: GameState, u: Unit, dt: number): boolean {
  const w = u.wild!;
  release(s, u);
  const home = homeOf(s, u);
  if (s.time >= u.retargetAt) {
    u.retargetAt = s.time + 0.4 + (u.id % 5) * 0.03;
    const threat = herdThreat(s, u);
    const wet = flooded(s, Math.floor(u.x), Math.floor(u.y));
    if (threat || (wet && w.mode !== 'flee')) {
      const [fx, fy] = threat ? [threat.x, threat.y] : [u.x + (wrand(s) - 0.5), u.y + (wrand(s) - 0.5)];
      if (w.mode !== 'flee' || s.time >= w.until - 2.5) {
        if (fleeFrom(s, u, fx, fy)) setMode(u, 'flee', s.time + 4);
        // panika udziela się całemu stadu w pobliżu
        if (threat) for (const o of unitsWithin(s, u.x, u.y, 5)) {
          if (o === u || o.type !== PALEHORN || !o.wild || o.wild.mode === 'flee' || o.faction !== BEAST_FACTION) continue;
          if (fleeFrom(s, o, fx, fy)) { o.wild.mode = 'flee'; o.wild.until = s.time + 4; o.retargetAt = s.time + 0.6; }
        }
      }
    }
  }
  if (w.mode === 'flee') {
    // długa ucieczka męczy: zmęczony bladoróg zwalnia i sfora go dopada
    w.tire = (w.tire ?? 0) + dt;
    walk(s, u, dt, w.tire > HERD.stamina ? HERD.tiredPace : 1);
    if (s.time >= w.until) {
      setMode(u, 'home', s.time + 20);
      const p = home ? spotNear(s, home.x + 0.5, home.y + 0.5, HERD.grazeR) : null;
      if (p) setPath(s, u, p[0], p[1]);
    }
    return true;
  }
  if (w.tire !== undefined && (w.tire -= dt * 0.5) <= 0) delete w.tire;
  if (w.mode === 'home') {
    if (!walk(s, u, dt, 0.6) || s.time >= w.until) setMode(u, 'graze', s.time + 2 + wrand(s) * 4);
    return true;
  }
  // wypas: krótkie, powolne przejścia i długie postoje z łbem przy ziemi
  if (u.pathIdx < u.path.length) {
    walk(s, u, dt, 0.32);
    return true;
  }
  if (s.time >= w.until) {
    const cx = home ? home.x + 0.5 : u.x, cy = home ? home.y + 0.5 : u.y;
    const p = spotNear(s, cx, cy, HERD.grazeR);
    if (p) setPath(s, u, p[0], p[1]);
    w.mode = 'graze';
    w.until = s.time + 6 + wrand(s) * 9;
  }
  return true;
}

// ---------------------------------------------------------------- sfora

function pack(s: GameState, u: Unit, dt: number): boolean {
  const w = u.wild!;
  const den = homeOf(s, u);
  if (!den) return roamless(s, u, dt);
  const dx = den.x + 0.5, dy = den.y + 0.5;
  // obrona nory: intruz w kręgu nory budzi całą sforę (także w drodze powrotnej)
  if (w.mode === 'rest' || w.mode === 'home' || w.mode === 'graze') {
    if (s.time >= u.retargetAt) {
      u.retargetAt = s.time + 0.5 + (u.id % 4) * 0.04;
      let foe: Unit | null = null, fd = Infinity;
      for (const o of unitsWithin(s, dx, dy, PACK.denR)) {
        if (!intruder(s, o) || wildPassive(o)) continue;
        const d = dist(u.x, u.y, o.x, o.y);
        if (d < fd) (fd = d), (foe = o);
      }
      if (foe) {
        for (const o of s.units) if (o.wild?.home === den.id && o.hp > 0 && o.faction === BEAST_FACTION) { o.wild.mode = 'guard'; o.wild.prey = foe.id; o.wild.until = s.time + 30; }
      }
    }
  }
  if (w.mode === 'guard') {
    const foe = w.prey !== undefined ? (derived(s).byId.get(w.prey) as Unit | undefined) : undefined;
    if (!foe || foe.hp <= 0 || !('type' in foe) || dist(foe.x, foe.y, dx, dy) > PACK.denR + 3 || dist(u.x, u.y, dx, dy) > PACK.denR + 4) {
      // intruz padł albo odszedł: następny w kręgu, inaczej powrót
      release(s, u);
      const next = unitsWithin(s, dx, dy, PACK.denR).find((o) => intruder(s, o) && !wildPassive(o));
      if (next) { w.prey = next.id; return strike(s, u, next); }
      setMode(u, 'home', s.time + 15);
      delete w.prey;
      setPath(s, u, den.x, den.y);
      return true;
    }
    return strike(s, u, foe);
  }
  if (w.mode === 'hunt') {
    const prey = w.prey !== undefined ? (derived(s).byId.get(w.prey) as Unit | undefined) : undefined;
    // obława ma swój czas: ofiara, która ucieka dość długo albo wyjdzie z łowiska, jest bezpieczna
    if (!prey || prey.hp <= 0 || !('type' in prey) || dist(prey.x, prey.y, dx, dy) > PACK.chaseR || s.time >= w.until) {
      release(s, u);
      delete w.prey;
      setMode(u, 'home', s.time + 25);
      setPath(s, u, den.x, den.y);
      return true;
    }
    if (prey.faction === BEAST_FACTION) {
      release(s, u);
      // kłapnięcia w biegu: sfora nie przystaje, tylko dopada ofiarę z kilku stron
      if (dist(u.x, u.y, prey.x, prey.y) <= 1.3) bite(s, u, prey, dt, PACK.bite);
      approach(s, u, prey.x, prey.y, dt, PACK.sprint);
      return true;
    }
    return strike(s, u, prey);
  }
  if (w.mode === 'flee' || w.mode === 'home') {
    release(s, u);
    const moving = walk(s, u, dt);
    if (!moving) {
      if (dist(u.x, u.y, dx, dy) > 2 && s.time < w.until) setPath(s, u, den.x, den.y);
      else setMode(u, 'rest', s.time + 4 + wrand(s) * 6);
    }
    return true;
  }
  // odpoczynek: krótkie kręcenie się przy norze, potem leżenie
  release(s, u);
  if (u.pathIdx < u.path.length) {
    walk(s, u, dt, 0.4);
    return true;
  }
  if (s.time >= w.until) {
    const p = denRest(s, den);
    setPath(s, u, p[0], p[1]);
    setMode(u, 'rest', s.time + 7 + wrand(s) * 10);
  }
  // w norze rany się goją
  u.hp = Math.min(UNITS[u.type].hp, u.hp + 0.6 * dt);
  return true;
}

/** stworzenie bez domu (np. po zniszczeniu legowiska): krąży i nie zaczepia */
function roamless(s: GameState, u: Unit, dt: number): boolean {
  release(s, u);
  if (u.pathIdx < u.path.length) { walk(s, u, dt, 0.5); return true; }
  if (s.time >= u.wild!.until) {
    const p = spotNear(s, u.x, u.y, 5);
    if (p) setPath(s, u, p[0], p[1]);
    u.wild!.until = s.time + 8 + wrand(s) * 8;
  }
  return true;
}

// ---------------------------------------------------------------- zakopani: Żwirołazy i Odłamniki

/**
 * Pełzacz śpi zakopany (niewidoczny, nie da się go zaatakować), budzi się, gdy obcy wejdzie w krąg,
 * broni kręgu na smyczy i po chwili spokoju zakopuje się znowu. Odłamnik reaguje tylko na kogoś tuż obok
 * siebie, zadaje mocny pierwszy cios i chowa się potem w innym miejscu przy sidłach.
 */
function burrower(s: GameState, u: Unit, dt: number, ring: number, leash: number, calm: number, ambush: boolean): boolean {
  const w = u.wild!;
  const home = homeOf(s, u);
  const hx = home ? home.x + 0.5 : u.guardX, hy = home ? home.y + 0.5 : u.guardY;
  // pełzacze bronią kręgu gniazda; odłamnik pilnuje własnego otoczenia
  const cx = ambush ? u.x : hx, cy = ambush ? u.y : hy;
  const findFoe = (r: number): Unit | null => {
    let best: Unit | null = null, bd = Infinity;
    for (const o of unitsWithin(s, cx, cy, r)) {
      if (!intruder(s, o) || wildPassive(o)) continue;
      const d = dist(u.x, u.y, o.x, o.y);
      if (d < bd) (bd = d), (best = o);
    }
    return best;
  };
  if (w.mode === 'buried') {
    release(s, u);
    u.hp = Math.min(UNITS[u.type].hp, u.hp + 1.5 * dt);
    if (s.time >= u.retargetAt) {
      u.retargetAt = s.time + 0.35 + (u.id % 3) * 0.05;
      const foe = findFoe(ring);
      if (foe) {
        // całe gniazdo budzi się naraz; zasadzka odłamnika jest pojedyncza
        const kin = ambush || !home ? [u] : s.units.filter((o) => o.wild?.home === home.id && o.hp > 0 && o.wild.mode === 'buried' && o.faction === BEAST_FACTION);
        for (const o of kin) { o.wild!.mode = 'rise'; o.wild!.until = s.time + (ambush ? 0.5 : 1.1); o.wild!.prey = foe.id; }
      }
    }
    return true;
  }
  if (w.mode === 'rise') {
    release(s, u);
    if (s.time < w.until) return true;
    w.mode = 'guard';
    w.until = s.time + calm;
    if (ambush) {
      // pierwszy cios spod szkła: odłamki rozpryskują się wokół
      const foe = w.prey !== undefined ? (derived(s).byId.get(w.prey) as Unit | undefined) : undefined;
      if (foe && foe.hp > 0 && 'type' in foe && dist(u.x, u.y, foe.x, foe.y) <= SNARE_RULES.trigR + 0.6) {
        emit({ kind: 'burst', x: u.x, y: u.y, radius: 1.2 });
        u.cooldown = 0;
        bite(s, u, foe, 0, SNARE_RULES.firstStrike);
      }
    }
  }
  // walka w kręgu na smyczy
  const off = dist(u.x, u.y, hx, hy);
  const foe = off <= leash ? findFoe(ambush ? leash : ring + 1) : null;
  if (foe && dist(foe.x, foe.y, hx, hy) <= leash) {
    w.until = s.time + calm;
    w.prey = foe.id;
    return strike(s, u, foe);
  }
  release(s, u);
  if (w.mode === 'guard') {
    // spokój: powrót na swoje miejsce (odłamnik wybiera nowe) i zakopanie po chwili
    if (s.time >= w.until) {
      const spot = ambush ? spotNear(s, hx, hy, 3) ?? [Math.floor(u.guardX), Math.floor(u.guardY)] : [Math.floor(u.guardX), Math.floor(u.guardY)];
      if (ambush) { u.guardX = spot[0] + 0.5; u.guardY = spot[1] + 0.5; }
      setPath(s, u, spot[0], spot[1]);
      setMode(u, 'home', s.time + 20);
      delete w.prey;
    } else if (off > ring) {
      if (u.pathIdx >= u.path.length) setPath(s, u, hx, hy);
      walk(s, u, dt);
    }
    return true;
  }
  // powrót do kryjówki
  if (!walk(s, u, dt, 0.8) || s.time >= w.until) {
    if (dist(u.x, u.y, u.guardX, u.guardY) < 1.2 || s.time >= w.until) setMode(u, 'buried', 0);
  }
  return true;
}

// ---------------------------------------------------------------- Omszały Tur

function aurochs(s: GameState, u: Unit, dt: number): boolean {
  const w = u.wild!;
  if (w.mode === 'rage') {
    if (s.time >= w.until || w.foe === undefined || !s.factions[w.foe]?.alive) {
      // ochłonął: odchodzi w spokoju
      release(s, u);
      delete w.foe;
      delete w.prey;
      setMode(u, 'graze', s.time + 3);
      const p = spotNear(s, u.x, u.y, 10);
      if (p) setPath(s, u, p[0], p[1]);
      return true;
    }
    if (s.time >= u.retargetAt || !u.order) {
      u.retargetAt = s.time + 0.6;
      const t = rageTarget(s, u, w.foe);
      if (t) {
        if (u.order?.kind !== 'attack' || u.order.targetId !== t.id) orderUnit(s, u, { kind: 'attack', targetId: t.id });
        u.autoTarget = null;
        return false;
      }
      release(s, u);
    }
    if (u.order) return false;
    walk(s, u, dt);
    return true;
  }
  release(s, u);
  u.hp = Math.min(UNITS[u.type].hp, u.hp + 1 * dt);
  if (u.pathIdx < u.path.length) {
    walk(s, u, dt, AUROCHS_RULES.walk);
    return true;
  }
  if (s.time >= w.until) {
    // spokojna wędrówka po suchych łąkach i skrajach boru, z dala od osad
    for (let t = 0; t < 6; t++) {
      const p = spotNear(s, u.x, u.y, 9);
      if (!p) break;
      if (s.settlements.some((st) => dist(st.x, st.y, p[0], p[1]) < 8)) continue;
      setPath(s, u, p[0], p[1]);
      break;
    }
    setMode(u, 'graze', s.time + 14 + wrand(s) * 18);
  }
  return true;
}

/** cel szarży: najbliższe wojsko winnej cywilizacji, a bez niego jej zabudowania i osady w pobliżu */
function rageTarget(s: GameState, u: Unit, foe: number): { id: number } | null {
  let best: { id: number } | null = null, bd = Infinity;
  for (const o of unitsWithin(s, u.x, u.y, 9)) {
    if (o.faction !== foe || o.hp <= 0) continue;
    const d = dist(u.x, u.y, o.x, o.y);
    if (d < bd) (bd = d), (best = o);
  }
  if (best) return best;
  for (const b of s.buildings) {
    if (b.faction !== foe || b.type === 'hearth') continue;
    const d = dist(u.x, u.y, b.x + 0.5, b.y + 0.5);
    if (d < 6 && d < bd) (bd = d), (best = b);
  }
  for (const st of s.settlements) {
    if (st.faction !== foe) continue;
    const d = dist(u.x, u.y, st.x + 0.5, st.y + 0.5);
    if (d < 6 && d < bd) (bd = d), (best = st);
  }
  return best;
}

// ---------------------------------------------------------------- Troll Głazownik (dziki)

/**
 * Troll siedzi przy Głazowisku i nikogo nie zaczepia. Rozjuszony (rana albo tłum wojska w kręgu,
 * sim/wildlife/allies) bije wojsko winnej cywilizacji na smyczy wokół miejsca gniewu i wraca po chwili spokoju.
 */
function troll(s: GameState, u: Unit, dt: number): boolean {
  const w = u.wild!;
  const home = homeOf(s, u);
  if (w.mode === 'guard') {
    let foe: Unit | null = null, fd = Infinity;
    if (w.foe !== undefined && dist(u.x, u.y, u.guardX, u.guardY) <= TROLL_RULES.leash + 1) {
      for (const o of unitsWithin(s, u.guardX, u.guardY, TROLL_RULES.leash)) {
        if (o.faction !== w.foe || o.hp <= 0) continue;
        const d = dist(u.x, u.y, o.x, o.y);
        if (d < fd) (fd = d), (foe = o);
      }
    }
    if (foe) {
      w.until = Math.max(w.until, s.time + TROLL_RULES.calm);
      return strike(s, u, foe);
    }
    release(s, u);
    if (s.time >= w.until) {
      delete w.foe;
      delete w.prey;
      setMode(u, 'home', s.time + 60);
      if (home) {
        u.guardX = home.x + 0.5;
        u.guardY = home.y + 0.5;
        setPath(s, u, home.x, home.y + 1);
      }
      return true;
    }
    if (dist(u.x, u.y, u.guardX, u.guardY) > 1.5) {
      if (u.pathIdx >= u.path.length) setPath(s, u, u.guardX, u.guardY);
      walk(s, u, dt);
    }
    return true;
  }
  if (!home) return roamless(s, u, dt);
  release(s, u);
  if (w.mode === 'home') {
    if (!walk(s, u, dt, 0.8)) {
      if (dist(u.x, u.y, home.x + 0.5, home.y + 1.5) > 2.5 && s.time < w.until) setPath(s, u, home.x, home.y + 1);
      else setMode(u, 'rest', s.time + 10 + wrand(s) * 10);
    }
    return true;
  }
  // odpoczynek: troll siedzi na kamieniach przy Głazowisku i goi rany; nie chodzi w kółko
  // (przechadzki bez celu nic nie dawały grze, a w pomiarach wyraźnie podnosiły koszt symulacji)
  if (w.mode !== 'rest') setMode(u, 'rest', s.time + 5);
  u.hp = Math.min(UNITS[u.type].hp, u.hp + 1.2 * dt);
  if (u.pathIdx < u.path.length) walk(s, u, dt, 0.8);
  return true;
}

// ---------------------------------------------------------------- Drzewiec

/** żyzna ziemia, w którą drzewiec zapuszcza korzenie (nie wzgórza, turnie ani szkliwo) */
export function rootable(s: GameState, x: number, y: number): boolean {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (!inMap(s, tx, ty) || flooded(s, tx, ty)) return false;
  const t = s.map.terrain[ty * s.map.w + tx];
  return t === T.MEADOW || t === T.FOREST || t === T.LOW;
}

/** Chwyt korzeni: cios w najbliższego wybranego w zasięgu korzeni. Zwraca true, gdy drzewiec uderzył. */
function rootLash(s: GameState, u: Unit, dt: number, pick: (o: Unit) => boolean, forced?: Unit | null): boolean {
  u.cooldown = Math.max(0, u.cooldown - dt);
  if (u.cooldown > 0) return false;
  let t: Unit | null = forced && forced.hp > 0 && dist(u.x, u.y, forced.x, forced.y) <= TREANT_RULES.reach ? forced : null;
  if (!t) {
    let bd = Infinity;
    for (const o of unitsWithin(s, u.x, u.y, TREANT_RULES.reach)) {
      if (o === u || o.hp <= 0 || !pick(o)) continue;
      const d = dist(u.x, u.y, o.x, o.y);
      if (d < bd) (bd = d), (t = o);
    }
  }
  if (!t) return false;
  const def = UNITS[u.type];
  u.cooldown = def.cooldown;
  const dd = Math.hypot(t.x - u.x, t.y - u.y) || 1;
  emit({ kind: 'swing', id: u.id, dx: (t.x - u.x) / dd, dy: (t.y - u.y) / dd });
  damage(s, u, u.faction, t, def.dmg * (0.9 + wrand(s) * 0.2));
  return true;
}

/**
 * Drzewiec. Dziki śpi wrośnięty przy Śpiącym Gaju, a zraniony bije korzeniami tych, którzy go zranili.
 * Oswojony chodzi jak zwykła jednostka; po krótkim postoju na żyznej ziemi zapuszcza korzenie
 * i wtedy stoi w miejscu, bije korzeniami wrogów w zasięgu i przyjmuje mniej ran (sim/wildlife/allies).
 * Każdy rozkaz ruchu najpierw wyrywa korzenie, a to trwa i odsłania drzewca.
 */
function treant(s: GameState, u: Unit, dt: number): boolean {
  const w = u.wild!;
  if (u.faction === BEAST_FACTION) return wildTreant(s, u, dt);
  const moving = !!u.order || u.pathIdx < u.path.length;
  if (w.mode === 'rooted') {
    u.autoTarget = null;
    let aim: Unit | null = null;
    if (u.order?.kind === 'attack') {
      const t = derived(s).byId.get(u.order.targetId);
      // cel już padł: rozkaz wygasa, korzenie zostają
      if (!t || ('hp' in t && t.hp <= 0)) orderUnit(s, u, null);
      // cel w zasięgu korzeni: chwyt bez wyrywania korzeni
      else if ('path' in t && dist(u.x, u.y, t.x, t.y) <= TREANT_RULES.reach) aim = t;
    }
    if (u.order && !aim) {
      setMode(u, 'uproot', s.time + TREANT_RULES.uproot);
      return true;
    }
    if (!u.order && u.pathIdx < u.path.length) {
      u.path = [];
      u.pathIdx = 0;
    }
    rootLash(s, u, dt, (t) => hostile(s, u.faction, t.faction) && !wildPassive(t), aim);
    return true;
  }
  if (w.mode === 'uproot') {
    if (s.time < w.until) return true;
    setMode(u, 'graze', s.time + TREANT_RULES.settle);
    return false;
  }
  if (w.mode === 'rooting') {
    // korzenie jeszcze płytko: rozkaz ruchu przerywa zakorzenianie od razu
    if (moving) {
      setMode(u, 'graze', s.time + TREANT_RULES.settle);
      return false;
    }
    if (s.time >= w.until) setMode(u, 'rooted', 0);
    return true;
  }
  if (w.mode !== 'graze') setMode(u, 'graze', s.time + TREANT_RULES.settle);
  if (moving || u.autoTarget !== null) {
    w.until = s.time + TREANT_RULES.settle;
    return false;
  }
  if (s.time >= w.until) {
    if (rootable(s, u.x, u.y)) {
      setMode(u, 'rooting', s.time + TREANT_RULES.root);
      return true;
    }
    w.until = s.time + 2;
  }
  return false;
}

function wildTreant(s: GameState, u: Unit, dt: number): boolean {
  const w = u.wild!;
  release(s, u);
  if (w.mode === 'guard') {
    rootLash(s, u, dt, (o) => o.faction === w.foe);
    if (s.time >= w.until) {
      delete w.foe;
      setMode(u, 'rooted', 0);
    }
    return true;
  }
  if (w.mode === 'home') {
    // drzewiec, który odszedł od gracza, wraca do gaju i zasypia
    if (!walk(s, u, dt)) {
      const home = homeOf(s, u);
      if (home && dist(u.x, u.y, home.x + 0.5, home.y + 1.5) > 2 && s.time < w.until) setPath(s, u, home.x, home.y + 1);
      else setMode(u, 'rooted', 0);
    }
    return true;
  }
  if (w.mode !== 'rooted') setMode(u, 'rooted', 0);
  return true;
}
