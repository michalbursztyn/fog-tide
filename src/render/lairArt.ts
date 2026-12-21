// Legowiska dzikich stworzeń: wspólne ramy i kontur pixelCanvas jak w Strażnicy.
// Ziemia wokół jest półprzezroczysta, żeby miejsce wrastało w teren.
// Każde legowisko ma stany widoczne z daleka: zamieszkane, puste i przejęte (sidła: strzeżone, ciche, rozbite).
// Bez dostępu do stanu gry: tekstura zależy wyłącznie od typu i stanu.
import { drawWildCreature } from './wildlifeArt';
import { drawLairHabitat } from './lairHabitats';

type Ctx = CanvasRenderingContext2D;

/** Płótno w jednostkach świata; środek podstawy w (baseX, baseY), wspólny także z rysunkiem natywnym. */
export const LAIR_CANVAS = { width: 136, height: 118, baseX: 68, baseY: 94 } as const;
const SCALE = 1.2;
/** tekstura po pixelCanvas: połowa płótna + ramka konturu; wiersz podstawy */
export const LAIR_TEXELS = { w: Math.ceil(LAIR_CANVAS.width / 2) + 2, h: Math.ceil(LAIR_CANVAS.height / 2) + 2 };
export const LAIR_ROOT = 1 + LAIR_CANVAS.baseY / 2;

/** live: zamieszkane (sidła: strzeżone), empty: puste (sidła: ciche), kept: przejęte, broken: rozbite sidła */
export type LairLook = 'live' | 'empty' | 'kept' | 'broken';
export const LAIR_LOOKS: Record<string, readonly LairLook[]> = {
  hound_den: ['live', 'empty', 'kept'],
  pasture: ['live', 'empty', 'kept'],
  amber_nest: ['live', 'empty', 'kept'],
  glass_snare: ['live', 'empty', 'broken'],
  troll_crag: ['live', 'empty', 'kept'],
  treant_grove: ['live', 'empty'],
};

const D = '#2a2420';

