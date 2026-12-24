// Bitwy, które trwają na mapie, i bossy z mgły. Samo starcie liczy `walka.ts`; tutaj jest to, kto w nim stoi i co z niego wynika.
import { hypot } from '../mapa/liczby';
import type { Punkt } from '../mapa/swiat';
import { MGLA, opis, type Lokacja, type Oddzial } from './lokacje';
import { LUD, opisLudu } from './ludy';
import type { Osada, Stan } from './stan';
import { ile, kto, przewidz, rodzaje, runda, strona, type Prognoza, type Starcie, type Strona, type Wojsko } from './walka';
import {
  BOSS, BOSSY, BUDYNKI, DWOR, GHUL_Z, KRATER_ATAK, NAPRAWA, OBRONA_STRAZNICY, OBRONA_ZA_POZIOM, PRADAB_ZYCIE, TIK, WIEZA_BIJE, WIEZA_WYZEJ, type Boss, type Ktokolwiek, type Lup,
} from './zasady';

export interface Bitwa {
  id: number; /** Numer osady albo lokacji. */ miejsce: number;
  /** Kto atakuje: numer gracza albo `MGLA`. */ kto: number; /** Kto się broni: gracz, `MGLA`, gdy to bestie, albo `LUD`. */ na: number;
  czas: number; rany: [number, number]; polegli: [Wojsko, Wojsko]; murStal: boolean;
}
export interface ZdarzenieWojny {
  typ: 'wojna'; co: 'idzie' | 'walka' | 'mur' | 'wynik' | 'zburzona' | 'budzi' | 'rusza' | 'padl' | 'spladrowal' | 'podkopany';
  /** Kto to zrobił i komu; `MGLA` to bestie albo boss, `LUD` to mieszkańcy, którzy nie są niczyi. */
  kto: number; na: number; miejsce: number; oddzial?: number; /** Runął drugi mur twierdzy, a nie pierwszy. */ drugi?: boolean;
  wygrana?: boolean; polegli?: [Wojsko, Wojsko]; lup?: Lup; boss?: Boss; nazwa?: string; gdzie?: Punkt;
}

/** Kto po śmierci może wstać jako ghul. */
const czlowiek = (k: Ktokolwiek): boolean => ['wojownik', 'lucznik', 'zbrojny', 'konny', 'lowca', 'mlotnik', 'mglarz'].includes(k);

export class Wojna {
  bitwy: Bitwa[] = [];
  /** Ile bossów wyszło już z mgły. */
  obudzone = 0;
  constructor(private readonly s: Stan, private readonly nowyId: () => number) {}

