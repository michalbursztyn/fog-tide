// Lokacje, zwierzęta i skarby zbudowane z tych samych części co osady. Przód każdego modelu to +x.
import { Bryla, hex, type V } from '../mapa/bryly';
import { T } from '../mapa/duszki';
import { hash } from '../mapa/szum';
import { Budowla, GRACZ, KOL, MODELE, OGIEN, ZAR, razy } from './modele';
import { LOKACJE, type Skarb, type TypLokacji } from './zasady';

const K = {
  glina: hex('#6b4a34'), popiol: hex('#5f5b56'), wapno: hex('#c3bcaa'), skala: hex('#565550'), ruda: hex('#6a4335'), mech: hex('#4b5230'), darn: hex('#4d5130'),
  smola: hex('#17130f'), ziele: hex('#56633a'), suche: hex('#7c7444'), stare: hex('#4c3d2f'), siano: hex('#8d7b46'), rog: hex('#b5a888'), kopyto: hex('#1f1915'),
};
const dwustronnie = (b: Budowla, a: V, c: V, d: V, e: V, kol: V): void => { b.czworo(a, c, d, e, kol); b.czworo(e, d, c, a, razy(kol, 0.75)); };
/** Kopiec ziemi, popiołu albo wapna. */
const kopiec = (b: Budowla, x: number, z: number, r: number, h: number, kol: V, s = 1): void => b.glaz([x, -0.1, z], [r, h, r], s, (n, _p, q) => razy(kol, (n[1] > 0.5 ? 1.1 : 0.78) + q * 0.18), 1, 7);
/** Rumosz dookoła środka. */
const gruz = (b: Budowla, n: number, r0: number, r1: number, kol: V, s: number, g = 0.7): void => {
  for (let i = 0; i < n; i++) { const a = hash(i, 1, s) * 6.283, d = r0 + hash(i, 2, s) * (r1 - r0), k = g * (0.5 + hash(i, 3, s) * 0.7); b.blok(Math.cos(a) * d, -0.12, Math.sin(a) * d, k, k * 0.7, k * 0.85, razy(kol, 0.75 + hash(i, 4, s) * 0.5), { kat: a * 3 }); }
};
/** Okrągła budowla z kamieni albo gliny: promienie na kolejnych wysokościach. */
const wieniec = (b: Budowla, x: number, z: number, prof: [number, number][], boki: number, kol: V, s: number): void => b.rura(prof.map(([, y]) => [x, y, z] as V), prof.map(([r]) => r), boki, (t, k) => razy(kol, 0.72 + hash(Math.floor(t * 9), k, s) * 0.5), 0, true);
/** Kępka ziół albo trzcin. */
const kepka = (b: Budowla, x: number, z: number, w: number, h: number, kafel: number, kol: V): void => b.karta([x, -0.05, z], w, h, kafel, [0, 1, 0.1], kol, 3, true);

