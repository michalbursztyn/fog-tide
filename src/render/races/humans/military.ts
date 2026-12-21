// Ludzie: zaplecze Koszar (płótno 48×48, środek podstawy 24,38; rysunek w x 3..45, y 2..45).
// Ciemne drewno, wapienny kamień, czerwonobrązowa dachówka i płótno; barwa właściciela w proporcach,
// tarczach i lamówkach. Każda budowla ma jedną sylwetkę czytelną z daleka: bladoróg przy stajni (humans/herds),
// płócienny daszek lazaretu, słomiane kukły na piasku, żuraw nad warsztatem i krąg menhirów z mgłą.
// Krawędzie prostokątów leżą na parzystych jednostkach: po pomniejszeniu ×0,5 trafiają w siatkę pikseli.
import { circle, line, oval, poly, rect, shade, type Ctx } from '../types';
import { humanStables } from './herds';

const D = '#2b2018';
export const HM = {
  plaster: '#d6c6a2',
  plasterL: '#ebdfc2',
  plasterD: '#b49c74',
  wood: '#6b4a2c',
  woodD: '#47301c',
  woodL: '#8f6a42',
  woodLL: '#b08a5a',
  roof: '#9a4f32',
  roofL: '#bf6c4c',
  roofD: '#73361c',
  stone: '#a29c90',
  stoneL: '#c8c1b2',
  stoneD: '#77726a',
  canvas: '#ece5d2',
  canvasD: '#c5bba2',
  straw: '#ddb95a',
  strawD: '#a8893c',
  iron: '#5d636c',
  ironL: '#b4bac0',
  sand: '#cdb98c',
  sandL: '#ddcca2',
  sandD: '#a9956a',
  mist: '#7fd8ef',
  mistL: '#c6f3fc',
  herb: '#5f8a3e',
  herbL: '#93c066',
  glow: '#f6d58a',
  elk: '#5a3a24',
  elkL: '#7e5636',
  antler: '#efe2c0',
} as const;

const cx = 24;
const by = 38;

/** ściana z desek (x0..x1, góra..dół) z jasną lewą krawędzią */
export function planks(c: Ctx, x0: number, x1: number, top: number, bot: number, fill: string = HM.wood): void {
  rect(c, x0, top, x1 - x0, bot - top, fill, D);
  for (let x = x0 + 4; x < x1 - 1; x += 4) line(c, x, top + 1, x, bot - 1, shade(fill, -0.3), 1, 'butt');
  rect(c, x0 + 1, top + 1, 2, bot - top - 2, shade(fill, 0.25));
}

/** dach z dachówki w widoku z boku (okap szerszy niż kalenica), jasna lewa połać, ciemny okap */
export function tiledRoof(c: Ctx, x0: number, x1: number, eave: number, ridge: number, over = 2): void {
  poly(c, [x0 - over, eave, x0 + 2, ridge, x1 - 2, ridge, x1 + over, eave], HM.roof, D);
  poly(c, [x0 - over, eave, x0 + 2, ridge, x0 + 2 + (x1 - x0) * 0.32, ridge, x0 + (x1 - x0) * 0.3, eave], HM.roofL);
  line(c, x0 - over + 1, eave - 1, x1 + over - 1, eave - 1, HM.roofD, 2, 'butt');
  line(c, x0 + 3, ridge + 1, x1 - 3, ridge + 1, shade(HM.roofL, 0.3), 1.4, 'butt');
}

/** proporzec na drzewcu: podstawa (x, base), wysokość h */
export function pole(c: Ctx, x: number, base: number, h: number, color: string, dir = 1): void {
  line(c, x, base, x, base - h, D, 2.4, 'butt');
  line(c, x, base, x, base - h, HM.woodL, 1.2, 'butt');
  poly(c, [x, base - h, x + 9 * dir, base - h + 3, x, base - h + 6], color, D, 0.8);
  poly(c, [x, base - h, x + 4 * dir, base - h + 1.4, x, base - h + 2.6], shade(color, 0.35));
}

