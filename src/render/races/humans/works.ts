// Ludzie: rozbudowane zakłady osad (sim/works). Poziom 2 na płótnie 48×48 (środek podstawy 24,38),
// poziom 3 na płótnie 64×60 (środek podstawy 32,50), jak ognisko Grodu: większa bryła czytelna z oddali.
// Te same materiały co zaplecze Koszar (HM): ciemne drewno, wapień, dachówka, słoma i płótno. Barwa i znak
// właściciela na proporcu. Łany Zagrody i Folwarku oraz szkółkę lasu maluje warstwa osad (townArt).
// Wyrąb ma już wspólną gramatykę rozbudowy (plan rozwoju z 25.10): jeden rdzeń na wszystkich poziomach,
// ta sama szerokość rysunku i skład przy zakładzie. Pola i Skraplacze przejdą na nią w kolejnym kroku.
import { SPECS } from '../../../content/specs';
import { circle, line, oval, pennant, poly, rect, shade, type Ctx } from '../types';
import { HM, planks, rails, tiledRoof } from './military';

const D = '#2b2018';

/** płótno i punkt oparcia rozbudowanego zakładu według poziomu */
export const WORK_CANVAS: Record<2 | 3, { w: number; h: number; origin: number }> = {
  2: { w: 48, h: 48, origin: 0.72 },
  3: { w: 64, h: 60, origin: 0.8 },
};

/**
 * Wyrąb na poziomach 2 i 3: płótno 48×60 o szerokości zwykłej budowli, podstawa (24,50). Dodatkowe 12 px
 * w górę mieści żuraw Ciesielni. Punkt oparcia stawia podstawę dokładnie tam, gdzie stoi Wyrąb poziomu 1
 * (zwykła budowla 48×48, podstawa 38, oparcie 0,72), więc rozbudowa niczego nie przesuwa.
 */
export const LUMBER_CANVAS = { w: 48, h: 60, base: 50, origin: (0.72 * (48 / 2 + 2) + (60 - 48) / 2) / (60 / 2 + 2) } as const;

/** płótno i punkt oparcia zakładu danego rodzaju i poziomu (poziom 2+) */
export function workCanvas(type: string, tier: number): { w: number; h: number; origin: number } {
  return type === 'lumber' ? LUMBER_CANVAS : WORK_CANVAS[tier >= 3 ? 3 : 2];
}

/** dach słomiany: rzędy strzechy przycięte do połaci, jasna lewa strona */
function thatch(c: Ctx, x0: number, x1: number, eave: number, ridge: number, over = 3): void {
  const l0 = x0 - over, r0 = x1 + over, l1 = x0 + 3, r1 = x1 - 3;
  poly(c, [l0, eave, l1, ridge, r1, ridge, r0, eave], HM.straw, D);
  poly(c, [l0, eave, l1, ridge, l1 + (r1 - l1) * 0.3, ridge, l0 + (r0 - l0) * 0.28, eave], shade(HM.straw, 0.22));
  for (let y = ridge + 3; y < eave - 1; y += 3) {
    const t = (y - ridge) / (eave - ridge);
    line(c, l1 + (l0 - l1) * t + 1, y, r1 + (r0 - r1) * t - 1, y, HM.strawD, 1, 'butt');
  }
  line(c, l0 + 1, eave - 1, r0 - 1, eave - 1, shade(HM.strawD, -0.2), 2, 'butt');
  line(c, l1 + 1, ridge + 1, r1 - 1, ridge + 1, shade(HM.straw, 0.35), 1.4, 'butt');
}

/** ściana z tynku z jasną lewą krawędzią i podmurówką */
function plaster(c: Ctx, x0: number, x1: number, top: number, bot: number): void {
  rect(c, x0, top, x1 - x0, bot - top, HM.plaster, D);
  rect(c, x0 + 1, top + 1, 3, bot - top - 2, HM.plasterL);
  rect(c, x0, bot - 2, x1 - x0, 2, HM.stoneD);
}

