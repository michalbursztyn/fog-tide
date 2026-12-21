// Krasnoludy: zaplecze Koszar (płótno 48×48, środek podstawy 24,38; rysunek w x 3..45, y 2..45).
// Ciosany kamień, ciemne belki, łupek i dachówka, miedź z patyną i żar kuźni: kamienna stajnia
// z kozicą, izba medyka z miedzianym alembikiem, brukowany plac z kamiennym pachołkiem i kowadłem,
// kuźnia machin z żelaznym żurawiem i krąg kamieni z miedzianymi lampami mgły.
import { circle, line, oval, poly, rect, shade, type Ctx } from '../types';
import { ashlar, box, chimney, CU, door, flag, FORGE, hangBanner, IRON, litEdge, MIST, MIST_L, OUT, roof, ST, TB, win, type RoofKind } from './kit';

const cx = 24;
const by = 38;
const CHAMOIS = '#8a6a4a';
const CHAMOIS_L = '#b08c64';
const HORN = '#2e2620';
const HERB = '#5f8a4e';
const HERB_L = '#8fb86a';

/** kamienny dom: lico z ciosów na cokole i stromy dach; zwraca y kalenicy */
function block(c: Ctx, x0: number, x1: number, base: number, wallH: number, rh: number, d: number, kind: RoofKind): number {
  const eave = base - wallH;
  box(c, x0, x1, eave, base, d, ST.m, ST.d);
  ashlar(c, x0, x1, eave, base - 2, ST.d, 3.6, 5.5);
  poly(c, [x0 - 1, base + 0.5, x0 - 1, base - 2.4, x1 + 1, base - 2.4, x1 + 1, base + 0.5], ST.d, OUT);
  litEdge(c, x0, eave, base - 2.4);
  return roof(c, x0, x1, eave, rh, d, kind, ST.d);
}

/** kozica z boku (pysk w prawo), kopytka na y; rogi zakręcone do tyłu */
function chamois(c: Ctx, x: number, y: number): void {
  for (const lx of [-4, -2, 2.6, 4.6]) {
    line(c, x + lx, y - 5, x + lx, y, OUT, 2.4, 'butt');
    line(c, x + lx, y - 5, x + lx, y, '#4a3a2c', 1.2, 'butt');
  }
  oval(c, x, y - 7, 6, 3.4, CHAMOIS, OUT);
  oval(c, x - 1.6, y - 8.4, 3.4, 1.4, CHAMOIS_L);
  line(c, x - 5, y - 9.2, x + 4, y - 9.6, '#3a2c20', 1.2);
  poly(c, [x + 4, y - 9, x + 6.4, y - 13, x + 9.6, y - 12.4, x + 10, y - 10.4, x + 7.6, y - 9.6, x + 5.6, y - 6.6], CHAMOIS, OUT);
  line(c, x + 7.4, y - 12.4, x + 9.8, y - 10.8, '#f2ead6', 1);
  rect(c, x + 8, y - 12.2, 1.4, 1.4, '#1a140e');
  c.strokeStyle = OUT;
  c.lineWidth = 2.4;
  c.beginPath();
  c.moveTo(x + 6.6, y - 13);
  c.quadraticCurveTo(x + 6, y - 17.6, x + 3.4, y - 16.4);
  c.stroke();
  c.strokeStyle = HORN;
  c.lineWidth = 1.3;
  c.stroke();
}

/** niski murek z kamieni polnych */
function stoneFence(c: Ctx, x0: number, x1: number, y: number): void {
  for (let x = x0; x <= x1; x += 3) oval(c, x, y - 1.6, 2, 1.7, Math.round(x) % 2 ? ST.m : ST.l, OUT, 0, Math.PI * 2, 0.7);
}

/** Kozia Zagroda: kamienna stajnia pod łupkiem z ciemnymi wrotami, murek wybiegu i kozica */
function stables(c: Ctx, color: string): void {
  oval(c, 31, by - 2, 14, 4, 'rgba(110,100,90,0.55)');
  block(c, 4, 24, by - 2, 11, 8, 4, 'slate');
  for (const dx of [7, 15]) {
    door(c, dx + 2.5, by - 2.2, 5, 8, TB.d);
    line(c, dx, by - 6, dx + 5, by - 6, CU.m, 1.2, 'butt');
  }
  hangBanner(c, 21, by - 12, 3.4, 6, color, shade(color, -0.35));
  stoneFence(c, 26, 44, by - 6);
  chamois(c, 31, by);
  // żłób z sianem
  rect(c, 38, by - 4, 6, 3, TB.m, OUT, 0.8);
  rect(c, 38, by - 5, 6, 1.4, '#d8b65a');
}

