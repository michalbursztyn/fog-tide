// Elfy: zaplecze Koszar (płótno 48×48, środek podstawy 24,38; rysunek w x 3..45, y 2..45).
// Smukłe łuki z bladego drewna, jasny kamień, dachy-liście i ciche światła: jelenia zagroda z białym
// jeleniem, pawilon uzdrowicielek nad stawem, brukowany plac z tarczami łuczniczymi, łukowy żuraw nad
// taranem pod liściastym dachem i krąg kamiennych iglic wokół kryształu mgły.
import { circle, line, oval, poly, rect, shade, type Ctx } from '../types';
import { archHole, bannerPole, bush, CLOTH, CLOTH_L, CYAN, CYAN_L, D, glow, LEAF, LEAF_D, LEAF_L, leafRoof, lantern, plinth, pond, ribArch, SAGE, SILVER, SLATE, STONE, STONE_D, STONE_H, STONE_S, STONE_T, wall, window_, WOOD, WOOD_D, WOOD_L, WOOD_M } from './kit';

const cx = 24;
const by = 38;
const DEER = '#efe9da';
const DEER_S = '#c9c0ad';
const ANTLER = '#d8c8a0';

/** biały jeleń z boku (pysk w prawo), racice na y */
function deer(c: Ctx, x: number, y: number): void {
  for (const lx of [-4.6, -2.4, 3, 5]) {
    line(c, x + lx, y - 6, x + lx, y, D, 2.4, 'butt');
    line(c, x + lx, y - 6, x + lx, y, DEER_S, 1.2, 'butt');
  }
  oval(c, x, y - 8, 6.6, 3.6, DEER, D);
  oval(c, x + 2, y - 7, 3.4, 1.6, DEER_S);
  poly(c, [x + 4.4, y - 10, x + 7, y - 15, x + 10.6, y - 14.4, x + 11, y - 12.4, x + 8.4, y - 11.6, x + 6.4, y - 7.6], DEER, D);
  rect(c, x + 8.4, y - 14, 1.4, 1.4, '#2a2630');
  // wysokie, rozłożyste poroże
  line(c, x + 7.6, y - 15, x + 5.4, y - 22, ANTLER, 1.4);
  line(c, x + 6.4, y - 18.6, x + 3.6, y - 19.6, ANTLER, 1.1);
  line(c, x + 8.6, y - 15, x + 11.6, y - 21.6, ANTLER, 1.4);
  line(c, x + 10.2, y - 18.4, x + 13, y - 18.4, ANTLER, 1.1);
}

/** smukły płot z bladych żerdzi */
function slimFence(c: Ctx, x0: number, x1: number, y: number): void {
  line(c, x0, y - 5, x1, y - 5, D, 2.2);
  line(c, x0, y - 5, x1, y - 5, WOOD_L, 1.2);
  for (let x = x0; x <= x1 + 0.1; x += 5) {
    line(c, x, y, x, y - 7, D, 2.4, 'butt');
    line(c, x, y, x, y - 7, WOOD, 1.2, 'butt');
  }
}

/** Jelenia Zagroda: łukowa stajnia z bladego drewna pod dachem-liściem, smukły płot i biały jeleń */
function stables(c: Ctx, color: string): void {
  oval(c, 31, by - 2, 14, 4, 'rgba(140,160,120,0.5)');
  plinth(c, 5, 25, by - 2, 2);
  wall(c, 7, 23, by - 4, by - 15, WOOD);
  leafRoof(c, 15, by - 15, 20, 10, SAGE, 2.4);
  for (const x of [11, 19]) {
    ribArch(c, x, by - 4, 6, 9, WOOD_L, 1.4);
    archHole(c, x, by - 4, 4, 7, '#34303a');
  }
  slimFence(c, 25, 44, by - 5);
  deer(c, 30, by);
  bannerPole(c, 5, by - 2, 22, color, 4, 9);
}