function windowLit(c: Ctx, x: number, y: number): void {
  rect(c, x, y, 3, 3, HM.glow, D, 0.6);
  line(c, x + 1.5, y, x + 1.5, y + 3, HM.woodD, 0.6, 'butt');
}

/** stóg siana z tyczką */
function haystack(c: Ctx, x: number, y: number, r = 6): void {
  oval(c, x, y - r * 0.9, r, r * 1.1, HM.straw, D, Math.PI, Math.PI * 2);
  rect(c, x - r, y - r * 0.9, r * 2, r * 0.9, HM.straw, D, 0.8);
  oval(c, x - r * 0.35, y - r * 1.2, r * 0.35, r * 0.5, shade(HM.straw, 0.3));
  line(c, x, y - r * 2, x, y - r * 2.6, HM.woodD, 1.4, 'butt');
}

/** wóz z dwoma kołami (bok w prawo), opcjonalny ładunek */
function cart(c: Ctx, x: number, y: number, load: string | null): void {
  if (load) oval(c, x + 5, y - 6, 6, 3, load, D);
  rect(c, x, y - 5, 11, 3, HM.woodL, D, 0.8);
  line(c, x + 11, y - 4, x + 15, y - 2, HM.woodD, 1.2);
  circle(c, x + 2.5, y - 1, 2.4, HM.wood, D);
  circle(c, x + 2.5, y - 1, 0.8, HM.woodD);
}

/** kolektor mgły: czasza na ramieniu, z jasnym połyskiem */
function dish(c: Ctx, x: number, y: number, r: number): void {
  oval(c, x, y, r, r * 0.34, '#b8c9cf', D);
  oval(c, x - r * 0.3, y - r * 0.06, r * 0.35, r * 0.12, '#e6f3f6');
  oval(c, x, y + 0.5, r * 0.55, r * 0.16, HM.mist);
}

/** słup na palach z poprzeczkami */
function stilts(c: Ctx, x0: number, x1: number, top: number, bot: number): void {
  for (const x of [x0, x1]) {
    line(c, x, bot, x, top, D, 3, 'butt');
    line(c, x, bot, x, top, HM.woodL, 1.6, 'butt');
  }
  line(c, x0, bot - 4, x1, top + 4, HM.woodD, 1.2);
  line(c, x1, bot - 4, x0, top + 4, HM.woodD, 1.2);
  line(c, x0, top + 2, x1, top + 2, D, 2.6, 'butt');
  line(c, x0, top + 2, x1, top + 2, HM.woodLL, 1.4, 'butt');
}

/** świecąca kadź z Esencją */
function vat(c: Ctx, x: number, y: number, r: number): void {
  oval(c, x, y - 4, r + 3, r * 0.6 + 2, 'rgba(127,216,239,0.35)');
  rect(c, x - r, y - 7, r * 2, 7, HM.wood, D, 0.8);
  line(c, x - r, y - 4, x + r, y - 4, HM.iron, 1, 'butt');
  oval(c, x, y - 7, r, r * 0.4, HM.mist, D, 0, Math.PI * 2, 0.8);
  oval(c, x - r * 0.3, y - 7.2, r * 0.35, r * 0.14, HM.mistL);
}

// ------------------------------------------------------------ Pola

/** Zagroda: stodoła pod strzechą z wrotami, stóg siana, wóz ze snopami i płot podwórza */
function farmstead(c: Ctx, color: string): void {
  const by = 38;
  oval(c, 25, by - 2, 20, 4.4, 'rgba(122,94,58,0.6)');
  const x0 = 6, x1 = 28, eave = by - 15, base = by - 2;
  planks(c, x0, x1, eave, base);
  rect(c, x0, base - 2, x1 - x0, 2, HM.stoneD);
  // dwuskrzydłowe wrota z ukośnymi zastrzałami
  rect(c, 10, base - 12, 12, 12, '#3a2614', D);
  line(c, 16, base - 12, 16, base, HM.woodD, 1.2, 'butt');
  line(c, 10, base - 12, 16, base, HM.woodL, 1, 'butt');
  line(c, 22, base - 12, 16, base, HM.woodL, 1, 'butt');
  thatch(c, x0, x1, eave, eave - 13);
  rect(c, 14, eave - 7, 4, 3, '#2a1c12', D, 0.6);
  rect(c, 14, eave - 5, 4, 1, HM.straw);
  pennant(c, 26, eave - 8, color, 11, D);
  haystack(c, 37, by - 3, 6);
  cart(c, 29, by + 2, HM.straw);
  rails(c, 5, 13, by + 3, 4);
}

