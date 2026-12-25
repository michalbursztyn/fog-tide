// Którędy biegnie mur osady. Kształt wynika z tego, co i gdzie stoi: mur otacza domy, warsztaty i wieże jak napięta lina,
// więc idzie najkrótszą drogą, a pola, drwale i kamieniołomy zostawia za sobą, jeśli tylko się da.
// Tutaj jest sama geometria i to, w którym miejscu mur jeszcze stoi. Walkę o niego liczy `pole.ts`.
import { atan2, cos, hypot, sin } from '../mapa/liczby';
import { N, pole, type Punkt } from '../mapa/swiat';
import { opis } from './lokacje';
import { obrysBudynku, type Obrys } from './obrys';
import type { Osada, Stan } from './stan';
import { dlugosc, naDrodze } from './teren';
import type { Rodzaj } from './zasady';

/** Mur to zamknięta linia dookoła głównego budynku: w tylu kierunkach, co równe kąty, wiadomo, jak daleko stoi. */
const K = 96, KAT = (2 * Math.PI) / K;
const KIER = Array.from({ length: K }, (_, i) => ({ c: cos(i * KAT), s: sin(i * KAT) }));
/** Te budynki mur otacza zawsze. Reszta to miejsca pracy na ziemi, w lesie, pod skałą i nad wodą. */
export const W_MURZE = new Set<Rodzaj>(['chata', 'mlyn', 'warsztat', 'koszary', 'wieza', 'targ', 'spichlerz', 'karczma', 'browar', 'cegielnia', 'platnerz', 'kuchnia', 'plac', 'jarmark', 'gosciniec', 'zagroda', 'szyb', 'smolarnia', 'klatki', 'trebusz', 'kantor']);
/** Dookoła głównego budynku zostaje plac dla załogi, a między murem i domami przejście. */
const PLAC = 12.5, PRZEJSCIE = 2.2;
/** Tak daleko od cudzego muru musi stanąć budynek, żeby zmieścił się jeszcze jego własny. */
export const odCudzego = (r: Rodzaj): number => (W_MURZE.has(r) ? PRZEJSCIE : 0.35) + 0.9;
/** Mur nie skręca ostrzej, niż mówi ta liczba: o tyle razy najwyżej skraca się odległość od środka w następnym kierunku. */
const SKRET = 0.72;
const ODCINEK = 7, BRAMA = 6.4;
/** Połowa szerokości samego przejazdu w bramie. */
export const PRZEJAZD = 1.7;

/** Kawałek muru, który stoi albo pada w całości. `od` i `dl` to początek i długość mierzone wzdłuż muru. */
export interface Odcinek extends Punkt {
  od: number; dl: number;
  /** Dokąd patrzy na zewnątrz. */ kat: number;
  brama: boolean;
  /** Czy da się pod niego podejść i wejść tędy do środka: pod urwiskiem i nad wodą się nie da. */ dostep: boolean;
  /** Ile jeszcze wytrzyma. Zero i mniej to wyłom; ujemna liczba mówi, ile gruzu trzeba najpierw uprzątnąć. */ zycie: number;
}
export interface Obwod extends Punkt {
  /** Odległość muru od środka w każdym kierunku i długość muru do tego miejsca. */
  r: number[]; s: number[]; dl: number;
  najdalej: number; najblizej: number;
  odcinki: Odcinek[];
}

