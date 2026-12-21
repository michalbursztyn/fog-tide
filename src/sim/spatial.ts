// Siatka przestrzenna: szybkie wyszukiwanie jednostek i budowli w pobliżu punktu.
// Nie zmienia zasad. Zwraca kandydatów razem z indeksem w tablicy stanu, a wywołujący
// rozstrzyga remisy niższym indeksem, więc wynik jest taki sam jak przy pełnym przeglądzie
// tablicy od początku.
import type { Building, Unit } from './types';

/** bok komórki siatki w polach */
export const CELL = 4;

export interface Grid<T> {
  /** tablica, z której zbudowano siatkę (podmiana tablicy w trakcie kroku = pełny przegląd) */
  items: T[];
  /** liczba elementów w chwili budowy; późniejsze (dopisane w trakcie kroku) sprawdzamy wprost */
  n: number;
  cols: number;
  rows: number;
  head: Int32Array;
  next: Int32Array;
  /** zapas na ruch od chwili budowy (jednostki przesuwają się w trakcie kroku) */
  margin: number;
}

/** wspólny bufor wyników zapytania; zapytań nie zagnieżdżamy */
let out = new Int32Array(1024);
let outLen = 0;

function make<T>(items: T[], w: number, h: number, margin: number, pos: (t: T) => number, x: (t: T) => number, y: (t: T) => number, reuse?: Grid<T>): Grid<T> {
  const cols = Math.ceil(w / CELL) + 1;
  const rows = Math.ceil(h / CELL) + 1;
  const head = reuse?.head.length === cols * rows ? reuse.head : new Int32Array(cols * rows);
  head.fill(-1);
  const next = reuse && reuse.next.length >= items.length ? reuse.next : new Int32Array(items.length);
  for (let i = 0; i < items.length; i++) {
    const t = items[i];
    if (pos(t) <= 0) {
      next[i] = -1;
      continue;
    }
    const cx = Math.min(cols - 1, Math.max(0, Math.floor(x(t) / CELL)));
    const cy = Math.min(rows - 1, Math.max(0, Math.floor(y(t) / CELL)));
    const c = cy * cols + cx;
    next[i] = head[c];
    head[c] = i;
  }
  if (!reuse) return { items, n: items.length, cols, rows, head, next, margin };
  reuse.items = items;
  reuse.n = items.length;
  reuse.cols = cols;
  reuse.rows = rows;
  reuse.head = head;
  reuse.next = next;
  reuse.margin = margin;
  return reuse;
}

/** Siatka żywych jednostek; `margin` to największe przesunięcie od chwili budowy.
 * `reuse` oddaje poprzednią siatkę do pełnej przebudowy, z zachowaniem jej buforów. */
export function unitGrid(units: Unit[], w: number, h: number, margin: number, reuse?: Grid<Unit>): Grid<Unit> {
  return make(units, w, h, margin, (u) => u.hp, (u) => u.x, (u) => u.y, reuse);
}

/** siatka budowli (środek pola) */
export function buildingGrid(buildings: Building[], w: number, h: number): Grid<Building> {
  return make(buildings, w, h, 0, () => 1, (b) => b.x + 0.5, (b) => b.y + 0.5);
}

/**
 * Indeksy elementów, które mogą leżeć w promieniu `r` od (x, y). Zawiera wszystkie
 * rzeczywiste trafienia (i trochę dodatkowych), dlatego odległość sprawdza wywołujący.
 * Wynik: `nearCount()` elementów w `nearOut()`. Jeśli tablica stanu została podmieniona,
 * zwraca wszystkie indeksy (pełny przegląd).
 */
export function query<T>(g: Grid<T>, current: T[], x: number, y: number, r: number): number {
  outLen = 0;
  if (current !== g.items) {
    for (let i = 0; i < current.length; i++) push(i);
    return outLen;
  }
  const reach = r + g.margin;
  const x0 = Math.max(0, Math.floor((x - reach) / CELL));
  const x1 = Math.min(g.cols - 1, Math.floor((x + reach) / CELL));
  const y0 = Math.max(0, Math.floor((y - reach) / CELL));
  const y1 = Math.min(g.rows - 1, Math.floor((y + reach) / CELL));
  for (let cy = y0; cy <= y1; cy++)
    for (let cx = x0; cx <= x1; cx++)
      for (let i = g.head[cy * g.cols + cx]; i >= 0; i = g.next[i]) push(i);
  // elementy dopisane po zbudowaniu siatki (np. przyzwane stwory)
  for (let i = g.n; i < current.length; i++) push(i);
  return outLen;
}

function push(i: number): void {
  if (outLen === out.length) {
    const bigger = new Int32Array(out.length * 2);
    bigger.set(out);
    out = bigger;
  }
  out[outLen++] = i;
}

export function nearOut(): Int32Array {
  return out;
}

/**
 * Szybkie odrzucenie: true, gdy punkt na pewno leży dalej niż `r` (z zapasem na zaokrąglenia
 * Math.hypot). Wątpliwe przypadki przepuszcza do dokładnego sprawdzenia.
 */
export function surelyFarther(dx: number, dy: number, r: number): boolean {
  return dx * dx + dy * dy > r * r * (1 + 1e-9) + 1e-9;
}
