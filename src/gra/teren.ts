// Pytania, które gra zadaje mapie: czy tu równo, ile drzew, gdzie skała, którędy dojść.
import { atan2, cos, hypot, sin } from '../mapa/liczby';
import { G, Kolejka, N, lin, pole, type Punkt, type Swiat } from '../mapa/swiat';
import type { Rozsyp } from '../mapa/rozsyp';
import { noise } from '../mapa/szum';
import { odObrysu, type Obrys } from './obrys';
import { MOST } from './zasady';

/** Te rodzaje roślin liczą się drwalowi jako drzewo. */
export const DRZEWA = new Set([
  'brzoza', 'grusza', 'wierzba', 'swierk', 'sosna', 'olcha', 'wierzbaChora', 'spruchnialy',
  'krzywaSosna', 'modrzew', 'limba', 'zgliszcze', 'akacja', 'dab', 'jablon',
]);
const KOSZYK = 8;
/** Najtańszy krok kosztuje 0,7, a najdroższy niecałe 8. Pola o koszcie w tym samym progu nie skracają sobie drogi nawzajem, więc nie trzeba ich układać po kolei. */
const PROG = 0.7;
const PROGOW = 16;
const KOSZY = N / KOSZYK;

/** Schody na skalnej ścianie: od dolnego do górnego końca. Most to takie same schody, tylko szersze i od brzegu do brzegu. */
export interface Schody { dol: Punkt; gora: Punkt; yDol: number; yGora: number; dlugosc: number; kat: number; most?: boolean }

/** Koszt dojścia z jednego miejsca do każdego pola i poprzednie pole na drodze. */
export interface Dojscia { koszt: Float64Array; skad: Int32Array; start: number }

export class Teren {
  readonly drzewa: Punkt[];
  private readonly kosze: number[][] = Array.from({ length: KOSZY * KOSZY }, () => []);
  private readonly wysokosc = new Float32Array(N * N);
  /** To samo razem ze schodami: szukanie drogi pyta o to miliony razy. */
  private readonly stopy = new Float64Array(N * N);
  /** Numer krainy, po której da się chodzić bez przerwy; liczony od nowa dopiero, gdy ktoś o niego zapyta po zmianie schodów. */
  private readonly kraina = new Int32Array(N * N);
  private krainyStare = true;
  private readonly kolejka = new Kolejka();
  private readonly progi: number[][] = Array.from({ length: PROGOW }, () => []);
  private readonly przejrzane = new Float64Array(N * N);
  private readonly trud = new Float32Array(N * N);
  /** Gdzie da się przejść: teren mapy i postawione schody. */
  readonly chodliwe: Uint8Array;
  private readonly naSchodach = new Map<number, Schody>();
  /** Trud pól pod mostami, zanim ktoś je przerzucił przez rzekę. */
  private readonly podMostem = new Map<number, number>();
  /**
   * Po czym chodzi wojsko: po tym samym, co wszyscy, a zimą także po lodzie; wiosną nie wejdzie w zalany bród. Drogi
   * ludzi i wozów o porze roku nie wiedzą, bo lód by je co chwilę zmieniał: na nich woda to sprawa przewoźników.
   */
  private readonly wojsku = { chodliwe: new Uint8Array(N * N), stopy: new Float64Array(N * N), trud: new Float32Array(N * N) };
  private lod = false;
  private zalane: Uint8Array | null = null;
  /** Pola, na których zimą jest lód, i te, na które da się wtedy wejść. */
  private readonly mokre: number[] = [];
  private zamarza: Uint8Array | null = null;
  /** Bruk gościńców każdego gracza: jego wojsko chętnie nadkłada nim drogi. */
  private readonly bruk: (Uint8Array | null)[] = [];

