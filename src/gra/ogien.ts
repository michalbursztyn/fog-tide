// Ogień: kto go podkłada, jak się rozchodzi, kto go gasi i co po nim zostaje. Nic tu nie jest losowe: budynek płonie
// przez znany czas, ogień przeskakuje w znanej chwili i na znaną odległość, a gaszą go ludzie, których widać.
import { cos, hypot, sin } from '../mapa/liczby';
import type { Punkt } from '../mapa/swiat';
import { MGLA } from './lokacje';
import { LUD } from './ludy';
import { obrysBudynku, odObrysu, odstep } from './obrys';
import { wSrodku, wylomy } from './palisada';
import { srodek, umiePalic, type Rota } from './pole';
import type { Budynek, Stan } from './stan';
import { BUDYNKI, DACHOWKI, OGIEN, POLE, SMOLARNIA, STUDNIA_SIEGA, TIK, type Lup } from './zasady';

export interface ZdarzenieOgnia {
  typ: 'ogien'; co: 'plonie' | 'zgaszony' | 'splonal';
  /** Czyj jest budynek i kto go podpalił: gracz albo `MGLA`; przy zgaszonym i spalonym nikt. */
  gracz: number; kto?: number; osada: number; budynek: number; gdzie: Punkt;
  /** Ogień przeskoczył z sąsiedniego budynku. */
  przeskok?: boolean; /** Podpalili go przy okazji ci, którzy szturmują osadę. */ szturm?: boolean; lup?: Lup;
}
/** Ile sekund płonie do cna. */
export const plonie = (b: Budynek): number => (b.rodzaj === 'pole' ? OGIEN.pole : OGIEN.budynek);
const odl = (a: Punkt, b: Punkt): number => hypot(a.x - b.x, a.z - b.z);

export class Ogien {
  constructor(private readonly s: Stan) {}

  // ───────── Odczyt ─────────
  /** Czy da się to teraz podpalić. */
  palny(b: Budynek): boolean { return !b.budowa && !b.ogien && !this.s.niepalny(b); }
  /** Ile osobosekund trwa podłożenie ognia pod ten budynek. */
  trzeba(b: Budynek): number { return (OGIEN.podklada * (this.s.dachowki(b) ? DACHOWKI : 1)) / this.s.pory.susza.szybciej; }
  /** Studnia, która pilnuje tego miejsca. */
  studnia(g: number, p: Punkt): Budynek | undefined { return this.s.budynki.find((b) => b.rodzaj === 'studnia' && !b.budowa && odl(b, p) <= STUDNIA_SIEGA && this.s.osada(b.osada).gracz === g); }
  /** Czy pod budynkiem kręci się wróg: wtedy nikt nie wyjdzie gasić ani odbudowywać. */
  wrog(b: Budynek): boolean {
    const g = this.s.osada(b.osada).gracz, o = obrysBudynku(b);
    return this.s.wojna.pole.roty.some((q) => { if (q.gracz === g || q.gracz === LUD || q.straz || !q.ludzie.length) return false; const c = srodek(q); return odObrysu(o, c.x, c.z) <= OGIEN.wrog; });
  }
  /** Czy da się tam dojść bez burzenia muru; `z` to miejsce, z którego się idzie. */
  dostepny(b: Budynek, z: Punkt): boolean {
    const w = this.s.murOsady(this.s.osada(b.osada));
    return !w || !wSrodku(w, b.x, b.z) || wSrodku(w, z.x, z.z) || wylomy(w).length > 0;
  }
  /** Palne sąsiedztwo: na co przeskoczy ogień z tego budynku, jeśli nikt go nie ugasi. */
  obok(b: Budynek): Budynek[] {
    const o = obrysBudynku(b), siega = OGIEN.przeskok * this.s.pory.susza.dalej;
    return this.s.budynki.filter((q) => q !== b && this.palny(q) && Math.abs(q.x - b.x) + Math.abs(q.z - b.z) < 20 && odstep(o, obrysBudynku(q)) <= siega && !this.s.dachowki(q) && !this.studnia(this.s.osada(q.osada).gracz, q));
  }
  /** Miejsce, na którym staje podpalacz: na polu, a przy domu tuż pod ścianą, po tej stronie, z której przyszedł. */
  przy(b: Budynek, z: Punkt): Punkt {
    const { teren } = this.s, o = obrysBudynku(b), c = cos(o.kat), k = sin(o.kat), wolne = (p: Punkt) => teren.najblizsze(p.x, p.z, 0) >= 0 && !teren.zabudowane(p.x, p.z);
    if (b.rodzaj === 'pole' && wolne(b)) return { x: b.x, z: b.z };
    const na = (u: number, w: number): Punkt => ({ x: b.x + u * c - w * k, z: b.z + u * k + w * c }), A = o.a + 1.5, B = o.b + 1.5;
    return [na(A, 0), na(-A, 0), na(0, B), na(0, -B), na(A, B), na(A, -B), na(-A, B), na(-A, -B)].filter(wolne).sort((p, q) => odl(p, z) - odl(q, z))[0] ?? { x: b.x, z: b.z };
  }
  /** Następny cel tego samego oddziału: z pola idzie się na pole, a z podwórza na podwórze. Omija te, którymi zajęli się już inni. */
  nastepny(q: Rota, bylo: number): Budynek | null {
    const { s } = this, od = s.budynek(bylo), c = srodek(q);
    if (!od) return null;
    const zajete = new Set(s.wojna.pole.roty.flatMap((r) => (r !== q && r.gracz === q.gracz && r.cel?.co === 'budynek' ? [r.cel.id] : [])));
    return s.budynki.filter((b) => b.osada === od.osada && b !== od && (b.rodzaj === 'pole') === (od.rodzaj === 'pole') && this.palny(b) && !zajete.has(b.id) && odl(b, od) <= OGIEN.dalej && this.dostepny(b, c))
      .sort((a, b) => odl(a, c) - odl(b, c) || a.id - b.id).slice(0, 3).find((b) => s.wojna.dojdzie(b, c, q.gracz)) ?? null;
  }
  /** Co zabierze ten, kto podpali budynek: ze spichlerzem w osadzie o połowę mniej. */
  lup(b: Budynek): Lup {
    const o = this.s.osada(b.osada), g = this.s.gracze[o.gracz], k = this.s.traci(o);
    return b.rodzaj === 'pole' || b.rodzaj === 'przystan' ? { zywnosc: Math.floor(Math.min(g.zywnosc, OGIEN.zPola * k)) } : { material: Math.floor(Math.min(g.material, this.s.wartosc(b) * OGIEN.zBudynku * k)) };
  }