/** Folwark: dwór z gankiem, spichrz na kamiennych słupkach, stodoła ze stogiem i ogrodzone podwórze */
function manorFarm(c: Ctx, color: string): void {
  const by = 50;
  oval(c, 32, by - 3, 29, 6, 'rgba(122,94,58,0.6)');
  // spichrz z tyłu po prawej: na słupkach, deski i dachówka
  const g0 = 38, g1 = 58, gEave = by - 22, gBase = by - 8;
  for (const x of [g0 + 2, g0 + 9, g1 - 6]) rect(c, x, gBase, 3, 5, HM.stone, D, 0.8);
  planks(c, g0, g1, gEave, gBase, HM.woodL);
  rect(c, g0 + 8, gBase - 9, 5, 9, HM.woodD, D, 0.8);
  line(c, g0 + 9, gBase + 5, g0 + 12, gBase - 1, HM.woodLL, 1.2);
  tiledRoof(c, g0, g1, gEave, gEave - 9);
  // dwór z przodu po lewej
  const m0 = 6, m1 = 36, mEave = by - 18, mBase = by - 2;
  plaster(c, m0, m1, mEave, mBase);
  for (const x of [8, 14, 26, 32]) windowLit(c, x - 1, mEave + 5);
  tiledRoof(c, m0, m1, mEave, mEave - 12, 3);
  // ganek z dwiema kolumnami i trójkątnym szczytem
  rect(c, 16, mBase - 10, 8, 10, '#3a2614', D, 0.8);
  for (const x of [14, 25]) {
    line(c, x, mBase, x, mBase - 11, D, 3, 'butt');
    line(c, x, mBase, x, mBase - 11, HM.plasterL, 1.6, 'butt');
  }
  poly(c, [12, mBase - 11, 19.5, mBase - 17, 27, mBase - 11], HM.plasterL, D);
  circle(c, 19.5, mBase - 13, 1.2, color);
  // komin i proporzec
  rect(c, 29, mEave - 13, 4, 6, HM.stoneD, D, 0.8);
  pennant(c, 8, mEave - 10, color, 12, D);
  // stóg i płot podwórza
  haystack(c, 50, by - 2, 6);
  rails(c, 40, 58, by + 4, 6);
  rails(c, 5, 11, by + 4, 3);
  // worki z ziarnem przy spichrzu
  for (const [x, y] of [[41, by - 3], [44, by - 2]] as const) oval(c, x, y, 2.4, 2, HM.canvas, D, 0, Math.PI * 2, 0.7);
}

// ------------------------------------------------------------ Wyręby

// Jedna linia, jeden rdzeń: chata drwala z bali stoi w tym samym miejscu i z tymi samymi ścianami, drzwiami
// i oknem na każdym poziomie. Leśniczówka (2) kładzie na niej gont i dostawia z prawej wiatę na drewno (sadzonki
// na zrębie wokół maluje warstwa osad). Ciesielnia (3, Warsztat) stawia chatę na kamiennej podmurówce pod dachówką, z kominem; wiata
// rośnie w piętrowy skład belek z żurawiem i tablicą Warsztatu. Rysunek nie wychodzi poza x 3..45 na
// żadnym poziomie: zakład rośnie w górę, nie na sąsiednie pola. Sągi przed chatą i drwala przy pniaku
// dokłada renderer (WorldScene) według stanu zakładu.

/** skład sągów przed chatą: środek podstawy (x, przesunięcie od podstawy bryły) */
export const LUMBER_STORE: [number, number] = [10, 4];
/** drwal przy pniaku: środek stóp (x, przesunięcie od podstawy bryły); pniak stoi 5 px dalej w prawo, przed wiatą */
export const LUMBER_WOODMAN: [number, number] = [31, 2];

