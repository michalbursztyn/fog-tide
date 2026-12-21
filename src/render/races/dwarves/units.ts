// Krasnoludy: jednostki (płótno 32×32, środek 16, ziemia 26), portret bohatera i bełt kuszy.
// Niskie, szerokie sylwetki z wielkimi brodami, kolczugi, hełmy, młoty i kusze, miedziane okucia.
// Barwa właściciela: tarcza, tabard, kurta, chusta, czaprak, proporzec i płaszcz bohatera.
import { circle, curve, footShadow, line, oval, pennant, poly, rect, shade, type Ctx, type Pose } from '../types';
import { CU, IRON, ST, SL } from './kit';

const D = '#1b1622';
const SKIN = '#e0b896';
const BEARD = '#8a5a34';
const BEARD_G = '#c9c2b6';
const BEARD_R = '#a0582c';
const MAIL = '#7f8790';
const STEEL = '#8d97a3';
const STEEL_L = '#c3cad2';
const LEATHER = '#6b4a2c';
const BOOT = '#3a2c22';
const HAFT = '#6a4a2c';
const cx = 16;
const by = 26;

type Helm = 'pot' | 'kettle' | 'cap' | 'lamp' | 'hood' | 'crest';

interface Fig {
  x: number;
  coat: string;
  beard: string;
  helm: Helm;
  /** kolor kaptura/chusty (helm 'hood') */
  hood?: string;
  lean?: number;
  w?: number;
  /** dodatkowa wysokość tułowia */
  tall?: number;
  legs?: string;
  /** długość brody poniżej podbródka */
  beardLen?: number;
  legLen?: number;
}

interface Placed {
  x: number;
  top: number;
  hy: number;
}

/** krępy krasnolud: krótkie grube nogi, szeroki tułów, broda na piersi i hełm */
function dwarf(c: Ctx, pose: Pose, o: Fig): Placed {
  const legCol = o.legs ?? '#4a3b30';
  const a = pose === 'step' ? 3.3 : 1.5;
  const lift = pose === 'step' ? 1 : 0;
  const ll = o.legLen ?? 4.6;
  line(c, o.x - 1.4, by - ll, o.x - a, by - lift - 1, legCol, 3, 'butt');
  line(c, o.x + 1.4, by - ll, o.x + a, by - 1, legCol, 3, 'butt');
  rect(c, o.x - a - 2, by - lift - 1.9, 3.6, 1.9, BOOT, D, 0.6);
  rect(c, o.x + a - 1.4, by - 1.9, 3.6, 1.9, BOOT, D, 0.6);
  const x = o.x + (o.lean ?? 0);
  const w = o.w ?? 11;
  const top = by - 12 - (o.tall ?? 0) - (ll - 4.6);
  const bot = by - ll + 1;
  poly(c, [x - w / 2, bot, x - w / 2 + 0.8, top, x + w / 2 - 0.8, top, x + w / 2, bot], o.coat, D);
  poly(c, [x - w / 2, bot, x - w / 2 + 0.8, top, x - w / 2 + 2.6, top, x - w / 2 + 2, bot], shade(o.coat, 0.22));
  rect(c, x - w / 2 + 0.3, bot - 2.8, w - 0.6, 1.8, '#3b2a1c');
  rect(c, x - 0.9, bot - 3, 1.8, 2.2, CU.l);
  const hy = top - 2.4;
  circle(c, x, hy, 3.2, SKIN, D);
  const bl = o.beardLen ?? 6;
  poly(c, [x - 3.4, hy - 0.2, x + 3.4, hy - 0.2, x + 3.1, hy + bl * 0.55, x + 0.6, hy + bl, x - 0.6, hy + bl, x - 3.1, hy + bl * 0.55], o.beard, D, 0.8);
  poly(c, [x - 3.4, hy - 0.2, x - 1.6, hy - 0.2, x - 1.4, hy + bl * 0.75, x - 3.1, hy + bl * 0.55], shade(o.beard, 0.2));
  circle(c, x + 1, hy + 0.2, 1, shade(SKIN, -0.12));
  helmet(c, x, hy, o.helm, o.hood);
  return { x, top, hy };
}

function helmet(c: Ctx, x: number, hy: number, kind: Helm, hood?: string): void {
  switch (kind) {
    case 'pot':
      oval(c, x, hy - 1.2, 3.9, 3.8, STEEL, D, Math.PI, Math.PI * 2);
      oval(c, x - 1.4, hy - 3, 1.4, 1.4, STEEL_L);
      rect(c, x - 4.1, hy - 1.9, 8.2, 1.6, CU.m, D, 0.6);
      line(c, x + 0.8, hy - 1, x + 0.8, hy + 1.6, STEEL, 1.2, 'butt');
      return;
    case 'crest':
      oval(c, x, hy - 1.2, 4, 3.9, STEEL, D, Math.PI, Math.PI * 2);
      oval(c, x - 1.4, hy - 3, 1.4, 1.4, STEEL_L);
      poly(c, [x - 3, hy - 4.2, x - 1, hy - 6.6, x + 2.2, hy - 6.2, x + 2, hy - 4.4], CU.m, D, 0.6);
      rect(c, x - 4.2, hy - 1.9, 8.4, 1.6, CU.l, D, 0.6);
      line(c, x + 0.8, hy - 1, x + 0.8, hy + 1.6, STEEL, 1.2, 'butt');
      return;
    case 'kettle':
      oval(c, x, hy - 1.6, 3.2, 3.4, STEEL, D, Math.PI, Math.PI * 2);
      oval(c, x, hy - 1.5, 5.8, 1.3, '#6d7681', D, 0, Math.PI * 2, 0.7);
      oval(c, x - 1.2, hy - 3.2, 1.2, 1.1, STEEL_L);
      return;
    case 'cap':
      oval(c, x, hy - 1, 3.6, 3.2, LEATHER, D, Math.PI, Math.PI * 2);
      line(c, x - 1, hy - 1.2, x + 4.6, hy - 1, shade(LEATHER, -0.25), 1.3);
      line(c, x - 2.6, hy - 3.2, x - 5.2, hy - 6, '#e6dcc4', 1.1);
      return;
    case 'lamp':
      oval(c, x, hy - 1.2, 3.9, 3.8, '#5d636c', D, Math.PI, Math.PI * 2);
      rect(c, x - 4.2, hy - 1.8, 8.4, 1.5, CU.d, D, 0.6);
      return;
    case 'hood':
      poly(c, [x - 4, hy + 2.6, x - 3.8, hy - 2.6, x - 1, hy - 4.8, x + 2.4, hy - 4.4, x + 4, hy - 1.6, x + 3.4, hy - 0.6, x - 2.2, hy - 1.6, x - 2.2, hy + 2.6], hood ?? '#6f5a40', D, 0.8);
      return;
  }
}

