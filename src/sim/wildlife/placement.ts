// Rozmieszczenie życia między osadami w nowym świecie. Własne losowanie: reszta świata z tym samym
// ziarnem pozostaje taka sama jak bez dzikich stworzeń. Każdy człowiek ma podobny zestaw blisko siebie
// (pastwisko, nora, gniazdo), a rzadsze spotkania leżą między graczami, by o nie rywalizować.
import { B } from '../../content/biomes';
import { BEAST_FACTION } from '../../content/factions';
import { T, TERRAIN } from '../../content/terrain';
import { spawnUnit } from '../build';
import { Rng } from '../rng';
import type { GameState, Site } from '../types';
import { dist, rebuildIndex } from '../world';
import { repopulate } from './lairs';
import { AMBER, AUROCHS, CRAG, DEN, GROVE, LAIR_OCCUPIED, PASTURE, SNARE } from './state';

interface Home { x: number; y: number; human: boolean }

/** najmniejsze odstępy: od osad, od innych miejsc i między legowiskami */
const FROM_TOWN = 11, FROM_SITE = 6, BETWEEN = 9;

export function placeWildlife(s: GameState, seed: number, starts: Home[], onMain: (x: number, y: number) => boolean): void {
  s.flags.wildlife = 1;
  s.flags.wildSeed = (seed ^ 0x2b7e1516) | 0 || 1;
  const rng = new Rng((seed ^ 0x3d1f0a11) | 0 || 1);
  const { w, h, terrain, elev } = s.map;
  const homes = starts.filter((p) => p.human);
  if (!homes.length) return;
  const lairs: Site[] = [];
  const ok = (x: number, y: number, ters: number[], dry: number): boolean => {
    if (x < 4 || y < 4 || x >= w - 4 || y >= h - 4 || !onMain(x, y)) return false;
    const i = y * w + x;
    if (!ters.includes(terrain[i]) || elev[i] < dry || (s.map.habitat?.[i] ?? -1) >= 0) return false;
    if (s.settlements.some((p) => dist(p.x, p.y, x, y) < FROM_TOWN)) return false;
    if (s.sites.some((o) => dist(o.x, o.y, x, y) < (lairs.includes(o) ? BETWEEN : FROM_SITE))) return false;
    // legowisko da się obejść i otoczyć: wokół niego nie ma skał ani głębi
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!TERRAIN[terrain[(y + dy) * w + x + dx]].passable) return false;
    return true;
  };
  /** `around`: szukanie w kwadracie wokół punktu (wąski pierścień przy innym legowisku) zamiast na całej mapie */
  const spot = (ters: number[], dry: number, score: (x: number, y: number) => number, around?: [number, number, number]): [number, number] | null => {
    for (const d of [dry, dry - 0.04, dry - 0.08]) {
      let best: [number, number] | null = null, bs = -Infinity;
      for (let k = 0; k < 700; k++) {
        const x = around ? Math.max(4, Math.min(w - 5, rng.int(around[0] - around[2], around[0] + around[2]))) : rng.int(4, w - 5);
        const y = around ? Math.max(4, Math.min(h - 5, rng.int(around[1] - around[2], around[1] + around[2]))) : rng.int(4, h - 5);
        if (!ok(x, y, ters, d)) continue;
        const v = score(x, y);
        if (v === -Infinity) continue;
        const sc = v + rng.next() * 0.5;
        if (sc > bs) (bs = sc), (best = [x, y]);
      }
      if (best) return best;
    }
    return null;
  };
  const put = (type: string, ters: number[], dry: number, score: (x: number, y: number) => number, data: Record<string, number> = {}, around?: [number, number, number]): Site | null => {
    const p = spot(ters, dry, score, around);
    if (!p) return null;
    const site: Site = { id: s.nextId++, type, x: p[0], y: p[1], visited: false, data: { ls: LAIR_OCCUPIED, ...data }, hp: 0 };
    s.sites.push(site);
    lairs.push(site);
    return site;
  };
  const cx = w / 2, cy = h / 2;
  // odległość od własnej stolicy w zadanym przedziale, bliżej niej niż do innych ludzi, w stronę środka mapy
  const near = (home: Home, d0: number, d1: number) => (x: number, y: number) => {
    const d = dist(home.x, home.y, x, y);
    if (d < d0 || d > d1 || homes.some((o) => o !== home && dist(o.x, o.y, x, y) <= d)) return -Infinity;
    return -dist(x, y, cx, cy) * 0.1 - Math.abs(d - (d0 + d1) / 2) * 0.3;
  };
  // sporne: podobnie daleko od dwóch ludzi
  const between = (a: Home, b: Home, min: number, ratio = 1.15) => (x: number, y: number) => {
    const da = dist(a.x, a.y, x, y), db = dist(b.x, b.y, x, y);
    if (Math.min(da, db) < min || Math.max(da, db) / Math.min(da, db) > ratio) return -Infinity;
    return -dist(x, y, (a.x + b.x) / 2, (a.y + b.y) / 2) * 0.3 - Math.abs(da - db) * 0.4;
  };
  // dalej od jedynego człowieka (gra jednoosobowa)
  const far = (home: Home, d0: number, d1: number) => (x: number, y: number) => {
    const d = dist(home.x, home.y, x, y);
    if (d < d0 || d > d1) return -Infinity;
    return Math.min(...lairs.map((p) => dist(p.x, p.y, x, y)), 30) * 0.2 - Math.abs(d - (d0 + d1) / 2) * 0.2;
  };
  const MEADOW = [T.MEADOW], FOREST = [T.FOREST], HILLS = [T.HILLS];
  // bursztyn bywa też u stóp turni, gdy wzgórz brakuje
  const rocky = (x: number, y: number) => terrain[y * w + x] === T.HILLS || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => terrain[(y + dy) * w + x + dx] === T.MOUNT);
  /** łagodna preferencja odległości od innego miejsca (nora blisko pastwiska, na którym poluje) */
  const close = (site: Site | null, d: number) => (x: number, y: number) => site ? -Math.abs(dist(site.x, site.y, x, y) - d) * 0.6 : 0;
  // gdy w wąskim pasie brak terenu, pas się poszerza: każdy człowiek ma swój zestaw
  // `strict`: warunek `where` obowiązuje także na suchej ziemi z przemalowanym terenem
  const putNear = (type: string, ters: number[][], dry: number, home: Home, d0: number, d1: number, pull = (_x: number, _y: number) => 0, where = (_x: number, _y: number) => true, around?: [number, number, number], strict = false): Site | null => {
    for (const kind of ters)
      for (const [a, b] of [[0, 0], [-2, 5], [-3, 11]]) {
        const site = put(type, kind, dry, (x, y) => { const v = where(x, y) ? near(home, d0 + a, d1 + b)(x, y) : -Infinity; return v === -Infinity ? v : v + pull(x, y); }, {}, around);
        if (site) return site;
      }
    // brak właściwego terenu w zasięgu: legowisko powstaje na suchej ziemi, a jego otoczenie przybiera właściwy teren
    const site = put(type, [T.MEADOW, T.FOREST, T.HILLS, T.LOW], dry, (x, y) => (!strict || where(x, y) ? near(home, d0 - 2, d1 + 5)(x, y) : -Infinity), {}, around);
    if (site) paint(s, site, rng);
    return site;
  };
  /** sporne miejsce: najpierw ściśle po równo, potem z luźniejszym warunkiem */
  const putBetween = (type: string, ters: number[], dry: number, a: Home, b: Home, min: number, pull = (_x: number, _y: number) => 0, data: Record<string, number> = {}, around?: [number, number, number]): Site | null => {
    for (const ratio of [1.15, 1.3, 1.6]) {
      const site = put(type, ters, dry, (x, y) => { const v = between(a, b, min, ratio)(x, y); return v === -Infinity ? v : v + pull(x, y); }, data, around);
      if (site) return site;
    }
    return null;
  };
  /** pastwisko przy norze na dowolnej suchej ziemi, która zamienia się w wydeptaną łąkę */
  const herdNear = (den: Site): Site | null => {
    const herd = put(PASTURE, [T.MEADOW, T.LOW, T.FOREST, T.HILLS], 0.45, (x, y) => {
      const d = dist(den.x, den.y, x, y);
      return d > 12 ? -Infinity : -Math.abs(d - 10);
    }, {}, [den.x, den.y, 12]);
    if (herd) paint(s, herd, rng);
    return herd;
  };
  for (const home of homes) {
    const den = putNear(DEN, [FOREST], 0.5, home, 15, 25);
    // pastwisko niedaleko nory: sfora ma w zasięgu łowów własne stado (łąk jest więcej niż boru)
    const huntable = (x: number, y: number) => !den || dist(den.x, den.y, x, y) <= 12;
    const herd = den ? putNear(PASTURE, [MEADOW, [T.MEADOW, T.LOW]], 0.47, home, 10, 16, close(den, 10), huntable, [den.x, den.y, 12], true) ?? herdNear(den) : null;
    if (!herd) putNear(PASTURE, [MEADOW, [T.MEADOW, T.LOW]], 0.47, home, 10, 16);
    putNear(AMBER, [HILLS, [T.HILLS, T.MEADOW, T.FOREST]], 0.5, home, 16, 27, undefined, rocky);
  }
  const pairs: [Home, Home][] = [];
  for (let a = 0; a < homes.length; a++) for (let b = a + 1; b < homes.length; b++) pairs.push([homes[a], homes[b]]);
  pairs.sort((p, q) => dist(p[0].x, p[0].y, p[1].x, p[1].y) - dist(q[0].x, q[0].y, q[1].x, q[1].y));
  const contested = pairs.slice(0, Math.max(1, homes.length - 1));
  let mother = false;
  for (const [a, b] of contested) {
    const lair = !mother ? putBetween(DEN, FOREST, 0.5, a, b, 15, undefined, { mother: 1 }) : null;
    if (lair) mother = true;
    // stado sporne w zasięgu łowów sfory z Waderą, a gdy łąki brak, choć w jej pobliżu
    const inReach = (x: number, y: number) => !lair || (dist(lair.x, lair.y, x, y) >= 7 && dist(lair.x, lair.y, x, y) <= 11.5) ? close(lair, 9)(x, y) * 2.5 : -Infinity;
    const reach: [number, number, number] | undefined = lair ? [lair.x, lair.y, 12] : undefined;
    if (!putBetween(PASTURE, MEADOW, 0.47, a, b, 13, inReach, {}, reach) && !putBetween(PASTURE, [T.MEADOW, T.LOW], 0.45, a, b, 12, inReach, {}, reach) && !lair)
      putBetween(PASTURE, MEADOW, 0.47, a, b, 13);
  }
  if (homes.length === 1) {
    const home = homes[0];
    const lair = put(DEN, FOREST, 0.5, far(home, 26, 42), { mother: 1 });
    put(PASTURE, MEADOW, 0.47, (x, y) => { const v = far(home, 22, 44)(x, y); return v === -Infinity ? v : v + close(lair, 9)(x, y) * 2.5; });
    put(AMBER, HILLS, 0.5, far(home, 26, 42));
  }
  // każda sfora ma stado w zasięgu łowów: brakujące pastwisko powstaje przy norze, na wydeptanej łące
  for (const den of lairs.filter((x) => x.type === DEN)) if (!lairs.some((p) => p.type === PASTURE && dist(p.x, p.y, den.x, den.y) <= 12)) herdNear(den);
  // Szklane Sidła: jedno na świat, na szkliwie, a gdy go brak, na łące, którą szkło zalewa wokół sideł
  const [ca, cb] = contested[0] ?? [homes[0], homes[0]];
  const snare = homes.length > 1
    ? putBetween(SNARE, [T.GLASS], 0.45, ca, cb, 18) ?? putBetween(SNARE, [T.MEADOW, T.FOREST], 0.47, ca, cb, 18)
    : put(SNARE, [T.GLASS], 0.45, far(homes[0], 24, 40)) ?? put(SNARE, [T.MEADOW, T.FOREST], 0.47, far(homes[0], 24, 40)) ?? put(SNARE, [T.MEADOW, T.FOREST, T.HILLS], 0.45, far(homes[0], 18, 60));
  if (snare) glaze(s, snare.x, snare.y, rng);
  for (const site of lairs) repopulate(s, site, true);
  // Omszały Tur: jeden na świat, na łąkach z dala od ludzi
  const tur = spot([T.MEADOW, T.FOREST], 0.47, homes.length > 1 ? between(ca, cb, 18, 1.3) : far(homes[0], 20, 36))
    ?? spot([T.MEADOW, T.FOREST, T.LOW], 0.42, (x, y) => Math.min(...homes.map((p) => dist(p.x, p.y, x, y))) >= 18 ? 0 : -Infinity);
  if (tur) {
    const u = spawnUnit(s, AUROCHS, BEAST_FACTION, tur[0] + 0.5, tur[1] + 0.5);
    u.bound = true;
    u.stance = 'defensive';
    u.wild = { home: -1, mode: 'graze', until: 5 };
  }
  // Istoty do pozyskania: Głazowisko na rubieży kamiennych wyżyn i Śpiący Gaj na skraju Starego Boru.
  // Stoją poza ziemiami społeczności (habitat), ale tuż przy nich; sporne między ludźmi i z dala od każdego z nich.
  const FAR_HUMAN = 18;
  const awayFromHumans = (x: number, y: number) => homes.every((p) => dist(p.x, p.y, x, y) >= FAR_HUMAN);
  /** pola skraju krajobrazu `biome`: poza nim, 2–`r1` pól od jego brzegu, z odległością od brzegu */
  const rimOf = (biome: number, r1: number): Map<number, number> => {
    const out = new Map<number, number>();
    const hab = s.map.habitat;
    if (!hab) return out;
    const R = Math.ceil(r1);
    for (let i = 0; i < hab.length; i++) {
      if (hab[i] !== biome) continue;
      const bx = i % w, by = (i - bx) / w;
      for (let dy = -R; dy <= R; dy++)
        for (let dx = -R; dx <= R; dx++) {
          const x = bx + dx, y = by + dy, d = Math.hypot(dx, dy);
          if (x < 4 || y < 4 || x >= w - 4 || y >= h - 4 || d > r1) continue;
          const j = y * w + x;
          if (hab[j] >= 0) continue;
          const was = out.get(j);
          if (was === undefined || d < was) out.set(j, d);
        }
    }
    for (const [j, d] of out) if (d < 2) out.delete(j);
    return out;
  };
  const putAt = (type: string, x: number, y: number): Site => {
    const site: Site = { id: s.nextId++, type, x, y, visited: false, data: { ls: LAIR_OCCUPIED }, hp: 0 };
    s.sites.push(site);
    lairs.push(site);
    return site;
  };
  /** najlepsze pole skraju: właściwy teren, z dala od ludzi, z oceną `share` (podział między ludzi) */
  const onRim = (type: string, rimMap: Map<number, number>, ters: number[][], share: ((x: number, y: number) => number) | null, where: (x: number, y: number) => boolean): Site | null => {
    for (const kind of ters)
      for (const dry of [0.5, 0.46, 0.42]) {
        let best: [number, number] | null = null, bs = -Infinity;
        for (const [j, d] of rimMap) {
          const x = j % w, y = (j - x) / w;
          if (!where(x, y) || !awayFromHumans(x, y) || !ok(x, y, kind, dry)) continue;
          const v = share ? share(x, y) : 0;
          if (v === -Infinity) continue;
          const sc = v - Math.abs(d - 3.5) * 0.5 + rng.next() * 0.5;
          if (sc > bs) (bs = sc), (best = [x, y]);
        }
        if (best) return putAt(type, best[0], best[1]);
      }
    return null;
  };
  /** poza skrajem: zwykły teren z dala od ludzi (siedlisko dostaje wtedy własny teren wokół) */
  const offRim = (type: string, ters: number[][], share: (x: number, y: number) => number): Site | null => {
    for (const kind of ters) {
      const p = put(type, kind, 0.5, (x, y) => (awayFromHumans(x, y) ? share(x, y) : -Infinity));
      if (p) return p;
    }
    return null;
  };
  /**
   * Kolejność: skraj krajobrazu po równo między parą ludzi; gdy go brak, uczciwy podział ważniejszy
   * od skraju (miejsce na zwykłym terenie po równo); potem skraj bez podziału i wreszcie cokolwiek daleko od ludzi.
   */
  const placeAlly = (type: string, biome: number, ters: number[][], r1: number, pair: [Home, Home] | null, where = (_x: number, _y: number) => true): Site | null => {
    const rimMap = rimOf(biome, r1);
    const duel = !!pair && pair[0] !== pair[1];
    const fair = (ratio: number) => (duel ? between(pair![0], pair![1], FAR_HUMAN, ratio) : far(homes[0], 20, 46));
    for (const ratio of duel ? [1.3, 1.6, 2.2] : [0]) {
      const site = onRim(type, rimMap, ters, fair(ratio), where) ?? onRim(type, rimMap, ters, fair(ratio), () => true);
      if (site) return site;
    }
    if (duel) for (const ratio of [1.3, 1.6]) { const site = offRim(type, ters, fair(ratio)); if (site) return site; }
    return onRim(type, rimMap, ters, null, () => true) ?? offRim(type, ters, duel ? fair(2.2) : far(homes[0], 18, 60)) ?? offRim(type, ters, () => 0);
  };
  const pairsFor = homes.length > 1 ? contested.slice(0, homes.length >= 3 ? 2 : 1) : [null];
  for (const pair of pairsFor) {
    const cragSite = placeAlly(CRAG, B.HIGHLANDS, [HILLS, [T.HILLS, T.MEADOW, T.FOREST]], 7, pair, rocky);
    if (cragSite) { allyGround(s, cragSite, T.HILLS, rng); repopulate(s, cragSite, true); }
    const groveSite = placeAlly(GROVE, B.ELDERWOOD, [FOREST, [T.FOREST, T.MEADOW]], 6, pair);
    if (groveSite) { allyGround(s, groveSite, T.FOREST, rng); repopulate(s, groveSite, true); }
  }
  // legowiska (i wcześniej postawione Strażnice) trafiają do indeksu: stworzenia od pierwszej chwili znają swój dom
  rebuildIndex(s);
}