/** Pawilon Uzdrowicielek: łukowy pawilon z jasnej tkaniny nad posłaniami, świecące kwiaty i staw */
function infirmary(c: Ctx, color: string): void {
  pond(c, 38, by - 4, 6, 2.4);
  // pawilon
  plinth(c, 4, 32, by - 2, 2);
  for (const x of [7, 29]) {
    line(c, x, by - 4, x, by - 15, D, 2.6, 'butt');
    line(c, x, by - 4, x, by - 15, WOOD_L, 1.4, 'butt');
  }
  ribArch(c, 18, by - 4, 18, 13, WOOD_L, 1.6);
  leafRoof(c, 18, by - 15, 28, 11, CLOTH, 2.4);
  rect(c, 8, by - 16, 20, 2, color, D, 0.6);
  for (const x of [10, 19]) {
    rect(c, x, by - 8, 7, 3, CLOTH_L, D, 0.8);
    rect(c, x, by - 8, 2, 3, '#ffffff');
  }
  // świecące kwiaty uzdrowicielek
  for (const [x, y] of [[4, by - 1], [33, by - 2], [26, by - 1]] as const) {
    glow(c, x, y - 3, 3, '233,244,216', 0.4);
    line(c, x, y, x, y - 3, LEAF_D, 1);
    circle(c, x, y - 3.6, 1.4, '#f6f2d8', D, 0.6);
  }
  lantern(c, 30, by - 18, 1.8, 4);
}

/** tarcza łucznicza na trójnogu w barwach właściciela */
function target(c: Ctx, x: number, base: number, color: string, r = 4.6): void {
  line(c, x - 3, base, x, base - r - 6, WOOD_D, 1.6);
  line(c, x + 3, base, x, base - r - 6, WOOD_D, 1.6);
  circle(c, x, base - r - 5, r, CLOTH_L, D);
  circle(c, x, base - r - 5, r * 0.66, color);
  circle(c, x, base - r - 5, r * 0.3, '#3a3530');
  line(c, x - 3, base - r - 6, x + 1, base - r - 6.4, WOOD_L, 1);
}

/** Plac Ćwiczeń: brukowany owal z jasnego kamienia, tarcze łucznicze, smukły stojak z łukami i latarnie */
function drillyard(c: Ctx, color: string): void {
  oval(c, cx, by - 6, 21, 8, STONE_S, D);
  oval(c, cx, by - 6.6, 19.4, 6.8, STONE_T);
  for (let k = -2; k <= 2; k++) line(c, cx + k * 7, by - 12, cx + k * 8.4, by - 1, STONE, 1, 'butt');
  oval(c, cx, by - 6.6, 12, 4, 'rgba(0,0,0,0)', STONE, 0, Math.PI * 2, 1);
  target(c, 12, by - 7, color);
  target(c, 34, by - 9, color, 4);
  // stojak z łukami
  line(c, 18, by - 2, 18, by - 13, WOOD_D, 1.6, 'butt');
  line(c, 28, by - 2, 28, by - 13, WOOD_D, 1.6, 'butt');
  line(c, 17, by - 12, 29, by - 12, WOOD_M, 1.4);
  for (const x of [20.6, 23.4, 26.2]) {
    c.strokeStyle = WOOD_L;
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(x - 3, by - 7, 5, -0.6, 0.6);
    c.stroke();
    line(c, x - 0.4, by - 10, x - 0.4, by - 4, CLOTH_L, 0.6);
  }
  bannerPole(c, 42, by - 4, 20, color, 3.6, 9);
  lantern(c, 5, by - 9, 1.6, 3.6);
}

