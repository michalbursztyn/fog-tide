// Złoża rudy w nowym świecie (content/mines, flaga `mines`). Własne losowanie: reszta świata z tym samym
// ziarnem pozostaje taka sama jak bez złóż. Złoże leży na wzgórzu, najlepiej pod ścianą turni, z wolnym
// miejscem przed wejściem. Każdy człowiek ma jedno złoże w podobnej odległości drogi od stolicy, bliżej
// siebie niż rywala; bogatsze złoża leżą między graczami (o nie warto się spierać) i dalej w górach.
// Odległość liczymy drogą po przejezdnym terenie, nie w linii prostej.
import { T, TERRAIN } from '../content/terrain';
import { Rng } from './rng';
import type { GameState } from './types';
import { dist } from './world';

interface Home { x: number; y: number; human: boolean }

/** najmniejsze odstępy złoża: od osad, od innych miejsc, między złożami */
const FROM_TOWN = 6, FROM_SITE = 3, BETWEEN = 7;
/** przed wejściem i po bokach (tu staje plac urobku); za kopalnią jest skała */
const FRONT = [[0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0]] as const;

/** odległość drogi od punktu do każdego pola (krok w czterech kierunkach po przejezdnym terenie) */
function pathFrom(s: GameState, x0: number, y0: number): Int32Array {
  const { w, h, terrain } = s.map;
  const out = new Int32Array(w * h).fill(-1);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  out[y0 * w + x0] = 0;
  queue[tail++] = y0 * w + x0;
  while (head < tail) {
    const i = queue[head++];
    const x = i % w, y = (i - x) / w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (out[j] >= 0 || !TERRAIN[terrain[j]].passable) continue;
      out[j] = out[i] + 1;
      queue[tail++] = j;
    }
  }
  return out;
}

