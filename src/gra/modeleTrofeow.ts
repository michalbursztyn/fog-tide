// Trofea i to, co odblokowują: skarby i głowy bestii, które niesie oddział, stojak z trzema miejscami przy głównym budynku,
// osiem budynków z nagród, most, bruk gościńca, ganek dla łuczników na murze i wszystko, co po nagrodach widać na żołnierzach.
import { LICO, hex, type Bryla, type V } from '../mapa/bryly';
import { T } from '../mapa/duszki';
import { hash } from '../mapa/szum';
import { Budowla, DYM, GRACZ, KOL, MODELE, OGIEN, ZAR, kram, materialy, razy } from './modele';
import { Cialo, DLON } from './modeleCialo';
import { K, OKO, S, SWIECI, UPIORNE, oczy } from './modeleWojska';
import type { Bestia, Kierunek, Skarb } from './zasady';

const B = {
  cegla: hex('#8c4a33'), ciemnaCegla: hex('#6f3a2a'), srebro: hex('#b9bec2'), lniane: hex('#c3b894'), smola: hex('#14110f'), wapno: hex('#d2ccba'), ziele: hex('#56672f'), suche: hex('#8b7f45'), glina: hex('#7d5238'),
  piasek: hex('#8f7c55'), miedz: hex('#9a5a34'), kielbasa: hex('#6e2f26'), sznur: hex('#8d7a55'), klos: hex('#a98d45'), mak: hex('#9c3324'), chaber: hex('#4a62a0'), psia: hex('#8a6a45'), bruk: hex('#6d685e'),
};
materialy(LICO.kamien, B.cegla, B.ciemnaCegla);

