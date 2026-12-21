// Elfy: budowle Gaju na płótnie 48×48 (środek podstawy 24,38). Każda budowla ma własną bryłę:
// smukłe drewno na jasnym cokole, ostrołukowe żebra, wygięte dachy i dyskretne chłodne światła.
// Kolor właściciela: długie wiszące sztandary, płótna i obręcze.
import { circle, curve, line, oval, poly, rect, shade, type Ctx } from '../types';
import {
  archHole, BIRCH, bannerPole, bush, CLOTH, CLOTH_L, cropTuft, CYAN, CYAN_L, D, glow, lantern, LEAF, LEAF_D, leafRoof, LIGHT_W, longBanner,
  plinth, pond, ribArch, SAGE, SILVER, SLATE, STONE, STONE_D, STONE_H, STONE_S, STONE_T, tree, VIOLET, wall, WATER_L, window_, WOOD,
  WOOD_D, WOOD_L, WOOD_M,
} from './kit';
import { elfFacility } from './military';

const cx = 24;
const by = 38;

/** Dom Gaju: wysoka sala pod dachem liścia, skrzydło i smukła wieżyczka ze światłem */
export function hall(c: Ctx, color: string): void {
  plinth(c, 7, 41, by, 3);
  // lewe skrzydło
  wall(c, 9, 17, by - 3, by - 11, WOOD);
  leafRoof(c, 13, by - 11, 9, 6, SLATE, 1.6);
  window_(c, 13, by - 5, 2.6, 3.6);
  // wieżyczka po prawej
  wall(c, 32, 38, by - 3, by - 21, STONE_T);
  leafRoof(c, 35, by - 21, 6, 9, SAGE, 1.2);
  window_(c, 35, by - 13, 2.4, 4, LIGHT_W);
  // główna sala
  wall(c, 15, 33, by - 3, by - 16, WOOD);
  leafRoof(c, 24, by - 16, 22, 15, SAGE, 2.4);
  ribArch(c, 24, by - 3, 13, 13, WOOD_L, 1.6);
  archHole(c, 24, by - 3, 5, 8, '#34303a');
  archHole(c, 24, by - 3.5, 3, 5.5, 'rgba(233,244,216,0.55)');
  // sztandary właściciela po obu stronach wejścia
  longBanner(c, 16.4, by - 15.5, color, 3.4, 9);
  longBanner(c, 28.6, by - 15.5, color, 3.4, 9);
  // światło pod szczytem dachu: serce osady
  lantern(c, 24, by - 21, 1.8, 4.6);
  bannerPole(c, 35, by - 29.5, 4, color, 3, 6);
}

function farm(c: Ctx, color: string): void {
  // ciemna gleba pod rzędami upraw w miękkiej zieleni i bladym złocie
  poly(c, [cx - 20, by - 3, cx - 9, by - 18, cx + 19, by - 18, cx + 10, by - 3], '#4f4031', D);
  poly(c, [cx - 18, by - 4.5, cx - 9, by - 16.6, cx + 17, by - 16.6, cx + 9, by - 4.5], '#5f4d3a');
  const cols = ['#a9c98a', '#d9cf8f', '#8fb89a', '#d9cf8f'];
  for (let r = 0; r < 4; r++) {
    const y = by - 6 - r * 3;
    const x0 = cx - 15 + r * 2.1;
    for (let k = 0; k < 7; k++) cropTuft(c, x0 + k * 4, y, cols[r]);
  }
  // spichlerzyk na palach z wygiętym dachem
  for (const x of [cx + 12, cx + 18]) line(c, x, by - 15, x, by - 22, WOOD_D, 1.6, 'butt');
  rect(c, cx + 11, by - 26, 8, 4.5, WOOD, D);
  rect(c, cx + 15.5, by - 26, 3.5, 4.5, shade(WOOD, -0.16));
  leafRoof(c, cx + 15, by - 26, 9, 6, SAGE, 1.6);
  // niski płotek z wikliny z przodu
  line(c, cx - 20, by - 2.4, cx + 10, by - 2.4, '#cdbf98', 1.4);
  for (let k = 0; k < 7; k++) line(c, cx - 19 + k * 4.8, by - 1, cx - 19 + k * 4.8, by - 4.6, '#857556', 1.4, 'butt');
  bannerPole(c, cx - 17, by - 5, 16, color, 3.6, 9);
}