// ───────── Znaleziska ─────────
function woz(pelny: boolean): Budowla {
  const b = new Budowla(301), y = (x: number, z: number) => 0.62 - x * 0.1 - z * 0.34; // wóz leży na boku bez koła
  for (let i = 0; i < 5; i++) { const z0 = -0.8 + i * 0.32, z1 = z0 + 0.29; dwustronnie(b, [-1.5, y(-1.5, z1), z1], [1.5, y(1.5, z1), z1], [1.5, y(1.5, z0), z0], [-1.5, y(-1.5, z0), z0], razy(KOL.deska, 0.75 + hash(i, 1, 301) * 0.5)); }
  for (const z of [-0.82, 0.8]) b.drag([-1.55, y(-1.5, z) + 0.38, z], [1.1, y(1.1, z) + 0.38, z], 0.07, KOL.jasna);
  for (const x of [-1.4, 0, 1.2]) b.drag([x, y(x, -0.82), -0.82], [x, y(x, -0.82) + 0.5, -0.86], 0.05, KOL.belka);
  b.kolo(-0.9, 0.5, -1.02, 0.5).kolo(0.9, 0.5, -1.02, 0.5).kolo(-0.8, 0.28, 1.0, 0.45);
  // odłamane koło i dyszel w trawie
  b.rura([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [2 + Math.cos(i * 0.785) * 0.48, 0.12, 1.3 + Math.sin(i * 0.785) * 0.48] as V), Array(9).fill(0.07), 4, () => KOL.belka, 0, true);
  b.drag([1.6, 0.1, 1.3], [2.4, 0.14, 1.3], 0.05, KOL.deska).drag([2, 0.1, 0.9], [2, 0.14, 1.7], 0.05, KOL.deska).drag([1.6, 0.35, -0.2], [2.9, 0.08, -0.9], 0.07, KOL.belka);
  if (!pelny) return b.skrzynia(-2.1, 0.9, 0.5, 0.6);
  return b.skrzynia(-0.8, 0.1, 0.75, 0.2, 0.62).skrzynia(0.2, -0.25, 0.6, 0.7, 0.72).skrzynia(-1.6, 1.7, 0.75, 0.5).skrzynia(-0.8, 2, 0.6, 0.1).beczka(0.6, 1.9, 0.9).blok(-2.2, -0.05, 0.6, 0.6, 0.5, 0.5, KOL.plotno, { zwez: 0.7 });
}
function spizarnia(pelna: boolean): Budowla {
  const b = new Budowla(311);
  b.glaz([-0.6, -0.2, 0], [2.2, 1.65, 1.9], 311, (n, _p, h) => (n[1] > 0.45 ? razy(K.darn, 0.85 + h * 0.4) : razy(KOL.ziemia, 0.8 + h * 0.5)), 2, 5);
  b.slup(1.35, -0.1, -0.62, 1.5, 0.26, KOL.belka).slup(1.35, -0.1, 0.62, 1.5, 0.26, KOL.belka).blok(1.35, 1.35, 0, 0.34, 0.26, 1.75, KOL.deska).blok(1.12, 0, 0, 0.3, 1.36, 1, KOL.dziura);
  for (let i = 0; i < 5; i++) kepka(b, -1.6 + i * 0.5, -0.5 + hash(i, 2, 311), 0.9, 0.6, T.trawaSr, razy(K.darn, 1.1));
  if (pelna) { b.blok(1.4, 0, -0.3, 0.09, 1.25, 0.5, KOL.jasna, { kat: 0.5 }).beczka(2, 1.1).beczka(1.6, 1.8, 0.85).beczka(2.2, -1.2, 0.9); for (const [x, z] of [[2.7, 0.7], [2.3, -0.5], [1.7, -1.7]]) b.blok(x, -0.05, z, 0.5, 0.55, 0.42, KOL.plotno, { kat: x, zwez: 0.7 }); }
  else b.blok(2.2, 0, 0.3, 1.1, 0.09, 0.8, KOL.jasna, { kat: 0.4 });
  return b;
}
function tulacze(sa: boolean): Budowla {
  const b = new Budowla(321);
  if (!sa) { for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; b.blok(0.8 + Math.cos(a) * 0.62, -0.05, Math.sin(a) * 0.62, 0.32, 0.26, 0.28, KOL.kamien, { kat: a }); } return b.blok(0.8, -0.05, 0, 0.7, 0.1, 0.7, KOL.dziura).drag([-1.4, 0.1, 0.8], [-0.2, 0.12, 1.3], 0.1, KOL.belka); }
  const plachta = razy(KOL.plotno, 0.72);
  b.dach(-1.1, 0, -1.2, 2, 1.45, 1.7, plachta, { okap: 0.02, rzedy: 3, kat: 0.5, szczyt: razy(plachta, 0.5) }).dach(-1.3, 0, 1.5, 1.8, 1.3, 1.6, razy(K.siano, 0.75), { okap: 0.02, rzedy: 3, kat: -0.4, szczyt: KOL.dziura });
  b.ognisko(0.8, 0).drag([1.4, 0.18, 1], [0.4, 0.18, 1.6], 0.18, KOL.deska);
  return b.blok(-0.2, 0, 2.4, 0.6, 0.45, 0.5, KOL.plotno, { zwez: 0.7 }).skrzynia(0.4, -2.1, 0.5, 0.4);
}
function zbrojownia(pelna: boolean): Budowla {
  const b = new Budowla(331);
  b.glaz([-1.2, -0.3, 0], [2.1, 2, 2.2], 331, (n, _p, h) => (n[1] > 0.5 ? razy(K.darn, 0.8 + h * 0.4) : razy(K.skala, 0.8 + h * 0.5)), 2, 9);
  for (const z of [-0.95, 0.95]) b.blok(0.85, -0.2, z, 0.7, 2, 0.6, razy(K.skala, 1.15), { zwez: 0.9 });
  b.blok(0.85, 1.75, 0, 0.85, 0.5, 2.7, razy(K.skala, 1.3)).blok(0.6, -0.1, 0, 0.5, 1.9, 1.4, KOL.dziura).blok(1.6, -0.15, 0, 1, 0.25, 1.9, K.skala).blok(2.4, -0.2, 0, 0.8, 0.2, 1.7, razy(K.skala, 0.85));
  gruz(b, 9, 2, 2.9, K.skala, 332, 0.5);
  if (!pelna) return b;
  for (let i = 0; i < 4; i++) b.drag([1.5 + i * 0.12, 0, 1.25 + i * 0.16], [1.1, 2.3, 1.15 + i * 0.1], 0.05, KOL.jasna).blok(1.1, 2.2, 1.15 + i * 0.1, 0.08, 0.34, 0.14, hex('#8f959a'));
  for (const [z, k] of [[-1.35, 0], [-1.9, 0.5]]) { b.rura([[1.4, 0.55, z], [1.5, 0.55, z]], [0.5, 0.42], 8, () => razy(KOL.deska, 1.1 - k * 0.4), 0, true); b.blok(1.52, 0.45, z, 0.14, 0.2, 0.2, KOL.zelazo); }
  return b.skrzynia(2, 0.9, 0.7, 0.3);
}

