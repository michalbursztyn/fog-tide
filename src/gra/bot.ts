// Bot gra tymi samymi rozkazami co człowiek i tak samo chodzi po omacku we mgle. Prowadzi rywala, a w testach pilnuje balansu.
import { cos, hypot, sin } from '../mapa/liczby';
import { BIOMOW, TOPIEL, type Punkt } from '../mapa/swiat';
import { hash } from '../mapa/szum';
import { Dowodca } from './dowodca';
import { Dyplomata } from './dyplomata';
import { opis, type Lokacja } from './lokacje';
import { przylega, type Miejsce } from './obrys';
import { wSrodku } from './palisada';
import { DZIEDZINIEC, type Budynek, type Osada, type Stan } from './stan';
import { samObrot } from './ukladanie';
import { ile } from './walka';
import { BUDYNEK_ODNOGI, BUDYNKI, DOZYNKI, GABLOTY, NAGRODY, PSIARNIA, DLUGI_DOM, DRZEW_NA_DRWALA, GLEBSZY_WYKOP, KAMIENIARZE, MURY, PIEKARNIA, PRZEWOZNICY, TROJPOLOWKA, STUDNIA_SIEGA, KAPITULACJA, KIERUNKI, KOMPANIA, KURS, NAJMNIEJ_LUDZI, ODNOG, ODNOGI, PASTWISKA, POZIOMY_OSADY, WIEZ, WIEZA_SIEGA, ZIEMIA, ZOSTAJE, odnogi, ZAPAS_NA_ZIME, type Kierunek, type Odnoga, type Oferta, type Rodzaj, type Ulepszenie } from './zasady';

export interface Plan {
  /** Kierunek kolejnych osad. Dalsze bot dobiera sam, a w stylu innym niż `rozwoj` powtarza ostatni. */
  kierunki: Kierunek[];
  /** `rozwoj` najpierw rozbudowuje to, co ma; `spam` wysyła osadników, gdy tylko może; `jedna` zostaje przy jednej osadzie. */
  styl: 'rozwoj' | 'spam' | 'jedna';
  /** Czy wysyła ludzi do lokacji; `false` służy tylko do porównań. */
  teren?: boolean;
  /** Którą odnogę bierze każdy kierunek; bez wpisu bot dobiera ją do miejsca. Wpis służy do porównań. */
  odnogi?: Partial<Record<Kierunek, Odnoga>>;
  /** Czy rozmawia z ludami i walczy z nimi; `false` służy tylko do porównań. */
  ludy?: boolean;
  /** Od której minuty wolno mu napadać na osady i lokacje rywala. */
  atakOd?: number;
}

/** Ile materiałów na minutę wystarcza rywalowi: na początek i na każdą osadę. */
const DOSC = [80, 50];
/** Poziomy rywala: ile zbiera w porównaniu z człowiekiem i od której minuty napada. Reszta zasad jest zawsze ta sama. */
export const RYWALE = [
  { nazwa: 'Spokojny', opis: 'Zbiera o 40% mniej niż Ty i napada późno', zbiera: 0.6, atakOd: 16 },
  { nazwa: 'Zwykły', opis: 'Ma dokładnie te same zasady co Ty', zbiera: 1, atakOd: 9 },
  { nazwa: 'Zawzięty', opis: 'Zbiera o 25% więcej niż Ty i napada, gdy tylko może', zbiera: 1.25, atakOd: 6 },
];

export class Bot {
  private ostatnio = -1;
  /** Kiedy ostatnio szukał miejsca na schody w danej osadzie. */
  private readonly szukal = new Map<number, number>();
  /** Od kiedy jest wyraźnie słabszy od rywala; `null`, gdy się trzyma. */
  private slabyOd: number | null = null;
  private readonly dowodca: Dowodca;
  private readonly dyplomata: Dyplomata;
  constructor(private readonly gracz: number, private readonly plan: Plan) {
    this.dowodca = new Dowodca(gracz, (plan.atakOd ?? 9) * 60, plan.ludy !== false);
    this.dyplomata = new Dyplomata(gracz);
  }

  krok(s: Stan): void {
    if (s.czas - this.ostatnio < 1 || s.wygral !== null || !s.osadyGracza(this.gracz).length) return;
    this.ostatnio = s.czas;
    if (this.pokoj(s)) return;
    const osady = s.osadyGracza(this.gracz), g = s.gracze[this.gracz];
    for (const o of osady) { this.uzyjOdnogi(s, o); this.naJarmarku(s, o); }
    // Na przemian: skarb, potem następna osada, żeby jedno nie głodziło drugiego
    const wyprawy = this.plan.teren !== false && s.czas > 20, skarbow = s.kraina.lokacje.filter((l) => l.zaloga?.gracz === this.gracz).length, najpierw = wyprawy && skarbow < osady.length;
    let odloz = najpierw ? this.wTeren(s, osady, g.material) : 0;
    if (!odloz) odloz = this.osadnicy(s, osady);
    for (const o of osady) {
      const nast = POZIOMY_OSADY[o.poziom + 1], warto = this.plan.styl !== 'spam' || !osady.some((q) => q.poziom || q.ulepsza);
      if (nast && !o.ulepsza && warto && s.mieszkancy(o) >= nast.ludzie - 3 && (o.poziom === 0 || this.specjalny(s, o))) {
        if (s.rozkaz(this.gracz, { typ: 'ulepsz', osada: o.id, kierunek: this.kierunek(s, osady, osady.indexOf(o)), odnoga: o.poziom === 1 ? this.odnoga(s, o) : undefined })) odloz += s.kosztUlepszenia(o);
      }
    }
    // Materiałów w bród, a spiżarnia pusta: ludzie z jednego kamieniołomu idą na pola
    const kopie = s.budynki.filter((b) => (b.rodzaj === 'kamieniolom' || b.rodzaj === 'drwal') && !b.budowa && s.osada(b.osada).gracz === this.gracz);
    const stoi = kopie.find((b) => b.wstrzymany), glodno = g.zywnosc < 40 && s.pory.naRok(this.gracz) < 4 && g.material > 250;
    if (glodno && s.czas % 15 < 1) { const b = kopie.find((q) => !q.wstrzymany); if (b) s.rozkaz(this.gracz, { typ: 'wstrzymaj', budynek: b.id }); }
    else if (stoi && g.material < 120) s.rozkaz(this.gracz, { typ: 'wstrzymaj', budynek: stoi.id });
    if (wyprawy && !najpierw) odloz += this.wTeren(s, osady, g.material - odloz);
    if (this.plan.ludy !== false) odloz += this.dyplomata.krok(s, osady, g.material - odloz);
    odloz += this.dowodca.krok(s, osady, g.material - odloz);
    for (const o of osady) { const czeka = this.buduj(s, o, g.material - odloz); this.ulepszaj(s, o, g.material - odloz - czeka); }
  }