/** płot z żerdzi: słupki co `step`, dwie poprzeczki */
export function rails(c: Ctx, x0: number, x1: number, y: number, step = 5): void {
  line(c, x0, y - 5, x1, y - 5, D, 2.4);
  line(c, x0, y - 5, x1, y - 5, HM.woodLL, 1.4);
  line(c, x0, y - 2, x1, y - 2, D, 2.4);
  line(c, x0, y - 2, x1, y - 2, HM.wood, 1.4);
  for (let x = x0; x <= x1 + 0.1; x += step) {
    line(c, x, y + 0.5, x, y - 7, D, 3, 'butt');
    line(c, x, y + 0.5, x, y - 7, HM.woodL, 1.6, 'butt');
  }
}

/** Lazaret: dom z tynku pod dachówką, płócienny daszek w pasy barwy właściciela nad posłaniami i grządki ziół */
function infirmary(c: Ctx, color: string): void {
  // dom
  const x0 = 4, x1 = 22, eave = by - 18, base = by - 4;
  rect(c, x0, eave, x1 - x0, base - eave, HM.plaster, D);
  rect(c, x0 + 1, eave + 1, 4, base - eave - 2, HM.plasterL);
  rect(c, x0, base - 2, x1 - x0, 2, HM.stoneD);
  rect(c, 12, base - 8, 4, 8, HM.woodD, D, 0.8);
  rect(c, 6, eave + 4, 2, 2, HM.glow);
  rect(c, 18, eave + 4, 2, 2, HM.glow);
  poly(c, [x0 - 2, eave + 1, 13, eave - 10, x1 + 2, eave + 1], HM.roof, D);
  poly(c, [x0 - 2, eave + 1, 13, eave - 10, 13, eave + 1], HM.roofL);
  // znak: jasna tarcza z zielonym liściem
  circle(c, 13, eave - 2, 3, HM.canvas, D);
  poly(c, [11.6, eave - 0.6, 13, eave - 4.6, 14.6, eave - 1.6, 13, eave], HM.herb);
  // płócienny daszek na słupach
  const ax0 = 22, ax1 = 44, top = by - 16;
  for (const x of [ax0 + 2, ax1 - 2]) {
    line(c, x, by - 2, x, top + 2, D, 3, 'butt');
    line(c, x, by - 2, x, top + 2, HM.woodL, 1.6, 'butt');
  }
  poly(c, [ax0, top + 4, ax0 + 4, top - 2, ax1 - 4, top - 2, ax1, top + 4], HM.canvas, D);
  poly(c, [ax0, top + 4, ax0 + 4, top - 2, ax0 + 10, top - 2, ax0 + 8, top + 4], '#fbf7ea');
  for (let k = 0; k < 4; k++) {
    const x = ax0 + 1 + k * 5.5;
    poly(c, [x, top + 4, x + 5.5, top + 4, x + 4.4, top + 7, x + 1.1, top + 7], k % 2 ? HM.canvasD : color, D, 0.7);
  }
  // posłania pod daszkiem
  for (const x of [26, 34]) {
    rect(c, x, by - 8, 7, 3, HM.canvas, D, 0.8);
    rect(c, x, by - 8, 2, 3, '#ffffff');
    line(c, x + 1, by - 5, x + 1, by - 3, HM.woodD, 1.2, 'butt');
    line(c, x + 6, by - 5, x + 6, by - 3, HM.woodD, 1.2, 'butt');
  }
  // grządki ziół przed domem
  rect(c, 2, by - 4, 18, 4, '#5b4429', D, 0.8);
  for (let x = 4; x < 19; x += 3) oval(c, x, by - 3, 1.4, 2, x % 2 ? HM.herbL : HM.herb, shade(HM.herb, -0.5), 0, Math.PI * 2, 0.6);
}

