// Wojenna połowa bota: kogo szkolić, kiedy stawiać mur, dokąd posłać oddziały i kiedy się wycofać.
// Widzi tylko to, co odsłoniły jego osady i oddziały, a rozkazy wydaje te same, które człowiek wydaje myszą.
import { atan2, cos, hypot, sin } from '../mapa/liczby';
import { N, type Punkt } from '../mapa/swiat';
import { MGLA, opis, type Lokacja } from './lokacje';
import { LUD, opisLudu, type Lud } from './ludy';
import { W_MURZE, poMurze, przed, srodekOdcinka, wSrodku, wzdluz } from './palisada';
import { srodek, umiePalic, type Rota } from './pole';
import { granica, type Budynek, type Osada, type Stan } from './stan';
import { konnica, strzelec } from './szyk';
import { dodaj, ile, przewidz, type Prognoza, type Wojsko } from './walka';
import { BITWA, BUDYNKI, JEDNOSTKI, MACHINY, MURY, NAGRODY, OGIEN, POLE, SOJUSZ_DO, SZKOLENIE, UMOWA, ZAPAS_NA_ZIME, type Jednostka, type Pora } from './zasady';

/** Ile jest warte spalone pole: najwięcej w żniwa, a zimą prawie nic. */
const POLE_WARTE: Record<Pora, number> = { wiosna: 30, lato: 30, jesien: 45, zima: 12 };
/** Od tylu materiałów bot nie liczy się już z kosztem nowych żołnierzy. */
const BOGATY = 1200;
/** Co ile metrów bot sprawdza, czy ma już dość dobry obraz mapy. */
const OCZKO = 18;
/** Tyle sekund po nieudanej albo udanej zasadzce rywal nie urządza następnej. */
const ZASADZKA_CO = 600;
/** Tyle metrów przed granicą, na której osada bije na alarm, wojsko czeka na maruderów. */
const PRZED_ALARMEM = 18;
/** Z takiej odległości odsiecz zdąży przed upadkiem muru. */
const ODSIECZ = 190;
/** Od tylu żołnierzy uderza na dwie osady naraz: odsiecz nie zdąży do obu. */
const DWA_FRONTY = 60;
const odl = (a: Punkt, b: Punkt) => hypot(a.x - b.x, a.z - b.z);
/** Wspólna wyprawa: najpierw zbiórka, przed osadą rywala jeszcze podejście i obóz pod murem, a na końcu szturm. */
interface Misja { co: 'osada' | 'jama' | 'lud' | 'miejsce' | 'najazd'; id: number; roty: number[]; faza: 'zbiorka' | 'podejscie' | 'marsz'; od: number; gdzie: Punkt; /** Gdzie w murze ma powstać wyłom. */ wylom?: Punkt; /** Gdzie stoi budynek do podpalenia. */ cel?: Punkt; /** Ilu wyruszyło na najazd. */ ilu?: number }

/**
 * Gdzie uderzyć w mur: liczy się, jak szybko odcinek padnie, ile wież tam dosięga i ile trzeba obejść, żeby pod nim stanąć.
 * Bez muru wskazuje po prostu osadę.
 */
export function wylomDla(s: Stan, cel: Osada, roty: Rota[]): Punkt {
  const w = s.murOsady(cel), c = srodek(roty[0]);
  if (!w || wSrodku(w, c.x, c.z)) return { x: cel.x, z: cel.z };
  const burzy = Math.max(1, roty.reduce((n, q) => n + q.ludzie.length * JEDNOSTKI[q.kto].burzy, 0)), skad = wzdluz(w, c.x, c.z);
  let best: Punkt = cel, naj = Infinity;
  for (const q of w.odcinki) {
    if (!q.dostep) continue;
    const { sila } = s.wojna.ogien(cel, przed(q, 2)), czas = Math.max(0, q.zycie) / burzy + poMurze(w, skad, srodekOdcinka(q)) / 2.5, koszt = czas * (10 + sila) + sila * 15;
    if (koszt < naj) { naj = koszt; best = q; }
  }
  return { x: best.x, z: best.z };
}

export class Dowodca {
  private misje: Misja[] = [];
  /** Oddział, który odkrywa mapę, i dokąd teraz idzie. */
  private zwiad: { rota: number; cel: Punkt; od: number } | null = null;
  private zwiadOd = 0;
  /** Miejsca, w których zwiad trafił na silniejszego albo do których nie doszedł, i do kiedy ich unika. */
  private zle: (Punkt & { do: number })[] = [];
  /** Kiedy ostatnio widział każde pole rzadkiej siatki. */
  private readonly widzial = new Array<number>(Math.ceil((N - 14) / OCZKO) ** 2).fill(-999);
  /** Co widział w osadach rywala i kiedy. */
  private readonly pamiec = new Map<number, { wojsko: Wojsko; czas: number }>();
  /** Oddziały rywala, które widział w polu i w osadach: gdzie i kiedy ostatnio. */
  private readonly widziane = new Map<number, Punkt & { gracz: number; kto: Rota['kto']; ilu: number; czas: number }>();
  /** Od kiedy ma pełne koszary i materiały, których nie ma na co wydać. */
  private syty: number | null = null;
  /** Konnica, która obchodzi wroga: dokąd najpierw i kogo potem uderzy. */
  private readonly skrzydlo = new Map<number, { p: Punkt; kogo: number }>();
  /** Najwcześniejsza pora następnego wypadu na lokację rywala. */
  private wypad = 0;
  /** Najwcześniejsza pora następnego najazdu na pola. */
  private najazdOd = 0;
  /** Kto goni rywala z trofeum i które to trofeum. */
  private readonly poscig = new Map<number, number>();
  /** Kto z załogi wybiegł na podpalaczy i której osady broni. */
  private readonly pogon = new Map<number, number>();
  /** O ile silniejszego rywala się spodziewa, niż widać. Uczy się tego z odpartych szturmów. */
  private zapas = 0.25;
  /** Kiedy znów rozejrzy się za celem. Boty patrzą na zmianę, żeby żaden nie był zawsze pierwszy. */
  private szukaOd: number;
  constructor(private readonly gracz: number, private readonly atakOd: number, private readonly ludy = true) { this.szukaOd = gracz; }

  /** Jeden namysł. Zwraca materiały, które trzeba odłożyć na wojsko i mury. */
  krok(s: Stan, osady: Osada[], wolno: number): number {
    for (const o of s.osady) if (o.gracz !== this.gracz && s.mgla.widzi(this.gracz, o)) this.pamiec.set(o.id, { wojsko: s.wojna.wojsko(o, this.gracz), czas: s.czas });
    this.zapamietaj(s, osady);
    this.porzadki(s);
    this.bron(s, osady);
    this.odpedz(s, osady);
    this.trofea(s, osady);
    this.wLesie(s, osady);
    this.wBitwie(s);
    for (const m of [...this.misje]) this.prowadz(s, m);
    // Duże wojsko prowadzi kilka wypraw naraz
    if (s.czas >= this.szukaOd && this.misje.length < 1 + Math.floor(this.zolnierzy(s) / 70)) { this.szukaOd = s.czas + 4; this.szukajCelu(s, osady); }
    if (s.czas >= this.najazdOd && !this.misje.some((m) => m.co === 'najazd')) { this.najazdOd = s.czas + 15; this.najedz(s, osady); }
    this.zwiaduj(s);
    let odloz = this.umacniaj(s, osady, wolno);
    odloz += this.szkol(s, osady, wolno - odloz);
    return odloz;
  }