function lumber(c: Ctx, color: string): void {
  // młode drzewo posadzone w miejsce ściętego
  tree(c, cx - 15, by - 4, 18, 5.5, LEAF);
  // otwarta wiata na dwóch słupach
  for (const x of [cx + 2, cx + 16]) line(c, x, by - 3, x, by - 16, WOOD_D, 2, 'butt');
  rect(c, cx + 3, by - 13, 12, 9, '#4a4238');
  leafRoof(c, cx + 9, by - 16, 18, 8, SLATE, 2);
  // stos bladych bali z okrągłymi czołami
  for (let k = 0; k < 3; k++) {
    const y = by - 4 - k * 3.4;
    const x0 = cx - 9 + k * 1.6;
    rect(c, x0, y - 3, 14 - k * 3, 3.2, BIRCH, D, 0.8);
    line(c, x0 + 3, y - 1.6, x0 + 6, y - 1.6, '#5a564e', 1);
    circle(c, x0, y - 1.4, 1.9, WOOD_L, D, 0.8);
    circle(c, x0, y - 1.4, 0.7, WOOD_M);
  }
  // kozioł z belką pod wiatą
  line(c, cx + 6, by - 3, cx + 8, by - 8, WOOD_D, 1.4);
  line(c, cx + 10, by - 3, cx + 8, by - 8, WOOD_D, 1.4);
  rect(c, cx + 4, by - 9.5, 10, 2.6, WOOD_M, D, 0.8);
  longBanner(c, cx + 13, by - 14.6, color, 3.2, 7.5);
}

function condenser(c: Ctx, color: string): void {
  // kamienna misa z Esencją u stóp żagla mgły
  glow(c, cx, by - 8, 9, '127,216,239', 0.28);
  oval(c, cx, by - 4, 11, 3.6, STONE, D);
  oval(c, cx, by - 4.6, 8.6, 2.2, CYAN);
  oval(c, cx - 2, by - 5, 3.6, 0.9, CYAN_L);
  // wysoki ostrołuk z dwóch żeber, a w nim płótno łowiące mgłę
  c.beginPath();
  c.moveTo(cx - 8, by - 6);
  c.quadraticCurveTo(cx - 8, by - 28, cx, by - 32.6);
  c.quadraticCurveTo(cx + 8, by - 28, cx + 8, by - 6);
  c.closePath();
  c.fillStyle = 'rgba(214,232,232,0.55)';
  c.fill();
  for (const x of [-4, 0, 4]) line(c, cx + x, by - 7, cx + x * 0.6, by - 27, 'rgba(240,250,250,0.7)', 1);
  ribArch(c, cx, by - 5, 16, 28, WOOD_L, 2);
  // krople Esencji spływają do misy
  for (const [x, y] of [[-3.5, -24], [2.5, -18], [-1, -13], [4, -10]]) circle(c, cx + x, by + y, 1.1, CYAN_L);
  circle(c, cx, by - 9, 3.2, CYAN, D, 0.8);
  circle(c, cx - 0.8, by - 9.8, 1.2, '#ffffff');
  // sztandar zawieszony na szczycie łuku
  longBanner(c, cx - 1.5, by - 31, color, 3, 6);
  lantern(c, cx, by - 33.4, 1.2, 2.6);
}

function barracks(c: Ctx, color: string): void {
  plinth(c, 3, 35, by, 3);
  wall(c, 6, 32, by - 3, by - 13, WOOD);
  leafRoof(c, 19, by - 13, 28, 10, SLATE, 2.4);
  for (const x of [11, 27]) window_(c, x, by - 6, 2.6, 4);
  ribArch(c, 19, by - 3, 10, 10, WOOD_L, 1.5);
  archHole(c, 19, by - 3, 5, 7.5, '#34303a');
  // tarcze-liście właściciela przy wejściu
  for (const x of [13.4, 24.6]) {
    poly(c, [x - 2.6, by - 8, x, by - 13, x + 2.6, by - 8, x, by - 3], color, D, 0.8);
    line(c, x, by - 12, x, by - 4, shade(color, -0.35), 1);
  }
  // plac ćwiczeń: tarcza łucznicza na trójnogu i stojak z włóczniami
  for (const [x0, x1] of [[36, 39.5], [43, 39.5]]) line(c, x0, by - 1, x1, by - 13, WOOD_D, 1.4);
  circle(c, 39.5, by - 11, 4.6, CLOTH_L, D);
  circle(c, 39.5, by - 11, 3.1, color);
  circle(c, 39.5, by - 11, 1.4, '#3a3530');
  line(c, 36, by - 11.6, 41.6, by - 12.4, WOOD_L, 1);
  poly(c, [41.4, by - 13.4, 43.4, by - 12.6, 41.6, by - 11.6], CLOTH_L);
  bannerPole(c, 4, by - 3, 25, color, 4, 10);
  bannerPole(c, 33.5, by - 3, 20, color, 3.6, 8);
}

