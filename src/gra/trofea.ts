// Trofea osad. Skarb z ruin albo stada i głowa bestii leżą na mapie, dopóki ktoś ich nie podniesie, a oddział niesie je
// na własnych plecach do wybranej osady. Kto go po drodze pobije, ten może je zabrać do siebie. Trzecie miejsce zajmuje
// znak czynu, za który nic się nie nosi: wystarczy go dokonać. Co raz zawisło na głównym budynku, zostaje tam, dopóki osada stoi.
import { atan2, hypot } from '../mapa/liczby';
import { N, type Punkt } from '../mapa/swiat';
import { hash } from '../mapa/szum';
import { opis, type Lokacja } from './lokacje';
import { obrysBudynku, styk } from './obrys';
import { srodek, type Rota } from './pole';
import { DZIEDZINIEC, granica, type Budynek, type Osada, type Stan } from './stan';
import { W_ROCIE, strzelec } from './szyk';
import {
  BROWAR, BUDYNKI, CEGLY, DOZYNKI, GOSCINIEC, JARMARK, LUDZIE, MOST, NAGRODY, OFERT, OFERTY, PLATNERZ, PROPORZEC, PSIARNIA, TIK, TROFEUM, WIEZA_SIEGA,
  type Bestia, type Gablota, type Oferta, type Rodzaj, type Skarb,
} from './zasady';

/** Skarb albo głowa w drodze na główny budynek. */
export interface Trofeum extends Punkt {
  id: number; co: 'skarb' | 'bestia'; rodzaj: Skarb | Bestia;
  /** Oddział, który je niesie; 0, gdy leży na ziemi. */
  rota: number;
  /** Kto miał je ostatnio: ten wie, gdzie leży. */
  gracz: number;
  /** Osada, do której ma trafić; 0, gdy nikt jej jeszcze nie wybrał. */
  osada: number;
  /** Oddział, który po nie idzie; 0, gdy nikt. */
  idzie: number;
}
export interface TrofeaOsady { skarb: Skarb | null; bestia: Bestia | null; czyn: boolean }
/** Zegary nagród i budynków odnóg w sekundach; `wykopane` liczy znaleziska z szybu. */
export interface Zegary { browar: number; jarmark: number; psy: number; zbroje: number; dozynki: number; proporzec: number; zagroda: number; trebusz: number; wykopane: number }
export type RozkazTrofeum =
  /** Bez wskazanych oddziałów idzie najbliższy wolny. */
  | { typ: 'przynies'; trofeum: number; osada: number; roty: number[] }
  | { typ: 'oferta'; osada: number; ktora: Oferta };
export const rozkazTrofeum = (r: { typ: string }): r is RozkazTrofeum => r.typ === 'przynies' || r.typ === 'oferta';
export interface ZdarzenieTrofeum {
  typ: 'trofeum';
  /** `czeka` na podniesienie, ktoś je podniósł, odebrał rywalowi, upuścił albo zawiesił na głównym budynku; `czyn` to znak bez noszenia. */
  co: 'czeka' | 'wziete' | 'odbite' | 'upuszczone' | 'zawieszone' | 'czyn';
  gracz: number; trofeum?: { id: number; co: 'skarb' | 'bestia'; rodzaj: Skarb | Bestia }; osada?: number; gdzie: Punkt; /** Komu je odebrał. */ rywal?: number;
}
const odl = (a: Punkt, b: Punkt): number => hypot(a.x - b.x, a.z - b.z);
/** Co ile kroków sprawdza się czyny i bruk. */
const CO = 8;

export class Trofea {
  lista: Trofeum[] = [];
  /** Po czym poznać, że bruk gościńców trzeba ułożyć od nowa. */
  private readonly brukKlucz: string[];
  constructor(private readonly s: Stan, private readonly nowyId: () => number) { this.brukKlucz = s.gracze.map(() => ''); }

