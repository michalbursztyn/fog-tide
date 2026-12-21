// Orkowie: zaplecze Koszar (płótno 48×48, środek podstawy 24,38; rysunek w x 3..45, y 2..45).
// Bale, kamień polny, skóry i żelazo: zagroda dzików z palisady, namiot znachorki ze skór,
// ubity plac z kukłami na palach, żuraw z bali nad krytym taranem i krąg menhirów w żelaznych obręczach.
import { circle, line, oval, poly, rect, shade, type Ctx } from '../types';
import { coneRoof, fireBasket, flagPole, hall, K, logEnd, post, roundShield, stake, warBanner } from './kit';

const D = K.dark;
const cx = 24;
const by = 38;
const BOAR = '#3a302a';
const BOAR_L = '#6a5a4c';
const TUSK = '#f2e8d0';
const MUD = 'rgba(92,70,48,0.75)';
const SAND = '#6e5c44';
const SAND_L = '#857053';
const HERB = '#6f8f45';
const HERB_L = '#9cba62';
const MIST_FIRE = '#7fd8ef';

/** dzik z boku (ryj w prawo), racice na y */
function boar(c: Ctx, x: number, y: number): void {
  for (const lx of [-4.4, -1.8, 2.4, 4.8]) {
    line(c, x + lx, y - 4, x + lx, y, D, 2.6, 'butt');
    line(c, x + lx, y - 4, x + lx, y, '#3a2e24', 1.4, 'butt');
  }
  oval(c, x, y - 6, 7, 4.2, BOAR, D);
  // szczecina na grzbiecie
  poly(c, [x - 6, y - 8, x - 4, y - 11.4, x - 1.6, y - 10, x + 0.6, y - 12, x + 2.6, y - 10.2, x + 4.6, y - 10.6, x + 6, y - 8], BOAR_L, D, 0.8);
  // łeb, ryj i kły
  poly(c, [x + 5, y - 9, x + 9.6, y - 8, x + 11.6, y - 5.4, x + 10.6, y - 3.6, x + 6, y - 3.4], BOAR, D);
  rect(c, x + 10.4, y - 6.4, 2, 2.4, '#8a6a5a', D, 0.6);
  poly(c, [x + 9, y - 4.4, x + 9.6, y - 7.6, x + 10.6, y - 4.2], TUSK, D, 0.6);
  rect(c, x + 7, y - 8, 1.6, 1.6, '#1a120c');
  poly(c, [x + 5.4, y - 9, x + 6.4, y - 12, x + 7.6, y - 9.4], BOAR_L, D, 0.6);
}

/** Zagroda Dzików: niski chlew z bali pod skórami, palisada z palików wokół błotnistego wybiegu i dzik */
function stables(c: Ctx, color: string): void {
  oval(c, 30, by - 3, 15, 5, MUD);
  hall(c, 6, 24, by - 2, by - 12, by - 19, 5, { stone: 2, over: 2, horns: true });
  rect(c, 10, by - 10, 6, 8, K.door, D, 0.8);
  rect(c, 10, by - 10, 6, 2, K.logL);
  rect(c, 19, by - 9, 3, 3, K.window);
  // koryto
  rect(c, 20, by - 4, 8, 3, K.logM, D, 0.8);
  rect(c, 21, by - 4, 6, 1, '#6a8a9a');
  // palisada wybiegu z tyłu, dzik przed nią
  for (let x = 26; x <= 44; x += 3) stake(c, x, by - 9, 8, 2.8, x % 6 ? K.logL : K.logM);
  line(c, 25, by - 12, 45, by - 12, K.logD, 1.4);
  boar(c, 31, by - 1);
  warBanner(c, 4, by - 1, 20, color, 6, 8);
}