// ───────── Pytania o gotowy mur ─────────
const wKole = (i: number): number => (i < 0 ? i + K : i >= K ? i - K : i);
const kierunek = (x: number, z: number): number => { const a = atan2(z, x) / KAT; return wKole(Math.floor(a < 0 ? a + K : a)); };
const rog = (w: Obwod, i: number): Punkt => { const k = wKole(i); return { x: w.x + KIER[k].c * w.r[k], z: w.z + KIER[k].s * w.r[k] }; };
/** Jak daleko od muru jest to miejsce: na zewnątrz liczba dodatnia, w środku ujemna. */
export function odMuru(w: Obwod, x: number, z: number): number {
  const k = kierunek(x - w.x, z - w.z), a = rog(w, k), b = rog(w, k + 1), dx = b.x - a.x, dz = b.z - a.z, l = hypot(dx, dz) || 1;
  return ((x - a.x) * dz - (z - a.z) * dx) / l;
}
export const wSrodku = (w: Obwod, x: number, z: number): boolean => { const d = hypot(x - w.x, z - w.z); return d < w.najblizej || (d <= w.najdalej && odMuru(w, x, z) <= 0); };
/** Miejsce na murze najbliższe temu punktowi, mierzone wzdłuż muru. */
export function wzdluz(w: Obwod, x: number, z: number): number {
  const k = kierunek(x - w.x, z - w.z);
  let naj = Infinity, s = 0;
  for (let i = k - 7; i <= k + 7; i++) {
    const j = wKole(i), a = rog(w, j), b = rog(w, j + 1), dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)), d = hypot(a.x + dx * t - x, a.z + dz * t - z);
    if (d < naj) { naj = d; s = w.s[j] + Math.sqrt(l2) * t; }
  }
  return s >= w.dl ? s - w.dl : s;
}
/** Punkt na murze i kierunek na zewnątrz. */
export function naMurze(w: Obwod, s: number): Punkt & { kat: number } {
  s = ((s % w.dl) + w.dl) % w.dl;
  let a = 0, b = K;
  while (b - a > 1) { const m = (a + b) >> 1; if (w.s[m] <= s) a = m; else b = m; }
  const p = rog(w, a), q = rog(w, a + 1), l = hypot(q.x - p.x, q.z - p.z) || 1, t = (s - w.s[a]) / l;
  return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t, kat: atan2(-(q.x - p.x), q.z - p.z) };
}
/** Ile muru dzieli dwa miejsca, krótszą stroną. */
export const poMurze = (w: Obwod, a: number, b: number): number => { const d = Math.abs(a - b) % w.dl; return Math.min(d, w.dl - d); };
export const odcinekW = (w: Obwod, s: number): Odcinek => w.odcinki.find((q) => (s >= q.od && s < q.od + q.dl) || s + w.dl < q.od + q.dl) ?? w.odcinki[0];
/** O ile dalej wzdłuż muru leży `s` niż `c`; ujemne, gdy bliżej jest w drugą stronę. */
export const wzgledem = (w: Obwod, s: number, c: number): number => { const d = (((s - c) % w.dl) + w.dl) % w.dl; return d > w.dl / 2 ? d - w.dl : d; };
export const srodekOdcinka = (q: Odcinek): number => q.od + q.dl / 2;
export const odcinekPrzy = (w: Obwod, p: Punkt): Odcinek => odcinekW(w, wzdluz(w, p.x, p.z));
/** Punkt tuż przed murem albo, gdy `d` jest ujemne, tuż za nim. */
export const przed = (q: Punkt & { kat: number }, d: number): Punkt => ({ x: q.x + cos(q.kat) * d, z: q.z + sin(q.kat) * d });

