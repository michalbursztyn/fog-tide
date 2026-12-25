// Budynki odnóg, po jednym na każdy rodzaj grodu, i to, co się w nich rusza: ramię trebusza, głaz i garniec płonącej smoły.
// Tur w zagrodzie, bestie w klatkach i mgła we wrotach są osobno: rysuje je widok, bo żyją.
import { LICO, hex, type Bryla, type V } from '../mapa/bryly';
import { T } from '../mapa/duszki';
import { hash } from '../mapa/szum';
import { Budowla, DYM, GRACZ, KOL, MODELE, OGIEN, ZAR, materialy, razy } from './modele';
import { TURKUS } from './modeleOdnog';
import { K, SWIECI } from './modeleWojska';

const B = {
  dar: hex('#4d5a31'), glina: hex('#6b4a33'), smola: hex('#100d0b'), siano: hex('#8f7d45'), rog: hex('#b8a987'), sznur: hex('#8d7a55'), zloto: hex('#b08c30'), woda: hex('#33484c'), plaskowyz: hex('#77706a'), omszaly: hex('#4c5344'), atrament: hex('#2c3340'),
};
materialy(LICO.kamien, B.plaskowyz, B.omszaly);

/** Zagroda: ciężki parkan z bali, wiata z sianem i dwa rogi większe od człowieka nad bramą. W środku rośnie tur. */
function zagroda(): Budowla {
  const b = new Budowla(701);
  // Wydeptana ziemia i siano rozrzucone po całej zagrodzie
  b.blok(0.3, -0.25, 0, 5.4, 0.3, 5.4, razy(KOL.ziemia, 0.95), { zwez: 0.97 });
  for (let i = 0; i < 26; i++) { const x = -1.2 + hash(i, 1, 701) * 3.6, z = -2.3 + hash(i, 2, 701) * 4.6; b.blok(x, 0.03, z, 0.5 + hash(i, 3, 701) * 0.4, 0.05, 0.14, razy(B.siano, 0.7 + hash(i, 4, 701) * 0.6), { kat: i * 1.7 }); }
  // Wiata: z tyłu ściana z bali, od przodu słupy, pod strzechą siano i żłób
  b.bale(-2.75, -0.2, 0, 0.3, 2, 5.2, KOL.belka); for (const z of [-2.45, -0.8, 0.8, 2.45]) b.slup(-1.25, -0.2, z, 2.45, 0.2, KOL.belka);
  b.blok(-1.25, 2.12, 0, 0.2, 0.2, 5.3, KOL.belka).dach(-2, 2.25, 0, 5.2, 1.25, 1.75, KOL.strzecha, { okap: 0.42, rzedy: 5, kat: Math.PI / 2, szczyt: KOL.belka });
  for (const [z, h] of [[-1.7, 1.2], [1.75, 0.85]]) b.blok(-2.15, 0, z, 0.95, h, 1.35, B.siano, { zwez: 0.8 }).blok(-2.1, h, z, 0.6, 0.25, 0.9, razy(B.siano, 1.25), { zwez: 0.6, kat: 0.3 });
  b.blok(-1.55, 0.1, 0, 0.6, 0.5, 1.4, KOL.deska).blok(-1.55, 0.52, 0, 0.42, 0.12, 1.2, B.siano);
  // Parkan z grubych bali: poziome żerdzie na słupach wbitych parami
  const zerdzie = (x0: number, z0: number, x1: number, z1: number): void => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.35));
    for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; b.slup(x, -0.3, z, 1.75 + hash(i, Math.round(x0 * 7 + z1), 702) * 0.2, 0.24, razy(KOL.belka, 1.1)).daszek(x, 1.45 + hash(i, Math.round(x0 * 7 + z1), 702) * 0.2, z, 0.18, 0.2, KOL.jasna); }
    for (const [y, g] of [[0.35, 0.12], [0.8, 0.12], [1.24, 0.13]]) b.drag([x0, y, z0], [x1, y + 0.04, z1], g, razy(KOL.jasna, 0.75 + y * 0.25));
  };
  zerdzie(-1.2, -2.75, 2.95, -2.75); zerdzie(-1.2, 2.75, 2.95, 2.75); zerdzie(2.95, -2.75, 2.95, -1.05); zerdzie(2.95, 2.75, 2.95, 1.05);
  // Brama: dwa słupy z poprzeczką, na niej rogi i czaszka tura, a pod nią otwarte skrzydło
  for (const z of [-1.05, 1.05]) b.slup(2.95, -0.3, z, 3.4, 0.32, KOL.belka); b.blok(2.95, 2.95, 0, 0.36, 0.34, 2.9, KOL.belka);
  for (const e of [-1, 1]) b.rura([[2.95, 3.35, e * 0.2], [3.05, 3.55, e * 0.95], [3.1, 4.15, e * 1.5], [3, 4.95, e * 1.35]], [0.2, 0.19, 0.13, 0.03], 6, (t) => razy(B.rog, 0.7 + t * 0.55), 0, true);
  b.blok(3.05, 2.95, 0, 0.42, 0.75, 0.5, K.kosc, { zwez: 1.3 }).blok(3.25, 3.35, 0.17, 0.08, 0.16, 0.14, KOL.dziura).blok(3.25, 3.35, -0.17, 0.08, 0.16, 0.14, KOL.dziura);
  for (const y of [0.35, 0.8, 1.25]) b.drag([3, y, 1.05], [3.75, y, 2.45], 0.08, KOL.jasna); b.drag([3.02, 0.3, 1.1], [3.72, 1.3, 2.4], 0.07, KOL.deska).slup(3.75, 0, 2.45, 1.5, 0.13, KOL.deska);
  // Uprząż bojowa czeka na stojaku: nabijany kark i derka w barwie gracza
  b.drag([0.9, 0, -3.02], [0.9, 1.25, -3.02], 0.08, KOL.belka).drag([1.9, 0, -3.02], [1.9, 1.25, -3.02], 0.08, KOL.belka).drag([0.7, 1.2, -3.02], [2.1, 1.2, -3.02], 0.09, KOL.jasna);
  b.czworo([1.75, 0.45, -3.2], [1.05, 0.45, -3.2], [1.05, 1.3, -3.06], [1.75, 1.3, -3.06], GRACZ, 1).czworo([1.05, 0.5, -2.84], [1.75, 0.5, -2.84], [1.75, 1.3, -2.98], [1.05, 1.3, -2.98], razy(GRACZ, 0.8), 1);
  for (let i = 0; i < 4; i++) b.daszek(1.08 + i * 0.21, 1.28, -3.02, 0.08, 0.34, K.stal, 4, 0.4);
  // Koryto z wodą
  b.blok(1.6, 0, 2.2, 1.6, 0.42, 0.6, KOL.deska).blok(1.6, 0.4, 2.2, 1.4, 0.05, 0.4, B.woda);
  return b.flaga(-2.75, 1.6, -2.6, 2.1, 1.4, 0.9) as Budowla;
}

