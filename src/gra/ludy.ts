// Ludy, które mieszkają na mapie i nie należą do żadnego gracza: czego chcą, komu ufają i co potrafią dla sojusznika.
// Rządzą się po swojemu, więc po pokonaniu nikt nie przejmuje ich osady: płacą hołd albo znikają z mapy.
import { cos, hypot, potega, sin } from '../mapa/liczby';
import type { Punkt } from '../mapa/swiat';
import { opis, type Lokacja, type Oddzial } from './lokacje';
import type { Osada, Stan } from './stan';
import { dlugosc } from './teren';
import type { Rota } from './pole';
import { dodaj, ile, type Wojsko } from './walka';
import {
  CENA, CZYN_CO, DAR, HANDEL, LUDY, NAPRAWA, OSADA_PLAC, PODKOP, POD_KOMENDA, POMOC_SZLAKOW, POSLOWIE_SZLAKOW, PROSBA, PRZEWAGA, RUINY, SOJUSZ, SOJUSZ_DO, STAN_LUDU, TIK, UMOWA, URAZA, ZASLONA, ZLUPIENIE_BOLI,
  type Czyn, type Lup, type OpisLudu, type TypLokacji, type TypLudu,
} from './zasady';

/** Kto się broni, gdy atakowany jest lud: ani gracz, ani bestie. */
export const LUD = -2;
export interface Prosba {
  /** `dowoz`: przywieźć zapasy. `pokonaj`: wygrać z bestią. `zajmij`: odbudować miejsce i je obsadzić. */
  rodzaj: 'dowoz' | 'pokonaj' | 'zajmij';
  /** Lokacja, o którą chodzi, albo 0 przy dowozie. */
  cel: number;
  ile: number;
  /** Do kiedy czekają. */
  do: number;
}
export type Sprawa = 'dar' | 'wymiana' | 'prosba';
export type Pomoc = 'obrona' | 'atak' | 'czyn';
export type RozkazLudu =
  /** Poselstwo z zapasami. */
  | { typ: 'posel'; osada: number; lokacja: number; sprawa: Sprawa }
  /** Prośba do sojusznika; `cel` to osada, której ma bronić albo na którą ma iść. */
  | { typ: 'popros'; lokacja: number; co: Pomoc; cel: number }
  | { typ: 'zlup'; lokacja: number };
export interface ZdarzenieLudu {
  typ: 'lud'; co: 'prosi' | 'spelniona' | 'dar' | 'wymiana' | 'umowa' | 'sojusz' | 'zerwany' | 'pomoc' | 'czyn' | 'mgla' | 'podbity' | 'wolny' | 'zlupiony' | 'rosnie';
  lud: TypLudu; lokacja: number; gracz: number; ile?: number; cel?: number; lup?: Lup;
}
export interface Lud {
  typ: TypLudu; miejsce: Lokacja;
  /** Po jednej liczbie na gracza. */
  przychylnosc: number[];
  /** Ile darów już dostali od każdego; następny musi być większy. */
  dary: number[];
  /** Do kiedy pamiętają napaść i nie chcą rozmawiać. */
  uraza: number[];
  sojusznik: number | null;
  mur: number; dwor: number;
  /** Za ile sekund przybędzie im żołnierz i za ile znów pomogą po swojemu. */
  odnowi: number; gotowi: number;
  /** Ile dobrego ich spotkało: od tego rośnie ich osada. */
  dobrobyt: number;
  prosba: Prosba | null;
  /** Numer następnej prośby i pora, o której ją ogłoszą. */
  nr: number; nastepna: number;
  /** Ostatnie powody zmian, od najnowszego; panel pokazuje je graczowi. */
  pamieta: { gracz: number; ile: number; za: string }[];
}

const odl = (a: Punkt, b: Punkt) => hypot(a.x - b.x, a.z - b.z);
export const opisLudu = (l: { typ: TypLudu }): OpisLudu => LUDY[l.typ];
/** Wielkość osady ludu: 0, 1 albo 2. */
export const rozmiar = (l: Lud): number => STAN_LUDU.progi.filter((p) => l.dobrobyt >= p).length;