/** koło wozu z żelazną obręczą: w kroku szprychy obrócone */
function wheel(c: Ctx, x: number, y: number, r: number, pose: Pose): void {
  circle(c, x, y, r, '#5a4030', D);
  c.strokeStyle = IRON.l;
  c.lineWidth = 1;
  c.beginPath();
  c.arc(x, y, r - 0.5, 0, Math.PI * 2);
  c.stroke();
  const a = pose === 'step' ? Math.PI / 4 : 0;
  for (let k = 0; k < 2; k++) {
    const t = a + (k * Math.PI) / 2;
    line(c, x - Math.cos(t) * (r - 1), y - Math.sin(t) * (r - 1), x + Math.cos(t) * (r - 1), y + Math.sin(t) * (r - 1), '#8a6a46', 0.8);
  }
  circle(c, x, y, r * 0.32, CU.m);
}

/** młot: trzonek od (x0,y0) do obucha w (x1,y1), obuch poprzecznie */
function hammer(c: Ctx, x0: number, y0: number, x1: number, y1: number, len = 6.4, thick = 3.4): void {
  line(c, x0, y0, x1, y1, HAFT, 1.5);
  c.save();
  c.translate(x1, y1);
  c.rotate(Math.atan2(y1 - y0, x1 - x0));
  poly(c, [-thick / 2, -len / 2, thick / 2, -len / 2, thick / 2, len / 2, -thick / 2, len / 2], STEEL, D, 0.8);
  rect(c, -thick / 2, -len / 2, thick, len * 0.3, STEEL_L);
  rect(c, -thick / 2 - 0.2, -0.8, thick + 0.4, 1.6, CU.m);
  c.restore();
}

/** krótki topór: ostrze półksiężyca prostopadle do trzonka */
function axe(c: Ctx, x0: number, y0: number, x1: number, y1: number): void {
  line(c, x0, y0, x1, y1, HAFT, 1.3);
  c.save();
  c.translate(x1, y1);
  c.rotate(Math.atan2(y1 - y0, x1 - x0));
  poly(c, [-1.6, 0, -2.4, 3.8, 1.4, 4.4, 1, 0.4], STEEL_L, D, 0.6);
  c.restore();
}

/** kusza: łoże od (x0,y0) do (x1,y1), łuczysko prostopadle; drawn = cięciwa napięta z bełtem */
function crossbow(c: Ctx, x0: number, y0: number, x1: number, y1: number, drawn: boolean): void {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  const px = -uy;
  const py = ux;
  const span = 5.2;
  const tipA: [number, number] = [x1 + px * span - ux * 1.4, y1 + py * span - uy * 1.4];
  const tipB: [number, number] = [x1 - px * span - ux * 1.4, y1 - py * span - uy * 1.4];
  const nx = x0 + (x1 - x0) * 0.45;
  const ny = y0 + (y1 - y0) * 0.45;
  if (drawn) {
    line(c, tipA[0], tipA[1], nx, ny, '#e6dcc4', 0.8);
    line(c, tipB[0], tipB[1], nx, ny, '#e6dcc4', 0.8);
  }
  line(c, x0, y0, x1 + ux, y1 + uy, D, 3);
  line(c, x0, y0, x1 + ux, y1 + uy, '#7a5434', 2);
  if (drawn) line(c, nx, ny, x1 + ux * 2.4, y1 + uy * 2.4, '#d8d0b8', 1);
  // łuczysko ze stali
  c.strokeStyle = D;
  c.lineWidth = 2.8;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(tipA[0], tipA[1]);
  c.quadraticCurveTo(x1 + ux * 1.6, y1 + uy * 1.6, tipB[0], tipB[1]);
  c.stroke();
  c.strokeStyle = '#a3abb4';
  c.lineWidth = 1.5;
  c.stroke();
  c.lineCap = 'butt';
  if (!drawn) line(c, tipA[0], tipA[1], tipB[0], tipB[1], '#e6dcc4', 0.8);
  circle(c, x1, y1, 0.9, CU.l);
}

// ------------------------------------------------------------ jednostki