  /** Koniec wojny bez dobijania: kto nie ma już szans, ten to mówi, a zwycięski bot się zgadza. */
  private pokoj(s: Stan): boolean {
    const g = this.gracz;
    if (s.poddaje !== null) return s.poddaje === g || !s.rozkaz(g, { typ: 'przyjmij', zgoda: true });
    if (s.czas % 5 >= 1) return false;
    const ile = s.sila(g) / Math.max(...s.gracze.filter((q) => q.id !== g).map((q) => s.sila(q.id)));
    if (ile >= KAPITULACJA.slabnie) this.slabyOd = null; else this.slabyOd ??= s.czas;
    if (s.czas < s.gracze[g].podda || (ile >= KAPITULACJA.sila && (this.slabyOd === null || s.czas - this.slabyOd < KAPITULACJA.dlugo))) return false;
    return !s.rozkaz(g, { typ: 'poddaj' });
  }
  /** Kierunek osady o tym numerze. Gdy plan się kończy, bot dobiera to, czego mu brakuje. */
  private kierunek(s: Stan, osady: Osada[], nr: number): Kierunek {
    const { kierunki } = this.plan, g = s.gracze[this.gracz], ile = (k: Kierunek) => osady.filter((o) => o.kierunek === k).length;
    if (nr < kierunki.length) return kierunki[nr];
    if (this.plan.styl === 'rozwoj' && g.material > 250 && g.zywnosc < 220 && s.pory.naRok(this.gracz) < 45 && ile('zywnosc') < 3) return 'zywnosc';
    return this.plan.styl === 'rozwoj' ? [...kierunki].reverse().sort((a, b) => ile(a) - ile(b))[0] : kierunki[kierunki.length - 1];
  }
  /** Kim ma być ten gród: najpierw to, do czego nadaje się kraina, potem to, czego gracz jeszcze nie ma. */
  private odnoga(s: Stan, o: Osada): Odnoga {
    const [a, b] = odnogi(o.kierunek!), zPlanu = this.plan.odnogi?.[o.kierunek!];
    if (zPlanu && !s.czemuNieOdnoga(o, zPlanu)) return zPlanu;
    const mam = new Set(s.osadyGracza(this.gracz).map((q) => q.odnoga)), g = s.gracze[this.gracz], warto = (q: Odnoga): number => {
      if (s.czemuNieOdnoga(o, q)) return -9;
      // Odrobina losu, żeby rywal nie grał na każdej mapie tak samo
      const tu = ODNOGI[q].biomy.includes(o.biom) ? 1 : 0, nowa = (mam.has(q) ? 0 : 0.6) + hash(Math.round(o.x), Math.round(o.z), ODNOG.indexOf(q)) * 0.9;
      if (q === 'rybacy') return Math.min(4, s.miejscNadWoda(o)) * 0.45 + tu * 0.5 + (ZIEMIA[o.biom].pole < 1 ? 0.8 : 0) + (s.pory.naRok(this.gracz) < 12 ? 0.6 : 0) + nowa;
      // Drugi mur najbardziej przydaje się wysoko i blisko rywala
      if (q === 'twierdza') return s.teren.poziom(o.x, o.z) * 0.35 + tu + (s.osady.some((r) => r.gracz !== o.gracz && hypot(r.x - o.x, r.z - o.z) < 150) ? 1.2 : 0.5) + nowa;
      if (q === 'latarnicy') return Math.min(4, s.osadyGracza(this.gracz).length + s.kraina.lokacje.filter((l) => l.zaloga?.gracz === this.gracz).length) * 0.35 + nowa;
      if (q === 'kupcy') return s.krain(this.gracz) * 0.35 + nowa;
      return 0.7 + tu + nowa;
    };
    return warto(a) >= warto(b) ? a : b;
  }
  private uzyjOdnogi(s: Stan, o: Osada): void {
    const g = s.gracze[this.gracz], wolnych = s.miejscWojownikow(o) - s.wojskaOsady(o) - o.szkoli.kolejka.length;
    if (o.odnoga === 'kopacze') s.rozkaz(this.gracz, { typ: 'kop', osada: o.id, czego: wolnych > 1 && o.ludzie > 14 && g.material > 120 ? 'bron' : 'zapasy' });
    // Wrota, spod których wojna już odeszła, stawia się bliżej następnego celu
    const wrota = o.odnoga === 'latarnicy' && s.czas % 20 < 1 ? s.budynkiOsady(o.id).find((b) => b.rodzaj === 'wrota' && !b.ogien) : undefined;
    if (wrota && !s.osady.some((q) => q.gracz !== this.gracz && s.mgla.zna(this.gracz, q) && hypot(q.x - wrota.x, q.z - wrota.z) < 170) && s.grody.gdzieWrota(o)) s.rozkaz(this.gracz, { typ: 'rozbierz', budynek: wrota.id });
    if (o.odnoga !== 'kupcy') return;
    const zbedna = g.zywnosc - s.pory.naZime(this.gracz) * ZAPAS_NA_ZIME;
    if (g.zywnosc < 70 && g.material > 260) s.rozkaz(this.gracz, { typ: 'handluj', osada: o.id, po: 'zywnosc' });
    else if (g.material < 160 && zbedna > 260 + KURS.bierze) s.rozkaz(this.gracz, { typ: 'handluj', osada: o.id, po: 'material' });
    else if (g.material > KOMPANIA.material + 120 && zbedna > KOMPANIA.zywnosc + 90) s.rozkaz(this.gracz, { typ: 'handluj', osada: o.id, po: 'kompania' });
  }

