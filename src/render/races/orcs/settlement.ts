// Orkowie: chaty, ognisko Grodu i Warowni, wieża strażnicza i detale murów (palisada na kamieniu).
// Prostokąty na parzystych jednostkach, linie o grubości 2 na nieparzystych (siatka pikseli po ×0,5).
import { circle, line, oval, poly, rect, shade, type Ctx, type WallMaterial } from '../types';
import { clamp, coneRoof, door, flagPole, gableRoof, glowWindow, hall, hipRoof, K, logEnd, logWall, post, roundShield, smoke, stake, stoneBase, tripodFire, warBanner } from './kit';

const D = K.dark;

// ------------------------------------------------------------------ chaty

/** chata z bali: środek x, podstawa base, szerokość w, wysokość ścian h, wysokość dachu roofH */
function hut(c: Ctx, x: number, base: number, w: number, h: number, roofH: number, color: string | null, opt: { horns?: boolean; window?: number; smoke?: boolean; doorX?: number; thatch?: boolean } = {}): void {
  stoneBase(c, x - w / 2 - 2, base - 4, x + w / 2 + 2, base);
  logWall(c, x - w / 2, base - 4 - h, x + w / 2, base - 4);
  const eave = base - 4 - h;
  hipRoof(c, x - w / 2 - 3, x + w / 2 + 3, eave, eave - roofH, Math.min(6, Math.round(w * 0.3)), opt.thatch ? K.thatch : K.hide, { horns: opt.horns, kind: opt.thatch ? 'thatch' : 'hide' });
  const dx = opt.doorX ?? 0;
  door(c, x + dx, base, 4, Math.min(8, h + 2), color ?? undefined);
  if (opt.window !== undefined) glowWindow(c, x + opt.window, eave + 2);
  if (opt.smoke) smoke(c, x + 3, eave - roofH - 1, 2);
}

/** stelaż z rozpiętą skórą do suszenia */
function hideRack(c: Ctx, x0: number, x1: number, base: number, top: number, color: string): void {
  post(c, x0, base, top, 2, K.log);
  post(c, x1, base, top, 2, K.log);
  line(c, x0 - 1, top + 1, x1 + 1, top + 1, K.logM, 2);
  const mx = (x0 + x1) / 2;
  poly(c, [x0 + 2, top + 3, mx, top + 2, x1 - 2, top + 3, x1 - 2.4, base - 8, x1 - 1.6, base - 5, mx, base - 6, x0 + 2, base - 5, x0 + 2.6, base - 9], '#c09a6c', D, 0.8);
  poly(c, [x0 + 2, top + 3, mx - 1, top + 2.2, mx - 1.6, base - 6, x0 + 2, base - 5, x0 + 2.6, base - 9], '#d4b083');
  poly(c, [x1 - 1, top + 2, x1 + 3, top + 2, x1 + 3, top + 7, x1 - 1, top + 6], color, D, 0.6);
}

/** okrągła chata: ściana z pionowych żerdzi pod stożkiem ze skór */
function roundHut(c: Ctx, x: number, base: number, r: number, color: string): void {
  c.beginPath();
  c.moveTo(x - r, base - 8);
  c.lineTo(x - r, base - 2);
  c.ellipse(x, base - 2, r, 2.4, 0, Math.PI, 0, true);
  c.lineTo(x + r, base - 8);
  c.closePath();
  c.fillStyle = K.logM;
  c.fill();
  c.strokeStyle = D;
  c.lineWidth = 1;
  c.stroke();
  for (let k = -r + 3; k < r - 1; k += 4) line(c, x + k, base - 7.6, x + k, base - 1.4, k < -r / 3 ? K.logL : K.log, 1.4);
  door(c, x + 2, base, 4, 6, color);
  coneRoof(c, x, base - 8, r + 2, base - 24, K.hideM);
  poly(c, [x + 1, base - 25, x + 7, base - 24, x + 5, base - 21, x + 1, base - 22], color, D, 0.6);
}