/** Szyb: ocembrowana czeluść pod wieżą wyciągową z kołem większym od człowieka, a obok to, co już wyciągnęli. */
function szyb(): Budowla {
  const b = new Budowla(703), X = -0.4;
  // Ocembrowanie z belek na zrąb, w środku czerń i drabina
  b.blok(X, 0.02, 0, 2.3, 0.06, 2.3, KOL.dziura);
  for (let w = 0; w < 3; w++) for (const e of [-1, 1]) { b.blok(X, -0.2 + w * 0.3 + 0.15, e * 1.25, 3.1, 0.28, 0.3, razy(KOL.belka, 0.9 + hash(w, e + 2, 703) * 0.4)); b.blok(X + e * 1.25, -0.2 + w * 0.3, 0, 0.3, 0.28, 3.1, razy(KOL.belka, 0.9 + hash(w, e + 5, 703) * 0.4)); }
  for (const z of [0.55, 0.95]) b.drag([X - 0.95, -0.1, z], [X - 1.2, 1.7, z], 0.05, KOL.jasna); for (let i = 0; i < 4; i++) b.drag([X - 1.0 - i * 0.05, 0.3 + i * 0.4, 0.55], [X - 1.0 - i * 0.05, 0.3 + i * 0.4, 0.95], 0.035, KOL.jasna);
  // Wieża: cztery nogi, zastrzały, dwa poziomy rygli i zadaszone koło
  const nogi: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]], P = (i: number, y: number): V => { const [a, c] = nogi[i % 4], r = 1.65 - y * 0.2; return [X + a * r, y, c * r]; };
  for (let i = 0; i < 4; i++) { b.drag(P(i, -0.3), P(i, 4.7), 0.14, KOL.belka); for (const y of [1.6, 3.2]) b.drag(P(i, y), P(i + 1, y), 0.09, KOL.deska); if (i !== 1) b.drag(P(i, 1.6), P(i + 1, 3.2), 0.065, KOL.deska); }
  b.blok(X, 4.55, 0, 2, 0.18, 2, KOL.deska).daszek(X, 5.75, 0, 1.75, 1.05, KOL.gont); for (const [a, c] of nogi) b.slup(X + a * 0.75, 4.7, c * 0.75, 1.1, 0.13, KOL.belka);
  b.kolo(X, 5.05, 0.12, 0.62, 0).drag([X, 5.05, -0.7], [X, 5.05, 0.7], 0.07, KOL.zelazo).drag([X + 0.02, 4.6, 0.12], [X + 0.02, 1.6, 0.12], 0.03, B.sznur);
  // Kubeł z urobkiem zwisa nad szybem i coś w nim błyszczy
  b.rura([[X, 1.05, 0.12], [X, 1.6, 0.12]], [0.34, 0.42], 8, () => KOL.deska); b.blok(X, 1.5, 0.12, 0.55, 0.14, 0.55, KOL.ziemia, { zwez: 0.7 }).kostka(X + 0.1, 1.6, 0.2, 0.18, 0.16, 0.14, B.zloto, 0.5);
  // Kołowrót, przy którym kręcą
  for (const z of [-0.8, 0.8]) b.drag([1.75, 0, z], [1.95, 1.25, z], 0.09, KOL.belka).drag([2.25, 0, z], [1.95, 1.25, z], 0.09, KOL.belka); b.rura([[1.95, 1.15, -0.95], [1.95, 1.15, 0.95]], [0.17, 0.17], 7, () => KOL.jasna); b.drag([1.95, 1.15, 0.95], [1.95, 1.65, 1.05], 0.05, KOL.zelazo).drag([1.9, 1.3, 0.1], [X + 0.1, 4.95, 0.12], 0.025, B.sznur);
  // Hałda i to, co z niej sterczy: żebra olbrzyma, miecz i dzban
  b.blok(1.6, -0.2, -2.1, 2.1, 0.85, 1.3, KOL.ziemia, { zwez: 0.4, kat: 0.2 }).blok(0.4, -0.2, -2.35, 1.4, 0.55, 0.9, razy(KOL.ziemia, 1.25), { zwez: 0.5, kat: -0.3 });
  for (let i = 0; i < 3; i++) b.rura([[1.1 + i * 0.5, 0.25, -2.45], [1.15 + i * 0.5, 1.15, -2.65], [1.25 + i * 0.5, 1.75 - i * 0.2, -2.2]], [0.11, 0.09, 0.03], 5, (t) => razy(K.kosc, 0.7 + t * 0.4), 0, true);
  b.drag([0.55, 0.2, -2.3], [0.35, 1.35, -2.35], 0.06, razy(K.stal, 0.75)).drag([0.25, 1.05, -2.35], [0.6, 1.1, -2.32], 0.05, B.zloto);
  // Skrzynia z otwartym wiekiem i półka z wydobytymi rzeczami
  b.blok(1.7, 0, 2.05, 1.15, 0.6, 0.75, KOL.deska).blok(1.7, 0.58, 2.05, 0.98, 0.1, 0.58, B.zloto).blok(1.7, 0.62, 2.45, 1.15, 0.55, 0.12, KOL.deska); for (const x of [1.25, 2.15]) b.blok(x, -0.01, 2.05, 0.1, 0.64, 0.79, KOL.zelazo);
  for (let i = 0; i < 7; i++) b.kostka(1.35 + hash(i, 1, 704) * 0.7, 0.64, 1.85 + hash(i, 2, 704) * 0.4, 0.14, 0.1, 0.14, razy(B.zloto, 1 + hash(i, 3, 704) * 0.5), i);
  b.rura([[0.55, 0, 2.3], [0.55, 0.25, 2.3], [0.55, 0.55, 2.3], [0.55, 0.7, 2.3]], [0.14, 0.27, 0.22, 0.13], 8, () => B.glina); b.kolo(2.62, 0.45, 1.1, 0.42, Math.PI / 2).drag([2.45, 0.75, -0.3], [2.6, 0, -0.75], 0.05, KOL.jasna);
  b.pochodnia(X + 1.45, 1.7, 1.35, 0.7);
  return b.proporzec(X + 1.0, 4.55, 0, 0.75, 1.05, 0) as Budowla;
}

