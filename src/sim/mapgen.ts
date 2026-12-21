import { PLAYER_COLORS } from '../content/players';
// Generowanie nowego świata: teren, frakcje, miejsca do odkrycia.
import { FACTION_ORDER, FACTIONS, BEAST_FACTION, AI_FACTIONS } from '../content/factions';
import { DEFAULT_RACE, RACE_RULES, RACES } from '../content/races';
import { seedFactionStories } from './factions/stories';
import { seedHomelands, placeHomelandGrove } from './factions/homelands';
import { SITE_ORDER, SITES } from '../content/sites';
import { T, TERRAIN } from '../content/terrain';
import { createSettlement, makeBuilding, placeBuilding, recomputeTerritory, spawnUnit } from './build';
import { fbm } from './noise';
import { Rng } from './rng';
import { genFlavor, genPeak, TIDE_LOW } from './tide';
import type { Faction, GameState } from './types';
import { derived, dist } from './world';
import { exploredFor, humanIds, isHuman } from './player';
import { placeWildlife } from './wildlife/index';
import { placeDeposits } from './mines-placement';

/** Domyślny kwadrat: około 110% powierzchni poprzedniej mapy 102 × 102. */
export const MAP_W = 107;
export const MAP_H = 107;
/** powierzchnia, do której odnosimy liczbę miejsc do odkrycia (dawna mapa 112 × 80) */
const SITE_AREA = 112 * 80;
/** Starsze miejsca są średnio 2,5 raza rzadsze. Siedliska i Strażnice mają własne reguły. */
const SITE_DENSITY = 1 / 2.5;
/** stolica i jej rdzeń stoją wyżej niż najwyższy Wielki Przypływ (bez Rdzenia Oka) */
export const START_DRY = 0.555;
/** ile rozstawień startów porównujemy */
const START_ATTEMPTS = 16;
/** 9: władza, ziemie według poziomu i Strażnice (flaga realm); 8: pięć społeczności; dawne światy zachowują swoje zasady. */
export const SAVE_VERSION = 9;
/** najstarszy zapis, który potrafimy wczytać (migrujemy go do bieżącego) */
export const MIN_SAVE_VERSION = 2;

/** ustawienia świata z ekranu nowej gry (singleplayer); brak = świat jak dotąd */
export interface WorldOptions {
  /** rozmiar mapy w polach */
  size?: { w: number; h: number };
  /** progi percentylowe terenów: głębia, niziny, łąki i las, wzgórza (reszta to góry) */
  bands?: [number, number, number, number];
  /** frakcje AI, które biorą udział w partii (domyślnie pięć społeczności SI) */
  rivals?: number[];
}

export interface MultiplayerOptions {
  names: string[];
  aiCount: number;
  /** rasa każdego gracza (content/races.ts); brak lub nieznana = Ludzie */
  races?: string[];
  /**
   * Wyłącznie dla testów i narzędzi odtwarzających starsze sesje: człowiek grający Grzybnią ('spore')
   * albo Szklanymi ('glass'), jak przed wprowadzeniem ras. Serwer i interfejs nigdy tego nie przekazują.
   */
  legacyCultures?: string[];
}

/** najwięcej placówek obok stolicy społeczności (nowe światy); losowanie daje 0, 1 albo 2 */
const OUTPOSTS: Record<string, number> = { orcs: 1, dwarves: 1, elves: 1, glass: 2, spore: 2 };

/**
 * Społeczności SI różnej wielkości: przy stolicy 0–2 placówki, 7–12 pól od niej, z dala od stolic
 * graczy i innych siedzib. Własne losowanie, żeby reszta świata z tym samym ziarnem się nie zmieniła.
 */