export class Ludy {
  readonly lista: Lud[];
  /** Osady, nad którymi wisi mgła Mglarzy, i do kiedy. */
  private readonly zaslony = new Map<number, number>();
  constructor(private readonly s: Stan) {
    this.lista = s.kraina.lokacje.filter((l) => opis(l).rodzaj === 'lud').map((miejsce, i) => {
      const typ = miejsce.typ as TypLudu, op = LUDY[typ], zero = () => s.gracze.map(() => 0);
      return { typ, miejsce, przychylnosc: zero(), dary: zero(), uraza: zero(), sojusznik: null, mur: op.mur, dwor: op.dwor, odnowi: STAN_LUDU.co, gotowi: 0, dobrobyt: 0, prosba: null, nr: i, nastepna: PROSBA.pierwsza + i * 45, pamieta: [] };
    });
  }

  // ───────── Odczyt ─────────
  lud(lokacja: number): Lud | undefined { return this.lista.find((l) => l.miejsce.id === lokacja); }
  /** Czy lud sam o sobie decyduje: nikt go nie podbił ani nie złupił. */
  wolny(l: Lud): boolean { return !l.miejsce.zaloga && !l.miejsce.pusta; }
  umowa(g: number, l: Lud): boolean { return this.wolny(l) && l.przychylnosc[g] >= UMOWA; }
  sojusz(g: number, typ: TypLudu): boolean { return this.lista.some((l) => l.typ === typ && l.sojusznik === g); }
  /** Ile na minutę przysyłają temu graczowi. */
  handel(g: number, l: Lud): number { return !this.umowa(g, l) || !this.s.osadyGracza(g).length ? 0 : l.sojusznik === g ? HANDEL.sojusz : HANDEL.umowa; }
  /** Co trzeba dać w darze; każdy następny dar od tego samego gracza jest większy. */
  dar(g: number, l: Lud): Lup { return { [opisLudu(l).chce]: Math.round((DAR.ile * potega(DAR.drozej, l.dary[g])) / 5) * 5 }; }
  /** Ile zapasów wiezie poselstwo w tej sprawie. */
  towar(g: number, l: Lud, sprawa: Sprawa): Lup {
    if (sprawa === 'dar') return this.dar(g, l);
    return { [opisLudu(l).chce]: sprawa === 'wymiana' ? opisLudu(l).wymiana[0] : (l.prosba?.ile ?? 0) };
  }
  /** Najwięcej żołnierzy, ilu ten lud teraz utrzyma. */
  pelno(l: Lud): Wojsko {
    const w: Wojsko = { ...opisLudu(l).wojsko };
    dodaj(w, { [opisLudu(l).jednostka]: rozmiar(l) * STAN_LUDU.zaRozmiar + Math.floor(this.s.czas / STAN_LUDU.zaCzas) });
    return w;
  }
  /** Ilu żołnierzy mogą teraz wysłać; reszta pilnuje domu. */
  doWyslania(l: Lud): number { return Math.max(0, Math.floor(ile(this.s.wojna.bronia(l.miejsce)) * STAN_LUDU.wysyla)); }
  /** Złupiona osada, na której ruinach można się osiedlić taniej. */
  /** Miejsca pod osadę na ruinach: środek bywa za stromy albo za mokry, więc bierzemy najbliższe dobre. */
  podOsade(): (Punkt & { biom: number })[] {
    return this.lista.filter((l) => l.miejsce.pusta).flatMap(({ miejsce: m }) => {
      for (let k = 0; k < 400; k++) {
        const d = Math.sqrt(k / 400) * (RUINY.r - 0.5), a = k * 2.39996, p = { x: m.x + cos(a) * d, z: m.z + sin(a) * d, biom: m.biom };
        if (!this.s.teren.przeszkoda(p.x, p.z, OSADA_PLAC.r, OSADA_PLAC.spadek)) return [p];
      }
      return [];
    });
  }
  ruiny(p: Punkt): Lud | undefined { return this.lista.find((l) => l.miejsce.pusta && odl(l.miejsce, p) <= RUINY.r); }
  /** Ile sekund ich wojsko idzie pod tę osadę. */
  marsz(l: Lud, cel: Punkt & { id: number }): number { const d = this.droga(l, cel.id, this.s.osada(cel.id).gracz !== l.sojusznik); return d.length ? dlugosc(d) / this.s.kraina.predkosc(l.sojusznik ?? 0) : Infinity; }
  /** Droga z osady ludu: do sojusznika pod sam dwór, a do wroga pod mury. */
  private droga(l: Lud, cel: number, naWroga: boolean): Punkt[] {
    const { s } = this, o = s.osada(cel), droga = s.drogaOd(o, l.miejsce.x, l.miejsce.z).reverse();
    return naWroga ? s.podMury(droga, o) : droga;
  }
  /** Ile przychylności kosztuje ten rodzaj pomocy. */
  cena(g: number, co: Pomoc): number { return Math.round(CENA[co] * (this.s.osadyGracza(g).some((o) => o.poziom && o.kierunek === 'szlaki') ? POMOC_SZLAKOW : 1)); }
  /** Oddziały tego ludu, które walczą teraz pod komendą sojusznika. */
  oddani(l: Lud): Rota[] { return this.s.wojna.pole.roty.filter((q) => q.do > 0 && q.ludzie[0]?.dom === l.miejsce.id); }
  /** Czy ktoś z nich jest teraz poza domem. */
  wDrodze(l: Lud): boolean { return this.oddani(l).length > 0 || this.s.kraina.oddzialy.some((q) => q.osada === l.miejsce.id); }