/** Smolarnia: dwa mielerze pod darnią, z których dymi i świeci żar, i kadź, do której ścieka smoła. */
function smolarnia(): Budowla {
  const b = new Budowla(705);
  const mielerz = (x: number, z: number, r: number, h: number, nr: number): void => {
    b.rura([[x, -0.25, z], [x, 0.45, z], [x, h * 0.55, z], [x, h * 0.88, z], [x, h, z]], [r, r * 0.98, r * 0.72, r * 0.36, r * 0.2], 12, (t, k) => razy(t < 0.3 ? KOL.ziemia : B.dar, 0.8 + hash(Math.round(t * 9), Math.round(k * 5), nr) * 0.5), 0, true);
    // Otwory u dołu, w których widać żar, i belki, które trzymają darń
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + nr, c = Math.cos(a), s = Math.sin(a); b.blok(x + c * r * 0.97, 0.1, z + s * r * 0.97, 0.24, 0.3, 0.34, i % 2 ? OGIEN : ZAR, { kat: a, tryb: 2 }).drag([x + Math.cos(a + 0.4) * r * 1.02, -0.1, z + Math.sin(a + 0.4) * r * 1.02], [x + Math.cos(a + 0.4) * r * 0.5, h * 0.72, z + Math.sin(a + 0.4) * r * 0.5], 0.07, KOL.belka); }
    b.blok(x, h - 0.05, z, r * 0.3, 0.08, r * 0.3, ZAR, SWIECI);
  };
  mielerz(-1.25, -0.85, 1.65, 2.9, 706); mielerz(-1.5, 1.75, 1.05, 1.8, 707);
  // Rynna ze spadkiem do żelaznej kadzi, pod którą się pali
  b.drag([0.2, 0.62, -0.55], [1.35, 0.42, -0.1], 0.13, KOL.deska).drag([0.2, 0.72, -0.55], [1.35, 0.52, -0.1], 0.07, B.smola);
  b.rura([[1.75, 0.22, 0.05], [1.75, 0.5, 0.05], [1.75, 0.95, 0.05], [1.75, 1.02, 0.05]], [0.45, 0.68, 0.66, 0.74], 11, () => razy(KOL.zelazo, 1.05)); b.rura([[1.75, 0.9, 0.05], [1.75, 0.94, 0.05]], [0.6, 0.6], 11, () => B.smola); b.daszek(1.75, 0.94, 0.05, 0.6, 0.02, razy(B.smola, 1.6), 11, 0);
  for (let i = 0; i < 6; i++) { const a = i * 1.047; b.drag([1.75 + Math.cos(a) * 0.6, 0.05, 0.05 + Math.sin(a) * 0.6], [1.75 + Math.cos(a) * 0.1, 0.22, 0.05 + Math.sin(a) * 0.1], 0.07, KOL.belka); if (i % 2) b.daszek(1.75 + Math.cos(a) * 0.45, 0, 0.05 + Math.sin(a) * 0.45, 0.17, 0.42, OGIEN, 5, a, 2); }
  b.drag([1.4, 0.75, 0.35], [1.0, 1.95, 0.7], 0.05, KOL.jasna);
  // Beczki zalane smołą i garnce gotowe do rzucania, z zapalonym lontem
  for (const [x, z, k] of [[2.45, -1.55, 1], [1.75, -1.9, 1.05], [2.55, 1.6, 0.95], [1.0, -2.15, 0.9]]) { b.beczka(x, z, k); b.rura([[x, 0.8 * k, z], [x, 0.83 * k, z]], [0.27 * k, 0.24 * k], 6, () => B.smola); b.drag([x + 0.3 * k, 0.72 * k, z + 0.1], [x + 0.34 * k, 0.2, z + 0.12], 0.05, B.smola); }
  for (let i = 0; i < 6; i++) { const x = 0.55 + (i % 3) * 0.62, z = 1.85 + Math.floor(i / 3) * 0.55; b.rura([[x, 0, z], [x, 0.16, z], [x, 0.38, z], [x, 0.46, z]], [0.13, 0.24, 0.18, 0.12], 8, () => B.glina); b.blok(x, 0.44, z, 0.16, 0.05, 0.16, B.smola); if (i % 2) b.daszek(x, 0.47, z, 0.09, 0.26, OGIEN, 4, i, 2); }
  b.bale3(0.4, 2.95, 2.6, 1).bale3(-2.4, -2.55, 1.2, 2, 1.2);
  // Wiata nad gotowymi garncami
  for (const [x, z] of [[0.05, 1.5], [2.15, 1.5], [0.05, 2.7], [2.15, 2.7]]) b.slup(x, -0.1, z, 1.75, 0.12, KOL.belka); b.dach(1.1, 1.62, 2.1, 2.2, 0.6, 1.3, KOL.gont, { okap: 0.22, rzedy: 3, szczyt: KOL.belka });
  return b.flaga(2.6, 0, -0.75, 2.7, 1.4, 0.9) as Budowla;
}

