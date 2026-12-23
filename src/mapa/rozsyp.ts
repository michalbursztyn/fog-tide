import { BOR, G, KOSCI, LEGI, N, POLANA, POPIEL, TOPIEL, TURNIE, WRZOS, lin, pole, type Swiat } from './swiat';
import { fbm, hash, mix, noise, ramp } from './szum';
import { T } from './duszki';

export interface Sztuka { x: number; y: number; z: number; obr: number; s: number; sy: number; tint: string; cap: string; ile: number; jas: number }
export interface Rozsyp { sztuki: Map<string, Sztuka[]>; sciolka: { x: number; z: number; r: number; sila: number }[]; swiatla: { x: number; z: number; y: number; r: number; kol: [number, number, number] }[]; trawa: { x: number; y: number; z: number; w: number; h: number; kafel: number; tint: string; jas: number }[] }

interface Ctx { x: number; z: number; y: number; b: number; lv: number; stok: number; kraw: number; rz: number; gaj: number; plam: number; woda: number; pod: number }
interface Rodzaj { id: string; r: number; s: [number, number]; ile: (c: Ctx) => number; tint?: string[]; cap?: string; capIle?: number; wiatr?: boolean; sciolka?: number; wtopa?: number }
const las = (c: Ctx) => ramp(0.46, 0.6, c.gaj), polana = (c: Ctx) => 1 - las(c), stop = (c: Ctx) => (c.pod < 4.5 && c.pod > 0.4 ? 1 : 0), sucho = (c: Ctx) => (c.woda < 0.05 ? 1 : 0);