  // ───────── Odczyt ─────────
  bitwa(miejsce: number): Bitwa | undefined { return this.bitwy.find((b) => b.miejsce === miejsce); }
  /** Wrogie oddziały, które idą na tę osadę albo już pod nią stoją. */
  wrogowie(osada: number): Oddzial[] { return this.s.kraina.oddzialy.filter((q) => q.miejsce === osada && q.cel === 'atakuj' && q.faza !== 'powrot'); }
  zagrozona(osada: number): boolean { return !!this.bitwa(osada) || this.wrogowie(osada).length > 0; }
  /** Wieże, które mają obsadę, i to, jak mocno strzelają razem z głównym budynkiem. */
  strzaly(o: Osada): number {
    if (this.s.ludy.zaslona(o.id)) return 0;
    return DWOR.atak[o.poziom] + this.s.gotowe(o.id, 'wieza').filter((b) => b.pracuje >= BUDYNKI.wieza.ludzie).reduce((n, b) => n + WIEZA_BIJE * (this.s.wyzej(o, b.x, b.z) > 0 ? WIEZA_WYZEJ : 1), 0);
  }
  /** O ile mocniej biją obrońcy tej lokacji: wysokość i strażnica. */
  premiaMiejsca(l: Lokacja): number { return l.zaloga ? 1 + l.poziom * OBRONA_ZA_POZIOM + (l.typ === 'straznica' && l.budowa === 0 ? OBRONA_STRAZNICY : 0) : 1; }
  /** Strona gracza z jego mocami i trofeami; bestie mają tylko swoją siłę. */
  private strona(g: number, grupy: Wojsko[], moc = 1): Strona {
    if (g === MGLA) return strona(grupy, { sila: moc, zycie: moc, bestie: true });
    const { kraina } = this.s, { trofea } = this.s.gracze[g];
    return strona(grupy, { sila: moc * (kraina.ma(g, 'krater') ? KRATER_ATAK : 1), zycie: kraina.ma(g, 'pradab') ? PRADAB_ZYCIE : 1, calun: trofea.includes('zmora'), miecz: trofea.includes('kosciej'), luska: trofea.includes('zmij') });
  }
  /** Walka o to miejsce z tymi, którzy teraz tam są; `atakuje` podstawia oddział, który dopiero miałby przyjść. */
  starcie(miejsce: number, atakuje?: { gracz: number; wojsko: Wojsko; moc?: number }): Starcie | null {
    const { s } = this, o = s.osady.find((q) => q.id === miejsce), l = s.kraina.lokacja(miejsce), b = this.bitwa(miejsce);
    const nasi = b ? s.kraina.oddzialy.filter((q) => q.miejsce === miejsce && q.faza === 'walka' && q.gracz === b.kto) : [], g = atakuje?.gracz ?? b?.kto;
    if (g === undefined) return null;
    const atak = this.strona(g, atakuje ? [atakuje.wojsko, ...(b?.kto === g ? nasi.map((q) => q.wojsko) : [])] : nasi.map((q) => q.wojsko), atakuje?.moc ?? nasi[0]?.moc);
    let out: Starcie;
    if (o) {
      const pomoc = s.kraina.oddzialy.filter((q) => q.miejsce === miejsce && q.cel === 'wesprzyj' && q.faza === 'czeka');
      out = { atak, obrona: this.strona(o.gracz, [o.wojsko, ...pomoc.map((q) => q.wojsko)]), mur: o.murZycie, drugiMur: o.drugiMur, dwor: o.dwor, strzaly: this.strzaly(o), czas: 0 };
    } else if (l) {
      const lud = l.zaloga ? undefined : s.ludy.lud(l.id);
      const obrona = l.zaloga ? this.strona(l.zaloga.gracz, [l.zaloga.wojsko], this.premiaMiejsca(l)) : lud ? strona([l.bestie]) : this.strona(MGLA, [l.bestie], l.moc);
      out = { atak, obrona, mur: lud?.mur ?? 0, drugiMur: 0, dwor: lud?.dwor ?? 0, strzaly: lud ? opisLudu(lud).strzaly : 0, czas: 0 };
    } else return null;
    if (b && b.kto === g) { out.czas = b.czas; [out.atak.rany, out.obrona.rany] = b.rany; }
    return out;
  }
  /** Jak skończy się atak tego wojska, jeśli nic się po drodze nie zmieni. */
  prognoza(gracz: number, wojsko: Wojsko, miejsce: number): Prognoza | null { const st = this.starcie(miejsce, { gracz, wojsko }); return st && przewidz(st); }