function warden(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 8);
  const strike = pose === 'strike';
  const lean = strike ? 1 : 0;
  const f = dwarf(c, pose, { x: cx, coat: MAIL, beard: BEARD, helm: 'pot', lean });
  // kolczuga: ciemniejsze rzędy kółek
  for (const y of [f.top + 4.5, f.top + 6.5]) line(c, f.x + 1, y, f.x + 5, y, '#68707a', 0.9, 'butt');
  if (strike) {
    line(c, f.x + 3.5, f.top + 2.5, f.x + 7.5, f.top - 1, MAIL, 2.4);
    hammer(c, f.x + 4.5, f.top + 3, f.x + 11, f.top - 4.5);
  } else {
    line(c, f.x + 4, f.top + 2.5, f.x + 6.2, f.top + 6.5, MAIL, 2.4);
    hammer(c, cx + 6.5, by - 2, cx + 6.5, by - 16.5);
  }
  // prostokątna stalowa tarcza w miedzianym okuciu; barwa rodu tylko w pionowym pasie
  const sx = cx - 11 + lean * 0.6;
  const sy = by - 14.5;
  rect(c, sx, sy, 9, 12.5, CU.m, D, 1);
  rect(c, sx + 1.1, sy + 1.1, 6.8, 10.3, '#6c7580');
  rect(c, sx + 1.1, sy + 1.1, 2.2, 10.3, '#9aa3ad');
  rect(c, sx + 3.4, sy + 1.1, 2.4, 10.3, color);
  rect(c, sx + 1.1, sy + 5.4, 6.8, 1.3, CU.d);
  circle(c, sx + 4.5, sy + 6, 1.7, CU.l, D, 0.6);
}

function slinger(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 7);
  const strike = pose === 'strike';
  // kołczan bełtów na plecach
  rect(c, cx - 7.5, by - 15, 3, 8, LEATHER, D, 0.7);
  for (const x of [-6.8, -5.4]) line(c, cx + x, by - 15, cx + x, by - 17, '#e6dcc4', 1);
  const f = dwarf(c, pose, { x: cx - 1, coat: '#6b5a44', beard: BEARD, helm: 'kettle', w: 10.5 });
  // tabard rodu
  poly(c, [f.x - 2.2, f.top + 0.5, f.x + 2.2, f.top + 0.5, f.x + 2.6, by - 3.2, f.x - 2.6, by - 3.2], color, D, 0.7);
  poly(c, [f.x - 2.2, f.top + 0.5, f.x - 0.8, f.top + 0.5, f.x - 1, by - 3.2, f.x - 2.6, by - 3.2], shade(color, 0.25));
  // ciężka kusza: w ataku przyłożona do ramienia i zwolniona
  if (strike) {
    crossbow(c, f.x - 1, f.top + 1.5, f.x + 12.5, f.top + 1.5, false);
    circle(c, f.x + 2.5, f.top + 2.5, 1.3, SKIN, D, 0.5);
    circle(c, f.x + 7, f.top + 2.6, 1.3, SKIN, D, 0.5);
    for (const dy of [-2.2, 0, 2.2]) line(c, f.x + 15, f.top + 1.5 + dy, f.x + 13.6 + Math.abs(dy) * 0.3, f.top + 1.5 + dy * 1.5, 'rgba(240,232,210,0.8)', 0.8);
  } else {
    crossbow(c, f.x - 3, by - 5, f.x + 9, f.top - 1, true);
    circle(c, f.x + 1, f.top + 5, 1.3, SKIN, D, 0.5);
    circle(c, f.x + 5, f.top + 1.6, 1.3, SKIN, D, 0.5);
  }
}

function scout(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 6.5);
  const strike = pose === 'strike';
  const step = pose === 'step';
  // chusta rozwiana do tyłu (barwa rodu, jaśniej)
  const f0x = cx + (step ? 1.2 : 0);
  poly(c, [f0x - 2, by - 15.5, f0x - 8.5, by - 13 + (step ? -1.5 : 0), f0x - 7.5, by - 10.5, f0x - 2.5, by - 12], shade(color, 0.3), D, 0.7);
  const f = dwarf(c, pose, { x: cx, coat: color, beard: BEARD_R, helm: 'cap', w: 9, lean: step ? 1.2 : 0, beardLen: 4.6, legLen: 5.4, legs: '#5a4634' });
  // ciemne poły lekkiej kurty
  line(c, f.x + 0.3, f.top + 4, f.x + 0.3, by - 4.4, shade(color, -0.4), 1, 'butt');
  if (strike) {
    line(c, f.x + 3, f.top + 2, f.x + 6, f.top - 1, color, 2.2);
    axe(c, f.x + 3.5, f.top + 3.5, f.x + 9, f.top - 3.5);
    rect(c, f.x - 4.2, by - 7.8, 3.6, 1.6, CU.m, D, 0.5);
  } else if (step) {
    // w biegu luneta za pasem, topór w dłoni
    rect(c, f.x - 4.4, by - 8, 4, 1.6, CU.m, D, 0.5);
    axe(c, f.x + 3.5, f.top + 4, f.x + 7.5, by - 5);
  } else {
    // wypatruje przez miedzianą lunetę
    line(c, f.x + 3, f.top + 2, f.x + 4.5, f.hy + 1, color, 2.2);
    poly(c, [f.x + 1.6, f.hy - 1.6, f.x + 9.5, f.hy - 2.8, f.x + 9.8, f.hy - 0.4, f.x + 1.8, f.hy + 0.6], CU.m, D, 0.7);
    line(c, f.x + 2.4, f.hy - 1.1, f.x + 9, f.hy - 2.1, CU.l, 0.9);
    rect(c, f.x + 9, f.hy - 3.2, 1.6, 3.2, CU.d, D, 0.5);
    axe(c, f.x + 4, by - 7, f.x + 6.5, by - 3.5);
  }
}

