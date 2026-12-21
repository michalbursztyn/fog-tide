// Szyk oddziału po rozkazie ruchu. Czysta funkcja: ten sam wynik na serwerze i w przewidywaniu klienta.
// Wręcz z przodu, strzelcy za nimi, machiny i wsparcie z tyłu; szyk zwrócony w stronę marszu.
import { UNITS } from '../content/units';
import { rooms } from './regions';
import { derived } from './world';
import type { GameState, Unit } from './types';

/** 0: pierwsza linia (wręcz), 1: strzelcy, 2: machiny, wsparcie i cywile */
export function formationRank(type: string): number {
  const d = UNITS[type];
  if (d.structuresOnly || d.tags.includes('siege') || d.tags.includes('support') || d.tags.includes('civil') || d.dmg <= 0) return 2;
  return d.range > 1.5 ? 1 : 0;
}

/**
 * Pola docelowe kolejnych jednostek (w kolejności tablicy wejściowej).
 * Jedna jednostka idzie dokładnie w kliknięte miejsce. Oddział staje po tej stronie murów, po której
 * kliknięto: każde pole szyku leży w tej samej „komnacie” (obszarze zamkniętym murami, wieżami
 * i terenem; brama też dzieli) co punkt rozkazu, więc nikt nie dostaje miejsca w murze ani za nim.
 */
export function formationSlots(s: GameState, units: readonly Unit[], x: number, y: number): [number, number][] {
  const n = units.length;
  if (n <= 1) return units.map(() => [x, y]);
  let cx = 0;
  let cy = 0;
  for (const u of units) {
    cx += u.x;
    cy += u.y;
  }
  cx /= n;
  cy /= n;
  // kierunek marszu; oddział stojący w miejscu ustawia się frontem na północ
  let fx = x + 0.5 - cx;
  let fy = y + 0.5 - cy;
  const len = Math.hypot(fx, fy);
  if (len < 1) {
    fx = 0;
    fy = -1;
  } else {
    fx /= len;
    fy /= len;
  }
  // oś boczna (prostopadła do marszu)
  const px = -fy;
  const py = fx;
  const cols = Math.max(2, Math.ceil(Math.sqrt(n * 1.6)));
  // szeregi: każda grupa zaczyna nowy szereg
  const groups: number[][] = [[], [], []];
  units.forEach((u, i) => groups[formationRank(u.type)].push(i));
  const rows: number[][] = [];
  for (const g of groups)
    for (let i = 0; i < g.length; i += cols) rows.push(g.slice(i, i + cols));
  const out: [number, number][] = new Array(n);
  const taken = new Set<number>();
  const { w, h } = s.map;
  const comp = rooms(s);
  const inMap = (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < w && ty < h;
  let bx = Math.floor(x);
  let by = Math.floor(y);
  if (!inMap(bx, by) || comp[by * w + bx] < 0) {
    // kliknięto mur, wieżę albo skałę: szyk staje na najbliższym wolnym polu od strony oddziału
    let best = -1;
    let bd = Infinity;
    for (let rad = 1; rad <= 4 && best < 0; rad++)
      for (let dy = -rad; dy <= rad; dy++)
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad || !inMap(bx + dx, by + dy) || comp[(by + dy) * w + bx + dx] < 0) continue;
          const d = Math.hypot(bx + dx + 0.5 - cx, by + dy + 0.5 - cy) + Math.hypot(dx, dy) * 4;
          if (d < bd) {
            bd = d;
            best = (by + dy) * w + bx + dx;
          }
        }
    if (best >= 0) {
      bx = best % w;
      by = Math.floor(best / w);
    }
  }
  const room = inMap(bx, by) ? comp[by * w + bx] : -1;
  // otwarta brama to przejście, nie miejsce w szyku
  const fort = derived(s).wallOwner;
  const free = (tx: number, ty: number) => inMap(tx, ty) && comp[ty * w + tx] >= 0 && (room < 0 || comp[ty * w + tx] === room) && fort[ty * w + tx] < 0 && !taken.has(ty * w + tx);
  rows.forEach((row, r) => {
    // jednostki w szeregu według położenia na osi bocznej: nikt nie przecina drogi sąsiadowi
    const sorted = row.slice().sort((a, b) => (units[a].x - cx) * px + (units[a].y - cy) * py - ((units[b].x - cx) * px + (units[b].y - cy) * py) || a - b);
    const ahead = (rows.length - 1) / 2 - r;
    sorted.forEach((i, c) => {
      const side = c - (sorted.length - 1) / 2;
      let tx = bx + Math.round(fx * ahead + px * side);
      let ty = by + Math.round(fy * ahead + py * side);
      if (!free(tx, ty)) {
        // zajęte, nieprzejezdne albo za murem: najbliższe wolne pole (spirala), a w ostateczności punkt rozkazu
        let found = false;
        for (let rad = 1; rad <= 6 && !found; rad++)
          for (let dy = -rad; dy <= rad && !found; dy++)
            for (let dx = -rad; dx <= rad && !found; dx++) {
              if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad || !free(tx + dx, ty + dy)) continue;
              tx += dx;
              ty += dy;
              found = true;
            }
        if (!found) {
          tx = bx;
          ty = by;
        }
      }
      taken.add(ty * w + tx);
      out[i] = [tx, ty];
    });
  });
  return out;
}