  /** Z ofert na jarmarku bierze to, czego mu najbardziej brakuje. */
  private naJarmarku(s: Stan, o: Osada): void {
    const oferty = s.trofea.oferty(o), g = s.gracze[this.gracz];
    if (!oferty.length) return;
    const warto: Record<Oferta, number> = {
      zboze: g.zywnosc < 250 && g.material > 90 ? 3 - g.zywnosc / 120 + g.material / 400 : 0, budulec: g.material < 350 && g.zywnosc > 110 ? 3 - g.material / 150 + g.zywnosc / 400 : 0,
      wedrowcy: g.zywnosc > 90 ? 2.6 : 0, najemnicy: g.zywnosc > 80 && g.material > 60 ? 2.4 : 0, osadnicze: 0.8,
    };
    const k = [...oferty].filter((q) => warto[q] > 0 && !s.czemuNie(this.gracz, { typ: 'oferta', osada: o.id, ktora: q })).sort((a, b) => warto[b] - warto[a])[0];
    if (k) s.rozkaz(this.gracz, { typ: 'oferta', osada: o.id, ktora: k });
  }
  /** Wyprawy do lokacji. Zwraca materiały, które trzeba odłożyć na następną odbudowę. */
  private wTeren(s: Stan, osady: Osada[], wolno: number): number {
    const { kraina } = s, g = this.gracz, stan = s.gracze[g];
    const wDrodze = kraina.oddzialy.filter((q) => q.gracz === g && q.faza !== 'powrot');
    /** Najbliższa osada, z której da się tam pójść, nie odrywając ludzi od pracy. */
    const skad = (l: Lokacja, ile: number, warunek: (o: Osada) => boolean = () => true) => osady
      .filter((o) => o.wolni >= ile && o.ludzie - ile >= NAJMNIEJ_LUDZI && warunek(o))
      .map((o) => ({ o, k: s.daleko(o, l.x, l.z) })).sort((a, b) => a.k - b.k)[0];
    const zna = (l: Lokacja) => s.mgla.odkryl(g, l), wojownicy = (o: Osada, ilu: number) => { if (ile(s.wojna.wojsko(o)) < ilu && !o.szkoli.kolejka.length) s.rozkaz(g, { typ: 'szkol', osada: o.id, jednostka: 'wojownik' }); };
    if (wDrodze.length < osady.length + 1) {
      const cel = kraina.lokacje.filter((l) => opis(l).rodzaj === 'znalezisko' && !l.pusta && zna(l) && !kraina.idzie(g, l.id) && !kraina.pilnowane(g, l))
        .map((l) => ({ l, z: skad(l, opis(l).ludzie) })).filter((c) => c.z && c.z.k < 260).sort((a, b) => a.z.k - b.z.k)[0];
      if (cel) s.rozkaz(g, { typ: 'zbadaj', osada: cel.z.o.id, lokacja: cel.l.id });
      if (stan.zywnosc < 70 && stan.bilans.zywnosc < 5) {
        const stado = kraina.lokacje.filter((l) => opis(l).rodzaj === 'stado' && l.budowa === null && l.sztuk > 2 && zna(l)).map((l) => ({ l, z: skad(l, 3) })).filter((c) => c.z && c.z.k < 150).sort((a, b) => a.z.k - b.z.k)[0];
        if (stado) s.rozkaz(g, { typ: 'poluj', osada: stado.z.o.id, lokacja: stado.l.id });
      }
    }
    if (!osady.some((o) => o.poziom && this.specjalny(s, o))) return 0;
    // Skarby po kolei od najbliższego; każdego wystarczy jedno źródło
    const trzyma = (l: Lokacja) => l.zaloga?.gracz === g, chce = kraina.lokacje
      .filter((l) => { const { skarb } = opis(l); return skarb && zna(l) && !trzyma(l) && !l.zaloga && !kraina.lokacje.some((q) => opis(q).skarb === skarb && trzyma(q)) && !kraina.idzie(g, l.id); })
      .map((l) => ({ l, z: skad(l, opis(l).ludzie + 1, (o) => opis(l).rodzaj !== 'stado' || l.budowa !== null || o.kierunek === 'zywnosc') }))
      .filter((c) => c.z && c.z.k < 330).sort((a, b) => a.z.k - b.z.k);
    for (const { l, z } of chce) {
      const p = kraina.potrzeba(z.o, l, 'zajmij');
      if (p.min > Math.max(3, s.miejscWojownikow(z.o))) continue;
      if (wolno < p.material) return p.material;
      if (s.rozkaz(g, { typ: 'zajmij', osada: z.o.id, lokacja: l.id, roty: [] })) wojownicy(z.o, p.min);
      return 0;
    }
    const wieza = kraina.lokacje.find((l) => l.typ === 'straznica' && zna(l) && !l.zaloga && !kraina.idzie(g, l.id)), o = wieza && osady.filter((q) => q.poziom).map((q) => ({ q, k: s.daleko(q, wieza.x, wieza.z) })).sort((a, b) => a.k - b.k)[0];
    if (wieza && o && o.k < 200 && wolno > 220 && s.rozkaz(g, { typ: 'zajmij', osada: o.q.id, lokacja: wieza.id, roty: [] })) wojownicy(o.q, 2);
    return 0;
  }

