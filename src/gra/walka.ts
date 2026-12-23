// Starcie dwóch stron: bez grafiki, bez losowości i bez wiedzy o mapie.
// Tych samych funkcji używa gra, prognoza w panelu i bot, więc to, co widać przed bitwą, jest tym, co się w niej stanie.
import { CALUN_CZAS, JEDNOSTKI, JEDNOSTEK, LOWCA_NA_BESTIE, LUSKA_CHRONI, MACHINY, MGLA_TLUMI, MIECZ_BURZY, SZARZA, TIK, WATAHA, type Jednostka, type Ktokolwiek } from './zasady';

/** Ilu żołnierzy albo bestii każdego rodzaju. */
export type Wojsko = Partial<Record<Ktokolwiek, number>>;
export const rodzaje = (w: Wojsko) => (Object.keys(w) as Ktokolwiek[]).filter((k) => w[k]);
export const ile = (w: Wojsko): number => { let n = 0; for (const k in w) n += w[k as Ktokolwiek]!; return n; };
export const dodaj = (do_: Wojsko, w: Wojsko): void => { for (const k of rodzaje(w)) do_[k] = (do_[k] ?? 0) + w[k]!; };
export const odejmij = (od: Wojsko, w: Wojsko): void => { for (const k of rodzaje(w)) { od[k] = (od[k] ?? 0) - w[k]!; if (od[k]! <= 0) delete od[k]; } };
export const zawiera = (w: Wojsko, czesc: Wojsko): boolean => rodzaje(czesc).every((k) => (w[k] ?? 0) >= czesc[k]!);
/** Wybiera `n` żołnierzy, zaczynając od podanych rodzajów. Machiny idą tylko wtedy, gdy ktoś je wskaże. */
export function wez(w: Wojsko, n: number, kolej: Jednostka[] = JEDNOSTEK): Wojsko {
  const out: Wojsko = {};
  for (const k of kolej) { const q = Math.min(n, MACHINY.includes(k) ? 0 : (w[k] ?? 0)); if (q > 0) { out[k] = q; n -= q; } }
  return out;
}

export interface Strona {
  /** Oddziały walczące razem. To te same obiekty, które ma osada albo wyprawa, więc straty widać od razu. */
  grupy: Wojsko[];
  /** Obrażenia, które przyjął ten, kto stoi teraz najbliżej wroga. */
  rany: number;
  sila: number;
  zycie: number;
  bestie: boolean;
  /** Trofea bossów. */
  calun: boolean; miecz: boolean; luska: boolean;
}
export interface Starcie {
  atak: Strona; obrona: Strona;
  /** Mur i główny budynek atakowanej osady; w polu ich nie ma. */
  mur: number; /** Drugi mur twierdzy: osłania tak samo, gdy pierwszy już runie. */ drugiMur: number; dwor: number;
  /** Obrażenia na sekundę z wież i głównego budynku. */
  strzaly: number;
  czas: number;
}
export const strona = (grupy: Wojsko[], o: Partial<Strona> = {}): Strona => ({ grupy, rany: 0, sila: 1, zycie: 1, bestie: false, calun: false, miecz: false, luska: false, ...o });
export const ilu = (s: Strona): number => s.grupy.reduce((n, w) => n + ile(w), 0);

