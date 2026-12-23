// Wojsko, bestie, bossy i wszystko, co służy do walki. Przód każdego modelu to +x.
// Każda sylwetka ma jedną cechę, po której poznaje się ją z daleka: łuk, tarcza, koń, poroże, skrzydła, korona.
import { hex, type Bryla, type V } from '../mapa/bryly';
import { T } from '../mapa/duszki';
import { hash } from '../mapa/szum';
import { Budowla, GRACZ, KOL, MODELE, OGIEN, ZAR, razy } from './modele';
import { FIGURKI_LUDOW } from './modeleLudow';
import { machina } from './modeleOdnog';
import { JEDNOSTEK, type Boss, type Jednostka, type Ktokolwiek } from './zasady';

const K = {
  stal: hex('#7f868c'), ostrze: hex('#a9afb3'), futro: hex('#4f4238'), wilk: hex('#4b4a4a'), kosc: hex('#b5ab93'), staraKosc: hex('#8b8168'), kora: hex('#40362a'), mech: hex('#4a5530'),
  utopiec: hex('#4c5f55'), ghul: hex('#8a7f73'), krew: hex('#5e2420'), piora: hex('#6b5135'), jasnePiora: hex('#a08a63'), dziob: hex('#a5803a'), luska: hex('#38473d'), brzuch: hex('#8a7a4e'), calun: hex('#1f2226'),
  popiol: hex('#2b2826'), wegiel: hex('#151312'), trawa: hex('#4a5530'), zloto: hex('#a8862f'), skala: hex('#66615a'),
};
/** Oczy świecą też w dzień: po nich widać z daleka, że to nie człowiek. */
const OKO: V = [1.5, 0.75, 0.12], UPIORNE: V = [0.35, 1.25, 1.1];
const S = { tryb: 1 }, SWIECI = { tryb: 2 };
const oczy = (b: Budowla, x: number, y: number, z: number, g: number, kol: V): Budowla => b.blok(x, y, -z, g, g, g, kol, SWIECI).blok(x, y, z, g, g, g, kol, SWIECI);

// ───────── Żołnierze ─────────
function tulow(b: Budowla, kol: V, o: { tryb?: number; szer?: number; noga?: V } = {}): Budowla {
  const { tryb = 0, szer = 0.6, noga = KOL.belka } = o;
  b.cienPod(0, 0, 0.52);
  for (const z of [-0.14, 0.14]) b.blok(0, 0, z, 0.21, 0.55, 0.2, noga);
  return b.blok(0, 0.5, 0, 0.42, 0.74, szer, kol, { zwez: 0.82, tryb }).blok(0, 1.22, 0, 0.36, 0.36, 0.36, KOL.skora);
}
/** Lekka zbroja, włócznia i tarcza w barwach. */
function wojownik(): Budowla {
  const b = tulow(new Budowla(1), GRACZ, { tryb: 1 });
  for (const z of [-0.36, 0.36]) b.blok(0.06, 0.6, z, 0.17, 0.55, 0.16, KOL.zelazo);
  b.daszek(0, 1.5, 0, 0.31, 0.34, KOL.zelazo, 6, 0);
  b.drag([0.24, 0.1, 0.46], [0.24, 2.45, 0.46], 0.045, KOL.jasna).blok(0.24, 2.4, 0.46, 0.08, 0.34, 0.13, K.ostrze, { zwez: 0.3 });
  return b.blok(0.3, 0.52, -0.42, 0.12, 0.72, 0.56, GRACZ, S).blok(0.38, 0.8, -0.42, 0.08, 0.16, 0.16, K.stal);
}
/** Kaptur, wielki łuk przed sobą i kołczan na plecach. */
function lucznik(): Budowla {
  const b = tulow(new Budowla(2), hex('#4d4a32'));
  b.blok(-0.02, 1.2, 0, 0.44, 0.48, 0.44, GRACZ, { tryb: 1, zwez: 0.55 }).blok(0.16, 1.26, 0, 0.12, 0.2, 0.28, KOL.skora).blok(-0.1, 0.9, 0, 0.5, 0.32, 0.72, GRACZ, { tryb: 1, zwez: 0.7 });
  b.blok(0.22, 0.86, 0.36, 0.5, 0.15, 0.15, KOL.skora);
  const luk: V[] = [[0.3, 0.12, 0.4], [0.56, 0.5, 0.4], [0.64, 1, 0.4], [0.56, 1.5, 0.4], [0.3, 1.88, 0.4]];
  b.rura(luk, [0.03, 0.05, 0.06, 0.05, 0.03], 4, () => KOL.jasna, 0, true);
  b.drag(luk[0], luk[4], 0.018, KOL.plotno);
  b.drag([-0.3, 0.6, -0.2], [-0.42, 1.45, 0.08], 0.11, KOL.belka);
  for (let i = 0; i < 3; i++) b.drag([-0.42, 1.4, 0.02 + i * 0.05], [-0.46, 1.68, -0.02 + i * 0.09], 0.025, K.jasnePiora);
  return b;
}
/** Cały w stali: szeroki, z wielką tarczą i mieczem. */
function zbrojny(): Budowla {
  const b = tulow(new Budowla(3), K.stal, { szer: 0.72, noga: razy(K.stal, 0.7) });
  for (const z of [-0.45, 0.45]) b.blok(0, 1, z, 0.4, 0.26, 0.34, razy(K.stal, 1.2), { zwez: 0.7 }).blok(0.08, 0.55, z, 0.19, 0.5, 0.18, razy(K.stal, 0.8));
  b.blok(0, 1.2, 0, 0.42, 0.46, 0.42, razy(K.stal, 1.1), { zwez: 0.85 }).blok(0.2, 1.38, 0, 0.06, 0.07, 0.32, KOL.dziura).blok(-0.05, 1.64, 0, 0.34, 0.24, 0.07, GRACZ, S);
  b.blok(0.22, 0.45, 0, 0.06, 0.55, 0.34, GRACZ, S);
  b.blok(0.42, 0.22, -0.46, 0.12, 1.22, 0.74, GRACZ, S).blok(0.49, 0.36, -0.46, 0.05, 0.94, 0.12, K.stal).blok(0.49, 0.86, -0.46, 0.05, 0.12, 0.56, K.stal);
  return b.drag([0.34, 0.75, 0.46], [0.62, 1.95, 0.5], 0.06, K.ostrze).blok(0.38, 0.8, 0.47, 0.12, 0.08, 0.34, K.zloto);
}
/** Koń w kropierzu i jeździec z długą kopią. */
function konny(): Budowla {
  const b = new Budowla(4), siersc = hex('#4a3526');
  b.cienPod(-0.4, 0, 0.8).cienPod(0.5, 0, 0.8);
  for (const x of [-0.62, 0.58]) for (const z of [-0.18, 0.18]) b.blok(x, 0, z, 0.17, 0.92, 0.16, razy(siersc, 0.7));
  b.blok(0, 0.82, 0, 1.6, 0.66, 0.56, siersc).blok(0, 0.62, 0, 1.1, 0.8, 0.64, GRACZ, { tryb: 1, zwez: 0.95 });
  b.rura([[0.66, 1.3, 0], [1.12, 2.02, 0]], [0.24, 0.17], 5, () => siersc, 0, true);
  b.blok(1.32, 1.78, 0, 0.62, 0.3, 0.26, siersc, { zwez: 0.85 }).blok(1.42, 1.86, 0, 0.42, 0.2, 0.32, K.stal).drag([0.6, 1.5, 0], [1.05, 2.2, 0], 0.08, KOL.belka).drag([-0.8, 1.35, 0], [-1.05, 0.55, 0], 0.1, KOL.belka);
  b.blok(-0.05, 1.42, 0, 0.4, 0.78, 0.6, GRACZ, { tryb: 1, zwez: 0.82 }).blok(-0.05, 2.18, 0, 0.36, 0.38, 0.36, K.stal, { zwez: 0.9 }).daszek(-0.05, 2.54, 0, 0.28, 0.34, K.stal, 6, 0);
  for (const z of [-0.36, 0.36]) b.blok(0.02, 1.05, z, 0.2, 0.6, 0.16, KOL.zelazo);
  return b.drag([-0.6, 1.35, 0.44], [2.3, 2.05, 0.44], 0.055, KOL.jasna).blok(2.36, 1.98, 0.44, 0.3, 0.12, 0.1, K.ostrze).czworo([1.5, 1.9, 0.45], [2, 2.02, 0.45], [2, 2.42, 0.47], [1.5, 2.34, 0.5], GRACZ, 1).czworo([1.5, 2.34, 0.5], [2, 2.42, 0.47], [2, 2.02, 0.45], [1.5, 1.9, 0.45], GRACZ, 1);
}
/** Wilcza skóra z łbem na głowie i dwa miecze: stalowy w ręku, srebrny na plecach. */
function lowca(): Budowla {
  const b = tulow(new Budowla(5), hex('#3d3a38'));
  b.blok(-0.12, 0.86, 0, 0.56, 0.42, 0.82, K.futro, { zwez: 0.75 }).blok(-0.3, 0.3, 0, 0.14, 0.75, 0.62, GRACZ, { tryb: 1, zwez: 1.15 });
  b.blok(-0.02, 1.4, 0, 0.5, 0.26, 0.46, K.futro).blok(0.3, 1.46, 0, 0.26, 0.16, 0.24, K.futro);
  for (const z of [-0.17, 0.17]) b.blok(-0.08, 1.64, z, 0.12, 0.22, 0.1, razy(K.futro, 0.8), { zwez: 0.3 });
  b.drag([-0.3, 0.55, -0.32], [-0.42, 1.95, 0.34], 0.055, hex('#c4cdd2')).drag([-0.4, 1.72, 0.12], [-0.4, 1.62, 0.38], 0.05, K.zloto);
  return b.drag([0.28, 0.72, 0.42], [0.95, 1.42, 0.46], 0.055, K.ostrze).blok(0.22, 0.62, 0.4, 0.22, 0.2, 0.18, KOL.skora);
}
/** Kłoda z żelaznym łbem barana pod daszkiem na kołach. */
function taran(): Budowla {
  const b = new Budowla(6);
  b.cienPod(-0.8, 0, 1.2).cienPod(0.8, 0, 1.2);
  for (const x of [-1.1, 1.1]) for (const z of [-0.72, 0.72]) { b.kolo(x, 0.46, z * 1.18, 0.46).drag([x, 0.3, z], [x * 0.92, 2.1, z * 0.3], 0.12, KOL.belka); }
  for (const z of [-0.72, 0.72]) b.drag([-1.5, 0.62, z], [1.5, 0.62, z], 0.12, KOL.deska);
  b.dach(0, 1.5, 0, 2.9, 0.95, 1.7, hex('#5b4632'), { okap: 0.12, rzedy: 3, szczyt: KOL.belka });
  b.rura([[-1.7, 1.02, 0], [2.1, 1.02, 0]], [0.24, 0.26], 7, () => KOL.deska, 0, true); b.blok(2.3, 0.72, 0, 0.55, 0.6, 0.5, KOL.zelazo, { zwez: 0.8 });
  for (const z of [-1, 1]) b.rura([[2.1, 1.2, z * 0.24], [2, 1.32, z * 0.5], [2.35, 1.05, z * 0.56]], [0.1, 0.09, 0.05], 5, () => K.staraKosc, 0, true);
  for (const x of [-0.8, 0.8]) b.drag([x, 2.1, 0], [x, 1.1, 0], 0.03, KOL.jasna);
  return b.czworo([-0.5, 1.68, 0.82], [0.5, 1.68, 0.82], [0.5, 2.3, 0.2], [-0.5, 2.3, 0.2], GRACZ, 1).czworo([0.5, 1.68, -0.82], [-0.5, 1.68, -0.82], [-0.5, 2.3, -0.2], [0.5, 2.3, -0.2], GRACZ, 1);
}