/** Klatki: trzy pod jednym okapem, każda urządzona dla kogo innego. Kto w nich siedzi, rysuje widok. */
function klatki(): Budowla {
  const b = new Budowla(708), kraty = (x: number, z: number, dx: number, dz: number, h: number): void => {
    for (const e of [-1, 1]) { const n = Math.round(dx / 0.32), m = Math.round(dz / 0.32); for (let i = 0; i <= n; i++) b.slup(x - dx / 2 + (dx * i) / n, 0.3, z + (e * dz) / 2, h, 0.075, KOL.zelazo); for (let i = 1; i < m; i++) b.slup(x + (e * dx) / 2, 0.3, z - dz / 2 + (dz * i) / m, h, 0.075, KOL.zelazo); }
    for (const y of [0.95, h + 0.25]) for (const e of [-1, 1]) b.drag([x - dx / 2, y, z + (e * dz) / 2], [x + dx / 2, y, z + (e * dz) / 2], 0.06, KOL.zelazo).drag([x + (e * dx) / 2, y, z - dz / 2], [x + (e * dx) / 2, y, z + dz / 2], 0.06, KOL.zelazo);
  };
  b.blok(-0.3, -0.3, 0, 3.4, 0.5, 5.5, KOL.ciemnyKamien);
  for (const [i, z] of [-1.8, 0, 1.8].entries()) {
    // Legowisko ze słomy dla wilka, sadzawka dla utopca, kości i ziemia dla ghula
    b.blok(-0.3, 0.2, z, 2.7, 0.1, 1.62, [B.siano, KOL.kamien, razy(KOL.ziemia, 0.7)][i]);
    if (i === 1) b.blok(-0.3, 0.3, z, 2.3, 0.05, 1.2, B.woda).blok(-1.2, 0.3, z, 0.6, 0.3, 0.8, B.omszaly, { zwez: 0.6 });
    if (i === 0) for (let k = 0; k < 8; k++) b.blok(-1.2 + hash(k, 1, 708) * 1.8, 0.3, z - 0.6 + hash(k, 2, 708) * 1.2, 0.5, 0.05, 0.12, razy(B.siano, 1.3), { kat: k * 1.3 });
    if (i === 2) for (let k = 0; k < 6; k++) b.drag([-1.2 + hash(k, 3, 708) * 1.7, 0.35, z - 0.55 + hash(k, 4, 708) * 1.1], [-0.9 + hash(k, 5, 708) * 1.7, 0.37, z - 0.55 + hash(k, 6, 708) * 1.1], 0.05, K.kosc);
    kraty(-0.3, z, 2.7, 1.62, 1.75);
    // Zasuwa z kłódką i tabliczka w barwie gracza
    b.blok(1.1, 1, z, 0.1, 0.22, 0.5, KOL.zelazo).kostka(1.17, 0.86, z, 0.08, 0.2, 0.18, B.zloto).blok(1.12, 2.08, z, 0.06, 0.34, 0.7, GRACZ, { tryb: 1 });
  }
  for (const x of [-1.75, 1.2]) for (const z of [-2.72, -0.9, 0.9, 2.72]) b.slup(x, -0.2, z, 2.75, 0.2, KOL.belka);
  b.blok(1.2, 2.45, 0, 0.22, 0.22, 5.7, KOL.belka).dach(-0.3, 2.6, 0, 5.5, 1.15, 3.1, KOL.gont, { okap: 0.35, rzedy: 5, kat: Math.PI / 2, szczyt: KOL.belka });
  // Czaszka smoka na szczycie, łańcuchy z obrożami, bicz i micha z mięsem
  for (const e of [-1, 1]) b.rura([[-0.3, 3.85, e * 2.95], [-0.05, 4.2, e * 3.05], [0.35, 4.75, e * 3.0]], [0.13, 0.1, 0.02], 5, (t) => razy(K.kosc, 0.7 + t * 0.4), 0, true);
  b.slup(2.15, 0, -1.6, 1.35, 0.17, KOL.belka); for (let i = 0; i < 3; i++) b.drag([2.15, 1.2, -1.6], [2.35 + i * 0.12, 0.2, -1.1 - i * 0.45], 0.035, KOL.zelazo).kostka(2.4 + i * 0.12, 0.02, -1.05 - i * 0.45, 0.24, 0.14, 0.24, KOL.zelazo, i);
  b.rura([[2.25, 0, 0.55], [2.25, 0.2, 0.55]], [0.32, 0.42], 8, () => KOL.deska); for (let i = 0; i < 4; i++) b.kostka(2.15 + (i % 2) * 0.2, 0.16, 0.45 + (i >> 1) * 0.2, 0.22, 0.14, 0.16, razy(K.krew, 1 + i * 0.12), i);
  b.skrzynia(2.3, 1.75, 0.7, 0.3).drag([1.95, 0.6, 1.6], [2.65, 1.1, 1.9], 0.04, B.sznur);
  return b.flaga(-1.75, 2.2, 2.7, 1.9, 1.4, 0.9) as Budowla;
}

