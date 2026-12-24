// Budynki, które może mieć każda osada (studnia, spichlerz, karczma), płomień i to, co ogień zostawia z budynków.
import { IcosahedronGeometry } from 'three';
import { LICO, hex, type Bryla, type V } from '../mapa/bryly';
import { hash } from '../mapa/szum';
import { Budowla, DYM, KOL, MODELE, OGIEN, razy } from './modele';

const WODA = hex('#2f4a55'), WAPNO = hex('#b3aa94'), SZYLD = hex('#a8862f');

function studnia(): Budowla {
  const b = new Budowla(181);
  // Bruk dookoła, cembrowina z ciosów i lustro wody w środku
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, r = 1.22 + hash(i, 1, 181) * 0.12; b.kostka(Math.cos(a) * r, -0.22, Math.sin(a) * r, 0.5, 0.3, 0.52, razy(KOL.kamien, 0.65 + hash(i, 2, 181) * 0.45), a); }
  for (let w = 0; w < 3; w++) for (let i = 0; i < 9; i++) { const a = ((i + (w % 2) * 0.5) / 9) * 6.283; b.kostka(Math.cos(a) * 0.8, -0.1 + w * 0.31, Math.sin(a) * 0.8, 0.32, 0.31, 0.56, razy(KOL.kamien, 0.85 + hash(i, w, 182) * 0.5), a); }
  b.blok(0, 0.3, 0, 1.25, 0.04, 1.25, WODA, { kat: 0.4 });
  // Dwa słupy, kołowrót z korbą, lina z wiadrem i daszek
  for (const e of [-1, 1]) b.slup(0, 0, e * 0.92, 2.25, 0.19, KOL.belka).drag([0, 1.5, e * 0.92], [0, 2.2, e * 0.45], 0.06, KOL.deska);
  b.drag([0, 1.45, -1.05], [0, 1.45, 1.05], 0.11, KOL.jasna).drag([0, 1.45, 1.05], [0.34, 1.45, 1.05], 0.05, KOL.zelazo).drag([0.34, 1.45, 1.05], [0.34, 1.45, 1.3], 0.05, KOL.belka).drag([0.1, 1.45, 0], [0.1, 0.98, 0], 0.03, KOL.plotno);
  b.rura([[0.1, 0.72, 0], [0.1, 1, 0]], [0.15, 0.19], 6, () => KOL.jasna);
  b.dach(0, 2.2, 0, 1.7, 0.85, 2.3, KOL.gont, { okap: 0.22, rzedy: 3, kat: Math.PI / 2, szczyt: KOL.belka });
  // Wiadra i koryto dla zwierząt
  for (const [x, z] of [[1.25, -0.55], [1.05, 0.95]]) b.rura([[x, 0, z], [x, 0.34, z]], [0.17, 0.22], 6, () => KOL.deska);
  return b.blok(-1.2, 0, 0.1, 0.45, 0.36, 1.3, KOL.deska).blok(-1.2, 0.33, 0.1, 0.32, 0.05, 1.12, WODA);
}

/** Zboże leży wysoko nad ziemią: na kamiennych grzybkach, po których nie wejdzie mysz. */
function spichlerz(): Budowla {
  const b = new Budowla(191);
  for (const x of [-1.6, 0, 1.6]) for (const z of [-1.3, 1.3]) b.rura([[x - 0.2, -0.3, z], [x - 0.2, 0.55, z]], [0.2, 0.15], 6, () => razy(KOL.kamien, 0.9), 0, true), b.daszek(x - 0.2, 0.72, z, 0.36, -0.2, razy(KOL.kamien, 1.15), 7, 0).blok(x - 0.2, 0.7, z, 0.5, 0.08, 0.5, razy(KOL.kamien, 1.2));
  for (const z of [-1.3, 0, 1.3]) b.drag([-2.2, 0.86, z], [1.95, 0.86, z], 0.11, KOL.belka);
  b.bale(-0.2, 0.95, 0, 3.9, 1.75, 3.1, KOL.jasna, 0, 0.35);
  // Nadwieszone poddasze z desek pod wysoką strzechą
  b.blok(-0.2, 2.7, 0, 4.2, 0.75, 3.45, KOL.deska).blok(-0.2, 2.62, 0, 4.3, 0.14, 3.55, KOL.belka).dach(-0.2, 3.45, 0, 4.2, 2.15, 3.45, KOL.strzecha, { okap: 0.32, rzedy: 7, ruina: 0.1, szczyt: KOL.deska });
  b.drzwi(1.76, 0.95, -0.35, 0.85, 1.35, 0).blok(1.95, 3.55, 0, 0.12, 0.85, 0.8, KOL.dziura);
  // Dźwig do worków, schodki i worki na dole
  b.drag([1.7, 4.75, 0], [2.65, 4.75, 0], 0.09, KOL.belka).drag([2.5, 4.72, 0], [2.5, 2.35, 0], 0.03, KOL.plotno).blok(2.5, 1.85, 0, 0.42, 0.5, 0.42, KOL.plotno, { zwez: 0.7, kat: 0.5 });
  for (let i = 0; i < 4; i++) b.blok(2.45 - i * 0.2, i * 0.22, -0.35, 0.3, 0.12, 0.95, KOL.jasna);
  for (const [x, z, k] of [[2.1, 1.05, 0.4], [2.25, 1.6, 1.1], [1.75, 1.75, 2]]) b.blok(x, -0.05, z, 0.5, 0.55, 0.42, KOL.plotno, { kat: k, zwez: 0.72 });
  b.blok(2.05, 0.45, 1.38, 0.46, 0.45, 0.42, razy(KOL.plotno, 0.9), { kat: 0.8, zwez: 0.72 });
  return b.snopek(1.95, -1.7, 0.85).snopek(2.4, -1.35, 0.8).okno(-0.9, 1.75, 1.57, 0.34, 0.3, Math.PI / 2) as Budowla;
}

