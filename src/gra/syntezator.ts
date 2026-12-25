// Dźwięki liczone w kodzie, tak samo jak modele: żadnych nagrań, tylko fale, szum i filtry. Każda funkcja oddaje gotową próbkę.
import { hash } from '../mapa/szum';

export const F = 32000;
const TAU = Math.PI * 2;
type Fala = Float32Array<ArrayBuffer>;
const nowa = (s: number): Fala => new Float32Array(Math.round(s * F));
const szum = (i: number, z: number) => hash(i, z, 1234) * 2 - 1;
/** Szum przepuszczony przez rezonans: `f` to wysokość, `q` ostrość. Z tego są stuki, trzaski i gruz. */
function rezonans(s: number, f: (t: number) => number, q: number, obw: (t: number) => number, z: number): Fala {
  const out = nowa(s); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / F, w = (TAU * Math.min(F * 0.45, f(t))) / F, a = Math.sin(w) / (2 * q), a0 = 1 + a, x = szum(i, z);
    const y = (a * x - a * x2 + 2 * Math.cos(w) * y1 - (1 - a) * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] = y * obw(t);
  }
  return out;
}
/** Suma tonów składowych o podanych wielokrotnościach, sile i czasie gaśnięcia. */
function tony(s: number, f: (t: number) => number, skladowe: [razy: number, sila: number, gasnie: number][], obw: (t: number) => number = () => 1): Fala {
  const out = nowa(s);
  for (const [razy, sila, gasnie] of skladowe) { let faza = 0; for (let i = 0; i < out.length; i++) { const t = i / F, w = f(t) * razy; faza += (TAU * w) / F; if (w < F * 0.45) out[i] += Math.sin(faza) * sila * Math.exp(-t / gasnie) * obw(t); } }
  return out;
}
/** Układa próbki jedna za drugą albo jedna na drugiej, każdą od podanej sekundy. */
function razem(s: number, ...co: [Fala, number, number?][]): Fala { const out = nowa(s); for (const [f, od, g = 1] of co) { const p = Math.round(od * F); for (let i = 0; i < f.length && p + i < out.length; i++) out[p + i] += f[i] * g; } return out; }
/** Do zadanej głośności, z miękkim początkiem i końcem, żeby nic nie trzaskało. Pętle mają zero, bo ich koniec już pasuje do początku. */
function gotowa(f: Fala, szczyt: number, wejscie = 0.002, wyjscie = 0.03): Fala {
  let m = 0, s = 0; for (const v of f) s += v; s /= f.length;
  for (let i = 0; i < f.length; i++) { f[i] = (f[i] - s) * (wejscie ? Math.min(1, i / F / wejscie, (f.length - 1 - i) / F / wyjscie) : 1); m = Math.max(m, Math.abs(f[i])); }
  for (let i = 0; i < f.length; i++) f[i] *= szczyt / (m || 1);
  return f;
}
/** Koniec przechodzi w początek, więc próbkę można grać w kółko. */
function petla(f: Fala, zakladka: number): Fala { const n = Math.round(zakladka * F), out = f.slice(0, f.length - n); for (let i = 0; i < n; i++) { const k = i / n; out[i] = out[i] * Math.sqrt(k) + f[out.length + i] * Math.sqrt(1 - k); } return out; }

