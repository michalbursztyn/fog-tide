// Pięć układów krainy: gdzie leżą biomy, którędy płynie woda i co dzieli graczy. Resztę robi wspólny generator w swiat.ts.
// O krainie mówi sam numer mapy: do 999 to dolina rzeki, a dalej decyduje cyfra tysięcy. Dzięki temu do zapisu,
// powtórki i gry przez sieć wystarcza jedna liczba.
import { atan2, cos, hypot, kw, sin } from './liczby';
import { fbm, hash, ramp } from './szum';

export const LEGI = 0, BOR = 1, TOPIEL = 2, WRZOS = 3, TURNIE = 4, POPIEL = 5, KOSCI = 6, POLANA = 7, BIOMOW = 8;
export type Kraina = 'rzeka' | 'widly' | 'przelecz' | 'jezioro' | 'bagno';
export const KRAINY: readonly Kraina[] = ['rzeka', 'widly', 'przelecz', 'jezioro', 'bagno'];
export const krainaMapy = (seed: number): Kraina => KRAINY[Math.floor(seed / 1000)] ?? 'rzeka';

export interface Srodek { x: number; z: number; b: number; waga: number; /** Jak bardzo ściśnięty w poziomie; bez tego decyduje biom. */ sx?: number }
interface Krok { x: number; z: number; t: number }
export interface Nurt { p: Krok[]; /** Poziom doliny, w której płynie. */ poziom(t: number): number; /** O ile szerzej płynie niż zwykle. */ szerzej(t: number): number }
/** Bród w punkcie albo grobla od brzegu do brzegu. `kat` to kierunek prądu, gdy nie wynika z rzeki. */
export interface Brod { x: number; z: number; kat?: number }
interface Plycizna { x: number; z: number; x2: number; z2: number }
export interface Jezioro { x: number; z: number; /** Promień jeziora i wyspy. */ r: number; wyspa: number; poziom: number }
export interface Uklad {
  kraina: Kraina; srodki: Srodek[]; /** Planowane miejsca wielkich znaków; pozostałe stoją pośrodku swoich biomów. */ znaki: Partial<Record<number, { x: number; z: number }>>;
  nurty: Nurt[]; brody: Brod[]; plycizny: Plycizna[]; jezioro: Jezioro | null;
  /** Suche wyspy na bagnie i ile osad oraz lokacji mieści bagno z każdej strony. */ wyspy: number; naBagnie: number;
  /** O ile wyżej leżą góry w tym miejscu i gdzie mają ostre granie (od 0 do 1). */ gran(x: number, z: number): number; szczyt(x: number, z: number): number;
}

/** Gładka krzywa przez punkty. */
function krzywa(P: number[][], ile: number): Krok[] {
  const out: Krok[] = [], n = P.length - 1;
  for (let s = 0; s <= ile; s++) {
    const f = (s / ile) * n, i = Math.min(n - 1, f | 0), t = f - i, p = (k: number) => P[Math.min(n, Math.max(0, k))], a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
    const cr = (q: number) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
    out.push({ x: cr(0), z: cr(1), t: s / ile });
  }
  return out;
}
const na = (n: Nurt, t: number): Brod => { const { x, z } = n.p[Math.round(t * (n.p.length - 1))]; return { x, z }; };
/** Ile dodaje do szerokości źródło, z którego rzeka wypływa. */
const zrodlo = (t: number) => (t < 0.13 ? 5 * ramp(0.02, 0.08, t) : 0);