// ───────── Ruiny i to, co z nich powstaje ─────────
/** Wiata na czterech słupach; z ruiny zostają same słupy i kilka krokwi. */
const wiata = (b: Budowla, x: number, z: number, dx: number, dz: number, h: number, stoi: boolean, kat = 0): void => {
  const c = Math.cos(kat), s = Math.sin(kat);
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j], n) => { const u = (i * dx) / 2, w = (j * dz) / 2, H = stoi ? h : h * (0.3 + hash(n, 1, 340) * 0.7); b.slup(x + u * c - w * s, -0.1, z + u * s + w * c, H, 0.2, stoi ? KOL.belka : K.stare); });
  if (stoi) b.dach(x, h - 0.1, z, dx, 1.1, dz, KOL.gont, { okap: 0.35, rzedy: 4, kat });
  else b.drag([x - 1, 0.1, z + 0.4], [x + 1.2, 0.5, z - 0.5], 0.09, K.stare).drag([x - 0.6, 0.1, z - 0.7], [x + 0.7, 0.2, z + 0.8], 0.08, K.stare);
};
function smolarnia(ok: boolean): Budowla {
  const b = new Budowla(341);
  // gliniany kopiec z paleniskiem i rynną na smołę
  wieniec(b, -1.4, -0.3, ok ? [[1.85, -0.2], [1.8, 0.9], [1.45, 1.9], [0.85, 2.7], [0.5, 3]] : [[1.85, -0.2], [1.75, 0.8], [1.35, 1.6]], 9, K.glina, 342);
  if (ok) { b.rura([[-1.4, 2.8, -0.3], [-1.4, 4.1, -0.3]], [0.42, 0.34], 7, (_t, k) => razy(K.glina, 0.7 + (k % 2) * 0.25), 0, true); b.blok(0.28, 0, -0.3, 0.22, 0.8, 0.8, KOL.dziura).blok(0.36, 0, -0.3, 0.12, 0.4, 0.55, OGIEN, { tryb: 2 }); }
  else { b.blok(-1.4, 1.5, -0.3, 1.7, 0.12, 1.7, KOL.dziura); gruz(b, 10, 1.6, 3.4, K.glina, 343); }
  b.drag([0.3, 0.35, 0.5], [1.7, 0.12, 1.2], 0.12, KOL.deska);
  wiata(b, 2, -2, 2.4, 2, 1.7, ok, 0.3);
  if (ok) { b.beczka(1.9, 1.4).beczka(2.6, 1.1).beczka(2.3, 1.9, 0.9); for (const [x, z] of [[1.9, 1.4], [2.6, 1.1]]) b.blok(x, 0.78, z, 0.42, 0.05, 0.42, K.smola); return b.bale3(-0.6, 2.9, 2.6, 3).bale3(2, -2, 1.7, 2, 0.3); }
  return b.bale3(-0.4, 2.9, 2, 1).beczka(2.5, 1.2, 0.8);
}
function popielarnia(ok: boolean): Budowla {
  const b = new Budowla(351);
  for (const [x, z, k] of [[-1.7, -1.4, 1], [-1.9, 1.5, 0.85]]) {
    const h = ok ? 2.1 * k : 1.1 * k;
    b.blok(x, -0.2, z, 2.2 * k, h, 2 * k, KOL.ciemnyKamien, { zwez: ok ? 0.78 : 0.95 }).blok(x + 1.06 * k, 0, z, 0.16, 0.8 * k, 0.9 * k, KOL.dziura);
    if (ok) b.blok(x + 1.13 * k, 0, z, 0.1, 0.35 * k, 0.6 * k, ZAR, { tryb: 2 }).blok(x, h - 0.25, z, 1 * k, 0.35, 0.9 * k, KOL.kamien).blok(x, h + 0.1, z, 0.6 * k, 0.06, 0.5 * k, ZAR, { tryb: 2 });
  }
  kopiec(b, 1.3, 0.3, ok ? 1.35 : 0.8, ok ? 1.05 : 0.45, K.popiol, 352); kopiec(b, 2.4, 1.6, 0.8, 0.6, razy(K.popiol, 0.85), 353);
  if (!ok) { gruz(b, 12, 1.4, 3.6, KOL.ciemnyKamien, 354); b.drag([0.4, 0, -2.6], [0.6, 1.9, -2.5], 0.14, K.smola).drag([1.6, 0, -2.9], [1.4, 1.2, -2.9], 0.13, K.smola); return b; }
  wiata(b, 1.5, -2.4, 2.8, 1.8, 1.7, true);
  for (const [x, z] of [[0.8, -2.3], [1.5, -2.6], [2.2, -2.2], [1.1, -1.8]]) b.blok(x, 0, z, 0.55, 0.6, 0.45, KOL.plotno, { kat: x, zwez: 0.7 });
  return b.drag([1.7, 0.7, 0.3], [2.3, 1.7, 0.1], 0.05, KOL.jasna).blok(1.62, 0.5, 0.3, 0.1, 0.35, 0.35, KOL.zelazo);
}
function wapiennik(ok: boolean): Budowla {
  const b = new Budowla(361), kam = hex('#8a8270');
  wieniec(b, -1.1, 0, ok ? [[2.1, -0.3], [2, 1.2], [1.75, 2.8], [1.55, 4.2], [1.6, 4.5]] : [[2.1, -0.3], [2, 0.9], [1.85, 1.9]], 10, kam, 362);
  if (ok) b.blok(-1.1, 4.42, 0, 1.9, 0.12, 1.9, ZAR, { tryb: 2 }); else b.blok(-1.1, 1.82, 0, 2.3, 0.1, 2.3, KOL.dziura);
  b.blok(0.85, 0, 0, 0.4, 1.35, 1.2, KOL.dziura, { zwez: 0.9 }); for (const z of [-0.8, 0.8]) b.blok(0.92, -0.1, z, 0.5, 1.5, 0.4, razy(kam, 1.15)); b.blok(0.92, 1.35, 0, 0.55, 0.4, 2, razy(kam, 1.25));
  if (ok) {
    b.blok(0.98, 0, 0, 0.12, 0.5, 0.8, OGIEN, { tryb: 2 });
    // pomost, którym wsypuje się kamień od góry
    for (const [x, h] of [[-3.2, 4], [-4.2, 2.6]]) for (const z of [-0.6, 0.6]) b.slup(x, -0.2, z, h, 0.18, KOL.belka);
    dwustronnie(b, [-5.2, 0.6, 0.65], [-2.4, 4.4, 0.65], [-2.4, 4.4, -0.65], [-5.2, 0.6, -0.65], KOL.deska);
  } else gruz(b, 16, 2, 3.9, kam, 363, 0.9);
  kopiec(b, 2.4, 1.9, ok ? 1.15 : 0.6, ok ? 0.85 : 0.3, K.wapno, 364);
  if (ok) { kopiec(b, 2.9, -1.4, 0.8, 0.6, K.wapno, 365); for (let i = 0; i < 5; i++) b.blok(1.6 + (i % 3) * 0.55, i > 2 ? 0.36 : 0, -2.6, 0.5, 0.36, 0.45, razy(K.wapno, 0.9 + (i % 2) * 0.1)); }
  return b;
}
function kopalnia(ok: boolean): Budowla {
  const b = new Budowla(371), sk = (n: V, _p: V, h: number): V => razy(n[1] > 0.6 ? razy(K.skala, 1.25) : K.skala, 0.75 + h * 0.5);
  b.glaz([-1.7, -0.4, 0], [2.7, 3.1, 3.3], 371, sk, 2, 12); b.glaz([-0.4, -0.4, 2.5], [1.5, 1.6, 1.3], 372, sk, 1, 9); b.glaz([-0.5, -0.4, -2.6], [1.4, 1.9, 1.2], 373, sk, 1, 9);
  // wejście w drewnianej ramie
  b.blok(0.55, -0.1, 0, 0.7, 2, 1.6, KOL.dziura);
  for (const z of [-0.95, 0.95]) b.blok(0.95, -0.1, z, 0.34, 2.2, 0.34, KOL.belka);
  if (ok) b.blok(0.95, 2, 0, 0.42, 0.36, 2.5, KOL.deska); else { b.drag([1, 2.1, -1.1], [1.1, 0.7, 1.1], 0.17, K.stare).drag([1.2, 0, -0.7], [1.15, 1.7, 0.5], 0.13, K.stare).drag([1.25, 0.9, -1], [1.25, 0.6, 1], 0.12, K.stare); gruz(b, 12, 1.4, 3.4, K.skala, 374, 0.8); }
  for (const z of [-0.36, 0.36]) b.drag([0.4, 0.08, z], [ok ? 4 : 2.6, 0.08, z], 0.05, KOL.zelazo); for (let i = 0; i < 6; i++) b.blok(1 + i * 0.55, -0.06, 0, 0.16, 0.1, 1.1, KOL.belka);
  if (!ok) return b;
  b.blok(2.9, 0.3, 0, 1.1, 0.6, 0.85, KOL.zelazo, { zwez: 1.12 }).kolo(2.55, 0.22, 0.48, 0.2).kolo(3.25, 0.22, 0.48, 0.2); kopiec(b, 2.9, 0, 0.5, 1.15, K.ruda, 375);
  kopiec(b, 2.4, 2.4, 1, 0.8, K.ruda, 376); for (let i = 0; i < 3; i++) { const a = i * 2.094; b.drag([2.3 + Math.cos(a) * 1.1, 0, -2.3 + Math.sin(a) * 1.1], [2.3, 3, -2.3], 0.1, KOL.belka); }
  b.drag([2.3, 2.9, -2.3], [2.3, 0.9, -2.3], 0.04, KOL.jasna).blok(2.3, 0.45, -2.3, 0.55, 0.5, 0.55, KOL.deska);
  return b.blok(1.25, 1.55, 1.15, 0.24, 0.32, 0.24, OGIEN, { tryb: 2 });
}
function zielarka(ok: boolean): Budowla {
  const b = new Budowla(381), H = 1.2;
  for (const x of [-1.5, 0, 1.5]) for (const z of [-1.2, 1.2]) b.drag([x * 1.15, -0.5, z * 1.15], [x, H + 0.1, z], 0.15, KOL.belka);
  b.blok(0, H, 0, 4, 0.2, 3.3, KOL.deska);
  if (ok) {
    b.bale(-0.3, H + 0.2, 0, 2.7, 1.6, 2.3, K.stare).dach(-0.3, H + 1.8, 0, 2.8, 2.5, 2.3, razy(KOL.strzecha, 0.72), { okap: 0.55, rzedy: 6, ruina: 0.3, szczyt: K.stare });
    b.drzwi(1.07, H + 0.2, 0.3, 0.75, 1.25, 0).okno(1.07, H + 0.8, -0.65, 0.42, 0.42, 0).okno(-0.3, H + 0.8, 1.18, 0.5, 0.45, Math.PI / 2).komin(-1, H + 2.6, -0.4, 1.9, 0.42);
    // zioła suszą się pod okapem i na sznurze
    b.slup(1.85, H, -1.5, 1.8, 0.1, KOL.belka).slup(1.85, H, 1.5, 1.8, 0.1, KOL.belka).drag([1.85, H + 1.7, -1.5], [1.85, H + 1.7, 1.5], 0.035, KOL.jasna);
    for (let i = 0; i < 6; i++) b.daszek(1.85, H + 1.65, -1.2 + i * 0.48, 0.17, -0.6, i % 3 ? K.ziele : K.suche, 5, 0);
  } else {
    b.bale(-0.9, H + 0.2, 0, 1.5, 0.8, 2.3, K.stare); for (const x of [-1.5, -0.4, 0.8]) for (const e of [-1, 1]) if (hash(x * 10, e, 381) > 0.25) b.drag([x, H + 0.3, e * 1.2], [x, H + 2.6, 0], 0.09, K.stare);
    b.drag([-1.6, H + 2.6, 0], [0.9, H + 2.3, 0], 0.09, K.stare).drag([0.8, H + 0.3, 0.9], [2.4, 0, 1.8], 0.09, K.stare);
  }
  b.drag([1.9, H + 0.1, 0.45], [3.3, 0, 0.45], 0.08, KOL.deska).drag([1.9, H + 0.1, -0.25], [3.3, 0, -0.25], 0.08, KOL.deska); for (let i = 1; i < 5; i++) b.blok(1.9 + i * 0.28, H - i * 0.26, 0.1, 0.24, 0.07, 0.85, KOL.jasna);
  for (let i = 0; i < 12; i++) { const a = i * 0.55 + 0.6, d = 2.7 + hash(i, 1, 382) * 1.3; kepka(b, Math.cos(a) * d, Math.sin(a) * d, 1, 0.9 + hash(i, 2, 382) * 0.6, i % 3 ? T.oset : T.kwiatB, i % 2 ? K.ziele : K.suche); }
  return b;
}
function straznica(ok: boolean): Budowla {
  const b = new Budowla(391), h = ok ? 4.6 : 2.6;
  b.blok(0, -0.6, 0, 3.4, 1.3, 3.4, KOL.ciemnyKamien, { zwez: 0.92 });
  for (let i = 0; i < Math.round(h / 0.55); i++) for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2; if (!ok && i > 2 && hash(i, k, 391) < 0.35 + i * 0.1) continue;
    b.blok(Math.cos(a) * 1.1, 0.6 + i * 0.55, Math.sin(a) * 1.1, 0.6, 0.55, 2.75 - (i % 2) * 0.1, razy(KOL.kamien, 0.8 + hash(i, k, 392) * 0.4), { kat: a });
  }
  b.drzwi(1.42, 0.55, 0, 0.9, 1.4, 0);
  if (!ok) { gruz(b, 16, 1.9, 3.7, KOL.kamien, 393, 0.8); return b.drag([-0.8, 2.4, 0.4], [1.9, 3.5, -0.6], 0.13, K.stare).drag([-1, 0.1, 2.4], [1.6, 0.3, 2.9], 0.13, K.stare); }
  // drewniane piętro z ogniem sygnałowym
  b.blok(0, h + 0.6, 0, 3.9, 0.3, 3.9, KOL.belka).bale(0, h + 0.9, 0, 3, 1.5, 3, KOL.deska);
  for (const k of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) b.blok(Math.cos(k) * 1.52, h + 1.35, Math.sin(k) * 1.52, 0.1, 0.6, 1.5, KOL.dziura, { kat: k });
  b.blok(0, h + 2.4, 0, 3.7, 0.25, 3.7, KOL.belka); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; b.blok(Math.cos(a) * 1.75, h + 2.6, Math.sin(a) * 1.75, 0.45, 0.55, 0.45, KOL.jasna, { kat: a }); }
  b.blok(0, h + 2.65, 0, 0.9, 0.5, 0.9, KOL.ciemnyKamien).daszek(0, h + 3.1, 0, 0.5, 1.2, OGIEN, 5, 0.4, 2);
  return b.proporzec(1.55, h + 0.5, 0, 1, 2, 0).proporzec(0, h + 0.5, 1.55, 1, 2, Math.PI / 2);
}
function zagroda(): Budowla {
  const b = new Budowla(401), R = 4.3, pts: [number, number][] = [];
  for (let i = 0; i <= 13; i++) { const a = 0.24 + (i / 13) * (6.283 - 0.48); pts.push([Math.cos(a) * R, Math.sin(a) * R]); }
  b.plot(pts, 1); wiata(b, -2.5, 0, 1.9, 3, 1.6, true, 0);
  kopiec(b, -2.4, 0.8, 0.7, 0.7, K.siano, 402); b.blok(1.4, 0, -2.4, 1.9, 0.4, 0.6, KOL.jasna).blok(1.4, 0.36, -2.4, 1.6, 0.06, 0.4, hex('#3b4a4c'));
  return b.snopek(-2.9, -0.9).snopek(-2.3, -1.1, 0.9);
}