function anchor(c: Ctx, color: string): void {
  oval(c, cx, by - 3, 15, 4, 'rgba(159,232,255,0.24)');
  // kamienna igła w objęciach trzech łukowych żeber
  plinth(c, cx - 8, cx + 8, by - 1, 3);
  poly(c, [cx - 4, by - 4, cx - 2.6, by - 30, cx, by - 34, cx + 2.6, by - 30, cx + 4, by - 4], STONE, D);
  poly(c, [cx - 4, by - 4, cx - 2.6, by - 30, cx, by - 34, cx - 0.6, by - 4], STONE_H);
  poly(c, [cx + 1.6, by - 4, cx + 1.6, by - 30, cx + 2.6, by - 30, cx + 4, by - 4], STONE_S);
  rect(c, cx - 3.6, by - 15, 7.2, 2.4, color, D, 0.7);
  for (const s of [-1, 1]) curve(c, cx + s * 11, by - 4, cx + s * 10, by - 22, cx, by - 27, WOOD_L, 1.8);
  // kryształ trzymający mgłę i jej błękitny pierścień
  glow(c, cx, by - 27, 6, '159,232,255', 0.35);
  poly(c, [cx, by - 32, cx + 2.6, by - 27, cx, by - 22.5, cx - 2.6, by - 27], CYAN_L, D, 0.8);
  poly(c, [cx, by - 32, cx - 2.6, by - 27, cx, by - 22.5], '#e6fbff');
  oval(c, cx, by - 11, 13, 3.6, 'rgba(0,0,0,0)', CYAN_L, Math.PI, Math.PI * 2, 1.4);
  oval(c, cx, by - 11, 13, 3.6, 'rgba(0,0,0,0)', CYAN_L, 0, Math.PI, 1.4);
  circle(c, cx - 12, by - 11, 1.2, '#ffffff');
}

function heart(c: Ctx, color: string): void {
  // Serce Ciszy: wielki ostrołuk z jasnego kamienia, w nim gwiezdne nasienie ciszy
  for (let r = 16; r > 3; r -= 4) circle(c, cx, by - 20, r, `rgba(${232 + r},${248 - r},${220 + r},${0.2 + (16 - r) / 40})`);
  poly(c, [cx - 18, by, cx - 17, by - 3, cx + 17, by - 3, cx + 18, by], STONE_S, D);
  poly(c, [cx - 14, by - 3, cx - 13, by - 6, cx + 13, by - 6, cx + 14, by - 3], STONE, D);
  line(c, cx - 12.5, by - 5.4, cx + 12.5, by - 5.4, STONE_H, 1.2);
  ribArch(c, cx, by - 6, 22, 28.4, STONE_T, 4);
  ribArch(c, cx, by - 6, 15, 22.4, WOOD_L, 1.6);
  // promienie gwiazdy
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    poly(c, [cx + Math.cos(a) * 9, by - 20 + Math.sin(a) * 9, cx + Math.cos(a + 0.6) * 2.2, by - 20 + Math.sin(a + 0.6) * 2.2, cx + Math.cos(a - 0.6) * 2.2, by - 20 + Math.sin(a - 0.6) * 2.2], '#fbfff0');
  }
  circle(c, cx, by - 20, 4.6, '#fffef4', D, 0.8);
  circle(c, cx - 1, by - 21, 1.8, '#ffffff');
  bannerPole(c, cx - 16, by - 3, 14, color, 3.4, 7);
  bannerPole(c, cx + 13, by - 3, 14, color, 3.4, 7);
}