  // ───────── Co się dzieje ─────────
  /** Podpalacze robią swoje; gdy skończą, budynek staje w ogniu, a oni biorą, co zdążą. */
  podklada(q: Rota, id: number, ile: number, szturm = false): void {
    const b = this.s.budynek(id);
    if (!b || !this.palny(b)) return;
    b.podlozony += ile;
    if (b.podlozony < this.trzeba(b)) return;
    const lup = this.lup(b), g = this.s.gracze[this.s.osada(b.osada).gracz], kto = this.s.gracze[q.gracz];
    g.zywnosc -= lup.zywnosc ?? 0; g.material -= lup.material ?? 0;
    if (kto) { kto.zywnosc += lup.zywnosc ?? 0; kto.material += lup.material ?? 0; }
    this.zapal(b, q.gracz, szturm ? { lup, szturm } : { lup });
    b.smola = this.smola(q);
  }
  /** Czy ten oddział rzuca płonącą smołą. */
  smola(q: Rota): boolean { return q.kto === 'katapulta' && this.s.trofea.ma(q.gracz, 'smolarnia'); }
  zapal(b: Budynek, kto?: number, co: { przeskok?: boolean; szturm?: boolean; lup?: Lup } = {}): void {
    b.ogien = 0.15; b.plonie = b.podlozony = b.spalone = 0; b.pracuje = 0; b.wydajnosc = 0; b.smola = false;
    this.s.wersja++;
    this.s.zdarzenia.push({ typ: 'ogien', co: 'plonie', kto, ...co, ...this.o(b) });
  }
  /** Kto szturmuje osadę, ten podpala wszystko, obok czego przechodzi i walczy: pola pod murem, a za wyłomem domy. */
  private wSzturmie(): void {
    const { s } = this, co = 4;
    if (Math.round(s.czas / TIK) % co) return;
    for (const q of s.wojna.pole.roty) {
      if (q.cel?.co !== 'forteca' || q.straz || q.odwrot || !umiePalic(q.kto)) continue;
      const { id } = q.cel, c = srodek(q);
      // Katapulty ze smołą sięgają ponad murem: podpalają to, co stoi najbliżej nich
      if (q.kto === 'katapulta' && q.faza === 'walczy' && this.smola(q)) {
        const cel = s.budynki.filter((b) => b.osada === id && this.palny(b) && odl(b, c) < POLE.katapulta.zasieg).sort((a, b) => odl(a, c) - odl(b, c) || a.id - b.id)[0];
        if (cel) { this.podklada(q, cel.id, q.ludzie.length * SMOLARNIA.szturm * co * TIK, true); const [u] = q.ludzie; if (Math.round(s.czas / TIK) % 16 === 0) s.wojna.pole.pociski.push({ co: 'smola', x: u.x, z: u.z, wys: 1.4, dx: cel.x, dz: cel.z }); }
        continue;
      }
      for (const b of s.budynki) {
        if (b.osada !== id || Math.abs(b.x - c.x) + Math.abs(b.z - c.z) > 24 || !this.palny(b)) continue;
        const o = obrysBudynku(b), n = q.ludzie.filter((u) => odObrysu(o, u.px, u.pz) <= OGIEN.siega).length;
        if (n) this.podklada(q, b.id, n * co * TIK, true);
      }
    }
  }
  /** Boss odchodzi, a za nim płonie to, co stało najbliżej głównego budynku. */
  odBossa(osada: number): void {
    const o = this.s.osada(osada);
    for (const b of this.s.budynkiOsady(osada).filter((q) => this.palny(q)).sort((a, q) => odl(a, o) - odl(q, o) || a.id - q.id).slice(0, OGIEN.boss)) this.zapal(b, MGLA);
  }
  private o(b: Budynek) { return { gracz: this.s.osada(b.osada).gracz, osada: b.osada, budynek: b.id, gdzie: { x: b.x, z: b.z } }; }

