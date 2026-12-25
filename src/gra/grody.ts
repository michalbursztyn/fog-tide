// Budynki odnóg: każdy gród może mieć jeden, zależnie od tego, kim został. Zagroda i szyb pracują same, trebusz rzuca
// w cudze mury, a wrota przepuszczają wojsko przez mgłę. Smolarnia, klatki i kantor zmieniają to, co umie sam gród.
import { atan2, cos, hypot, sin } from '../mapa/liczby';
import { N, type Punkt } from '../mapa/swiat';
import { hash } from '../mapa/szum';
import { obrys, obrysBudynku, odstep, przerwa } from './obrys';
import { odMuru, styka, type Odcinek } from './palisada';
import { PROMIEN_DWORU, granica, type Budynek, type Osada, type Stan } from './stan';
import { schodyObok } from './teren';
import { BITWA, BUDYNEK_ODNOGI, ODSTEP, PASTWISKA, SKARBOW, SPADEK, SZYB, TIK, TREBUSZ, WROTA, ZAGRODA, type Rodzaj } from './zasady';

export interface ZdarzenieGrodu {
  typ: 'grod';
  /** W zagrodzie dorósł tur, w szybie znaleźli skarb, trebusz zaczął rzucać w mur osady `na`. */
  co: 'tur' | 'skarb' | 'ostrzal';
  gracz: number; osada: number; na?: number; gdzie: Punkt;
}
/** Przejście przez mgłę: kto dojdzie do `z`, ten wychodzi w `do`. */
export interface Przejscie { z: Punkt; do: Punkt }
const odl = (a: Punkt, b: Punkt): number => hypot(a.x - b.x, a.z - b.z);

export class Grody {
  constructor(private readonly s: Stan) {}