  // ───────── Rozkazy ─────────
  czemuNie(g: number, r: RozkazLudu): string | null {
    const { s } = this, l = this.lud(r.lokacja);
    if (!l) return 'Tu nikt nie mieszka';
    const kto = opisLudu(l), gracz = s.gracze[g];
    if (!s.mgla.odkryl(g, l.miejsce)) return 'Tego miejsca jeszcze nie odkryłeś';
    if (r.typ === 'zlup') return l.miejsce.zaloga?.gracz !== g ? 'Najpierw trzeba ich pokonać' : s.wojna.bitwa(l.miejsce.id) ? 'Trwa tu walka' : null;
    if (l.miejsce.pusta) return 'Nikt tu już nie mieszka';
    if (l.miejsce.zaloga) return l.miejsce.zaloga.gracz === g ? 'Płacą Ci hołd, ale nie są sojusznikami' : 'Płacą hołd rywalowi';
    if (s.wojna.bitwa(l.miejsce.id)) return 'Trwa tu walka';
    if (r.typ === 'posel') {
      const o = s.osady.find((q) => q.id === r.osada);
      if (!o || o.gracz !== g) return 'To nie jest Twoja osada';
      if (l.uraza[g] > s.czas) return `Pamiętają Twoją napaść, jeszcze ${Math.ceil(l.uraza[g] - s.czas)} s`;
      if (r.sprawa === 'wymiana' && l.przychylnosc[g] < UMOWA) return `Wymieniają się od ${UMOWA} przychylności`;
      if (r.sprawa === 'prosba' && l.prosba?.rodzaj !== 'dowoz') return 'Nie czekają teraz na dostawę';
      if (r.sprawa === 'dar' && l.przychylnosc[g] >= 100) return 'Bardziej już Ci nie zaufają';
      const t = this.towar(g, l, r.sprawa), brak = [t.zywnosc && t.zywnosc > gracz.zywnosc && `Brakuje żywności: ${Math.ceil(t.zywnosc - gracz.zywnosc)}`, t.material && t.material > gracz.material && `Brakuje materiałów: ${Math.ceil(t.material - gracz.material)}`].find(Boolean);
      return brak || s.kraina.czemuNiePosel(g, o, l.miejsce);
    }
    if (l.sojusznik !== g) return `Tylko dla sojusznika: potrzeba ${SOJUSZ} przychylności${l.sojusznik === null ? '' : ` i o ${PRZEWAGA} więcej niż ma rywal`}`;
    const cena = this.cena(g, r.co), cel = s.osady.find((o) => o.id === r.cel);
    if (l.przychylnosc[g] < cena) return `Potrzeba ${cena} przychylności`;
    if (r.co === 'czyn') {
      if (l.gotowi > s.czas) return `Gotowi za ${Math.ceil(l.gotowi - s.czas)} s`;
      if (!cel || cel.gracz === g || !s.mgla.zna(g, cel)) return 'Wskaż osadę rywala';
      if (kto.czyn.co === 'podkop' && !s.najslabszy(cel)) return s.murOsady(cel) ? 'W tym murze jest już wyłom' : 'Ta osada nie ma muru';
      return this.dojda(l, cel);
    }
    if (!cel || (cel.gracz === g) !== (r.co === 'obrona')) return r.co === 'obrona' ? 'Bronić mogą tylko Twojej osady' : 'Wskaż osadę rywala';
    if (r.co === 'atak' && !s.mgla.zna(g, cel)) return 'Wskaż osadę rywala, którą znasz';
    if (this.wDrodze(l)) return 'Ich wojsko jest już w drodze';
    return this.doWyslania(l) < STAN_LUDU.najmniej ? 'Mają za mało wojska, żeby kogoś wysłać' : this.dojda(l, cel);
  }
  private dojda(l: Lud, cel: Punkt & { id: number }): string | null { return Number.isFinite(this.s.dojscia(this.s.osada(cel.id)).koszt[this.s.teren.najblizsze(l.miejsce.x, l.miejsce.z)]) ? null : 'Nie da się tam dojść'; }