/** Namiot Znachorki: stożek ze skór na tyczkach, totem z kości, suszarnia ziół i kocioł na ogniu */
function infirmary(c: Ctx, color: string): void {
  oval(c, cx, by - 2, 18, 4, 'rgba(92,70,48,0.5)');
  // suszarnia ziół z prawej
  post(c, 33, by - 1, by - 15, 2);
  post(c, 44, by - 1, by - 15, 2);
  line(c, 32, by - 14, 45, by - 14, K.logL, 1.6);
  for (let x = 34.4; x < 43.6; x += 2.8) poly(c, [x - 1.2, by - 13.4, x + 1.2, by - 13.4, x, by - 8.6], x % 5.6 > 2.8 ? HERB_L : HERB, D, 0.5);
  // namiot
  coneRoof(c, 17, by - 3, 12, by - 29, K.hideM);
  poly(c, [13, by - 3, 17, by - 13, 21, by - 3], K.door, D, 0.8);
  poly(c, [14.4, by - 3, 17, by - 10, 17, by - 3], color);
  // malowany znak liścia na skórze
  poly(c, [9.6, by - 9, 11, by - 14, 12.6, by - 9.6, 11, by - 8], HERB_L, D, 0.6);
  // kocioł na ogniu
  line(c, 26, by - 1, 29, by - 9, K.ironD, 1.4);
  line(c, 32, by - 1, 29, by - 9, K.ironD, 1.4);
  oval(c, 29, by - 4, 3.6, 2.8, K.ironD, D);
  oval(c, 29, by - 6.4, 3, 1, '#7fb060');
  circle(c, 29, by - 0.8, 2, K.ember);
  circle(c, 30.4, by - 10.6, 1.6, 'rgba(160,200,140,0.6)');
  circle(c, 31.6, by - 13.6, 1.2, 'rgba(160,200,140,0.45)');
  // totem z czaszką
  post(c, 4.6, by - 1, by - 18, 2.4, K.log);
  oval(c, 4.6, by - 19.4, 2.6, 2.4, '#e8dcc0', D, 0, Math.PI * 2, 0.8);
  rect(c, 3.4, by - 19.8, 1, 1, D);
  rect(c, 5, by - 19.8, 1, 1, D);
}

/** kukła z hali na palu: wór skóry z tarczą */
function dummy(c: Ctx, x: number, base: number, color: string, shield = true): void {
  post(c, x, base, base - 16, 2.4, K.log);
  line(c, x - 6, base - 11, x + 6, base - 11, D, 2.6, 'butt');
  line(c, x - 6, base - 11, x + 6, base - 11, K.logL, 1.4, 'butt');
  oval(c, x, base - 9, 3.8, 4.6, K.thatchL, D);
  oval(c, x - 1, base - 10.4, 1.4, 2.4, '#e2d4a0');
  circle(c, x, base - 16.4, 2.8, K.thatchL, D);
  line(c, x - 2, base - 6, x + 2, base - 6, K.rope, 1);
  if (shield) roundShield(c, x + 4.2, base - 8, 3, color);
}

/** Plac Ćwiczeń: ubita ziemia w kręgu palików, kukły na palach, stojak z toporami i bęben */
function drillyard(c: Ctx, color: string): void {
  oval(c, cx, by - 6, 21, 8, SAND, D);
  oval(c, cx - 4, by - 8, 13, 4.4, SAND_L);
  // paliki na skraju placu (z tyłu)
  for (const x of [5, 11, 37, 43]) stake(c, x, by - 9 - (x > 20 && x < 30 ? 1 : 0), 7, 2.6);
  dummy(c, 18, by - 5, color);
  dummy(c, 30, by - 8, color, false);
  // stojak z toporami
  post(c, 37, by - 1, by - 9, 2);
  post(c, 45, by - 1, by - 9, 2);
  line(c, 36, by - 8, 46, by - 8, K.logL, 1.6);
  for (const x of [39, 43]) {
    line(c, x, by - 1, x, by - 13, K.logL, 1.4);
    poly(c, [x, by - 13, x + 3, by - 14, x + 3, by - 10, x, by - 11], K.ironL, D, 0.6);
  }
  // bęben wojenny
  oval(c, 8, by - 5, 4, 1.6, K.hideL, D, 0, Math.PI * 2, 0.8);
  rect(c, 4, by - 5, 8, 4, K.logM, D, 0.8);
  line(c, 4, by - 3, 12, by - 3, K.logD, 1);
  warBanner(c, 24, by - 11, 20, color, 7, 9);
}