/** Tur w kropierzu i z okutym czołem: niski, szeroki, rogi wystają daleko przed niego. */
function turBojowy(): Budowla {
  const b = new Budowla(7), s = hex('#3a2b1f');
  b.cienPod(-0.4, 0, 0.9).cienPod(0.6, 0, 0.9);
  for (const x of [-0.72, 0.62]) for (const z of [-0.28, 0.28]) b.blok(x, 0, z, 0.26, 0.7, 0.24, razy(s, 0.7));
  b.blok(0, 0.62, 0, 2, 0.9, 0.86, s).blok(-0.15, 0.5, 0, 1.4, 1.06, 0.95, GRACZ, { tryb: 1, zwez: 0.94 }).blok(0.55, 1.35, 0, 0.8, 0.42, 0.72, razy(s, 1.25), { zwez: 0.7 });
  b.blok(1.25, 0.72, 0, 0.7, 0.55, 0.55, razy(s, 1.15)).blok(1.5, 0.8, 0, 0.3, 0.5, 0.62, K.stal, { zwez: 0.8 }).blok(1.66, 0.62, 0, 0.16, 0.26, 0.4, razy(s, 0.5));
  for (const z of [-1, 1]) b.rura([[1.3, 1.2, z * 0.24], [1.45, 1.22, z * 0.75], [1.95, 1.5, z * 0.82]], [0.11, 0.1, 0.03], 5, () => K.kosc, 0, true);
  return b.drag([-1, 1.4, 0], [-1.2, 0.5, 0], 0.06, KOL.belka);
}
const katapulta = (): Budowla => { const b = machina(new Budowla(8).cienPod(-0.9, 0, 1.2).cienPod(0.9, 0, 1.2), 0, 0, 1, true); return b.czworo([-0.6, 0.35, 0.92], [0.9, 0.35, 0.92], [0.9, 1.05, 0.84], [-0.6, 1.05, 0.84], GRACZ, 1).czworo([0.9, 0.35, -0.92], [-0.6, 0.35, -0.92], [-0.6, 1.05, -0.84], [0.9, 1.05, -0.84], GRACZ, 1); };
/** Pocisk katapulty. */
const pocisk = (): Budowla => { const b = new Budowla(9); b.glaz([0, 0, 0], [0.34, 0.3, 0.34], 9, () => K.skala, 1, 5); return b; };