/** Na jakiej wysokości i jak daleko w przód trebusz ma oś, na której kiwa się ramię. */
export const OS_TREBUSZA = { x: 0.35, y: 3.55 };
/** Trebusz: dwa kozły na kamiennym kręgu, kołowrót i sterta głazów. Ramię jest osobno, bo się rusza. */
function trebusz(): Budowla {
  const b = new Budowla(709), { x: X, y: Y } = OS_TREBUSZA, n = 14;
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; b.blok(Math.cos(a) * 2.55, -0.35, Math.sin(a) * 2.4, 1.05, 0.55 + hash(i, 1, 709) * 0.08, 1.2, razy(KOL.kamien, 0.75 + hash(i, 2, 709) * 0.4), { kat: a }); } b.rura([[0, -0.3, 0], [0, 0.14, 0]], [2.3, 2.3], n, () => KOL.ciemnyKamien, 0, true);
  // Podwalina i dwa kozły spięte ryglami
  for (const z of [-1.1, 1.1]) {
    b.drag([-2.7, 0.32, z], [2.5, 0.32, z], 0.17, KOL.belka).drag([X - 1.75, 0.35, z], [X, Y + 0.05, z * 0.72], 0.17, KOL.belka).drag([X + 1.75, 0.35, z], [X, Y + 0.05, z * 0.72], 0.17, KOL.belka).drag([X, 0.35, z * 1.05], [X, Y, z * 0.74], 0.15, KOL.jasna);
    b.drag([X - 1.05, 1.55, z * 0.9], [X + 1.05, 1.55, z * 0.9], 0.1, KOL.deska).drag([X - 0.55, 2.55, z * 0.82], [X + 0.55, 2.55, z * 0.82], 0.09, KOL.deska).kostka(X, Y - 0.2, z * 0.74, 0.5, 0.45, 0.3, KOL.zelazo).daszek(X, Y + 0.25, z * 0.74, 0.22, 0.35, KOL.zelazo, 4);
    b.drag([X, 1.55, z * 0.95], [X, 0.4, z * 2.05], 0.1, KOL.deska).kostka(X, 0.05, z * 2.05, 0.55, 0.4, 0.4, KOL.belka);
  }
  for (const x of [-2.5, -0.9, 1.1, 2.3]) b.drag([x, 0.32, -1.25], [x, 0.32, 1.25], 0.13, KOL.belka); b.drag([X, Y, -0.95], [X, Y, 0.95], 0.13, KOL.zelazo);
  // Kołowrót z drążkami, którym ściąga się ramię, i koryto pod pocisk
  b.rura([[-2.15, 0.85, -1], [-2.15, 0.85, 1]], [0.2, 0.2], 8, () => KOL.jasna); for (const z of [-1.02, 1.02]) { b.slup(-2.15, 0.35, z, 0.75, 0.2, KOL.belka); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; b.drag([-2.15, 0.85, z * 1.12], [-2.15 + Math.cos(a) * 0.62, 0.85 + Math.sin(a) * 0.62, z * 1.12], 0.045, KOL.deska); } }
  b.blok(-0.55, 0.38, 0, 2.6, 0.1, 0.62, KOL.deska); for (const z of [-0.36, 0.36]) b.blok(-0.55, 0.44, z, 2.6, 0.2, 0.08, KOL.jasna);
  // Głazy ułożone w stos i dźwigar do ich toczenia
  const glaz = (x: number, y: number, z: number, r: number, nr: number): void => b.glaz([x, y, z], [r, r * 0.92, r], nr, (_n, _p, h) => razy(B.plaskowyz, 0.65 + h * 0.5), 1, 6);
  for (const [i, [x, z]] of ([[1.75, 1.95], [2.35, 1.65], [2.1, 2.45], [-1.7, -2.1], [-1.1, -2.35]] as const).entries()) glaz(x, 0.5, z, 0.36, 710 + i); glaz(2.05, 1.0, 2.0, 0.34, 716);
  b.drag([-2.05, 0.2, -1.8], [-0.7, 0.75, -2.5], 0.05, KOL.jasna);
  for (const z of [-0.86, 0.86]) b.czworo([X + 0.62, 1.35, z * 1.22], [X - 0.62, 1.35, z * 1.22], [X - 0.32, 2.45, z * 1.02], [X + 0.32, 2.45, z * 1.02], GRACZ, 1).czworo([X - 0.62, 1.35, z * 1.22], [X + 0.62, 1.35, z * 1.22], [X + 0.32, 2.45, z * 1.02], [X - 0.32, 2.45, z * 1.02], razy(GRACZ, 0.85), 1);
  return b.flaga(-2.75, 0, 1.95, 3.3, 1.5, 0.95) as Budowla;
}
/** Ramię trebusza z przeciwwagą: oś jest w środku układu, krótszy koniec z ciężarem z przodu. */
function trebuszRamie(): Budowla {
  const b = new Budowla(717);
  b.rura([[1.35, 0, 0], [0, 0, 0], [-2.2, 0, 0], [-3.75, 0, 0]], [0.24, 0.23, 0.15, 0.08], 6, (t) => razy(KOL.jasna, 0.8 + (t * 7 % 1) * 0.3), 0, true); for (const x of [0.75, 0, -0.8, -1.7]) b.blok(x, -0.24, 0, 0.12, 0.48, 0.5, KOL.zelazo);
  b.blok(1.3, -1.5, 0, 1.15, 1.3, 1.05, KOL.deska).blok(1.3, -0.24, 0, 0.95, 0.24, 0.85, KOL.kamien, { zwez: 0.75 }); for (const y of [-1.35, -0.5]) b.blok(1.3, y, 0, 1.22, 0.13, 1.12, KOL.zelazo); for (const z of [-0.45, 0.45]) b.drag([1.3, 0.05, z * 0.5], [1.3, -0.3, z], 0.07, KOL.zelazo);
  return b.drag([-3.7, 0, 0], [-2.9, -0.9, 0.12], 0.03, B.sznur).drag([-3.7, 0, 0], [-2.9, -0.9, -0.12], 0.03, B.sznur).blok(-2.85, -1.02, 0, 0.55, 0.1, 0.42, KOL.plotno) as Budowla;
}