  // ───────── Odczyt ─────────
  /** Czy budynek nagrody stoi w tej osadzie, nie płonie i ma kto w nim pracować. */
  dziala(o: Osada, r: Rodzaj): Budynek | undefined { return this.s.gotowe(o.id, r).find((b) => b.pracuje > 0 || !BUDYNKI[r].ludzie); }
  /** To samo dla nagród, które działają na całe państwo. */
  ma(g: number, r: Rodzaj): boolean { return this.s.osady.some((o) => o.gracz === g && !!this.dziala(o, r)); }
  /** Inna osada, która daje już całemu państwu to samo: druga kuchnia niczego nie doda, a druga cegielnia tylko dachówki. */
  juzJest(o: Osada, r: Rodzaj | undefined): Osada | undefined { return r === 'kuchnia' || r === 'cegielnia' ? this.s.osady.find((q) => q !== o && q.gracz === o.gracz && this.s.budynkiOsady(q.id).some((b) => b.rodzaj === r)) : undefined; }
  /** Jaką część zwykłej ceny płaci ten, kto ma cegielnię. */
  cegly(g: number): number { return this.ma(g, 'cegielnia') ? CEGLY : 1; }
  /** Czy w tej osadzie trwają dożynki. */
  dozynki(o: Osada): boolean { return o.trofea.czyn && o.kierunek === 'zywnosc' && o.zegar.dozynki < DOZYNKI.trwa; }
  naMurze(o: Osada): boolean { return o.trofea.czyn && o.kierunek === 'rzemioslo' && o.mur > 0; }
  /** Czy to miejsce na głównym budynku jest puste i osada wie już, co by jej dało. */
  wolne(o: Osada, co: Gablota): boolean { return !!o.kierunek && !o.trofea[co]; }
  /** Czy gracz wie, gdzie jest to trofeum: widzi je albo sam miał je ostatnio w rękach. */
  zna(g: number, t: Trofeum): boolean {
    const q = t.rota ? this.s.wojna.pole.rota(t.rota) : undefined;
    return t.gracz === g || (q ? this.s.mgla.widziRote(g, q) : this.s.mgla.widzi(g, t));
  }
  /** Trofeum, które idzie do tego miejsca na głównym budynku. */
  wDrodze(o: Osada, co: Gablota): Trofeum | undefined { return this.lista.find((t) => t.co === co && t.osada === o.id); }
  niesie(q: Rota): Trofeum | undefined { return this.lista.find((t) => t.rota === q.id); }
  /** Kto w ogóle może coś nieść: ludzie pod własną komendą, którzy niczego nie pilnują i nie mają zajętych rąk. */
  nosi(q: Rota): boolean { return q.gracz >= 0 && !q.straz && !q.do && q.ludzie.length > 0 && LUDZIE.includes(q.kto) && !this.niesie(q); }
  /** Kto z oddziałów gracza po to pójdzie: najbliższy ze wskazanych, a bez wskazania najbliższy wolny. */
  kto(g: number, t: Trofeum, roty: number[]): Rota | undefined {
    return this.s.wojna.pole.roty.filter((q) => q.gracz === g && (roty.length ? roty.includes(q.id) : q.faza === 'stoi' && !this.lista.some((r) => r.idzie === q.id)) && q.faza !== 'walczy' && this.nosi(q))
      .sort((a, b) => odl(srodek(a), t) - odl(srodek(b), t) || a.id - b.id).find((q) => { const c = srodek(q); return this.s.teren.polaczone(c.x, c.z, t.x, t.z); });
  }
  /** Ile pól liczy największy łan tej osady. */
  lan(o: Osada): number {
    const pola = this.s.budynkiOsady(o.id).filter((b) => b.rodzaj === 'pole' && !b.budowa), byly = new Set<Budynek>();
    let naj = 0;
    for (const p of pola) {
      if (byly.has(p)) continue;
      const stos = [p];
      let n = 0;
      byly.add(p);
      while (stos.length) {
        const a = stos.pop()!, oa = obrysBudynku(a);
        n++;
        for (const b of pola) if (!byly.has(b) && Math.abs(a.x - b.x) + Math.abs(a.z - b.z) < 12 && styk(oa, obrysBudynku(b)) >= 0) { byly.add(b); stos.push(b); }
      }
      naj = Math.max(naj, n);
    }
    return naj;
  }
  /** Bramy osady i te z nich, których pilnuje wieża z obsadą; `caly` to mur bez wyłomu. */
  bramy(o: Osada): { bram: number; pod: number; caly: boolean } {
    const w = this.s.murOsady(o);
    if (!w) return { bram: 0, pod: 0, caly: false };
    const wieze = this.s.gotowe(o.id, 'wieza').filter((b) => b.pracuje > 0), bramy = w.odcinki.filter((q) => q.brama && q.dostep);
    return { bram: bramy.length, pod: bramy.filter((q) => wieze.some((b) => odl(b, q) <= WIEZA_SIEGA)).length, caly: w.odcinki.every((q) => q.zycie > 0) };
  }
  /** Krainy, przez które jadą wozy z targu tej osady. */
  krainy(o: Osada): number[] {
    const { swiat } = this.s.teren, out = new Set<number>();
    for (const z of this.s.szlaki) if (z.z === o.id) for (let i = 0; i < z.droga.length; i += 3) out.add(swiat.biomAt(z.droga[i].x, z.droga[i].z));
    return [...out];
  }
  /** Jak daleko osada jest od swojego czynu: ile już ma, ile trzeba i słowami. */
  postep(o: Osada): { ma: number; trzeba: number; zadanie: string; stan: string } {
    if (o.kierunek === 'zywnosc') { const n = this.lan(o); return { ma: n, trzeba: DOZYNKI.lan, zadanie: `Ułóż łan z ${DOZYNKI.lan} pól stykających się bokami`, stan: `największy łan: ${n} z ${DOZYNKI.lan}` }; }
    if (o.kierunek === 'rzemioslo') {
      const { bram, pod, caly } = this.bramy(o);
      return { ma: caly ? pod + 1 : 0, trzeba: Math.max(1, bram) + 1, zadanie: 'Zamknij osadę murem i postaw wieże tak, żeby każda brama była w ich zasięgu', stan: !o.mur ? 'osada nie ma jeszcze muru' : !caly ? 'w murze jest wyłom' : `bramy pod osłoną: ${pod} z ${bram}` };
    }
    if (o.kierunek === 'wojna') return { ma: 0, trzeba: 1, zadanie: `Odeprzyj szturm na tę osadę albo pobij rywala mniejszą siłą, tak żeby padło co najmniej ${PROPORZEC.padlo} wrogów`, stan: 'jeszcze się nie udało' };
    const n = this.krainy(o).length;
    return { ma: n, trzeba: MOST.krain, zadanie: `Poprowadź szlaki z targu tej osady przez ${MOST.krain} różne krainy`, stan: `krainy na szlakach: ${n} z ${MOST.krain}` };
  }
  /** Najlepsze miejsce na most: tam, gdzie własne szlaki i tak przechodzą przez rzekę, a potem tam, gdzie najbliżej. */
  przeprawa(o: Osada): Punkt | null {
    const { s } = this, { nurt } = s.teren.swiat, szlaki = s.szlaki.filter((q) => s.osada(q.z).gracz === o.gracz);
    let best: Punkt | null = null, naj = 0;
    for (let i = 4; i < nurt.length - 4; i += 5) {
      const p = nurt[i], d = odl(p, o);
      if (d > MOST.odOsady - 8 || s.czemuNieTu(o, 'most', p.x, p.z, 0)) continue;
      const w = 1 + szlaki.filter((q) => q.droga.some((r) => odl(r, p) < 14)).length * 3 - d / 200;
      if (w > naj) { naj = w; best = { x: p.x, z: p.z }; }
    }
    return best;
  }
  /** Oferty, które leżą teraz na jarmarku. Kolejność wynika z numeru osady, więc obie strony sieci widzą to samo. */
  oferty(o: Osada): Oferta[] {
    if (!this.dziala(o, 'jarmark') || o.jarmark.wzieta) return [];
    return OFERT.map((k, i) => ({ k, w: hash(o.id, o.jarmark.nr * 7 + i, 31) })).sort((a, b) => a.w - b.w).slice(0, JARMARK.naraz).map((q) => q.k);
  }

