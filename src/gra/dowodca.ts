// Wojenna połowa bota: kogo szkolić, kiedy stawiać mur, na kogo iść i kiedy się wycofać.
// Zanim gdzieś pójdzie, liczy wynik tą samą prognozą, którą gracz widzi w panelu.
import { MGLA, opis, type Lokacja } from './lokacje';
import { opisLudu, type Lud } from './ludy';
import type { Osada, Stan } from './stan';
import { dodaj, ile, przewidz, type Prognoza, type Wojsko } from './walka';
import { JEDNOSTEK, MURY, PODKOP, SOJUSZ_DO, TIK, UMOWA, type Jednostka } from './zasady';

/** Napaść z kilku osad naraz: każdy oddział rusza o takiej porze, żeby wszystkie doszły razem. Korzysta z niej też człowiek. */
export interface Napasc { cel: number; /** Kiedy wszyscy będą na miejscu. */ dojda: number; /** Skąd: numer osady albo lokacji ludu, który idzie jako sojusznik. */ oddzialy: { skad: number; kiedy: number; /** Gdy pusto: wszyscy, którzy będą wtedy w osadzie. */ wojsko?: Wojsko }[] }
export function zaplanuj(s: Stan, skad: Osada[], cel: Osada, ludy: Lud[] = []): Napasc {
  const marsz = [...skad.map((o) => ({ o, t: s.kraina.droga(o, cel).t })), ...ludy.map((l) => ({ o: l.miejsce, t: s.ludy.marsz(l, cel) }))].filter((q) => Number.isFinite(q.t)), dojda = s.czas + Math.max(0, ...marsz.map((q) => q.t));
  return { cel: cel.id, dojda, oddzialy: marsz.map(({ o, t }) => ({ skad: o.id, kiedy: dojda - t })) };
}
/** Wysyła tych, na których przyszła pora. Zwraca `false`, gdy nie ma już na co czekać. */
export function ruszaj(s: Stan, g: number, n: Napasc): boolean {
  const cel = s.osady.find((o) => o.id === n.cel);
  if (!cel) return false;
  for (const q of n.oddzialy.filter((p) => s.czas >= p.kiedy)) {
    const o = s.osadyGracza(g).find((p) => p.id === q.skad), l = s.ludy.lud(q.skad), t = l ? s.ludy.marsz(l, cel) : o ? s.kraina.droga(o, cel).t : Infinity;
    // Od planowania mogły powstać schody i zrobiło się bliżej: wtedy ten oddział czeka dłużej
    if (Number.isFinite(t) && n.dojda - t > s.czas + TIK) { q.kiedy = n.dojda - t; continue; }
    if (l) s.rozkaz(g, { typ: 'popros', lokacja: q.skad, co: 'atak', cel: n.cel });
    if (o && ile(o.wojsko)) s.rozkaz(g, { typ: 'atakuj', osada: o.id, cel: n.cel, wojsko: { ...(q.wojsko ?? o.wojsko) } });
    n.oddzialy.splice(n.oddzialy.indexOf(q), 1);
  }
  return n.oddzialy.length > 0;
}

export class Dowodca {
  private napasc: Napasc | null = null;
  /** Najwcześniejsza pora następnego wypadu na lokację rywala. */
  private wypad = 0;
  /** Kiedy znów rozejrzy się za celem. Boty patrzą na zmianę, żeby żaden nie był zawsze pierwszy. */
  private szukaOd: number;
  constructor(private readonly gracz: number, private readonly atakOd: number, private readonly ludy = true) { this.szukaOd = gracz; }

  /** Jeden namysł. Zwraca materiały, które trzeba odłożyć na wojsko i mury. */
  krok(s: Stan, osady: Osada[], wolno: number): number {
    this.wycofaj(s);
    // Kto zdobył lokację, zostawia w niej straż, a reszta wraca
    for (const l of s.kraina.lokacje) if (l.zaloga?.gracz === this.gracz && !s.wojna.bitwa(l.id) && ile(l.zaloga.wojsko) > s.kraina.straz(l) + 2) s.rozkaz(this.gracz, { typ: 'odeslij', lokacja: l.id });
    this.bron(s, osady);
    if (this.napasc) { if (!ruszaj(s, this.gracz, this.napasc)) this.napasc = null; }
    else if (s.czas >= this.szukaOd) { this.szukaOd = s.czas + 5; this.szukajCelu(s, osady); }
    let odloz = this.umacniaj(s, osady, wolno);
    odloz += this.szkol(s, osady, wolno - odloz);
    return odloz;
  }

  private armia(s: Stan, osady: Osada[]): Wojsko { const w: Wojsko = {}; for (const o of osady) dodaj(w, o.wojsko); for (const q of s.kraina.oddzialy) if (q.gracz === this.gracz) dodaj(w, q.wojsko); return w; }

