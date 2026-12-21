// Krasnoludy: wspólne barwy materiałów i pędzle architektury (kamień, ciemne belki, miedź, łupek).
// Rzut budowli: lico z przodu i krótka, ciemniejsza ściana boczna cofnięta w prawo i w górę,
// światło z lewej i z góry. Szczegóły co najmniej 2 jednostki, bo pikselizacja dzieli przez dwa.
import { circle, line, poly, rect, type Ctx } from '../types';

/** kontur budowli (ciepła czerń) */
export const OUT = '#2a2420';
/** kamień: bardzo ciemny, ciemny, średni, jasny, połysk */
export const ST = { dd: '#5a5750', d: '#7d7a72', m: '#9a968c', l: '#b3afa4', h: '#d0ccc0' } as const;
/** ciemne drewno belek */
export const TB = { d: '#3e2c19', m: '#5e4428', l: '#7d5d38' } as const;
/** miedź i patyna */
export const CU = { d: '#8a5530', m: '#c07a45', l: '#d99a5c', v: '#6fa58f', vd: '#4f7f6c' } as const;
/** łupek */
export const SL = { d: '#3a3f49', m: '#4f5662', l: '#687180' } as const;
/** ciemnoczerwona dachówka */
export const TL = { d: '#62321f', m: '#8a4a38', l: '#a5604a' } as const;
/** żar kuźni */
export const FORGE = { d: '#d9772e', m: '#ffb35a', l: '#ffd98a', w: '#fff0c8' } as const;
/** esencja mgły i fiolet pracowni */
export const MIST = '#7fd8ef';
export const MIST_L = '#9fe8ff';
export const ESS = '#b99cff';
export const IRON = { d: '#3c4048', m: '#5d636c', l: '#8d949c' } as const;

export type RoofKind = 'slate' | 'tile';
export function roofCols(kind: RoofKind): { d: string; m: string; l: string } {
  return kind === 'slate' ? SL : TL;
}

/** prostopadłościan: lico (x0..x1, top..bot) i ściana boczna cofnięta o d */
export function box(c: Ctx, x0: number, x1: number, top: number, bot: number, d: number, face: string, side: string): void {
  poly(c, [x0, bot, x0, top, x1, top, x1, bot], face, OUT);
  if (d > 0) poly(c, [x1, bot, x1, top, x1 + d, top - d * 0.5, x1 + d, bot - d * 0.5], side, OUT);
}

/** płaski wierzch bryły (taras, korona) */
export function boxTop(c: Ctx, x0: number, x1: number, top: number, d: number, col: string): void {
  poly(c, [x0, top, x0 + d, top - d * 0.5, x1 + d, top - d * 0.5, x1, top], col, OUT);
}

/** spoiny ciosów: rzędy co rowH, pionowe spoiny mijankowo */
export function ashlar(c: Ctx, x0: number, x1: number, top: number, bot: number, col: string, rowH = 4, bw = 6, skew = 0): void {
  let k = 0;
  for (let y = bot - rowH; y > top + 1; y -= rowH) {
    const s = skew * (bot - y);
    line(c, x0 + 0.5 + s, y, x1 - 0.5 + s, y, col, 0.9, 'butt');
    k++;
  }
  k = 0;
  for (let y = bot; y > top + 1; y -= rowH) {
    const off = k % 2 ? bw / 2 : 0;
    const s = skew * (bot - y);
    for (let x = x0 + bw - off; x < x1 - 1.5; x += bw) line(c, x + s, y - 0.4, x + s, Math.max(top + 0.5, y - rowH + 0.4), col, 0.9, 'butt');
    k++;
  }
}

/** lewy jasny brzeg lica (światło z lewej) */
export function litEdge(c: Ctx, x: number, top: number, bot: number, col = ST.h, w = 1.4): void {
  line(c, x + 0.9, top + 1, x + 0.9, bot - 1, col, w, 'butt');
}

/**
 * Stromy dach dwuspadowy, kalenica równoległa do lica: przednia połać, trójkąt szczytu po prawej,
 * miedziana rynna i kalenica. Zwraca y kalenicy.
 */