  /** Pamięta, gdzie rywal ma wojsko, i pilnuje, czy samemu nie stać go już na wojnę na wyniszczenie. */
  private zapamietaj(s: Stan, osady: Osada[]): void {
    const g = this.gracz, { material } = s.gracze[g];
    for (const [id, w] of this.widziane) if (s.czas - w.czas > 240 || s.mgla.widzi(g, w)) this.widziane.delete(id);
    for (const q of s.wojna.pole.roty) if (q.gracz >= 0 && q.gracz !== g) { const c = srodek(q); if (s.mgla.widziRote(g, q)) this.widziane.set(q.id, { x: c.x, z: c.z, gracz: q.gracz, kto: q.kto, ilu: q.ludzie.length, czas: s.czas }); }
    if (material < BOGATY / 2) this.syty = null;
    else if (material > BOGATY && this.zolnierzy(s) > osady.reduce((n, o) => n + s.miejscWojownikow(o), 0) * (material > BOGATY * 3 ? 0.6 : 0.85)) this.syty ??= s.czas;
  }
  /** Kogo stać na nowych żołnierzy szybciej, niż giną starzy, ten nie czeka na pewne zwycięstwo. */
  private naWyniszczenie(s: Stan): boolean { return this.syty !== null && s.czas - this.syty > 60; }
  /** Jaka część załogi może przeżyć szturm, żeby był wart zachodu: im więcej zapasów, tym łatwiej odtworzyć straty. */
  private ileZostawi(s: Stan): number { return this.naWyniszczenie(s) ? Math.min(0.85, 0.45 + s.gracze[this.gracz].material / 10000) : 0; }

  // ───────── Oddziały ─────────
  private roty(s: Stan): Rota[] { return s.wojna.rotyGracza(this.gracz); }
  private zolnierzy(s: Stan): number { return this.roty(s).reduce((n, q) => n + q.ludzie.length, 0); }
  private misjaRoty(q: Rota): Misja | undefined { return this.misje.find((m) => m.roty.includes(q.id)); }
  private koniecMisji(m: Misja): void { const i = this.misje.indexOf(m); if (i >= 0) this.misje.splice(i, 1); }
  /** Oddziały, którymi można rozporządzać: nie pilnują lokacji, nie są na zwiadach ani na wyprawie. */
  private wolne(s: Stan): Rota[] { return this.roty(s).filter((q) => !q.straz && q.id !== this.zwiad?.rota && q.id !== this.zasadzka?.rota && !this.misjaRoty(q) && !this.poscig.has(q.id) && !s.trofea.lista.some((t) => (t.rota === q.id && t.osada) || t.idzie === q.id)); }
  /** Czy osada nie poradzi sobie sama z tym, co pod nią stoi. Samotny zwiadowca to jeszcze nie szturm. */
  private wOpalach(s: Stan, o: Osada): boolean {
    const wrogowie = s.wojna.wrogowie(o.id).filter((q) => q.gracz === MGLA || s.mgla.widziRote(this.gracz, q));
    if (!wrogowie.length) return false;
    const p = przewidz(s.wojna.starcie(o.id, { gracz: wrogowie[0].gracz, wojsko: s.wojna.sklad(wrogowie), moc: wrogowie[0].moc }, o.gracz)!);
    return p.wygrana || p.straty[1] >= 3;
  }
  private marsz(s: Stan, roty: Rota[], p: Punkt, kat = 0): boolean { return roty.length > 0 && !s.rozkaz(this.gracz, { typ: 'marsz', roty: roty.map((q) => q.id), x: p.x, z: p.z, kat, szer: 0 }); }
  /** Łączy resztki oddziałów, które stoją w osadach obok siebie. */
  private porzadki(s: Stan): void {
    if (Math.floor(s.czas) % 10) return;
    const male = this.wolne(s).filter((q) => q.faza === 'stoi' && !q.do && q.ludzie.length < 5);
    for (const q of male) { const para = male.filter((r) => r.kto === q.kto && odl(srodek(r), srodek(q)) < 24); if (para.length > 1) { s.rozkaz(this.gracz, { typ: 'polacz', roty: para.map((r) => r.id) }); return; } }
    // Straż bez miejsca, którego miałaby pilnować, i nadmiar straży wracają do domu
    for (const l of s.kraina.lokacje) {
      const straz = this.roty(s).filter((q) => q.straz === l.id && q.faza === 'stoi');
      if (!straz.length) continue;
      const moje = l.zaloga?.gracz === this.gracz, potrzeba = moje ? Math.max(opis(l).wojownicy ?? 0, 1) + 6 : l.oplacil === this.gracz || s.kraina.idzie(this.gracz, l.id) ? 99 : 0;
      let n = 0;
      const zbedne = straz.sort((a, b) => b.ludzie.length - a.ludzie.length || a.id - b.id).filter((q) => { if (n >= potrzeba) return true; n += q.ludzie.length; return false; });
      if (zbedne.length) { s.rozkaz(this.gracz, { typ: 'dodomu', roty: zbedne.map((q) => q.id) }); return; }
    }
    // Kto został w polu bez zadania, ten wraca
    const bezdomni = this.wolne(s).filter((q) => q.faza === 'stoi' && !s.osadyGracza(this.gracz).some((o) => odl(q, o) < granica(o.poziom) + 7));
    if (bezdomni.length) s.rozkaz(this.gracz, { typ: 'dodomu', roty: bezdomni.map((q) => q.id) });
  }

  // ───────── Zwiad ─────────
  /** Zapamiętuje, co i kiedy ostatnio widział: osada rywala mogła wyrosnąć tam, gdzie dawno nikt nie zaglądał. */
  private rozejrzyj(s: Stan): void {
    const g = this.gracz;
    for (let i = 0, b = 14; b < N; b += OCZKO) for (let a = 14; a < N; a += OCZKO, i++) if (s.mgla.widzi(g, { x: a, z: b })) this.widzial[i] = s.czas;
  }
  /** Zwykły gracz od początku chodzi po mapie; bot robi to samo jednym oddziałem, dopóki nie wie, gdzie jest rywal. */
  private zwiaduj(s: Stan): void {
    this.rozejrzyj(s);
    const g = this.gracz, zna = s.osady.some((o) => o.gracz !== g && s.mgla.zna(g, o)), dosyc = zna && s.mgla.czesc(g) > 0.62;
    let q = this.zwiad && s.wojna.pole.rota(this.zwiad.rota);
    if (this.zwiad && !q) { this.unikaj(s, this.zwiad.cel); this.zwiad = null; }
    if (!q) {
      if (dosyc || s.czas < this.zwiadOd) return;
      const kto = this.wolne(s).filter((r) => r.faza === 'stoi' && !MACHINY.includes(r.kto as Jednostka) && !r.do).sort((a, b) => Number(konnica(b.kto)) - Number(konnica(a.kto)) || a.ludzie.length - b.ludzie.length || a.id - b.id)[0];
      if (!kto || s.osadyGracza(g).some((o) => this.wOpalach(s, o))) return;
      q = kto; this.zwiad = { rota: kto.id, cel: srodek(kto), od: s.czas - 999 };
    }
    const z = this.zwiad!, c = srodek(q), dom = s.osadyGracza(g)[0], wrog = this.obok(s, c, 22), wraca = () => { s.rozkaz(g, { typ: 'dodomu', roty: [q!.id] }); this.zwiad = null; };
    if (q.odwrot) return;
    if (wrog.length && !this.wygra(s, [q], wrog)) {
      // Silniejszego omija: zapamiętuje miejsce i odchodzi w stronę domu, a potem szuka dalej gdzie indziej
      this.unikaj(s, srodek(wrog[0])); this.unikaj(s, z.cel); this.zwiadOd = s.czas + 12; wraca();
      return;
    }
    if (q.faza === 'walczy') return;
    const dawno = s.czas - z.od;
    if (q.faza === 'idzie' && dawno < 100 && !s.mgla.widzi(g, z.cel)) return;
    if (dosyc) { wraca(); return; }
    if (dawno >= 100 && dawno < 900) this.unikaj(s, z.cel);
    let best: Punkt | null = null, naj = Infinity;
    const jamy = s.kraina.lokacje.filter((l) => !l.pusta && opis(l).rodzaj === 'legowisko' && s.mgla.odkryl(g, l));
    for (let i = 0, b = 14; b < N; b += OCZKO) for (let a = 14; a < N; a += OCZKO, i++) {
      // Nowe miejsca są najciekawsze; dawno niewidziane dopiero wtedy, gdy nie wie, gdzie szukać rywala
      const p = { x: a, z: b }, nowe = !s.mgla.odkryl(g, p);
      if (!nowe && (zna || s.czas - this.widzial[i] < 240)) continue;
      if (s.teren.najblizsze(a, b, 5) < 0 || this.zle.some((r) => r.do > s.czas && odl(r, p) < 16) || jamy.some((l) => odl(l, p) < 22)) continue;
      const w = odl(c, p) + (dom ? odl(dom, p) * (zna ? 0.45 : 0.1) : 0) + (nowe ? 0 : 70);
      if (w < naj) { naj = w; best = p; }
    }
    if (!best) { this.zwiadOd = s.czas + 60; wraca(); return; }
    if (this.marsz(s, [q], best)) this.zwiad = { rota: q.id, cel: best, od: s.czas }; else this.unikaj(s, best, 9999);
  }
  private unikaj(s: Stan, p: Punkt, ile = 200): void { this.zle = [...this.zle.filter((r) => r.do > s.czas), { x: p.x, z: p.z, do: s.czas + ile }]; }
  /** Wrogie oddziały, które widać w tej okolicy. */
  private obok(s: Stan, p: Punkt, r: number): Rota[] { return s.wojna.pole.roty.filter((q) => q.gracz !== this.gracz && q.gracz !== LUD && odl(srodek(q), p) < r && s.mgla.widziRote(this.gracz, q)); }
  private wygra(s: Stan, moi: Rota[], ich: Rota[], strata = 0.7): boolean {
    if (!ich.length) return true;
    const n = moi.reduce((m, q) => m + q.ludzie.length, 0), p = s.wojna.wPolu(moi, ich);
    return p.wygrana && p.straty[0] <= n * strata;
  }

