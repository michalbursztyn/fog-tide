import { fbm, hash, mix, noise, ramp } from './szum';

/** Bok mapy w polach. Siatka wysokości jest dwa razy gęstsza. */
export const N = 256;
export const G = N * 2 + 1;
/** Wysokości pięciu poziomów. Mgła zalewa je po kolei. */
export const POZIOMY = [0, 4.5, 10, 16.5, 24];
export const WODA = -0.4;

export const LEGI = 0, BOR = 1, TOPIEL = 2, WRZOS = 3, TURNIE = 4, POPIEL = 5, KOSCI = 6, BIOMOW = 7;
export const NAZWY = ['Łęgi', 'Stary Bór', 'Topielisko', 'Wrzosowiska', 'Turnie', 'Popielisko', 'Kościska'];

export interface Punkt { x: number; z: number }
export interface Miejsce extends Punkt { r: number; biom: number; poziom: number }
export interface Podejscie extends Punkt { k: number; nx: number; nz: number; dl: number; szer: number }
export interface Swiat {
  seed: number; srodki: Punkt[]; znaki: Miejsce[]; miejsca: Miejsce[]; podejscia: Podejscie[]; brody: Punkt[]; nurt: Punkt[];
  /** Pola N×N */ biom: Uint8Array; poziom: Uint8Array; krawedz: Float32Array; rzeka: Float32Array; szlak: Float32Array; chodliwe: Uint8Array;
  /** Siatki G×G co pół pola */ h: Float32Array; wodaH: Float32Array;
  /** Odległości ze znakiem do granicy poziomu k (dodatnie wyżej) */ sdf: Float32Array[];
  wys(x: number, z: number): number; biomAt(x: number, z: number): number;
}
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
    k = 0; for (let q = 0; q < N; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; }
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
function kolejka() {
  const a: [number, number][] = [];
  return {
    a,
    push(e: [number, number]) { a.push(e); let i = a.length - 1; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } },
    pop() { const t = a[0], l = a.pop()!; if (a.length) { a[0] = l; let i = 0; for (;;) { let m = i; const c = 2 * i + 1; if (c < a.length && a[c][0] < a[m][0]) m = c; if (c + 1 < a.length && a[c + 1][0] < a[m][0]) m = c + 1; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return t; },
  };
}

/** Bieg rzeki: górne jezioro, trzy wodospady, zakola w Łęgach, ujście w Topielisku. */
function bieg(seed: number): { x: number; z: number; t: number }[] {
  const j = (i: number, a: number) => (hash(i, 5, seed) - 0.5) * 2 * a;
  const P = [[140, -8], [134, 24], [120, 46], [139, 70], [119, 98], [137, 124], [113, 152], [134, 180], [122, 212], [140, 236], [132, 266]].map(([x, z], i) => [x + j(i, 8), z + (i ? j(i + 30, 4) : 0)]);
  const out: { x: number; z: number; t: number }[] = [], n = P.length - 1;
  for (let s = 0; s <= 300; s++) {
    const f = (s / 300) * n, i = Math.min(n - 1, f | 0), t = f - i, p = (k: number) => P[Math.min(n, Math.max(0, k))], a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
    const cr = (q: number) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
    out.push({ x: cr(0), z: cr(1), t: s / 300 });
  }
  return out;
}
const PROG = [0.235, 0.41, 0.665]; // tu rzeka spada o poziom niżej
const profil = (t: number) => (t < PROG[0] ? 3.5 : t < PROG[1] ? 2.5 : t < PROG[2] ? 1.5 : 0.5);

export function stworz(seed: number): Swiat {
  // 1. Układ biomów: góry na północy, bagno na południu, Łęgi w środku; cztery boczne zamieniają się miejscami.
  const jit = (i: number) => (hash(i, 77, seed) - 0.5) * 14;
  const boki = [[50, 86], [42, 176], [213, 82], [212, 176]], kto = [BOR, WRZOS, POPIEL, KOSCI];
  if (seed !== 1) for (let i = 3; i > 0; i--) { const j = Math.floor(hash(i, 13, seed) * (i + 1)); [kto[i], kto[j]] = [kto[j], kto[i]]; }
  const srodki: Punkt[] = []; srodki[LEGI] = { x: 128, z: 130 }; srodki[TOPIEL] = { x: 128, z: 236 }; srodki[TURNIE] = { x: 128, z: 20 };
  kto.forEach((b, i) => (srodki[b] = { x: boki[i][0] + jit(i), z: boki[i][1] + jit(i + 9) }));
  const znak: Punkt[] = srodki.map((p) => ({ ...p })), s2 = hash(3, 3, seed) < 0.5 && seed !== 1 ? -1 : 1;
  znak[LEGI] = { x: 128 + 33 * s2, z: 128 }; znak[TOPIEL] = { x: 128 - 34 * s2, z: 224 }; znak[TURNIE] = { x: 128 + 40 * s2, z: 46 };
  const SC = [1, 1, 0.62, 1, 0.56, 1, 1];

  const biom = new Uint8Array(N * N), rz = bieg(seed), rzeka = new Float32Array(N * N), rzT = new Float32Array(N * N); let L: Float32Array = new Float32Array(N * N); const w = new Float64Array(BIOMOW);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = z * N + x, px = x + 0.5, pz = z + 0.5;
    const wx = px + (fbm(px / 31, pz / 31, seed + 3) - 0.5) * 44 + (noise(px / 6, pz / 6, seed + 6) - 0.5) * 7, wz = pz + (fbm(px / 31, pz / 31, seed + 13) - 0.5) * 44 + (noise(px / 6, pz / 6, seed + 16) - 0.5) * 7;
    let best = 1e9, bi = 0; for (let b = 0; b < BIOMOW; b++) { const d = Math.hypot((wx - srodki[b].x) * SC[b], wz - srodki[b].z) - (b === LEGI ? 5 : 0); w[b] = d; if (d < best) { best = d; bi = b; } }
    biom[i] = bi; let sum = 0; for (let b = 0; b < BIOMOW; b++) sum += w[b] = Math.exp(-(w[b] - best) / 6);
    // 2. Poziom docelowy każdego biomu
    const f = (s: number, a: number, k: number) => (fbm(px / s, pz / s, seed + 100 + k * 7) - 0.5) * a; let l = 0;
    const dk = Math.hypot(px - znak[POPIEL].x + (noise(px / 7, pz / 7, seed + 41) - 0.5) * 5, pz - znak[POPIEL].z + (noise(px / 7, pz / 7, seed + 42) - 0.5) * 5);
    const krater = dk < 11 ? -1.1 : 1.15 * ramp(24, 18, dk) * ramp(0.36, 0.46, noise(px / 11, pz / 11, seed + 43));
    const F = [1.5 + f(36, 4.2, 0), 2.45 + f(33, 4.6, 1), 0.42 + f(20, 3.7, 2), 2.7 + f(38, 5, 3), 3.35 + f(27, 4.6, 4) + ramp(46, 6, pz) * 1.1, 2.55 + f(34, 3.6, 5) * ramp(16, 34, dk) + krater, 1.45 + f(40, 1.4, 6) + 2.1 * ramp(0.555, 0.64, fbm(px / 17, pz / 17, seed + 160))];
    for (let b = 0; b < BIOMOW; b++) l += (w[b] / sum) * F[b];
    // miejsce pod znak rozpoznawczy biomu jest płaskie
    for (let b = 0; b < BIOMOW; b++) if (b !== POPIEL) { const d = Math.hypot(px - znak[b].x, pz - znak[b].z), k = ramp(23, 13, d); if (k > 0) l = mix(l, [1.5, 2.5, 0.4, 3.5, 3.5, 2.5, 1.5][b], k); }
    // 3. Dolina rzeki
    let rd = 1e9, rt = 0; for (const q of rz) { const d = (q.x - px) ** 2 + (q.z - pz) ** 2; if (d < rd) { rd = d; rt = q.t; } } rd = Math.sqrt(rd); rzeka[i] = rd; rzT[i] = rt;
    l = mix(l, profil(rt), ramp(21, 9, rd + (noise(px / 8, pz / 8, seed + 51) - 0.5) * 6));
    L[i] = l;
  }
  L = rozmyj(L, 3); const poziom = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) poziom[i] = Math.min(4, Math.max(0, Math.floor(L[i])));
  // 4. Drobne plamki poziomów znikają, zostają tylko czytelne płaskowyże
  for (let r = 0; r < 4; r++) {
    const g = grupy(poziom), glos = new Map<number, number[]>();
    for (let i = 0; i < N * N; i++) { if (g.ile[g.id[i]] >= (biom[i] === KOSCI ? 40 : 110)) continue; const x = i % N, z = (i / N) | 0, v = glos.get(g.id[i]) ?? [0, 0, 0, 0, 0]; for (const [a, b] of [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) if (a >= 0 && b >= 0 && a < N && b < N && g.id[b * N + a] !== g.id[i]) v[poziom[b * N + a]]++; glos.set(g.id[i], v); }
    if (!glos.size) break; for (let i = 0; i < N * N; i++) { const v = glos.get(g.id[i]); if (v) poziom[i] = v.indexOf(Math.max(...v)); }
  }
  // 5. Odległość od każdej krawędzi: z niej powstają równe ściany skalne i łagodne podejścia
  const sdf: Float32Array[] = [new Float32Array(N * N).fill(99)];
  for (let k = 1; k <= 4; k++) { const a = odleglosc((i) => poziom[i] < k), b = odleglosc((i) => poziom[i] >= k), s = new Float32Array(N * N); for (let i = 0; i < N * N; i++) s[i] = a[i] > 0 ? a[i] - 0.5 : 0.5 - b[i]; sdf[k] = rozmyj(s, 3); }
  const krawedz = new Float32Array(N * N); for (let i = 0; i < N * N; i++) { let m = 99; for (let k = 1; k <= 4; k++) m = Math.min(m, Math.abs(sdf[k][i])); krawedz[i] = m; }

  // 6. Podejścia: każda para sąsiednich płaskowyżów dostaje co najmniej jedno
  const podejscia: Podejscie[] = [], comp = grupy(poziom), pary = new Map<string, { i: number; k: number; s: number }[]>();
  for (let z = 7; z < N - 7; z++) for (let x = 7; x < N - 7; x++) {
    const i = z * N + x, k = poziom[i]; if (!k) continue;
    for (const j of [i - 1, i + 1, i - N, i + N]) if (poziom[j] === k - 1) {
      let s = 15; for (let q = 1; q <= 4; q++) if (q !== k) s = Math.min(s, Math.abs(sdf[q][i])); if (rzeka[i] < 11) break;
      const key = `${comp.id[i]}|${comp.id[j]}`; (pary.get(key) ?? pary.set(key, []).get(key)!).push({ i, k, s: s + hash(i, 4, seed) * 3 }); break;
    }
  }
  for (const [key, lista] of pary) {
    const [a, b] = key.split('|').map(Number); if (Math.min(comp.ile[a], comp.ile[b]) < 110) continue;
    lista.sort((p, q) => q.s - p.s); const mam: Podejscie[] = [], limit = Math.min(4, Math.ceil(lista.length / 55));
    for (const c of lista) {
      if (mam.length >= limit || (mam.length && c.s < 7)) break; const x = (c.i % N) + 0.5, z = ((c.i / N) | 0) + 0.5; if (podejscia.some((p) => Math.hypot(p.x - x, p.z - z) < 24) && (mam.length || c.s > 9)) continue;
      const S = sdf[c.k]; let nx = lin(S, x + 2, z) - lin(S, x - 2, z), nz = lin(S, x, z + 2) - lin(S, x, z - 2); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const p = { x, z, k: c.k, nx, nz, dl: (POZIOMY[c.k] - POZIOMY[c.k - 1]) * 2.7, szer: 4.6 + hash(c.i, 9, seed) * 2 }; mam.push(p); podejscia.push(p);
    }
  }
  const lagodne = [0, 1, 2, 3, 4].map(() => new Float32Array(N * N));
  for (const p of podejscia) { const R = Math.ceil(p.dl / 2 + 9); for (let z = Math.max(0, (p.z | 0) - R); z < Math.min(N, p.z + R); z++) for (let x = Math.max(0, (p.x | 0) - R); x < Math.min(N, p.x + R); x++) { const dx = x + 0.5 - p.x, dz = z + 0.5 - p.z, n = Math.abs(dx * p.nx + dz * p.nz), t = Math.abs(dx * -p.nz + dz * p.nx); const v = ramp(p.szer + 3, p.szer - 0.5, t) * ramp(p.dl / 2 + 7, p.dl / 2 + 2, n), i = z * N + x; if (v > lagodne[p.k][i]) lagodne[p.k][i] = v; } }

  // 7. Wysokości co pół pola: skały poszarpane, płaskowyże prawie płaskie, koryto rzeki, kępy na bagnie
  const brody: Punkt[] = [0.32, 0.49, 0.585, 0.76, 0.86].map((t) => rz[Math.round(t * 300)]).map(({ x, z }) => ({ x, z }));
  const h = new Float32Array(G * G), wodaH = new Float32Array(G * G).fill(-99), AMP = [0.55, 0.8, 1, 1.15, 0.9, 0.55, 0.4];
  for (let gz = 0; gz < G; gz++) for (let gx = 0; gx < G; gx++) {
    const x = gx / 2, z = gz / 2, i = pole(x, z), b = biom[i], rd = lin(rzeka, x, z), rt = rzT[i]; let y = 0;
    const szarp = (noise(x / 1.7, z / 1.7, seed + 61) - 0.5) * 1.5 + (noise(x / 4.3, z / 4.3, seed + 62) - 0.5) * 2.6;
    for (let k = 1; k <= 4; k++) { const d = lin(sdf[k], x, z); if (d < -14) break; const r = lin(lagodne[k], x, z), sz = mix(1.5, (POZIOMY[k] - POZIOMY[k - 1]) * 2.7, r); y += (POZIOMY[k] - POZIOMY[k - 1]) * ramp(-0.5, 0.5, (d + szarp * (1 - r)) / sz); }
    const baza = y, przy = ramp(4, 9, rd); let m = (fbm(x / 9, z / 9, seed + 71) - 0.5) * 2 * AMP[b];
    const d1 = lin(sdf[1], x, z), nisko = ramp(1, -4, d1); const dz = Math.hypot(x - znak[TOPIEL].x, z - znak[TOPIEL].z), oczko = fbm(x / 13, z / 13, seed + 72) - 0.1 * ramp(8, 11, dz) * ramp(20, 15, dz) + 0.4 * ramp(9, 6, dz);
    const bagno = mix(-1.0, 0.32, ramp(0.445, 0.53, oczko)) - 0.75 * ramp(0.37, 0.31, oczko) + (noise(x / 3.1, z / 3.1, seed + 73) - 0.5) * 0.42; m = mix(m, b === TOPIEL ? bagno : (fbm(x / 7.5, z / 7.5, seed + 72) - 0.5) * 2.2 + 0.3, nisko); y += m * mix(0.25, 1, przy);
    // granie powyżej ostatniego poziomu, tylko w Turniach
    const nad = lin(sdf[4], x, z); if (b === TURNIE && nad > 3) { const g = 1 - Math.abs(fbm(x / 12, z / 12, seed + 81) * 2 - 1); y += ramp(3, 17, nad) * ramp(70, 20, z) * (g * g * 21 - 5 > 0 ? g * g * 21 - 5 : 0); }
    // koryto
    const szer = 2.3 + noise(x / 9, z / 9, seed + 91) * 1.5 + (rt < 0.13 ? 5 * ramp(0.02, 0.08, rt) : 0) + (rt > PROG[2] ? 1.6 : 0), k = ramp(szer + 1.7, szer - 0.9, rd);
    if (rd < szer + 5) { let bd = 99; for (const q of brody) bd = Math.min(bd, Math.hypot(q.x - x, q.z - z)); const gl = mix(0.62, 1.9, ramp(3.2, 6.5, bd)); y = mix(y, baza - gl, k); if (rd < szer + 1.4) wodaH[gz * G + gx] = baza + WODA; }
    if (d1 < 1.5 && wodaH[gz * G + gx] < -50) wodaH[gz * G + gx] = WODA;
    h[gz * G + gx] = y;
  }
  const wys = (x: number, z: number) => lin(h, x * 2, z * 2, G, 0);
  // 8. Gdzie da się przejść: łagodnie i nie za głęboko
  const chodliwe = new Uint8Array(N * N);
  const sprawdz = () => { for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const y = wys(x + 0.5, z + 0.5), s = Math.max(Math.abs(wys(x + 1.2, z + 0.5) - wys(x - 0.2, z + 0.5)), Math.abs(wys(x + 0.5, z + 1.2) - wys(x + 0.5, z - 0.2))) / 1.4, wd = wodaH[(z * 2 + 1) * G + x * 2 + 1]; chodliwe[z * N + x] = s < 0.92 && !(wd > -50 && wd - y > 0.75) ? 1 : 0; } };
  sprawdz();
  const naj = (x: number, z: number) => { let o = pole(x, z), best = 1e9; for (let b = -9; b <= 9; b++) for (let a = -9; a <= 9; a++) { const j = pole(x + a, z + b), d = a * a + b * b; if (chodliwe[j] && d < best) { best = d; o = j; } } return o; };
  const start = naj(znak[LEGI].x, znak[LEGI].z + 6);
  // Odcięte kawałki mapy dostają wykutą ścieżkę, groblę albo bród, aż wszędzie da się dojść
  let grupa = grupy(chodliwe);
  for (let proba = 0; proba < 24; proba++) {
    const cele = znak.map((p) => naj(p.x, p.z + 6)), ma = new Set(cele.map((i) => grupa.id[i])), typ = new Uint8Array(grupa.ile.length); for (let i = 0; i < N * N; i++) typ[grupa.id[i]] = chodliwe[i];
    let g = -1, waga = 260; grupa.ile.forEach((n, id) => { const v = n + (ma.has(id) ? 1e5 : 0); if (typ[id] && id !== grupa.id[start] && v > waga) { waga = v; g = id; } }); if (g < 0) break;
    let z0 = cele.find((i) => grupa.id[i] === g) ?? -1; if (z0 < 0) { let b = -1; for (let i = 0; i < N * N; i++) if (grupa.id[i] === g && krawedz[i] > b) { b = krawedz[i]; z0 = i; } }
    const kosz = new Float64Array(N * N).fill(1e9), skad = new Int32Array(N * N).fill(-1), kol = kolejka(), hp = (i: number) => h[(((i / N) | 0) * 2 + 1) * G + (i % N) * 2 + 1], wp = (i: number) => wodaH[(((i / N) | 0) * 2 + 1) * G + (i % N) * 2 + 1]; kosz[z0] = 0; kol.push([0, z0]); let kon = -1;
    while (kol.a.length) {
      const [c, i] = kol.pop(); if (c > kosz[i]) continue; if (i === start) { kon = i; break; } const x = i % N, z = (i / N) | 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const X = x + a, Z = z + b; if ((!a && !b) || X < 5 || Z < 5 || X > N - 6 || Z > N - 6) continue; const j = Z * N + X; let k = Math.hypot(a, b); if (!chodliwe[j]) { k += 3 + Math.abs(hp(j) - hp(i)) * 2.5 + (wp(j) > -50 ? Math.max(0, wp(j) - hp(j)) * 4 : 0); for (const p of znak) if (Math.hypot(p.x - X, p.z - Z) < 11) k += 9; } if (c + k < kosz[j]) { kosz[j] = c + k; skad[j] = i; kol.push([c + k, j]); } }
    }
    if (kon < 0) break; const sc: number[] = []; for (let i = kon; i >= 0; i = skad[i]) sc.push(i);
    const y0 = sc.map((i) => Math.max(hp(i), wp(i) > -50 ? wp(i) - 0.5 : -99)), gora = [...y0], dol = [...y0], ds = sc.map((i, q) => (q ? Math.hypot((i % N) - (sc[q - 1] % N), ((i / N) | 0) - ((sc[q - 1] / N) | 0)) : 0) * 0.5);
    for (let q = 1; q < sc.length; q++) { gora[q] = Math.max(gora[q], gora[q - 1] - ds[q]); dol[q] = Math.min(dol[q], dol[q - 1] + ds[q]); }
    for (let q = sc.length - 2; q >= 0; q--) { gora[q] = Math.max(gora[q], gora[q + 1] - ds[q + 1]); dol[q] = Math.min(dol[q], dol[q + 1] + ds[q + 1]); }
    const prof = sc.map((_, q) => (gora[q] + dol[q]) / 2), ruch = sc.map((i, q) => Math.abs(prof[q] - hp(i)) > 0.2 || !chodliwe[i]), kuj = ruch.map((_, q) => ruch.slice(Math.max(0, q - 3), q + 4).some(Boolean)), bl = new Map<number, [number, number]>();
    sc.forEach((i, q) => { if (!kuj[q]) return; const cx = (i % N) * 2 + 1, cz = ((i / N) | 0) * 2 + 1; for (let b = -10; b <= 10; b++) for (let a = -10; a <= 10; a++) { const X = cx + a, Z = cz + b, d = Math.hypot(a, b) / 2; if (X < 0 || Z < 0 || X >= G || Z >= G || d > 5) continue; const m = bl.get(Z * G + X); if (!m || d < m[0]) bl.set(Z * G + X, [d, prof[q]]); } });
    for (const [i, [d, y]] of bl) h[i] = mix(h[i], y + (noise((i % G) / 5, i / G / 5, seed + 64) - 0.5) * 0.3, ramp(4.9, 2.3, d));
    for (let q = 0; q < sc.length; q++) if (kuj[q]) { const o = q; while (q < sc.length && kuj[q]) q++; const e = q - 1, up = prof[e] > prof[o], A = sc[up ? o : e], B = sc[up ? e : o], M = sc[(o + e) >> 1], dx = (B % N) - (A % N), dz = ((B / N) | 0) - ((A / N) | 0), l = Math.hypot(dx, dz) || 1; if (Math.abs(prof[e] - prof[o]) > 1.6) podejscia.push({ x: (M % N) + 0.5, z: ((M / N) | 0) + 0.5, k: Math.max(1, poziom[B]), nx: dx / l, nz: dz / l, dl: Math.min(20, l), szer: 4.6 }); }
    sprawdz(); grupa = grupy(chodliwe);
  }
  const dojscie = (i: number) => grupa.id[i] === grupa.id[start];
  // 9. Miejsca na przyszłe lokacje: szerokie, płaskie i suche
  const znaki = znak.map((p, b) => ({ ...p, r: [10, 13, 9, 11, 11, 10, 16][b], biom: b, poziom: poziom[pole(p.x, p.z)] })), miejsca: Miejsce[] = [];
  const kand: { i: number; e: number }[] = []; for (let z = 9; z < N - 9; z += 2) for (let x = 9; x < N - 9; x += 2) { const i = z * N + x; if (!dojscie(i)) continue; const wd = biom[i] === TOPIEL ? 0 : rzeka[i] - 5, e = Math.min(krawedz[i], biom[i] === TOPIEL ? 9 : wd, x - 4, z - 4, N - 4 - x, N - 4 - z, 13); if (e > 6) kand.push({ i, e: e + hash(i, 8, seed) * 1.5 + (biom[i] === TOPIEL ? wys(x, z) * 3 : 0) }); }
  kand.sort((a, b) => b.e - a.e);
  for (const c of kand) { const x = (c.i % N) + 0.5, z = ((c.i / N) | 0) + 0.5, b = biom[c.i]; if (miejsca.filter((m) => m.biom === b).length >= 4 || miejsca.some((m) => Math.hypot(m.x - x, m.z - z) < 27) || znaki.some((m) => Math.hypot(m.x - x, m.z - z) < m.r + 12)) continue; miejsca.push({ x, z, r: Math.min(10, Math.max(6.5, c.e - 1)), biom: b, poziom: poziom[c.i] }); }
  // 10. Szlaki od Łęgów do każdego znaku i miejsca, które się da osiągnąć
  const szlak = new Float32Array(N * N), koszt = new Float64Array(N * N), skad = new Int32Array(N * N);
  for (const cel of [...znaki.slice(1), ...miejsca]) {
    koszt.fill(1e9); skad.fill(-1); koszt[start] = 0; const kol = kolejka(), meta = pole(cel.x, cel.z + (cel.r > 6 && znaki.includes(cel) ? 7 : 0));
    const mx = meta % N, mz = (meta / N) | 0;
    kol.push([0, start]); while (kol.a.length) { const [, i] = kol.pop(); if (i === meta) break; const x = i % N, z = (i / N) | 0, y = h[(z * 2 + 1) * G + x * 2 + 1];
      for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { if (!a && !c) continue; const X = x + a, Z = z + c; if (X < 2 || Z < 2 || X > N - 3 || Z > N - 3) continue; const j = Z * N + X; if (!chodliwe[j]) continue; const Y = h[(Z * 2 + 1) * G + X * 2 + 1], mokro = wodaH[(Z * 2 + 1) * G + X * 2 + 1] > Y ? 3 : 0, g = koszt[i] + Math.hypot(a, c) * ((szlak[j] > 0 ? 0.45 : 1 + noise(X / 6, Z / 6, seed + 99) * 0.9) + mokro + Math.abs(Y - y) * 1.6 + (krawedz[j] < 2.5 ? 0.6 : 0)); if (g < koszt[j]) { koszt[j] = g; skad[j] = i; kol.push([g + Math.hypot(X - mx, Z - mz) * 0.45, j]); } } }
    for (let i = meta, k = 0; i >= 0 && k < 3000 && skad[meta] >= 0; i = skad[i], k++) szlak[i] = Math.min(1, szlak[i] + (znaki.includes(cel) ? 0.7 : 0.45));
  }
  return { seed, srodki, znaki, miejsca, podejscia, brody, nurt: rz.map(({ x, z }) => ({ x, z })), biom, poziom, krawedz, rzeka, szlak, chodliwe, h, wodaH, sdf, wys, biomAt: (x, z) => biom[pole(x, z)] };
}
