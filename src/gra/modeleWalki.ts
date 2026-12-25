// Wszystko, co służy do walki, a nie chodzi: wieże, mury, legowiska, trofea i zgliszcza. Przód każdego modelu to +x.
import { hex, type Bryla } from '../mapa/bryly';
import { T } from '../mapa/duszki';
import { hash } from '../mapa/szum';
import { Budowla, GRACZ, KOL, MODELE, OGIEN, ZAR, razy } from './modele';
import type { V } from '../mapa/bryly';
import { FIGURKI_LUDOW } from './modeleLudow';
import { FIGURKI_WOJSKA, K, OKO, S, SWIECI, UPIORNE, oczy } from './modeleWojska';
import { JEDNOSTEK, type Boss, type Jednostka, type Ktokolwiek } from './zasady';

// ───────── Obrona osad ─────────
/** Wieża łucznicza: z bali w Osadzie, z kamienia w Grodzie. */
/** Zwykła wieża ma na górze dach; ulepszona zamiast niego wielką kuszę albo oszkloną latarnię na dodatkowym piętrze. */
export function wieza(p: 1 | 2, gora: 'dach' | 'balista' | 'latarnia' = 'dach'): Budowla {
  const b = new Budowla(20 + p), kam = p === 2, H = kam ? 6 : 5;
  if (kam) {
    b.blok(0, -0.4, 0, 3.1, 1.4, 3.1, KOL.ciemnyKamien, { zwez: 0.92 });
    for (let i = 0; i < 6; i++) b.blok(0, 0.9 + i * 0.85, 0, 2.62 - i * 0.04, 0.85, 2.62 - i * 0.04, razy(KOL.kamien, 0.8 + hash(i, 1, 22) * 0.4));
    b.naroza(0, 0.95, 0, 2.55, 4.9).kostka(0, 0.92, 0, 2.86, 0.18, 2.86, razy(KOL.kamien, 1.25)).wsporniki(0, H, 0, 2.42, 4, razy(KOL.kamien, 1.1));
    for (const k of [Math.PI / 2, -Math.PI / 2, Math.PI]) b.kostka(Math.cos(k) * 1.27, 3, Math.sin(k) * 1.27, 0.08, 1.1, 0.5, razy(KOL.kamien, 1.3), k).blok(Math.cos(k) * 1.3, 3.12, Math.sin(k) * 1.3, 0.09, 0.85, 0.13, KOL.dziura, { kat: k });
  } else {
    b.blok(0, -0.4, 0, 2.7, 0.9, 2.7, KOL.kamien, { zwez: 0.94 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.drag([x * 1.12, 0.3, z * 1.12], [x * 0.95, H, z * 0.95], 0.2, KOL.belka);
    b.bale(0, 0.5, 0, 1.9, 2, 1.9, KOL.deska);
    for (const e of [-1, 1]) b.drag([-1, 2.6, e], [0.95, 4.8, e], 0.09, KOL.deska).drag([1, 2.6, e], [-0.95, 4.8, e], 0.09, KOL.deska).drag([e, 2.6, -1], [e, 4.8, 0.95], 0.09, KOL.deska).drag([e, 2.6, 1], [e, 4.8, -0.95], 0.09, KOL.deska);
  }
  b.drzwi(kam ? 1.33 : 0.98, kam ? 0.6 : 0.5, 0, 0.75, 1.3, 0);
  // pomost z blankami i dach
  b.blok(0, H, 0, 3.3, 0.26, 3.3, KOL.belka);
  for (let s = 0; s < 4; s++) for (let i = -1; i < 2; i++) { const k = (s * Math.PI) / 2; b.blok(Math.cos(k) * 1.5 - Math.sin(k) * i * 1.05, H + 0.26, Math.sin(k) * 1.5 + Math.cos(k) * i * 1.05, 0.24, i ? 0.95 : 0.55, 0.78, kam ? razy(KOL.kamien, 1.1) : KOL.deska, { kat: k }); if (kam) b.kostka(Math.cos(k) * 1.5 - Math.sin(k) * i * 1.05, H + 1.04, Math.sin(k) * 1.5 + Math.cos(k) * i * 1.05, 0.34, 0.1, i ? 1.02 : 0.64, razy(KOL.kamien, 1.35), k); }
  if (gora === 'balista') {
    // Łoże na obrotnicy, łuk z rogu i ścięgien, cięciwa naciągnięta do końca i bełt gotowy do strzału
    const y = H + 1.35, luk: V[] = [[0.35, y + 0.12, 0], [0.72, y + 0.14, 0.75], [0.42, y + 0.12, 1.45], [0.05, y + 0.1, 1.85]];
    b.rura([[0, H + 0.26, 0], [0, H + 0.62, 0]], [0.85, 0.7], 8, () => KOL.belka, 0, true); b.slup(0, H + 0.6, 0, 0.75, 0.42, KOL.belka).drag([-0.75, H + 0.62, 0.35], [0, y, 0.1], 0.09, KOL.deska).drag([-0.75, H + 0.62, -0.35], [0, y, -0.1], 0.09, KOL.deska);
    b.blok(-0.35, y - 0.06, 0, 3.1, 0.24, 0.4, KOL.jasna).blok(-0.35, y + 0.18, 0.17, 3, 0.08, 0.08, KOL.deska).blok(-0.35, y + 0.18, -0.17, 3, 0.08, 0.08, KOL.deska).blok(0.45, y - 0.12, 0, 0.5, 0.46, 0.75, KOL.zelazo);
    for (const e of [1, -1]) { b.rura(luk.map((q) => [q[0], q[1], q[2] * e] as V), [0.15, 0.13, 0.1, 0.05], 6, (t) => razy(K.kosc, 1.05 - t * 0.4)); b.drag([0.05, y + 0.12, 1.83 * e], [-1.25, y + 0.24, 0], 0.03, KOL.plotno); }
    b.drag([-1.2, y + 0.25, 0], [1.35, y + 0.25, 0], 0.055, KOL.deska).daszek(1.33, y + 0.13, 0, 0.12, 0.26, K.ostrze, 4, 0).blok(-1.05, y + 0.18, 0, 0.42, 0.2, 0.05, GRACZ, S);
    b.kolo(-1.45, y + 0.02, 0.36, 0.34).drag([-1.45, y + 0.02, -0.4], [-1.45, y + 0.02, 0.4], 0.07, KOL.belka);
    // Zapas bełtów i chorągiew z tyłu, żeby nie zasłaniały strzału
    for (let i = 0; i < 4; i++) b.drag([-1.15 + i * 0.1, H + 0.3, 1.05], [-1.3 + i * 0.12, H + 1.55, 1.2], 0.04, KOL.jasna);
    return b.proporzec(1.62, H + 0.1, 0, 0.8, 1.5, 0).flaga(-1.3, H + 0.3, -1.3, 1.9, 1.4, 0.8) as Budowla;
  }
  if (gora === 'latarnia') {
    // Dodatkowe piętro, a na nim ogień za szybami, który widać z drugiego końca doliny
    const y = H + 0.26, h = 1.7, t = y + h;
    b.blok(0, y, 0, 1.9, h, 1.9, kam ? KOL.kamien : KOL.deska); if (kam) b.naroza(0, y, 0, 1.9, h); else for (const x of [-1, 1]) for (const z of [-1, 1]) b.slup(x * 0.92, y, z * 0.92, h, 0.24, KOL.belka);
    for (const k of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) b.okno(Math.cos(k) * 0.96, y + 0.55, Math.sin(k) * 0.96, 0.3, 0.7, k);
    b.blok(0, t, 0, 2.5, 0.2, 2.5, KOL.belka); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; b.slup(Math.cos(a) * 1.2, t + 0.2, Math.sin(a) * 1.2, 0.45, 0.06, KOL.zelazo); const d = ((i + 1) / 12) * 6.283; b.drag([Math.cos(a) * 1.2, t + 0.62, Math.sin(a) * 1.2], [Math.cos(d) * 1.2, t + 0.62, Math.sin(d) * 1.2], 0.035, KOL.zelazo); }
    b.rura([[0, t + 0.2, 0], [0, t + 1.5, 0]], [0.72, 0.72], 8, () => razy(OGIEN, 0.85), 2, true); b.daszek(0, t + 0.25, 0, 0.4, 1.1, [1.6, 0.75, 0.2], 6, 0.3, 2);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; b.slup(Math.cos(a) * 0.76, t + 0.2, Math.sin(a) * 0.76, 1.35, 0.09, KOL.zelazo); }
    b.daszek(0, t + 1.55, 0, 1.3, 1.5, kam ? KOL.dachowka : KOL.gont, 8, 0);
    return b.proporzec(1.62, H + 0.1, 0, 0.8, 1.5, 0).flaga(-1.25, H + 0.3, -1.25, 1.7, 1.2, 0.7) as Budowla;
  }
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
  for (const z of [-0.55, 0, 0.55]) b.kostka(0.5, 2.62, z, 0.2, 0.3, 0.2, razy(KOL.kamien, 1.1));
  if (nr % 3 === 1) b.blok(0.62, -1.5, 0.4, 0.6, 3.6, 0.6, razy(KOL.kamien, 0.95), { zwez: 0.65 });
  return b.blok(0.32, 3.04, -0.42, 0.36, 0.62, 0.72, razy(KOL.kamien, 0.95 + hash(nr, 1, 41) * 0.25)).kostka(0.32, 3.66, -0.42, 0.46, 0.1, 0.82, razy(KOL.kamien, 1.35));
}
/** Baszta w kamiennym murze. */
function baszta(): Budowla {
  const b = new Budowla(45);
  for (let i = 0; i < 6; i++) b.blok(0, -1.5 + i * 1.02, 0, 2.1 - i * 0.03, 1.02, 2.1 - i * 0.03, razy(KOL.kamien, 0.75 + hash(i, 1, 45) * 0.45));
  b.blok(0, 4.6, 0, 2.5, 0.22, 2.5, KOL.belka).daszek(0, 4.8, 0, 1.9, 1.5, KOL.dachowka).okno(1.05, 2.8, 0, 0.26, 0.7, 0);
  return b.naroza(0, 0, 0, 2, 4.5).wsporniki(0, 4.6, 0, 1.95, 3, razy(KOL.kamien, 1.1)) as Budowla;
}
/** Resztki wyłomu: przewrócone pale albo rumosz. */
const wylom = (kam: boolean): Budowla => {
  const b = new Budowla(46);
  for (let i = 0; i < 5; i++) { const z = -0.7 + i * 0.35, a = hash(i, 1, 46) * 3; if (kam) b.blok((hash(i, 2, 46) - 0.5) * 1.6, -0.3, z, 0.6, 0.45 + hash(i, 3, 46) * 0.5, 0.55, razy(KOL.kamien, 0.7 + hash(i, 4, 46) * 0.5), { kat: a }); else b.drag([-0.6 + hash(i, 2, 46), 0, z], [0.9 + hash(i, 3, 46), 0.25 + hash(i, 4, 46) * 0.6, z + Math.cos(a) * 0.7], 0.15, razy(KOL.deska, 0.5 + hash(i, 5, 46) * 0.4)); }
  return b;
};
/** Paliki ze sznurem: tędy pobiegnie mur, który dopiero się buduje. */
const palik = (): Budowla => new Budowla(48).blok(0, -0.7, 0, 0.16, 1.55, 0.16, KOL.deska).blok(0, 0.72, 0, 0.2, 0.12, 0.2, GRACZ).drag([0, 0.72, -0.8], [0, 0.6, -0.4], 0.035, KOL.plotno).drag([0, 0.6, -0.4], [0, 0.72, 0], 0.035, KOL.plotno).drag([0, 0.72, 0], [0, 0.6, 0.4], 0.035, KOL.plotno).drag([0, 0.6, 0.4], [0, 0.72, 0.8], 0.035, KOL.plotno) as Budowla;
/** Brama po wyłamaniu: jeden słup przechylony, belka na ziemi i skrzydło, które wypadło z zawiasów. */
function wylamana(kam: boolean): Budowla {
  const b = new Budowla(49), k = kam ? KOL.kamien : KOL.belka, g = kam ? 1.25 : 0.55;
  b.blok(0, -1.4, -1.9, g, kam ? 3.6 : 4, g, k).blok(0, -1.4, 1.9, g, kam ? 2.5 : 2.4, g, k);
  b.drag([0.1, kam ? 2 : 2.4, -1.7], [0.7, 0.1, 1.5], 0.2, KOL.belka).blok(-1.3, 0.02, 0.5, 2, 0.16, 1.5, KOL.deska, { kat: 0.4 }).blok(1.1, 0.05, -0.8, 1.2, 0.16, 1.4, KOL.deska, { kat: 1.1 });
  for (let i = 0; i < 6; i++) { const x = (hash(i, 1, 49) - 0.5) * 2.4, z = (hash(i, 2, 49) - 0.5) * 3.4; if (kam) b.blok(x, -0.25, z, 0.55, 0.4 + hash(i, 3, 49) * 0.4, 0.5, razy(KOL.kamien, 0.7 + hash(i, 4, 49) * 0.5), { kat: i }); else b.drag([x, 0.08, z], [x + 0.8, 0.12, z + (hash(i, 3, 49) - 0.5) * 1.6], 0.1, razy(KOL.deska, 0.6 + hash(i, 5, 49) * 0.4)); }
  return b;
}
/** Brama nad drogą, która wychodzi z osady. Gdy wróg stoi pod murem, skrzydła są zamknięte i zaparte belką. */
function brama(kam: boolean, zamknieta = false): Budowla {
  const b = new Budowla(47), k = kam ? KOL.kamien : KOL.belka, g = kam ? 1.25 : 0.55, H = kam ? 4.2 : 3.4;
  for (const z of [-1.9, 1.9]) { b.blok(0, -1.4, z, g, H + 1.4, g, k); if (kam) b.daszek(0, H, z, 1.05, 1, KOL.dachowka); else b.daszek(0, H, z, 0.4, 0.5, KOL.deska); }
  b.blok(0, H - 1, 0, g * 0.8, 0.5, 3.4, KOL.belka).blok(0, H - 0.5, 0, g * 0.95, 0.28, 3.8, KOL.deska);
  if (zamknieta) { for (const z of [-1, 1]) { b.blok(0, -0.3, z * 0.82, 0.2, 2.7, 1.6, razy(KOL.deska, z > 0 ? 1 : 0.88)); for (const y of [0.35, 1.7]) b.kostka(0.13, y, z * 0.82, 0.08, 0.16, 1.5, KOL.dziura); } b.drag([-0.25, 1.1, -1.7], [-0.25, 1.1, 1.7], 0.13, KOL.belka); }
  else for (const z of [-1, 1]) b.blok(-0.9, 0, z * 1.55, 1.7, 2.1, 0.16, KOL.deska, { kat: z * 0.25 });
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
/** Bełt balisty: dłuższy i grubszy, z pierzem w barwie gracza. */
const belt = (): Budowla => new Budowla(97).drag([-0.9, 0, 0], [0.8, 0, 0], 0.075, KOL.deska).blok(0.95, -0.12, 0, 0.42, 0.24, 0.2, K.ostrze, { zwez: 0.5 }).blok(-0.75, -0.14, 0, 0.42, 0.28, 0.05, GRACZ, S).blok(-0.75, -0.025, 0, 0.42, 0.05, 0.28, GRACZ, S) as Budowla;
/** Co zostaje po poległym: tarcza i złamana włócznia. */
const slad = (): Budowla => new Budowla(96).blok(0, 0.02, 0, 0.62, 0.08, 0.55, GRACZ, { ...S, kat: 0.5 }).blok(0, 0.1, 0, 0.14, 0.05, 0.14, K.stal).drag([-0.6, 0.06, 0.45], [0.5, 0.09, 0.6], 0.04, KOL.jasna) as Budowla;

/** Pocisk katapulty. */
const pocisk = (): Budowla => { const b = new Budowla(9); b.glaz([0, 0, 0], [0.34, 0.3, 0.34], 9, () => K.skala, 1, 5); return b; };

const FIGURKI: Record<Ktokolwiek, () => Bryla> = { ...FIGURKI_WOJSKA, ...FIGURKI_LUDOW };
export const WALCZACY = Object.keys(FIGURKI) as Ktokolwiek[];
/** Skala na mapie i promień miejsca, które zajmuje w szyku. Bossy są większe od domów. */
export const ROZMIAR: Partial<Record<Ktokolwiek, { skala: number; r: number }>> = { taran: { skala: 1.1, r: 1.5 }, katapulta: { skala: 1.1, r: 1.5 }, turBojowy: { skala: 1.15, r: 1.05 }, wilkOswojony: { skala: 1.2, r: 0.75 }, utopiecOswojony: { skala: 1.2, r: 0.7 }, ghulOswojony: { skala: 1.2, r: 0.75 }, konny: { skala: 1.15, r: 0.95 }, mlotnik: { skala: 1.2, r: 0.75 }, mglarz: { skala: 1.2, r: 0.6 }, leszy: { skala: 1.25, r: 1.7 }, gryf: { skala: 1.25, r: 2 }, zmora: { skala: 1.7, r: 2.2 }, kosciej: { skala: 1.75, r: 2.2 }, zmij: { skala: 1.6, r: 3.2 } };
export const TROFEUM: Record<Boss, string> = { zmora: 'calun', kosciej: 'miecz', zmij: 'luska' };
export const jestJednostka = (k: Ktokolwiek): k is Jednostka => (JEDNOSTEK as Ktokolwiek[]).includes(k);
Object.assign(MODELE, {
  ...FIGURKI, wieza1: () => wieza(1), wieza2: () => wieza(2), baszta, brama1: () => brama(false), brama2: () => brama(true), bramaZ1: () => brama(false, true), bramaZ2: () => brama(true, true), bramaR1: () => wylamana(false), bramaR2: () => wylamana(true), palik, wylom1: () => wylom(false), wylom2: () => wylom(true),
  mur1_0: () => palisada(0), mur1_1: () => palisada(1), mur1_2: () => palisada(2), mur2_0: () => murowany(0), mur2_1: () => murowany(1), mur2_2: () => murowany(2),
  l_wilki0: () => wilki(false), l_wilki1: () => wilki(true), l_utopce0: () => utopce(false), l_utopce1: () => utopce(true), l_ghule0: () => ghule(false), l_ghule1: () => ghule(true),
  l_leszy0: () => ostoja(false), l_leszy1: () => ostoja(true), l_gryf0: () => gniazdo(false), l_gryf1: () => gniazdo(true), posterunek0: () => posterunek(false), posterunek1: () => posterunek(true),
  calun, miecz, luska, zgliszcza, strzala, belt, slad, pocisk,
} satisfies Record<string, () => Bryla>);
