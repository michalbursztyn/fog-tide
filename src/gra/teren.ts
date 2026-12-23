// Pytania, które gra zadaje mapie: czy tu równo, ile drzew, gdzie skała, którędy dojść.
import { G, Kolejka, N, lin, pole, type Punkt, type Swiat } from '../mapa/swiat';
import type { Rozsyp } from '../mapa/rozsyp';
import { noise } from '../mapa/szum';

/** Te rodzaje roślin liczą się drwalowi jako drzewo. */
export const DRZEWA = new Set([
  'brzoza', 'grusza', 'wierzba', 'swierk', 'sosna', 'olcha', 'wierzbaChora', 'spruchnialy',
  'krzywaSosna', 'modrzew', 'limba', 'zgliszcze', 'akacja', 'dab', 'jablon',
]);
const KOSZYK = 8;
const KOSZY = N / KOSZYK;

/** Schody na skalnej ścianie: od dolnego do górnego końca. */
export interface Schody { dol: Punkt; gora: Punkt; yDol: number; yGora: number; dlugosc: number; kat: number }

/** Koszt dojścia z jednego miejsca do każdego pola i poprzednie pole na drodze. */
export interface Dojscia { koszt: Float64Array; skad: Int32Array; start: number }

export class Teren {
  readonly drzewa: Punkt[];
  private readonly kosze: number[][] = Array.from({ length: KOSZY * KOSZY }, () => []);
  private readonly wysokosc = new Float32Array(N * N);
  private readonly trud = new Float32Array(N * N);
  /** Gdzie da się przejść: teren mapy i postawione schody. */
  readonly chodliwe: Uint8Array;
  private readonly naSchodach = new Map<number, Schody>();

  constructor(readonly swiat: Swiat, sztuki: Rozsyp['sztuki']) {
    this.chodliwe = swiat.chodliwe.slice();
    this.drzewa = [...sztuki].flatMap(([id, lista]) => (DRZEWA.has(id) ? lista.map(({ x, z }) => ({ x, z })) : []));
    this.drzewa.forEach((d, i) => this.kosze[((d.z / KOSZYK) | 0) * KOSZY + ((d.x / KOSZYK) | 0)].push(i));
    for (let z = 0; z < N; z++) {
      for (let x = 0; x < N; x++) {
        const i = z * N + x;
        this.wysokosc[i] = swiat.wys(x + 0.5, z + 0.5);
        this.trud[i] = 1 + noise(x / 6, z / 6, swiat.seed + 99) * 0.4 + (this.woda(x + 0.5, z + 0.5) > 0 ? 1.6 : 0) + (swiat.krawedz[i] < 2.5 ? 0.3 : 0) - Math.min(0.3, swiat.szlak[i] * 0.3);
      }
    }
  }

  poziom(x: number, z: number): number { return this.swiat.poziom[pole(x, z)]; }
  /** Najniższy i najwyższy punkt pod budynkiem; różnicę zakrywa podmurówka. */
  zakres(x: number, z: number, r: number): [number, number] {
    let min = 1e9, max = -1e9;
    for (let b = -r; b <= r; b += r / 3) {
      for (let a = -r; a <= r; a += r / 3) {
        if (Math.hypot(a, b) > r * 1.05) continue;
        const y = this.swiat.wys(x + a, z + b);
        min = Math.min(min, y); max = Math.max(max, y);
      }
    }
    return [min, max];
  }

  /** Głębokość wody; ujemna albo zero, gdy sucho. */
  woda(x: number, z: number): number {
    const lustro = lin(this.swiat.wodaH, x * 2, z * 2, G, 0);
    return lustro > -50 ? lustro - this.swiat.wys(x, z) : -9;
  }

  /** Numery drzew w kole. */
  drzewaW(x: number, z: number, r: number): number[] {
    const out: number[] = [];
    const od = (v: number) => Math.max(0, ((v - r) / KOSZYK) | 0), po = (v: number) => Math.min(KOSZY - 1, ((v + r) / KOSZYK) | 0);
    for (let b = od(z); b <= po(z); b++) {
      for (let a = od(x); a <= po(x); a++) {
        for (const i of this.kosze[b * KOSZY + a]) if (Math.hypot(this.drzewa[i].x - x, this.drzewa[i].z - z) <= r) out.push(i);
      }
    }
    return out;
  }