// ───────── Skarby i głowy, które da się nieść ─────────
/** Wiązka kłosów związana w połowie. */
const snopek = (b: Budowla, x: number, y: number, z: number, h: number, r: number): Budowla => {
  for (let i = 0; i < 9; i++) { const a = i * 2.4, d = r * (0.35 + hash(i, 1, 640) * 0.65); b.drag([x + Math.cos(a) * d, y, z + Math.sin(a) * d], [x + Math.cos(a + 0.4) * d * 0.25, y + h * 0.5, z + Math.sin(a + 0.4) * d * 0.25], 0.05, B.suche).drag([x + Math.cos(a + 0.4) * d * 0.25, y + h * 0.5, z + Math.sin(a + 0.4) * d * 0.25], [x + Math.cos(a) * d * 1.15, y + h, z + Math.sin(a) * d * 1.15], 0.06, razy(B.klos, 0.8 + hash(i, 2, 640) * 0.45)); }
  b.rura([[x, y + h * 0.44, z], [x, y + h * 0.56, z]], [r * 0.42, r * 0.42], 7, () => B.mak); return b;
};
const PAMIATKA: Record<Skarb, () => Budowla> = {
  woly: () => {
    // Jarzmo z dwoma kabłąkami i dzwonkiem
    const b = new Budowla(611);
    b.rura([[0, 0.78, -0.85], [0, 0.92, -0.42], [0, 0.84, 0], [0, 0.92, 0.42], [0, 0.78, 0.85]], [0.1, 0.15, 0.13, 0.15, 0.1], 6, () => KOL.jasna);
    for (const e of [-1, 1]) b.rura([[0, 0.85, e * 0.22], [0, 0.42, e * 0.2], [0, 0.2, e * 0.42], [0, 0.42, e * 0.64], [0, 0.85, e * 0.62]], [0.05, 0.055, 0.055, 0.055, 0.05], 5, () => KOL.deska);
    return b.drag([0, 0.8, 0], [0, 0.55, 0], 0.03, B.sznur).daszek(0, 0.32, 0, 0.13, 0.24, K.zloto, 6, 0).kostka(0, 0.24, 0, 0.07, 0.1, 0.07, KOL.zelazo);
  },
  konie: () => {
    // Siodło na srebrnych łękach, ze strzemionami i czaprakiem w barwie właściciela
    const b = new Budowla(612);
    b.rura([[0, 0.3, -0.42], [0, 0.62, -0.3], [0, 0.74, 0], [0, 0.62, 0.3], [0, 0.3, 0.42]], [0.42, 0.44, 0.42, 0.44, 0.42], 7, () => razy(B.kielbasa, 0.8));
    for (const x of [-0.42, 0.42]) b.rura([[x, 0.42, -0.4], [x * 1.05, 0.95, -0.24], [x * 1.1, 1.12, 0], [x * 1.05, 0.95, 0.24], [x, 0.42, 0.4]], [0.07, 0.09, 0.1, 0.09, 0.07], 6, () => B.srebro);
    for (const e of [-1, 1]) b.czworo([-0.5, 0.12, e * 0.52], [0.5, 0.12, e * 0.52], [0.46, 0.62, e * 0.42], [-0.46, 0.62, e * 0.42], GRACZ, 1).czworo([0.5, 0.12, e * 0.52], [-0.5, 0.12, e * 0.52], [-0.46, 0.62, e * 0.42], [0.46, 0.62, e * 0.42], GRACZ, 1).drag([0.05, 0.6, e * 0.56], [0.05, 0.16, e * 0.6], 0.03, KOL.belka).blok(0.05, 0.02, e * 0.6, 0.24, 0.05, 0.14, B.srebro).blok(0.05, 0.14, e * 0.6, 0.05, 0.05, 0.14, B.srebro);
    return b;
  },
  smola: () => {
    const b = new Budowla(613); b.beczka(0, 0, 1.25); b.rura([[0, 0.98, 0], [0, 1.03, 0]], [0.33, 0.3], 8, () => B.smola);
    for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.3, l = 0.22 + hash(i, 1, 613) * 0.45; b.drag([Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], [Math.cos(a) * 0.46, 1 - l, Math.sin(a) * 0.46], 0.055, B.smola); }
    return b.drag([0.05, 1, 0], [0.38, 1.6, -0.18], 0.045, KOL.jasna);
  },
  popiol: () => {
    // Pękata urna z uszami, a z niej wysypuje się szary popiół
    const b = new Budowla(614);
    b.rura([[0, 0, 0], [0, 0.16, 0], [0, 0.5, 0], [0, 0.8, 0], [0, 0.95, 0], [0, 1.05, 0]], [0.2, 0.36, 0.5, 0.34, 0.22, 0.32], 9, (t) => (t > 0.34 && t < 0.5 ? K.zloto : razy(B.glina, 0.8 + t * 0.4)));
    b.glaz([0, 1, 0], [0.3, 0.2, 0.3], 614, (_n, _p, h) => razy(hex('#6c6862'), 0.8 + h * 0.5), 1, 5);
    for (const e of [-1, 1]) b.rura([[0, 0.92, e * 0.24], [0, 0.94, e * 0.5], [0, 0.7, e * 0.48]], [0.045, 0.05, 0.045], 5, () => razy(B.glina, 1.15));
    return b;
  },
  wapno: () => {
    // Biała bryła opleciona sznurem
    const b = new Budowla(615); b.glaz([0, 0.5, 0], [0.62, 0.55, 0.55], 615, (_n, _p, h) => razy(B.wapno, 0.82 + h * 0.35), 1, 9);
    for (const k of [0.2, 1.75]) { const n = 9, P = (i: number): V => { const a = (i / n) * 6.2832; return [Math.cos(a) * Math.cos(k) * 0.6, 0.5 + Math.sin(a) * 0.56, Math.cos(a) * Math.sin(k) * 0.56]; }; for (let i = 0; i < n; i++) b.drag(P(i), P(i + 1), 0.035, B.sznur); }
    return b;
  },
  zelazo: () => {
    // Trzy sztaby związane rzemieniem, jedna jeszcze gorąca na końcu
    const b = new Budowla(616), z = hex('#7b8187');
    for (const [y, w, k] of [[0, -0.24, 1], [0, 0.24, 0.85], [0.3, 0, 1.2]]) b.blok(0, y, w, 1.5, 0.28, 0.42, razy(z, k), { zwez: 0.86 });
    b.blok(0.68, 0.32, 0, 0.2, 0.25, 0.36, ZAR, SWIECI);
    for (const x of [-0.38, 0.3]) b.blok(x, -0.02, 0, 0.1, 0.5, 0.98, KOL.belka, { zwez: 0.6 }); return b;
  },
  ziola: () => {
    const b = new Budowla(617); b.rura([[0, 0, 0], [0, 0.25, 0], [0, 0.55, 0]], [0.32, 0.46, 0.5], 9, (t, k) => razy(B.sznur, (k + Math.floor(t * 3)) % 2 ? 0.8 : 1.15));
    b.rura([[0, 0.5, -0.47], [0, 1.05, -0.36], [0, 1.25, 0], [0, 1.05, 0.36], [0, 0.5, 0.47]], [0.04, 0.045, 0.045, 0.045, 0.04], 5, () => razy(B.sznur, 0.8));
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.4 * Math.sqrt((i + 0.5) / 16); b.karta([Math.cos(a) * r, 0.42, Math.sin(a) * r], 0.42, 0.5 + hash(i, 1, 617) * 0.25, i % 4 === 0 ? T.kwiatA : i % 4 === 2 ? T.chaber : T.paproc, [0, 1, 0.1], i % 4 === 0 ? hex('#b8a45c') : i % 4 === 2 ? hex('#8a8fb0') : razy(B.ziele, 0.85 + hash(i, 2, 617) * 0.5), 3, true); }
    return b;
  },
};
/** Głowa przodem do +x, szyja kończy się w środku układu. */
const GLOWA: Record<Bestia, () => Cialo> = {
  wilk: () => {
    const b = new Cialo(621), s = razy(K.wilk, 1.15);
    b.kula([-0.05, 0.42, 0], [0.42, 0.5, 0.5], razy(s, 0.72)).przekroje('x', [[0, 0.48, 0, 0.36, 0.36], [0.32, 0.5, 0, 0.36, 0.34], [0.55, 0.4, 0, 0.22, 0.22], [0.98, 0.33, 0, 0.13, 0.12]], (t) => razy(s, t > 0.55 ? 0.8 : 1.12)).kula([1.08, 0.38, 0], [0.08, 0.07, 0.08], KOL.dziura, 0, 6);
    b.czlon([[0.45, 0.22, 0], [0.95, 0.12, 0]], [0.11, 0.07], razy(s, 0.7)).blok(0.72, 0.2, 0, 0.42, 0.06, 0.2, K.krew);
    for (const e of [-1, 1]) { b.czlon([[0.16, 0.72, e * 0.22], [0.04, 1.18, e * 0.32]], [0.15, 0.02], razy(s, 0.68), 0, 4).daszek(0.95, 0.26, e * 0.09, 0.035, -0.13, K.kosc, 4, 0).daszek(0.8, 0.26, e * 0.11, 0.03, -0.1, K.kosc, 4, 0); }
    return oczy(b, 0.56, 0.52, 0.2, 0.1, OKO) as Cialo;
  },
  utopiec: () => {
    const b = new Cialo(622), c = razy(K.utopiec, 1.2);
    b.kula([0.1, 0.55, 0], [0.55, 0.45, 0.5], c).kula([0.48, 0.3, 0], [0.34, 0.15, 0.38], KOL.dziura, 0, 7).kula([0.36, 0.14, 0], [0.4, 0.16, 0.38], razy(c, 0.85), 0, 7);
    for (let i = 0; i < 6; i++) b.daszek(0.72 - Math.abs(i - 2.5) * 0.05, 0.38, -0.27 + i * 0.108, 0.035, -0.14, K.kosc, 4, 0);
    for (let i = 0; i < 4; i++) b.blok(-0.35 + i * 0.16, 0.8 + Math.sin(i) * 0.1, 0, 0.16, 0.36, 0.05, hex('#6d4b3a'), { zwez: 0.3 });
    for (const e of [-1, 1]) b.czworo([0, 0.4, e * 0.45], [-0.1, 0.75, e * 0.45], [-0.32, 0.95, e * 0.8], [-0.3, 0.45, e * 0.85], hex('#6d4b3a')).czworo([-0.3, 0.45, e * 0.85], [-0.32, 0.95, e * 0.8], [-0.1, 0.75, e * 0.45], [0, 0.4, e * 0.45], hex('#6d4b3a'));
    return oczy(b, 0.5, 0.64, 0.24, 0.16, UPIORNE) as Cialo;
  },
  ghul: () => {
    const b = new Cialo(623), c = K.ghul;
    b.kula([0.1, 0.6, 0], [0.5, 0.45, 0.42], razy(c, 1.15)).kula([0.44, 0.36, 0], [0.32, 0.16, 0.32], K.krew, 0, 7).kula([0.32, 0.18, 0], [0.38, 0.14, 0.32], c, 0, 7);
    for (let i = 0; i < 5; i++) b.daszek(0.7 - Math.abs(i - 2) * 0.05, 0.46, -0.22 + i * 0.11, 0.035, -0.15, K.kosc, 4, 0).daszek(0.62 - Math.abs(i - 2) * 0.05, 0.24, -0.2 + i * 0.1, 0.03, 0.12, K.kosc, 4, 0);
    for (const e of [-1, 1]) b.czlon([[0.05, 0.62, e * 0.38], [-0.2, 0.92, e * 0.62]], [0.13, 0.015], razy(c, 0.85), 0, 4);
    return oczy(b, 0.52, 0.68, 0.18, 0.13, OKO) as Cialo;
  },
  leszy: () => {
    // Czaszka jelenia z porożem i mchem
    const b = new Cialo(624);
    b.przekroje('x', [[-0.15, 0.55, 0, 0.3, 0.32], [0.18, 0.52, 0, 0.32, 0.32], [0.55, 0.4, 0, 0.19, 0.2], [0.95, 0.3, 0, 0.14, 0.13]], (t) => razy(K.kosc, 1.05 - t * 0.2)).kula([1.03, 0.3, 0], [0.06, 0.07, 0.1], KOL.dziura, 0, 6);
    for (const z of [-1, 1]) { const r: V[] = [[0, 0.78, z * 0.2], [-0.2, 1.2, z * 0.62], [0, 1.65, z * 0.88], [0.32, 1.98, z * 0.92]]; b.czlon(r, [0.09, 0.08, 0.06, 0.025], K.staraKosc, 0, 5).drag(r[1], [0.38, 1.5, z * 0.62], 0.05, K.staraKosc).drag(r[2], [-0.28, 1.95, z * 1.1], 0.045, K.staraKosc).drag(r[1], [-0.5, 1.5, z * 0.85], 0.045, K.staraKosc); b.karta([-0.12, 0.55, z * 0.25], 0.6, 0.55, T.mech, [0, 1, 0], K.mech, 3); }
    return oczy(b, 0.44, 0.56, 0.2, 0.13, UPIORNE) as Cialo;
  },
  gryf: () => {
    const b = new Cialo(625);
    b.czlon([[-0.2, 0.1, 0], [0, 0.5, 0], [0.15, 0.7, 0]], [0.4, 0.42, 0.34], (t, a) => razy(K.jasnePiora, 0.75 + hash(a, Math.floor(t * 4), 625) * 0.5), 0, 9).kula([0.25, 0.78, 0], [0.42, 0.34, 0.33], razy(K.jasnePiora, 1.2));
    b.czlon([[0.45, 0.78, 0], [0.78, 0.76, 0], [0.98, 0.58, 0], [1, 0.36, 0]], [0.22, 0.17, 0.1, 0.02], K.dziob).czlon([[0.48, 0.6, 0], [0.78, 0.52, 0]], [0.13, 0.04], razy(K.dziob, 0.8), 0, 5);
    for (const z of [-0.22, 0.22]) b.czlon([[0.08, 1.02, z], [-0.14, 1.45, z * 1.4]], [0.11, 0.015], K.piora, 0, 4);
    return oczy(b, 0.5, 0.84, 0.24, 0.12, OKO) as Cialo;
  },
  zmora: () => {
    const b = new Cialo(626);
    b.kula([0.2, 0.62, 0], [0.36, 0.48, 0.34], hex('#9b9d95')).kula([0.5, 0.38, 0], [0.12, 0.2, 0.13], KOL.dziura, 0, 7).kula([-0.12, 0.76, 0], [0.5, 0.48, 0.5], K.wegiel);
    for (let i = 0; i < 9; i++) { const z = -0.48 + i * 0.12; b.czlon([[-0.2, 1, z * 0.8], [-0.4, 0.4, z * 1.3], [-0.45, -0.25 - hash(i, 1, 626) * 0.35, z * 1.6]], [0.12, 0.1, 0.015], K.wegiel, 0, 5); }
    return oczy(b, 0.53, 0.72, 0.16, 0.14, UPIORNE) as Cialo;
  },
  kosciej: () => {
    const b = new Cialo(627), c = K.kosc;
    b.kula([0.05, 0.62, 0], [0.45, 0.43, 0.4], c).kula([0.32, 0.3, 0], [0.26, 0.17, 0.25], razy(c, 0.9), 0, 7).blok(0.48, 0.48, 0, 0.06, 0.2, 0.55, KOL.dziura).blok(0.55, 0.26, 0, 0.05, 0.06, 0.3, KOL.dziura);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; b.blok(0.03 + Math.cos(a) * 0.38, 0.88, Math.sin(a) * 0.38, 0.16, i % 2 ? 0.36 : 0.62, 0.16, K.zloto, { zwez: 0.4 }); }
    return oczy(b, 0.5, 0.51, 0.17, 0.15, OKO) as Cialo;
  },
  zmij: () => {
    const b = new Cialo(628), c = razy(K.luska, 1.25);
    b.czlon([[-0.35, 0.05, 0], [-0.05, 0.42, 0]], [0.42, 0.4], c, 0, 8).przekroje('x', [[-0.05, 0.6, 0, 0.36, 0.33], [0.35, 0.65, 0, 0.42, 0.36], [0.8, 0.52, 0, 0.29, 0.22], [1.3, 0.45, 0, 0.2, 0.15]], (t) => razy(c, 1.3 - t * 0.3)).przekroje('x', [[0.35, 0.24, 0, 0.28, 0.12], [1.15, 0.16, 0, 0.19, 0.08]], K.brzuch).blok(0.85, 0.28, 0, 0.85, 0.09, 0.42, ZAR, SWIECI);
    for (const z of [-1, 1]) b.czlon([[0.05, 0.85, z * 0.28], [-0.45, 1.25, z * 0.5], [-0.95, 1.3, z * 0.48]], [0.14, 0.1, 0.02], K.staraKosc, 0, 5);
    return oczy(b, 0.58, 0.72, 0.33, 0.15, OKO) as Cialo;
  },
};
export const pamiatka = (co: 'skarb' | 'bestia', rodzaj: Skarb | Bestia): string => `${co === 'skarb' ? 'pam' : 'glowa'}_${rodzaj}`;

