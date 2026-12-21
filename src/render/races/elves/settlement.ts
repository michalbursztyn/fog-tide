// Elfy: chaty (6 wariantów), ognisko Grodu i Warowni, wieża, detale murów i rekwizyty osady.
import { circle, curve, line, oval, poly, rect, shade, type Ctx, type WallMaterial } from '../types';
import {
  archHole, BIRCH, bannerPole, bush, CLOTH, CLOTH_L, D, glow, lantern, LEAF, LEAF_D, leafRoof, LIGHT_W, longBanner, plinth, pond, ribArch,
  SAGE, SILVER, SLATE, STONE, STONE_H, STONE_S, STONE_T, tree, wall, window_, WOOD, WOOD_D, WOOD_L, WOOD_M,
} from './kit';

const STONE_D_ = '#8d928a';

export const WALL: WallMaterial = {
  dark: '#3a3c40',
  base: '#9da397',
  face: '#c8cbbf',
  top: '#e3e1d3',
  high: '#f4f2e8',
  height: 6,
  width: 5,
  threshold: '#d2cdb6',
  beam: '#b89a72',
};

// ------------------------------------------------------------ chaty

/** dom z ostrołukowymi drzwiami: podstawa (x,base), szerokość w, wysokość ścian h, dach rh */
function cottage(c: Ctx, x: number, base: number, w: number, h: number, rh: number, roof: string, door = true): void {
  plinth(c, x - w / 2 - 1.5, x + w / 2 + 1.5, base, 2.4);
  wall(c, x - w / 2, x + w / 2, base - 2.4, base - 2.4 - h, WOOD);
  leafRoof(c, x, base - 2.4 - h, w + 3, rh, roof, 1.8);
  if (door) archHole(c, x - w * 0.18, base - 2.4, 3.6, Math.min(6, h - 1), '#34303a');
}