/** Kantor: kamienny skarbiec z ladą pod pasiastą plandeką, a obok namiot i broń kompanii, która czeka na zapłatę. */
function kantor(): Budowla {
  const b = new Budowla(718);
  b.blok(-1.35, -0.3, -0.7, 2.7, 0.6, 3.3, KOL.kamien).blok(-1.35, 0.3, -0.7, 2.4, 2, 3, KOL.kamien).naroza(-1.35, 0.3, -0.7, 2.4, 1.9, KOL.kamien).dach(-1.35, 2.3, -0.7, 3.1, 1.5, 2.6, KOL.dachowka, { okap: 0.36, rzedy: 5, kat: Math.PI / 2, szczyt: KOL.tynk });
  // Okno z ladą, na niej waga, stosy monet i otwarta księga
  b.blok(-0.12, 1.05, -0.7, 0.06, 0.95, 1.9, KOL.dziura).blok(0.05, 0.9, -0.7, 0.62, 0.14, 2.3, KOL.jasna); for (const z of [-1.75, 0.35]) b.drag([0.28, 0.9, z], [-0.1, 0.4, z], 0.07, KOL.belka);
  for (let i = 0; i < 8; i++) { const z = -1.65 + (i % 4) * 0.2, x = 0.02 + (i >> 2) * 0.2, h = 0.08 + hash(i, 1, 718) * 0.26; b.rura([[x, 1.04, z], [x, 1.04 + h, z]], [0.08, 0.08], 7, () => razy(B.zloto, 1 + hash(i, 2, 718) * 0.5)); }
  b.blok(0.08, 1.05, -0.45, 0.3, 0.04, 0.5, K.kosc).blok(0.08, 1.1, -0.45, 0.28, 0.01, 0.03, B.atrament); b.slup(0.08, 1.04, 0.15, 0.6, 0.05, B.zloto).drag([0.08, 1.6, -0.12], [0.08, 1.66, 0.42], 0.03, B.zloto); for (const z of [-0.12, 0.42]) b.daszek(0.08, 1.32, z, 0.13, -0.06, B.zloto, 8, 0).drag([0.08, 1.62, z], [0.08, 1.34, z], 0.012, B.zloto);
  for (let i = 0; i < 6; i++) { const z0 = -2.1 + i * 0.47, z1 = z0 + 0.47, w = i % 2, k = w ? KOL.plotno : GRACZ, t = w ? 0 : 1; b.czworo([1.15, 1.95, z1], [1.15, 1.95, z0], [-0.1, 2.4, z0], [-0.1, 2.4, z1], k, t).czworo([-0.1, 2.36, z1], [-0.1, 2.36, z0], [1.15, 1.91, z0], [1.15, 1.91, z1], razy(k, 0.55), t).czworo([1.17, 1.66, z1], [1.17, 1.66, z0], [1.15, 1.95, z0], [1.15, 1.95, z1], razy(k, 0.85), t); }
  for (const z of [-2.05, 0.68]) b.slup(1.1, -0.1, z, 2.05, 0.11, KOL.belka);
  // Szyld: moneta większa od głowy
  b.drag([-1.35, 3.95, -0.7], [-1.35, 4.8, -0.7], 0.08, KOL.belka); b.rura([[-1.43, 5.15, -0.7], [-1.27, 5.15, -0.7]], [0.52, 0.52], 14, () => B.zloto, 0, true); for (const e of [-1, 1]) b.blok(-1.35 + e * 0.1, 4.95, -0.7, 0.04, 0.4, 0.1, razy(B.zloto, 0.45)).blok(-1.35 + e * 0.1, 5.1, -0.7, 0.04, 0.1, 0.4, razy(B.zloto, 0.45)); 
  // Namiot kompanii
  const X = -1.1, Z = 1.95, P = (u: number, y: number, w: number): V => [X + u, y, Z + w]; for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const u0 = -1.2 + i * 0.6, k = i % 2 ? KOL.plotno : razy(KOL.plotno, 0.78), q: V[] = [P(u0, 0, e * 0.85), P(u0 + 0.6, 0, e * 0.85), P(u0 + 0.6, 1.65, 0), P(u0, 1.65, 0)]; if (e > 0) b.czworo(q[0], q[1], q[2], q[3], k); else b.czworo(q[1], q[0], q[3], q[2], k); } b.szczyt(P(-1.2, 0, -0.85), P(-1.2, 0, 0.85), P(-1.2, 1.65, 0), razy(KOL.plotno, 0.7)).szczyt(P(1.15, 0, 0.85), P(1.15, 0, -0.85), P(1.15, 1.6, 0), KOL.dziura); b.drag(P(-1.3, 1.65, 0), P(1.35, 1.65, 0), 0.05, KOL.jasna);
  // Skrzynia z żołdem, stojak z bronią i zbroja na wieszaku
  b.blok(1.75, 0, -1.55, 0.7, 0.45, 0.95, KOL.deska).blok(1.75, 0.44, -1.55, 0.56, 0.08, 0.8, B.zloto).blok(1.42, 0.45, -1.55, 0.1, 0.5, 0.95, KOL.deska); for (const z of [-1.9, -1.2]) b.blok(1.75, -0.01, z, 0.74, 0.48, 0.08, KOL.zelazo);
  b.drag([1.1, 0, 1.35], [1.1, 1.05, 1.35], 0.07, KOL.belka).drag([1.1, 0, 2.55], [1.1, 1.05, 2.55], 0.07, KOL.belka).drag([1.1, 1, 1.2], [1.1, 1, 2.7], 0.06, KOL.deska); for (let i = 0; i < 5; i++) { const z = 1.4 + i * 0.26, h = i % 2 ? 1.65 : 2.15; b.drag([1.4, 0.05, z], [1.05, h, z], 0.04, i % 2 ? KOL.zelazo : KOL.jasna); if (!(i % 2)) b.daszek(1.05, h - 0.05, z, 0.08, 0.3, K.stal, 4, 0); }
  b.slup(2.15, 0, 0.35, 1.7, 0.1, KOL.belka).drag([2.15, 1.3, -0.05], [2.15, 1.3, 0.75], 0.05, KOL.belka); b.rura([[2.15, 0.6, 0.35], [2.15, 0.95, 0.35], [2.15, 1.28, 0.35], [2.15, 1.4, 0.35]], [0.24, 0.27, 0.34, 0.16], 8, (t) => razy(K.stal, 0.7 + t * 0.35)); b.rura([[2.15, 1.55, 0.35], [2.15, 1.72, 0.35], [2.15, 1.95, 0.35]], [0.19, 0.18, 0.03], 8, () => razy(K.stal, 0.9));
  return b.flaga(-2.5, 2.3, -0.7, 2.6, 1.5, 0.95) as Budowla;
}