/** Znak czynu: inny dla każdego typu osady. */
const CZYN: Record<Kierunek, () => Budowla> = {
  zywnosc: () => {
    // Wieniec dożynkowy z kłosów, maków i wstążek
    const b = new Budowla(631), n = 14, P = (i: number, r = 0.52): V => { const a = (i / n) * 6.2832; return [0, 0.75 + Math.cos(a) * r, Math.sin(a) * r]; };
    for (let i = 0; i < n; i++) { b.drag(P(i), P(i + 1), 0.13, razy(B.klos, 0.8 + (i % 2) * 0.35)); b.drag(P(i, 0.6), P(i + 0.8, 0.82), 0.04, razy(B.klos, 1.2)); }
    for (const i of [1, 5, 9, 12]) b.kostka(0.12, P(i)[1] - 0.09, P(i)[2], 0.12, 0.18, 0.18, i % 2 ? B.mak : B.chaber);
    for (const e of [-1, 1]) b.czworo([0.08, -0.35, e * 0.22 - 0.09], [0.08, -0.35, e * 0.22 + 0.09], [0.08, 0.3, e * 0.1 + 0.08], [0.08, 0.3, e * 0.1 - 0.08], GRACZ, 1); return b;
  },
  rzemioslo: () => {
    // Skrzyżowane łuki na tarczy z blankami muru
    const b = new Cialo(632); b.blok(0, 0.2, 0, 0.1, 0.9, 1.1, KOL.kamien); for (const z of [-0.42, 0, 0.42]) b.kostka(0, 1.1, z, 0.12, 0.24, 0.24, KOL.kamien);
    for (const e of [-1, 1]) b.czlon([[0.1, 0.12, e * 0.5], [0.16, 0.5, e * 0.18], [0.16, 0.85, -e * 0.16], [0.1, 1.3, -e * 0.42]], [0.035, 0.06, 0.06, 0.035], KOL.jasna, 0, 5).drag([0.12, 0.12, e * 0.5], [0.12, 1.3, -e * 0.42], 0.018, B.lniane);
    return b.drag([0.2, 0.2, 0], [0.2, 1.25, 0], 0.03, KOL.deska).daszek(0.2, 1.22, 0, 0.08, 0.2, K.ostrze, 4, 0);
  },
  wojna: () => {
    // Złamany miecz i poszarpana chorągiew pokonanego
    const b = new Budowla(633); b.drag([0.05, 0, -0.5], [0.05, 1.4, 0.45], 0.05, KOL.belka); const kol = hex('#3b3a40');
    for (let i = 0; i < 5; i++) { const t = 0.35 + i * 0.13, y = t * 1.4, z = -0.5 + t * 0.95; b.czworo([0.07, y - 0.5 - hash(i, 1, 633) * 0.35, z + 0.32], [0.07, y - 0.42 - hash(i, 2, 633) * 0.35, z + 0.44], [0.07, y + 0.18, z + 0.12], [0.07, y, z], razy(kol, 0.8 + (i % 2) * 0.5)); }
    b.blok(0.14, 0.42, -0.3, 0.06, 0.85, 0.15, K.ostrze, { zwez: 0.9 }).blok(0.14, 0.34, -0.3, 0.09, 0.09, 0.5, K.zloto).slup(0.14, 0.08, -0.3, 0.26, 0.09, KOL.belka); return b;
  },
  szlaki: () => {
    // Koło wozu z trzema chorągiewkami krain
    const b = new Budowla(634), n = 12, P = (i: number, r: number): V => { const a = (i / n) * 6.2832; return [0.02, 0.7 + Math.cos(a) * r, Math.sin(a) * r]; };
    for (let i = 0; i < n; i++) { b.drag(P(i, 0.58), P(i + 1, 0.58), 0.085, KOL.jasna); if (i % 2) b.drag(P(i, 0.55), P(i, 0.08), 0.05, KOL.deska); }
    b.kostka(0.03, 0.58, 0, 0.16, 0.24, 0.24, KOL.zelazo); for (const [i, k] of [[-1, hex('#6b7a3c')], [0, hex('#5a6e86')], [1, hex('#86604a')]] as [number, V][]) b.czworo([0.1, 1.26, i * 0.36 - 0.11], [0.1, 1.26, i * 0.36 + 0.11], [0.1, 1.62, i * 0.36 + 0.11], [0.1, 1.62, i * 0.36 - 0.11], k).drag([0.06, 1.2, i * 0.36 - 0.13], [0.06, 1.7, i * 0.36 - 0.13], 0.03, KOL.belka);
    return b;
  },
};
/** Stojak na trofea: trzy przęsła pod daszkiem. Puste pokazują półkę na skarb, tablicę na głowę i hak na znak czynu. */
export const PRZESLO = 1.75, NA_POLCE: V = [0.16, 1.22, 0];
function stojak(): Budowla {
  const b = new Budowla(641), W = PRZESLO * 1.5;
  b.blok(0, -0.4, 0, 1.15, 0.55, W * 2 + 0.6, KOL.kamien, { zwez: 0.95 });
  for (let i = 0; i < 4; i++) { const z = -W + i * PRZESLO; b.slup(-0.2, 0.1, z, 2.85, 0.24, KOL.belka).drag([-0.2, 2.3, z], [-0.75, 2.8, z], 0.08, KOL.deska); if (i < 3) b.blok(-0.2, 0.55, z + PRZESLO / 2, 0.1, 2.35, PRZESLO - 0.2, i === 1 ? razy(KOL.deska, 0.8) : KOL.deska); }
  b.blok(-0.12, 0.42, 0, 0.2, 0.16, W * 2, KOL.belka).blok(-0.12, 2.85, 0, 0.22, 0.2, W * 2 + 0.4, KOL.belka);
  b.dach(-0.42, 2.85, 0, W * 2 + 0.3, 0.42, 0.62, KOL.gont, { okap: 0.16, rzedy: 3, kat: Math.PI / 2, szczyt: KOL.belka });
  // Skarb: półka na wspornikach
  b.blok(0.3, 1.08, -PRZESLO, 0.95, 0.13, 1.5, KOL.jasna); for (const e of [-0.5, 0.5]) b.drag([-0.12, 0.62, -PRZESLO + e], [0.62, 1.06, -PRZESLO + e], 0.08, KOL.belka);
  // Bestia: dębowa tarcza, na której wisi głowa
  b.rura([[-0.14, 1.75, 0], [-0.06, 1.75, 0]], [0.62, 0.62], 8, () => KOL.jasna); b.rura([[-0.1, 1.75, 0], [-0.02, 1.75, 0]], [0.5, 0.48], 8, () => razy(KOL.belka, 1.15));
  // Czyn: hak ze sznurem
  b.drag([-0.12, 2.5, PRZESLO], [0.4, 2.5, PRZESLO], 0.07, KOL.zelazo).drag([0.4, 2.5, PRZESLO], [0.42, 2.66, PRZESLO], 0.05, KOL.zelazo).drag([0.36, 2.48, PRZESLO], [0.34, 2.1, PRZESLO], 0.03, B.sznur);
  return b;
}
/** Żerdź z poprzeczką w barwie gracza: na niej oddział niesie skarb albo głowę. */
const zerdz = (): Budowla => new Budowla(642).drag([0, 0, 0], [0, 2.05, 0], 0.055, KOL.jasna).blok(0, 2, 0, 0.62, 0.08, 0.62, KOL.belka).drag([0, 1.55, -0.28], [0, 2, 0], 0.035, KOL.deska).drag([0, 1.55, 0.28], [0, 2, 0], 0.035, KOL.deska)
  .czworo([0.05, 1.25, -0.02], [0.05, 1.3, 0.16], [0.03, 1.95, 0.26], [0.03, 1.95, 0.08], GRACZ, 1).czworo([0.05, 1.22, -0.16], [0.05, 1.27, 0.02], [0.03, 1.95, -0.08], [0.03, 1.95, -0.26], razy(GRACZ, 0.8), 1);