export function uklad(seed: number, N: number): Uklad {
  // Każdy gracz ma Polanę na swoim skraju i po dwa własne biomy obok niej; które, to losuje numer mapy
  const jit = (i: number) => (hash(i, 77, seed) - 0.5) * 14, S = N / 2, str = hash(3, 3, seed) < 0.5 && seed !== 1 ? -1 : 1, kraina = krainaMapy(seed);
  const boki = [[74, 82], [78, 312], [N - 74, 82], [N - 78, 312]], kto = [BOR, WRZOS, POPIEL, KOSCI];
  if (seed !== 1) for (let i = 3; i > 0; i--) { const j = Math.floor(hash(i, 13, seed) * (i + 1)); [kto[i], kto[j]] = [kto[j], kto[i]]; }
  const polany: Srodek[] = [{ x: 60, z: 198 + jit(20) * 0.6, b: POLANA, waga: 27 }, { x: N - 60, z: 198 + jit(21) * 0.6, b: POLANA, waga: 27 }];
  const reszta = (srodek: Srodek[]): Srodek[] => [...srodek, ...polany, ...kto.map((b, i) => ({ x: boki[i][0] + jit(i), z: boki[i][1] + jit(i + 9), b, waga: 0 }))];
  /** Punkty rzeki rozrzucone trochę na boki; `lustro` odbija je na drugą stronę mapy. */
  const j = (i: number, a: number) => (hash(i, 5, seed) - 0.5) * 2 * a;
  const punkty = (P: number[][], lustro: number, nr: number, stale: number[] = []) => P.map(([x, z], i) => { const s = stale.includes(i) || i === 0; return [S + x * lustro + (s ? 0 : j(i + nr, 7)), z + (s ? 0 : j(i + nr + 30, 5))]; });
  const wspolne = { znaki: {}, plycizny: [], jezioro: null, wyspy: 4, naBagnie: 2, gran: (_x: number, z: number) => ramp(74, 14, z), szczyt: (_x: number, z: number) => ramp(70, 20, z) };

  if (kraina === 'widly') {
    // Dwie rzeki spod Turni schodzą się w środku. Między nimi leży klin gór i łąk, tak samo daleko od obu graczy.
    const ramie = (l: number, nr: number): Nurt => ({ p: krzywa(punkty([[74, -12], [62, 30], [76, 68], [52, 104], [50, 142], [22, 176], [0, 208]], l, nr, [6]), 260), poziom: (t) => (t < 0.42 ? 3.5 : t < 0.72 ? 2.5 : 1.5), szerzej: zrodlo });
    const a = ramie(-1, 0), b = ramie(1, 60), pien: Nurt = { p: krzywa(punkty([[0, 208], [-22 * str, 242], [14 * str, 274], [-12 * str, 308], [12 * str, 342], [0, 374], [4, 402]], 1, 120), 220), poziom: (t) => (t < 0.27 ? 1.5 : 0.5), szerzej: (t) => 1.6 + 1.2 * ramp(0.12, 0.02, t) };
    return { ...wspolne, kraina, srodki: reszta([{ x: S, z: 172, b: LEGI, waga: -8 }, { x: S, z: 354, b: TOPIEL, waga: 0 }, { x: S, z: 26, b: TURNIE, waga: 0 }]), znaki: { [LEGI]: { x: S, z: 138 }, [TOPIEL]: { x: S - 52 * str, z: 336 }, [TURNIE]: { x: S, z: 66 } }, nurty: [a, b, pien], brody: [na(a, 0.31), na(a, 0.62), na(b, 0.31), na(b, 0.62), na(pien, 0.14), na(pien, 0.4), na(pien, 0.62), na(pien, 0.84)] };
  }
  if (kraina === 'przelecz') {
    // Grzbiet gór od północy po bagna dzieli mapę na pół. Najkrócej jest przez przełęcz pośrodku, a po obu jej stronach biją źródła.
    const PZ = 190, os = (z: number) => S + (fbm(z / 40, 3.5, seed + 201) - 0.5) * 34, zejscie = (z: number) => ramp(20, 40, Math.abs(z - PZ)) * ramp(338, 306, z);
    const potok = (l: number, nr: number): Nurt => ({ p: krzywa(punkty([[48, 222], [66, 246], [72, 276], [54, 306], [62, 338], [42, 370], [48, 402]], l, nr), 240), poziom: (t) => (t < 0.2 ? 2.5 : t < 0.6 ? 1.5 : 0.5), szerzej: zrodlo });
    const a = potok(-1, 0), b = potok(1, 60);
    return { ...wspolne, kraina, srodki: reszta([{ x: S, z: PZ, b: LEGI, waga: -2, sx: 0.8 }, { x: S, z: 366, b: TOPIEL, waga: 0 }, ...[24, 84, 142, 238, 298].map((z) => ({ x: S, z, b: TURNIE, waga: 0, sx: 1.3 }))]), znaki: { [LEGI]: { x: S, z: PZ }, [TOPIEL]: { x: S - 4 * str, z: 346 }, [TURNIE]: { x: S + 4 * str, z: 104 } }, nurty: [a, b], brody: [na(a, 0.3), na(a, 0.48), na(b, 0.3), na(b, 0.48), na(a, 0.68), na(a, 0.86), na(b, 0.68), na(b, 0.86)], gran: (x, z) => 1.9 * ramp(36, 10, Math.abs(x - os(z))) * zejscie(z), szczyt: (x, z) => ramp(26, 8, Math.abs(x - os(z))) * zejscie(z) };
  }
  if (kraina === 'jezioro') {
    // Rzeka wpada do wielkiego jeziora i z niego wypływa. Na wyspę prowadzą groble, a zimą lód z każdej strony.
    const J: Jezioro = { x: S, z: 198, r: 66, wyspa: 31, poziom: 1.5 };
    const gora: Nurt = { p: krzywa(punkty([[14 * str, -12], [8 * str, 30], [-14 * str, 64], [10 * str, 100], [0, 142]], 1, 0, [4]), 170), poziom: (t) => (t < 0.45 ? 3.5 : t < 0.72 ? 2.5 : 1.5), szerzej: zrodlo };
    const dol: Nurt = { p: krzywa(punkty([[0, 254], [-18 * str, 288], [14 * str, 318], [-10 * str, 350], [12 * str, 378], [4, 402]], 1, 60), 170), poziom: (t) => (t < 0.24 ? 1.5 : 0.5), szerzej: () => 1.6 };
    // Grobla sięga od brzegu jeziora do brzegu wyspy, a bród liczy się pośrodku niej
    const grobla = (dx: number, dz: number): [Brod, Plycizna] => { const m = (J.r + J.wyspa) / 2; return [{ x: S + dx * m, z: J.z + dz * m, kat: atan2(dx, -dz) }, { x: S + dx * (J.wyspa - 6), z: J.z + dz * (J.wyspa - 6), x2: S + dx * (J.r + 10), z2: J.z + dz * (J.r + 10) }]; };
    const [zach, zp] = grobla(-1, 0), [wsch, wp] = grobla(1, 0), [pn, np] = grobla(0.6 * str, -0.8), [pd, pp] = grobla(-0.6 * str, 0.8);
    const u: Uklad = { ...wspolne, kraina, srodki: reszta([{ x: S, z: 196, b: LEGI, waga: -22 }, { x: S, z: 358, b: TOPIEL, waga: 0 }, { x: S, z: 26, b: TURNIE, waga: 0 }]), znaki: { [LEGI]: { x: S, z: J.z - 13 }, [TOPIEL]: { x: S - 52 * str, z: 340 }, [TURNIE]: { x: S + 56 * str, z: 64 } }, nurty: [gora, dol], brody: [zach, pn, wsch, pd, na(gora, 0.3), na(dol, 0.34), na(gora, 0.6), na(dol, 0.66)], plycizny: [zp, wp, np, pp], jezioro: J };
    // Grobla się wije, więc środek brodu trzeba przesunąć tam, gdzie naprawdę przebiega
    for (const b of [zach, wsch, pn, pd]) {
      let naj = 1e9; const m = { x: b.x, z: b.z }, c = cos(b.kat!), s = sin(b.kat!);
      for (let o = -10; o <= 10; o += 0.5) { const d = doBrodu(u, m.x + c * o, m.z + s * o, seed); if (d < naj) { naj = d; b.x = m.x + c * o; b.z = m.z + s * o; } }
    }
    return u;
  }
  if (kraina === 'bagno') {
    // Rzeka rozlewa się na dwa ramiona i cały środek zajmuje bagno pełne suchych wysp. Nie ma jednej linii, której da się pilnować.
    const gora: Nurt = { p: krzywa(punkty([[14 * str, -12], [6 * str, 28], [22 * str, 64], [26 * str, 104], [6 * str, 142], [0, 172]], 1, 0, [5]), 180), poziom: (t) => (t < 0.42 ? 3.5 : t < 0.6 ? 2.5 : t < 0.82 ? 1.5 : 0.5), szerzej: zrodlo };
    const ramie = (l: number, nr: number): Nurt => ({ p: krzywa(punkty([[0, 172], [34, 190], [52, 220], [46, 256], [60, 292], [42, 330], [48, 366], [34, 402]], l, nr), 240), poziom: () => 0.5, szerzej: () => 0.8 });
    const a = ramie(-1, 60), b = ramie(1, 120);
    return { ...wspolne, kraina, srodki: reszta([{ x: S, z: 116, b: LEGI, waga: -8, sx: 0.75 }, ...[214, 286, 354].map((z) => ({ x: S, z, b: TOPIEL, waga: 0, sx: 0.8 })), { x: S, z: 18, b: TURNIE, waga: 0 }]), znaki: { [LEGI]: { x: S - 8 * str, z: 112 }, [TOPIEL]: { x: S, z: 250 }, [TURNIE]: { x: S + 56 * str, z: 50 } }, nurty: [gora, a, b], brody: [na(gora, 0.3), na(a, 0.42), na(gora, 0.72), na(b, 0.42), na(a, 0.2), na(a, 0.72), na(b, 0.2), na(b, 0.72)], wyspy: 8, naBagnie: 3 };
  }

  // Dolina rzeki: górne jezioro, trzy wodospady, zakola w Łęgach i ujście w Topielisku. Rzeka płynie między graczami.
  const PROG = [0.24, 0.4, 0.66];
  const nurt: Nurt = {
    p: krzywa([[206, -12], [200, 34], [182, 70], [210, 108], [188, 146], [163, 190], [204, 230], [178, 266], [206, 304], [182, 338], [206, 372], [196, 402]].map(([x, z], i) => [S + (x - S) * str + j(i, i === 5 ? 3 : 9), z + (i && i !== 5 ? j(i + 30, 6) : 0)]), 420),
    poziom: (t) => (t < PROG[0] ? 3.5 : t < PROG[1] ? 2.5 : t < PROG[2] ? 1.5 : 0.5), szerzej: (t) => zrodlo(t) + (t > PROG[2] ? 1.6 : 0),
  };
  // Góry są o krok bliżej jednego gracza, bagno drugiego; lipa stoi na środku, tuż nad rzeką
  return { ...wspolne, kraina, srodki: reszta([{ x: S, z: 196, b: LEGI, waga: -6 }, { x: S, z: 354, b: TOPIEL, waga: 0 }, { x: S, z: 26, b: TURNIE, waga: 0 }]), znaki: { [LEGI]: { x: S - 5 * str, z: 192 }, [TOPIEL]: { x: S - 52 * str, z: 336 }, [TURNIE]: { x: S + 56 * str, z: 64 } }, nurty: [nurt], brody: [0.18, 0.31, 0.445, 0.52, 0.6, 0.73, 0.82, 0.91].map((t) => na(nurt, t)) };
}

