// Pokazuje to, co poza osadami: wyprawy, załogi, stada i ptaki. Niczego nie rozstrzyga, czyta tylko Stan.
import { KOSCI, LEGI, N, POPIEL, TOPIEL, pole, type Punkt } from '../mapa/swiat';
import { hash } from '../mapa/szum';
import { opis, type Lokacja, type Oddzial } from './lokacje';
import type { Zwierze } from './modeleLokacji';
import type { Stan } from './stan';
import { naDrodze } from './teren';
import type { TypLokacji } from './zasady';

/** Rysuje jedną figurkę: model, miejsce, wysokość, kierunek, skala, barwa. */
export type Rysuj = (co: string, x: number, y: number, z: number, kat: number, skala?: number, barwa?: string, jasnosc?: number) => void;

const GATUNEK: Partial<Record<TypLokacji, Zwierze>> = { sarny: 'sarna', tury: 'tur', tabun: 'kon' };
const SIERSC: Record<Zwierze, string[]> = { sarna: ['#8a6038', '#7a5231', '#94693f'], tur: ['#33291f', '#40301f', '#2a2320'], kon: ['#6b4a30', '#3d3029', '#8f7f69', '#7c5232'] };
const WYPAS = 7.5, W_ZAGRODZIE = 3, PLOCHLIWE = 8;
/** Jasne ptaki nad wodą, ciemne nad popiołem i kośćmi. */
const PIORA = (biom: number) => (biom === LEGI || biom === TOPIEL ? '#c4bfae' : biom === POPIEL || biom === KOSCI ? '#26211f' : '#574a3d');
const LOT = 15;

interface Sztuka { x: number; z: number; kat: number; cel: Punkt | null; czeka: number; pasie: boolean; sploszona: boolean; nr: number }
interface Klucz extends Punkt { ile: number; barwa: string; /** Sekundy od zerwania się do lotu; 0, gdy siedzą. */ lot: number; nr: number }

export class WidokKrainy {
  private readonly stada = new Map<number, Sztuka[]>();
  private readonly ptaki: Klucz[] = [];
  private czas = 0;