/** Czy przez ten mur jest gdzie przejść. */
export const wylomy = (w: Obwod): Odcinek[] => w.odcinki.filter((q) => q.zycie <= 0 && q.dostep);
/** Najbliższy odcinek, pod który da się podejść. */
export const doSzturmu = (w: Obwod, p: Punkt): Odcinek => { const s = wzdluz(w, p.x, p.z); let best = w.odcinki[0], naj = Infinity; for (const q of w.odcinki) { const d = Math.abs(wzgledem(w, s, srodekOdcinka(q))) - q.dl / 2 + (q.dostep ? 0 : 500); if (d < naj) { naj = d; best = q; } } return best; };
/** Które pola mapy zajmuje mur, a które brama gracza; wyłom jest pusty. */
export function pola(w: Obwod, gracz: number): { i: number; co: number }[] {
  const out: { i: number; co: number }[] = [];
  for (const q of w.odcinki) {
    if (q.zycie <= 0) continue;
    for (let t = 0; t < q.dl; t += 0.4) {
      const m = naMurze(w, q.od + t), brama = q.brama && Math.abs(t - q.dl / 2) < PRZEJAZD;
      for (const d of [-0.6, 0, 0.6]) { const p = przed(m, d); out.push({ i: pole(p.x, p.z), co: brama ? gracz + 2 : 1 }); }
    }
  }
  // Brama na końcu, żeby słupki obok nie zasłoniły przejazdu
  return out.sort((a, b) => a.co - b.co);
}
/** Mur o stałym promieniu: taki mają ludy, i pada od razu cały. */
export function okrag(p: Punkt, promien: number, zycie: number): Obwod {
  const w = zPromieni(p, new Array<number>(K).fill(promien));
  w.odcinki = [{ ...naMurze(w, 0), od: 0, dl: w.dl + 1, brama: false, dostep: true, zycie }];
  return w;
}
function zPromieni(o: Punkt, r: number[]): Obwod {
  const w: Obwod = { x: o.x, z: o.z, r, s: [0], dl: 0, najdalej: Math.max(...r), najblizej: 0, odcinki: [] };
  for (let i = 0; i < K; i++) { const a = rog(w, i), b = rog(w, i + 1); w.s.push((w.dl += hypot(b.x - a.x, b.z - a.z))); }
  w.najblizej = Math.min(...r) * cos(KAT / 2) - 0.01;
  return w;
}