  wykonaj(g: number, r: RozkazLudu): void {
    const { s } = this, l = this.lud(r.lokacja)!, gracz = s.gracze[g];
    if (r.typ === 'zlup') { this.zlup(g, l); return; }
    if (r.typ === 'posel') {
      const t = this.towar(g, l, r.sprawa);
      gracz.zywnosc -= t.zywnosc ?? 0; gracz.material -= t.material ?? 0;
      s.kraina.wyslijPosla(s.osada(r.osada), l.miejsce, r.sprawa, t);
      return;
    }
    this.zmien(l, g, -this.cena(g, r.co), r.co === 'czyn' ? opisLudu(l).czyn.nazwa : r.co === 'obrona' ? 'pomoc w obronie' : 'wspólny atak');
    if (r.co === 'czyn') {
      l.gotowi = s.czas + CZYN_CO;
      const { co } = opisLudu(l).czyn;
      const wojsko = s.wojna.zabierz(s.wojna.straz(l.miejsce), co === 'podkop' ? PODKOP.kopie : ZASLONA.niesie);
      s.kraina.dodaj({ gracz: g, osada: l.miejsce.id, miejsce: r.cel, cel: co, wojsko, droga: this.droga(l, r.cel, true), praca: co === 'podkop' ? PODKOP.trwa : 0 });
      this.zglos('czyn', l, g, { cel: r.cel });
      return;
    }
    this.oddaj(l, g, s.osada(r.cel), r.co === 'atak');
    this.zglos('pomoc', l, g, { cel: r.cel });
  }
  /** Część ich wojska przechodzi pod komendę sojusznika: idzie pod wskazaną osadę, a potem słucha jego rozkazów. */
  private oddaj(l: Lud, g: number, cel: Osada, atak: boolean): void {
    const { wojna, czas } = this.s;
    let ilu = this.doWyslania(l);
    const ida: Rota[] = [];
    for (const q of [...wojna.straz(l.miejsce)].sort((a, b) => b.ludzie.length - a.ludzie.length || a.id - b.id)) {
      if (ilu <= 0) break;
      const r = q.ludzie.length > ilu ? wojna.pole.podziel(q, ilu)! : q;
      ilu -= r.ludzie.length; r.gracz = g; r.straz = 0; r.do = czas + POD_KOMENDA;
      ida.push(r);
    }
    if (!ida.length) return;
    if (atak) wojna.naOsade(ida, cel.id); else for (const q of ida) wojna.pole.poslij(q, wojna.plac(cel, q));
  }
  /** Czas pod komendą minął: wracają do siebie i znów pilnują domu. */
  wracaj(q: Rota): void {
    const l = this.lud(q.ludzie[0]?.dom ?? 0);
    if (!l || !this.wolny(l)) { this.s.wojna.pole.usun(q); return; }
    q.do = 0; q.gracz = LUD; q.straz = l.miejsce.id;
    this.s.wojna.pole.poslij(q, this.s.wojna.posterunek(l.miejsce, 5, this.s.wojna.straz(l.miejsce).length));
  }

