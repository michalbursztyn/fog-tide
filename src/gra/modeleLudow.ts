// Osady i wojsko ludów. Gwarkowie budują z kamienia i wrastają w skałę, Mglarze plotą domy z trzciny i stawiają je na palach.
// Tak samo jak w osadach graczy przód każdego modelu to +x, a biel przyjmuje barwę właściciela.
import { LICO, hex, type Bryla, type V } from '../mapa/bryly';
import { hash } from '../mapa/szum';
import { Budowla, GRACZ, KOL, MODELE, OGIEN, ZAR, materialy, razy } from './modele';
import { Cialo, DLON, postac, wDloni } from './modeleCialo';
import type { TypLudu } from './zasady';

const K = {
  darn: hex('#4d5130'), skala: hex('#565550'), cios: hex('#6f685c'), miedz: hex('#87552f'), ruda: hex('#6a4335'), trzcina: hex('#655a3c'), stara: hex('#544c34'), mokre: hex('#39332a'), kosc: hex('#b5ab93'),
  broda: hex('#6b4a2a'), szata: hex('#33403f'), jasnaSzata: hex('#4d5e5b'), stal: hex('#7f868c'), siec: hex('#6b6552'),
};
materialy(LICO.kamien, K.skala, K.cios, K.mokre); materialy(LICO.strzecha, K.trzcina); materialy(LICO.belka, K.stara);
/** Górnicze lampy palą się żółto, latarnie Mglarzy zielono. */
const LAMPA: V = [1.15, 0.62, 0.13], LATARNIA: V = [0.35, 1.2, 1];
const SWIECI = { tryb: 2 }, S = { tryb: 1 };
/** Barwy ludu, dopóki jest niczyj. */
export const BARWA_LUDU: Record<TypLudu, string> = { gwarkowie: '#b07a33', mglarze: '#8fa69e' };