  // ───────── Bitwy ─────────
  /** Oddział dotarł do wroga. Gdy ktoś inny już tu walczy, czeka na swoją kolej. */
  zacznij(q: Oddzial): void {
    const { s } = this, b = this.bitwa(q.miejsce), l = s.kraina.lokacja(q.miejsce);
    if (b && b.kto !== q.gracz) { q.faza = 'czeka'; return; }
    q.faza = 'walka';
    if (b) return;
    const o = s.osady.find((p) => p.id === q.miejsce), lud = o ? undefined : s.ludy.lud(q.miejsce), na = o ? o.gracz : (l!.zaloga?.gracz ?? (lud ? LUD : MGLA));
    this.bitwy.push({ id: this.nowyId(), miejsce: q.miejsce, kto: q.gracz, na, czas: 0, rany: [0, 0], polegli: [{}, {}], murStal: (o ? o.murZycie : na === LUD ? lud!.mur : 0) > 0 });
    s.zdarzenia.push({ typ: 'wojna', co: 'walka', kto: q.gracz, na, miejsce: q.miejsce });
    s.wersja++;
  }
  krok(): void {
    const { s } = this;
    for (const b of [...this.bitwy]) {
      const st = this.starcie(b.miejsce);
      if (!st || !st.atak.grupy.length) { this.koniec(b, false); continue; }
      runda(st, b.polegli);
      b.czas = st.czas; b.rany = [st.atak.rany, st.obrona.rany];
      const o = s.osady.find((q) => q.id === b.miejsce), lud = b.na === LUD ? s.ludy.lud(b.miejsce) : undefined;
      if (lud) {
        lud.mur = st.mur; lud.dwor = st.dwor;
        if (b.murStal && !st.mur) { b.murStal = false; s.wersja++; s.zdarzenia.push({ typ: 'wojna', co: 'mur', kto: b.kto, na: LUD, miejsce: b.miejsce }); }
      }
      if (o) {
        const drugiStal = o.drugiMur > 0;
        o.murZycie = st.mur; o.drugiMur = st.drugiMur; o.dwor = st.dwor;
        if (b.murStal && !st.mur) { b.murStal = false; s.wersja++; s.zdarzenia.push({ typ: 'wojna', co: 'mur', kto: b.kto, na: b.na, miejsce: o.id }); }
        if (drugiStal && !st.drugiMur) { s.wersja++; s.zdarzenia.push({ typ: 'wojna', co: 'mur', drugi: true, kto: b.kto, na: b.na, miejsce: o.id }); }
        // Boss nie burzy osady: gdy nie ma już kto jej bronić, bierze swoje i odchodzi
        if (b.kto === MGLA && ile(st.atak.grupy[0]) && !st.mur && !st.drugiMur && !st.obrona.grupy.some(ile)) { this.spladruj(o); this.koniec(b, true); continue; }
      }
      const kto_ = kto(st);
      if (kto_) this.koniec(b, kto_ === 'atak');
    }
    for (const o of s.osady) if (!this.bitwa(o.id)) {
      o.murZycie = Math.min(s.zycieMuru(o), o.murZycie + (o.mur ? NAPRAWA * TIK : 0));
      o.dwor = Math.min(DWOR.zycie[o.poziom], o.dwor + NAPRAWA * TIK);
      o.drugiMur = Math.min(s.zycieDrugiegoMuru(o), o.drugiMur + NAPRAWA * TIK);
    }
    for (const l of s.kraina.lokacje) if (l.zbiera && !l.pusta && !this.bitwa(l.id) && (l.zbiera = Math.max(0, l.zbiera - TIK)) === 0) this.wyrusza(l);
  }
  private koniec(b: Bitwa, wygrana: boolean): void {
    const { s } = this, { kraina } = s, l = kraina.lokacja(b.miejsce), o = s.osady.find((q) => q.id === b.miejsce);
    const nasi = kraina.oddzialy.filter((q) => q.miejsce === b.miejsce && q.faza === 'walka' && q.gracz === b.kto);
    this.bitwy.splice(this.bitwy.indexOf(b), 1);
    s.wersja++;
    s.zdarzenia.push({ typ: 'wojna', co: 'wynik', kto: b.kto, na: b.na, miejsce: b.miejsce, wygrana, polegli: b.polegli });
    // Wierzba oddaje co drugiego poległego jego osadzie
    this.wracaja(b.kto, b.polegli[0], nasi[0]?.osada);
    this.wracaja(b.na, b.polegli[1], o?.id ?? l?.zaloga?.osada);
    const boss = rodzaje(b.polegli[b.kto === MGLA ? 0 : 1]).find((k): k is Boss => (BOSSY as Ktokolwiek[]).includes(k));
    if (boss) this.padl(boss, b.kto === MGLA ? b.na : b.kto, b.miejsce, nasi[0]);
    this.wstaja(b, wygrana, nasi, o, l);
    if (!wygrana) { for (const q of nasi) kraina.zawroc(q); return; }
    if (o) {
      if (b.kto === MGLA) for (const q of nasi) kraina.usun(q);
      else s.zburz(o, nasi);
      return;
    }
    if (!l) return;
    if (b.na === LUD) { const [q, ...reszta] = nasi; s.ludy.podbij(q, l); for (const p of reszta) kraina.obsadz(p, l); return; }
    if (l.zaloga || nasi[0]?.cel === 'zajmij') { const [q, ...reszta] = nasi; kraina.obsadz(q, l); for (const p of reszta) kraina.zawroc(p); return; }
    l.pusta = true;
    if (b.kto !== MGLA) s.gracze[b.kto].pokonal = true;
    if (l.typ !== 'boss') s.ludy.czyn(b.kto, 'legowisko', l.id);
    if (nasi[0]) nasi[0].lup = { ...l.lup };
    for (const q of nasi) kraina.zawroc(q);
  }
  /** Zwycięzca, który ma ghule, dostaje następne: co trzeci poległy wróg wstaje i idzie z nimi. Bestii i machin to nie dotyczy. */
  private wstaja(b: Bitwa, wygrana: boolean, nasi: Oddzial[], o?: Osada, l?: Lokacja): void {
    const grupy = wygrana ? nasi.map((q) => q.wojsko) : [o?.wojsko ?? l?.zaloga?.wojsko ?? {}], zGhulem = grupy.find((w) => w.ghulOswojony);
    if (!zGhulem) return;
    const ludzi = rodzaje(b.polegli[wygrana ? 1 : 0]).filter(czlowiek).reduce((n, k) => n + b.polegli[wygrana ? 1 : 0][k]!, 0);
    zGhulem.ghulOswojony! += Math.min(zGhulem.ghulOswojony!, Math.floor(ludzi / GHUL_Z));
  }
  private wracaja(g: number, polegli: Wojsko, osada?: number): void {
    if (g < 0 || !this.s.kraina.ma(g, 'wierzba')) return;
    const dom = this.s.osady.find((o) => o.id === osada) ?? this.s.osadyGracza(g)[0];
    if (dom) for (const k of rodzaje(polegli)) { const n = Math.floor(polegli[k]! / 2); if (n) dom.wojsko[k] = (dom.wojsko[k] ?? 0) + n; }
  }