  // ───────── Przychylność ─────────
  /** Zmienia przychylność i sprawdza, z kim lud trzyma teraz. */
  zmien(l: Lud, g: number, n: number, za: string): void {
    const byla = this.umowa(g, l), przed = l.przychylnosc[g];
    l.przychylnosc[g] = Math.min(100, Math.max(0, przed + n));
    const o = Math.round(l.przychylnosc[g] - przed);
    if (o) { l.pamieta.unshift({ gracz: g, ile: o, za }); l.pamieta.length = Math.min(l.pamieta.length, 12); }
    if (this.umowa(g, l) !== byla) { this.s.wytyczSzlaki(g); if (!byla) this.zglos('umowa', l, g); }
    this.wybierz(l);
  }
  /** Sojusznik jest jeden. Kto chce go odebrać rywalowi, musi mieć wyraźnie więcej przychylności. */
  private wybierz(l: Lud): void {
    const p = l.przychylnosc, byl = l.sojusznik, wolny = this.wolny(l);
    if (byl !== null && (!wolny || p[byl] < SOJUSZ_DO)) l.sojusznik = null;
    const naj = p.indexOf(Math.max(...p));
    if (wolny && p[naj] >= SOJUSZ && (l.sojusznik === null || p[naj] >= p[l.sojusznik] + PRZEWAGA)) l.sojusznik = naj;
    if (l.sojusznik === byl) return;
    this.s.wersja++;
    if (byl !== null) this.zglos('zerwany', l, byl);
    if (l.sojusznik !== null) this.zglos('sojusz', l, l.sojusznik);
  }
  /** Coś, co gracz zrobił na mapie i co każdy lud ocenia po swojemu. */
  czyn(g: number, co: Czyn, lokacja: number): void {
    if (g < 0) return;
    for (const l of this.lista) {
      if (!this.wolny(l)) continue;
      const ocena = opisLudu(l).ocenia[co];
      if (l.prosba?.rodzaj === 'pokonaj' && l.prosba.cel === lokacja && co === 'legowisko') this.spelnij(l, g);
      else if (ocena) this.zmien(l, g, ocena, { legowisko: 'pokonane legowisko', boss: 'pokonany boss', budzi: 'przebudzony boss' }[co]);
    }
  }
  private spelnij(l: Lud, g: number): void {
    l.prosba = null; l.nastepna = this.s.czas + PROSBA.przerwa;
    this.zglos('spelniona', l, g, { ile: PROSBA.daje });
    this.rosna(l, 2);
    this.zmien(l, g, PROSBA.daje, 'spełniona prośba');
  }
  private rosna(l: Lud, n: number): void {
    const byl = rozmiar(l);
    l.dobrobyt += n;
    if (rozmiar(l) > byl) { this.s.wersja++; this.zglos('rosnie', l, -1); }
  }
  /** Poselstwo stanęło przed bramą i oddaje to, co przywiozło. */
  przyjmij(q: Oddzial, miejsce: Lokacja): void {
    const { s } = this, l = this.lud(miejsce.id)!, g = q.gracz, op = opisLudu(l), dostawa = q.sprawa === 'prosba' && l.prosba?.rodzaj === 'dowoz' && (q.towar![op.chce] ?? 0) >= l.prosba.ile;
    // Kto się spóźnił z dostawą albo zastał tu wojnę, wraca z towarem
    if (!this.wolny(l) || l.uraza[g] > s.czas || (q.sprawa === 'prosba' && !dostawa)) { q.lup = q.towar!; q.towar = undefined; return; }
    q.towar = undefined;
    if (dostawa) { this.spelnij(l, g); return; }
    if (q.sprawa === 'wymiana') { q.lup = { [op.daje]: op.wymiana[1] }; this.zglos('wymiana', l, g, { lup: q.lup }); this.rosna(l, 0.5); return; }
    const ile_ = Math.round(DAR.daje * (s.osady.find((o) => o.id === q.osada)?.kierunek === 'szlaki' ? POSLOWIE_SZLAKOW : 1));
    l.dary[g]++;
    this.zglos('dar', l, g, { ile: ile_ });
    this.rosna(l, 1);
    this.zmien(l, g, ile_, 'dar');
  }
  private zglos(co: ZdarzenieLudu['co'], l: Lud, gracz: number, reszta: Partial<ZdarzenieLudu> = {}): void { this.s.zdarzenia.push({ typ: 'lud', co, lud: l.typ, lokacja: l.miejsce.id, gracz, ...reszta }); }

