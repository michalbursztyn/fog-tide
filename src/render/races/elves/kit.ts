// Elfy: wspólne materiały i pędzle architektury Gaju (blade drewno, jasny kamień, łukowe żebra,
// łagodnie wygięte dachy, zużyte płótno, chłodne światła). Rysunek w pełnej skali, jak w types.ts.
import { circle, line, oval, poly, shade, type Ctx } from '../types';

/** wewnętrzna kreska (kontur dorysowuje pixelCanvas) */
export const D = '#29262f';
export const WOOD_L = '#e6d7b6';
export const WOOD = '#d7c4a0';
export const WOOD_M = '#b89a72';
export const WOOD_D = '#86704f';
export const STONE_H = '#f2f0e6';
export const STONE_T = '#e4e2d6';
export const STONE = '#cfd2c8';
export const STONE_S = '#a7aca2';
export const STONE_D = '#7c837c';
export const SAGE_L = '#86a28c';
export const SAGE = '#5f7f6a';
export const SAGE_D = '#475f50';
export const SLATE_L = '#91a3b0';
export const SLATE = '#6c7f8f';
export const SLATE_D = '#52616e';
export const CLOTH_L = '#e6e0cf';
export const CLOTH = '#cfc7b0';
export const CLOTH_D = '#a59d86';
export const LIGHT = '#e9f4d8';
export const LIGHT_W = '#fbfff2';
export const LEAF_L = '#a9c48c';
export const LEAF = '#7f9f6a';
export const LEAF_D = '#57724c';
export const BARK = '#6e5a46';
export const BIRCH = '#e8e4d8';
export const CYAN = '#7fd8ef';
export const CYAN_L = '#9fe8ff';
export const VIOLET = '#b99cff';
export const SILVER = '#c8d0d4';
export const WATER = '#6f9aa6';
export const WATER_L = '#a9cdd2';

/** plaska poświata (alfa niżej progu pixelCanvas daje półprzezroczystą aureolę) */
export function glow(c: Ctx, x: number, y: number, r: number, rgb = '233,244,216', a = 0.32): void {
  circle(c, x, y, r, `rgba(${rgb},${a})`);
}

/** kamienny cokół: przednia ściana, jasny wierzch i cień po prawej */
export function plinth(c: Ctx, x0: number, x1: number, y: number, h = 3): void {
  poly(c, [x0, y, x0 + 0.5, y - h, x1 - 0.5, y - h, x1, y], STONE, D);
  poly(c, [x0 + 0.5, y - h, x0 + 2, y - h - 1.6, x1 - 2, y - h - 1.6, x1 - 0.5, y - h], STONE_T, D, 0.8);
  poly(c, [x1 - 4, y, x1 - 3.6, y - h, x1 - 0.5, y - h, x1, y], STONE_S);
}

/** ściana z bladego drewna: jasna lewa część, cień po prawej, żebra na narożach */
export function wall(c: Ctx, x0: number, x1: number, base: number, top: number, fill = WOOD): void {
  poly(c, [x0, base, x0, top, x1, top, x1, base], fill, D);
  const s = x0 + (x1 - x0) * 0.68;
  poly(c, [s, base, s, top, x1, top, x1, base], shade(fill, -0.16));
  line(c, x0 + 1, base - 0.5, x0 + 1, top + 0.5, WOOD_L, 1.6, 'butt');
  line(c, x1 - 1, base - 0.5, x1 - 1, top + 0.5, WOOD_D, 1.6, 'butt');
}

/** ostrołukowy otwór (drzwi, okno): podstawa (x,y), szerokość w, wysokość h */
export function archHole(c: Ctx, x: number, y: number, w: number, h: number, fill = '#2e2a30', rim?: string): void {
  c.beginPath();
  c.moveTo(x - w / 2, y);
  c.lineTo(x - w / 2, y - h * 0.5);
  c.quadraticCurveTo(x - w / 2, y - h * 0.92, x, y - h);
  c.quadraticCurveTo(x + w / 2, y - h * 0.92, x + w / 2, y - h * 0.5);
  c.lineTo(x + w / 2, y);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (rim) {
    c.strokeStyle = rim;
    c.lineWidth = 1.2;
    c.stroke();
  }
}

/** okno z ciepłym/chłodnym światłem w ostrołuku */
export function window_(c: Ctx, x: number, y: number, w = 3, h = 4.5, lit = LIGHT): void {
  archHole(c, x, y, w + 1.2, h + 1, D);
  archHole(c, x, y - 0.4, w, h, lit);
}

/**
 * dach liścia: wygięte w górę okapy i ostro zakończony grzbiet (ogee). y = linia okapu, apex = y - h.
 * Lewa połać jaśniejsza (światło z lewej), prawa ciemniejsza.
 */
export function leafRoof(c: Ctx, x: number, y: number, w: number, h: number, fill: string, flare = 2.2): void {
  const l = x - w / 2;
  const r = x + w / 2;
  const path = () => {
    c.beginPath();
    c.moveTo(l - flare, y - 1.6);
    c.bezierCurveTo(l + w * 0.12, y + 0.6, x - w * 0.2, y - h * 0.72, x, y - h);
    c.bezierCurveTo(x + w * 0.2, y - h * 0.72, r - w * 0.12, y + 0.6, r + flare, y - 1.6);
    c.lineTo(r - 1, y + 1.2);
    c.lineTo(l + 1, y + 1.2);
    c.closePath();
  };
  path();
  c.fillStyle = fill;
  c.fill();
  // lewa połać jaśniejsza
  c.save();
  path();
  c.clip();
  poly(c, [l - flare - 1, y + 2, x - 0.3, y - h - 1, x - 0.3, y + 2], shade(fill, 0.2));
  // okap: ciemny pas pod krawędzią
  c.restore();
  path();
  c.strokeStyle = D;
  c.lineWidth = 1;
  c.stroke();
  // grzbiet z bladego drewna i jasne żebro okapu
  line(c, x, y - h + 0.6, x, y - h + Math.min(5, h * 0.4), WOOD_L, 1.4);
  c.strokeStyle = shade(fill, 0.42);
  c.lineWidth = 1.1;
  c.beginPath();
  c.moveTo(l - flare + 1, y - 1.2);
  c.bezierCurveTo(l + w * 0.12, y + 0.4, x - w * 0.18, y - h * 0.68, x - 0.6, y - h + 1.2);
  c.stroke();
}