  constructor(readonly swiat: Swiat, sztuki: Rozsyp['sztuki']) {
    this.chodliwe = swiat.chodliwe.slice();
    this.drzewa = [...sztuki].flatMap(([id, lista]) => (DRZEWA.has(id) ? lista.map(({ x, z }) => ({ x, z })) : []));
    this.drzewa.forEach((d, i) => this.kosze[((d.z / KOSZYK) | 0) * KOSZY + ((d.x / KOSZYK) | 0)].push(i));
    for (let z = 0; z < N; z++) {
      for (let x = 0; x < N; x++) {
        const i = z * N + x;
        this.stopy[i] = this.wysokosc[i] = swiat.wys(x + 0.5, z + 0.5);
        this.trud[i] = 1 + noise(x / 6, z / 6, swiat.seed + 99) * 0.4 + (this.woda(x + 0.5, z + 0.5) > 0 ? 1.6 : 0) + (swiat.krawedz[i] < 2.5 ? 0.3 : 0) - Math.min(0.3, swiat.szlak[i] * 0.3);
        if (this.woda(x + 0.5, z + 0.5) > 0) this.mokre.push(i);
      }
    }
    this.dlaWojska();
  }
  /** Lustro wody w tym miejscu; bez wody dużo poniżej ziemi. */
  lustro(x: number, z: number): number { return lin(this.swiat.wodaH, x * 2, z * 2, G, 0); }
  /** Zmiana pory roku: zamarznięta rzeka i zalane brody. */
  ustawWode(lod: boolean, zalane: Uint8Array | null): void { this.lod = lod; this.zalane = zalane; this.dlaWojska(); }
  get zamarznieta(): boolean { return this.lod; }
  private dlaWojska(): void {
    const { wojsku, lod, zalane, naSchodach } = this;
    wojsku.chodliwe.set(this.chodliwe); wojsku.stopy.set(this.stopy); wojsku.trud.set(this.trud); this.krainyStare = true;
    if (lod) {
      this.zamarza ??= this.gdzieLod();
      for (let i = 0; i < N * N; i++) if (this.zamarza[i]) wojsku.chodliwe[i] = 1;
      for (const i of this.mokre) if (!naSchodach.has(i)) { wojsku.stopy[i] = Math.max(this.wysokosc[i], this.lustro((i % N) + 0.5, ((i / N) | 0) + 0.5)); wojsku.trud[i] = Math.max(1, this.trud[i] - 1.6); }
    }
    if (zalane) for (let i = 0; i < N * N; i++) if (zalane[i] && !naSchodach.has(i)) wojsku.chodliwe[i] = 0;
  }
  /** Gdzie da się wejść dopiero zimą: lód jest równy, tylko wodospadu i skały nadal nikt nie przejdzie. */
  private gdzieLod(): Uint8Array {
    const out = new Uint8Array(N * N), y = (x: number, z: number) => Math.max(this.swiat.wys(x, z), this.lustro(x, z)), rusz = (i: number) => {
      const x = i % N, z = (i / N) | 0;
      if (out[i] || this.swiat.chodliwe[i] || x < 2 || z < 2 || x > N - 3 || z > N - 3) return;
      if (Math.max(Math.abs(y(x + 1.2, z + 0.5) - y(x - 0.2, z + 0.5)), Math.abs(y(x + 0.5, z + 1.2) - y(x + 0.5, z - 0.2))) / 1.4 < 0.92) out[i] = 1;
    };
    for (const i of this.mokre) for (const j of [i, i - 1, i + 1, i - N, i + N]) if (j >= 0 && j < N * N) rusz(j);
    return out;
  }

  poziom(x: number, z: number): number { return this.swiat.poziom[pole(x, z)]; }
  /** Najniższy i najwyższy punkt pod budynkiem; różnicę zakrywa podmurówka. */
  zakres(x: number, z: number, r: number): [number, number] {
    let min = 1e9, max = -1e9;
    for (let b = -r; b <= r; b += r / 3) {
      for (let a = -r; a <= r; a += r / 3) {
        if (hypot(a, b) > r * 1.05) continue;
        const y = this.swiat.wys(x + a, z + b);
        min = Math.min(min, y); max = Math.max(max, y);
      }
    }
    return [min, max];
  }