export function huts(c: Ctx, v: number, color: string): void {
  const by = 38;
  switch (v) {
    case 0: {
      // luźna: chata pod szałwiowym dachem, krzew i słupek z latarenką
      cottage(c, 22, by, 18, 9, 11, SAGE);
      window_(c, 26.5, by - 6, 2.6, 3.6);
      longBanner(c, 27.4, by - 11, color, 3, 6.5);
      bush(c, 10, by - 1, 3);
      line(c, 37, by - 1, 37, by - 12, WOOD_D, 1.6);
      curve(c, 37, by - 12, 37, by - 15, 40, by - 14, WOOD_D, 1.4);
      lantern(c, 40, by - 12, 1.4, 3.4);
      break;
    }
    case 1: {
      // luźna: okrągła chata pod stożkiem łupków nad stawem
      pond(c, 35, by - 4, 6.5, 2.8);
      plinth(c, 9, 27, by, 2.4);
      poly(c, [10.5, by - 2.4, 10.5, by - 11, 25.5, by - 11, 25.5, by - 2.4], WOOD, D);
      for (const x of [13.5, 18, 22.5]) line(c, x, by - 3, x, by - 10.5, x < 18 ? WOOD_L : WOOD_M, 1.4, 'butt');
      leafRoof(c, 18, by - 11, 17, 15, SLATE, 2);
      archHole(c, 18, by - 2.4, 3.6, 6, '#34303a');
      // płócienny daszek w barwie właściciela nad drzwiami
      poly(c, [14, by - 9.5, 22, by - 9.5, 23.4, by - 7, 12.6, by - 7], color, D, 0.8);
      poly(c, [14, by - 9.5, 17, by - 9.5, 16.6, by - 7, 12.6, by - 7], shade(color, 0.22));
      bush(c, 29, by - 9, 2.2, LEAF_D);
      break;
    }
    case 2: {
      // luźna: niska chata przy wysokim, jasnym drzewie
      tree(c, 12, by - 2, 24, 7, LEAF);
      cottage(c, 29, by, 15, 8, 9, SAGE);
      window_(c, 33, by - 6, 2.4, 3.4);
      bannerPole(c, 39, by - 2, 16, color, 3.2, 7);
      bush(c, 20, by, 2.2, LEAF_D);
      break;
    }
    case 3: {
      // zwarta: wysoki dom piętrowy z balkonem na żebrach
      plinth(c, 9, 39, by, 3);
      wall(c, 11, 37, by - 3, by - 21, WOOD);
      line(c, 11, by - 12, 37, by - 12, WOOD_D, 1.4);
      leafRoof(c, 24, by - 21, 30, 14, SLATE, 2.4);
      archHole(c, 18, by - 3, 4, 7, '#34303a');
      for (const x of [25, 31.5]) window_(c, x, by - 5, 2.6, 3.8);
      for (const x of [16, 24, 31.5]) window_(c, x, by - 14, 2.6, 4);
      rect(c, 21, by - 13.2, 13, 1.8, WOOD_M, D, 0.6);
      longBanner(c, 12, by - 20.5, color, 3.4, 9);
      lantern(c, 24, by - 26, 1.3, 3);
      break;
    }
    case 4: {
      // zwarta: dwa smukłe domy połączone łukowym mostkiem
      plinth(c, 5, 43, by, 2.6);
      wall(c, 7, 19, by - 2.6, by - 19, WOOD);
      leafRoof(c, 13, by - 19, 15, 13, SAGE, 1.8);
      wall(c, 29, 41, by - 2.6, by - 15, WOOD);
      leafRoof(c, 35, by - 15, 15, 11, SLATE, 1.8);
      archHole(c, 13, by - 2.6, 3.6, 6, '#34303a');
      archHole(c, 35, by - 2.6, 3.6, 6, '#34303a');
      window_(c, 13, by - 11, 2.4, 3.4);
      window_(c, 35, by - 9, 2.4, 3.4);
      // mostek
      c.beginPath();
      c.moveTo(19, by - 13);
      c.quadraticCurveTo(24, by - 17, 29, by - 13);
      c.lineTo(29, by - 11);
      c.quadraticCurveTo(24, by - 14.6, 19, by - 11);
      c.closePath();
      c.fillStyle = WOOD_M;
      c.fill();
      c.strokeStyle = D;
      c.lineWidth = 0.9;
      c.stroke();
      curve(c, 19, by - 15.5, 24, by - 19.4, 29, by - 15.5, WOOD_L, 1.2);
      longBanner(c, 22.2, by - 13.4, color, 3.6, 8);
      lantern(c, 26.8, by - 8.4, 1.2, 2.8);
      break;
    }
    default: {
      // zwarta: wysoki dom z okrągłą wieżyczką schodów i płóciennym zadaszeniem
      plinth(c, 7, 41, by, 3);
      wall(c, 9, 29, by - 3, by - 17, WOOD);
      leafRoof(c, 19, by - 17, 23, 12, SAGE, 2);
      archHole(c, 15, by - 3, 4, 7, '#34303a');
      window_(c, 23, by - 6, 2.6, 4);
      window_(c, 14, by - 12, 2.4, 3.4);
      window_(c, 23, by - 12, 2.4, 3.4);
      poly(c, [29, by - 3, 29, by - 25, 38, by - 25, 38, by - 3], STONE_T, D);
      poly(c, [34.5, by - 3, 34.5, by - 25, 38, by - 25, 38, by - 3], STONE_S);
      window_(c, 33, by - 16, 2.2, 3.4, LIGHT_W);
      leafRoof(c, 33.5, by - 25, 10, 13, SLATE, 1.4);
      poly(c, [8, by - 9.5, 20, by - 9.5, 21.5, by - 6.6, 6.5, by - 6.6], color, D, 0.8);
      poly(c, [8, by - 9.5, 12, by - 9.5, 11.4, by - 6.6, 6.5, by - 6.6], shade(color, 0.22));
      for (let k = 0; k < 3; k++) line(c, 9 + k * 5, by - 6.8, 9 + k * 5, by - 3.4, WOOD_D, 1, 'butt');
      break;
    }
  }
}

// ------------------------------------------------------------ ognisko Grodu i Warowni (64×60, podstawa 32,50)