  constructor(private readonly s: Stan, private readonly rysuj: Rysuj, private readonly barwy: string[]) {
    const { swiat, chodliwe } = s.teren;
    for (let i = 0; i < 900 && this.ptaki.length < 46; i++) {
      const p = { x: 8 + hash(i, 1, swiat.seed + 77) * (N - 16), z: 8 + hash(i, 2, swiat.seed + 77) * (N - 16) };
      if (!chodliwe[pole(p.x, p.z)] || swiat.krawedz[pole(p.x, p.z)] < 3 || s.teren.woda(p.x, p.z) > 0) continue;
      if (swiat.starty.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 34) || this.ptaki.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 24)) continue;
      this.ptaki.push({ ...p, ile: 4 + Math.floor(hash(i, 3, swiat.seed) * 4), barwa: PIORA(swiat.biomAt(p.x, p.z)), lot: 0, nr: i });
    }
  }

  klatka(dt: number, reszta: number, blisko: boolean): void {
    this.czas += dt;
    const idacy = this.oddzialy(reszta, blisko);
    for (const w of this.s.wyprawy) idacy.push(naDrodze(w.droga, w.przeszla));
    for (const l of this.s.kraina.lokacje) { this.zaloga(l, blisko); if (GATUNEK[l.typ]) this.stado(l, dt, idacy, blisko); }
    this.woly(blisko);
    for (const k of this.ptaki) this.lot(k, dt, idacy, blisko);
  }

  // ───────── Ludzie ─────────
  private czlowiek(fach: string, x: number, z: number, kat: number, gracz: number, krok: number, konno = false): void {
    const y = this.s.teren.podNogami(x, z);
    if (konno) this.rysuj('kon', x, y + krok, z, kat, 1.05, SIERSC.kon[gracz]);
    this.rysuj(fach, x, y + krok + (konno ? 1.05 : 0), z, kat, 1.15, this.barwy[gracz]);
  }
  /** Rysuje oddziały w drodze i na miejscu, zwraca pozycje ich czoła. */
  private oddzialy(reszta: number, blisko: boolean): Punkt[] {
    const { kraina } = this.s, out: Punkt[] = [];
    for (const q of kraina.oddzialy) {
      if (q.faza === 'praca') { const l = kraina.lokacja(q.lokacja)!; out.push(l); if (blisko) this.wkolo(l, q.ludzie, q.wojownicy, q.gracz, q.cel === 'poluj' ? WYPAS * 0.6 : opis(l).r + 0.4, 'osadnik'); continue; }
      const ile = q.przeszla + kraina.predkosc(q.gracz) * reszta, czolo = naDrodze(q.droga, ile);
      out.push(czolo);
      if (blisko) this.kolumna(q, ile, czolo);
    }
    return out;
  }
  private kolumna(q: Oddzial, ile: number, czolo: ReturnType<typeof naDrodze>): void {
    const konno = this.s.kraina.ma(q.gracz, 'konie'), { podNogami } = this.s.teren, towar = q.lup.material || q.lup.zywnosc || q.wiezie;
    if (towar) this.rysuj('woz', czolo.x, podNogami.call(this.s.teren, czolo.x, czolo.z), czolo.z, czolo.kat, 1.05, this.barwy[q.gracz]);
    const razem = q.wojownicy + q.ludzie + (q.lup.ludzie ?? 0);
    for (let i = 0; i < razem; i++) {
      const p = naDrodze(q.droga, Math.max(0, ile - (towar ? 3.2 : 0) - Math.floor(i / 2) * (konno ? 2.4 : 1.3))), b = (i % 2 ? 0.6 : -0.6) * (razem > 1 ? 1 : 0) + (hash(i, q.id, 4) - 0.5) * 0.4;
      const fach = i < q.wojownicy ? 'wojownik' : i < q.wojownicy + q.ludzie ? 'osadnik' : 'wolny';
      this.czlowiek(fach, p.x - Math.sin(p.kat) * b, p.z + Math.cos(p.kat) * b, p.kat, q.gracz, Math.abs(Math.sin(ile * 4 + i)) * 0.12, konno);
    }
  }
  /** Ludzie krzątają się dookoła miejsca: chodzą po łuku tam i z powrotem. */
  private wkolo(l: Punkt, ludzie: number, wojownicy: number, gracz: number, r: number, fach: string): void {
    const n = ludzie + wojownicy;
    for (let i = 0; i < n; i++) {
      const faza = this.czas * 0.32 + i * 1.9, kat = 1.9 + ((i + 0.5) / n - 0.5) * 4.2 + Math.sin(faza) * 0.4, k = 1 + Math.sin(i * 5.1) * 0.1, x = l.x + Math.cos(kat) * r * k, z = l.z + Math.sin(kat) * r * k;
      if (this.s.teren.chodliwe[pole(x, z)] || Math.abs(this.s.teren.podNogami(x, z) - this.s.teren.podNogami(l.x, l.z)) < 2) this.czlowiek(i < wojownicy ? 'wojownik' : fach, x, z, kat + (Math.cos(faza) > 0 ? Math.PI / 2 : -Math.PI / 2), gracz, Math.abs(Math.sin(this.czas * 5 + i)) * 0.09 * Math.abs(Math.cos(faza)));
    }
  }
  private zaloga(l: Lokacja, blisko: boolean): void {
    if (!blisko) return;
    if (l.zaloga) this.wkolo(l, l.zaloga.ludzie, l.zaloga.wojownicy, l.zaloga.gracz, opis(l).r + 0.7, 'rzemieslnik');
    else if (l.typ === 'tulacze' && !l.pusta) for (let i = 0; i < 3; i++) { const a = 1.2 + i * 1.7, x = l.x + Math.cos(a) * 2, z = l.z + Math.sin(a) * 2; this.rysuj('wolny', x, this.s.teren.podNogami(x, z), z, a + Math.PI, 1.15); }
  }
  /** Woły ciągną pług po polach właściciela. */
  private woly(blisko: boolean): void {
    if (!blisko) return;
    for (const b of this.s.budynki) {
      const o = this.s.osada(b.osada);
      if (b.rodzaj !== 'pole' || b.budowa || !b.pracuje || !this.s.kraina.ma(o.gracz, 'woly')) continue;
      const t = this.czas * 0.16 + b.id * 0.37, u = Math.sin(t) * 2.4, w = -1.6 + Math.floor((((t / Math.PI) % 5) + 5) % 5) * 0.8, c = Math.cos(b.obrot), k = Math.sin(b.obrot), x = b.x + u * c - w * k, z = b.z + u * k + w * c;
      this.rysuj('turPasie', x, Math.max(this.s.teren.podNogami(x, z), this.s.teren.podNogami(b.x, b.z)) + 0.12, z, b.obrot + (Math.cos(t) > 0 ? 0 : Math.PI), 0.78, '#8a765c');
    }
  }

  // ───────── Zwierzęta ─────────
  private stado(l: Lokacja, dt: number, idacy: Punkt[], blisko: boolean): void {
    const gat = GATUNEK[l.typ]!, dom = l.budowa !== null, r = dom ? W_ZAGRODZIE : WYPAS, lista = this.stada.get(l.id) ?? this.stada.set(l.id, []).get(l.id)!;
    while (lista.length > l.sztuk) lista.pop();
    while (lista.length < l.sztuk) { const i = lista.length, nr = l.id * 20 + i, a = i * 2.4 + l.id, p = [1, 0.7, 0.4, 0].map((k) => { const d = Math.sqrt((i + 0.5) / 6) * r * k; return this.ziemia({ x: l.x + Math.cos(a) * d, z: l.z + Math.sin(a) * d }); }).find(Boolean) ?? l; lista.push({ x: p.x, z: p.z, kat: hash(nr, 1, 9) * 6.283, cel: null, czeka: hash(nr, 3, 9) * 6, pasie: hash(nr, 4, 9) < 0.6, sploszona: false, nr }); }
    for (const q of lista) {
      // Oswojone wracają do zagrody od razu
      if (dom && !q.cel && Math.hypot(q.x - l.x, q.z - l.z) > r + 1) q.czeka = 0;
      const wrog = dom ? undefined : idacy.find((p) => Math.hypot(p.x - q.x, p.z - q.z) < PLOCHLIWE);
      if (wrog && !q.sploszona) { const a = Math.atan2(q.z - wrog.z, q.x - wrog.x) + (hash(q.nr, 5, 9) - 0.5); q.cel = this.ziemia({ x: q.x + Math.cos(a) * 9, z: q.z + Math.sin(a) * 9 }) ?? q.cel; q.sploszona = !!q.cel; }
      if (q.cel) {
        const dx = q.cel.x - q.x, dz = q.cel.z - q.z, d = Math.hypot(dx, dz), v = (q.sploszona ? 5.2 : 0.9) * dt;
        q.kat = Math.atan2(dz, dx);
        if (d <= v) { q.cel = null; q.czeka = 2 + hash(q.nr, Math.floor(this.czas), 6) * 7; q.pasie = hash(q.nr, Math.floor(this.czas), 7) < 0.7; q.sploszona = false; }
        else { q.x += (dx / d) * v; q.z += (dz / d) * v; }
      } else if ((q.czeka -= dt) <= 0) {
        const a = hash(q.nr, Math.floor(this.czas * 3), 8) * 6.283, d = Math.sqrt(hash(q.nr, Math.floor(this.czas * 3), 10)) * r, p = { x: l.x + Math.cos(a) * d + (dom ? 0.9 : 0), z: l.z + Math.sin(a) * d };
        q.cel = lista.some((i) => i !== q && Math.hypot((i.cel ?? i).x - p.x, (i.cel ?? i).z - p.z) < 2) ? null : this.ziemia(p); q.czeka = q.cel ? 1 : 0.3;
      }
      if (blisko) this.rysuj(q.cel || !q.pasie ? gat : `${gat}Pasie`, q.x, this.s.teren.podNogami(q.x, q.z) + (q.cel ? Math.abs(Math.sin(this.czas * (q.sploszona ? 13 : 5) + q.nr)) * (q.sploszona ? 0.28 : 0.07) : 0), q.z, q.kat, 1.1, SIERSC[gat][q.nr % SIERSC[gat].length]);
    }
  }
  private ziemia(p: Punkt): Punkt | null { return this.s.teren.chodliwe[pole(p.x, p.z)] && this.s.teren.woda(p.x, p.z) < 0.2 ? p : null; }
  /** Ptaki siedzą, dopóki nikt nie podejdzie. Zrywają się także przed ludźmi rywala, więc z daleka widać, że ktoś idzie. */
  private lot(k: Klucz, dt: number, idacy: Punkt[], blisko: boolean): void {
    const ktos = idacy.some((p) => Math.hypot(p.x - k.x, p.z - k.z) < 9);
    if (ktos && !k.lot) k.lot = 0.01;
    if (k.lot) { k.lot += dt; if (k.lot > LOT) k.lot = ktos ? LOT * 0.4 : 0; }
    if (!blisko) return;
    const ziemia = this.s.teren.podNogami(k.x, k.z), t = k.lot, wGorze = Math.min(1, t / 1.6, (LOT - t) / 2.5);
    for (let i = 0; i < k.ile; i++) {
      const a0 = i * 2.4 + k.nr, r0 = 0.7 + hash(i, k.nr, 3) * 1.9, sx = k.x + Math.cos(a0) * r0, sz = k.z + Math.sin(a0) * r0;
      if (!t) { const dziob = Math.sin(this.czas * 1.7 + i * 2.1 + k.nr); this.rysuj('ptakSiedzi', sx, this.s.teren.podNogami(sx, sz) + (dziob > 0.93 ? 0.1 : 0), sz, a0 + Math.floor(this.czas * 0.25 + i * 0.4) * 1.3, 1.25, k.barwa); continue; }
      const kat = a0 + t * (0.75 + hash(i, k.nr, 4) * 0.2), R = r0 + wGorze * (5 + hash(i, k.nr, 5) * 4), x = k.x + Math.cos(kat) * R, z = k.z + Math.sin(kat) * R;
      this.rysuj(Math.sin(this.czas * 15 + i * 1.3) > 0 ? 'ptakGora' : 'ptakDol', x, ziemia + wGorze * (8 + hash(i, k.nr, 6) * 4), z, kat + Math.PI / 2, 1.35, k.barwa);
    }
  }
}