/** grządka rzepy z płotkiem */
function garden(c: Ctx, x0: number, x1: number, base: number): void {
  poly(c, [x0, base, x0 + 2, base - 6, x1, base - 6, x1, base], '#4f3c2a', D, 0.7);
  for (let x = x0 + 3; x < x1 - 1; x += 4) {
    for (const [y, o] of [[base - 1.6, 0], [base - 4, 1.6]] as const) {
      circle(c, x + o, y + 0.4, 1, '#cbb4b8');
      poly(c, [x - 1.4 + o, y, x + o, y - 2.8, x + 1.4 + o, y], K.turnip);
    }
  }
}

export function huts(c: Ctx, v: number, color: string): void {
  switch (((v % 6) + 6) % 6) {
    case 0: {
      // dwie małe chaty pod strzechą, przy przedniej drewno na opał
      hut(c, 34, 32, 12, 6, 6, null, { thatch: true, window: -4 });
      hut(c, 16, 38, 16, 8, 8, color, { thatch: true, horns: true, smoke: true, doorX: 2, window: -6 });
      for (const [x, y, l] of [[32, 36, true], [36, 36, false], [34, 32.6, true]] as const) logEnd(c, x, y, 1.8, l);
      break;
    }
    case 1: {
      // szersza chata pod skórami i stelaż ze skórą do suszenia
      hut(c, 18, 38, 20, 8, 9, color, { horns: true, doorX: 4, window: -7, smoke: true });
      hideRack(c, 35, 45, 38, 20, color);
      break;
    }
    case 2: {
      // okrągła chata pod stożkiem ze skór i spichlerzyk na kamieniach
      const sx = 36;
      for (const x of [-4, 2]) rect(c, sx + x, 26, 2, 4, K.stoneM, D, 0.7);
      rect(c, sx - 6, 24, 12, 2, K.logL, D, 0.6);
      logWall(c, sx - 4, 16, sx + 4, 24, K.log, 4, '');
      gableRoof(c, sx, 16, 14, 8, K.thatch, false, 'thatch');
      roundHut(c, 18, 38, 10, color);
      break;
    }
    case 3: {
      // dom piętrowy: kamienny parter, wysunięte piętro z bali, strzecha
      stoneBase(c, 14, 26, 34, 38);
      door(c, 21, 38, 6, 8, color);
      glowWindow(c, 28, 30);
      logWall(c, 12, 16, 36, 26);
      glowWindow(c, 16, 20);
      glowWindow(c, 30, 20);
      poly(c, [32, 26, 36, 26, 36, 34, 34, 32.4, 32, 34], color, D, 0.7);
      hipRoof(c, 8, 40, 16, 6, 8, K.thatch, { horns: true, kind: 'thatch' });
      smoke(c, 18, 4, 1);
      break;
    }
    case 4: {
      // długi dom z przybudówką i tarczą na ścianie
      post(c, 43, 38, 28, 2, K.log);
      for (const [x, y, l] of [[36, 36, true], [40, 36, false], [38, 32.6, true]] as const) logEnd(c, x, y, 1.8, l);
      poly(c, [34, 24, 46, 28, 46, 30, 34, 27], K.hide, D, 0.8);
      hall(c, 6, 34, 38, 24, 12, 8, { horns: true, stone: 4, over: 3 });
      door(c, 17, 38, 6, 8, color);
      glowWindow(c, 10, 28);
      roundShield(c, 28, 29, 3, color);
      smoke(c, 14, 9, 2);
      break;
    }
    default: {
      // wysoki dom szczytem do drogi, za nim mała chata, z przodu grządka rzepy
      hut(c, 37, 30, 10, 6, 6, null, { thatch: true });
      stoneBase(c, 8, 32, 28, 38);
      logWall(c, 10, 18, 26, 32);
      gableRoof(c, 18, 18, 24, 4, K.hide, true);
      door(c, 19, 38, 6, 10, color);
      glowWindow(c, 12, 22);
      garden(c, 28, 44, 38);
    }
  }
}

// ------------------------------------------------------------------ ognisko Grodu i Warowni