  // ───────── Szkolenie i mury ─────────
  private szkol(s: Stan, osady: Osada[], wolno: number): number {
    const g = s.gracze[this.gracz], armia = this.armia(s, osady);
    let odloz = 0;
    for (const o of [...osady].sort((a, b) => Number(s.wojna.zagrozona(b.id)) - Number(s.wojna.zagrozona(a.id)))) {
      const pilne = s.wojna.zagrozona(o.id), wolnych = s.miejscWojownikow(o) - s.wojskaOsady(o) - o.szkoli.kolejka.length;
      if (wolnych <= 0 || o.szkoli.kolejka.length > 1 || (o.wolni < 2 && o.kierunek !== 'szlaki' && !pilne)) continue;
      if (!pilne && g.bilans.zywnosc < 2 && g.zywnosc < 120) continue;
      const kto = this.kogo(s, o, armia), k = s.kosztJednostki(o, kto);
      if (!pilne && wolno - odloz < k + (o.poziom < 2 && s.czas < 600 ? 40 : 0)) continue;
      if (!s.rozkaz(this.gracz, { typ: 'szkol', osada: o.id, jednostka: kto })) { odloz += k; dodaj(armia, { [kto]: 1 }); }
    }
    return odloz;
  }
  /** Mniej więcej tylu z przodu, ilu z tyłu, kilku łowców na bestie i kilka taranów na mury. */
  private kogo(s: Stan, o: Osada, armia: Wojsko): Jednostka {
    const umie = (j: Jednostka) => s.umie(o, j), n = (j: Jednostka) => armia[j] ?? 0, razem = ile(armia);
    if (umie('taran') && razem >= 8 && n('taran') < Math.min(4, razem / 8) && s.czas > this.atakOd - 120) return 'taran';
    if (umie('lowca') && n('lowca') < 3 && s.kraina.lokacje.some((l) => (l.typ === 'leszy' || l.typ === 'gryf' || l.budzi) && !l.pusta)) return 'lowca';
    const przod = n('wojownik') + n('zbrojny') + n('konny') + n('lowca') + n('mlotnik'), tyl = n('lucznik') + n('mglarz');
    if (umie('mglarz') && n('mglarz') < Math.min(8, razem * 0.25)) return 'mglarz';
    if (umie('mlotnik') && n('mlotnik') < razem * 0.35) return 'mlotnik';
    if (umie('lucznik') && tyl < przod * 0.8) return 'lucznik';
    if (umie('konny') && n('konny') < razem * 0.25) return 'konny';
    return umie('zbrojny') ? 'zbrojny' : 'wojownik';
  }
  private umacniaj(s: Stan, osady: Osada[], wolno: number): number {
    if (s.czas < 420 || osady.some((o) => o.umacnia)) return 0;
    // Najpierw mocny mur w osadzie rzemieślników, potem osada najbliżej rywala
    const wrogie = s.osady.filter((o) => o.gracz !== this.gracz), dal = (o: Osada) => Math.min(...wrogie.map((q) => Math.hypot(q.x - o.x, q.z - o.z)));
    const o = osady.filter((q) => MURY[q.mur + 1] && q.poziom >= MURY[q.mur + 1].poziom).sort((a, b) => a.mur - b.mur || Number(b.kierunek === 'rzemioslo') - Number(a.kierunek === 'rzemioslo') || dal(a) - dal(b))[0];
    if (!o || wolno < s.kosztMuru(o) + 60) return 0;
    return s.rozkaz(this.gracz, { typ: 'umocnij', osada: o.id }) ? 0 : s.kosztMuru(o);
  }