  // ───────── Szkolenie i mury ─────────
  private szkol(s: Stan, osady: Osada[], wolno: number): number {
    const g = s.gracze[this.gracz], armia = s.wojna.sklad(this.roty(s));
    let odloz = 0;
    for (const o of [...osady].sort((a, b) => Number(s.wojna.zagrozona(b.id)) - Number(s.wojna.zagrozona(a.id)))) {
      const pilne = s.wojna.zagrozona(o.id), wolnych = s.miejscWojownikow(o) - s.wojskaOsady(o) - o.szkoli.kolejka.length;
      if (wolnych <= 0 || o.szkoli.kolejka.length > 1) continue;
      if (!pilne && s.pory.naRok(this.gracz) < 2 && g.zywnosc < 120) continue;
      const kto = this.kogo(s, o, armia), k = s.kosztJednostki(o, kto);
      // Pół załogi musi być zawsze, choćby od pracy; Wojna żyje z wojska, więc zapełnia koszary przed wszystkim innym
      const wojna = o.kierunek === 'wojna', malo = s.czas > 480 && o.ludzie >= 20 && s.wojskaOsady(o) + o.szkoli.kolejka.length < s.miejscWojownikow(o) * (wojna ? 1 : 0.5);
      if (o.wolni - s.wrocaNaPola(o) < 2 && o.kierunek !== 'szlaki' && !SZKOLENIE[kto].bezLudzi && !pilne && !malo) continue;
      if (!pilne && k.material && (malo && wojna ? g.material : wolno - odloz) < k.material + (o.poziom < 2 && s.czas < 600 ? 40 : 0)) continue;
      if (!s.rozkaz(this.gracz, { typ: 'szkol', osada: o.id, jednostka: kto })) { odloz += k.material; dodaj(armia, { [kto]: 1 }); }
    }
    return odloz;
  }
  /** Tarcze z przodu, strzelcy za nimi, konni na skrzydła, kilku łowców na bestie i kilka machin na mury. */
  private kogo(s: Stan, o: Osada, armia: Wojsko): Jednostka {
    const umie = (j: Jednostka) => s.umie(o, j), n = (j: Jednostka) => armia[j] ?? 0, razem = ile(armia), zywnosc = s.gracze[this.gracz].zywnosc - s.pory.naZime(this.gracz) * ZAPAS_NA_ZIME;
    // Zwierzęta i bestie kosztują tylko żywność, więc bierze je, gdy ma jej zapas
    const zwierz = (['turBojowy', 'wilkOswojony', 'utopiecOswojony', 'ghulOswojony'] as const).filter(umie).sort((a, b) => n(a) - n(b))[0];
    if (zwierz && zywnosc > s.kosztJednostki(o, zwierz).zywnosc + 70 && n(zwierz) < Math.max(6, razem * 0.6)) return zwierz;
    if (umie('katapulta') && razem >= 8 && n('katapulta') < Math.min(4, razem / 8) && s.czas > this.atakOd - 120) return 'katapulta';
    if (umie('taran') && razem >= 8 && n('taran') < Math.min(3, razem / 9) && s.czas > this.atakOd - 120) return 'taran';
    if (umie('lowca') && n('lowca') < 4 && s.kraina.lokacje.some((l) => (l.typ === 'leszy' || l.typ === 'gryf' || l.budzi) && !l.pusta)) return 'lowca';
    const przod = n('wojownik') + n('zbrojny') + n('lowca') + n('mlotnik') + n('turBojowy') + n('utopiecOswojony'), tyl = n('lucznik') + n('mglarz');
    if (umie('mglarz') && n('mglarz') < Math.min(8, razem * 0.2)) return 'mglarz';
    if (umie('mlotnik') && n('mlotnik') < razem * 0.35) return 'mlotnik';
    if (umie('lucznik') && tyl < przod * 0.7) return 'lucznik';
    if (umie('konny') && n('konny') < razem * 0.25) return 'konny';
    return umie('zbrojny') && n('zbrojny') < razem * 0.5 ? 'zbrojny' : 'wojownik';
  }
  private umacniaj(s: Stan, osady: Osada[], wolno: number): number {
    if (s.czas < 420 || osady.some((o) => o.umacnia)) return 0;
    // Najpierw mocny mur w osadzie rzemieślników, potem osada najbliżej rywala
    const wrogie = s.osady.filter((o) => o.gracz !== this.gracz && s.mgla.zna(this.gracz, o)), dal = (o: Osada) => Math.min(999, ...wrogie.map((q) => odl(q, o)));
    const o = osady.filter((q) => MURY[q.mur + 1] && q.poziom >= MURY[q.mur + 1].poziom).sort((a, b) => a.mur - b.mur || Number(b.kierunek === 'rzemioslo') - Number(a.kierunek === 'rzemioslo') || dal(a) - dal(b) || a.id - b.id)[0];
    if (!o) return 0;
    // Pierwsza palisada nie czeka na nadmiar: kto jej nie ma, traci osadę w pierwszym szturmie. Następne stają co kilka minut
    const k = s.kosztMuru(o), pilna = !o.mur && s.czas > 540 + 210 * osady.filter((q) => q.mur).length;
    if (wolno < k + (pilna ? 0 : 60)) return pilna ? k : 0;
    return s.rozkaz(this.gracz, { typ: 'umocnij', osada: o.id }) ? 0 : k;
  }