  // ───────── Odczyt ─────────
  /** Budynek odnogi tej osady, o ile działa: stoi, nie płonie i ma kto w nim pracować. */
  budynek(o: Osada, r: Rodzaj): Budynek | undefined { return o.odnoga && BUDYNEK_ODNOGI[o.odnoga] === r ? this.s.trofea.dziala(o, r) : undefined; }
  /** Ilu żołnierzy zmieści jeszcze ta osada. */
  wolnych(o: Osada): number { return this.s.miejscWojownikow(o) - this.s.wojskaOsady(o) - o.szkoli.kolejka.length; }
  coIleTur(o: Osada): number { return PASTWISKA.includes(o.biom) ? ZAGRODA.pastwisko : ZAGRODA.co; }
  /** Osada, której przyda się skarb z szybu: ma kierunek, a na jej głównym budynku jest na niego miejsce. */
  bezSkarbu(g: number): Osada | undefined {
    const { trofea } = this.s, leza = trofea.lista.filter((t) => t.co === 'skarb' && t.gracz === g).length;
    return this.s.osadyGracza(g).filter((o) => trofea.wolne(o, 'skarb'))[leza];
  }
  /** W co rzuca teraz trebusz: najbliższa znana osada rywala z murem w zasięgu, a w niej odcinek, któremu zostało najmniej. */
  cel(o: Osada, b: Budynek): { osada: Osada; odcinek: Odcinek } | null {
    const { s } = this;
    for (const q of s.osady.filter((p) => p.gracz !== o.gracz && p.mur && odl(p, b) < TREBUSZ.siega + 40 && s.mgla.zna(o.gracz, p)).sort((x, y) => odl(x, b) - odl(y, b) || x.id - y.id)) {
      const stoi = (k: Odcinek) => Math.max(0, k.zycie) / s.zycieOdcinka(q, k.brama);
      const [odcinek] = q.obwod!.odcinki.filter((k) => k.dostep && odl(k, b) <= TREBUSZ.siega).sort((x, y) => stoi(x) - stoi(y) || odl(x, b) - odl(y, b) || x.od - y.od);
      if (odcinek) return { osada: q, odcinek };
    }
    return null;
  }
  /** Czy trebusz tego gracza rzucał niedawno w mur którejś z osad `g`. */
  ostrzeliwuje(o: Osada, g: number): boolean { return !!this.budynek(o, 'trebusz') && this.s.osadyGracza(g).some((q) => this.s.czas - q.ostrzal < 60 && odl(q, o) < TREBUSZ.siega + 80); }
  /** Miejsce tuż przy wrotach, w którym wychodzi się z mgły: po stronie dalszej od domu, a gdy tam ciasno, obok. */
  przyWrotach(b: Budynek): Punkt {
    const { teren } = this.s, q = obrysBudynku(b), c = cos(q.kat), k = sin(q.kat), na = (u: number, w: number): Punkt => ({ x: b.x + u * c - w * k, z: b.z + u * k + w * c }), A = q.a + 1.6, B = q.b + 1.6;
    return [na(-A, 0), na(A, 0), na(0, B), na(0, -B)].find((p) => teren.najblizsze(p.x, p.z, 0) >= 0 && !teren.zabudowane(p.x, p.z)) ?? { x: b.x, z: b.z };
  }
  /** Wrota Latarników łączą ich dom z miejscem, w którym stoją. Działają w obie strony. */
  przejscia(g: number): Przejscie[] {
    const out: Przejscie[] = [];
    for (const o of this.s.osady) {
      const b = o.gracz === g && o.odnoga === 'latarnicy' ? this.budynek(o, 'wrota') : undefined;
      if (!b) continue;
      const dom = { x: o.x, z: o.z + PROMIEN_DWORU[o.poziom] + 2 }, przy = this.przyWrotach(b);
      out.push({ z: dom, do: przy }, { z: przy, do: dom });
    }
    return out;
  }
  /** Wrota stoją z dala od osady, więc obowiązują je inne zakazy niż domy. */
  czemuNieWrota(o: Osada, x: number, z: number, kat: number): string | null {
    const { s } = this, p = { x, z }, q = obrys('wrota', x, z, kat);
    if (!s.mgla.odkryl(o.gracz, p)) return 'Tego miejsca jeszcze nie odkryłeś';
    if (odl(o, p) > WROTA.odOsady) return 'Za daleko od osady';
    if (odl(o, p) < WROTA.najblizej) return 'Za blisko: stąd dojdą pieszo';
    if (s.osady.some((w) => odl(w, p) < (w.gracz === o.gracz ? granica(w.poziom) + 6 : ODSTEP))) return 'Za blisko innej osady';
    const zle = s.teren.przeszkodaPod(q, SPADEK, 0);
    if (zle) return zle;
    if (s.kraina.zajetePod(q) || s.budynki.some((b) => (b.schody ? schodyObok(b.schody, q) : Math.abs(b.x - x) + Math.abs(b.z - z) < 13 && odstep(q, obrysBudynku(b)) < przerwa('wrota', b.rodzaj)))) return 'Miejsce zajęte';
    if (s.osady.some((w) => w.obwod && (styka(w.obwod, q, 1.4) || Math.abs(odMuru(w.obwod, x, z)) < 4))) return 'Za blisko muru';
    return Number.isFinite(s.dojscia(o).koszt[s.teren.najblizsze(x, z)] ?? Infinity) ? null : 'Nie da się tam dojść';
  }
  /** Dobre miejsce na wrota: na drodze do najbliższej znanej osady rywala, tuż przed miejscem, w którym usłyszą wojsko. */
  gdzieWrota(o: Osada): { x: number; z: number; kat: number; cel: Osada } | null {
    const { s } = this;
    for (const cel of s.osady.filter((q) => q.gracz !== o.gracz && s.mgla.zna(o.gracz, q)).sort((a, b) => odl(a, o) - odl(b, o) || a.id - b.id).slice(0, 3)) {
      const droga = s.drogaOd(o, cel.x, cel.z), cicho = granica(cel.poziom) + BITWA.alarm;
      for (let i = droga.length - 1; i > 0; i--) {
        if (odl(droga[i], cel) < cicho) continue;
        if (odl(droga[i], cel) > cicho + 45) break;
        const { x, z } = droga[i], kat = atan2(o.z - z, o.x - x);
        for (let k = 0; k < 24; k++) { const d = 3 + Math.floor(k / 8) * 4, a = (k % 8) * 0.7854, X = x + cos(a) * d, Z = z + sin(a) * d; if (X > 4 && Z > 4 && X < N - 4 && Z < N - 4 && !this.czemuNieWrota(o, X, Z, kat)) return { x: X, z: Z, kat, cel }; }
      }
    }
    return null;
  }