// ───────── Bestie ─────────
/** Niski, z opuszczonym łbem i uniesionym karkiem. */
function wilk(): Budowla {
  const b = new Budowla(11), s = K.wilk;
  b.cienPod(0, 0, 0.7);
  for (const x of [-0.5, 0.42]) for (const z of [-0.15, 0.15]) b.blok(x, 0, z, 0.15, 0.6, 0.14, razy(s, 0.75));
  b.blok(-0.05, 0.5, 0, 1.25, 0.44, 0.4, s).blok(0.36, 0.62, 0, 0.6, 0.48, 0.48, razy(s, 1.15), { zwez: 0.7 });
  b.blok(0.82, 0.62, 0, 0.42, 0.34, 0.34, s).blok(1.12, 0.62, 0, 0.32, 0.18, 0.2, razy(s, 0.8)).blok(1.1, 0.56, 0, 0.26, 0.06, 0.16, K.kosc);
  for (const z of [-0.13, 0.13]) b.blok(0.74, 0.94, z, 0.12, 0.22, 0.1, razy(s, 0.7), { zwez: 0.3 });
  b.rura([[-0.6, 0.82, 0], [-0.95, 0.72, 0], [-1.25, 0.46, 0]], [0.11, 0.13, 0.05], 5, () => razy(s, 0.9), 0, true);
  return oczy(b, 1.02, 0.79, 0.12, 0.07, OKO);
}
/** Zgarbiony topielec: błoniaste łapy do ziemi i grzebień na grzbiecie. */
function utopiec(): Budowla {
  const b = new Budowla(12), c = K.utopiec;
  b.cienPod(0, 0, 0.6);
  for (const z of [-0.2, 0.2]) b.drag([-0.1, 0.62, z], [0.1, 0, z * 1.4], 0.12, razy(c, 0.7)).blok(0.22, 0, z * 1.4, 0.4, 0.07, 0.28, razy(c, 0.8));
  b.rura([[-0.2, 0.55, 0], [-0.12, 1.05, 0], [0.24, 1.42, 0]], [0.3, 0.36, 0.26], 6, (t) => razy(c, 0.85 + t * 0.4), 0, true);
  b.blok(0.44, 1.26, 0, 0.44, 0.36, 0.42, razy(c, 1.25), { zwez: 0.8 }).blok(0.62, 1.2, 0, 0.18, 0.1, 0.36, KOL.dziura);
  for (const z of [-1, 1]) b.drag([0.16, 1.3, z * 0.3], [0.5, 0.72, z * 0.58], 0.09, c).drag([0.5, 0.72, z * 0.58], [0.86, 0.3, z * 0.5], 0.08, c).blok(0.94, 0.16, z * 0.5, 0.26, 0.08, 0.36, razy(c, 0.75));
  for (let i = 0; i < 4; i++) b.blok(-0.42 + i * 0.13, 0.75 + i * 0.22, 0, 0.1, 0.34, 0.05, hex('#6d4b3a'), { zwez: 0.4 });
  return oczy(b, 0.64, 1.42, 0.13, 0.08, UPIORNE);
}
/** Blady, łysy, z kręgosłupem na wierzchu i szponami. */
function ghul(): Budowla {
  const b = new Budowla(13), c = K.ghul;
  b.cienPod(0.1, 0, 0.7);
  for (const z of [-0.24, 0.24]) b.drag([-0.45, 0.66, z], [-0.62, 0.32, z * 1.3], 0.12, c).drag([-0.62, 0.32, z * 1.3], [-0.4, 0, z * 1.3], 0.09, c);
  b.rura([[-0.55, 0.66, 0], [0, 0.96, 0], [0.45, 0.86, 0]], [0.24, 0.32, 0.24], 6, () => c, 0, true);
  for (let i = 0; i < 5; i++) b.blok(-0.42 + i * 0.2, 1.02 + Math.sin(i * 0.8) * 0.16, 0, 0.09, 0.16, 0.09, K.kosc, { zwez: 0.4 });
  for (const z of [-1, 1]) { b.drag([0.35, 0.86, z * 0.26], [0.62, 0.44, z * 0.46], 0.1, c).drag([0.62, 0.44, z * 0.46], [0.84, 0.05, z * 0.4], 0.08, c); for (let i = -1; i < 2; i++) b.drag([0.86, 0.07, z * 0.4 + i * 0.07], [1.1, 0.02, z * 0.4 + i * 0.1], 0.025, K.kosc); }
  b.blok(0.74, 0.8, 0, 0.42, 0.34, 0.34, razy(c, 1.15), { zwez: 0.85 }).blok(0.92, 0.74, 0, 0.16, 0.12, 0.28, K.krew);
  return oczy(b, 0.92, 0.98, 0.1, 0.07, OKO);
}
/** Oswojona bestia nosi obrożę i derkę w barwach właściciela, a oczy świecą jej spokojniej. */
const oswojona = (b: Budowla, szyja: V, g: number, grzbiet: V, dl: number, szer: number): Budowla => {
  b.blok(szyja[0], szyja[1], 0, 0.17, g, g * 1.05, GRACZ, S).blok(szyja[0] + 0.12, szyja[1] - 0.08, 0, 0.1, 0.14, 0.14, K.zloto);
  return b.blok(grzbiet[0], grzbiet[1], 0, dl, 0.3, szer, GRACZ, S).drag([szyja[0], szyja[1] + g * 0.5, g * 0.5], [grzbiet[0], grzbiet[1] + 0.2, szer * 0.5], 0.035, KOL.zelazo);
};
/** Pan lasu: pień z korzeni, czaszka jelenia i poroże szersze niż barki. */
function leszy(): Budowla {
  const b = new Budowla(14), c = K.kora;
  b.cienPod(0, 0, 1.3);
  for (const [x, z, g] of [[0.5, 0.62, 0.26], [0.35, -0.68, 0.24], [-0.6, 0.45, 0.2], [-0.62, -0.4, 0.2]]) b.rura([[x * 1.7, 0, z * 1.6], [x, 0.7, z], [x * 0.4, 1.8, z * 0.5]], [g * 0.6, g, g * 1.1], 5, (t) => razy(c, 0.8 + t * 0.5), 0, true);
  b.rura([[0, 1.5, 0], [-0.08, 2.4, 0], [0.1, 3.4, 0]], [0.52, 0.72, 0.5], 7, (t, a) => (hash(Math.floor(t * 5), a, 14) < 0.3 ? K.mech : razy(c, 0.8 + hash(a, 3, 14) * 0.6)), 0, true);
  for (const z of [-1, 1]) {
    b.rura([[0.05, 3.1, z * 0.6], [0.5, 2.3, z * 1.15], [1.05, 1.2, z * 0.95]], [0.24, 0.17, 0.13], 5, () => razy(c, 1.15), 0, true);
    for (let i = -1; i < 2; i++) b.drag([1.05, 1.22, z * 0.95], [1.5, 0.66 + i * 0.1, z * 0.95 + i * 0.22], 0.05, razy(c, 1.3));
    b.karta([-0.2, 3, z * 0.75], 1.1, 0.9, T.mech, [0, 1, 0], K.mech, 3);
  }
  // czaszka i poroże
  b.blok(0.45, 3.35, 0, 0.55, 0.5, 0.5, K.kosc, { zwez: 0.85 }).blok(0.85, 3.32, 0, 0.55, 0.28, 0.3, K.kosc, { zwez: 0.8 }).blok(1.06, 3.3, 0, 0.12, 0.12, 0.2, KOL.dziura);
  oczy(b, 0.7, 3.62, 0.18, 0.12, UPIORNE);
  for (const z of [-1, 1]) {
    const r: V[] = [[0.3, 3.8, z * 0.18], [0.1, 4.35, z * 0.75], [0.3, 4.95, z * 1.15], [0.65, 5.45, z * 1.2]];
    b.rura(r, [0.1, 0.09, 0.07, 0.03], 5, () => K.staraKosc, 0, true);
    b.drag(r[1], [0.75, 4.75, z * 0.8], 0.06, K.staraKosc).drag(r[2], [-0.15, 5.4, z * 1.5], 0.05, K.staraKosc).drag(r[1], [-0.35, 4.75, z * 1.05], 0.05, K.staraKosc);
  }
  return b;
}
/** Trójkąt widoczny z obu stron. */
const plat = (b: Budowla, p: V, q: V, r: V, kol: V): void => { b.czworo(p, q, r, r, kol).czworo(r, r, q, p, razy(kol, 0.8)); };
const miedzy = (p: V, q: V, t: number): V => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
/** Skrzydło z piór: ramię, a z niego coraz bardziej odchylone lotki. */
function pierzaste(b: Budowla, z: number, bark: V, lokiec: V, koniec: V, dl: number, kol: V): void {
  const s = (p: V): V => [p[0], p[1], p[2] * z], n = 9;
  b.drag(s(bark), s(lokiec), 0.17, razy(kol, 0.8)).drag(s(lokiec), s(koniec), 0.12, razy(kol, 0.8));
  const reka = (t: number): V => (t < 0.45 ? miedzy(bark, lokiec, t / 0.45) : miedzy(lokiec, koniec, (t - 0.45) / 0.55));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), p = reka(Math.max(0, t - 0.07)), q = reka(Math.min(1, t + 0.07)), a = 0.1 + t * 1.05, L = dl * (0.75 + t * 0.4), c: V = [(p[0] + q[0]) / 2 - Math.cos(a) * L, (p[1] + q[1]) / 2 - 0.35 - t * 0.2, (p[2] + q[2]) / 2 + Math.sin(a) * L], k = razy(kol, i % 2 ? 1.25 : 0.85);
    plat(b, s(p), s(q), s(c), k); plat(b, s(miedzy(p, q, 0.5)), s(miedzy(q, c, 0.55)), s(miedzy(p, c, 0.55)), razy(k, 1.2));
  }
}
/** Skrzydło z błony rozpiętej na palcach; brzeg między palcami jest wcięty. */
function blona(b: Budowla, z: number, bark: V, nadgarstek: V, palce: V[], kol: V, kosc: V): void {
  const s = (p: V): V => [p[0], p[1], p[2] * z];
  b.drag(s(bark), s(nadgarstek), 0.17, kosc);
  const brzeg = [...palce, [bark[0] - 2, bark[1] - 0.5, bark[2]] as V];
  palce.forEach((p, i) => {
    const q = brzeg[i + 1], w = miedzy(miedzy(p, q, 0.5), nadgarstek, 0.24), k = razy(kol, 0.8 + (i % 2) * 0.35);
    b.drag(s(nadgarstek), s(p), 0.07, kosc); plat(b, s(nadgarstek), s(p), s(w), k); plat(b, s(nadgarstek), s(w), s(q), razy(k, 1.12));
  });
  plat(b, s(nadgarstek), s(brzeg[brzeg.length - 1]), s(bark), razy(kol, 0.7));
}
/** Tułów lwa, głowa i skrzydła orła. */
function gryf(): Budowla {
  const b = new Budowla(15), l = hex('#7d6139');
  b.cienPod(-0.4, 0, 1.2).cienPod(0.7, 0, 1);
  for (const z of [-0.36, 0.36]) b.drag([-0.95, 1.2, z], [-1.1, 0.5, z * 1.2], 0.24, l).drag([-1.1, 0.5, z * 1.2], [-0.85, 0, z * 1.2], 0.15, l).drag([0.75, 1.2, z], [0.9, 0.1, z * 1.1], 0.17, K.dziob).blok(1.05, 0, z * 1.1, 0.5, 0.12, 0.34, K.dziob);
  b.rura([[-1.2, 1.25, 0], [-0.3, 1.36, 0], [0.7, 1.5, 0]], [0.44, 0.5, 0.6], 7, (t) => razy(t > 0.55 ? K.piora : l, 0.9 + t * 0.2), 0, true);
  b.rura([[0.75, 1.6, 0], [1.15, 2.3, 0], [1.4, 2.62, 0]], [0.52, 0.36, 0.3], 7, (t, a) => razy(K.jasnePiora, 0.75 + hash(a, Math.floor(t * 4), 15) * 0.5), 0, true);
  b.blok(1.5, 2.45, 0, 0.55, 0.45, 0.46, razy(K.jasnePiora, 1.2), { zwez: 0.75 }).blok(1.88, 2.46, 0, 0.36, 0.26, 0.24, K.dziob).drag([2.05, 2.6, 0], [2.16, 2.28, 0], 0.08, razy(K.dziob, 0.7));
  oczy(b, 1.68, 2.7, 0.2, 0.09, OKO);
  for (const z of [-0.18, 0.18]) b.blok(1.3, 2.85, z, 0.12, 0.34, 0.1, K.piora, { zwez: 0.2 });
  for (const z of [-1, 1]) pierzaste(b, z, [0.6, 1.95, 0.42], [0.95, 3.2, 1.5], [0.35, 3.75, 3], 1.9, K.piora);
  b.rura([[-1.5, 1.3, 0], [-2.2, 1.0, 0], [-2.7, 1.5, 0]], [0.09, 0.07, 0.06], 5, () => l, 0, true); b.blok(-2.76, 1.4, 0, 0.3, 0.34, 0.24, K.piora);
  return b;
}