  /** Dlaczego nie da się postawić budynku o promieniu r; null, gdy się da. `brodzi` to głębokość wody, która nie przeszkadza. */
  przeszkoda(x: number, z: number, r: number, spadek: number, brodzi = 0): string | null {
    if (x < r + 2 || z < r + 2 || x > N - r - 2 || z > N - r - 2) return 'Za blisko krańca mapy';
    for (let b = -r; b <= r; b += r / 3) {
      for (let a = -r; a <= r; a += r / 3) if (Math.hypot(a, b) <= r * 1.05 && this.woda(x + a, z + b) > (brodzi || -0.05)) return 'Za mokro';
    }
    const [min, max] = this.zakres(x, z, r);
    if (max - min > spadek) return 'Za stromo';
    const znak = this.swiat.znaki.find((p) => Math.hypot(p.x - x, p.z - z) < Math.min(p.r, 9) + r);
    return znak ? 'Tego miejsca lepiej nie ruszać' : null;
  }

  /** Najbliższe pole, po którym da się iść. */
  najblizsze(x: number, z: number, max = 9): number {
    let best = -1, d0 = 1e9;
    for (let b = -max; b <= max; b++) {
      for (let a = -max; a <= max; a++) {
        const d = a * a + b * b, i = pole(x + a, z + b);
        if (d < d0 && this.chodliwe[i]) { d0 = d; best = i; }
      }
    }
    return best;
  }

  /** Wysokość, na której stoi się na danym polu: na schodach ich stopień, dalej ziemia. */
  private wys(i: number): number {
    const s = this.naSchodach.get(i);
    return s ? stopien(s, (i % N) + 0.5, ((i / N) | 0) + 0.5) : this.wysokosc[i];
  }
  /** Wysokość pod stopami idącego człowieka. */
  podNogami(x: number, z: number): number {
    const s = this.naSchodach.get(pole(x, z)), y = this.swiat.wys(x, z);
    return s ? Math.max(y, stopien(s, x, z)) : y;
  }

  /** Schody najbliżej wskazanego miejsca albo powód, dla którego nie da się ich tu postawić. */
  schody(x: number, z: number): Schody | string {
    const { sdf, wys } = this.swiat;
    let k = 0, d = 6;
    for (let q = 1; q <= 4; q++) { const v = Math.abs(lin(sdf[q], x, z)); if (v < d) { d = v; k = q; } }
    if (!k) return 'Schody stawia się na skalnej ścianie';
    // Prostopadle do krawędzi, w stronę wyższego tarasu
    let nx = lin(sdf[k], x + 1.5, z) - lin(sdf[k], x - 1.5, z), nz = lin(sdf[k], x, z + 1.5) - lin(sdf[k], x, z - 1.5);
    const l = Math.hypot(nx, nz) || 1, od = lin(sdf[k], x, z);
    nx /= l; nz /= l;
    const na = (t: number): Punkt => ({ x: x + nx * (t - od), z: z + nz * (t - od) }), y = (t: number) => { const p = na(t); return wys(p.x, p.z); };
    let tg = -2.5;
    while (tg < 5 && !(Math.abs(y(tg + 1) - y(tg)) < 0.5 && y(tg) - y(-4) > 2)) tg += 0.25;
    if (tg >= 5) return 'Tu nie ma na co wchodzić';
    tg += 0.7;
    let td = tg - 2;
    while (td > tg - 11 && tg - td < (y(tg) - y(td)) * 0.95) td -= 0.25;
    const gora = na(tg), dol = na(td), yGora = y(tg), yDol = y(td);
    if (yGora - yDol < 2) return 'Tu nie ma na co wchodzić';
    if (yGora - yDol > 9.5 || td <= tg - 11) return 'Za wysoka ściana';
    if (Math.min(dol.x, dol.z, gora.x, gora.z) < 4 || Math.max(dol.x, dol.z, gora.x, gora.z) > N - 4) return 'Za blisko krańca mapy';
    if (this.woda(dol.x, dol.z) > 0.2) return 'Za mokro';
    if (this.najblizsze(dol.x, dol.z, 1) < 0 || this.najblizsze(gora.x, gora.z, 1) < 0) return 'Za stromo';
    return { dol, gora, yDol, yGora, dlugosc: tg - td, kat: Math.atan2(nz, nx) };
  }
  /** Ustawia przejścia na nowo: teren mapy i wszystkie gotowe schody. */
  otworz(schody: Schody[]): void {
    this.chodliwe.set(this.swiat.chodliwe);
    this.naSchodach.clear();
    for (const s of schody) {
      const nx = Math.cos(s.kat), nz = Math.sin(s.kat);
      for (let t = -0.8; t <= s.dlugosc + 0.8; t += 0.3) {
        for (const b of [-0.6, 0, 0.6]) {
          const i = pole(s.dol.x + nx * t - nz * b, s.dol.z + nz * t + nx * b);
          this.chodliwe[i] = 1; this.naSchodach.set(i, s);
        }
      }
    }
  }

