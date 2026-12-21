// Ludzie: Stajnie na trzech etapach hodowli (sim/herds) i przeprowadzane stado. Te same materiały
// co zaplecze Koszar (HM): ciemne drewno, wapień, dachówka i słoma, barwa właściciela na proporcach,
// wstążkach słupków i czaprakach. Wybieg jest częścią bryły; bladorogi na nim rysuje renderer osobno
// (WorldScene), w liczbie odpowiadającej stanowi wybiegu, więc pusty wybieg naprawdę stoi pusty.
//   Stajnie (Osada): płótno 48×48, podstawa (24,38): stajnia z boksami i mały wybieg z żerdzi.
//   Stajnie Hodowlane (Gród Stadniny): 64×56, podstawa (32,46): długa stajnia, zadaszony paśnik, ogrodzony wybieg.
//   Dwór Stadniny (Warownia Stadniny): 64×60, podstawa (32,50): dwór z siodlarnią, stodoła i dwa wybiegi z bramą.
import { drawWildCreature } from '../../wildlifeArt';
import { circle, line, oval, pennant, poly, rect, shade, type Ctx } from '../types';
import { HM, planks, pole, rails, tiledRoof } from './military';

const D = '#2b2018';

/** płótno i punkt oparcia Stajni według poziomu */
export const STABLE_CANVAS: Record<1 | 2 | 3, { w: number; h: number; origin: number }> = {
  1: { w: 48, h: 48, origin: 0.72 },
  2: { w: 64, h: 56, origin: 0.8 },
  3: { w: 64, h: 60, origin: 0.8 },
};

/**
 * Miejsca bladorogów przy samej bryle (środek kopyt w układzie płótna), gdy wokół Stajni nie ma wolnej
 * ziemi na wybieg. Zwykle zwierzęta stoją na wybiegach malowanych na ziemi obok (sim/herds-rules: penLands).
 */
export const PEN_SPOTS: Record<1 | 2 | 3, readonly [number, number][]> = {
  1: [[31, 39], [40, 40]],
  2: [[12, 49], [52, 48], [30, 50], [44, 50], [20, 50]],
  3: [[8, 55], [56, 55], [20, 56], [44, 56], [14, 57], [50, 57], [32, 57], [38, 56]],
};

/** miejsca dwóch bladorogów na jednym polu wybiegu (ułamki pola od lewego górnego rogu) */
export const LAND_SPOTS: readonly [number, number][] = [[0.3, 0.5], [0.7, 0.9]];

/** bladoróg z boku w skali (do ikon i dawnych światów, gdzie wybieg nie ma stanu) */
export function palehornAt(c: Ctx, x: number, y: number, k: number, pose: 'idle' | 'graze' = 'graze'): void {
  c.save();
  c.translate(x - 18 * k, y - 33 * k);
  c.scale(k, k);
  drawWildCreature(c, 'palehorn', pose, null);
  c.restore();
}

/** słupek ogrodzenia ze wstążką w barwie właściciela */
function post(c: Ctx, x: number, y: number, h: number, color: string): void {
  line(c, x, y, x, y - h, D, 3, 'butt');
  line(c, x, y, x, y - h, HM.woodL, 1.6, 'butt');
  rect(c, x - 1.6, y - h + 1, 3.2, 1.6, color);
}

