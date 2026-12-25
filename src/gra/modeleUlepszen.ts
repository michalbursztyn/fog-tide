// Ulepszone budynki: każdy z osiemnastu poznaje się z daleka po jednej dużej rzeczy, której zwykły nie ma.
import { hex, type Bryla, type V } from '../mapa/bryly';
import { hash } from '../mapa/szum';
import { Cialo, biodro, kopytne } from './modeleCialo';
import { Budowla, DYM, GRACZ, KOL, MODELE, OGIEN, ZAR, kram, mlyn, pole, razy } from './modele';
import { NOGI_ZWIERZAT } from './modeleLokacji';
import { wieza } from './modeleWalki';
import type { Ulepszenie } from './zasady';

const K = { deski: hex('#a07f52'), trociny: hex('#b39a63'), mech: hex('#4d5b2f'), mech2: hex('#5e6b38'), cios: hex('#8d8778'), wapno: hex('#c3bcaa'), stal: hex('#a9afb3'), siano: hex('#8f7d45'), chleb: hex('#8a5a2c'), glina: hex('#8a5f43'), sadzonka: hex('#31452c'), rog: hex('#b8a987') };
const S2 = { tryb: 2 };

// ───────── Drobiazgi ─────────
/** Równy stos desek ułożonych wzdłuż `kat`. */
function deski(b: Budowla, x: number, z: number, L: number, w: number, h: number, kat = 0): Budowla {
  const n = Math.max(1, Math.round(h / 0.16));
  for (let i = 0; i < n; i++) b.blok(x, i * 0.17, z, L * (0.94 + hash(i, 1, 501) * 0.08), 0.13, w, razy(K.deski, 0.8 + hash(i, 2, 501) * 0.45), { kat });
  return b;
}
/** Tarcza strzelnicza na trzech nogach, przodem do `kat`; tkwią w niej strzały. */
function tarcza(b: Budowla, x: number, z: number, kat: number, r = 0.62, strzal = 2): Budowla {
  const c = Math.cos(kat), s = Math.sin(kat), P = (o: number, v: number, u: number): V => [x + c * o - s * u, v, z + s * o + c * u], y = r + 0.45;
  for (const u of [-0.45, 0.45]) b.drag(P(0.12, 0, u), P(-0.1, y + r, u * 0.3), 0.055, KOL.belka);
  b.drag(P(-0.85, 0, 0), P(-0.1, y + r * 0.6, 0), 0.055, KOL.belka);
  b.rura([P(-0.12, y, 0), P(0.08, y, 0)], [r, r], 10, () => KOL.slomka);
  for (const [k, barwa, o] of [[0.98, KOL.slomka, 0.09], [0.7, K.wapno, 0.1], [0.44, hex('#8a3426'), 0.11], [0.18, K.wapno, 0.12]] as [number, V, number][]) for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832, d = ((i + 1) / 10) * 6.2832; b.tri(P(o, y, 0), P(o, y + Math.cos(d) * r * k, Math.sin(d) * r * k), P(o, y + Math.cos(a) * r * k, Math.sin(a) * r * k), barwa); }
  for (let i = 0; i < strzal; i++) { const u = (hash(i, x * 9 + 20, 502) - 0.5) * r, v = y + (hash(i, z * 9 + 20, 503) - 0.5) * r; b.drag(P(0.1, v, u), P(0.72, v + 0.05, u), 0.024, KOL.jasna).blok(...P(0.66, v, u), 0.16, 0.1, 0.03, K.wapno, { kat }); }
  return b;
}
/** Wóz pod plandeką w barwie gracza. */
function woz(b: Budowla, x: number, z: number, kat: number): Budowla {
  const c = Math.cos(kat), s = Math.sin(kat), P = (u: number, v: number, w: number): V => [x + u * c - w * s, v, z + u * s + w * c];
  b.blok(x, 0.5, z, 2.1, 0.14, 1.05, KOL.deska, { kat });
  for (const e of [-1, 1]) { const q = P(0, 0, e * 0.5); b.blok(q[0], 0.62, q[2], 2.1, 0.32, 0.08, KOL.jasna, { kat }); for (const u of [-0.65, 0.65]) { const k = P(u, 0, e * 0.66); b.kolo(k[0], 0.42, k[2], 0.42, kat); } }
  const n = 5, luk = (i: number, u: number): V => { const a = (i / n) * Math.PI; return P(u, 0.85 + Math.sin(a) * 0.85, Math.cos(a) * 0.55); };
  for (let i = 0; i < n; i++) for (const [u0, u1, t] of [[-0.95, -0.2, 1], [-0.2, 0.2, 0], [0.2, 0.95, 1]] as const) { const kol = t ? razy(KOL.plotno, 0.85 + (i % 2) * 0.2) : razy(GRACZ, 0.85 + (i % 2) * 0.2); b.czworo(luk(i, u1), luk(i, u0), luk(i + 1, u0), luk(i + 1, u1), kol, t ? 0 : 1); }
  for (const e of [-1, 1]) b.drag(P(1, 0.5, e * 0.25), P(2.1, 0.32, e * 0.2), 0.05, KOL.belka);
  return b;
}
/** Równo ociosane bloki w stercie. */
function ciosy(b: Budowla, x: number, z: number, kat: number, rzedy: number): Budowla {
  const c = Math.cos(kat), s = Math.sin(kat);
  for (let r = 0; r < rzedy; r++) for (let i = 0; i < rzedy - r; i++) { const u = (i - (rzedy - r - 1) / 2) * 0.74; b.kostka(x + u * c, r * 0.44, z + u * s, 0.68, 0.42, 0.62, razy(K.cios, 0.85 + hash(i, r, 504) * 0.4), kat); }
  return b;
}