function nets(c: Ctx, color: string): void {
  // słupy z wygiętymi szczytami i mgielne sieci w łukach
  const posts = [cx - 15, cx, cx + 15];
  for (const [i, x] of posts.entries()) {
    const h = i === 1 ? 26 : 22;
    line(c, x, by - 2, x, by - h, D, 2.8);
    line(c, x, by - 2, x, by - h, WOOD, 1.8);
    curve(c, x, by - h, x + 3.5, by - h - 2.5, x + 3.5, by - h + 1.5, WOOD, 1.6);
  }
  for (const [a, b] of [[posts[0], posts[1]], [posts[1], posts[2]]]) {
    c.beginPath();
    c.moveTo(a, by - 20);
    c.quadraticCurveTo((a + b) / 2, by - 12, b, by - 20);
    c.lineTo(b, by - 8);
    c.quadraticCurveTo((a + b) / 2, by - 3, a, by - 8);
    c.closePath();
    c.fillStyle = 'rgba(214,226,224,0.42)';
    c.fill();
    for (let k = 0; k < 3; k++) curve(c, a, by - 20 + k * 5, (a + b) / 2, by - 12 + k * 3.5, b, by - 20 + k * 5, CLOTH_L, 1.1);
    for (let k = 1; k < 4; k++) line(c, a + ((b - a) * k) / 4, by - 17 + (k === 2 ? 2.5 : 1), a + ((b - a) * k) / 4, by - 5.6, CLOTH, 1);
  }
  for (const [x, y] of [[-8, -11], [7, -13], [5, -7], [-5, -6]]) circle(c, cx + x, by + y, 1.5, CYAN_L, D, 0.5);
  for (const x of [-18, 18]) bush(c, cx + x, by - 1, 2.4, LEAF_D);
  longBanner(c, cx + 0.6, by - 24.5, color, 3.4, 8);
}

function workshop(c: Ctx, color: string): void {
  plinth(c, 5, 31, by, 3);
  wall(c, 7, 29, by - 3, by - 14, WOOD);
  leafRoof(c, 18, by - 14, 24, 11, SAGE, 2);
  // płócienny daszek nad wejściem w barwie właściciela
  poly(c, [cx - 13, by - 12, cx - 3, by - 12, cx - 2, by - 9, cx - 14, by - 9], color, D, 0.8);
  poly(c, [cx - 13, by - 12, cx - 9, by - 12, cx - 9.5, by - 9, cx - 14, by - 9], shade(color, 0.22));
  archHole(c, cx - 8, by - 3, 4.5, 5.6, '#34303a');
  // okno z fioletowym żarem
  archHole(c, cx + 1, by - 6, 4, 5.5, D);
  archHole(c, cx + 1, by - 6.4, 3, 4.4, VIOLET);
  // smukły alembik: kamienna podstawa, szklana bania, wygięta szyjka i fioletowy dym
  plinth(c, 31, 41, by, 3);
  glow(c, 36, by - 11, 6, '185,156,255', 0.4);
  circle(c, 36, by - 11, 5, '#8c78c8', D);
  circle(c, 35, by - 12, 3.4, VIOLET);
  circle(c, 34, by - 13.4, 1.3, '#efe6ff');
  line(c, 36, by - 15, 36, by - 25, D, 3);
  line(c, 36, by - 15, 36, by - 25, WOOD_L, 1.8);
  curve(c, 36, by - 25, 37, by - 29, 40, by - 28, WOOD_L, 1.8);
  circle(c, 40.5, by - 30.6, 2.6, 'rgba(185,156,255,0.8)');
  circle(c, 38.2, by - 33.6, 2, 'rgba(185,156,255,0.62)');
  circle(c, 41.2, by - 35.4, 1.4, 'rgba(185,156,255,0.5)');
  lantern(c, 18, by - 21, 1.4, 3.4);
}