  // ───────── Rozkazy ─────────
  czemuNie(g: number, r: RozkazTrofeum): string | null {
    const { s } = this, o = s.osady.find((q) => q.id === r.osada);
    if (!o || o.gracz !== g) return 'To nie jest Twoja osada';
    if (r.typ === 'oferta') {
      if (!this.dziala(o, 'jarmark')) return 'W tej osadzie nie działa jarmark';
      if (o.jarmark.wzieta) return `Następne oferty za ${Math.ceil(o.zegar.jarmark)} s`;
      if (!this.oferty(o).includes(r.ktora)) return 'Tej oferty już nie ma';
      const { placi, daje } = OFERTY[r.ktora], gracz = s.gracze[g];
      if ((placi.material ?? 0) > gracz.material) return `Brakuje materiałów: ${Math.ceil(placi.material! - gracz.material)}`;
      if ((placi.zywnosc ?? 0) > gracz.zywnosc) return `Brakuje żywności: ${Math.ceil(placi.zywnosc! - gracz.zywnosc)}`;
      if (daje.ludzie && s.miejsc(o) - s.mieszkancy(o) < daje.ludzie) return `Brak miejsca: potrzeba ${daje.ludzie} wolnych miejsc w chatach`;
      if (daje.wojownik && s.miejscWojownikow(o) - s.wojskaOsady(o) - o.szkoli.kolejka.length < daje.wojownik) return `Brak miejsca: potrzeba ${daje.wojownik} wolnych miejsc dla żołnierzy`;
      return s.wojna.bitwa(o.id) ? 'Osada jest atakowana' : null;
    }
    const t = this.lista.find((q) => q.id === r.trofeum);
    if (!t || !this.zna(g, t)) return 'Nie wiadomo, gdzie to teraz jest';
    if (!o.kierunek) return 'Ta osada nie ma jeszcze kierunku';
    if (o.trofea[t.co]) return 'To miejsce w osadzie jest już zajęte';
    const inne = this.wDrodze(o, t.co);
    if (inne && inne !== t) return 'Do tej osady idzie już inne trofeum';
    const niosacy = t.rota ? s.wojna.pole.rota(t.rota) : undefined;
    if (niosacy && niosacy.gracz !== g) return 'Niesie to rywal: zaatakuj jego oddział';
    if (niosacy ? niosacy.faza === 'walczy' : !this.kto(g, t, r.roty)) return niosacy ? 'Ten oddział właśnie walczy' : r.roty.length ? 'Ten oddział tego nie uniesie albo nie ma tam jak dojść' : 'Nie ma wolnego oddziału, który mógłby po to pójść';
    const z = niosacy ? srodek(niosacy) : t;
    return s.teren.polaczone(z.x, z.z, o.x, o.z + DZIEDZINIEC) ? null : 'Nie da się tam dojść';
  }
  wykonaj(g: number, r: RozkazTrofeum): void {
    const { s } = this, o = s.osada(r.osada);
    if (r.typ === 'oferta') {
      const { placi, daje } = OFERTY[r.ktora], gracz = s.gracze[g];
      gracz.material += (daje.material ?? 0) - (placi.material ?? 0); gracz.zywnosc += (daje.zywnosc ?? 0) - (placi.zywnosc ?? 0);
      o.ludzie += daje.ludzie ?? 0;
      if (daje.wojownik) s.wojna.wyszkoleni(o, 'wojownik', daje.wojownik);
      o.jarmark.wzieta = true;
      return;
    }
    const t = this.lista.find((q) => q.id === r.trofeum)!;
    t.osada = o.id;
    const niosacy = t.rota ? s.wojna.pole.rota(t.rota) : undefined;
    if (niosacy) { this.doDomu(niosacy, o); return; }
    this.idz(this.kto(g, t, r.roty)!, t);
  }
  private idz(q: Rota, t: Trofeum): void { const c = srodek(q); t.idzie = q.id; this.s.wojna.pole.poslij(q, { x: t.x, z: t.z, kat: atan2(t.z - c.z, t.x - c.x) }); }
  private doDomu(q: Rota, o: Osada): void { this.s.wojna.pole.poslij(q, this.s.wojna.plac(o, q)); }