/** Wrota we mgle: dwa pochylone kamienie starsze od wszystkich osad, między nimi mgła, a nad nią latarnie. Przechodzi się wzdłuż x. */
function wrota(): Budowla {
  const b = new Budowla(720);
  for (let i = 0; i < 9; i++) b.kostka(-1.6 + (i % 3) * 1.6 + hash(i, 1, 720) * 0.3, -0.25, -0.75 + Math.floor(i / 3) * 0.75, 1.35, 0.32 + hash(i, 2, 720) * 0.06, 0.68, razy(B.plaskowyz, 0.65 + hash(i, 3, 720) * 0.4), (hash(i, 4, 720) - 0.5) * 0.3);
  for (const e of [-1, 1]) {
    b.blok(0, -0.5, e * 1.62, 1.15, 1.8, 0.95, B.omszaly, { zwez: 0.93, kat: e * 0.06 }).blok(0, 1.3, e * 1.55, 1.02, 1.5, 0.84, B.plaskowyz, { zwez: 0.9, kat: -e * 0.08 }).blok(0, 2.8, e * 1.42, 0.92, 1.05, 0.78, razy(B.plaskowyz, 0.9), { zwez: 0.95 });
    // Runy wykute w kamieniu świecą z obu stron
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const y = 0.75 + i * 0.62, x = s * (0.56 - i * 0.022); b.blok(x, y, e * 1.55, 0.03, 0.36, 0.07, TURKUS, SWIECI).blok(x, y + 0.1 + (i % 2) * 0.12, e * (1.55 + (i % 2 ? 0.1 : -0.1)), 0.03, 0.07, 0.22, TURKUS, SWIECI); }
    // Latarnie na wysięgnikach
    b.drag([0, 3.6, e * 1.5], [0, 3.95, e * 2.15], 0.07, KOL.belka).drag([0, 3.92, e * 2.12], [0, 3.55, e * 2.12], 0.025, KOL.zelazo).blok(0, 3, e * 2.12, 0.36, 0.52, 0.36, TURKUS, SWIECI).daszek(0, 3.52, e * 2.12, 0.32, 0.24, KOL.zelazo, 4).blok(0, 2.92, e * 2.12, 0.42, 0.09, 0.42, KOL.zelazo);
    for (let i = 0; i < 4; i++) b.karta([(hash(i, e + 3, 721) - 0.5) * 1.5, 0, e * (2.1 + hash(i, e + 5, 721) * 0.3)], 0.6, 0.45, T.trawa, [0, 1, 0.1], hex('#4e5a3c'), 3, true);
    b.kostka(e * 0.9, -0.15, e * 1.95, 0.7, 0.55, 0.55, razy(B.omszaly, 0.85), e);
  }
  b.blok(0, 3.8, 0, 1.15, 0.7, 4.1, B.plaskowyz, { kat: 0.03, zwez: 0.94 }).blok(0, 4.5, 0.1, 0.8, 0.3, 2.6, B.omszaly, { zwez: 0.7 });
  for (const s of [-1, 1]) { b.blok(s * 0.6, 3.95, 0, 0.03, 0.34, 0.34, TURKUS, { tryb: 2, kat: 0 }); b.proporzec(s * 0.55, 3.75, 0.86, 0.42, 0.95, s > 0 ? 0 : Math.PI).proporzec(s * 0.55, 3.75, -0.86, 0.42, 0.95, s > 0 ? 0 : Math.PI); }
  // Cienkie smugi światła, które widać w przejściu
  for (let i = 0; i < 9; i++) { const z = -1.02 + i * 0.255, h = 3 + hash(i, 5, 720) * 0.7, k = razy(TURKUS, 0.1 + hash(i, 6, 720) * 0.16); for (const s of [-1, 1]) b.czworo([0, 0.05, z - s * 0.13], [0, 0.05, z + s * 0.13], [0, h, z + s * 0.1], [0, h, z - s * 0.1], k, 2); }
  return b;
}

const glazTrebusza = (): Budowla => { const b = new Budowla(722); b.glaz([0, 0, 0], [0.6, 0.54, 0.6], 723, (_n, _p, h) => razy(B.plaskowyz, 0.7 + h * 0.5), 1, 6); return b; };
/** Garniec ze smołą w locie: ogień i dym ciągną się za nim osobno. */
const garniec = (): Budowla => { const b = new Budowla(724); b.glaz([0, 0, 0], [0.34, 0.34, 0.34], 725, () => B.smola, 1, 3); return b.blok(-0.2, 0.05, 0, 0.36, 0.36, 0.36, OGIEN, { tryb: 2, kat: 0.6 }) as Budowla; };

Object.assign(MODELE, { g_zagroda: zagroda, g_szyb: szyb, g_smolarnia: smolarnia, g_klatki: klatki, g_trebusz: trebusz, g_kantor: kantor, g_wrota: wrota, trebuszRamie, glaz: glazTrebusza, smola: garniec } satisfies Record<string, () => Bryla>);
Object.assign(DYM, { g_smolarnia: [[-1.25, 3, -0.85], [-1.5, 1.9, 1.75]] } satisfies Record<string, V[]>);