function herbalist(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 6.5);
  const strike = pose === 'strike';
  const f = dwarf(c, pose, { x: cx - 1, coat: '#cbbfa6', beard: BEARD_G, helm: 'hood', hood: color, w: 10.5 });
  // skórzany fartuch
  poly(c, [f.x - 3.6, f.top + 3.5, f.x + 3.6, f.top + 3.5, f.x + 4.4, by - 2.6, f.x - 4.4, by - 2.6], '#7a5434', D, 0.8);
  line(c, f.x - 2.8, f.top + 5, f.x - 3.3, by - 3.5, '#93694a', 1);
  // torba z maściami
  rect(c, f.x - 9, by - 11, 4.6, 5, '#8a5f3c', D, 0.7);
  rect(c, f.x - 9, by - 11, 4.6, 1.6, shade(color, -0.1));
  circle(c, f.x - 6.7, by - 8.3, 0.9, CU.l);
  line(c, f.x - 5, by - 11, f.x + 2, f.top + 0.5, '#5a3e26', 1);
  // laska z lampką; w ataku uniesiona, z leczniczym światłem
  const lx = f.x + 8;
  const ly = strike ? by - 20.5 : by - 17.5;
  if (strike) {
    circle(c, lx, ly, 5, 'rgba(178,232,150,0.35)');
    circle(c, lx, ly, 3.8, 'rgba(214,250,180,0.55)');
    line(c, f.x + 3, f.top + 2, lx - 1.5, ly + 3, '#cbbfa6', 2.2);
    line(c, lx - 1.6, by - 6, lx, ly - 2, HAFT, 1.3);
  } else {
    line(c, f.x + 3.5, f.top + 3, f.x + 6.5, f.top + 5.5, '#cbbfa6', 2.2);
    line(c, lx - 1, by - 1, lx - 0.4, ly - 3.5, HAFT, 1.3);
    circle(c, lx, ly, 3.4, 'rgba(255,214,140,0.3)');
  }
  rect(c, lx - 1.6, ly - 1.6, 3.2, 3.6, CU.d, D, 0.6);
  rect(c, lx - 0.9, ly - 0.9, 1.8, 2.2, strike ? '#eaffd8' : '#ffd77a');
}

function rider(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 11);
  const s = pose === 'step' ? 1.6 : 0;
  const strike = pose === 'strike';
  // kozica: krótkie, mocne nogi
  for (const [lx, d] of [[-7, -s], [-4.5, s], [4, -s], [6.5, s]] as const) {
    line(c, cx + lx, by - 7, cx + lx + d, by - 1, '#8f8676', 2.1, 'butt');
    rect(c, cx + lx + d - 1.1, by - 1.6, 2.2, 1.6, '#3a332c');
  }
  // tułów
  oval(c, cx - 0.5, by - 9, 9, 4.6, '#cfc6b4', D);
  oval(c, cx - 2.5, by - 10.5, 5.5, 2.4, '#e2dbcb');
  oval(c, cx, by - 6, 6.5, 1.6, '#a89f8e');
  poly(c, [cx - 9, by - 11, cx - 11, by - 13, cx - 9.4, by - 9], '#e2dbcb', D, 0.6);
  // szyja i łeb
  poly(c, [cx + 4.5, by - 12.5, cx + 8, by - 17, cx + 11, by - 15.5, cx + 8.5, by - 9.5], '#cfc6b4', D);
  poly(c, [cx + 8, by - 17.5, cx + 12.5, by - 16, cx + 13.5, by - 13.6, cx + 11.6, by - 12.6, cx + 9, by - 14], '#d8d0c0', D);
  circle(c, cx + 13, by - 14.2, 0.8, '#3a332c');
  poly(c, [cx + 10.6, by - 13, cx + 11.2, by - 10.2, cx + 12.2, by - 12.8], '#f0ebe0', D, 0.6);
  circle(c, cx + 10.5, by - 16, 0.6, D);
  // zakręcone rogi
  c.lineCap = 'round';
  for (const [w, col] of [[3.6, D], [2.2, '#d8cdb4']] as const) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.arc(cx + 7.6, by - 18.4, 2.6, -0.05 * Math.PI, 0.7 * Math.PI, true);
    c.stroke();
  }
  c.lineCap = 'butt';
  // czaprak w barwie rodu z miedzianym obszyciem
  poly(c, [cx - 6, by - 13.6, cx + 2.5, by - 13.6, cx + 3, by - 8.5, cx - 6.5, by - 8.5], color, D, 0.8);
  line(c, cx - 6.3, by - 9.2, cx + 2.8, by - 9.2, CU.m, 1.2);
  // jeździec
  line(c, cx - 0.5, by - 13, cx + 1, by - 9, '#4a3b30', 2.4, 'butt');
  rect(c, cx - 0.4, by - 9.6, 2.8, 1.6, BOOT);
  const x = cx - 1.5;
  poly(c, [x - 4.6, by - 12.5, x - 4, by - 18.5, x + 4, by - 18.5, x + 4.6, by - 12.5], MAIL, D);
  poly(c, [x - 4.6, by - 12.5, x - 4, by - 18.5, x - 2.4, by - 18.5, x - 2.8, by - 12.5], shade(MAIL, 0.22));
  const hy = by - 20.6;
  circle(c, x, hy, 3, SKIN, D);
  poly(c, [x - 3.2, hy, x + 3.2, hy, x + 2.8, hy + 3, x + 0.5, hy + 5.4, x - 0.5, hy + 5.4, x - 2.8, hy + 3], BEARD, D, 0.8);
  circle(c, x + 1, hy + 0.3, 0.9, shade(SKIN, -0.12));
  oval(c, x, hy - 1.1, 3.6, 3.3, STEEL, D, Math.PI, Math.PI * 2);
  rect(c, x - 3.8, hy - 1.8, 7.6, 1.5, CU.m, D, 0.6);
  if (strike) {
    line(c, x + 3, by - 17, x + 7, by - 18.5, MAIL, 2.2);
    hammer(c, x + 3.5, by - 16, x + 12, by - 19.5);
  } else {
    line(c, x + 3, by - 16.5, x + 4.5, by - 14.5, MAIL, 2.2);
    hammer(c, x + 5, by - 12, x + 5.5, by - 21.4);
  }
}