  // ───────── Obrona ─────────
  /** Oddziały w osadzie bronią jej same. Gdy to za mało, przychodzą te z innych osad i sojusznicy. */
  private bron(s: Stan, osady: Osada[]): void {
    const zle = osady.filter((o) => this.wOpalach(s, o));
    for (const o of zle) {
      for (const l of this.sojusznicy(s)) s.rozkaz(this.gracz, { typ: 'popros', lokacja: l.miejsce.id, co: 'obrona', cel: o.id });
      // Z wyprawy zawracają tylko ci, którzy się jeszcze zbierają, a z marszu, gdy to jedyna osada
      const pod = (q: Rota) => { const m = this.misjaRoty(q); return !m || m.faza === 'zbiorka' || osady.length === 1; };
      const pomoc = this.roty(s).filter((q) => !q.straz && pod(q) && q.faza !== 'walczy' && !MACHINY.includes(q.kto as Jednostka) && odl(q, o) > granica(o.poziom) + 6 && odl(q.post, o) > granica(o.poziom) && odl(q, o) < 190 && !zle.some((r) => r !== o && odl(q, r) < granica(r.poziom) + 6));
      // Idą najbliżsi i tylko tylu, ilu trzeba
      const wrogowie = s.wojna.wrogowie(o.id), st = s.wojna.starcie(o.id, { gracz: wrogowie[0].gracz, wojsko: s.wojna.sklad(wrogowie), moc: wrogowie[0].moc }, o.gracz)!, garnizon = st.obrona.grupy[0];
      const ida = this.dosc(s, pomoc, o, (w) => { const razem = { ...garnizon }; dodaj(razem, w); st.obrona.grupy = [razem]; const p = przewidz(st); return !p.wygrana && p.straty[1] < 3; });
      if (!ida.length || !this.marsz(s, ida, { x: o.x + (srodek(ida[0]).x - o.x) * 0.1, z: o.z + 9 })) continue;
      for (const q of ida) { const m = this.misjaRoty(q); if (m) this.koniecMisji(m); if (q.id === this.zwiad?.rota) this.zwiad = null; }
    }
  }
  /** Podpalacze przy budynku poza murem: gdy załoga da im radę, wybiega za bramę, a gdy uciekną za daleko, wraca. */
  private odpedz(s: Stan, osady: Osada[]): void {
    const g = this.gracz;
    for (const [id, dom] of this.pogon) {
      const q = s.wojna.pole.rota(id), o = osady.find((r) => r.id === dom);
      if (q && o && q.cel?.co === 'rota' && odl(srodek(q), o) < granica(o.poziom) + 16) continue;
      this.pogon.delete(id);
      if (q && !this.misjaRoty(q) && !q.straz) s.rozkaz(g, { typ: 'dodomu', roty: [id] });
    }
    for (const o of osady) {
      const w = s.murOsady(o), ich = this.obok(s, o, granica(o.poziom) + 14).filter((q) => q.gracz >= 0 && !(w && wSrodku(w, srodek(q).x, srodek(q).z)));
      if (!ich.length || !w || !ich.some((q) => { const c = srodek(q); return s.budynkiOsady(o.id).some((b) => odl(b, c) < BUDYNKI[b.rodzaj].r + 5 && !wSrodku(w, b.x, b.z)); })) continue;
      const moi = s.wojna.wOsadzie(o).filter((q) => q.faza !== 'walczy' && !this.misjaRoty(q) && !this.pogon.has(q.id) && !MACHINY.includes(q.kto as Jednostka) && !strzelec(q.kto));
      if (!moi.length || !this.wygra(s, moi, ich, 0.45)) continue;
      const cel = ich.sort((a, b) => odl(srodek(a), o) - odl(srodek(b), o) || a.id - b.id)[0], c = srodek(cel);
      if (!s.rozkaz(g, { typ: 'marsz', roty: moi.map((q) => q.id), x: c.x, z: c.z, kat: 0, szer: 0, naRote: cel.id })) for (const q of moi) this.pogon.set(q.id, o.id);
    }
  }
  /** Po trofea chodzi najbliższy wolny oddział, a temu, kto niesie je do rywala, ktoś zachodzi drogę. */
  private trofea(s: Stan, osady: Osada[]): void {
    const g = this.gracz, { lista } = s.trofea;
    for (const [id, nr] of this.poscig) {
      const q = s.wojna.pole.rota(id), t = lista.find((r) => r.id === nr), niesie = t && s.wojna.pole.rota(t.rota);
      if (q && niesie && niesie.gracz !== g && s.trofea.zna(g, t) && (q.faza === 'walczy' || osady.some((o) => odl(o, srodek(q)) < 190))) continue;
      this.poscig.delete(id);
      if (q && !q.straz && !(t && !t.rota && odl(t, srodek(q)) < 20)) s.rozkaz(g, { typ: 'dodomu', roty: [id] });
    }
    if (osady.some((o) => this.wOpalach(s, o))) return;
    for (const t of lista) {
      if (!s.trofea.zna(g, t) || (t.osada && t.gracz === g)) continue;
      const q = t.rota ? s.wojna.pole.rota(t.rota) : undefined;
      if (q && q.gracz !== g) {
        if ([...this.poscig.values()].includes(t.id)) continue;
        const c = srodek(q), ich = this.obok(s, c, 16), kto = this.wolne(s).filter((r) => r.faza !== 'walczy' && !r.do && !MACHINY.includes(r.kto as Jednostka) && odl(srodek(r), c) < 120).sort((a, b) => odl(srodek(a), c) - odl(srodek(b), c) || a.id - b.id), ida: Rota[] = [];
        // Idą tylko ci, którzy razem na pewno wygrają: trofeum nie jest warte całego oddziału
        for (const r of kto) { ida.push(r); if (this.wygra(s, ida, ich, 0.4)) break; }
        if (!ida.length || !this.wygra(s, ida, ich, 0.4)) continue;
        if (!s.rozkaz(g, { typ: 'marsz', roty: ida.map((r) => r.id), x: c.x, z: c.z, kat: 0, szer: 0, naRote: q.id })) for (const r of ida) this.poscig.set(r.id, t.id);
        continue;
      }
      if (q?.faza === 'walczy' || t.idzie) continue;
      // Druga kuchnia niczego nie doda, więc skarb idzie najpierw tam, gdzie da coś nowego
      const zbedne = (o: Osada): number => Number(!!s.trofea.juzJest(o, NAGRODY[o.kierunek!][t.co].budynek));
      const cel = osady.filter((o) => s.trofea.wolne(o, t.co) && !s.trofea.wDrodze(o, t.co)).sort((a, b) => zbedne(a) - zbedne(b) || odl(a, t) - odl(b, t) || a.id - b.id)[0];
      if (!cel || odl(cel, t) > 420) continue;
      if (q) { s.rozkaz(g, { typ: 'przynies', trofeum: t.id, osada: cel.id, roty: [] }); continue; }
      const kto = s.trofea.kto(g, t, this.wolne(s).filter((r) => r.faza === 'stoi' && !strzelec(r.kto)).map((r) => r.id));
      if (kto && this.wolne(s).includes(kto) && this.wygra(s, [kto], this.obok(s, t, 24), 0.4)) s.rozkaz(g, { typ: 'przynies', trofeum: t.id, osada: cel.id, roty: [kto.id] });
    }
  }
  /** Oddział w lesie leśniczówki: czeka tam, aż wróg zajmie się murem, i dopiero wtedy uderza od tyłu, najpierw na machiny i strzelców. */
  private zasadzka: { rota: number; osada: number; uderzyl?: boolean } | null = null;
  private zasadzkaOd = 0;
  private wLesie(s: Stan, osady: Osada[]): void {
    const g = this.gracz, z = this.zasadzka, q = z ? s.wojna.pole.rota(z.rota) : undefined, o = z ? osady.find((r) => r.id === z.osada) : undefined;
    if (z && (!q || !o || q.straz)) { this.zasadzka = null; this.zasadzkaOd = s.czas + ZASADZKA_CO; return; }
    if (q && o) {
      if (q.faza !== 'stoi') return;
      const ich = this.obok(s, srodek(q), 60).filter((r) => r.gracz >= 0), szturm = ich.filter((r) => r.cel?.co === 'forteca' && r.faza === 'walczy');
      if (szturm.length) {
        const c = srodek(q), warto = (r: Rota) => odl(srodek(r), c) - (MACHINY.includes(r.kto as Jednostka) ? 30 : strzelec(r.kto) ? 15 : 0), cel = szturm.sort((a, b) => warto(a) - warto(b) || a.id - b.id)[0], t = srodek(cel);
        if (!s.rozkaz(g, { typ: 'marsz', roty: [q.id], x: t.x, z: t.z, kat: 0, szer: 0, naRote: cel.id })) z!.uderzyl = true;
      } else if (!ich.length && (z!.uderzyl || (!q.ukryta && s.czas > this.zasadzkaOd))) {
        // Wróg już wie, gdzie stali, albo las zniknął: wracają do reszty wojska, a następna zasadzka musi poczekać
        this.zasadzka = null; this.zasadzkaOd = s.czas + ZASADZKA_CO; s.rozkaz(g, { typ: 'dodomu', roty: [q.id] });
      }
      return;
    }
    if (s.czas < this.zasadzkaOd) return;
    this.zasadzkaOd = s.czas + 30;
    // Tylko z większego wojska: ktoś musi zostać w osadzie i ktoś musi iść na wyprawy
    const wolne = this.wolne(s).filter((r) => r.faza === 'stoi' && !r.do && !MACHINY.includes(r.kto as Jednostka) && !strzelec(r.kto) && r.ludzie.length >= 4);
    if (this.zolnierzy(s) < 22 || wolne.length < 3) return;
    for (const dom of osady) {
      const p = !this.wOpalach(s, dom) && this.kryjowka(s, dom), r = p && wolne.filter((w) => odl(srodek(w), dom) < granica(dom.poziom) + 7).sort((a, b) => a.ludzie.length - b.ludzie.length || a.id - b.id)[0];
      if (p && r && this.marsz(s, [r], p, atan2(p.z - dom.z, p.x - dom.x))) { this.zasadzka = { rota: r.id, osada: dom.id }; return; }
    }
  }
  /** Miejsce w lesie leśniczówki, z którego widać osadę, ale nie stoi się pod samym murem. */
  private kryjowka(s: Stan, o: Osada): Punkt | null {
    const las = s.ulepszone(o, 'lesniczowka');
    if (!las.length) return null;
    return s.posadzone.filter((d) => las.some((b) => odl(b, d) < 12) && s.wLesie(this.gracz, d) && s.dojda(o, d.x, d.z)).map((d) => ({ d, w: s.drzew(d, 6) + odl(d, o) * 0.1 })).sort((a, b) => b.w - a.w || a.d.x - b.d.x)[0]?.d ?? null;
  }
  private sojusznicy(s: Stan): Lud[] { return this.ludy ? s.ludy.lista.filter((l) => l.sojusznik === this.gracz) : []; }

