// Ludzie: Kopalnia na trzech poziomach (sim/mines), hałda urobku, górnik z wózkiem, koło kołowrotu
// i złoże rudy na wzgórzu. Kopalnia zawsze stoi przy skale: wejście jest wykute u stóp turni, które
// rosną za budowlą w stronę pola za nią (zwykle stopa pasma), więc sztolnia łączy się ze skałą mapy.
// Turnie mają tę samą formę i barwy co pasma gór (uplandArt: granit, ostra grań, lewa ściana w słońcu).
// Drewno, wapień i dachówka jak w zakładach (HM); ruda rdzawa z połyskiem żelaza. Barwa i znak
// właściciela na proporcach i sztandarze Gwarectwa.
//   Kopalnia (poziom 1): płótno 48×48, podstawa (24,38): sztolnia w obudowie z belek, taczka i kilof.
//   Kopalnia Szybowa (2): 64×56, podstawa (32,46): obmurowany wylot, tor z wózkiem, kołowrót nad szybem, sortownia.
//   Głęboki Szyb (3, Gwarectwo): 64×72, podstawa (32,62): wieża szybowa z kołem linowym, cechownia, zasyp i tory.
// Hałdę, górnika z wózkiem i obrót koła dokłada renderer (WorldScene) według stanu kopalni.
import { circle, line, oval, pennant, poly, rect, shade, type Ctx } from '../types';
import { HM, tiledRoof } from './military';

const D = '#26201c';
/** granit turni (uplandArt: MOUNTAIN_ROCK[0]) od najciemniejszego */
const R = ['#353d43', '#4d575e', '#707b7c', '#969c90', '#b6b9a4', '#cecdb8'] as const;
/** ruda: ciemna rdza, rdza, jasna rdza, połysk, żelazo */
const ORE_C = { dark: '#5a2c1c', rust: '#9a4a2a', bright: '#c8693a', glow: '#f0a868', iron: '#8fa3b5', ironL: '#e4edf2' } as const;
const DARK = '#140d0a';

/** płótno, podstawa i punkt oparcia (pixelCanvas: piksel tekstury = 1 + y/2) */
const canvas = (w: number, h: number, base: number) => ({ w, h, base, origin: (1 + base / 2) / (Math.ceil(h / 2) + 2) });
export const MINE_CANVAS: Record<1 | 2 | 3, { w: number; h: number; base: number; origin: number }> = {
  1: canvas(48, 48, 38),
  2: canvas(64, 56, 46),
  3: canvas(64, 72, 62),
};
/** wylot sztolni (punkt na progu, w układzie płótna): stąd wyjeżdża górnik z urobkiem */
export const MINE_MOUTH: Record<1 | 2 | 3, [number, number]> = { 1: [23, 38], 2: [23, 46], 3: [33, 62] };
/** koło kołowrotu (2) i koło linowe wieży (3): środek w układzie płótna i promień */
export const MINE_WHEEL: Partial<Record<1 | 2 | 3, { x: number; y: number; r: number }>> = { 2: { x: 50, y: 22, r: 8 }, 3: { x: 48, y: 18, r: 8 } };
/** miejsce hałdy przy samej bryle, gdy przed kopalnią nie ma wolnej ziemi (układ płótna) */
export const MINE_HEAP_SPOT: Record<1 | 2 | 3, [number, number]> = { 1: [40, 42], 2: [56, 52], 3: [56, 68] };

// ------------------------------------------------------------ pędzle

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Stroma turnia jak w paśmie gór (uplandArt): ostra grań, lewa ściana w słońcu, prawa w cieniu.
 * x: środek stopy, w: szerokość stopy, h: wysokość, lean: przesunięcie szczytu.
 */