/** Izba Medyka: kamienny dom z miedzianym alembikiem i zielonkawym dymem ziół, skrzynki z ziołami */
function infirmary(c: Ctx, color: string): void {
  chimney(c, 21, by - 26, by - 18, false, false);
  circle(c, 22.6, by - 30, 2, 'rgba(150,200,140,0.7)');
  circle(c, 24.6, by - 33, 1.6, 'rgba(150,200,140,0.5)');
  block(c, 5, 26, by - 2, 13, 8, 4, 'tile');
  door(c, 12, by - 2.2, 5, 8.4, shade(color, -0.12));
  win(c, 20, by - 12, 3, 3.4);
  // znak medyka: liść na miedzianej tarczy
  circle(c, 20, by - 5.6, 2.6, CU.m, OUT, 0.8);
  poly(c, [19, by - 4.4, 20, by - 7.6, 21.2, by - 5, 20, by - 4], HERB_L);
  // miedziany alembik na kamiennej ławie
  rect(c, 30, by - 6, 12, 4, ST.m, OUT, 0.8);
  circle(c, 34, by - 10, 3.6, CU.m, OUT);
  circle(c, 33, by - 11, 1.4, CU.l);
  line(c, 35, by - 13, 40, by - 15, CU.m, 1.6);
  line(c, 40, by - 15, 41, by - 9, CU.v, 1.4);
  rect(c, 39.4, by - 9, 3, 3, '#cfe8f0', OUT, 0.6);
  circle(c, 34, by - 5, 1.6, FORGE.m);
  // skrzynki z ziołami
  for (const x of [5, 11]) {
    rect(c, x, by - 2, 5, 2, TB.m, OUT, 0.6);
    for (const k of [0.8, 2.4, 4]) oval(c, x + k, by - 2.6, 0.9, 1.4, k > 2 ? HERB : HERB_L);
  }
}

/** kamienny pachołek ćwiczebny z drewnianymi ramionami i tarczą */
function pell(c: Ctx, x: number, base: number, color: string): void {
  box(c, x - 2.4, x + 2.4, base - 14, base, 2, ST.l, ST.m);
  line(c, x - 6, base - 10, x + 6, base - 10, OUT, 2.6, 'butt');
  line(c, x - 6, base - 10, x + 6, base - 10, TB.l, 1.4, 'butt');
  rect(c, x - 3.6, base - 7, 7.2, 4, color, OUT, 0.8);
  rect(c, x - 1, base - 6.4, 2, 2.8, CU.l);
}

/** Plac Ćwiczeń: plac z kamiennych płyt, pachołki, kowadło z młotem, stojak z młotami i chorągiew rodu */
function drillyard(c: Ctx, color: string): void {
  oval(c, cx, by - 6, 21, 8, ST.d, OUT);
  oval(c, cx, by - 6.6, 19.4, 6.8, ST.m);
  for (let k = -2; k <= 2; k++) line(c, cx + k * 7, by - 12.6, cx + k * 8.4, by - 0.6, ST.d, 1, 'butt');
  line(c, cx - 18, by - 6, cx + 18, by - 6, ST.d, 1, 'butt');
  oval(c, cx - 5, by - 9, 9, 2.4, ST.l);
  pell(c, 14, by - 6, color);
  pell(c, 31, by - 9, color);
  // kowadło z młotem
  poly(c, [20, by - 2, 22, by - 5, 28, by - 5, 30, by - 2], IRON.m, OUT);
  rect(c, 21, by - 7, 9, 2, IRON.l, OUT, 0.7);
  line(c, 25, by - 7, 28, by - 11, TB.l, 1.4);
  rect(c, 27, by - 13, 3, 2.4, IRON.d, OUT, 0.6);
  // stojak z młotami
  line(c, 38, by - 2, 38, by - 11, TB.d, 1.6, 'butt');
  line(c, 44, by - 2, 44, by - 11, TB.d, 1.6, 'butt');
  line(c, 37, by - 10, 45, by - 10, TB.m, 1.4);
  for (const x of [40, 42.4]) {
    line(c, x, by - 2, x, by - 12, TB.l, 1);
    rect(c, x - 1.4, by - 14, 2.8, 2.4, IRON.l, OUT, 0.5);
  }
  flag(c, 6, by - 5, color, 18);
}

