// Mały malarz pikseli dla interfejsu: wiersze znaków + paleta → obraz PNG (data URL).
// Ikony i ramki są zapisane tekstem, tak jak proceduralna grafika świata, i rysowane raz przy starcie.

/** wspólna paleta interfejsu wyprowadzona z oprawy osad Ludzi: ciemne drewno, wapień, latarnie, mgła, Esencja */
export const PAL: Record<string, string> = {
  k: '#160f0b', // obrys (ciemny brąz jak w grafice świata)
  K: '#2a2028', // głęboki cień chłodny
  w: '#3a2614', W: '#6b4a2c', v: '#a87c4c', V: '#c49a6c', // drewno
  s: '#3e3d46', S: '#6e6c75', t: '#9d9aa2', // kamień
  L: '#c9bf9f', l: '#ebe2c6', x: '#fff6e0', // wapień, płótno, biel
  g: '#9c7420', G: '#ddb84c', y: '#f8e39a', // zboże, złoto
  e: '#4f3796', E: '#9f82ee', q: '#e4d8ff', // Esencja
  m: '#3f6f80', M: '#8fcbe0', n: '#dff4fa', // mgła
  a: '#9a5518', A: '#f2a541', h: '#ffdc94', // latarnia, bursztyn
  r: '#6e2216', R: '#d0563f', o: '#f29a7a', // zagrożenie
  f: '#3d6428', F: '#86b85a', j: '#c3e08e', // zieleń
  b: '#46586a', B: '#8ea4b6', c: '#d4e2ea', // stal
  p: '#c08a5e', P: '#e8c19a', // skóra
  u: '#5b2a4a', U: '#a8508a', // grzybnia
  z: '#7a1f1f', Z: '#b33a2c', // sztandar
  i: '#6e5022', d: '#b88a3e', D: '#e2c27a', // mosiądz okuć
};

const cache = new Map<string, string>();

/** obraz z wierszy znaków; `.` i spacja są przezroczyste */
export function paint(rows: readonly string[], pal: Record<string, string> = PAL, scale = 1): string {
  const key = `${scale}|${rows.join('/')}|${Object.entries(pal).map(([k, v]) => k + v).join('')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const c = canvas.getContext('2d')!;
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const col = pal[ch];
      if (!col) return;
      c.fillStyle = col;
      c.fillRect(x * scale, y * scale, scale, scale);
    });
  });
  const url = canvas.toDataURL('image/png');
  cache.set(key, url);
  return url;
}

/** siatka do rysowania procedurą (ramki, przyciski) */
export class Grid {
  readonly cells: string[][];
  constructor(readonly w: number, readonly h: number, fill = '.') {
    this.cells = Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
  }
  set(x: number, y: number, ch: string): this {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.cells[y][x] = ch;
    return this;
  }
  rect(x: number, y: number, w: number, h: number, ch: string): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, ch);
    return this;
  }
  /** obwódka prostokąta o grubości 1 */
  ring(x: number, y: number, w: number, h: number, top: string, left = top, bottom = top, right = left): this {
    for (let i = x; i < x + w; i++) { this.set(i, y, top); this.set(i, y + h - 1, bottom); }
    for (let j = y + 1; j < y + h - 1; j++) { this.set(x, j, left); this.set(x + w - 1, j, right); }
    return this;
  }
  stamp(rows: readonly string[], x: number, y: number): this {
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.' && ch !== ' ') this.set(x + i, y + j, ch); }));
    return this;
  }
  mirrorX(rows: readonly string[]): string[] { return rows.map((r) => [...r].reverse().join('')); }
  get rows(): string[] { return this.cells.map((r) => r.join('')); }
}

export const flipX = (rows: readonly string[]) => rows.map((r) => [...r].reverse().join(''));
export const flipY = (rows: readonly string[]) => [...rows].reverse();
