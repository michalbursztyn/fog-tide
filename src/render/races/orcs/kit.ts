// Orkowie: wspólne materiały i pędzle architektury (bale, kamień, skóry, strzecha, żelazo, żar).
// Rysujemy w pełnej skali; pixelCanvas pomniejsza ×0,5, więc detale mają co najmniej 2 jednostki,
// a płaszczyzny mają wyraźnie różne jasności: ciemne ściany z bali, jasne dachy, jasny kamień.
import { circle, line, poly, rect, shade, type Ctx } from '../types';

/** kolory materiałów klanów */
export const K = {
  dark: '#271c15',
  logD: '#3e2a1a',
  log: '#523822',
  logM: '#5e4129',
  logL: '#946c44',
  logEndL: '#d2aa76',
  logEndD: '#a88058',
  stoneD: '#5c5b58',
  stone: '#7c7b76',
  stoneM: '#96948e',
  stoneL: '#b2b0a8',
  hideD: '#86694a',
  hide: '#b09068',
  hideM: '#b8986c',
  hideL: '#ccb088',
  thatch: '#a39462',
  thatchL: '#bdae7c',
  thatchD: '#766b45',
  shingle: '#6c625a',
  ironD: '#33373c',
  iron: '#4a4f55',
  ironM: '#6c727a',
  ironL: '#a2a8ae',
  ember: '#ff9a3c',
  emberL: '#ffcf7a',
  emberW: '#fff0c0',
  window: '#f0a04a',
  door: '#22160f',
  rope: '#cdb88c',
  mist: '#7fd8ef',
  mistL: '#9fe8ff',
  violet: '#b99cff',
  barley: '#c9b062',
  turnip: '#7a9a50',
  leather: '#9a7650',
} as const;

/** zaokrąglenie do parzystej jednostki: po pomniejszeniu ×0,5 krawędź trafia w granicę piksela */
export const E = (v: number): number => Math.round(v / 2) * 2;

/** ściana z poziomych bali: x0..x1, y0 (góra)..y1 (dół); bale co 4 jednostki (2 piksele), końce na narożach */
export function logWall(c: Ctx, x0: number, y0: number, x1: number, y1: number, fill: string = K.logM, logH = 4, ends = 'l'): void {
  x0 = E(x0);
  x1 = E(x1);
  y0 = E(y0);
  y1 = E(y1);
  rect(c, x0, y0, x1 - x0, y1 - y0, fill, K.dark);
  const lo = shade(fill, -0.3);
  const rows: [number, number][] = [];
  for (let y = y1; y > y0 + 1; y -= logH) rows.push([Math.max(y0, y - logH), y]);
  for (const [t, b] of rows) if (b - t > 2) rect(c, x0 + 0.5, b - 2, x1 - x0 - 1, 1.6, lo);
  rect(c, x0 + 0.5, y0 + 0.5, Math.max(2, E((x1 - x0) * 0.25)), y1 - y0 - 1, 'rgba(255,230,190,0.14)');
  for (const [t, b] of rows) {
    if (b - t < 3) continue;
    if (ends.includes('l')) circle(c, x0 - 1, (t + b) / 2, 1.6, K.logEndL, K.dark, 0.7);
    if (ends.includes('r')) circle(c, x1 + 1, (t + b) / 2, 1.6, K.logEndD, K.dark, 0.7);
  }
}

/** niska podmurówka z suchego kamienia */
export function stoneBase(c: Ctx, x0: number, y0: number, x1: number, y1: number): void {
  x0 = E(x0);
  x1 = E(x1);
  y0 = E(y0);
  y1 = E(y1);
  rect(c, x0, y0, x1 - x0, y1 - y0, K.stoneM, K.dark);
  rect(c, x0 + 0.5, y0 + 0.5, x1 - x0 - 1, 1.5, K.stoneL);
  let row = 0;
  for (let y = y0 + 2; y < y1 - 1; y += 3, row++) {
    for (let x = x0 + 4 + (row % 2) * 3; x < x1 - 2; x += 6) rect(c, x, y, 1, Math.min(2, y1 - y - 1), K.stoneD);
  }
}

/** dwa skrzyżowane drągi na końcu kalenicy (znak klanowych hal) */
export function horns(c: Ctx, x: number, y: number, s = 1): void {
  line(c, x + 0.8 * s, y + 1, x - 3 * s, y - 3.8 * s, K.logD, 2 * s);
  line(c, x - 0.8 * s, y + 1, x + 3 * s, y - 3.8 * s, K.log, 2 * s);
}