  /** Głębokość wody; ujemna albo zero, gdy sucho. */
  woda(x: number, z: number): number {
    const lustro = lin(this.swiat.wodaH, x * 2, z * 2, G, 0);
    return lustro > -50 ? lustro - this.swiat.wys(x, z) : -9;
  }

  /** Numery drzew w kole. */
  drzewaW(x: number, z: number, r: number): number[] {
    const out: number[] = [];
    const od = (v: number) => Math.max(0, ((v - r) / KOSZYK) | 0), po = (v: number) => Math.min(KOSZY - 1, ((v + r) / KOSZYK) | 0);
    for (let b = od(z); b <= po(z); b++) {
      for (let a = od(x); a <= po(x); a++) {
        for (const i of this.kosze[b * KOSZY + a]) if (hypot(this.drzewa[i].x - x, this.drzewa[i].z - z) <= r) out.push(i);
      }
    }
    return out;
  }

  /** Dlaczego nie da się postawić budynku o promieniu r; null, gdy się da. `brodzi` to głębokość wody, która nie przeszkadza. */
  przeszkoda(x: number, z: number, r: number, spadek: number, brodzi = 0): string | null {
    if (x < r + 2 || z < r + 2 || x > N - r - 2 || z > N - r - 2) return 'Za blisko krańca mapy';
    for (let b = -r; b <= r; b += r / 3) {
      for (let a = -r; a <= r; a += r / 3) if (hypot(a, b) <= r * 1.05 && this.woda(x + a, z + b) > (brodzi || -0.05)) return 'Za mokro';
    }
    const [min, max] = this.zakres(x, z, r);
    if (max - min > spadek) return 'Za stromo';
    const znak = this.swiat.znaki.find((p) => hypot(p.x - x, p.z - z) < Math.min(p.r, 9) + r);
    return znak ? 'Tego miejsca lepiej nie ruszać' : null;
  }