function crag(c: Ctx, x: number, base: number, w: number, h: number, lean = 0): void {
  const lx = x - w / 2, rx = x + w / 2, px = x + lean, py = base - h;
  const sx = x + lean * 0.35 + w * 0.08;
  poly(c, [lx, base, px, py, rx, base], R[2]);
  poly(c, [lx, base, px, py, sx, base], R[3]);
  poly(c, [px, py, lerp(px, lx, 0.5), lerp(py, base, 0.5), lerp(px, sx, 0.55), lerp(py, base, 0.55)], R[4]);
  poly(c, [px, py, lerp(px, lx, 0.2), lerp(py, base, 0.2), lerp(px, sx, 0.22), lerp(py, base, 0.22)], R[5]);
  poly(c, [px, py, rx, base, lerp(sx, rx, 0.45), base], R[1]);
  // żleb w cieniu i półka na ścianie w słońcu
  line(c, lerp(px, rx, 0.2) + 1, lerp(py, base, 0.22), lerp(sx, rx, 0.3), base - 3, R[0], 1.4);
  line(c, lerp(px, lx, 0.62), lerp(py, base, 0.62), lerp(px, sx, 0.66), lerp(py, base, 0.66), R[2], 1.4, 'butt');
  poly(c, [lx, base, px, py, rx, base], 'rgba(0,0,0,0)', D, 1.4);
}

/** skalne podnóże: ciemny pas u stóp turni z luźnymi blokami */
function footing(c: Ctx, x0: number, x1: number, base: number): void {
  poly(c, [x0, base, x0 + 2, base - 5, x1 - 2, base - 6, x1, base], R[1], D, 1.2);
  for (let x = x0 + 4; x < x1 - 4; x += 8) {
    rect(c, x, base - 5, 4, 2, R[2]);
    rect(c, x, base - 5, 2, 1, R[3]);
  }
}

/** żyła rudy w skale: rdzawy pas z połyskiem i drobiną żelaza */
function vein(c: Ctx, x0: number, y0: number, x1: number, y1: number): void {
  line(c, x0, y0, x1, y1, ORE_C.dark, 3.4);
  line(c, x0, y0, x1, y1, ORE_C.bright, 2);
  rect(c, Math.round((x0 + x1) / 2) - 1, Math.round((y0 + y1) / 2) - 1, 2, 2, ORE_C.glow);
  rect(c, Math.round(x1), Math.round(y1) - 2, 2, 2, ORE_C.ironL);
}

/** grudka rudy: rdzawa z jasnym połyskiem */
function lump(c: Ctx, x: number, y: number, r = 2): void {
  circle(c, x, y, r, ORE_C.rust, D, 0.8);
  rect(c, Math.round(x - r * 0.6), Math.round(y - r * 0.6), 2, 2, ORE_C.glow);
}

/** kamień płonnej skały */
function stone(c: Ctx, x: number, y: number, r = 2, tone = 2): void {
  oval(c, x, y, r * 1.25, r, R[tone], D, 0, Math.PI * 2, 0.8);
  rect(c, Math.round(x - r * 0.7), Math.round(y - r * 0.6), 2, 1.4, R[Math.min(5, tone + 2)]);
}

/** belka obudowy: ciemny obrys i jasne drewno */
function beam(c: Ctx, x0: number, y0: number, x1: number, y1: number, w = 3.2, fill: string = HM.woodL): void {
  line(c, x0, y0, x1, y1, D, w + 1.2, 'butt');
  line(c, x0, y0, x1, y1, fill, w - 0.4, 'butt');
}

/** wylot sztolni w obudowie z belek: próg (x0..x1, base), wysokość h; obmurze z ciosów na wyższych poziomach */
function adit(c: Ctx, x0: number, x1: number, base: number, h: number, stoneArch = false): void {
  const mid = (x0 + x1) / 2;
  if (stoneArch) {
    poly(c, [x0 - 6, base, x0 - 6, base - h + 1, x0 - 2, base - h - 5, x1 + 2, base - h - 5, x1 + 6, base - h + 1, x1 + 6, base], HM.stone, D, 1.2);
    rect(c, x0 - 5, base - h, 3, h - 1, HM.stoneL);
    for (let y = base - 5; y > base - h; y -= 5) {
      line(c, x0 - 6, y, x0 - 1, y, HM.stoneD, 1, 'butt');
      line(c, x1 + 1, y, x1 + 6, y, HM.stoneD, 1, 'butt');
    }
    for (let x = x0; x < x1; x += 4) line(c, x, base - h - 5, x, base - h - 1, HM.stoneD, 1, 'butt');
    rect(c, mid - 2, base - h - 6, 4, 4, HM.stoneL, D, 0.8);
  }
  // ciemna gardziel, w głębi słaby blask latarni
  poly(c, [x0, base, x0, base - h + 3, x0 + 2, base - h, x1 - 2, base - h, x1, base - h + 3, x1, base], DARK, D);
  rect(c, x0 + 2, base - h + 1, x1 - x0 - 4, 2, '#2e2018');
  rect(c, mid - 1, base - h + 6, 2, 2, '#8a5424');
  // odrzwia: dwa stojaki i okap
  beam(c, x0 - 0.5, base, x0 - 0.5, base - h - 1);
  beam(c, x1 + 0.5, base, x1 + 0.5, base - h - 1);
  beam(c, x0 - 3, base - h - 1.5, x1 + 3, base - h - 1.5, 3.6, HM.woodLL);
}