/** wydeptana ziemia wybiegu */
function paddock(c: Ctx, x0: number, x1: number, y0: number, y1: number): void {
  oval(c, (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, 'rgba(146,118,74,0.55)');
  for (const [dx, dy] of [[-0.3, -0.1], [0.15, 0.2], [0.32, -0.15], [-0.1, 0.3]] as const)
    oval(c, (x0 + x1) / 2 + dx * (x1 - x0), (y0 + y1) / 2 + dy * (y1 - y0), 2.2, 0.8, 'rgba(96,74,44,0.55)');
}

/** koryto z wodą */
function trough(c: Ctx, x: number, y: number, w = 9): void {
  rect(c, x, y - 4, w, 4, HM.woodD, D, 0.8);
  rect(c, x + 1, y - 4, w - 2, 1.4, '#7fb6c9');
}

/** paśnik z sianem pod daszkiem */
function hayrack(c: Ctx, x: number, y: number, w: number): void {
  rect(c, x, y - 6, w, 6, HM.wood, D, 0.8);
  for (let k = x + 2; k < x + w - 1; k += 3) line(c, k, y - 6, k + 1, y - 1, HM.woodD, 0.8, 'butt');
  oval(c, x + w / 2, y - 6.5, w / 2 - 0.5, 2.2, HM.straw, D, Math.PI, Math.PI * 2, 0.7);
}

/** stóg siana */
function stack(c: Ctx, x: number, y: number, r = 5): void {
  oval(c, x, y - r * 0.9, r, r * 1.1, HM.straw, D, Math.PI, Math.PI * 2);
  rect(c, x - r, y - r * 0.9, r * 2, r * 0.9, HM.straw, D, 0.8);
  oval(c, x - r * 0.35, y - r * 1.2, r * 0.35, r * 0.5, shade(HM.straw, 0.3));
}

/** siodło na stojaku (siodlarnia) */
function saddle(c: Ctx, x: number, y: number, color: string): void {
  line(c, x - 4, y, x - 4, y - 5, HM.woodD, 1.4, 'butt');
  line(c, x + 4, y, x + 4, y - 5, HM.woodD, 1.4, 'butt');
  line(c, x - 5, y - 5, x + 5, y - 5, HM.woodD, 1.6, 'butt');
  poly(c, [x - 5, y - 5, x - 3, y - 9, x + 3, y - 9, x + 5, y - 5], '#7a4a28', D, 0.8);
  rect(c, x - 3, y - 5, 6, 3, color, D, 0.6);
}

// ------------------------------------------------------------ poziomy

/** Stajnie: stajnia z boksami pod dachówką i mały wybieg z żerdzi; `animal` dla ikon i dawnych światów */
function stables(c: Ctx, color: string, animal: boolean): void {
  const by = 38;
  oval(c, 32, by - 2, 13, 4, 'rgba(122,94,58,0.65)');
  const x0 = 4, x1 = 24, eave = by - 15, base = by - 2;
  planks(c, x0, x1, eave, base);
  rect(c, x0, base - 2, x1 - x0, 2, HM.stoneD);
  for (const dx of [6, 14]) {
    rect(c, dx, base - 10, 7, 10, '#22160e', D);
    line(c, dx + 4, base - 10, dx + 4, base, HM.woodD, 1.2, 'butt');
    line(c, dx, base - 5, dx + 8, base - 5, HM.woodLL, 1.6, 'butt');
  }
  tiledRoof(c, x0, x1, eave, eave - 9);
  rect(c, 12, eave - 6, 6, 4, '#2a1c12', D, 0.8);
  rect(c, 12, eave - 4, 6, 2, HM.straw);
  pole(c, 6, eave - 7, 9, color);
  paddock(c, 26, 46, by - 4, by + 3);
  rails(c, 24, 44, by - 5, 5);
  post(c, 44, by - 5, 9, color);
  if (animal) palehornAt(c, 35, by + 1, 0.62);
}

/** Stajnie Hodowlane: długa stajnia z boksami matek, zadaszony paśnik na słupach i furtka na wybieg */
function breedingStables(c: Ctx, color: string): void {
  const by = 46;
  oval(c, 33, by - 3, 27, 5.5, 'rgba(122,94,58,0.6)');
  // stajnia z tyłu po lewej: cztery boksy i stryszek na siano
  const x0 = 7, x1 = 38, eave = by - 22, base = by - 6;
  planks(c, x0, x1, eave, base);
  rect(c, x0, base - 2, x1 - x0, 2, HM.stoneD);
  for (const dx of [10, 17, 24, 31]) {
    rect(c, dx, base - 9, 5, 9, '#22160e', D, 0.8);
    line(c, dx, base - 5, dx + 5, base - 5, HM.woodLL, 1.4, 'butt');
  }
  tiledRoof(c, x0, x1, eave, eave - 11, 3);
  rect(c, 19, eave - 8, 7, 5, '#2a1c12', D, 0.8);
  rect(c, 19, eave - 5, 7, 2, HM.straw);
  pole(c, 9, eave - 9, 10, color);
  // zadaszenie z paśnikiem po prawej
  const s0 = 42, s1 = 58, roof = by - 19;
  for (const x of [s0 + 1, (s0 + s1) / 2, s1 - 1]) {
    line(c, x, by - 5, x, roof + 2, D, 3, 'butt');
    line(c, x, by - 5, x, roof + 2, HM.woodL, 1.6, 'butt');
  }
  poly(c, [s0 - 2, roof + 3, s0 + 3, roof - 5, s1 - 3, roof - 5, s1 + 2, roof + 3], HM.roof, D);
  poly(c, [s0 - 2, roof + 3, s0 + 3, roof - 5, s0 + 8, roof - 5, s0 + 5, roof + 3], HM.roofL);
  line(c, s0 - 1, roof + 2, s1 + 1, roof + 2, HM.roofD, 2, 'butt');
  hayrack(c, s0 + 2, by - 5, 14);
  // furtka i żerdzie prowadzące na wybieg przed stajnią
  rails(c, 6, 16, by + 3, 5);
  rails(c, 46, 58, by + 3, 6);
  for (const x of [6, 58]) post(c, x, by + 3, 9, color);
  trough(c, 22, by + 3, 9);
}

/** Dwór Stadniny: dwór koniuszego z siodlarnią, stodoła z sianem i podwórze z paśnikiem i korytem */
function studManor(c: Ctx, color: string): void {
  const by = 50;
  oval(c, 32, by - 3, 28, 6.5, 'rgba(122,94,58,0.6)');
  // stodoła z tyłu po lewej
  const b0 = 6, b1 = 19, bEave = by - 20, bBase = by - 7;
  planks(c, b0, b1, bEave, bBase, HM.woodD);
  rect(c, 9, bBase - 9, 7, 9, '#22160e', D, 0.8);
  poly(c, [b0 - 2, bEave, 12.5, bEave - 10, b1 + 2, bEave], HM.straw, D);
  poly(c, [b0 - 2, bEave, 12.5, bEave - 10, 12.5, bEave], shade(HM.straw, 0.22));
  stack(c, 9, by + 2, 4.5);
  // dwór w środku: tynk, dachówka, oświetlone okna, drzwi i znak stadniny
  const m0 = 21, m1 = 44, mEave = by - 25, mBase = by - 8;
  rect(c, m0, mEave, m1 - m0, mBase - mEave, HM.plaster, D);
  rect(c, m0 + 1, mEave + 1, 3, mBase - mEave - 2, HM.plasterL);
  rect(c, m0, mBase - 2, m1 - m0, 2, HM.stoneD);
  for (const x of [24, 28, 36, 40]) { rect(c, x, mEave + 4, 3, 3, HM.glow, D, 0.6); line(c, x + 1.5, mEave + 4, x + 1.5, mEave + 7, HM.woodD, 0.6, 'butt'); }
  rect(c, 30, mBase - 9, 5, 9, '#3a2614', D, 0.8);
  tiledRoof(c, m0, m1, mEave, mEave - 13, 3);
  rect(c, 39, mEave - 14, 3, 6, HM.stoneD, D, 0.8);
  // znak stadniny nad drzwiami: rogi bladoroga na tarczy w barwie właściciela
  circle(c, 32.5, mEave - 4, 3.4, color, D, 0.8);
  line(c, 31, mEave - 3, 29.4, mEave - 7, HM.antler, 1, 'round');
  line(c, 34, mEave - 3, 35.6, mEave - 7, HM.antler, 1, 'round');
  pennant(c, 23, mEave - 12, color, 12, D);
  // siodlarnia po prawej: otwarte drzwi i siodło na stojaku
  const t0 = 46, t1 = 58, tEave = by - 19, tBase = by - 8;
  planks(c, t0, t1, tEave, tBase, HM.woodL);
  rect(c, 48, tBase - 8, 8, 8, '#22160e', D, 0.8);
  saddle(c, 52, tBase - 1, color);
  tiledRoof(c, t0, t1, tEave, tEave - 7, 2);
  pennant(c, 49, tEave - 6, color, 10, D);
  // podwórze: koryto, paśnik i żerdzie do wybiegów po bokach
  trough(c, 25, by + 4, 9);
  hayrack(c, 40, by + 4, 11);
  rails(c, 4, 14, by + 5, 5);
  rails(c, 52, 61, by + 5, 4.5);
  for (const x of [4, 61]) post(c, x, by + 5, 10, color);
}

/** Stajnie Ludzi na poziomie 1–3; `animal` dodaje bladoroga (ikony i dawne światy bez stanu wybiegu) */
export function humanStables(c: Ctx, tier: number, color: string, animal = false): void {
  if (tier >= 3) studManor(c, color);
  else if (tier === 2) breedingStables(c, color);
  else stables(c, color, animal);
}

// ------------------------------------------------------------ przeprowadzane stado

/** płótno przeprowadzanego stada (szersze niż zwykła jednostka: poganiacz i do trzech zwierząt) */
export const DRIVE_CANVAS = { w: 44, h: 32, foot: 27 };

/**
 * Poganiacz z laską prowadzi na postronkach od jednego do trzech bladorogów (ziemia y=27).
 * Barwa właściciela na płaszczu poganiacza i czaprakach zwierząt; poganiacz Orków ma własną skórę i kaptur.
 */
export function herdDrive(c: Ctx, color: string, n: number, orc: boolean, step: boolean): void {
  const by = DRIVE_CANVAS.foot;
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath();
  c.ellipse(22, by, 19, 2.8, 0, 0, Math.PI * 2);
  c.fill();
  const herd = Math.max(1, Math.min(3, n));
  // zwierzęta: najdalsze z tyłu i trochę mniejsze
  const spots: [number, number, number][] = herd === 1 ? [[25, by, 0.56]] : herd === 2 ? [[33, by - 2, 0.5], [22, by, 0.56]] : [[35, by - 3, 0.44], [27, by - 1, 0.5], [18, by + 0.5, 0.56]];
  for (const [x, y, k] of spots) {
    palehornAt(c, x, y, k, step ? 'idle' : 'graze');
    rect(c, x - 6 * k, y - 19 * k, 9 * k, 3 * k, color, D, 0.5);
  }
  // postronki od ręki poganiacza do łbów
  for (const [x, y, k] of spots) line(c, 9, by - 11, x + 14 * k, y - 22 * k, '#c9b48a', 0.7);
  // poganiacz
  const lx = step ? 1.6 : 0.6;
  line(c, 6.1, by - 5, 6.1 - lx, by, '#3b3a40', 2, 'butt');
  line(c, 7.9, by - 5, 7.9 + lx, by, '#3b3a40', 2, 'butt');
  poly(c, [4, by - 4, 5, by - 12, 9, by - 12, 10, by - 4], orc ? '#6b5a3a' : '#6a5a46', D);
  rect(c, 4.7, by - 11, 4.6, 3, color);
  circle(c, 7, by - 14, 2.6, orc ? '#8fa36a' : '#e2c3a0', D);
  poly(c, [4.1, by - 14.6, 7, by - 17.6, 9.9, by - 14.6], orc ? '#4a3a26' : '#7a6a4a', D, 0.6);
  line(c, 3.4, by + 0.5, 4.4, by - 17, HM.woodD, 1.3);
}