  /** Mgła, którą Mglarze niosą sojusznikowi, właśnie dotarła. */
  zaslon(q: Oddzial): void {
    this.zaslony.set(q.miejsce, this.s.czas + ZASLONA.trwa); this.s.wersja++;
    const l = this.lud(q.osada);
    if (l) this.zglos('mgla', l, q.gracz, { cel: q.miejsce });
  }
  /** Ile jeszcze sekund nikt nie strzela z tej osady. */
  zaslona(osada: number): number { return Math.max(0, (this.zaslony.get(osada) ?? 0) - this.s.czas); }

  // ───────── Wojna z ludem ─────────
  /** Ktoś wysłał na nich wojsko: tracą do niego zaufanie, zanim jeszcze dojdzie. */
  napasc(g: number, miejsce: Lokacja): void {
    const l = this.lud(miejsce.id);
    if (!l || !this.wolny(l)) return;
    l.uraza[g] = this.s.czas + URAZA;
    this.zmien(l, g, -100, 'napaść');
  }
  /** Osada zdobyta: zwycięzca zostawia straż, a lud płaci hołd. */
  podbij(g: number, miejsce: Lokacja): void {
    const l = this.lud(miejsce.id)!, bylo = l.przychylnosc.map((_, g) => this.umowa(g, l));
    miejsce.budowa = 0;
    l.prosba = null; l.przychylnosc = l.przychylnosc.map(() => 0);
    for (const q of this.oddani(l)) this.s.wojna.pole.usun(q);
    this.s.kraina.obsadz(g, miejsce, 0);
    this.wybierz(l);
    bylo.forEach((b, i) => { if (b) this.s.wytyczSzlaki(i); });
    this.zglos('podbity', l, g);
  }
  /** Inny gracz pobił straż: lud płaci hołd dalej, tylko komu innemu. */
  przejety(miejsce: Lokacja, g: number): void { const l = this.lud(miejsce.id); if (l) this.zglos('podbity', l, g); }
  /** Straż odeszła, więc lud znów rządzi się sam. */
  uwolnij(miejsce: Lokacja): void {
    const l = this.lud(miejsce.id);
    if (!l || miejsce.pusta) return;
    miejsce.budowa = null; l.mur = 0; l.odnowi = STAN_LUDU.co; l.nastepna = this.s.czas + PROSBA.przerwa;
    this.zglos('wolny', l, -1);
  }
  private zlup(g: number, l: Lud): void {
    const { s } = this, m = l.miejsce, { lup } = opisLudu(l);
    m.pusta = true;
    s.kraina.wycofajZ(m, lup);
    this.zglos('zlupiony', l, g, { lup });
    for (const inny of this.lista) if (inny !== l && this.wolny(inny)) this.zmien(inny, g, -ZLUPIENIE_BOLI, 'złupienie sąsiadów');
    s.wersja++;
  }