/** latarnia górnicza na haku */
function lantern(c: Ctx, x: number, y: number): void {
  line(c, x, y - 3, x, y, HM.iron, 1);
  oval(c, x, y + 2.5, 4.5, 4, 'rgba(246,213,138,0.35)');
  rect(c, x - 2, y, 4, 4, HM.glow, D, 0.8);
  rect(c, x - 2, y - 1, 4, 1.4, HM.iron);
}

/** tor: dwie szyny z podkładami od (x0,y0) do (x1,y1) */
function track(c: Ctx, x0: number, y0: number, x1: number, y1: number): void {
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 4));
  const dx = (x1 - x0) / n, dy = (y1 - y0) / n;
  const len = Math.hypot(dx, dy) || 1;
  const px = (-dy / len) * 2.6, py = (dx / len) * 2.6;
  for (let k = 0; k <= n; k++) {
    const x = x0 + dx * k, y = y0 + dy * k;
    line(c, x - px * 1.5, y - py * 1.5, x + px * 1.5, y + py * 1.5, HM.woodD, 1.8, 'butt');
  }
  for (const s of [-1, 1]) line(c, x0 + px * s, y0 + py * s, x1 + px * s, y1 + py * s, HM.ironL, 1, 'butt');
}

/** wózek górniczy (hunt) bokiem: x środek, y szyna; z urobkiem albo pusty */
function minecart(c: Ctx, x: number, y: number, load: boolean): void {
  if (load) {
    oval(c, x, y - 8, 6, 3.4, ORE_C.dark, D, 0, Math.PI * 2, 0.8);
    lump(c, x - 2.5, y - 9, 2);
    lump(c, x + 2, y - 9.5, 2);
    stone(c, x + 4, y - 8, 1.4, 2);
  }
  poly(c, [x - 7, y - 8, x + 7, y - 8, x + 6, y - 2, x - 6, y - 2], HM.wood, D, 1.2);
  rect(c, x - 6, y - 7, 2, 4, HM.woodLL);
  line(c, x - 6.5, y - 5, x + 6.5, y - 5, HM.iron, 1.2, 'butt');
  for (const wx of [x - 3.5, x + 3.5]) {
    circle(c, wx, y - 1, 2, HM.iron, D, 0.8);
    rect(c, wx - 0.6, y - 1.6, 1.2, 1.2, HM.ironL);
  }
}

/** taczka z urobkiem: koło z przodu, rączki w lewo */
function barrow(c: Ctx, x: number, y: number, load: boolean): void {
  if (load) { lump(c, x + 1.5, y - 7, 2); stone(c, x + 4.5, y - 6.4, 1.4, 2); }
  poly(c, [x - 2, y - 6, x + 8, y - 6, x + 7, y - 2, x - 1, y - 2], HM.woodL, D, 1);
  line(c, x - 1, y - 4, x - 8, y - 2, HM.woodD, 1.6);
  line(c, x, y - 2, x, y, HM.woodD, 1.4);
  circle(c, x + 7, y - 1.5, 2.2, HM.woodD, D, 0.8);
}

/** kilof oparty o skałę */
function pick(c: Ctx, x: number, y: number): void {
  line(c, x, y, x + 3, y - 11, D, 2.4);
  line(c, x, y, x + 3, y - 11, HM.woodLL, 1.2);
  line(c, x - 1.5, y - 11.5, x + 7.5, y - 10, D, 2.8);
  line(c, x - 1.5, y - 11.5, x + 7.5, y - 10, HM.ironL, 1.4);
}

/** stos stojaków obudowy (okrąglaki czołem) */
function timbers(c: Ctx, x: number, y: number, cols = 3, rows = 2): void {
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < cols - (r % 2); k++) circle(c, x + k * 4 + (r % 2) * 2, y - r * 3.4, 2, '#c49a6c', D, 0.8);
}