/** Teren legowiska tam, gdzie go brakowało: kępa boru wokół nory, skaliste wzgórze pod gniazdem, łąka pastwiska. */
function paint(s: GameState, site: Site, rng: Rng): void {
  const { w, terrain } = s.map;
  const want = site.type === DEN ? T.FOREST : site.type === AMBER ? T.HILLS : T.MEADOW;
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const x = site.x + dx, y = site.y + dy, d = Math.hypot(dx, dy);
      if (x < 1 || y < 1 || x >= s.map.w - 1 || y >= s.map.h - 1 || d > 2.3 || (d > 1.2 && rng.next() < 0.45)) continue;
      const i = y * w + x;
      if (terrain[i] === T.MEADOW || terrain[i] === T.FOREST || terrain[i] === T.LOW || terrain[i] === T.HILLS) terrain[i] = want;
    }
}

/**
 * Teren siedliska istoty: kamienie wokół Głazowiska, krąg boru wokół polany Śpiącego Gaju.
 * Nie zmienia ziem społeczności (habitat) ani pól pod samym miejscem i przed nim.
 */
function allyGround(s: GameState, site: Site, want: number, rng: Rng): void {
  const { w, terrain } = s.map;
  for (let dy = -3; dy <= 3; dy++)
    for (let dx = -3; dx <= 3; dx++) {
      const x = site.x + dx, y = site.y + dy, d = Math.hypot(dx, dy);
      if (x < 1 || y < 1 || x >= s.map.w - 1 || y >= s.map.h - 1 || (s.map.habitat?.[y * w + x] ?? -1) >= 0) continue;
      // środek i pole przed miejscem zostają przejezdne: tam siedzi troll albo śpi drzewiec
      if (d < 1.2 || (dx === 0 && dy === 1)) {
        if (want === T.FOREST && terrain[y * w + x] === T.FOREST) terrain[y * w + x] = T.MEADOW;
        continue;
      }
      if (d > 2.9 || (d > 1.9 && rng.next() < 0.5)) continue;
      const i = y * w + x;
      if (terrain[i] === T.MEADOW || terrain[i] === T.FOREST || terrain[i] === T.LOW || terrain[i] === T.HILLS) terrain[i] = want;
    }
}

/** szkliwo wokół sideł: plama zastygłego szkła, która nie zamyka przejść */
function glaze(s: GameState, x: number, y: number, rng: Rng): void {
  const { w, terrain } = s.map;
  for (let dy = -3; dy <= 3; dy++)
    for (let dx = -3; dx <= 3; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 1 || yy < 1 || xx >= s.map.w - 1 || yy >= s.map.h - 1) continue;
      const d = Math.hypot(dx, dy);
      if (d > 3.2 || (d > 1.6 && rng.next() < (d - 1.6) / 2)) continue;
      const i = yy * w + xx;
      if (terrain[i] === T.MEADOW || terrain[i] === T.FOREST || terrain[i] === T.LOW) terrain[i] = T.GLASS;
    }
}
