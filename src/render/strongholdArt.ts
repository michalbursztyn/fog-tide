// Opuszczona Strażnica: kamienna wieża z resztkami murów, rysowana tym samym sposobem co mury i wieże
// Ludzi (wektor w pełnej skali, potem pixelCanvas z ciemnym konturem), w ich materiale kamienia.
// Ruina: urwany szczyt, wyłom, mech i rumowisko. Obsadzona: nadbudowany ganek z blankami, dach z gontu,
// proporzec i palisada w wyłomach. Bez dostępu do stanu: tekstura zależy tylko od koloru załogi.
type Ctx = CanvasRenderingContext2D;
type Point = readonly [number, number];

/**
 * Płótno w jednostkach świata; środek podstawy wieży leży w (baseX, baseY). Rysunek jest w skali SCALE
 * względem wieży gracza: stara kamienna wieża jest wyraźnie większa, a jej mury sięgają ponad dwa pola w bok.
 */
export const STRONGHOLD_CANVAS = { width: 164, height: 152, baseX: 82, baseY: 124 } as const;
const SCALE = 1.5;
/** tekstura po pixelCanvas: połowa rozmiaru płótna + ramka konturu */
export const STRONGHOLD_TEXELS = { w: Math.ceil(STRONGHOLD_CANVAS.width / 2) + 2, h: Math.ceil(STRONGHOLD_CANVAS.height / 2) + 2 };
export const STRONGHOLD_ROOT = 1 + STRONGHOLD_CANVAS.baseY / 2;

const K = { dark: '#3b3530', base: '#77705f', face: '#a29a85', top: '#cdc5aa', high: '#ebe2c6', joint: '#8b8473', old: '#938e78', moss: '#56704f', mossLight: '#87985f', wood: '#8a6240', woodDark: '#5a3f2a', roof: '#6a4d3a', roofDark: '#4e3829' };

