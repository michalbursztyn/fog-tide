// Pożary na mapie: płomienie, dym, iskry i woda z wiader. Czyta tylko Stan, niczego nie rozstrzyga.
import type { Punkt } from '../mapa/swiat';
import { hash } from '../mapa/szum';
import { obrysBudynku } from './obrys';
import type { Budynek, Stan } from './stan';
import type { Rysuj } from './widokKrainy';
import type { Rodzaj } from './zasady';

/** Jak wysoko nad ziemią jest dach: tam płonie najmocniej. */
const DACH: Partial<Record<Rodzaj, number>> = { chata: 3, mlyn: 5.4, spichlerz: 4.6, karczma: 4.4, warsztat: 3, koszary: 3, drwal: 2.4, przystan: 2.4, targ: 2.2, browar: 4, cegielnia: 4.6, platnerz: 3.8, kuchnia: 2.7, plac: 1.4, jarmark: 2.4, gosciniec: 3.8, psiarnia: 2.8, zagroda: 2.9, szyb: 4.6, smolarnia: 2.2, klatki: 3, trebusz: 3, kantor: 3.2, wrota: 3.4 };

export class WidokOgnia {
  private czas = 0;
  constructor(private readonly s: Stan, private readonly rysuj: Rysuj) {}

  /** `wys` podaje, na jakiej wysokości stoi model budynku. */
  klatka(dt: number, widok: number, widzi: (p: Punkt) => boolean, wys: (b: Budynek) => number | undefined): void {
    this.czas += dt;
    const blisko = widok < 230;
    for (const b of this.s.budynki) {
      if (!(b.ogien || (b.spalone && b.budowa)) || !widzi(b)) continue;
      const y = wys(b) ?? this.s.teren.podNogami(b.x, b.z);
      if (!b.ogien) { if (blisko && b.spalone) this.tli(b, y); continue; }
      if (blisko) this.plomienie(b, y);
      this.dym(b, y, blisko ? 1 : 1 + (widok - 230) / 260);
    }
  }
  private plomienie(b: Budynek, y: number): void {
    const q = obrysBudynku(b), c = Math.cos(q.kat), k = Math.sin(q.kat), rola = b.rodzaj === 'pole', dach = DACH[b.rodzaj] ?? 2.8, n = rola ? 20 : 14, t = this.czas;
    for (let i = 0; i < n; i++) {
      // Ogień zaczyna się w jednym miejscu i z czasem obejmuje wszystko
      const prog = i / n, sila = Math.min(1, Math.max(0, (b.ogien - prog * 0.8) * 5));
      if (!sila) continue;
      const u = rola ? (((i * 7) % 5) / 4 - 0.5) * 1.75 : (hash(i, b.id, 21) - 0.5) * (i % 3 === 2 ? 1.7 : 1.15), w = rola ? (Math.floor(((i * 7) % n) / 5) / 3 - 0.5) * 1.7 : (hash(i, b.id, 22) - 0.5) * (i % 3 === 2 ? 1.7 : 1.15);
      const X = b.x + u * q.a * c - w * q.b * k, Z = b.z + u * q.a * k + w * q.b * c, drga = 1 + Math.sin(t * 9.3 + i * 2.1) * 0.16 + Math.sin(t * 17 + i * 5.3) * 0.12;
      // Na dachu tym wyżej, im bliżej kalenicy; co trzeci płomień liże ścianę od dołu
      const h = rola ? 0.1 : i % 3 === 2 ? 0.3 + hash(i, 3, b.id) * 1.2 : dach * (0.94 - Math.max(Math.abs(u), Math.abs(w)) * 0.5) - b.spalone * dach * 0.35;
      this.rysuj('plomien', X, y + h, Z, i * 1.9 + Math.sin(t * 3.1 + i) * 0.7, (rola ? 1.15 : 1.75) * (0.75 + hash(i, b.id, 23) * 0.5) * drga * sila, undefined, 1, Math.sin(t * 2.3 + i) * 0.16 - 0.1);
    }
    for (let i = 0; i < 6; i++) {
      const p = (t * 0.55 + hash(i, b.id, 24)) % 1, a = hash(i, Math.floor(t * 0.55 + hash(i, b.id, 24)), 25) * 6.283, r = 0.6 + p * 1.8;
      this.rysuj('plomien', b.x + Math.cos(a) * r + p * p * 2, y + (rola ? 0.8 : dach) + p * 5.5, b.z + Math.sin(a) * r, a, 0.16 * (1 - p) * b.ogien);
    }
    // Tam, gdzie leją wodę, bucha para
    if (b.gasi) for (let i = 0; i < 6; i++) { const p = (t * 0.7 + i / 6) % 1, a = i * 1.05 + b.id; this.rysuj('kopec', b.x + Math.cos(a) * q.a * 0.75, y + 0.3 + p * 3, b.z + Math.sin(a) * q.b * 0.75, i, (0.35 + p * 0.9) * (1 - p * 0.6), '#7f98a6'); }
  }
  private dym(b: Budynek, y: number, k: number): void {
    const rola = b.rodzaj === 'pole', dach = rola ? 0.8 : DACH[b.rodzaj] ?? 2.8, n = rola ? 10 : 15, L = (rola ? 10 : 15) * Math.sqrt(k);
    for (let i = 0; i < n; i++) {
      const p = (this.czas * 0.13 + i / n + hash(b.id, 4, 26)) % 1, a = hash(i, b.id, 27) * 6.283, r = (rola ? 1.7 : 0.9) * (1 - p * 0.4);
      this.rysuj('kopec', b.x + Math.cos(a) * r + p * p * 5.5 + Math.sin(p * 9 + i) * 0.3, y + dach + p * L, b.z + Math.sin(a) * r + p * 1.6, i + p * 1.5, (0.12 + Math.sqrt(p) * (rola ? 1.75 : 2.35)) * k * (0.35 + b.ogien * 0.65), '#4a443f', 0.32 + p * 0.95);
    }
  }
  /** Pogorzelisko jeszcze chwilę się tli. */
  private tli(b: Budynek, y: number): void {
    for (let i = 0; i < 3; i++) { const p = (this.czas * 0.2 + i / 3 + b.id * 0.17) % 1, a = i * 2.1 + b.id; this.rysuj('kopec', b.x + Math.cos(a) * 0.9 + p * 0.8, y + 0.4 + p * 3.4, b.z + Math.sin(a) * 0.9, i, (0.3 + p * 0.6) * (1 - p * 0.5), '#4a443f', 0.6 + p * 0.6); }
  }
  /** Woda z wiadra leci łukiem w ogień. */
  woda(x: number, z: number, b: Budynek, nr: number): void {
    const t = (this.czas * 0.9 + nr * 0.37) % 1.5, y = this.s.teren.podNogami(x, z);
    if (t > 0.6) return;
    const d = Math.min(3.2, Math.hypot(b.x - x, b.z - z)), a = Math.atan2(b.z - z, b.x - x);
    for (let i = 0; i < 6; i++) { const p = Math.min(1, Math.max(0, t / 0.6 - i * 0.05)), s = (i - 2.5) * 0.09 * p; this.rysuj('klab', x + Math.cos(a) * (0.5 + d * p) - Math.sin(a) * s, y + 1.2 + 4 * p * (1 - p) * 0.9 - p * 0.7, z + Math.sin(a) * (0.5 + d * p) + Math.cos(a) * s, i, 0.11 + p * 0.05, '#9ec4d2', 1.1); }
  }
}