const LOG = '#c49a6c';
const SHINGLE = { base: '#7d6c58', light: '#a6957c', joint: '#4f4234', eave: '#3e3328' } as const;
const TILE_COVER = { base: HM.roof, light: HM.roofL, joint: HM.roofD, eave: shade(HM.roofD, -0.2) } as const;

/** ściana z poziomych bali z jasnym wierzchem każdego bala i czołami na narożach */
function logWall(c: Ctx, x0: number, x1: number, top: number, bot: number): void {
  rect(c, x0, top, x1 - x0, bot - top, HM.wood, D);
  for (let y = top + 3; y < bot - 0.5; y += 3) line(c, x0 + 1, y, x1 - 1, y, HM.woodD, 1, 'butt');
  for (let y = top + 1.2; y < bot - 1; y += 3) line(c, x0 + 2, y, x1 - 2, y, shade(HM.wood, 0.2), 0.8, 'butt');
  for (let y = top + 1.5; y < bot - 0.5; y += 3) {
    circle(c, x0, y, 1.5, LOG, D, 0.6);
    circle(c, x1, y, 1.5, shade(LOG, -0.18), D, 0.6);
  }
}

/** dach chaty: ta sama bryła na każdym poziomie; zmienia się pokrycie (1 strzecha, 2 gont, 3 dachówka) */
function cabinRoof(c: Ctx, x0: number, x1: number, eave: number, ridge: number, cover: number): void {
  if (cover <= 1) {
    thatch(c, x0, x1, eave, ridge);
    return;
  }
  const m = cover === 2 ? SHINGLE : TILE_COVER;
  const l0 = x0 - 3, r0 = x1 + 3, l1 = x0 + 3, r1 = x1 - 3;
  poly(c, [l0, eave, l1, ridge, r1, ridge, r0, eave], m.base, D);
  poly(c, [l0, eave, l1, ridge, l1 + (r1 - l1) * 0.3, ridge, l0 + (r0 - l0) * 0.28, eave], m.light);
  const step = cover === 2 ? 2.5 : 3;
  for (let y = ridge + step, row = 0; y < eave - 1; y += step, row++) {
    const t = (y - ridge) / (eave - ridge);
    const a = l1 + (l0 - l1) * t + 1, b = r1 + (r0 - r1) * t - 1;
    line(c, a, y, b, y, m.joint, cover === 2 ? 0.8 : 1, 'butt');
    // fugi gontu i dachówki przesunięte co rząd
    for (let x = a + (row % 2 ? 2 : 4); x < b - 1; x += cover === 2 ? 4 : 5) line(c, x, y - step + 0.6, x, y - 0.4, m.joint, 0.6, 'butt');
  }
  line(c, l0 + 1, eave - 1, r0 - 1, eave - 1, m.eave, 2, 'butt');
  line(c, l1 + 1, ridge + 1, r1 - 1, ridge + 1, shade(m.light, 0.3), 1.4, 'butt');
}

/** pniak do rąbania z drzazgami wokół (siekierę trzyma drwal, którego dokłada renderer) */
function choppingBlock(c: Ctx, x: number, y: number): void {
  oval(c, x + 1, y + 0.6, 6, 1.6, 'rgba(10,10,20,0.25)');
  rect(c, x - 4, y - 4, 8, 4.5, HM.wood, D, 0.8);
  line(c, x - 2, y - 3, x - 2, y, HM.woodD, 0.8, 'butt');
  line(c, x + 2, y - 3, x + 2, y, HM.woodD, 0.8, 'butt');
  oval(c, x, y - 4, 4, 1.5, '#d8b788', D, 0, Math.PI * 2, 0.8);
  circle(c, x, y - 4, 0.8, HM.woodLL);
  for (const [dx, dy] of [[-7, 0.6], [6, 0.2], [-5, 1.8], [4, 1.6]] as const) line(c, x + dx, y + dy, x + dx + 2, y + dy - 0.6, '#e0c48e', 1, 'butt');
}

