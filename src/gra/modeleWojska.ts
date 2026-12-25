// Żołnierze, bestie i bossy. Przód każdego modelu to +x.
// Każda sylwetka ma jedną cechę, po której poznaje się ją z daleka: łuk, tarcza, koń, poroże, skrzydła, korona.
import { hex, type V } from '../mapa/bryly';
import { T } from '../mapa/duszki';
import { hash } from '../mapa/szum';
import { Budowla, GRACZ, KOL, ZAR, razy } from './modele';
import { Cialo, DLON, KON, NOGA, biodro, grzywa, konskie, kopytne, ogon, postac, wDloni } from './modeleCialo';
import { machina } from './modeleOdnog';

export const K = {
  stal: hex('#7f868c'), ostrze: hex('#a9afb3'), futro: hex('#4f4238'), wilk: hex('#4b4a4a'), kosc: hex('#b5ab93'), staraKosc: hex('#8b8168'), kora: hex('#40362a'), mech: hex('#4a5530'),
  utopiec: hex('#4c5f55'), ghul: hex('#8a7f73'), krew: hex('#5e2420'), piora: hex('#6b5135'), jasnePiora: hex('#a08a63'), dziob: hex('#a5803a'), luska: hex('#38473d'), brzuch: hex('#8a7a4e'), calun: hex('#1f2226'),
  popiol: hex('#2b2826'), wegiel: hex('#151312'), trawa: hex('#4a5530'), zloto: hex('#a8862f'), skala: hex('#66615a'),
};
/** Oczy świecą też w dzień: po nich widać z daleka, że to nie człowiek. */
export const OKO: V = [1.5, 0.75, 0.12], UPIORNE: V = [0.35, 1.25, 1.1];
export const S = { tryb: 1 }, SWIECI = { tryb: 2 };
export const oczy = (b: Budowla, x: number, y: number, z: number, g: number, kol: V): Budowla => b.blok(x, y, -z, g, g, g, kol, SWIECI).blok(x, y, z, g, g, g, kol, SWIECI);
const [DX, DY, DZ] = DLON;
/** Okrągła, lekko wypukła tarcza zwrócona do przodu. */
const tarcza = (b: Cialo, x: number, y: number, z: number, r: number): Cialo => b.przekroje('x', [[x - 0.03, y, z, r * 1.08, r * 1.08], [x + 0.01, y, z, r * 1.08, r * 1.08]], KOL.deska, { otwarte: true, boki: 10 }).przekroje('x', [[x, y, z, r, r], [x + 0.05, y, z, r * 0.72, r * 0.72], [x + 0.08, y, z, r * 0.28, r * 0.28]], GRACZ, { otwarte: true, boki: 10, tryb: 1 }).kula([x + 0.08, y, z], [0.06, r * 0.3, r * 0.3], K.stal, 0, 7);
/** Klinga z jelcem i głowicą, sztychem w górę. */
const klinga = (b: Cialo, x: number, y: number, z: number, dl: number, kol: V): void => { b.blok(x, y + 0.08, z, 0.115, dl, 0.035, kol, { zwez: 0.45 }).blok(x, y + 0.05, z, 0.32, 0.055, 0.07, K.zloto).kula([x, y - 0.1, z], [0.045, 0.045, 0.045], K.zloto, 0, 5); };