  // ───────── Obrona ─────────
  private bron(s: Stan, osady: Osada[]): void {
    for (const o of osady) {
      const wrogowie = s.wojna.wrogowie(o.id);
      if (!wrogowie.length) continue;
      const moc = Math.max(...wrogowie.map((q) => q.moc)), sila: Wojsko = {};
      for (const q of wrogowie) dodaj(sila, q.wojsko);
      const bitwa = s.wojna.bitwa(o.id), st = bitwa ? s.wojna.starcie(o.id) : s.wojna.starcie(o.id, { gracz: wrogowie[0].gracz, wojsko: sila, moc });
      if (!st) continue;
      const idacy = s.kraina.oddzialy.filter((q) => q.miejsce === o.id && q.cel === 'wesprzyj' && q.faza === 'tam').map((q) => q.wojsko);
      st.obrona.grupy.push(...idacy);
      const p = przewidz(st);
      if (!p.wygrana && p.straty[1] < 4) continue;
      const pomoc = osady.filter((q) => q !== o && ile(q.wojsko) > 1 && !s.wojna.zagrozona(q.id)).sort((a, b) => s.dojscia(a).koszt[s.teren.najblizsze(o.x, o.z + 8)] - s.dojscia(b).koszt[s.teren.najblizsze(o.x, o.z + 8)])[0];
      for (const l of this.sojusznicy(s)) s.rozkaz(this.gracz, { typ: 'popros', lokacja: l.miejsce.id, co: 'obrona', cel: o.id });
      if (pomoc) { s.rozkaz(this.gracz, { typ: 'wesprzyj', osada: pomoc.id, cel: o.id, wojsko: bezTaranow(pomoc.wojsko) }); this.napasc = null; }
    }
  }
  private sojusznicy(s: Stan): Lud[] { return this.ludy ? s.ludy.lista.filter((l) => l.sojusznik === this.gracz) : []; }
  /** Przegranej bitwy nie warto ciągnąć: lepiej zabrać tych, którzy jeszcze stoją. */
  private wycofaj(s: Stan): void {
    for (const b of s.wojna.bitwy) {
      if (b.kto !== this.gracz || b.czas < 2) continue;
      const st = s.wojna.starcie(b.miejsce);
      // Kto jest w drodze, ten jeszcze może przechylić szalę
      if (!st || przewidz(st).wygrana || s.kraina.oddzialy.some((q) => q.gracz === this.gracz && q.miejsce === b.miejsce && q.faza === 'tam')) continue;
      for (const q of s.kraina.oddzialy.filter((p) => p.gracz === this.gracz && p.miejsce === b.miejsce && p.faza === 'walka')) s.rozkaz(this.gracz, { typ: 'zawroc', oddzial: q.id });
    }
  }