function mistwalker(c: Ctx, color: string, pose: Pose): void {
  oval(c, cx, by - 2, 10.5, 3.4, 'rgba(190,225,235,0.55)');
  const strike = pose === 'strike';
  const f = dwarf(c, pose, { x: cx - 0.5, coat: '#9fb3bc', beard: BEARD, helm: 'lamp', tall: 3.5, w: 10.5, legs: '#6f8790' });
  // pas rodu przez pierś
  poly(c, [f.x - 4.6, f.top + 1, f.x - 2.4, f.top + 0.4, f.x + 5, by - 6, f.x + 2.6, by - 5.6], color, D, 0.7);
  // maska oddechowa z miedzianym filtrem i wężem
  rect(c, f.x - 2.6, f.hy + 0.6, 5.4, 2.6, '#3a3f49', D, 0.6);
  circle(c, f.x + 2.8, f.hy + 2.2, 1.6, CU.m, D, 0.6);
  curve(c, f.x - 2.4, f.hy + 2.4, f.x - 5.4, f.hy + 3.6, f.x - 4.6, f.top + 4, '#5d636c', 1.1);
  // lampka górnicza na hełmie i jej snop
  c.fillStyle = 'rgba(255,236,170,0.45)';
  c.beginPath();
  c.moveTo(f.x + 3, f.hy - 3.4);
  c.lineTo(f.x + 11, f.hy - 6.5);
  c.lineTo(f.x + 11, f.hy - 0.5);
  c.closePath();
  c.fill();
  circle(c, f.x + 2.6, f.hy - 3.4, 1.4, '#fff3c8', D, 0.6);
  // kilof: na ramieniu, w ataku wbijany w ziemię przed sobą
  if (strike) {
    line(c, f.x + 3.5, f.top + 2.5, f.x + 7, f.top + 4.5, '#9fb3bc', 2.4);
    line(c, f.x + 3, f.top + 1.5, f.x + 11.5, f.top + 7.5, HAFT, 1.6);
    curve(c, f.x + 8.6, f.top + 3.2, f.x + 12.6, f.top + 5, f.x + 13.2, f.top + 12, D, 2.6);
    curve(c, f.x + 8.6, f.top + 3.2, f.x + 12.6, f.top + 5, f.x + 13.2, f.top + 12, STEEL_L, 1.4);
  } else {
    line(c, f.x + 3.5, f.top + 2.5, f.x + 6, f.top + 6, '#9fb3bc', 2.4);
    line(c, f.x + 7.5, by - 2, f.x + 5, f.top - 4, HAFT, 1.6);
    curve(c, f.x + 0.6, f.top - 3, f.x + 5, f.top - 6.4, f.x + 10.4, f.top - 3.6, D, 2.6);
    curve(c, f.x + 0.6, f.top - 3, f.x + 5, f.top - 6.4, f.x + 10.4, f.top - 3.6, STEEL_L, 1.4);
  }
  for (const [x, y] of [[-9, -5], [9, -3], [-7.5, -13], [8.5, -11]] as const) circle(c, cx + x, by + y, 1.5, 'rgba(220,240,246,0.6)');
}