  // ───────── Upływ czasu ─────────
  krok(): void {
    for (const o of this.s.osady) { this.zagroda(o); this.trebusz(o); }
  }
  private zglos(co: ZdarzenieGrodu['co'], o: Osada, gdzie: Punkt, na?: number): void { this.s.zdarzenia.push({ typ: 'grod', co, gracz: o.gracz, osada: o.id, na, gdzie: { x: gdzie.x, z: gdzie.z } }); }
  /** Tur dorasta sam, ale wychodzi dopiero wtedy, gdy jest dla niego miejsce w wojsku. */
  private zagroda(o: Osada): void {
    const b = this.budynek(o, 'zagroda');
    if (!b || (o.zegar.zagroda = Math.max(0, o.zegar.zagroda - TIK)) > 0 || this.wolnych(o) < 1) return;
    o.zegar.zagroda = this.coIleTur(o);
    this.s.wojna.wyszkoleni(o, 'turBojowy', 1, false, { skad: this.s.ogien.przy(b, o) });
    this.zglos('tur', o, b);
  }
  /** Co kopacze właśnie znaleźli: co trzecie znalezisko z szybu to skarb, o ile jest komu go zawiesić. */
  wykopany(o: Osada): boolean {
    const b = this.budynek(o, 'szyb');
    if (!b || ++o.zegar.wykopane % SZYB.skarb || !this.bezSkarbu(o.gracz)) return false;
    const rodzaj = SKARBOW[Math.floor(hash(o.id, o.zegar.wykopane, 47) * SKARBOW.length)];
    this.s.trofea.nowe('skarb', rodzaj, this.s.ogien.przy(b, o), o.gracz);
    this.zglos('skarb', o, b);
    return true;
  }
  /** Mur pod ostrzałem nikt nie naprawia, a wyłom nie zarasta, dopóki spadają kamienie. */
  private trebusz(o: Osada): void {
    const { s } = this, b = this.budynek(o, 'trebusz'), g = s.gracze[o.gracz], bylo = o.zegar.trebusz, spadnie = TREBUSZ.co - TREBUSZ.lot;
    if (!b) { o.zegar.trebusz = Math.min(bylo, spadnie); return; }
    o.zegar.trebusz = Math.max(0, bylo - TIK);
    if (bylo > spadnie && o.zegar.trebusz <= spadnie) this.uderza(o, b);
    if (o.zegar.trebusz > 0 || g.material < TREBUSZ.koszt) return;
    // Bez celu pyta się rzadziej: mury nie rosną co chwilę
    const c = this.cel(o, b);
    o.zegar.trebusz = c ? TREBUSZ.co : 4;
    if (!c) return;
    const { osada, odcinek } = c;
    g.material -= TREBUSZ.koszt;
    if (s.czas - osada.ostrzal > 60) { s.mgla.opowiedz(osada.gracz, o, true); this.zglos('ostrzal', o, b, osada.id); }
    osada.ostrzal = s.czas;
    s.wojna.pole.pociski.push({ co: 'glaz', gracz: o.gracz, x: b.x, z: b.z, wys: 6, dx: odcinek.x, dz: odcinek.z });
  }
  /** Głaz doleciał. */
  private uderza(o: Osada, b: Budynek): void {
    const { s } = this, c = this.cel(o, b);
    if (!c) return;
    const { osada, odcinek } = c;
    osada.ostrzal = s.czas;
    if (odcinek.zycie <= 0) return;
    odcinek.zycie = Math.max(0, odcinek.zycie - TREBUSZ.mur);
    if (odcinek.zycie > 0) return;
    s.wojna.zawal(osada, odcinek); s.wersja++;
    s.zdarzenia.push({ typ: 'wojna', co: 'mur', kto: o.gracz, na: osada.gracz, miejsce: osada.id, brama: odcinek.brama || undefined, glaz: true, gdzie: { x: odcinek.x, z: odcinek.z } });
  }
}
