// Gra dwojga ludzi. Obie strony liczą tę samą partię i wysyłają sobie tylko własne rozkazy, po jednej paczce na tik.
// Tik rusza dopiero wtedy, gdy są już paczki od obu, więc nikt nie może wyprzedzić drugiego ani niczego podejrzeć.
import { Partia, WERSJA, odcisk, toRozkaz, type Zapis } from './partia';
import type { Rozkaz } from './stan';
import { TIK } from './zasady';

/** Wszystko, co leci między graczami. */
type List =
  /** Powitanie: w co gramy i ile paczek każdego z graczy już mam. */
  | { t: 'czesc'; wersja: string; id: string; mapa: number; ja: number; ile: [number, number]; odp?: boolean }
  /** Paczki gracza `g` od tiku `od`; w `r` są tylko te, w których coś jest. */
  | { t: 'paczki'; g: number; od: number; ile: number; r: [number, Rozkaz[]][] }
  | { t: 'tempo'; v: number } | { t: 'odcisk'; n: number; h: number } | { t: 'ping'; c: number } | { t: 'pong'; c: number }
  | { t: 'rewanz' } | { t: 'pa' } | { t: 'zle' };
/** Co ile tików obie strony porównują stan gry. */
const CO_ODCISK = 40;
export type Wiesc = 'rewanz' | 'pa' | 'wersja' | 'rozjazd';

export class Wspolna {
  /** Paczki rozkazów obu graczy; brak wpisu przy numerze mniejszym od `ile` znaczy, że nic wtedy nie zrobili. */
  private readonly paczki = [new Map<number, Rozkaz[]>(), new Map<number, Rozkaz[]>()];
  ile: [number, number] = [0, 0];
  /** Ile moich paczek druga strona już ma. Po powrocie do przerwanej partii nie wolno wysłać innych na te same tiki. */
  private wyslane = 0;
  private kolejka: Rozkaz[] = [];
  private readonly odciski = new Map<number, number>();
  /** Własne tempo i tempo rywala; gra idzie wolniejszym z nich. */
  mojeTempo = 1; jegoTempo = 1;
  /** Czas przelotu tam i z powrotem w milisekundach. */
  opoznienie = 0;
  private proby: number[] = [];
  /** Czy druga strona się już przywitała i można grać. */
  razem = false;
  /** Kiedy ostatnio coś od niej przyszło. */
  slychac = 0;

  constructor(readonly partia: Partia, readonly ja: number, private slij: (tekst: string) => void, private readonly wiesc: (w: Wiesc) => void, private readonly zegar: () => number = () => performance.now()) {
    for (const [n, g, r] of partia.rozkazy) this.dopisz(g, n, r);
    this.ile = [partia.tiki, partia.tiki];
    this.slychac = zegar();
  }
  private dopisz(g: number, n: number, r: Rozkaz): void { const p = this.paczki[g].get(n); if (p) p.push(r); else this.paczki[g].set(n, [r]); }
  private wyslij(l: List): void { this.slij(JSON.stringify(l)); }

  // ───────── Rozmowa ─────────
  /** Nowe połączenie w miejsce zerwanego. Partia i paczki zostają, a gra czeka na powitanie. */
  podlacz(slij: (tekst: string) => void): void { this.slij = slij; this.razem = false; this.slychac = this.zegar(); }
  witaj(odp = false): void { this.wyslij({ t: 'czesc', wersja: WERSJA, id: this.partia.id, mapa: this.partia.mapa, ja: this.ja, ile: this.ile, odp }); }
  /** Druga strona mówi, ile paczek ma: dostaje resztę, także własne, jeśli je zgubiła przy odświeżeniu strony. */
  przywitany(ile: [number, number]): void {
    this.wyslane = ile[this.ja];
    for (const g of [0, 1]) for (let od = ile[g]; od < this.ile[g]; od += 2000) this.wyslijPaczki(g, od, Math.min(2000, this.ile[g] - od));
    this.razem = true; this.slychac = this.zegar();
    this.wyslij({ t: 'tempo', v: this.mojeTempo });
  }
  private wyslijPaczki(g: number, od: number, ile: number): void {
    const r: [number, Rozkaz[]][] = [];
    for (let n = od; n < od + ile; n++) { const p = this.paczki[g].get(n); if (p?.length) r.push([n, p]); }
    this.wyslij({ t: 'paczki', g, od, ile, r });
  }
  odbierz(tekst: string): void {
    let l: List;
    try { l = JSON.parse(tekst) as List; } catch { return; }
    this.slychac = this.zegar();
    if (l.t === 'ping') this.wyslij({ t: 'pong', c: l.c });
    else if (l.t === 'pong') {
      // Środkowa z ostatnich prób: jedno zacięcie, na przykład przy wczytywaniu mapy, nie spowalnia potem całej gry
      this.proby = [...this.proby.slice(-6), this.zegar() - l.c];
      this.opoznienie = [...this.proby].sort((a, b) => a - b)[Math.floor(this.proby.length / 2)];
    }
    else if (l.t === 'tempo') this.jegoTempo = [0, 1, 2, 4].includes(l.v) ? l.v : 1;
    else if (l.t === 'odcisk') { this.odciski.set(-l.n, l.h); this.porownaj(l.n); }
    else if (l.t === 'rewanz' || l.t === 'pa') this.wiesc(l.t);
    else if (l.t === 'zle') this.wiesc('wersja');
    else if (l.t === 'paczki' && (l.g === 0 || l.g === 1)) {
      // Paczki przychodzą po kolei, więc nowa zawsze zaczyna się najdalej tam, gdzie skończyła się poprzednia
      if (l.od > this.ile[l.g] || (l.g === this.ja && this.ile[l.g] >= this.wyslane)) return;
      for (const [n, r] of l.r) if (n >= this.ile[l.g]) this.paczki[l.g].set(n, r.filter(toRozkaz));
      this.ile[l.g] = Math.max(this.ile[l.g], l.od + l.ile);
    }
  }
  tempo(v: number): void { this.mojeTempo = v; this.wyslij({ t: 'tempo', v }); }
  get wspolneTempo(): number { return Math.min(this.mojeTempo, this.jegoTempo); }
  pinguj(): void { this.wyslij({ t: 'ping', c: this.zegar() }); }
  rewanz(): void { this.wyslij({ t: 'rewanz' }); }
  pozegnaj(): void { this.wyslij({ t: 'pa' }); }

