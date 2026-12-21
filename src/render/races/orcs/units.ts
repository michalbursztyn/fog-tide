// Orkowie: jednostki w trzech pozach, portret Wodza Żelaznego Ognia i oszczep.
// Szerokie barki, lekko przygarbione sylwetki, szarozielona skóra, małe jasne kły, skóry, futra i żelazo.
// Płótno 32×32, środek x=16, ziemia y=26; rysunek w x 2..30, y 1..30.
// Po pikselizacji ×0,5 liczą się duże płaszczyzny: ciemny kontur tylko na głównych bryłach.
import { circle, curve, footShadow, legs, line, oval, poly, rect, shade, type Ctx, type Pose } from '../types';
import { K } from './kit';

const D = '#1b1622';
const SKIN = '#86a068';
const SKIN_L = '#a3ba86';
const SKIN_D = '#6a8452';
const TUSK = '#f2ead2';
const HAIR = '#2a2220';
const LEATHER = '#9a7650';
const LEATHER_L = '#b8946a';
const LEATHER_D = '#5a4632';
const FUR = '#8c7c66';
const FUR_L = '#b3a38c';
const FUR_D = '#5e5244';
const IRON = '#4a4f55';
const IRON_M = '#7a8088';
const IRON_L = '#b4bac0';
const HORN = '#e2d8bc';
const WOOD = '#a07c52';
const WOOD_L = '#c4a272';
const cx = 16;
const by = 26;

/** tułów: szerokie barki zwężające się do pasa, lewa połowa w świetle */
function torso(c: Ctx, x: number, top: number, bottom: number, w: number, fill: string): void {
  const h = w / 2;
  poly(c, [x - h + 1.5, bottom, x - h, top + 2, x - h + 1.2, top, x + h - 1.2, top, x + h, top + 2, x + h - 1.5, bottom], fill, D);
  poly(c, [x - h + 2, bottom - 0.5, x - h + 0.6, top + 2, x - h + 1.6, top + 0.6, x - 0.6, top + 0.6, x - 0.8, bottom - 0.5], shade(fill, 0.18));
}

/** głowa orka zwrócona w prawo: szeroka szczęka, ciemna linia brwi, dwa jasne kły */
function head(c: Ctx, x: number, y: number, r = 3.3, hair: 'knot' | 'crest' | 'none' = 'none'): void {
  if (hair === 'knot') circle(c, x - 1.4, y - r - 0.4, 1.5, HAIR, D, 0.6);
  // spiczaste ucho
  poly(c, [x - r + 0.6, y - 1, x - r - 2, y - 2.2, x - r + 0.6, y + 0.9], SKIN_D, D, 0.5);
  oval(c, x, y, r + 0.3, r, SKIN, D);
  oval(c, x - r * 0.42, y - r * 0.25, r * 0.5, r * 0.55, SKIN_L);
  poly(c, [x - r + 1, y + 1, x + r + 0.6, y + 0.6, x + r * 0.55, y + r - 0.2, x - r * 0.45, y + r - 0.2], SKIN_D);
  rect(c, x - 1, y - 1.3, r + 1.4, 1.2, '#2e2620');
  rect(c, x - 0.5, y + 0.3, 1.3, 2, TUSK);
  rect(c, x + 1.9, y + 0.1, 1.3, 2, TUSK);
  if (hair === 'crest') poly(c, [x - r + 0.4, y - r * 0.5, x - 1.6, y - r - 1.8, x + 1.6, y - r - 1.2, x + r * 0.5, y - r * 0.8], HAIR, D, 0.6);
  else if (hair === 'knot') poly(c, [x - r + 0.4, y - r * 0.35, x - r * 0.4, y - r - 0.2, x + r * 0.6, y - r, x + r * 0.2, y - r * 0.6], HAIR);
}

/** żelazny hełm-czapa, opcjonalnie z rogami */
function helm(c: Ctx, x: number, y: number, r = 3.3, horned = false): void {
  if (horned) {
    curve(c, x - r + 0.4, y - r * 0.5, x - r - 2.8, y - r * 0.8, x - r - 2.2, y - r - 3.4, HORN, 1.8);
    curve(c, x + r - 0.4, y - r * 0.5, x + r + 2.8, y - r * 0.8, x + r + 2.2, y - r - 3.4, shade(HORN, -0.16), 1.8);
  }
  oval(c, x, y - r * 0.3, r + 0.8, r * 0.95, IRON_M, D, Math.PI, Math.PI * 2);
  oval(c, x - 1.1, y - r * 0.8, r * 0.48, r * 0.32, IRON_L);
  rect(c, x - r - 0.6, y - r * 0.38, (r + 0.6) * 2, 1.2, IRON);
}

/** grube ramię od barku do dłoni */
function arm(c: Ctx, x0: number, y0: number, x1: number, y1: number, col = SKIN): void {
  line(c, x0, y0, x1, y1, col, 2.6);
  circle(c, x1, y1, 1.3, col);
}