// ───────── Gwarkowie ─────────
const darniowy = (b: Budowla, p: V, r: V, s: number): void => { b.glaz(p, r, s, (n, _p, h) => (n[1] > 0.5 ? razy(K.darn, 0.8 + h * 0.4) : razy(K.skala, 0.75 + h * 0.5)), 2, 9); };
/** Hala wrośnięta w kopiec: ciosany front, okrągłe miedziane wrota i skrzyżowane kilofy. */
function hala(): Budowla {
  const b = new Budowla(501);
  darniowy(b, [-1.3, -0.4, 0], [3, 3, 3.3], 501);
  for (let i = 0; i < 5; i++) for (const z of [-1.62, 1.62]) b.blok(1.35, -0.2 + i * 0.66, z, 1.5 - i * 0.08, 0.66, 0.95, razy(K.cios, 0.78 + hash(i, z > 0 ? 1 : 2, 501) * 0.4));
  b.blok(1.15, -0.2, 0, 1.2, 3.1, 2.5, razy(K.cios, 0.8)).blok(1.4, 2.75, 0, 1.6, 0.55, 4.3, razy(K.cios, 1.1)).blok(1.3, 3.3, 0, 1.3, 0.4, 3, K.cios, { zwez: 0.8 });
  b.rura([[1.7, 1.3, 0], [1.92, 1.3, 0]], [1.24, 1.16], 12, (_t, k) => razy(K.miedz, 0.8 + (k % 2) * 0.35), 0, true); b.rura([[1.9, 1.3, 0], [2, 1.3, 0]], [0.3, 0.22], 6, () => razy(K.miedz, 1.5), 0, true);
  for (const e of [-1, 1]) { b.drag([2.16, 2.5, -0.75 * e], [2.16, 3.75, 0.6 * e], 0.07, KOL.belka).drag([2.2, 3.35, 0.85 * e], [2.2, 3.85, 0.25 * e], 0.08, K.stal); b.blok(2.2, 1.75, 1.62 * e, 0.26, 0.36, 0.26, LAMPA, SWIECI).blok(2.2, 2.1, 1.62 * e, 0.36, 0.1, 0.36, K.miedz).proporzec(2.1, 2.7, 1.62 * e, 0.62, 0.8, 0); }
  b.blok(2.5, -0.2, 0, 1, 0.3, 3, razy(K.cios, 0.9)).blok(3.2, -0.25, 0, 0.7, 0.22, 2.6, razy(K.cios, 0.75));
  return b.komin(-1.6, 2.2, 0.9, 1.7, 0.75).komin(-1.9, 2.2, -0.9, 1.2, 0.6);
}
function gwarkowa(): Budowla {
  const b = new Budowla(511);
  darniowy(b, [-0.2, -0.3, 0], [1.6, 1.75, 1.6], 511);
  for (const z of [-0.55, 0.55]) b.blok(1.15, -0.15, z, 0.7, 1.35, 0.36, razy(K.cios, 0.95));
  b.blok(1.15, 1.15, 0, 0.8, 0.3, 1.6, K.cios).blok(1.2, -0.1, 0, 0.5, 1.25, 0.8, KOL.dziura).blok(1.56, 0.8, 0.62, 0.17, 0.24, 0.17, LAMPA, SWIECI);
  return b.komin(-0.6, 1.1, -0.3, 0.9, 0.42).skrzynia(1.2, -1.2, 0.5, 0.4);
}
/** Wieża nad szybem: koło, lina i wiadro z rudą. */
function szyb(): Budowla {
  const b = new Budowla(521);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; b.blok(Math.cos(a) * 1.05, -0.2, Math.sin(a) * 1.05, 0.5, 0.65, 0.72, razy(K.cios, 0.75 + hash(i, 1, 521) * 0.4), { kat: a }); }
  b.blok(0, 0.05, 0, 1.5, 0.1, 1.5, KOL.dziura);
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.drag([x * 1.35, -0.2, z * 1.2], [x * 0.35, 4.2, z * 0.4], 0.15, KOL.belka);
  for (const y of [1.6, 3]) { const k = 1.35 - y * 0.24; for (const e of [-1, 1]) b.drag([-k, y, e * k * 0.92], [k, y, e * k * 0.92], 0.09, KOL.deska).drag([e * k, y, -k * 0.92], [e * k, y, k * 0.92], 0.09, KOL.deska); }
  b.blok(0, 4.15, 0, 1.2, 0.2, 1.2, KOL.belka).kolo(0, 4.75, 0, 0.62).drag([0.62, 4.75, 0], [0.62, 1.3, 0], 0.03, KOL.jasna).blok(0.62, 0.85, 0, 0.5, 0.46, 0.5, KOL.deska).blok(0.62, 1.25, 0, 0.4, 0.14, 0.4, K.ruda);
  b.glaz([1.5, -0.15, 1.7], [0.9, 0.75, 0.8], 522, (_n, _p, h) => razy(K.ruda, 0.8 + h * 0.6), 1, 7);
  return b.blok(1.9, 0.3, -1.5, 1, 0.5, 0.75, KOL.zelazo, { zwez: 1.15 }).kolo(1.6, 0.2, -1.1, 0.2).kolo(2.2, 0.2, -1.1, 0.2);
}
function piec(): Budowla {
  const b = new Budowla(531);
  b.rura([[0, -0.2, 0], [0, 0.9, 0], [0, 2, 0], [0, 2.9, 0]], [1.3, 1.2, 0.85, 0.55], 9, (t, k) => razy(K.cios, 0.7 + hash(Math.floor(t * 8), k, 531) * 0.5), 0, true);
  b.blok(1.1, 0, 0, 0.5, 0.95, 0.9, KOL.dziura).blok(1.26, 0, 0, 0.3, 0.45, 0.62, OGIEN, SWIECI).blok(0, 2.85, 0, 0.7, 0.1, 0.7, ZAR, SWIECI);
  for (let i = 0; i < 5; i++) b.blok(1.7 + (i % 2) * 0.12, (i > 2 ? 0.2 : 0), 1 + (i % 3) * 0.34, 0.7, 0.2, 0.28, razy(K.miedz, 0.9 + (i % 2) * 0.5));
  return b.blok(1.8, 0, -1.1, 0.45, 0.5, 0.45, KOL.belka).blok(1.8, 0.5, -1.1, 0.8, 0.2, 0.32, KOL.zelazo);
}
/** Kamienny przodek oparty na młocie: stoi dopiero w dużej osadzie. */
function przodek(): Budowla {
  const b = new Budowla(541), k = (i: number) => razy(K.cios, 0.85 + hash(i, 1, 541) * 0.35);
  b.blok(0, -0.3, 0, 2.2, 0.9, 2.2, K.skala, { zwez: 0.9 });
  for (const z of [-0.4, 0.4]) b.blok(0, 0.6, z, 0.6, 0.9, 0.55, k(1));
  b.blok(0, 1.4, 0, 0.95, 1.5, 1.6, k(2), { zwez: 1.12 }).blok(0.1, 2.9, 0, 0.8, 0.85, 0.85, k(3)).blok(0.45, 1.9, 0, 0.35, 1.35, 0.75, k(4), { zwez: 1.3 }).blok(0.05, 3.55, 0, 1, 0.35, 1.05, k(5), { zwez: 0.75 });
  for (const z of [-0.95, 0.95]) b.drag([0.1, 2.7, z], [0.85, 1.9, z * 0.25], 0.24, k(6));
  return b.drag([0.95, 0.5, 0], [0.95, 2.2, 0], 0.13, KOL.belka).blok(0.95, 0.5, 0, 0.6, 0.65, 1.15, K.miedz).blok(0.51, 3.2, -0.2, 0.05, 0.12, 0.16, LAMPA, SWIECI).blok(0.51, 3.2, 0.2, 0.05, 0.12, 0.16, LAMPA, SWIECI);
}
/** Kawałek muru z polnych kamieni, ułożony w poprzek kierunku od środka osady. */
function murek(stoi: boolean): Budowla {
  const b = new Budowla(stoi ? 551 : 552);
  if (!stoi) { for (let i = 0; i < 12; i++) b.blok((hash(i, 1, 552) - 0.5) * 1.9, -0.15, (hash(i, 2, 552) - 0.5) * 3.2, 0.55, 0.3 + hash(i, 3, 552) * 0.35, 0.5, razy(K.cios, 0.7 + hash(i, 4, 552) * 0.4), { kat: i }); return b; }
  for (let y = 0; y < 5; y++) for (let i = 0; i < 5; i++) b.blok((hash(i, y, 551) - 0.5) * 0.12, -0.9 + y * 0.52, (i - 2 + (y % 2) * 0.35) * 0.68, 0.85 - y * 0.05, 0.54, 0.7, razy(K.cios, 0.68 + hash(i, y, 553) * 0.5));
  for (const z of [-1.2, 0.1, 1.3]) b.blok(0, 1.6, z, 0.55, 0.4, 0.55, razy(K.cios, 1.05));
  return b;
}

