import test from 'node:test';
import assert from 'node:assert/strict';
import { nearOut, query, unitGrid, type Grid } from '../src/sim/spatial';
import type { Unit } from '../src/sim/types';

const units = (n: number): Unit[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, x: (i * 17) % 64 + .5, y: (i * 23) % 48 + .5, hp: i % 7 ? 10 : 0 }) as Unit);
const candidates = (g: Grid<Unit>, list: Unit[], x: number, y: number, r: number): number[] => {
  const count = query(g, list, x, y, r);
  return Array.from(nearOut().subarray(0, count));
};
function sameQueries(reused: Grid<Unit>, list: Unit[], w: number, h: number): void {
  const fresh = unitGrid(list, w, h, reused.margin);
  for (const r of [0, 1, 5, 15, 100]) for (const [x, y] of [[0, 0], [31.5, 23.5], [63, 47], [-2, -2]])
    assert.deepEqual(candidates(reused, list, x, y, r), candidates(fresh, list, x, y, r), 'także kolejność kandydatów i remisów');
}

test('siatka: ruch, śmierć, zmiana marginesu i ponowne użycie buforów zachowują kandydatów w tej samej kolejności', () => {
  const list = units(480), g = unitGrid(list, 64, 48, 1);
  const head = g.head, next = g.next;
  for (let phase = 0; phase < 20; phase++) {
    for (let i = 0; i < list.length; i++) { list[i].x = (list[i].x + 3.5) % 64; list[i].y = (list[i].y + 5.5) % 48; list[i].hp = (i + phase) % 5 ? 10 : 0; }
    assert.equal(unitGrid(list, 64, 48, phase % 2, g), g);
    assert.equal(g.head, head); assert.equal(g.next, next);
    sameQueries(g, list, 64, 48);
  }
});

test('siatka: podmiana, skrócenie, dopisanie i wzrost kolekcji nie zostawiają starych indeksów', () => {
  let list = units(30);
  const g = unitGrid(list, 64, 48, 0), next = g.next;
  list = list.slice(0, 5);
  assert.deepEqual(candidates(g, list, 0, 0, 0), [0, 1, 2, 3, 4], 'podmiana przed przebudową nadal oznacza pełny przegląd');
  unitGrid(list, 64, 48, 0, g);
  assert.equal(g.n, 5); assert.equal(g.next, next);
  sameQueries(g, list, 64, 48);
  const beforeAppend = unitGrid(list, 64, 48, 0);
  list.push(...units(3));
  assert.deepEqual(candidates(g, list, 0, 0, 0), candidates(beforeAppend, list, 0, 0, 0), 'dopisane elementy nadal trafiają do pełnego sprawdzenia');
  unitGrid(list, 64, 48, 0, g); sameQueries(g, list, 64, 48);
  list = units(90); unitGrid(list, 64, 48, 0, g);
  assert.ok(g.next.length >= 90); sameQueries(g, list, 64, 48);
  list = []; unitGrid(list, 64, 48, 0, g); sameQueries(g, list, 64, 48);
});

test('siatka: zmiana rozmiaru i proporcji mapy przebudowuje układ komórek', () => {
  const list = units(60), g = unitGrid(list, 64, 48, 0);
  for (const [w, h] of [[48, 64], [144, 104], [64, 48]]) {
    unitGrid(list, w, h, .5, g);
    sameQueries(g, list, w, h);
  }
});