/** topór: drzewce od (x0,y0) do głowni (x1,y1); ostrze po stronie side */
function axe(c: Ctx, x0: number, y0: number, x1: number, y1: number, s = 1, side = 1): void {
  line(c, x0, y0, x1, y1, WOOD, 1.6);
  const l = Math.hypot(x1 - x0, y1 - y0) || 1;
  const ux = (x1 - x0) / l;
  const uy = (y1 - y0) / l;
  const px = -uy * side;
  const py = ux * side;
  const p = (a: number, b: number): [number, number] => [x1 + ux * a * s + px * b * s, y1 + uy * a * s + py * b * s];
  const pts = [p(0.8, 0), p(2.2, 4.4), p(-3.6, 4.4), p(-2.2, 0)].flat();
  poly(c, pts, IRON_M, D, 0.7);
  const e = [p(2, 4), p(-3.2, 4), p(-2.8, 2.8), p(1.4, 2.8)].flat();
  poly(c, e, IRON_L);
}

/** włócznia/oszczep z żelaznym grotem skierowanym do (x1,y1) */
function spear(c: Ctx, x0: number, y0: number, x1: number, y1: number, tip = 2.8): void {
  line(c, x0, y0, x1, y1, WOOD_L, 1.3);
  const l = Math.hypot(x1 - x0, y1 - y0) || 1;
  const ux = (x1 - x0) / l;
  const uy = (y1 - y0) / l;
  poly(c, [x1 - uy * 1.3, y1 + ux * 1.3, x1 + ux * tip, y1 + uy * tip, x1 + uy * 1.3, y1 - ux * 1.3], IRON_L, D, 0.5);
}

/** krępe nogi orka z ciemnymi butami */
function orcLegs(c: Ctx, x: number, pose: Pose, col = LEATHER_D, spread = 2.3, len = 5.6): void {
  legs(c, x, by, pose, col, spread, len, 2.9);
  const a = pose === 'step' ? spread + 1.2 : spread * 0.55;
  const lift = pose === 'step' ? 1 : 0;
  oval(c, x - a - 0.2, by - lift - 0.4, 1.8, 1, '#2a2018');
  oval(c, x + a + 0.4, by - 0.4, 1.8, 1, '#2a2018');
}

/** futrzane naramienniki */
function furShoulders(c: Ctx, x: number, y: number, w: number): void {
  oval(c, x - w / 2 + 0.8, y, 2.8, 2, FUR_L, D, 0, Math.PI * 2, 0.7);
  oval(c, x + w / 2 - 0.8, y, 2.8, 2, FUR, D, 0, Math.PI * 2, 0.7);
}

/** okrągła tarcza w barwie właściciela z żelaznym umbem */
function shield(c: Ctx, x: number, y: number, r: number, color: string): void {
  circle(c, x, y, r, color, D, 1);
  circle(c, x + r * 0.2, y + r * 0.22, r * 0.62, shade(color, -0.16));
  oval(c, x - r * 0.38, y - r * 0.4, r * 0.4, r * 0.28, shade(color, 0.32));
  circle(c, x, y, r * 0.34, IRON_L, D, 0.7);
}

/** koło wozu: pełna tarcza z desek z żelazną obręczą */
function wheel(c: Ctx, x: number, y: number, r: number, pose: Pose): void {
  circle(c, x, y, r, '#6b4c32', D);
  const a = pose === 'step' ? Math.PI / 3 : 0;
  line(c, x - Math.cos(a) * (r - 0.8), y - Math.sin(a) * (r - 0.8), x + Math.cos(a) * (r - 0.8), y + Math.sin(a) * (r - 0.8), '#8a6642', 1.2);
  circle(c, x, y, r * 0.34, IRON_L, D, 0.5);
}

// ------------------------------------------------------------------ jednostki

function warden(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 8);
  orcLegs(c, cx, pose);
  const lean = pose === 'strike' ? 1.2 : 0;
  const x = cx + lean;
  torso(c, x, by - 15.6, by - 4.5, 12, LEATHER);
  rect(c, x - 4.8, by - 7.2, 9.6, 1.8, LEATHER_D);
  furShoulders(c, x, by - 15, 12);
  head(c, x + 1, by - 17.4);
  helm(c, x + 1, by - 17.4);
  if (pose === 'strike') {
    // cios toporem przed siebie
    arm(c, x + 4.6, by - 14, x + 7.6, by - 16.4);
    axe(c, x + 6, by - 13, x + 9, by - 21.6, 1, 1);
  } else {
    arm(c, x + 4.8, by - 13.6, x + 6.6, by - 9.4);
    axe(c, x + 6.6, by - 3, x + 6.6, by - 20, 1, 1);
  }
  shield(c, x - 4.4, by - 9.6, 6.4, color);
}