  // ───────── Bossy z mgły ─────────
  /** Kto pierwszy zajmie wielkie miejsce, ten budzi bossa. Boss idzie po niego, chyba że słuchają go stosy głazów. */
  zbudz(g: number, l: Lokacja): void {
    const { s } = this, straznik = s.gracze.find((q) => s.kraina.ma(q.id, 'glazy') || (l.typ === 'glazy' && q.id === g)), rywale = s.gracze.filter((q) => q.id !== straznik?.id && s.osadyGracza(q.id).length);
    const naKogo = straznik && rywale.length ? rywale[0].id : g, boss = BOSSY[this.obudzone % BOSSY.length], moc = 1 + BOSS.mocniej * this.obudzone++;
    s.ludy.czyn(g, 'budzi', l.id);
    const p = this.zMgly(naKogo);
    if (!p) return;
    const nowy = s.kraina.boss(p, boss, moc, naKogo);
    s.zdarzenia.push({ typ: 'wojna', co: 'budzi', kto: MGLA, na: naKogo, miejsce: nowy.id, boss });
  }
  /** Miejsce, w którym zbiera się mgła: nisko, z dala od osad i w podobnej odległości od celu. */
  private zMgly(g: number): Punkt | null {
    const { s } = this, { swiat } = s.teren, dom = s.osadyGracza(g).map((o) => s.dojscia(o).koszt);
    const kand = [...swiat.miejsca, ...swiat.osady]
      .filter((p) => !s.osady.some((o) => hypot(o.x - p.x, o.z - p.z) < 50) && !s.kraina.lokacje.some((l) => !l.pusta && hypot(l.x - p.x, l.z - p.z) < 13))
      .map((p) => ({ p, k: Math.min(...dom.map((d) => d[s.teren.najblizsze(p.x, p.z)])) })).filter((q) => Number.isFinite(q.k));
    return kand.sort((a, b) => Math.abs(a.k - 170) + a.p.poziom * 40 - Math.abs(b.k - 170) - b.p.poziom * 40)[0]?.p ?? null;
  }
  private wyrusza(l: Lokacja): void {
    const { s } = this, zywi = s.osadyGracza(l.naKogo).length ? l.naKogo : s.osady[0]?.gracz;
    l.pusta = true;
    const cel = s.osadyGracza(zywi ?? 0).map((o) => ({ o, k: s.dojscia(o).koszt[s.teren.najblizsze(l.x, l.z)] })).sort((a, b) => a.k - b.k)[0]?.o;
    if (!cel) return;
    const q = s.kraina.dodaj({ gracz: MGLA, osada: 0, miejsce: cel.id, cel: 'atakuj', wojsko: { ...l.bestie }, droga: s.podMury(s.teren.droga(s.dojscia(cel), l.x, l.z).reverse(), cel), moc: l.moc });
    s.wersja++;
    s.zdarzenia.push({ typ: 'wojna', co: 'rusza', kto: MGLA, na: cel.gracz, miejsce: cel.id, oddzial: q.id, boss: rodzaje(q.wojsko)[0] as Boss });
  }
  private padl(boss: Boss, g: number, miejsce: number, oddzial?: Oddzial): void {
    if (g === MGLA) return;
    const { s } = this, gracz = s.gracze[g];
    gracz.pokonal = true;
    if (!gracz.trofea.includes(boss)) gracz.trofea.push(boss);
    // Pod własną osadą łup leży od razu na miejscu, z drogi trzeba go dopiero przynieść
    if (!oddzial || oddzial.gracz !== g) { gracz.material += BOSS.lup.material!; gracz.zywnosc += BOSS.lup.zywnosc!; }
    s.ludy.czyn(g, 'boss', miejsce);
    s.zdarzenia.push({ typ: 'wojna', co: 'padl', kto: g, na: MGLA, miejsce, boss, lup: BOSS.lup });
  }
  private spladruj(o: Osada): void {
    const { s } = this, g = s.gracze[o.gracz], lup = { material: Math.round(g.material * BOSS.zabiera), zywnosc: Math.round(g.zywnosc * BOSS.zabiera) };
    g.material -= lup.material; g.zywnosc -= lup.zywnosc;
    const stoja = s.budynkiOsady(o.id).filter((b) => !b.budowa && !b.schody).sort((a, b) => hypot(a.x - o.x, a.z - o.z) - hypot(b.x - o.x, b.z - o.z) || a.id - b.id);
    s.usunBudynki(stoja.slice(0, BOSS.niszczy));
    s.wytyczSzlaki(o.gracz);
    s.zdarzenia.push({ typ: 'wojna', co: 'spladrowal', kto: MGLA, na: o.gracz, miejsce: o.id, lup });
  }
  /** Nazwa miejsca do wieści i paneli. */
  nazwa(miejsce: number): string { const o = this.s.osady.find((q) => q.id === miejsce), l = this.s.kraina.lokacja(miejsce); return o ? o.nazwa : l ? opis(l).nazwa : ''; }
}