// ───────── Chata ─────────
/** Długi dom: zamiast jednej izby cała hala, z poddaszem, dwoma kominami i wejściem pod daszkiem. */
function dlugiDom(p: number, s: number, biala: boolean): Budowla {
  const b = new Budowla(s + 300), sciana = biala ? K.wapno : s % 2 ? KOL.deska : KOL.jasna, gora = biala ? razy(K.wapno, 1.08) : KOL.tynk, L = 4.6, W = 3.1;
  if (p < 2) {
    b.blok(-0.1, -0.3, 0, W + 0.2, 0.55, L + 0.1, KOL.kamien).bale(-0.1, 0.25, 0, W, 1.75, L - 0.1, sciana);
    b.dach(-0.1, 2, 0, L, 2.5, W, KOL.strzecha, { okap: 0.38, rzedy: 7, kat: Math.PI / 2, ruina: 0.1, szczyt: biala ? K.wapno : KOL.belka });
    // Lukarna nad wejściem i daszek na słupach
    b.blok(1, 2.35, 0, 1.3, 0.8, 1.25, sciana).dach(0.85, 3.15, 0, 1.7, 0.8, 1.3, KOL.strzecha, { okap: 0.2, rzedy: 3, szczyt: KOL.belka }).okno(1.66, 2.5, 0, 0.5, 0.45, 0);
    b.drzwi(1.46, 0.25, 0, 0.9, 1.3, 0);
    for (const z of [-0.75, 0.75]) b.slup(2.15, 0, z, 1.75, 0.14, KOL.belka);
    b.czworo([1.4, 2.05, 0.95], [2.35, 1.7, 0.95], [2.35, 1.7, -0.95], [1.4, 2.05, -0.95], KOL.strzecha).czworo([1.4, 2, -0.95], [2.35, 1.65, -0.95], [2.35, 1.65, 0.95], [1.4, 2, 0.95], razy(KOL.strzecha, 0.5));
    for (const z of [-1.55, 1.55]) b.okno(1.46, 0.95, z, 0.45, 0.45, 0).okno(-1.66, 0.95, z, 0.45, 0.45, Math.PI);
    b.okno(-0.1, 0.95, 2.27, 0.5, 0.45, Math.PI / 2).okno(-0.1, 0.95, -2.27, 0.5, 0.45, -Math.PI / 2);
    for (const z of [-1.3, 1.3]) b.komin(-0.7, 2.7, z, 2, 0.46);
    return b;
  }
  b.blok(-0.1, -0.3, 0, W, 2, L, KOL.kamien).blok(-0.1, 1.7, 0, W + 0.3, 1.8, L + 0.1, gora);
  for (const y of [1.6, 3.4]) b.blok(-0.1, y, 0, W + 0.42, 0.2, L + 0.22, KOL.belka);
  for (const e of [-1, 1]) { for (let i = -2; i <= 2; i++) b.blok(-0.1 + e * (W / 2 + 0.17), 1.7, i * (L / 4), 0.1, 1.8, 0.18, KOL.belka); for (const u of [-1, 0, 1]) b.blok(-0.1 + u * (W / 2 + 0.05), 1.7, e * (L / 2 + 0.07), 0.18, 1.8, 0.1, KOL.belka); }
  b.dach(-0.1, 3.5, 0, L + 0.1, 2.3, W + 0.3, s % 3 ? KOL.dachowka : KOL.gont, { okap: 0.32, rzedy: 7, kat: Math.PI / 2, szczyt: KOL.tynk });
  b.blok(1.05, 3.75, 0, 1.3, 0.85, 1.3, gora).dach(0.9, 4.6, 0, 1.7, 0.85, 1.35, s % 3 ? KOL.dachowka : KOL.gont, { okap: 0.2, rzedy: 3, szczyt: KOL.tynk }).okno(1.71, 3.95, 0, 0.5, 0.5, 0);
  b.drzwi(1.46, 0, 0, 0.95, 1.4, 0);
  for (const z of [-1.55, 1.55]) b.okno(1.46, 0.6, z, 0.45, 0.5, 0);
  for (const z of [-1.7, -0.6, 0.6, 1.7]) b.okno(1.63, 2.2, z, 0.45, 0.6, 0).okno(-1.83, 2.2, z, 0.45, 0.6, Math.PI);
  for (const z of [-1.35, 1.35]) b.komin(-0.75, 4.3, z, 2, 0.5);
  return b;
}
/** Dom strażników: wysunięte piętro ze strzelnicami, tarcze na ścianach, ostrokół od przodu i kosz czatownika na dachu. */
function straznicy(p: number, s: number, biala: boolean): Budowla {
  const b = new Budowla(s + 330), y1 = 1.7, h = 1.35, kam = p === 2, dol = biala ? K.wapno : KOL.deska;
  if (kam) b.blok(0, -0.3, 0, 3.4, y1 + 0.3, 2.9, KOL.kamien); else b.blok(0, -0.3, 0, 3.5, 0.55, 3, KOL.kamien).bale(0, 0.25, 0, 3.3, y1 - 0.25, 2.8, dol);
  b.blok(0, y1, 0, 4.1, h, 3.6, kam ? KOL.deska : KOL.belka).blok(0, y1 - 0.1, 0, 4.2, 0.2, 3.7, KOL.belka).blok(0, y1 + h - 0.1, 0, 4.2, 0.18, 3.7, KOL.belka);
  for (const e of [-1, 1]) for (const u of [-1.2, 0, 1.2]) b.drag([u, y1 - 0.75, e * 1.4], [u, y1, e * 1.8], 0.09, KOL.belka).drag([e * 1.65, y1 - 0.75, u], [e * 2.05, y1, u], 0.09, KOL.belka);
  // Wąskie strzelnice dookoła, a między nimi tarcze w barwie gracza
  const wokol = (o: number, v: number, u: number, k: number): V => [Math.cos(k) * o - Math.sin(k) * u, v, Math.sin(k) * o + Math.cos(k) * u];
  for (let i = 0; i < 4; i++) {
    const k = (i * Math.PI) / 2, o = i % 2 ? 1.8 : 2.05;
    for (const u of [-1.15, 0, 1.15]) { const q = wokol(o, y1 + 0.42, u, k); b.blok(q[0], q[1] - 0.06, q[2], 0.08, 0.72, 0.42, KOL.jasna, { kat: k }).blok(q[0] + Math.cos(k) * 0.03, q[1], q[2] + Math.sin(k) * 0.03, 0.08, 0.6, 0.17, KOL.dziura, { kat: k }); }
    for (const u of [-0.58, 0.58]) for (let t = 0; t < 7; t++) { const a = (t / 7) * 6.2832, d = ((t + 1) / 7) * 6.2832, r = 0.3, y = y1 + 0.7; b.tri(wokol(o + 0.12, y, u, k), wokol(o + 0.06, y + Math.cos(d) * r, u + Math.sin(d) * r, k), wokol(o + 0.06, y + Math.cos(a) * r, u + Math.sin(a) * r, k), t % 2 ? GRACZ : razy(GRACZ, 0.55), 1); }
  }
  b.dach(0, y1 + h, 0, 4.1, 1.35, 3.6, kam ? KOL.dachowka : KOL.gont, { okap: 0.25, rzedy: 4, szczyt: KOL.belka });
  // Kosz czatownika na kalenicy
  b.blok(-0.6, y1 + h + 0.9, 0, 1.25, 0.75, 1.25, KOL.deska); for (const x of [-1, 1]) for (const z of [-1, 1]) b.slup(-0.6 + x * 0.52, y1 + h + 1.6, z * 0.52, 0.95, 0.12, KOL.belka);
  b.daszek(-0.6, y1 + h + 2.5, 0, 1.1, 0.8, kam ? KOL.dachowka : KOL.gont).blok(-0.6, y1 + h + 1.65, 0, 0.24, 0.3, 0.24, OGIEN, S2);
  b.drzwi(kam ? 1.72 : 1.67, kam ? 0 : 0.25, 0, 0.8, 1.2, 0);
  for (const z of [-1.9, -1.45, -1, 1, 1.45, 1.9]) b.drag([1.95, -0.1, z], [2.6, 1.05, z], 0.09, razy(KOL.jasna, 0.8 + hash(z * 7 + 20, 1, 505) * 0.4));
  b.drag([2.2, 0.38, -2.1], [2.2, 0.38, -0.85], 0.06, KOL.belka).drag([2.2, 0.38, 0.85], [2.2, 0.38, 2.1], 0.06, KOL.belka);
  return b.flaga(-0.6, y1 + h + 3.2, 0, 0.7, 1.1, 0.65) as Budowla;
}