  // ───────── W bitwie ─────────
  /** Konnicę wysyła na łuczników z boku, a przegraną walkę w polu przerywa, zanim zginą wszyscy. */
  private wBitwie(s: Stan): void {
    const g = this.gracz;
    for (const b of s.wojna.bitwy) {
      if ((b.kto !== g && b.na !== g) || s.czas - b.od < 2) continue;
      // Podpalacze sami wiedzą, kiedy uciekać
      const moi = this.roty(s).filter((q) => odl(srodek(q), b) < 34 && !q.odwrot && this.misjaRoty(q)?.co !== 'najazd'), ich = this.obok(s, b, 34);
      if (!moi.length || !ich.length) continue;
      const osada = s.osady.find((o) => o.id === b.miejsce), swoja = osada?.gracz === g;
      if (!swoja && !moi.every((q) => q.straz)) {
        const mis = this.misje.find((m) => m.faza !== 'zbiorka' && moi.some((q) => m.roty.includes(q.id))), dojda = mis ? this.roty(s).filter((q) => mis.roty.includes(q.id) && !moi.includes(q) && odl(srodek(q), b) < 90) : [], razem = [...moi, ...dojda];
        // Pod murem liczy się cały garnizon i wieże, a dalej tylko ci, którzy wyszli w pole
        const szturm = osada && odl(b, osada) < granica(osada.poziom) + 9, p = szturm ? przewidz(s.wojna.starcie(osada.id, { gracz: g, wojsko: s.wojna.sklad(razem) })!) : s.wojna.wPolu(razem, ich);
        // Kogo stać na nowych żołnierzy, ten godzi się na wyrównaną bitwę; reszta oszczędza ludzi
        if (!p.wygrana && ile(p.zostanie[1]) > ile(szturm ? s.wojna.wojsko(osada, g) : s.wojna.sklad(ich)) * (this.naWyniszczenie(s) ? Math.max(0.75, this.ileZostawi(s) + 0.1) : 0.3)) {
          s.rozkaz(g, { typ: 'dodomu', roty: razem.filter((q) => !q.straz).map((q) => q.id) });
          // Drugi raz nie pójdzie tam z taką samą siłą i pamięta, na kogo trafił
          if (szturm) this.pamiec.set(osada.id, { wojsko: s.wojna.wojsko(osada, g), czas: s.czas });
          if (mis) { if (szturm) this.zapas = Math.min(1, this.zapas + 0.2); this.szukaOd = s.czas + 45; this.koniecMisji(mis); }
          continue;
        }
      }
      const strzelcy = ich.filter((q) => strzelec(q.kto) && q.kto !== 'mglarz');
      if (!strzelcy.length || (osada && !swoja && s.najslabszy(osada) > 0)) continue;
      for (const q of moi) if (konnica(q.kto) && !q.straz && q.cel?.co !== 'rota') {
        const c = srodek(q), cel = strzelcy.sort((x, y) => odl(srodek(x), c) - odl(srodek(y), c))[0], t = srodek(cel), kat = cel.kat + (((c.x - t.x) * -sin(cel.kat) + (c.z - t.z) * cos(cel.kat)) >= 0 ? 1.9 : -1.9);
        const bok = { x: t.x + cos(kat) * 15, z: t.z + sin(kat) * 15 };
        if (odl(c, t) > 12 && odl(c, bok) > 6 && s.teren.prosto(t.x, t.z, bok.x, bok.z) && !this.skrzydlo.has(q.id)) { this.skrzydlo.set(q.id, { p: bok, kogo: cel.id }); if (this.marsz(s, [q], bok)) continue; }
        s.rozkaz(g, { typ: 'marsz', roty: [q.id], x: t.x, z: t.z, kat: 0, szer: 0, naRote: cel.id });
      }
    }
    for (const [id, w] of this.skrzydlo) {
      const q = s.wojna.pole.rota(id);
      if (!q || (q.cel?.co !== 'rota' && !s.wojna.pole.rota(w.kogo))) { this.skrzydlo.delete(id); continue; }
      if ((q.faza !== 'stoi' && odl(srodek(q), w.p) > 5)) continue;
      if (s.wojna.pole.rota(w.kogo) && q.cel?.co !== 'rota') s.rozkaz(g, { typ: 'marsz', roty: [id], x: w.p.x, z: w.p.z, kat: 0, szer: 0, naRote: w.kogo });
    }
  }