/** Nosze, na których trofeum czeka na podniesienie. */
const nosze = (): Budowla => { const b = new Budowla(643); for (const e of [-0.48, 0.48]) b.drag([-1.25, 0.16, e], [1.25, 0.16, e], 0.06, KOL.jasna); for (let i = 0; i < 5; i++) b.blok(-0.72 + i * 0.36, 0.17, 0, 0.3, 0.07, 1.05, razy(KOL.deska, 0.85 + (i % 2) * 0.3)); return b.blok(0, 0.24, 0, 1.25, 0.03, 0.86, B.lniane, { kat: 0.05 }); };
/** Jasny słup światła nad trofeum, które leży na ziemi: widać je z drugiego końca polany. */
const blask = (): Budowla => { const b = new Budowla(644); for (let i = 0; i < 4; i++) { const a = i * 1.5708; b.czworo([Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], [Math.cos(a + 1.5708) * 0.05, 0, Math.sin(a + 1.5708) * 0.05], [Math.cos(a + 1.5708) * 0.02, 1, Math.sin(a + 1.5708) * 0.02], [Math.cos(a) * 0.02, 1, Math.sin(a) * 0.02], [1.35, 1.0, 0.42], 2); } return b; };

// ───────── Budynki z nagród ─────────
/** Browar: kamienna suszarnia słodu ze stożkowym dachem i kapturem, leżąca beczka większa od człowieka. */
function browar(): Budowla {
  const b = new Budowla(651);
  b.blok(-1, -0.3, -0.75, 3.3, 0.7, 3.5, KOL.kamien).bale(-1, 0.4, -0.75, 3.1, 1.8, 3.3, KOL.jasna).dach(-1, 2.2, -0.75, 3.3, 1.9, 3.1, KOL.gont, { okap: 0.38, rzedy: 6, kat: Math.PI / 2, szczyt: KOL.belka });
  b.drzwi(0.58, 0.3, -1.2, 1, 1.5, 0).okno(0.58, 1.15, -0.05, 0.5, 0.5, 0).okno(-1, 1.1, -2.42, 0.5, 0.5, -Math.PI / 2);
  b.rura([[-0.9, -0.3, 1.75], [-0.9, 3.1, 1.75]], [1.18, 1.05], 11, () => KOL.kamien, 0, true); b.daszek(-0.9, 3.05, 1.75, 1.42, 2.3, KOL.gont, 9, 0).okno(0.2, 1.6, 1.75, 0.4, 0.6, 0);
  b.rura([[-0.9, 5.1, 1.75], [-0.9, 5.7, 1.75]], [0.3, 0.24], 7, () => KOL.belka); b.daszek(-0.9, 5.65, 1.75, 0.42, 0.45, KOL.gont, 6, 0).blok(-0.9, 0.35, 2.72, 0.7, 0.5, 0.24, ZAR, SWIECI);
  // Wielka kadź na kozłach z kranem, kufle na ławie i beczki do odbioru
  const kl = (x: number): number => 0.72 + 0.16 * Math.sin((x + 1) * 1.57);
  b.rura([-1, -0.6, 0, 0.6, 1].map((x) => [1.75, 0.98, 1.05 + x * 0.95] as V), [-1, -0.6, 0, 0.6, 1].map(kl), 10, (t) => (Math.abs(t - 0.2) < 0.1 || Math.abs(t - 0.8) < 0.1 ? KOL.zelazo : razy(KOL.jasna, 0.95)));
  for (const z of [0.35, 1.75]) b.blok(1.75, 0, z, 1.5, 0.36, 0.22, KOL.belka); b.drag([2.55, 0.7, 1.05], [2.85, 0.68, 1.05], 0.06, K.zloto).kostka(2.85, 0, 1.05, 0.4, 0.42, 0.4, KOL.deska);
  for (const [x, z, k] of [[1.5, -1.05, 1], [2.25, -1.45, 1], [1.7, -1.95, 0.9], [2.45, -0.7, 0.8]]) b.beczka(x, z, k);
  b.rura([[1.95, 0.82, -1.35], [1.95, 1.2, -1.35], [1.95, 1.58, -1.35]], [0.3, 0.38, 0.3], 7, () => KOL.deska);
  // Chmiel na tyczkach
  for (const z of [-2.35, -1.7]) { b.slup(-2.75, 0, z, 3.1, 0.09, KOL.belka); for (let i = 0; i < 6; i++) b.karta([-2.75, 0.5 + i * 0.46, z], 0.75, 0.6, T.krzak, [0, 1, 0.1], razy(B.ziele, 0.9 + hash(i, 1, 651) * 0.4), 3); }
  return b.proporzec(0.62, 2.2, -0.75, 0.6, 0.8, 0);
}
/** Psiarnia: rząd bud pod wspólnym dachem, wybieg za płotem, miska i kość większa od psa. */
function psiarnia(): Budowla {
  const b = new Budowla(652);
  b.blok(-1.7, -0.3, 0, 1.9, 0.5, 5, KOL.kamien).bale(-2, 0.2, 0, 1.2, 1.7, 4.8, KOL.deska).dach(-1.6, 1.7, 0, 5, 1.25, 2, KOL.strzecha, { okap: 0.34, rzedy: 5, kat: Math.PI / 2, szczyt: KOL.belka });
  for (let i = 0; i < 4; i++) { const z = -1.8 + i * 1.2; b.blok(-1.05, 0.2, z, 0.9, 0.85, 1, razy(KOL.jasna, 0.85 + (i % 2) * 0.2)).dach(-1, 1.02, z, 1.05, 0.5, 1, KOL.gont, { okap: 0.12, rzedy: 2, szczyt: KOL.jasna }).blok(-0.6, 0.2, z, 0.05, 0.58, 0.5, KOL.dziura).daszek(-0.6, 0.76, z, 0.27, 0.16, KOL.dziura, 4, 0.785).drag([-0.45, 0.22, z + 0.42], [0.25, 0.06, z + 0.2 - (i % 2) * 0.5], 0.03, KOL.zelazo).kostka(-0.52, 0.86, z, 0.05, 0.16, 0.3, GRACZ); }
  b.plot([[2.7, -2.5], [-1, -2.5]], 0.85).plot([[-1, 2.5], [2.7, 2.5], [2.7, 0.7]], 0.85).plot([[2.7, -0.7], [2.7, -2.5]], 0.85); for (const z of [-0.7, 0.7]) b.slup(2.7, 0, z, 2.1, 0.17, KOL.belka); b.drag([2.7, 2, -0.9], [2.7, 2, 0.9], 0.08, KOL.belka);
  // Szyld z psią głową nad wejściem
  b.blok(2.76, 1.42, 0, 0.07, 0.5, 0.7, KOL.jasna).kostka(2.83, 1.5, 0.04, 0.06, 0.24, 0.28, B.psia).daszek(2.83, 1.7, 0.12, 0.08, 0.16, B.psia, 4, 0).kostka(2.86, 1.5, 0.22, 0.06, 0.12, 0.2, B.psia);
  b.rura([[1.2, 0, -1.3], [1.2, 0.22, -1.3]], [0.34, 0.42], 8, () => B.miedz); b.blok(1.2, 0.16, -1.3, 0.5, 0.06, 0.5, B.kielbasa);
  b.drag([0.9, 0.12, 1.3], [1.9, 0.12, 1.6], 0.1, K.kosc); for (const [x, z] of [[0.85, 1.18], [0.82, 1.4], [1.95, 1.5], [1.92, 1.72]]) b.kostka(x, 0.02, z, 0.24, 0.22, 0.2, K.kosc);
  for (let i = 0; i < 7; i++) b.karta([0.2 + hash(i, 1, 652) * 2, 0, -2 + hash(i, 2, 652) * 4], 0.5, 0.3, T.trawa, [0, 1, 0.1], hex('#6a6a3a'), 3, true);
  return b.flaga(-2.6, 1.5, -2.2, 1.6, 1.3, 0.8) as Budowla;
}
/** Cegielnia: butelkowy piec z czerwonej cegły, który świeci od spodu, i sterty cegieł pod szopą. */
function cegielnia(): Budowla {
  const b = new Budowla(653);
  b.rura([[-1, -0.3, -0.6], [-1, 1.7, -0.6]], [1.75, 1.65], 12, () => B.cegla, 0, true); b.rura([[-1, 1.7, -0.6], [-1, 2.9, -0.6], [-1, 4.1, -0.6], [-1, 5.2, -0.6]], [1.65, 1.2, 0.72, 0.6], 12, (_t, k) => razy(B.cegla, 0.85 + (k % 2) * 0.25), 0, true);
  b.rura([[-1, 5.15, -0.6], [-1, 5.4, -0.6]], [0.74, 0.74], 12, () => B.ciemnaCegla, 0, true); for (const y of [1.62, 2.85]) b.rura([[-1, y, -0.6], [-1, y + 0.14, -0.6]], y > 2 ? [1.3, 1.3] : [1.78, 1.78], 12, () => KOL.zelazo, 0, true);
  // Trzy paleniska dookoła, w środku żar
  for (const a of [0.1, 1.45, -1.25]) { const c = Math.cos(a), s = Math.sin(a), x = -1 + c * 1.62, z = -0.6 + s * 1.62; b.blok(x, 0, z, 0.5, 1.15, 1.05, B.ciemnaCegla, { kat: a }).blok(x + c * 0.27, 0.1, z + s * 0.27, 0.06, 0.72, 0.62, OGIEN, { kat: a, tryb: 2 }); }
  b.blok(-1, 5.38, -0.6, 0.7, 0.06, 0.7, ZAR, SWIECI);
  // Szopa, pod którą schną cegły, i równe sterty gotowych
  for (const x of [0.5, 2.7]) for (const z of [1.05, 2.6]) b.slup(x, 0, z, 1.75, 0.16, KOL.belka); b.dach(1.6, 1.7, 1.85, 2.4, 0.7, 1.8, KOL.dachowka, { okap: 0.25, rzedy: 4, szczyt: KOL.belka });
  const sterta = (x: number, z: number, nx: number, nz: number, ny: number, kat = 0): void => { for (let y = 0; y < ny; y++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const u = (i - (nx - 1) / 2) * 0.4, w = (j - (nz - 1) / 2) * 0.23; b.kostka(x + u * Math.cos(kat) - w * Math.sin(kat), y * 0.18, z + u * Math.sin(kat) + w * Math.cos(kat), 0.37, 0.165, 0.2, razy(B.cegla, 0.8 + hash(i + y * 5, j, 653) * 0.55), kat); } };
  sterta(1.15, 1.85, 2, 5, 5); sterta(2.15, 1.85, 2, 5, 3); sterta(2, -0.4, 2, 4, 4, 0.2); sterta(2.2, -1.7, 2, 3, 2, -0.25);
  b.bale3(-0.4, 2.2, 1.5, 2); b.blok(0.95, 0.42, -2.1, 1.3, 0.12, 0.8, KOL.deska).kolo(0.6, 0.34, -2.55, 0.34).drag([1.5, 0.45, -2.35], [2.2, 0.75, -2.35], 0.05, KOL.belka).drag([1.5, 0.45, -1.85], [2.2, 0.75, -1.85], 0.05, KOL.belka).blok(0.95, 0.54, -2.1, 0.9, 0.26, 0.6, B.glina, { zwez: 0.7 });
  return b.proporzec(0.72, 1.62, -0.45, 0.55, 0.7, 0.1);
}
/** Płatnerz: otwarta kuźnia, przed nią rząd zbroi na stojakach i tarcze w barwach gracza na całej ścianie. */
function platnerz(): Budowla {
  const b = new Budowla(654);
  b.blok(-1, -0.3, 0, 3.2, 0.5, 4.6, KOL.kamien).blok(-1.7, 0.2, 0, 1.7, 2.1, 4.3, KOL.kamien).dach(-0.75, 2.3, 0, 4.5, 1.7, 3.5, KOL.dachowka, { okap: 0.38, rzedy: 6, kat: Math.PI / 2, szczyt: KOL.tynk });
  for (const z of [-2.05, 0, 2.05]) b.slup(0.75, 0, z, 2.35, 0.22, KOL.belka); b.blok(0.75, 2.2, 0, 0.2, 0.2, 4.4, KOL.belka);
  // Palenisko i kowadło z rozgrzaną blachą
  b.blok(-0.45, 0, -1.2, 0.9, 0.85, 1.1, KOL.ciemnyKamien).blok(-0.4, 0.86, -1.2, 0.6, 0.1, 0.75, OGIEN, SWIECI).komin(-1.7, 2.6, -1.3, 2.6, 0.75).blok(-1.7, 5.18, -1.3, 0.42, 0.1, 0.42, ZAR, SWIECI);
  b.slup(0.35, 0, 0.75, 0.5, 0.5, KOL.belka).blok(0.35, 0.5, 0.75, 0.32, 0.22, 0.8, KOL.zelazo, { zwez: 1.1 }).blok(0.35, 0.72, 0.8, 0.26, 0.06, 0.4, ZAR, SWIECI);
  // Tarcze na ścianie za warsztatem i na słupach
  const tarcza = (x: number, y: number, z: number, r: number): void => { b.rura([[x, y, z], [x + 0.06, y, z]], [r, r], 9, () => KOL.deska); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, c = ((i + 1) / 9) * 6.283; b.tri([x + 0.13, y, z], [x + 0.08, y + Math.cos(c) * r * 0.9, z + Math.sin(c) * r * 0.9], [x + 0.08, y + Math.cos(a) * r * 0.9, z + Math.sin(a) * r * 0.9], i % 3 === 0 ? razy(GRACZ, 0.6) : GRACZ, 1); } b.kostka(x + 0.13, y - 0.08, z, 0.07, 0.16, 0.16, K.stal); };
  for (const z of [0.1, 1, 1.85]) tarcza(-0.84, 1.45, z, 0.38); for (const z of [-2.05, 2.05]) tarcza(0.88, 1.5, z, 0.42);
  // Trzy napierśniki z hełmami
  for (const [x, z] of [[1.9, -1.35], [2.2, 0], [1.9, 1.35]]) { b.slup(x, 0, z, 1.75, 0.1, KOL.belka).drag([x, 1.35, z - 0.42], [x, 1.35, z + 0.42], 0.05, KOL.belka); b.rura([[x, 0.62, z], [x, 1, z], [x, 1.32, z], [x, 1.44, z]], [0.24, 0.27, 0.34, 0.16], 8, (t) => razy(K.stal, 0.7 + t * 0.35)); for (const e of [-1, 1]) b.kostka(x, 1.2, z + e * 0.36, 0.26, 0.2, 0.22, razy(K.stal, 0.75)); b.rura([[x, 1.6, z], [x, 1.78, z], [x, 2, z]], [0.19, 0.18, 0.03], 8, () => razy(K.stal, 0.9)); b.blok(x, 1.98, z, 0.1, 0.24, 0.05, GRACZ, S).blok(x, 0.42, z, 0.4, 0.2, 0.42, razy(K.stal, 0.7), { zwez: 1.1 }); }
  b.kolo(2.4, 0.5, 2.3, 0.42).drag([2.4, 0.5, 2.05], [2.4, 0.5, 2.55], 0.06, KOL.zelazo); b.skrzynia(2.3, -2.3, 0.6, 0.4); return b;
}
/** Kuchnia polowa: trzy kotły nad ogniem, wóz z kominem i płócienny dach. */
function kuchnia(): Budowla {
  const b = new Budowla(655);
  for (const [x, z] of [[-2.4, -1.9], [-2.4, 1.9], [0.2, -1.9], [0.2, 1.9]]) b.slup(x, 0, z, x < 0 ? 2.9 : 2.3, 0.14, KOL.belka);
  for (let i = 0; i < 6; i++) { const z0 = -2.1 + i * 0.7, z1 = z0 + 0.7, k = i % 2 ? KOL.plotno : razy(GRACZ, 1), t = i % 2 ? 0 : 1, y = (u: number, z: number): number => 2.85 - u * 0.24 - Math.sin(((z + 2.1) / 4.2) * Math.PI) * 0.2; b.czworo([0.5, y(3, z1), z1], [0.5, y(3, z0), z0], [-2.6, y(0, z0), z0], [-2.6, y(0, z1), z1], k, t).czworo([0.5, y(3, z0) - 0.03, z0], [0.5, y(3, z1) - 0.03, z1], [-2.6, y(0, z1) - 0.03, z1], [-2.6, y(0, z0) - 0.03, z0], razy(KOL.plotno, 0.45)); }
  // Kuchnia na kołach: piec z blachą i kominem
  b.blok(-1.3, 0.5, 0, 1.6, 0.7, 2.5, KOL.zelazo).blok(-1.3, 1.2, 0, 1.75, 0.1, 2.65, razy(KOL.zelazo, 1.5)); for (const z of [-1.42, 1.42]) b.kolo(-1.3, 0.55, z, 0.55); b.rura([[-1.8, 1.25, -0.9], [-1.8, 3.6, -0.9]], [0.17, 0.15], 7, () => razy(KOL.zelazo, 0.8)); b.daszek(-1.8, 3.65, -0.9, 0.28, 0.25, KOL.zelazo, 6, 0);
  for (const z of [-0.7, 0.1, 0.85]) { b.rura([[-1.2, 1.28, z], [-1.2, 1.62, z]], [0.3, 0.34], 8, () => B.miedz); b.blok(-1.2, 1.6, z, 0.42, 0.05, 0.42, B.suche); } for (const z of [-0.5, 0.45]) b.blok(-0.48, 0.62, z, 0.05, 0.36, 0.55, OGIEN, SWIECI);
  // Kocioł na trójnogu, chochla, ławy i kiełbasy na sznurze
  for (const [x, z, r] of [[1.6, -0.9, 0.58], [1.9, 1, 0.48]]) { for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; b.drag([x + Math.cos(a) * 0.85, 0, z + Math.sin(a) * 0.85], [x, 2.1, z], 0.06, KOL.belka); } b.drag([x, 2.05, z], [x, 1.1, z], 0.025, KOL.zelazo); b.rura([[x, 0.42, z], [x, 0.62, z], [x, 0.95, z], [x, 1.06, z]], [r * 0.6, r, r * 0.95, r * 1.05], 9, () => razy(KOL.zelazo, 1.1)); b.blok(x, 1, z, r * 1.35, 0.05, r * 1.35, hex('#8a6a34'), { kat: 0.4 }); b.daszek(x, 0.02, z, 0.42, 0.52, OGIEN, 5, 0.3, 2); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; b.drag([x + Math.cos(a) * 0.6, 0.06, z + Math.sin(a) * 0.6], [x + Math.cos(a) * 0.1, 0.14, z + Math.sin(a) * 0.1], 0.09, K.wegiel); } b.drag([x + 0.1, 0.95, z], [x + r * 1.1, 1.6, z + 0.25], 0.035, KOL.jasna); }
  b.drag([0.35, 1.95, -1.9], [0.35, 1.95, 1.9], 0.025, B.sznur); for (let i = 0; i < 7; i++) b.drag([0.35, 1.93, -1.5 + i * 0.5], [0.37, 1.5, -1.46 + i * 0.5], 0.075, B.kielbasa);
  b.blok(0.4, 0, 2.4, 1.7, 0.42, 0.34, KOL.jasna).blok(2.3, 0, -2.2, 0.55, 0.55, 0.42, KOL.plotno, { kat: 0.4, zwez: 0.75 }).blok(1.7, 0, -2.45, 0.5, 0.5, 0.4, razy(KOL.plotno, 0.9), { kat: 1.1, zwez: 0.75 }).beczka(-0.2, -2.35, 0.9);
  return b.flaga(-2.5, 1.6, 0, 1.9, 1.5, 0.95) as Budowla;
}
/** Plac ćwiczeń: piaszczysty krąg za barierą, obrotowa kukła z tarczą i kłonicą, pale do rąbania. */
function plac(): Budowla {
  const b = new Budowla(656), n = 16;
  b.rura([[0, -0.3, 0], [0, 0.08, 0]], [2.95, 2.85], n, () => B.piasek, 0, true); for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 2.6 * Math.sqrt(i / 22); b.kostka(Math.cos(a) * r, 0.07, Math.sin(a) * r, 0.4 + hash(i, 1, 656) * 0.4, 0.03, 0.2, razy(B.piasek, 0.75 + hash(i, 2, 656) * 0.6), a * 1.3); }
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * 6.283, d = ((i + 1.5) / n) * 6.283, brama = Math.cos(a) > 0.95 || Math.cos(d) > 0.95; b.slup(Math.cos(a) * 2.95, -0.2, Math.sin(a) * 2.95, 1.25, 0.16, KOL.belka); if (!brama) for (const y of [0.5, 0.95]) b.drag([Math.cos(a) * 2.95, y, Math.sin(a) * 2.95], [Math.cos(d) * 2.95, y, Math.sin(d) * 2.95], 0.065, KOL.deska); }
  // Kwintana: słup z ramieniem, z jednej strony tarcza, z drugiej wór na łańcuchu
  b.slup(-0.2, 0, -0.1, 2.2, 0.24, KOL.belka).drag([-0.2, 1.75, -1.15], [-0.2, 1.75, 0.95], 0.1, KOL.jasna).blok(-0.12, 1.25, -1.1, 0.1, 0.85, 0.7, GRACZ, S).kostka(-0.05, 1.58, -1.1, 0.08, 0.18, 0.18, K.stal).drag([-0.2, 1.72, 0.9], [-0.2, 1.2, 0.9], 0.03, KOL.zelazo); b.glaz([-0.2, 0.95, 0.9], [0.26, 0.34, 0.26], 656, (_q, _p, h) => razy(KOL.plotno, 0.8 + h * 0.3), 1, 4); b.glaz([-0.2, 2.3, -0.1], [0.2, 0.2, 0.2], 657, () => K.zloto, 1, 3);
  // Pale poobijane mieczem i kukły ze słomy
  for (const [x, z] of [[1.3, -1.35], [1.55, 1.2]]) { b.slup(x, 0, z, 1.6, 0.3, KOL.jasna); for (let i = 0; i < 4; i++) b.kostka(x + 0.14, 0.7 + i * 0.2, z + (i % 2 ? 0.08 : -0.08), 0.06, 0.06, 0.24, KOL.dziura, 0.3); }
  for (const [x, z] of [[-1.65, -1.25], [-1.75, 1.35]]) { b.slup(x, 0, z, 1.7, 0.14, KOL.belka).blok(x, 0.7, z, 0.42, 0.7, 0.5, KOL.slomka).drag([x, 1.3, z - 0.6], [x, 1.3, z + 0.6], 0.07, KOL.slomka).kostka(x, 1.45, z, 0.3, 0.34, 0.3, KOL.plotno); b.rura([[x, 1.72, z], [x, 1.8, z], [x, 2, z]], [0.24, 0.22, 0.03], 7, () => K.stal); }
  // Stojak z bronią i ława dla odpoczywających
  b.drag([0.3, 0, -2.35], [0.3, 1.1, -2.35], 0.08, KOL.belka).drag([-1.1, 0, -2.35], [-1.1, 1.1, -2.35], 0.08, KOL.belka).drag([0.4, 1, -2.35], [-1.2, 1, -2.35], 0.06, KOL.deska); for (let i = 0; i < 5; i++) b.drag([-1 + i * 0.3, 0.08, -2.15], [-1 + i * 0.3, i % 2 ? 1.6 : 2.1, -2.4], 0.045, i % 2 ? K.stal : KOL.jasna);
  b.blok(-0.4, 0.05, 2.45, 1.5, 0.4, 0.32, KOL.jasna); return b.flaga(-2.75, 0, 0, 3.8, 1.8, 1.1) as Budowla;
}
/** Jarmark: słup z wieńcem i wstążkami, a dookoła namiot i kramy. */
function jarmark(): Budowla {
  const b = new Budowla(657);
  // Okrągły namiot w pasy
  const n = 10, X = -1.4, Z = -1.1, R = 1.45; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, d = ((i + 1) / n) * 6.283, k = i % 2 ? KOL.plotno : GRACZ, t = i % 2 ? 0 : 1, P = (g: number, r: number, y: number): V => [X + Math.cos(g) * r, y, Z + Math.sin(g) * r]; if (Math.cos((a + d) / 2) < 0.9) b.czworo(P(d, R, 0), P(a, R, 0), P(a, R * 0.96, 1.65), P(d, R * 0.96, 1.65), razy(k, 0.9), t); b.czworo(P(d, R * 1.12, 1.5), P(a, R * 1.12, 1.5), P(a, R * 0.45, 2.55), P(d, R * 0.45, 2.55), k, t).szczyt(P(d, R * 0.45, 2.55), P(a, R * 0.45, 2.55), [X, 3.6, Z], razy(k, 1.08), t); }
  b.slup(X, 3.4, Z, 0.9, 0.08, KOL.belka).daszek(X, 4.2, Z, 0.12, 0.3, K.zloto, 5, 0); b.blok(X + 0.8, 0.02, Z, 1.2, 0.05, 1.1, B.kielbasa);
  // Majowy słup z wieńcem
  b.slup(1.1, 0, 0.2, 4.6, 0.15, KOL.jasna); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, d = ((i + 1) / 9) * 6.283, k = [B.mak, B.klos, B.chaber][i % 3]; b.drag([1.1 + Math.cos(a) * 0.62, 3.9, 0.2 + Math.sin(a) * 0.62], [1.1 + Math.cos(d) * 0.62, 3.9, 0.2 + Math.sin(d) * 0.62], 0.1, i % 2 ? B.ziele : B.klos); if (i % 3 === 0) b.drag([1.1 + Math.cos(a) * 0.62, 3.9, 0.2 + Math.sin(a) * 0.62], [1.1, 4.45, 0.2], 0.03, B.sznur); b.czworo([1.1 + Math.cos(a) * 1.5, 1.1 + (i % 2) * 0.4, 0.2 + Math.sin(a) * 1.5], [1.1 + Math.cos(a + 0.12) * 1.5, 1.1 + (i % 2) * 0.4, 0.2 + Math.sin(a + 0.12) * 1.5], [1.1 + Math.cos(a + 0.2) * 0.6, 3.85, 0.2 + Math.sin(a + 0.2) * 0.6], [1.1 + Math.cos(a) * 0.6, 3.85, 0.2 + Math.sin(a) * 0.6], k).czworo([1.1 + Math.cos(a) * 0.6, 3.85, 0.2 + Math.sin(a) * 0.6], [1.1 + Math.cos(a + 0.2) * 0.6, 3.85, 0.2 + Math.sin(a + 0.2) * 0.6], [1.1 + Math.cos(a + 0.12) * 1.5, 1.1 + (i % 2) * 0.4, 0.2 + Math.sin(a + 0.12) * 1.5], [1.1 + Math.cos(a) * 1.5, 1.1 + (i % 2) * 0.4, 0.2 + Math.sin(a) * 1.5], k); }
  kram(b, -1.1, 2, 1.2, 0.95); kram(b, 1.7, -2.1, -0.5, 0.95);
  b.skrzynia(2.5, 1.7, 0.7, 0.3).skrzynia(2.5, 1.7, 0.45, 0.8, 0.56).beczka(1.8, 2.4, 0.85).beczka(0.4, -2.6, 0.8).blok(2.7, 0, 0.6, 0.5, 0.5, 0.4, KOL.plotno, { kat: 0.4, zwez: 0.75 });
  for (let i = 0; i < 3; i++) b.rura([[0.45 + i * 0.28, 0.12 + i * 0.02, 2.5 - (i % 2) * 0.2], [0.45 + i * 0.28, 0.3 + i * 0.02, 2.5 - (i % 2) * 0.2]], [0.16, 0.12], 6, () => B.glina); return b;
}
/** Gościniec: stacja przy drodze. Kamienna brama z latarnią nad brukiem, stajnia na dwa konie i słup milowy. */
function gosciniec(): Budowla {
  const b = new Budowla(658);
  for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) b.kostka(1.25 + (j - 1.5) * 0.72 + (i % 2) * 0.18, -0.2, -2.2 + i * 0.74, 0.66, 0.3 + hash(i, j, 658) * 0.05, 0.66, razy(B.bruk, 0.7 + hash(i, j, 659) * 0.6));
  b.blok(-1.6, -0.3, -0.2, 2.5, 0.6, 4.6, KOL.kamien).blok(-2.4, 0.3, -0.2, 0.8, 1.9, 4.3, KOL.tynk).blok(-1.5, 0.3, 1.5, 2.2, 1.9, 1, KOL.tynk); for (const z of [-2.35, -1, 0.4]) b.slup(-0.55, 0.2, z, 2.05, 0.2, KOL.belka); b.blok(-0.55, 2.1, -0.2, 0.2, 0.2, 4.5, KOL.belka);
  b.dach(-1.5, 2.25, -0.2, 4.5, 1.7, 2.6, KOL.dachowka, { okap: 0.38, rzedy: 6, kat: Math.PI / 2, szczyt: KOL.tynk }).okno(-0.38, 0.95, 1.5, 0.5, 0.6, 0);
  // Dwa stanowiska ze żłobem i sianem
  for (const z of [-1.65, -0.3]) b.blok(-1.75, 0.3, z, 0.5, 0.55, 0.95, KOL.deska).blok(-1.75, 0.8, z, 0.44, 0.2, 0.85, hex('#8f7d45'), { zwez: 0.7 }).drag([-0.55, 1, z - 0.55], [-0.55, 1, z + 0.55], 0.06, KOL.jasna); b.slup(-1.5, 0.3, -1, 1.3, 0.12, KOL.belka);
  // Brama nad drogą
  for (const z of [-1.5, 1.5]) { b.blok(1.4, -0.3, z, 0.62, 3, 0.62, KOL.kamien, { zwez: 0.9 }).daszek(1.4, 2.7, z, 0.5, 0.5, KOL.dachowka); } b.blok(1.4, 2.35, 0, 0.3, 0.26, 2.7, KOL.belka).drag([1.4, 2.35, 0], [1.4, 2.02, 0], 0.03, KOL.zelazo).blok(1.4, 1.62, 0, 0.32, 0.42, 0.32, OGIEN.map((v) => v * 0.8) as V, SWIECI).daszek(1.4, 2.02, 0, 0.27, 0.2, KOL.zelazo, 4); b.proporzec(1.6, 2.32, 0.75, 0.5, 0.75, 0).proporzec(1.6, 2.32, -0.75, 0.5, 0.75, 0);
  // Słup milowy i wóz bez koła
  b.rura([[2.55, -0.2, 2.2], [2.55, 1.35, 2.2]], [0.27, 0.22], 8, () => KOL.kamien, 0, true); b.kostka(2.55, 1.35, 2.2, 0.55, 0.22, 0.55, razy(KOL.kamien, 1.3)).kostka(2.8, 0.75, 2.2, 0.05, 0.35, 0.3, KOL.ciemnyKamien); b.kolo(0.1, 0.5, 2.42, 0.5).skrzynia(2.5, -2.3, 0.62, 0.3).skrzynia(1.9, -2.5, 0.5, 0.9); return b;
}