/** Obrażenia na sekundę, które ta strona zadaje przeciwnikowi. */
export function sila(s: Strona, wrog: Strona, czas: number): number {
  let n = 0;
  const wataha = s.grupy.reduce((m, w) => m + (w.wilkOswojony ?? 0), 0) >= WATAHA.od;
  for (const w of s.grupy) for (const k of rodzaje(w)) {
    const szarzuje = k === 'konny' && czas < SZARZA.czas ? SZARZA.razy : k === 'wilkOswojony' && wataha ? WATAHA.razy : 1;
    n += w[k]! * JEDNOSTKI[k].atak * szarzuje * (k === 'lowca' && wrog.bestie ? LOWCA_NA_BESTIE : 1);
  }
  return n * s.sila;
}
/** Jaka część ciosów przebija się przez mgłę, którą rozsnuwają mglarze tej strony. */
export const przebija = (s: Strona): number => 1 - Math.min(MGLA_TLUMI.najwyzej, MGLA_TLUMI.kazdy * s.grupy.reduce((n, w) => n + (w.mglarz ?? 0), 0));
/** Pociski katapult, które przelatują nad murem i spadają na obrońców. */
const ponadMurem = (s: Strona): number => s.grupy.reduce((n, w) => n + (w.katapulta ?? 0), 0) * JEDNOSTKI.katapulta.atak * s.sila;
const burzy = (s: Strona): number => s.grupy.reduce((n, w) => n + rodzaje(w).reduce((m, k) => m + w[k]! * JEDNOSTKI[k].burzy, 0), 0) * (s.miecz ? MIECZ_BURZY : 1);
/** Zadaje obrażenia temu, kto stoi najbliżej; poległych dopisuje do `polegli`. */
function przyjmij(s: Strona, ran: number, polegli?: Wojsko): void {
  s.rany += ran / s.zycie;
  for (;;) {
    let kto: Ktokolwiek | null = null, gdzie: Wojsko | null = null;
    for (const w of s.grupy) for (const k of rodzaje(w)) if (!kto || JEDNOSTKI[k].szereg < JEDNOSTKI[kto].szereg) { kto = k; gdzie = w; }
    if (!kto || !gdzie) { s.rany = 0; return; }
    if (s.rany < JEDNOSTKI[kto].zycie - 1e-9) return;
    s.rany -= JEDNOSTKI[kto].zycie;
    odejmij(gdzie, { [kto]: 1 });
    if (polegli) dodaj(polegli, { [kto]: 1 });
  }
}

/** Jeden krok walki. Obie strony biją jednocześnie; mur osłania obrońców, dopóki stoi. */
export function runda(s: Starcie, polegli?: [Wojsko, Wojsko]): void {
  const mur = s.mur > 0 || s.drugiMur > 0, bronia = ilu(s.obrona) > 0;
  const cios = s.obrona.calun && s.czas < CALUN_CZAS ? 0 : mur || !bronia ? burzy(s.atak) : sila(s.atak, s.obrona, s.czas) * przebija(s.obrona);
  const odpowiedz = s.atak.calun && s.czas < CALUN_CZAS ? 0 : (sila(s.obrona, s.atak, s.czas) + s.strzaly * (s.atak.luska ? LUSKA_CHRONI : 1)) * przebija(s.atak);
  if (mur) {
    if (s.mur > 0) s.mur = Math.max(0, s.mur - cios * TIK); else s.drugiMur = Math.max(0, s.drugiMur - cios * TIK);
    if (bronia && cios) przyjmij(s.obrona, ponadMurem(s.atak) * przebija(s.obrona) * TIK, polegli?.[1]);
  }
  else if (bronia) przyjmij(s.obrona, cios * TIK, polegli?.[1]);
  else if (s.dwor > 0) s.dwor = Math.max(0, s.dwor - cios * TIK);
  przyjmij(s.atak, odpowiedz * TIK, polegli?.[0]);
  s.czas += TIK;
}
/** Kto wygrał albo null, gdy walka trwa. */
export const kto = (s: Starcie): 'atak' | 'obrona' | null => (!ilu(s.atak) ? 'obrona' : s.mur <= 0 && s.drugiMur <= 0 && !ilu(s.obrona) && s.dwor <= 0 ? 'atak' : null);

export interface Prognoza { wygrana: boolean; /** Kto przeżyje po stronie atakującej i broniącej. */ zostanie: [Wojsko, Wojsko]; straty: [number, number]; czas: number }
/** Rozgrywa walkę na kopii i mówi, jak się skończy, jeśli nikt więcej nie dojdzie. */
export function przewidz(s: Starcie): Prognoza {
  const kopia: Starcie = { ...s, atak: { ...s.atak, grupy: s.atak.grupy.map((w) => ({ ...w })) }, obrona: { ...s.obrona, grupy: s.obrona.grupy.map((w) => ({ ...w })) } };
  const przed = [ilu(s.atak), ilu(s.obrona)];
  let kroki = 0;
  while (!kto(kopia) && kroki++ < 2400) runda(kopia);
  const razem = (q: Strona) => { const w: Wojsko = {}; for (const g of q.grupy) dodaj(w, g); return w; };
  return { wygrana: kto(kopia) === 'atak', zostanie: [razem(kopia.atak), razem(kopia.obrona)], straty: [przed[0] - ilu(kopia.atak), przed[1] - ilu(kopia.obrona)], czas: kopia.czas - s.czas };
}