/** przysadzista wieża z bali (Warownia): środek x, podstawa base */
function logTower(c: Ctx, x: number, base: number, color: string, right: boolean): void {
  stoneBase(c, x - 6, base - 6, x + 6, base);
  logWall(c, x - 5, base - 26, x + 5, base - 6, right ? K.log : K.logM, 4, right ? '' : 'l');
  rect(c, x - 2, base - 18, 2, 4, '#20160f');
  rect(c, x - 7, base - 30, 14, 4, K.logL, D, 0.8);
  for (let k = -5; k <= 5; k += 4) stake(c, x + k, base - 29, 5, 3, k < 0 ? K.logM : K.log);
  hipRoof(c, x - 7, x + 7, base - 31, base - 38, 5, K.hide, {});
  flagPole(c, x + (right ? 1 : -1), base - 37, 7, color, right ? -1 : 1);
}

export function hearth(c: Ctx, level: number, color: string): void {
  if (level >= 3) {
    // Warownia: wielka hala za palisadą na kamiennej stopie i dwie przysadziste wieże z bali
    hall(c, 14, 50, 34, 20, 6, 10, { horns: true, stone: 4, over: 4 });
    glowWindow(c, 18, 24);
    glowWindow(c, 44, 24);
    smoke(c, 36, 3, 1);
    warBanner(c, 23, 36, 26, color, 8, 10);
    warBanner(c, 41, 36, 26, color, 8, 10);
    // palisada
    stoneBase(c, 10, 44, 54, 50);
    for (let x = 11; x <= 53; x += 4) {
      if (x > 23 && x < 41) continue;
      stake(c, x, 45, 12 + (((x - 11) / 4) % 2) * 2, 3.6, x < 32 ? '#8a6440' : '#76532f');
    }
    line(c, 11, 39, 23, 39, K.iron, 1.6);
    line(c, 41, 39, 53, 39, K.iron, 1.6);
    // brama z bali okutych żelazem
    rect(c, 26, 32, 12, 18, '#20160f', D, 0.8);
    for (const s of [-1, 1]) {
      rect(c, 32 + s * 3 - 2, 34, 4, 16, s < 0 ? K.logL : K.logM, D, 0.6);
      rect(c, 32 + s * 3 - 2, 37, 4, 2, K.iron);
      rect(c, 32 + s * 3 - 2, 44, 4, 2, K.iron);
    }
    stake(c, 25, 46, 20, 4, '#8a6440');
    stake(c, 39, 46, 20, 4, '#76532f');
    rect(c, 24, 30, 16, 3, K.logL, D, 0.7);
    roundShield(c, 32, 27, 3.6, color);
    logTower(c, 10, 50, color, false);
    logTower(c, 54, 50, color, true);
    tripodFire(c, 20, 50, 5, 0.9);
    tripodFire(c, 44, 50, 5, 0.9);
    return;
  }
  // Gród: wielka hala wodza, chata obok, wysoka chorągiew i kosz ognia na trójnogu
  warBanner(c, 19, 30, 26, color, 8, 10);
  hut(c, 11, 50, 12, 6, 6, null, { thatch: true, window: -4 });
  hall(c, 20, 46, 50, 30, 16, 9, { horns: true, stone: 6, over: 4 });
  door(c, 33, 50, 6, 12, color);
  glowWindow(c, 24, 34);
  glowWindow(c, 40, 34);
  roundShield(c, 41, 40, 2.8, color);
  smoke(c, 36, 13, 2);
  oval(c, 55, 49, 6, 2.2, K.stoneM, D);
  oval(c, 55, 48.6, 4, 1.2, '#3a2418');
  tripodFire(c, 55, 49, 9, 1.25);
}

// ------------------------------------------------------------------ wieża