/** Warsztat Machin: łukowy żuraw z bladego drewna z kłodą na linie i taran pod dachem-liściem na kołach */
function siegeworks(c: Ctx, color: string): void {
  oval(c, cx, by - 2, 19, 4.4, 'rgba(140,160,120,0.45)');
  // smukły żuraw z łukowym ramieniem
  line(c, 6, by - 2, 12, by - 28, D, 3.6, 'butt');
  line(c, 6, by - 2, 12, by - 28, WOOD_L, 2, 'butt');
  line(c, 18, by - 2, 12, by - 28, D, 3.6, 'butt');
  line(c, 18, by - 2, 12, by - 28, WOOD, 2, 'butt');
  c.strokeStyle = D;
  c.lineWidth = 3.4;
  c.beginPath();
  c.moveTo(11, by - 27);
  c.quadraticCurveTo(22, by - 33, 30, by - 25);
  c.stroke();
  c.strokeStyle = WOOD_L;
  c.lineWidth = 1.8;
  c.stroke();
  line(c, 29, by - 25, 29, by - 20, SILVER, 1);
  rect(c, 21, by - 20, 13, 4, WOOD_M, D);
  rect(c, 31, by - 20, 3, 4, SILVER, D, 0.6);
  // taran pod dachem-liściem
  const x0 = 20, x1 = 40, base = by - 4;
  rect(c, x0 + 2, base - 7, x1 - x0 - 4, 7, WOOD, D);
  leafRoof(c, (x0 + x1) / 2, base - 7, x1 - x0, 7, SAGE, 2);
  rect(c, x1 - 2, base - 5, 4, 3, WOOD_L, D, 0.8);
  poly(c, [x1 + 2, base - 6, x1 + 5, base - 3.5, x1 + 2, base - 1], SILVER, D, 0.8);
  for (const x of [x0 + 4, x1 - 5]) {
    circle(c, x, base + 1, 3.2, WOOD_L, D);
    circle(c, x, base + 1, 1.1, WOOD_D);
  }
  bannerPole(c, 4, by - 2, 16, color, 3.4, 8);
  bush(c, 44, by - 1, 2.6, LEAF);
}

/** smukła kamienna iglica kręgu */
function spire(c: Ctx, x: number, base: number, h: number, w = 2.6): void {
  poly(c, [x - w, base, x - w * 0.6, base - h * 0.8, x, base - h, x + w * 0.6, base - h * 0.8, x + w, base], STONE, D);
  poly(c, [x - w, base, x - w * 0.6, base - h * 0.8, x, base - h, x - w * 0.1, base], STONE_H);
  poly(c, [x + w * 0.4, base, x + w * 0.6, base - h * 0.8, x + w, base], STONE_S);
}

/** Krąg Mgły: krąg smukłych iglic wokół kryształu, który przyciąga słup mgły, i latarenki o chłodnym świetle */
function mistyard(c: Ctx, color: string): void {
  oval(c, cx, by - 5, 20, 7, 'rgba(127,216,239,0.42)');
  oval(c, cx, by - 5, 16, 5, STONE_D, D);
  oval(c, cx, by - 6, 14, 3.6, STONE_S);
  for (const [x, h] of [[11, 15], [24, 19], [37, 15]] as const) spire(c, x, by - 8, h);
  // kryształ i słup mgły
  poly(c, [cx - 4, by - 7, cx - 2, by - 23, cx + 2, by - 25, cx + 4, by - 7], 'rgba(198,243,252,0.8)');
  oval(c, cx, by - 23, 5, 3, 'rgba(198,243,252,0.8)');
  glow(c, cx, by - 10, 5, '159,232,255', 0.45);
  poly(c, [cx, by - 15, cx + 2.8, by - 10, cx, by - 5.6, cx - 2.8, by - 10], CYAN_L, D, 0.8);
  poly(c, [cx, by - 15, cx - 2.8, by - 10, cx, by - 5.6], '#e6fbff');
  for (const [x, h] of [[7, 12], [41, 12]] as const) {
    spire(c, x, by - 1, h, 3);
    rect(c, x - 2.4, by - 7, 5, 2, color, D, 0.6);
  }
  for (const x of [15, 33]) {
    line(c, x, by, x, by - 8, WOOD_D, 1.4, 'butt');
    lantern(c, x, by - 10, 1.8, 4.4);
    circle(c, x, by - 10, 1, CYAN);
  }
  void SLATE;
}

/** budowle zaplecza Koszar Elfów; false dla innych typów */
export function elfFacility(c: Ctx, type: string, color: string): boolean {
  switch (type) {
    case 'stables': stables(c, color); return true;
    case 'infirmary': infirmary(c, color); return true;
    case 'drillyard': drillyard(c, color); return true;
    case 'siegeworks': siegeworks(c, color); return true;
    case 'mistyard': mistyard(c, color); return true;
  }
  void [shade, LEAF_L, window_];
  return false;
}
