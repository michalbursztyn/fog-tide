// Grody z odnogą: ten sam główny budynek co poziom niżej w kierunku, a na nim i wokół niego to, z czego żyje odnoga.
// Każdą poznaje się z daleka po jednej dużej rzeczy: sieciach, rogach, żebrach olbrzyma, katapulcie, klatce, wieży, wadze albo latarni.
import { hex, type Bryla, type V } from '../mapa/bryly';
import { hash } from '../mapa/szum';
import { Budowla, DYM, GRACZ, KOL, MODELE, OGIEN, razy } from './modele';
import { ODNOGI, type Odnoga } from './zasady';

const K = { kosc: hex('#b5ab93'), staraKosc: hex('#8b8168'), siec: hex('#8d8466'), ryba: hex('#8d979b'), tur: hex('#3a2b1f'), rog: hex('#b8a987'), stal: hex('#a9afb3'), zloto: hex('#a8862f'), wloka: hex('#3a2f24') };
/** Światło, które przebija mgłę; ten sam odcień mają oczy tego, co z niej wychodzi. */
export const TURKUS: V = [0.25, 1.05, 0.9];
const S = { tryb: 2 };
/** Główny budynek kierunku na najwyższym poziomie, do którego dokłada się resztę. */
const baza = (n: string): Budowla => MODELE[n]() as Budowla;

/** Łódź dziobem w stronę `kat`. */
function lodz(b: Budowla, x: number, y: number, z: number, kat: number, L = 3.4): Budowla {
  const c = Math.cos(kat), s = Math.sin(kat), P = (u: number, v: number, w: number): V => [x + u * c - w * s, y + v, z + u * s + w * c], n = 6, H = 0.62;
  const szer = (t: number) => 0.62 * Math.sin(Math.min(1, 0.22 + t * 0.95) * Math.PI) ** 0.6 + 0.04, wys = (t: number) => H + 0.42 * (2 * t - 1) ** 4;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, u0 = (t0 - 0.5) * L, u1 = (t1 - 0.5) * L;
    for (const e of [-1, 1]) {
      const a = P(u0, wys(t0), e * szer(t0)), d = P(u1, wys(t1), e * szer(t1)), a0 = P(u0 * 0.86, 0, e * szer(t0) * 0.42), d0 = P(u1 * 0.86, 0, e * szer(t1) * 0.42), k = razy(KOL.deska, 0.75 + (i % 2) * 0.25);
      b.czworo(a0, d0, d, a, k).czworo(a, d, d0, a0, razy(k, 0.6)).drag(a, d, 0.055, KOL.jasna);
    }
    b.czworo(P(u0 * 0.86, 0.12, -szer(t0) * 0.5), P(u0 * 0.86, 0.12, szer(t0) * 0.5), P(u1 * 0.86, 0.12, szer(t1) * 0.5), P(u1 * 0.86, 0.12, -szer(t1) * 0.5), KOL.belka);
  }
  for (const u of [-0.7, 0.35]) b.drag(P(u, 0.42, -0.55), P(u, 0.42, 0.55), 0.08, KOL.jasna);
  return b.drag(P(-0.9, 0.55, 0.2), P(1.1, 0.85, 0.75), 0.045, KOL.jasna);
}
/** Sieć rozwieszona między dwoma słupami. */
function siec(b: Budowla, x0: number, z0: number, x1: number, z1: number, h: number): Budowla {
  const P = (t: number, y: number): V => [x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t], zwis = (t: number) => h - Math.sin(t * Math.PI) * h * 0.2, n = 7;
  b.slup(x0, -0.2, z0, h + 0.5, 0.17, KOL.belka).slup(x1, -0.2, z1, h + 0.5, 0.17, KOL.belka);
  for (let i = 0; i < n; i++) {
    const a = i / n, c = (i + 1) / n;
    b.drag(P(a, zwis(a)), P(c, zwis(c)), 0.045, KOL.jasna);
    for (let r = 0; r < 4; r++) { const y = (t: number, q: number) => 0.45 + (zwis(t) - 0.45) * (q / 4); b.drag(P(a, y(a, r)), P(c, y(c, r + 1)), 0.022, K.siec).drag(P(a, y(a, r + 1)), P(c, y(c, r)), 0.022, K.siec); }
    if (i % 2) b.blok(P(a, 0)[0], zwis(a) - 0.12, P(a, 0)[2], 0.17, 0.17, 0.17, KOL.slomka);
  }
  return b;
}
const ryby = (b: Budowla, x: number, z: number, n: number): Budowla => { b.drag([x, 1.5, z - 0.9], [x, 1.5, z + 0.9], 0.05, KOL.jasna).slup(x, 0, z - 0.9, 1.6, 0.11, KOL.belka).slup(x, 0, z + 0.9, 1.6, 0.11, KOL.belka); for (let i = 0; i < n; i++) b.blok(x, 0.88, z - 0.7 + (i * 1.4) / (n - 1), 0.1, 0.58, 0.17, razy(K.ryba, 0.8 + hash(i, 1, 5) * 0.5), { zwez: 0.4 }); return b; };