/** długa kłoda na ziemi, czołem do patrzącego po lewej */
function log(c: Ctx, x0: number, x1: number, y: number, r = 1.8): void {
  rect(c, x0, y - r * 2, x1 - x0, r * 2, '#8a6440', D, 0.7);
  line(c, x0 + 1, y - r * 1.5, x1 - 1, y - r * 1.5, shade('#8a6440', 0.25), 0.8, 'butt');
  circle(c, x0, y - r, r, LOG, D, 0.7);
  circle(c, x0, y - r, r * 0.4, HM.woodLL);
}

/** wiata przy prawej ścianie chaty: słupy, daszek pulpitowy, kłody w środku; `loft` to piętro Ciesielni */
function lumberShed(c: Ctx, by: number, loft: boolean, color: string): void {
  const x0 = 23, x1 = 44, floor = by - 1;
  const top = by - (loft ? 25 : 13);
  rect(c, x0, top + 2, x1 - x0, floor - top - 2, loft ? '#4d3826' : '#3a2a1c');
  if (loft) {
    // piętro: pomost z belkami gotowego budulca, pod nim pocięte deski
    for (let r = 0; r < 3; r++) {
      rect(c, x0 + 3 + (r % 2) * 3, by - 16 - r * 3, x1 - x0 - 8, 3, r % 2 ? HM.woodLL : LOG, D, 0.6);
      circle(c, x1 - 4 - (r % 2) * 2, by - 14.5 - r * 3, 1.4, '#e0c48e', D, 0.5);
    }
    line(c, x0, by - 13, x1, by - 13, D, 3, 'butt');
    line(c, x0, by - 13, x1, by - 13, HM.woodL, 1.6, 'butt');
    for (let r = 0; r < 2; r++) rect(c, x0 + 4, by - 4 - r * 3, x1 - x0 - 10 + r * 3, 2.4, '#d8b788', D, 0.5);
  } else {
    log(c, x0 + 4, x1 - 3, by - 2, 1.7);
    log(c, x0 + 6, x1 - 5, by - 5.4, 1.7);
  }
  for (const x of [x0 + 1, x1 - 1, ...(loft ? [(x0 + x1) / 2] : [])]) {
    line(c, x, floor, x, top + 1, D, 3, 'butt');
    line(c, x, floor, x, top + 1, HM.woodL, 1.6, 'butt');
  }
  // daszek pulpitowy: wyżej przy chacie, niżej na zewnątrz
  const rise = 4;
  const cover = loft ? TILE_COVER : SHINGLE;
  poly(c, [x0 - 2, top - rise, x1 + 2, top, x1 + 2, top + 2, x0 - 2, top - rise + 2], cover.base, D);
  poly(c, [x0 - 2, top - rise, x0 + 6, top - rise + 0.8, x0 + 6, top - rise + 2.8, x0 - 2, top - rise + 2], cover.light);
  for (let x = x0 + 2; x < x1; x += 4) {
    const y = top - rise + ((x - x0) / (x1 - x0)) * rise;
    line(c, x, y + 0.6, x, y + 2, cover.joint, 0.6, 'butt');
  }
  if (!loft) return;
  // tablica Warsztatu (barwa specjalizacji) z jasnym ostrzem piły i pas barwy właściciela na belce piętra
  const sx = 28, sy = by - 23;
  rect(c, sx, sy, 10, 6, SPECS.forge.color, D, 1);
  rect(c, sx + 2, sy + 2, 6, 2, HM.ironL);
  for (let k = 0; k < 3; k++) rect(c, sx + 2 + k * 2, sy + 4, 1, 1, HM.ironL);
  rect(c, x1 - 8, by - 14, 6, 2, color, D, 0.5);
}