/** Most nad rzeką: od (0,0,0) wzdłuż +x, na drugim brzegu wyżej o `h`. Pomost jest prosty, bo po takim chodzą ludzie; łukiem idą belki pod spodem i poręcz. */
export function most(L: number, h: number, dno = 2.4): Budowla {
  const b = new Budowla(661), n = Math.round(L / 0.42), W = 2.5, y = (x: number): number => (h * x) / L, luk = (x: number): number => Math.sin((Math.max(0, Math.min(L, x)) / L) * Math.PI);
  for (let i = -2; i < n + 2; i++) { const x = ((i + 0.5) * L) / n; b.blok(x, y(Math.max(0, Math.min(L, x))) - 0.12, 0, (L / n) * 0.93, 0.15, W + hash(i + 3, 1, 661) * 0.2, razy(KOL.jasna, 0.72 + hash(i + 3, 2, 661) * 0.5)); }
  const m = Math.max(4, Math.round(L / 1.5));
  for (const e of [-1, 1]) {
    const z = (e * W) / 2; b.drag([-0.6, y(0) - 0.24, z * 0.8], [L + 0.6, h - 0.24, z * 0.8], 0.16, KOL.belka);
    for (let i = 0; i <= m; i++) {
      const x = (i * L) / m, g = 0.85 + luk(x) * 0.38; b.slup(x, y(x) - 0.25, z, g + 0.3, 0.17, KOL.belka); if (i % 2 === 0) b.kostka(x, y(x) + g, z, 0.26, 0.14, 0.26, KOL.jasna);
      if (i < m) { const x1 = ((i + 1) * L) / m, g1 = 0.85 + luk(x1) * 0.38; b.drag([x, y(x) + g - 0.04, z], [x1, y(x1) + g1 - 0.04, z], 0.09, KOL.deska).drag([x, y(x) + 0.12, z], [x1, y(x1) + g1 * 0.8, z], 0.05, KOL.deska).drag([x, y(x) - 1.35 + luk(x) * 0.95, z * 0.85], [x1, y(x1) - 1.35 + luk(x1) * 0.95, z * 0.85], 0.13, razy(KOL.belka, 1.2)); }
    }
    // Kamienne przyczółki na brzegach i drewniane jarzma w nurcie
    for (const x of [-0.35, L + 0.35]) b.blok(x, y(Math.max(0, Math.min(L, x))) - 1.5, z * 0.9, 0.95, 1.55, 0.7, KOL.kamien, { zwez: 0.92 });
  }
  for (const t of [0.33, 0.67]) { const x = L * t; for (const e of [-1, 1]) b.drag([x, y(x) - 0.2, e * 1], [x, y(x) - dno, e * 1.35], 0.17, KOL.belka); b.drag([x, y(x) - 0.55, -1.15], [x, y(x) - 0.55, 1.15], 0.1, KOL.belka).drag([x, y(x) - 0.5, -1.05], [x, y(x) - dno * 0.75, 1.2], 0.06, KOL.deska); }
  // Chorągwie na obu końcach mówią, czyj to most
  for (const [x, e] of [[-0.2, 1], [L + 0.2, -1]]) { const z = (e * W) / 2, y0 = y(Math.max(0, Math.min(L, x))); b.slup(x, y0 - 0.2, z, 3, 0.13, KOL.belka).czworo([x + 0.08, y0 + 1.35, z], [x + 0.9, y0 + 1.55, z + 0.12], [x + 0.95, y0 + 2.6, z + 0.12], [x + 0.08, y0 + 2.72, z], GRACZ, 1).czworo([x + 0.95, y0 + 2.6, z + 0.12], [x + 0.9, y0 + 1.55, z + 0.12], [x + 0.08, y0 + 1.35, z], [x + 0.08, y0 + 2.72, z], razy(GRACZ, 0.85), 1); }
  return b;
}
/** Kawałek bruku na szlaku: długość 1,5 wzdłuż +x. */
function bruk(nr: number): Budowla {
  const b = new Budowla(670 + nr);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) { const g = hash(i + nr * 3, j, 670), kraj = j === 0 || j === 3; if (kraj && g < 0.18) continue; b.kostka(-0.38 + i * 0.75 + (j % 2) * 0.16 - 0.08, -0.13, -0.96 + j * 0.64 + (g - 0.5) * 0.08, 0.68, 0.19 + g * 0.05, 0.58, razy(B.bruk, 0.72 + hash(i + nr * 3, j, 671) * 0.55), (g - 0.5) * 0.14); }
  return b;
}
/** Ganek za murem: na nim stają łucznicy. `h` to wysokość desek nad ziemią. */
export const GANEK = [0, 1.3, 2.3];
function ganek(p: 1 | 2): Budowla {
  const b = new Budowla(680 + p), h = GANEK[p], x = -1.5;
  for (let i = 0; i < 4; i++) b.blok(x - 0.45 + i * 0.3, h - 0.1, 0, 0.27, 0.11, 1.66, razy(KOL.jasna, 0.75 + hash(i, p, 681) * 0.45));
  for (const z of [-0.55, 0.55]) b.slup(x - 0.42, -1.4, z, h + 1.35, 0.15, KOL.belka).drag([x - 0.42, h * 0.4, z], [x + 0.3, h - 0.12, z], 0.06, KOL.deska);
  return b;
}
/** Drabina na ganek. */
const drabina = (p: 1 | 2): Budowla => { const b = new Budowla(684), h = GANEK[p] + 0.5; for (const z of [-0.26, 0.26]) b.drag([-2.7, -0.2, z], [-1.7, h, z], 0.055, KOL.jasna); for (let i = 1; i < 7; i++) { const t = i / 7; b.drag([-2.7 + t, -0.2 + (h + 0.2) * t, -0.26], [-2.7 + t, -0.2 + (h + 0.2) * t, 0.26], 0.035, KOL.deska); } return b; };

