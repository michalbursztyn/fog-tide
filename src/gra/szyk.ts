// Jak żołnierze stoją i idą: szereg jednego oddziału i ustawienie kilku oddziałów obok siebie.
// Same obliczenia, bez wiedzy o mapie, więc podgląd na ekranie pokazuje dokładnie to, co potem zrobi wojsko.
import { cos, sin } from '../mapa/liczby';
import type { Punkt } from '../mapa/swiat';
import { JEDNOSTKI, POLE, type Ktokolwiek } from './zasady';

/** Najwięcej żołnierzy w jednym oddziale. */
export const W_ROCIE = 8;
const LUZ = 0.2;
/** O ile najwyżej gracz może rozsunąć sąsiednie oddziały. */
const ODSTEP_MAX = 7;
export const odstep = (k: Ktokolwiek): number => POLE[k].r * 2 + LUZ;
export const strzelec = (k: Ktokolwiek): boolean => POLE[k].zasieg > 3;
export const konnica = (k: Ktokolwiek): boolean => POLE[k].predkosc >= 1.4 && !strzelec(k);
/** Ilu żołnierzy stoi w jednym szeregu. */
export const wSzeregu = (n: number, k: Ktokolwiek): number => (POLE[k].r > 0.9 ? Math.min(n, 3) : n <= 4 ? n : Math.ceil(n / 2));
/** Miejsce żołnierza w szyku: `bok` w prawo od środka, `tyl` do tyłu od pierwszego szeregu. */
export function wSzyku(i: number, n: number, k: Ktokolwiek): { bok: number; tyl: number } {
  const w = wSzeregu(n, k), rzad = Math.floor(i / w), wRzedzie = Math.min(w, n - rzad * w), d = odstep(k);
  return { bok: ((i % w) - (wRzedzie - 1) / 2) * d, tyl: rzad * d * 1.1 };
}
/** Miejsce w kolumnie marszowej: dwójkami, a machiny i olbrzymy gęsiego. */
export function wKolumnie(i: number, n: number, k: Ktokolwiek): { bok: number; tyl: number } {
  const w = n < 2 || POLE[k].r > 0.9 ? 1 : 2, d = odstep(k);
  return { bok: w === 1 ? 0 : ((i % 2) - 0.5) * d, tyl: Math.floor(i / w) * d * 1.15 };
}
export const szerokosc = (n: number, k: Ktokolwiek): number => wSzeregu(n, k) * odstep(k);
/** Punkt przesunięty względem kierunku patrzenia. */
export const przesun = (p: Punkt, kat: number, bok: number, tyl: number): Punkt => ({ x: p.x - cos(kat) * tyl - sin(kat) * bok, z: p.z - sin(kat) * tyl + cos(kat) * bok });

export interface DoUstawienia { id: number; kto: Ktokolwiek; ile: number }
/** Kto stoi z przodu, kto z tyłu, a kto na skrzydłach. */
export const linia = (k: Ktokolwiek): number => (konnica(k) ? 9 : JEDNOSTKI[k].szereg >= 3 ? 3 : strzelec(k) || JEDNOSTKI[k].szereg === 2 ? 2 : 1);
/**
 * Ustawia kilka oddziałów wokół punktu: piechota z przodu, strzelcy za nią, machiny na końcu, konnica na skrzydłach.
 * `szer` to szerokość wskazana przez gracza; 0 znaczy: tyle, ile wypada.
 */
export function ustaw(co: DoUstawienia[], p: Punkt, kat: number, szer = 0): Map<number, Punkt> {
  const out = new Map<number, Punkt>(), linie = [1, 2, 3].map((l) => co.filter((q) => linia(q.kto) === l)).filter((l) => l.length), konni = co.filter((q) => linia(q.kto) === 9);
  const PRZERWA = 1.1, dluga = (l: DoUstawienia[]) => l.reduce((n, q) => n + szerokosc(q.ile, q.kto) + PRZERWA, -PRZERWA);
  // Zwykle najwyżej trzy oddziały obok siebie; gracz może rozciągnąć albo ścisnąć szyk, a skrzydła biorą swoją część linii
  const miesci = szer ? Math.max(3, szer - (linie.length && konni.length ? dluga(konni) + 2 * PRZERWA : 0)) : Math.max(16, ...linie.map((l) => dluga(l.slice(0, 3))));
  let tyl = 0, najszersza = 0;
  for (const l of linie) {
    for (let i = 0; i < l.length;) {
      let j = i + 1;
      while (j < l.length && dluga(l.slice(i, j + 1)) <= miesci) j++;
      // Na linii gracza oddziały rozstawiają się od końca do końca, ale tak, żeby wróg nie przeszedł między nimi
      const rzad = l.slice(i, j), wolne = szer && rzad.length > 1 ? Math.min(ODSTEP_MAX, Math.max(0, miesci - dluga(rzad)) / (rzad.length - 1)) : 0, W = dluga(rzad) + wolne * (rzad.length - 1);
      let bok = -W / 2, glebiej = 0;
      for (const q of rzad) {
        const w = szerokosc(q.ile, q.kto);
        out.set(q.id, przesun(p, kat, bok + w / 2, tyl));
        bok += w + PRZERWA + wolne;
        glebiej = Math.max(glebiej, wSzyku(q.ile - 1, q.ile, q.kto).tyl + odstep(q.kto));
      }
      najszersza = Math.max(najszersza, W); tyl += glebiej + 0.9; i = j;
    }
  }
  // Na przemian lewe i prawe skrzydło, a gdy nie ma piechoty, konni stoją pośrodku
  let lewo = najszersza / 2, prawo = najszersza / 2;
  if (!linie.length) {
    let bok = -dluga(konni) / 2;
    for (const q of konni) { const w = szerokosc(q.ile, q.kto); out.set(q.id, przesun(p, kat, bok + w / 2, 0)); bok += w + PRZERWA; }
  } else konni.forEach((q, i) => {
    const w = szerokosc(q.ile, q.kto) + PRZERWA;
    if (i % 2) { out.set(q.id, przesun(p, kat, -(lewo + PRZERWA + w / 2), 0)); lewo += w; } else { out.set(q.id, przesun(p, kat, prawo + PRZERWA + w / 2, 0)); prawo += w; }
  });
  // Linia gracza ma środek tam, gdzie ją narysował, także wtedy, gdy konni stoją tylko na jednym skrzydle
  if (szer && linie.length && konni.length) for (const [id, q] of out) out.set(id, przesun(q, kat, (lewo - prawo) / 2, 0));
  return out;
}