/** Drzewa i duże bryły każdego biomu. `ile` to szansa w danym miejscu, `r` to odstęp. */
const DUZE: Rodzaj[][] = [];
DUZE[LEGI] = [
  { id: 'brzoza', r: 1.5, s: [0.85, 1.25], ile: (c) => sucho(c) * (las(c) * 0.2 + 0.006), tint: ['#6b6131', '#5f5c30', '#746030', '#555830', '#635f30', '#7a5430'], sciolka: 1 },
  { id: 'grusza', r: 2.2, s: [0.85, 1.3], ile: (c) => sucho(c) * (las(c) * 0.05 + 0.01), tint: ['#474d2a', '#53532c', '#5f532c'], sciolka: 0.8 },
  { id: 'wierzba', r: 2.8, s: [0.8, 1.15], ile: (c) => sucho(c) * ramp(12, 5, c.rz) * 0.24, tint: ['#565a32', '#605f36', '#4f5531'], sciolka: 0.5 },
  { id: 'leszczyna', r: 1.3, s: [0.6, 1.1], ile: (c) => sucho(c) * (0.025 + las(c) * 0.07), tint: ['#444a28', '#534f2a', '#5e4a2a'] },
];
DUZE[BOR] = [
  { id: 'swierk', r: 1.45, s: [0.8, 1.35], ile: (c) => sucho(c) * (las(c) * 0.72 + 0.05), tint: ['#26352a', '#2b3a2a', '#223029', '#334029'], sciolka: 1 },
  { id: 'sosna', r: 1.7, s: [0.9, 1.25], ile: (c) => sucho(c) * (las(c) * 0.24 + 0.05), tint: ['#33422c', '#2c3c2c', '#3d482c'], sciolka: 0.9 },
  { id: 'mlodnik', r: 0.9, s: [0.6, 1.2], ile: (c) => sucho(c) * (0.05 + ramp(0.38, 0.47, c.gaj) * 0.12), tint: ['#33442c', '#2d3e2c'] },
  { id: 'klodaMech', r: 2.4, s: [0.8, 1.15], ile: () => 0.03, cap: '#46502a', capIle: 0.75 },
  { id: 'pniak', r: 1.2, s: [0.8, 1.3], ile: (c) => polana(c) * 0.03 + 0.012, cap: '#46502a', capIle: 0.5 },
  { id: 'glazMech', r: 2.1, s: [0.7, 1.5], ile: () => 0.03, cap: '#414b29', capIle: 0.85 },
];
DUZE[TOPIEL] = [
  { id: 'olcha', r: 1.7, s: [0.95, 1.7], ile: (c) => (c.woda < 0.6 ? las(c) * 0.13 + 0.03 : 0), tint: ['#4a4f30', '#525238', '#40472e'], sciolka: 0.6 },
  { id: 'wierzbaChora', r: 2.6, s: [0.8, 1.2], ile: (c) => sucho(c) * 0.045, tint: ['#54552f', '#484d2c', '#5c5735'], sciolka: 0.6 },
  { id: 'spruchnialy', r: 1.2, s: [0.6, 1], ile: (c) => (c.woda < 0.7 ? 0.05 : 0), cap: '#3f4626', capIle: 0.4 },
  { id: 'lukKorzeni', r: 1.6, s: [0.8, 1.4], ile: (c) => (c.woda < 0.8 ? 0.05 : 0), cap: '#3f4626', capIle: 0.4 },
];
DUZE[WRZOS] = [
  { id: 'tor', r: 3.2, s: [0.7, 1.35], ile: (c) => ramp(0.6, 0.72, c.plam) * 0.11 + 0.006, cap: '#6b6a4a', capIle: 0.35 },
  { id: 'krzywaSosna', r: 2.2, s: [0.8, 1.3], ile: (c) => las(c) * 0.05 + 0.006, tint: ['#3d4830', '#46502f'], wiatr: true, sciolka: 0.5 },
  { id: 'jalowiec', r: 1, s: [0.65, 1.2], ile: (c) => las(c) * 0.16 + 0.012, tint: ['#36432f', '#3f4a34', '#4a5136'] },
  { id: 'janowiec', r: 1.1, s: [0.7, 1.25], ile: (c) => ramp(0.5, 0.65, 1 - c.plam) * 0.11, tint: ['#4b5230', '#565631'] },
  { id: 'glazWrz', r: 1.5, s: [0.5, 1.2], ile: () => 0.035, cap: '#66664a', capIle: 0.4 },
];
DUZE[TURNIE] = [
  { id: 'iglica', r: 2.8, s: [0.7, 1.5], ile: (c) => ramp(0.58, 0.7, c.plam) * 0.13 + 0.008, cap: '#a9b2ba', capIle: 0.55 },
  { id: 'modrzew', r: 1.5, s: [0.75, 1.2], ile: (c) => (c.lv < 4 ? las(c) * 0.3 + 0.01 : 0), tint: ['#6e5730', '#625832', '#785e34', '#545334'], sciolka: 0.7 },
  { id: 'swierk', r: 1.5, s: [0.6, 1], ile: (c) => (c.lv < 4 ? las(c) * 0.16 : 0), tint: ['#28352f', '#2e3b33'], sciolka: 0.6 },
  { id: 'kosowka', r: 1.5, s: [0.6, 1.1], ile: (c) => 0.05 + las(c) * 0.09, tint: ['#2f3d30', '#364533', '#2a382f'] },
  { id: 'limba', r: 1.6, s: [0.9, 1.4], ile: () => 0.014 },
  { id: 'glazGora', r: 1.9, s: [0.6, 1.5], ile: () => 0.05, cap: '#a9b2ba', capIle: 0.5 },
];
DUZE[POPIEL] = [
  { id: 'zgliszcze', r: 1.3, s: [0.75, 1.3], ile: (c) => las(c) * 0.4 + 0.035, sciolka: 0.8 },
  { id: 'bazalt', r: 3, s: [0.6, 1.25], ile: (c) => ramp(0.58, 0.7, c.plam) * 0.12 + 0.006 },
  { id: 'krzewSpalony', r: 1.1, s: [0.35, 0.65], ile: () => 0.05 },
  { id: 'glazBaz', r: 1.6, s: [0.5, 1.2], ile: () => 0.03 },
];
DUZE[KOSCI] = [
  { id: 'ostaniec', r: 2.8, s: [0.65, 1.25], ile: (c) => ramp(0.57, 0.7, c.plam) * 0.13 + 0.006 },
  { id: 'akacja', r: 2.2, s: [0.8, 1.25], ile: (c) => las(c) * 0.05 + 0.01, tint: ['#6f6a38', '#7d6d3a', '#5f6135'], sciolka: 0.3 },
  { id: 'zebra', r: 3, s: [0.6, 1.15], ile: () => 0.011 },
  { id: 'kosci', r: 1.3, s: [0.6, 1.25], ile: () => 0.035 },
  { id: 'ciern', r: 1.3, s: [0.6, 1.2], ile: (c) => las(c) * 0.13 + 0.03, tint: ['#5a4a33', '#6a5638'] },
  { id: 'glazKre', r: 1.7, s: [0.5, 1.3], ile: () => 0.035 },
];
DUZE[POLANA] = [
  { id: 'dab', r: 3, s: [0.85, 1.25], ile: (c) => sucho(c) * (las(c) * 0.03 + 0.003), tint: ['#454d28', '#4f522b', '#585129'], sciolka: 0.9 },
  { id: 'jablon', r: 2.2, s: [0.8, 1.15], ile: (c) => sucho(c) * (las(c) * 0.05 + 0.004), tint: ['#505a2e', '#5b5c30', '#4a5530'], sciolka: 0.5 },
  { id: 'brzoza', r: 1.6, s: [0.8, 1.1], ile: (c) => sucho(c) * las(c) * 0.03, tint: ['#6b6131', '#5f5c30', '#635f30'], sciolka: 0.6 },
  { id: 'dzikaRoza', r: 1.3, s: [0.6, 1.1], ile: (c) => sucho(c) * (0.012 + las(c) * 0.05), tint: ['#4a5230', '#56552f'] },
  { id: 'glazPol', r: 1.8, s: [0.5, 1.2], ile: () => 0.009, cap: '#50552f', capIle: 0.5 },
];
/** Drobiazgi między dużymi i rumosz pod ścianami. */
const MALE: Rodzaj[][] = [];
MALE[LEGI] = [{ id: 'glazLas', r: 1.1, s: [0.4, 1], ile: (c) => stop(c) * 0.35 + 0.012, cap: '#4f5230', capIle: 0.5 }, { id: 'klodaBrzozy', r: 2, s: [0.7, 1], ile: (c) => las(c) * 0.03 }];
MALE[BOR] = [{ id: 'grzyby', r: 0.7, s: [0.35, 0.7], ile: (c) => las(c) * 0.05 }, { id: 'glazLas', r: 1.1, s: [0.4, 1.1], ile: (c) => stop(c) * 0.4 + 0.015, cap: '#414b29', capIle: 0.8 }];
MALE[TOPIEL] = [{ id: 'grzybSwieci', r: 0.9, s: [0.5, 1.25], ile: (c) => (c.woda < 0.05 ? ramp(0.56, 0.7, c.plam) * 0.14 + 0.006 : 0) }, { id: 'glazMech', r: 1.4, s: [0.35, 0.8], ile: (c) => stop(c) * 0.2 + 0.01, cap: '#3f4626', capIle: 0.9 }];
MALE[WRZOS] = [{ id: 'glazWrz', r: 1, s: [0.35, 0.9], ile: (c) => stop(c) * 0.35 + 0.02, cap: '#66664a', capIle: 0.4 }];
MALE[TURNIE] = [{ id: 'glazGora', r: 1, s: [0.3, 0.9], ile: (c) => stop(c) * 0.5 + 0.04, cap: '#a9b2ba', capIle: 0.4 }];
MALE[POPIEL] = [{ id: 'glazBaz', r: 1, s: [0.35, 0.9], ile: (c) => stop(c) * 0.4 + 0.02 }];
MALE[KOSCI] = [{ id: 'glazKre', r: 1, s: [0.35, 0.9], ile: (c) => stop(c) * 0.4 + 0.02 }, { id: 'kosci', r: 1, s: [0.35, 0.7], ile: () => 0.014 }];