function planOutposts(s: GameState, seed: number, homes: { x: number; y: number; faction: number }[], onMain: (x: number, y: number) => boolean): { x: number; y: number; faction: number }[] {
  const rng = new Rng((seed ^ 0x0f7a55e1) | 0 || 1);
  const { w, h, terrain, elev } = s.map;
  const out: { x: number; y: number; faction: number }[] = [];
  for (const home of homes) {
    const f = s.factions[home.faction];
    if (!f.ai || !FACTIONS[f.defId].homeland) continue;
    const roll = rng.next();
    const n = Math.min(OUTPOSTS[f.defId] ?? 0, roll < 0.3 ? 0 : roll < 0.75 ? 1 : 2);
    for (let k = 0; k < n; k++) {
      let best: [number, number] | null = null, bs = -Infinity;
      for (let t = 0; t < 300; t++) {
        const a = rng.next() * Math.PI * 2, d = 7 + rng.next() * 5;
        const x = Math.round(home.x + Math.cos(a) * d), y = Math.round(home.y + Math.sin(a) * d);
        if (x < 4 || y < 4 || x >= w - 4 || y >= h - 4 || !onMain(x, y)) continue;
        const i = y * w + x;
        if (!TERRAIN[terrain[i]].buildable || elev[i] < 0.46) continue;
        if (homes.some((p) => p.faction !== home.faction && dist(p.x, p.y, x, y) < (s.factions[p.faction].ai ? 14 : 18))) continue;
        if (out.some((o) => dist(o.x, o.y, x, y) < 7)) continue;
        // najchętniej tam, gdzie wokół jest ląd pod zabudowę
        let land = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (TERRAIN[terrain[(y + dy) * w + x + dx]]?.buildable) land++;
        const sc = land - Math.abs(d - 9) * 0.5 + rng.next();
        if (sc > bs) (bs = sc), (best = [x, y]);
      }
      if (best) out.push({ x: best[0], y: best[1], faction: home.faction });
    }
  }
  return out;
}

/** Strażnica nie stanie bliżej niż tyle pól od żadnej stolicy ani od innej Strażnicy. */
const STRONGHOLD_HOME = 13;
const STRONGHOLD_GAP = 15;

/**
 * Opuszczone Strażnice: po jednej bliżej każdego gracza (14–22 pól od stolicy, bliżej niego niż rywali)
 * i sporne między sąsiednimi graczami, mniej więcej w połowie drogi (dwie przy dwóch graczach).
 * W grze jednoosobowej dwie dalsze.
 * Stoją na suchej, przejezdnej ziemi poza krajobrazami siedzib SI, najchętniej na wzgórzach.
 * Własne losowanie: reszta świata z tym samym ziarnem pozostaje taka jak przed Strażnicami.
 */
