// Mgła wojny: co gracz teraz widzi, gdzie już był i co tam zobaczył. Liczy się w zasadach, a nie na ekranie,
// więc bot i człowiek wiedzą tyle samo, a rozkaz wobec miejsca, którego nikt nie odkrył, po prostu nie przejdzie.
import { N, type Punkt } from '../mapa/swiat';
import { opis } from './lokacje';
import type { Stan } from './stan';
import { WZROK } from './zasady';

/** Pole siatki ma cztery metry. */
export const OKO = 4;
export const OCZEK = N / OKO;
const nr = (x: number, z: number): number => Math.min(OCZEK - 1, Math.max(0, Math.floor(z / OKO))) * OCZEK + Math.min(OCZEK - 1, Math.max(0, Math.floor(x / OKO)));

export class Mgla {
  readonly widac: Uint8Array[]; readonly odkryte: Uint8Array[];
  /** Osady i budynki rywala, które ten gracz widział na własne oczy. */
  readonly poznane: Set<number>[];
  /** Rośnie po każdym przeliczeniu; po nim ekran poznaje, że trzeba narysować mgłę od nowa. */
  wersja = 0;
  constructor(private readonly s: Stan) {
    this.widac = s.gracze.map(() => new Uint8Array(OCZEK * OCZEK)); this.odkryte = s.gracze.map(() => new Uint8Array(OCZEK * OCZEK));
    this.poznane = s.gracze.map(() => new Set<number>());
  }
  widzi(g: number, p: Punkt): boolean { return this.widac[g][nr(p.x, p.z)] === 1; }
  odkryl(g: number, p: Punkt): boolean { return this.odkryte[g][nr(p.x, p.z)] === 1; }
  /** Czy gracz wie, że ta osada albo ten budynek tu stoi. */
  zna(g: number, co: { id: number }): boolean { return this.poznane[g].has(co.id); }
  /** Jaką część mapy gracz już odkrył. */
  czesc(g: number): number { let n = 0; for (const v of this.odkryte[g]) n += v; return n / this.odkryte[g].length; }
  /** Odsłania miejsce na zawsze, na przykład to, w którym zbiera się boss. */
  odslon(g: number, p: Punkt, r: number): void { this.kolo(this.odkryte[g], p, r); this.wersja++; }

  /** Zapiski ze zdobytego dworu: gdzie leżą pozostałe osady pokonanego. Zwraca, ile z nich było nowych. */
  zdradz(g: number, czyje: number): number {
    let n = 0;
    for (const o of this.s.osady) if (o.gracz === czyje && !this.poznane[g].has(o.id)) { this.poznane[g].add(o.id); this.odslon(g, o, 14); n++; }
    return n;
  }

  /** Podróżni w karczmie: gdzie leży miejsce, którego gracz jeszcze nie zna. */
  opowiedz(g: number, p: Punkt & { id: number }, osada: boolean): void { if (osada) this.poznane[g].add(p.id); this.odslon(g, p, osada ? 14 : 9); }

  private kolo(pole: Uint8Array, p: Punkt, r: number): void {
    const od = (v: number) => Math.max(0, Math.floor((v - r) / OKO)), po = (v: number) => Math.min(OCZEK - 1, Math.floor((v + r) / OKO));
    for (let b = od(p.z); b <= po(p.z); b++) for (let a = od(p.x); a <= po(p.x); a++) { const x = (a + 0.5) * OKO - p.x, z = (b + 0.5) * OKO - p.z; if (x * x + z * z <= r * r) pole[b * OCZEK + a] = 1; }
  }
  /** Przelicza, co widać. Wyższy taras widzi dalej. */
  przelicz(): void {
    const { s } = this;
    this.wersja++;
    for (const { id: g } of s.gracze) {
      const w = this.widac[g].fill(0), patrz = (p: Punkt, r: number) => this.kolo(w, p, r * (1 + WZROK.wyzej * s.teren.poziom(p.x, p.z)));
      for (const o of s.osadyGracza(g)) patrz(o, WZROK.osada[o.poziom]);
      for (const b of s.budynki) if (b.rodzaj === 'wieza' && !b.budowa && s.osada(b.osada).gracz === g) patrz(b, WZROK.wieza);
      for (const q of s.wojna.pole.roty) if (q.gracz === g && q.ludzie.length) patrz(q.ludzie[0], WZROK.oddzial);
      for (const q of s.kraina.oddzialy) if (q.gracz === g) patrz(s.kraina.gdzie(q), WZROK.ludzie);
      for (const q of s.wyprawy) if (q.gracz === g) patrz(s.kraina.gdzie(q), WZROK.ludzie);
      for (const l of s.kraina.lokacje) {
        if (l.zaloga?.gracz === g) patrz(l, l.typ === 'straznica' && l.budowa === 0 ? WZROK.straznica : WZROK.zaloga);
        else if (opis(l).rodzaj === 'lud' && s.ludy.lud(l.id)?.sojusznik === g) patrz(l, WZROK.zaloga);
      }
      const od = this.odkryte[g], zna = this.poznane[g];
      for (let i = 0; i < w.length; i++) if (w[i]) od[i] = 1;
      for (const o of s.osady) if (o.gracz !== g && !zna.has(o.id) && this.widzi(g, o)) zna.add(o.id);
      // Kto zobaczy choć jeden dom, ten wie już, że stoi tu osada
      for (const b of s.budynki) if (!zna.has(b.id) && s.osada(b.osada).gracz !== g && this.widzi(g, b)) { zna.add(b.id); zna.add(b.osada); }
    }
  }
}