// ───────── Wytyczanie ─────────
/** Skąd dokąd promień ze środka idzie przez prostokąt; null, gdy go mija. */
function przez(q: Obrys, luz: number, o: Punkt, i: number): [number, number] | null {
  const c = cos(q.kat), s = sin(q.kat), px = o.x - q.x, pz = o.z - q.z, u = px * c + pz * s, v = pz * c - px * s, du = KIER[i].c * c + KIER[i].s * s, dv = KIER[i].s * c - KIER[i].c * s;
  let a = 0, b = 1e9;
  for (const [p, d, m] of [[u, du, q.a + luz], [v, dv, q.b + luz]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) > m) return null; continue; }
    const t0 = (-m - p) / d, t1 = (m - p) / d;
    a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1));
  }
  return a < b ? [a, b] : null;
}
/** Napina linę: nie schodzi poniżej `min`, nie wychodzi ponad `max`, a poza tym biegnie prosto. */
function napnij(min: number[], max: number[]): number[] {
  const r = min.map((m, i) => Math.max(m, Math.min(max[i], m)));
  const c2 = 2 * cos(KAT);
  for (let n = 0; n < 4000; n++) {
    let ruch = 0;
    for (let i = 0; i < K; i++) {
      const a = r[wKole(i - 1)], b = r[wKole(i + 1)], prosto = (c2 * a * b) / (a + b), chce = r[i] + (prosto - r[i]) * 1.6, nowe = Math.max(min[i], Math.min(max[i], chce));
      ruch = Math.max(ruch, Math.abs(nowe - r[i])); r[i] = nowe;
    }
    if (ruch < 0.004) break;
  }
  return r;
}
/** Żeby mur nie robił wąskich zaułków, blisko dalekiego domu też musi stać dalej. */
function lagodnie(min: number[]): number[] {
  const m = [...min];
  for (const kier of [1, -1]) for (let n = 0; n < K * 2; n++) { const i = kier > 0 ? n % K : K - 1 - (n % K), p = wKole(i - kier); m[i] = Math.max(m[i], m[p] * SKRET); }
  return m;
}
/** Odległości muru od środka dla tego, co stoi w osadzie. `stary` to mur, którego nowy nie może ominąć od środka. */
export function ksztalt(s: Stan, o: Osada, stary?: Obwod, nowe: (Obrys & { rodzaj: Rodzaj })[] = []): number[] {
  const { teren } = s, R = 44, blisko = s.budynki.filter((b) => hypot(b.x - o.x, b.z - o.z) < R && b.rodzaj !== 'schody');
  let min = stary ? stary.r.map((v) => v) : new Array<number>(K).fill(PLAC);
  const obejmij = (q: Obrys, luz: number) => {
    for (let i = 0; i < K; i++) { const t = przez(q, luz, o, i); if (t) min[i] = Math.max(min[i], t[1]); }
    // Róg, który wypada między dwoma kierunkami, też musi się zmieścić
    for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const a = (q.a + luz) * u, b = (q.b + luz) * v, x = q.x + a * cos(q.kat) - b * sin(q.kat) - o.x, z = q.z + a * sin(q.kat) + b * cos(q.kat) - o.z, d = hypot(x, z) / cos(KAT / 2), k = kierunek(x, z); for (const j of [k, wKole(k + 1)]) min[j] = Math.max(min[j], d); }
  };
  const swoj = (b: { rodzaj: Rodzaj; osada: number }) => b.osada === o.id && W_MURZE.has(b.rodzaj);
  let obok: Obrys[] = [];
  for (const b of blisko) if (swoj(b)) obejmij(obrysBudynku(b), PRZEJSCIE); else obok.push(obrysBudynku(b));
  for (const q of nowe) if (W_MURZE.has(q.rodzaj)) obejmij(q, PRZEJSCIE); else obok.push(q);
  for (const l of s.kraina.lokacje) if (hypot(l.x - o.x, l.z - o.z) < R && opis(l).rodzaj !== 'stado' && opis(l).rodzaj !== 'lud') obok.push({ x: l.x, z: l.z, kat: 0, a: opis(l).r, b: opis(l).r });
  const obce = s.osady.flatMap((q) => (q !== o && q.obwod && hypot(q.x - o.x, q.z - o.z) < R + q.obwod.najdalej ? [q.obwod] : []));
  // Skraj mapy, urwisko i woda same bronią osady, więc mur, o ile może, staje przed nimi; tak samo przed murem sąsiada
  const natura = (m: number[]) => m.map((v, i) => {
    const { c, s: z } = KIER[i];
    let t = v, max = 200;
    for (; t < R; t += 1) { const x = o.x + c * t, y = o.z + z * t; if (x < 6 || y < 6 || x > N - 6 || y > N - 6) { max = Math.min(max, t); break; } if (max > 100 && t > v && obce.some((w) => odMuru(w, x, y) < 2.4 && hypot(x - w.x, y - w.z) < w.najdalej + 3)) { max = t - 0.5; break; } if (max > 100 && t > v + 1.5 && (teren.najblizsze(x, y, 0) < 0 || teren.woda(x, y) > 0.1)) max = t - 1.4; }
    return Math.max(v, max);
  });
  for (let proba = 0; ; proba++) {
    min = lagodnie(min);
    const brzeg = natura(min), max = [...brzeg], lina = napnij(min, brzeg), zostaje: Obrys[] = [];
    // Co leży w środku zabudowy albo czego nie da się ominąć, to mur też otacza
    for (const q of obok) {
      const k = kierunek(q.x - o.x, q.z - o.z), d = hypot(q.x - o.x, q.z - o.z), promienie = Array.from({ length: K }, (_, i) => przez(q, 0.25, o, i));
      if (d < lina[k] || promienie.some((t, i) => t && t[0] < min[i] - 0.05)) obejmij(q, 0.35);
      else { zostaje.push(q); promienie.forEach((t, i) => { if (t) max[i] = Math.min(max[i], Math.max(min[i], t[0])); }); }
    }
    if (zostaje.length === obok.length || proba > 40) {
      const r = napnij(min, max).map((v) => Math.round(v * 100) / 100), w = zPromieni(o, r);
      // Między promieniami róg pola mógł wystawać: wtedy i ono trafia do środka
      const zle = zostaje.filter((q) => styka(w, q));
      if (!zle.length || proba > 40) return r;
      for (const q of zle) obejmij(q, 0.35);
      obok = zostaje.filter((q) => !zle.includes(q));
      continue;
    }
    obok = zostaje;
  }
}
/** Czy mur przechodzi przez ten prostokąt. */
export function styka(w: Obwod, q: Obrys, luz = -0.3): boolean {
  if (Math.abs(hypot(q.x - w.x, q.z - w.z)) > w.najdalej + hypot(q.a, q.b) + 1 + Math.max(0, luz) * 1.5) return false;
  for (let i = 0; i < K; i++) for (let t = 0; t < 1; t += 0.34) { const a = rog(w, i), b = rog(w, i + 1), x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, c = cos(q.kat), k = sin(q.kat), dx = x - q.x, dz = z - q.z; if (Math.abs(dx * c + dz * k) < q.a + luz && Math.abs(dz * c - dx * k) < q.b + luz) return true; }
  return false;
}