  // ───────── Upływ czasu ─────────
  krok(): void {
    const { s } = this;
    for (const l of this.lista) {
      const m = l.miejsce, op = opisLudu(l);
      if (m.pusta) continue;
      if (m.zaloga) { const { bilans } = s.gracze[m.zaloga.gracz]; bilans.zywnosc += op.hold.zywnosc ?? 0; bilans.material += op.hold.material ?? 0; continue; }
      for (const g of s.gracze) g.bilans[op.daje] += this.handel(g.id, l);
      if (s.wojna.bitwa(m.id)) continue;
      l.mur = Math.min(op.mur, l.mur + NAPRAWA * TIK); l.dwor = Math.min(op.dwor, l.dwor + NAPRAWA * TIK);
      if ((l.odnowi -= TIK) <= 0) {
        l.odnowi = STAN_LUDU.co;
        const pelno = this.pelno(l), jest = s.wojna.sklad([...s.wojna.straz(m), ...this.oddani(l)]);
        for (const q of s.kraina.oddzialy) if (q.osada === m.id) dodaj(jest, q.wojsko);
        const brakuje = (Object.keys(pelno) as (keyof Wojsko)[]).find((k) => (jest[k] ?? 0) < pelno[k]!);
        if (brakuje) s.wojna.osiedl(1, brakuje, LUD, m);
      }
      this.prosby(l);
    }
  }
  private prosby(l: Lud): void {
    const { s } = this, p = l.prosba;
    if (!p) { if (s.czas >= l.nastepna) { l.prosba = this.nowa(l); l.nr++; this.zglos('prosi', l, -1); } return; }
    const cel = s.kraina.lokacja(p.cel);
    if (p.rodzaj === 'zajmij' && cel?.zaloga && cel.budowa === 0) this.spelnij(l, cel.zaloga.gracz);
    else if (s.czas >= p.do || (p.rodzaj === 'pokonaj' && (!cel || cel.pusta))) { l.prosba = null; l.nastepna = s.czas + PROSBA.przerwa / 2; }
  }
  /** Na przemian zapasy i coś do zrobienia na mapie. Miejsce ma być podobnie blisko dla obu graczy. */
  private nowa(l: Lud): Prosba {
    const { s } = this, op = opisLudu(l), do_ = s.czas + PROSBA.czeka, { lokacje } = s.kraina;
    const domy = s.gracze.map((g) => s.osadyGracza(g.id)[0]).filter(Boolean).map((o) => s.dojscia(o).koszt);
    const uczciwie = (q: Lokacja) => { const k = domy.map((d) => d[s.teren.najblizsze(q.x, q.z)]); return Math.max(...k) - Math.min(...k) + odl(q, l.miejsce) * 0.5; };
    if (l.nr % 2) {
      const doZajecia = (t: TypLokacji) => lokacje.filter((q) => q.typ === t && !q.zaloga), zajmij = op.prosi.zajmij.flatMap(doZajecia), pokonaj = op.prosi.pokonaj ? lokacje.filter((q) => opis(q).rodzaj === 'legowisko' && q.typ !== 'boss' && !q.pusta) : [];
      const naj = [...zajmij.map((q) => ({ q, rodzaj: 'zajmij' as const })), ...pokonaj.map((q) => ({ q, rodzaj: 'pokonaj' as const }))].sort((a, b) => uczciwie(a.q) - uczciwie(b.q))[0];
      if (naj) return { rodzaj: naj.rodzaj, cel: naj.q.id, ile: 0, do: do_ };
    }
    return { rodzaj: 'dowoz', cel: 0, ile: PROSBA.ile + PROSBA.wiecej * l.nr, do: do_ };
  }
}
