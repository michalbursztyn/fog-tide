// Podświetlona ziemia: gdzie stanie budynek i gdzie można założyć osadę. Kładzie się na terenie i ma wyraźny brzeg.
import * as THREE from 'three';
import { N } from '../mapa/swiat';
import type { Stan } from './stan';

type RGB = [number, number, number];
/** Kwadrat podświetlonej ziemi: `moc` od 0 do 1 mówi, jak dobre to miejsce. */
export interface Kafel { barwa: RGB; moc: number }
const barwa = (h: string): RGB => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const WOLNE = barwa('#a4cf5e'), PO_SCHODACH = barwa('#d9913c');

export class Podswietlenie {
  readonly siatka: THREE.Mesh;
  private readonly brzeg: THREE.Mesh;
  constructor(private readonly s: () => Stan) {
    const m = (depthTest: boolean) => { const q = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest, depthWrite: false, side: THREE.DoubleSide })); q.frustumCulled = false; q.userData.bezCienia = true; q.visible = false; return q; };
    this.siatka = m(true); this.siatka.renderOrder = 3; this.brzeg = m(false); this.brzeg.renderOrder = 4; this.siatka.add(this.brzeg);
  }
  czysc(): void { this.siatka.visible = this.brzeg.visible = false; }
  zwolnij(): void { for (const m of [this.siatka, this.brzeg]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }
  /** `kafel(i, j)` opisuje kwadrat o boku `bok`, którego róg leży w `x0 + i * bok`, `z0 + j * bok`. */
  rysuj(x0: number, z0: number, bok: number, ile: number, kafel: (i: number, j: number) => Kafel | null): void {
    const { wys } = this.s().teren.swiat, p: number[] = [], c: number[] = [], bp: number[] = [], bc: number[] = [], pole = Array.from({ length: ile * ile }, (_, n) => kafel(n % ile, Math.floor(n / ile)));
    const jest = (i: number, j: number) => i >= 0 && j >= 0 && i < ile && j < ile && !!pole[j * ile + i], gr = Math.min(0.5, bok * 0.14);
    for (let j = 0; j < ile; j++) for (let i = 0; i < ile; i++) {
      const k = pole[j * ile + i];
      if (!k) continue;
      const x = x0 + i * bok, z = z0 + j * bok, X = x + bok, Z = z + bok, y0 = wys((x + X) / 2, (z + Z) / 2);
      // Róg za krawędzią tarasu nie ciągnie kafla w przepaść
      const daj = (kol: number[], cc: number[], a: number, b: number, moc: number, h: number) => { kol.push(a, Math.max(y0 - 1.4, Math.min(y0 + 1.4, wys(Math.min(N - 1, Math.max(1, a)), Math.min(N - 1, Math.max(1, b))))) + h, b); cc.push(...k.barwa, moc); };
      const kw = (kol: number[], cc: number[], a: number, b: number, A: number, B: number, moc: number, h: number) => { for (const [q, w] of [[a, b], [a, B], [A, B], [a, b], [A, B], [A, b]]) daj(kol, cc, q, w, moc, h); };
      kw(p, c, x, z, X, Z, 0.08 + 0.26 * k.moc, 0.22);
      if (!jest(i - 1, j)) kw(bp, bc, x, z, x + gr, Z, 0.6, 0.3);
      if (!jest(i + 1, j)) kw(bp, bc, X - gr, z, X, Z, 0.6, 0.3);
      if (!jest(i, j - 1)) kw(bp, bc, x, z, X, z + gr, 0.6, 0.3);
      if (!jest(i, j + 1)) kw(bp, bc, x, Z - gr, X, Z, 0.6, 0.3);
    }
    for (const [m, v, k] of [[this.siatka, p, c], [this.brzeg, bp, bc]] as const) {
      m.geometry.dispose();
      const g = m.geometry = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(k, 4));
      m.visible = v.length > 0;
    }
  }
}

/** Bok kwadratu, którym przeszukuje się całą mapę pod nową osadę. */
export const KRATA = 4;
const KRAT = N / KRATA;
/** Cała mapa sprawdzona pod nową osadę. Liczy się po kawałku, żeby obraz nie przystawał, i potem sama się odświeża. */
export class MiejscaOsad {
  readonly wolne = new Uint8Array(KRAT * KRAT);
  /** To samo jako obrazek na małą mapę. */
  readonly obrazek = document.createElement('canvas');
  private nr = 0; private zmiana = true;
  constructor() { this.obrazek.width = this.obrazek.height = KRAT; }
  /** Zaczyna od nowa i od razu liczy całość. */
  odNowa(s: Stan, ja: number, osada: number): void { this.nr = 0; this.wolne.fill(0); this.zmiana = true; this.krok(s, ja, osada, KRAT * KRAT); }
  /** Sprawdza następny kawałek; `true`, gdy skończyła się cała mapa i coś jest inaczej niż poprzednio. */
  krok(s: Stan, ja: number, osada: number, ile = 160): boolean {
    const o = s.osada(osada);
    for (let k = 0; k < ile; k++) {
      const x = (this.nr % KRAT) * KRATA + KRATA / 2, z = Math.floor(this.nr / KRAT) * KRATA + KRATA / 2, w = Number(!s.czemuNieOsada(ja, x, z) && s.teren.polaczone(o.x, o.z + 7, x, z));
      if (w !== this.wolne[this.nr]) { this.wolne[this.nr] = w; this.zmiana = true; }
      if (++this.nr < KRAT * KRAT) continue;
      this.nr = 0;
      if (!this.zmiana) return false;
      this.zmiana = false; this.maluj();
      return true;
    }
    return false;
  }
  rysuj(p: Podswietlenie): void { p.rysuj(0, 0, KRATA, KRAT, (i, j) => (this.wolne[j * KRAT + i] ? { barwa: WOLNE, moc: 0.75 } : null)); }
  private maluj(): void {
    const k = this.obrazek.getContext('2d')!, d = k.createImageData(KRAT, KRAT);
    for (let i = 0; i < this.wolne.length; i++) if (this.wolne[i]) d.data.set([178, 224, 96, 150], i * 4);
    k.putImageData(d, 0, 0);
  }
}