type RoofKind = 'hide' | 'thatch' | 'shingle';

/** szeroki, niski dach czterospadowy; x0..x1 okap, ridge kalenica */
export function hipRoof(c: Ctx, x0: number, x1: number, eave: number, ridge: number, inset: number, fill: string = K.hide, opt: { horns?: boolean; ropes?: boolean; kind?: RoofKind } = {}): void {
  const D = K.dark;
  const kind = opt.kind ?? 'hide';
  poly(c, [x0 + 1, eave, x1 - 1, eave, x1 - 2, eave + 2, x0 + 2, eave + 2], 'rgba(20,12,8,0.6)');
  poly(c, [x0, eave, x0 + inset, ridge, x1 - inset, ridge, x1, eave], fill, D);
  const hl = (y: number) => x0 + inset * ((eave - y) / (eave - ridge));
  const hr = (y: number) => x1 - inset * ((eave - y) / (eave - ridge));
  // lewa połać i pas pod kalenicą w świetle, prawa w cieniu
  poly(c, [x0, eave, x0 + inset, ridge, x0 + inset + 3, eave], shade(fill, 0.18));
  poly(c, [x1, eave, x1 - inset, ridge, x1 - inset - 3, eave], shade(fill, -0.26));
  if (kind === 'thatch') {
    const y = (eave + ridge) / 2;
    line(c, hl(y) + 0.8, y, hr(y) - 0.8, y, shade(fill, -0.26), 1.2);
  } else if (kind === 'shingle') {
    for (let y = eave - 3; y > ridge + 1; y -= 3) line(c, hl(y) + 0.8, y, hr(y) - 0.8, y, shade(fill, -0.32), 1.1);
  } else {
    const mid = (x0 + x1) / 2;
    line(c, mid, ridge + 1, mid - 0.8, eave - 0.6, shade(fill, -0.2), 1.2);
  }
  line(c, x0 + inset - 0.5, ridge, x1 - inset + 0.5, ridge, K.logD, 2, 'butt');
  if (opt.ropes) {
    for (const f of [0.28, 0.72]) {
      const xr = x0 + inset + (x1 - x0 - inset * 2) * f;
      const xe = x0 + (x1 - x0) * f;
      line(c, xr, ridge + 0.5, xe, eave + 0.4, K.logD, 1.1);
    }
  }
  if (opt.horns) {
    horns(c, x0 + inset - 0.4, ridge, 1.1);
    horns(c, x1 - inset + 0.4, ridge, 1.1);
  }
}

/** dach dwuspadowy szczytem do widza (wąskie, wysokie domy) */
export function gableRoof(c: Ctx, x: number, eave: number, w: number, ridge: number, fill: string = K.hide, withHorns = true, kind: RoofKind = 'hide'): void {
  const D = K.dark;
  poly(c, [x - w / 2 + 1, eave, x + w / 2 - 1, eave, x + w / 2 - 2, eave + 2, x - w / 2 + 2, eave + 2], 'rgba(20,12,8,0.6)');
  poly(c, [x - w / 2, eave, x, ridge, x + w / 2, eave], fill, D);
  poly(c, [x + w / 2, eave, x, ridge, x + 0.4, eave], shade(fill, -0.22));
  if (kind === 'thatch') {
    for (let y = eave - 3; y > ridge + 2; y -= 3) {
      const half = (w / 2) * ((y - ridge) / (eave - ridge));
      line(c, x - half + 0.8, y, x + half - 0.8, y, shade(fill, -0.26), 1.1);
    }
  }
  line(c, x - w / 2 + 0.6, eave - 0.4, x, ridge + 0.6, shade(fill, 0.25), 1.6);
  if (withHorns) horns(c, x, ridge + 0.6, 1.1);
}

/** stożkowy dach ze skór na tyczkach (okrągła chata) */
export function coneRoof(c: Ctx, x: number, eave: number, rx: number, apex: number, fill: string = K.hideM): void {
  const D = K.dark;
  line(c, x - 0.5, apex + 2, x - 3.2, apex - 3.4, K.logD, 1.6);
  line(c, x + 0.5, apex + 2, x + 3.2, apex - 3.4, K.log, 1.6);
  c.beginPath();
  c.moveTo(x - rx, eave);
  c.lineTo(x, apex);
  c.lineTo(x + rx, eave);
  c.ellipse(x, eave, rx, 2.2, 0, 0, Math.PI);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = D;
  c.lineWidth = 1;
  c.stroke();
  poly(c, [x - rx, eave, x, apex, x - rx * 0.3, eave + 1.8], shade(fill, 0.2));
  poly(c, [x + rx, eave, x, apex, x + rx * 0.4, eave + 1.9], shade(fill, -0.28));
  line(c, x - rx * 0.62, eave - (eave - apex) * 0.38, x + rx * 0.62, eave - (eave - apex) * 0.38 + 0.6, K.logD, 1.2);
}