  /** To samo dla prostokąta, na którym stanie budynek: sprawdza tylko ziemię, która naprawdę znajdzie się pod nim. */
  przeszkodaPod(q: Obrys, spadek: number, brodzi = 0): string | null {
    const c = cos(q.kat), k = sin(q.kat), brzeg = Math.max(q.a, q.b) + 2;
    if (q.x < brzeg || q.z < brzeg || q.x > N - brzeg || q.z > N - brzeg) return 'Za blisko krańca mapy';
    let min = 1e9, max = -1e9;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      // Same rogi mogą wisieć: wyrównuje je podmurówka
      const u = ((q.a - 0.35) * i) / 3, w = ((q.b - 0.35) * j) / 3, x = q.x + u * c - w * k, z = q.z + u * k + w * c;
      if (this.woda(x, z) > (brodzi || -0.05)) return 'Za mokro';
      const y = this.swiat.wys(x, z);
      min = Math.min(min, y); max = Math.max(max, y);
    }
    if (max - min > spadek) return 'Za stromo';
    return this.swiat.znaki.some((p) => odObrysu(q, p.x, p.z) < Math.min(p.r, 9)) ? 'Tego miejsca lepiej nie ruszać' : null;
  }

  /** Najbliższe pole, po którym da się iść. */
  najblizsze(x: number, z: number, max = 9): number { return this.szukajPola(this.chodliwe, x, z, max); }
  /** Najbliższe pole, na którym o tej porze roku może stanąć żołnierz. */
  brzeg(x: number, z: number, max = 9): number { return this.szukajPola(this.wojsku.chodliwe, x, z, max); }
  private szukajPola(gdzie: Uint8Array, x: number, z: number, max: number): number {
    let best = -1, d0 = 1e9;
    for (let b = -max; b <= max; b++) {
      for (let a = -max; a <= max; a++) {
        const d = a * a + b * b, i = pole(x + a, z + b);
        if (d < d0 && gdzie[i]) { d0 = d; best = i; }
      }
    }
    return best;
  }

  /** Czy z jednego miejsca da się w ogóle dojść do drugiego. */
  polaczone(x0: number, z0: number, x1: number, z1: number): boolean {
    const a = this.brzeg(x0, z0), b = this.brzeg(x1, z1);
    return a >= 0 && b >= 0 && this.wKrainie(a) === this.wKrainie(b);
  }
  private wKrainie(i: number): number {
    if (this.krainyStare) {
      this.krainyStare = false; this.kraina.fill(0);
      const stos: number[] = [], { chodliwe, stopy } = this.wojsku;
      let nr = 0;
      for (let s = 0; s < N * N; s++) {
        if (this.kraina[s] || !chodliwe[s]) continue;
        this.kraina[s] = ++nr; stos.push(s);
        while (stos.length) {
          const p = stos.pop()!, px = p % N, pz = (p / N) | 0, h = stopy[p];
          for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
            const X = px + a, Z = pz + b, j = Z * N + X;
            if (X < 2 || Z < 2 || X > N - 3 || Z > N - 3 || this.kraina[j] || !chodliwe[j] || Math.abs(stopy[j] - h) > 1.7) continue;
            this.kraina[j] = nr; stos.push(j);
          }
        }
      }
    }
    return this.kraina[i];
  }
  /** Wysokość pod stopami idącego człowieka. */
  podNogami(x: number, z: number): number {
    const s = this.naSchodach.get(pole(x, z)), y = this.lod ? Math.max(this.swiat.wys(x, z), this.lustro(x, z)) : this.swiat.wys(x, z);
    return s ? Math.max(y, stopien(s, x, z)) : y;
  }

  /** Schody najbliżej wskazanego miejsca albo powód, dla którego nie da się ich tu postawić. */
  schody(x: number, z: number): Schody | string {
    const { sdf, wys } = this.swiat;
    let k = 0, d = 6;
    for (let q = 1; q <= 4; q++) { const v = Math.abs(lin(sdf[q], x, z)); if (v < d) { d = v; k = q; } }
    if (!k) return 'Schody stawia się na skalnej ścianie';
    // Prostopadle do krawędzi, w stronę wyższego tarasu
    let nx = lin(sdf[k], x + 1.5, z) - lin(sdf[k], x - 1.5, z), nz = lin(sdf[k], x, z + 1.5) - lin(sdf[k], x, z - 1.5);
    const l = hypot(nx, nz) || 1, od = lin(sdf[k], x, z);
    nx /= l; nz /= l;
    const na = (t: number): Punkt => ({ x: x + nx * (t - od), z: z + nz * (t - od) }), y = (t: number) => { const p = na(t); return wys(p.x, p.z); };
    let tg = -2.5;
    while (tg < 5 && !(Math.abs(y(tg + 1) - y(tg)) < 0.5 && y(tg) - y(-4) > 2)) tg += 0.25;
    if (tg >= 5) return 'Tu nie ma na co wchodzić';
    tg += 0.7;
    let td = tg - 2;
    while (td > tg - 11 && tg - td < (y(tg) - y(td)) * 0.95) td -= 0.25;
    const gora = na(tg), dol = na(td), yGora = y(tg), yDol = y(td);
    if (yGora - yDol < 2) return 'Tu nie ma na co wchodzić';
    if (yGora - yDol > 9.5 || td <= tg - 11) return 'Za wysoka ściana';
    if (Math.min(dol.x, dol.z, gora.x, gora.z) < 4 || Math.max(dol.x, dol.z, gora.x, gora.z) > N - 4) return 'Za blisko krańca mapy';
    if (this.woda(dol.x, dol.z) > 0.2) return 'Za mokro';
    if (this.najblizsze(dol.x, dol.z, 1) < 0 || this.najblizsze(gora.x, gora.z, 1) < 0) return 'Za stromo';
    return { dol, gora, yDol, yGora, dlugosc: tg - td, kat: atan2(nz, nx) };
  }
  /** Most przez rzekę najbliżej wskazanego miejsca, od brzegu do brzegu, albo powód, dla którego nie da się go tu postawić. */
  most(x: number, z: number): Schody | string {
    const { nurt, wys } = this.swiat, n = nurt.length;
    let k = -1, d = 11;
    for (let i = 0; i < n; i++) { const l = hypot(nurt[i].x - x, nurt[i].z - z); if (l < d) { d = l; k = i; } }
    if (k < 0) return 'Most stawia się na rzece';
    const s = nurt[k], a = nurt[Math.max(0, k - 4)], b = nurt[Math.min(n - 1, k + 4)], l = hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l, lustro = lin(this.swiat.wodaH, s.x * 2, s.z * 2, G, 0);
    if (lustro < -50) return 'Most stawia się na rzece';
    // Brzeg jest tam, gdzie da się już wyjść z wody i pójść dalej
    const brzeg = (w: number): (Punkt & { t: number }) | null => {
      for (let t = 2; t <= MOST.najdluzszy; t += 0.5) {
        const p = { x: s.x + nx * t * w, z: s.z + nz * t * w }, q = { x: p.x + nx * 1.5 * w, z: p.z + nz * 1.5 * w };
        if (Math.min(q.x, q.z) < 4 || Math.max(q.x, q.z) > N - 4) return null;
        if (this.woda(p.x, p.z) < 0.03 && this.swiat.chodliwe[pole(p.x, p.z)] && this.swiat.chodliwe[pole(q.x, q.z)]) return { ...p, t };
      }
      return null;
    };
    const p = brzeg(1), q = brzeg(-1);
    if (!p || !q) return 'Brzeg jest tu za stromy';
    if (p.t + q.t > MOST.najdluzszy) return 'Rzeka jest tu za szeroka';
    const y = (r: Punkt) => Math.max(wys(r.x, r.z), lustro + 0.5), [dol, gora] = y(p) <= y(q) ? [p, q] : [q, p], yDol = y(dol), yGora = y(gora);
    if (yGora - yDol > 2.6 || yDol - wys(dol.x, dol.z) > 1.5) return 'Brzegi są tu na różnej wysokości';
    return { dol: { x: dol.x, z: dol.z }, gora: { x: gora.x, z: gora.z }, yDol, yGora, dlugosc: hypot(gora.x - dol.x, gora.z - dol.z), kat: atan2(gora.z - dol.z, gora.x - dol.x), most: true };
  }
  /** Czy idzie się tu przez wodę: po moście i po lodzie suchą nogą. */
  wBrod(x: number, z: number): boolean { return !this.lod && this.woda(x, z) > 0.15 && !this.naSchodach.has(pole(x, z)); }
  wybrukuj(g: number, m: Uint8Array | null): void { this.bruk[g] = m; }
  naBruku(g: number, x: number, z: number): boolean { const m = this.bruk[g]; return !!m && m[pole(x, z)] === 1; }
  /** Ustawia przejścia na nowo: teren mapy i wszystkie gotowe schody. */
  otworz(schody: Schody[]): void {
    this.chodliwe.set(this.swiat.chodliwe);
    for (const i of this.naSchodach.keys()) this.stopy[i] = this.wysokosc[i];
    for (const [i, t] of this.podMostem) this.trud[i] = t;
    this.naSchodach.clear(); this.podMostem.clear(); this.krainyStare = true;
    for (const s of schody) {
      const nx = cos(s.kat), nz = sin(s.kat);
      for (let t = -0.8; t <= s.dlugosc + 0.8; t += 0.3) {
        for (const b of s.most ? [-1.2, -0.6, 0, 0.6, 1.2] : [-0.6, 0, 0.6]) {
          const i = pole(s.dol.x + nx * t - nz * b, s.dol.z + nz * t + nx * b);
          if (s.most && !this.podMostem.has(i)) { this.podMostem.set(i, this.trud[i]); this.trud[i] = 0.8; }
          this.chodliwe[i] = 1; this.naSchodach.set(i, s); this.stopy[i] = stopien(s, (i % N) + 0.5, ((i / N) | 0) + 0.5);
        }
      }
    }
    this.dlaWojska();
  }

  /** Koszt dojścia stąd do każdego pola; z `dokad` tylko do pól, które są najwyżej tak daleko. */
  dojscia(x: number, z: number, dokad = Infinity): Dojscia { return this.odWielu([{ x, z }], dokad); }
  /** To samo z kilku miejsc naraz: liczy się droga od tego, z którego jest najbliżej. */
  odWielu(skadIda: Punkt[], dokad = Infinity): Dojscia {
    const koszt = new Float64Array(N * N).fill(Infinity), skad = new Int32Array(N * N).fill(-1);
    const starty = skadIda.map((p) => this.najblizsze(p.x, p.z)).filter((i) => i >= 0), start = starty[0] ?? -1, { stopy, chodliwe, trud, progi, przejrzane } = this, SKOS = hypot(1, 1);
    if (start < 0) return { koszt, skad, start };
    for (const p of progi) p.length = 0;
    przejrzane.fill(-1);
    for (const i of starty) { koszt[i] = 0; progi[0].push(i); }
    for (let nr = 0, czeka = starty.length; czeka && nr * PROG <= dokad; nr++) {
      const prog = progi[nr % PROGOW];
      for (let k = 0; k < prog.length; k++) {
        const i = prog[k], c = koszt[i];
        if (przejrzane[i] === c) continue;
        przejrzane[i] = c;
        const px = i % N, pz = (i / N) | 0, wi = stopy[i];
        for (let b = -1; b <= 1; b++) {
          const Z = pz + b;
          if (Z < 2 || Z > N - 3) continue;
          for (let a = -1; a <= 1; a++) {
            const X = px + a, j = Z * N + X;
            if (!chodliwe[j] || X < 2 || X > N - 3) continue;
            const skok = Math.abs(stopy[j] - wi);
            if (skok > 1.7) continue; // na schody wchodzi się końcami, nie z boku
            const g = c + (a && b ? SKOS : 1) * (trud[j] + skok * 1.2);
            if (g < koszt[j]) { koszt[j] = g; skad[j] = i; progi[Math.floor(g / PROG) % PROGOW].push(j); czeka++; }
          }
        }
      }
      czeka -= prog.length; prog.length = 0;
    }
    return { koszt, skad, start };
  }

  // ───────── Wojsko w polu ─────────
  /** Gdzie stoją budynki: żołnierze je obchodzą, ale nikt przez nie nie utknie, bo tylko podnoszą koszt drogi. */
  private readonly dom = new Uint8Array(N * N);
  zabuduj(kola: { x: number; z: number; r: number }[], obrysy: Obrys[]): void {
    this.dom.fill(0);
    for (const q of obrysy) { const r = Math.ceil(hypot(q.a, q.b)); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const i = pole(q.x + a, q.z + b); if (!odObrysu(q, (i % N) + 0.5, ((i / N) | 0) + 0.5)) this.dom[i] = 1; } }
    for (const k of kola) for (let b = -Math.ceil(k.r); b <= k.r; b++) for (let a = -Math.ceil(k.r); a <= k.r; a++) if (hypot(a, b) <= k.r) this.dom[pole(k.x + a, k.z + b)] = 1;
  }
  zabudowane(x: number, z: number): boolean { return this.dom[pole(x, z)] === 1; }
  /** Mury osad na mapie: 0 nic, 1 mur, a 2 i więcej brama gracza o numerze mniejszym o dwa. */
  private readonly plot = new Uint8Array(N * N);
  ogrodz(mury: { i: number; co: number }[]): void { this.plot.fill(0); for (const m of mury) this.plot[m.i] = m.co; }
  /** Czy da się zrobić krok z jednego punktu do drugiego: bez skakania z tarasu na taras. Z `ladem` pora roku się nie liczy. */
  przejdzie(x0: number, z0: number, x1: number, z1: number, ladem = false): boolean {
    const i = pole(x0, z0), j = pole(x1, z1), gdzie = ladem ? this.chodliwe : this.wojsku.chodliwe, y = ladem ? this.stopy : this.wojsku.stopy;
    return i === j || (gdzie[j] === 1 && Math.abs(y[j] - y[i]) <= 1.7);
  }
  /** Czy da się dojść w linii prostej. */
  prosto(x0: number, z0: number, x1: number, z1: number, ladem = false): boolean {
    const d = hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.7));
    let x = x0, z = z0;
    for (let k = 1; k <= n; k++) {
      const a = x0 + ((x1 - x0) * k) / n, b = z0 + ((z1 - z0) * k) / n;
      if (!this.przejdzie(x, z, a, b, ladem)) return false;
      x = a; z = b;
    }
    return true;
  }
  private readonly kosztT = new Float64Array(N * N);
  private readonly skadT = new Int32Array(N * N);
  private readonly znakT = new Int32Array(N * N);
  private nrT = 0;
  /**
   * Droga z jednego punktu do drugiego; pusta, gdy nie da się dojść. Szuka od razu w stronę celu, więc jest dużo
   * szybsza niż `dojscia`, które liczą koszt do każdego pola mapy. Mury obchodzi: przez swoje przechodzi bramą, przez
   * cudze wyłomem, a gdy wyłomu nie ma, prowadzi pod bramę. `omijaj` mówi, ile razy dłuższą drogę warto nadłożyć, żeby
   * nie iść przez cudzą osadę ani tuż pod jej murem.
   */
  trasa(x0: number, z0: number, x1: number, z1: number, gracz = -1, omijaj = 1): Punkt[] {
    const start = this.brzeg(x0, z0), cel = this.brzeg(x1, z1), { kosztT, skadT, znakT, dom, plot } = this, { stopy, chodliwe, trud } = this.wojsku, nr = ++this.nrT, brama = gracz + 2, bruk = this.bruk[gracz] ?? null;
    // Najpierw pytanie, czy w ogóle da się dojść: bez niego trzeba by przejrzeć całą krainę, żeby się dowiedzieć, że nie
    if (start < 0 || cel < 0 || this.wKrainie(start) !== this.wKrainie(cel)) return [];
    if (start === cel) return [{ x: x0, z: z0 }, { x: x1, z: z1 }];
    const cx = cel % N, cz = (cel / N) | 0, kol = this.kolejka;
    kol.n = 0;
    // Zwykłe pole kosztuje od 1 do 1,4, więc droga wychodzi najwyżej o parę kroków dłuższa od najkrótszej, a szuka się jej kilka razy szybciej
    const reszta = (x: number, z: number) => { const a = Math.abs(x - cx), b = Math.abs(z - cz); return (a > b ? a + b * 0.41421356 : b + a * 0.41421356); };
    kosztT[start] = 0; skadT[start] = -1; znakT[start] = nr;
    kol.push(reszta(start % N, (start / N) | 0), start);
    while (kol.n) {
      const i = kol.pop(), f = kol.koszt, px = i % N, pz = (i / N) | 0, c = kosztT[i];
      if (i === cel) break;
      if (f > c + reszta(px, pz) + 1e-9) continue;
      const wi = stopy[i];
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const X = px + a, Z = pz + b;
        if ((!a && !b) || X < 2 || Z < 2 || X > N - 3 || Z > N - 3) continue;
        const j = Z * N + X;
        if (!chodliwe[j]) continue;
        const skok = Math.abs(stopy[j] - wi);
        if (skok > 1.7) continue;
        const g = c + (a && b ? 1.41421356 : 1) * (trud[j] * (bruk && bruk[j] ? 0.74 : 1) + skok * 1.2 + (dom[j] ? 5 : 0) + (plot[j] ? (plot[j] === brama ? 0 : (plot[j] === 1 ? 45 : 25) * omijaj) : omijaj > 1 && (plot[j + 3] || plot[j - 3] || plot[j + 3 * N] || plot[j - 3 * N]) ? 3 : 0));
        if (znakT[j] !== nr || g < kosztT[j]) { znakT[j] = nr; kosztT[j] = g; skadT[j] = i; kol.push(g + reszta(X, Z), j); }
      }
    }
    if (znakT[cel] !== nr) return [];
    const surowa: Punkt[] = [];
    for (let i = cel; i >= 0; i = skadT[i]) surowa.push({ x: (i % N) + 0.5, z: ((i / N) | 0) + 0.5 });
    const out = wygladz(surowa.reverse());
    out[0] = { x: x0, z: z0 };
    if (chodliwe[pole(x1, z1)]) out[out.length - 1] = { x: x1, z: z1 };
    return out;
  }

  /** Wygładzona droga od początku dojść do celu; pusta, gdy nie da się dojść. */
  /** Z którego miejsca zaczyna się droga do tego pola. */
  poczatek(d: Dojscia, i: number): number { while (d.skad[i] >= 0) i = d.skad[i]; return i; }
  droga(d: Dojscia, x: number, z: number): Punkt[] {
    const cel = this.najblizsze(x, z);
    if (cel < 0 || !Number.isFinite(d.koszt[cel])) return [];
    const surowa: Punkt[] = [];
    for (let i = cel; i >= 0; i = d.skad[i]) surowa.push({ x: (i % N) + 0.5, z: ((i / N) | 0) + 0.5 });
    return wygladz(surowa.reverse());
  }
}

