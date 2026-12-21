import { PLAYER_COLORS } from '../../content/players';
// Wspólny kontrakt grafiki ras graczy. Każda rasa (Ludzie, Orkowie, Elfy, Krasnoludy) dostarcza
// moduł RaceArt; renderer woła go dla stylu rasy. Wyłącznie prezentacja: nic tutaj nie zmienia
// rozmiaru logicznego obiektu, ruchu, zasięgu ani zasad wyboru celów.
//
// Układ współrzędnych (rysujemy w pełnej skali, pixelCanvas pomniejsza ×0,5 i dodaje ciemny kontur):
// - budowla: płótno 48×48, środek podstawy (24,38); rysunek mieści się w x 3..45, y 2..45,
// - chaty: jak budowla, warianty 0–2 luźna zabudowa, 3–5 zwarta (gdy obok stoją inne chaty),
// - ognisko Grodu i Warowni: płótno 64×60, środek podstawy (32,50); rysunek w x 3..61, y 2..57,
// - wieża: współrzędne lokalne, (0,0) to środek podstawy; rysunek w x −34..34, y −60..10,
// - rekwizyt: płótno 28×28, środek podstawy (14,24); rysunek w x 2..26, y 2..27,
// - jednostka: płótno 32×32, środek (16), ziemia y=26; rysunek w x 2..30, y 1..30,
//   (większe jednostki skaluje renderer: nie rysuj poza tym polem),
// - portret bohatera: płótno 64×64, popiersie, tło przezroczyste,
// - pocisk: płótno 16×8, leci w prawo (renderer obraca go w stronę celu).
// Światło pada z lewej i z góry: lewe/górne płaszczyzny jaśniejsze, prawe i dolne ciemniejsze.
// Kolor właściciela (color) zawsze w kilku czytelnych akcentach: proporzec, pas, tarcza, dach.
import type { Style } from '../../content/factions';

export type Ctx = CanvasRenderingContext2D;
export type Pose = 'idle' | 'step' | 'strike';
export const POSES: Pose[] = ['idle', 'step', 'strike'];
export type RGB = [number, number, number];

export interface Pal {
  wall: string;
  roof: string;
  accent: string;
  dark: string;
}

/** materiał murów rasy (fortificationArt rysuje bryłę wstęgami tych kolorów) */
export interface WallMaterial {
  dark: string;
  base: string;
  face: string;
  top: string;
  high: string;
  /** wysokość korony w pikselach rysunku (6–7, skala nowszych fortyfikacji) */
  height: number;
  /** grubość muru (5–7) */
  width: number;
  /** kolor progu bramy */
  threshold: string;
  /** kolor belki nadproża bramy */
  beam: string;
}

/** kolory warstwy osady malowanej na terenie: drogi, place, pola i płoty */
export interface TownPal {
  roadA: RGB;
  roadB: RGB;
  roadEdge: RGB;
  plaza: RGB;
  plaza2: RGB;
  soilA: RGB;
  soilB: RGB;
  crops: RGB[];
  fence: RGB;
  fenceDark: RGB;
}

export interface RaceArt {
  style: Style;
  palette(color: string): Pal;
  town: TownPal;
  wall: WallMaterial;
  /**
   * budowla 48×48: hearth (Osada), farm, lumber, condenser, barracks, anchor, heart, nets, workshop,
   * shrine, lighthouse oraz centra dzielnic mill, bellhouse, sawmill, armory. Bez cienia (rysuje go renderer).
   */
  building(c: Ctx, type: string, color: string, p: Pal): void;
  /** chaty, wariant 0..5 */
  huts(c: Ctx, variant: number, color: string, p: Pal): void;
  /** ognisko Grodu (2) i Warowni (3), płótno 64×60 */
  hearth(c: Ctx, level: number, color: string, p: Pal): void;
  /** wieża w układzie lokalnym (0,0) = środek podstawy */
  tower(c: Ctx, color: string): void;
  /** detal korony muru w punkcie (x,y) = wierzch korony; (dx,dy) kierunek odcinka; i numer kolejny */
  wallCrest(c: Ctx, x: number, y: number, dx: number, dy: number, i: number, color: string): void;
  /** filar bramy: podstawa (x,y), szczyt przesunięty o tx i wzniesiony o height; side 0..0,35 to skos profilu */
  gatePost(c: Ctx, x: number, y: number, tx: number, height: number, side: number, color: string): void;
  /** ozdoba nad środkiem bramy (x,y) */
  gateCrest(c: Ctx, x: number, y: number, color: string): void;
  /** rekwizyt osady: barrels, well, stall, haystack, banner, lamp, scarecrow, logs, laundry */
  prop(c: Ctx, kind: string, color: string): void;
  /**
   * jednostka: settlers, warden, slinger, scout, herbalist, rider, mistwalker, ram, horn, lanternkeeper.
   * Poza 'step' to krok marszu (nogi/koła w innym położeniu), 'strike' to moment ataku lub pracy
   * (broń w wymachu, cięciwa zwolniona, uniesiona laska). Sylwetka i punkt oparcia stoją w tym samym miejscu.
   */
  unit(c: Ctx, type: string, color: string, pose: Pose): void;
  /** popiersie bohatera do paneli i kart wyboru */
  portrait(c: Ctx, color: string): void;
  /** pocisk strzelca i wież (16×8, w prawo) */
  projectile(c: Ctx, color: string): void;
}