// ───────── Mglarze ─────────
const pale = (b: Budowla, r: number, h: number, n: number): void => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + 0.3; b.drag([Math.cos(a) * r * 1.12, -0.9, Math.sin(a) * r * 1.12], [Math.cos(a) * r, h, Math.sin(a) * r], 0.14, K.mokre); } };
const latarnia = (b: Budowla, x: number, y: number, z: number, k = 1): Budowla => b.blok(x, y, z, 0.24 * k, 0.32 * k, 0.24 * k, LATARNIA, SWIECI).blok(x, y + 0.32 * k, z, 0.34 * k, 0.09, 0.34 * k, K.mokre).blok(x, y - 0.08, z, 0.32 * k, 0.09, 0.32 * k, K.mokre);
const pleciona = (b: Budowla, y: number, r: number, h: number, s: number): void => { b.rura([[0, y, 0], [0, y + h * 0.5, 0], [0, y + h, 0]], [r, r * 1.05, r * 0.95], 9, (t, k) => razy(K.trzcina, 0.6 + hash(Math.floor(t * 7), k, s) * 0.4)); };
/** Wysoki dom starszyzny na palach, z dachem prawie do samego pomostu. */
function domMgly(): Budowla {
  const b = new Budowla(601), H = 1.5;
  pale(b, 2.4, H, 9); b.rura([[0, H, 0], [0, H + 0.22, 0]], [2.9, 2.9], 9, () => KOL.deska, 0, true);
  pleciona(b, H + 0.2, 1.85, 1.7, 602);
  b.daszek(0, H + 1.55, 0, 2.9, 2.6, K.trzcina, 9, 0.2).daszek(0, H + 3, 0, 1.75, 3.1, razy(K.trzcina, 0.85), 9, 0.4);
  b.drzwi(1.92, H + 0.2, 0, 0.95, 1.4, 0);
  // poroże na szczycie i latarnie pod okapem
  for (const e of [-1, 1]) b.drag([0, H + 5.6, 0], [0, H + 6.7, 0.8 * e], 0.08, K.kosc).drag([0, H + 6.15, 0.42 * e], [0.3, H + 6.9, 0.35 * e], 0.05, K.kosc);
  for (const z of [-1.5, 1.5]) latarnia(b, 2.3, H + 0.95, z, 1.25).drag([2.3, H + 1.4, z], [2.2, H + 2, z * 0.95], 0.03, K.mokre);
  for (const z of [-0.55, 0.55]) b.drag([2.8, H + 0.1, z], [4.4, -0.2, z], 0.08, KOL.belka); for (let i = 0; i < 5; i++) b.blok(2.95 + i * 0.3, H - 0.08 - i * 0.31, 0, 0.24, 0.07, 1.15, KOL.jasna);
  return b.proporzec(2.62, H + 2.6, 0, 0.7, 1.1, 0);
}
function chataMgly(): Budowla {
  const b = new Budowla(611), H = 0.95;
  pale(b, 1.15, H, 6); b.rura([[0, H, 0], [0, H + 0.16, 0]], [1.5, 1.5], 8, () => KOL.deska, 0, true);
  pleciona(b, H + 0.15, 1, 1.05, 612); b.daszek(0, H + 0.95, 0, 1.7, 2.3, razy(K.trzcina, 0.92), 8, 0.1).drzwi(1.04, H + 0.15, 0, 0.6, 0.9, 0);
  b.drag([1.45, H, 0.2], [2.3, -0.1, 0.2], 0.06, KOL.deska).drag([1.45, H, -0.2], [2.3, -0.1, -0.2], 0.06, KOL.deska);
  return latarnia(b, 1.35, H + 0.65, 0.75, 0.85);
}
/** Krzywy słup z latarnią i strzępami płótna: po nich Mglarze znają drogę. */
function slupMgly(): Budowla {
  const b = new Budowla(621);
  b.rura([[0, -0.4, 0], [0.12, 1.6, 0.05], [0.05, 3, 0], [0.55, 3.75, 0], [1.05, 3.65, 0]], [0.15, 0.12, 0.1, 0.07, 0.04], 5, () => K.mokre, 0, true);
  b.drag([1, 3.65, 0], [1, 3.15, 0], 0.03, K.siec);
  for (let i = 0; i < 3; i++) { const y = 2.7 - i * 0.55, z = 0.1 + i * 0.05, q: V[] = [[0.1, y - 0.8, z + 0.3], [0.1, y - 0.7, z], [0.1, y, z], [0.1, y, z + 0.26]], k = razy(GRACZ, 0.75 - i * 0.12); b.czworo(q[0], q[1], q[2], q[3], k, 1); b.czworo(q[3], q[2], q[1], q[0], k, 1); }
  return latarnia(b, 1, 2.7, 0, 1.35);
}
/** Kamienny krąg z misą, z której wstaje mgła. */
function kragMgly(): Budowla {
  const b = new Budowla(631);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + 0.2, h = 0.9 + hash(i, 1, 631) * 0.8; b.blok(Math.cos(a) * 1.65, -0.3, Math.sin(a) * 1.65, 0.36, h + 0.3, 0.5, razy(K.skala, 0.8 + hash(i, 2, 631) * 0.4), { kat: a, zwez: 0.7 }).blok(Math.cos(a) * 1.46, h * 0.45, Math.sin(a) * 1.46, 0.06, 0.22, 0.14, LATARNIA, { ...SWIECI, kat: a }); }
  b.rura([[0, -0.1, 0], [0, 0.45, 0], [0, 0.75, 0]], [0.4, 0.35, 0.75], 8, () => K.skala);
  return b.blok(0, 0.66, 0, 0.95, 0.08, 0.95, LATARNIA, SWIECI);
}
function lodz(): Budowla {
  const b = new Budowla(641), L = [-1.9, -1.1, 0, 1.1, 1.9], w = [0.02, 0.38, 0.5, 0.38, 0.02], y = [0.62, 0.36, 0.3, 0.36, 0.7];
  for (let i = 0; i < 4; i++) for (const e of [-1, 1]) {
    const A: V = [L[i], y[i], w[i] * e], B: V = [L[i + 1], y[i + 1], w[i + 1] * e], C: V = [L[i + 1], i === 3 ? 0.3 : 0, w[i + 1] * 0.4 * e], D: V = [L[i], i ? 0 : 0.3, w[i] * 0.4 * e], k = razy(KOL.deska, 0.8 + (i % 2) * 0.25);
    b.czworo(A, B, C, D, k); b.czworo(D, C, B, A, k);
  }
  b.blok(-0.4, 0.2, 0, 0.2, 0.08, 0.8, KOL.jasna).blok(0.6, 0.2, 0, 0.2, 0.08, 0.75, KOL.jasna).drag([-0.9, 0.42, 0.3], [1.4, 0.55, -0.35], 0.05, KOL.jasna);
  // sieć rozwieszona obok łodzi
  for (const x of [-1.1, 0.9]) b.slup(x, -0.3, -1.2, 2, 0.11, K.mokre);
  for (let i = 0; i < 6; i++) b.drag([-1.1 + i * 0.4, 1.6, -1.2], [-1 + i * 0.34, 0.35 + (i % 2) * 0.2, -1.15], 0.022, K.siec); for (const h of [0.7, 1.15, 1.6]) b.drag([-1.1, h, -1.2], [0.9, h - 0.08, -1.2], 0.025, K.siec);
  return b;
}
/** Dzwonnica z wielką latarnią: stoi dopiero w dużej osadzie. */
function dzwonnica(): Budowla {
  const b = new Budowla(651), H = 4.6;
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.drag([x * 1.15, -0.6, z * 1.15], [x * 0.6, H, z * 0.6], 0.15, K.mokre);
  for (const y of [1.4, 3]) for (const e of [-1, 1]) { const k = 1.1 - y * 0.11; b.drag([-k, y, e * k], [k, y + 0.5, e * k], 0.07, KOL.belka).drag([e * k, y + 0.5, -k], [e * k, y, k], 0.07, KOL.belka); }
  b.blok(0, H, 0, 1.9, 0.18, 1.9, KOL.deska); for (const x of [-0.75, 0.75]) for (const z of [-0.75, 0.75]) b.slup(x, H, z, 1.5, 0.12, K.mokre);
  b.daszek(0, H + 1.4, 0, 1.5, 2.2, K.trzcina, 7, 0.2);
  return latarnia(b, 0, H + 0.45, 0, 2.4);
}