  // ───────── Zegar ─────────
  /** Rozkaz czeka na najbliższą wolną paczkę. Od razu wiadomo tylko tyle, czy teraz by przeszedł. */
  rozkaz(r: Rozkaz): string | null {
    const zle = this.partia.stan.wygral !== null ? 'Ta gra już się skończyła' : this.partia.stan.czemuNie(this.ja, r);
    if (!zle) this.kolejka.push(r);
    return zle;
  }
  /** Ile tików naprzód zamykam swoje paczki: tyle, żeby zdążyły dolecieć, zanim rywal ich potrzebuje. */
  get zapas(): number { return Math.min(10, Math.max(1, Math.ceil(((this.opoznienie / 2 + 40) / 1000 / TIK) * Math.max(1, this.wspolneTempo)))); }
  /** Zamyka i wysyła własne paczki. */
  zamknij(): void {
    if (!this.razem || this.ile[this.ja] < this.wyslane) return;
    const od = this.ile[this.ja], do_ = this.partia.tiki + this.zapas;
    if (od > do_) return;
    if (this.kolejka.length) { this.paczki[this.ja].set(od, this.kolejka); this.kolejka = []; }
    this.ile[this.ja] = do_ + 1;
    this.wyslijPaczki(this.ja, od, do_ + 1 - od);
  }
  /** Ile tików można policzyć od razu. */
  get gotowych(): number { return Math.min(...this.ile) - this.partia.tiki; }
  /** Jeden tik gry; `false`, gdy trzeba jeszcze poczekać na paczkę rywala. */
  tik(): boolean {
    this.zamknij();
    const { partia: p } = this, n = p.tiki;
    if (this.gotowych < 1) return false;
    for (const g of [0, 1]) for (const r of this.paczki[g].get(n) ?? []) p.rozkaz(g, r);
    p.krok();
    if (p.tiki % CO_ODCISK === 0) { const h = odcisk(p.stan); this.odciski.set(p.tiki, h); if (this.razem) this.wyslij({ t: 'odcisk', n: p.tiki, h }); this.porownaj(p.tiki); }
    this.zamknij();
    return true;
  }
  /** Czy ta strona ma do nadrobienia więcej, niż wynika z samego łącza: po powrocie do gry albo z ukrytej karty. */
  get nadrabia(): boolean { return this.gotowych > 14; }
  /** Dolicza upływający czas i wykonuje tiki, na które są już paczki; zaległości nadrabia od ręki. Zwraca czas, który już minął z następnego tiku. */
  uplynelo(reszta: number, dt: number, przed: () => void = () => {}, po: () => void = () => {}): number {
    let r = Math.min(reszta + dt * this.wspolneTempo, 10);
    const od = this.zegar();
    while (this.partia.stan.wygral === null && (r >= TIK || this.nadrabia) && this.zegar() - od < 30) {
      if (!this.nadrabia) przed();
      if (!this.tik()) return Math.min(r, TIK);
      r = Math.max(0, r - TIK); po();
    }
    return Math.min(r, TIK);
  }
  private porownaj(n: number): void {
    const a = this.odciski.get(n), b = this.odciski.get(-n);
    if (a === undefined || b === undefined) return;
    this.odciski.delete(n); this.odciski.delete(-n);
    if (a !== b) this.wiesc('rozjazd');
  }
  /** Ta sama rozmowa z partią policzoną od nowa: jedyny ratunek, gdyby stany się kiedyś rozjechały. */
  odNowa(partia: Partia): Wspolna {
    const w = new Wspolna(partia, this.ja, this.slij, this.wiesc, this.zegar);
    for (const g of [0, 1]) { w.paczki[g].clear(); for (const [n, r] of this.paczki[g]) w.paczki[g].set(n, r); }
    Object.assign(w, { ile: [...this.ile], wyslane: this.wyslane, kolejka: this.kolejka, mojeTempo: this.mojeTempo, jegoTempo: this.jegoTempo, opoznienie: this.opoznienie, razem: this.razem });
    return w;
  }
}

/** Powitanie z pierwszego listu albo `null`, gdy to coś innego. */
export function powitanie(tekst: string): { wersja: string; id: string; mapa: number; ja: number; ile: [number, number]; odp: boolean } | null {
  try {
    const l = JSON.parse(tekst) as List;
    if (l.t !== 'czesc' || typeof l.id !== 'string' || !Number.isInteger(l.mapa) || l.mapa < 1 || l.mapa > 99999 || (l.ja !== 0 && l.ja !== 1) || !Array.isArray(l.ile) || l.ile.length !== 2 || !l.ile.every((v) => Number.isInteger(v) && v >= 0)) return null;
    return { wersja: String(l.wersja), id: l.id.slice(0, 40), mapa: l.mapa, ja: l.ja, ile: [l.ile[0], l.ile[1]], odp: !!l.odp };
  } catch { return null; }
}
export const ZLA_WERSJA = JSON.stringify({ t: 'zle' });
export type { Zapis };