function placeStrongholds(s: GameState, seed: number, starts: { x: number; y: number; human: boolean }[], onMain: (x: number, y: number) => boolean): void {
  const rng = new Rng((seed ^ 0x51a7c0de) | 0 || 1);
  const { w, h, terrain, elev } = s.map;
  const homes = starts.filter((p) => p.human);
  if (!homes.length) return;
  const placed: { x: number; y: number }[] = [];
  const ok = (x: number, y: number, dry: number): boolean => {
    if (x < 4 || y < 4 || x >= w - 4 || y >= h - 4 || !onMain(x, y)) return false;
    const i = y * w + x;
    if (!([T.MEADOW, T.HILLS, T.FOREST] as number[]).includes(terrain[i]) || elev[i] < dry || (s.map.habitat?.[i] ?? -1) >= 0) return false;
    if (s.settlements.some((p) => dist(p.x, p.y, x, y) < STRONGHOLD_HOME)) return false;
    if (s.sites.some((o) => dist(o.x, o.y, x, y) < 6) || placed.some((o) => dist(o.x, o.y, x, y) < STRONGHOLD_GAP)) return false;
    // wokół wieży da się stanąć i podejść z każdej strony
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!TERRAIN[terrain[(y + dy) * w + x + dx]].passable) return false;
    return true;
  };
  const put = (score: (x: number, y: number) => number): void => {
    for (const dry of [START_DRY, 0.5, 0.45]) {
      let best: [number, number] | null = null;
      let bs = -Infinity;
      for (let k = 0; k < 900; k++) {
        const x = rng.int(4, w - 5), y = rng.int(4, h - 5);
        if (!ok(x, y, dry)) continue;
        const v = score(x, y);
        if (v === -Infinity) continue;
        const sc = v + (terrain[y * w + x] === T.HILLS ? 3 : 0) + rng.next() * 0.5;
        if (sc > bs) (bs = sc), (best = [x, y]);
      }
      if (best) {
        placed.push({ x: best[0], y: best[1] });
        s.sites.push({ id: s.nextId++, type: 'watchtower', x: best[0], y: best[1], visited: false, data: {}, hp: 0 });
        return;
      }
    }
  };
  const cx = w / 2, cy = h / 2;
  // bliższa Strażnica każdego gracza, w stronę środka mapy
  for (const home of homes) put((x, y) => {
    const d = dist(home.x, home.y, x, y);
    if (d < 14 || d > 22 || homes.some((o) => o !== home && dist(o.x, o.y, x, y) <= d)) return -Infinity;
    return -dist(x, y, cx, cy) * 0.15 - Math.abs(d - 17);
  });
  // sporne: w połowie drogi między sąsiednimi graczami
  const pairs: [typeof homes[number], typeof homes[number]][] = [];
  for (let a = 0; a < homes.length; a++) for (let b = a + 1; b < homes.length; b++) pairs.push([homes[a], homes[b]]);
  pairs.sort((p, q) => dist(p[0].x, p[0].y, p[1].x, p[1].y) - dist(q[0].x, q[0].y, q[1].x, q[1].y));
  // dwóch graczy dzieli dwie sporne Strażnice, większa partia po jednej na parę najbliższych sąsiadów
  const contested = homes.length === 2 ? [pairs[0], pairs[0]] : pairs.slice(0, homes.length);
  for (const [a, b] of contested) put((x, y) => {
    const da = dist(a.x, a.y, x, y), db = dist(b.x, b.y, x, y);
    if (Math.min(da, db) < 15 || Math.max(da, db) / Math.min(da, db) > 1.3) return -Infinity;
    return -dist(x, y, (a.x + b.x) / 2, (a.y + b.y) / 2);
  });
  // gra jednoosobowa: dwie dalsze Strażnice w różnych kierunkach
  if (homes.length === 1) for (let k = 0; k < 2; k++) put((x, y) => {
    const d = dist(homes[0].x, homes[0].y, x, y);
    if (d < 24 || d > 42) return -Infinity;
    return Math.min(...placed.map((p) => dist(p.x, p.y, x, y))) * 0.3 - Math.abs(d - 30) * 0.2;
  });
}

/**
 * Nowy świat. Rasa gracza (options.races w multiplayerze, ustawiana po utworzeniu w singleplayerze)
 * nie wpływa na losowanie: każda rasa gra definicją RACE_RULES i dostaje ten sam start.
 */