function shrine(c: Ctx, color: string): void {
  // otwarta altana na kamiennym kręgu z ciepłym, spokojnym światłem
  oval(c, cx, by - 4, 15, 4.6, STONE_S, D);
  oval(c, cx, by - 5, 13.5, 3.6, STONE_T);
  for (const x of [-7, 7]) line(c, cx + x, by - 6, cx + x, by - 20, STONE_D, 2.2, 'butt');
  glow(c, cx, by - 13, 9, '255,236,190', 0.4);
  rect(c, cx - 2, by - 10, 4, 5, STONE, D, 0.8);
  circle(c, cx, by - 13, 3.4, '#fff3c4', D, 0.7);
  circle(c, cx - 0.8, by - 13.8, 1.3, '#ffffff');
  for (const x of [-11.5, 11.5]) {
    line(c, cx + x, by - 5, cx + x, by - 21, D, 3.4, 'butt');
    line(c, cx + x, by - 5, cx + x, by - 21, x < 0 ? STONE_H : STONE_S, 2.2, 'butt');
  }
  // drapowane płótno właściciela między kolumnami
  c.beginPath();
  c.moveTo(cx - 11.5, by - 20);
  c.quadraticCurveTo(cx, by - 14, cx + 11.5, by - 20);
  c.lineTo(cx + 11.5, by - 21.5);
  c.quadraticCurveTo(cx, by - 16.5, cx - 11.5, by - 21.5);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.strokeStyle = D;
  c.lineWidth = 0.8;
  c.stroke();
  leafRoof(c, cx, by - 21, 28, 14, SAGE, 2.4);
  for (const x of [-15, 15]) bush(c, cx + x, by - 2, 2.6, LEAF);
  circle(c, cx - 16, by - 5, 1, '#e8e2f2');
  circle(c, cx + 15, by - 4.6, 1, '#f1e7b8');
}

function lighthouse(c: Ctx, color: string): void {
  // snop światła w prawo, wygaszany ku końcowi
  const g = c.createLinearGradient(cx + 4, 0, cx + 22, 0);
  g.addColorStop(0, 'rgba(236,246,222,0.56)');
  g.addColorStop(1, 'rgba(236,246,222,0.05)');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(cx + 4, by - 28);
  c.lineTo(cx + 21, by - 34);
  c.lineTo(cx + 21, by - 20);
  c.closePath();
  c.fill();
  plinth(c, cx - 8, cx + 8, by, 3);
  // smukły trzon opleciony spiralnym żebrem
  poly(c, [cx - 4.6, by - 3, cx - 3, by - 22, cx + 3, by - 22, cx + 4.6, by - 3], STONE_T, D);
  poly(c, [cx + 1, by - 3, cx + 0.8, by - 22, cx + 3, by - 22, cx + 4.6, by - 3], STONE_S);
  for (const [y0, y1] of [[-4, -11], [-11.6, -18], [-18.6, -22]]) {
    line(c, cx - 4.2, by + y0, cx + 3.8, by + y1 + 2, D, 2.6);
    line(c, cx - 4.2, by + y0, cx + 3.8, by + y1 + 2, WOOD_M, 1.5);
  }
  archHole(c, cx - 0.6, by - 3, 3, 5, '#34303a');
  // długi sztandar właściciela na wysięgniku
  line(c, cx - 3.4, by - 18, cx - 9.4, by - 18, D, 2.2);
  line(c, cx - 3.4, by - 18, cx - 9.4, by - 18, WOOD_M, 1.3);
  longBanner(c, cx - 10, by - 18, color, 3.6, 10);
  // pąk latarni: łukowe żebra wokół jasnego światła
  glow(c, cx, by - 28, 7.6, '240,250,226', 0.42);
  oval(c, cx, by - 28.4, 6, 6.6, LIGHT_W, D);
  oval(c, cx - 1, by - 29, 2.8, 3.8, '#ffffff');
  for (const k of [-1, 0, 1]) {
    c.strokeStyle = k === 0 ? WOOD_L : WOOD_M;
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(cx, by - 22);
    c.quadraticCurveTo(cx + k * 8.4, by - 28.4, cx, by - 35);
    c.stroke();
  }
  rect(c, cx - 4.6, by - 23.4, 9.2, 2.2, WOOD_M, D, 0.7);
  poly(c, [cx - 1.2, by - 34.6, cx, by - 36.6, cx + 1.2, by - 34.6], SILVER, D, 0.5);
}