function slinger(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 7);
  // wiązka oszczepów na plecach
  for (const [dx, h] of [[-6.6, 23.2], [-5, 24.4], [-3.4, 22.4]] as const) spear(c, cx + dx + 2, by - 6, cx + dx, by - h, 2.2);
  orcLegs(c, cx, pose, LEATHER_D, 2.1);
  torso(c, cx, by - 15, by - 4.5, 10.6, LEATHER_L);
  poly(c, [cx - 4.8, by - 14.6, cx - 2.4, by - 15, cx + 4.8, by - 6.6, cx + 2.4, by - 6], color, D, 0.6);
  rect(c, cx - 4.4, by - 7, 8.8, 1.6, LEATHER_D);
  head(c, cx + 0.8, by - 16.9, 3.2, 'crest');
  rect(c, cx - 2.2, by - 19.2, 6.2, 1.4, color);
  if (pose === 'strike') {
    // zamach do rzutu: oszczep uniesiony nad barkiem, wolna ręka celuje
    arm(c, cx - 3.6, by - 14, cx - 5.4, by - 19.2);
    arm(c, cx + 4, by - 13.6, cx + 8.6, by - 15.4);
    spear(c, cx - 9.4, by - 18.2, cx + 12.4, by - 22.8, 3.2);
  } else {
    arm(c, cx + 4.4, by - 13.4, cx + 6.4, by - 9.4);
    spear(c, cx + 5.4, by - 1.8, cx + 8.6, by - 23, 3);
  }
}

function scout(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 6.5);
  const st = pose === 'step';
  // płaszcz rozwiany do tyłu w barwie właściciela
  poly(c, [cx - 1.4, by - 14, cx - 9, by - 6.6 - (st ? 1.6 : 0), cx - 7, by - 4.4, cx - 2.6, by - 5], color, D);
  poly(c, [cx - 1.4, by - 14, cx - 9, by - 6.6 - (st ? 1.6 : 0), cx - 6.4, by - 7.6], shade(color, 0.2));
  legs(c, cx + 0.4, by, pose, LEATHER_D, st ? 3.2 : 2, 5.4, 2.5);
  // lekka kurta, sylwetka pochylona do przodu
  poly(c, [cx - 3, by - 4.5, cx - 2.4, by - 13.4, cx + 0.4, by - 14.6, cx + 4.4, by - 13.4, cx + 3.8, by - 4.5], LEATHER_L, D);
  poly(c, [cx - 3, by - 4.5, cx - 2.4, by - 13.4, cx + 0.2, by - 14.2, cx - 0.2, by - 4.5], shade(LEATHER_L, 0.16));
  rect(c, cx - 3, by - 7.4, 6.8, 1.4, LEATHER_D);
  head(c, cx + 2.4, by - 16, 3);
  // rogaty futrzany kaptur
  poly(c, [cx - 1.2, by - 14.2, cx - 1.2, by - 18.2, cx + 1.4, by - 19.8, cx + 4.6, by - 19, cx + 5.6, by - 16.4, cx + 3.6, by - 17.4, cx + 0.6, by - 17.4, cx + 0.4, by - 14.4], FUR_D, D, 0.7);
  curve(c, cx + 0.2, by - 18.8, cx - 1.6, by - 20.4, cx - 1.2, by - 22.8, HORN, 1.6);
  curve(c, cx + 3.6, by - 19.4, cx + 5, by - 21.2, cx + 6.6, by - 21.6, HORN, 1.6);
  if (pose === 'strike') {
    arm(c, cx + 3, by - 12.6, cx + 8, by - 15);
    axe(c, cx + 6.6, by - 13.2, cx + 11.4, by - 18.6, 0.8, 1);
  } else {
    arm(c, cx + 3.2, by - 12.4, cx + 5.4, by - 8.4);
    axe(c, cx + 4.8, by - 5.4, cx + 6.8, by - 13.4, 0.75, 1);
  }
}

function herbalist(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 7);
  const strike = pose === 'strike';
  // laska z bladego drewna z rozwidleniem rogu
  const sx0 = strike ? cx - 4.6 : cx - 7;
  const sy0 = strike ? by - 5 : by - 0.6;
  const sx1 = strike ? cx - 8 : cx - 7.4;
  const sy1 = strike ? by - 20.6 : by - 21.4;
  if (strike) circle(c, sx1, sy1 - 1.4, 4.6, 'rgba(176,230,150,0.45)');
  legs(c, cx, by, pose, LEATHER_D, 1.5, 3.6, 2.4);
  // długa szata ze skór, wory ziół, chusta w barwie właściciela
  poly(c, [cx - 5.8, by - 1.5, cx - 4.8, by - 14.2, cx + 4.8, by - 14.2, cx + 5.8, by - 1.5], '#8a7154', D);
  poly(c, [cx - 5.8, by - 1.5, cx - 4.8, by - 14.2, cx - 1.4, by - 14.2, cx - 2, by - 1.5], '#a08668');
  poly(c, [cx - 5, by - 13.8, cx + 5, by - 10, cx + 5.2, by - 7.6, cx - 5.2, by - 11.4], color, D, 0.6);
  oval(c, cx + 5.2, by - 6.2, 2.2, 2.6, '#768550', D, 0, Math.PI * 2, 0.7);
  circle(c, cx + 5.4, by - 8.8, 1.1, '#b4dc88');
  oval(c, cx - 4.6, by - 5.4, 2, 2.3, LEATHER, D, 0, Math.PI * 2, 0.7);
  oval(c, cx, by - 14.2, 5.2, 1.9, FUR_L, D, 0, Math.PI * 2, 0.7);
  // ciemne warkocze i amulety
  line(c, cx - 2.2, by - 18.6, cx - 3.6, by - 12.8, HAIR, 1.8);
  head(c, cx + 0.6, by - 17, 3.1);
  poly(c, [cx - 2.6, by - 18.6, cx - 1, by - 21, cx + 2.6, by - 20.8, cx + 3.4, by - 19.4, cx - 0.4, by - 19.4], HAIR, D, 0.5);
  circle(c, cx + 0.6, by - 12.4, 0.9, '#9fd0c4');
  line(c, sx0, sy0, sx1, sy1, '#ddd2b6', 1.6);
  line(c, sx1, sy1, sx1 - 2, sy1 - 2.6, '#ddd2b6', 1.3);
  line(c, sx1, sy1, sx1 + 1.6, sy1 - 2.8, '#ddd2b6', 1.3);
  circle(c, sx1 + 0.8, sy1 + 2.2, 1, '#9fd0c4');
  if (strike) {
    arm(c, cx - 3.4, by - 13, sx1 + 0.8, sy1 + 4.6);
    arm(c, cx + 3.4, by - 13, cx + 6.2, by - 17.6);
    circle(c, sx1, sy1 - 1.4, 2.6, 'rgba(210,250,186,0.8)');
    circle(c, sx1, sy1 - 1.4, 1.3, '#f0ffe0');
  } else {
    arm(c, cx - 3.6, by - 13, sx1 + 0.4, by - 9.6);
  }
}