// ───────── Wojsko ─────────
/** Niski i szeroki, z brodą do pasa, lampą na hełmie i młotem większym od głowy. */
function mlotnik(): Cialo {
  const b = new Cialo(7), [x, y, z] = DLON, w = z * 1.42;
  return b.wstaw([0, 0, 0], [1.06, 0.84, 1], () => {
    postac(b, { ubior: hex('#4a3a2c'), szer: 1.42, nogi: hex('#33291f'), rekaw: KOL.skora, dlonie: hex('#5b3d28'), prawa: 'trzyma', wlosy: null, pas: K.miedz });
    b.przekroje('y', [[0.02, 0.36, 0, 0.27, 0.245], [0.02, 1.02, 0, 0.3, 0.225]], GRACZ, { tryb: 1, otwarte: true });
    for (const e of [-1, 1]) b.kula([0, 1.13, e * 0.43], [0.22, 0.17, 0.2], K.miedz, 0, 7);
    b.przekroje('y', [[0.2, 0.68, 0, 0.09, 0.07], [0.2, 0.98, 0, 0.21, 0.12], [0.13, 1.34, 0, 0.2, 0.13]], (t, a) => razy(K.broda, 0.85 + hash(a, Math.floor(t * 5), 7) * 0.4));
    b.przekroje('y', [[-0.01, 1.46, 0, 0.23, 0.23], [-0.01, 1.58, 0, 0.2, 0.2], [-0.01, 1.7, 0, 0.09, 0.09]], K.miedz, { boki: 9 }).blok(0.22, 1.54, 0, 0.1, 0.14, 0.15, LAMPA, SWIECI);
    wDloni(b, { cios: -1.7, poza: 0.3, z: w }, () => b.drag([x, y - 0.55, w], [x, y + 0.95, w], 0.05, KOL.jasna).przekroje('x', [[x - 0.33, y + 0.92, w, 0.17, 0.19], [x + 0.33, y + 0.92, w, 0.17, 0.19]], K.stal, { boki: 6 }).przekroje('x', [[x - 0.08, y + 0.92, w, 0.19, 0.21], [x + 0.08, y + 0.92, w, 0.19, 0.21]], GRACZ, { tryb: 1, otwarte: true, boki: 6 }));
  });
}
/** Wysoki, w szacie do ziemi, bez twarzy; niesie latarnię, z której sączy się mgła. */
function mglarz(): Cialo {
  const b = new Cialo(8), rab = (t: number, a: number): V => razy(K.szata, 0.8 + (a % 2) * 0.35 + t * 0.2);
  b.cienPod(0, 0, 0.55);
  // Szata kołysze się w rytm kroku, a nóg nie widać
  b.staw({ y: 1.15, chod: 0.22, luz: 0.03 }, () => b.przekroje('y', [[-0.04, 0.02, 0, 0.44, 0.42], [-0.02, 0.35, 0, 0.37, 0.34], [0, 0.8, 0, 0.29, 0.24], [0, 1.15, 0, 0.29, 0.22]], rab, { boki: 10 }).przekroje('y', [[0.02, 0.12, 0, 0.13, 0.395], [0.02, 0.8, 0, 0.12, 0.25], [0.02, 1.12, 0, 0.12, 0.225]], GRACZ, { tryb: 1, otwarte: true }));
  b.przekroje('y', [[0, 1, 0, 0.3, 0.23], [0, 1.2, 0, 0.28, 0.21], [0, 1.36, 0, 0.15, 0.15]], K.jasnaSzata).przekroje('y', [[0, 1.1, 0, 0.36, 0.27], [0, 1.3, 0, 0.25, 0.22], [0, 1.42, 0, 0.16, 0.16]], GRACZ, { tryb: 1, otwarte: true, boki: 9 });
  b.staw({ y: 1.4, luz: 0.05 }, () => { b.kula([0, 1.62, 0], [0.23, 0.25, 0.22], K.szata).czlon([[-0.06, 1.74, 0], [-0.2, 1.96, 0], [-0.38, 2, 0]], [0.17, 0.09, 0.015], K.szata).kula([0.13, 1.6, 0], [0.13, 0.17, 0.14], KOL.dziura); for (const z of [-0.07, 0.07]) b.blok(0.25, 1.62, z, 0.04, 0.06, 0.06, LATARNIA, SWIECI); });
  b.staw({ y: 1.25, chod: 0.5, cios: 1, luz: 0.05 }, () => b.czlon([[0, 1.26, -0.28], [0.02, 0.95, -0.36], [0.14, 0.76, -0.34]], [0.11, 0.12, 0.15], K.jasnaSzata));
  return b.staw({ x: 0.35, y: 1.1, cios: -0.75, chod: 0.08, luz: 0.03 }, () => {
    b.czlon([[0, 1.26, 0.28], [0.12, 1.02, 0.42], [0.32, 1.08, 0.44]], [0.11, 0.12, 0.1], K.jasnaSzata); b.czlon([[0.35, 0, 0.45], [0.32, 1.7, 0.45], [0.45, 2.3, 0.45], [0.8, 2.35, 0.45]], [0.05, 0.05, 0.045, 0.03], K.kosc, 0, 5).kula([0.34, 1.1, 0.45], [0.08, 0.08, 0.08], KOL.skora, 0, 6);
    latarnia(b, 0.8, 1.85, 0.45, 1.1);
  });
}
export const FIGURKI_LUDOW = { mlotnik, mglarz };