const gasnie = (s: number) => (t: number) => Math.exp(-t / s);
const stuk = (f: number, z: number) => rezonans(0.16, () => f, 9, gasnie(0.03), z);
const metal = (f: number, dlugo: number, z: number) => razem(dlugo * 4, [tony(dlugo * 4, () => f, [[1, 0.5, dlugo], [1.51, 0.4, dlugo * 0.8], [2.17, 0.34, dlugo * 0.6], [2.93, 0.25, dlugo * 0.45], [4.1, 0.14, dlugo * 0.3]]), 0], [rezonans(0.05, () => 4200, 1, gasnie(0.012), z), 0, 0.8]);
/** Szarpnięta struna: krótki szum krąży w pętli i z każdym obiegiem traci ostrość. */
function struna(f: number, s: number, jasnosc: number, z: number): Fala {
  const out = nowa(s), n = Math.max(2, Math.round(F / f - 0.5)), k = new Float32Array(n); let p = 0;
  for (let i = 0; i < n; i++) { p += (szum(i, z) - p) * jasnosc; k[i] = p; }
  for (let i = 0, j = 0; i < out.length; i++, j = (j + 1) % n) { const v = k[j]; out[i] = v; k[j] = (v + k[(j + 1) % n]) * 0.4985; }
  return out;
}
/** Róg: ton dojrzewa, jaśnieje i lekko drży. */
const rog = (f: number, s: number) => razem(s, [tony(s, (t) => f * (1 - 0.03 * Math.exp(-t * 14) + 0.0035 * Math.sin(t * 32) * Math.min(1, t * 2)), [1, 2, 3, 4, 5, 6, 7, 8].map((h) => [h, h === 1 ? 0.6 : 1.1 / h ** 1.15, 99]), (t) => Math.min(1, t / 0.09) * Math.min(1, (s - t) / 0.35) * (0.75 + 0.25 * Math.min(1, t / 0.4))), 0], [rezonans(s, () => f * 3, 1.2, (t) => Math.min(1, t / 0.05) * Math.min(1, (s - t) / 0.3) * 0.12, 7), 0]);
const beben = (f: number) => razem(0.7, [tony(0.7, (t) => f * (1 + 0.7 * Math.exp(-t * 28)), [[1, 1, 0.16], [1.6, 0.3, 0.07]]), 0], [rezonans(0.06, () => 900, 0.8, gasnie(0.012), 5), 0, 0.5]);
const nuta = (n: number) => 440 * 2 ** ((n - 69) / 12);
const arpeggio = (nuty: number[], co: number, s: number) => razem(s, ...nuty.map((n, i): [Fala, number, number] => [struna(nuta(n), Math.min(2.2, s - i * co), 0.5, 40 + n), i * co, 0.9 - i * 0.04]));
/** Ćwierknięcie: kilka krótkich, szybko opadających gwizdów. */
const ptak = (f: number, ile: number, co: number, skok: number) => razem(ile * co + 0.15, ...Array.from({ length: ile }, (_, i): [Fala, number, number] => [tony(co * 0.8, (t) => f * (1 + skok * Math.sin((t / (co * 0.8)) * Math.PI) + (i % 2) * 0.12), [[1, 1, 9], [2, 0.12, 9]], (t) => Math.sin(Math.min(1, t / (co * 0.8)) * Math.PI) ** 2), i * co, 1 - i * 0.08]));