// ───────── Zwierzęta ─────────
interface Budowa { dl: number; gr: number; wys: number; noga: number; szyja: number; glowa: number; grzbiet?: number }
/** Sierść jest biała i dostaje barwę każdej sztuki z osobna. `pasie` opuszcza głowę do trawy. */
function zwierz(p: Budowa, pasie: boolean, dodaj: (b: Budowla, gx: number, gy: number) => void): Budowla {
  const b = new Budowla(1), L = p.dl, y = p.noga, s = { tryb: 1 }, gx = L / 2 + (pasie ? 0.32 : 0.2) * L * 0.6, gy = pasie ? y * 0.42 : y + p.wys + p.szyja * 0.8;
  b.cienPod(0, 0, L * 0.5);
  for (const x of [-L * 0.38, L * 0.36]) for (const z of [-p.gr * 0.32, p.gr * 0.32]) b.blok(x, 0, z, p.gr * 0.26, y + 0.1, p.gr * 0.24, razy(GRACZ, 0.6), s).blok(x, 0, z, p.gr * 0.28, 0.1, p.gr * 0.26, K.kopyto);
  b.blok(0, y, 0, L, p.wys, p.gr, GRACZ, s); if (p.grzbiet) b.blok(L * 0.26, y + p.wys * 0.7, 0, L * 0.4, p.wys * 0.3 + p.grzbiet, p.gr * 0.85, razy(GRACZ, 0.92), { tryb: 1, zwez: 0.7 });
  b.rura([[L * 0.4, y + p.wys * 0.7, 0], [gx, gy, 0]], [p.gr * 0.36, p.gr * 0.25], 5, () => razy(GRACZ, 0.95), 1, true);
  b.blok(gx + p.glowa * 0.3, gy - p.glowa * 0.28, 0, p.glowa, p.glowa * 0.55, p.glowa * 0.5, razy(GRACZ, 1.05), { tryb: 1, zwez: 0.85 }).blok(gx + p.glowa * 0.85, gy - p.glowa * 0.26, 0, p.glowa * 0.22, p.glowa * 0.36, p.glowa * 0.38, razy(GRACZ, 0.45), s);
  for (const z of [-1, 1]) b.blok(gx - p.glowa * 0.1, gy + p.glowa * 0.2, z * p.glowa * 0.32, p.glowa * 0.12, p.glowa * 0.3, p.glowa * 0.2, razy(GRACZ, 0.75), s);
  dodaj(b, gx, gy);
  return b;
}
const sarna = (pasie: boolean) => zwierz({ dl: 1.15, gr: 0.42, wys: 0.48, noga: 0.68, szyja: 0.5, glowa: 0.36 }, pasie, (b, gx, gy) => {
  b.blok(-0.62, 0.9, 0, 0.14, 0.24, 0.22, hex('#b3a88e'));
  for (const z of [-1, 1]) b.drag([gx, gy + 0.08, z * 0.08], [gx - 0.1, gy + 0.5, z * 0.2], 0.035, K.rog).drag([gx - 0.06, gy + 0.34, z * 0.16], [gx + 0.14, gy + 0.5, z * 0.2], 0.03, K.rog);
});
const tur = (pasie: boolean) => zwierz({ dl: 1.9, gr: 0.82, wys: 0.85, noga: 0.62, szyja: 0.12, glowa: 0.62, grzbiet: 0.26 }, pasie, (b, gx, gy) => {
  b.drag([-0.95, 1.4, 0], [-1.1, 0.5, 0], 0.05, KOL.belka);
  for (const z of [-1, 1]) b.drag([gx, gy + 0.12, z * 0.16], [gx + 0.12, gy + 0.2, z * 0.52], 0.07, K.rog).drag([gx + 0.12, gy + 0.2, z * 0.52], [gx + 0.42, gy + 0.55, z * 0.5], 0.05, K.rog);
});
const kon = (pasie: boolean) => zwierz({ dl: 1.6, gr: 0.55, wys: 0.66, noga: 0.84, szyja: 0.72, glowa: 0.55 }, pasie, (b, gx, gy) => {
  const g = razy(GRACZ, 0.3), s = { tryb: 1 };
  b.rura([[0.55, 1.62, 0], [gx - 0.12, gy + 0.18, 0]], [0.13, 0.09], 4, () => g, 1, true); b.blok(-0.92, 0.5, 0, 0.16, 0.95, 0.16, g, { ...s, zwez: 1.3 });
});
/** Ptak w locie: skrzydła w górze albo w dole; `siedzi` to ptak na ziemi. */
function ptak(poza: 'gora' | 'dol' | 'siedzi'): Budowla {
  const b = new Budowla(1), s = { tryb: 1 }, y = poza === 'siedzi' ? 0.16 : 0;
  b.blok(0, y, 0, 0.42, 0.2, 0.2, GRACZ, s).blok(0.26, y + 0.12, 0, 0.17, 0.16, 0.15, razy(GRACZ, 0.85), s).blok(0.4, y + 0.16, 0, 0.12, 0.06, 0.06, K.rog).blok(-0.3, y + 0.05, 0, 0.24, 0.05, 0.14, razy(GRACZ, 0.7), s);
  if (poza === 'siedzi') return b.blok(0, 0, 0, 0.04, 0.18, 0.12, K.kopyto);
  const v = poza === 'gora' ? 0.42 : -0.24;
  for (const z of [-1, 1]) { const q: V[] = [[0.16, 0.16, z * 0.08], [-0.14, 0.16, z * 0.08], [-0.16, 0.16 + v, z * 0.72], [0.06, 0.16 + v, z * 0.72]], k = razy(GRACZ, 0.8); b.czworo(q[0], q[1], q[2], q[3], k, 1); b.czworo(q[3], q[2], q[1], q[0], k, 1); }
  return b;
}