  private specjalny(s: Stan, o: Osada): boolean { return !o.kierunek || s.budynkiOsady(o.id).some((b) => b.rodzaj === KIERUNKI[o.kierunek!].budynek); }

  /** Pola, które już raz spłonęły: tam lepiej paść owce. */
  private readonly plonely = new Set<number>();
  /** Czy to osada, pod którą rywal przyjdzie najpierw. */
  private naGranicy(s: Stan, o: Osada): boolean {
    const wrogie = s.osady.filter((q) => q.gracz !== this.gracz && s.mgla.zna(this.gracz, q)), dal = (q: Osada) => Math.min(999, ...wrogie.map((w) => hypot(w.x - q.x, w.z - q.z)));
    return !!wrogie.length && !s.osadyGracza(this.gracz).some((q) => q !== o && dal(q) < dal(o));
  }
  /** Ulepsza to, co najszybciej się zwróci. Ile co jest warte, liczy w materiałach i żywności na minutę. */
  private ulepszaj(s: Stan, o: Osada, wolno: number): void {
    const moje = s.budynkiOsady(o.id), g = s.gracze[this.gracz];
    for (const b of moje) if (b.rodzaj === 'pole' && b.spalone > 0) this.plonely.add(b.id);
    if (!o.poziom || s.czas < 240 || o.wolni < 1 || wolno < 30 || s.wojna.bitwa(o.id) || moje.filter((b) => b.przerabia).length > (g.material > 300 ? 1 : 0)) return;
    const front = this.naGranicy(s, o), ludzi = s.osadyGracza(this.gracz).reduce((n, q) => n + s.mieszkancy(q), 0), jesc = s.pory.naRok(this.gracz) < 6 + ludzi * 0.12 || g.zywnosc < 120 ? 1.4 : g.zywnosc > 500 ? 0.3 : 0.8;
    // Gdy jedzenia jest dość, a brakuje rąk, pastwisko oddaje ludzi tam, gdzie są potrzebni
    const brakRak = moje.filter((b) => !b.budowa && !b.wstrzymany && !s.spi(b) && b.pracuje < s.rakDo(b)).length > 1 && s.mieszkancy(o) >= s.miejsc(o) - 1;
    const ma = (u: Ulepszenie) => moje.filter((b) => b.ulepszenie === u || b.przerabia?.na === u).length, ile = (r: Rodzaj) => moje.filter((b) => b.rodzaj === r).length;
    let best: { b: Budynek; na: Ulepszenie; warto: number } | null = null;
    const moze = (b: Budynek, na: Ulepszenie, daje: number): void => { const warto = daje / s.kosztPrzerobki(o, b.rodzaj); if (warto > (best?.warto ?? 0.045) && s.kosztPrzerobki(o, b.rodzaj) <= wolno && !s.czemuNie(this.gracz, { typ: 'przerob', budynek: b.id, na })) best = { b, na, warto }; };
    for (const b of moje) {
      if (b.ulepszenie || b.przerabia || b.budowa || b.ogien) continue;
      if (b.rodzaj === 'pole') {
        const ziemia = ZIEMIA[s.teren.swiat.biomAt(b.x, b.z)].pole;
        if (this.plonely.has(b.id) && !(o.obwod && wSrodku(o.obwod, b.x, b.z)) && ma('pastwisko') < ile('pole') / 3) moze(b, 'pastwisko', 4); else if (brakRak && jesc < 1 && ma('pastwisko') < ile('pole') / 3) moze(b, 'pastwisko', 5); else moze(b, 'trojpolowka', 10 * TROJPOLOWKA * ziemia * jesc);
      } else if (b.rodzaj === 'kamieniolom') {
        const mur = MURY[o.mur + 1];
        if (mur && o.poziom >= mur.poziom && !o.umacnia && s.czas > 420) moze(b, 'kamieniarze', s.kosztMuru(o) * (1 - KAMIENIARZE.koszt) * 0.07); else if (front && o.mur && ile('kamieniolom') > 1) moze(b, 'kamieniarze', 7);
        // Głębszy wykop nie zabiera rąk, więc opłaca się dłużej niż następny kamieniołom
        if (!this.dosc(s, 2.2)) moze(b, 'wykop', 23 * GLEBSZY_WYKOP * (b.jakosc > 0 ? Math.min(1.2, b.jakosc) : 0.8));
      } else if (b.rodzaj === 'drwal') {
        const { drzew } = s.ocena(o, 'drwal', b.x, b.z, b.obrot, b.id), sadzi = moje.some((q) => q.ulepszenie === 'lesniczowka' && hypot(q.x - b.x, q.z - b.z) < 20);
        if (drzew < DRZEW_NA_DRWALA - 2) moze(b, 'lesniczowka', 12 * (1 - drzew / DRZEW_NA_DRWALA) + 1); else if (front && !ma('lesniczowka') && s.czas > 700) moze(b, 'lesniczowka', 5);
        if (!this.dosc(s, 2.2) && (sadzi || drzew > DRZEW_NA_DRWALA + 6)) moze(b, 'tartak', sadzi ? 9 : 7);
      } else if (b.rodzaj === 'wieza') {
        // Balista przydaje się tam, dokąd przyjdą machiny, a latarnia obok niej
        if (front || g.material > 350) { if (!ma('balista')) moze(b, 'balista', s.czas > 600 ? 6 : 2); else if (!ma('latarnia')) moze(b, 'latarnia', 5); else moze(b, 'balista', 4); }
      } else if (b.rodzaj === 'chata') {
        const ciasno = s.mieszkancy(o) >= s.miejsc(o) - 2;
        if (ciasno && ile('chata') > 3 && !(jesc > 1)) moze(b, 'dlugiDom', DLUGI_DOM[o.poziom] * 1.6);
        else if (front && o.mur && ma('straznicy') < 3 && s.czas > 900 && g.material > 220) moze(b, 'straznicy', 2.4);
      } else if (b.rodzaj === 'mlyn') {
        moze(b, 'smigi', s.zeSmigami(b) * jesc); moze(b, 'piekarnia', o.ludzie * (1 - PIEKARNIA) * jesc);
      } else if (b.rodzaj === 'warsztat') {
        // Kto dużo buduje albo robi katapulty, ten bierze cieśli; reszta oszczędza na wojsku
        if (o.odnoga === 'ciesle' || (o.poziom === 1 && !front && s.czas < 900)) moze(b, 'ciesielnia', 8); else if (s.czas > 420) moze(b, 'kuznia', 9);
      } else if (b.rodzaj === 'koszary') {
        if (s.wojskaOsady(o) >= s.miejscWojownikow(o) - 1) moze(b, 'izby', 6); else if (!ma('strzelnica') && s.miejscWojownikow(o) - s.wojskaOsady(o) > 5) moze(b, 'strzelnica', 6);
      } else if (b.rodzaj === 'targ') {
        const jest = s.szlaki.filter((q) => q.z === o.id), dokad = s.osadyGracza(this.gracz).length - 1 + s.kraina.lokacje.filter((l) => l.zaloga?.gracz === this.gracz && !l.budowa).length + s.ludy.lista.filter((l) => s.ludy.umowa(this.gracz, l)).length;
        // Następny szlak albo lepsze te, które już są: co da więcej
        if (dokad > jest.length) moze(b, 'sklad', 12); if (jest.length > 1) moze(b, 'przewoznicy', jest.reduce((n, q) => n + q.daje, 0) * 2 * (PRZEWOZNICY - 1));
      }
    }
    if (best) { const { b, na } = best as { b: Budynek; na: Ulepszenie }; s.rozkaz(this.gracz, { typ: 'przerob', budynek: b.id, na }); }
  }