// ───────── Żołnierze ─────────
/** Kolczuga, tunika w barwach, włócznia i okrągła tarcza. W walce włócznia opada przed siebie. */
function wojownik(): Cialo {
  const b = postac(new Cialo(1), { ubior: GRACZ, tryb: 1, rekaw: razy(KOL.zelazo, 1.35), lewa: 'trzyma', prawa: 'trzyma', wlosy: null, dol: 0.42 }), zel = razy(K.stal, 0.72);
  b.przekroje('y', [[-0.01, 1.44, 0, 0.2, 0.205], [-0.01, 1.54, 0, 0.185, 0.19], [-0.01, 1.66, 0, 0.1, 0.1], [-0.01, 1.76, 0, 0.02, 0.02]], (t) => razy(zel, t < 0.3 ? 0.8 : 1.15), { boki: 9 }).blok(0.195, 1.36, 0, 0.03, 0.15, 0.045, zel);
  wDloni(b, { poza: -1.32, cios: -0.12 }, () => { b.drag([DX, 0.06, DZ], [DX, 2.36, DZ], 0.035, KOL.jasna); b.czlon([[DX, 2.32, DZ], [DX, 2.44, DZ], [DX, 2.7, DZ]], [0.03, 0.07, 0.006], K.ostrze, 0, 4); });
  return b.staw({ y: 1.1, chod: 0.1, luz: 0.03, cios: 0.12 }, () => { tarcza(b, 0.38, 0.88, -0.38, 0.36); });
}
/** Kaptur, wielki łuk i kołczan na plecach. W marszu łuk zwisa w ręce, w walce idzie w górę. */
function lucznik(): Cialo {
  const c = hex('#4d4a32'), rekaw = razy(c, 0.85), b = postac(new Cialo(2), { ubior: c, lewa: null, prawa: null, wlosy: null, nogi: hex('#3a3328') });
  b.przekroje('y', [[-0.05, 0.84, 0, 0.36, 0.25], [-0.04, 1.02, 0, 0.34, 0.24], [-0.02, 1.18, 0, 0.23, 0.2], [0, 1.27, 0, 0.17, 0.165]], (t) => razy(GRACZ, t < 0.4 ? 0.85 : 1), { tryb: 1, otwarte: true, boki: 9 });
  b.kula([-0.045, 1.46, 0], [0.205, 0.22, 0.21], GRACZ, 1).czlon([[-0.12, 1.57, 0], [-0.24, 1.55, 0], [-0.36, 1.42, 0]], [0.15, 0.09, 0.02], razy(GRACZ, 0.88), 1);
  b.staw({ y: 1.1, poza: 1.48, chod: 0.3, luz: 0.03 }, () => {
    b.czlon([[0, 1.12, -0.28], [-0.01, 0.9, -0.33], [0.02, 0.66, -0.33]], [0.1, 0.085, 0.065], rekaw).kula([0.03, 0.6, -0.33], [0.07, 0.07, 0.06], KOL.skora, 0, 6);
    const luk: V[] = [[-0.8, 0.9, -0.33], [-0.52, 0.65, -0.33], [0.03, 0.56, -0.33], [0.58, 0.65, -0.33], [0.86, 0.9, -0.33]];
    b.czlon(luk, [0.015, 0.036, 0.046, 0.036, 0.015], KOL.jasna, 0, 5).drag(luk[0], luk[4], 0.012, KOL.plotno);
  });
  b.staw({ y: 1.1, poza: 1.3, cios: -0.45, chod: -0.5, luz: 0.04 }, () => { b.czlon([[0, 1.12, 0.28], [-0.08, 0.9, 0.34], [0.04, 0.68, 0.28]], [0.1, 0.085, 0.065], rekaw).kula([0.07, 0.62, 0.26], [0.07, 0.07, 0.06], KOL.skora, 0, 6); });
  b.czlon([[-0.24, 0.66, 0.18], [-0.32, 1.3, -0.08]], [0.075, 0.09], hex('#5b3d28'));
  for (let i = 0; i < 4; i++) b.drag([-0.32, 1.28, -0.12 + i * 0.04], [-0.35, 1.52, -0.17 + i * 0.05], 0.02, i % 2 ? K.jasnePiora : K.kosc);
  return b;
}
/** Cały w stali: szeroki, z hełmem garnczkowym, wielką tarczą i mieczem. */
function zbrojny(): Cialo {
  const s = K.stal, b = postac(new Cialo(3), { ubior: razy(s, 0.9), szer: 1.14, nogi: razy(s, 0.7), buty: razy(s, 0.6), rekaw: razy(s, 0.8), dlonie: razy(s, 0.75), lewa: 'trzyma', prawa: 'trzyma', wlosy: null, pas: null, dol: 0.5 });
  b.przekroje('y', [[0.015, 0.4, 0, 0.27, 0.235], [0.015, 0.7, 0, 0.24, 0.215], [0.015, 1.02, 0, 0.26, 0.205]], GRACZ, { tryb: 1, otwarte: true, boki: 9 }).przekroje('y', [[0, 0.68, 0, 0.31, 0.235], [0, 0.75, 0, 0.31, 0.235]], KOL.belka, { boki: 9, otwarte: true });
  for (const e of [-1, 1]) b.kula([0, 1.12, e * 0.34], [0.18, 0.13, 0.16], razy(s, 1.15), 0, 7);
  b.przekroje('y', [[0.01, 1.24, 0, 0.19, 0.2], [0.01, 1.42, 0, 0.205, 0.215], [0, 1.6, 0, 0.17, 0.175]], razy(s, 1.1), { boki: 9 }).blok(0.205, 1.42, 0, 0.04, 0.05, 0.28, KOL.dziura).blok(0.215, 1.26, 0, 0.03, 0.34, 0.045, razy(s, 1.3));
  b.czlon([[-0.02, 1.64, 0], [-0.08, 1.86, 0], [-0.26, 1.88, 0], [-0.38, 1.66, 0]], [0.04, 0.075, 0.08, 0.02], GRACZ, 1);
  b.staw({ y: 1.1, chod: 0.08, luz: 0.02, cios: 0.1 }, () => { b.przekroje('y', [[0.42, 0.2, -0.43, 0.05, 0.03], [0.44, 0.5, -0.43, 0.24, 0.055], [0.45, 0.9, -0.43, 0.35, 0.065], [0.44, 1.2, -0.43, 0.34, 0.055]], GRACZ, { tryb: 1 }).blok(0.505, 0.36, -0.43, 0.035, 0.94, 0.075, s).blok(0.505, 0.92, -0.43, 0.035, 0.09, 0.56, s); });
  return wDloni(b, { cios: -1.75, poza: 0.3, z: DZ * 1.14 }, () => klinga(b, DX, DY, DZ * 1.14, 1.12, K.ostrze));
}
/** Koń w kropierzu i jeździec z kopią, którą w walce opuszcza do poziomu. */
function konny(): Cialo {
  const b = new Cialo(4), siersc = hex('#4a3526');
  kopytne(b, { ...KON, kol: siersc }, (x, y) => { grzywa(b, x, y, KOL.belka); b.przekroje('x', [[x + 0.05, y + 0.03, 0, 0.15, 0.17], [x + 0.36, y - 0.07, 0, 0.11, 0.13]], K.stal, { otwarte: true }); });
  konskie(b, -0.74, 1.4, KOL.belka);
  b.przekroje('x', [[-0.74, 1.14, 0, 0.27, 0.42], [-0.45, 1.1, 0, 0.35, 0.5], [0.12, 1.08, 0, 0.36, 0.5], [0.5, 1.16, 0, 0.34, 0.46]], (t) => razy(GRACZ, t < 0.25 || t > 0.75 ? 0.82 : 1), { tryb: 1, otwarte: true }).przekroje('x', [[-0.24, 1.12, 0, 0.375, 0.52], [0.1, 1.1, 0, 0.38, 0.52]], hex('#5b3d28'), { otwarte: true });
  return b.wstaw([-0.04, 0.92, 0], [1, 1, 1], () => {
    postac(b, { ubior: GRACZ, tryb: 1, rekaw: razy(K.stal, 0.8), siedzi: true, nogi: razy(K.stal, 0.65), prawa: 'trzyma', lewa: 'trzyma', wlosy: null, dol: 0.56 });
    b.przekroje('y', [[-0.01, 1.4, 0, 0.2, 0.205], [-0.01, 1.55, 0, 0.185, 0.19], [-0.01, 1.68, 0, 0.1, 0.1], [-0.01, 1.8, 0, 0.02, 0.02]], K.stal, { boki: 9 });
    wDloni(b, { poza: -1.36, cios: -0.1 }, () => { b.drag([DX, 0.35, DZ], [DX, 3.05, DZ], 0.045, KOL.jasna); b.czlon([[DX, 3, DZ], [DX, 3.12, DZ], [DX, 3.36, DZ]], [0.03, 0.07, 0.006], K.ostrze, 0, 4).kula([DX, DY + 0.16, DZ], [0.1, 0.05, 0.1], K.stal, 0, 7); for (const [p, q] of [[2.9, 2.4], [2.4, 2.9]]) b.tri([DX - 0.03, p, DZ], [DX - 0.03, q, DZ], [DX - 0.75, 2.7, DZ + 0.06], GRACZ, 1); });
  });
}
/** Wilcza skóra z łbem na głowie i dwa miecze: stalowy w ręku, srebrny na plecach. */
function lowca(): Cialo {
  const b = postac(new Cialo(5), { ubior: hex('#3d3a38'), rekaw: hex('#2f2c2a'), prawa: 'trzyma', nogi: hex('#2e2620'), wlosy: null, dol: 0.4 }), f = K.futro;
  b.przekroje('y', [[-0.24, 0.26, 0, 0.26, 0.05], [-0.23, 0.8, 0, 0.27, 0.06], [-0.18, 1.12, 0, 0.24, 0.07]], GRACZ, { tryb: 1 }).przekroje('y', [[-0.05, 0.98, 0, 0.37, 0.25], [-0.04, 1.14, 0, 0.32, 0.23], [-0.02, 1.26, 0, 0.18, 0.17]], (t, a) => razy(f, 0.8 + hash(a, Math.floor(t * 5), 5) * 0.5), { boki: 9 });
  b.kula([-0.04, 1.52, 0], [0.22, 0.17, 0.215], f).przekroje('x', [[0.12, 1.58, 0, 0.12, 0.08], [0.3, 1.55, 0, 0.075, 0.055]], razy(f, 1.15)).kula([0.38, 1.56, 0], [0.035, 0.03, 0.035], KOL.dziura, 0, 5);
  for (const z of [-0.13, 0.13]) b.czlon([[-0.06, 1.62, z], [-0.1, 1.83, z * 1.15]], [0.065, 0.01], razy(f, 0.75), 0, 4);
  b.drag([-0.27, 0.5, -0.32], [-0.36, 1.86, 0.32], 0.05, hex('#3a2a20')).drag([-0.36, 1.84, 0.31], [-0.38, 2.08, 0.42], 0.035, hex('#c4cdd2')).drag([-0.37, 1.78, 0.16], [-0.36, 1.9, 0.44], 0.035, K.zloto);
  return wDloni(b, { cios: -1.8, poza: 0.35 }, () => klinga(b, DX, DY, DZ, 1.05, K.ostrze));
}
const kolka = (b: Cialo, xs: number[], z: number, r: number): void => { for (const x of xs) for (const e of [-1, 1]) b.staw({ x, y: r, poza: -1 / r }, () => b.kolo(x, r, e * z, r)); };
/** Kłoda z żelaznym łbem barana pod daszkiem na kołach. */
function taran(): Cialo {
  const b = new Cialo(6);
  b.cienPod(-0.8, 0, 1.2).cienPod(0.8, 0, 1.2); kolka(b, [-1.1, 1.1], 0.85, 0.46);
  for (const x of [-1.1, 1.1]) for (const z of [-0.72, 0.72]) b.drag([x, 0.3, z], [x * 0.92, 2.1, z * 0.3], 0.12, KOL.belka);
  for (const z of [-0.72, 0.72]) b.drag([-1.5, 0.62, z], [1.5, 0.62, z], 0.12, KOL.deska);
  b.dach(0, 1.5, 0, 2.9, 0.95, 1.7, hex('#5b4632'), { okap: 0.12, rzedy: 3, szczyt: KOL.belka });
  // Kłoda wisi na linach, więc przy uderzeniu przesuwa się prawie poziomo
  b.staw({ y: 9, cios: 0.075 }, () => {
    b.czlon([[-1.7, 1.02, 0], [2.1, 1.02, 0]], [0.24, 0.26], KOL.deska, 0, 8).przekroje('x', [[2, 1.02, 0, 0.29, 0.31], [2.35, 1, 0, 0.24, 0.26], [2.55, 0.95, 0, 0.16, 0.17]], KOL.zelazo);
    for (const z of [-1, 1]) b.czlon([[2.1, 1.2, z * 0.24], [2, 1.32, z * 0.5], [2.35, 1.05, z * 0.56]], [0.1, 0.09, 0.03], K.staraKosc, 0, 5);
    for (const x of [-0.8, 0.8]) b.drag([x, 2.1, 0], [x, 1.1, 0], 0.03, KOL.jasna);
  });
  return b.czworo([-0.5, 1.68, 0.82], [0.5, 1.68, 0.82], [0.5, 2.3, 0.2], [-0.5, 2.3, 0.2], GRACZ, 1).czworo([0.5, 1.68, -0.82], [-0.5, 1.68, -0.82], [-0.5, 2.3, -0.2], [0.5, 2.3, -0.2], GRACZ, 1);
}
/** Tur w kropierzu i z okutym czołem: niski, szeroki, rogi wystają daleko przed niego. */
function turBojowy(): Cialo {
  const s = hex('#3a2b1f'), b = new Cialo(7);
  kopytne(b, { dl: 2, gr: 0.94, wys: 0.9, noga: 0.6, szyja: 0.34, glowa: 0.66, grzbiet: 0.3, kat: 0.2, schyla: -0.42, kol: s }, (x, y) => {
    b.kula([x + 0.22, y + 0.06, 0], [0.24, 0.19, 0.2], K.stal);
    for (const e of [-1, 1]) b.czlon([[x + 0.06, y + 0.12, e * 0.14], [x + 0.14, y + 0.16, e * 0.6], [x + 0.62, y + 0.42, e * 0.66]], [0.1, 0.09, 0.02], K.kosc, 0, 6);
  });
  b.przekroje('x', [[-0.92, 1.06, 0, 0.42, 0.5], [-0.5, 1.03, 0, 0.54, 0.6], [0.08, 1, 0, 0.55, 0.6]], GRACZ, { tryb: 1, otwarte: true }).przekroje('x', [[0.02, 1, 0, 0.56, 0.61], [0.14, 1, 0, 0.56, 0.61]], KOL.belka, { otwarte: true });
  return ogon(b, [[-0.94, 1.32, 0], [-1.1, 1, 0], [-1.12, 0.5, 0]], [0.05, 0.035, 0.07], KOL.belka);
}
const katapulta = (): Cialo => { const b = new Cialo(8); machina(b.cienPod(-0.9, 0, 1.2).cienPod(0.9, 0, 1.2), 0, 0, 1, true); return b.czworo([-0.6, 0.35, 0.92], [0.9, 0.35, 0.92], [0.9, 1.05, 0.84], [-0.6, 1.05, 0.84], GRACZ, 1).czworo([0.9, 0.35, -0.92], [-0.6, 0.35, -0.92], [-0.6, 1.05, -0.84], [0.9, 1.05, -0.84], GRACZ, 1); };