/** Kuźnia Machin: kamienna kuźnia z kominem, żelazny żuraw z belką taranu i taran pod blachą */
function siegeworks(c: Ctx, color: string): void {
  oval(c, cx, by - 2, 19, 4.4, 'rgba(110,100,90,0.55)');
  chimney(c, 8, by - 22, by - 14);
  block(c, 3, 15, by - 2, 10, 6, 3, 'slate');
  rect(c, 6, by - 8, 5, 5, FORGE.m, OUT, 0.8);
  rect(c, 7, by - 7, 3, 3, FORGE.l);
  // żelazny żuraw
  line(c, 18, by - 2, 22, by - 28, OUT, 3.6, 'butt');
  line(c, 18, by - 2, 22, by - 28, IRON.l, 2, 'butt');
  line(c, 26, by - 2, 22, by - 28, OUT, 3.6, 'butt');
  line(c, 26, by - 2, 22, by - 28, IRON.m, 2, 'butt');
  line(c, 21, by - 27, 38, by - 24, OUT, 3.4, 'butt');
  line(c, 21, by - 27, 38, by - 24, IRON.l, 1.8, 'butt');
  circle(c, 22, by - 27.6, 1.8, CU.l, OUT, 0.6);
  line(c, 36, by - 24, 36, by - 20, '#c8c0a8', 1.2);
  rect(c, 29, by - 20, 13, 4, TB.l, OUT);
  rect(c, 39, by - 20, 3, 4, IRON.m, OUT, 0.6);
  // taran pod blachą z miedzianym łbem
  const x0 = 24, x1 = 42, base = by - 4;
  rect(c, x0 + 2, base - 7, x1 - x0 - 4, 7, TB.m, OUT);
  poly(c, [x0, base - 5, x0 + 4, base - 11, x1 - 4, base - 11, x1, base - 5], IRON.m, OUT);
  poly(c, [x0, base - 5, x0 + 4, base - 11, x0 + 8, base - 11, x0 + 5, base - 5], IRON.l);
  rect(c, x1 - 1, base - 6, 3, 4, CU.m, OUT, 0.8);
  for (const x of [x0 + 4, x1 - 5]) {
    circle(c, x, base + 1, 3.2, TB.l, OUT);
    circle(c, x, base + 1, 1.1, IRON.d);
  }
  flag(c, 14, by - 12, color, 10);
}

/** kamień kręgu: ciosany słup z miedzianą obręczą */
function stone(c: Ctx, x: number, base: number, h: number, w = 3.2): void {
  box(c, x - w, x + w * 0.6, base - h, base, w * 0.6, ST.l, ST.d);
  litEdge(c, x - w, base - h, base);
  rect(c, x - w, base - h * 0.55, w * 1.6, 1.6, CU.m);
}

/** Krąg Mgły: krąg ciosanych kamieni wokół misy z mgłą, miedziane lampy z błękitnym światłem */
function mistyard(c: Ctx, color: string): void {
  oval(c, cx, by - 5, 20, 7, 'rgba(127,216,239,0.42)');
  oval(c, cx, by - 5, 16, 5, ST.dd, OUT);
  oval(c, cx, by - 6, 14, 3.6, ST.d);
  for (const [x, h] of [[11, 13], [24, 17], [37, 13]] as const) stone(c, x, by - 8, h);
  oval(c, cx, by - 6, 7, 2.6, CU.m, OUT);
  oval(c, cx, by - 6.4, 5.4, 1.6, MIST);
  poly(c, [cx - 4, by - 7, cx - 2, by - 22, cx + 2, by - 24, cx + 4, by - 7], 'rgba(198,243,252,0.85)');
  oval(c, cx, by - 22, 5, 3, 'rgba(198,243,252,0.85)');
  oval(c, cx - 1, by - 12, 2, 4, '#ffffff');
  for (const [x, h] of [[7, 11], [41, 11]] as const) {
    stone(c, x, by - 1, h, 3.4);
    rect(c, x - 3.4, by - 7, 5.4, 2, color, OUT, 0.6);
  }
  for (const x of [15, 33]) {
    line(c, x, by, x, by - 8, TB.d, 1.6, 'butt');
    circle(c, x, by - 10, 4, 'rgba(127,216,239,0.45)');
    rect(c, x - 2, by - 12, 4, 4, CU.m, OUT, 0.8);
    rect(c, x - 1, by - 11, 2, 2, MIST_L);
  }
}

/** budowle zaplecza Koszar Krasnoludów; false dla innych typów */
export function dwarfFacility(c: Ctx, type: string, color: string): boolean {
  switch (type) {
    case 'stables': stables(c, color); return true;
    case 'infirmary': infirmary(c, color); return true;
    case 'drillyard': drillyard(c, color); return true;
    case 'siegeworks': siegeworks(c, color); return true;
    case 'mistyard': mistyard(c, color); return true;
  }
  return false;
}