/** Jak daleko jest do wody jeziora: zero w wodzie, a na lądzie i na wyspie odległość do brzegu. `wglab` mówi, ile jest od brzegu w wodzie. */
export function doJeziora(J: Jezioro, x: number, z: number, seed: number): { d: number; wglab: number } {
  const d = hypot(x - J.x, z - J.z) + (fbm(x / 34, z / 34, seed + 211) - 0.5) * 46;
  return d > J.r ? { d: d - J.r, wglab: 0 } : d < J.wyspa ? { d: J.wyspa - d, wglab: 0 } : { d: 0, wglab: Math.min(J.r - d, d - J.wyspa) };
}
/** Odległość do najbliższego brodu albo grobli. */
export function doBrodu(u: Uklad, x: number, z: number, seed: number): number {
  let bd = 99;
  for (const q of u.brody) if (q.kat === undefined) bd = Math.min(bd, hypot(q.x - x, q.z - z));
  // Grobla wije się lekko, żeby nie wyglądała jak narysowana od linijki
  if (u.plycizny.length) { x += (fbm(x / 15, z / 15, seed + 221) - 0.5) * 15; z += (fbm(x / 15, z / 15, seed + 231) - 0.5) * 15; }
  for (const q of u.plycizny) { const dx = q.x2 - q.x, dz = q.z2 - q.z, t = Math.min(1, Math.max(0, ((x - q.x) * dx + (z - q.z) * dz) / (kw(dx) + kw(dz)))); bd = Math.min(bd, hypot(q.x + dx * t - x, q.z + dz * t - z)); }
  return bd;
}