// ───────── Skarby pod głównym budynkiem ─────────
const SKLAD: Record<Exclude<Skarb, 'woly' | 'konie'>, () => Budowla> = {
  smola: () => { const b = new Budowla(411); b.beczka(0, 0, 1.1).beczka(0.75, 0.3).beczka(0.2, 0.8); b.blok(0, 0.86, 0, 0.46, 0.06, 0.46, K.smola).blok(0.75, 0.78, 0.3, 0.42, 0.06, 0.42, K.smola); return b.drag([0, 0.8, 0], [0.4, 1.7, -0.2], 0.05, KOL.jasna); },
  popiol: () => { const b = new Budowla(412); kopiec(b, 0, 0, 0.8, 0.85, K.popiol, 412); return b.blok(0.8, 0, 0.5, 0.5, 0.55, 0.42, KOL.plotno, { zwez: 0.7 }).drag([0.1, 0.6, 0], [0.5, 1.7, -0.3], 0.05, KOL.jasna); },
  wapno: () => { const b = new Budowla(413); for (let i = 0; i < 6; i++) b.blok(((i % 3) - 1) * 0.56, i > 2 ? 0.4 : 0, i > 2 ? 0.1 : 0, 0.52, 0.4, 0.5, razy(K.wapno, 0.85 + hash(i, 1, 413) * 0.2)); kopiec(b, 0.2, 0.9, 0.55, 0.45, K.wapno, 414); return b; },
  zelazo: () => { const b = new Budowla(415), z = hex('#6b7076'); for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) b.blok((i - (2 - r) / 2) * 0.5, r * 0.24, 0, 0.42, 0.24, 1, razy(z, 0.8 + hash(i, r, 415) * 0.5), { zwez: 0.8 }); return b.blok(1.1, 0, 0.2, 0.4, 0.45, 0.4, KOL.belka).blok(1.1, 0.45, 0.2, 0.75, 0.22, 0.3, KOL.zelazo); },
  ziola: () => { const b = new Budowla(416); for (const z of [-0.9, 0.9]) b.slup(0, 0, z, 1.6, 0.12, KOL.belka); for (const y of [0.85, 1.5]) { b.drag([0, y, -0.95], [0, y, 0.95], 0.05, KOL.jasna); for (let i = 0; i < 4; i++) b.daszek(0, y, -0.65 + i * 0.44, 0.19, -0.58, i % 2 ? K.ziele : K.suche, 5, 0); } return b; },
};
/** Proporzec na maszcie: czyja załoga trzyma lokację. */
const maszt = (): Budowla => new Budowla(421).flaga(0, -0.2, 0, 4.6, 1.9, 1.3) as Budowla;