// ───────── Bestie ─────────
/** Niski, z opuszczonym łbem i uniesionym karkiem. */
function wilk(s: V = K.wilk, dziki = true): Cialo {
  const b = new Cialo(11), futro = (t: number, a: number): V => razy(s, (a > 3 && a < 7 ? 1.25 : 0.95) + (hash(a, Math.floor(t * 9), 11) - 0.5) * 0.25);
  b.cienPod(0, 0, 0.7);
  for (const przod of [false, true]) for (const e of [-1, 1]) {
    const x = przod ? 0.4 : -0.46, z = e * 0.13;
    b.staw({ x, y: 0.66, kolano: 0.3, chod: (przod ? 1 : -1) * e }, () => { b.czlon([[x, 0.76, z], [x + (przod ? 0 : 0.05), 0.5, z], [x - (przod ? 0 : 0.08), 0.3, z], [x, 0.06, z]], [przod ? 0.11 : 0.15, 0.09, 0.055, 0.045], razy(s, 0.75)); b.kula([x + 0.05, 0.045, z], [0.1, 0.05, 0.06], razy(s, 0.6), 0, 6); });
  }
  b.przekroje('x', [[-0.6, 0.79, 0, 0.12, 0.14], [-0.4, 0.78, 0, 0.17, 0.18], [0, 0.75, 0, 0.165, 0.18], [0.3, 0.79, 0, 0.21, 0.25], [0.55, 0.87, 0, 0.17, 0.19]], futro);
  b.przekroje('x', [[0, 0.93, 0, 0.08, 0.06], [0.34, 1.02, 0, 0.17, 0.14], [0.6, 1.0, 0, 0.13, 0.12]], razy(s, 0.72));
  b.staw({ x: 0.5, y: 0.9, cios: -0.4, luz: 0.05 }, () => {
    b.przekroje('x', [[0.62, 0.9, 0, 0.14, 0.14], [0.8, 0.92, 0, 0.165, 0.16], [0.95, 0.87, 0, 0.105, 0.105], [1.2, 0.84, 0, 0.065, 0.055]], (t) => razy(s, t > 0.55 ? 0.8 : 1.1)).kula([1.28, 0.86, 0], [0.04, 0.035, 0.04], KOL.dziura, 0, 5).czlon([[0.92, 0.77, 0], [1.16, 0.74, 0]], [0.055, 0.03], razy(s, 1.4), 0, 5);
    for (const z of [-0.1, 0.1]) b.czlon([[0.74, 1.02, z], [0.69, 1.26, z * 1.3]], [0.065, 0.01], razy(s, 0.65), 0, 4);
    oczy(b, 0.96, 0.92, 0.095, 0.06, dziki ? OKO : KOL.dziura);
  });
  if (!dziki) b.przekroje('x', [[0.6, 0.93, 0, 0.165, 0.165], [0.69, 0.94, 0, 0.165, 0.165]], GRACZ, { tryb: 1, otwarte: true }).kula([0.72, 0.78, 0], [0.04, 0.05, 0.04], K.zloto, 0, 6);
  return ogon(b, !dziki ? [[-0.6, 0.86, 0], [-0.8, 1.05, 0], [-0.84, 1.28, 0], [-0.72, 1.4, 0]] : [[-0.6, 0.84, 0], [-0.88, 0.74, 0], [-1.08, 0.58, 0], [-1.26, 0.44, 0]], [0.07, 0.115, 0.1, 0.02], razy(s, 0.85));
}
/** Zgarbiony topielec: błoniaste łapy do ziemi i grzebień na grzbiecie. */
function utopiec(): Cialo {
  const b = new Cialo(12), c = K.utopiec;
  b.cienPod(0, 0, 0.6);
  for (const z of [-0.2, 0.2]) b.staw({ x: -0.1, y: 0.66, kolano: 0.34, chod: Math.sign(z) }, () => { b.czlon([[-0.14, 0.72, z], [0.04, 0.38, z * 1.35], [0.02, 0.05, z * 1.4]], [0.16, 0.11, 0.07], razy(c, 0.7)); b.kula([0.18, 0.035, z * 1.4], [0.24, 0.04, 0.15], razy(c, 0.85), 0, 6); });
  b.czlon([[-0.24, 0.5, 0], [-0.24, 0.8, 0], [-0.1, 1.1, 0], [0.18, 1.34, 0], [0.32, 1.4, 0]], [0.18, 0.3, 0.35, 0.29, 0.17], (t, a) => razy(c, 0.8 + t * 0.4 + (hash(a, Math.floor(t * 5), 12) - 0.5) * 0.2), 0, 8);
  b.staw({ x: 0.26, y: 1.36, cios: -0.3, luz: 0.07 }, () => { b.kula([0.44, 1.46, 0], [0.25, 0.2, 0.22], razy(c, 1.2)).kula([0.6, 1.35, 0], [0.16, 0.07, 0.17], KOL.dziura, 0, 7).kula([0.54, 1.27, 0], [0.18, 0.07, 0.17], razy(c, 1.05), 0, 7); oczy(b, 0.64, 1.47, 0.12, 0.08, UPIORNE); });
  for (const e of [-1, 1]) b.staw({ x: 0.14, y: 1.26, chod: -e * 0.45, cios: 0.75, luz: 0.05 }, () => { b.czlon([[0.12, 1.28, e * 0.28], [0.36, 0.88, e * 0.5], [0.5, 0.7, e * 0.56], [0.8, 0.28, e * 0.5]], [0.13, 0.1, 0.085, 0.07], c); b.kula([0.88, 0.2, e * 0.5], [0.14, 0.05, 0.16], razy(c, 0.75), 0, 6); for (let i = -1; i < 2; i++) b.drag([0.92, 0.2, e * 0.5 + i * 0.08], [1.12, 0.1, e * 0.5 + i * 0.13], 0.022, K.kosc); });
  for (let i = 0; i < 5; i++) b.blok(-0.52 + i * 0.13, 0.66 + i * 0.19, 0, 0.12, 0.34, 0.04, hex('#6d4b3a'), { zwez: 0.3 });
  return b;
}
/** Blady, łysy, z kręgosłupem na wierzchu i szponami. */
function ghul(): Cialo {
  const b = new Cialo(13), c = K.ghul;
  b.cienPod(0.1, 0, 0.7);
  for (const e of [-1, 1]) {
    b.staw({ x: -0.45, y: 0.7, chod: -e * 0.9 }, () => b.czlon([[-0.42, 0.74, e * 0.2], [-0.62, 0.36, e * 0.33], [-0.6, 0.28, e * 0.33], [-0.4, 0.04, e * 0.33]], [0.16, 0.1, 0.085, 0.06], razy(c, 0.85)).kula([-0.32, 0.04, e * 0.33], [0.16, 0.045, 0.08], razy(c, 0.75), 0, 6));
    b.staw({ x: 0.35, y: 0.86, chod: e * 0.9, cios: 0.7 }, () => { b.czlon([[0.32, 0.88, e * 0.24], [0.56, 0.5, e * 0.45], [0.62, 0.42, e * 0.46], [0.84, 0.07, e * 0.4]], [0.13, 0.085, 0.08, 0.055], c); for (let i = -1; i < 2; i++) b.drag([0.86, 0.07, e * 0.4 + i * 0.07], [1.1, 0.02, e * 0.4 + i * 0.1], 0.025, K.kosc); });
  }
  b.przekroje('x', [[-0.58, 0.7, 0, 0.19, 0.2], [-0.25, 0.86, 0, 0.2, 0.18], [0.1, 0.95, 0, 0.27, 0.27], [0.42, 0.9, 0, 0.23, 0.22]], (t, a) => razy(c, 0.92 + (hash(a, Math.floor(t * 7), 13) - 0.5) * 0.2));
  for (let i = 0; i < 6; i++) b.kula([-0.5 + i * 0.18, 0.95 + Math.sin(i * 0.75) * 0.24, 0], [0.05, 0.08, 0.05], K.kosc, 0, 5);
  return b.staw({ x: 0.45, y: 0.92, cios: -0.45, luz: 0.07 }, () => { b.czlon([[0.4, 0.92, 0], [0.66, 0.98, 0]], [0.15, 0.13], c).kula([0.76, 1, 0], [0.21, 0.18, 0.175], razy(c, 1.15)).kula([0.9, 0.9, 0], [0.13, 0.065, 0.13], K.krew, 0, 7).kula([0.84, 0.83, 0], [0.13, 0.05, 0.11], c, 0, 7); oczy(b, 0.93, 1.01, 0.09, 0.065, OKO); });
}
/** Oswojona bestia nosi obrożę i derkę w barwach właściciela. */
const oswojona = (b: Cialo, szyja: V, g: number, grzbiet: V, dl: number, szer: number, wys: number): Cialo => {
  b.przekroje('x', [[szyja[0] - 0.07, szyja[1], 0, g * 0.5, g * 0.54], [szyja[0] + 0.07, szyja[1] + 0.02, 0, g * 0.5, g * 0.54]], GRACZ, { tryb: 1, otwarte: true }).kula([szyja[0] + 0.12, szyja[1] - g * 0.5, 0], [0.06, 0.07, 0.06], K.zloto, 0, 6);
  return b.przekroje('x', [[grzbiet[0] - dl / 2, grzbiet[1], 0, szer * 0.5, wys], [grzbiet[0] + dl / 2, grzbiet[1], 0, szer * 0.52, wys]], GRACZ, { tryb: 1, otwarte: true });
};
/** Pan lasu: pień z korzeni, czaszka jelenia i poroże szersze niż barki. */
function leszy(): Cialo {
  const b = new Cialo(14), c = K.kora;
  b.cienPod(0, 0, 1.3);
  for (const [x, z, g, k] of [[0.5, 0.62, 0.26, 1], [0.35, -0.68, 0.24, -1], [-0.6, 0.45, 0.2, -1], [-0.62, -0.4, 0.2, 1]]) b.staw({ x: x * 0.4, y: 1.8, chod: k * 0.5 }, () => b.czlon([[x * 1.7, 0, z * 1.6], [x * 1.35, 0.28, z * 1.3], [x, 0.7, z], [x * 0.4, 1.8, z * 0.5]], [g * 0.35, g * 0.7, g, g * 1.1], (t) => razy(c, 0.8 + t * 0.5)));
  b.rura([[0, 1.5, 0], [-0.08, 2.4, 0], [0.1, 3.4, 0]], [0.52, 0.72, 0.5], 9, (t, a) => (hash(Math.floor(t * 5), a, 14) < 0.3 ? K.mech : razy(c, 0.8 + hash(a, 3, 14) * 0.6)));
  for (const z of [-1, 1]) {
    b.staw({ x: 0.05, y: 3.1, chod: -z * 0.4, cios: 0.85, luz: 0.05 }, () => { b.czlon([[0.05, 3.1, z * 0.6], [0.5, 2.3, z * 1.15], [0.66, 2.05, z * 1.12], [1.05, 1.2, z * 0.95]], [0.24, 0.18, 0.16, 0.13], razy(c, 1.15)); for (let i = -1; i < 2; i++) b.drag([1.05, 1.22, z * 0.95], [1.5, 0.66 + i * 0.1, z * 0.95 + i * 0.22], 0.05, razy(c, 1.3)); });
    b.karta([-0.2, 3, z * 0.75], 1.1, 0.9, T.mech, [0, 1, 0], K.mech, 3);
  }
  // czaszka i poroże
  return b.staw({ x: 0.1, y: 3.4, luz: 0.06, cios: -0.3 }, () => {
    b.przekroje('x', [[0.25, 3.62, 0, 0.25, 0.26], [0.5, 3.6, 0, 0.27, 0.27], [0.8, 3.5, 0, 0.16, 0.17], [1.1, 3.42, 0, 0.12, 0.11]], (t) => razy(K.kosc, 1.05 - t * 0.2)).kula([1.16, 3.42, 0], [0.05, 0.06, 0.09], KOL.dziura, 0, 6);
    oczy(b, 0.7, 3.62, 0.18, 0.12, UPIORNE);
    for (const z of [-1, 1]) {
      const r: V[] = [[0.3, 3.8, z * 0.18], [0.1, 4.35, z * 0.75], [0.3, 4.95, z * 1.15], [0.65, 5.45, z * 1.2]];
      b.czlon(r, [0.1, 0.09, 0.07, 0.03], K.staraKosc, 0, 5).drag(r[1], [0.75, 4.75, z * 0.8], 0.06, K.staraKosc).drag(r[2], [-0.15, 5.4, z * 1.5], 0.05, K.staraKosc).drag(r[1], [-0.35, 4.75, z * 1.05], 0.05, K.staraKosc);
    }
  });
}
/** Trójkąt widoczny z obu stron. */
const plat = (b: Budowla, p: V, q: V, r: V, kol: V): void => { b.czworo(p, q, r, r, kol).czworo(r, r, q, p, razy(kol, 0.8)); };
const miedzy = (p: V, q: V, t: number): V => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
/** Skrzydło z piór: ramię, a z niego coraz bardziej odchylone lotki. */
function pierzaste(b: Cialo, z: number, bark: V, lokiec: V, koniec: V, dl: number, kol: V): void {
  const s = (p: V): V => [p[0], p[1], p[2] * z], n = 9;
  b.czlon([s(bark), s(lokiec), s(koniec)], [0.18, 0.15, 0.09], razy(kol, 0.8));
  const reka = (t: number): V => (t < 0.45 ? miedzy(bark, lokiec, t / 0.45) : miedzy(lokiec, koniec, (t - 0.45) / 0.55));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), p = reka(Math.max(0, t - 0.07)), q = reka(Math.min(1, t + 0.07)), a = 0.1 + t * 1.05, L = dl * (0.75 + t * 0.4), c: V = [(p[0] + q[0]) / 2 - Math.cos(a) * L, (p[1] + q[1]) / 2 - 0.35 - t * 0.2, (p[2] + q[2]) / 2 + Math.sin(a) * L], k = razy(kol, i % 2 ? 1.25 : 0.85);
    plat(b, s(p), s(q), s(c), k); plat(b, s(miedzy(p, q, 0.5)), s(miedzy(q, c, 0.55)), s(miedzy(p, c, 0.55)), razy(k, 1.2));
  }
}
/** Skrzydło z błony rozpiętej na palcach; brzeg między palcami jest wcięty. */
function blona(b: Cialo, z: number, bark: V, nadgarstek: V, palce: V[], kol: V, kosc: V): void {
  const s = (p: V): V => [p[0], p[1], p[2] * z];
  b.czlon([s(bark), s(nadgarstek)], [0.2, 0.13], kosc);
  const brzeg = [...palce, [bark[0] - 2, bark[1] - 0.5, bark[2]] as V];
  palce.forEach((p, i) => {
    const q = brzeg[i + 1], w = miedzy(miedzy(p, q, 0.5), nadgarstek, 0.24), k = razy(kol, 0.8 + (i % 2) * 0.35);
    b.drag(s(nadgarstek), s(p), 0.07, kosc); plat(b, s(nadgarstek), s(p), s(w), k); plat(b, s(nadgarstek), s(w), s(q), razy(k, 1.12));
  });
  plat(b, s(nadgarstek), s(brzeg[brzeg.length - 1]), s(bark), razy(kol, 0.7));
}
/** Tułów lwa, głowa i skrzydła orła. */
function gryf(): Cialo {
  const b = new Cialo(15), l = hex('#7d6139');
  b.cienPod(-0.4, 0, 1.2).cienPod(0.7, 0, 1);
  for (const e of [-1, 1]) {
    b.staw({ x: -0.95, y: 1.25, kolano: 0.5, chod: -e }, () => b.czlon([[-0.95, 1.35, e * 0.32], [-0.9, 0.85, e * 0.4], [-1.12, 0.48, e * 0.43], [-0.95, 0.08, e * 0.43]], [0.34, 0.24, 0.14, 0.12], l).kula([-0.82, 0.08, e * 0.43], [0.24, 0.09, 0.16], l, 0, 6));
    b.staw({ x: 0.75, y: 1.3, kolano: 0.6, chod: e, cios: 0.5 }, () => { b.czlon([[0.72, 1.4, e * 0.34], [0.84, 0.62, e * 0.4], [0.86, 0.12, e * 0.4]], [0.26, 0.15, 0.11], (t) => (t < 0.5 ? K.piora : K.dziob)); for (let i = -1; i < 2; i++) b.drag([0.88, 0.1, e * 0.4 + i * 0.07], [1.24, 0.03, e * 0.4 + i * 0.16], 0.055, K.dziob); });
  }
  b.przekroje('x', [[-1.3, 1.28, 0, 0.32, 0.36], [-0.9, 1.3, 0, 0.45, 0.46], [-0.2, 1.36, 0, 0.44, 0.46], [0.4, 1.5, 0, 0.55, 0.58], [0.85, 1.65, 0, 0.45, 0.5]], (t) => razy(t > 0.62 ? K.piora : l, 0.9 + t * 0.2), { boki: 9 });
  b.staw({ x: 0.75, y: 1.7, cios: -0.35, luz: 0.05 }, () => {
    b.czlon([[0.75, 1.65, 0], [1.15, 2.3, 0], [1.4, 2.62, 0]], [0.5, 0.37, 0.28], (t, a) => razy(K.jasnePiora, 0.75 + hash(a, Math.floor(t * 4), 15) * 0.5), 0, 9);
    b.kula([1.5, 2.7, 0], [0.32, 0.27, 0.26], razy(K.jasnePiora, 1.2)).czlon([[1.68, 2.68, 0], [1.95, 2.66, 0], [2.12, 2.5, 0], [2.14, 2.32, 0]], [0.17, 0.13, 0.08, 0.015], K.dziob).czlon([[1.7, 2.56, 0], [1.94, 2.5, 0]], [0.1, 0.03], razy(K.dziob, 0.8), 0, 5);
    oczy(b, 1.7, 2.72, 0.19, 0.09, OKO);
    for (const z of [-0.18, 0.18]) b.czlon([[1.36, 2.88, z], [1.2, 3.2, z * 1.3]], [0.08, 0.01], K.piora, 0, 4);
  });
  for (const z of [-1, 1]) b.staw({ os: 'wzdluz', y: 1.95, z: z * 0.42, luz: 0.13, chod: 0.12, cios: 0.45 }, () => pierzaste(b, z, [0.6, 1.95, 0.42], [0.95, 3.2, 1.5], [0.35, 3.75, 3], 1.9, K.piora));
  return b.staw({ os: 'pion', x: -1.5, luz: 0.3 }, () => b.czlon([[-1.35, 1.3, 0], [-2.2, 1.0, 0], [-2.7, 1.5, 0]], [0.12, 0.07, 0.06], l, 0, 5).kula([-2.78, 1.58, 0], [0.16, 0.2, 0.14], K.piora, 0, 6));
}