  // ───────── Skąd się biorą ─────────
  private zglos(co: ZdarzenieTrofeum['co'], gracz: number, gdzie: Punkt, t?: Trofeum, reszta: Partial<ZdarzenieTrofeum> = {}): void {
    this.s.zdarzenia.push({ typ: 'trofeum', co, gracz, gdzie: { x: gdzie.x, z: gdzie.z }, trofeum: t && { id: t.id, co: t.co, rodzaj: t.rodzaj }, ...reszta });
  }
  nowe(co: Trofeum['co'], rodzaj: Skarb | Bestia, p: Punkt, gracz: number): void {
    const t: Trofeum = { id: this.nowyId(), co, rodzaj, x: p.x, z: p.z, rota: 0, gracz, osada: 0, idzie: 0 };
    this.lista.push(t);
    this.s.wersja++;
    this.zglos('czeka', gracz, p, t);
  }
  /** Odbudowane źródło oddaje pierwszy zbiór: leży tuż obok, po stronie najbliższej osady. */
  zeZrodla(l: Lokacja, g: number): void {
    const { skarb } = opis(l), dom = this.s.osady.find((o) => o.id === l.zaloga?.osada);
    if (!skarb || l.dala) return;
    l.dala = true;
    this.nowe('skarb', skarb, this.s.wojna.posterunek(l, opis(l).r - 0.6, 0, dom ? atan2(dom.z - l.z, dom.x - l.x) : undefined), g);
  }
  /** Osada padła: to, co wisiało na głównym budynku, leży w zgliszczach i czeka, aż ktoś je zabierze. */
  wypadaja(o: Osada, kto: number): void {
    const { skarb, bestia } = o.trofea;
    if (skarb) this.nowe('skarb', skarb, { x: o.x + 2.4, z: o.z + DZIEDZINIEC + 1 }, kto);
    if (bestia) this.nowe('bestia', bestia, { x: o.x - 2.4, z: o.z + DZIEDZINIEC + 1 }, kto);
    for (const t of this.lista) if (t.osada === o.id) t.osada = 0;
  }
  /** Znak czynu zawisa od razu. */
  czyn(o: Osada): void {
    if (!this.wolne(o, 'czyn')) return;
    o.trofea.czyn = true; o.zegar.dozynki = 0; o.zegar.proporzec = 0;
    this.s.wersja++;
    this.zglos('czyn', o.gracz, o, undefined, { osada: o.id });
  }
  /**
   * Bitwa z rywalem wygrana przez `g`: czyn należy się osadzie Wojny, która się obroniła, albo tej, z której przyszło
   * najwięcej zwycięzców, jeśli było ich mniej niż wrogów. `ilu` to największa liczba żołnierzy obu stron naraz.
   */
  zwyciestwo(g: number, miejsce: number, ilu: { moich: number; wrogow: number; padlo: number }, zwyciezcy: Rota[]): void {
    if (ilu.padlo < PROPORZEC.padlo) return;
    const obroniona = this.s.osady.find((o) => o.id === miejsce && o.gracz === g);
    if (!obroniona && ilu.moich >= ilu.wrogow) return;
    if (obroniona?.kierunek === 'wojna' && this.wolne(obroniona, 'czyn')) { this.czyn(obroniona); return; }
    const z = new Map<number, number>();
    for (const q of zwyciezcy) for (const u of q.ludzie) z.set(u.dom, (z.get(u.dom) ?? 0) + 1);
    const o = this.s.osadyGracza(g).filter((q) => q.kierunek === 'wojna' && this.wolne(q, 'czyn') && z.has(q.id)).sort((a, b) => z.get(b.id)! - z.get(a.id)! || a.id - b.id)[0];
    if (o) this.czyn(o);
  }

