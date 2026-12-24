// Miejsce, które budynek zajmuje na ziemi: prostokąt obrócony tak jak on sam. Stąd wiadomo, czy dwa budynki się mieszczą,
// czy pola stykają się bokami i gdzie postawić następny, żeby stał z poprzednimi w równym rzędzie.
import { cos, hypot, sin } from '../mapa/liczby';
import type { Punkt } from '../mapa/swiat';
import { BUDYNKI, type Rodzaj } from './zasady';

/** `a` to połowa długości w stronę, w którą budynek stoi przodem, a `b` połowa szerokości w poprzek. */
export interface Obrys extends Punkt { kat: number; a: number; b: number }
export interface Miejsce extends Punkt { kat: number }
type Stoi = Punkt & { rodzaj: Rodzaj; obrot: number };

export const CWIERC = Math.PI / 2;
/** Tyle zostaje między budynkami, żeby dało się między nimi przejść. Pola stykają się miedzą. */
export const PRZEJSCIE = 0.5;
/** Najwięcej budynków, które da się postawić jednym przeciągnięciem. */
const W_RZEDZIE = 24;

export const obrys = (r: Rodzaj, x: number, z: number, kat: number): Obrys => ({ x, z, kat, a: BUDYNKI[r].bok[0], b: BUDYNKI[r].bok[1] });
export const obrysBudynku = (b: Stoi): Obrys => obrys(b.rodzaj, b.x, b.z, b.obrot);

/** Odległość punktu od obrysu; 0, gdy jest w środku. */
export function odObrysu(q: Obrys, x: number, z: number): number {
  const c = cos(q.kat), k = sin(q.kat), dx = x - q.x, dz = z - q.z;
  return hypot(Math.max(0, Math.abs(dx * c + dz * k) - q.a), Math.max(0, Math.abs(dz * c - dx * k) - q.b));
}
/** Ile miejsca jest między dwoma obrysami; mniej niż zero, gdy na siebie zachodzą. */
export function odstep(p: Obrys, q: Obrys): number {
  const dx = q.x - p.x, dz = q.z - p.z, r = cos(q.kat - p.kat), t = sin(q.kat - p.kat), c = Math.abs(r), k = Math.abs(t);
  const cp = cos(p.kat), sp = sin(p.kat), cq = cos(q.kat), sq = sin(q.kat);
  return Math.max(
    Math.abs(dx * cp + dz * sp) - p.a - q.a * c - q.b * k, Math.abs(dz * cp - dx * sp) - p.b - q.a * k - q.b * c,
    Math.abs(dx * cq + dz * sq) - q.a - p.a * c - p.b * k, Math.abs(dz * cq - dx * sq) - q.b - p.a * k - p.b * c,
  );
}
/** Którym bokiem `p` styka się z `q`: 0 przód, 1 prawy, 2 tył, 3 lewy, a -1, gdy żadnym. Muszą stać równo i mieć wspólne co najmniej pół boku. */
export function styk(p: Obrys, q: Obrys): number {
  const n = Math.round((q.kat - p.kat) / CWIERC), skos = q.kat - p.kat - n * CWIERC;
  if (Math.abs(skos) > 0.03) return -1;
  const c = cos(p.kat), k = sin(p.kat), dx = q.x - p.x, dz = q.z - p.z, u = dx * c + dz * k, w = dz * c - dx * k, [qa, qb] = n % 2 ? [q.b, q.a] : [q.a, q.b];
  const wspolne = (od: number, m: number, i: number) => Math.min(m, od + i) - Math.max(-m, od - i);
  if (Math.abs(Math.abs(u) - p.a - qa) < 0.4 && wspolne(w, p.b, qb) >= Math.min(p.b, qb)) return u > 0 ? 0 : 2;
  if (Math.abs(Math.abs(w) - p.b - qb) < 0.4 && wspolne(u, p.a, qa) >= Math.min(p.a, qa)) return w > 0 ? 1 : 3;
  return -1;
}

/** Ile miejsca musi zostać między budynkami tych rodzajów. */
export const przerwa = (a: Rodzaj, b: Rodzaj): number => (a === 'pole' && b === 'pole' ? 0 : PRZEJSCIE);
/** Miejsca, w których nowy budynek stanie równo przy tym, który już stoi: z każdej strony na środku albo z bokiem w jednej linii. */
export function przylega(r: Rodzaj, q: Stoi, kat: number): Miejsce[] {
  const n = Math.round((kat - q.obrot) / CWIERC), k = q.obrot + n * CWIERC, [a, b] = BUDYNKI[r].bok, [qa, qb] = BUDYNKI[q.rodzaj].bok, [pa, pb] = n % 2 ? [b, a] : [a, b];
  const c = cos(q.obrot), s = sin(q.obrot), d = przerwa(r, q.rodzaj), out: Miejsce[] = [], na = (u: number, w: number) => out.push({ x: q.x + u * c - w * s, z: q.z + u * s + w * c, kat: k });
  for (const e of [1, -1]) {
    for (const w of Math.abs(qb - pb) > 0.1 ? [0, qb - pb, pb - qb] : [0]) na(e * (qa + pa + d), w);
    for (const u of Math.abs(qa - pa) > 0.1 ? [0, qa - pa, pa - qa] : [0]) na(u, e * (qb + pb + d));
  }
  return out;
}
/** Równy rząd albo cały prostokąt takich samych budynków od jednego miejsca do kursora, w kolejności stawiania. */
export function rzedy(r: Rodzaj, od: Miejsce, ku: Punkt): Miejsce[] {
  const [a, b] = BUDYNKI[r].bok, d = przerwa(r, r), c = cos(od.kat), s = sin(od.kat), dx = ku.x - od.x, dz = ku.z - od.z, pu = a * 2 + d, pw = b * 2 + d;
  const u = Math.round((dx * c + dz * s) / pu), w = Math.round((dz * c - dx * s) / pw), out: Miejsce[] = [];
  // Najpierw wzdłuż dłuższego boku, żeby przy braku materiałów stanął cały pierwszy rząd, a nie kawałek każdego
  const [n, m] = Math.abs(u) >= Math.abs(w) ? [u, w] : [w, u], wzdluz = Math.abs(u) >= Math.abs(w);
  for (let j = 0; j <= Math.abs(m); j++) for (let i = 0; i <= Math.abs(n) && out.length < W_RZEDZIE; i++) {
    const [iu, iw] = wzdluz ? [i * Math.sign(n), j * Math.sign(m)] : [j * Math.sign(m), i * Math.sign(n)];
    out.push({ x: od.x + iu * pu * c - iw * pw * s, z: od.z + iu * pu * s + iw * pw * c, kat: od.kat });
  }
  return out;
}