function rider(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 12);
  const s = pose === 'step' ? 1.8 : 0;
  // dzik: krótkie nogi w kłusie
  for (const [lx, d, col] of [[-7.4, -s, '#3e3229'], [-3.6, s, '#54463a'], [4.4, -s, '#3e3229'], [7.6, s, '#54463a']] as const) line(c, cx + lx, by - 7, cx + lx + d, by - 0.6, col, 2.4);
  curve(c, cx - 10.6, by - 11.6, cx - 13.2, by - 12.6, cx - 12.6, by - 9.4, '#3e3229', 1.3);
  // masywny tułów z garbem, jaśniejszy grzbiet
  poly(c, [cx - 11, by - 8, cx - 11, by - 12.6, cx - 7, by - 15.6, cx + 1, by - 16.8, cx + 6.6, by - 16.6, cx + 9.6, by - 13, cx + 9.6, by - 7.6, cx + 4, by - 5.6, cx - 6, by - 5.6], '#5c4d43', D);
  poly(c, [cx - 11, by - 12.6, cx - 7, by - 15.6, cx + 1, by - 16.8, cx + 6.6, by - 16.6, cx + 5, by - 13.4, cx - 4, by - 13, cx - 9.6, by - 10.8], '#85715f');
  poly(c, [cx - 9, by - 6.4, cx + 4, by - 6.2, cx + 8.6, by - 8.4, cx + 4, by - 5.6, cx - 6, by - 5.6], '#4e4238');
  // szczecina na karku
  poly(c, [cx + 1, by - 16.6, cx + 2.4, by - 19.2, cx + 3.6, by - 17, cx + 5, by - 19.8, cx + 6.2, by - 17, cx + 7.6, by - 18.8, cx + 8.6, by - 15.2], '#33291f', D, 0.6);
  // łeb nisko, ryj i zakrzywione kły
  poly(c, [cx + 7.4, by - 15.8, cx + 11, by - 13.8, cx + 13.8, by - 10.6, cx + 14, by - 7.8, cx + 10.6, by - 6.8, cx + 7.6, by - 8.2], '#6a584a', D);
  poly(c, [cx + 7.4, by - 15.8, cx + 11, by - 13.8, cx + 12.4, by - 11.6, cx + 9, by - 12.4], '#947d68');
  oval(c, cx + 14, by - 9.2, 1.6, 2, '#b8988c', D, 0, Math.PI * 2, 0.6);
  poly(c, [cx + 8.4, by - 15.4, cx + 9, by - 18.4, cx + 10.4, by - 15.2], '#54463a', D, 0.5);
  rect(c, cx + 10.2, by - 12.8, 1.2, 1.2, '#1a1210');
  curve(c, cx + 10.6, by - 7.6, cx + 13.6, by - 6.6, cx + 14.6, by - 12, TUSK, 2.2);
  // czaprak w barwie właściciela
  poly(c, [cx - 6.2, by - 15.4, cx + 2.2, by - 16.6, cx + 2.8, by - 10.2, cx - 5.8, by - 9.6], color, D, 0.7);
  poly(c, [cx - 5.8, by - 11.4, cx + 2.6, by - 11.8, cx + 2.8, by - 10.2, cx - 5.8, by - 9.6], shade(color, -0.3));
  // jeździec (nisko w siodle, żeby hełm i grot zmieściły się w płótnie)
  line(c, cx - 1.2, by - 14, cx + 0.8, by - 10.6, LEATHER_D, 2.6);
  torso(c, cx - 1.6, by - 20.2, by - 13.6, 9.6, LEATHER_L);
  furShoulders(c, cx - 1.6, by - 19.8, 9.6);
  head(c, cx - 0.6, by - 21, 2.8);
  helm(c, cx - 0.6, by - 21, 2.8);
  if (pose === 'strike') {
    arm(c, cx + 2, by - 18, cx + 5, by - 15.8);
    spear(c, cx - 8.4, by - 18, cx + 11.4, by - 14.8, 3);
  } else {
    arm(c, cx + 2, by - 18.4, cx + 3.4, by - 14.6);
    spear(c, cx + 2, by - 10.4, cx + 5.2, by - 21.6, 2.6);
  }
}