  // ───────── Wyprawy zbrojne ─────────
  private szukajCelu(s: Stan, osady: Osada[]): void {
    const g = this.gracz, { kraina, wojna } = s, spokojne = osady.filter((o) => !wojna.zagrozona(o.id) && ile(bezTaranow(o.wojsko)));
    if (!spokojne.length || kraina.oddzialy.some((q) => q.gracz === g && q.faza !== 'powrot' && (q.cel === 'bij' || q.cel === 'atakuj'))) return;
    const dal = (o: Osada, l: { x: number; z: number }) => s.dojscia(o).koszt[s.teren.najblizsze(l.x, l.z)];
    if (s.czas > this.atakOd && this.napadnij(s, spokojne)) return;
    const boss = kraina.oddzialy.some((q) => q.gracz === MGLA && s.osady.find((o) => o.id === q.miejsce)?.gracz === g);
    if (boss) return;
    const silna = spokojne.sort((a, b) => ile(b.wojsko) - ile(a.wojsko))[0], wojsko = bezTaranow(silna.wojsko), n = ile(wojsko);
    const dobra = (p: Prognoza | null, strata: number) => !!p?.wygrana && p.straty[0] <= Math.max(1, n * strata);
    const cele = kraina.lokacje.filter((l) => !l.pusta && !kraina.idzie(g, l.id) && dal(silna, l) < 420).sort((a, b) => dal(silna, a) - dal(silna, b));
    const jama = cele.find((l) => opis(l).rodzaj === 'legowisko' && (l.typ !== 'boss' || l.zbiera > 40) && dobra(wojna.prognoza(g, wojsko, l.id), 0.4));
    if (jama) { s.rozkaz(g, { typ: 'bij', osada: silna.id, lokacja: jama.id, wojsko }); return; }
    if (this.podboj(s, silna, cele, (l) => dobra(wojna.prognoza(g, wojsko, l.id), 0.4))) return;
    if (s.czas < this.atakOd * 0.7) return;
    const { material } = s.gracze[g], wolna = (l: Lokacja) => !l.zaloga && (opis(l).moc ? n >= 5 && material > 260 && !kraina.lokacje.some((q) => q.zbiera && !q.pusta) : false);
    const wielkie = cele.find((l) => opis(l).moc && wolna(l));
    // Na wielkim miejscu zostaje tylko tylu, ilu trzeba; reszta pilnuje domu przed bossem
    if (wielkie) { s.rozkaz(g, { typ: 'zajmij', osada: silna.id, lokacja: wielkie.id, wojsko: {} }); return; }
    if (s.czas < Math.max(this.atakOd, this.wypad)) return;
    const cudza = cele.find((l) => l.zaloga && l.zaloga.gracz !== g && opis(l).rodzaj !== 'lud' && (opis(l).moc || !kraina.ma(g, opis(l).skarb ?? 'lipa') || l.typ === 'straznica') && !kraina.pilnowane(g, l) && silna.ludzie > opis(l).ludzie + 6 && dobra(wojna.prognoza(g, wojsko, l.id), 0.45));
    if (cudza && !s.rozkaz(g, { typ: 'zajmij', osada: silna.id, lokacja: cudza.id, wojsko })) this.wypad = s.czas + 100;
  }
  /** Lud, który nie jest przyjacielem, można pobić: rywalowi, z którym trzyma, i tak nie pomoże. */
  private podboj(s: Stan, z: Osada, cele: Lokacja[], dobra: (l: Lokacja) => boolean): boolean {
    if (!this.ludy) return false;
    const g = this.gracz, wojenna = s.osadyGracza(g).some((o) => o.kierunek === 'wojna');
    // Hołd opłaca się, dopóki jest komu go pilnować; pod koniec partii lepiej wziąć wszystko od razu
    for (const l of s.ludy.lista) if (l.miejsce.zaloga?.gracz === g && s.czas > 1800) s.rozkaz(g, { typ: 'zlup', lokacja: l.miejsce.id });
    const cel = cele.find((q) => { const l = s.ludy.lud(q.id); return l && q.zaloga?.gracz !== g && l.przychylnosc[g] < UMOWA && (wojenna || l.sojusznik !== null || q.zaloga) && dobra(q); });
    return !!cel && !s.rozkaz(g, { typ: 'bij', osada: z.id, lokacja: cel.id, wojsko: bezTaranow(z.wojsko) });
  }
  /** Osada rywala, za którą płaci się najmniej w stosunku do tego, ile jest warta. */
  private napadnij(s: Stan, spokojne: Osada[]): boolean {
    const razem: Wojsko = {}, idzie = spokojne.filter((o) => ile(o.wojsko) >= 2);
    for (const o of idzie) dodaj(razem, o.wojsko);
    const ludy = this.sojusznicy(s).filter((l) => l.przychylnosc[this.gracz] >= SOJUSZ_DO + s.ludy.cena(this.gracz, 'atak') && !s.ludy.wDrodze(l));
    for (const l of ludy) dodaj(razem, s.ludy.doWyslania(l));
    if (ile(razem) < 8 || !idzie.length) return false;
    let best: { cel: Osada; warto: number } | null = null;
    for (const cel of s.osady) {
      if (cel.gracz === this.gracz) continue;
      const st = s.wojna.starcie(cel.id, { gracz: this.gracz, wojsko: razem });
      if (!st) continue;
      // Zanim wojsko dojdzie, rywal zdąży kogoś doszkolić albo przysłać
      const zapas: Wojsko = {};
      for (const q of s.osadyGracza(cel.gracz)) if (q !== cel) dodaj(zapas, q.wojsko);
      st.obrona.grupy.push({ wojownik: 2 + Math.floor(ile(cel.wojsko) * 0.2) + Math.floor(ile(zapas) * 0.35) });
      const p = przewidz(st);
      const warto = (s.mieszkancy(cel) + cel.poziom * 25) / (4 + p.straty[0]);
      if (p.wygrana && p.straty[0] < ile(razem) * 0.75 && (!best || warto > best.warto)) best = { cel, warto };
    }
    if (!best) { this.otworz(s, razem); return false; }
    const n = zaplanuj(s, idzie, best.cel, ludy);
    this.napasc = ruszaj(s, this.gracz, n) ? n : null;
    return true;
  }
  /** Żadnej osady nie da się wziąć z marszu? Niech sojusznicy zajmą się murem albo wieżami tej, w której to pomoże. */
  private otworz(s: Stan, armia: Wojsko): void {
    if (ile(armia) < 12) return;
    for (const l of this.sojusznicy(s)) {
      const { co } = opisLudu(l).czyn;
      if (l.przychylnosc[this.gracz] < SOJUSZ_DO + s.ludy.cena(this.gracz, 'czyn')) continue;
      const cel = s.osady.filter((o) => o.gracz !== this.gracz && (co === 'podkop' ? o.murZycie > s.zycieMuru(o) * 0.5 : s.wojna.strzaly(o) > 6)).find((o) => {
        const st = s.wojna.starcie(o.id, { gracz: this.gracz, wojsko: armia });
        if (!st) return false;
        if (co === 'podkop') st.mur *= 1 - PODKOP.mur; else st.strzaly = 0;
        return przewidz(st).wygrana;
      });
      if (cel) s.rozkaz(this.gracz, { typ: 'popros', lokacja: l.miejsce.id, co: 'czyn', cel: cel.id });
    }
  }
}
export const bezTaranow = (w: Wojsko): Wojsko => { const out: Wojsko = {}; for (const k of JEDNOSTEK) if (k !== 'taran' && w[k]) out[k] = w[k]; return out; };