MALE[POLANA] = [{ id: 'glazPol', r: 1, s: [0.25, 0.6], ile: (c) => stop(c) * 0.25 + 0.006, cap: '#50552f', capIle: 0.5 }];

type Zdzblo = [number, number, [number, number], [number, number], string[], ((c: Ctx) => number)?];
/** Trawy: kafel, waga, szerokość, wysokość, kolory, warunek. */
const TRAWY: Zdzblo[][] = [];
TRAWY[LEGI] = [[T.trawaSr, 5, [1, 1.4], [0.7, 1.15], ['#5b5a2c', '#666030', '#4f522a']], [T.klosy, 5, [1, 1.4], [1.1, 1.7], ['#7a6c36', '#867340', '#6f6634'], (c) => ramp(0.46, 0.6, c.plam) * 2], [T.trawa, 4, [1, 1.3], [0.5, 0.8], ['#55562b', '#605a2d']], [T.kwiatA, 0.45, [0.9, 1.1], [0.8, 1.1], ['#5b5a2c']], [T.kwiatB, 0.7, [0.9, 1.2], [0.8, 1.2], ['#5b5a2c', '#666030']], [T.trzcina, 7, [1.1, 1.5], [1.5, 2.3], ['#6d6438', '#5f5c34'], (c) => ramp(6.4, 4.6, c.rz)], [T.paproc, 1, [1.1, 1.5], [0.7, 1], ['#4f5a2a'], las]];
TRAWY[BOR] = [[T.paproc, 5, [1.3, 2.1], [0.9, 1.5], ['#414f2a', '#4a552b', '#394628'], (c) => las(c) + 0.25], [T.trawa, 2, [1, 1.3], [0.4, 0.7], ['#3a4426', '#444a28']], [T.turzyca, 1.6, [0.9, 1.3], [0.6, 1], ['#3d4727', '#4d4d2a']], [T.paproc, 0.45, [1.2, 1.7], [0.8, 1.2], ['#55482a', '#5a442a']], [T.grzybki, 0.4, [0.6, 0.8], [0.5, 0.7], ['#8a7c62']], [T.chrust, 0.7, [1, 1.4], [0.5, 0.8], ['#3f3227']]];
TRAWY[TOPIEL] = [[T.turzyca, 5, [1, 1.6], [0.8, 1.4], ['#4c4f2c', '#575430', '#43482a'], sucho], [T.trzcina, 5, [1.1, 1.7], [1.7, 2.9], ['#6c6238', '#5c5834', '#776a40'], (c) => (c.woda > -0.32 && c.woda < 0.5 ? 2.2 : 0) * ramp(0.48, 0.58, c.plam)], [T.palka, 2.4, [1, 1.4], [1.7, 2.6], ['#5f5b34', '#54562f'], (c) => (c.woda > -0.2 && c.woda < 0.45 ? 1 : 0) * ramp(0.52, 0.44, c.plam)], [T.lilia, 3, [1.1, 1.9], [0, 0], ['#4b5a2c', '#56602f', '#3f5030'], (c) => (c.woda > 0.35 ? ramp(0.5, 0.62, c.plam) * 2 : 0)], [T.trawa, 2, [1, 1.3], [0.4, 0.7], ['#474a29'], sucho]];
TRAWY[WRZOS] = [[T.wrzosA, 7, [1.1, 1.7], [0.6, 1], ['#4a4a34', '#514835', '#434633'], (c) => ramp(0.4, 0.52, c.plam) * 1.6], [T.wrzosB, 4, [1.1, 1.6], [0.6, 0.95], ['#454838', '#4c4a3a'], (c) => ramp(0.62, 0.46, c.plam)], [T.wlosnica, 4, [1, 1.4], [0.8, 1.3], ['#7b6c45', '#6f6442', '#86764e'], (c) => ramp(0.52, 0.4, c.plam) + 0.15], [T.trawa, 2, [1, 1.3], [0.4, 0.7], ['#5c5638']], [T.oset, 0.5, [0.8, 1], [0.9, 1.3], ['#59593a']]];
TRAWY[TURNIE] = [[T.gorska, 5, [1, 1.4], [0.4, 0.7], ['#57573e', '#616048', '#4e523c']], [T.trawa, 2, [1, 1.3], [0.4, 0.7], ['#5a573a', '#4d5139'], (c) => (c.lv < 4 ? 1 : 0.2)], [T.wlosnica, 1, [0.9, 1.3], [0.6, 1], ['#77704f'], (c) => (c.lv < 4 ? 1 : 0.1)], [T.kwiatB, 0.25, [0.7, 0.9], [0.5, 0.7], ['#57573e']]];
TRAWY[POPIEL] = [[T.chrust, 2.4, [0.9, 1.4], [0.5, 1], ['#1d1918', '#2a2422']], [T.pedy, 0.7, [0.9, 1.2], [0.8, 1.4], ['#4a3b2c', '#54402e'], (c) => ramp(0.55, 0.66, c.plam) * 2], [T.trawa, 1.2, [0.9, 1.2], [0.35, 0.6], ['#3a342d', '#443b2f']]];
TRAWY[KOSCI] = [[T.wlosnica, 4, [1, 1.4], [0.7, 1.3], ['#8a7c50', '#978658', '#7c7048'], (c) => ramp(0.4, 0.55, c.plam) + 0.2], [T.trawa, 2.4, [1, 1.3], [0.4, 0.7], ['#7e7349', '#8a7a4c']], [T.chrust, 0.8, [1, 1.4], [0.5, 0.8], ['#5a4a36']], [T.oset, 0.5, [0.8, 1.1], [0.9, 1.4], ['#6c6640']]];
TRAWY[POLANA] = [[T.trawaSr, 5, [1, 1.4], [0.5, 0.85], ['#565c2e', '#616231', '#4c552c']], [T.trawa, 5, [1, 1.4], [0.4, 0.7], ['#525a2d', '#5d5f30']], [T.koniczyna, 3, [1, 1.4], [0.4, 0.55], ['#46532b', '#4e592d'], (c) => ramp(0.5, 0.4, c.plam) * 1.5], [T.klosy, 2.6, [1, 1.3], [0.8, 1.2], ['#786c38', '#847342'], (c) => ramp(0.52, 0.64, c.plam) * 2], [T.kwiatB, 0.8, [0.8, 1.1], [0.6, 0.9], ['#565c2e']], [T.chaber, 0.6, [0.8, 1.1], [0.7, 1], ['#565c2e'], (c) => ramp(0.48, 0.6, c.plam) * 2], [T.kwiatA, 0.3, [0.8, 1], [0.7, 0.95], ['#565c2e']]];
const GESTO = [0.85, 0.5, 0.52, 0.74, 0.34, 0.22, 0.36, 0.66];