/** Warsztat Machin: żuraw z bali z kłodą na linie, kryty skórami taran z żelaznym łbem i stos bali */
function siegeworks(c: Ctx, color: string): void {
  oval(c, cx, by - 2, 19, 4.4, 'rgba(92,70,48,0.55)');
  for (const [x0, col] of [[6, K.logL], [20, K.log]] as const) {
    line(c, x0, by - 2, 13, by - 28, D, 4.4, 'butt');
    line(c, x0, by - 2, 13, by - 28, col, 2.8, 'butt');
  }
  line(c, 9, by - 14, 17, by - 14, D, 3);
  line(c, 9, by - 14, 17, by - 14, K.logM, 1.6);
  line(c, 12, by - 27, 30, by - 24, D, 3.6, 'butt');
  line(c, 12, by - 27, 30, by - 24, K.logL, 2.2, 'butt');
  rect(c, 11, by - 29, 4, 4, K.iron, D, 0.8);
  line(c, 28, by - 24, 28, by - 20, K.rope, 1.2);
  rect(c, 20, by - 20, 14, 4, K.logM, D);
  logEnd(c, 20, by - 18, 2.2, true);
  flagPole(c, 13, by - 29, 7, color);
  // kryty taran
  const x0 = 20, x1 = 40, base = by - 4;
  rect(c, x0 + 2, base - 8, x1 - x0 - 4, 8, K.logM, D);
  poly(c, [x0 - 1, base - 6, x0 + 4, base - 13, x1 - 4, base - 13, x1 + 1, base - 6], K.hide, D);
  poly(c, [x0 - 1, base - 6, x0 + 4, base - 13, x0 + 9, base - 13, x0 + 6, base - 6], K.hideL);
  line(c, x0 + 4, base - 12.6, x1 - 4, base - 12.6, K.logD, 1.6);
  rect(c, x1 - 2, base - 6, 4, 4, K.logL, D, 0.8);
  rect(c, x1 + 1, base - 7, 3, 6, K.iron, D, 0.8);
  for (const x of [x0 + 4, x1 - 5]) {
    circle(c, x, base + 1, 3.4, K.logM, D);
    circle(c, x, base + 1, 1.2, K.ironD);
  }
  for (const [x, y] of [[5, by - 2], [9, by - 2], [7, by - 5.6]] as const) logEnd(c, x, y, 2, x !== 9);
}

/** menhir kręgu w żelaznych obręczach */
function menhir(c: Ctx, x: number, base: number, h: number, w = 3.4): void {
  poly(c, [x - w, base, x - w * 0.8, base - h * 0.7, x - w * 0.2, base - h, x + w * 0.7, base - h * 0.85, x + w, base], K.stone, D);
  poly(c, [x - w, base, x - w * 0.8, base - h * 0.7, x - w * 0.2, base - h, x - w * 0.1, base], K.stoneL);
  poly(c, [x + w * 0.45, base, x + w * 0.7, base - h * 0.85, x + w, base], K.stoneD);
  rect(c, x - w * 0.9, base - h * 0.45, w * 1.8, 2, K.iron);
}

/** kosz z błękitnym ogniem mgły na palu */
function mistBasket(c: Ctx, x: number, base: number, h: number): void {
  post(c, x, base, base - h, 2, K.log);
  circle(c, x, base - h - 3, 5, 'rgba(127,216,239,0.4)');
  poly(c, [x - 3, base - h, x + 3, base - h, x + 2, base - h + 3, x - 2, base - h + 3], K.ironD, D, 0.8);
  poly(c, [x - 2.4, base - h, x - 1, base - h - 3.6, x + 0.4, base - h - 1.6, x + 1.4, base - h - 4.4, x + 2.4, base - h], MIST_FIRE);
  circle(c, x, base - h - 1, 1, '#ffffff');
}

/** Krąg Mgły: menhiry w żelaznych obręczach wokół jamy, z której bije słup mgły, i kosze z błękitnym ogniem */
function mistyard(c: Ctx, color: string): void {
  oval(c, cx, by - 5, 20, 7, 'rgba(127,216,239,0.42)');
  oval(c, cx, by - 5, 16, 5, K.stoneD, D);
  oval(c, cx, by - 6, 14, 3.6, '#857f74');
  for (const [x, h] of [[11, 14], [24, 18], [37, 14]] as const) menhir(c, x, by - 8, h);
  oval(c, cx, by - 6, 6, 2.4, '#2a2420', D);
  poly(c, [cx - 4, by - 7, cx - 2, by - 22, cx + 2, by - 24, cx + 4, by - 7], 'rgba(198,243,252,0.85)');
  oval(c, cx, by - 22, 5, 3, 'rgba(198,243,252,0.85)');
  oval(c, cx - 1, by - 12, 2, 4, '#ffffff');
  for (const [x, h] of [[7, 12], [41, 12]] as const) {
    menhir(c, x, by - 1, h, 3.6);
    rect(c, x - 3, by - 9, 6, 2, color, D, 0.6);
  }
  for (const x of [15, 33]) mistBasket(c, x, by, 7);
  void fireBasket;
}

/** budowle zaplecza Koszar Orków; false dla innych typów */
export function orcFacility(c: Ctx, type: string, color: string): boolean {
  switch (type) {
    case 'stables': stables(c, color); return true;
    case 'infirmary': infirmary(c, color); return true;
    case 'drillyard': drillyard(c, color); return true;
    case 'siegeworks': siegeworks(c, color); return true;
    case 'mistyard': mistyard(c, color); return true;
  }
  void shade;
  return false;
}