// ───────── Bossy ─────────
/** Zmora: postrzępiony całun bez nóg, włosy jak smoła i ręce dłuższe niż ona sama. */
function zmora(): Cialo {
  const b = new Cialo(16), c = K.calun;
  b.cienPod(0, 0, 1.5);
  for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283, r = 0.85 + hash(i, 1, 16) * 0.5, y = 0.15 + hash(i, 2, 16) * 0.7; b.staw({ y: 2.3, luz: i % 2 ? 0.09 : -0.07, chod: 0.12 }, () => b.czlon([[Math.cos(a) * 0.45, 2.4, Math.sin(a) * 0.45], [Math.cos(a) * r * 0.8 - 0.1, 1.2, Math.sin(a) * r * 0.8], [Math.cos(a) * r - 0.35, y, Math.sin(a) * r]], [0.26, 0.2, 0.03], razy(c, 0.7 + hash(i, 3, 16) * 0.9), 0, 5)); }
  b.rura([[-0.2, 1.1, 0], [-0.05, 2.5, 0], [0.12, 3.6, 0]], [0.78, 0.6, 0.42], 10, (t, a) => razy(c, 0.7 + hash(a, Math.floor(t * 4), 17) * 1.1));
  b.staw({ x: 0.1, y: 3.6, luz: 0.09, cios: -0.2 }, () => {
    b.kula([0.33, 3.96, 0], [0.27, 0.36, 0.25], hex('#9b9d95')).kula([0.55, 3.8, 0], [0.09, 0.16, 0.1], KOL.dziura, 0, 7).kula([0.08, 4.08, 0], [0.38, 0.36, 0.38], K.wegiel);
    oczy(b, 0.58, 4.03, 0.12, 0.11, UPIORNE);
    for (let i = 0; i < 9; i++) { const z = -0.4 + i * 0.1; b.czlon([[-0.1, 4.25, z * 0.8], [-0.35, 3.4, z * 1.4], [-0.55 - hash(i, 5, 16) * 0.5, 2.2 + hash(i, 6, 16) * 0.6, z * 2]], [0.1, 0.09, 0.015], K.wegiel, 0, 5); }
  });
  for (const z of [-1, 1]) b.staw({ x: 0.05, y: 3.3, cios: z > 0 ? -0.7 : -0.45, luz: 0.1, chod: z * 0.2 }, () => {
    b.czlon([[0.05, 3.3, z * 0.42], [0.65, 2.8, z * 1.15], [1.45, 2.5, z * 0.95]], [0.17, 0.11, 0.09], hex('#7f8179'));
    for (let i = -1; i < 2; i++) b.drag([1.45, 2.5, z * 0.95], [2.05, 2.15 + Math.abs(i) * 0.1, z * 0.95 + i * 0.24], 0.045, hex('#9b9d95'));
  });
  return b;
}
/** Kościej: olbrzymi szkielet w koronie i podartym płaszczu, z mieczem wyższym od człowieka. */
function kosciej(): Cialo {
  const b = new Cialo(17), c = K.kosc;
  b.cienPod(0, 0, 1.4);
  for (const e of [-1, 1]) b.staw({ y: 1.75, kolano: 0.95, chod: e }, () => { b.czlon([[0, 1.8, e * 0.29], [0.1, 1.05, e * 0.36], [0.14, 0.9, e * 0.36], [0, 0.12, e * 0.36]], [0.12, 0.09, 0.12, 0.09], c); b.kula([0.15, 0.1, e * 0.36], [0.32, 0.12, 0.17], KOL.zelazo, 0, 6).kula([0.16, 0.92, e * 0.36], [0.18, 0.2, 0.18], KOL.zelazo, 0, 7); });
  b.przekroje('y', [[0, 1.62, 0, 0.42, 0.26], [0, 1.86, 0, 0.38, 0.22]], KOL.zelazo).czlon([[-0.05, 1.8, 0], [-0.1, 2.5, 0], [-0.02, 3.3, 0]], [0.1, 0.11, 0.1], c);
  for (let i = 0; i < 5; i++) b.przekroje('y', [[0.04, 2.14 + i * 0.2, 0, 0.52 - Math.abs(i - 2.6) * 0.07, 0.3 - Math.abs(i - 2.6) * 0.03], [0.02, 2.24 + i * 0.2, 0, 0.52 - Math.abs(i - 2.6) * 0.07, 0.3 - Math.abs(i - 2.6) * 0.03]], razy(c, 0.85 + i * 0.06), { otwarte: true, boki: 10 });
  for (const z of [-1, 1]) b.kula([0, 3.12, z * 0.66], [0.32, 0.24, 0.3], KOL.zelazo).czlon([[0, 3.28, z * 0.76], [0, 3.72, z * 0.86]], [0.1, 0.01], KOL.zelazo, 0, 4);
  b.staw({ x: 0.1, y: 3, chod: 0.25, cios: 0.4, luz: 0.05 }, () => b.czlon([[0.1, 3, -0.7], [0.38, 2.25, -1.03], [0.42, 2.18, -1.04], [0.95, 1.9, -0.8]], [0.11, 0.08, 0.1, 0.08], c));
  b.staw({ x: 0.1, y: 3, chod: -0.12, cios: -1.05, luz: 0.03 }, () => {
    b.czlon([[0.1, 3, 0.7], [0.53, 2.15, 0.98], [0.57, 2.05, 0.98], [0.95, 1.5, 0.75]], [0.11, 0.08, 0.1, 0.08], c);
    b.drag([0.8, 1.35, 0.75], [1.15, 1.75, 0.75], 0.08, KOL.belka).drag([0.9, 1.62, 0.4], [0.9, 1.62, 1.1], 0.08, K.zloto);
    b.czworo([1.0, 1.62, 0.62], [1.0, 1.62, 0.88], [3.1, 3.5, 0.82], [3.1, 3.5, 0.68], K.ostrze).czworo([3.1, 3.5, 0.68], [3.1, 3.5, 0.82], [1.0, 1.62, 0.88], [1.0, 1.62, 0.62], K.ostrze).drag([1, 1.6, 0.75], [3.2, 3.6, 0.75], 0.09, razy(K.ostrze, 0.8));
  });
  b.staw({ y: 3.3, luz: 0.05, cios: -0.2 }, () => {
    b.kula([0.12, 3.6, 0], [0.34, 0.33, 0.3], c).kula([0.32, 3.36, 0], [0.2, 0.13, 0.19], razy(c, 0.9), 0, 7).blok(0.44, 3.5, 0, 0.05, 0.16, 0.42, KOL.dziura);
    oczy(b, 0.45, 3.52, 0.13, 0.12, OKO);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; b.blok(0.1 + Math.cos(a) * 0.29, 3.8, Math.sin(a) * 0.29, 0.12, i % 2 ? 0.28 : 0.5, 0.12, K.zloto, { zwez: 0.4 }); }
  });
  for (let i = 0; i < 6; i++) { const z = -0.62 + i * 0.25; b.staw({ x: -0.28, y: 3.1, luz: i % 2 ? 0.05 : 0.08, chod: 0.12 }, () => b.czworo([-0.28, 3.1, z], [-0.28, 3.1, z + 0.26], [-0.95 - hash(i, 1, 18) * 0.3, 0.3 + hash(i, 2, 18) * 0.9, z * 1.5 + 0.3], [-0.95 - hash(i, 3, 18) * 0.3, 0.3 + hash(i, 4, 18) * 0.9, z * 1.5], razy(K.krew, 0.6 + (i % 2) * 0.35)).czworo([-0.95, 0.5, z * 1.5], [-0.95, 0.5, z * 1.5 + 0.3], [-0.28, 3.1, z + 0.26], [-0.28, 3.1, z], razy(K.krew, 0.5))); }
  return b;
}
/** Żmij: gad ze skrzydłami, długą szyją i ogonem przez pół polany. */
function zmij(): Cialo {
  const b = new Cialo(18), c = K.luska, l = (t: number, a: number) => (a === 0 || a === 5 ? K.brzuch : razy(c, 0.75 + hash(a, Math.floor(t * 9), 19) * 0.7));
  b.cienPod(-0.8, 0, 1.5).cienPod(0.9, 0, 1.4);
  for (const przod of [false, true]) for (const z of [-1, 1]) { const x = przod ? 0.85 : -0.95; b.staw({ x, y: 1.35, kolano: 0.66, chod: (przod ? 1 : -1) * z }, () => { b.czlon([[x, 1.45, z * 0.55], [x + 0.25, 0.8, z * 1.02], [x + 0.27, 0.62, z * 1.05], [x + 0.1, 0.1, z * 1.05]], [0.36, 0.24, 0.2, 0.15], c).kula([x + 0.3, 0.09, z * 1.05], [0.34, 0.1, 0.22], razy(c, 0.7), 0, 6); for (let i = -1; i < 2; i++) b.drag([x + 0.55, 0.08, z * 1.05 + i * 0.13], [x + 0.8, 0.02, z * 1.05 + i * 0.17], 0.045, K.staraKosc); }); }
  b.staw({ os: 'pion', x: -1.4, luz: 0.12, chod: 0.1 }, () => b.czlon([[-4.6, 0.25, 1.4], [-3.6, 0.35, 0.8], [-2.5, 0.75, 0.1], [-1.2, 1.4, 0]], [0.06, 0.2, 0.42, 0.8], l, 0, 8));
  b.czlon([[-1.4, 1.35, 0], [-0.6, 1.55, 0], [0.3, 1.7, 0], [1.2, 1.8, 0]], [0.76, 0.9, 0.95, 0.7], l, 0, 8);
  for (let i = 0; i < 7; i++) { const t = i / 10, x = -3.3 + t * 7; b.blok(x, 0.75 + t * 3.1, t < 0.15 ? 0.6 : 0, 0.32, 0.55, 0.09, razy(K.brzuch, 0.7), { zwez: 0.2 }); }
  b.staw({ x: 1.1, y: 1.9, luz: 0.05, cios: -0.42 }, () => {
    b.czlon([[1.1, 1.9, 0], [1.9, 2.8, 0], [2.0, 3.8, 0], [2.6, 4.5, 0]], [0.62, 0.44, 0.36, 0.34], l, 0, 8);
    for (let i = 7; i < 11; i++) { const t = i / 10; b.blok(0.7 + (t - 0.6) * 3.2, 2.6 + (t - 0.6) * 5, 0, 0.32, 0.55, 0.09, razy(K.brzuch, 0.7), { zwez: 0.2 }); }
    b.przekroje('x', [[2.55, 4.58, 0, 0.3, 0.27], [2.95, 4.62, 0, 0.36, 0.3], [3.35, 4.5, 0, 0.25, 0.19], [3.85, 4.44, 0, 0.18, 0.13]], (t) => razy(c, 1.3 - t * 0.3)).przekroje('x', [[2.95, 4.26, 0, 0.24, 0.1], [3.7, 4.18, 0, 0.16, 0.07]], K.brzuch).blok(3.4, 4.28, 0, 0.8, 0.08, 0.36, ZAR, SWIECI);
    oczy(b, 3.12, 4.66, 0.28, 0.13, OKO);
    for (const z of [-1, 1]) b.czlon([[2.65, 4.75, z * 0.24], [2.15, 5.15, z * 0.42], [1.65, 5.2, z * 0.4]], [0.12, 0.09, 0.02], K.staraKosc, 0, 5);
  });
  for (const z of [-1, 1]) b.staw({ os: 'wzdluz', y: 2.4, z: z * 0.6, luz: 0.1, chod: 0.1, cios: 0.35 }, () => blona(b, z, [0.7, 2.4, 0.6], [1.2, 4.7, 2.3], [[0.6, 4.6, 5.6], [-1.1, 3.6, 5.2], [-2.4, 2.8, 3.9], [-2.7, 2.2, 2.2]], hex('#5a3a2e'), c));
  return b;
}
export const FIGURKI_WOJSKA = {
  wojownik, lucznik, zbrojny, konny, lowca, taran, turBojowy, katapulta,
  wilkOswojony: () => oswojona(wilk(), [0.6, 0.9, 0], 0.4, [-0.12, 0.75, 0], 0.55, 0.38, 0.21), utopiecOswojony: () => { const b = utopiec(); return b.przekroje('y', [[-0.26, 0.6, 0, 0.32, 0.31], [-0.22, 0.95, 0, 0.36, 0.37]], GRACZ, { tryb: 1, otwarte: true }); }, ghulOswojony: () => oswojona(ghul(), [0.5, 0.94, 0], 0.4, [-0.1, 0.88, 0], 0.5, 0.52, 0.27),
  /** Pies z psiarni: płowy, z zakręconym ogonem i obrożą w barwie właściciela. */
  pies: () => wilk(hex('#8a6a45'), false),
  wilk: () => wilk(), utopiec, ghul, leszy, gryf, zmora, kosciej, zmij,
};
/** Od biodra do ziemi: od tego zależy, ile kroków przypada na przebytą drogę. */
export const NOGI: Record<string, number> = { konny: biodro({ ...KON, kol: GRACZ }), turBojowy: 0.87, wilk: 0.66, pies: 0.66, wilkOswojony: 0.66, utopiec: 0.66, utopiecOswojony: 0.66, ghul: 0.7, ghulOswojony: 0.7, leszy: 1.8, gryf: 1.25, kosciej: 1.75, zmij: 1.35, mlotnik: 0.5, zmora: 2 };
export { NOGA };