function mill(c: Ctx, color: string): void {
  // młyn wodny nad stawem: koło łopatkowe z bladego drewna
  pond(c, cx + 11, by - 4, 9, 3.4);
  plinth(c, 5, 30, by, 3);
  wall(c, 7, 28, by - 3, by - 15, WOOD);
  leafRoof(c, 17.5, by - 15, 23, 12, SAGE, 2);
  archHole(c, 13, by - 3, 4.4, 6.5, '#34303a');
  window_(c, 22, by - 8, 2.8, 4);
  // worki mąki pod ścianą
  for (const [x, y] of [[7, 0], [10, 0], [8.5, -3]]) oval(c, x, by - 2.4 + y, 2.2, 2.4, CLOTH_L, D, 0, Math.PI * 2, 0.7);
  const hx = 33;
  const hy = by - 12;
  circle(c, hx, hy, 9, 'rgba(0,0,0,0)', D, 3.2);
  circle(c, hx, hy, 9, 'rgba(0,0,0,0)', WOOD_M, 2);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + 0.2;
    line(c, hx + Math.cos(a) * 2, hy + Math.sin(a) * 2, hx + Math.cos(a) * 9, hy + Math.sin(a) * 9, WOOD, 1.3);
    poly(c, [hx + Math.cos(a - 0.12) * 8.4, hy + Math.sin(a - 0.12) * 8.4, hx + Math.cos(a) * 11, hy + Math.sin(a) * 11, hx + Math.cos(a + 0.12) * 8.4, hy + Math.sin(a + 0.12) * 8.4], WOOD_L, D, 0.6);
  }
  circle(c, hx, hy, 2.2, WOOD_D, D);
  oval(c, hx + 2, by - 3.6, 6, 1.4, WATER_L);
  bannerPole(c, 6, by - 13, 14, color, 3.4, 8);
}

function bellhouse(c: Ctx, color: string): void {
  plinth(c, cx - 11, cx + 11, by, 3);
  // ostrołuk z jasnego kamienia i dzwon ze srebra
  for (const s of [-1, 1]) {
    poly(c, [cx + s * 9, by - 3, cx + s * 9, by - 18, cx + s * 5.5, by - 18, cx + s * 5.5, by - 3], s < 0 ? STONE_T : STONE_S, D);
  }
  ribArch(c, cx, by - 16, 14.5, 14, STONE_T, 3.4);
  ribArch(c, cx, by - 16, 10, 10.4, WOOD_L, 1.4);
  line(c, cx, by - 27, cx, by - 22, D, 1.2);
  poly(c, [cx - 5, by - 10, cx - 4, by - 18, cx - 1.6, by - 22, cx + 1.6, by - 22, cx + 4, by - 18, cx + 5, by - 10], SILVER, D);
  poly(c, [cx - 5, by - 10, cx - 4, by - 18, cx - 1.6, by - 22, cx - 1, by - 10], '#eef2f2');
  oval(c, cx, by - 10, 5, 1.4, '#7f8b90', D, 0, Math.PI * 2, 0.6);
  // pas właściciela na kolumnach i długi sztandar pod łukiem
  rect(c, cx - 9, by - 13, 3.5, 3, color, D, 0.6);
  rect(c, cx + 5.5, by - 13, 3.5, 3, color, D, 0.6);
  leafRoof(c, cx, by - 29.4, 10, 5.6, SLATE, 1.6);
  // kręgi dźwięku, który odpycha mgłę
  c.strokeStyle = 'rgba(170,232,245,0.85)';
  c.lineWidth = 1.5;
  for (const r of [13, 17]) {
    c.beginPath();
    c.arc(cx, by - 16, r, -0.5, 0.5);
    c.stroke();
    c.beginPath();
    c.arc(cx, by - 16, r, Math.PI - 0.5, Math.PI + 0.5);
    c.stroke();
  }
}

