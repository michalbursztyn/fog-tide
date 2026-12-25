// Równe stawianie: jak obrócić nowy budynek i do czego go dosunąć. Tego samego używa kursor gracza i bot.
import { atan2, cos, hypot, sin } from '../mapa/liczby';
import type { Punkt } from '../mapa/swiat';
import { CWIERC, przylega, type Miejsce } from './obrys';
import type { Budynek, Osada, Stan } from './stan';
import { OS_OSADY, type Rodzaj } from './zasady';

/** Z tak daleka nowy budynek ustawia się według tego, który już stoi, a z tak bliska sam się do niego dosuwa. */
const WZOR = 16, DOSUWA = { pole: 2.6, inny: 1.9 };
/** Budynek obrócony bardziej niż o tyle względem sąsiada stoi krzywo celowo i niczego się nie trzyma. */
const KRZYWO = 0.2;
const odl = (a: Punkt, b: Punkt) => hypot(a.x - b.x, a.z - b.z);

/** Budynki, do których warto równać: schody trzymają się skały, a przystanie wody. */
function sasiedzi(s: Stan, o: Osada, p: Punkt): Budynek[] {
  return s.budynki.filter((b) => b.rodzaj !== 'schody' && b.rodzaj !== 'przystan' && odl(b, p) < WZOR && s.osada(b.osada).gracz === o.gracz).sort((a, b) => odl(a, p) - odl(b, p) || a.id - b.id);
}
/** Obrót, który budynek dostaje sam z siebie: równo z najbliższym sąsiadem albo z osadą, a z czterech stron przodem do głównego budynku. */
export function samObrot(s: Stan, o: Osada, r: Rodzaj, p: Punkt): number {
  const doSrodka = atan2(o.z - p.z, o.x - p.x);
  if (r === 'przystan') return s.katWody(p.x, p.z) ?? doSrodka;
  if (r === 'schody') return 0;
  if (r === 'wrota') return doSrodka;
  const [wzor] = sasiedzi(s, o, p), os = wzor ? wzor.obrot : OS_OSADY;
  // Łan musi biec w jedną stronę, więc pole przy polu nie odwraca się do środka
  if (r === 'pole' && wzor?.rodzaj === 'pole') return os;
  // Trebusz patrzy w stronę najbliższej znanej osady rywala, reszta do środka
  const cel = r === 'trebusz' ? s.osady.filter((q) => q.gracz !== o.gracz && s.mgla.zna(o.gracz, q)).sort((a, b) => hypot(a.x - p.x, a.z - p.z) - hypot(b.x - p.x, b.z - p.z) || a.id - b.id)[0] : undefined, ku = cel ? atan2(cel.z - p.z, cel.x - p.x) : doSrodka;
  return os + Math.round((ku - os) / CWIERC) * CWIERC;
}
/** Wolne miejsce tuż obok: najchętniej takie, w którym budynek stanie równo z sąsiadem, a gdy kursor trafił w zajęte, to najbliższe wolne. */
export function dosun(s: Stan, o: Osada, r: Rodzaj, p: Punkt, kat: number): Miejsce | null {
  if (r === 'przystan' || r === 'schody' || r === 'wrota') return null;
  const zasieg = r === 'pole' ? DOSUWA.pole : DOSUWA.inny;
  const rowno = sasiedzi(s, o, p).slice(0, 6)
    .filter((b) => { const d = (kat - b.obrot) / CWIERC; return Math.abs(d - Math.round(d)) * CWIERC < KRZYWO; })
    .flatMap((b) => przylega(r, b, kat)).filter((m) => odl(m, p) < zasieg).sort((a, b) => odl(a, p) - odl(b, p))
    .find((m) => !s.czemuNieTu(o, r, m.x, m.z, m.kat));
  if (rowno || !s.czemuNieTu(o, r, p.x, p.z, kat)) return rowno ?? null;
  for (let d = 0.6; d <= zasieg; d += 0.6) for (let i = 0; i < 12; i++) { const x = p.x + cos(kat + i * 0.5236) * d, z = p.z + sin(kat + i * 0.5236) * d; if (!s.czemuNieTu(o, r, x, z, kat)) return { x, z, kat }; }
  return null;
}
/** Kąt sprowadzony do jednego pełnego obrotu, żeby po wielu naciśnięciach klawisza liczba nie rosła bez końca. */
export const wObrocie = (k: number): number => atan2(sin(k), cos(k));