function mistwalker(c: Ctx, color: string, pose: Pose): void {
  const strike = pose === 'strike';
  oval(c, cx, by - 1.6, 11, 3.4, 'rgba(190,225,235,0.55)');
  legs(c, cx, by, pose, '#5a4e40', 2.4, 5.6, 3);
  oval(c, cx, by - 3, 7.6, 2.6, 'rgba(222,240,246,0.85)');
  // futrzany kilt
  poly(c, [cx - 5.4, by - 4, cx - 4.6, by - 9.4, cx + 4.6, by - 9.4, cx + 5.4, by - 4, cx + 2, by - 5, cx - 1.6, by - 3.6], FUR, D);
  // nagie, szerokie barki
  torso(c, cx, by - 19.4, by - 8.8, 12.8, SKIN);
  rect(c, cx - 4.8, by - 10.6, 9.6, 2.2, color, D, 0.6);
  // blada mgła owinięta wokół barków
  curve(c, cx - 5.8, by - 18.4, cx - 11.4, by - 16, cx - 11.8, by - 9.4, 'rgba(226,242,248,0.9)', 2.6);
  curve(c, cx - 4.2, by - 18.8, cx + 1, by - 16.2, cx + 6.2, by - 18.6, 'rgba(226,242,248,0.8)', 1.8);
  head(c, cx + 1, by - 21.4, 3.2, 'crest');
  if (strike) {
    // dwuręczny topór w ukośnym cięciu
    arm(c, cx - 4.6, by - 18, cx + 2, by - 15.4);
    arm(c, cx + 5, by - 18, cx + 5.4, by - 14);
    line(c, cx - 3.4, by - 21.4, cx + 10.6, by - 6, WOOD, 1.8);
    poly(c, [cx + 7.2, by - 10.4, cx + 14.6, by - 11.6, cx + 14.2, by - 3.2, cx + 9.4, by - 5.4], IRON_M, D, 0.8);
    poly(c, [cx + 12.6, by - 11.2, cx + 14.6, by - 11.6, cx + 14.2, by - 3.2, cx + 12.4, by - 4], IRON_L);
  } else {
    arm(c, cx + 5.2, by - 17.6, cx + 7.6, by - 11.4);
    arm(c, cx - 4.6, by - 17.6, cx + 6.8, by - 13);
    line(c, cx + 7.6, by - 0.6, cx + 7.6, by - 24, WOOD, 1.8);
    poly(c, [cx + 7.6, by - 24.4, cx + 13.4, by - 25, cx + 13, by - 17, cx + 7.6, by - 18.2], IRON_M, D, 0.8);
    poly(c, [cx + 11.6, by - 24.8, cx + 13.4, by - 25, cx + 13, by - 17, cx + 11.4, by - 17.4], IRON_L);
    poly(c, [cx + 7.6, by - 24.4, cx + 4.8, by - 22.6, cx + 4.8, by - 20, cx + 7.6, by - 18.6], IRON_M, D, 0.6);
  }
  for (const [x, y] of [[-9, -5], [9, -3], [-7, -14]] as const) circle(c, cx + x, by + y, 1.5, 'rgba(226,242,248,0.7)');
}

function settlers(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 12);
  // ciężki wóz: skrzynia z desek, bale i toboły skór
  rect(c, cx - 11.5, by - 9.4, 16, 4.6, '#6b4c32', D);
  rect(c, cx - 11, by - 9, 15, 1.4, '#8f6c46');
  rect(c, cx - 3.2, by - 9, 1.8, 4.2, IRON_M);
  for (const [x, y] of [[-10, -11.4], [-6.6, -11.4], [-8.3, -14.2]] as const) {
    line(c, cx + x, by + y, cx + x + 7, by + y - 0.6, '#5e422c', 3.2, 'butt');
    circle(c, cx + x, by + y, 1.7, K.logEndL, D, 0.6);
  }
  oval(c, cx + 1, by - 11.6, 3.8, 2.8, K.hideM, D);
  oval(c, cx - 0.2, by - 12.4, 1.8, 1.2, K.hideL);
  line(c, cx + 1.2, by - 14.2, cx + 1.4, by - 9, K.logD, 1);
  line(c, cx + 4.6, by - 7, cx + 9, by - 8.2, '#5e422c', 1.4);
  wheel(c, cx - 7.6, by - 3, 3.2, pose);
  wheel(c, cx + 1.4, by - 3, 3.2, pose);
  // chorągiew nowej osady na wozie
  line(c, cx - 11.6, by - 8, cx - 11.6, by - 23.5, '#46301f', 1.6, 'butt');
  line(c, cx - 12.4, by - 22.6, cx - 5, by - 22.6, '#60432d', 1.3);
  poly(c, [cx - 11, by - 22, cx - 5.4, by - 22, cx - 5.4, by - 15.2, cx - 8.2, by - 17.2, cx - 11, by - 15.2], color, D, 0.7);
  poly(c, [cx - 7.4, by - 22, cx - 5.4, by - 22, cx - 5.4, by - 15.2, cx - 7.4, by - 16.4], shade(color, -0.22));
  // ork ciągnie dyszel
  const x = cx + 10.8;
  legs(c, x, by, pose, LEATHER_D, 1.6, 4.4, 2.5);
  torso(c, x, by - 12.6, by - 4, 7.8, LEATHER);
  oval(c, x - 1.4, by - 12.2, 2.6, 1.7, color, D, 0, Math.PI * 2, 0.6);
  arm(c, x - 2.2, by - 11, x - 2.6, by - 7.6);
  head(c, x + 0.6, by - 14.4, 2.7, 'knot');
}