function settlers(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 11);
  // narzędzia oparte o wóz: kilof i łopata
  line(c, cx - 9, by - 8, cx - 12, by - 18, HAFT, 1.3);
  poly(c, [cx - 14.2, by - 18.6, cx - 12, by - 20, cx - 9.8, by - 17.6], STEEL, D, 0.6);
  line(c, cx - 7, by - 9, cx - 8, by - 19, HAFT, 1.3);
  poly(c, [cx - 9.4, by - 19, cx - 6.8, by - 19.2, cx - 7.2, by - 22.4, cx - 9, by - 22.2], STEEL_L, D, 0.6);
  // okuty wóz
  rect(c, cx - 11, by - 9, 16, 4, '#6b4a2c', D);
  for (const x of [cx - 11, cx + 2.6]) rect(c, x, by - 9, 2.4, 4, IRON.m, D, 0.5);
  // kamień węgielny w powrozie
  poly(c, [cx - 9, by - 9, cx - 9, by - 16, cx - 0.5, by - 16, cx - 0.5, by - 9], ST.l, D);
  poly(c, [cx - 0.5, by - 9, cx - 0.5, by - 16, cx + 2.5, by - 17.5, cx + 2.5, by - 10.5], ST.m, D);
  poly(c, [cx - 9, by - 16, cx - 6, by - 17.5, cx + 2.5, by - 17.5, cx - 0.5, by - 16], ST.h, D, 0.7);
  line(c, cx - 4.8, by - 16, cx - 4.8, by - 9.4, '#c9a27a', 1.1);
  rect(c, cx - 7.5, by - 14.2, 2.2, 2.2, CU.m);
  line(c, cx + 5, by - 6.5, cx + 9.5, by - 8, '#5a4030', 1.3);
  wheel(c, cx - 7, by - 2.8, 3.1, pose);
  wheel(c, cx + 2, by - 2.8, 3.1, pose);
  pennant(c, cx - 10.5, by - 9, color, 15);
  // krasnolud ciągnie dyszel
  const x = cx + 11;
  const a = pose === 'step' ? 2.6 : 1.2;
  line(c, x - 1, by - 4, x - a, by - 1, '#4a3b30', 2.4, 'butt');
  line(c, x + 1, by - 4, x + a, by - 1, '#4a3b30', 2.4, 'butt');
  rect(c, x - a - 1.6, by - 1.8, 3, 1.8, BOOT);
  rect(c, x + a - 1.2, by - 1.8, 3, 1.8, BOOT);
  poly(c, [x - 4, by - 3.5, x - 3.4, by - 10.5, x + 3.4, by - 10.5, x + 4, by - 3.5], '#7a6a4e', D);
  rect(c, x - 4, by - 6, 8, 1.4, '#3b2a1c');
  circle(c, x, by - 12.6, 2.7, SKIN, D);
  poly(c, [x - 2.8, by - 12.6, x + 2.8, by - 12.6, x + 2.4, by - 10, x, by - 8, x - 2.4, by - 10], BEARD, D, 0.7);
  poly(c, [x - 3.4, by - 13, x - 3, by - 15.4, x, by - 16.6, x + 3, by - 15, x + 3.2, by - 13.4], color, D, 0.7);
  line(c, x - 2.5, by - 9, x - 3.5, by - 7.5, SKIN, 1.4);
}

function ram(c: Ctx, color: string, pose: Pose): void {
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath();
  c.ellipse(cx, by, 13, 2.5, 0, 0, Math.PI * 2);
  c.fill();
  const push = pose === 'strike' ? 2 : 0;
  // belka w żelaznych obręczach i kuty łeb barana
  rect(c, cx - 8 + push, by - 12.5, 17, 3.6, '#6b4a2c', D);
  for (const x of [cx + 2, cx + 6]) rect(c, x + push, by - 12.5, 1.4, 3.6, IRON.l);
  const hx = cx + 8.5 + push;
  poly(c, [hx, by - 14.6, hx + 3, by - 15, hx + 5, by - 13, hx + 5.5, by - 10.5, hx + 4, by - 8.6, hx, by - 8.6], IRON.m, D);
  poly(c, [hx, by - 14.6, hx + 3, by - 15, hx + 4, by - 13.6, hx, by - 13], IRON.l);
  c.lineCap = 'round';
  for (const [w, col] of [[3, D], [1.7, '#a3abb4']] as const) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.arc(hx + 1.4, by - 11.6, 2.2, -0.6 * Math.PI, 0.6 * Math.PI, true);
    c.stroke();
  }
  c.lineCap = 'butt';
  circle(c, hx + 3.6, by - 12.6, 0.7, '#ffb35a');
  // dach z blachy na nitach, miedziana kalenica
  poly(c, [cx - 14, by - 5, cx - 10.5, by - 19, cx + 4.5, by - 19, cx + 8, by - 5], '#8a919a', D);
  poly(c, [cx - 14, by - 5, cx - 10.5, by - 19, cx - 7.5, by - 19, cx - 10.5, by - 5], '#aab1b8');
  for (let k = 0; k < 3; k++) line(c, cx - 6.5 + k * 4.5, by - 18.4, cx - 8.5 + k * 5.4, by - 5.6, '#6a717a', 1);
  for (let k = 0; k < 4; k++) circle(c, cx - 8.8 + k * 4.6, by - 16.6, 0.6, '#c3cad2');
  line(c, cx - 10.5, by - 19, cx + 4.5, by - 19, CU.l, 1.6);
  rect(c, cx - 13, by - 8.8, 20, 2.2, color, D, 0.6);
  wheel(c, cx - 8.5, by - 3, 3.6, pose);
  wheel(c, cx + 3, by - 3, 3.6, pose);
}