/** smukła baszta z ostrołukowym hełmem */
function turret(c: Ctx, x: number, base: number, h: number, color: string, flag: boolean): void {
  poly(c, [x - 3.6, base, x - 3.2, base - h, x + 3.2, base - h, x + 3.6, base], STONE_T, D);
  poly(c, [x + 0.9, base, x + 0.9, base - h, x + 3.2, base - h, x + 3.6, base], STONE_S);
  line(c, x - 2.6, base - 1, x - 2.4, base - h + 1, STONE_H, 1.1);
  archHole(c, x, base - h + 7, 2.2, 4, '#34303a');
  rect(c, x - 4.6, base - h - 1, 9.2, 2, WOOD_M, D, 0.7);
  leafRoof(c, x, base - h - 1, 8, 9, SLATE, 1.2);
  if (flag) bannerPole(c, x, base - h - 9.5, 4, color, 3.2, 7);
}

/** pierścień murów: łuk tylny (z, wysokość) od kąta a0 do a1 */
function ringWall(c: Ctx, cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, h: number): void {
  const arc = (dz: number, col: string, w: number) => {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.lineCap = 'butt';
    c.beginPath();
    c.ellipse(cx, cy - dz, rx, ry, 0, a0, a1);
    c.stroke();
  };
  for (let z = 0; z <= h; z++) arc(z, WALL.dark, 6.4);
  for (let z = 1; z < h; z++) arc(z, z < 3 ? WALL.base : WALL.face, 4.6);
  arc(h, WALL.top, 4.6);
  arc(h + 1, WALL.high, 1.2);
}

export function hearth(c: Ctx, level: number, color: string): void {
  const cx = 32;
  const by = 50;
  const fort = level >= 3;
  if (fort) {
    // tylny łuk murów z basztami
    ringWall(c, cx, by - 9, 28, 8, Math.PI, Math.PI * 2, 6);
    turret(c, 13, by - 13, 16, color, false);
    turret(c, 51, by - 13, 16, color, false);
  }
  // drzewo za salą
  tree(c, 50, by - 9, 24, 6, LEAF);
  // skrzydła mieszkalne
  cottage(c, 14, by - 1, 12, 9, 9, SLATE);
  window_(c, 16.5, by - 7, 2.4, 3.4);
  cottage(c, 48, by - 1, 12, 8, 8, SLATE);
  window_(c, 50.5, by - 7, 2.4, 3.4);
  // smukła wieżyczka światła za salą
  const tw = fort ? 25 : 21;
  poly(c, [39, by - 4, 39.4, by - 4 - tw, 45.6, by - 4 - tw, 46, by - 4], STONE_T, D);
  poly(c, [43.4, by - 4, 43.4, by - 4 - tw, 45.6, by - 4 - tw, 46, by - 4], STONE_S);
  glow(c, 42.5, by - tw + 1, 5.5);
  window_(c, 42.5, by - tw + 3, 2.6, 4.4, LIGHT_W);
  leafRoof(c, 42.5, by - 4 - tw, 8, fort ? 13 : 11, SAGE, 1.4);
  bannerPole(c, 42.5, by - 4 - tw - (fort ? 12.5 : 10.5), 3, color, 3, 6);
  // wielka sala
  plinth(c, 18, 46, by - 1, 3);
  wall(c, 20, 40, by - 4, by - 21, WOOD);
  leafRoof(c, 30, by - 21, 26, fort ? 21 : 18, SAGE, 2.6);
  ribArch(c, 30, by - 4, 15, 16, WOOD_L, 1.7);
  archHole(c, 30, by - 4, 6, 9.5, '#34303a');
  archHole(c, 30, by - 4.5, 3.6, 6.6, 'rgba(233,244,216,0.55)');
  window_(c, 23.5, by - 13, 2.6, 4);
  window_(c, 36.5, by - 13, 2.6, 4);
  longBanner(c, 20.6, by - 20.5, color, 3.6, 11);
  longBanner(c, 35.8, by - 20.5, color, 3.6, 11);
  lantern(c, 30, by - 27, 2, 5);
  if (!fort) {
    // ogródek ze stawem przed salą
    pond(c, 8, by + 2, 5, 2.2);
    bush(c, 56, by + 2, 2.6, LEAF_D);
    return;
  }
  // przedni łuk murów z bramą ostrołukową i basztami na skrajach
  ringWall(c, cx, by - 9, 28, 8, 0, Math.PI * 0.43, 6);
  ringWall(c, cx, by - 9, 28, 8, Math.PI * 0.57, Math.PI, 6);
  for (const s of [-1, 1]) {
    const x = cx + s * 6.5;
    poly(c, [x - 2.4, by, x - 2.2, by - 12, x + 2.2, by - 12, x + 2.4, by], s < 0 ? STONE_T : STONE_S, D);
  }
  ribArch(c, cx, by - 11, 13, 7, STONE_T, 2.6);
  turret(c, 5.5, by - 4, 20, color, true);
  turret(c, 58.5, by - 4, 20, color, true);
}

