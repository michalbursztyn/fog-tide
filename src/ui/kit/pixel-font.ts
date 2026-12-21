// Pikselowy krój interfejsu: wersaliki, cyfry i znaki pomocnicze z pełnymi polskimi literami.
// Glify są zapisane tekstem (#/.), a przy starcie budujemy z nich mały font TrueType
// (FontFace z ArrayBuffer), więc repozytorium nie przechowuje binarnych plików fontu.
// Siatka: wersalik 6 px, nad nim 3 px na akcenty, pod linią bazową 2 px na ogonki.
// Jeden piksel glifu = 100 jednostek, em = 1100: font-size = 11 × piksel interfejsu.

const PX = 100;
const ASCENT = 9;
const DESCENT = 2;
export const PIXEL_FONT_EM = ASCENT + DESCENT;
export const PIXEL_FONT_FAMILY = 'Przyplyw Pixel';

interface Glyph { rows: string[]; below?: number }

/** akcenty nad wersalikiem (wiersze 8 i 7; wiersz 6 to odstęp) */
const ACUTE5 = ['...#.', '..#..', '.....'];
const DOT5 = ['.....', '..#..', '.....'];

const G: Record<string, Glyph> = {
  A: { rows: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#'] },
  B: { rows: ['####.', '#...#', '####.', '#...#', '#...#', '####.'] },
  C: { rows: ['.####', '#....', '#....', '#....', '#....', '.####'] },
  D: { rows: ['####.', '#...#', '#...#', '#...#', '#...#', '####.'] },
  E: { rows: ['####', '#...', '###.', '#...', '#...', '####'] },
  F: { rows: ['####', '#...', '###.', '#...', '#...', '#...'] },
  G: { rows: ['.####', '#....', '#.###', '#...#', '#...#', '.###.'] },
  H: { rows: ['#...#', '#...#', '#####', '#...#', '#...#', '#...#'] },
  I: { rows: ['###', '.#.', '.#.', '.#.', '.#.', '###'] },
  J: { rows: ['...#', '...#', '...#', '...#', '#..#', '.##.'] },
  K: { rows: ['#...#', '#..#.', '##...', '#.#..', '#..#.', '#...#'] },
  L: { rows: ['#...', '#...', '#...', '#...', '#...', '####'] },
  M: { rows: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#'] },
  N: { rows: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'] },
  O: { rows: ['.###.', '#...#', '#...#', '#...#', '#...#', '.###.'] },
  P: { rows: ['####.', '#...#', '#...#', '####.', '#....', '#....'] },
  Q: { rows: ['.###.', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'] },
  R: { rows: ['####.', '#...#', '#...#', '####.', '#..#.', '#...#'] },
  S: { rows: ['.####', '#....', '.###.', '....#', '....#', '####.'] },
  T: { rows: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..'] },
  U: { rows: ['#...#', '#...#', '#...#', '#...#', '#...#', '.###.'] },
  V: { rows: ['#...#', '#...#', '#...#', '.#.#.', '.#.#.', '..#..'] },
  W: { rows: ['#...#', '#...#', '#...#', '#.#.#', '##.##', '#...#'] },
  X: { rows: ['#...#', '.#.#.', '..#..', '..#..', '.#.#.', '#...#'] },
  Y: { rows: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..'] },
  Z: { rows: ['#####', '...#.', '..#..', '.#...', '#....', '#####'] },
  'Ą': { rows: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '...#.', '....#'], below: 2 },
  'Ć': { rows: [...ACUTE5, '.####', '#....', '#....', '#....', '#....', '.####'] },
  'Ę': { rows: ['####', '#...', '###.', '#...', '#...', '####', '..#.', '...#'], below: 2 },
  'Ł': { rows: ['.#...', '.#...', '.##..', '##...', '.#...', '.####'] },
  'Ń': { rows: [...ACUTE5, '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'] },
  'Ó': { rows: [...ACUTE5, '.###.', '#...#', '#...#', '#...#', '#...#', '.###.'] },
  'Ś': { rows: [...ACUTE5, '.####', '#....', '.###.', '....#', '....#', '####.'] },
  'Ź': { rows: [...ACUTE5, '#####', '...#.', '..#..', '.#...', '#....', '#####'] },
  'Ż': { rows: [...DOT5, '#####', '...#.', '..#..', '.#...', '#....', '#####'] },
  '0': { rows: ['.##.', '#..#', '#.##', '##.#', '#..#', '.##.'] },
  '1': { rows: ['..#.', '.##.', '..#.', '..#.', '..#.', '.###'] },
  '2': { rows: ['.##.', '#..#', '...#', '..#.', '.#..', '####'] },
  '3': { rows: ['###.', '...#', '.##.', '...#', '...#', '###.'] },
  '4': { rows: ['#..#', '#..#', '#..#', '####', '...#', '...#'] },
  '5': { rows: ['####', '#...', '###.', '...#', '...#', '###.'] },
  '6': { rows: ['.##.', '#...', '###.', '#..#', '#..#', '.##.'] },
  '7': { rows: ['####', '...#', '..#.', '..#.', '.#..', '.#..'] },
  '8': { rows: ['.##.', '#..#', '.##.', '#..#', '#..#', '.##.'] },
  '9': { rows: ['.##.', '#..#', '#..#', '.###', '...#', '.##.'] },
  '.': { rows: ['#'] },
  ',': { rows: ['#', '#'], below: 1 },
  ':': { rows: ['.', '#', '.', '.', '#', '.'] },
  ';': { rows: ['.', '#', '.', '.', '#', '#'] },
  '!': { rows: ['#', '#', '#', '#', '.', '#'] },
  '?': { rows: ['.##.', '#..#', '..#.', '.#..', '....', '.#..'] },
  '-': { rows: ['###'] },
  '−': { rows: ['###'] },
  '–': { rows: ['####'] },
  '+': { rows: ['.#.', '###', '.#.'] },
  '×': { rows: ['#.#', '.#.', '#.#'] },
  '=': { rows: ['###', '...', '###'] },
  '/': { rows: ['..#', '..#', '.#.', '.#.', '#..', '#..'] },
  '%': { rows: ['##..#', '##.#.', '..#..', '.#...', '#..##', '...##'] },
  '(': { rows: ['.#', '#.', '#.', '#.', '#.', '.#'] },
  ')': { rows: ['#.', '.#', '.#', '.#', '.#', '#.'] },
  "'": { rows: ['#', '#', '.', '.', '.', '.'] },
  '"': { rows: ['#.#', '#.#', '...', '...', '...', '...'] },
  '·': { rows: ['#'] },
  '…': { rows: ['#.#.#'] },
  '★': { rows: ['..#..', '..#..', '#####', '.###.', '.#.#.', '#...#'] },
  '◆': { rows: ['..#..', '.###.', '#####', '.###.', '..#..'] },
  '▲': { rows: ['..#..', '.###.', '#####'] },
  '▼': { rows: ['#####', '.###.', '..#..'] },
  '→': { rows: ['...#.', '#####', '...#.'] },
  '←': { rows: ['.#...', '#####', '.#...'] },
  '↑': { rows: ['.#.', '###', '#.#', '.#.', '.#.', '.#.'] },
  '↓': { rows: ['.#.', '.#.', '.#.', '#.#', '###', '.#.'] },
  '[': { rows: ['##', '#.', '#.', '#.', '#.', '##'] },
  ']': { rows: ['##', '.#', '.#', '.#', '.#', '##'] },
  '#': { rows: ['.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.....'] },
  '&': { rows: ['.##..', '#..#.', '.##..', '#..#.', '#...#', '.###.'] },
  '_': { rows: ['####'], below: 1 },
};

/** wysokość glifu ponad linią bazową dla znaków niższych niż wersalik */
const LIFT: Record<string, number> = { '-': 2, '−': 2, '–': 2, '+': 1, '×': 1, '=': 1, '·': 2, '▲': 1, '▼': 1, '→': 1, '←': 1 };

type Pt = [number, number];

/** kontury zamknięte z pikseli: krawędzie niewspólne łączone w pętle (zewnętrzne zgodnie z ruchem wskazówek) */
function outline(rows: string[], below: number, lift: number): Pt[][] {
  const h = rows.length;
  const filled = new Set<string>();
  rows.forEach((row, r) => [...row].forEach((ch, x) => { if (ch === '#') filled.add(`${x},${h - 1 - r - below + lift}`); }));
  const edges = new Map<string, Pt[]>();
  const add = (a: Pt, b: Pt) => {
    const back = `${b[0]},${b[1]}>${a[0]},${a[1]}`;
    if (edges.has(back)) { edges.delete(back); return; }
    edges.set(`${a[0]},${a[1]}>${b[0]},${b[1]}`, [a, b]);
  };
  for (const key of filled) {
    const [x, y] = key.split(',').map(Number);
    // y w górę: (x,y) → (x,y+1) → (x+1,y+1) → (x+1,y) → (x,y) to obieg zgodny z ruchem wskazówek
    add([x, y], [x, y + 1]); add([x, y + 1], [x + 1, y + 1]); add([x + 1, y + 1], [x + 1, y]); add([x + 1, y], [x, y]);
  }
  const from = new Map<string, Pt[][]>();
  for (const e of edges.values()) { const k = `${e[0][0]},${e[0][1]}`; from.set(k, [...(from.get(k) ?? []), e]); }
  const loops: Pt[][] = [];
  const used = new Set<Pt[]>();
  for (const start of edges.values()) {
    if (used.has(start)) continue;
    const loop: Pt[] = [];
    let e = start;
    while (!used.has(e)) {
      used.add(e); loop.push(e[0]);
      const options = (from.get(`${e[1][0]},${e[1][1]}`) ?? []).filter(o => !used.has(o));
      if (!options.length) break;
      // przy styku po przekątnej skręcamy w prawo: piksele stykające się rogiem tworzą osobne kontury
      const dx = e[1][0] - e[0][0], dy = e[1][1] - e[0][1];
      options.sort((a, b) => turn(dx, dy, a) - turn(dx, dy, b));
      e = options[0];
    }
    // scalenie współliniowych odcinków
    const pts = loop.filter((p, i) => {
      const a = loop[(i - 1 + loop.length) % loop.length], b = loop[(i + 1) % loop.length];
      return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) !== 0;
    });
    loops.push(pts);
  }
  return loops;
}
const turn = (dx: number, dy: number, e: Pt[]) => {
  const ex = e[1][0] - e[0][0], ey = e[1][1] - e[0][1];
  return (dx * ey - dy * ex) * 2 - (dx * ex + dy * ey); // prawo < prosto < lewo (oś y w górę)
};

class Bytes {
  private parts: number[] = [];
  u8(v: number) { this.parts.push(v & 255); return this; }
  u16(v: number) { return this.u8(v >> 8).u8(v); }
  i16(v: number) { return this.u16(v < 0 ? v + 65536 : v); }
  u32(v: number) { return this.u16(Math.floor(v / 65536) & 65535).u16(v & 65535); }
  tag(t: string) { for (const c of t) this.u8(c.charCodeAt(0)); return this; }
  raw(b: number[]) { this.parts.push(...b); return this; }
  pad() { while (this.parts.length % 4) this.u8(0); return this; }
  get length() { return this.parts.length; }
  get bytes() { return this.parts; }
}

/** buduje font TrueType z glifów; zwraca bajty gotowe do FontFace */
export function buildPixelFont(): ArrayBuffer {
  const chars = Object.keys(G);
  const glyphs: { data: number[]; advance: number; xMin: number; xMax: number; yMin: number; yMax: number; points: number; contours: number }[] = [];
  const box = (w: number, h: number) => outline(Array.from({ length: h }, (_, r) => (r === 0 || r === h - 1 ? '#'.repeat(w) : `#${'.'.repeat(w - 2)}#`)), 0, 0);
  const encode = (loops: Pt[][], advance: number) => {
    const b = new Bytes();
    const all = loops.flat();
    const xs = all.map(p => p[0] * PX), ys = all.map(p => p[1] * PX);
    const g = { advance: advance * PX, xMin: all.length ? Math.min(...xs) : 0, xMax: all.length ? Math.max(...xs) : 0, yMin: all.length ? Math.min(...ys) : 0, yMax: all.length ? Math.max(...ys) : 0, points: all.length, contours: loops.length, data: [] as number[] };
    if (!loops.length) return g;
    b.i16(loops.length).i16(g.xMin).i16(g.yMin).i16(g.xMax).i16(g.yMax);
    let end = -1;
    for (const l of loops) { end += l.length; b.u16(end); }
    b.u16(0);
    for (let i = 0; i < all.length; i++) b.u8(1);
    let px = 0, py = 0;
    for (const p of all) { b.i16(p[0] * PX - px); px = p[0] * PX; }
    for (const p of all) { b.i16(p[1] * PX - py); py = p[1] * PX; }
    g.data = b.pad().bytes;
    return g;
  };
  glyphs.push(encode(box(4, 6), 5)); // .notdef
  glyphs.push(encode([], 3)); // spacja
  for (const ch of chars) {
    const gl = G[ch];
    const width = Math.max(...gl.rows.map(r => r.length));
    glyphs.push(encode(outline(gl.rows, gl.below ?? 0, LIFT[ch] ?? 0), width + 1));
  }
  // mapa znaków: wielkie i małe litery wskazują ten sam glif
  const map = new Map<number, number>([[32, 1], [160, 1]]);
  chars.forEach((ch, i) => {
    map.set(ch.codePointAt(0)!, i + 2);
    const lower = ch.toLocaleLowerCase('pl');
    if (lower !== ch) map.set(lower.codePointAt(0)!, i + 2);
  });
  map.set(0x2009, 1); map.set(0x202f, 1);
  const codes = [...map.keys()].sort((a, b) => a - b);

  const tables: Record<string, Bytes> = {};
  const n = glyphs.length;
  const upm = (ASCENT + DESCENT) * PX;
  const xMin = Math.min(...glyphs.map(g => g.xMin)), xMax = Math.max(...glyphs.map(g => g.xMax));
  const yMin = Math.min(...glyphs.map(g => g.yMin)), yMax = Math.max(...glyphs.map(g => g.yMax));
  const maxAdv = Math.max(...glyphs.map(g => g.advance));

  const glyf = new Bytes(), loca = new Bytes();
  for (const g of glyphs) { loca.u32(glyf.length); glyf.raw(g.data); }
  loca.u32(glyf.length);
  tables.glyf = glyf; tables.loca = loca;

  tables.head = new Bytes().u32(0x00010000).u32(0x00010000).u32(0).u32(0x5f0f3cf5).u16(0x000b).u16(upm)
    .u32(0).u32(0).u32(0).u32(0).i16(xMin).i16(yMin).i16(xMax).i16(yMax).u16(0).u16(8).i16(2).i16(1).i16(0);
  tables.hhea = new Bytes().u32(0x00010000).i16(ASCENT * PX).i16(-DESCENT * PX).i16(0).u16(maxAdv).i16(0).i16(0).i16(xMax)
    .i16(1).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).u16(n);
  tables.maxp = new Bytes().u32(0x00010000).u16(n).u16(Math.max(...glyphs.map(g => g.points))).u16(Math.max(...glyphs.map(g => g.contours)))
    .u16(0).u16(0).u16(2).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0);
  const hmtx = new Bytes();
  for (const g of glyphs) hmtx.u16(g.advance).i16(g.xMin);
  tables.hmtx = hmtx;
  const os2 = new Bytes().u16(4).i16(Math.round(maxAdv * 0.8)).u16(400).u16(5).u16(0)
    .i16(650).i16(600).i16(0).i16(140).i16(650).i16(600).i16(0).i16(480).i16(100).i16(300)
    .i16(0).raw(new Array(10).fill(0)).u32((0b111 | 2 ** 31) >>> 0).u32(0b110000000100000).u32(0).u32(0).tag('PMGL').u16(0x00c0)
    .u16(codes[0]).u16(Math.min(0xffff, codes.at(-1)!)).i16(ASCENT * PX).i16(-DESCENT * PX).i16(0)
    .u16(ASCENT * PX).u16(DESCENT * PX).u32(0b11).u32(0).i16(6 * PX).i16(6 * PX).u16(0).u16(32).u16(1);
  tables['OS/2'] = os2;
  tables.post = new Bytes().u32(0x00030000).u32(0).i16(-150).i16(PX).u32(0).u32(0).u32(0).u32(0).u32(0);

  // cmap: format 4, jeden segment na każdy ciągły zakres
  const segs: { start: number; end: number; delta: number }[] = [];
  for (const c of codes) {
    const gid = map.get(c)!;
    const last = segs.at(-1);
    if (last && c === last.end + 1 && gid === map.get(last.end)! + 1) last.end = c;
    else segs.push({ start: c, end: c, delta: (gid - c + 65536) % 65536 });
  }
  segs.push({ start: 0xffff, end: 0xffff, delta: 1 });
  const segX2 = segs.length * 2;
  const search = 2 ** Math.floor(Math.log2(segs.length)) * 2;
  const sub = new Bytes().u16(4).u16(16 + segs.length * 8).u16(0).u16(segX2).u16(search).u16(Math.log2(search / 2)).u16(segX2 - search);
  for (const s of segs) sub.u16(s.end);
  sub.u16(0);
  for (const s of segs) sub.u16(s.start);
  for (const s of segs) sub.u16(s.delta);
  for (let i = 0; i < segs.length; i++) sub.u16(0);
  tables.cmap = new Bytes().u16(0).u16(1).u16(3).u16(1).u32(12).raw(sub.bytes);

  const names: [number, string][] = [[1, PIXEL_FONT_FAMILY], [2, 'Regular'], [3, `${PIXEL_FONT_FAMILY} Regular`], [4, PIXEL_FONT_FAMILY], [6, 'PrzyplywPixel-Regular']];
  const strings = new Bytes();
  const name = new Bytes().u16(0).u16(names.length).u16(6 + names.length * 12);
  for (const [id, text] of names) {
    const start = strings.length;
    for (const ch of text) strings.u16(ch.charCodeAt(0));
    name.u16(3).u16(1).u16(0x409).u16(id).u16(strings.length - start).u16(start);
  }
  tables.name = name.raw(strings.bytes);

  const order = ['OS/2', 'cmap', 'glyf', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'name', 'post'];
  const out = new Bytes();
  const sr = 2 ** Math.floor(Math.log2(order.length)) * 16;
  out.u32(0x00010000).u16(order.length).u16(sr).u16(Math.log2(sr / 16)).u16(order.length * 16 - sr);
  let offset = 12 + order.length * 16;
  const body = new Bytes();
  for (const tag of order) {
    const t = tables[tag];
    const len = t.length;
    t.pad();
    let sum = 0;
    for (let i = 0; i < t.bytes.length; i += 4) sum = (sum + ((t.bytes[i] << 24) | (t.bytes[i + 1] << 16) | (t.bytes[i + 2] << 8) | t.bytes[i + 3])) >>> 0;
    out.tag(tag).u32(sum).u32(offset).u32(len);
    body.raw(t.bytes);
    offset += t.bytes.length;
  }
  return new Uint8Array([...out.bytes, ...body.bytes]).buffer;
}

let loaded: Promise<void> | null = null;
/** rejestruje krój w dokumencie (raz); tekst przed załadowaniem używa kroju zastępczego */
export function installPixelFont(): Promise<void> {
  if (loaded) return loaded;
  loaded = (async () => {
    try {
      const face = new FontFace(PIXEL_FONT_FAMILY, buildPixelFont(), { style: 'normal', weight: '400', display: 'block' });
      await face.load();
      document.fonts.add(face);
    } catch (e) {
      console.warn('Krój pikselowy niedostępny', e);
    }
  })();
  return loaded;
}