function horn(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 12);
  const strike = pose === 'strike';
  // wóz i rama z bali
  rect(c, cx - 11, by - 8.5, 20, 4, '#6b4a2c', D);
  for (const x of [cx - 11, cx + 6.6]) rect(c, x, by - 8.5, 2.4, 4, IRON.m, D, 0.5);
  line(c, cx - 8, by - 8.5, cx - 7, by - 22, '#4a3424', 2);
  line(c, cx + 5.5, by - 8.5, cx + 4.5, by - 22, '#4a3424', 2);
  rect(c, cx - 9, by - 23.4, 15, 2.2, '#5e4428', D, 0.7);
  pennant(c, cx - 8, by - 23, color, 2.5);
  rect(c, cx - 10.6, by - 13, 3.6, 4.4, color, D, 0.6);
  // wielki spiżowy dzwon: w ataku rozkołysany, z kręgami tonu
  const px = cx - 1.2;
  const py = by - 21.2;
  c.save();
  c.translate(px, py);
  if (strike) c.rotate(-0.22);
  poly(c, [-2.2, 1.2, 2.2, 1.2, 3, 4, 3.6, 7.6, 6, 10.6, -6, 10.6, -3.6, 7.6, -3, 4], '#b07a40', D);
  poly(c, [-2.2, 1.2, -0.6, 1.2, -1.2, 4, -1.8, 7.6, -3.4, 10.6, -6, 10.6, -3.6, 7.6, -3, 4], '#e0aa68');
  poly(c, [1.4, 1.2, 2.2, 1.2, 3, 4, 3.6, 7.6, 6, 10.6, 3.6, 10.6, 2, 7.6], '#7a4f2a');
  rect(c, -6.2, 9, 12.4, 1.8, '#8a5a30', D, 0.6);
  line(c, -3.4, 6, 3.4, 6, '#8a5a30', 1);
  circle(c, 0, 12, 1.2, '#4a3424', D, 0.5);
  c.restore();
  wheel(c, cx - 7, by - 3, 3.5, pose);
  wheel(c, cx + 4.5, by - 3, 3.5, pose);
  if (strike) {
    c.strokeStyle = 'rgba(255,236,170,0.85)';
    c.lineWidth = 1.1;
    for (const r of [8.5, 11.5]) {
      c.beginPath();
      c.arc(px, by - 14, r, -0.55, 0.55);
      c.stroke();
      c.beginPath();
      c.arc(px, by - 14, r, Math.PI - 0.55, Math.PI + 0.55);
      c.stroke();
    }
  }
}

function lanternkeeper(c: Ctx, color: string, pose: Pose): void {
  const strike = pose === 'strike';
  const lx = cx + 7.5;
  const ly = strike ? by - 20.5 : by - 18.5;
  c.fillStyle = 'rgba(255,214,120,0.28)';
  c.beginPath();
  c.ellipse(lx, ly, strike ? 7 : 5.2, strike ? 4 : 4.8, 0, 0, Math.PI * 2);
  c.fill();
  footShadow(c, cx, by - 0.5, 8);
  const a = pose === 'step' ? 3 : 1.4;
  line(c, cx - 1.4, by - 4, cx - a, by - 1, '#3a3340', 3, 'butt');
  line(c, cx + 1.4, by - 4, cx + a, by - 1, '#3a3340', 3, 'butt');
  rect(c, cx - a - 2, by - 1.9, 3.6, 1.9, BOOT, D, 0.6);
  rect(c, cx + a - 1.4, by - 1.9, 3.6, 1.9, BOOT, D, 0.6);
  // płaszcz rodu na kolczudze
  poly(c, [cx - 6.8, by - 2, cx - 5.4, by - 13.5, cx, by - 15.5, cx + 5.4, by - 13.5, cx + 6.8, by - 2], color, D);
  poly(c, [cx - 6.8, by - 2, cx - 5.4, by - 13.5, cx - 2.5, by - 14.8, cx - 3.8, by - 2], 'rgba(255,255,255,0.22)');
  poly(c, [cx - 2.4, by - 2.5, cx - 2, by - 13, cx + 2, by - 13, cx + 2.4, by - 2.5], MAIL, D, 0.7);
  rect(c, cx - 5.4, by - 6.4, 10.8, 1.8, CU.m, D, 0.5);
  // miedziane naramienniki
  oval(c, cx - 4.8, by - 13.2, 2.6, 1.8, CU.l, D, 0, Math.PI * 2, 0.7);
  oval(c, cx + 4.8, by - 13.2, 2.6, 1.8, CU.m, D, 0, Math.PI * 2, 0.7);
  // głowa, długa siwa broda z miedzianymi obrączkami
  const hy = by - 16.8;
  circle(c, cx, hy, 3.3, SKIN, D);
  poly(c, [cx - 3.5, hy - 0.2, cx + 3.5, hy - 0.2, cx + 3.2, hy + 4.5, cx + 1, hy + 8.6, cx - 1, hy + 8.6, cx - 3.2, hy + 4.5], BEARD_G, D, 0.8);
  poly(c, [cx - 3.5, hy - 0.2, cx - 1.6, hy - 0.2, cx - 1.4, hy + 6.4, cx - 3.2, hy + 4.5], '#e6e1d8');
  rect(c, cx - 1.6, hy + 6.2, 3.2, 1.2, CU.l);
  circle(c, cx + 1, hy + 0.2, 1, shade(SKIN, -0.12));
  helmet(c, cx, hy, 'crest');
  // drzewce i kamienna latarnia
  line(c, cx + 5, by - 9, lx - 1, ly + 2, SKIN, 1.6);
  line(c, cx + 6.5, by - 1, lx, ly + 3, '#5b4630', 1.6);
  rect(c, lx - 3.4, ly + 2.4, 6.8, 1.4, ST.d, D, 0.5);
  poly(c, [lx - 2.8, ly + 2.4, lx - 2.6, ly - 2, lx + 2.6, ly - 2, lx + 2.8, ly + 2.4], ST.m, D, 0.8);
  rect(c, lx - 1.5, ly - 1.2, 3, 3, '#ffd77a');
  circle(c, lx, ly + 0.3, 1, '#fff3c8');
  poly(c, [lx - 3.6, ly - 1.8, lx, ly - 4.6, lx + 3.6, ly - 1.8], SL.m, D, 0.7);
}

const UNITS: Record<string, (c: Ctx, color: string, pose: Pose) => void> = { warden, slinger, scout, herbalist, mistwalker, settlers, ram, rider, horn, lanternkeeper };

export function unit(c: Ctx, type: string, color: string, pose: Pose): void {
  (UNITS[type] ?? warden)(c, color, pose);
}