export function tower(c: Ctx, color: string): void {
  // kamienny cokół: lewa ściana w świetle, prawa w cieniu
  poly(c, [-19, 2, -18, -7, 4, -11, 4, 7], K.stoneM, D);
  poly(c, [4, -11, 19, -7, 19, 2, 4, 7], K.stone, D);
  for (const [x0, y0, x1, y1] of [[-17, -2, 3, -5.2], [-17, 2.2, 3, 0.8], [5, -6, 18, -3], [5, -1, 18, 1]] as const) line(c, x0, y0, x1, y1, K.stoneD, 1);
  for (const [x, y] of [[-12, -4], [-4, -6.4], [-8, 0.6], [0, -2]] as const) rect(c, x, y, 3.4, 1.8, K.stoneL);
  // trzon z poziomych bali, dwie ściany
  const lb = (k: number) => -7.5 - k * 3.6;
  poly(c, [-13.5, -6, -13, -32, 4, -36, 4, -8.5], K.logM, D);
  poly(c, [4, -36, 14, -32.5, 14, -6.5, 4, -8.5], K.log, D);
  for (let k = 0; k < 7; k++) {
    const y = lb(k);
    line(c, -13, y + 1.2, 3.6, y - 1.8, shade(K.logM, -0.4), 1);
    line(c, -13, y - 0.6, 3.6, y - 3.4, shade(K.logM, 0.22), 1.2);
    line(c, 4.4, y - 1.6, 13.6, y + 0.4, shade(K.log, -0.45), 1);
  }
  for (let k = 0; k < 7; k++) circle(c, 4, lb(k) - 2.4, 1.9, k % 2 ? K.logEndD : K.logEndL, D, 0.7);
  // okute naroże i strzelnica
  for (const y of [-14, -26]) clamp(c, 2.4, y, 3.4, 2);
  rect(c, -6, -26, 2.6, 4.6, '#1d140e');
  rect(c, 8, -24, 2.2, 4, '#1d140e');
  // zastrzały pod pomostem
  line(c, -12, -22, -17, -31, K.logD, 1.8);
  line(c, 13, -21, 18, -30, K.logD, 1.8);
  // kryty pomost bojowy: przedpierście z desek
  poly(c, [-18, -30, -17.5, -38, 4, -42, 4, -33.5], K.logL, D);
  poly(c, [4, -42, 19, -38, 19, -30, 4, -33.5], K.logM, D);
  for (const x of [-13, -8.5, -4, 0.4]) line(c, x, -31.6 - (x + 18) * 0.12, x, -38.4 - (x + 18) * 0.15, shade(K.logL, -0.3), 1);
  for (const x of [8.5, 13]) line(c, x, -32.4 + (x - 4) * 0.2, x, -41 + (x - 4) * 0.25, shade(K.logM, -0.35), 1);
  // wojenna chorągiew na przedpierściu
  poly(c, [-11, -36.8, -3.5, -38.6, -3.5, -24, -7.2, -27, -11, -23.4], color, D, 0.9);
  poly(c, [-6.4, -37.6, -3.5, -38.6, -3.5, -24, -6.4, -26.2], shade(color, -0.25));
  rect(c, -10, -34.6, 5.6, 1.6, shade(color, 0.45));
  poly(c, [-9.4, -32, -8.4, -29.2, -7.4, -32], shade(color, -0.5));
  poly(c, [-6.4, -32.4, -5.4, -29.6, -4.4, -32.4], shade(color, -0.5));
  // wnętrze galerii z żarem i słupki dachu
  poly(c, [-17.5, -38, 4, -42, 19, -38, 19, -44.5, 4, -48.5, -17.5, -44.5], '#2a1d15', D);
  circle(c, -6, -42, 2.6, 'rgba(255,154,60,0.55)');
  circle(c, -6, -41.6, 1.3, K.emberL);
  for (const [x, y] of [[-17, -38], [4, -42], [18.6, -38]] as const) line(c, x, y, x, y - 7, K.logM, 2);
  // niski, szeroki dach ze skór
  poly(c, [-22, -43.5, 4, -49, 3, -55.5], K.hideM, D);
  poly(c, [4, -49, 23, -43.5, 3, -55.5], K.hide, D);
  poly(c, [-22, -43.5, 4, -49, 4, -47, -20, -42], K.hideD);
  line(c, -9, -49, -8, -45.6, shade(K.hideM, -0.3), 1);
  line(c, 12, -49.4, 13, -45.4, shade(K.hide, -0.3), 1);
  line(c, 3, -55.5, 2.2, -58.8, K.logL, 1.6);
  line(c, 3, -55.5, 4.6, -58.6, K.logM, 1.6);
  flagPole(c, 3, -54, 5.6, color);
}