  /** Czy materiałów przybywa już tyle, ile da się wydać. Zapas ponad potrzeby niczego nie daje, a zabiera ręce. */
  private dosc(s: Stan, razy = 1): boolean { const g = s.gracze[this.gracz]; return g.material > 2500 || g.bilans.material > razy * (DOSC[0] + DOSC[1] * s.osadyGracza(this.gracz).length) * g.zbiera; }
  /** Stawia to, czego osada teraz potrzebuje. Zwraca, ile materiałów trzeba na to jeszcze uzbierać. */
  private buduj(s: Stan, o: Osada, wolno: number): number {
    const g = s.gracze[this.gracz], moje = s.budynkiOsady(o.id), wBudowie = moje.filter((b) => b.budowa);
    if (wBudowie.length > 1) return 0;
    // Ręce, których nie zajmie to, co już się buduje
    const rece = o.wolni - s.wrocaNaPola(o) - wBudowie.reduce((n, b) => n + s.rakDo(b), 0);
    const polaWDrodze = s.budynki.filter((b) => b.rodzaj === 'pole' && b.budowa && s.osada(b.osada).gracz === this.gracz).length;
    const ludzi = s.osadyGracza(this.gracz).reduce((n, q) => n + s.mieszkancy(q), 0);
    // Zapas musi starczyć na dotychczasowych i na tych, którzy dopiero przyjdą
    const glod = g.zywnosc < 150 + ludzi + s.pory.naZime(this.gracz) * ZAPAS_NA_ZIME && s.pory.naRok(this.gracz) + polaWDrodze * 7 < 6 + ludzi * 0.12;
    const zMaterialow = moje.filter((b) => b.rodzaj === 'drwal' || b.rodzaj === 'kamieniolom').length;
    const nast = POZIOMY_OSADY[o.poziom + 1], ciasno = s.mieszkancy(o) >= s.miejsc(o) - 2 && !wBudowie.some((b) => b.rodzaj === 'chata');
    const kolej: Rodzaj[] = [];
    // Miejsce rośnie do progu ulepszenia, a dopiero potem dalej
    const chata = ciasno && (!nast || o.ulepsza || s.miejsc(o) < nast.ludzie + 2 || this.plan.styl === 'spam'), pelno = chata && !glod && s.mieszkancy(o) >= s.miejsc(o);
    // Pełna osada stoi w miejscu, więc tania chata nie czeka ani na wieżę, ani na nową osadę
    if (pelno) kolej.push('chata');
    if (o.odnoga === 'rybacy' && rece >= 2 && g.zywnosc < 500) kolej.push('przystan');
    if (glod && rece >= 2) kolej.push('pole');
    // Do dożynek brakuje kilku pól w tym samym łanie
    if (o.kierunek === 'zywnosc' && !o.trofea.czyn && rece >= 3 && g.zywnosc < 1500 && s.trofea.lan(o) >= DOZYNKI.lan - 3 && !polaWDrodze) kolej.push('pole');
    // Kto stoi bezczynnie, ten tylko je, więc duża grupa bez pracy zawsze dostaje nowe miejsce do kopania
    const bezczynni = rece >= 8 && o.poziom > 0 && g.material < 800 && !this.dosc(s);
    if (bezczynni || (rece >= 2 && g.material < 300 && zMaterialow < (o.poziom ? Math.ceil(o.ludzie / 9) : 1))) kolej.push('kamieniolom', 'drwal');
    // Targ nic nie da, dopóki wozy nie mają dokąd jeździć
    if (o.kierunek && !this.specjalny(s, o) && (o.kierunek !== 'szlaki' || s.osadyGracza(this.gracz).length > 1 || s.kraina.lokacje.some((l) => l.zaloga?.gracz === this.gracz))) kolej.push(KIERUNKI[o.kierunek].budynek);
    // Zza muru najlepiej strzelać: pierwsza wieża staje zaraz po palisadzie
    const wiez = moje.filter((b) => b.rodzaj === 'wieza').length;
    if (o.mur && !wiez && rece >= 1 && !glod) kolej.push('wieza');
    if (chata && !pelno) kolej.push('chata');
    // Trofeum już wisi, więc brakuje tylko budynku. Czeka on jednak na kopalnie i chaty, bo z nich jest cała reszta
    if (o.kierunek && !glod) for (const co of GABLOTY) {
      const r = NAGRODY[o.kierunek][co].budynek, inna = s.trofea.juzJest(o, r);
      if (r && o.trofea[co] && rece >= BUDYNKI[r].ludzie && !moje.some((b) => b.rodzaj === r) && (!inna || (r === 'cegielnia' && g.material > 800))) kolej.push(r);
    }
    // Gród stawia to, czego nie umie nikt inny, od razu, gdy ma ręce
    const swoj = o.odnoga && BUDYNEK_ODNOGI[o.odnoga];
    if (swoj && swoj !== 'przystan' && !glod && rece >= BUDYNKI[swoj].ludzie && !moje.some((b) => b.rodzaj === swoj)) kolej.push(swoj);
    // Zapasów nie da się zabrać na wojnę, więc bogata Wojna zamienia je w miejsce dla wojska
    if (o.kierunek === 'wojna' && o.poziom && !glod && s.miejscWojownikow(o) <= s.wojskaOsady(o) + 1 && moje.filter((b) => b.rodzaj === 'koszary').length < o.poziom + (g.material > 500 ? 1 : 0) + Math.min(4, Math.floor(g.material / 1000))) kolej.push('koszary');
    // Bez muru wieża czeka na swoją kolej, a następne stają, gdy jest z czego
    if (o.poziom && rece >= 1 && wiez < WIEZ[o.poziom] && s.czas > 360 && (wiez < 1 || (g.material > 350 && s.czas > 720))) kolej.push('wieza');
    // To, z czego korzysta cała osada: ziarno pod dachem, goście w karczmie i woda na pożar
    const ma = (r: Rodzaj) => moje.some((b) => b.rodzaj === r), pol = moje.filter((b) => b.rodzaj === 'pole').length;
    if (o.poziom && !glod && this.specjalny(s, o)) {
      if (pol >= 4 && !ma('spichlerz')) kolej.push('spichlerz');
      if (rece >= 1 && s.czas > 300 && !ma('karczma')) kolej.push('karczma');
      if (s.czas > 420 && wolno > 60 && moje.filter((b) => b.rodzaj === 'studnia').length < (g.material > 300 ? 2 : 1) && moje.length > 6) kolej.push('studnia');
    }
    if (!glod && rece >= 3 && (o.poziom || o.ulepsza)) kolej.push(...(this.dosc(s) ? (g.zywnosc < 1000 ? (['pole'] as const) : []) : rece >= 5 ? (['kamieniolom', 'drwal', 'pole'] as const) : (['drwal', 'pole'] as const)));
    // Tartak, któremu skończył się las, zajmuje tylko miejsce
    const pusty = moje.find((b) => b.ulepszenie === 'tartak' && b.jakosc >= 0 && b.jakosc < 0.35 && !b.ogien);
    if (pusty) s.rozkaz(this.gracz, { typ: 'rozbierz', budynek: pusty.id });
    if (rece >= 1 && this.schody(s, o, wolno)) return 0;
    for (const rodzaj of kolej) {
      // Na jedzenie i pierwsze domy bot wydaje także to, co odłożył
      // Tak samo na pracę dla bezczynnych: z niej biorą się materiały na całą resztę
      const praca = (rodzaj === 'kamieniolom' || rodzaj === 'drwal') && rece >= 4 && (bezczynni || zMaterialow < Math.ceil(o.ludzie / 9));
      const pilne = praca || (pelno && rodzaj === 'chata') || (rodzaj === 'pole' && glod && g.zywnosc < 60) || (!o.poziom && (rodzaj === 'chata' || zMaterialow < 1)), mam = pilne ? g.material : wolno;
      const p = this.szukaj(s, o, rodzaj);
      if (p && mam < s.kosztBudynku(o, rodzaj)) return s.kosztBudynku(o, rodzaj);
      if (p && !s.rozkaz(this.gracz, { typ: 'buduj', osada: o.id, rodzaj, x: p.x, z: p.z, obrot: p.kat })) return 0;
    }
    return 0;
  }