/** drzwi z belką nadproża; zasłona w kolorze właściciela */
export function door(c: Ctx, x: number, base: number, w: number, h: number, curtain?: string): void {
  const l = E(x - w / 2);
  w = E(x + w / 2) - l;
  x = l + w / 2;
  base = E(base);
  h = E(h);
  rect(c, x - w / 2, base - h, w, h, K.door);
  if (curtain) {
    poly(c, [x - w / 2 + 0.4, base - h + 0.4, x + w / 2 - 0.4, base - h + 0.4, x + w / 2 - 0.4, base - h * 0.35, x + 0.2, base - h * 0.55, x - w / 2 + 0.4, base - h * 0.42], curtain);
    poly(c, [x + 0.4, base - h + 0.4, x + w / 2 - 0.4, base - h + 0.4, x + w / 2 - 0.4, base - h * 0.35, x + 0.4, base - h * 0.52], shade(curtain, -0.25));
  }
  rect(c, x - w / 2 - 1.2, base - h - 2, w + 2.4, 2, K.logL, K.dark, 0.7);
}

/** okienko z ciepłym światłem paleniska */
export function glowWindow(c: Ctx, x: number, y: number, w = 2, h = 2): void {
  rect(c, E(x), E(y), Math.max(2, E(w)), Math.max(2, E(h)), K.window);
}

/** dym z otworu w dachu */
export function smoke(c: Ctx, x: number, y: number, n = 2, col = 'rgba(196,192,186,0.42)'): void {
  for (let k = 0; k < n; k++) circle(c, x + k * 1.6 + (k % 2) * 0.8, y - k * 3.4, 1.4 + k * 0.5, col);
}

/** żelazny kosz z ogniem; y = krawędź kosza */
export function fireBasket(c: Ctx, x: number, y: number, s = 1, glow = true): void {
  if (glow) {
    circle(c, x, y - 2 * s, 6.5 * s, 'rgba(255,154,60,0.22)');
    circle(c, x, y - 1.5 * s, 4.2 * s, 'rgba(255,170,80,0.32)');
  }
  poly(c, [x - 3.2 * s, y, x + 3.2 * s, y, x + 2 * s, y + 3.2 * s, x - 2 * s, y + 3.2 * s], K.ironD, K.dark, 0.8);
  line(c, x - 3.2 * s, y, x + 3.2 * s, y, K.ironL, 1);
  poly(c, [x - 2.7 * s, y, x - 1.8 * s, y - 2.8 * s, x - 0.8 * s, y - 1.6 * s, x + 0.1 * s, y - 4.6 * s, x + 1.1 * s, y - 1.9 * s, x + 2 * s, y - 3.2 * s, x + 2.7 * s, y], K.ember);
  poly(c, [x - 1.6 * s, y, x - 0.3 * s, y - 3 * s, x + 1.3 * s, y], K.emberL);
  circle(c, x, y - 0.7 * s, 0.9 * s, K.emberW);
}

/** wojenna chorągiew klanu: drzewce z poprzeczką i płachta z wcięciem w kolorze właściciela */
export function warBanner(c: Ctx, x: number, y: number, h: number, color: string, w = 7, len = 9): void {
  const D = K.dark;
  line(c, x, y, x, y - h, K.logD, 1.8, 'butt');
  poly(c, [x - 1.1, y - h, x, y - h - 2.6, x + 1.1, y - h], K.ironL, D, 0.6);
  line(c, x - 1.2, y - h + 1.6, x + w + 1, y - h + 1.6, K.log, 1.5);
  const t = y - h + 2.4;
  poly(c, [x + 0.6, t, x + w, t, x + w, t + len, x + w / 2 + 0.3, t + len - 2.6, x + 0.6, t + len], color, D, 0.8);
  poly(c, [x + w * 0.62, t, x + w, t, x + w, t + len, x + w * 0.62, t + len - 1.6], shade(color, -0.22));
  // znak klanu: dwa ciemne kły
  poly(c, [x + 1.8, t + 2.4, x + 2.9, t + 5.6, x + 3.9, t + 2.4], shade(color, -0.5));
  poly(c, [x + w - 3.8, t + 2.4, x + w - 2.8, t + 5.6, x + w - 1.8, t + 2.4], shade(color, -0.5));
}