function sawmill(c: Ctx, color: string): void {
  // pomost z desek
  poly(c, [4, by, 6, by - 3, 42, by - 3, 44, by], WOOD_M, D);
  line(c, 6.5, by - 2.6, 41.5, by - 2.6, WOOD_L, 1);
  // przybudówka na deski pod niskim dachem
  wall(c, 5, 17, by - 3, by - 11, WOOD);
  for (let k = 0; k < 3; k++) rect(c, 6, by - 5 - k * 2, 10, 1.6, k % 2 ? WOOD_L : BIRCH, D, 0.5);
  leafRoof(c, 11, by - 11, 15, 7, SLATE, 1.6);
  // długi bal na kozłach i piła ramowa
  for (const x of [17, 31]) {
    line(c, x - 2, by - 3, x, by - 8, WOOD_D, 1.4);
    line(c, x + 2, by - 3, x, by - 8, WOOD_D, 1.4);
  }
  rect(c, 14, by - 11.4, 22, 4, BIRCH, D, 0.8);
  line(c, 18, by - 9.6, 21, by - 9.6, '#5a564e', 1.1);
  line(c, 27, by - 10, 29, by - 10, '#5a564e', 1.1);
  circle(c, 36, by - 9.4, 2.1, WOOD_L, D, 0.8);
  circle(c, 36, by - 9.4, 0.8, WOOD_M);
  rect(c, 22, by - 19, 6, 12, 'rgba(0,0,0,0)', WOOD_D, 1.6);
  line(c, 25, by - 18, 25, by - 6, SILVER, 1.3);
  // wysoki żuraw z wygiętym ramieniem podnosi kolejny bal
  line(c, 40, by - 3, 40, by - 31, D, 3);
  line(c, 40, by - 3, 40, by - 31, WOOD, 1.8);
  curve(c, 40, by - 30, 35, by - 35, 28, by - 30, D, 3);
  curve(c, 40, by - 30, 35, by - 35, 28, by - 30, WOOD_L, 1.8);
  line(c, 28.6, by - 30, 28.6, by - 24, D, 0.9);
  rect(c, 24, by - 24.6, 10, 3, BIRCH, D, 0.8);
  circle(c, 24, by - 23.1, 1.5, WOOD_L, D, 0.6);
  longBanner(c, 40.4, by - 28.4, color, 3.4, 9);
  longBanner(c, 6, by - 10.6, color, 3, 6);
}

function armory(c: Ctx, color: string): void {
  plinth(c, 7, 41, by, 3);
  wall(c, 10, 38, by - 3, by - 16, STONE_T);
  for (const x of [10.6, 37.4]) line(c, x, by - 3.5, x, by - 15.5, WOOD_M, 1.6, 'butt');
  leafRoof(c, 24, by - 16, 30, 14, SLATE, 2.4);
  archHole(c, 24, by - 3, 6, 9, '#34303a');
  ribArch(c, 24, by - 3, 9, 11, WOOD_L, 1.5);
  // tarcze-liście właściciela na ścianie i skrzyżowane włócznie
  for (const x of [15, 33]) {
    poly(c, [x - 3.2, by - 9, x, by - 14.5, x + 3.2, by - 9, x, by - 4], color, D, 0.9);
    poly(c, [x - 3.2, by - 9, x, by - 14.5, x, by - 4], shade(color, 0.2));
    line(c, x, by - 13.5, x, by - 5, SILVER, 1);
  }
  for (const s of [-1, 1]) {
    line(c, cx - s * 6, by - 16, cx + s * 5, by - 27, WOOD_D, 1.4);
    poly(c, [cx + s * 5 - 1, by - 26.5, cx + s * 6.6, by - 29.6, cx + s * 5 + 1.2, by - 27.6], SILVER, D, 0.5);
  }
  bannerPole(c, cx, by - 30, 6, color, 4, 7);
}

export function building(c: Ctx, type: string, color: string): boolean {
  if (elfFacility(c, type, color)) return true;
  switch (type) {
    case 'hearth': hall(c, color); return true;
    case 'farm': farm(c, color); return true;
    case 'lumber': lumber(c, color); return true;
    case 'condenser': condenser(c, color); return true;
    case 'barracks': barracks(c, color); return true;
    case 'anchor': anchor(c, color); return true;
    case 'heart': heart(c, color); return true;
    case 'nets': nets(c, color); return true;
    case 'workshop': workshop(c, color); return true;
    case 'shrine': shrine(c, color); return true;
    case 'lighthouse': lighthouse(c, color); return true;
    case 'mill': mill(c, color); return true;
    case 'bellhouse': bellhouse(c, color); return true;
    case 'sawmill': sawmill(c, color); return true;
    case 'armory': armory(c, color); return true;
  }
  return false;
}