/** Zaokrągla zakręty drogi, która szła polami, i zostawia co drugi punkt. */
const wygladz = (surowa: Punkt[]): Punkt[] => surowa
  .map((_, i) => {
    const okno = surowa.slice(Math.max(0, i - 3), i + 4);
    return { x: okno.reduce((s, p) => s + p.x, 0) / okno.length, z: okno.reduce((s, p) => s + p.z, 0) / okno.length };
  })
  .filter((_, i, a) => i % 2 === 0 || i === a.length - 1);

/** Wysokość stopnia schodów w danym punkcie. */
function stopien(s: Schody, x: number, z: number): number {
  const t = ((x - s.dol.x) * cos(s.kat) + (z - s.dol.z) * sin(s.kat)) / s.dlugosc;
  return s.yDol + (s.yGora - s.yDol) * Math.min(1, Math.max(0, t));
}
/** Czy budynek stanąłby na schodach albo tuż przy nich, tak że nie dałoby się na nie wejść. */
export function schodyObok(s: Schody, q: Obrys): boolean {
  for (let t = 0; t <= s.dlugosc; t += 0.5) if (odObrysu(q, s.dol.x + cos(s.kat) * t, s.dol.z + sin(s.kat) * t) < 1.2) return true;
  return false;
}
/** Odległość punktu od odcinka schodów. */
export function odSchodow(s: Schody, x: number, z: number): number {
  const t = Math.min(s.dlugosc, Math.max(0, (x - s.dol.x) * cos(s.kat) + (z - s.dol.z) * sin(s.kat)));
  return hypot(x - s.dol.x - cos(s.kat) * t, z - s.dol.z - sin(s.kat) * t);
}

export const dlugosc = (d: Punkt[]) => d.reduce((s, p, i) => (i ? s + hypot(p.x - d[i - 1].x, p.z - d[i - 1].z) : 0), 0);
/** Punkt na drodze po przejściu danej odległości i kierunek marszu. */
export function naDrodze(d: Punkt[], ile: number): { x: number; z: number; kat: number } {
  let zostalo = Math.max(0, ile);
  for (let i = 1; i < d.length; i++) {
    const a = d[i - 1], b = d[i], l = hypot(b.x - a.x, b.z - a.z);
    if (zostalo <= l || i === d.length - 1) {
      const t = l ? Math.min(1, zostalo / l) : 0;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, kat: atan2(b.z - a.z, b.x - a.x) };
    }
    zostalo -= l;
  }
  return { x: d[0]?.x ?? 0, z: d[0]?.z ?? 0, kat: 0 };
}