// ------------------------------------------------------------ wspólne pędzle

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** rozjaśnia (f>0) albo przyciemnia (f<0) kolor #rrggbb */
export function shade(hex: string, f: number): string {
  const [r, g, b] = hexToRgb(hex);
  const m = (v: number) => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

export function poly(c: Ctx, pts: number[], fill: string, stroke?: string, lw = 1): void {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}

export function circle(c: Ctx, x: number, y: number, r: number, fill: string, stroke?: string, lw = 1): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}

export function oval(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, stroke?: string, a0 = 0, a1 = Math.PI * 2, lw = 1): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, a0, a1);
  if (a1 - a0 < Math.PI * 2) c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}

export function line(c: Ctx, x0: number, y0: number, x1: number, y1: number, col: string, w = 1, cap: CanvasLineCap = 'round'): void {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.lineCap = cap;
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
  c.lineCap = 'butt';
}

export function curve(c: Ctx, x0: number, y0: number, qx: number, qy: number, x1: number, y1: number, col: string, w = 1): void {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(qx, qy, x1, y1);
  c.stroke();
  c.lineCap = 'butt';
}

export function rect(c: Ctx, x: number, y: number, w: number, h: number, fill: string, stroke?: string, lw = 1): void {
  c.fillStyle = fill;
  c.fillRect(x, y, w, h);
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.strokeRect(x, y, w, h);
  }
}

/** proporzec właściciela na drzewcu: podstawa (x,y), wysokość h */
export function pennant(c: Ctx, x: number, y: number, color: string, h = 12, pole = '#2b2018'): void {
  line(c, x, y, x, y - h, pole, 1.2, 'butt');
  poly(c, [x, y - h, x + 8, y - h + 2.5, x, y - h + 5], color, 'rgba(0,0,0,0.4)');
  const owner = PLAYER_COLORS.indexOf(color.toLowerCase());
  const sig = owner >= 0 ? owner : parseInt(color.replace('#', ''), 16) % 4;
  c.fillStyle = '#efe5c6';
  if (sig === 0) { c.fillRect(x + 2, y - h + 3, 1, 3); c.fillRect(x + 1, y - h + 4, 3, 1); }
  else if (sig === 1) { c.fillRect(x + 2, y - h + 3, 2, 1); c.fillRect(x + 2, y - h + 5, 2, 1); }
  else if (sig === 2) c.fillRect(x + 2, y - h + 3, 2, 2);
  else c.fillRect(x + 3, y - h + 1, 1, 4);
}

/** cień postaci pod stopami (jednostki) */
export function footShadow(c: Ctx, x: number, y: number, rx: number): void {
  c.fillStyle = 'rgba(0,0,0,0.28)';
  c.beginPath();
  c.ellipse(x, y, rx, rx * 0.28, 0, 0, Math.PI * 2);
  c.fill();
}

/** nogi postaci w pozie: krok rozstawia je, bezczynność i atak trzymają razem */
export function legs(c: Ctx, x: number, y: number, pose: Pose, col: string, spread = 2, len = 5, w = 2.2): void {
  const a = pose === 'step' ? spread + 1.2 : spread * 0.55;
  const lift = pose === 'step' ? 1 : 0;
  line(c, x - 0.8, y - len, x - a, y - lift, col, w, 'butt');
  line(c, x + 0.8, y - len, x + a, y, col, w, 'butt');
}