function ram(c: Ctx, color: string, pose: Pose): void {
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath();
  c.ellipse(cx, by, 13, 2.5, 0, 0, Math.PI * 2);
  c.fill();
  const push = pose === 'strike' ? 2.2 : 0;
  // pień w żelaznych obręczach z okutą głowicą
  rect(c, cx - 9 + push, by - 13, 18.4, 4.8, '#6b4c32', D);
  rect(c, cx - 8.6 + push, by - 12.6, 17.6, 1.4, '#8f6c46');
  for (const x of [-5, 0, 5]) rect(c, cx + x + push, by - 13.2, 1.8, 5.2, IRON_M);
  poly(c, [cx + 9.2 + push, by - 14, cx + 12.6 + push, by - 12.8, cx + 12.6 + push, by - 9.2, cx + 9.2 + push, by - 7.8], IRON_M, D);
  rect(c, cx + 9.8 + push, by - 13.2, 1.6, 2, IRON_L);
  // buda z dachem ze skór na ramie z bali
  line(c, cx - 11.6, by - 5, cx - 10.6, by - 17, '#46301f', 2);
  line(c, cx + 5.6, by - 5, cx + 4.4, by - 17, '#46301f', 2);
  poly(c, [cx - 14, by - 6, cx - 9.4, by - 20.6, cx + 3.4, by - 20.6, cx + 8, by - 6], K.hide, D);
  poly(c, [cx - 14, by - 6, cx - 9.4, by - 20.6, cx - 5.8, by - 20.6, cx - 9.2, by - 6], K.hideL);
  poly(c, [cx + 3.4, by - 20.6, cx + 8, by - 6, cx + 4.6, by - 6, cx + 0.8, by - 20.6], K.hideD);
  for (const x of [-4.2, 0.4]) line(c, cx + x, by - 20, cx + x + (x > 0 ? 1.6 : -1.6), by - 7, shade(K.hide, -0.25), 1.2);
  line(c, cx - 9.8, by - 20.6, cx + 3.8, by - 20.6, '#46301f', 2.2);
  // pas w barwie właściciela na dole poszycia
  poly(c, [cx - 13.2, by - 9, cx + 7.2, by - 9, cx + 7.8, by - 6.4, cx - 13.8, by - 6.4], color, D, 0.6);
  wheel(c, cx - 8.4, by - 3.2, 3.6, pose);
  wheel(c, cx + 3.6, by - 3.2, 3.6, pose);
}