  /** Gdy na dostępnych tarasach robi się ciasno, bot szuka ściany, za którą jest najwięcej wolnego miejsca. */
  private schody(s: Stan, o: Osada, wolno: number): boolean {
    const nr = Math.floor(s.czas / 20);
    if (this.szukal.get(o.id) === nr || wolno < s.kosztBudynku(o, 'schody')) return false;
    this.szukal.set(o.id, nr);
    const R = POZIOMY_OSADY[o.poziom].teren, proby = Array.from({ length: 60 }, (_, i) => { const a = i * 2.39996, d = 8 + (R - 8) * Math.sqrt((i + 0.5) / 60); return { x: o.x + cos(a) * d, z: o.z + sin(a) * d }; });
    const wolne = proby.filter((p) => !s.czemuNieTu(o, 'pole', p.x, p.z, 0)).length;
    if (wolne >= 7 || s.budynkiOsady(o.id).filter((b) => b.schody).length > o.poziom + 1) return false;
    const odciete = proby.filter((p) => s.czemuNieTu(o, 'pole', p.x, p.z, 0)?.startsWith('Nie ma tu'));
    let best: Punkt | null = null, naj = 2;
    for (const p of proby) {
      if (s.czemuNieTu(o, 'schody', p.x, p.z, 0)) continue;
      const t = s.teren.schody(p.x, p.z);
      if (typeof t === 'string') continue;
      const nowy = s.dojda(o, t.dol.x, t.dol.z) ? t.gora : t.dol;
      if (s.dojda(o, nowy.x, nowy.z)) continue;
      const ile = odciete.filter((q) => hypot(q.x - nowy.x, q.z - nowy.z) < 20 && s.teren.poziom(q.x, q.z) === s.teren.poziom(nowy.x, nowy.z)).length;
      if (ile > naj) { naj = ile; best = p; }
    }
    return !!best && !s.rozkaz(this.gracz, { typ: 'buduj', osada: o.id, rodzaj: 'schody', x: best.x, z: best.z, obrot: 0 });
  }