// ───────── Bossy ─────────
/** Zmora: postrzępiony całun bez nóg, włosy jak smoła i ręce dłuższe niż ona sama. */
function zmora(): Budowla {
  const b = new Budowla(16), c = K.calun;
  b.cienPod(0, 0, 1.5);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283, r = 0.85 + hash(i, 1, 16) * 0.5, y = 0.15 + hash(i, 2, 16) * 0.7; b.drag([Math.cos(a) * 0.5, 2.3, Math.sin(a) * 0.5], [Math.cos(a) * r - 0.3, y, Math.sin(a) * r], 0.2, razy(c, 0.7 + hash(i, 3, 16) * 0.9)); }
  b.rura([[-0.2, 1.1, 0], [-0.05, 2.5, 0], [0.12, 3.6, 0]], [0.78, 0.6, 0.42], 8, (t, a) => razy(c, 0.7 + hash(a, Math.floor(t * 4), 17) * 1.1), 0, true);
  b.blok(0.35, 3.65, 0, 0.5, 0.62, 0.46, hex('#9b9d95'), { zwez: 0.85 }).blok(0.56, 3.72, 0, 0.12, 0.26, 0.2, KOL.dziura);
  oczy(b, 0.6, 4.05, 0.13, 0.11, UPIORNE);
  b.blok(0.05, 3.9, 0, 0.75, 0.5, 0.72, K.wegiel, { zwez: 0.7 });
  for (let i = 0; i < 8; i++) { const z = -0.38 + i * 0.11; b.drag([-0.15, 4.2, z * 0.8], [-0.55 - hash(i, 5, 16) * 0.5, 2.2 + hash(i, 6, 16) * 0.6, z * 2], 0.08, K.wegiel); }
  for (const z of [-1, 1]) {
    b.rura([[0.05, 3.3, z * 0.42], [0.65, 2.8, z * 1.15], [1.45, 2.5, z * 0.95]], [0.17, 0.11, 0.09], 5, () => hex('#7f8179'), 0, true);
    for (let i = -1; i < 2; i++) b.drag([1.45, 2.5, z * 0.95], [2.05, 2.15 + Math.abs(i) * 0.1, z * 0.95 + i * 0.24], 0.045, hex('#9b9d95'));
  }
  return b;
}
/** Kościej: olbrzymi szkielet w koronie i podartym płaszczu, z mieczem ciągniętym po ziemi. */
function kosciej(): Budowla {
  const b = new Budowla(17), c = K.kosc;
  b.cienPod(0, 0, 1.4);
  for (const z of [-0.36, 0.36]) b.drag([0, 1.75, z * 0.8], [0.18, 0.9, z], 0.13, c).drag([0.18, 0.9, z], [0, 0.1, z], 0.11, c).blok(0.15, 0, z, 0.55, 0.16, 0.28, KOL.zelazo).blok(0.16, 0.75, z, 0.3, 0.34, 0.32, KOL.zelazo);
  b.blok(0, 1.62, 0, 0.5, 0.28, 0.9, KOL.zelazo).slup(-0.05, 1.8, 0, 1.4, 0.2, c);
  for (let i = 0; i < 4; i++) b.blok(0.1, 2.16 + i * 0.25, 0, 0.55, 0.11, 1.02 - Math.abs(i - 2) * 0.14, razy(c, 0.85 + i * 0.07));
  for (const z of [-1, 1]) b.blok(0, 2.98, z * 0.66, 0.56, 0.34, 0.52, KOL.zelazo, { zwez: 0.65 }).daszek(0, 3.28, z * 0.76, 0.14, 0.45, KOL.zelazo, 4);
  b.drag([0.1, 3, 0.7], [0.55, 2.1, 1.0], 0.1, c).drag([0.55, 2.1, 1.0], [0.95, 1.5, 0.75], 0.09, c).drag([0.1, 3, -0.7], [0.4, 2.2, -1.05], 0.1, c).drag([0.4, 2.2, -1.05], [0.95, 1.9, -0.8], 0.09, c);
  // miecz wyższy od człowieka
  b.drag([0.8, 1.35, 0.75], [1.15, 1.75, 0.75], 0.08, KOL.belka).drag([0.9, 1.62, 0.4], [0.9, 1.62, 1.1], 0.08, K.zloto);
  b.czworo([1.0, 1.62, 0.62], [1.0, 1.62, 0.88], [3.1, 3.5, 0.82], [3.1, 3.5, 0.68], K.ostrze).czworo([3.1, 3.5, 0.68], [3.1, 3.5, 0.82], [1.0, 1.62, 0.88], [1.0, 1.62, 0.62], K.ostrze).drag([1, 1.6, 0.75], [3.2, 3.6, 0.75], 0.09, razy(K.ostrze, 0.8));
  b.blok(0.12, 3.3, 0, 0.62, 0.55, 0.56, c, { zwez: 0.95 }).blok(0.32, 3.12, 0, 0.36, 0.22, 0.42, razy(c, 0.9)).blok(0.44, 3.5, 0, 0.06, 0.16, 0.46, KOL.dziura);
  oczy(b, 0.46, 3.52, 0.13, 0.12, OKO);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; b.blok(0.12 + Math.cos(a) * 0.32, 3.82, Math.sin(a) * 0.32, 0.12, i % 2 ? 0.28 : 0.5, 0.12, K.zloto, { zwez: 0.4 }); }
  for (let i = 0; i < 6; i++) { const z = -0.62 + i * 0.25; b.czworo([-0.28, 3.1, z], [-0.28, 3.1, z + 0.26], [-0.95 - hash(i, 1, 18) * 0.3, 0.3 + hash(i, 2, 18) * 0.9, z * 1.5 + 0.3], [-0.95 - hash(i, 3, 18) * 0.3, 0.3 + hash(i, 4, 18) * 0.9, z * 1.5], razy(K.krew, 0.6 + (i % 2) * 0.35)).czworo([-0.95, 0.5, z * 1.5], [-0.95, 0.5, z * 1.5 + 0.3], [-0.28, 3.1, z + 0.26], [-0.28, 3.1, z], razy(K.krew, 0.5)); }
  return b;
}
/** Żmij: gad ze skrzydłami, długą szyją i ogonem przez pół polany. */
function zmij(): Budowla {
  const b = new Budowla(18), c = K.luska, l = (t: number, a: number) => (a === 0 || a === 5 ? K.brzuch : razy(c, 0.75 + hash(a, Math.floor(t * 9), 19) * 0.7));
  b.cienPod(-0.8, 0, 1.5).cienPod(0.9, 0, 1.4);
  for (const x of [-0.95, 0.85]) for (const z of [-1, 1]) b.drag([x, 1.35, z * 0.55], [x + 0.25, 0.7, z * 1.05], 0.24, c).drag([x + 0.25, 0.7, z * 1.05], [x + 0.1, 0, z * 1.05], 0.17, c).blok(x + 0.3, 0, z * 1.05, 0.6, 0.15, 0.42, razy(c, 0.7));
  b.rura([[-4.6, 0.25, 1.4], [-3.6, 0.35, 0.8], [-2.5, 0.75, 0.1], [-1.2, 1.4, 0], [0.3, 1.7, 0], [1.2, 1.8, 0]], [0.06, 0.2, 0.42, 0.8, 0.95, 0.7], 8, l, 0, true);
  b.rura([[1.1, 1.9, 0], [1.9, 2.8, 0], [2.0, 3.8, 0], [2.6, 4.5, 0]], [0.62, 0.44, 0.36, 0.34], 8, l, 0, true);
  for (let i = 0; i < 11; i++) { const t = i / 10, x = t < 0.6 ? -3.3 + t * 7 : 0.9 + (t - 0.6) * 3.2, y = t < 0.6 ? 0.75 + t * 3.1 : 2.6 + (t - 0.6) * 5; b.blok(x - (t < 0.6 ? 0 : 0.2), y, t < 0.15 ? 0.6 : 0, 0.32, 0.55, 0.09, razy(K.brzuch, 0.7), { zwez: 0.2 }); }
  b.blok(2.95, 4.3, 0, 0.9, 0.52, 0.66, razy(c, 1.25), { zwez: 0.8 }).blok(3.5, 4.32, 0, 0.75, 0.28, 0.46, c).blok(3.4, 4.12, 0, 0.8, 0.14, 0.4, K.brzuch).blok(3.62, 4.26, 0, 0.55, 0.08, 0.42, ZAR, SWIECI);
  oczy(b, 3.2, 4.66, 0.3, 0.13, OKO);
  for (const z of [-1, 1]) { b.rura([[2.65, 4.75, z * 0.24], [2.15, 5.15, z * 0.42], [1.65, 5.2, z * 0.4]], [0.12, 0.09, 0.03], 5, () => K.staraKosc, 0, true); blona(b, z, [0.7, 2.4, 0.6], [1.2, 4.7, 2.3], [[0.6, 4.6, 5.6], [-1.1, 3.6, 5.2], [-2.4, 2.8, 3.9], [-2.7, 2.2, 2.2]], hex('#5a3a2e'), c); }
  return b;
}

