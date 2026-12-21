// Spójne obszary mapy z punktu widzenia jednej frakcji: dokąd jej wojsko w ogóle dojdzie.
// Teren i umocnienia (mury, bramy, wieże) dzielą świat na „komnaty”. Liczone leniwie i trzymane
// w danych pochodnych, dopóki nie zmienią się mury, teren ani stosunki z właścicielami murów.
// Ten sam wynik na serwerze i w przewidywaniu klienta (czysta funkcja stanu).
import { TERRAIN } from '../content/terrain';
import type { FactionId, GameState } from './types';
import { derived, gateOpen, hostile } from './world';

const PASS = new Uint8Array(TERRAIN.length);
for (const t of TERRAIN) PASS[t.id] = t.passable ? 1 : 0;

/** stosunek do właścicieli murów: h wrogie (do skruszenia), o otwarta brama, c zamknięte */
function relationKey(s: GameState, f: FactionId): string {
  let k = '';
  for (let o = 0; o < s.factions.length; o++) k += hostile(s, f, o) ? 'h' : gateOpen(s, f, o) ? 'o' : 'c';
  return k;
}

// Ostatnie zapytanie świata: słaby klucz nie zatrzymuje porzuconej partii w pamięci.
const memo = new WeakMap<GameState, { time: number; f: FactionId; breach: boolean; wallVersion: number; terrainVersion: number; relations: string; comp: Int32Array }>();

/**
 * Numer obszaru każdego pola dla frakcji (-1: pole zamknięte). breach: wrogie umocnienia liczą się
 * jako przejście (wojsko może je skruszyć); bez tego to ściany, a obszary to „komnaty” za murami.
 */
/**
 * Komnaty niezależne od frakcji: każde umocnienie, także otwarta brama, rozdziela obszary.
 * Do szyku: oddział staje po tej stronie muru, po której kliknięto, choć do celu może iść przez bramę.
 */
export function rooms(s: GameState): Int32Array {
  const d = derived(s);
  if (!d.wallCount) return regions(s, -1, false);
  const key = `${s.map.w}x${s.map.h}|${d.terrainVersion}|${d.wallVersion}|rooms`;
  const cache = (d.regions ??= new Map());
  const hit = cache.get('rooms');
  if (hit && hit.key === key) return hit.comp;
  const comp = label(s, -1, false, true, true);
  cache.set('rooms', { key, comp });
  return comp;
}

export function regions(s: GameState, f: FactionId, breach: boolean): Int32Array {
  const d = derived(s);
  const relations = d.wallCount ? relationKey(s, f) : '';
  const last = memo.get(s);
  // Pokój, rozejm i patch terenu mogą nadejść bez przesunięcia zegara gry.
  if (last && last.time === s.time && last.f === f && last.breach === breach && last.wallVersion === d.wallVersion
    && last.terrainVersion === d.terrainVersion && last.relations === relations) return last.comp;
  const comp = regionsUncached(s, d, f, breach, relations);
  memo.set(s, { time: s.time, f, breach, wallVersion: d.wallVersion, terrainVersion: d.terrainVersion, relations, comp });
  return comp;
}

function regionsUncached(s: GameState, d: ReturnType<typeof derived>, f: FactionId, breach: boolean, relations: string): Int32Array {
  const walls = d.wallCount > 0;
  const key = walls ? `${s.map.w}x${s.map.h}|${d.terrainVersion}|${d.wallVersion}|${breach ? 1 : 0}|${relations}` : `${s.map.w}x${s.map.h}|${d.terrainVersion}`;
  const slot = walls ? `${f}|${breach ? 1 : 0}` : '*';
  const cache = (d.regions ??= new Map());
  const hit = cache.get(slot);
  if (hit && hit.key === key) return hit.comp;
  const comp = label(s, f, breach, walls);
  cache.set(slot, { key, comp });
  return comp;
}

function label(s: GameState, f: FactionId, breach: boolean, walls: boolean, shut = false): Int32Array {
  const { w, h, terrain } = s.map;
  const n = w * h;
  const d = derived(s);
  const owner = d.wallOwner;
  const gate = d.wallGate;
  const rel = new Uint8Array(s.factions.length);
  if (walls && !shut) for (let o = 0; o < s.factions.length; o++) rel[o] = hostile(s, f, o) ? 2 : gateOpen(s, f, o) ? 1 : 0;
  const open = (i: number): boolean => {
    if (PASS[terrain[i]] !== 1) return false;
    if (!walls) return true;
    const o = owner[i];
    if (o < 0) return true;
    if (shut) return false;
    if (rel[o] === 2) return breach;
    return gate[i] === 1 && rel[o] === 1;
  };
  const comp = new Int32Array(n).fill(-1);
  const stack = new Int32Array(n);
  let id = 0;
  for (let i = 0; i < n; i++) {
    if (comp[i] >= 0 || !open(i)) continue;
    // przejścia po skosie wymagają wolnych obu pól bocznych, więc wystarczy spójność w 4 kierunkach
    let top = 0;
    stack[top++] = i;
    comp[i] = id;
    while (top > 0) {
      const c = stack[--top];
      const x = c % w;
      const y = (c - x) / w;
      if (x > 0 && comp[c - 1] < 0 && open(c - 1)) (comp[c - 1] = id), (stack[top++] = c - 1);
      if (x < w - 1 && comp[c + 1] < 0 && open(c + 1)) (comp[c + 1] = id), (stack[top++] = c + 1);
      if (y > 0 && comp[c - w] < 0 && open(c - w)) (comp[c - w] = id), (stack[top++] = c - w);
      if (y < h - 1 && comp[c + w] < 0 && open(c + w)) (comp[c + w] = id), (stack[top++] = c + w);
    }
    id++;
  }
  return comp;
}

/**
 * Czy z pola (fx, fy) da się dojść na pole (tx, ty) albo tuż obok niego (cel na zamkniętym polu,
 * np. wieża lub mur, jest osiągalny, gdy da się stanąć przy nim). Pole startowe zamknięte
 * (jednostka stoi na świeżo ukończonym murze) niczego nie przesądza.
 */
export function canReach(s: GameState, f: FactionId, breach: boolean, fx: number, fy: number, tx: number, ty: number): boolean {
  const { w, h } = s.map;
  if (fx < 0 || fy < 0 || fx >= w || fy >= h || tx < 0 || ty < 0 || tx >= w || ty >= h) return false;
  const comp = regions(s, f, breach);
  const here = comp[fy * w + fx];
  if (here < 0) return true;
  const t = ty * w + tx;
  if (comp[t] === here) return true;
  return (tx > 0 && comp[t - 1] === here) || (tx < w - 1 && comp[t + 1] === here) || (ty > 0 && comp[t - w] === here) || (ty < h - 1 && comp[t + w] === here);
}