// ───────── Drwal ─────────
/** Tartak: kłoda na torze, rama z piłą poruszana kołem deptakowym, stosy jasnych desek i kopiec trocin. */
function tartak(p: number): Budowla {
  const b = new Budowla(510);
  b.dach(-0.4, 2.7, 0.2, 4.3, 1.1, 2.5, p === 2 ? KOL.dachowka : KOL.gont, { okap: 0.3, rzedy: 4 });
  for (const x of [-2.4, -0.4, 1.6]) for (const z of [-0.95, 1.35]) b.slup(x, -0.1, z, 2.8, 0.2, KOL.belka);
  // Tor na kozłach i kłoda, już do połowy przecięta
  for (const x of [-1.9, -0.6, 0.7, 2]) b.drag([x, 0, -0.35], [x, 0.75, 0.05], 0.08, KOL.belka).drag([x, 0, 0.75], [x, 0.75, 0.35], 0.08, KOL.belka);
  for (const z of [-0.12, 0.52]) b.drag([-2.4, 0.8, z], [2.5, 0.8, z], 0.08, KOL.jasna);
  b.rura([[-0.2, 1.2, 0.2], [2.4, 1.2, 0.2]], [0.36, 0.33], 8, () => KOL.deska); b.rura([[2.4, 1.2, 0.2], [2.44, 1.2, 0.2]], [0.32, 0.3], 8, () => KOL.jasna);
  for (const z of [0.02, 0.2, 0.38]) b.blok(-1.25, 0.9, z, 2.1, 0.58, 0.12, razy(K.deski, 0.9 + z));
  // Rama z piłą
  for (const z of [-0.55, 0.95]) b.slup(-0.2, 0, z, 2.5, 0.17, KOL.belka);
  b.blok(-0.2, 1.75, 0.2, 0.2, 0.18, 1.6, KOL.jasna).blok(-0.2, 0.5, 0.2, 0.2, 0.16, 1.6, KOL.jasna).blok(-0.2, 0.62, 0.2, 0.05, 1.15, 0.26, K.stal);
  // Koło, w którym chodzi człowiek
  b.kolo(-1.2, 1.35, -1.65, 1.3).kolo(-1.2, 1.35, -2.1, 1.3).slup(-1.2, 0, -2.3, 1.5, 0.18, KOL.belka).slup(-1.2, 0, -1.45, 1.5, 0.18, KOL.belka).drag([-1.2, 1.35, -2.3], [-1.2, 1.35, -0.5], 0.09, KOL.belka);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; b.drag([-1.2 + Math.cos(a) * 1.25, 1.35 + Math.sin(a) * 1.25, -2.12], [-1.2 + Math.cos(a) * 1.25, 1.35 + Math.sin(a) * 1.25, -1.63], 0.06, KOL.deska); }
  deski(b, 1.4, -1.75, 2, 0.75, 1.15); deski(b, 1.5, 2.05, 1.9, 0.6, 0.65); b.bale3(-1.2, 2.15, 2.2, 2);
  b.daszek(0.5, -0.05, 0.95, 0.6, 0.42, K.trociny, 7, 0.3);
  return b;
}
/** Leśniczówka: chatka pod zielonym dachem z porożem nad drzwiami, ambona i grządki z sadzonkami. */
function lesniczowka(p: number): Budowla {
  const b = new Budowla(520);
  b.blok(-0.9, -0.3, -0.5, 2.8, 0.5, 2.8, KOL.kamien).bale(-0.9, 0.2, -0.5, 2.6, 1.5, 2.6, p === 2 ? KOL.belka : KOL.deska).dach(-0.9, 1.7, -0.5, 2.6, 1.9, 2.6, K.mech, { okap: 0.42, rzedy: 5, szczyt: KOL.belka });
  // Kępy mchu na dachu
  for (let i = 0; i < 9; i++) { const e = i % 2 ? 1 : -1, t = 0.15 + hash(i, 1, 520) * 0.6; b.blok(-2 + hash(i, 2, 520) * 2.3, 1.72 + 1.9 * t, -0.5 + e * 1.3 * (1 - t), 0.4, 0.2, 0.4, razy(K.mech2, 0.8 + hash(i, 3, 520) * 0.6), { kat: i }); }
  b.drzwi(0.42, 0.2, -0.5, 0.75, 1.2, 0).okno(-0.9, 0.85, 0.82, 0.5, 0.45, Math.PI / 2).komin(-1.7, 2.2, -1.1, 1.6, 0.42);
  for (const e of [-1, 1]) b.drag([0.47, 1.85, -0.5 + e * 0.08], [0.62, 2.35, -0.5 + e * 0.42], 0.045, K.rog).drag([0.56, 2.12, -0.5 + e * 0.27], [0.72, 2.2, -0.5 + e * 0.52], 0.035, K.rog).drag([0.6, 2.3, -0.5 + e * 0.38], [0.7, 2.62, -0.5 + e * 0.34], 0.03, K.rog);
  // Ambona do obserwowania lasu
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.drag([-1.5 + x * 0.62, -0.1, 1.75 + z * 0.55], [-1.5 + x * 0.42, 3.1, 1.75 + z * 0.42], 0.085, KOL.belka);
  b.blok(-1.5, 3.05, 1.75, 1.2, 0.12, 1.2, KOL.jasna); for (let i = 0; i < 4; i++) { const k = (i * Math.PI) / 2; b.blok(-1.5 + Math.cos(k) * 0.55, 3.15, 1.75 + Math.sin(k) * 0.55, 0.08, 0.5, 1.15, KOL.deska, { kat: k }); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.slup(-1.5 + x * 0.5, 3.6, 1.75 + z * 0.5, 0.65, 0.09, KOL.belka); b.daszek(-1.5, 4.2, 1.75, 0.98, 0.7, K.mech);
  for (let i = 0; i < 6; i++) b.drag([-0.85, 0.3 + i * 0.5, 1.5], [-0.85, 0.3 + i * 0.5, 2], 0.035, KOL.jasna);
  // Sadzonki w równych rzędach
  for (let r = 0; r < 3; r++) { b.blok(1.35 + r * 0.5, -0.2, 0.9, 0.36, 0.3, 2.6, razy(KOL.ziemia, 0.9 + (r % 2) * 0.2)); for (let i = 0; i < 5; i++) { const k = 0.75 + hash(i, r, 521) * 0.5; b.daszek(1.35 + r * 0.5, 0.08, -0.2 + i * 0.54, 0.17 * k, 0.55 * k, razy(K.sadzonka, 0.8 + hash(r, i, 522) * 0.6), 5, i); } }
  return b.bale3(1.6, -1.8, 1.6, 2);
}

// ───────── Kamieniołom ─────────
/** Głęboki wykop: obudowany szyb z drabiną, nad nim żuraw z kołem deptakowym, a obok góra urobku. */
function wykop(p: number): Budowla {
  const b = new Budowla(530), x0 = -0.6, W = 1.25;
  b.blok(x0, 0.02, 0.1, W * 2, 0.05, W * 2, KOL.dziura);
  for (const e of [-1, 1]) for (const y of [0, 0.26]) b.drag([x0 - W - 0.3, y + 0.1, 0.1 + e * W], [x0 + W + 0.3, y + 0.1, 0.1 + e * W], 0.15, razy(KOL.jasna, 0.85 + y)).drag([x0 + e * W, y + 0.2, 0.1 - W - 0.3], [x0 + e * W, y + 0.2, 0.1 + W + 0.3], 0.15, razy(KOL.jasna, 0.75 + y));
  for (const z of [-0.32, 0.12]) b.drag([x0 + 0.7, -0.4, z], [x0 + 1.55, 1.5, z], 0.055, KOL.jasna); for (let i = 0; i < 4; i++) b.drag([x0 + 0.95 + i * 0.17, 0.15 + i * 0.38, -0.32], [x0 + 0.95 + i * 0.17, 0.15 + i * 0.38, 0.12], 0.04, KOL.belka);
  // Żuraw: dwie nogi, wysięgnik nad szybem, lina z koszem kamienia i koło
  for (const z of [-0.75, 0.75]) b.drag([-2.7, -0.1, z * 1.5], [-2.2, 4.6, z * 0.35], 0.16, KOL.belka); b.drag([-2.3, 4.5, -0.4], [-2.3, 4.5, 0.4], 0.14, KOL.belka);
  b.drag([-3, 3.9, 0], [0.4, 5.3, 0.1], 0.17, KOL.deska).drag([-2.4, 2.6, 0], [-0.9, 4.75, 0.05], 0.1, KOL.belka).drag([-0.6, 4.9, 0.1], [-0.6, 1.75, 0.1], 0.035, KOL.plotno);
  b.blok(-0.6, 0.95, 0.1, 0.85, 0.8, 0.85, KOL.belka, { kat: 0.3 }).kostka(-0.6, 1.7, 0.1, 0.6, 0.34, 0.6, razy(KOL.kamien, 1.25), 0.5);
  b.kolo(-2.45, 1.45, 1.6, 1.25).kolo(-2.45, 1.45, 2.05, 1.25).slup(-2.45, 0, 2.25, 1.6, 0.17, KOL.belka); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; b.drag([-2.45 + Math.cos(a) * 1.2, 1.45 + Math.sin(a) * 1.2, 1.58], [-2.45 + Math.cos(a) * 1.2, 1.45 + Math.sin(a) * 1.2, 2.07], 0.055, KOL.deska); }
  for (let i = 0; i < 16; i++) { const t = i / 16, r = 1.15 * (1 - t); b.blok(1.75 + Math.cos(i * 2.4) * r, t * 1.35 - 0.05, -1.5 + Math.sin(i * 2.4) * r, 0.7 - t * 0.2, 0.5, 0.6 - t * 0.15, razy(KOL.kamien, 0.8 + hash(i, 1, 531) * 0.6), { kat: i }); }
  b.bale(2.1, 0, 1.6, 1.5, 1.3, 1.4, KOL.deska).dach(2.1, 1.3, 1.6, 1.5, 0.9, 1.4, p === 2 ? KOL.dachowka : KOL.gont, { okap: 0.25, rzedy: 3 });
  return b.blok(0.75, 0.45, 2.1, 1.3, 0.15, 0.8, KOL.deska).kostka(0.75, 0.6, 2.1, 0.75, 0.45, 0.55, razy(KOL.kamien, 1.1), 0.2).kolo(0.75, 0.4, 2.55, 0.4);
}
/** Kamieniarze: zamiast gruzu równe ciosy, kawałek łuku na próbę i warsztat pod płótnem. */
function kamieniarze(): Budowla {
  const b = new Budowla(540);
  ciosy(b, -2.1, -1.7, 0.1, 3); ciosy(b, -2.3, 1.7, 1.4, 3); ciosy(b, 1.6, -2, -0.15, 2);
  // Próbny kawałek muru z łukiem bramy
  for (const e of [-1, 1]) for (let i = 0; i < 4; i++) b.kostka(-0.9, i * 0.46, e * 1.02, 0.85, 0.44, 0.7, razy(K.cios, 0.85 + hash(i, e + 2, 541) * 0.35));
  for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI, z = Math.cos(a) * 1.02, y = 1.85 + Math.sin(a) * 0.95; b.kostka(-0.9, y - 0.2, z, 0.85, 0.46, 0.46, razy(K.cios, 0.9 + (i % 2) * 0.25)); }
  for (let i = -2; i <= 2; i++) b.kostka(-0.9, 2.95 + (i % 2 ? 0 : 0.02), i * 0.62, 0.8, i % 2 ? 0.4 : 0.85, 0.56, razy(K.cios, 0.95 + hash(i + 3, 1, 542) * 0.3));
  for (const z of [-1.75, 1.75]) b.slup(-1.6, 0, z * 0.95, 3.4, 0.13, KOL.jasna); b.drag([-1.6, 2, -1.85], [-1.6, 2, 1.85], 0.07, KOL.deska).blok(-1.65, 2.02, 0, 0.7, 0.08, 3.5, KOL.deska);
  // Płócienny dach nad stołem, przy którym obrabia się kamień
  for (const x of [0.75, 2.9]) for (const z of [0.4, 2.4]) b.slup(x, 0, z, 2, 0.12, KOL.belka);
  b.dach(1.82, 2, 1.4, 2.3, 0.75, 2.2, KOL.plotno, { okap: 0.15, rzedy: 2, szczyt: razy(KOL.plotno, 0.8) }).blok(1.82, 0, 1.4, 1.3, 0.7, 0.8, KOL.belka).kostka(1.82, 0.7, 1.4, 0.7, 0.5, 0.55, razy(K.cios, 1.25), 0.2).drag([2.2, 0.75, 1.1], [2.55, 1.15, 1.05], 0.04, KOL.zelazo);
  for (let i = 0; i < 9; i++) b.blok(0.6 + hash(i, 1, 543) * 2.3, -0.02, -0.9 + hash(i, 2, 543) * 1.3, 0.22, 0.12, 0.18, razy(K.cios, 1.1), { kat: i });
  return b.proporzec(-0.42, 2.9, 0, 0.7, 0.9, 0);
}