export function roof(c: Ctx, x0: number, x1: number, eave: number, rh: number, d: number, kind: RoofKind, gable: string, oh = 1.5): number {
  const r = roofCols(kind);
  const ry = eave - rh - d * 0.25;
  const rx0 = x0 + d / 2;
  const rx1 = x1 + d / 2;
  // szczyt (ściana boczna pod dachem)
  poly(c, [x1, eave, rx1, ry, x1 + d, eave - d * 0.5], gable, OUT);
  // tylna krawędź dachu nad szczytem
  line(c, rx1, ry, x1 + d + oh * 0.6, eave - d * 0.5 + 0.6, r.d, 2.2);
  // przednia połać
  poly(c, [x0 - oh, eave + 0.6, rx0 - oh * 0.3, ry, rx1, ry, x1 + oh, eave + 0.6], r.m, OUT);
  // rzędy łupka / dachówki: jaśniejsze pasy od lewej
  const rows = Math.max(2, Math.floor(rh / 3.2));
  for (let i = 1; i < rows; i++) {
    const t = i / rows;
    const y = eave + 0.6 + (ry - eave - 0.6) * t;
    const xl = x0 - oh + (rx0 - oh * 0.3 - (x0 - oh)) * t;
    const xr = x1 + oh + (rx1 - (x1 + oh)) * t;
    line(c, xl + 0.8, y, xr - 0.8, y, r.d, 0.9, 'butt');
  }
  poly(c, [x0 - oh, eave + 0.6, rx0 - oh * 0.3, ry, rx0 + 1.6, ry, x0 - oh + 2.4, eave + 0.6], r.l);
  // miedziana kalenica i rynna
  line(c, rx0 - oh * 0.3, ry, rx1, ry, CU.l, 1.3);
  line(c, x0 - oh, eave + 0.6, x1 + oh, eave + 0.6, CU.m, 1.6, 'butt');
  return ry;
}

/** komin z żarem kuźni i dymem; rysować PRZED dachem, który zasłoni jego dół */
export function chimney(c: Ctx, x: number, top: number, bot: number, smoke = true, glow = true): void {
  poly(c, [x - 2.2, bot, x - 2.2, top, x + 2.2, top, x + 2.2, bot], ST.m, OUT);
  poly(c, [x + 0.8, bot, x + 0.8, top, x + 2.2, top, x + 2.2, bot], ST.d);
  rect(c, x - 2.8, top - 1.6, 5.6, 1.8, ST.dd, OUT, 0.8);
  if (glow) circle(c, x, top - 2, 1.5, FORGE.m);
  // dym tylko tam, gdzie mieści się na płótnie (wysokie domy mają krótszą smugę)
  if (smoke && top - 7 >= 2.5) circle(c, x + 1.5, top - 5, 2, 'rgba(160,156,152,0.65)');
  if (smoke && top - 9.6 >= 2.5) circle(c, x + 3.6, top - 8, 1.6, 'rgba(160,156,152,0.45)');
}

/** rynna spustowa w narożu: miedź z patyną przy ziemi */
export function downpipe(c: Ctx, x: number, top: number, bot: number): void {
  line(c, x, top, x, bot - 1, CU.m, 1.3, 'butt');
  line(c, x - 0.6, bot - 3, x + 0.6, bot - 1, CU.v, 1.5, 'butt');
}

/** drzwi z ciężkich desek z miedzianymi ćwiekami (łukowy nadproże) */
export function door(c: Ctx, x: number, bot: number, w: number, h: number, fill: string = TB.m): void {
  c.beginPath();
  c.moveTo(x - w / 2, bot);
  c.lineTo(x - w / 2, bot - h + w / 2);
  c.arc(x, bot - h + w / 2, w / 2, Math.PI, 0);
  c.lineTo(x + w / 2, bot);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = OUT;
  c.lineWidth = 1;
  c.stroke();
  line(c, x, bot - 0.5, x, bot - h + 1.5, 'rgba(0,0,0,0.35)', 0.9, 'butt');
  rect(c, x - w / 2 + 0.6, bot - h * 0.55, w - 1.2, 1.2, CU.m);
}

/** okno z ciepłym światłem i kamiennym nadprożem */
export function win(c: Ctx, x: number, y: number, w = 2.6, h = 3, lit = true): void {
  rect(c, x - w / 2 - 0.6, y - 1, w + 1.2, 1.1, ST.l);
  rect(c, x - w / 2, y, w, h, lit ? FORGE.l : '#2b2a2e', OUT, 0.7);
}

/** proporzec właściciela na drzewcu z miedzianą gałką: podstawa (x,y), wysokość h */
export function flag(c: Ctx, x: number, y: number, color: string, h = 12): void {
  line(c, x, y, x, y - h, TB.d, 1.4, 'butt');
  poly(c, [x + 0.5, y - h + 0.5, x + 8, y - h + 2.2, x + 6.5, y - h + 4, x + 8, y - h + 5.8, x + 0.5, y - h + 6], color, OUT, 0.8);
  circle(c, x, y - h - 0.6, 1.1, CU.l);
}

/** pionowa chorągiew zwieszona z belki (barwa właściciela, miedziany drążek) */
export function hangBanner(c: Ctx, x: number, y: number, w: number, h: number, color: string, dark: string): void {
  poly(c, [x - w / 2, y, x + w / 2, y, x + w / 2, y + h, x, y + h - 2.2, x - w / 2, y + h], color, OUT, 0.8);
  poly(c, [x - w / 2, y, x - w / 2 + 1.4, y, x - w / 2 + 1.4, y + h - 0.8, x - w / 2, y + h], 'rgba(255,255,255,0.28)');
  rect(c, x - 0.8, y + 2.2, 1.6, h - 5, dark);
  line(c, x - w / 2 - 1, y, x + w / 2 + 1, y, CU.l, 1.4);
}