/** żuraw nad składem Ciesielni: maszt, wysięgnik w stronę chaty i belka na linie */
function crane(c: Ctx, by: number): void {
  const mx = 42, top = by - 42;
  line(c, mx, by - 1, mx, top, D, 4, 'butt');
  line(c, mx, by - 1, mx, top, HM.wood, 2.4, 'butt');
  line(c, mx - 4, by - 1, mx, by - 10, D, 2.4);
  line(c, mx - 4, by - 1, mx, by - 10, HM.woodL, 1.2);
  line(c, mx + 2, top + 2, 27, top + 6, D, 3.4, 'butt');
  line(c, mx + 2, top + 2, 27, top + 6, HM.woodLL, 1.8, 'butt');
  line(c, mx, top + 1, 34, top + 4.4, D, 1, 'butt');
  line(c, 29, top + 6, 29, by - 33, '#ddd4b6', 1);
  rect(c, 24, by - 33, 11, 3, LOG, D, 0.7);
  circle(c, 24, by - 31.5, 1.4, '#e0c48e', D, 0.5);
}

/**
 * Wyrąb na danym poziomie z podstawą (24,by): 38 na zwykłym płótnie budowli (poziom 1),
 * 50 na LUMBER_CANVAS (poziomy 2 i 3). Chata, pniak i proporzec są wspólne dla wszystkich poziomów.
 */
export function lumberYard(c: Ctx, tier: number, color: string, by: number): void {
  oval(c, 24, by - 1, 21, 4, 'rgba(150,118,74,0.45)');
  if (tier >= 3) crane(c, by);
  if (tier >= 2) lumberShed(c, by, tier >= 3, color);
  // rdzeń: chata drwala
  const x0 = 6, x1 = 24, eave = by - 13, base = by - 1;
  logWall(c, x0, x1, eave, base);
  if (tier >= 3) {
    // kamienna podmurówka pod balami
    rect(c, x0 - 1, base - 4, x1 - x0 + 2, 4, HM.stone, D, 0.8);
    for (let x = x0 + 2; x < x1; x += 4) line(c, x, base - 3.6, x, base - 2, HM.stoneD, 0.8, 'butt');
    line(c, x0, base - 2, x1, base - 2, HM.stoneD, 0.8, 'butt');
    rect(c, x0, base - 3.6, 2, 1.4, HM.stoneL);
  }
  rect(c, 8.5, eave + 4, 4, 3.4, HM.glow, D, 0.6);
  line(c, 10.5, eave + 4, 10.5, eave + 7.4, HM.woodD, 0.6, 'butt');
  if (tier >= 2) {
    rect(c, 7.2, eave + 4, 1.3, 3.4, HM.herb);
    rect(c, 12.5, eave + 4, 1.3, 3.4, HM.herb);
  }
  rect(c, 16, base - 9, 5, 9, '#3a2614', D, 0.8);
  line(c, 18.5, base - 9, 18.5, base, HM.woodD, 0.8, 'butt');
  circle(c, 19.8, base - 4.5, 0.6, HM.ironL);
  if (tier >= 3) {
    rect(c, 19, eave - 13, 4, 7, HM.stone, D, 0.8);
    rect(c, 19, eave - 13, 4, 1.4, HM.stoneD);
  }
  cabinRoof(c, x0, x1, eave, eave - 10, tier);
  pennant(c, 5, eave - 6, color, 10, D);
  choppingBlock(c, LUMBER_WOODMAN[0] + 5, by + 1);
}

// ------------------------------------------------------------ skład i praca Wyrębu (dokłada renderer)

/** płótno składu Wyrębu: 36×28, podstawa (18,20); pod podstawą miejsce na rozrzucone kłody */
export const WOODPILE_CANVAS = { w: 36, h: 28, base: 20 } as const;

/**
 * Sągi przed chatą drwala, pod oknem. Etap 1–3 rośnie z poziomem pracującego zakładu, etap 4 to przepełniony
 * skład, gdy magazyn materiałów państwa jest pełny: szerszy sąg, kłoda oparta o palik i kłody rozrzucone przed nim.
 * Sąg nie sięga wyżej niż parapet okna chaty, żeby rdzeń zakładu pozostał rozpoznawalny.
 */