  /** Pamięta wynik szukania: znalezione miejsce, dopóki jest wolne, a brak miejsca przez kilkanaście sekund. */
  private readonly znalezione = new Map<string, { p: Miejsce | null; do: number }>();
  private szukaj(s: Stan, o: Osada, rodzaj: Rodzaj): Miejsce | null {
    const klucz = `${o.id}${rodzaj}${o.poziom}`, bylo = this.znalezione.get(klucz);
    if (bylo && s.czas < bylo.do && (!bylo.p || !s.czemuNieTu(o, rodzaj, bylo.p.x, bylo.p.z, bylo.p.kat))) return bylo.p;
    const p = this.miejsce(s, o, rodzaj);
    this.znalezione.set(klucz, { p, do: s.czas + (p ? 6 : 14) });
    return p;
  }
  /** Najlepsze miejsce w zasięgu osady: najpierw wydajność, potem bliskość środka. Pola i chaty dokłada do tych, które już stoją. */
  private miejsce(s: Stan, o: Osada, rodzaj: Rodzaj): Miejsce | null {
    if (rodzaj === 'most') { const p = s.trofea.przeprawa(o); return p && { ...p, kat: 0 }; }
    if (rodzaj === 'wrota') return s.grody.gdzieWrota(o);
    // Trebusz staje po stronie rywala, żeby sięgnąć jak najdalej
    const wrog = rodzaj === 'trebusz' ? s.osady.filter((q) => q.gracz !== this.gracz && s.mgla.zna(this.gracz, q)).sort((a, b) => hypot(a.x - o.x, a.z - o.z) - hypot(b.x - o.x, b.z - o.z))[0] : undefined;
    const R = POZIOMY_OSADY[o.poziom].teren, op = BUDYNKI[rodzaj], od = DZIEDZINIEC + Math.min(...op.bok);
    // Wieża ma sięgać do bram, których nie pilnuje jeszcze żadna inna
    const wieze = s.budynkiOsady(o.id).filter((b) => b.rodzaj === 'wieza'), bramy = rodzaj === 'wieza' && o.obwod ? o.obwod.odcinki.filter((q) => q.brama && q.dostep && !wieze.some((b) => hypot(b.x - q.x, b.z - q.z) < WIEZA_SIEGA - 6)) : [];
    // Studnia ma pilnować tego, czego nie pilnuje jeszcze żadna; pola liczą się podwójnie, bo leżą za murem
    const suche = rodzaj === 'studnia' ? s.budynkiOsady(o.id).filter((b) => !s.niepalny(b) && !s.ogien.studnia(o.gracz, b)) : [];
    let best: Miejsce | null = null, naj = rodzaj === 'studnia' ? 4 : rodzaj === 'przystan' ? 0.7 : rodzaj === 'drwal' || rodzaj === 'kamieniolom' ? 0.3 : -99;
    const proby: Miejsce[] = rodzaj !== 'pole' && rodzaj !== 'chata' ? [] : s.budynkiOsady(o.id).filter((b) => b.rodzaj === rodzaj).flatMap((b) => przylega(rodzaj, b, b.obrot));
    for (let i = 0; i < 90; i++) {
      const a = i * 2.39996 + o.id, d = od + 0.5 + (R - od - 0.6) * Math.sqrt((i + hash(i, o.id, 5)) / 90), p = { x: o.x + cos(a) * d, z: o.z + sin(a) * d };
      proby.push({ ...p, kat: samObrot(s, o, rodzaj, p) });
    }
    for (const { x, z, kat } of proby) {
      if (s.czemuNieTu(o, rodzaj, x, z, kat)) continue;
      const d = hypot(x - o.x, z - o.z), blisko = d / R;
      const w = rodzaj === 'chata' ? -Math.abs(d - 13) / R : rodzaj === 'wieza' ? (s.wyzej(o, x, z) > 0 ? 1 : 0) - (o.obwod ? (wSrodku(o.obwod, x, z) ? 0 : 0.4) : Math.abs(blisko - 0.75)) + bramy.reduce((n, b) => n + (hypot(b.x - x, b.z - z) < WIEZA_SIEGA - 6 ? 0.4 : 0), 0) - wieze.reduce((n, b) => n + Math.max(0, 0.3 - hypot(b.x - x, b.z - z) / 60), 0) : rodzaj === 'pole' ? s.ocena(o, 'pole', x, z, kat).ile - Math.abs(blisko - 0.65) * 0.3
        : rodzaj === 'studnia' ? suche.reduce((n, b) => n + (hypot(b.x - x, b.z - z) < STUDNIA_SIEGA ? (b.rodzaj === 'pole' ? 2 : 1) : 0), 0) - blisko * 0.3
        : rodzaj === 'psiarnia' ? s.budynkiOsady(o.id).filter((b) => b.rodzaj === 'pole' && hypot(b.x - x, b.z - z) < PSIARNIA.siega * 0.7).length - blisko * 0.3
        : wrog ? -hypot(x - wrog.x, z - wrog.z) / 50
        : op.trofeum || (op.odnoga && rodzaj !== 'przystan') ? -blisko
        : op.kierunek ? s.budynkiOsady(o.id).filter((b) => (rodzaj === 'mlyn' ? b.rodzaj === 'pole' : b.rodzaj === 'drwal' || b.rodzaj === 'kamieniolom') && hypot(b.x - x, b.z - z) < (op.zasieg ?? 0)).length + (rodzaj === 'mlyn' && s.wyzej(o, x, z) > 0 ? 1.5 : 0) - blisko * 0.3
          : s.ocena(o, rodzaj, x, z, kat).ile - blisko * 0.05;
      if (w > naj) { naj = w; best = { x, z, kat }; }
    }
    return best;
  }