// ------------------------------------------------------------------ mury

export const WALL: WallMaterial = {
  dark: '#2a1f18',
  base: '#7a756a',
  face: '#6b4a2c',
  top: '#5a4030',
  high: '#9a7350',
  height: 7,
  width: 6,
  threshold: '#8a7a62',
  beam: '#5a4030',
};

/** pale zaostrzone na koronie i szwy bali na licu */
export function wallCrest(c: Ctx, x: number, y: number, dx: number, dy: number, i: number, color: string): void {
  if (Math.abs(dx) > 0.3) {
    for (const z of [6.5, 10.5]) line(c, x - dx * 4.2, y + z - dy * 4.2, x + dx * 4.2, y + z + dy * 4.2, '#3e2c1e', 1.2);
    if (i % 2 === 0) clamp(c, x - 1.2, y + 7.4, 2.4, 2.4);
  }
  for (const s of [-1, 1]) {
    const sx = x + dx * s * 2;
    const sy = y + dy * s * 2;
    const h = 8 + ((i * 2 + (s > 0 ? 1 : 0)) % 3) * 1.4;
    stake(c, sx, sy + 3, h + 3, 3.4, s < 0 ? K.logM : K.log);
  }
  line(c, x - dx * 4 - 0.5, y - 1 - dy * 4, x + dx * 4 + 0.5, y - 1 + dy * 4, K.iron, 1.2);
  if (i % 5 === 2) poly(c, [x - 1, y - 6, x + 3, y - 5.6, x + 2.4, y - 2.6, x - 1, y - 3], color, D, 0.6);
}

/** filar bramy: dwa związane bale na kamiennej stopie, okute żelazem */
export function gatePost(c: Ctx, x: number, y: number, tx: number, height: number, side: number, color: string): void {
  poly(c, [x - 6.4, y + 3, x - 6.4, y - 3.4, x + 6.4, y - 3.4, x + 6.4, y + 3], K.stoneM, D);
  rect(c, x - 5.6, y - 2.6, 4.4, 2, K.stoneL);
  for (const o of [-2.7, 2.7]) {
    const fill = o < 0 ? K.logM : K.log;
    poly(c, [x + o - 2.7, y - 2, tx + o - 2.7, y - height + 3, tx + o, y - height - 1.6, tx + o + 2.7, y - height + 3, x + o + 2.7, y - 2], fill, D);
    poly(c, [x + o - 2.3, y - 2.4, tx + o - 2.3, y - height + 3, tx + o - 0.6, y - height + 0.4, x + o - 0.8, y - 2.4], shade(fill, 0.24));
    poly(c, [tx + o - 2.4, y - height + 2.6, tx + o, y - height - 1.6, tx + o + 2.4, y - height + 2.6], K.logEndL);
  }
  for (const z of [5, height - 5]) {
    const zx = x + z * side;
    poly(c, [zx - 5.8, y - z + 1.2, zx + 5.8, y - z + 1.2, zx + 5.8, y - z - 1.2, zx - 5.8, y - z - 1.2], K.iron, D, 0.8);
    circle(c, zx - 3, y - z, 0.8, K.ironL);
    circle(c, zx + 2.4, y - z, 0.8, K.ironL);
  }
  const ty = y - height;
  poly(c, [tx - 5.4, ty + 7, tx - 2.2, ty + 7, tx - 2.6, ty + 13.4, tx - 4, ty + 11.8, tx - 5.2, ty + 13.4], color, D, 0.6);
}

/** nad bramą: okrągła tarcza klanu na skrzyżowanych oszczepach */
export function gateCrest(c: Ctx, x: number, y: number, color: string): void {
  for (const s of [-1, 1]) {
    line(c, x - s * 7, y + 3, x + s * 6, y - 8, D, 2.2);
    line(c, x - s * 7, y + 3, x + s * 6, y - 8, K.logL, 1.2);
    poly(c, [x + s * 6 - 1.2, y - 7, x + s * 7.6, y - 9.6, x + s * 6 + 0.6, y - 6], K.ironL, D, 0.5);
  }
  roundShield(c, x, y - 2.4, 4.6, color);
}