export function portrait(c: Ctx, color: string): void {
  // Strażnik Kamiennej Latarni: hełm z miedzianym grzebieniem, siwa broda w warkoczach,
  // płaszcz rodu z miedzianymi naramiennikami i blask kamiennej latarni
  const g = c.createRadialGradient(51, 20, 2, 51, 20, 20);
  g.addColorStop(0, 'rgba(255,214,120,0.75)');
  g.addColorStop(1, 'rgba(255,214,120,0)');
  c.fillStyle = g;
  c.fillRect(30, 0, 34, 42);
  // płaszcz i naramienniki
  poly(c, [4, 64, 7, 48, 18, 40, 46, 40, 57, 48, 60, 64], color, D, 1.5);
  poly(c, [4, 64, 7, 48, 18, 40, 22, 40, 13, 64], shade(color, 0.25));
  poly(c, [22, 42, 42, 42, 44, 64, 20, 64], MAIL, D, 1.2);
  for (const y of [47, 52, 57]) line(c, 22, y, 42, y, '#68707a', 1);
  oval(c, 14, 46, 9, 6, CU.l, D, 0, Math.PI * 2, 1.4);
  oval(c, 12, 44.5, 4, 2, '#f0c08a');
  oval(c, 50, 46, 9, 6, CU.m, D, 0, Math.PI * 2, 1.4);
  // twarz
  oval(c, 32, 28, 10, 10.5, SKIN, D, 0, Math.PI * 2, 1.4);
  oval(c, 28.5, 27, 3.5, 7, shade(SKIN, 0.18));
  // broda w dwóch warkoczach
  poly(c, [20, 30, 44, 30, 45, 42, 40, 52, 35, 56, 29, 56, 24, 52, 19, 42], BEARD_G, D, 1.4);
  poly(c, [20, 30, 27, 32, 26, 46, 24, 52, 19, 42], '#e6e1d8');
  for (const bx of [27, 37]) {
    poly(c, [bx - 2.5, 52, bx + 2.5, 52, bx + 2, 60, bx - 2, 60], BEARD_G, D, 1);
    rect(c, bx - 3, 56, 6, 2.6, CU.l, D, 0.8);
  }
  // wąsy, nos, oczy pod krzaczastymi brwiami
  poly(c, [24, 35, 30, 32.5, 34, 32.5, 40, 35, 38, 37.5, 32, 35.5, 26, 37.5], '#b8b0a2', D, 1);
  oval(c, 33, 30, 3, 3.6, shade(SKIN, -0.1), D, 0, Math.PI * 2, 1);
  rect(c, 26, 25, 3.4, 2, '#2a2026');
  rect(c, 35.6, 25, 3.4, 2, '#2a2026');
  poly(c, [24, 24, 30, 22, 30.5, 24, 24.5, 25.5], '#e6e1d8', D, 0.8);
  poly(c, [34.5, 24, 35, 22, 41, 24, 40.5, 25.5], '#e6e1d8', D, 0.8);
  // hełm z miedzianą opaską, nosalem i grzebieniem
  oval(c, 32, 21, 12, 13, STEEL, D, Math.PI, Math.PI * 2, 1.5);
  oval(c, 27, 14, 4.5, 4, STEEL_L);
  poly(c, [24, 9, 29, 3, 38, 3.5, 40, 9, 35, 8, 29, 8.5], CU.m, D, 1.2);
  poly(c, [24, 9, 29, 3, 31, 3.2, 28, 8.6], CU.l);
  rect(c, 19.5, 19, 25, 3.6, CU.l, D, 1.2);
  for (const x of [23, 28, 36, 41]) circle(c, x, 20.8, 0.9, CU.d);
  poly(c, [31, 21, 34, 21, 33.6, 29, 31.4, 29], STEEL, D, 1);
  poly(c, [19.5, 22, 23, 22, 23.5, 32, 20, 30], STEEL, D, 1);
  poly(c, [41, 22, 44.5, 22, 44, 30, 40.5, 32], '#6d7681', D, 1);
  // drzewce i kamienna latarnia
  line(c, 58, 64, 54, 26, '#5b4630', 3);
  rect(c, 45.5, 24, 13, 3, ST.d, D, 1);
  poly(c, [46.5, 24, 47, 12, 57, 12, 57.5, 24], ST.m, D, 1.2);
  poly(c, [53.5, 24, 54, 12, 57, 12, 57.5, 24], ST.d);
  rect(c, 48.5, 14, 6.5, 8, '#ffd77a');
  circle(c, 51.7, 18, 2.4, '#fff3c8');
  poly(c, [44, 12.5, 52, 5.5, 60, 12.5], SL.m, D, 1.2);
  poly(c, [44, 12.5, 52, 5.5, 50, 12.5], '#687180');
}

export function projectile(c: Ctx, color: string): void {
  // bełt kuszy: krótki gruby promień, stalowy grot i lotki w barwie rodu
  line(c, 1.5, 4, 3, 4, 'rgba(230,220,200,0.45)', 1.2);
  line(c, 3, 4, 12, 4, '#5e4428', 1.6, 'butt');
  poly(c, [11, 2.3, 15.5, 4, 11, 5.7], '#b9c0c6', D, 0.8);
  poly(c, [3, 4, 5.5, 1.6, 7.2, 4], color, D, 0.6);
  poly(c, [3, 4, 5.5, 6.4, 7.2, 4], shade(color, -0.3), D, 0.6);
}