export function drawWoodpile(c: Ctx, stage: number): void {
  const x = WOODPILE_CANVAS.w / 2, y = WOODPILE_CANVAS.base;
  const rows = [0, 2, 2, 3, 3][stage] ?? 3, cols = [0, 3, 4, 4, 5][stage] ?? 5;
  const r0 = 1.6, step = 3.2, rise = 2.8, w = cols * step;
  oval(c, x + 1, y + 0.4, w / 2 + 3, 1.6, 'rgba(10,10,20,0.28)');
  if (stage >= 4) {
    // kłoda oparta o prawy palik
    line(c, x + w / 2 + 5, y, x + w / 2, y - rows * rise - 2, D, 3, 'butt');
    line(c, x + w / 2 + 5, y, x + w / 2, y - rows * rise - 2, '#9a7450', 1.6, 'butt');
  }
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < cols - (r % 2); k++) {
      const cx = x - w / 2 + r0 + k * step + (r % 2) * (step / 2), cy = y - r0 - r * rise;
      circle(c, cx, cy, r0, LOG, D, 0.7);
      circle(c, cx - 0.3, cy - 0.3, 0.6, '#e0c48e');
    }
  // paliki trzymające sąg od poziomu 2
  if (stage >= 2)
    for (const sx of [x - w / 2 - 1, x + w / 2 + 1]) {
      line(c, sx, y, sx, y - rows * rise - 1, D, 2.2, 'butt');
      line(c, sx, y, sx, y - rows * rise - 1, HM.woodL, 1.1, 'butt');
    }
  if (stage >= 4) {
    log(c, x - w / 2 - 4, x + 1, y + 3, 1.4);
    log(c, x + 3, x + w / 2 + 3, y + 3.6, 1.3);
  }
}

/** płótno drwala: 20×26, stopy w (8,23); patrzy w prawo, pniak ma przed sobą o 5 px. Mniejszy od żołnierzy, żeby nie zasłaniał chaty. */
export const WOODMAN_CANVAS = { w: 20, h: 26, base: 23, foot: 8 } as const;

/** drwal z siekierą: `strike` to chwila uderzenia w pniak, inaczej siekiera wzniesiona nad głowę */
export function drawWoodman(c: Ctx, strike: boolean): void {
  const x = WOODMAN_CANVAS.foot, y = WOODMAN_CANVAS.base;
  oval(c, x + 1, y, 4, 1.2, 'rgba(10,10,20,0.28)');
  rect(c, x - 2, y - 4, 1.8, 4, '#3c3128', D, 0.7);
  rect(c, x + 0.6, y - 4, 1.8, 4, '#4c3e32', D, 0.7);
  poly(c, [x - 3, y - 4, x + 3, y - 4, x + 2.4, y - 10, x - 2.4, y - 10], '#6f7f3e', D, 0.9);
  rect(c, x - 2, y - 9, 1.6, 4, '#8fa055');
  rect(c, x - 1.6, y - 13.4, 3.6, 3.4, '#e8c19a', D, 0.7);
  poly(c, [x - 2.4, y - 12.6, x + 2.8, y - 12.6, x + 1.6, y - 15.6, x - 1.6, y - 15], '#8a5a34', D, 0.7);
  // ręce i siekiera: trzonek od dłoni, ostrze na końcu
  const hand = strike ? [x + 3, y - 8] : [x + 0.5, y - 15];
  const head = strike ? [x + 6.5, y - 4] : [x - 2.5, y - 17.5];
  line(c, x + 0.5, y - 9.5, hand[0], hand[1], D, 2.2);
  line(c, x + 0.5, y - 9.5, hand[0], hand[1], '#6f7f3e', 1.1);
  line(c, hand[0], hand[1], head[0], head[1], D, 2, 'butt');
  line(c, hand[0], hand[1], head[0], head[1], HM.woodLL, 1, 'butt');
  const [hx, hy] = head;
  poly(c, strike ? [hx - 1, hy - 1.8, hx + 2.2, hy - 1, hx + 1.8, hy + 1.8, hx - 1.2, hy + 1] : [hx - 1.8, hy - 1.2, hx + 1, hy - 2.2, hx + 1.8, hy + 1, hx - 1, hy + 1.4], HM.ironL, D, 0.7);
}

// ------------------------------------------------------------ Skraplacze