// ───────── Młyn, warsztat, koszary, targ ─────────
/** Dłuższe skrzydła z pasem w barwie gracza na końcach; oś to x. */
function smiglaDluga(): Budowla {
  const b = new Budowla(550), R = 4.75;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 6.2832, d: V = [0, Math.cos(a), Math.sin(a)], q: V = [0, -Math.sin(a), Math.cos(a)], P = (l: number, w: number): V => [0.03, d[1] * l + q[1] * w, d[2] * l + q[2] * w];
    b.drag([0, 0, 0], P(R, 0), 0.1, KOL.belka).czworo(P(0.9, 0.05), P(3.7, 0.05), P(3.7, 0.92), P(0.9, 0.78), i % 2 ? KOL.plotno : razy(KOL.plotno, 0.85)).czworo(P(3.7, 0.05), P(R - 0.1, 0.05), P(R - 0.1, 0.96), P(3.7, 0.92), GRACZ, 1);
    for (const l of [1.5, 2.3, 3.1, 3.9, 4.6]) b.drag(P(l, 0), P(l, 0.95), 0.045, KOL.belka);
  }
  return b;
}
/** O ile wyżej stoi młyn z długimi śmigami: inaczej zahaczałyby o ziemię. */
export const PODNIESIONY = 1.45;
function smigi(): Budowla {
  const b = mlyn(PODNIESIONY);
  // Kamienny cokół z drzwiami, na którym stoi kozioł
  b.blok(0, -0.3, 0, 3.5, PODNIESIONY + 0.35, 3.5, KOL.kamien, { zwez: 0.86 }).blok(0, PODNIESIONY - 0.02, 0, 3.3, 0.16, 3.3, razy(KOL.kamien, 1.25)).drzwi(1.68, 0, 0, 0.8, 1, 0);
  for (const [x, z] of [[2.2, 1.5], [2.3, -1.5]]) b.blok(x, -0.05, z, 0.5, 0.55, 0.42, KOL.plotno, { kat: x, zwez: 0.75 });
  return b;
}
/** Piekarnia: przy młynie gliniany piec z żarem w gardzieli, stół z bochnami i daszek. */
function piekarnia(): Budowla {
  const b = mlyn(), x = 0.95, z = -1.75;
  b.blok(x - 0.1, -0.2, z, 2, 0.7, 1.7, KOL.kamien); b.glaz([x - 0.15, 0.55, z], [0.98, 0.95, 0.85], 551, () => K.glina, 2, 0);
  b.blok(x + 0.72, 0.5, z, 0.3, 0.62, 0.72, razy(KOL.kamien, 1.1)).blok(x + 0.86, 0.55, z, 0.06, 0.45, 0.5, OGIEN, S2).komin(x - 0.6, 1.1, z, 1.5, 0.42);
  for (const [u, w] of [[2.2, -2.5], [2.2, -1], [-0.6, -2.55]]) b.slup(u, 0, w, 2.35, 0.13, KOL.belka);
  b.czworo([2.45, 2.3, -0.85], [2.45, 2.3, -2.75], [-0.75, 2.75, -2.75], [-0.75, 2.75, -0.85], KOL.gont).czworo([-0.75, 2.7, -0.85], [-0.75, 2.7, -2.75], [2.45, 2.25, -2.75], [2.45, 2.25, -0.85], razy(KOL.gont, 0.5));
  // Stół z chlebem i szyld z preclem
  b.blok(2, 0.6, 0.6, 0.65, 0.09, 1.6, KOL.jasna); for (const w of [-0.1, 1.3]) b.slup(2, 0, w, 0.6, 0.12, KOL.belka); for (let i = 0; i < 5; i++) b.glaz([1.9 + (i % 2) * 0.22, 0.78, 0.02 + i * 0.29], [0.17, 0.12, 0.14], 552 + i, () => razy(K.chleb, 0.9 + (i % 3) * 0.25), 1, 0);
  b.slup(2.45, 0, 1.8, 2.3, 0.12, KOL.belka).drag([2.45, 2.2, 1.8], [2.45, 2.2, 1.05], 0.05, KOL.belka); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, d = ((i + 1) / 8) * 6.283; b.drag([2.45, 1.75 + Math.cos(a) * 0.26, 1.3 + Math.sin(a) * 0.26], [2.45, 1.75 + Math.cos(d) * 0.26, 1.3 + Math.sin(d) * 0.26], 0.06, hex('#a8712f')); }
  return b;
}
/** Kuźnia: rozżarzone palenisko pod okapem, kowadło, dwa kominy i stojaki z gotową bronią. */
function kuznia(): Budowla {
  const b = new Budowla(560);
  b.blok(-1.1, -0.3, 0, 2.7, 2.6, 4, KOL.ciemnyKamien, { zwez: 0.97 }).dach(-1.1, 2.3, 0, 4, 1.7, 2.7, KOL.gont, { okap: 0.35, rzedy: 5, kat: Math.PI / 2, szczyt: KOL.belka });
  b.czworo([0.1, 2.5, 2], [2, 1.95, 2], [2, 1.95, -1.1], [0.1, 2.5, -1.1], KOL.gont).czworo([0.1, 2.45, -1.1], [2, 1.9, -1.1], [2, 1.9, 2], [0.1, 2.45, 2], razy(KOL.gont, 0.5)); for (const z of [-1, 1.9]) b.slup(1.85, 0, z, 1.95, 0.19, KOL.belka);
  b.blok(0.35, 0, 0.9, 0.9, 0.8, 1.5, KOL.kamien).blok(0.35, 0.8, 0.9, 0.7, 0.14, 1.25, ZAR, S2).blok(0.42, 0.93, 0.9, 0.35, 0.14, 0.6, OGIEN, S2).blok(0.05, 1.5, 0.9, 0.55, 1.3, 1.1, KOL.ciemnyKamien, { zwez: 0.7 });
  for (const [z, h] of [[-1.2, 3.1], [0.9, 3.8]]) b.komin(-1.4, 2.7, z, h - 0.6, 0.72).blok(-1.4, 2.7 + h - 0.42, z, 0.42, 0.1, 0.42, ZAR, S2);
  b.blok(1.45, 0, 0.1, 0.42, 0.5, 0.4, KOL.belka).blok(1.45, 0.5, 0.1, 0.8, 0.26, 0.32, KOL.zelazo).drzwi(0.24, 0, -1.3, 0.8, 1.35, 0);
  // Stojak z mieczami i tarcze w barwie gracza
  b.drag([1.1, 0, -2.2], [1.1, 1.15, -2.2], 0.08, KOL.belka).drag([2.4, 0, -2.2], [2.4, 1.15, -2.2], 0.08, KOL.belka).drag([1, 1.05, -2.2], [2.5, 1.05, -2.2], 0.06, KOL.deska);
  for (let i = 0; i < 5; i++) b.blok(1.25 + i * 0.25, 0.12, -2.08 + (i % 2) * 0.05, 0.09, 1.25, 0.05, K.stal).blok(1.25 + i * 0.25, 1.0, -2.08, 0.26, 0.07, 0.09, KOL.belka);
  for (const z of [0.1, 1.05, 1.75]) for (let t = 0; t < 7; t++) { const a = (t / 7) * 6.2832, d = ((t + 1) / 7) * 6.2832, r = 0.36, X = 2.12; b.tri([X + 0.08, 1.45, z], [X, 1.45 + Math.cos(d) * r, z + Math.sin(d) * r], [X, 1.45 + Math.cos(a) * r, z + Math.sin(a) * r], t % 2 ? GRACZ : razy(GRACZ, 0.55), 1); }
  return b.beczka(0.7, 2.35, 0.9).blok(1.9, 0, 2.3, 0.8, 0.3, 0.45, KOL.zelazo, { kat: 0.4 });
}
/** Ciesielnia: na placu stoi zrąb przyszłej machiny, wokół leżą belki, a nad nimi dźwig. */
function ciesielnia(): Budowla {
  const b = new Budowla(570);
  b.blok(-1.4, -0.3, 0, 2.1, 0.5, 4.3, KOL.kamien).bale(-1.5, 0.2, 0, 1.8, 2, 4.1, KOL.jasna).dach(-1.2, 2.2, 0, 4.3, 1.4, 2.6, KOL.gont, { okap: 0.3, rzedy: 5, kat: Math.PI / 2, szczyt: KOL.deska }).blok(-0.57, 0.2, 0, 0.08, 1.6, 2.2, KOL.dziura);
  // Zrąb machiny na kołach, z podniesionym ramieniem
  for (const z of [-0.6, 0.6]) b.drag([0.1, 0.55, z], [2.5, 0.55, z], 0.13, K.deski).drag([0.9, 0.6, z], [1.4, 2.1, z * 0.8], 0.11, K.deski).drag([1.95, 0.6, z], [1.4, 2.1, z * 0.8], 0.11, K.deski).kolo(0.45, 0.45, z * 1.35, 0.45).kolo(2.1, 0.45, z * 1.35, 0.45);
  for (const x of [0.2, 1.3, 2.4]) b.drag([x, 0.55, -0.65], [x, 0.55, 0.65], 0.1, KOL.jasna); b.drag([1.4, 2.1, -0.6], [1.4, 2.1, 0.6], 0.11, KOL.belka).drag([0.35, 0.9, 0], [1.75, 3.2, 0], 0.12, K.deski).blok(1.8, 3.1, 0, 0.5, 0.25, 0.5, KOL.belka);
  // Dźwig, belki i stos desek
  b.slup(-0.1, 0, 2.2, 3.9, 0.2, KOL.belka).drag([-0.1, 3.7, 2.2], [2, 4.3, 1.4], 0.12, KOL.deska).drag([-0.1, 2.5, 2.2], [1, 3.95, 1.8], 0.08, KOL.belka).drag([1.9, 4.2, 1.45], [1.9, 2.3, 1.45], 0.03, KOL.plotno).drag([1.2, 2.25, 1.45], [2.6, 2.25, 1.45], 0.11, K.deski);
  deski(b, 1.3, -2.1, 2.2, 0.7, 0.9); b.bale3(1.4, 2.3, 1.8, 2).daszek(0.5, -0.05, -1.3, 0.5, 0.35, K.trociny, 7, 0.2);
  return b;
}
/** Długie izby: do koszar dochodzi piętro i drugie skrzydło, a nad wejściem wisi proporzec. */
function izby(): Budowla {
  const b = new Budowla(580);
  b.blok(-1.3, -0.3, 0, 2.9, 0.55, 5.8, KOL.kamien).bale(-1.3, 0.25, 0, 2.6, 1.7, 5.5, KOL.belka).blok(-1.3, 1.95, 0, 3, 1.5, 5.9, KOL.deska).blok(-1.3, 1.85, 0, 3.1, 0.2, 6, KOL.belka).dach(-1.3, 3.45, 0, 5.9, 1.7, 3, KOL.gont, { okap: 0.3, rzedy: 6, kat: Math.PI / 2, szczyt: KOL.belka });
  // Drugie skrzydło od frontu
  b.blok(1.1, -0.3, -1.8, 2.6, 0.55, 2.3, KOL.kamien).bale(1.1, 0.25, -1.8, 2.5, 1.7, 2.1, KOL.belka).dach(0.8, 1.95, -1.8, 3.1, 1.35, 2.1, KOL.gont, { okap: 0.3, rzedy: 4, szczyt: KOL.belka }).okno(2.37, 0.9, -1.8, 0.5, 0.5, 0);
  b.drzwi(0.02, 0.2, 0.6, 0.95, 1.4, 0).proporzec(0.22, 3.3, 0.6, 0.8, 1.1, 0).komin(-1.6, 3.9, 1.6, 2, 0.5).komin(-1.6, 3.9, -1.6, 2, 0.5);
  for (const z of [-0.2, 1.5, 2.4]) b.okno(0.21, 2.35, z, 0.42, 0.55, 0); for (const z of [-2.2, -0.7, 0.7, 2.2]) b.okno(-2.81, 2.35, z, 0.42, 0.55, Math.PI);
  for (const z of [1.55, 2.3]) for (let t = 0; t < 7; t++) { const a = (t / 7) * 6.2832, d = ((t + 1) / 7) * 6.2832, r = 0.33; b.tri([0.14, 1.2, z], [0.08, 1.2 + Math.cos(d) * r, z + Math.sin(d) * r], [0.08, 1.2 + Math.cos(a) * r, z + Math.sin(a) * r], t % 2 ? GRACZ : razy(GRACZ, 0.55), 1); }
  b.slup(2.1, 0, 1.5, 1.5, 0.15, KOL.belka).blok(2.1, 0.65, 1.5, 0.45, 0.7, 0.45, KOL.slomka).drag([2.1, 1.2, 0.95], [2.1, 1.2, 2.05], 0.06, KOL.belka);
  return b.flaga(1.3, 0, 2.7, 3.9) as Budowla;
}
/** Strzelnica: mniejszy dach, a przed nim tor z tarczami i stojak z łukami. */
function strzelnica(): Budowla {
  const b = new Budowla(590);
  b.blok(-2, -0.3, 0, 1.9, 0.55, 5.4, KOL.kamien).bale(-2, 0.25, 0, 1.7, 1.7, 5.2, KOL.belka).dach(-1.9, 1.95, 0, 5.2, 1.3, 2, KOL.gont, { okap: 0.32, rzedy: 4, kat: Math.PI / 2, szczyt: KOL.belka }).drzwi(-1.12, 0.2, -1.5, 0.9, 1.4, 0);
  // Tor biegnie w poprzek: strzela się zza bariery po lewej
  for (const [x, r] of [[-0.35, 0.56], [0.95, 0.66], [2.25, 0.56]]) tarcza(b, x, -2.2, Math.PI / 2, r, 3);
  b.blok(0.95, 0, -2.85, 3.9, 1.35, 0.3, razy(KOL.ziemia, 1.15), { zwez: 0.9 });
  b.drag([-0.9, 0.85, 1.75], [2.8, 0.85, 1.75], 0.09, KOL.jasna); for (const x of [-0.9, 0.95, 2.8]) b.slup(x, 0, 1.75, 0.95, 0.14, KOL.belka);
  for (const x of [0.1, 1.8]) b.rura([[x, 0, 2.2], [x, 0.55, 2.2]], [0.2, 0.24], 6, () => KOL.deska), [0, 1, 2, 3].forEach((i) => b.drag([x - 0.1 + i * 0.07, 0.4, 2.15 + (i % 2) * 0.08], [x - 0.16 + i * 0.11, 1.15, 2.2], 0.022, KOL.jasna).blok(x - 0.16 + i * 0.11, 1.05, 2.2, 0.05, 0.16, 0.09, K.wapno));
  for (const u of [-1, 1]) b.slup(-0.95, 0, 0.35 + u * 0.75, 1.5, 0.11, KOL.belka); b.drag([-0.95, 1.4, -0.45], [-0.95, 1.4, 1.15], 0.06, KOL.deska);
  for (let i = 0; i < 4; i++) { const z = -0.15 + i * 0.34; b.drag([-0.85, 0.35, z], [-0.62, 0.85, z], 0.03, KOL.jasna).drag([-0.62, 0.85, z], [-0.85, 1.4, z], 0.03, KOL.jasna); }
  return b.flaga(2.75, 0, 2.6, 3.4) as Budowla;
}
/** Skład: przy targu piętrowy magazyn z dźwigiem nad bramą i towarem pod ścianą. */
function sklad(): Budowla {
  const b = new Budowla(600);
  b.blok(-1.4, -0.3, -0.5, 2.9, 2.1, 4.2, KOL.kamien).blok(-1.4, 1.8, -0.5, 3.1, 1.7, 4.4, KOL.tynk).dach(-1.4, 3.5, -0.5, 4.4, 1.9, 3.1, KOL.dachowka, { okap: 0.32, rzedy: 6, kat: Math.PI / 2, szczyt: KOL.tynk });
  for (const y of [1.72, 3.4]) b.blok(-1.4, y, -0.5, 3.22, 0.18, 4.52, KOL.belka); for (let i = 0; i <= 4; i++) for (const e of [-1, 1]) b.blok(-1.4 + e * 1.56, 1.8, -2.7 + i * 1.1, 0.1, 1.65, 0.18, KOL.belka);
  // Brama na wozy, luk na piętrze i belka z liną
  b.blok(0.07, 0, -0.5, 0.1, 1.5, 1.7, KOL.dziura).blok(0.12, 1.5, -0.5, 0.16, 0.2, 2.1, KOL.belka).blok(0.17, 2, -0.5, 0.08, 1.15, 1, KOL.dziura).drag([-0.2, 4.35, -0.5], [1.5, 4.35, -0.5], 0.11, KOL.belka).drag([1.35, 4.3, -0.5], [1.35, 2.2, -0.5], 0.03, KOL.plotno).skrzynia(1.35, -0.5, 0.75, 0.4, 1.55);
  for (const e of [-1, 1]) b.blok(0.35, 0.02, -0.5 + e * 1.15, 0.65, 1.45, 0.1, KOL.jasna, { kat: e * 0.6 });
  b.skrzynia(1.4, -2.3, 0.85, 0.1).skrzynia(2.25, -2.2, 0.75, 0.4).skrzynia(1.75, -2.25, 0.7, 0.2, 0.68).skrzynia(1.1, -1.55, 0.6, 0.6).beczka(2.5, -1.3, 0.95).beczka(2.6, -0.5, 0.85);
  for (const [x, z] of [[0.6, 1.2], [1.05, 1.5], [0.55, 1.75]]) b.blok(x, -0.05, z, 0.5, 0.55, 0.42, KOL.plotno, { kat: x * 3, zwez: 0.72 });
  kram(b, 1.6, 2.2, -1.75, 0.9);
  return b;
}
/** Przewoźnicy: stajnia pod słomą i dwa wozy z plandeką, gotowe do drogi. */
function przewoznicy(): Budowla {
  const b = new Budowla(610);
  for (const z of [-2.4, -0.8, 0.8, 2.4]) b.slup(-0.55, 0, z, 1.9, 0.2, KOL.belka);
  b.bale(-2.7, 0, 0, 0.25, 1.9, 5, KOL.deska); for (const z of [-2.4, 2.4]) b.bale(-1.65, 0, z, 2, 1.9, 0.22, KOL.deska); for (const z of [-0.8, 0.8]) b.bale(-1.85, 0, z, 1.5, 1.1, 0.14, KOL.jasna);
  b.dach(-1.6, 1.9, 0, 5, 1.55, 2.6, KOL.strzecha, { okap: 0.35, rzedy: 5, kat: Math.PI / 2, ruina: 0.1, szczyt: KOL.belka });
  // Żłoby z sianem; w boksach widać końskie zady
  for (const z of [-1.6, 0, 1.6]) b.blok(-2.35, 0.55, z, 0.45, 0.3, 1.1, KOL.jasna).blok(-2.35, 0.8, z, 0.36, 0.18, 1, K.siano);
  for (const [z, k] of [[-1.6, hex('#5a3b26')], [1.6, hex('#7a6a55')]] as [number, V][]) { b.rura([[-1.95, 1.18, z], [-1.35, 1.2, z], [-0.75, 1.15, z]], [0.3, 0.36, 0.3], 7, () => k); for (const e of [-1, 1]) for (const x of [-1.85, -0.85]) b.slup(x, 0, z + e * 0.18, 1, 0.12, razy(k, 0.7)); b.drag([-0.5, 1.2, z], [-0.36, 0.55, z], 0.07, razy(k, 0.4)).rura([[-1.95, 1.3, z], [-2.25, 1.65, z]], [0.17, 0.13], 6, () => k); }
  woz(b, 1.1, -1.55, 0.12); woz(b, 1, 1.35, -0.1);
  return b.kolo(2.9, 0.45, 0, 0.45, 1.2).snopek(-0.1, 2.75, 0.8).beczka(0.1, -2.75, 0.85).flaga(2.7, 0, 2.75, 3.2) as Budowla;
}