function poly(c: Ctx, pts: number[], fill: string, stroke?: string, lw = 1): void {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
function oval(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, stroke?: string, lw = 1): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
function line(c: Ctx, x0: number, y0: number, x1: number, y1: number, col: string, w = 1): void {
  c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  c.lineCap = 'butt';
}
function curve(c: Ctx, x0: number, y0: number, qx: number, qy: number, x1: number, y1: number, col: string, w = 1): void {
  c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(qx, qy, x1, y1); c.stroke();
  c.lineCap = 'butt';
}
function glow(c: Ctx, x: number, y: number, r: number, col: string): void {
  c.globalAlpha = 0.3; oval(c, x, y, r * 2.4, r * 2.4, col);
  c.globalAlpha = 1; oval(c, x, y, r, r, col);
}
/** półprzezroczysta plama gruntu: nie dostaje konturu, wtapia miejsce w teren */
function ground(c: Ctx, x: number, y: number, rx: number, ry: number, col: string, a = 0.45): void {
  c.globalAlpha = a; oval(c, x, y, rx, ry, col); c.globalAlpha = 1;
}
/** kępa trawy: zwarta, ciemniejsza od łąki, z jaśniejszymi źdźbłami na wierzchu */
function tuft(c: Ctx, x: number, y: number, col = '#4f6340', h = 4): void {
  poly(c, [x - 2.6, y, x - 1.6, y - h * 0.7, x - 0.4, y - h * 0.35, x + 0.4, y - h, x + 1.4, y - h * 0.4, x + 2.6, y - h * 0.75, x + 3, y], col, D, 0.7);
  line(c, x + 0.4, y - h * 0.8, x + 0.4, y - 1, '#8a9a62', 0.8);
}
function stake(c: Ctx, x: number, y: number, h: number): void {
  poly(c, [x - 1.8, y, x - 1.8, y - h, x, y - h - 2.6, x + 1.8, y - h, x + 1.8, y], '#8a6240', D, 1);
  poly(c, [x + 0.4, y, x + 0.4, y - h - 0.8, x + 1.8, y - h, x + 1.8, y], '#5f4129');
}

// ---------------------------------------------------------------- Pastwisko Bladorogów

function pasture(c: Ctx, look: LairLook): void {
  // wypasiona łąka: niska trawa, wydeptana ścieżka wokół lizawki
  ground(c, 0, 2, 52, 15, '#2c3426', 0.3);
  ground(c, 0, 0, 34, 9, look === 'empty' ? '#3e3226' : '#59683f', 0.5);
  c.globalAlpha = 0.5;
  c.strokeStyle = look === 'empty' ? '#2e251c' : '#7d7458'; c.lineWidth = 2.4;
  c.beginPath(); c.ellipse(0, 1, 25, 7.4, 0, 0, Math.PI * 2); c.stroke();
  c.globalAlpha = 1;
  // stary, blady jesion: bladorogi ocierają o niego rogi, kora wytarta do jasnego drewna
  const trunk = '#8d8676', bark = '#6b6558', wood = '#cfc6ad';
  poly(c, [16, -6, 17, -24, 15, -36, 18, -46, 22, -38, 23, -24, 25, -6], trunk, D);
  poly(c, [21, -36, 23, -24, 25, -6, 21.6, -6, 21, -24], bark);
  poly(c, [17.4, -20, 20, -22, 20.6, -12, 17.6, -11], wood);
  for (const [x0, y0, x1, y1] of [[17, -34, 8, -44], [19, -40, 26, -52], [21, -32, 32, -40], [18, -44, 14, -54]]) {
    c.strokeStyle = D; c.lineWidth = 3.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    c.strokeStyle = trunk; c.lineWidth = 1.8; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  }
  const leaves = look === 'empty' ? ['#6c6a4a', '#8a865c'] : ['#6f8650', '#9fb06e'];
  for (const [x, y, r] of [[8, -46, 6], [14, -54, 5.5], [26, -54, 6.4], [33, -42, 5.6], [20, -48, 5]] as const) {
    oval(c, x, y, r, r * 0.7, leaves[0], D);
    oval(c, x - r * 0.3, y - r * 0.25, r * 0.5, r * 0.32, leaves[1]);
  }
  // płaskie kamienie u podstawy
  for (const [x, y, w] of [[-16, 4, 5], [12, 5, 4], [-8, 7, 3]] as const) poly(c, [x, y, x + w, y - 1, x + w + 1.4, y + 1.4, x + 0.6, y + 2], '#8d9289', D, 0.7);
  // stary, przysadzisty głaz-lizawka: wylizane boki błyszczą, na wierzchu biały nalot soli i porosty
  poly(c, [-20, 4, -22, -6, -18, -16, -10, -22, -2, -26, 8, -24, 15, -17, 18, -8, 17, 4], '#878c82', D);
  poly(c, [-22, -6, -18, -16, -10, -22, -2, -26, -4, -18, -12, -10, -16, 4, -20, 4], '#a6aa9d');
  poly(c, [8, -24, 15, -17, 18, -8, 17, 4, 10, 4, 11, -12, 6, -20], '#62685f');
  poly(c, [-14, -14, -6, -20, 2, -21, 8, -18, 4, -14, -4, -12, -10, -9], '#ece7d4');
  for (const [x0, y0, x1, y1] of [[-12, -6, -6, -2], [-4, -8, 2, -3], [4, -9, 9, -4], [-16, -2, -11, 2]]) line(c, x0, y0, x1, y1, '#c9c4b0', 1.2);
  for (const [x, y] of [[-16, -12], [10, -18], [14, -8], [-6, -24]]) { oval(c, x, y, 2.2, 1.3, '#6f8a52'); oval(c, x - 0.5, y - 0.4, 0.9, 0.5, '#9fb06e'); }
  line(c, 2, -24, 4, -14, '#5d6359', 1);
  // źródełko w obrzeżu z kamyków
  oval(c, 27, 7, 9.6, 4, '#4f5650', D);
  oval(c, 27, 6.8, 7.6, 2.8, '#4e7c7e');
  line(c, 23, 6, 28, 5.6, '#a9d2cb', 0.9);
  // kępy trawy i kwiaty
  const tall = look === 'empty' ? '#5b5840' : '#55693f';
  for (const [x, y, h] of [[-40, 6, 6], [-32, 11, 5], [-26, -5, 4], [18, -8, 5], [38, -1, 6], [43, 9, 4], [-20, 13, 4], [12, 13, 4], [34, 12, 4]]) tuft(c, x, y, tall, h);
  if (look !== 'empty') for (const [x, y, col] of [[-36, 2, '#d8d0a0'], [-28, 9, '#b8a7c8'], [34, -3, '#d8d0a0'], [16, -9, '#b8a7c8'], [-22, -6, '#e0d8b0'], [22, 11, '#d8d0a0']] as const) { oval(c, x, y, 1.3, 1.1, col, D); }
  if (look === 'live') {
    // zrzucone poroże przy kamieniu
    curve(c, 14, 7, 19, 3, 17.4, -2, '#e6e0c6', 1.6);
    line(c, 17, 3, 21, 2, '#e6e0c6', 1.2);
    curve(c, -26, 9, -21, 6, -22.4, 1.4, '#d8d2b8', 1.4);
  } else if (look === 'empty') {
    // zryta, rozdeptana ziemia
    for (const [x, y] of [[-14, 5], [-5, 9], [6, 9], [15, 4], [-21, 1], [20, 9]]) oval(c, x, y, 1.8, 1.1, '#3a2e23');
  } else {
    // przejęte: płot z wikliny za kamieniem, bryła soli na palu i laska pasterza
    for (let x = -32; x <= 24; x += 7) stake(c, x, -10 - Math.abs(x + 4) * 0.12, 9);
    c.strokeStyle = D; c.lineWidth = 2.6;
    const fence = () => { c.beginPath(); c.moveTo(-32, -15); for (let x = -32; x <= 24; x += 3.5) c.lineTo(x, -15 - Math.abs(x + 4) * 0.12 + ((x / 3.5) % 2 ? 1 : 0)); c.stroke(); };
    fence(); c.strokeStyle = '#a07a4c'; c.lineWidth = 1.4; fence();
    stake(c, 20, 11, 10);
    poly(c, [17, -1, 23, -1, 23, 3.4, 17, 3.4], '#efeadc', D, 0.8);
    curve(c, -38, 12, -40, -4, -35, -8, '#7a5636', 1.6);
  }
}

// ---------------------------------------------------------------- Szklane Sidła

const GL = { body: '#7fa7a5', light: '#c3e2dc', dark: '#4d6f70', violet: '#8679a3' };

function spike(c: Ctx, x: number, y: number, w: number, h: number, lean: number, dull: boolean): void {
  const body = dull ? '#748b8a' : GL.body, light = dull ? '#a9bcb7' : GL.light, dark = dull ? '#55696a' : GL.dark;
  poly(c, [x - w / 2, y, x + lean, y - h, x + w / 2, y], light, D, 0.8);
  poly(c, [x + lean * 0.5, y - h * 0.5, x + lean, y - h, x + w / 2, y, x + w * 0.1, y], body);
  poly(c, [x + w * 0.15, y, x + w / 2, y, x + lean * 0.8 + w * 0.2, y - h * 0.3], dark);
}

function snare(c: Ctx, look: LairLook): void {
  const dull = look !== 'live';
  // płyta zastygłego szkła z pęknięciami
  ground(c, 0, 4, 52, 14, '#2a3a40', 0.35);
  poly(c, [-42, 4, -34, -4, -14, -8, 10, -8, 32, -5, 44, 3, 30, 10, -6, 12, -30, 10], dull ? '#5e7676' : '#6f8f8e', D);
  poly(c, [-34, -3, -14, -7, 10, -7, 30, -4, 14, -2, -12, -1], dull ? '#78908d' : '#9ec0bb');
  for (const [x0, y0, x1, y1] of [[-30, 6, -14, 2], [-14, 2, -4, 8], [6, 0, 20, 6], [20, 6, 34, 4], [-4, 8, 6, 0]]) line(c, x0, y0, x1, y1, '#3e5658', 0.8);
  if (!dull) for (const [x0, y0, x1] of [[-28, 0, -20], [12, 2, 22], [-8, -4, 0]]) line(c, x0, y0, x1, y0 - 1, '#e2f4ef', 0.8);
  if (look === 'broken') {
    // rozbite: połamane kikuty, odłamki na płycie, ślady wysokich stóp prowadzą w bok
    for (const [x, w, h, l] of [[-30, 6, 12, 3], [-20, 7, 16, -3], [-8, 5, 10, 2], [8, 7, 17, 3], [20, 6, 13, -3], [32, 5, 9, 1]]) { spike(c, x, -3, w, h, l, true); poly(c, [x - w / 2 + 0.6, -3 - h * 0.62, x + l * 0.62, -3 - h * 0.66, x + w / 2 - 0.4, -3 - h * 0.6, x + l * 0.62, -3 - h * 0.5], '#3e5658'); }
    for (const [x, y, a] of [[-18, 8, 0.4], [12, 8, -0.3], [-34, 7, 0.1]]) { c.save(); c.translate(x, y); c.rotate(a); poly(c, [-5, 0, 4, -2, 6, 0, -3, 1.6], '#a9bcb7', D, 0.6); c.restore(); }
    for (const [x, y] of [[-30, 6], [-16, 8], [0, 6], [14, 9], [26, 7], [-4, 2]]) poly(c, [x - 1.6, y, x, y - 1.2, x + 1.8, y + 0.4], '#a9bcb7', D, 0.5);
    for (const [x, y] of [[36, 8], [42, 4], [48, 7]]) oval(c, x, y, 1.4, 0.8, '#3e5658');
    curve(c, -2, 4, 2, -2, 0, -6, '#b8af90', 1.2);
    return;
  }
  // tylne kolce
  for (const [x, w, h, l] of [[-30, 6, 16, 4], [-18, 7, 28, 6], [22, 7, 26, -6], [33, 6, 14, -4], [-4, 6, 20, 1]] as const) spike(c, x, -2, w, h, l, dull);
  // uwięziony Szczudlarz: nogi uwięzione w szkle, łeb uniesiony
  c.save();
  c.translate(-27, -70);
  c.scale(1.6, 1.6);
  drawWildCreature(c, 'stilt_strider', 'idle', null);
  c.restore();
  // szkło zastygłe na nogach i przednie kolce zamykające sidła
  for (const [x, y, rx] of [[-10, 0, 6], [6, 0, 6]]) { oval(c, x, y - 2, rx, 3, dull ? '#748b8a' : GL.body, D); oval(c, x - 1, y - 3, rx * 0.5, 1.2, dull ? '#a9bcb7' : GL.light); }
  for (const [x, w, h, l] of [[-24, 7, 18, 7], [-14, 5, 12, 3], [12, 5, 14, -3], [24, 7, 20, -7], [-36, 5, 9, 2], [38, 5, 8, -2]] as const) spike(c, x, 6, w, h, l, dull);
  if (look === 'live') {
    // pod szkłem coś patrzy: blade punkty Odłamników
    glow(c, -32, 6, 0.6, '#effcff');
    glow(c, 30, 8, 0.6, '#effcff');
    glow(c, 2, 9, 0.55, '#effcff');
  }
}

/** Rysuje legowisko w płótnie LAIR_CANVAS. Zwraca false dla nieznanego typu. */
export function drawLair(c: Ctx, type: string, look: LairLook): boolean {
  const draw = type === 'pasture' ? pasture : type === 'glass_snare' ? snare : null;
  c.save();
  c.translate(LAIR_CANVAS.baseX, LAIR_CANVAS.baseY);
  const habitat = drawLairHabitat(c, type, look);
  if (!habitat && draw) { c.scale(SCALE, SCALE); draw(c, look); }
  c.restore();
  return habitat || draw !== null;
}