  /** Wysyła osadników albo zwraca, ile materiałów trzeba na nich odłożyć. */
  private osadnicy(s: Stan, osady: Osada[]): number {
    if (this.plan.styl === 'jedna' || s.wyprawy.some((w) => w.gracz === this.gracz)) return 0;
    const zapas = this.plan.styl === 'spam' ? 0 : 5;
    // Tylko Rzemiosło czeka na swój budynek: warsztat zwraca się szybciej niż druga osada
    const gotowi = osady.filter((o) => o.poziom && (this.plan.styl === 'spam' || o.kierunek !== 'rzemioslo' || this.specjalny(s, o)) && o.ludzie >= s.kosztOsady(o).ludzie + ZOSTAJE + zapas);
    if (!gotowi.length || (this.plan.styl === 'rozwoj' && osady.some((o) => !o.poziom))) return 0;
    const o = gotowi.sort((a, b) => b.ludzie - a.ludzie)[0], k = s.kosztOsady(o);
    if (s.gracze[this.gracz].material < k.material) return k.material;
    const nast = this.kierunek(s, osady, osady.length);
    // Kraina liczy się podwójnie: przez ziemię i przez to, jaki gród kiedyś w niej stanie
    const moje = new Set(osady.map((q) => q.biom)), pasuje = (biom: number) => odnogi(nast).some((q) => ODNOGI[q].biomy.includes(biom) && (q !== 'hodowcy' || PASTWISKA.includes(biom)));
    // Nowa kraina to inny skarb, inna bestia i lepsze szlaki; nad wodą wyżywi się każdy
    const wartosc = (biom: number) => (nast === 'zywnosc' ? Math.max(ZIEMIA[biom].pole, biom === TOPIEL ? 1.5 : 0) : nast === 'rzemioslo' ? ZIEMIA[biom].skala : 1) * (moje.has(biom) ? 1 : nast === 'szlaki' ? 1.5 : 1.2) * (pasuje(biom) ? 1.25 : 1);
    const cel = [...s.teren.swiat.osady, ...s.teren.swiat.miejsca, ...s.ludy.podOsade()]
      .filter((p) => p.biom < BIOMOW && !s.czemuNie(this.gracz, { typ: 'osadnicy', osada: o.id, x: p.x, z: p.z }))
      .map((p) => ({ p, w: s.daleko(o, p.x, p.z) / wartosc(p.biom) })).sort((a, b) => a.w - b.w)[0];
    if (cel) s.rozkaz(this.gracz, { typ: 'osadnicy', osada: o.id, x: cel.p.x, z: cel.p.z });
    return 0;
  }
}