function karczma(): Budowla {
  const b = new Budowla(201), mur = (x: number, y: number, z: number, dx: number, h: number, dz: number) => {
    b.blok(x, y, z, dx, h, dz, WAPNO).blok(x, y - 0.1, z, dx + 0.12, 0.2, dz + 0.12, KOL.belka).blok(x, y + h - 0.12, z, dx + 0.1, 0.18, dz + 0.1, KOL.belka);
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 3; i++) b.blok(x - dx / 2 + (dx * i) / 3, y, z + (s * dz) / 2, 0.17, h, 0.1, KOL.belka);
      for (let i = 0; i <= 3; i++) b.blok(x + (s * dx) / 2, y, z - dz / 2 + (dz * i) / 3, 0.1, h, 0.17, KOL.belka);
      b.drag([x - dx / 2 + 0.1, y + 0.1, z + s * (dz / 2 + 0.03)], [x - dx / 6, y + h - 0.1, z + s * (dz / 2 + 0.03)], 0.07, KOL.belka);
    }
  };
  // Niski kamienny parter, wysunięte piętro i stromy gontowy dach, a z boku kuchnia z dużym kominem
  b.blok(-0.9, -0.3, 0, 3.1, 1.95, 4, KOL.kamien); mur(-0.8, 1.65, 0, 3.4, 1.35, 4.3);
  b.dach(-0.8, 3, 0, 4.3, 2.2, 3.4, KOL.gont, { okap: 0.36, rzedy: 6, kat: Math.PI / 2, szczyt: WAPNO });
  b.komin(-2, 2.9, -1.1, 2.6, 0.62);
  // Lukarna nad wejściem
  b.blok(0.55, 3.15, 0, 1.1, 0.85, 1.15, WAPNO).dach(0.45, 4, 0, 1.5, 0.75, 1.15, KOL.gont, { okap: 0.2, rzedy: 3, szczyt: WAPNO }).okno(1.11, 3.35, 0, 0.5, 0.5, 0);
  b.drzwi(0.66, 0, 0.1, 0.95, 1.35, 0);
  for (const z of [-1.4, 1.4]) b.okno(0.66, 0.65, z, 0.5, 0.55, 0).okno(0.91, 2.05, z, 0.5, 0.6, 0);
  for (const e of [-1, 1]) b.okno(-0.9, 2.05, e * 2.16, 0.55, 0.6, (e * Math.PI) / 2);
  // Szyld z kuflem na wysięgniku i latarnia, po której karczmę widać nocą
  b.slup(2.3, 0, -1.75, 2.9, 0.17, KOL.belka).drag([2.3, 2.7, -1.75], [2.3, 2.7, -0.75], 0.07, KOL.belka).drag([2.3, 2.2, -1.75], [2.3, 2.65, -1.25], 0.05, KOL.belka).blok(2.3, 1.95, -0.98, 0.09, 0.62, 0.72, SZYLD).blok(2.36, 2.06, -1.03, 0.08, 0.38, 0.3, KOL.belka).blok(2.36, 2.4, -1.03, 0.1, 0.1, 0.36, hex('#d8cfb8')).blok(2.36, 2.14, -0.8, 0.07, 0.2, 0.09, KOL.belka);
  b.blok(2.3, 2.92, -1.75, 0.28, 0.36, 0.28, razy(OGIEN, 0.7), { tryb: 2 }).daszek(2.3, 3.28, -1.75, 0.3, 0.28, KOL.zelazo);
  // Ława ze stołem, beczki i stojak na konie
  b.blok(1.85, 0.62, 1.35, 0.75, 0.1, 1.5, KOL.jasna).slup(1.85, 0, 0.85, 0.62, 0.14, KOL.belka).slup(1.85, 0, 1.85, 0.62, 0.14, KOL.belka);
  for (const x of [1.28, 2.42]) b.blok(x, 0.32, 1.35, 0.26, 0.09, 1.5, KOL.deska).slup(x, 0, 0.85, 0.32, 0.12, KOL.belka).slup(x, 0, 1.85, 0.32, 0.12, KOL.belka);
  b.blok(1.8, 0.72, 1.1, 0.14, 0.2, 0.14, KOL.zelazo).blok(1.95, 0.72, 1.6, 0.14, 0.2, 0.14, KOL.zelazo);
  return b.beczka(1.15, -1.3, 0.85).beczka(1.2, -2.05, 0.95).beczka(1.75, -2.2, 0.75);
}