  // ───────── Wyprawy zbrojne ─────────
  private miejsceMisji(s: Stan, m: Misja): Punkt | null {
    if (m.co === 'osada') return s.osady.find((o) => o.id === m.id && o.gracz !== this.gracz) ?? null;
    const l = s.kraina.lokacja(m.id);
    return !l || l.pusta || l.zaloga?.gracz === this.gracz ? null : l;
  }
  /** Zbiórka trwa, aż wszyscy dojdą; potem idą razem, a gdy cel padnie, wracają albo ruszają na następny. */
  private prowadz(s: Stan, m: Misja): void {
    if (m.co === 'najazd') { this.prowadzNajazd(s, m); return; }
    const g = this.gracz, cel = this.miejsceMisji(s, m), roty = m.roty.map((id) => s.wojna.pole.rota(id)).filter((q): q is Rota => !!q && q.gracz === g && !q.straz);
    if (!cel || !roty.length) { this.koniecMisji(m); if (m.co === 'osada' && roty.length && this.napadnij(s, roty)) return; if (roty.length) s.rozkaz(g, { typ: 'dodomu', roty: roty.filter((q) => q.faza !== 'walczy').map((q) => q.id) }); return; }
    if (m.faza === 'zbiorka') {
      if (roty.some((q) => q.faza !== 'stoi' || odl(srodek(q), m.gdzie) > 18 + roty.length) && s.czas - m.od < 80) return;
      const oboz = m.co === 'osada' ? this.obozPod(s, cel as Osada, m.gdzie) : null;
      m.od = s.czas;
      if (oboz && this.marsz(s, roty, oboz, atan2(cel.z - oboz.z, cel.x - oboz.x))) { m.faza = 'podejscie'; m.gdzie = oboz; return; }
      m.faza = 'marsz'; this.naCel(s, m, roty, cel);
      return;
    }
    if (m.faza === 'podejscie') {
      // Kolumna rozciąga się w marszu, więc przód czeka pod osadą na machiny i maruderów
      if (roty.some((q) => q.faza === 'idzie' && odl(srodek(q), m.gdzie) > 14 + roty.length) && s.czas - m.od < 200) return;
      if (roty.some((q) => q.faza === 'walczy')) return;
      m.faza = 'marsz'; m.od = s.czas; this.naCel(s, m, roty, cel);
      return;
    }
    // Kto stanął po drodze, ten dostaje rozkaz jeszcze raz
    const stoja = roty.filter((q) => q.faza === 'stoi' && !this.skrzydlo.has(q.id));
    if (stoja.length && Math.floor(s.czas) % 3 === 0) this.naCel(s, m, stoja, cel);
    if (s.czas - m.od > 300) { s.rozkaz(g, { typ: 'dodomu', roty: roty.map((q) => q.id) }); this.koniecMisji(m); }
  }
  /** Podpalacze sami przechodzą z pola na pole; wracają, gdy skończą, gdy trwa to za długo albo gdy ktoś silniejszy już po nich idzie. */
  private prowadzNajazd(s: Stan, m: Misja): void {
    const roty = m.roty.map((id) => s.wojna.pole.rota(id)).filter((q): q is Rota => !!q && !q.straz), minelo = s.czas - m.od;
    let b = s.budynek(m.id);
    if (!roty.length) { this.koniecMisji(m); this.najazdOd = s.czas + 150; return; }
    // Gospodarz rozebrał cel, zanim tam doszli: podpalą to, co stoi obok
    if (!b && m.cel) {
      const { cel } = m, c = srodek(roty[0]);
      b = s.budynki.filter((q) => s.osada(q.osada).gracz !== this.gracz && !W_MURZE.has(q.rodzaj) && s.ogien.palny(q) && odl(q, cel) < 26).sort((p, q) => odl(p, cel) - odl(q, cel) || p.id - q.id).slice(0, 3).find((q) => s.wojna.dojdzie(q, c, this.gracz));
      if (b && !s.rozkaz(this.gracz, { typ: 'marsz', roty: roty.map((q) => q.id), x: b.x, z: b.z, kat: 0, szer: 0, naBudynek: b.id })) m.id = b.id;
    }
    // Załoga zamknięta za murem im nie grozi; groźni są dopiero ci, którzy wyszli za bramę i są już blisko
    const o = b && s.osady.find((q) => q.id === b.osada), w = o && s.murOsady(o), wrog = this.obok(s, srodek(roty[0]), 13).filter((q) => { const c = srodek(q); return !w || !wSrodku(w, c.x, c.z); });
    const dosc = roty.every((q) => q.cel?.co !== 'budynek' && q.faza === 'stoi'), zle = (wrog.length > 0 && !this.wygra(s, roty, wrog, 0.5)) || roty.reduce((n, q) => n + q.ludzie.length, 0) <= (m.ilu ?? 0) * 0.5, mur = roty.every((q) => q.cel?.co === 'forteca');
    if (o && !dosc && !zle && !mur && minelo < 170) return;
    if (minelo < 3 && !zle) return;
    s.rozkaz(this.gracz, { typ: 'dodomu', roty: roty.map((q) => q.id) });
    this.koniecMisji(m); this.najazdOd = s.czas + (zle ? 120 : 75);
  }
  /**
   * Najazd: mały i szybki oddział podpala pola, drwali i przystanie za murem, zabiera, co się da, i ucieka. Liczy się, ile
   * celów jest obok siebie, jak mocno strzelają stamtąd wieże i czy nikt nie zdąży wyjść za bramę.
   */
  private najedz(s: Stan, osady: Osada[]): void {
    const g = this.gracz;
    if (s.czas < this.atakOd * 0.8 || this.zolnierzy(s) < 8 || osady.some((o) => this.wOpalach(s, o))) return;
    const wolne = this.wolne(s).filter((q) => !q.do && q.faza === 'stoi' && !this.pogon.has(q.id) && umiePalic(q.kto) && !strzelec(q.kto));
    const pola = s.budynki.filter((b) => !W_MURZE.has(b.rodzaj) && s.osada(b.osada).gracz !== g && s.mgla.zna(g, b) && s.ogien.palny(b));
    const pomysly: { b: Budynek; ida: Rota[]; warto: number }[] = [];
    for (const dom of pola.length ? osady : []) {
      // Z jednej osady wybiega kilka oddziałów, najpierw najszybsze, a ktoś zawsze zostaje na straży
      const ida: Rota[] = [];
      let n = 0;
      for (const q of wolne.filter((r) => odl(srodek(r), dom) < granica(dom.poziom) + 7).sort((x, y) => POLE[y.kto].predkosc - POLE[x.kto].predkosc || y.ludzie.length - x.ludzie.length || x.id - y.id)) { if (n >= 8 || ida.length >= 4) break; if (n >= 5 && POLE[q.kto].predkosc < POLE[ida[0].kto].predkosc * 0.85) break; ida.push(q); n += q.ludzie.length; }
      if (n < 4 || (osady.length > 1 && s.wojskaOsady(dom) - n < 1)) continue;
      const c = srodek(ida[0]), zycie = ida.reduce((k, q) => k + JEDNOSTKI[q.kto].zycie * q.ludzie.length, 0) / n, tempo = Math.min(...ida.map((q) => POLE[q.kto].predkosc));
      for (const b of pola) {
        const o = s.osada(b.osada), zaloga = this.pamiec.get(o.id);
        if (odl(b, c) > 330 || !s.ogien.dostepny(b, c)) continue;
        // Osady bez muru broni cała załoga, więc tam idzie się tylko wtedy, gdy prawie nikogo nie ma
        if (!o.mur && zaloga && ile(zaloga.wojsko) > n * 0.5) continue;
        if ([...this.widziane.values()].some((w) => w.gracz === o.gracz && odl(w, b) < 26 && !(o.obwod && wSrodku(o.obwod, w.x, w.z)))) continue;
        // Silna załoga wybiegnie za bramę, więc wtedy podpalają jeden, najwyżej dwa budynki i uciekają
        const razem = Math.min(zaloga && ile(zaloga.wojsko) > n ? 2 : 4, pola.filter((p) => p.osada === o.id && (p.rodzaj === 'pole') === (b.rodzaj === 'pole') && odl(p, b) < OGIEN.dalej).length), { sila } = s.wojna.ogien(o, b);
        // Im więcej podpali, tym dłużej stoi pod strzałami, więc czasem lepiej uciec po pierwszym polu
        for (let k = 1; k <= razem; k++) {
          const strata = (sila * (30 / tempo + k * (s.ogien.trzeba(b) / n + 2.5))) / zycie, warto = k * (b.rodzaj === 'pole' ? POLE_WARTE[s.pory.teraz] : b.rodzaj === 'wrota' ? 70 : 24) - strata * 13 - odl(b, c) * 0.05;
          if (strata <= n * 0.6 && warto > 0) pomysly.push({ b, ida, warto });
        }
      }
    }
    // Drogę sprawdza się tylko do kilku najlepszych celów: do pola na tarasie nieraz prowadzi tylko brama
    const best = pomysly.sort((p, q) => q.warto - p.warto || p.b.id - q.b.id).filter((p, i, l) => l.findIndex((q) => q.b === p.b && q.ida[0] === p.ida[0]) === i).slice(0, 4).find((p) => s.wojna.dojdzie(p.b, srodek(p.ida[0]), g));
    if (!best) return;
    const { b, ida } = best, roty = ida.map((q) => q.id);
    if (!s.rozkaz(g, { typ: 'marsz', roty, x: b.x, z: b.z, kat: 0, szer: 0, naBudynek: b.id })) this.misje.push({ co: 'najazd', id: b.id, roty, faza: 'marsz', od: s.czas, gdzie: srodek(ida[0]), cel: { x: b.x, z: b.z }, ilu: ida.reduce((n, q) => n + q.ludzie.length, 0) });
  }
  /** Miejsce na drodze do osady rywala, z którego jeszcze nikt nie bije na alarm: inaczej odsiecz przyszłaby przed szturmem. Brak, gdy wojsko stoi już bliżej. */
  private obozPod(s: Stan, cel: Osada, skad: Punkt): Punkt | null {
    const o = this.najblizsza(s, cel), daleko = granica(cel.poziom) + BITWA.alarm + PRZED_ALARMEM;
    if (!o || odl(skad, cel) < daleko + 25) return null;
    const droga = this.podejscie(s, o, cel);
    for (let i = droga.length - 1; i > 0; i--) if (odl(droga[i], cel) >= daleko) return { x: droga[i].x, z: droga[i].z };
    return null;
  }
  private naCel(s: Stan, m: Misja, roty: Rota[], cel: Punkt): void {
    if (m.co === 'osada') m.wylom ??= wylomDla(s, cel as Osada, roty);
    const g = this.gracz, ids = roty.map((q) => q.id);
    if (m.co === 'osada' || (m.co === 'lud' && s.ludy.wolny(s.ludy.lud(m.id)!))) { 
      const gdzie = m.wylom ?? cel;
      s.rozkaz(g, { typ: 'marsz', roty: ids, x: gdzie.x, z: gdzie.z, kat: 0, szer: 0, naOsade: m.id });
      return;
    }
    const l = s.kraina.lokacja(m.id)!, bestia = s.wojna.straz(l)[0];
    // Cudze miejsce przejmuje ten, kto przy nim stanie
    if (m.co === 'miejsce' && !bestia) { const o = this.najblizsza(s, l); if (o) s.rozkaz(g, { typ: 'zajmij', osada: o.id, lokacja: l.id, roty: [ids[0]] }); return; }
    s.rozkaz(g, { typ: 'marsz', roty: ids, x: cel.x, z: cel.z, kat: 0, szer: 0, naRote: bestia?.id });
  }
  private najblizsza(s: Stan, p: Punkt): Osada | undefined { return s.osadyGracza(this.gracz).sort((a, b) => odl(a, p) - odl(b, p))[0]; }
  private zacznij(s: Stan, co: Misja['co'], id: number, roty: Rota[], cel: Punkt, zPola = false): void {
    // Zbierają się przy tej osadzie, z której jest najbliżej do celu
    const o = this.najblizsza(s, cel), sr = o && s.wojna.plac(o), gdzie: Punkt = zPola || !sr ? srodek(roty[0]) : sr;
    this.misje.push({ co, id, roty: roty.map((q) => q.id), faza: 'zbiorka', od: s.czas, gdzie });
    const daleko = roty.filter((q) => odl(srodek(q), gdzie) > 20);
    if (daleko.length) this.marsz(s, daleko, gdzie);
  }