// ───────── Na żołnierzach ─────────
/** Zbroja od płatnerza: kopuła hełmu z grzebieniem, naramienniki i blacha na piersi, w tych samych stawach co ciało. */
function zbroja(): Cialo {
  const b = new Cialo(691), s = razy(K.stal, 0.95);
  b.przekroje('y', [[-0.01, 1.47, 0, 0.215, 0.22], [-0.01, 1.58, 0, 0.2, 0.205], [-0.01, 1.7, 0, 0.12, 0.12], [-0.01, 1.8, 0, 0.03, 0.03]], (t) => razy(s, t < 0.3 ? 0.75 : 1.1), { boki: 9 }).blok(-0.02, 1.68, 0, 0.34, 0.2, 0.05, K.zloto, { zwez: 0.7 });
  for (const e of [-1, 1]) b.kula([0, 1.17, e * 0.31], [0.17, 0.12, 0.15], s, 0, 7).kula([0, 1.08, e * 0.35], [0.15, 0.08, 0.13], razy(s, 0.7), 0, 7);
  return b.przekroje('x', [[0.16, 0.98, 0, 0.2, 0.17], [0.235, 0.98, 0, 0.13, 0.11]], s, { boki: 8 });
}
/** Weteran nosi pióro w barwie gracza i pas ze złotą sprzączką. */
const pioropusz = (): Cialo => { const b = new Cialo(692); b.czlon([[-0.06, 1.66, 0], [-0.16, 2, 0], [-0.36, 2.2, 0], [-0.58, 2.16, 0]], [0.035, 0.085, 0.09, 0.015], GRACZ, 1, 6); return b.kostka(-0.05, 1.62, 0, 0.09, 0.1, 0.09, K.zloto).kostka(0.215, 0.68, 0, 0.05, 0.1, 0.13, K.zloto) as Cialo; };
/** Proporzec osady: wysoki drzewiec ze złotym grotem i długą chorągwią z dwoma językami. */
function sztandar(): Cialo {
  const b = new Cialo(693), [x, , z] = [DLON[0], DLON[1], DLON[2]];
  b.drag([x, 0.1, z], [x, 3.9, z], 0.05, KOL.jasna).daszek(x, 3.85, z, 0.1, 0.42, K.zloto, 5, 0).drag([x, 3.55, z - 0.06], [x, 3.55, z + 1.02], 0.04, K.zloto);
  b.staw({ os: 'pion', x, z, luz: 0.14, chod: 0.18 }, () => {
    for (const s of [0.012, -0.012]) { const q = (a: V, c: V, d: V, e: V, k: V): void => { if (s > 0) b.czworo(a, c, d, e, k, 1); else b.czworo(e, d, c, a, k, 1); }; q([x + s, 2.35, z + 0.05], [x + s, 2.35, z + 0.98], [x + s, 3.52, z + 0.98], [x + s, 3.52, z + 0.05], GRACZ); q([x + s, 1.75, z + 0.05], [x + s, 2.35, z + 0.5], [x + s, 2.35, z + 0.5], [x + s, 2.35, z + 0.05], razy(GRACZ, 0.82)); q([x + s, 2.35, z + 0.5], [x + s, 1.75, z + 0.98], [x + s, 2.35, z + 0.98], [x + s, 2.35, z + 0.5], razy(GRACZ, 0.82)); }
    for (const s of [0.03, -0.03]) for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, d = ((i + 1) / 8) * 6.283, P = (g: number): V => [x + s, 2.95 + Math.cos(g) * 0.27, z + 0.51 + Math.sin(g) * 0.27], c: V = [x + s, 2.95, z + 0.51]; if (s > 0) b.tri(c, P(d), P(a), K.zloto); else b.tri(c, P(a), P(d), K.zloto); }
  });
  return b;
}
/** Snop na polu w czasie dożynek i wieniec na tyczce, wokół którego świętuje osada. */
const snop = (): Budowla => snopek(new Budowla(695), 0, 0, 0, 1.15, 0.34);
function wieniec(): Budowla {
  const b = new Budowla(696), n = 14; b.slup(0, -0.2, 0, 4.4, 0.14, KOL.jasna); snopek(b, 0.7, 0, 0.5, 1.2, 0.36); snopek(b, -0.6, 0, 0.6, 1.1, 0.34); snopek(b, 0.1, 0, -0.8, 1.2, 0.36);
  for (let i = 0; i < n; i++) { const P = (k: number, r: number): V => [Math.cos((k / n) * 6.283) * r, 3.35, Math.sin((k / n) * 6.283) * r]; b.drag(P(i, 0.95), P(i + 1, 0.95), 0.17, razy(i % 3 ? B.klos : B.ziele, 0.85 + (i % 2) * 0.3)); if (i % 3 === 0) { const p = P(i, 1.05); b.kostka(p[0], 3.28, p[2], 0.2, 0.2, 0.2, i % 2 ? B.mak : B.chaber).drag(P(i, 0.95), [0, 4.1, 0], 0.035, B.sznur); } const p = P(i + 0.5, 1); if (i % 2) b.czworo([p[0], 2.2, p[2]], [p[0] * 0.86, 2.2, p[2] * 0.86 + 0.14], [p[0] * 0.95, 3.3, p[2] * 0.95 + 0.1], [p[0], 3.3, p[2]], i % 4 === 1 ? GRACZ : B.mak, i % 4 === 1 ? 1 : 0).czworo([p[0], 3.3, p[2]], [p[0] * 0.95, 3.3, p[2] * 0.95 + 0.1], [p[0] * 0.86, 2.2, p[2] * 0.86 + 0.14], [p[0], 2.2, p[2]], i % 4 === 1 ? GRACZ : B.mak, i % 4 === 1 ? 1 : 0); }
  return b;
}