/** kosz z rudą */
function basket(c: Ctx, x: number, y: number): void {
  poly(c, [x - 3.5, y - 6, x + 3.5, y - 6, x + 2.6, y, x - 2.6, y], HM.straw, D, 0.9);
  line(c, x - 3, y - 3, x + 3, y - 3, HM.strawD, 1, 'butt');
  lump(c, x - 1.2, y - 6.6, 1.6);
  lump(c, x + 1.6, y - 6.8, 1.4);
}

/** koło ze szprychami (kołowrót, koło linowe); `turn`: obrót krzyża szprych */
export function spokedWheel(c: Ctx, x: number, y: number, r: number, turn = 0): void {
  circle(c, x, y, r, 'rgba(0,0,0,0)', D, 3.6);
  circle(c, x, y, r, 'rgba(0,0,0,0)', HM.woodLL, 2);
  for (let k = 0; k < 2; k++) {
    const a = turn + (k * Math.PI) / 2;
    const dx = Math.cos(a) * (r - 1), dy = Math.sin(a) * (r - 1);
    line(c, x - dx, y - dy, x + dx, y + dy, D, 2.6, 'butt');
    line(c, x - dx, y - dy, x + dx, y + dy, HM.woodL, 1.3, 'butt');
  }
  circle(c, x, y, 2, HM.iron, D, 0.8);
}

/** sztandar Gwarectwa: płachta w barwie właściciela z pyrlikiem i żelazkiem */
function guildBanner(c: Ctx, x: number, base: number, h: number, color: string): void {
  line(c, x, base, x, base - h, D, 2.8, 'butt');
  line(c, x, base, x, base - h, HM.woodL, 1.4, 'butt');
  line(c, x - 1, base - h + 2, x + 11, base - h + 2, D, 2.2, 'butt');
  poly(c, [x + 1, base - h + 3, x + 11, base - h + 3, x + 11, base - h + 16, x + 6, base - h + 13, x + 1, base - h + 16], color, D, 1);
  hammers(c, x + 6, base - h + 8.5, '#f4ead0', 0.9);
}

/** pyrlik i żelazko: skrzyżowane młotki górnicze */
export function hammers(c: Ctx, x: number, y: number, col: string, k = 1): void {
  line(c, x - 3 * k, y + 3 * k, x + 3 * k, y - 3 * k, col, 1.2 * k, 'butt');
  line(c, x + 3 * k, y + 3 * k, x - 3 * k, y - 3 * k, col, 1.2 * k, 'butt');
  rect(c, x + 1.4 * k, y - 4.6 * k, 3 * k, 2 * k, col);
  rect(c, x - 4.4 * k, y - 4.6 * k, 3 * k, 2 * k, col);
}

/** płonna skała przed wylotem (stała część bryły; urobek leży osobno na hałdzie) */
function spoil(c: Ctx, x: number, y: number, rx: number): void {
  oval(c, x, y, rx, rx * 0.5, R[1], D, Math.PI, Math.PI * 2, 1);
  rect(c, x - rx, y - 1, rx * 2, 1.4, R[1]);
  stone(c, x - rx * 0.4, y - rx * 0.32, 1.8, 3);
  stone(c, x + rx * 0.35, y - rx * 0.22, 1.5, 2);
}

// ------------------------------------------------------------ poziomy

/** Kopalnia: sztolnia w obudowie z belek wykuta u stóp turni, z latarnią, taczką i kilofem */
function adit1(c: Ctx, color: string): void {
  const by = MINE_CANVAS[1].base;
  oval(c, 25, by - 1, 20, 4.6, 'rgba(10,10,20,0.32)');
  crag(c, 13, by - 2, 17, 20, -2);
  crag(c, 35, by - 2, 16, 22, 2);
  crag(c, 24, by, 26, 30, -1);
  footing(c, 5, 43, by);
  vein(c, 33, by - 21, 37, by - 15);
  vein(c, 8, by - 13, 11, by - 9);
  adit(c, 17, 29, by, 15);
  lantern(c, 31.5, by - 14);
  pennant(c, 23, by - 28, color, 6, D);
  spoil(c, 39, by + 1, 6);
  pick(c, 34, by + 1);
  barrow(c, 11, by + 3, true);
}