  dojscia(x: number, z: number): Dojscia {
    const koszt = new Float64Array(N * N).fill(Infinity), skad = new Int32Array(N * N).fill(-1);
    const start = this.najblizsze(x, z), kol = new Kolejka();
    if (start < 0) return { koszt, skad, start };
    koszt[start] = 0; kol.push(0, start);
    while (kol.n) {
      const i = kol.pop(), c = kol.koszt;
      if (c > koszt[i]) continue;
      const px = i % N, pz = (i / N) | 0;
      for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
          const X = px + a, Z = pz + b;
          if ((!a && !b) || X < 2 || Z < 2 || X > N - 3 || Z > N - 3) continue;
          const j = Z * N + X;
          if (!this.chodliwe[j]) continue;
          const skok = Math.abs(this.wys(j) - this.wys(i));
          if (skok > 1.7) continue; // na schody wchodzi się końcami, nie z boku
          const g = c + Math.hypot(a, b) * (this.trud[j] + skok * 1.2);
          if (g < koszt[j]) { koszt[j] = g; skad[j] = i; kol.push(g, j); }
        }
      }
    }
    return { koszt, skad, start };
  }

  /** Wygładzona droga od początku dojść do celu; pusta, gdy nie da się dojść. */
  droga(d: Dojscia, x: number, z: number): Punkt[] {
    const cel = this.najblizsze(x, z);
    if (cel < 0 || !Number.isFinite(d.koszt[cel])) return [];
    const surowa: Punkt[] = [];
    for (let i = cel; i >= 0; i = d.skad[i]) surowa.push({ x: (i % N) + 0.5, z: ((i / N) | 0) + 0.5 });
    surowa.reverse();
    return surowa
      .map((_, i) => {
        const okno = surowa.slice(Math.max(0, i - 3), i + 4);
        return { x: okno.reduce((s, p) => s + p.x, 0) / okno.length, z: okno.reduce((s, p) => s + p.z, 0) / okno.length };
      })
      .filter((_, i, a) => i % 2 === 0 || i === a.length - 1);
  }
}

/** Wysokość stopnia schodów w danym punkcie. */
function stopien(s: Schody, x: number, z: number): number {
  const t = ((x - s.dol.x) * Math.cos(s.kat) + (z - s.dol.z) * Math.sin(s.kat)) / s.dlugosc;
  return s.yDol + (s.yGora - s.yDol) * Math.min(1, Math.max(0, t));
}
/** Odległość punktu od odcinka schodów. */
export function odSchodow(s: Schody, x: number, z: number): number {
  const t = Math.min(s.dlugosc, Math.max(0, (x - s.dol.x) * Math.cos(s.kat) + (z - s.dol.z) * Math.sin(s.kat)));
  return Math.hypot(x - s.dol.x - Math.cos(s.kat) * t, z - s.dol.z - Math.sin(s.kat) * t);
}

export const dlugosc = (d: Punkt[]) => d.reduce((s, p, i) => (i ? s + Math.hypot(p.x - d[i - 1].x, p.z - d[i - 1].z) : 0), 0);
/** Punkt na drodze po przejściu danej odległości i kierunek marszu. */
export function naDrodze(d: Punkt[], ile: number): { x: number; z: number; kat: number } {
  let zostalo = Math.max(0, ile);
  for (let i = 1; i < d.length; i++) {
    const a = d[i - 1], b = d[i], l = Math.hypot(b.x - a.x, b.z - a.z);
    if (zostalo <= l || i === d.length - 1) {
      const t = l ? Math.min(1, zostalo / l) : 0;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, kat: Math.atan2(b.z - a.z, b.x - a.x) };
    }
    zostalo -= l;
  }
  return { x: d[0]?.x ?? 0, z: d[0]?.z ?? 0, kat: 0 };
}