// ------------------------------------------------------------ wieża (układ lokalny, 0,0 = środek podstawy)

export function tower(c: Ctx, color: string): void {
  // szeroki owalny cokół z jasnego kamienia
  poly(c, [-15, 2, -15, -1, 15, -1, 15, 2, 8, 6, -8, 6], STONE_S, D);
  oval(c, 0, -1, 15, 4.6, STONE, D);
  oval(c, -2, -1.8, 10, 2.6, STONE_T);
  // smukły trzon z jasnego kamienia, ciemniejszy po prawej
  poly(c, [-6.5, -1, -4.6, -35, 4.6, -35, 6.5, -1], STONE, D);
  poly(c, [1.4, -1, 1.2, -35, 4.6, -35, 6.5, -1], STONE_S);
  line(c, -5.4, -3, -4, -33, STONE_H, 1.4);
  for (const y of [-9, -17, -25]) {
    line(c, -5.6, y, 1.2, y, STONE_S, 1);
    line(c, 1.4, y, 5.4, y, STONE_D_, 1);
  }
  // łukowe żebra z drewna obejmują trzon jak korzenie i przypory
  for (const s2 of [-1, 1]) {
    for (const [w, col] of [[3.4, D], [2.2, s2 < 0 ? WOOD : WOOD_M]] as const) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(s2 * 13, 2);
      c.quadraticCurveTo(s2 * 5.6, -6, s2 * 5, -33);
      c.stroke();
      c.lineCap = 'butt';
    }
  }
  archHole(c, -1.2, -21, 2.4, 5, '#2e2a30');
  archHole(c, -1.2, -10, 2.4, 4.6, '#2e2a30');
  archHole(c, 0, -1, 4.2, 7, '#34303a');
  // galeria i ostrołukowa strażnica szersza od trzonu
  oval(c, 0, -35, 10.4, 3.2, WOOD_M, D);
  oval(c, -1.5, -35.8, 7, 1.5, WOOD_L);
  poly(c, [-7, -36, -7, -46, 7, -46, 7, -36], STONE_T, D);
  poly(c, [2.5, -36, 2.5, -46, 7, -46, 7, -36], STONE_S);
  glow(c, -2.6, -40, 4.6);
  archHole(c, -2.8, -36.6, 3.4, 7.6, '#33303a');
  archHole(c, 3.4, -36.6, 2.6, 7.2, '#2a2830');
  circle(c, -2.8, -39.6, 1.1, LIGHT_W);
  // smukły, wysoki hełm
  rect(c, -8.4, -47.8, 16.8, 2.2, WOOD_M, D, 0.7);
  leafRoof(c, 0, -47.8, 15, 10, SLATE, 2);
  poly(c, [-0.9, -57.2, 0, -59.8, 0.9, -57.2], SILVER, D, 0.5);
  // długi sztandar właściciela na wysięgniku
  line(c, -5, -32, -12.6, -32, D, 2.4);
  line(c, -5, -32, -12.6, -32, WOOD_M, 1.4);
  longBanner(c, -13.2, -32, color, 4.8, 18);
}

// ------------------------------------------------------------ mury