function horn(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 12.5);
  // wóz z bali
  rect(c, cx - 12, by - 9.4, 21, 4.4, '#6b4c32', D);
  rect(c, cx - 11.6, by - 9, 20.2, 1.4, '#8f6c46');
  circle(c, cx - 12, by - 7.2, 2, K.logEndL, D, 0.6);
  wheel(c, cx - 7.6, by - 3.2, 3.6, pose);
  wheel(c, cx + 5, by - 3.2, 3.6, pose);
  // proporzec klanu z tyłu wozu
  line(c, cx - 10.4, by - 9, cx - 10.4, by - 24.4, '#46301f', 1.5, 'butt');
  poly(c, [cx - 10, by - 24.4, cx - 4.2, by - 23, cx - 6.2, by - 21, cx - 4.2, by - 19, cx - 10, by - 19], color, D, 0.7);
  // wielki bęben: korpus z ciemnego drewna, jasna membrana ze skóry zwrócona w prawo
  rect(c, cx - 7.2, by - 21.4, 9.4, 12.4, '#6a4630', D);
  rect(c, cx - 7.2, by - 21.4, 9.4, 2, '#8a6040');
  rect(c, cx - 7.2, by - 13.6, 9.4, 2, color);
  c.strokeStyle = '#d8c49a';
  c.lineWidth = 1.1;
  c.beginPath();
  for (let k = 0; k <= 4; k++) {
    const x = cx - 6.4 + k * 2;
    const y = k % 2 ? by - 15 : by - 19.4;
    if (k === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.stroke();
  oval(c, cx + 2.4, by - 15.2, 4.4, 6.4, '#8a6642', D, 0, Math.PI * 2, 1);
  oval(c, cx + 2.6, by - 15.2, 3.4, 5.2, '#e4d4ac');
  oval(c, cx + 1.8, by - 16.8, 1.4, 2.4, '#f6ecd0');
  if (pose === 'strike') {
    // pałka uderza w membranę, kręgi dźwięku
    line(c, cx + 11.6, by - 23.4, cx + 6.6, by - 16.4, WOOD_L, 1.5);
    circle(c, cx + 6.4, by - 16, 1.9, FUR_L, D, 0.6);
    c.strokeStyle = 'rgba(255,214,150,0.92)';
    c.lineWidth = 1.3;
    for (const r of [7.8, 10.8]) {
      c.beginPath();
      c.arc(cx + 3, by - 15.2, r, -0.66, 0.66);
      c.stroke();
    }
  } else {
    line(c, cx + 6.8, by - 9.4, cx + 9.6, by - 18, WOOD_L, 1.5);
    circle(c, cx + 9.8, by - 18.6, 1.9, FUR_L, D, 0.6);
  }
}

function lanternkeeper(c: Ctx, color: string, pose: Pose): void {
  const strike = pose === 'strike';
  const lx = cx + 8;
  const ly = strike ? by - 19.6 : by - 18.2;
  // blask kosza ognia (sama poświata: aura działa tak samo w każdej pozie)
  c.fillStyle = 'rgba(255,160,70,0.28)';
  c.beginPath();
  c.ellipse(lx, ly - 2, strike ? 7 : 5.4, strike ? 4.4 : 4.8, 0, 0, Math.PI * 2);
  c.fill();
  footShadow(c, cx, by - 0.5, 8.5);
  // płaszcz w barwie właściciela za plecami
  poly(c, [cx - 7.6, by - 2.4, cx - 6.2, by - 15.6, cx + 5, by - 15.6, cx + 6.6, by - 2.4, cx, by - 3.4], color, D);
  poly(c, [cx - 7.6, by - 2.4, cx - 6.2, by - 15.6, cx - 3.6, by - 15.6, cx - 4.4, by - 3], shade(color, 0.22));
  legs(c, cx, by, pose, '#3b3530', 1.8, 4.4, 2.8);
  poly(c, [cx - 4.6, by - 3.6, cx - 4, by - 7.6, cx + 4, by - 7.6, cx + 4.6, by - 3.6, cx, by - 4.6], FUR_D, D, 0.7);
  // żelazny napierśnik
  torso(c, cx, by - 16, by - 6.6, 11, IRON_M);
  poly(c, [cx - 3.4, by - 15, cx - 0.6, by - 15, cx - 1, by - 8, cx - 3, by - 8.6], IRON_L);
  rect(c, cx - 4.6, by - 8, 9.2, 1.7, '#3b2e22');
  rect(c, cx - 1, by - 8.2, 2, 2, '#c9a24a');
  oval(c, cx - 0.4, by - 15.6, 6.6, 2.4, FUR, D, 0, Math.PI * 2, 0.8);
  oval(c, cx - 3, by - 16.2, 2.6, 1.2, FUR_L);
  head(c, cx + 0.8, by - 18.4, 3.2);
  helm(c, cx + 0.8, by - 18.4, 3.2, true);
  // drzewce z żelaznym koszem ognia
  arm(c, cx + 4.6, by - 14.6, lx - 0.8, ly + 6.4);
  line(c, cx + 7.2, by - 0.6, lx, ly + 3, '#6b5038', 1.6);
  poly(c, [lx - 3, ly, lx + 3, ly, lx + 2, ly + 3.2, lx - 2, ly + 3.2], K.ironD, D, 0.7);
  line(c, lx - 3, ly, lx + 3, ly, IRON_L, 1);
  poly(c, [lx - 2.6, ly, lx - 1.6, ly - 2.8, lx - 0.6, ly - 1.6, lx + 0.2, ly - 4.8, lx + 1.2, ly - 1.8, lx + 2, ly - 3.2, lx + 2.6, ly], K.ember);
  poly(c, [lx - 1.5, ly, lx - 0.2, ly - 3, lx + 1.3, ly], K.emberL);
  circle(c, lx, ly - 0.7, 0.9, K.emberW);
  if (strike) for (const [x, y] of [[-3.6, -4.6], [3.4, -5]] as const) circle(c, lx + x, ly + y, 0.8, K.emberL);
}

const UNITS: Record<string, (c: Ctx, color: string, pose: Pose) => void> = { warden, slinger, scout, herbalist, rider, mistwalker, settlers, ram, horn, lanternkeeper };

export function unit(c: Ctx, type: string, color: string, pose: Pose): void {
  (UNITS[type] ?? warden)(c, color, pose);
}

/** popiersie Wodza Żelaznego Ognia (64×64, tło przezroczyste) */
export function portrait(c: Ctx, color: string): void {
  // blask kosza ognia przy prawym barku
  const g = c.createRadialGradient(55, 18, 1, 55, 18, 13);
  g.addColorStop(0, 'rgba(255,200,110,0.95)');
  g.addColorStop(0.6, 'rgba(255,170,80,0.45)');
  g.addColorStop(1, 'rgba(255,150,60,0)');
  c.fillStyle = g;
  c.fillRect(42, 4, 20, 30);
  // płaszcz w barwie właściciela
  poly(c, [4, 64, 7, 48, 18, 40, 46, 40, 57, 48, 60, 64], color, D, 1.5);
  poly(c, [4, 64, 7, 48, 18, 40, 22, 40, 14, 64], shade(color, 0.25));
  // żelazny napierśnik z nitami
  poly(c, [17, 64, 18, 48, 25, 43, 39, 43, 46, 48, 47, 64], IRON_M, D, 1.2);
  poly(c, [17, 64, 18, 48, 25, 43, 30, 43, 27, 64], IRON_L);
  line(c, 33, 45, 33, 63, IRON, 2);
  for (const [x, y] of [[21, 51], [43, 51], [21, 59], [43, 59]] as const) circle(c, x, y, 1.2, '#d8dce0', D, 0.5);
  // futrzane naramienniki
  oval(c, 14, 46, 9.5, 6, FUR, D, 0, Math.PI * 2, 1.2);
  oval(c, 12, 44, 5, 2.6, FUR_L);
  oval(c, 50, 46, 9.5, 6, FUR_D, D, 0, Math.PI * 2, 1.2);
  oval(c, 48, 44, 4.6, 2.2, FUR);
  // szyja i szeroka twarz
  poly(c, [24, 44, 25, 36, 39, 36, 40, 44], SKIN_D, D);
  poly(c, [22, 26, 14, 22, 21.6, 32], SKIN, D);
  poly(c, [42, 26, 50, 22, 42.4, 32], SKIN_D, D);
  oval(c, 32, 29, 11, 11.5, SKIN, D, 0, Math.PI * 2, 1.2);
  oval(c, 28, 28, 4.6, 8.4, SKIN_L);
  // ciężkie brwi i oczy
  poly(c, [23, 24, 31, 23, 31, 25.6, 23.6, 26.6], '#4e6040');
  poly(c, [33, 23, 41, 24, 40.4, 26.6, 33, 25.6], '#465a3a');
  rect(c, 25, 26.6, 5, 2.4, '#1e1618');
  rect(c, 34, 26.6, 5, 2.4, '#1e1618');
  rect(c, 26, 26.8, 2, 1.4, '#f0c060');
  rect(c, 35, 26.8, 2, 1.4, '#f0c060');
  poly(c, [30, 27.4, 29, 32.4, 35, 32.4, 34, 27.4], SKIN_D);
  // wysunięta żuchwa i duże kły
  poly(c, [23, 34, 41, 34, 39, 40, 25, 40], SKIN_D, D);
  rect(c, 26, 35, 12, 2, '#3a2a28');
  poly(c, [25.6, 37.4, 27.4, 29.6, 29.6, 37.4], TUSK, D, 0.8);
  poly(c, [34.4, 37.4, 36.6, 29.6, 38.4, 37.4], TUSK, D, 0.8);
  // hełm z rogami
  curve(c, 22, 17, 13, 16, 12, 6, HORN, 3.6);
  curve(c, 42, 17, 49, 15, 47, 5, shade(HORN, -0.16), 3.6);
  oval(c, 32, 20, 12.4, 9, IRON_M, D, Math.PI, Math.PI * 2, 1.2);
  oval(c, 27, 14, 4.6, 2.6, IRON_L);
  rect(c, 19.6, 18.4, 24.8, 3, IRON, D, 0.8);
  for (const x of [24, 32, 40]) circle(c, x, 19.9, 1, '#d8dce0');
  line(c, 21.6, 21, 19.6, 34, HAIR, 2.6);
  // drzewce i żelazny kosz z ogniem
  line(c, 58, 64, 56, 32, '#4a3424', 3.4);
  poly(c, [49, 24, 62, 24, 59.6, 31, 51.4, 31], K.ironD, D, 1.2);
  line(c, 49, 24, 62, 24, IRON_L, 1.6);
  for (const x of [53, 56, 59]) line(c, x, 25, x - (x - 55.5) * 0.25, 30.4, K.ironM, 1.2);
  poly(c, [50, 24, 51.6, 17, 53.4, 20, 55.4, 9, 57.6, 19, 59.4, 15.6, 61.4, 24], K.ember);
  poly(c, [52.4, 24, 55.4, 14.4, 58.6, 24], K.emberL);
  circle(c, 55.6, 21.6, 2, K.emberW);
}

/** oszczep (16×8, w prawo); rysowany bez pikselizacji, 1 jednostka = 1 piksel */
export function projectile(c: Ctx, color: string): void {
  c.fillStyle = 'rgba(230,220,200,0.35)';
  c.fillRect(0, 3.5, 3, 1);
  c.fillStyle = '#2a1f18';
  c.fillRect(1, 3, 11, 2);
  c.fillStyle = '#c4a272';
  c.fillRect(2, 3, 10, 1);
  c.fillStyle = color;
  c.fillRect(3, 3, 2, 2);
  poly(c, [11, 1.5, 15.5, 4, 11, 6.5], '#a2a8ae', '#1b1622', 0.8);
  c.fillStyle = '#e2e5e8';
  c.fillRect(12, 3, 2, 1);
}
