import { cos, exp, hypot, kw, sin } from './liczby';
import { fbm, hash, mix, noise, ramp } from './szum';

/** Bok mapy w polach. Siatka wysokości jest dwa razy gęstsza. */
export const N = 384;
export const G = N * 2 + 1;
/** Wysokości pięciu poziomów. Mgła zalewa je po kolei. */
export const POZIOMY = [0, 4.5, 10, 16.5, 24];
export const WODA = -0.4;

export const LEGI = 0, BOR = 1, TOPIEL = 2, WRZOS = 3, TURNIE = 4, POPIEL = 5, KOSCI = 6, POLANA = 7, BIOMOW = 8;
/** Dolina: najniższy taras i ziemia bliżej rzeki niż tyle metrów. Jesienią leży w niej mgła. */
export const NAD_RZEKA = 30;
export const wDolinie = (w: Pick<Swiat, 'poziom' | 'rzeka'>, i: number): boolean => w.poziom[i] === 0 || w.rzeka[i] < NAD_RZEKA;
export const NAZWY = ['Łęgi', 'Stary Bór', 'Topielisko', 'Wrzosowiska', 'Turnie', 'Popielisko', 'Kościska', 'Polana'];

export interface Punkt { x: number; z: number }
export interface Miejsce extends Punkt { r: number; biom: number; poziom: number; /** Jaka część okolicy nadaje się pod zabudowę, na wszystkich poziomach razem. */ wolne?: number }
export interface Podejscie extends Punkt { k: number; nx: number; nz: number; dl: number; szer: number }
export interface Swiat {
  seed: number; /** Polany dwóch graczy: zachodnia i wschodnia. */ starty: Miejsce[]; /** Dobre miejsca na kolejne osady: główny budynek stoi równo, reszta może się rozłożyć na kilku poziomach. */ osady: Miejsce[]; /** Mniejsze wolne miejsca pod lokacje. */ miejsca: Miejsce[]; /** Znak rozpoznawczy każdego biomu. */ znaki: Miejsce[]; /** Koszt marszu z Polany każdego gracza. */ marsz: Float64Array[]; podejscia: Podejscie[]; brody: Punkt[]; nurt: Punkt[];
  /** Pola N×N */ biom: Uint8Array; poziom: Uint8Array; krawedz: Float32Array; rzeka: Float32Array; szlak: Float32Array; chodliwe: Uint8Array;
  /** Siatki G×G co pół pola */ h: Float32Array; wodaH: Float32Array;
  /** Odległości ze znakiem do granicy poziomu k (dodatnie wyżej) */ sdf: Float32Array[];
  wys(x: number, z: number): number; biomAt(x: number, z: number): number;
}
/**
 * Mapy, na których się gra. Skrypt scripts/mapa.ts sprawdził 380 układów: czy obaj gracze mają podobnie blisko do ziemi,
 * terenów i środka mapy. Z najrówniejszych zostały te, na których w całych partiach botów (scripts/partie.ts, sześć do
 * ośmiu na mapę, plany zamieniane stronami) wygrywa raz Zachód, a raz Wschód. Na pierwszej uczy samouczek.
 */
export const UKLADY_GRY = [13, 312, 121, 137, 209, 342, 229, 191, 260, 320, 259, 12, 22, 103];
export const pole = (x: number, z: number) => Math.min(N - 1, Math.max(0, Math.floor(z))) * N + Math.min(N - 1, Math.max(0, Math.floor(x)));

/** Odczyt pola N×N między środkami pól. */
export function lin(a: ArrayLike<number>, x: number, z: number, n = N, off = 0.5): number {
  const u = Math.min(n - 1.001, Math.max(0, x - off)), v = Math.min(n - 1.001, Math.max(0, z - off)), xi = u | 0, zi = v | 0, fx = u - xi, fz = v - zi, i = zi * n + xi;
  return (a[i] * (1 - fx) + a[i + 1] * fx) * (1 - fz) + (a[i + n] * (1 - fx) + a[i + n + 1] * fx) * fz;
}