/** Co stoi w osadzie ludu: model, promień i od jakiej wielkości osady. Pierwszy jest dom pośrodku. */
export const OSADA_LUDU: Record<TypLudu, { co: string; r: number; od: number }[]> = {
  gwarkowie: [{ co: 'hala', r: 3.6, od: 0 }, { co: 'szyb', r: 2.1, od: 0 }, { co: 'gwarkowa', r: 1.7, od: 0 }, { co: 'gwarkowa', r: 1.7, od: 0 }, { co: 'piec', r: 1.7, od: 0 }, { co: 'gwarkowa', r: 1.7, od: 1 }, { co: 'piec', r: 1.7, od: 1 }, { co: 'przodek', r: 1.4, od: 2 }, { co: 'gwarkowa', r: 1.7, od: 2 }],
  mglarze: [{ co: 'domMgly', r: 3.3, od: 0 }, { co: 'kragMgly', r: 1.9, od: 0 }, { co: 'chataMgly', r: 1.7, od: 0 }, { co: 'chataMgly', r: 1.7, od: 0 }, { co: 'slupMgly', r: 0.7, od: 0 }, { co: 'lodz', r: 1.6, od: 0 }, { co: 'chataMgly', r: 1.7, od: 1 }, { co: 'slupMgly', r: 0.7, od: 1 }, { co: 'dzwonnica', r: 1.5, od: 2 }, { co: 'chataMgly', r: 1.7, od: 2 }],
};
export const DYM_LUDOW: Record<string, V[]> = { hala: [[-1.6, 4.1, 0.9]], piec: [[0, 3.1, 0]] };
Object.assign(MODELE, {
  hala, gwarkowa, szyb, piec, przodek, murek1: () => murek(true), murek0: () => murek(false), domMgly, chataMgly, slupMgly, kragMgly, lodz, dzwonnica,
} satisfies Record<string, () => Bryla>);