export function createWorld(seed: number, difficulty = 1, options?: MultiplayerOptions, world?: WorldOptions, playerRace?: string): GameState {
  const soloRace = DEFAULT_RACE;
  void playerRace; // dawne wywołania narzędzi pozostają zgodne; nowe partie są ludzkie.
  const rng = new Rng(seed);
  const w = world?.size?.w ?? (options && options.names.length > 2 ? 144 : MAP_W);
  const h = world?.size?.h ?? (options && options.names.length > 2 ? 104 : MAP_H);
  const n = w * h;

  // --- wysokość i wilgotność
  const raw = new Float32Array(n);
  const moist = new Float32Array(n);
  const glassN = new Float32Array(n);
  const s1 = rng.int(1, 1e6);
  const s2 = rng.int(1, 1e6);
  const s3 = rng.int(1, 1e6);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const nx = (x / w - 0.5) * 2;
      const ny = (y / h - 0.5) * 2;
      const edge = Math.max(Math.abs(nx), Math.abs(ny));
      const radial = Math.hypot(nx * 0.9, ny);
      let e = fbm(x / 26, y / 26, s1, 5);
      e += 0.35 - radial * radial * 0.28 - Math.pow(Math.max(0, edge - 0.82), 2) * 6;
      raw[i] = e;
      moist[i] = fbm(x / 18 + 50, y / 18, s2, 4);
      glassN[i] = fbm(x / 9, y / 9, s3, 3);
    }
  // percentylowe wyrównanie: przewidywalne proporcje terenów
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => raw[a] - raw[b]);
  const elev = new Array<number>(n);
  const [bDeep, bLow, bMid, bHills] = world?.bands ?? [0.22, 0.36, 0.85, 0.95];
  const bands: [number, number, number][] = [
    [bDeep, 0.05, 0.3],
    [bLow, 0.3, 0.42],
    [bMid, 0.42, 0.66],
    [bHills, 0.66, 0.78],
    [1.0, 0.78, 1.0],
  ];
  order.forEach((i, rank) => {
    const r = rank / n;
    let lo = 0;
    for (const [top, a, b] of bands) {
      if (r <= top) {
        elev[i] = a + ((r - lo) / (top - lo)) * (b - a);
        break;
      }
      lo = top;
    }
  });

  const terrain = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const e = elev[i];
    let t: number;
    if (e < 0.3) t = T.DEEP;
    else if (e < 0.42) t = T.LOW;
    else if (e < 0.66) t = moist[i] > 0.53 ? T.FOREST : T.MEADOW;
    else if (e < 0.78) t = T.HILLS;
    else t = T.MOUNT;
    if (e > 0.45 && e < 0.66 && glassN[i] > 0.75) t = T.GLASS;
    terrain[i] = t;
  }

  // --- największy ląd
  const comp = new Int32Array(n).fill(-1);
  let bestComp = -1;
  let bestSize = 0;
  let cid = 0;
  for (let i = 0; i < n; i++) {
    if (comp[i] >= 0 || !TERRAIN[terrain[i]].passable) continue;
    const stack = [i];
    comp[i] = cid;
    let size = 0;
    while (stack.length) {
      const c = stack.pop()!;
      size++;
      const cx = c % w;
      const cy = (c / w) | 0;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (comp[ni] < 0 && TERRAIN[terrain[ni]].passable) {
          comp[ni] = cid;
          stack.push(ni);
        }
      }
    }
    if (size > bestSize) {
      bestSize = size;
      bestComp = cid;
    }
    cid++;
  }
  const onMain = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && comp[y * w + x] === bestComp;

  const s: GameState = {
    version: SAVE_VERSION,
    seed,
    time: 0,
    rng: rng.int(1, 2 ** 30),
    nextId: 1,
    map: {
      w,
      h,
      terrain,
      elev: elev.map((e) => Math.round(e * 1000) / 1000),
      silt: new Array(n).fill(0),
      owner: new Array(n).fill(-1),
      creep: new Array(n).fill(-1),
      explored: new Array(n).fill(0),
      cut: new Array(n).fill(0),
      habitat: new Array(n).fill(-1),
    },
    factions: [],
    settlements: [],
    buildings: [],
    units: [],
    sites: [],
    tide: { level: TIDE_LOW, clock: 0, cycle: 0, peaks: [], calmUntil: 0, wasFlooded: new Array(n).fill(0), flavors: [] },
    events: [],
    log: [],
    outcome: null,
    objectives: [],
    flags: { difficulty, worldFactions: 1, factionStories: 1, realm: 1, retiredCaravans: 1, retiredRites: 1, preciseTicks: 1, works: 1, frontierBeasts: 1 },
  };
  for (let c = 0; c < 4; c++) {
    s.tide.peaks.push(genPeak(s, c));
    s.tide.flavors.push(genFlavor(s, c));
  }

  const makeFaction = (defId: string, id: number): Faction => {
    const def = FACTIONS[defId];
    const f: Faction = {
      id,
      defId,
      name: defId === RACE_RULES ? RACES[soloRace].name : def.name,
      res: { food: 70, mat: 70, ess: 0 },
      alive: true,
      discoveries: [],
      flags: {},
      truce: {},
      peace: {},
      opinion: {},
      diploCooldown: {},
      ai: def.ai
        ? { thinkAt: 3 + id, attackAt: (560 + rng.next() * 160) / difficulty, attacks: 0, targetSettlementId: null, lastExpand: 0, sporeAt: 90, demandAt: 360 + rng.next() * 200, expedition: null, diploAt: 60 }
        : null,
      stats: { unitsLost: 0, kills: 0, captured: 0 },
    };
    if (defId === RACE_RULES) f.race = soloRace;
    return f;
  };
  FACTION_ORDER.forEach((defId, id) => s.factions.push(makeFaction(defId, id)));

  if (options) {
    const humans = [0];
    const race = (_i: number) => DEFAULT_RACE;
    const legacy = (i: number) => (['spore', 'glass'].includes(options.legacyCultures?.[i] ?? '') ? options.legacyCultures![i] : null);
    const template = structuredClone(s.factions[0]);
    const assign = (f: Faction, i: number) => {
      const old = legacy(i);
      f.defId = old ?? RACE_RULES;
      if (old) delete f.race;
      else f.race = race(i);
    };
    s.factions[0].name = options.names[0];
    assign(s.factions[0], 0);
    for (let i = 1; i < options.names.length; i++) {
      const id = s.factions.length;
      const f: Faction = { ...structuredClone(template), id, name: options.names[i] };
      assign(f, i);
      s.factions.push(f);
      humans.push(id);
    }
    s.multiplayer = { humans, players: {} };
    const colors=PLAYER_COLORS.map(c=>parseInt(c.slice(1),16));
    for (let i=0;i<humans.length;i++) {const f=s.factions[humans[i]]; f.color=colors[i]; f.css='#'+colors[i].toString(16).padStart(6,'0');}
    for (const f of humans) s.multiplayer.players[f] = {
      explored: f === 0 ? s.map.explored : new Array(n).fill(0), objectives: [], flags: {}, outcome: null,
    };

  }
  for (const key of AI_FACTIONS.slice(2)) s.factions.push(makeFaction(key, s.factions.length));
  const rivals = s.factions.filter(f => !!f.ai);
  if (options) for (const [index, f] of rivals.entries()) if (index >= options.aiCount) { f.alive = false; f.ai = null; }
  if (world?.rivals) for (const f of rivals.map(f => f.id)) if (!world.rivals.includes(f)) { s.factions[f].alive = false; s.factions[f].ai = null; }
  const active = [...humanIds(s), ...rivals.filter(f => f.alive).map(f => f.id)];

  // --- miejsca startowe
  // Stolica stoi na suchym rdzeniu, którego nie zaleje nawet Wielki Przypływ, ma w zasięgu ziemię pod
  // pola, las i trochę nizin (mgła zostawia na nich muł), a głębia, z której wychodzą Mgławce, jest
  // dalej niż kilka pól. Mgła dalej zalewa okoliczne niziny. Starty rozstawiamy możliwie daleko od
  // siebie i tak, by różniły się układem, a nie szansami: z kilku prób wybieramy tę z największą
  // najmniejszą odległością i najmniejszym rozrzutem jakości.
  const DRY = START_DRY;
  const survey = (x: number, y: number) => {
    let land = 0, dry = 0, core = 0, coreDry = 0, farm = 0, wood = 0, low = 0, deep = 9;
    for (let dy = -6; dy <= 6; dy++)
      for (let dx = -6; dx <= 6; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const i = yy * w + xx, d = Math.hypot(dx, dy), t = terrain[i];
        if (t === T.DEEP) deep = Math.min(deep, d);
        if (d > 5 || !onMain(xx, yy)) continue;
        land++;
        if (elev[i] > DRY) dry++;
        if (d <= 2.5) (core++, elev[i] > DRY && coreDry++);
        if (t === T.MEADOW || t === T.GLASS) farm++;
        if (t === T.LOW) low++;
        if (t === T.FOREST || t === T.HILLS) wood++;
      }
    return { land, dry: dry / Math.max(1, land), core: coreDry / Math.max(1, core), farm, wood, low, deep };
  };
  const cands: { x: number; y: number; q: number; ok: boolean }[] = [];
  for (let t = 0; t < 1500; t++) {
    const x = rng.int(8, w - 9);
    const y = rng.int(8, h - 9);
    const ter = terrain[y * w + x];
    if (!onMain(x, y) || (ter !== T.MEADOW && ter !== T.FOREST) || elev[y * w + x] < 0.46) continue;
    const v = survey(x, y);
    const q = v.land * 0.1 + v.dry * 25 + v.core * 20 + Math.min(v.farm, 22) * 0.6 + Math.min(v.wood, 16) * 0.8 + Math.min(v.low, 10) * 0.4 + v.deep * 1.2;
    const ok = elev[y * w + x] > DRY && v.core >= 0.75 && v.dry >= 0.5 && v.farm >= 10 && v.wood >= 6 && v.deep >= 5.5 && v.land >= 70;
    cands.push({ x, y, q, ok });
  }
  cands.sort((a, b) => b.q - a.q);
  // dobre miejsca spełniają wszystkie warunki; na nietypowej mapie bierzemy po prostu najlepsze
  let good = cands.filter((c) => c.ok);
  if (good.length < active.length * 6) good = cands.slice(0, Math.max(30, Math.floor(cands.length * 0.25)));

  let starts: { x: number; y: number; q: number }[] = [];
  let bestScore = -Infinity;
  for (let attempt = 0; attempt < START_ATTEMPTS; attempt++) {
    const pick: { x: number; y: number; q: number }[] = [rng.pick(good)];
    for (let k = 1; k < active.length; k++) {
      let best = good[0];
      let bd = -1;
      for (const c of good) {
        const md = Math.min(...pick.map((p) => dist(p.x, p.y, c.x, c.y)));
        // przy podobnej odległości lepsze miejsce
        const sc = md + c.q * 0.15;
        if (sc > bd) (bd = sc), (best = c);
      }
      pick.push(best);
    }
    let minD = Infinity;
    for (let a = 0; a < pick.length; a++) for (let b = a + 1; b < pick.length; b++) minD = Math.min(minD, dist(pick[a].x, pick[a].y, pick[b].x, pick[b].y));
    const qs = pick.map((p) => p.q);
    const score = (pick.length > 1 ? minD : 0) - (Math.max(...qs) - Math.min(...qs)) * 1.5;
    if (score > bestScore) (bestScore = score), (starts = pick);
  }

  // Szklani kształtują ziemię wokół siebie (AI i ludzie tej kultury)
  for (let slot = 0; slot < active.length; slot++) {
  const gs: { x: number; y: number } | undefined = s.factions[active[slot]].defId === 'glass' ? starts[slot] : undefined;
  if (!gs) continue;
  for (let dy = -5; dy <= 5; dy++)
    for (let dx = -5; dx <= 5; dx++) {
      const x: number = gs.x + dx;
      const y: number = gs.y + dy;
      if (!onMain(x, y) || dist(x, y, gs.x, gs.y) > 5 || rng.next() < 0.45) continue;
      const i = y * w + x;
      if (terrain[i] === T.MEADOW || terrain[i] === T.FOREST) terrain[i] = T.GLASS;
    }

  }
  // Społeczności SI różnej wielkości: placówki wybieramy przed krajobrazem, który je obejmie.
  const homesAll = starts.map((p, slot) => ({ ...p, faction: active[slot] }));
  const outposts = planOutposts(s, seed, homesAll, onMain);
  seedHomelands(s, homesAll, outposts);
  // --- osady startowe
  starts.forEach((p, slot) => {
    const f = active[slot];
    if (options && isHuman(s,f)) {
      let prepared=0;
      for (let dy=-2;dy<=2&&prepared<2;dy++) for(let dx=-2;dx<=2&&prepared<2;dx++) {
        if(Math.max(Math.abs(dx),Math.abs(dy))!==2||!onMain(p.x+dx,p.y+dy))continue;
        const i=(p.y+dy)*w+p.x+dx;
        terrain[i]=prepared===0?T.MEADOW:T.FOREST;
        // łąka i las tuż przy ognisku, na wysokości łąki ponad Wielkim Przypływem
        s.map.elev[i]=Math.min(.64,Math.max(START_DRY+.01,s.map.elev[i]));prepared++;
      }
    }
    terrain[p.y * w + p.x] = s.factions[f].defId === 'glass' ? T.GLASS : T.MEADOW;
    const st = createSettlement(s, f, p.x, p.y, true);
    st.level = FACTIONS[s.factions[f].defId].capitalLevel ?? 1;
    if (st.level > 1) st.spec = 'fortress';
  });
  // placówki społeczności: zwykłe osady z chatą i czatownią, bez dodatkowego wojska
  for (const o of outposts) {
    terrain[o.y * w + o.x] = s.factions[o.faction].defId === 'glass' ? T.GLASS : T.MEADOW;
    const st = createSettlement(s, o.faction, o.x, o.y, false);
    st.pop = 6;
    for (const [type, dx, dy] of [['huts', -2, 1], ['tower', 2, -1]] as const) {
      const x = o.x + dx, y = o.y + dy;
      if (!onMain(x, y) || !TERRAIN[terrain[y * w + x]].buildable || s.sites.some((t) => t.x === x && t.y === y)) continue;
      s.buildings.push(makeBuilding(s, type, o.faction, st.id, x, y, 1));
    }
  }
  recomputeTerritory(s);
  starts.forEach((p, slot) => {
    const f = active[slot];
    const fac = s.factions[f];
    fac.res.mat += 40;
    const tryPlace = (type: string, ters: number[]) => {
      for (let r = 2; r <= 4; r++)
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 2) continue;
            const x = p.x + dx;
            const y = p.y + dy;
            if (!onMain(x, y) || !ters.includes(terrain[y * w + x]) || elev[y * w + x] < 0.38) continue;
            const b = placeBuilding(s, f, type, x, y);
            if (b) {
              b.progress = 1;
              b.hp = 60;
              return;
            }
          }
    };
    tryPlace('farm', fac.defId === 'glass' ? [T.LOW, T.MEADOW, T.GLASS] : [T.LOW, T.MEADOW]);
    tryPlace('lumber', [T.FOREST, T.HILLS]);
    fac.res.mat = 60;
    fac.res.food = 70;
    if (!isHuman(s, f)) Object.assign(fac.res, FACTIONS[fac.defId].startStock);
    const units = FACTIONS[fac.defId].startUnits;
    units.forEach((type, k) => {
      const u = spawnUnit(s, type, f, p.x + 0.5 + ((k % 2) * 2 - 1) * 1.2, p.y + 1.6 + Math.floor(k / 2) * 0.6);
      u.guardX = u.x;
      u.guardY = u.y;
    });
    if (isHuman(s, f)) for (const u of s.units.filter((x) => x.faction === f)) u.stance = 'defensive';
  });

  // --- miejsca do odkrycia
  // odległość liczymy od najbliższego człowieka: w multiplayerze żaden gracz nie ma miejsc „pod nosem” częściej
  const homes = starts.filter((_, slot) => isHuman(s, active[slot]));
  const fromHomes = (x: number, y: number) => Math.min(...homes.map((p) => dist(p.x, p.y, x, y)));
  const farthest = Math.max(...good.map((c) => fromHomes(c.x, c.y)));
  const nearDeep = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h && terrain[yy * w + xx] === T.DEEP) return true;
      }
    return false;
  };
  const exilesGift = rng.int(0, 1);
  const siteRng = new Rng((seed ^ 0x6c8e9cf5) | 0 || 1);
  for (const id of SITE_ORDER) {
    const def = SITES[id];
    // Strażnice rozstawia osobny generator (niżej), bez zmiany losowania reszty świata
    if (def.placement === 'contested' || def.placement === 'wild') continue;
    // Losowe zaokrąglanie pozwala pominąć typ, zamiast wymuszać po jednej kopii każdego.
    // Miejsca jedyne w swoim rodzaju nadal mają najwyżej jedną kopię.
    const base = rng.int(def.count[0], def.count[1]);
    const previous = def.count[1] > 1 ? Math.max(1, Math.round((base * w * h) / SITE_AREA)) : base;
    const target = previous * SITE_DENSITY;
    const count = Math.floor(target) + (siteRng.next() < target % 1 ? 1 : 0);
    for (let c = 0; c < count; c++) {
      let placed = false;
      for (let t = 0; t < 600 && !placed; t++) {
        const x = rng.int(3, w - 4);
        const y = rng.int(3, h - 4);
        const i = y * w + x;
        if (!onMain(x, y) || !TERRAIN[terrain[i]].buildable) continue;
        if (starts.some((p) => dist(p.x, p.y, x, y) < 8)) continue;
        if (s.sites.some((o) => dist(o.x, o.y, x, y) < 6)) continue;
        if (def.placement === 'coast' && !nearDeep(x, y, 3)) continue;
        if (def.placement === 'glass' && terrain[i] !== T.GLASS && t < 400) continue;
        if (def.placement === 'far' && (fromHomes(x, y) < farthest * 0.7 || !nearDeep(x, y, 2))) continue;
        if (def.placement !== 'far' && id !== 'nest' && t < 300 && fromHomes(x, y) > farthest * 0.9) continue;
        const data: Record<string, number> = {};
        if (id === 'exiles' && c === exilesGift) data.gift = 1;
        s.sites.push({ id: s.nextId++, type: id, x, y, visited: false, data, hp: def.hostileHp ?? 0 });
        placed = true;
        if (id === 'eye' || id === 'legion') {
          for (const [type, k] of (id === 'legion' ? [['warden_of_deep', 2], ['mistbeast', 3]] : [
            ['warden_of_deep', 1],
            ['mistbeast', 2],
          ]) as [string, number][]) {
            for (let m = 0; m < k; m++) {
              const u = spawnUnit(s, type, BEAST_FACTION, x + 0.5 + (rng.next() - 0.5) * 3, y + 0.5 + (rng.next() - 0.5) * 3);
              if (!onMain(Math.floor(u.x), Math.floor(u.y))) {
                u.x = x + 0.5;
                u.y = y + 0.5;
              }
              u.bound = true;
              u.guardX = x + 0.5;
              u.guardY = y + 0.5;
              u.stance = 'defensive';
            }
          }
        }
      }
    }
  }

  placeHomelandGrove(s);
  seedFactionStories(s);
  placeStrongholds(s, seed, starts.map((p, slot) => ({ x: p.x, y: p.y, human: isHuman(s, active[slot]) })), onMain);
  // życie między osadami: legowiska i ich mieszkańcy, z własnym losowaniem (flaga wildlife)
  placeWildlife(s, seed, starts.map((p, slot) => ({ x: p.x, y: p.y, human: isHuman(s, active[slot]) })), onMain);
  s.flags.strategicSupply = 1;
  // hodowla wierzchowców (sim/herds): Stadnina, wybiegi Stajni i jeźdźcy na bladorogach; tylko nowe światy
  s.flags.mounts = 1;
  // złoża rudy i kopalnie (sim/mines), z własnym losowaniem; ustawia flagę mines
  placeDeposits(s, seed, starts.map((p, slot) => ({ x: p.x, y: p.y, human: isHuman(s, active[slot]) })), onMain);

  // odkryj okolicę gracza
  for (const f of humanIds(s)) {
  const home = starts[active.indexOf(f)];
  for (let dy = -7; dy <= 7; dy++)
    for (let dx = -7; dx <= 7; dx++) {
      const x = home.x + dx;
      const y = home.y + dy;
      if (x >= 0 && y >= 0 && x < w && y < h && dx * dx + dy * dy <= 49) exploredFor(s, f)[y * w + x] = 1;
    }
  }
  derived(s).territoryDirty = true;
  return s;
}