/** Dokładna odległość euklidesowa do najbliższego zaznaczonego pola (Felzenszwalb i Huttenlocher). */
function odleglosc(mask: (i: number) => boolean): Float32Array {
  const INF = 1e9, f = new Float64Array(N), d = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1), out = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) out[i] = mask(i) ? 0 : INF;
  const pass = (get: (q: number) => number, set: (q: number, w: number) => void) => {
    for (let q = 0; q < N; q++) f[q] = get(q);
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < N; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0; for (let q = 0; q < N; q++) { while (z[k + 1] < q) k++; d[q] = kw(q - v[k]) + f[v[k]]; }
    for (let q = 0; q < N; q++) set(q, d[q]);
  };
  for (let x = 0; x < N; x++) pass((q) => out[q * N + x], (q, w) => (out[q * N + x] = w));
  for (let y = 0; y < N; y++) pass((q) => out[y * N + q], (q, w) => (out[y * N + q] = w));
  for (let i = 0; i < N * N; i++) out[i] = Math.min(200, Math.sqrt(out[i]));
  return out;
}
function rozmyj(a: Float32Array, razy: number): Float32Array {
  let s = a; for (let r = 0; r < razy; r++) { const o = new Float32Array(N * N); for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { let t = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) t += s[Math.min(N - 1, Math.max(0, z + j)) * N + Math.min(N - 1, Math.max(0, x + i))] * (i ? 1 : 2) * (j ? 1 : 2); o[z * N + x] = t / 16; } s = o; }
  return s;
}
function grupy(level: Uint8Array): { id: Int32Array; ile: number[] } {
  const id = new Int32Array(N * N).fill(-1), ile: number[] = [], stos: number[] = [];
  for (let s = 0; s < N * N; s++) {
    if (id[s] >= 0) continue; const me = ile.length; let c = 0; id[s] = me; stos.push(s);
    while (stos.length) { const i = stos.pop()!, x = i % N, z = (i / N) | 0; c++; for (const [a, b] of [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) { if (a < 0 || b < 0 || a >= N || b >= N) continue; const j = b * N + a; if (id[j] < 0 && level[j] === level[i]) { id[j] = me; stos.push(j); } } }
    ile.push(c);
  }
  return { id, ile };
}

/** Kolejka, z której zawsze wychodzi najtańszy element. */
export class Kolejka {
  private k = new Float64Array(1 << 15); private v = new Int32Array(1 << 15); n = 0; koszt = 0;
  push(c: number, i: number): void {
    if (this.n === this.k.length) { const k = new Float64Array(this.n * 2), v = new Int32Array(this.n * 2); k.set(this.k); v.set(this.v); this.k = k; this.v = v; }
    const { k, v } = this; let p = this.n++; while (p) { const q = (p - 1) >> 1; if (k[q] <= c) break; k[p] = k[q]; v[p] = v[q]; p = q; } k[p] = c; v[p] = i;
  }
  pop(): number {
    const { k, v } = this, o = v[0]; this.koszt = k[0]; const n = --this.n; if (!n) return o; const c = k[n], i = v[n]; let p = 0;
    for (;;) { let q = 2 * p + 1; if (q >= n) break; if (q + 1 < n && k[q + 1] < k[q]) q++; if (k[q] >= c) break; k[p] = k[q]; v[p] = v[q]; p = q; } k[p] = c; v[p] = i; return o;
  }
}

/** Bieg rzeki: górne jezioro, trzy wodospady, zakola w Łęgach, ujście w Topielisku. Płynie między graczami. */
function bieg(seed: number, str: number): { x: number; z: number; t: number }[] {
  const j = (i: number, a: number) => (hash(i, 5, seed) - 0.5) * 2 * a, S = N / 2;
  const P = [[206, -12], [200, 34], [182, 70], [210, 108], [188, 146], [163, 190], [204, 230], [178, 266], [206, 304], [182, 338], [206, 372], [196, 402]].map(([x, z], i) => [S + (x - S) * str + j(i, i === 5 ? 3 : 9), z + (i && i !== 5 ? j(i + 30, 6) : 0)]);
  const out: { x: number; z: number; t: number }[] = [], n = P.length - 1;
  for (let s = 0; s <= 420; s++) {
    const f = (s / 420) * n, i = Math.min(n - 1, f | 0), t = f - i, p = (k: number) => P[Math.min(n, Math.max(0, k))], a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
    const cr = (q: number) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
    out.push({ x: cr(0), z: cr(1), t: s / 420 });
  }
  return out;
}
const PROG = [0.24, 0.4, 0.66]; // tu rzeka spada o poziom niżej
const profil = (t: number) => (t < PROG[0] ? 3.5 : t < PROG[1] ? 2.5 : t < PROG[2] ? 1.5 : 0.5);

export function stworz(seed: number): Swiat {
  // 1. Układ biomów pod dwóch graczy: Polany na zachodzie i wschodzie, każda z dwoma własnymi biomami obok.
  // Pośrodku, tak samo daleko dla obu, Łęgi z rzeką, góry na północy i bagno na południu.
  const jit = (i: number) => (hash(i, 77, seed) - 0.5) * 14, S = N / 2, str = hash(3, 3, seed) < 0.5 && seed !== 1 ? -1 : 1;
  const boki = [[74, 82], [78, 312], [N - 74, 82], [N - 78, 312]], kto = [BOR, WRZOS, POPIEL, KOSCI];
  if (seed !== 1) for (let i = 3; i > 0; i--) { const j = Math.floor(hash(i, 13, seed) * (i + 1)); [kto[i], kto[j]] = [kto[j], kto[i]]; }
  const srodki: { x: number; z: number; b: number; waga: number }[] = [{ x: S, z: 196, b: LEGI, waga: -6 }, { x: S, z: 354, b: TOPIEL, waga: 0 }, { x: S, z: 26, b: TURNIE, waga: 0 }, { x: 60, z: 198 + jit(20) * 0.6, b: POLANA, waga: 27 }, { x: N - 60, z: 198 + jit(21) * 0.6, b: POLANA, waga: 27 }];
  kto.forEach((b, i) => srodki.push({ x: boki[i][0] + jit(i), z: boki[i][1] + jit(i + 9), b, waga: 0 }));
  const znak: Punkt[] = []; for (const q of srodki) if (!znak[q.b]) znak[q.b] = { x: q.x, z: q.z };
  // Góry są o krok bliżej jednego gracza, bagno drugiego; lipa stoi na środku, tuż nad rzeką
  znak[LEGI] = { x: S - 5 * str, z: 192 }; znak[TOPIEL] = { x: S - 52 * str, z: 336 }; znak[TURNIE] = { x: S + 56 * str, z: 64 };
  const pol = [srodki[3], srodki[4]], PR = 30, tarasy = pol.map((p, k) => ({ x: p.x + (k ? -9 : 9), z: p.z - 25 })), niecki = pol.map((p, k) => ({ x: p.x + (k ? 13 : -13), z: p.z + 24 })); znak[POLANA] = { x: pol[0].x - 27, z: pol[0].z - 27 };
  const SC = [1, 1, 0.6, 1, 0.54, 1, 1, 1], ZR = [10, 13, 9, 11, 11, 10, 16, 5];

  const biom = new Uint8Array(N * N), rz = bieg(seed, str), rzeka = new Float32Array(N * N), rzT = new Float32Array(N * N); let L: Float32Array = new Float32Array(N * N); const w = new Float64Array(srodki.length);
  /** Biom i docelowy poziom w punkcie, przed doliną rzeki i wyrównaniem. */
  let pb = 0, pl = 0;
  const probka = (px: number, pz: number) => {
    const wx = px + (fbm(px / 44, pz / 44, seed + 3) - 0.5) * 54 + (noise(px / 6, pz / 6, seed + 6) - 0.5) * 7, wz = pz + (fbm(px / 44, pz / 44, seed + 13) - 0.5) * 54 + (noise(px / 6, pz / 6, seed + 16) - 0.5) * 7;
    let best = 1e9, bi = 0; for (let k = 0; k < srodki.length; k++) { const q = srodki[k], d = hypot((wx - q.x) * SC[q.b], wz - q.z) + q.waga; w[k] = d; if (d < best) { best = d; bi = q.b; } }
    // 2. Poziom docelowy każdego biomu; krótkie, wysokie fale dają dużo tarasów, ścian i dolin
    const f = (s: number, a: number, k: number) => (fbm(px / s, pz / s, seed + 100 + k * 7) - 0.5) * a; let sum = 0, l = 0;
    for (let k = 0; k < srodki.length; k++) {
      const u = exp(-(w[k] - best) / 8); if (u < 0.004) continue; let v = 0;
      switch (srodki[k].b) {
        case LEGI: v = 1.5 + f(36, 4.2, 0); break;
        case BOR: v = 2.45 + f(33, 4.6, 1); break;
        case TOPIEL: v = 0.42 + f(20, 3.7, 2); break;
        case WRZOS: v = 2.7 + f(38, 5, 3); break;
        case TURNIE: v = 3.35 + f(27, 4.6, 4) + ramp(74, 14, pz) * 1.5; break;
        case POPIEL: { const dk = hypot(px - znak[POPIEL].x + (noise(px / 7, pz / 7, seed + 41) - 0.5) * 5, pz - znak[POPIEL].z + (noise(px / 7, pz / 7, seed + 42) - 0.5) * 5); v = 2.55 + f(34, 3.6, 5) * ramp(16, 34, dk) + (dk < 11 ? -1.1 : 1.15 * ramp(24, 18, dk) * ramp(0.36, 0.46, noise(px / 11, pz / 11, seed + 43))); break; }
        case KOSCI: v = 1.45 + f(40, 1.4, 6) + 2.1 * ramp(0.555, 0.64, fbm(px / 17, pz / 17, seed + 160)); break;
        default: v = 1.5 + f(30, 2.6, 7);
      }
      sum += u; l += u * v;
    }
    pb = bi; pl = l / sum;
  };
  const doRzeki = (x: number, z: number) => { let m = 1e9; for (const q of rz) m = Math.min(m, kw(q.x - x) + kw(q.z - z)); return Math.sqrt(m); };
  // Znak stoi w głębi swojego biomu, jak najbliżej zaplanowanego miejsca i z dala od rzeki
  for (const b of [TOPIEL, TURNIE, BOR, WRZOS, POPIEL, KOSCI]) {
    const c = { ...znak[b] }; let naj = 1e9; const R = ZR[b] + 9;
    for (let dz = -36; dz <= 36; dz += 4) for (let dx = -36; dx <= 36; dx += 4) { const x = c.x + dx, z = c.z + dz, d = hypot(dx, dz); if (d >= naj || x < R || z < R || x > N - R || z > N - R || doRzeki(x, z) < ZR[b] + 13 || pol.some((p) => hypot(p.x - x, p.z - z) < PR + ZR[b] + 14)) continue; let ok = true; for (let a = 0; a < 10 && ok; a++) { probka(x + cos(a * 0.628) * R, z + sin(a * 0.628) * R); ok = pb === b; } if (ok) { naj = d; znak[b] = { x, z }; } }
  }
  // 3. Teren nie jest wyrównywany pod osady; wyjątkiem są suche wyspy na bagnie, po dwie z każdej strony
  const tereny: { x: number; z: number; r: number; b: number; l: number }[] = [], zP = znak.map((p, b) => ({ ...p, r: ZR[b] }));
  {
    const b = TOPIEL, srodkowy = true, ile = 4, R = 11; let mam = 0;
    for (let i = 0; i < 1500 && mam < ile; i++) {
      const luz = i < 700 ? 1 : 0.84, r = R * luz, x = r + 6 + hash(i, 700 + b, seed) * (N - 2 * r - 12), z = r + 6 + hash(i, 720 + b, seed) * (N - 2 * r - 12); if (srodkowy && x < S !== mam % 2 < 1) continue;
      if (zP.some((p) => hypot(p.x - x, p.z - z) < p.r + r + 7) || pol.some((p) => hypot(p.x - x, p.z - z) < PR + r + 12) || tereny.some((p) => hypot(p.x - x, p.z - z) < p.r + r + 9) || doRzeki(x, z) < r + 9) continue;
      let ok = true; for (let a = 0; a < 8 && ok; a++) { probka(x + cos(a * 0.785) * r * 0.92, z + sin(a * 0.785) * r * 0.92); ok = pb === b; } probka(x, z); if (!ok || pb !== b) continue;
      tereny.push({ x, z, r, b, l: 0.4 }); mam++;
    }
  }
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = z * N + x, px = x + 0.5, pz = z + 0.5; probka(px, pz); biom[i] = pb; let l = pl;
    // miejsce pod znak rozpoznawczy, wyspy na bagnie i środek Polany są płaskie; przy każdej Polanie jest taki sam wyższy taras i taka sama niecka
    for (let b = 0; b < BIOMOW; b++) if (b !== POPIEL && b !== POLANA) { const d = hypot(px - znak[b].x, pz - znak[b].z), k = ramp(23, 13, d); if (k > 0) l = mix(l, [1.5, 2.5, 0.4, 3.5, 3.5, 2.5, 1.5][b], k); }
    for (const t of tereny) { const d = hypot(px - t.x, pz - t.z); if (d < t.r + 10) l = mix(l, t.l, ramp(t.r + 10, t.r + 2, d)); }
    for (const p of pol) { const d = hypot(px - p.x, pz - p.z) + (noise(px / 11, pz / 11, seed + 52) - 0.5) * 9; if (d < 44) l = mix(l, 1.5, ramp(44, 30, d)); }
    for (const [lista, cel] of [[tarasy, 2.5], [niecki, 0.5]] as const) for (const p of lista) { const d = hypot(px - p.x, pz - p.z) + (noise(px / 7, pz / 7, seed + 53) - 0.5) * 7; if (d < 18) l = mix(l, cel, ramp(18, 12, d)); }
    // 4. Dolina rzeki
    let rd = 1e9, rt = 0; for (const q of rz) { const d = kw(q.x - px) + kw(q.z - pz); if (d < rd) { rd = d; rt = q.t; } } rd = Math.sqrt(rd); rzeka[i] = rd; rzT[i] = rt;
    l = mix(l, profil(rt), ramp(23, 10, rd + (noise(px / 8, pz / 8, seed + 51) - 0.5) * 6));
    L[i] = l;
  }
  L = rozmyj(L, 3); const poziom = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) poziom[i] = Math.min(4, Math.max(0, Math.floor(L[i])));
  // Drobne plamki poziomów znikają, zostają tylko czytelne płaskowyże
  for (let r = 0; r < 4; r++) {
    const g = grupy(poziom), glos = new Map<number, number[]>();
    for (let i = 0; i < N * N; i++) { if (g.ile[g.id[i]] >= (biom[i] === KOSCI ? 40 : 110)) continue; const x = i % N, z = (i / N) | 0, v = glos.get(g.id[i]) ?? [0, 0, 0, 0, 0]; for (const [a, b] of [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) if (a >= 0 && b >= 0 && a < N && b < N && g.id[b * N + a] !== g.id[i]) v[poziom[b * N + a]]++; glos.set(g.id[i], v); }
    if (!glos.size) break; for (let i = 0; i < N * N; i++) { const v = glos.get(g.id[i]); if (v) poziom[i] = v.indexOf(Math.max(...v)); }
  }
  // 5. Odległość od każdej krawędzi: z niej powstają równe ściany skalne i łagodne podejścia
  const sdf: Float32Array[] = [new Float32Array(N * N).fill(99)];
  for (let k = 1; k <= 4; k++) { const a = odleglosc((i) => poziom[i] < k), b = odleglosc((i) => poziom[i] >= k), s = new Float32Array(N * N); for (let i = 0; i < N * N; i++) s[i] = a[i] > 0 ? a[i] - 0.5 : 0.5 - b[i]; sdf[k] = rozmyj(s, 3); }
  const krawedz = new Float32Array(N * N); for (let i = 0; i < N * N; i++) { let m = 99; for (let k = 1; k <= 4; k++) m = Math.min(m, Math.abs(sdf[k][i])); krawedz[i] = m; }

  // 6. Podejścia: każda para sąsiednich płaskowyżów dostaje co najmniej jedno; na tarasy przy Polanach trzeba zbudować schody
  const podejscia: Podejscie[] = [], comp = grupy(poziom), pary = new Map<string, { i: number; k: number; s: number }[]>();
  for (let z = 7; z < N - 7; z++) for (let x = 7; x < N - 7; x++) {
    const i = z * N + x, k = poziom[i]; if (!k) continue;
    for (const j of [i - 1, i + 1, i - N, i + N]) if (poziom[j] === k - 1) {
      let s = 15; for (let q = 1; q <= 4; q++) if (q !== k) s = Math.min(s, Math.abs(sdf[q][i])); if (rzeka[i] < 11 || tarasy.some((t) => hypot(t.x - x, t.z - z) < 21)) break; if (tereny.some((t) => hypot(t.x - x, t.z - z) < t.r + 1)) s -= 7;
      const key = `${comp.id[i]}|${comp.id[j]}`; (pary.get(key) ?? pary.set(key, []).get(key)!).push({ i, k, s: s + hash(i, 4, seed) * 3 }); break;
    }
  }
  for (const [key, lista] of pary) {
    const [a, b] = key.split('|').map(Number); if (Math.min(comp.ile[a], comp.ile[b]) < 110) continue;
    lista.sort((p, q) => q.s - p.s); const mam: Podejscie[] = [], limit = Math.min(4, Math.ceil(lista.length / 55));
    for (const c of lista) {
      if (mam.length >= limit || (mam.length && c.s < 7)) break; const x = (c.i % N) + 0.5, z = ((c.i / N) | 0) + 0.5; if (podejscia.some((p) => hypot(p.x - x, p.z - z) < 24) && (mam.length || c.s > 9)) continue;
      const S = sdf[c.k]; let nx = lin(S, x + 2, z) - lin(S, x - 2, z), nz = lin(S, x, z + 2) - lin(S, x, z - 2); const l = hypot(nx, nz) || 1; nx /= l; nz /= l;
      const p = { x, z, k: c.k, nx, nz, dl: (POZIOMY[c.k] - POZIOMY[c.k - 1]) * 2.7, szer: 5 + hash(c.i, 9, seed) * 2 }; mam.push(p); podejscia.push(p);
    }
  }
  const lagodne = [0, 1, 2, 3, 4].map(() => new Float32Array(N * N));
  for (const p of podejscia) { const R = Math.ceil(p.dl / 2 + 9); for (let z = Math.max(0, (p.z | 0) - R); z < Math.min(N, p.z + R); z++) for (let x = Math.max(0, (p.x | 0) - R); x < Math.min(N, p.x + R); x++) { const dx = x + 0.5 - p.x, dz = z + 0.5 - p.z, n = Math.abs(dx * p.nx + dz * p.nz), t = Math.abs(dx * -p.nz + dz * p.nx); const v = ramp(p.szer + 3, p.szer - 0.5, t) * ramp(p.dl / 2 + 7, p.dl / 2 + 2, n), i = z * N + x; if (v > lagodne[p.k][i]) lagodne[p.k][i] = v; } }

  // 7. Wysokości co pół pola: skały poszarpane, płaskowyże prawie płaskie, koryto rzeki, kępy na bagnie
  const brody: Punkt[] = [0.18, 0.31, 0.445, 0.52, 0.6, 0.73, 0.82, 0.91].map((t) => rz[Math.round(t * 420)]).map(({ x, z }) => ({ x, z }));
  const h = new Float32Array(G * G), wodaH = new Float32Array(G * G).fill(-99), AMP = [0.55, 0.8, 1, 1.15, 0.9, 0.55, 0.4, 0.35];
  for (let gz = 0; gz < G; gz++) for (let gx = 0; gx < G; gx++) {
    const x = gx / 2, z = gz / 2, i = pole(x, z), b = biom[i], rd = lin(rzeka, x, z), rt = rzT[i]; let y = 0;
    const szarp = (noise(x / 1.7, z / 1.7, seed + 61) - 0.5) * 1.5 + (noise(x / 4.3, z / 4.3, seed + 62) - 0.5) * 2.6;
    for (let k = 1; k <= 4; k++) { const d = lin(sdf[k], x, z); if (d < -14) break; const r = lin(lagodne[k], x, z), sz = mix(1.5, (POZIOMY[k] - POZIOMY[k - 1]) * 2.7, r); y += (POZIOMY[k] - POZIOMY[k - 1]) * ramp(-0.5, 0.5, (d + szarp * (1 - r)) / sz); }
    const baza = y, przy = ramp(4, 9, rd); let m = (fbm(x / 9, z / 9, seed + 71) - 0.5) * 2 * AMP[b], suche = 0, gladko = 0; for (const t of tereny) { const d = hypot(x - t.x, z - t.z); if (d < t.r + 5) { gladko = ramp(t.r + 5, t.r - 1, d); if (t.b === TOPIEL) suche = ramp(t.r + 4, t.r - 2, d); } } for (const p of pol) gladko = Math.max(gladko, ramp(26, 14, hypot(x - p.x, z - p.z)));
    const d1 = lin(sdf[1], x, z), nisko = ramp(1, -4, d1); const dz = hypot(x - znak[TOPIEL].x, z - znak[TOPIEL].z), oczko = fbm(x / 13, z / 13, seed + 72) - 0.1 * ramp(8, 11, dz) * ramp(20, 15, dz) + 0.4 * ramp(9, 6, dz) + 0.4 * suche;
    const bagno = mix(-1.0, 0.32, ramp(0.445, 0.53, oczko)) - 0.75 * ramp(0.37, 0.31, oczko) + (noise(x / 3.1, z / 3.1, seed + 73) - 0.5) * 0.42; m = mix(m, b === TOPIEL ? bagno : (fbm(x / 7.5, z / 7.5, seed + 72) - 0.5) * 2.2 + 0.3, nisko); y += (gladko ? mix(m, b === TOPIEL ? 0.34 + (m - 0.34) * 0.3 : m * 0.3, gladko) : m) * mix(0.25, 1, przy);
    // granie powyżej ostatniego poziomu, tylko w Turniach
    const nad = lin(sdf[4], x, z); if (b === TURNIE && nad > 3) { const g = 1 - Math.abs(fbm(x / 12, z / 12, seed + 81) * 2 - 1); y += ramp(3, 17, nad) * ramp(70, 20, z) * (g * g * 21 - 5 > 0 ? g * g * 21 - 5 : 0); }
    // koryto
    const szer = 2.3 + noise(x / 9, z / 9, seed + 91) * 1.5 + (rt < 0.13 ? 5 * ramp(0.02, 0.08, rt) : 0) + (rt > PROG[2] ? 1.6 : 0), k = ramp(szer + 1.7, szer - 0.9, rd);
    if (rd < szer + 5) { let bd = 99; for (const q of brody) bd = Math.min(bd, hypot(q.x - x, q.z - z)); const gl = mix(0.62, 1.9, ramp(3.2, 6.5, bd)); y = mix(y, baza - gl, k); if (rd < szer + 1.4) wodaH[gz * G + gx] = baza + WODA; }
    if (d1 < 1.5 && wodaH[gz * G + gx] < -50) wodaH[gz * G + gx] = WODA;
    h[gz * G + gx] = y;
  }
  const wys = (x: number, z: number) => lin(h, x * 2, z * 2, G, 0);
  // 8. Gdzie da się przejść: łagodnie i nie za głęboko
  const chodliwe = new Uint8Array(N * N), hp = (i: number) => h[(((i / N) | 0) * 2 + 1) * G + (i % N) * 2 + 1], wp = (i: number) => wodaH[(((i / N) | 0) * 2 + 1) * G + (i % N) * 2 + 1];
  const nachylenie = (x: number, z: number) => Math.max(Math.abs(wys(x + 1.2, z + 0.5) - wys(x - 0.2, z + 0.5)), Math.abs(wys(x + 0.5, z + 1.2) - wys(x + 0.5, z - 0.2))) / 1.4;
  const sprawdz = (x0 = 0, z0 = 0, x1 = N - 1, z1 = N - 1) => { for (let z = Math.max(0, z0); z <= Math.min(N - 1, z1); z++) for (let x = Math.max(0, x0); x <= Math.min(N - 1, x1); x++) { const i = z * N + x, wd = wp(i); chodliwe[i] = nachylenie(x, z) < 0.92 && !(wd > -50 && wd - hp(i) > 0.75) ? 1 : 0; } };
  sprawdz();
  const naj = (x: number, z: number) => { let o = pole(x, z), best = 1e9; for (let b = -9; b <= 9; b++) for (let a = -9; a <= 9; a++) { const j = pole(x + a, z + b), d = a * a + b * b; if (chodliwe[j] && d < best) { best = d; o = j; } } return o; };
  const start = naj(pol[0].x, pol[0].z), wazne = [...znak.map((p) => ({ x: p.x, z: p.z + 6 })), ...pol, ...tereny];
  // Odcięte kawałki mapy dostają wykutą ścieżkę, groblę albo bród, aż wszędzie da się dojść
  let grupa = grupy(chodliwe);
  for (let proba = 0; proba < 40; proba++) {
    const cele = wazne.map((p) => naj(p.x, p.z)), ma = new Set(cele.map((i) => grupa.id[i])), typ = new Uint8Array(grupa.ile.length), dom = grupa.id[start], bezDrogi = new Set(tarasy.map((t) => grupa.id[naj(t.x, t.z)])); for (let i = 0; i < N * N; i++) typ[grupa.id[i]] = chodliwe[i];
    let g = -1, waga = 300; grupa.ile.forEach((n, id) => { const v = n + (ma.has(id) ? 1e6 : 0); if (typ[id] && id !== dom && !bezDrogi.has(id) && v > waga) { waga = v; g = id; } }); if (g < 0) break;
    let z0 = cele.find((i) => grupa.id[i] === g) ?? -1; if (z0 < 0) { let b = -1; for (let i = 0; i < N * N; i++) if (grupa.id[i] === g && krawedz[i] > b) { b = krawedz[i]; z0 = i; } }
    const kosz = new Float64Array(N * N).fill(1e9), skad = new Int32Array(N * N).fill(-1), wDomu = new Uint8Array(N * N), kol = new Kolejka(); kosz[z0] = 0; kol.push(0, z0); let kon = -1;
    while (kol.n) {
      const i = kol.pop(), c = kol.koszt; if (c > kosz[i]) continue; if (wDomu[i] >= 18 || i === start) { kon = i; break; } const x = i % N, z = (i / N) | 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const X = x + a, Z = z + b; if ((!a && !b) || X < 5 || Z < 5 || X > N - 6 || Z > N - 6) continue; const j = Z * N + X; let k = hypot(a, b); if (!chodliwe[j]) { k += 3 + Math.abs(hp(j) - hp(i)) * 2.5 + (wp(j) > -50 ? Math.max(0, wp(j) - hp(j)) * 4 : 0); for (const p of znak) if (Math.abs(p.x - X) < 11 && Math.abs(p.z - Z) < 11) k += 9; } if (c + k < kosz[j]) { kosz[j] = c + k; skad[j] = i; wDomu[j] = grupa.id[j] === dom ? Math.min(50, wDomu[i] + 1) : 0; kol.push(c + k, j); } }
    }
    if (kon < 0) break; const sc: number[] = []; for (let i = kon; i >= 0; i = skad[i]) sc.push(i);
    const y0 = sc.map((i) => Math.max(hp(i), wp(i) > -50 ? wp(i) - 0.5 : -99)), gora = [...y0], dol = [...y0], ds = sc.map((i, q) => (q ? hypot((i % N) - (sc[q - 1] % N), ((i / N) | 0) - ((sc[q - 1] / N) | 0)) : 0) * 0.5);
    for (let q = 1; q < sc.length; q++) { gora[q] = Math.max(gora[q], gora[q - 1] - ds[q]); dol[q] = Math.min(dol[q], dol[q - 1] + ds[q]); }
    for (let q = sc.length - 2; q >= 0; q--) { gora[q] = Math.max(gora[q], gora[q + 1] - ds[q + 1]); dol[q] = Math.min(dol[q], dol[q + 1] + ds[q + 1]); }
    const prof = sc.map((_, q) => (gora[q] + dol[q]) / 2), ruch = sc.map((i, q) => Math.abs(prof[q] - hp(i)) > 0.2 || !chodliwe[i]), kuj = ruch.map((_, q) => ruch.slice(Math.max(0, q - 3), q + 4).some(Boolean)), bl = new Map<number, [number, number]>(), ram = [N, N, 0, 0];
    sc.forEach((i, q) => { if (!kuj[q]) return; const px = i % N, pz = (i / N) | 0, cx = px * 2 + 1, cz = pz * 2 + 1; ram[0] = Math.min(ram[0], px - 7); ram[1] = Math.min(ram[1], pz - 7); ram[2] = Math.max(ram[2], px + 7); ram[3] = Math.max(ram[3], pz + 7); for (let b = -11; b <= 11; b++) for (let a = -11; a <= 11; a++) { const X = cx + a, Z = cz + b, d = hypot(a, b) / 2; if (X < 0 || Z < 0 || X >= G || Z >= G || d > 5.5) continue; const m = bl.get(Z * G + X); if (!m || d < m[0]) bl.set(Z * G + X, [d, prof[q]]); } });
    for (const [i, [d, y]] of bl) h[i] = mix(h[i], y + (noise((i % G) / 5, i / G / 5, seed + 64) - 0.5) * 0.3, ramp(5.4, 2.7, d));
    for (let q = 0; q < sc.length; q++) if (kuj[q]) { const o = q; while (q < sc.length && kuj[q]) q++; const e = q - 1, up = prof[e] > prof[o], A = sc[up ? o : e], B = sc[up ? e : o], M = sc[(o + e) >> 1], dx = (B % N) - (A % N), dz = ((B / N) | 0) - ((A / N) | 0), l = hypot(dx, dz) || 1; if (Math.abs(prof[e] - prof[o]) > 1.6) podejscia.push({ x: (M % N) + 0.5, z: ((M / N) | 0) + 0.5, k: Math.max(1, poziom[B]), nx: dx / l, nz: dz / l, dl: Math.min(20, l), szer: 5 }); }
    sprawdz(...(ram as [number, number, number, number])); grupa = grupy(chodliwe);
  }
  const dojscie = (i: number) => grupa.id[i] === grupa.id[start];

  // 9. Miejsca na osady: tu stanie główny budynek, a dookoła, na dowolnych poziomach, jest sporo ziemi pod zabudowę
  const rowne = (i: number) => dojscie(i) && nachylenie(i % N, (i / N) | 0) < 0.42 && !(wp(i) > hp(i));
  const promien = (x: number, z: number, max: number) => { for (let r = 3; r <= max; r += 0.5) { let zle = 0, n = 0; for (let a = 0; a < 6.283; a += 1 / r) { n++; if (!rowne(pole(x + cos(a) * r, z + sin(a) * r))) zle++; } if (zle > n * 0.12) return r - 0.5; } return max; };
  const suma = new Int32Array((N + 1) * (N + 1)), ZAS = 21; for (let z = 0; z < N; z++) { let s = 0; for (let x = 0; x < N; x++) { const i = z * N + x; if (chodliwe[i] && nachylenie(x, z) < 0.55 && !(wp(i) > hp(i))) s++; suma[(z + 1) * (N + 1) + x + 1] = suma[z * (N + 1) + x + 1] + s; } }
  const wolne = (x: number, z: number) => { const a = Math.max(0, (x | 0) - ZAS), b = Math.min(N, (x | 0) + ZAS + 1), c = Math.max(0, (z | 0) - ZAS), d = Math.min(N, (z | 0) + ZAS + 1), M = N + 1; return (suma[d * M + b] - suma[c * M + b] - suma[d * M + a] + suma[c * M + a]) / kw(ZAS * 2 + 1); };
  const starty: Miejsce[] = pol.map((p) => ({ x: p.x, z: p.z, r: promien(p.x, p.z, PR), biom: POLANA, poziom: 1, wolne: wolne(p.x, p.z) })), osady: Miejsce[] = [];
  const naOsady: { x: number; z: number; w: number; b: number }[] = []; for (let z = 16; z < N - 16; z += 3) for (let x = 16; x < N - 16; x += 3) { const b = biom[z * N + x], w = wolne(x, z); if (b !== POLANA && w > 0.4 && rowne(z * N + x)) naOsady.push({ x: x + 0.5, z: z + 0.5, w: w + hash(z * N + x, 21, seed) * 0.06, b }); } naOsady.sort((a, b) => b.w - a.w);
  for (const c of naOsady) {
    const srodkowy = c.b === LEGI || c.b === TOPIEL || c.b === TURNIE; if (osady.filter((o) => o.biom === c.b && (!srodkowy || o.x < S === c.x < S)).length >= (srodkowy ? 2 : 3)) continue;
    if (osady.some((o) => hypot(o.x - c.x, o.z - c.z) < 42) || starty.some((o) => hypot(o.x - c.x, o.z - c.z) < 58) || znak.some((o, b) => b !== POLANA && hypot(o.x - c.x, o.z - c.z) < ZR[b] + 11) || rzeka[pole(c.x, c.z)] < 12) continue;
    const r = promien(c.x, c.z, 10); if (r >= 6.5) osady.push({ x: c.x, z: c.z, r, biom: c.b, poziom: poziom[pole(c.x, c.z)], wolne: wolne(c.x, c.z) });
  }
  // Mniejsze miejsca pod lokacje; w środkowych biomach po równo z obu stron
  const znaki: Miejsce[] = znak.map((p, b) => ({ ...p, r: ZR[b], biom: b, poziom: poziom[pole(p.x, p.z)] })), miejsca: Miejsce[] = [];
  const kand: { i: number; e: number }[] = []; for (let z = 9; z < N - 9; z += 2) for (let x = 9; x < N - 9; x += 2) { const i = z * N + x; if (biom[i] === POLANA || !dojscie(i)) continue; const wd = biom[i] === TOPIEL ? 0 : rzeka[i] - 5, e = Math.min(krawedz[i], biom[i] === TOPIEL ? 9 : wd, x - 4, z - 4, N - 4 - x, N - 4 - z, 10); if (e > 5.5) kand.push({ i, e: e + hash(i, 8, seed) * 5 + (biom[i] === TOPIEL ? wys(x, z) * 3 : 0) }); }
  kand.sort((a, b) => b.e - a.e);
  for (const c of kand) {
    const x = (c.i % N) + 0.5, z = ((c.i / N) | 0) + 0.5, b = biom[c.i], srodkowy = b === LEGI || b === TOPIEL || b === TURNIE; if (miejsca.filter((m) => m.biom === b && (!srodkowy || m.x < S === x < S)).length >= (srodkowy ? 3 : 5)) continue;
    if (miejsca.some((m) => hypot(m.x - x, m.z - z) < 24) || znaki.some((m) => hypot(m.x - x, m.z - z) < m.r + 11) || osady.some((m) => hypot(m.x - x, m.z - z) < m.r + 10) || starty.some((m) => hypot(m.x - x, m.z - z) < 48)) continue;
    const r = promien(x, z, 9.5); if (r >= 5) miejsca.push({ x, z, r, biom: b, poziom: poziom[c.i] });
  }

  // 10. Marsz z obu Polan po całej mapie; z niego biorą się szlaki i równe szanse
  const szlak = new Float32Array(N * N), marsz: Float64Array[] = [], drogi: Int32Array[] = [];
  for (const p of starty) {
    const koszt = new Float64Array(N * N).fill(1e9), skad = new Int32Array(N * N).fill(-1), kol = new Kolejka(), o = naj(p.x, p.z); koszt[o] = 0; kol.push(0, o);
    while (kol.n) { const i = kol.pop(), c = kol.koszt; if (c > koszt[i]) continue; const x = i % N, z = (i / N) | 0, y = hp(i);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const X = x + a, Z = z + b; if ((!a && !b) || X < 2 || Z < 2 || X > N - 3 || Z > N - 3) continue; const j = Z * N + X; if (!chodliwe[j]) continue; const Y = hp(j), g = c + hypot(a, b) * (1 + noise(X / 6, Z / 6, seed + 99) * 0.5 + (wp(j) > Y ? 1.6 : 0) + Math.abs(Y - y) * 1.2 + (krawedz[j] < 2.5 ? 0.3 : 0)); if (g < koszt[j]) { koszt[j] = g; skad[j] = i; kol.push(g, j); } } }
    marsz.push(koszt); drogi.push(skad);
  }
  const wydepcz = (cel: Punkt, kto: number, sila: number) => { for (let i = naj(cel.x, cel.z), k = 0; i >= 0 && k < 4000; i = drogi[kto][i], k++) szlak[i] = Math.min(1, szlak[i] + sila); };
  wydepcz(starty[1], 0, 0.7); for (const p of [...znaki.slice(0, POLANA).map((q) => ({ x: q.x, z: q.z + (q.r > 6 ? 7 : 0) })), ...osady]) { const i = naj(p.x, p.z), a = marsz[0][i], b = marsz[1][i]; wydepcz(p, a < b ? 0 : 1, 0.6); if (Math.min(a, b) / Math.max(a, b) > 0.85) wydepcz(p, a < b ? 1 : 0, 0.5); }
  return { seed, starty, osady, marsz, znaki, miejsca, podejscia, brody, nurt: rz.map(({ x, z }) => ({ x, z })), biom, poziom, krawedz, rzeka, szlak, chodliwe, h, wodaH, sdf, wys, biomAt: (x, z) => biom[pole(x, z)] };
}