export function wallCrest(c: Ctx, x: number, y: number, dx: number, _dy: number, i: number, color: string): void {
  // żywopłot na jasnym kamieniu, co kilka kroków smukły słupek z latarenką
  line(c, x - dx * 4, y + 3.2, x + dx * 4, y + 3.2, LEAF_D, 2.6);
  const col = i % 2 ? LEAF : shade(LEAF, -0.1);
  oval(c, x, y - 0.8, 5.2, 4, col, D);
  oval(c, x - 1.8, y - 2.4, 2.4, 1.6, shade(col, 0.3));
  circle(c, x + 1.6, y + 0.4, 0.9, shade(col, -0.3));
  if (i % 3 === 0) {
    poly(c, [x - 1.6, y + 2, x - 1.4, y - 9, x + 1.4, y - 9, x + 1.6, y + 2], STONE_T, D, 0.8);
    poly(c, [x - 2.4, y - 9, x, y - 13.4, x + 2.4, y - 9], i % 2 ? SLATE : color, D, 0.8);
    circle(c, x, y - 6.6, 1, LIGHT_W);
  }
}

export function gatePost(c: Ctx, x: number, y: number, tx: number, height: number, side: number, color: string): void {
  const top = y - height;
  poly(c, [x - 4.5, y + 3, tx - 4.2, top, tx + 4.2, top, x + 4.5, y + 3], WALL.face, WALL.dark);
  poly(c, [x + 1.2, y + 3, tx + 1.2, top, tx + 4.2, top, x + 4.5, y + 3], WALL.base);
  line(c, x - 2.6, y + 1, tx - 2.6, top + 1, WALL.high, 1.3);
  // pas właściciela i drewniane żebro
  const k = 0.45;
  const bx = x + (tx - x) * k;
  const bz = y - height * k;
  poly(c, [bx - 4.4, bz + 1.2, bx + 4.4, bz + 1.2, bx + 4.4, bz - 1.6, bx - 4.4, bz - 1.6], color, WALL.dark, 0.7);
  // ostrołukowy hełm filara
  poly(c, [tx - 5.4, top + 0.5, tx + 5.4, top + 0.5, tx + 4.4, top - 1.6, tx - 4.4, top - 1.6], WOOD_M, WALL.dark, 0.8);
  poly(c, [tx - 4.4, top - 1.6, tx + side * 4, top - 11, tx + 4.4, top - 1.6], STONE_T, WALL.dark);
  poly(c, [tx + side * 4, top - 11, tx + 4.4, top - 1.6, tx + 0.6, top - 1.6], STONE_S);
  circle(c, tx - 0.6, top - 5, 1, LIGHT_W);
}

export function gateCrest(c: Ctx, x: number, y: number, color: string): void {
  // ostrołuk z bladego drewna nad przejściem, liść właściciela i gwiazdka światła
  ribArch(c, x, y + 4, 17, 11, WOOD_L, 2);
  poly(c, [x - 3, y - 2, x, y - 7.5, x + 3, y - 2, x, y + 2.6], color, D, 0.8);
  line(c, x, y - 6.4, x, y + 1.6, shade(color, -0.35), 0.9);
  glow(c, x, y - 9, 3.4);
  circle(c, x, y - 9, 1.3, LIGHT_W, D, 0.5);
}

// ------------------------------------------------------------ rekwizyty (28×28, podstawa 14,24)