export function placeDeposits(s: GameState, seed: number, starts: Home[], onMain: (x: number, y: number) => boolean): void {
  s.flags.mines = 1;
  s.deposits = [];
  const rng = new Rng((seed ^ 0x6d1a3c55) | 0 || 1);
  const { w, h, terrain, elev } = s.map;
  const homes = starts.filter((p) => p.human);
  if (!homes.length) return;
  const paths = homes.map((p) => pathFrom(s, p.x, p.y));
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? terrain[y * w + x] : T.DEEP);
  /** jak dobrze złoże przylega do skały: turnia nad wejściem najlepiej, obok gorzej */
  const rock = (x: number, y: number): number => {
    let v = at(x, y - 1) === T.MOUNT ? 3 : 0;
    if (at(x - 1, y - 1) === T.MOUNT || at(x + 1, y - 1) === T.MOUNT) v += 1.2;
    if (at(x - 1, y) === T.MOUNT || at(x + 1, y) === T.MOUNT) v += 0.8;
    for (let dy = -2; dy <= 0; dy++) for (let dx = -2; dx <= 2; dx++) if (at(x + dx, y + dy) === T.MOUNT) v += 0.12;
    return v;
  };
  const front = (x: number, y: number): number => {
    let n = 0;
    for (const [dx, dy] of FRONT) { const t = at(x + dx, y + dy); if (TERRAIN[t].passable && TERRAIN[t].buildable) n++; }
    return n;
  };
  // pola, na których złoże w ogóle może leżeć (bez względu na odległości): wzgórze z dostępem z przodu
  const base: number[] = [];
  for (let y = 3; y < h - 3; y++)
    for (let x = 3; x < w - 3; x++) {
      const i = y * w + x;
      if (terrain[i] !== T.HILLS || !onMain(x, y) || elev[i] < 0.5 || (s.map.habitat?.[i] ?? -1) >= 0) continue;
      if (front(x, y) < 2) continue;
      base.push(i);
    }
  const free = (x: number, y: number): boolean => {
    if (s.settlements.some((st) => dist(st.x, st.y, x, y) < FROM_TOWN)) return false;
    if (s.sites.some((o) => dist(o.x, o.y, x, y) < FROM_SITE)) return false;
    if (s.buildings.some((b) => Math.abs(b.x - x) <= 1 && Math.abs(b.y - y) <= 1)) return false;
    return !s.deposits!.some((d) => dist(d.x, d.y, x, y) < BETWEEN);
  };
  /** najlepsze pole według oceny (−Infinity: nie nadaje się); `rocky`: wymaga turni obok */
  const pick = (score: (i: number, x: number, y: number) => number, rocky: boolean): [number, number] | null => {
    let best: [number, number] | null = null, bs = -Infinity;
    for (const i of base) {
      const x = i % w, y = (i - x) / w;
      const r = rock(x, y);
      if (rocky && r < 1) continue;
      const v = score(i, x, y);
      if (v === -Infinity || !free(x, y)) continue;
      const sc = v + r * 0.6 + rng.next() * 0.5;
      if (sc > bs) (bs = sc), (best = [x, y]);
    }
    return best;
  };
  const put = (p: [number, number] | null, rich = false): boolean => {
    if (!p) return false;
    s.deposits!.push({ id: s.deposits!.length + 1, x: p[0], y: p[1], ...(rich ? { rich: 1 as const } : {}) });
    return true;
  };
  /** złoże gracza: droga od własnej stolicy w przedziale, krótsza niż od każdej innej */
  const near = (k: number, d0: number, d1: number) => (i: number) => {
    const d = paths[k][i];
    if (d < d0 || d > d1 || paths.some((p, o) => o !== k && p[i] >= 0 && p[i] <= d)) return -Infinity;
    return -Math.abs(d - (d0 + d1) / 2) * 0.35;
  };
  for (let k = 0; k < homes.length; k++) {
    let ok = false;
    for (const [d0, d1, rocky] of [[10, 18, true], [9, 22, true], [8, 28, true], [10, 18, false], [8, 28, false]] as const)
      if ((ok = put(pick(near(k, d0, d1), rocky)))) break;
    if (!ok) put(carve(s, paths[k], homes, onMain, free));
  }
  // sporne bogate złoża: między najbliższymi parami ludzi, podobnie daleko drogą od obu
  const pairs: [number, number][] = [];
  for (let a = 0; a < homes.length; a++) for (let b = a + 1; b < homes.length; b++) pairs.push([a, b]);
  pairs.sort((p, q) => dist(homes[p[0]].x, homes[p[0]].y, homes[p[1]].x, homes[p[1]].y) - dist(homes[q[0]].x, homes[q[0]].y, homes[q[1]].x, homes[q[1]].y));
  for (const [a, b] of pairs.slice(0, Math.max(1, homes.length - 1))) {
    const between = (ratio: number) => (i: number) => {
      const da = paths[a][i], db = paths[b][i];
      if (da < 0 || db < 0 || Math.min(da, db) < 15 || Math.max(da, db) / Math.min(da, db) > ratio) return -Infinity;
      // trzeci gracz nie może mieć spornego złoża pod nosem
      if (paths.some((p, o) => o !== a && o !== b && p[i] >= 0 && p[i] < 13)) return -Infinity;
      return -Math.abs(da - db) * 0.4 - (da + db) * 0.03;
    };
    for (const ratio of [1.2, 1.4, 1.8]) if (put(pick(between(ratio), true), true) || put(pick(between(ratio), false), true)) break;
  }
  // dalsze złoża w górach, z dala od stolic: rozproszone, w samotnej grze jedno z nich bogate
  const extra = Math.max(2, Math.round((w * h) / 4000));
  const away = (i: number, x: number, y: number) => {
    const d = Math.min(...paths.map((p) => (p[i] < 0 ? Infinity : p[i])));
    if (d < 16 || d === Infinity) return -Infinity;
    return Math.min(...s.deposits!.map((o) => dist(o.x, o.y, x, y)), 40) * 0.12 - d * 0.02;
  };
  for (let n = 0; n < extra; n++) put(pick(away, true) ?? pick(away, false), homes.length === 1 && n === 0);
}

/**
 * Gdy w zasięgu stolicy nie ma wzgórza z dostępem: suche pole w przedziale drogi zamienia się we wzgórze
 * ze złożem (skałę rysuje sama kopalnia). Wybierane deterministycznie, bez dodatkowego losowania.
 */
function carve(s: GameState, path: Int32Array, homes: Home[], onMain: (x: number, y: number) => boolean, free: (x: number, y: number) => boolean): [number, number] | null {
  const { w, h, terrain, elev } = s.map;
  let best: [number, number] | null = null, bs = Infinity;
  for (let y = 4; y < h - 4; y++)
    for (let x = 4; x < w - 4; x++) {
      const i = y * w + x;
      const d = path[i];
      if (d < 10 || d > 22 || !onMain(x, y) || elev[i] < 0.56 || (s.map.habitat?.[i] ?? -1) >= 0) continue;
      if (![T.MEADOW, T.FOREST, T.HILLS].includes(terrain[i] as 2 | 3 | 4) || !free(x, y)) continue;
      if (homes.some((p) => dist(p.x, p.y, x, y) < 8)) continue;
      const v = Math.abs(d - 14) + (terrain[i] === T.HILLS ? 0 : 2);
      if (v < bs) (bs = v), (best = [x, y]);
    }
  if (best) terrain[best[1] * w + best[0]] = T.HILLS;
  return best;
}