function poly(c: Ctx, points: readonly Point[], fill: string, outline?: string): void {
  c.beginPath(); c.moveTo(...points[0]);
  for (const p of points.slice(1)) c.lineTo(...p);
  c.closePath(); c.fillStyle = fill; c.fill();
  if (outline) { c.strokeStyle = outline; c.lineWidth = 1; c.stroke(); }
}
function line(c: Ctx, a: Point, b: Point, color: string, width = 1): void {
  c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.stroke();
}
function oval(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string): void {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = fill; c.fill();
}
function tint(color: string, light: number): string {
  const n = parseInt(color.slice(1), 16);
  const ch = (shift: number) => { const v = (n >> shift) & 255; return Math.round(light > 0 ? v + (255 - v) * light : v * (1 + light)); };
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

/** kamienny blok: lico, ocieniony bok i jasny wierzch (jak słupki murów Ludzi) */
function block(c: Ctx, x: number, y: number, w: number, h: number, depth = 3, face = K.face): void {
  poly(c, [[x, y], [x, y - h], [x + w, y - h], [x + w, y]], face, K.dark);
  poly(c, [[x + w * 0.7, y], [x + w * 0.7, y - h], [x + w, y - h], [x + w, y]], K.base);
  poly(c, [[x, y - h], [x + depth * 0.6, y - h - depth], [x + w + depth * 0.6, y - h - depth], [x + w, y - h]], K.top, K.dark);
  line(c, [x + 1, y - h - 0.4], [x + w - 1, y - h - 0.4], K.high);
}

/**
 * Odcinek starego muru biegnący w bok od wieży: lico o wysokości z listy (urwane korony, wyrwy),
 * w obsadzonej Strażnicy wyrwy zamyka drewniana palisada.
 */
function wallRun(c: Ctx, x0: number, x1: number, y: number, heights: readonly number[], held: boolean, color: string): void {
  const dir = Math.sign(x1 - x0), step = Math.abs(x1 - x0) / heights.length;
  heights.forEach((h, k) => {
    const a = x0 + dir * k * step, b = a + dir * step;
    const left = Math.min(a, b), w = Math.abs(b - a);
    if (h <= 0) {
      if (held) {
        // palisada z zaostrzonych pali w wyłomie
        for (let px = left + 0.8; px < left + w - 0.4; px += 2.2) {
          poly(c, [[px - 0.9, y], [px - 0.9, y - 7], [px, y - 9], [px + 0.9, y - 7], [px + 0.9, y]], K.wood, K.dark);
          line(c, [px - 0.4, y - 1], [px - 0.4, y - 7], '#a87c52');
        }
        line(c, [left, y - 5], [left + w, y - 5], K.woodDark);
      } else {
        // rumowisko w wyłomie
        block(c, left + 0.5, y + 1, w * 0.45, 2.5, 2, K.old);
        block(c, left + w * 0.5, y + 2, w * 0.4, 2, 2, K.old);
      }
      return;
    }
    if (!held) {
      // urwana korona: postrzępiona krawędź, pęknięcie i spoina w połowie lica
      const drop = k % 2 ? 2.5 : 1.2;
      const top: Point[] = [[left, y - h], [left + w * 0.3, y - h + 1.5], [left + w * 0.55, y - h - 0.8], [left + w, y - h + drop]];
      poly(c, [[left, y], ...top, [left + w, y]], K.face, K.dark);
      poly(c, [[left + w * 0.7, y], [left + w * 0.7, y - h + 0.6], [left + w, y - h + drop], [left + w, y]], K.base);
      for (let i = 0; i < top.length - 1; i++) line(c, top[i], top[i + 1], K.high);
      line(c, [left + 0.5, y - h * 0.45], [left + w * 0.7, y - h * 0.45], K.joint);
      line(c, [left + w * 0.45, y - h + 2], [left + w * 0.35, y - h * 0.4], K.dark);
    } else {
      poly(c, [[left, y], [left, y - h], [left + w, y - h], [left + w, y]], K.face, K.dark);
      line(c, [left + 0.5, y - h * 0.5], [left + w - 0.5, y - h * 0.5], K.joint);
      poly(c, [[left, y - h], [left + 2, y - h - 3], [left + w + 2, y - h - 3], [left + w, y - h]], K.top, K.dark);
      line(c, [left + 1, y - h - 0.4], [left + w - 1, y - h - 0.4], K.high);
    }
    if (held && h >= 6) {
      // pas w kolorze załogi pod koroną naprawionego odcinka
      line(c, [left + 0.5, y - h + 1.5], [left + w - 0.5, y - h + 1.5], tint(color, -0.05), 1.2);
    }
    if (!held && k % 2 === 0) { oval(c, left + w * 0.4, y - 1, 2.2, 1.2, K.moss); oval(c, left + w * 0.4 - 0.8, y - 1.4, 1, 0.6, K.mossLight); }
  });
}

/** Strażnica w ruinie (held=false) albo obsadzona przez frakcję o kolorze `color`. */
export function drawStronghold(c: Ctx, held: boolean, color = '#f2a541'): void {
  c.save();
  c.translate(STRONGHOLD_CANVAS.baseX, STRONGHOLD_CANVAS.baseY);
  c.scale(SCALE, SCALE);
  // cień i ubite podwórze z rozrzuconymi płytami bruku
  oval(c, 4, 6, 50, 12, 'rgba(21,26,32,0.22)');
  oval(c, 0, 4, 32, 8, 'rgba(129,118,88,0.5)');
  for (const [x, y, w] of [[-28, 6, 4], [-21, 9, 3], [-12, 11, 4], [9, 11, 3], [18, 9, 4], [27, 6, 3], [-30, 1, 3], [30, 2, 3], [-6, 13, 3], [3, 14, 2]] as const) {
    poly(c, [[x, y], [x + w, y - 0.6], [x + w + 0.8, y + 1.4], [x + 0.6, y + 1.8]], held ? '#b9b19a' : '#a7a18b');
  }
  // tylny mur: krótki odcinek na północ, za wieżą
  wallRun(c, -4, 30, -12, held ? [7, 6, 0, 7, 5] : [7, 4, 0, 6, 3], held, color);
  // wieża: cokół, kwadratowy trzon z jasną lewą i ocienioną prawą stroną
  poly(c, [[-16, 4], [-16, -1], [-12, -5], [12, -5], [16, -1], [16, 4], [12, 8], [-12, 8]], K.base, K.dark);
  poly(c, [[-16, -1], [-12, -5], [12, -5], [16, -1], [12, 3], [-12, 3]], K.top);
  const crown: Point[] = held
    ? [[-12, -44], [12, -44]]
    : [[-12, -40], [-9, -44], [-6, -39], [-2, -42], [1, -35], [5, -37], [8, -30], [12, -32]];
  poly(c, [[-12, 2], ...crown, [12, 2], [5, 4], [-5, 4]], K.face, K.dark);
  // ocieniona prawa ściana trzonu (podąża za urwaną koroną)
  const shadeTop = held ? -44 : -33;
  poly(c, [[5, 4], [5, held ? -44 : -36], [8, held ? -44 : -30], [12, shadeTop], [12, 2]], K.base);
  line(c, [-11, -1], [-11, held ? -43 : -39], K.high);
  // warstwy kamienia i przesunięte spoiny
  for (let y = -6, row = 0; y > (held ? -44 : -32); y -= 6, row++) {
    line(c, [-11.5, y], [11.5, y], K.joint);
    for (let x = row % 2 ? -8 : -4; x < 11; x += 8) line(c, [x, y], [x, y + 4], K.joint);
  }
  // strzelnice i drzwi
  poly(c, [[-3, -27], [0, -27], [0, -19], [-3, -19]], '#2b2925');
  poly(c, [[-9, -16], [-7, -16], [-7, -10], [-9, -10]], '#2b2925');
  if (held) {
    poly(c, [[-4.5, 3], [-4.5, -7], [0, -10.5], [4.5, -7], [4.5, 3.3]], '#4a3a2b', K.dark);
    line(c, [-2.5, -6], [-2.5, 2], K.woodDark); line(c, [2, -6], [2, 2], K.woodDark);
  } else {
    // pusty otwór drzwi i wyłom w ścianie z widocznym wnętrzem
    poly(c, [[-4.5, 3], [-4.5, -7], [0, -10.5], [4.5, -7], [4.5, 3.3]], '#1f1c1a', K.dark);
    poly(c, [[6, -22], [9, -27], [12, -24], [12, -15], [8, -14]], '#2a2622', K.dark);
    line(c, [-6, -31], [-3, -24], K.dark); line(c, [-3, -24], [-5, -18], K.dark);
    oval(c, -10, -38, 2.6, 1.4, K.moss); oval(c, -10.5, -38.6, 1.2, 0.7, K.mossLight);
    oval(c, 9, -29, 2, 1.1, K.moss);
    oval(c, -13, 2, 3, 1.4, K.moss); oval(c, 14, 3, 2.4, 1.2, K.moss);
  }
  if (held) {
    // ganek z blankami, nieco szerszy od trzonu; pas w kolorze załogi pod nim
    poly(c, [[-12.5, -43], [12.5, -43], [12.5, -41], [-12.5, -41]], tint(color, -0.05), K.dark);
    poly(c, [[-14, -43], [-14, -48], [14, -48], [14, -43]], K.face, K.dark);
    poly(c, [[-14, -48], [-10.5, -51.5], [10.5, -51.5], [14, -48], [10.5, -45.5], [-10.5, -45.5]], K.top, K.dark);
    for (const x of [-13, -7.4, -1.8, 3.8, 9.4]) {
      poly(c, [[x, -48], [x, -52], [x + 3.2, -52], [x + 3.2, -48]], K.face, K.dark);
      line(c, [x + 0.4, -51.5], [x + 2.8, -51.5], K.high);
    }
    // dach z gontu i proporzec załogi
    poly(c, [[-10, -50], [0, -66], [10, -50]], K.roof, K.dark);
    poly(c, [[0, -66], [10, -50], [3, -50]], K.roofDark);
    for (const y of [-54, -58, -62]) line(c, [-(66 + y) * 0.62, y], [(66 + y) * 0.62, y], '#7d5c44');
    line(c, [0, -66], [0, -80], K.dark, 1.4);
    poly(c, [[0.6, -80], [11, -77], [0.6, -73]], color, K.dark);
    line(c, [1.4, -78.5], [8, -77], tint(color, 0.35));
  }
  // boczne mury: lewy dłuższy, prawy krótszy, z urwanymi koronami (w obsadzonej: zamknięte palisadą)
  wallRun(c, -16, -50, 6, held ? [7, 7, 0, 7, 6, 0] : [9, 6, 0, 8, 3, 0], held, color);
  wallRun(c, 16, 44, 7, held ? [7, 0, 7, 6] : [7, 0, 5, 2], held, color);
  // rumowisko przy podstawie
  if (!held) {
    block(c, 14, 10, 4, 3, 2, K.old);
    block(c, 19, 12, 3, 2, 2, K.old);
    block(c, -22, 12, 4, 2.5, 2, K.old);
    block(c, -8, 14, 3, 2, 2, K.old);
  } else {
    // skrzynie i ognisko załogi
    block(c, -24, 13, 4, 3, 2, '#9b7652');
    oval(c, 22, 13, 3, 1.4, '#3b3530');
    poly(c, [[20.5, 13], [22, 9], [23.5, 13]], '#d98b45');
    line(c, [22, 12.5], [22, 10], '#f6d48a');
  }
  c.restore();
}