/** słomiana kukła ćwiczebna z tarczą w barwie właściciela (podstawa x, y) */
function dummy(c: Ctx, x: number, y: number, color: string, shield = true): void {
  line(c, x, y, x, y - 16, D, 3, 'butt');
  line(c, x, y, x, y - 16, HM.woodL, 1.6, 'butt');
  line(c, x - 6, y - 11, x + 6, y - 11, D, 2.6, 'butt');
  line(c, x - 6, y - 11, x + 6, y - 11, HM.woodL, 1.4, 'butt');
  oval(c, x, y - 9, 3.6, 4.6, HM.straw, D);
  oval(c, x - 1, y - 10.4, 1.6, 2.4, shade(HM.straw, 0.25));
  circle(c, x, y - 16, 2.8, HM.straw, D);
  if (shield) {
    circle(c, x + 4, y - 8, 3.2, color, D);
    circle(c, x + 4, y - 8, 1.2, HM.ironL);
  }
}

/** stojak z włóczniami */
function rack(c: Ctx, x: number, y: number): void {
  for (const k of [1, 4, 7]) {
    line(c, x + k, y, x + k + 1, y - 16, D, 2.4);
    line(c, x + k, y, x + k + 1, y - 16, HM.woodLL, 1.2);
    poly(c, [x + k - 0.4, y - 15, x + k + 1, y - 19, x + k + 2.4, y - 15], HM.ironL, D, 0.6);
  }
  line(c, x - 1, y - 6, x + 10, y - 6, D, 2.6);
  line(c, x - 1, y - 6, x + 10, y - 6, HM.wood, 1.4);
}

/** Plac Ćwiczeń: piaszczysty plac z kredowym kręgiem, kukły z tarczami, stojak włóczni i daszek dowódcy */
function drillyard(c: Ctx, color: string): void {
  oval(c, cx, by - 6, 21, 8, HM.sand, D);
  oval(c, cx - 4, by - 8, 13, 4.4, HM.sandL);
  oval(c, cx + 3, by - 5, 9, 3, 'rgba(0,0,0,0)', '#f6efd8', 0, Math.PI * 2, 1.2);
  // daszek dowódcy z tyłu po lewej
  for (const x of [6, 16]) {
    line(c, x, by - 10, x, by - 21, D, 3, 'butt');
    line(c, x, by - 10, x, by - 21, HM.woodL, 1.6, 'butt');
  }
  poly(c, [4, by - 20, 8, by - 26, 14, by - 26, 18, by - 20], HM.roof, D);
  poly(c, [4, by - 20, 8, by - 26, 10, by - 26, 8, by - 20], HM.roofL);
  rect(c, 6, by - 13, 10, 2, HM.woodLL, D, 0.6);
  pole(c, 11, by - 26, 10, color);
  // kukły i stojak
  dummy(c, 24, by - 4, color);
  dummy(c, 34, by - 8, color, false);
  rack(c, 36, by - 1);
  line(c, 14, by - 4, 20, by - 5, HM.woodLL, 1.6);
}

/** Warsztat Machin: żuraw w kształcie litery A z belką na linie, kryty taran na kołach i stos bali */
function siegeworks(c: Ctx, color: string): void {
  oval(c, cx, by - 2, 19, 4.4, 'rgba(150,118,74,0.6)');
  // żuraw z tyłu po lewej
  for (const [x0, col] of [[6, HM.woodL], [20, HM.wood]] as const) {
    line(c, x0, by - 2, 13, by - 28, D, 4, 'butt');
    line(c, x0, by - 2, 13, by - 28, col, 2.4, 'butt');
  }
  line(c, 9, by - 14, 17, by - 14, D, 3);
  line(c, 9, by - 14, 17, by - 14, HM.woodL, 1.6);
  line(c, 12, by - 27, 30, by - 24, D, 3.6, 'butt');
  line(c, 12, by - 27, 30, by - 24, HM.woodLL, 2, 'butt');
  circle(c, 13, by - 27, 1.8, HM.iron, D, 0.6);
  line(c, 28, by - 24, 28, by - 20, '#ddd4b6', 1.2);
  poly(c, [21, by - 20, 33, by - 20, 33, by - 16, 21, by - 16], HM.woodLL, D);
  rect(c, 31, by - 20, 3, 4, HM.iron, D, 0.6);
  pole(c, 13, by - 28, 8, color);
  // kryty taran na kołach z przodu po prawej
  const x0 = 20, x1 = 40, base = by - 4;
  poly(c, [x0, base, x0 + 3, base - 9, x1 - 3, base - 9, x1, base], HM.wood, D);
  poly(c, [x0 - 1, base - 6, x0 + 4, base - 13, x1 - 4, base - 13, x1 + 1, base - 6], HM.canvasD, D);
  poly(c, [x0 - 1, base - 6, x0 + 4, base - 13, x0 + 9, base - 13, x0 + 6, base - 6], HM.canvas);
  for (let x = x0 + 4; x < x1 - 2; x += 5) line(c, x, base - 12, x - 2, base - 6.6, shade(HM.canvasD, -0.25), 1);
  rect(c, x1 - 2, base - 6, 6, 4, HM.woodLL, D);
  rect(c, x1 + 2, base - 7, 3, 6, HM.iron, D, 0.8);
  for (const x of [x0 + 4, x1 - 5]) {
    circle(c, x, base + 1, 3.4, HM.woodL, D);
    circle(c, x, base + 1, 1.2, HM.woodD);
  }
  // stos bali
  for (const [x, y] of [[4, by - 2], [8, by - 2], [6, by - 5.6]] as const) circle(c, x, y, 2, '#c49a6c', D, 0.8);
}