export function prop(c: Ctx, kind: string, color: string): void {
  const x = 14;
  const y = 24;
  c.fillStyle = 'rgba(10,10,20,0.3)';
  c.beginPath();
  c.ellipse(x + 1, y - 1, 7, 2, 0, 0, Math.PI * 2);
  c.fill();
  switch (kind) {
    case 'barrels': {
      // smukłe amfory z jasnej glinki i kosz z owocami
      for (const [dx, h, base] of [[-4.6, 13, 0], [1.4, 10.6, 0.6]] as const) {
        const yb = y + base;
        poly(c, [x + dx - 1.4, yb, x + dx - 3.4, yb - h * 0.45, x + dx - 1.8, yb - h * 0.82, x + dx - 1.2, yb - h, x + dx + 1.2, yb - h, x + dx + 1.8, yb - h * 0.82, x + dx + 3.4, yb - h * 0.45, x + dx + 1.4, yb], STONE_T, D);
        poly(c, [x + dx + 0.6, yb, x + dx + 1.6, yb - h * 0.45, x + dx + 1.8, yb - h * 0.82, x + dx + 3.4, yb - h * 0.45, x + dx + 1.4, yb], STONE_S);
        line(c, x + dx - 3, yb - h * 0.52, x + dx + 3, yb - h * 0.52, LEAF_D, 1.3);
        rect(c, x + dx - 1.6, yb - h - 1, 3.2, 1.4, WOOD_M, D, 0.5);
      }
      oval(c, x + 7.4, y - 2.4, 3.8, 2.6, WOOD_M, D, 0, Math.PI * 2, 0.8);
      line(c, x + 4, y - 3, x + 10.8, y - 3, WOOD_D, 1);
      circle(c, x + 6.2, y - 4.6, 1.4, '#c9a24e', D, 0.4);
      circle(c, x + 8.6, y - 4.8, 1.4, '#9fbf6a', D, 0.4);
      return;
    }
    case 'well': {
      oval(c, x, y - 3.4, 7.4, 3.4, STONE_S, D);
      poly(c, [x - 7.4, y - 3.4, x - 7.4, y - 6.6, x + 7.4, y - 6.6, x + 7.4, y - 3.4], STONE, D);
      oval(c, x, y - 6.6, 7.4, 2.8, STONE_T, D);
      oval(c, x, y - 6.6, 5, 1.7, '#3f5a64');
      ribArch(c, x, y - 6, 13, 15, WOOD_L, 1.6);
      line(c, x, y - 19.5, x, y - 12, D, 0.9);
      poly(c, [x - 1.6, y - 12, x + 1.6, y - 12, x + 1.2, y - 9.4, x - 1.2, y - 9.4], WOOD_M, D, 0.6);
      circle(c, x, y - 19.6, 1.3, LIGHT_W, D, 0.5);
      return;
    }
    case 'stall': {
      rect(c, x - 8, y - 7, 16, 4.6, WOOD, D);
      rect(c, x + 2, y - 7, 6, 4.6, shade(WOOD, -0.16));
      for (const dx of [-8, 7.4]) line(c, x + dx + 0.3, y - 2.4, x + dx + 0.3, y - 15, WOOD_D, 1.4, 'butt');
      // wygięta markiza w pasy
      for (let k = 0; k < 4; k++) {
        const x0 = x - 10 + k * 5;
        poly(c, [x0, y - 14 + (k === 0 ? 1 : 0), x0 + 1.4, y - 18.5 + Math.abs(k - 1.5) * 0.8, x0 + 5, y - 18.5 + Math.abs(k - 1.5) * 0.8, x0 + 5, y - 14 + (k === 3 ? 1 : 0)], k % 2 ? CLOTH_L : color, D, 0.7);
      }
      circle(c, x - 4.5, y - 8, 1.5, '#d9cf8f', D, 0.5);
      circle(c, x - 0.5, y - 8, 1.5, '#a9c98a', D, 0.5);
      circle(c, x + 3.5, y - 8, 1.5, '#e8e2f2', D, 0.5);
      return;
    }
    case 'haystack': {
      // zgrabne snopy związane w stożek
      for (const dx of [-4.5, 4.5]) poly(c, [x + dx - 3, y - 1, x + dx, y - 11, x + dx + 3, y - 1], '#cbbd76', D, 0.8);
      poly(c, [x - 4.5, y - 1, x, y - 15, x + 4.5, y - 1], '#d9cf8f', D);
      poly(c, [x - 4.5, y - 1, x, y - 15, x - 0.6, y - 1], '#ebe2a8');
      line(c, x - 2.8, y - 7, x + 2.8, y - 7, WOOD_D, 1.3);
      return;
    }
    case 'banner': {
      // smukłe drzewce z łukową poprzeczką i długą jasną chorągwią (barwiona przez renderer)
      line(c, x - 2, y, x - 2, y - 22, WOOD_D, 1.8, 'butt');
      poly(c, [x - 3.2, y - 22, x - 2, y - 25.4, x - 0.8, y - 22], SILVER, D, 0.6);
      curve(c, x - 2, y - 20, x + 3, y - 22.4, x + 8, y - 19.6, WOOD_M, 1.4);
      poly(c, [x - 1.2, y - 20, x + 7.6, y - 19.4, x + 7.6, y - 7, x + 3.2, y - 9.6, x - 1.2, y - 7], '#f4f1e8', D, 0.9);
      poly(c, [x - 1.2, y - 20, x + 2, y - 19.8, x + 2, y - 8.6, x - 1.2, y - 7], '#ffffff');
      line(c, x - 0.6, y - 17, x + 7, y - 16.6, '#c9ccc4', 1);
      return;
    }
    case 'lamp': {
      line(c, x - 2, y, x - 2, y - 17, WOOD_D, 1.8, 'butt');
      curve(c, x - 2, y - 17, x - 1.4, y - 21, x + 3, y - 19.6, WOOD_M, 1.6);
      line(c, x + 3, y - 19.6, x + 3, y - 17, D, 0.9);
      lantern(c, x + 3, y - 14.6, 1.8, 5);
      oval(c, x - 2, y - 0.6, 2.4, 1, STONE_S, D, 0, Math.PI * 2, 0.6);
      return;
    }
    case 'scarecrow': {
      // strażnik pola: krzyżak w jasnej szacie, spiczasty kapelusz z liści i długa wstęga właściciela
      line(c, x, y, x, y - 19, WOOD_D, 2, 'butt');
      line(c, x - 7, y - 14, x + 7, y - 14.6, WOOD_D, 1.8);
      poly(c, [x - 5, y - 14.6, x + 5, y - 15, x + 3.6, y - 6, x - 3.6, y - 6], CLOTH_L, D, 0.8);
      poly(c, [x - 5, y - 14.6, x - 1.6, y - 14.8, x - 1.4, y - 6, x - 3.6, y - 6], '#f4f1e8');
      curve(c, x + 6.6, y - 14.4, x + 9, y - 11, x + 8.2, y - 6.4, color, 1.8);
      curve(c, x - 6.6, y - 14, x - 8.4, y - 11.6, x - 9.2, y - 8.8, CLOTH, 1.4);
      circle(c, x, y - 18, 2.6, '#d9cf8f', D, 0.8);
      poly(c, [x - 5, y - 19, x, y - 25, x + 5, y - 19, x, y - 20], LEAF, D, 0.8);
      return;
    }
    case 'logs': {
      // brzozowe bale
      for (let k = 0; k < 3; k++) {
        const yy = y - 3 - k * 3.2;
        const x0 = x - 8 + k * 1.4;
        const w = 15 - k * 2.6;
        rect(c, x0, yy - 1.6, w, 3.2, BIRCH, D, 0.8);
        line(c, x0 + 3 + k, yy - 0.3, x0 + 5.6 + k, yy - 0.3, '#5a564e', 1.1);
        line(c, x0 + w - 4, yy + 0.4, x0 + w - 2.4, yy + 0.4, '#5a564e', 1);
        circle(c, x0, yy, 1.8, WOOD_L, D, 0.7);
        circle(c, x0, yy, 0.6, WOOD_M);
      }
      return;
    }
    case 'laundry': {
      for (const dx of [-9, 8]) {
        line(c, x + dx, y, x + dx, y - 14, WOOD_D, 1.5, 'butt');
        curve(c, x + dx, y - 14, x + dx + (dx < 0 ? 1 : -1) * 0.4, y - 16.4, x + dx + (dx < 0 ? 2.4 : -2.4), y - 15.6, WOOD_M, 1.2);
      }
      curve(c, x - 9, y - 13, x, y - 10, x + 8, y - 13, CLOTH_L, 0.9);
      for (const [dx, col, h] of [[-6, CLOTH_L, 5], [-2, color, 6], [2.4, CLOTH, 4.6]] as const) {
        poly(c, [x + dx, y - 12, x + dx + 3, y - 11.8, x + dx + 3, y - 11.8 + h, x + dx, y - 12 + h], col, D, 0.6);
      }
      return;
    }
  }
}