/** Wszystkie próbki. Liczą się dopiero wtedy, gdy są pierwszy raz potrzebne. */
export const PROBKI = {
  klik: () => gotowa(razem(0.05, [stuk(1500, 1), 0], [tony(0.05, () => 900, [[1, 0.25, 0.008]]), 0]), 0.22),
  postaw: () => gotowa(razem(0.4, [stuk(330, 2), 0], [stuk(520, 3), 0.11, 0.8], [stuk(260, 4), 0.2, 0.7]), 0.5),
  odmowa: () => gotowa(razem(0.36, [tony(0.16, (t) => 170 - t * 260, [[1, 1, 0.05], [2, 0.3, 0.03]]), 0], [tony(0.18, (t) => 140 - t * 230, [[1, 1, 0.06], [2, 0.3, 0.03]]), 0.13]), 0.36),
  gotowe: () => gotowa(razem(0.95, [stuk(700, 6), 0], [metal(1650, 0.05, 7), 0, 0.25], [stuk(760, 8), 0.19], [metal(1700, 0.05, 9), 0.19, 0.25], [stuk(640, 10), 0.38, 1.1], [metal(1600, 0.12, 11), 0.38, 0.4]), 0.42),
  ulepszona: () => gotowa(razem(2.6, [arpeggio([50, 57, 62, 65, 69], 0.11, 2.6), 0], [beben(70), 0, 0.5]), 0.5),
  skarb: () => gotowa(arpeggio([62, 65, 69, 74, 77], 0.08, 2.2), 0.45),
  rog: () => gotowa(razem(2.4, [rog(nuta(53), 0.9), 0], [rog(nuta(58), 1.5), 0.75]), 0.5),
  beben: () => gotowa(razem(1.1, [beben(62), 0], [beben(62), 0.24, 0.8]), 0.6),
  bitwa1: () => gotowa(razem(0.7, [metal(1180, 0.09, 12), 0], [metal(1720, 0.06, 13), 0.21, 0.6], [stuk(300, 14), 0.23, 0.8]), 0.34),
  bitwa2: () => gotowa(razem(0.7, [stuk(240, 15), 0], [metal(940, 0.11, 16), 0.08], [metal(2100, 0.05, 17), 0.3, 0.5]), 0.34),
  bitwa3: () => gotowa(razem(0.6, [metal(1430, 0.07, 18), 0], [metal(1330, 0.09, 19), 0.14, 0.8]), 0.3),
  mur: () => gotowa(razem(2.2, [rezonans(2.2, (t) => 190 - t * 45, 0.7, (t) => Math.min(1, t * 14) * Math.exp(-t / 0.7), 20), 0, 1.4], ...Array.from({ length: 13 }, (_, i): [Fala, number, number] => [stuk(180 + hash(i, 2, 9) * 420, 30 + i), 0.05 + hash(i, 1, 9) * 1.3, 0.9 - i * 0.04])), 0.6),
  /** Ogień bucha, a ktoś bije na alarm. */
  pozar: () => gotowa(razem(2.6, [rezonans(1.9, (t) => 260 + t * 700, 0.8, (t) => Math.min(1, t * 5) * Math.exp(-t / 0.6), 24), 0, 1.5], [metal(790, 0.42, 25), 0.3, 0.6], [metal(790, 0.42, 26), 0.68, 0.6], [metal(790, 0.42, 27), 1.06, 0.55], [metal(790, 0.5, 28), 1.44, 0.5]), 0.5),
  zburzona: () => gotowa(razem(3.2, [beben(48), 0, 1.2], [rezonans(3.2, (t) => 150 - t * 30, 0.6, (t) => Math.min(1, t * 8) * Math.exp(-t / 1.1), 21), 0, 1.6], ...Array.from({ length: 22 }, (_, i): [Fala, number, number] => [stuk(150 + hash(i, 4, 9) * 380, 50 + i), hash(i, 3, 9) * 2.2, 0.7 - i * 0.02])), 0.65),
  ryk: () => gotowa(razem(2.1, [tony(2.1, (t) => (72 - t * 14) * (1 + 0.05 * Math.sin(t * 170)), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((h) => [h, (h > 3 && h < 8 ? 1.3 : 0.7) / h ** 0.7, 99]), (t) => Math.min(1, t / 0.2) * Math.min(1, (2.1 - t) / 0.9) * (0.72 + 0.28 * Math.sin(t * 178))), 0], [rezonans(2.1, (t) => 520 - t * 130, 1.6, (t) => Math.min(1, t / 0.15) * Math.min(1, (2.1 - t) / 0.9), 22), 0, 1.5]), 0.6),
  zwyciestwo: () => gotowa(razem(5.2, [rog(nuta(50), 1.1), 0, 0.8], [rog(nuta(57), 1.1), 0.7, 0.8], [rog(nuta(62), 2.6), 1.4, 0.8], [rog(nuta(66), 2.6), 1.4, 0.55], [arpeggio([62, 66, 69, 74, 78, 81], 0.12, 3.2), 1.9, 1.2], [beben(62), 0], [beben(62), 0.7], [beben(56), 1.4, 1.2]), 0.6),
  porazka: () => gotowa(razem(5, [rog(nuta(57), 1.3), 0, 0.7], [rog(nuta(53), 1.3), 1, 0.7], [rog(nuta(50), 2.6), 2, 0.8], [beben(50), 0], [beben(50), 1], [beben(44), 2, 1.3]), 0.55),
  /** Ramię trebusza: skrzypi drewno, a potem świszcze powietrze. */
  rzut: () => gotowa(razem(1.5, [rezonans(0.5, (t) => 240 + 90 * Math.sin(t * 60) + t * 260, 14, (t) => Math.min(1, t * 12) * Math.exp(-t / 0.22), 110), 0, 2.2], [stuk(170, 111), 0.42, 1.6], [beben(70), 0.42, 0.5], [rezonans(0.9, (t) => 900 - t * 620, 2.2, (t) => Math.min(1, t * 9) * Math.exp(-t / 0.28), 112), 0.44, 0.8]), 0.45),
  /** Katapulta: krótkie szarpnięcie i trzask ramienia o belkę. */
  wyrzut: () => gotowa(razem(0.7, [stuk(230, 113), 0, 1.4], [struna(74, 0.4, 0.4, 114), 0, 0.7], [rezonans(0.5, (t) => 760 - t * 700, 2, (t) => Math.min(1, t * 14) * Math.exp(-t / 0.14), 115), 0.05, 0.7]), 0.32),
  /** Salwa z łuków: kilka cięciw jedna po drugiej i świst. */
  strzaly: () => gotowa(razem(0.75, ...Array.from({ length: 5 }, (_, i): [Fala, number, number] => [struna(150 + hash(i, 6, 9) * 90, 0.16, 0.55, 120 + i), i * 0.045 + hash(i, 7, 9) * 0.03, 0.55]), [rezonans(0.5, (t) => 3200 - t * 2600, 3, (t) => Math.min(1, t * 16) * Math.exp(-t / 0.13), 126), 0.05, 0.9]), 0.2),
  /** Głaz uderza: głuche tąpnięcie, a za nim sypie się gruz. */
  glaz: () => gotowa(razem(1.7, [beben(44), 0, 1.5], [rezonans(1.1, (t) => 170 - t * 60, 0.7, (t) => Math.exp(-t / 0.3), 130), 0, 1.5], ...Array.from({ length: 11 }, (_, i): [Fala, number, number] => [stuk(210 + hash(i, 8, 9) * 520, 131 + i), 0.05 + hash(i, 9, 9) ** 1.4 * 1.2, 0.75 - i * 0.05])), 0.6),
  /** Garniec ze smołą: pęka glina i bucha ogień. */
  garniec: () => gotowa(razem(1.5, ...Array.from({ length: 6 }, (_, i): [Fala, number, number] => [stuk(900 + hash(i, 10, 9) * 1500, 145 + i), hash(i, 11, 9) * 0.12, 0.6]), [rezonans(1.4, (t) => 300 + t * 520, 0.8, (t) => Math.min(1, t * 9) * Math.exp(-t / 0.4), 152), 0.04, 1.5]), 0.45),
  /** Oddział dostaje własny znak: dwa wojskowe sygnały rogu i werbel. */
  znak: () => gotowa(razem(1.9, [rog(nuta(57), 0.42), 0, 0.8], [rog(nuta(62), 1.2), 0.38, 0.9], [beben(74), 0, 0.5], [beben(74), 0.19, 0.4], [beben(74), 0.38, 0.7]), 0.45),
  /** Pękający lód: kilka suchych trzasków, a za każdym długi, opadający jęk całej tafli. */
  lod: () => gotowa(razem(2.4, ...[[0, 1], [0.34, 0.7], [0.5, 0.5], [1.05, 0.85]].flatMap(([od, g], i): [Fala, number, number][] => [[rezonans(0.05, () => 2600 - i * 300, 1.4, gasnie(0.012), 90 + i), od, g], [tony(1.1, (t) => (980 - i * 130) * Math.exp(-t * 3.2) + 95, [[1, 0.5, 0.35], [1.7, 0.25, 0.2]]), od, g * 0.8]])), 0.42),
  ptak1: () => gotowa(ptak(3100, 4, 0.12, 0.25), 0.2),
  ptak2: () => gotowa(ptak(2500, 2, 0.24, -0.18), 0.2),
  ptak3: () => gotowa(ptak(3900, 7, 0.065, 0.1), 0.15),
  sowa: () => gotowa(razem(1.9, ...[[0, 0.28], [0.55, 0.22], [0.85, 0.7]].map(([od, s]): [Fala, number] => [tony(s, (t) => 395 + 25 * Math.sin((t / s) * Math.PI), [[1, 1, 9], [2, 0.1, 9]], (t) => Math.sin((t / s) * Math.PI)), od])), 0.24),
  zaba: () => gotowa(tony(0.34, (t) => 118 + t * 60, [1, 2, 3, 4, 5, 6].map((h) => [h, h > 2 && h < 6 ? 1 : 0.4, 9]), (t) => Math.sin((t / 0.34) * Math.PI) * (0.5 + 0.5 * Math.sin(t * 270))), 0.2),
  swierszcz: () => gotowa(tony(0.9, () => 4300, [[1, 1, 9], [1.02, 0.4, 9]], (t) => Math.max(0, Math.sin(t * TAU * 26)) ** 2 * Math.max(0, Math.sin((t % 0.3) / 0.3 * Math.PI))), 0.09),
  wiatr: () => { const f = nowa(9); let a = 0, b = 0, c = 0; for (let i = 0; i < f.length; i++) { const s = szum(i, 60); a = a * 0.997 + s * 0.03; b = b * 0.985 + s * 0.05; c = c * 0.93 + s * 0.06; f[i] = a + b + c * 0.6; } return gotowa(petla(f, 1), 0.7, 0); },
  woda: () => gotowa(petla(razem(7, [rezonans(7, () => 620, 0.7, (t) => 0.8 + 0.2 * Math.sin(t * 2.7), 61), 0], [rezonans(7, (t) => 1300 + 500 * Math.sin(t * 5.1) * Math.sin(t * 1.9), 3, (t) => 0.6 + 0.4 * Math.sin(t * 7.3), 62), 0, 0.7]), 1), 0.5, 0),
  ogien: () => gotowa(petla(razem(6, [rezonans(6, () => 240, 0.6, () => 0.35, 63), 0], ...Array.from({ length: 46 }, (_, i): [Fala, number, number] => [rezonans(0.05, () => 900 + hash(i, 5, 9) * 2600, 2, gasnie(0.006), 70 + i), hash(i, 6, 9) * 5.9, 0.4 + hash(i, 7, 9)])), 0.5), 0.5, 0),
  /** Podkład muzyki: cicha kwinta, która powoli oddycha. */
  burdon: () => gotowa(petla(tony(17, () => nuta(38), [[1, 1, 999], [1.4983, 0.5, 999], [2.003, 0.45, 999], [2.9966, 0.16, 999], [4.01, 0.1, 999]], (t) => 0.8 + 0.2 * Math.sin((t / 16) * TAU)), 1), 0.5, 0),
} satisfies Record<string, () => Fala>;
export type Probka = keyof typeof PROBKI;
/** Pojedyncza nuta harfy do muzyki; `n` to numer klawisza, 69 to a. */
export const nutaHarfy = (n: number): Fala => gotowa(struna(nuta(n), 3.2, 0.35, n), 0.5, 0.002, 0.6);