/** menhir kręgu: podstawa (x, base), wysokość h */
function menhir(c: Ctx, x: number, base: number, h: number, w = 3.4): void {
  poly(c, [x - w, base, x - w * 0.8, base - h * 0.7, x - w * 0.2, base - h, x + w * 0.7, base - h * 0.85, x + w, base], HM.stone, D);
  poly(c, [x - w, base, x - w * 0.8, base - h * 0.7, x - w * 0.2, base - h, x - w * 0.1, base], HM.stoneL);
  poly(c, [x + w * 0.45, base, x + w * 0.7, base - h * 0.85, x + w, base], HM.stoneD);
}

/** Krąg Mgły: menhiry wokół kamiennej misy, z której wznosi się słup mgły, latarnie z błękitnym światłem */
function mistyard(c: Ctx, color: string): void {
  oval(c, cx, by - 5, 20, 7, 'rgba(127,216,239,0.42)');
  oval(c, cx, by - 5, 16, 5, HM.stoneD, D);
  oval(c, cx, by - 6, 14, 3.6, '#949086');
  // tylne menhiry
  for (const [x, h] of [[11, 14], [24, 18], [37, 14]] as const) menhir(c, x, by - 8, h);
  // misa i słup mgły
  oval(c, cx, by - 6, 7, 2.6, HM.stoneL, D);
  oval(c, cx, by - 6.4, 5.4, 1.6, HM.mist);
  poly(c, [cx - 4, by - 7, cx - 2, by - 22, cx + 2, by - 24, cx + 4, by - 7], 'rgba(198,243,252,0.85)');
  oval(c, cx, by - 22, 5, 3, 'rgba(198,243,252,0.85)');
  oval(c, cx - 1, by - 12, 2, 4, '#ffffff');
  // przednie menhiry z pasem barwy właściciela
  for (const [x, h] of [[7, 12], [41, 12]] as const) {
    menhir(c, x, by - 1, h, 3.6);
    rect(c, x - 3, by - 7, 6, 2, color, D, 0.6);
  }
  // latarnie z błękitnym światłem
  for (const x of [15, 33]) {
    line(c, x, by, x, by - 9, D, 2.6, 'butt');
    line(c, x, by, x, by - 9, HM.woodL, 1.2, 'butt');
    circle(c, x, by - 11, 4, 'rgba(127,216,239,0.45)');
    rect(c, x - 2, by - 13, 4, 4, HM.mistL, D, 0.8);
  }
}

/** budowle zaplecza Koszar Ludzi; false dla innych typów */
export function humanFacility(c: Ctx, type: string, color: string): boolean {
  switch (type) {
    case 'stables': humanStables(c, 1, color, true); return true;
    case 'infirmary': infirmary(c, color); return true;
    case 'drillyard': drillyard(c, color); return true;
    case 'siegeworks': siegeworks(c, color); return true;
    case 'mistyard': mistyard(c, color); return true;
  }
  return false;
}