/** Kopalnia Szybowa: obmurowany wylot z torem i wózkiem, kołowrót nad szybem i sortownia pod skałą */
function shaft2(c: Ctx, color: string): void {
  const by = MINE_CANVAS[2].base;
  oval(c, 33, by - 1, 28, 5.6, 'rgba(10,10,20,0.32)');
  crag(c, 12, by - 2, 16, 26, -1);
  crag(c, 49, by - 3, 21, 30, 2);
  crag(c, 31, by - 1, 24, 38, 1);
  crag(c, 20, by, 20, 28, -2);
  footing(c, 4, 60, by);
  vein(c, 35, by - 30, 40, by - 23);
  vein(c, 7, by - 21, 10, by - 16);
  vein(c, 50, by - 21, 54, by - 15);
  // sortownia: daszek z desek na słupach, kosze z rudą
  rect(c, 4, by - 13, 10, 12, '#3a2a1c');
  for (const x of [4.5, 13.5]) beam(c, x, by, x, by - 14, 2.4);
  poly(c, [2, by - 13, 16, by - 13, 14, by - 19, 3, by - 18], HM.woodD, D, 1);
  for (let x = 4; x < 15; x += 3) line(c, x, by - 18, x - 0.5, by - 13.5, shade(HM.woodD, -0.3), 1, 'butt');
  basket(c, 7, by);
  basket(c, 11.5, by + 1);
  // wylot w obmurzu, latarnia, tor z wózkiem
  adit(c, 18, 28, by, 17, true);
  lantern(c, 31, by - 18);
  track(c, 23, by, 40, by + 5);
  minecart(c, 33, by + 4, true);
  // kołowrót: kozioł z kołem nad cembrowiną szybu, lina w głąb
  const w = MINE_WHEEL[2]!;
  rect(c, 42, by - 7, 16, 7, HM.woodD, D, 1);
  rect(c, 44, by - 7, 12, 3, DARK);
  line(c, 42, by - 3, 58, by - 3, shade(HM.woodD, -0.35), 1, 'butt');
  beam(c, 43, by - 6, w.x, w.y, 3.2);
  beam(c, 57, by - 6, w.x, w.y, 3.2);
  beam(c, 45.5, by - 14, 54.5, by - 14, 2.4);
  line(c, w.x + w.r - 1, w.y + 1, w.x + w.r - 2, by - 6, '#e8e0c4', 1);
  spokedWheel(c, w.x, w.y, w.r);
  pennant(c, w.x + 1, w.y - w.r - 1, color, 8, D);
  timbers(c, 46, by + 4, 3, 2);
}