// ───────── Bramy i odcinki ─────────
/** Dokąd da się dojść z zewnątrz i ze środka, nie przechodząc przez mur. */
function strony(s: Stan, w: Obwod): { zewn(p: Punkt): boolean; wewn(p: Punkt): boolean } {
  const { teren } = s, R = 56, B = 2 * R + 1, x0 = Math.floor(w.x) - R, z0 = Math.floor(w.z) - R, stan = new Uint8Array(B * B), stos: number[] = [];
  const wolne = (i: number) => { const x = x0 + (i % B) + 0.5, z = z0 + ((i / B) | 0) + 0.5; return x > 2 && z > 2 && x < N - 2 && z < N - 2 && teren.najblizsze(x, z, 0) >= 0; };
  const sr = (i: number) => wSrodku(w, x0 + (i % B) + 0.5, z0 + ((i / B) | 0) + 0.5);
  const rozlej = (start: number[], nr: number, w_: boolean) => {
    for (const i of start) if (!stan[i] && wolne(i) && sr(i) === w_) { stan[i] = nr; stos.push(i); }
    while (stos.length) {
      const i = stos.pop()!, a = i % B, b = (i / B) | 0, p = { x: x0 + a + 0.5, z: z0 + b + 0.5 };
      for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const A = a + da, C = b + db, j = C * B + A; if (A < 0 || C < 0 || A >= B || C >= B || stan[j] || !wolne(j) || sr(j) !== w_ || !teren.przejdzie(p.x, p.z, p.x + da, p.z + db, true)) continue; stan[j] = nr; stos.push(j); }
    }
  };
  const brzeg: number[] = [], srodek: number[] = [];
  for (let i = 0; i < B; i++) brzeg.push(i, (B - 1) * B + i, i * B, i * B + B - 1);
  for (let b = -10; b <= 10; b++) for (let a = -10; a <= 10; a++) srodek.push((R + b) * B + R + a);
  rozlej(brzeg, 1, false); rozlej(srodek, 2, true);
  const jest = (p: Punkt, nr: number) => { const a = Math.floor(p.x) - x0, b = Math.floor(p.z) - z0; return a >= 0 && b >= 0 && a < B && b < B && stan[b * B + a] === nr; };
  return { zewn: (p) => jest(p, 1), wewn: (p) => jest(p, 2) };
}
/** Jak bardzo mur skręca w tym miejscu na długości bramy. */
const skret = (w: Obwod, s: number): number => { const a = naMurze(w, s - 2.4).kat, b = naMurze(w, s + 2.4).kat, d = b - a; return Math.abs(atan2(sin(d), cos(d))); };
/** Stawia bramy na drogach, które wychodzą z osady, i dzieli resztę muru na odcinki. `stary` oddaje swoje bramy i to, co już zniszczono. */
export function wytycz(s: Stan, o: Osada, r: number[], stary?: Obwod | null): Obwod {
  const w = zPromieni(o, r), { swiat } = s.teren, { zewn, wewn } = strony(s, w), bramy: number[] = [];
  const przejscie = (p: number): boolean => { const m = naMurze(w, p), a = przed(m, 1.7), b = przed(m, -1.7); return zewn(a) && wewn(b) && s.teren.prosto(a.x, a.z, b.x, b.z, true); };
  /** Najbliższe miejsce, w którym mur biegnie prosto i da się przejść na drugą stronę. */
  const dopasuj = (p: number): number | null => { let best: number | null = null, naj = 1.2; for (let d = 0; d <= 5; d += 0.5) for (const e of d ? [d, -d] : [0]) { const k = skret(w, p + e) + d * 0.06; if (k < naj && przejscie(p + e)) { naj = k; best = p + e; } } return best; };
  const dodaj = (p: number | null) => { if (p !== null && bramy.length < 4 && !bramy.some((b) => poMurze(w, b, p) < 13)) bramy.push(((p % w.dl) + w.dl) % w.dl); };
  if (stary) for (const q of stary.odcinki) if (q.brama) { const k = wzdluz(w, q.x, q.z); dodaj(dopasuj(k) ?? k); }
  if (!stary) for (const cel of [...swiat.starty, ...swiat.znaki.slice(0, 7)]) {
    const d = s.teren.droga(s.dojscia(o), cel.x, cel.z), L = Math.min(dlugosc(d), 160);
    for (let t = 0; t < L; t += 0.5) { const p = naDrodze(d, t); if (!wSrodku(w, p.x, p.z)) { dodaj(dopasuj(wzdluz(w, p.x, p.z))); break; } }
  }
  // Osada bez drogi do ważnych miejsc też musi mieć którędy wyjść
  for (let i = 0; i < 24 && !bramy.length; i++) dodaj(dopasuj(wzdluz(w, w.x, w.z + 30) + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * w.dl) / 24));
  // Schody, które przecinają mur, zawsze mają bramę
  for (const b of s.budynki) if (b.schody && hypot(b.x - o.x, b.z - o.z) < w.najdalej + 12 && wSrodku(w, b.schody.dol.x, b.schody.dol.z) !== wSrodku(w, b.schody.gora.x, b.schody.gora.z)) { const k = wzdluz(w, b.x, b.z), blisko = bramy.findIndex((q) => poMurze(w, q, k) < 13); if (blisko >= 0) bramy[blisko] = k; else bramy.push(k); }
  bramy.sort((a, b) => a - b);
  const kawalek = (od: number, dl: number, brama: boolean) => {
    // Punkt, w którym najłatwiej wejść, najlepiej na samym środku
    let sr = od + dl / 2, dostep = false;
    for (const e of [0, 0.22, -0.22, 0.4, -0.4]) if (przejscie(od + dl * (0.5 + e))) { sr = od + dl * (0.5 + e); dostep = true; break; }
    w.odcinki.push({ ...naMurze(w, sr), od: ((od % w.dl) + w.dl) % w.dl, dl, brama, dostep, zycie: 0 });
  };
  if (!bramy.length) { const n = Math.max(3, Math.round(w.dl / ODCINEK)); for (let i = 0; i < n; i++) kawalek((i * w.dl) / n, w.dl / n, false); }
  bramy.forEach((b, i) => {
    kawalek(b - BRAMA / 2, BRAMA, true);
    const od = b + BRAMA / 2, dl = (i + 1 < bramy.length ? bramy[i + 1] : bramy[0] + w.dl) - BRAMA / 2 - od, n = Math.max(1, Math.round(dl / ODCINEK));
    for (let j = 0; j < n; j++) kawalek(od + (j * dl) / n, dl / n, false);
  });
  return w;
}