/** Skraplarnia: wysoki kolektor na palach z dwiema czaszami, rynna i zbiornik z Esencją */
function stiltCondenser(c: Ctx, color: string): void {
  const by = 38;
  oval(c, 24, by - 2, 19, 4.4, 'rgba(127,216,239,0.3)');
  stilts(c, 14, 30, by - 27, by);
  // rura środkiem i czasze na dwóch wysokościach
  rect(c, 20.5, by - 30, 3, 26, '#6e6458', D, 0.8);
  dish(c, 22, by - 30, 11);
  dish(c, 22, by - 18, 8);
  circle(c, 22, by - 24, 3.2, HM.mist, D, 0.8);
  circle(c, 21, by - 25, 1, '#ffffff');
  // rynna do zbiornika
  line(c, 30, by - 20, 38, by - 11, D, 3, 'butt');
  line(c, 30, by - 20, 38, by - 11, HM.ironL, 1.4, 'butt');
  vat(c, 39, by, 5);
  rect(c, 14, by - 9, 16, 2, color, D, 0.6);
  pennant(c, 8, by - 2, color, 13, D);
  // drabina
  line(c, 32, by, 34, by - 18, HM.woodL, 1.2);
  line(c, 35, by, 37, by - 15, HM.woodL, 1.2);
}

/** Destylarnia Mgły: dwa kolektory na palach, miedziany alembik z rurą i świecące kadzie przy domku */
function distillery(c: Ctx, color: string): void {
  const by = 50;
  oval(c, 32, by - 3, 28, 6, 'rgba(127,216,239,0.32)');
  // domek z kamienia z tyłu po środku
  rect(c, 22, by - 18, 18, 14, HM.stone, D);
  rect(c, 23, by - 17, 3, 12, HM.stoneL);
  rect(c, 29, by - 12, 5, 8, HM.woodD, D, 0.7);
  tiledRoof(c, 22, 40, by - 18, by - 26);
  // dwa kolektory
  for (const [x, top, r] of [[13, by - 40, 9], [52, by - 36, 8]] as const) {
    stilts(c, x - 6, x + 6, top + 4, by);
    rect(c, x - 1.5, top, 3, by - top - 6, '#6e6458', D, 0.8);
    dish(c, x, top, r);
  }
  // miedziany alembik z szyjką i rurą do kadzi
  circle(c, 32, by - 30, 6, '#c47a3e', D);
  oval(c, 30, by - 32, 2.4, 1.6, '#e9a86a');
  line(c, 32, by - 36, 38, by - 41, D, 3, 'butt');
  line(c, 32, by - 36, 38, by - 41, '#c47a3e', 1.6, 'butt');
  line(c, 38, by - 41, 46, by - 20, D, 2.6, 'butt');
  line(c, 38, by - 41, 46, by - 20, '#d89058', 1.2, 'butt');
  // kadzie z Esencją
  vat(c, 18, by + 1, 6);
  vat(c, 46, by + 1, 6);
  // mgła unosząca się z kadzi
  oval(c, 18, by - 11, 4, 2, 'rgba(198,243,252,0.7)');
  oval(c, 46, by - 12, 3, 2, 'rgba(198,243,252,0.7)');
  rect(c, 5, by - 14, 12, 2, color, D, 0.6);
  pennant(c, 34, by - 26, color, 12, D);
}

/** rodzaje z własną bryłą na poziomach 2 i 3 */
export const HUMAN_WORKS = ['farm', 'lumber', 'condenser'];

/** rozbudowany zakład Ludzi; false dla innych rodzajów i poziomów */
export function humanWork(c: Ctx, type: string, tier: number, color: string): boolean {
  const k = `${type}:${tier}`;
  switch (k) {
    case 'farm:2': farmstead(c, color); return true;
    case 'farm:3': manorFarm(c, color); return true;
    case 'lumber:2': lumberYard(c, 2, color, LUMBER_CANVAS.base); return true;
    case 'lumber:3': lumberYard(c, 3, color, LUMBER_CANVAS.base); return true;
    case 'condenser:2': stiltCondenser(c, color); return true;
    case 'condenser:3': distillery(c, color); return true;
  }
  return false;
}