// ───────── Pastwisko ─────────
const OWCA = { dl: 0.95, gr: 0.6, wys: 0.52, noga: 0.36, szyja: 0.2, glowa: 0.3, kat: 0.5, schyla: -1.2, tryb: 1 };
/** Owca: biała wełna w kępach i ciemny pysk; pasie się tak jak zwierzęta na polanach. */
const owca = (): Bryla => {
  const b = kopytne(new Cialo(1), { ...OWCA, kol: razy(GRACZ, 0.92) }, () => {});
  for (let i = 0; i < 9; i++) { const u = -0.36 + (i % 5) * 0.17, z = ((i * 7) % 3 - 1) * 0.17; b.kula([u, 0.86 + hash(i, 1, 611) * 0.06, z], [0.17, 0.12, 0.16], razy(GRACZ, 0.85 + hash(i, 2, 611) * 0.25), 1, 6); }
  return b;
};
NOGI_ZWIERZAT.owca = biodro({ ...OWCA, kol: GRACZ });

/** Zwykły model + ulepszenie → nowy model. */
const Z: Partial<Record<Ulepszenie, (p: number, s: number, biala: boolean) => Budowla>> = {
  dlugiDom, straznicy, tartak, lesniczowka, wykop, kamieniarze, balista: (p) => wieza(p as 1 | 2, 'balista'), latarnia: (p) => wieza(p as 1 | 2, 'latarnia'),
  smigi, piekarnia, kuznia, ciesielnia, izby, strzelnica, sklad, przewoznicy,
};
for (const p of [1, 2]) {
  for (let i = 0; i < 3; i++) for (const w of ['', 'w']) for (const u of ['dlugiDom', 'straznicy'] as const) MODELE[`chata${p}/${i}${w}+${u}`] = () => Z[u]!(p, 200 + p * 10 + i, !!w);
  for (const [r, u] of [['drwal', 'tartak'], ['drwal', 'lesniczowka'], ['kamieniolom', 'wykop'], ['kamieniolom', 'kamieniarze'], ['wieza', 'balista'], ['wieza', 'latarnia']] as [string, Ulepszenie][]) MODELE[`${r}${p}+${u}`] = () => Z[u]!(p, 1, false);
  for (let i = 0; i < 3; i++) for (const w of ['', 'w']) DYM[`chata${p}/${i}${w}+dlugiDom`] = [-1.3, 1.3].map((z) => [-0.72, p < 2 ? 4.9 : 6.5, z] as V);
  DYM[`drwal${p}+lesniczowka`] = [[-1.7, 4, -1.1]];
}
for (const [r, u] of [['mlyn', 'smigi'], ['mlyn', 'piekarnia'], ['warsztat', 'kuznia'], ['warsztat', 'ciesielnia'], ['koszary', 'izby'], ['koszary', 'strzelnica'], ['targ', 'sklad'], ['targ', 'przewoznicy']] as [string, Ulepszenie][]) MODELE[`${r}+${u}`] = () => Z[u]!(1, 1, false);
for (let i = 0; i < 3; i++) for (let boki = 0; boki < 16; boki++) for (const o of [0, 1]) for (const u of ['trojpolowka', 'pastwisko'] as const) MODELE[`pole/${i}/${boki}/${o}+${u}`] = () => pole(i, boki, !!o, u);
Object.assign(DYM, { 'mlyn+piekarnia': [[0.35, 2.9, -1.75]], 'warsztat+kuznia': [[-1.4, 5.5, -1.2], [-1.4, 6.2, 0.9]], 'koszary+izby': [[-1.6, 6.1, 1.6], [-1.6, 6.1, -1.6]] } satisfies Record<string, V[]>);
/** Deski, beczka i kozioł na skraju pola, które właśnie się zmienia. */
function materialy(): Budowla {
  const b = new Budowla(620);
  deski(b, 2.1, -1.4, 1.9, 0.6, 0.5, 0.3); b.bale3(0.4, -1.8, 1.7, 2, 0.1);
  for (const e of [-1, 1]) b.drag([-1.2 + e * 0.5, 0, -1.9], [-1.2 + e * 0.5, 0.8, -1.55], 0.06, KOL.jasna).drag([-1.2 + e * 0.5, 0, -1.2], [-1.2 + e * 0.5, 0.8, -1.55], 0.06, KOL.jasna);
  return b.drag([-2, 0.82, -1.55], [-0.4, 0.82, -1.55], 0.07, K.deski).beczka(2.6, -0.4, 0.8);
}
Object.assign(MODELE, { owca, smiglaDluga, materialy } satisfies Record<string, () => Bryla>);