/** Głęboki Szyb: wieża szybowa z kołem linowym nad cembrowiną, cechownia z kamienia, obmurowany wylot i zasyp */
function deep3(c: Ctx, color: string): void {
  const by = MINE_CANVAS[3].base;
  oval(c, 33, by - 1, 29, 6, 'rgba(10,10,20,0.32)');
  crag(c, 12, by - 8, 20, 34, -1);
  crag(c, 30, by - 6, 26, 48, 1);
  crag(c, 52, by - 6, 20, 36, 2);
  crag(c, 41, by - 2, 18, 30, -1);
  footing(c, 4, 60, by - 4);
  vein(c, 32, by - 40, 37, by - 32);
  vein(c, 10, by - 30, 13, by - 25);
  vein(c, 52, by - 30, 55, by - 24);
  // cechownia: kamienna hala z dachówką, oświetlone okna, komin z dymem
  const h0 = 4, h1 = 25, eave = by - 18, base = by;
  rect(c, h0, eave, h1 - h0, base - eave, HM.stone, D, 1.2);
  rect(c, h0 + 1, eave + 1, 3, base - eave - 2, HM.stoneL);
  for (let y = eave + 5; y < base - 1; y += 5) line(c, h0 + 4, y, h1 - 1, y, HM.stoneD, 1, 'butt');
  rect(c, 13, base - 9, 6, 9, HM.woodD, D, 0.9);
  for (const x of [7, 21]) { rect(c, x - 2, eave + 4, 4, 4, HM.glow, D, 0.7); line(c, x, eave + 4, x, eave + 8, HM.woodD, 0.8, 'butt'); }
  tiledRoof(c, h0, h1, eave, eave - 11, 2);
  rect(c, 18, eave - 15, 4, 6, HM.stoneD, D, 0.9);
  oval(c, 21, eave - 18, 3, 2, 'rgba(214,210,200,0.6)');
  guildBanner(c, h0 + 4, eave - 2, 18, color);
  // obmurowany wylot sztolni i tory do zasypu
  adit(c, 28, 38, by, 15, true);
  lantern(c, 40, by - 15);
  track(c, 33, by, 52, by + 4);
  minecart(c, 43, by + 3, true);
  // zasyp: drewniany kosz na nogach z rudą
  for (const x of [53, 60]) beam(c, x, by + 4, x, by - 4, 2.4);
  poly(c, [51, by - 10, 62, by - 10, 60, by - 3, 53, by - 3], HM.wood, D, 1.2);
  line(c, 52, by - 6, 61, by - 6, HM.iron, 1, 'butt');
  oval(c, 56.5, by - 11, 5.5, 2.6, ORE_C.dark, D, 0, Math.PI * 2, 0.8);
  lump(c, 55, by - 12, 2);
  lump(c, 58.5, by - 12.4, 1.8);
  // wieża szybowa: dwa stojaki z zastrzałami i koło linowe pod daszkiem
  const w = MINE_WHEEL[3]!;
  rect(c, 41, by - 10, 15, 9, HM.stone, D, 1.2);
  rect(c, 43, by - 10, 11, 3, DARK);
  beam(c, 43, by - 9, w.x - 3, w.y + 2, 3.4);
  beam(c, 54, by - 9, w.x + 3, w.y + 2, 3.4);
  for (const y of [by - 24, by - 38]) {
    const k = (by - 9 - y) / (by - 9 - w.y - 2);
    beam(c, lerp(43, w.x - 3, k), y, lerp(54, w.x + 3, k), y, 2.2);
  }
  beam(c, 45, by - 24, 51, by - 38, 1.8);
  beam(c, 52, by - 24, 46, by - 38, 1.8);
  line(c, w.x + w.r - 1, w.y + 1, w.x + w.r - 2, by - 10, '#e8e0c4', 1);
  line(c, w.x - w.r + 1, w.y + 1, 25, eave - 6, '#e8e0c4', 1);
  poly(c, [w.x - w.r - 3, w.y - 2, w.x, w.y - w.r - 6, w.x + w.r + 3, w.y - 2], HM.roof, D, 1.2);
  poly(c, [w.x - w.r - 3, w.y - 2, w.x, w.y - w.r - 6, w.x - 1, w.y - 2], HM.roofL);
  spokedWheel(c, w.x, w.y, w.r);
  timbers(c, 7, by + 4, 3, 2);
}

/** bryła kopalni danego poziomu na płótnie MINE_CANVAS */
export function humanMine(c: Ctx, tier: number, color: string): void {
  if (tier >= 3) deep3(c, color);
  else if (tier === 2) shaft2(c, color);
  else adit1(c, color);
}

// ------------------------------------------------------------ elementy dokładane przez renderer

/** płótno hałdy urobku: 40×30, podstawa (20,25) */
export const HEAP_CANVAS = { w: 40, h: 30, base: 25 } as const;

/** hałda urobku na placu kopalni; etap 1–4 rośnie z zapełnieniem */
export function drawMineHeap(c: Ctx, stage: number): void {
  const x = 20, y = HEAP_CANVAS.base;
  const rx = [0, 6, 8, 11, 13][stage] ?? 13, ry = [0, 4, 6, 8, 10][stage] ?? 10;
  oval(c, x + 1, y, rx + 1, Math.max(2, ry * 0.35), 'rgba(10,10,20,0.3)');
  // bryła: ciemna podstawa, rdzawy stok, jaśniejszy lewy bok w słońcu
  oval(c, x, y, rx, ry, ORE_C.dark, D, Math.PI, Math.PI * 2, 1.2);
  rect(c, x - rx, y - 1, rx * 2, 1.4, ORE_C.dark);
  oval(c, x - 1, y - 1, rx - 2, ry - 2, ORE_C.rust, undefined, Math.PI, Math.PI * 2);
  oval(c, x - rx * 0.35, y - ry * 0.45, rx * 0.4, ry * 0.4, ORE_C.bright);
  // bryły rudy i kamienie płonne na stoku
  const spots: [number, number, 'l' | 's'][] = [[-0.55, -0.3, 's'], [0.1, -0.7, 'l'], [0.5, -0.35, 'l'], [-0.15, -0.35, 's'], [0.75, -0.15, 's'], [-0.4, -0.65, 'l']];
  for (const [dx, dy, kind] of spots.slice(0, 2 + stage)) {
    if (kind === 'l') lump(c, x + dx * rx, y + dy * ry, 2);
    else stone(c, x + dx * rx, y + dy * ry, 1.6, 2);
  }
  rect(c, x - 2, y - ry + 2, 2, 2, ORE_C.glow);
  if (stage >= 3) rect(c, x + rx * 0.35, y - ry * 0.6, 2, 2, ORE_C.ironL);
  lump(c, x - rx - 1, y - 1, 1.6);
}