  krok(): void {
    const { s } = this, pali: Budynek[] = [];
    this.wSzturmie();
    for (const o of s.osady) o.gasi = 0;
    for (const b of s.budynki) { if (b.ogien) { b.gasi = 0; pali.push(b); } else if (b.podlozony) b.podlozony = Math.max(0, b.podlozony - TIK * 0.5); }
    if (!pali.length) return;
    // Do ognia biegną ci, którzy nie mają innej pracy, także z budynku, który właśnie płonie; zawsze znajdzie się choć jedna osoba.
    // Najpierw tam, gdzie jest jeszcze najwięcej do uratowania
    for (const b of [...pali].sort((a, q) => a.spalone - q.spalone || a.id - q.id)) {
      // Do wrót nikt z osady nie dobiegnie
      if (b.rodzaj === 'wrota' || this.wrog(b)) continue;
      const o = s.osada(b.osada), n = Math.min(OGIEN.gasi, Math.max(o.gasi ? 0 : 1, o.wolni - o.gasi));
      b.gasi = n; o.gasi += n;
    }
    for (const b of pali) {
      const bylo = b.spalone, sila = b.plonie < OGIEN.dobiega ? 0 : (b.gasi / OGIEN.gasnie) * (this.studnia(s.osada(b.osada).gracz, b) ? OGIEN.studnia : 1) / (b.smola ? SMOLARNIA.gasnie : 1);
      b.plonie += TIK;
      b.ogien = Math.min(1, b.ogien + TIK * (1 / OGIEN.rosnie - sila));
      b.spalone = Math.min(1, b.spalone + (TIK * Math.max(0, b.ogien)) / plonie(b));
      if (bylo < OGIEN.przeskakuje && b.spalone >= OGIEN.przeskakuje) for (const q of this.obok(b)) this.zapal(q, undefined, { przeskok: true });
      if (b.ogien > 0 && b.spalone < 1) continue;
      // Ile spłonęło, tyle trzeba odbudować
      b.ogien = 0; b.gasi = 0; b.budowa = Math.max(1, BUDYNKI[b.rodzaj].praca * OGIEN.odbudowa * b.spalone);
      s.wersja++;
      s.zdarzenia.push({ typ: 'ogien', co: b.spalone < 1 ? 'zgaszony' : 'splonal', ...this.o(b) });
    }
  }
}