// ───────── Obrona osad ─────────
/** Wieża łucznicza: z bali w Osadzie, z kamienia w Grodzie. */
function wieza(p: 1 | 2): Budowla {
  const b = new Budowla(20 + p), kam = p === 2, H = kam ? 6 : 5;
  if (kam) {
    b.blok(0, -0.4, 0, 3.1, 1.4, 3.1, KOL.ciemnyKamien, { zwez: 0.92 });
    for (let i = 0; i < 6; i++) b.blok(0, 0.9 + i * 0.85, 0, 2.62 - i * 0.04, 0.85, 2.62 - i * 0.04, razy(KOL.kamien, 0.8 + hash(i, 1, 22) * 0.4));
    for (let i = 0; i < 16; i++) { const a = Math.floor(i / 4), u = (hash(i, 2, 22) - 0.5) * 2, y = 1.2 + hash(i, 3, 22) * 4.2, k = (a * Math.PI) / 2; b.blok(Math.cos(k) * 1.3 - Math.sin(k) * u, y, Math.sin(k) * 1.3 + Math.cos(k) * u, 0.1, 0.36, 0.6, razy(KOL.kamien, 1.15 + hash(i, 4, 22) * 0.3), { kat: k }); }
  } else {
    b.blok(0, -0.4, 0, 2.7, 0.9, 2.7, KOL.kamien, { zwez: 0.94 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.drag([x * 1.12, 0.3, z * 1.12], [x * 0.95, H, z * 0.95], 0.2, KOL.belka);
    b.bale(0, 0.5, 0, 1.9, 2, 1.9, KOL.deska);
    for (const e of [-1, 1]) b.drag([-1, 2.6, e], [0.95, 4.8, e], 0.09, KOL.deska).drag([1, 2.6, e], [-0.95, 4.8, e], 0.09, KOL.deska).drag([e, 2.6, -1], [e, 4.8, 0.95], 0.09, KOL.deska).drag([e, 2.6, 1], [e, 4.8, -0.95], 0.09, KOL.deska);
  }
  b.drzwi(kam ? 1.33 : 0.98, kam ? 0.6 : 0.5, 0, 0.75, 1.3, 0);
  // pomost z blankami i dach
  b.blok(0, H, 0, 3.3, 0.26, 3.3, KOL.belka);
  for (let s = 0; s < 4; s++) for (let i = -1; i < 2; i++) { const k = (s * Math.PI) / 2; b.blok(Math.cos(k) * 1.5 - Math.sin(k) * i * 1.05, H + 0.26, Math.sin(k) * 1.5 + Math.cos(k) * i * 1.05, 0.24, i ? 0.95 : 0.55, 0.78, kam ? razy(KOL.kamien, 1.1) : KOL.deska, { kat: k }); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.slup(x * 1.2, H + 0.26, z * 1.2, 1.9, 0.17, KOL.belka);
  b.daszek(0, H + 2.1, 0, 2.35, 1.7, kam ? KOL.dachowka : KOL.gont).blok(0.9, H + 0.3, 0, 0.3, 0.35, 0.3, OGIEN, SWIECI);
  return b.proporzec(1.62, H + 0.1, 0, 0.8, 1.5, 0).flaga(0, H + 3.4, 0, 0.9, 1.4, 0.8) as Budowla;
}
/** Kawałek muru o długości 1,6; na zewnątrz patrzy +x. Dół sięga pod ziemię, bo teren nigdy nie jest równy. */
function palisada(nr: number): Budowla {
  const b = new Budowla(30 + nr);
  for (let i = 0; i < 4; i++) {
    const z = -0.6 + i * 0.4, h = 2.35 * (0.93 + hash(i, nr, 30) * 0.16), k = razy(KOL.deska, 0.72 + hash(i, nr, 31) * 0.5);
    b.blok(0, -1.4, z, 0.36, h + 1.4, 0.38, k).daszek(0, h, z, 0.27, 0.42, razy(k, 1.25), 4);
  }
  b.drag([-0.24, 1.45, -0.8], [-0.24, 1.45, 0.8], 0.07, KOL.belka);
  return nr % 3 === 0 ? b.drag([-1.1, -0.3, 0], [-0.2, 1.5, 0], 0.09, KOL.belka) : b;
}
function murowany(nr: number): Budowla {
  const b = new Budowla(40 + nr);
  for (let w = 0; w < 5; w++) for (let i = 0; i < 2; i++) b.blok(0, -1.5 + w * 0.88, -0.4 + i * 0.8, 0.95 - w * 0.03, 0.88, 0.8, razy(KOL.kamien, 0.72 + hash(w, i + nr * 2, 40) * 0.5));
  b.blok(-0.1, 2.9, 0, 1.15, 0.14, 1.6, KOL.ciemnyKamien);
  return b.blok(0.32, 3.04, -0.42, 0.36, 0.62, 0.72, razy(KOL.kamien, 0.95 + hash(nr, 1, 41) * 0.25));
}
/** Baszta w kamiennym murze. */
function baszta(): Budowla {
  const b = new Budowla(45);
  for (let i = 0; i < 6; i++) b.blok(0, -1.5 + i * 1.02, 0, 2.1 - i * 0.03, 1.02, 2.1 - i * 0.03, razy(KOL.kamien, 0.75 + hash(i, 1, 45) * 0.45));
  b.blok(0, 4.6, 0, 2.5, 0.22, 2.5, KOL.belka).daszek(0, 4.8, 0, 1.9, 1.5, KOL.dachowka).okno(1.05, 2.8, 0, 0.26, 0.7, 0);
  return b;
}
/** Resztki wyłomu: przewrócone pale albo rumosz. */
const wylom = (kam: boolean): Budowla => {
  const b = new Budowla(46);
  for (let i = 0; i < 5; i++) { const z = -0.7 + i * 0.35, a = hash(i, 1, 46) * 3; if (kam) b.blok((hash(i, 2, 46) - 0.5) * 1.6, -0.3, z, 0.6, 0.45 + hash(i, 3, 46) * 0.5, 0.55, razy(KOL.kamien, 0.7 + hash(i, 4, 46) * 0.5), { kat: a }); else b.drag([-0.6 + hash(i, 2, 46), 0, z], [0.9 + hash(i, 3, 46), 0.25 + hash(i, 4, 46) * 0.6, z + Math.cos(a) * 0.7], 0.15, razy(KOL.deska, 0.5 + hash(i, 5, 46) * 0.4)); }
  return b;
};
/** Brama nad drogą, która wychodzi z osady. */
function brama(kam: boolean): Budowla {
  const b = new Budowla(47), k = kam ? KOL.kamien : KOL.belka, g = kam ? 1.25 : 0.55, H = kam ? 4.2 : 3.4;
  for (const z of [-1.9, 1.9]) { b.blok(0, -1.4, z, g, H + 1.4, g, k); if (kam) b.daszek(0, H, z, 1.05, 1, KOL.dachowka); else b.daszek(0, H, z, 0.4, 0.5, KOL.deska); }
  b.blok(0, H - 1, 0, g * 0.8, 0.5, 3.4, KOL.belka).blok(0, H - 0.5, 0, g * 0.95, 0.28, 3.8, KOL.deska);
  for (const z of [-1, 1]) b.blok(-0.9, 0, z * 1.55, 1.7, 2.1, 0.16, KOL.deska, { kat: z * 0.25 });
  return b.proporzec(g * 0.42, H - 0.45, 0, 1, 1.3, 0);
}

// ───────── Legowiska i wielkie miejsca ─────────
const kosci = (b: Budowla, n: number, r: number, s: number): Budowla => { for (let i = 0; i < n; i++) { const a = hash(i, 1, s) * 6.283, d = r * (0.55 + hash(i, 2, s) * 0.45), x = Math.cos(a) * d, z = Math.sin(a) * d, k = hash(i, 3, s) * 3; if (i % 3) b.drag([x, 0.06, z], [x + Math.cos(k) * 0.55, 0.08, z + Math.sin(k) * 0.55], 0.06, K.kosc); else b.blok(x, 0, z, 0.3, 0.26, 0.26, K.kosc, { kat: k }); } return b; };
const skarbiec = (b: Budowla, x: number, z: number): Budowla => b.skrzynia(x, z, 0.75, 0.4).skrzynia(x + 0.7, z + 0.35, 0.55, 1).beczka(x - 0.3, z + 0.8, 0.85).blok(x + 0.05, 0.6, z, 0.4, 0.14, 0.4, K.zloto);
function wilki(pelna: boolean): Budowla {
  const b = new Budowla(51);
  b.glaz([-1.5, -0.4, 0], [2, 2.3, 2.7], 51, (n, _p, h) => (n[1] > 0.55 ? razy(K.trawa, 0.8 + h * 0.4) : razy(K.skala, 0.75 + h * 0.5)), 2, 8);
  b.glaz([-0.4, -0.4, 1.9], [1.1, 1.3, 0.9], 52, (_n, _p, h) => razy(K.skala, 0.75 + h * 0.5), 1, 6); b.glaz([-0.4, -0.4, -1.9], [1, 1.1, 0.9], 53, (_n, _p, h) => razy(K.skala, 0.75 + h * 0.5), 1, 6);
  b.blok(0.28, -0.2, 0, 0.5, 1.45, 1.7, KOL.dziura, { zwez: 0.75 });
  kosci(b, 11, 2.9, 54);
  return pelna ? skarbiec(oczy(b, 0.56, 0.6, 0.24, 0.12, OKO), 0.4, 2.1) : b;
}
function utopce(pelna: boolean): Budowla {
  const b = new Budowla(55);
  b.blok(0, -0.06, 0, 5, 0.1, 4.2, hex('#1b2320'), { kat: 0.2 }).blok(0.3, -0.05, 0.2, 4, 0.12, 4.9, hex('#1f2925'), { kat: 0.7 });
  // zatopiony wóz i bale
  for (let i = 0; i < 4; i++) b.czworo([-1.6, 0.9 - i * 0.12, -0.7 + i * 0.36], [0.6, 0.05, -0.7 + i * 0.36], [0.6, 0.05, -0.4 + i * 0.36], [-1.6, 0.9 - i * 0.12, -0.4 + i * 0.36], razy(KOL.deska, 0.6 + i * 0.12));
  b.kolo(-1.2, 0.75, 1.1, 0.6, 0.3).drag([1.2, 0.1, -1.6], [2.5, 0.3, -0.6], 0.16, KOL.belka).drag([-2.2, 0.1, -1.8], [-0.9, 0.2, -2.2], 0.14, KOL.belka);
  for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 2.4 + hash(i, 1, 55) * 0.6; b.karta([Math.cos(a) * r, 0, Math.sin(a) * r], 0.9, 1.7, i % 2 ? T.trzcina : T.palka, [0, 1, 0.1], hex('#5a6238'), 3, true); }
  kosci(b, 6, 2.2, 56);
  return pelna ? skarbiec(oczy(b, 1.4, 0.12, 0.2, 0.13, UPIORNE), -0.2, -1.5) : b;
}
function ghule(pelna: boolean): Budowla {
  const b = new Budowla(57), z = hex('#5a5144');
  b.glaz([-1.1, -0.4, 0], [2.4, 1.7, 2.3], 57, (n, _p, h) => razy(n[1] > 0.6 ? hex('#6b6350') : z, 0.7 + h * 0.5), 2, 7);
  for (const s of [-0.75, 0.75]) b.blok(1.05, -0.2, s, 0.5, 1.7, 0.45, K.skala);
  b.blok(1.05, 1.45, 0, 0.62, 0.4, 2.3, razy(K.skala, 1.2)).blok(0.9, -0.1, 0, 0.4, 1.55, 1.1, KOL.dziura).blok(2, -0.05, 0.9, 1.5, 0.22, 0.75, razy(K.skala, 0.85), { kat: 0.6 });
  for (const [x, s, k] of [[2.4, -1.5, 0.2], [0.4, 2.5, -0.15], [-0.6, -2.6, 0.12]]) b.blok(x, -0.1, s, 0.22, 1.15, 0.7, razy(K.skala, 1.1), { kat: k, zwez: 0.8 });
  kosci(b, 14, 2.9, 58);
  return pelna ? skarbiec(oczy(b, 1.16, 0.65, 0.2, 0.12, OKO), 1.6, -1.6) : b;
}
function ostoja(pelna: boolean): Budowla {
  const b = new Budowla(59);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283 + 0.45, x = Math.cos(a) * 3.3, z = Math.sin(a) * 3.3;
    b.rura([[x, -0.2, z], [x * 0.98, 1.6, z * 0.98], [x * 0.8 + hash(i, 1, 59) * 0.4, 2.9, z * 0.8]], [0.2, 0.15, 0.05], 5, () => K.kora, 0, true);
    b.blok(x * 0.96, 1.5, z * 0.96, 0.34, 0.3, 0.3, K.kosc, { kat: a }).drag([x * 0.96, 1.75, z * 0.96], [x * 0.85 - z * 0.12, 2.25, z * 0.85 + x * 0.12], 0.04, K.staraKosc).drag([x * 0.96, 1.75, z * 0.96], [x * 0.85 + z * 0.12, 2.25, z * 0.85 - x * 0.12], 0.04, K.staraKosc);
  }
  b.glaz([0, -0.35, 0], [1.2, 0.95, 1], 60, (n, _p, h) => (n[1] > 0.5 ? razy(K.mech, 0.8 + h * 0.5) : razy(K.skala, 0.7 + h * 0.5)), 1, 6);
  for (let i = 0; i < 8; i++) { const a = i * 0.8 + 0.3; b.karta([Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9], 0.9, 0.8, i % 2 ? T.paproc : T.grzybki, [0, 1, 0.1], hex('#5a6338'), 3, true); }
  return pelna ? skarbiec(b, 0.4, 1.5) : b;
}
function gniazdo(pelne: boolean): Budowla {
  const b = new Budowla(61);
  b.glaz([0, -0.5, 0], [3.1, 1.3, 3], 61, (n, _p, h) => razy(K.skala, (n[1] > 0.5 ? 1 : 0.7) + h * 0.35), 2, 8);
  for (let w = 0; w < 3; w++) for (let i = 0; i < 15; i++) { const a = (i / 15) * 6.283 + w * 0.2, r = 2.1 + w * 0.17, d = 0.55 + hash(i, w, 62) * 0.35, y = 0.6 + w * 0.26; b.drag([Math.cos(a) * r - Math.sin(a) * d, y + hash(i, w, 63) * 0.25, Math.sin(a) * r + Math.cos(a) * d], [Math.cos(a + 0.25) * r + Math.sin(a) * d, y + hash(i, w, 64) * 0.45, Math.sin(a + 0.25) * r - Math.cos(a) * d], 0.1, razy(KOL.deska, 0.6 + hash(i, w, 65) * 0.7)); }
  b.drag([-1.9, 0.7, -1.4], [-2.7, 3.1, -1.9], 0.12, KOL.belka).drag([1.2, 0.8, -2], [1.7, 2.4, -2.9], 0.1, KOL.deska);
  kosci(b, 8, 3.2, 66);
  if (!pelne) return b;
  b.blok(0.2, 0.85, -0.9, 0.55, 0.2, 0.55, K.zloto).blok(-0.7, 0.85, -0.7, 0.35, 0.3, 0.35, K.zloto, { kat: 0.6 });
  for (const [x, z] of [[0.8, 0.6], [0.2, 1]]) b.rura([[x, 0.75, z], [x, 1.05, z], [x, 1.4, z]], [0.16, 0.26, 0.08], 7, () => hex('#a99f86'));
  return b;
}
/** Posterunek przy znaku biomu: najpierw sam stary ołtarz, po odbudowie strażnica z ogniem i chorągwiami. */
function posterunek(gotowy: boolean): Budowla {
  const b = new Budowla(71);
  b.rura([[0, -1.6, 0], [0, 0.35, 0]], [2.2, 1.7], 9, (_t, k) => razy(K.skala, 0.75 + (k % 3) * 0.2), 0, true); b.blok(0, 0.3, 0, 2.2, 0.1, 2.2, razy(K.skala, 0.9), { kat: 0.4 });
  for (let i = 0; i < 5; i++) { const a = 0.9 + i * 1.12, h = gotowy ? 2 : 0.7 + hash(i, 1, 71) * 1.1; b.blok(Math.cos(a) * 2.7, -0.2, Math.sin(a) * 2.7, 0.55, h, 0.75, razy(K.skala, 0.85 + hash(i, 2, 71) * 0.4), { kat: a, zwez: 0.8 }); if (gotowy) b.blok(Math.cos(a) * 2.66, h * 0.45, Math.sin(a) * 2.66, 0.6, 0.1, 0.3, UPIORNE, { ...SWIECI, kat: a }); }
  if (!gotowy) return b.blok(0.2, 0.4, 0.1, 0.9, 0.35, 0.7, razy(K.skala, 1.1), { kat: 0.7 });
  b.blok(0, 0.4, 0, 0.9, 0.5, 0.9, K.skala, { zwez: 1.25 }).daszek(0, 0.9, 0, 0.42, 1.3, OGIEN, 5, 0.4, 2);
  b.czestokol(3.75, 1.35, 0.55, KOL.deska, 0.32).dach(-2.1, 0, -1.5, 1.9, 1.5, 1.7, GRACZ, { okap: 0.05, rzedy: 2, kat: 0.7, szczyt: razy(KOL.plotno, 0.6) });
  return b.flaga(-1.2, 0, 2.2, 4.4, 1.7, 1.1) as Budowla;
}

// ───────── Trofea, zgliszcza i drobiazgi ─────────
function calun(): Budowla {
  const b = new Budowla(81);
  b.slup(0, 0, 0, 3.4, 0.16, KOL.belka).drag([0, 3.1, -0.8], [0, 3.1, 0.8], 0.09, KOL.belka);
  for (let i = 0; i < 5; i++) { const z = -0.7 + i * 0.3, y = 0.7 + hash(i, 1, 81) * 0.8, k = razy(K.calun, 0.8 + (i % 2) * 0.7); b.czworo([0.06, y, z], [0.1, y + 0.15, z + 0.28], [0.03, 3.1, z + 0.28], [0.03, 3.1, z], k).czworo([0.03, 3.1, z], [0.03, 3.1, z + 0.28], [0.1, y + 0.15, z + 0.28], [0.06, y, z], k); }
  return oczy(b, 0.12, 2.5, 0.16, 0.11, UPIORNE);
}
function miecz(): Budowla {
  const b = new Budowla(82);
  for (let i = 0; i < 4; i++) b.blok(Math.cos(i * 1.6) * 0.45, -0.1, Math.sin(i * 1.6) * 0.45, 0.6, 0.4, 0.5, razy(KOL.kamien, 0.8 + i * 0.12), { kat: i });
  b.blok(0, 0, 0, 0.12, 2.5, 0.46, K.ostrze, { zwez: 1.05 }).blok(0, 0.2, 0, 0.16, 2.2, 0.12, razy(K.ostrze, 0.7)).blok(0, 2.5, 0, 0.2, 0.2, 1.25, K.zloto).slup(0, 2.7, 0, 0.75, 0.15, KOL.belka);
  return b.blok(0, 3.42, 0, 0.28, 0.28, 0.28, OKO, SWIECI);
}
function luska(): Budowla {
  const b = new Budowla(83);
  b.drag([-0.5, 0, -0.6], [0.05, 2.2, 0], 0.09, KOL.belka).drag([-0.5, 0, 0.6], [0.05, 2.2, 0], 0.09, KOL.belka);
  b.rura([[0.12, 0.35, 0], [0.2, 0.9, 0], [0.18, 1.7, 0], [0.05, 2.45, 0]], [0.15, 0.8, 0.95, 0.2], 7, (t, a) => razy(hex('#3f6b55'), 0.8 + ((a + Math.floor(t * 4)) % 2) * 0.6), 0, true);
  return b.blok(0.95, 1.2, 0, 0.1, 0.5, 0.35, K.brzuch, { zwez: 0.6 });
}
function zgliszcza(): Budowla {
  const b = new Budowla(91);
  b.glaz([0, -0.45, 0], [3.6, 0.85, 3], 91, (_n, _p, h) => razy(K.popiol, 0.6 + h * 0.8), 2, 6);
  for (let i = 0; i < 9; i++) { const a = hash(i, 1, 91) * 6.283, r = 1 + hash(i, 2, 91) * 2.6, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.9 + hash(i, 3, 91) * 2.2; b.drag([x, -0.1, z], [x + (hash(i, 4, 91) - 0.5) * 1.3, h, z + (hash(i, 5, 91) - 0.5) * 1.3], 0.17, razy(K.wegiel, 0.8 + hash(i, 6, 91) * 1.6)); }
  for (let i = 0; i < 6; i++) { const a = i * 1.1; b.drag([Math.cos(a) * 1.2, 0.3, Math.sin(a) * 1.2], [Math.cos(a + 0.9) * 3.3, 0.15, Math.sin(a + 0.9) * 3.3], 0.16, K.wegiel).blok(Math.cos(a) * 3.2, -0.1, Math.sin(a) * 3.2, 0.8, 0.5, 0.6, razy(KOL.kamien, 0.6), { kat: a }); }
  return b.blok(0.8, 0.28, 0.5, 0.9, 0.12, 0.7, ZAR, SWIECI).blok(-1.1, 0.26, -0.7, 0.6, 0.12, 0.5, ZAR, SWIECI);
}
/** Strzała leci wzdłuż +x. */
const strzala = (): Budowla => new Budowla(95).drag([-0.45, 0, 0], [0.45, 0, 0], 0.035, KOL.jasna).blok(0.5, -0.05, 0, 0.18, 0.1, 0.1, K.ostrze).blok(-0.42, -0.07, 0, 0.2, 0.14, 0.03, K.kosc) as Budowla;
/** Co zostaje po poległym: tarcza i złamana włócznia. */
const slad = (): Budowla => new Budowla(96).blok(0, 0.02, 0, 0.62, 0.08, 0.55, GRACZ, { ...S, kat: 0.5 }).blok(0, 0.1, 0, 0.14, 0.05, 0.14, K.stal).drag([-0.6, 0.06, 0.45], [0.5, 0.09, 0.6], 0.04, KOL.jasna) as Budowla;

const FIGURKI: Record<Ktokolwiek, () => Bryla> = {
  wojownik, lucznik, zbrojny, konny, lowca, taran, turBojowy, katapulta,
  wilkOswojony: () => oswojona(wilk(), [0.66, 0.66, 0], 0.46, [-0.15, 0.72, 0], 0.75, 0.46), utopiecOswojony: () => oswojona(utopiec(), [0.3, 1.12, 0], 0.62, [-0.16, 0.86, 0], 0.62, 0.78), ghulOswojony: () => oswojona(ghul(), [0.52, 0.72, 0], 0.5, [-0.05, 0.86, 0], 0.62, 0.68),
  ...FIGURKI_LUDOW, wilk, utopiec, ghul, leszy, gryf, zmora, kosciej, zmij,
};
export const WALCZACY = Object.keys(FIGURKI) as Ktokolwiek[];
/** Skala na mapie i promień miejsca, które zajmuje w szyku. Bossy są większe od domów. */
export const ROZMIAR: Partial<Record<Ktokolwiek, { skala: number; r: number }>> = { taran: { skala: 1.1, r: 1.5 }, katapulta: { skala: 1.1, r: 1.5 }, turBojowy: { skala: 1.15, r: 1.05 }, wilkOswojony: { skala: 1.2, r: 0.75 }, utopiecOswojony: { skala: 1.2, r: 0.7 }, ghulOswojony: { skala: 1.2, r: 0.75 }, konny: { skala: 1.15, r: 0.95 }, mlotnik: { skala: 1.2, r: 0.75 }, mglarz: { skala: 1.2, r: 0.6 }, leszy: { skala: 1.25, r: 1.7 }, gryf: { skala: 1.25, r: 2 }, zmora: { skala: 1.7, r: 2.2 }, kosciej: { skala: 1.75, r: 2.2 }, zmij: { skala: 1.6, r: 3.2 } };
export const TROFEUM: Record<Boss, string> = { zmora: 'calun', kosciej: 'miecz', zmij: 'luska' };
export const jestJednostka = (k: Ktokolwiek): k is Jednostka => (JEDNOSTEK as Ktokolwiek[]).includes(k);
Object.assign(MODELE, {
  ...FIGURKI, wieza1: () => wieza(1), wieza2: () => wieza(2), baszta, brama1: () => brama(false), brama2: () => brama(true), wylom1: () => wylom(false), wylom2: () => wylom(true),
  mur1_0: () => palisada(0), mur1_1: () => palisada(1), mur1_2: () => palisada(2), mur2_0: () => murowany(0), mur2_1: () => murowany(1), mur2_2: () => murowany(2),
  l_wilki0: () => wilki(false), l_wilki1: () => wilki(true), l_utopce0: () => utopce(false), l_utopce1: () => utopce(true), l_ghule0: () => ghule(false), l_ghule1: () => ghule(true),
  l_leszy0: () => ostoja(false), l_leszy1: () => ostoja(true), l_gryf0: () => gniazdo(false), l_gryf1: () => gniazdo(true), posterunek0: () => posterunek(false), posterunek1: () => posterunek(true),
  calun, miecz, luska, zgliszcza, strzala, slad, pocisk,
} satisfies Record<string, () => Bryla>);