  // ───────── Upływ czasu ─────────
  krok(): void {
    const { s } = this, tik = Math.round(s.czas / TIK);
    for (const t of [...this.lista]) this.los(t);
    for (const o of s.osady) this.nagrody(o);
    this.psy();
    if (tik % CO === 3) { this.czyny(); this.brukuj(); }
  }
  /** Co się dzieje z jednym trofeum: idzie z oddziałem, leży albo właśnie ktoś je podnosi. */
  private los(t: Trofeum): void {
    const { s } = this, { pole } = s.wojna;
    // Osadę wybrał ten, kto je niesie albo kto po nie idzie, choćby wcześniej miał je rywal
    if (t.osada && s.osady.find((o) => o.id === t.osada)?.gracz !== (t.rota ? t.gracz : pole.rota(t.idzie)?.gracz ?? t.gracz)) t.osada = 0;
    if (t.rota) {
      // Po połączeniu oddziałów trofeum niesie ten, w którym są teraz ci sami ludzie
      const q = pole.rota(t.rota) ?? pole.roty.find((r) => r.niesie === t.id);
      if (q) t.rota = q.id;
      if (!q) {
        t.rota = 0; t.idzie = 0;
        this.zglos('upuszczone', t.gracz, t, t);
      } else {
        const c = srodek(q);
        t.x = c.x; t.z = c.z;
        if (q.faza === 'walczy') return;
        const o = s.osady.find((p) => p.gracz === q.gracz && (!t.osada || t.osada === p.id) && this.wolne(p, t.co) && odl(c, p) < (t.osada && q.faza !== 'stoi' ? DZIEDZINIEC + 6 : granica(p.poziom) + 3));
        if (o && (q.faza === 'stoi' || t.osada)) this.zawies(t, q, o);
        return;
      }
    }
    if (t.idzie) {
      const q = pole.rota(t.idzie);
      // Kto dostał inny rozkaz, ten już po to nie idzie
      if (!q || q.straz || odl(q.post, t) > 3) t.idzie = 0;
    }
    let best: Rota | null = null, naj = TROFEUM.siega;
    for (const q of pole.roty) {
      if (q.faza === 'walczy' || Math.abs(q.x - t.x) + Math.abs(q.z - t.z) > 40 || !this.nosi(q)) continue;
      for (const u of q.ludzie) { const d = odl(u, t) + (q.id === t.idzie ? 0 : 0.5); if (d < naj) { naj = d; best = q; } }
    }
    // Nikt niczego nie podniesie, gdy obok trwa walka o to samo miejsce
    if (!best || pole.roty.some((q) => q.faza === 'walczy' && odl(srodek(q), t) < 9)) return;
    const rywal = t.gracz !== best.gracz ? t.gracz : undefined;
    if (t.osada && s.osada(t.osada).gracz !== best.gracz) t.osada = 0;
    t.rota = best.id; t.gracz = best.gracz; t.idzie = 0; best.niesie = t.id;
    s.wersja++;
    this.zglos(rywal !== undefined ? 'odbite' : 'wziete', best.gracz, t, t, { rywal, osada: t.osada || undefined });
    const o = t.osada ? s.osada(t.osada) : undefined;
    if (o) this.doDomu(best, o);
  }
  private zawies(t: Trofeum, q: Rota, o: Osada): void {
    if (t.co === 'skarb') { o.trofea.skarb = t.rodzaj as Skarb; o.zegar.browar = BROWAR.co; } else o.trofea.bestia = t.rodzaj as Bestia;
    q.niesie = 0; this.lista.splice(this.lista.indexOf(t), 1);
    if (q.faza === 'idzie') this.doDomu(q, o);
    this.s.wersja++;
    this.zglos('zawieszone', o.gracz, o, t, { osada: o.id });
  }
  private nagrody(o: Osada): void {
    const { s } = this, g = s.gracze[o.gracz], z = o.zegar;
    if (!o.kierunek) return;
    if (o.kierunek === 'zywnosc') {
      if (o.trofea.czyn && (z.dozynki += TIK) >= DOZYNKI.co) z.dozynki = 0;
      if (this.dziala(o, 'browar') && (z.browar = Math.max(0, z.browar - TIK)) === 0 && g.zywnosc >= BROWAR.zapas + BROWAR.zywnosc) {
        const cel = s.osadyGracza(o.gracz).map((q) => ({ q, wolnych: s.miejsc(q) - s.mieszkancy(q) })).filter((q) => q.wolnych >= 1).sort((a, b) => b.wolnych - a.wolnych || a.q.id - b.q.id)[0];
        if (cel) { cel.q.ludzie++; g.zywnosc -= BROWAR.zywnosc; z.browar = BROWAR.co; }
      }
    } else if (o.kierunek === 'rzemioslo') {
      if ((z.zbroje = Math.max(0, z.zbroje - TIK)) > 0 || !this.dziala(o, 'platnerz') || g.material < PLATNERZ.koszt || s.wojna.bitwa(o.id)) return;
      const u = s.wojna.wOsadzie(o).filter((q) => q.faza === 'stoi' && LUDZIE.includes(q.kto)).sort((a, b) => a.id - b.id).flatMap((q) => q.ludzie).find((q) => !q.zbroja);
      if (u) { u.zbroja = true; g.material -= PLATNERZ.koszt; z.zbroje = PLATNERZ.co; }
    } else if (o.kierunek === 'wojna') {
      if (!o.trofea.czyn || s.wojna.pole.roty.some((q) => q.proporzec === o.id && q.gracz === o.gracz)) { if (o.trofea.czyn) z.proporzec = PROPORZEC.nowy; return; }
      if ((z.proporzec = Math.max(0, z.proporzec - TIK)) > 0) return;
      const q = s.wojna.wOsadzie(o).filter((r) => r.faza === 'stoi' && !r.proporzec && LUDZIE.includes(r.kto) && !strzelec(r.kto) && r.ludzie.filter((u) => u.dom === o.id).length * 2 > r.ludzie.length).sort((a, b) => b.ludzie.length - a.ludzie.length || a.id - b.id)[0];
      if (q) q.proporzec = o.id;
    } else if (this.dziala(o, 'jarmark')) {
      if ((z.jarmark -= TIK) <= 0) { z.jarmark = JARMARK.co; o.jarmark = { nr: o.jarmark.nr + 1, wzieta: false }; }
    }
  }
  /** Psy mieszkają w psiarni: gdy jej nie ma albo nikt ich nie karmi, rozbiegają się. */
  private psy(): void {
    const { s } = this, { pole } = s.wojna;
    for (const q of pole.roty.filter((r) => r.kto === 'pies')) { const b = s.budynek(q.straz); if (!b || b.budowa || b.ogien || !b.pracuje) pole.usun(q); }
    for (const b of s.budynki) {
      if (b.rodzaj !== 'psiarnia' || b.budowa || b.ogien || !b.pracuje) continue;
      const o = s.osada(b.osada), sfora = pole.roty.filter((q) => q.straz === b.id), n = sfora.reduce((k, q) => k + q.ludzie.length, 0);
      if (n >= PSIARNIA.psow) { o.zegar.psy = PSIARNIA.co; continue; }
      if ((o.zegar.psy = Math.max(0, o.zegar.psy - TIK)) > 0 || sfora.some((q) => q.faza === 'walczy')) continue;
      o.zegar.psy = PSIARNIA.co;
      const q = sfora.find((r) => r.ludzie.length < W_ROCIE);
      if (q) pole.dolacz(q, b.id, q); else pole.postaw(o.gracz, 'pies', 1, b.id, s.wojna.posterunek(b, BUDYNKI.psiarnia.r - 0.4, 0), b.id);
    }
  }
  private czyny(): void {
    for (const o of this.s.osady) {
      if (!this.wolne(o, 'czyn') || !o.poziom || o.kierunek === 'wojna') continue;
      const { ma, trzeba } = this.postep(o);
      if (ma >= trzeba) this.czyn(o);
    }
  }
  /** Bruk kładzie się na szlakach z osad, w których działa gościniec, i znika razem z nimi. */
  private brukuj(): void {
    const { s } = this;
    for (const { id: g } of s.gracze) {
      const zrodla = s.osadyGracza(g).filter((o) => this.dziala(o, 'gosciniec')).map((o) => o.id), drogi = s.szlaki.filter((z) => zrodla.includes(z.z)), klucz = drogi.map((z) => `${z.z}-${z.do}-${Math.round(z.dlugosc)}`).join();
      if (klucz === this.brukKlucz[g]) continue;
      this.brukKlucz[g] = klucz; s.wersja++;
      if (!drogi.length) { s.teren.wybrukuj(g, null); continue; }
      const m = new Uint8Array(N * N), k = GOSCINIEC.bok, K = Math.ceil(k);
      for (const { droga } of drogi) for (const p of droga) for (let b = -K; b <= K; b++) for (let a = -K; a <= K; a++) { const x = (p.x + a) | 0, z = (p.z + b) | 0; if (a * a + b * b <= k * k && x >= 0 && z >= 0 && x < N && z < N) m[z * N + x] = 1; }
      s.teren.wybrukuj(g, m);
    }
  }
  /** Szlaki, które są teraz wybrukowane, do pokazania na mapie. */
  brukowane(g: number): Punkt[][] { const z = this.s.osadyGracza(g).filter((o) => this.dziala(o, 'gosciniec')).map((o) => o.id); return this.s.szlaki.filter((q) => z.includes(q.z)).map((q) => q.droga); }
}
/** Nagroda za to miejsce w tej osadzie; null, gdy osada nie ma jeszcze kierunku. */
export const nagroda = (o: Osada, co: Gablota) => (o.kierunek ? NAGRODY[o.kierunek][co] : null);