/** Model lokacji zależnie od tego, co się z nią stało. */
export function modelLokacji(typ: TypLokacji, gotowa: boolean): string {
  if (typ === 'sarny') return '';
  if (typ === 'tury' || typ === 'tabun') return gotowa ? 'zagroda' : '';
  if (typ === 'boss') return '';
  if (LOKACJE[typ].moc) return `posterunek${gotowa ? 1 : 0}`;
  return `l_${typ}${gotowa ? 1 : 0}`;
}
export const ZWIERZETA = ['sarna', 'tur', 'kon'] as const;
export type Zwierze = (typeof ZWIERZETA)[number];
Object.assign(MODELE, {
  // Dla znalezisk „gotowa” znaczy: jeszcze pełna
  l_woz0: () => woz(false), l_woz1: () => woz(true), l_spizarnia0: () => spizarnia(false), l_spizarnia1: () => spizarnia(true),
  l_tulacze0: () => tulacze(false), l_tulacze1: () => tulacze(true), l_zbrojownia0: () => zbrojownia(false), l_zbrojownia1: () => zbrojownia(true),
  l_smolarnia0: () => smolarnia(false), l_smolarnia1: () => smolarnia(true), l_popielarnia0: () => popielarnia(false), l_popielarnia1: () => popielarnia(true),
  l_wapiennik0: () => wapiennik(false), l_wapiennik1: () => wapiennik(true), l_kopalnia0: () => kopalnia(false), l_kopalnia1: () => kopalnia(true),
  l_zielarka0: () => zielarka(false), l_zielarka1: () => zielarka(true), l_straznica0: () => straznica(false), l_straznica1: () => straznica(true),
  zagroda, maszt, sarna: () => sarna(false), sarnaPasie: () => sarna(true), tur: () => tur(false), turPasie: () => tur(true), kon: () => kon(false), konPasie: () => kon(true),
  ptakGora: () => ptak('gora'), ptakDol: () => ptak('dol'), ptakSiedzi: () => ptak('siedzi'),
  ...Object.fromEntries(Object.entries(SKLAD).map(([k, f]) => [`skarb_${k}`, f])),
} satisfies Record<string, () => Bryla>);
/** Skąd dymi działająca lokacja. */
export const DYM_LOKACJI: Partial<Record<TypLokacji, V[]>> = { smolarnia: [[-1.4, 4.2, -0.3]], popielarnia: [[-1.7, 2.3, -1.4], [-1.9, 1.9, 1.5]], wapiennik: [[-1.1, 4.6, 0]], zielarka: [[-1, 5.8, -0.4]] };