function rybacy(): Budowla {
  const b = siec(baza('zywnosc2'), 1.6, 5.3, 5.3, 3.1, 2.9);
  lodz(b, 5, 0.12, -1.3, 1.1, 3.6); ryby(b, 1.1, 3.4, 5);
  // Wielka ryba na szczycie dachu, bokiem do każdego, kto podchodzi
  b.slup(2.9, 5.2, 0, 1.7, 0.16, KOL.belka); b.rura([[2.9, 7.3, -1.15], [2.9, 7.35, -0.5], [2.9, 7.4, 0.45], [2.9, 7.35, 1.35]], [0.08, 0.5, 0.58, 0.14], 7, (_t, k) => razy(K.ryba, 0.8 + (k % 2) * 0.35), 0, true);
  for (const y of [8, 6.65]) { b.tri([2.9, 7.3, -1], [2.9, y, -1.9], [2.9, 7.35, -1.65], K.ryba); b.tri([2.9, 7.35, -1.65], [2.9, y, -1.9], [2.9, 7.3, -1], K.ryba); }
  return b.blok(3.34, 7.45, 0.85, 0.1, 0.17, 0.17, KOL.dziura);
}
function turek(b: Budowla, x: number, z: number, kat: number): void {
  const c = Math.cos(kat), s = Math.sin(kat), P = (u: number, y: number, w: number): V => [x + u * c - w * s, y, z + u * s + w * c], q = (u: number, y: number, w: number, dx: number, dy: number, dz: number, k: V) => { const p = P(u, y, w); b.blok(p[0], p[1], p[2], dx, dy, dz, k, { kat }); };
  for (const u of [-0.55, 0.5]) for (const w of [-0.22, 0.22]) q(u, 0, w, 0.2, 0.65, 0.18, razy(K.tur, 0.7));
  q(0, 0.6, 0, 1.6, 0.72, 0.68, K.tur); q(0.4, 1.1, 0, 0.7, 0.4, 0.58, razy(K.tur, 1.2)); q(1, 0.85, 0, 0.55, 0.42, 0.4, razy(K.tur, 1.15)); q(1.27, 0.82, 0, 0.14, 0.26, 0.32, K.staraKosc);
  for (const w of [-1, 1]) b.drag(P(0.95, 1.25, w * 0.15), P(1.05, 1.3, w * 0.52), 0.06, K.rog).drag(P(1.05, 1.3, w * 0.52), P(1.3, 1.62, w * 0.5), 0.045, K.rog);
}
function hodowcy(): Budowla {
  const b = baza('zywnosc2');
  b.plot([[1.1, 2.7], [5.3, 2.4], [5.1, 4.9], [2.2, 6], [0.4, 5.2], [1.1, 2.7]], 1); turek(b, 2.2, 4.4, 0.5); turek(b, 4, 3.6, 2.6);
  // Para rogów większych od drzwi nad wejściem do hali
  for (const z of [-1, 1]) b.rura([[2.8, 4.9, z * 0.15], [3.15, 5.3, z * 1.1], [3.4, 6.3, z * 1.9], [3.3, 7.5, z * 1.7]], [0.3, 0.28, 0.2, 0.04], 6, (t) => razy(K.rog, 0.75 + t * 0.55), 0, true);
  return b.blok(3, 4.5, 0, 0.5, 0.95, 0.6, K.kosc, { zwez: 1.25 }).blok(3.25, 4.95, 0.22, 0.1, 0.2, 0.18, KOL.dziura).blok(3.25, 4.95, -0.22, 0.1, 0.2, 0.18, KOL.dziura).snopek(1.2, 5.6, 0.8);
}
function kopacze(): Budowla {
  const b = baza('rzemioslo2');
  // Dół, z którego wystają żebra olbrzyma
  b.blok(3.6, 0.02, 3.1, 3.2, 0.08, 2.9, KOL.dziura, { kat: 0.3 });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; b.blok(3.6 + Math.cos(a) * 1.95, -0.15, 3.1 + Math.sin(a) * 1.8, 0.95, 0.4 + hash(i, 1, 7) * 0.35, 0.8, razy(KOL.ziemia, 0.8 + hash(i, 2, 7) * 0.5), { kat: a, zwez: 0.6 }); }
  for (let i = 0; i < 4; i++) for (const e of [-1, 1]) { const x = 2.4 + i * 0.75, h = 2.7 - Math.abs(i - 1.4) * 0.35; b.rura([[x, -0.1, 3.1 + e * 0.95], [x + 0.05, h * 0.6, 3.1 + e * 1.4], [x + 0.1, h, 3.1 + e * 0.75], [x + 0.12, h * 1.05, 3.1 + e * 0.18]], [0.17, 0.15, 0.11, 0.04], 5, (t) => razy(K.kosc, 0.65 + t * 0.5), 0, true); }
  // Kołowrót z wiadrem i stare miecze wbite w hałdę
  for (const e of [-1, 1]) b.drag([4.9, 0, 0.9 + e * 0.75], [4.9, 2.2, 0.9 + e * 0.2], 0.12, KOL.belka); b.drag([4.9, 1.75, 0.2], [4.9, 1.75, 1.7], 0.15, KOL.jasna).drag([4.9, 1.7, 0.9], [4.9, 0.75, 0.9], 0.03, KOL.plotno).blok(4.9, 0.35, 0.9, 0.42, 0.42, 0.42, KOL.deska, { zwez: 1.15 });
  b.blok(4.5, -0.15, -2.5, 1.9, 0.8, 1.5, KOL.ziemia, { zwez: 0.45 });
  for (const [x, z, k] of [[4.3, -2.7, 0.15], [4.7, -2.2, -0.2], [4.9, -2.9, 0.3]]) b.drag([x, 0.3, z], [x + k, 1.75, z + k * 0.5], 0.07, razy(K.stal, 0.6)).drag([x + k * 0.75 - 0.05, 1.4, z + k * 0.4 - 0.26], [x + k * 0.75, 1.4, z + k * 0.4 + 0.26], 0.06, K.zloto);
  return b;
}
/** Katapulta: rama na kołach i ramię z czerpakiem. `skala` pozwala postawić w grodzie większą niż w polu. */
export function machina(b: Budowla, x: number, z: number, m: number, gotowa: boolean, /** Dokąd sięga ramię: opuszczone do strzału albo uniesione. */ ramie: [number, number] = [-2.25, 2.35]): Budowla {
  const P = (u: number, y: number, w: number): V => [x + u * m, y * m, z + w * m];
  for (const w of [-0.75, 0.75]) { b.drag(P(-1.7, 0.6, w), P(1.7, 0.6, w), 0.15 * m, KOL.deska).drag(P(0.45, 0.6, w), P(0.45, 2.35, w * 0.85), 0.14 * m, KOL.belka).drag(P(-0.7, 0.65, w), P(0.42, 1.9, w * 0.88), 0.09 * m, KOL.belka).drag(P(1.4, 0.65, w), P(0.5, 1.9, w * 0.88), 0.09 * m, KOL.belka); for (const u of [-1.25, 1.25]) if (gotowa || u > 0) b.staw({ x: x + u * m, y: 0.48 * m, poza: -1 / (0.48 * m) }, () => b.kolo(x + u * m, 0.48 * m, z + w * 1.28 * m, 0.48 * m)); }
  for (const u of [-1.6, 0, 1.6]) b.drag(P(u, 0.6, -0.8), P(u, 0.6, 0.8), 0.12 * m, KOL.belka);
  b.drag(P(0.45, 2.3, -0.8), P(0.45, 2.3, 0.8), 0.16 * m, KOL.jasna).rura([P(0.1, 0.95, -0.7), P(0.1, 0.95, 0.7)], [0.24 * m, 0.24 * m], 7, () => KOL.plotno, 0, true);
  const k = P(ramie[0] - 0.1, ramie[1], 0);
  b.staw({ x: x + 0.15 * m, y: 0.95 * m, cios: -0.95 }, () => b.drag(P(0.15, 0.95, 0), P(...ramie, 0), 0.13 * m, KOL.jasna).blok(k[0], k[1], k[2], 0.75 * m, 0.22 * m, 0.7 * m, KOL.belka, { zwez: 1.25 }));
  if (gotowa) b.glaz([k[0], k[1] + 0.4 * m, k[2]], [0.3 * m, 0.27 * m, 0.3 * m], 9, () => KOL.kamien, 1, 5);
  return b;
}
function ciesle(): Budowla {
  const b = machina(baza('rzemioslo2'), 4.3, -3, 1.3, false, [-0.5, 4.1]);
  // Machina, której brakuje jeszcze kół, sterty pni i piła w kłodzie
  b.bale3(4.9, 4.5, 3, 4, 0.4).bale3(1.3, -5.6, 2.6, 3, 0.2);
  b.rura([[4.2, 0.6, 1.4], [5.9, 0.6, 1.9]], [0.42, 0.42], 7, () => KOL.deska, 0, true); b.czworo([5, 0.7, 1.4], [5.15, 0.7, 1.9], [5.15, 1.8, 1.9], [5, 1.8, 1.4], K.stal).czworo([5, 1.8, 1.4], [5.15, 1.8, 1.9], [5.15, 0.7, 1.9], [5, 0.7, 1.4], K.stal);
  // Koło zębate na ścianie szczytowej
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; b.blok(2.35, 4.15 + Math.cos(a) * 0.85, Math.sin(a) * 0.85, 0.16, 0.3, 0.3, KOL.jasna); }
  b.kolo(2.35, 4.3, 0, 0.75, Math.PI / 2);
  return b;
}
function pogromcy(): Budowla {
  const b = baza('wojna2'), x = 3.3, z = 2.9, y = 3.1;
  // Klatka zwisa z wieży ponad murem, a z niej coś patrzy
  b.drag([0.7, 6.9, 1.3], [x, 7.1, z], 0.17, KOL.belka).drag([0.9, 5.2, 1.4], [x - 0.7, 6.95, z - 0.45], 0.11, KOL.belka).drag([x, 7, z], [x, y + 2.2, z], 0.05, KOL.zelazo);
  b.blok(x, y - 0.15, z, 1.9, 0.18, 1.9, KOL.belka).daszek(x, y + 1.75, z, 1.4, 0.55, KOL.zelazo);
  for (let i = 0; i < 5; i++) for (const e of [-1, 1]) b.slup(x - 0.84 + i * 0.42, y, z + e * 0.84, 1.8, 0.09, KOL.zelazo).slup(x + e * 0.84, y, z - 0.84 + i * 0.42, 1.8, 0.09, KOL.zelazo);
  b.rura([[x - 0.5, y + 0.5, z], [x, y + 0.8, z], [x + 0.35, y + 0.8, z]], [0.3, 0.42, 0.3], 6, () => K.wloka, 0, true); b.blok(x + 0.45, y + 0.6, z, 0.36, 0.36, 0.38, razy(K.wloka, 1.3)); for (const e of [-1, 1]) b.blok(x + 0.65, y + 0.8, z + e * 0.12, 0.1, 0.11, 0.1, [1.5, 0.75, 0.12], S);
  // Czaszki bestii na palach przed bramą i wielka czaszka na wieży
  for (const [px, pz, g] of [[6.1, -2.6, 0.55], [6.2, 2.6, 0.5], [4.2, -4.5, 0.6]]) { b.slup(px, -0.2, pz, 2.7, 0.15, KOL.belka).blok(px + 0.1, 2.4, pz, g, g * 0.85, g * 0.85, K.kosc, { zwez: 0.85 }).blok(px + g * 0.65, 2.42, pz, g * 0.7, g * 0.4, g * 0.5, K.kosc); for (const e of [-1, 1]) b.drag([px, 2.4 + g * 0.8, pz + e * g * 0.3], [px - 0.15, 2.9 + g * 0.7, pz + e * g * 1.1], 0.06, K.staraKosc); }
  b.blok(1.25, 5, 0, 0.9, 1.1, 1.25, K.kosc, { zwez: 1.15 }).blok(1.75, 4.8, 0, 0.7, 0.55, 0.8, K.kosc, { zwez: 0.9 }); for (const e of [-1, 1]) b.blok(1.72, 5.55, e * 0.33, 0.12, 0.28, 0.27, OGIEN, S).rura([[1.1, 6, e * 0.5], [1.3, 6.5, e * 1.3], [1.7, 7.4, e * 1.6]], [0.2, 0.15, 0.03], 5, () => K.staraKosc, 0, true);
  return b;
}
/** Twierdza ma własny drugi mur; po jego zburzeniu zostają wyłomy i gruz. */
function twierdza(caly: boolean): Budowla {
  const b = baza('wojna2'), n = 30, R = 5.75, H = 4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 - Math.PI, x = Math.cos(a) * R, z = Math.sin(a) * R, los = hash(i, 1, 61);
    if (Math.abs(a) < 0.2) continue;
    if (!caly && los < 0.45) { for (let k = 0; k < 3; k++) b.blok(x + (hash(i, k, 62) - 0.5) * 1.5, -0.2, z + (hash(i, k, 63) - 0.5) * 1.5, 0.7, 0.5 + hash(i, k, 64) * 0.7, 0.6, razy(KOL.kamien, 0.6 + hash(i, k, 65) * 0.5), { kat: los * 9 + k }); continue; }
    const h = caly ? H : H * (0.6 + los * 0.35);
    b.blok(x, -0.6, z, 1.25, h * 0.45 + 0.6, 1.4, razy(KOL.ciemnyKamien, 0.95 + los * 0.3), { kat: a, zwez: 0.94 }).blok(x, h * 0.45, z, 1.1, h * 0.55, 1.34, razy(KOL.kamien, 0.78 + los * 0.4), { kat: a });
    // Gzyms w połowie wysokości, kroksztyny i blanki z przykrywami, a co kilka kroków przypora albo strzelnica
    const naZewn = (d: number, bok = 0): [number, number] => [Math.cos(a) * (R + d) - Math.sin(a) * bok, Math.sin(a) * (R + d) + Math.cos(a) * bok];
    b.kostka(x, h * 0.43, z, 1.3, 0.16, 1.36, razy(KOL.kamien, 1.2), a);
    if (i % 5 === 2) { const [X, Z] = naZewn(0.75); b.blok(X, -0.7, Z, 0.95, h * 0.72 + 0.7, 0.8, razy(KOL.kamien, 0.86), { kat: a, zwez: 0.62 }); }
    else if (i % 5 === 4) { const [X, Z] = naZewn(0.555); b.kostka(X, h * 0.55, Z, 0.06, 1.05, 0.5, razy(KOL.kamien, 1.3), a).blok(X, h * 0.55 + 0.12, Z, 0.09, 0.82, 0.13, KOL.dziura, { kat: a }); }
    if (!caly) continue;
    for (const e of [-0.4, 0, 0.4]) { const [X, Z] = naZewn(0.66, e); b.kostka(X, H - 0.42, Z, 0.3, 0.42, 0.2, razy(KOL.kamien, 1.05), a); }
    b.kostka(x, H, z, 1.55, 0.14, 1.42, razy(KOL.kamien, 1.18), a);
    if (i % 2) { const [X, Z] = naZewn(0.42); b.blok(X, H + 0.14, Z, 0.5, 0.72, 0.8, razy(KOL.kamien, 1.1), { kat: a }).kostka(X, H + 0.86, Z, 0.6, 0.12, 0.92, razy(KOL.kamien, 1.35), a); }
    else if (i % 4 === 2) { const [X, Z] = naZewn(0.86); b.rura([[X, H + 0.28, Z], [X + Math.cos(a) * 0.07, H + 0.28, Z + Math.sin(a) * 0.07]], [0.4, 0.36], 8, (_t, k) => (k % 2 ? GRACZ : razy(GRACZ, 0.55)), 1, true); }
    // Drewniany ganek za blankami
    const [gx, gz] = naZewn(-0.95); b.blok(gx, H - 0.25, gz, 0.95, 0.12, 1.2, razy(KOL.deska, 0.8 + los * 0.5), { kat: a }); if (i % 3 === 0) { const [sx, sz] = naZewn(-1.3); b.slup(sx, 0, sz, H - 0.2, 0.15, KOL.belka); }
  }
  if (caly) {
    // Brama między dwiema wieżami: krata, zębaty łuk i pochodnie
    for (const e of [-1, 1]) b.blok(R + 0.1, -0.6, e * 1.55, 1.7, 5.4, 0.9, razy(KOL.kamien, 0.98), { zwez: 0.94 }).kostka(R + 0.1, 4.75, e * 1.55, 1.9, 0.16, 1.1, razy(KOL.kamien, 1.3)).daszek(R + 0.1, 4.9, e * 1.55, 0.95, 1.1, KOL.dachowka).pochodnia(R + 0.95, 2, e * 1.5, 0);
    b.blok(R + 0.1, 2.9, 0, 1.3, 1.3, 2.4, razy(KOL.kamien, 0.9)).kostka(R + 0.78, 2.8, 0, 0.16, 0.36, 0.5, razy(KOL.kamien, 1.45)); for (const e of [-1, 1]) b.kostka(R + 0.76, 2.72, e * 0.52, 0.14, 0.3, 0.42, razy(KOL.kamien, 1.25)).kostka(R + 0.74, 2.5, e * 0.94, 0.14, 0.4, 0.34, razy(KOL.kamien, 1.3));
    for (let i = 0; i < 6; i++) b.slup(R + 0.35, 1.9, -0.95 + i * 0.38, 1.1, 0.08, KOL.zelazo); for (const y of [2.15, 2.55]) b.drag([R + 0.35, y, -1.1], [R + 0.35, y, 1.1], 0.045, KOL.zelazo);
    for (let i = -1; i < 2; i++) b.blok(R + 0.45, 4.2, i * 0.8, 0.4, 0.55, 0.5, razy(KOL.kamien, 1.1)).kostka(R + 0.45, 4.75, i * 0.8, 0.5, 0.1, 0.6, razy(KOL.kamien, 1.35));
    b.proporzec(R + 0.68, 4.1, 0, 0.9, 1.15, 0);
  }
  // Baszty na rogach i wieża wyższa o jedno piętro
  for (const a of [1.05, 2.35, -2.35, -1.05]) { const x = Math.cos(a) * R, z = Math.sin(a) * R; if (!caly && a === 1.05) continue; b.blok(x, -0.6, z, 2.1, 6, 2.1, razy(KOL.kamien, 0.9), { kat: a, zwez: 0.9 }).blok(x, 5.4, z, 2.4, 0.3, 2.4, KOL.belka, { kat: a }).daszek(x, 5.7, z, 1.95, 2, KOL.dachowka, 4, a + Math.PI / 4).okno(x + Math.cos(a) * 1.02, 3.4, z + Math.sin(a) * 1.02, 0.28, 0.75, a).naroza(x, 0, z, 1.97, 5.3, KOL.kamien, a).wsporniki(x, 5.4, z, 1.95, 3, razy(KOL.kamien, 1.1), 0.45, 0.3, a).kostka(x, 2.6, z, 2.12, 0.16, 2.12, razy(KOL.kamien, 1.25), a); }
  b.blok(-0.9, 9.2, 0, 2.6, 2.8, 2.6, KOL.kamien).naroza(-0.9, 9.7, 0, 2.6, 2.2).wsporniki(-0.9, 12, 0, 2.6, 4, razy(KOL.kamien, 1.1)).blok(-0.9, 12, 0, 3.4, 0.3, 3.4, KOL.belka);
  for (let i = 0; i < 12; i++) { const e = i >> 2, u = ((i % 4) - 1.5) * 0.95; if (e < 2) b.blok(-0.9 + (e ? 1.5 : -1.5), 12.3, u, 0.4, 0.7, 0.5, KOL.kamien); else b.blok(-0.9 + u, 12.3, i % 2 ? 1.5 : -1.5, 0.5, 0.7, 0.4, KOL.kamien); }
  for (const k of [0, Math.PI / 2, -Math.PI / 2]) b.proporzec(-0.9 + Math.cos(k) * 1.3, 11.6, Math.sin(k) * 1.3, 1.1, 1.7, k);
  return b.blok(-0.9, 12.3, 0, 0.8, 0.5, 0.8, KOL.ciemnyKamien).daszek(-0.9, 12.8, 0, 0.5, 1.5, OGIEN, 5, 0.4, 2);
}
function kupcy(): Budowla {
  const b = baza('szlaki2');
  // Pasiaste zadaszenie przed wejściem
  for (let i = 0; i < 8; i++) { const z0 = -2.4 + i * 0.6, z1 = z0 + 0.6, w = i % 2, k = w ? KOL.plotno : GRACZ, t = w ? 0 : 1; b.czworo([5.1, 2.1, z1], [5.1, 2.1, z0], [2.9, 3, z0], [2.9, 3, z1], k, t).czworo([2.9, 2.95, z1], [2.9, 2.95, z0], [5.1, 2.05, z0], [5.1, 2.05, z1], razy(k, 0.55), t).czworo([5.12, 1.75, z1], [5.12, 1.75, z0], [5.1, 2.1, z0], [5.1, 2.1, z1], razy(k, 0.85), t); }
  for (const z of [-2.35, 2.35]) b.slup(5, 0, z, 2.1, 0.16, KOL.belka);
  // Waga większa od człowieka: po niej widać, że tu się wymienia
  b.blok(4.6, -0.1, -4, 1.3, 0.4, 1.3, KOL.kamien).slup(4.6, 0.2, -4, 4.4, 0.24, KOL.belka).drag([4.6, 4.5, -5.5], [4.6, 4.9, -2.5], 0.14, K.zloto).blok(4.6, 4.6, -4, 0.45, 0.45, 0.45, K.zloto);
  for (const [z, y] of [[-5.5, 2.3], [-2.5, 2.75]]) { for (const [u, w] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) b.drag([4.6, y + 2.15, z], [4.6 + u, y, z + w], 0.025, K.zloto); b.daszek(4.6, y, z, 0.75, -0.3, K.zloto, 8, 0); }
  b.blok(4.6, 2.25, -5.5, 0.55, 0.42, 0.5, KOL.plotno, { zwez: 0.7 }).blok(4.6, 2.7, -2.5, 0.5, 0.4, 0.4, KOL.jasna);
  // Kryty wóz
  const x = 1.4, z = 5.3; b.blok(x, 0.6, z, 3, 0.2, 1.5, KOL.deska); for (const u of [-0.95, 0.95]) for (const w of [-0.85, 0.85]) b.kolo(x + u, 0.55, z + w, 0.55);
  b.rura([[x - 1.45, 1.35, z], [x, 1.45, z], [x + 1.45, 1.35, z]], [0.82, 0.9, 0.82], 8, (_t, k) => (k % 2 ? KOL.plotno : razy(KOL.plotno, 0.82)), 0, true);
  return b.skrzynia(3.6, 4.6, 0.8, 0.3).skrzynia(3.7, 4.5, 0.6, 0.7, 0.65).beczka(4.5, 4.9).beczka(4.2, 5.6, 0.85);
}
function latarnicy(): Budowla {
  const b = baza('szlaki2'), x = 3.4, z = -3.6;
  // Wieża latarni: światło stoi ponad mgłą
  b.blok(x, -0.3, z, 2.5, 1.3, 2.5, KOL.ciemnyKamien, { zwez: 0.9 });
  for (let i = 0; i < 6; i++) b.blok(x, 1 + i * 1.35, z, 1.75 - i * 0.1, 1.35, 1.75 - i * 0.1, razy(KOL.kamien, 0.8 + hash(i, 3, 71) * 0.4));
  b.naroza(x, 1, z, 1.62, 7.6).kostka(x, 4.95, z, 1.62, 0.16, 1.62, razy(KOL.kamien, 1.3)).wsporniki(x, 9.1, z, 1.35, 3, razy(KOL.kamien, 1.1), 0.5, 0.5).drzwi(x + 1.02, 0.9, z, 0.7, 1.3, 0); for (let i = 0; i < 3; i++) b.okno(x + 0.82 - i * 0.05, 3.2 + i * 1.9, z, 0.24, 0.55, 0);
  b.blok(x, 9.1, z, 2.6, 0.28, 2.6, KOL.belka); for (const i of [-1, 1]) for (const j of [-1, 1]) b.slup(x + i * 0.85, 9.35, z + j * 0.85, 1.9, 0.16, KOL.zelazo);
  b.blok(x, 9.4, z, 1.15, 1.7, 1.15, TURKUS, { tryb: 2, zwez: 0.9 }).daszek(x, 11.2, z, 1.75, 1.7, KOL.dachowka, 8, 0).slup(x, 12.8, z, 0.9, 0.1, KOL.zelazo);
  // Rząd mniejszych latarni wyprowadza w mgłę
  for (const [lx, lz] of [[5.8, 0.9], [5.4, 3.3], [3.6, 5.3], [6, -1.4]]) b.slup(lx, -0.1, lz, 2.4, 0.13, KOL.belka).drag([lx, 2.2, lz], [lx + 0.55, 2.35, lz], 0.06, KOL.belka).blok(lx + 0.55, 1.65, lz, 0.32, 0.5, 0.32, TURKUS, S).blok(lx + 0.55, 2.15, lz, 0.42, 0.1, 0.42, KOL.zelazo);
  return b;
}
/** Pomost idzie w stronę wody (+x), a chata i suszące się sieci zostają na brzegu. */
function przystan(): Budowla {
  const b = new Budowla(141);
  b.blok(-1.3, -0.5, -0.6, 2.2, 0.9, 2.2, KOL.kamien).bale(-1.3, 0.4, -0.6, 2, 1.4, 2, KOL.deska).dach(-1.3, 1.8, -0.6, 2, 1.3, 2, KOL.strzecha, { okap: 0.35, rzedy: 4, szczyt: KOL.belka }).drzwi(-0.28, 0.4, -0.6, 0.7, 1.1, 0);
  for (let i = 0; i < 9; i++) b.blok(0.1 + i * 0.62, 0.42 + hash(i, 1, 9) * 0.04, 0.9, 0.56, 0.1, 1.5, razy(KOL.jasna, 0.7 + hash(i, 2, 9) * 0.45));
  for (const x of [0.4, 2.2, 4, 5.1]) for (const z of [0.25, 1.55]) b.slup(x, -2.4, z, 3.15, 0.19, KOL.belka);
  for (const z of [0.3, 1.5]) b.drag([-0.1, 0.34, z], [5.3, 0.34, z], 0.09, KOL.belka);
  siec(b, -2.3, 1.7, 0.1, 2.3, 1.9); ryby(b, 0.75, -1.5, 5);
  b.beczka(-0.2, -2.1, 0.8).skrzynia(4.7, 1.3, 0.5, 0.3, 0.5);
  return lodz(b, 3.9, 0.02, -0.75, 0.08, 3) ;
}

const GRODY: Record<Odnoga, () => Bryla> = { rybacy, hodowcy, kopacze, ciesle, pogromcy, twierdza: () => twierdza(true), kupcy, latarnicy };
Object.assign(MODELE, { ...GRODY, twierdzaRuina: () => twierdza(false), przystan } satisfies Record<string, () => Bryla>);
for (const [q, o] of Object.entries(ODNOGI)) DYM[q] = DYM[`${o.kierunek}2`] ?? [];