/** łukowe żebro (para wygiętych belek zbiegających się w ostrołuk) */
export function ribArch(c: Ctx, x: number, base: number, w: number, h: number, col = WOOD, lw = 1.8): void {
  c.strokeStyle = D;
  c.lineWidth = lw + 1.1;
  c.lineCap = 'round';
  const path = () => {
    c.beginPath();
    c.moveTo(x - w / 2, base);
    c.quadraticCurveTo(x - w / 2, base - h * 0.85, x, base - h);
    c.quadraticCurveTo(x + w / 2, base - h * 0.85, x + w / 2, base);
  };
  path();
  c.stroke();
  c.strokeStyle = col;
  c.lineWidth = lw;
  path();
  c.stroke();
  c.lineCap = 'butt';
}

/** długi wiszący sztandar właściciela: ramię na drzewcu (x,y = szczyt), szerokość w, długość h */
export function longBanner(c: Ctx, x: number, y: number, color: string, w = 4, h = 11): void {
  line(c, x - 0.6, y, x + w + 0.8, y, WOOD_M, 1.3);
  poly(c, [x, y + 0.5, x + w, y + 0.5, x + w, y + h, x + w / 2, y + h - 2.2, x, y + h], color, D, 0.9);
  poly(c, [x, y + 0.5, x + w * 0.4, y + 0.5, x + w * 0.4, y + h - 1.2, x, y + h], shade(color, 0.22));
  line(c, x + 0.6, y + 2.6, x + w - 0.6, y + 2.6, SILVER, 1);
}

/** smukły maszt z długim sztandarem i listkiem na szczycie */
export function bannerPole(c: Ctx, x: number, base: number, h: number, color: string, w = 4, len = 11): void {
  line(c, x, base, x, base - h, WOOD_D, 1.6, 'butt');
  line(c, x - 0.4, base, x - 0.4, base - h, WOOD_M, 0.8, 'butt');
  poly(c, [x - 1.2, base - h, x, base - h - 3.2, x + 1.2, base - h], SILVER, D, 0.6);
  longBanner(c, x, base - h + 1.2, color, w, len);
}

/** latarenka Gaju: smukły klosz z chłodnym światłem */
export function lantern(c: Ctx, x: number, y: number, r = 1.8, halo = 4.5): void {
  glow(c, x, y, halo);
  poly(c, [x - r, y - r * 0.6, x, y - r * 1.9, x + r, y - r * 0.6, x + r * 0.8, y + r, x - r * 0.8, y + r], '#4b4a48', D, 0.7);
  oval(c, x, y, r * 0.65, r * 0.85, LIGHT_W);
}

/** smukłe drzewo (brzoza/jesion) o miękkiej koronie */
export function tree(c: Ctx, x: number, base: number, h: number, r: number, crown = LEAF): void {
  line(c, x, base, x - 0.4, base - h + r * 0.6, D, 3);
  line(c, x, base, x - 0.4, base - h + r * 0.6, BIRCH, 2);
  line(c, x - 0.3, base - h * 0.35, x + 0.6, base - h * 0.35, '#5a564e', 1);
  oval(c, x, base - h, r, r * 1.15, crown, D);
  oval(c, x - r * 0.35, base - h - r * 0.3, r * 0.55, r * 0.6, shade(crown, 0.25));
  oval(c, x + r * 0.35, base - h + r * 0.45, r * 0.45, r * 0.35, shade(crown, -0.22));
}

/** krzew / kępa żywopłotu */
export function bush(c: Ctx, x: number, y: number, r: number, col = LEAF): void {
  oval(c, x, y - r * 0.7, r, r * 0.75, col, D);
  oval(c, x - r * 0.3, y - r, r * 0.5, r * 0.38, shade(col, 0.28));
}

/** mały staw z trzcinami */
export function pond(c: Ctx, x: number, y: number, rx: number, ry: number): void {
  oval(c, x, y, rx + 1.2, ry + 0.9, STONE_S, D);
  oval(c, x, y, rx, ry, WATER);
  oval(c, x - rx * 0.25, y - ry * 0.3, rx * 0.45, ry * 0.3, WATER_L);
  line(c, x + rx * 0.7, y - 0.5, x + rx * 0.65, y - ry - 3, LEAF_D, 1.2);
  line(c, x + rx * 0.85, y, x + rx * 0.95, y - ry - 2, LEAF, 1.2);
}

/** rząd upraw: kępki w miękkiej zieleni lub bladym złocie */
export function cropTuft(c: Ctx, x: number, y: number, col: string): void {
  oval(c, x, y - 1.2, 1.6, 1.8, col, shade(col, -0.45), 0, Math.PI * 2, 0.6);
  line(c, x - 0.4, y - 2.2, x - 0.4, y - 3.3, shade(col, 0.3), 1);
}