/** Język ognia o wysokości 1: ciemniejszy na zewnątrz, jasny w środku. */
function plomien(): Budowla {
  // Barwa mówi, jak gorąco: 1 u podstawy, 0 na czubku; sam kolor dobiera materiał
  const b = new Budowla(211), zar = (od: number, d: number) => (t: number): V => { const g = Math.max(0, od - t * d); return [g, g, g]; };
  b.rura([[0, -0.1, 0], [0.03, 0.16, 0.02], [-0.03, 0.42, 0.03], [0.05, 0.72, -0.02], [0.01, 1.05, 0]], [0.16, 0.3, 0.23, 0.1, 0.008], 7, zar(1.1, 1), 4);
  b.rura([[0.19, -0.08, 0.1], [0.22, 0.16, 0.12], [0.25, 0.4, 0.11], [0.19, 0.66, 0.1]], [0.09, 0.16, 0.09, 0.008], 6, zar(0.85, 0.9), 4);
  b.rura([[-0.16, -0.08, -0.12], [-0.19, 0.14, -0.13], [-0.22, 0.34, -0.12], [-0.15, 0.55, -0.1]], [0.09, 0.15, 0.08, 0.008], 6, zar(0.85, 0.9), 4);
  return b;
}
/** Kłąb gęstego dymu; brzegi strzępi materiał. */
function kopec(): Budowla {
  const b = new Budowla(212), g = new IcosahedronGeometry(1, 2).attributes.position, V3 = (i: number): V => [g.getX(i), g.getY(i), g.getZ(i)];
  for (let i = 0; i < g.count; i += 3) { const q: [V, V, V] = [V3(i), V3(i + 1), V3(i + 2)]; b.tri(q[0], q[1], q[2], [1, 1, 1], 5, q); }
  return b;
}

/**
 * To samo, co było, po pożarze: ściany czernieją od góry, okna gasną, dach się dziurawi, a z pola znika zboże.
 * `stopien` od 1 do 3 mówi, ile spłonęło.
 */
export function osmal(b: Bryla, stopien: number): Bryla {
  const n = b.p.length / 9, wys = b.p.reduce((m, y, i) => (i % 3 === 1 ? Math.max(m, y) : m), 0.1), p: number[] = [], nn: number[] = [], c: number[] = [], k: number[] = [], i: number[] = [];
  for (let t = 0; t < n; t++) {
    const tile = b.i[t * 6], mode = b.i[t * 6 + 1], y = (b.p[t * 9 + 1] + b.p[t * 9 + 4] + b.p[t * 9 + 7]) / 3, h = Math.max(0, y / wys), para = hash(t >> 1, 5, 77);
    // Zboże ginie całymi kępami, a połać dachu po kawałku
    if (tile >= 0 && para < stopien * 0.36) continue;
    if (wys > 1.6 && h > 0.5 && para < (stopien - 1) * 0.24) continue;
    const czern = Math.min(1, stopien * 0.3 + (wys > 1.6 ? h * 0.35 : 0.1) + (hash(t >> 1, 9, 78) - 0.5) * 0.35), jas = 1 - czern * 0.86;
    for (let w = 0; w < 3; w++) {
      const v = t * 3 + w;
      p.push(b.p[v * 3], b.p[v * 3 + 1], b.p[v * 3 + 2]); nn.push(b.n[v * 3], b.n[v * 3 + 1], b.n[v * 3 + 2]); k.push(b.k[v * 4], b.k[v * 4 + 1], b.k[v * 4 + 2], b.k[v * 4 + 3]);
      const s = (b.c[v * 3] + b.c[v * 3 + 1] + b.c[v * 3 + 2]) / 3, gasnie = mode === 2 || (mode === 1 && tile < 0);
      if (gasnie) c.push(0.012, 0.01, 0.009); else for (let q = 0; q < 3; q++) c.push((b.c[v * 3 + q] * jas + s * [0.13, 0.1, 0.09][q] * czern) * (1 - czern * 0.2));
      i.push(gasnie ? LICO.gladkie : tile, gasnie ? 0 : mode);
    }
  }
  Object.assign(b, { p, n: nn, c, k, i });
  return b;
}
/** Model po nazwie; końcówka `~2` znaczy ten sam budynek nadpalony w drugim stopniu. */
export function zbuduj(nazwa: string): Bryla { const [n, st] = nazwa.split('~'); return st ? osmal(MODELE[n](), Number(st)) : MODELE[n](); }

Object.assign(MODELE, { studnia, spichlerz, karczma, plomien, kopec } satisfies Record<string, () => Bryla>);
DYM.karczma = [[-2, 6, -1.1]];