/** To, co rysuje się co klatkę: w rękach oddziałów, na ziemi i na żołnierzach. */
export const NOSZONE = [...Object.keys(PAMIATKA).map((k) => `pam_${k}`), ...Object.keys(GLOWA).map((k) => `glowa_${k}`), 'zerdz', 'nosze', 'blask', 'zbroja', 'pioropusz', 'sztandar', 'snop', 'wieniec'];
Object.assign(MODELE, {
  ...Object.fromEntries(Object.entries(PAMIATKA).map(([k, f]) => [`pam_${k}`, f])), ...Object.fromEntries(Object.entries(GLOWA).map(([k, f]) => [`glowa_${k}`, f])), ...Object.fromEntries(Object.entries(CZYN).map(([k, f]) => [`czyn_${k}`, f])),
  stojak, zerdz, nosze, blask, browar, psiarnia, cegielnia, platnerz, kuchnia, plac, jarmark, gosciniec, bruk0: () => bruk(0), bruk1: () => bruk(1), bruk2: () => bruk(2),
  ganek1: () => ganek(1), ganek2: () => ganek(2), drabina1: () => drabina(1), drabina2: () => drabina(2), zbroja, pioropusz, sztandar, snop, wieniec,
} satisfies Record<string, () => Bryla>);
Object.assign(DYM, { browar: [[-0.9, 6.1, 1.75]], cegielnia: [[-1, 5.5, -0.6]], platnerz: [[-1.7, 5.3, -1.3]], kuchnia: [[-1.8, 4, -0.9], [1.6, 1.3, -0.9]] } satisfies Record<string, V[]>);