/** okrągła tarcza w barwie właściciela z żelaznym okuciem i umbem */
export function roundShield(c: Ctx, x: number, y: number, r: number, color: string, D: string = K.dark): void {
  circle(c, x, y, r, color, D, 1);
  circle(c, x + r * 0.22, y + r * 0.2, r * 0.55, shade(color, -0.18));
  circle(c, x, y, Math.max(1, r * 0.34), K.ironL, D, 0.6);
}

/** zaostrzony pal: podstawa (x,base), wysokość h, szerokość w */
export function stake(c: Ctx, x: number, base: number, h: number, w = 3.4, fill: string = K.logM): void {
  const tip = base - h;
  poly(c, [x - w / 2, base, x - w / 2, tip + w * 0.7, x, tip, x + w / 2, tip + w * 0.7, x + w / 2, base], fill, K.dark, 0.8);
  poly(c, [x - w / 2 + 0.4, base - 0.4, x - w / 2 + 0.4, tip + w * 0.7, x - 0.1, tip + 0.9, x - 0.1, base - 0.4], shade(fill, 0.3));
  poly(c, [x - w / 2 + 0.3, tip + w * 0.7, x, tip + 0.2, x + w / 2 - 0.3, tip + w * 0.7], K.logEndL);
}

/** żelazna klamra z nitem */
export function clamp(c: Ctx, x: number, y: number, w = 3, h = 2): void {
  rect(c, x, y, w, h, K.iron);
  rect(c, x + 0.4, y + 0.3, Math.max(1, w * 0.4), Math.max(0.8, h * 0.4), K.ironL);
}

/** kłoda leżąca czołem do widza */
export function logEnd(c: Ctx, x: number, y: number, r: number, light = true): void {
  circle(c, x, y, r, light ? K.logEndL : K.logEndD, K.dark, 0.8);
  if (r >= 2.4) circle(c, x + 0.3, y + 0.3, r * 0.4, shade(light ? K.logEndL : K.logEndD, -0.25));
}

/** słup z bala (pionowy) z jasną lewą krawędzią */
export function post(c: Ctx, x: number, base: number, top: number, w = 2.6, fill: string = K.logM): void {
  rect(c, x - w / 2, top, w, base - top, fill, K.dark, 0.8);
  rect(c, x - w / 2 + 0.4, top + 0.4, Math.max(0.9, w * 0.4), base - top - 0.8, shade(fill, 0.3));
}

/** mały proporzec na drzewcu (właściciel) */
export function flagPole(c: Ctx, x: number, y: number, h: number, color: string, dir = 1): void {
  line(c, x, y, x, y - h, K.logD, 1.5, 'butt');
  const d = dir < 0 ? -1 : 1;
  poly(c, [x + 0.5 * d, y - h, x + 7.4 * d, y - h + 1.2, x + 5.4 * d, y - h + 3.2, x + 7.4 * d, y - h + 5.4, x + 0.5 * d, y - h + 5.4], color, K.dark, 0.7);
}

/** klanowa hala: podmurówka z kamienia, ściany z bali i niski dach */
export function hall(c: Ctx, x0: number, x1: number, base: number, wallTop: number, ridge: number, inset: number, opt: { stone?: number; roof?: string; kind?: RoofKind; horns?: boolean; ropes?: boolean; ends?: string; over?: number } = {}): void {
  const st = opt.stone ?? 4;
  const over = opt.over ?? 3;
  stoneBase(c, x0 - 1, base - st, x1 + 1, base);
  logWall(c, x0, wallTop, x1, base - st, K.logM, 4, opt.ends ?? 'l');
  hipRoof(c, x0 - over, x1 + over, wallTop + 0.5, ridge, inset, opt.roof ?? K.hide, { horns: opt.horns, ropes: opt.ropes, kind: opt.kind });
}

/** kosz ognia na żelaznym trójnogu: x, ziemia base, wysokość h */
export function tripodFire(c: Ctx, x: number, base: number, h: number, s: number): void {
  line(c, x - 3, base, x, base - h, K.ironD, 1.6);
  line(c, x + 3, base, x, base - h, K.ironD, 1.6);
  fireBasket(c, x, base - h - 1, s);
}