/** płótno górnika z wózkiem albo taczką: 36×30, podstawa (15,25); patrzy w prawo */
export const HAULER_CANVAS = { w: 36, h: 30, base: 25 } as const;

/** górnik pchający wózek (tory, poziom 2–3) albo taczkę (poziom 1); `step` zmienia krok */
export function drawHauler(c: Ctx, kind: 'cart' | 'barrow', load: boolean, step: boolean): void {
  const y = HAULER_CANVAS.base, x = 9;
  oval(c, 15, y, 10, 2, 'rgba(10,10,20,0.28)');
  if (kind === 'cart') minecart(c, 20, y + 0.5, load);
  else barrow(c, 18, y + 0.5, load);
  // górnik: nogi w kroku, skórzany kubrak, kaptur z lampką, ręce na wózku
  const a = step ? 3 : 1, b = step ? 0 : 2;
  rect(c, x - a, y - 6, 2, 6, '#3c3128', D, 0.8);
  rect(c, x + b, y - 6, 2, 6, '#4c3e32', D, 0.8);
  poly(c, [x - 3, y - 6, x + 4, y - 6, x + 3, y - 14, x - 2, y - 14], '#a07a4c', D, 1);
  rect(c, x - 2, y - 13, 2, 6, '#c49a6c');
  line(c, x + 2, y - 12, x + 7, y - 9, D, 2.6);
  line(c, x + 2, y - 12, x + 7, y - 9, '#a07a4c', 1.4);
  rect(c, x - 2, y - 18, 5, 4, '#e8c19a', D, 0.8);
  poly(c, [x - 3, y - 17, x + 4, y - 17, x + 3, y - 21, x - 2, y - 21], '#5a4636', D, 0.8);
  rect(c, x + 2, y - 20, 2, 2, HM.glow);
}

/** bok płótna koła o promieniu r (środek koła w środku płótna) */
export const wheelCanvas = (r: number) => 2 * r + 8;

/** płótno koła (kołowrót, koło linowe); klatki obracają krzyż szprych o 30° */
export function drawWheelFrame(c: Ctx, r: number, frame: number): void {
  spokedWheel(c, r + 4, r + 4, r, (frame * Math.PI) / 6);
}

// ------------------------------------------------------------ złoże

/** płótno złoża na mapie: 44×36, podstawa (22,29) */
export const DEPOSIT_CANVAS = { w: 44, h: 36, base: 29 } as const;

/** odsłonięta żyła rudy na wzgórzu: dwie niskie skałki z rdzawymi pasami i połyskiem żelaza; bogata jest wyższa */
export function drawDeposit(c: Ctx, rich: boolean): void {
  const x = 22, y = DEPOSIT_CANVAS.base;
  const k = rich ? 1.2 : 1;
  oval(c, x + 1, y - 0.5, 15 * k, 3.4, 'rgba(10,10,20,0.28)');
  crag(c, x - 6 * k, y, 14 * k, 14 * k, -1);
  crag(c, x + 5 * k, y, 16 * k, 18 * k, 1);
  vein(c, x - 9 * k, y - 4, x - 5 * k, y - 9 * k);
  vein(c, x + 2 * k, y - 4, x + 7 * k, y - 12 * k);
  if (rich) {
    vein(c, x + 9, y - 3, x + 12, y - 9);
    rect(c, x + 4, y - 17, 2, 2, ORE_C.ironL);
  }
  // urobek osypany u stóp
  lump(c, x - 14 * k, y - 1, 1.8);
  lump(c, x + 14 * k, y - 0.6, 1.6);
  stone(c, x - 4, y + 1.5, 1.6, 3);
  lump(c, x + 6, y + 2, 1.5);
  if (rich) { lump(c, x - 9, y + 2, 1.6); lump(c, x + 16, y - 3, 1.4); }
}