  private szukajCelu(s: Stan, osady: Osada[]): void {
    const g = this.gracz, { kraina, wojna } = s;
    if (osady.some((o) => this.wOpalach(s, o))) return;
    if (s.czas > this.atakOd && this.misje.filter((m) => m.co === 'osada').length < 1 + Math.floor(this.zolnierzy(s) / DWA_FRONTY) && this.napadnij(s)) return;
    if (wojna.pole.roty.some((q) => q.gracz === MGLA && !q.straz && s.osady.find((o) => o.id === q.cel?.id)?.gracz === g)) return;
    const wolne = this.wolne(s).filter((q) => !q.do && q.faza === 'stoi' && !MACHINY.includes(q.kto as Jednostka)), wojsko = wojna.sklad(wolne), n = ile(wojsko);
    if (n < 3) return;
    const c = srodek(wolne[0]), zna = (l: Lokacja) => s.mgla.odkryl(g, l), dal = (l: Punkt) => Math.min(...osady.map((o) => s.daleko(o, l.x, l.z)));
    const dobra = (p: Prognoza | null, strata: number) => !!p?.wygrana && p.straty[0] <= Math.max(1, n * strata);
    const zajete = new Set(this.misje.map((m) => m.id)), cele = kraina.lokacje.filter((l) => !l.pusta && zna(l) && !zajete.has(l.id) && !kraina.pilnowane(g, l)).map((l) => ({ l, k: dal(l) + odl(c, l) * 0.2 })).filter((q) => q.k < 480).sort((a, b) => a.k - b.k).map((q) => q.l);
    const jama = cele.find((l) => opis(l).rodzaj === 'legowisko' && (l.typ !== 'boss' || l.zbiera > 40) && dobra(wojna.prognoza(g, wojsko, l.id), 0.45));
    if (jama) { this.zacznij(s, 'jama', jama.id, this.dosc(s, wolne, jama, (w) => dobra(wojna.prognoza(g, w, jama.id), 0.3)), jama); return; }
    if (this.podboj(s, wolne, cele, (l, strata) => dobra(wojna.prognoza(g, wojsko, l.id), strata))) return;
    if (s.czas < this.atakOd * 0.7) return;
    const { material } = s.gracze[g], o = this.najblizsza(s, c)!;
    const wielkie = cele.find((l) => opis(l).moc && !l.zaloga && n >= 7 && material > 260 && !kraina.lokacje.some((q) => q.zbiera && !q.pusta));
    // Na wielkim miejscu zostaje tylko jeden oddział; reszta pilnuje domu przed bossem
    if (wielkie) { const roty = [...wolne].sort((a, b) => Number(a.ludzie.length < 4) - Number(b.ludzie.length < 4) || a.ludzie.length - b.ludzie.length); if (roty[0].ludzie.length >= 4) s.rozkaz(g, { typ: 'zajmij', osada: o.id, lokacja: wielkie.id, roty: [roty[0].id] }); return; }
    if (s.czas < Math.max(this.atakOd, this.wypad)) return;
    const cudza = cele.find((l) => l.zaloga && l.zaloga.gracz !== g && opis(l).rodzaj !== 'lud' && dobra(wojna.prognoza(g, wojsko, l.id), 0.45));
    if (cudza) { this.wypad = s.czas + 100; this.zacznij(s, 'miejsce', cudza.id, this.dosc(s, wolne, cudza, (w) => dobra(wojna.prognoza(g, w, cudza.id), 0.3)), cudza); }
  }
  /** Najbliższe oddziały, które wystarczą do tego zadania; reszta zostaje w domu. */
  private dosc(s: Stan, roty: Rota[], cel: Punkt, starczy: (w: Wojsko) => boolean): Rota[] {
    const kolej = [...roty].sort((a, b) => odl(srodek(a), cel) - odl(srodek(b), cel) || a.id - b.id), out: Rota[] = [];
    for (const q of kolej) { out.push(q); if (starczy(s.wojna.sklad(out))) break; }
    return out;
  }
  /** Lud, który nie jest przyjacielem, można pobić: rywalowi, z którym trzyma, i tak nie pomoże. */
  private podboj(s: Stan, wolne: Rota[], cele: Lokacja[], dobra: (l: Lokacja, strata: number) => boolean): boolean {
    if (!this.ludy) return false;
    const g = this.gracz, wojenna = s.osadyGracza(g).some((o) => o.kierunek === 'wojna');
    // Hołd opłaca się, dopóki jest komu go pilnować; pod koniec partii lepiej wziąć wszystko od razu
    for (const l of s.ludy.lista) if (l.miejsce.zaloga?.gracz === g && s.czas > 1800) s.rozkaz(g, { typ: 'zlup', lokacja: l.miejsce.id });
    const cel = cele.find((q) => { const l = s.ludy.lud(q.id); // Sojusznika rywala bije chętniej: ten i tak nie pomoże, a rywal traci jego wojsko
      const wrogi = !!l && l.sojusznik !== null && l.sojusznik !== g;
      return l && q.zaloga?.gracz !== g && (wrogi || l.przychylnosc[g] < UMOWA) && (wojenna || wrogi || q.zaloga) && dobra(q, wrogi ? 0.5 : 0.35); });
    if (!cel) return false;
    this.zacznij(s, 'lud', cel.id, wolne, cel);
    return true;
  }
  /** Ile wojska spodziewa się w tej osadzie: tyle, ile widział, i trochę więcej, bo od tamtej pory minął czas. */
  private zaloga(s: Stan, o: Osada, moje: number): Wojsko {
    const m = this.pamiec.get(o.id);
    if (!m) return { wojownik: 2 + Math.round(moje * 0.45) };
    // Stare wieści tracą wagę: po kilku minutach zostaje tylko domysł
    const pewnosc = Math.max(0, Math.min(1, 1.2 - (s.czas - m.czas) / 300)), w: Wojsko = {};
    for (const [j, k] of Object.entries(m.wojsko) as [Jednostka, number][]) w[j] = Math.round(k * pewnosc);
    w.wojownik = (w.wojownik ?? 0) + 2 + Math.floor(ile(w) * this.zapas + (1 - pewnosc) * moje * 0.35);
    // Zdążą przyjść i ci, których widział niedaleko; najdalsi już po bitwie
    let idzie = 0;
    for (const q of this.widziane.values()) { const d = odl(q, o); if (q.gracz === o.gracz && d > granica(o.poziom) + 6 && d < 150 && !MACHINY.includes(q.kto as Jednostka)) { const n = Math.round(q.ilu * (d < 90 ? 0.9 : 0.5)); idzie += n; dodaj(w, { [q.kto]: n }); } }
    // Z sąsiednich osad przyjdzie odsiecz, nawet jeśli nikt jej teraz nie widzi: dlatego lepszy jest cel, który leży na uboczu
    let obok = 0;
    for (const q of s.osady) if (q.gracz === o.gracz && q !== o && s.mgla.zna(this.gracz, q)) {
      const d = odl(q, o), z = this.pamiec.get(q.id);
      if (d < ODSIECZ) obok += (z ? ile(z.wojsko) * Math.max(0.3, Math.min(1, 1.2 - (s.czas - z.czas) / 300)) : moje * 0.15) * (d < ODSIECZ * 0.6 ? 0.8 : 0.5);
    }
    if (obok > idzie) w.wojownik = (w.wojownik ?? 0) + Math.round(obok - idzie);
    return w;
  }
  /** Którędy pójdzie wojsko: zimą prosto przez zamarzniętą rzekę. */
  private podejscie(s: Stan, o: Osada, cel: Punkt): Punkt[] { return s.pory.lod ? s.teren.trasa(o.x, o.z + 7, cel.x, cel.z, this.gracz) : s.drogaZ(o, cel.x, cel.z); }
  /** Czy droga do tej osady prowadzi pod murem innej. */
  private poDrodze(s: Stan, cel: Osada, obce: Osada[], stad: Punkt, zPola: boolean): boolean {
    const o = this.najblizsza(s, zPola ? stad : cel), droga = o ? this.podejscie(s, o, cel) : [];
    const obok = obce.filter((q) => q !== cel);
    return droga.some((p) => obok.some((q) => odl(p, q) < granica(q.poziom) + 8));
  }
  /** Znana osada rywala, za którą płaci się najmniej w stosunku do tego, ile jest warta. */
  private napadnij(s: Stan, zPola?: Rota[]): boolean {
    const g = this.gracz, wolne = (zPola ?? this.wolne(s)).filter((q) => q.faza !== 'walczy'), razem = s.wojna.sklad(wolne), n = ile(razem);
    if (n < 8) return false;
    let best: { cel: Osada; warto: number } | null = null;
    const obce = s.osady.filter((o) => o.gracz !== g && s.mgla.zna(g, o)), doKonca = this.naWyniszczenie(s);
    for (const cel of obce) {
      // Twierdzy, która stoi przy drodze, nie da się minąć: najpierw trzeba wziąć ją
      if (this.misje.some((m) => m.co === 'osada' && m.id === cel.id)) continue;
      if (obce.length > 1 && this.poDrodze(s, cel, obce, srodek(wolne[0]), !!zPola)) continue;
      const st = s.wojna.starcie(cel.id, { gracz: g, wojsko: razem })!;
      st.obrona.grupy = [this.zaloga(s, cel, n)];
      const p = przewidz(st), warto = ((s.mieszkancy(cel) + cel.poziom * 25) * (s.grody.ostrzeliwuje(cel, g) ? 1.5 : 1)) / (4 + p.straty[0]) / (1 + odl(cel, srodek(wolne[0])) / 300);
      if ((doKonca ? p.wygrana || ile(p.zostanie[1]) < ile(st.obrona.grupy[0]) * this.ileZostawi(s) : p.wygrana && p.straty[0] < n * 0.75) && (!best || warto > best.warto)) best = { cel, warto };
    }
    if (!best) { if (!zPola) this.otworz(s, razem); return false; }
    this.zapas = Math.max(0.2, this.zapas - 0.05);
    for (const l of this.sojusznicy(s)) if (l.przychylnosc[g] >= SOJUSZ_DO + s.ludy.cena(g, 'atak')) s.rozkaz(g, { typ: 'popros', lokacja: l.miejsce.id, co: 'atak', cel: best.cel.id });
    // Nie rusza wszystkimi, jeśli z zapasem wystarczy część: reszta pilnuje osad. Gdy w koszarach nie ma już miejsc albo jest za co szkolić następnych, idą wszyscy, a z wielkiej armii druga połowa szuka drugiego celu
    const miejsc = s.osadyGracza(g).reduce((k, o) => k + s.miejscWojownikow(o), 0), bogaty = s.gracze[g].material > BOGATY, czesc = n >= DWA_FRONTY && obce.length > 1 ? 0.5 : bogaty || this.zolnierzy(s) > miejsc * 0.88 ? 0.96 : 0.7, cel = best.cel, ida = zPola ?? this.dosc(s, wolne, cel, (w) => { const st = s.wojna.starcie(cel.id, { gracz: g, wojsko: w })!; st.obrona.grupy = [this.zaloga(s, cel, n)]; const p = przewidz(st), k = ile(w); return p.wygrana && ((p.straty[0] < k * 0.25 && k > n * czesc) || (!bogaty && p.straty[0] < k * 0.08 && k > n * 0.45)); });
    this.zacznij(s, 'osada', cel.id, ida, cel, !!zPola);
    return true;
  }
  /** Żadnej osady nie da się wziąć z marszu? Niech sojusznicy zajmą się murem albo wieżami tej, w której to pomoże. */
  private otworz(s: Stan, armia: Wojsko): void {
    if (ile(armia) < 12) return;
    for (const l of this.sojusznicy(s)) {
      const { co } = opisLudu(l).czyn;
      if (l.przychylnosc[this.gracz] < SOJUSZ_DO + s.ludy.cena(this.gracz, 'czyn')) continue;
      const cel = s.osady.filter((o) => o.gracz !== this.gracz && s.mgla.zna(this.gracz, o) && (co === 'podkop' ? s.najslabszy(o) > 100 : s.wojna.strzaly(o) > 6)).find((o) => {
        const st = s.wojna.starcie(o.id, { gracz: this.gracz, wojsko: armia })!;
        st.obrona.grupy = [this.zaloga(s, o, ile(armia))];
        if (co === 'podkop') st.mur = 0; else st.strzaly = 0;
        return przewidz(st).wygrana;
      });
      if (cel) s.rozkaz(this.gracz, { typ: 'popros', lokacja: l.miejsce.id, co: 'czyn', cel: cel.id });
    }
  }
}