/** `bezTraw` wystarcza zasadom i botom, które grają bez obrazu. */
export function rozsyp(w: Swiat, bezTraw = false): Rozsyp {
  const s = w.seed, sztuki = new Map<string, Sztuka[]>(), out: Rozsyp = { sztuki, sciolka: [], swiatla: [], trawa: [] }, CELL = 4, M = N / CELL, kosz: { x: number; z: number; r: number }[][] = Array.from({ length: M * M }, () => []);
  const wolne = (x: number, z: number, r: number) => { const a = (x / CELL) | 0, b = (z / CELL) | 0; for (let j = Math.max(0, b - 2); j <= Math.min(M - 1, b + 2); j++) for (let i = Math.max(0, a - 2); i <= Math.min(M - 1, a + 2); i++) for (const q of kosz[j * M + i]) if ((q.x - x) ** 2 + (q.z - z) ** 2 < (q.r + r) ** 2) return false; return true; };
  const ctx = (x: number, z: number): Ctx => { const y = w.wys(x, z), wd = lin(w.wodaH, x * 2, z * 2, G, 0), stok = Math.max(Math.abs(w.wys(x + 0.6, z) - w.wys(x - 0.6, z)), Math.abs(w.wys(x, z + 0.6) - w.wys(x, z - 0.6))) / 1.2; let pod = 99; for (let k = 1; k <= 4; k++) { const d = -lin(w.sdf[k], x, z); if (d > 0 && d < pod) pod = d; } return { x, z, y, b: w.biomAt(x, z), lv: w.poziom[pole(x, z)], stok, kraw: lin(w.krawedz, x, z), rz: lin(w.rzeka, x, z), gaj: fbm(x / 15, z / 15, s + 301), plam: fbm(x / 8, z / 8, s + 302), woda: wd > -50 ? wd - y : -9, pod }; };
  const poloz = (R: Rodzaj, c: Ctx, i: number) => {
    const sk = mix(R.s[0], R.s[1], hash(i, 21, s) ** 1.3), t = R.tint ? R.tint[Math.floor(hash(i, 22, s) * R.tint.length)] : '#ffffff', q: Sztuka = { x: c.x, y: c.y - 0.08 - Math.min(0.6, c.stok * 0.35), z: c.z, obr: R.wiatr ? (hash(i, 23, s) - 0.5) * 0.7 : hash(i, 23, s) * 6.283, s: sk, sy: sk * (0.92 + hash(i, 24, s) * 0.18), tint: t, cap: R.cap ?? '#000000', ile: R.cap ? R.capIle! * (0.7 + hash(i, 25, s) * 0.5) * (R.cap === '#a9b2ba' ? ramp(9, 24, c.y) : 1) : 0, jas: 0.86 + hash(i, 26, s) * 0.28 };
    (sztuki.get(R.id) ?? sztuki.set(R.id, []).get(R.id)!).push(q); kosz[((c.z / CELL) | 0) * M + ((c.x / CELL) | 0)].push({ x: c.x, z: c.z, r: R.r * sk }); if (R.sciolka) out.sciolka.push({ x: c.x, z: c.z, r: 2.6 * sk, sila: R.sciolka }); if (R.id === 'grzybSwieci') out.swiatla.push({ x: c.x, y: c.y + 0.6, z: c.z, r: 3.6 * sk + 1, kol: [0.05, 0.3, 0.22] });
  };
  // znaki rozpoznawcze i miejsca pod przyszłe lokacje zostają puste
  const Z = [...w.znaki, { ...w.znaki[POLANA], x: w.starty[1].x + 27, z: w.starty[1].z - 27 }];
  Z.forEach((p, i) => { const b = p.biom, y = w.wys(p.x, p.z); (sztuki.get('Z' + b) ?? sztuki.set('Z' + b, []).get('Z' + b)!).push({ x: p.x, y: y - 0.1, z: p.z, obr: [0.4, -0.3, -0.4, -0.2, -0.35, 0, -0.5, i > POLANA ? 2.6 : 0.3][b], s: [1.05, 1.1, 1.3, 1.15, 1.2, 1.25, 1.3, 1][b], sy: [1.05, 1.1, 1.3, 1.15, 1.2, 1.25, 1.3, 1][b], tint: ['#66602e', '#3d4526', '#4a4e2c', '#fff', '#fff', '#fff', '#fff', '#4d5229'][b], cap: ['#000', '#46502a', '#3f4626', '#6b6a4a', '#a9b2ba', '#000', '#000', '#50552f'][b], ile: [0, 0.35, 0.3, 0.35, 0.5, 0, 0, 0.4][b], jas: 1 }); out.sciolka.push({ x: p.x, z: p.z, r: [8, 10, 5, 4, 5, 9, 5, 5][b], sila: [0.9, 1, 0.5, 0.3, 0.3, 1, 0.3, 0.7][b] }); });
  const P = w.znaki[POPIEL]; out.swiatla.push({ x: P.x, y: w.wys(P.x, P.z) + 1, z: P.z, r: 15, kol: [1.5, 0.44, 0.08] });
  const V = w.znaki[TOPIEL]; for (const [a, d, y] of [[0.4, 3.4, 1.2], [2.3, 4.2, 2.6], [4.4, 3.8, 0.9]]) { const x = V.x + Math.cos(a) * d, z = V.z + Math.sin(a) * d; out.swiatla.push({ x, y: w.wys(x, z) + y, z, r: 8, kol: [0.10, 0.34, 0.20] }); }
  for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283 + hash(i, 31, s) * 0.3, d = 8.6 + hash(i, 32, s) * 2.6, c = ctx(P.x + Math.cos(a) * d, P.z + Math.sin(a) * d); if (hash(i, 33, s) < 0.72) poloz({ id: 'bazalt', r: 1.7, s: [0.45, 0.85], ile: () => 1 }, c, 900 + i); }
  // Odległość do najbliższego pustego miejsca, liczona raz: znaki, lokacje, tereny osad i Polany o nierównym brzegu, podejścia
  const puste = new Float32Array(N * N).fill(99), obrys = (px: number, pz: number, r: number, f: (x: number, z: number, d: number) => number) => { for (let z = Math.max(0, (pz - r) | 0); z < Math.min(N, pz + r + 1); z++) for (let x = Math.max(0, (px - r) | 0); x < Math.min(N, px + r + 1); x++) { const i = z * N + x; puste[i] = Math.min(puste[i], f(x + 0.5, z + 0.5, Math.hypot(x + 0.5 - px, z + 0.5 - pz))); } };
  for (const p of Z) obrys(p.x, p.z, p.r + 3, (_x, _z, d) => d - p.r); for (const p of w.miejsca) obrys(p.x, p.z, p.r + 3, (_x, _z, d) => d - p.r + 1);
  for (const p of [...w.osady, ...w.starty.map((q) => ({ ...q, r: 22 }))]) obrys(p.x, p.z, p.r + 4, (x, z, d) => d - p.r + noise(x / 4.5, z / 4.5, s + 320) * 6 - 0.5);
  for (const p of w.podejscia) obrys(p.x, p.z, Math.hypot(p.dl / 2 + 1, p.szer), (x, z) => (Math.abs((x - p.x) * -p.nz + (z - p.z) * p.nx) < p.szer - 1 && Math.abs((x - p.x) * p.nx + (z - p.z) * p.nz) < p.dl / 2 + 1 ? -99 : 99));
  const zakaz = (x: number, z: number, r: number) => puste[pole(x, z)] < r;
  const siej = (tab: Rodzaj[][], ile: number, sol: number, male: boolean) => {
    for (let i = 0; i < ile; i++) {
      const x = 2 + hash(i, sol, s) * (N - 4), z = 2 + hash(i, sol + 1, s) * (N - 4), c = ctx(x, z); if (c.stok > 0.95) continue; const naSzlaku = lin(w.szlak, x, z) > 0.04; if (naSzlaku && !male) continue; if (c.rz < 5.2 && c.b !== TOPIEL && !(male && c.rz > 2)) continue;
      let u = hash(i, sol + 2, s); for (const R of tab[c.b]) { const p = R.ile(c); if (u < p) { if ((c.woda < 0.05 || c.b === TOPIEL) && !(c.kraw < 1.6 && !male) && !zakaz(x, z, male ? -2.5 : 0.8) && !(naSzlaku && R.r > 0.8) && wolne(x, z, R.r)) poloz(R, c, i + sol * 100000); break; } u -= p; }
    }
  };
  // Trzy zagajniki na skraju każdej Polany, lustrzanie dla obu graczy: pierwszy drwal ma gdzie stanąć
  w.starty.forEach((p, kto) => { for (let k = 0; k < 3; k++) { const a0 = [-1.25, 0.55, 2.5][k], cx = p.x + Math.cos(a0) * 33 * (kto ? -1 : 1), cz = p.z + Math.sin(a0) * 33; let mam = 0; for (let i = 0; i < 160 && mam < 15; i++) { const id = 800000 + kto * 10000 + k * 1000 + i, a = hash(id, 1, s) * 6.283, d = Math.sqrt(hash(id, 2, s)) * 9, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, c = ctx(x, z), R = DUZE[POLANA][[0, 2, 2, 1, 2][i % 5]]; if (c.stok > 0.6 || c.woda > 0 || c.kraw < 1.6 || lin(w.szlak, x, z) > 0.04 || !wolne(x, z, R.r * 0.8)) continue; poloz({ ...R, r: R.r * 0.8 }, c, id); mam++; } } });
  const NA = (N / 256) ** 2; siej(DUZE, 62000 * NA, 400, false); siej(MALE, 34000 * NA, 500, true);
  // kamienie w rzece, gęściej na brodach
  for (let i = 0; i < 5200 * NA; i++) { const x = 2 + hash(i, 601, s) * (N - 4), z = 2 + hash(i, 602, s) * (N - 4), r = lin(w.rzeka, x, z); if (r > 5) continue; const br = w.brody.some((b) => Math.hypot(b.x - x, b.z - z) < 4.5); if (hash(i, 603, s) < (br ? 0.6 : 0.2)) { const c = ctx(x, z); if (c.stok < 1.4 && wolne(x, z, 0.8)) poloz({ id: c.b === TURNIE ? 'glazGora' : 'glazLas', r: 0.7, s: br ? [0.3, 0.55] : [0.3, 0.85], ile: () => 1, cap: '#454c2c', capIle: 0.35 }, { ...c, y: c.y + 0.1 }, 700000 + i); } }
  if (bezTraw) return out;
  // trawy
  const K = 0.6, D = Math.floor(N / K);
  for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) {
    const id = j * D + i, x = (i + hash(id, 1, s + 7)) * K, z = (j + hash(id, 2, s + 7)) * K; if (x < 0.5 || z < 0.5 || x > N - 0.5 || z > N - 0.5) continue; const b = w.biomAt(x + (hash(id, 9, s) - 0.5) * 4, z + (hash(id, 10, s) - 0.5) * 4); if (hash(id, 3, s) > GESTO[b] * (0.35 + 1.1 * noise(x / 5, z / 5, s + 310))) continue;
    const c = ctx(x, z); c.b = b; if (c.stok > 0.85 || lin(w.szlak, x, z) > 0.12 + hash(id, 11, s) * 0.3) continue; let sum = 0; const wag = TRAWY[b].map((t) => { const v = (c.woda > 0.06 && t[0] !== T.trzcina && t[0] !== T.palka && t[0] !== T.lilia) || (c.rz < 4 && c.woda > 0.4 && b !== TOPIEL) ? 0 : t[1] * (t[5]?.(c) ?? 1); sum += v; return v; }); if (sum < 0.4) continue;
    let u = hash(id, 4, s) * Math.max(sum, 3), k = 0; while (k < wag.length && u >= wag[k]) u -= wag[k++]; if (k >= wag.length) continue; const t = TRAWY[b][k], m = zakaz(x, z, -3) ? 0.7 : 1;
    out.trawa.push({ x, y: t[0] === T.lilia ? c.y + c.woda + 0.03 : c.y - 0.06, z, w: mix(t[2][0], t[2][1], hash(id, 5, s)), h: mix(t[3][0], t[3][1], hash(id, 6, s)) * m, kafel: t[0], tint: t[4][Math.floor(hash(id, 7, s) * t[4].length)], jas: 0.85 + hash(id, 8, s) * 0.3 });
  }
  return out;
}
