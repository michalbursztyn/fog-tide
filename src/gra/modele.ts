// Budynki, ludzie i wozy zbudowane kodem z prostych części. Przód każdego modelu to +x.
import { Bryla, LICO, hex, type V } from '../mapa/bryly';
import { T } from '../mapa/duszki';
import { dice, hash } from '../mapa/szum';
import type { Staw } from './modeleCialo';
import { BUDYNKI, type Kierunek, type Odnoga, type Rodzaj, type Ulepszenie } from './zasady';

export const razy = (c: V, k: number): V => [c[0] * k, c[1] * k, c[2] * k];
export const KOL = {
  belka: hex('#3b2c20'), deska: hex('#5d4630'), jasna: hex('#7b6142'), strzecha: hex('#7d6b3f'), slomka: hex('#9a8650'), gont: hex('#4a3930'),
  dachowka: hex('#6a3c2b'), kamien: hex('#5f5b52'), ciemnyKamien: hex('#45433e'), tynk: hex('#9a8c72'), plotno: hex('#a99c80'), zelazo: hex('#3c3f43'),
  ziemia: hex('#4a3b2a'), siersc: hex('#5b4230'), skora: hex('#b08a6a'), dziura: hex('#120e0b'),
};
/** Po barwie poznać, z czego jest ściana: jaśniejszy i ciemniejszy odcień to wciąż ten sam materiał. */
const MATERIALY: [V, number][] = [[KOL.kamien, LICO.kamien], [KOL.ciemnyKamien, LICO.kamien], [KOL.dachowka, LICO.dachowka], [KOL.gont, LICO.gont], [KOL.strzecha, LICO.strzecha], [KOL.slomka, LICO.strzecha], [KOL.belka, LICO.belka], [KOL.deska, LICO.belka], [KOL.jasna, LICO.belka], [KOL.tynk, LICO.tynk], [hex('#c3bcaa'), LICO.tynk]];
/** Dopisuje własne barwy innych plików do rozpoznawanych materiałów. */
export const materialy = (lico: number, ...barwy: V[]): void => { for (const b of barwy) MATERIALY.push([b, lico]); };
const lico = (k: V): number => { const s = k[0] + k[1] + k[2]; for (const [m, l] of MATERIALY) { const q = s / (m[0] + m[1] + m[2]); if (Math.abs(m[0] * q - k[0]) + Math.abs(m[1] * q - k[1]) < s * 0.0004) return l; } return LICO.gladkie; };
/** Okna i ogień: tryb świecący, mocniejszy nocą. */
const OKNO: V = [0.24, 0.115, 0.025];
export const OGIEN: V = [0.95, 0.3, 0.05], ZAR: V = [0.7, 0.14, 0.02];
/** Tkanina w kolorze gracza: biel mnożona przez jego barwę. */
export const GRACZ: V = [1, 1, 1];

export class Budowla extends Bryla {
  constructor(private readonly ziarno = 1) { super(); }
  /** W żywym ciele to, co powstanie w `co`, obraca się wokół stawu; w budynku stoi nieruchomo. */
  staw(_st: Staw, co: () => void): this { co(); return this; }
  czworo(a: V, b: V, c: V, d: V, kol: V, tryb = 0): this { const [l, q] = this.lico(a, b, d, kol, tryb); this.tri(a, b, c, kol, tryb, undefined, l, [q(a), q(b), q(c)]); this.tri(a, c, d, kol, tryb, undefined, l, [q(a), q(c), q(d)]); return this; }
  /** Z czego jest ściana i gdzie na niej leży punkt: a–b to jej dół, d jest nad a. Rysunek przechodzi bez szwu na sąsiednie płaszczyzny. */
  private lico(a: V, b: V, d: V, kol: V, tryb: number): [number, (p: V) => [number, number]] {
    let l = tryb ? LICO.gladkie : lico(kol);
    if (l === LICO.gladkie) return [l, () => [0, 0]];
    const u: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w: V = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], L = Math.hypot(...u) || 1, e = (w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) / L; u.forEach((_, i) => { u[i] /= L; });
    w.forEach((_, i) => { w[i] -= u[i] * e; }); const H = Math.hypot(...w) || 1; w.forEach((_, i) => { w[i] /= H; });
    // Belka ma słoje wzdłuż dłuższego boku, a szeroka drewniana ściana jest zbita z desek
    if (l === LICO.belka) { const pion = H > L, sz = Math.min(H, L); if (sz > 0.62) l = LICO.deski; return [l, (p) => { const x = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1] + (p[2] - a[2]) * u[2], y = (p[0] - a[0]) * w[0] + (p[1] - a[1]) * w[1] + (p[2] - a[2]) * w[2] + 0.05, o = a[0] * 1.7 + a[1] * 2.3 + a[2] * 1.3 + 40; return pion ? [y + o, x + 0.05 + o] : [x + o, l === LICO.deski ? y : y + o]; }]; }
    const o = this.ziarno * 1.37 + Math.round(u[0] * 3) * 5.3 + 60;
    return [l, (p) => [p[0] * u[0] + p[1] * u[1] + p[2] * u[2] + o, p[0] * w[0] + p[1] * w[1] + p[2] * w[2] + 40]];
  }
  /** Trójkątna ściana, na przykład szczyt dachu; a–b to jej podstawa. */
  szczyt(a: V, b: V, c: V, kol: V, tryb = 0): this { const m: V = [c[0] - (b[0] - a[0]) / 2, c[1] - (b[1] - a[1]) / 2, c[2] - (b[2] - a[2]) / 2], [l, q] = this.lico(a, b, m, kol, tryb); this.tri(a, b, c, kol, tryb, undefined, l, [q(a), q(b), q(c)]); return this; }

  /** Gruba pionowa rura, czyli piec, silos albo studnia, też ma na sobie rysunek materiału, owinięty dookoła. */
  override rura(pts: V[], r: number[], boki: number, kol: (t: number, a: number) => V, mode = 0, ostro = false): void {
    const od = this.i.length / 2, R = Math.max(...r), l = mode || R < 0.6 || pts.some((q) => q[0] !== pts[0][0] || q[2] !== pts[0][2]) ? LICO.gladkie : lico(kol(0, 0));
    super.rura(pts, r, boki, kol, mode, ostro);
    if (l === LICO.gladkie) return;
    for (let i = od; i < this.i.length / 2; i++) {
      const kat = (j: number): number => Math.atan2(this.p[j * 3 + 2] - pts[0][2], this.p[j * 3] - pts[0][0]), i0 = i - ((i - od) % 3), k0 = kat(i0), k = k0 + Math.atan2(Math.sin(kat(i) - k0), Math.cos(kat(i) - k0));
      this.k[i * 4 + 2] = k * R + 40; this.k[i * 4 + 3] = this.p[i * 3 + 1] + 40; this.i[i * 2] = l === LICO.belka ? LICO.deski : l;
    }
  }
  /** Prostopadłościan stojący na y; `kat` obraca wokół własnego środka. `zwez` zwęża górę. */
  blok(x: number, y: number, z: number, dx: number, dy: number, dz: number, kol: V, o: { kat?: number; zwez?: number; tryb?: number } = {}): this {
    const { kat = 0, zwez = 1, tryb = 0 } = o, c = Math.cos(kat), s = Math.sin(kat);
    const p = (u: number, v: number, w: number): V => { const k = v ? zwez : 1, X = (u * dx * k) / 2, Z = (w * dz * k) / 2; return [x + X * c - Z * s, y + v * dy, z + X * s + Z * c]; };
    const A = [p(-1, 0, -1), p(1, 0, -1), p(1, 0, 1), p(-1, 0, 1)], B = [p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1)];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.czworo(A[j], A[i], B[i], B[j], kol, tryb); }
    return this.czworo(B[3], B[2], B[1], B[0], razy(kol, 1.08), tryb);
  }
  /** Ściana z bali: warstwy o lekko różnych odcieniach. */
  bale(x: number, y: number, z: number, dx: number, dy: number, dz: number, kol: V, kat = 0, warstwa = 0.42): this {
    const n = Math.max(1, Math.round(dy / warstwa));
    for (let i = 0; i < n; i++) this.blok(x, y + (i * dy) / n, z, dx + (i % 2) * 0.07, dy / n, dz + (i % 2) * 0.07, razy(kol, 0.82 + hash(i, 3, this.ziarno) * 0.4), { kat });
    return this;
  }
  /** Dach dwuspadowy z kalenicą wzdłuż x, kładziony rzędami. */
  dach(x: number, y: number, z: number, dx: number, dy: number, dz: number, kol: V, o: { okap?: number; rzedy?: number; kat?: number; szczyt?: V; ruina?: number } = {}): this {
    const { okap = 0.4, rzedy = 5, kat = 0, szczyt, ruina = 0 } = o, c = Math.cos(kat), s = Math.sin(kat), H = dz / 2 + okap, L = dx / 2 + okap;
    const p = (u: number, v: number, w: number): V => [x + u * c - w * s, y + v, z + u * s + w * c], spad = (dy / (dz / 2)) * okap;
    for (const str of [-1, 1]) {
      for (let i = 0; i < rzedy; i++) {
        const a = i / rzedy, b = (i + 1) / rzedy, wy = (t: number) => -spad + (dy + spad) * t, sz = (t: number) => str * H * (1 - t), pod = 0.1;
        for (let k = 0; k < 3; k++) {
          const u0 = -L + (2 * L * k) / 3, u1 = -L + (2 * L * (k + 1)) / 3, kk = razy(kol, 0.76 + hash(i * 3 + k, str + 2, this.ziarno) * 0.42), post = ruina && i === 0 ? hash(k, str + 5, this.ziarno) * ruina : 0;
          const q: V[] = [p(u0, wy(a) + pod - post, sz(a)), p(u1, wy(a) + pod - post, sz(a)), p(u1, wy(b), sz(b)), p(u0, wy(b), sz(b))];
          if (str > 0) this.czworo(q[0], q[1], q[2], q[3], kk); else this.czworo(q[1], q[0], q[3], q[2], kk);
          const d = [p(u0, wy(a) + pod - post - 0.14, sz(a)), p(u1, wy(a) + pod - post - 0.14, sz(a))];
          if (str > 0) this.czworo(d[0], d[1], q[1], q[0], razy(kk, 0.6)); else this.czworo(d[1], d[0], q[0], q[1], razy(kk, 0.6));
        }
      }
    }
    for (const e of [-1, 1]) { const u = (dx / 2) * e; this.szczyt(p(u, 0, dz / 2), p(u, 0, -dz / 2), p(u, dy, 0), szczyt ?? razy(kol, 0.7)); }
    const kryty = lico(kol);
    if (kryty === LICO.dachowka || kryty === LICO.gont || kryty === LICO.strzecha) this.kalenica(p, L, H, dy, spad, kol, kryty);
    return this;
  }
  /** Wykończenie dachu: deski wzdłuż brzegów szczytu, kalenica z gąsiorów albo z wiązek słomy, a na strzesze i goncie skrzyżowane śparogi. */
  private kalenica(p: (u: number, v: number, w: number) => V, L: number, H: number, dy: number, spad: number, kol: V, z: number): void {
    const m = Math.min(1, H / 1.6), slom = z === LICO.strzecha, g = 0.075 * (0.6 + m * 0.4), n = Math.max(3, Math.round((2 * L) / (slom ? 0.75 : 0.5)));
    for (const e of [-1, 1]) for (const str of [-1, 1]) { const x = e * (L - 0.02), t = z === LICO.dachowka || m < 0.6 ? 0 : 0.17; this.drag(p(x, -spad + 0.05, str * H), p(x, dy + 0.08 + (dy + spad) * t, -str * H * t), g, KOL.belka); }
    for (let i = 0; i < n; i++) {
      const u0 = -L + (2 * L * i) / n, u1 = -L + (2 * L * (i + 1)) / n, k = razy(kol, (slom ? 0.62 : 0.72) + hash(i, 21, this.ziarno) * 0.35), h = dy + 0.06 + (i % 2) * 0.02, w = (slom ? 0.27 : 0.17) * (0.6 + m * 0.4), o = (slom ? 0.24 : 0.15) * (0.6 + m * 0.4), q = (u: number): V[] => [p(u, h - o, w), p(u, h + 0.05, 0), p(u, h - o, -w)], a = q(u0), b = q(u1);
      this.tri(a[0], b[0], b[1], k); this.tri(a[0], b[1], a[1], k); this.tri(b[2], a[2], a[1], k); this.tri(b[2], a[1], b[1], k);
      if (!slom || !(i % 2)) continue;
      for (const str of [-1, 1]) this.drag(p((u0 + u1) / 2, h - 0.4, str * 0.42), p((u0 + u1) / 2, h + 0.2, -str * 0.1), 0.045, KOL.belka);
    }
  }
  /** Kamienne naroża wieży na planie kwadratu: na przemian dłuższy i krótszy cios. */
  naroza(x: number, y: number, z: number, w: number, h: number, kol: V = KOL.kamien, kat = 0): this {
    const n = Math.max(2, Math.round(h / 0.52)), c = Math.cos(kat), s = Math.sin(kat);
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (let k = 0; k < n; k++) {
      const a = k % 2 ? 0.62 : 0.36, b = k % 2 ? 0.36 : 0.62, u = i * (w / 2 + 0.05 - a / 2), v = j * (w / 2 + 0.05 - b / 2);
      this.kostka(x + u * c - v * s, y + (k * h) / n, z + u * s + v * c, a, h / n - 0.05, b, razy(kol, 1.08 + hash(k, i + j * 3 + 5, this.ziarno) * 0.4), kat);
    }
    return this;
  }
  /** Pojedynczy ciosany kamień albo kloc bez rysunku na ścianach. */
  kostka(x: number, y: number, z: number, dx: number, dy: number, dz: number, kol: V, kat = 0): this { return this.blok(x, y, z, dx, dy, dz, [kol[0], kol[1] * 1.012, kol[2]], { kat, zwez: 0.94 }); }
  /** Wsporniki pod wystającym pomostem, ze wszystkich czterech stron. */
  wsporniki(x: number, y: number, z: number, w: number, ile: number, kol: V, h = 0.42, wysuw = 0.34, kat = 0): this {
    for (let s = 0; s < 4; s++) for (let i = 0; i < ile; i++) {
      const k = kat + (s * Math.PI) / 2, c = Math.cos(k), q = Math.sin(k), u = ((i + 0.5) / ile - 0.5) * w * 0.94, t = (o: number, v: number): V => [x + c * o - q * u, v, z + q * o + c * u], a = t(w / 2 + wysuw * 0.5, 0), b = t(w / 2 + wysuw * 0.22, 0);
      this.kostka(a[0], y - h * 0.45, a[2], wysuw, h * 0.45, 0.24, kol, k).kostka(b[0], y - h, b[2], wysuw * 0.5, h * 0.6, 0.2, razy(kol, 0.85), k);
    }
    return this;
  }
  /** Pochodnia w żelaznym uchwycie na ścianie. */
  pochodnia(x: number, y: number, z: number, kat: number): this { const c = Math.cos(kat), s = Math.sin(kat); return this.drag([x, y, z], [x + c * 0.3, y + 0.35, z + s * 0.3], 0.05, KOL.belka).daszek(x + c * 0.31, y + 0.34, z + s * 0.31, 0.13, 0.4, OGIEN, 4, kat, 2); }
  /** Dach namiotowy: ostrosłup albo stożek. */
  daszek(x: number, y: number, z: number, r: number, dy: number, kol: V, boki = 4, kat = Math.PI / 4, tryb = 0): this {
    const rodzaj = lico(kol), duzy = !tryb && r > 0.9 && dy > 0 && (rodzaj === LICO.dachowka || rodzaj === LICO.gont || rodzaj === LICO.strzecha);
    for (let i = 0; i < boki; i++) {
      const a = kat + (i / boki) * 6.2832, b = kat + ((i + 1) / boki) * 6.2832, k = razy(kol, 0.82 + hash(i, 7, this.ziarno) * 0.32), sr = 0.5;
      const A: V = [x + Math.cos(a) * r, y, z + Math.sin(a) * r], B: V = [x + Math.cos(b) * r, y, z + Math.sin(b) * r], C: V = [x, y + dy, z];
      const m = (P: V): V => [x + (P[0] - x) * sr, y + dy * 0.46, z + (P[2] - z) * sr];
      this.czworo(B, A, m(A), m(B), k, tryb); this.szczyt(m(B), m(A), C, razy(k, 1.12), tryb);
      if (!duzy) continue;
      const d = (P: V, o: number, r = 1): V => [x + (P[0] - x) * r, P[1] + o, z + (P[2] - z) * r];
      this.czworo(d(B, -0.12, 0.985), d(A, -0.12, 0.985), A, B, razy(kol, 0.55)); this.czworo(d(A, -0.12, 0.985), d(B, -0.12, 0.985), d(B, 0, 0.5), d(A, 0, 0.5), razy(kol, 0.34));
      if (boki <= 5) this.drag(d(A, 0.01, 1.03), d(m(A), 0.05), 0.075, razy(kol, 0.62)).drag(d(m(A), 0.05), [C[0], C[1] + 0.05, C[2]], 0.07, razy(kol, 0.62));
    }
    if (duzy) this.kostka(x, y + dy - 0.12, z, 0.24, 0.24, 0.24, razy(kol, 0.7)).daszek(x, y + dy + 0.1, z, 0.07, 0.55, KOL.zelazo, 4, 0);
    return this;
  }
  slup(x: number, y: number, z: number, h: number, g: number, kol: V): this { return this.blok(x, y, z, g, h, g, kol); }
  /** Ukośna belka między dwoma punktami. */
  drag(a: V, b: V, g: number, kol: V): this { this.rura([a, b], [g, g * 0.85], 4, () => kol, 0, true); return this; }
  okno(x: number, y: number, z: number, w: number, h: number, kat: number): this {
    const c = Math.cos(kat), s = Math.sin(kat), t = (u: number, v: number, o: number): V => [x + c * o - s * u, y + v, z + s * o + c * u];
    this.czworo(t(w / 2 + 0.1, -0.1, 0.02), t(-w / 2 - 0.1, -0.1, 0.02), t(-w / 2 - 0.1, h + 0.1, 0.02), t(w / 2 + 0.1, h + 0.1, 0.02), KOL.belka);
    this.czworo(t(w / 2, 0, 0.06), t(-w / 2, 0, 0.06), t(-w / 2, h, 0.06), t(w / 2, h, 0.06), OKNO, 2);
    const pas = (u0: number, u1: number, v0: number, v1: number, o: number, k: V): void => { this.czworo(t(u1, v0, o), t(u0, v0, o), t(u0, v1, o), t(u1, v1, o), k); }, q = t(0, 0, 0.09);
    if (w < 0.34) return this;
    // Szprosy, parapet i otwarte okiennice
    pas(-0.035, 0.035, 0, h, 0.075, KOL.belka); pas(-w / 2, w / 2, h * 0.52, h * 0.52 + 0.06, 0.075, KOL.belka);
    this.blok(q[0], y - 0.2, q[2], 0.2, 0.1, w + 0.34, KOL.jasna, { kat });
    if (w <= 0.62) for (const e of [-1, 1]) { const m = t(e * (w / 2 + 0.1 + w * 0.24), 0, 0.055); this.blok(m[0], y - 0.05, m[2], 0.07, h + 0.1, w * 0.46, razy(KOL.deska, 0.85 + hash(e + 2, 3, this.ziarno) * 0.3), { kat }); }
    return this;
  }
  drzwi(x: number, y: number, z: number, w: number, h: number, kat: number): this {
    const c = Math.cos(kat), s = Math.sin(kat), t = (u: number, v: number, o: number): V => [x + c * o - s * u, y + v, z + s * o + c * u];
    this.czworo(t(w / 2 + 0.14, 0, 0.03), t(-w / 2 - 0.14, 0, 0.03), t(-w / 2 - 0.14, h + 0.14, 0.03), t(w / 2 + 0.14, h + 0.14, 0.03), KOL.jasna);
    this.czworo(t(w / 2, 0, 0.07), t(-w / 2, 0, 0.07), t(-w / 2, h, 0.07), t(w / 2, h, 0.07), KOL.dziura);
    // Uchylone skrzydło z żelaznymi okuciami, nadproże i kamienny próg
    const a = t(w / 2 + 0.02, 0, 0.1), k1 = kat - 0.95, l = w * 0.86, sk = (u: number, v: number, o: number): V => [a[0] + Math.sin(k1) * u + Math.cos(k1) * o, y + v, a[2] - Math.cos(k1) * u + Math.sin(k1) * o], s2 = sk(-l / 2, 0, 0), n = t(0, h, 0.08), pr = t(0, 0, 0.26);
    this.blok(s2[0], y + 0.03, s2[2], 0.08, h * 0.95, l, KOL.deska, { kat: k1 });
    for (const v of [0.22, 0.72]) this.blok(s2[0], y + h * v, s2[2], 0.13, 0.09, l * 0.96, KOL.zelazo, { kat: k1 });
    this.blok(n[0], y + h + 0.06, n[2], 0.2, 0.2, w + 0.55, KOL.belka, { kat });
    return this.kostka(pr[0], y - 0.12, pr[2], 0.5, 0.2, w + 0.3, razy(KOL.kamien, 0.8), kat);
  }
  /** Chorągiew w kolorze gracza. Fałdy skręcają na przemian, więc widać ją z każdej strony. */
  flaga(x: number, y: number, z: number, h: number, w = 2, d = 1.25): this {
    h += 0.7;
    this.slup(x, y, z, h, 0.13, KOL.belka);
    const g = y + h - 0.1, katy = [0.15, 1.35, 0.3], brzeg: [number, number, number, number][] = [[x, z, g, g - d]];
    katy.forEach((kat, i) => {
      const [px, pz] = brzeg[i], t = (i + 1) / katy.length, L = (w / katy.length) * 1.15;
      brzeg.push([px + Math.cos(kat) * L, pz + Math.sin(kat) * L, g - d * 0.24 * t, g - d * (1 - 0.3 * t)]);
    });
    for (let i = 0; i < katy.length; i++) {
      const [ax, az, ag, ad] = brzeg[i], [bx, bz, bg, bd] = brzeg[i + 1];
      this.czworo([ax, ad, az], [bx, bd, bz], [bx, bg, bz], [ax, ag, az], razy(GRACZ, i === 1 ? 0.78 : 1.05), 1);
    }
    return this;
  }
  /** Długa chorągiew zwisająca na ścianie. */
  proporzec(x: number, y: number, z: number, w: number, h: number, kat: number): this {
    const c = Math.cos(kat), s = Math.sin(kat), t = (u: number, v: number): V => [x + c * 0.12 - s * u, y - v, z + s * 0.12 + c * u];
    this.czworo(t(w / 2, h), t(-w / 2, h), t(-w / 2, 0), t(w / 2, 0), GRACZ, 1);
    this.tri(t(w / 2, h), t(0, h + w * 0.5), t(-w / 2, h), razy(GRACZ, 0.75), 1);
    return this;
  }
  komin(x: number, y: number, z: number, h: number, g = 0.6): this {
    for (let i = 0; i < 3; i++) this.blok(x, y + (i * h) / 3, z, g * (1 - i * 0.06), h / 3, g * (1 - i * 0.06), razy(KOL.kamien, 0.8 + hash(i, 9, this.ziarno) * 0.35));
    return this.blok(x, y + h - 0.24, z, g * 1.12, 0.12, g * 1.12, razy(KOL.kamien, 1.25)).blok(x, y + h, z, g * 1.2, 0.16, g * 1.2, KOL.ciemnyKamien).blok(x, y + h + 0.16, z, g * 0.6, 0.03, g * 0.6, KOL.dziura);
  }
  beczka(x: number, z: number, k = 1): this { this.rura([[x, 0, z], [x, 0.4 * k, z], [x, 0.8 * k, z]], [0.3 * k, 0.38 * k, 0.3 * k], 6, (t) => (t > 0.4 && t < 0.6 ? KOL.zelazo : KOL.deska)); return this; }
  skrzynia(x: number, z: number, k: number, kat = 0, y = 0): this { return this.blok(x, y, z, k, k * 0.8, k, KOL.jasna, { kat }); }
  /** Sterta bali ułożonych wzdłuż x. */
  bale3(x: number, z: number, L: number, rzedy: number, kat = 0): this {
    const c = Math.cos(kat), s = Math.sin(kat), g = 0.24;
    for (let r = 0; r < rzedy; r++) for (let i = 0; i < rzedy - r + 1; i++) {
      const w = (i - (rzedy - r) / 2) * g * 2.05, y = g + r * g * 1.75, e = (u: number): V => [x + u * c - w * s, y, z + u * s + w * c];
      this.rura([e(-L / 2), e(L / 2)], [g, g], 6, () => razy(KOL.deska, 0.8 + hash(i, r, this.ziarno) * 0.4)); this.rura([e(L / 2), e(L / 2 + 0.03)], [g * 0.85, g * 0.8], 6, () => KOL.jasna);
    }
    return this;
  }
  plot(pts: [number, number][], h = 0.8): this {
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 1.1));
      for (let k = 0; k <= n; k++) this.slup(ax + ((bx - ax) * k) / n, -0.1, az + ((bz - az) * k) / n, h + 0.1 + hash(k, i, this.ziarno) * 0.15, 0.13, KOL.belka);
      for (const y of [h * 0.45, h * 0.85]) this.drag([ax, y, az], [bx, y, bz], 0.06, KOL.deska);
    }
    return this;
  }
  /** Częstokół na okręgu z przerwą na bramę od przodu. */
  czestokol(r: number, h: number, brama = 0.32, kol = KOL.belka, g = 0.36): this {
    const n = Math.round((6.283 * r) / (g * 1.12));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 - Math.PI; if (Math.abs(a) < brama) continue;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, w = h * (0.92 + hash(i, 4, this.ziarno) * 0.16), k = razy(kol, 0.85 + hash(i, 5, this.ziarno) * 0.45);
      this.blok(x, -0.3, z, g, w + 0.3, g, k, { kat: a }); this.daszek(x, w, z, g * 0.7, g, razy(k, 1.2), 4, a + Math.PI / 4);
      const d = ((i + 1) / n) * 6.283 - Math.PI; if (Math.abs(d) >= brama) for (const v of [h * 0.36, h * 0.74]) this.drag([Math.cos(a) * (r + g * 0.56), v, Math.sin(a) * (r + g * 0.56)], [Math.cos(d) * (r + g * 0.56), v, Math.sin(d) * (r + g * 0.56)], 0.055, razy(KOL.deska, 0.8 + hash(i, 6, this.ziarno) * 0.4));
    }
    return this;
  }
  snopek(x: number, z: number, k = 1): this { this.rura([[x, -0.1, z], [x, 0.42 * k, z], [x, 0.95 * k, z]], [0.36 * k, 0.17 * k, 0.4 * k], 6, (t) => razy(KOL.slomka, t < 0.5 ? 0.85 : 1.1)); return this; }
  ognisko(x: number, z: number): this {
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; this.blok(x + Math.cos(a) * 0.62, -0.05, z + Math.sin(a) * 0.62, 0.32, 0.26, 0.28, KOL.kamien, { kat: a }); }
    for (let i = 0; i < 3; i++) { const a = i * 2.1; this.drag([x + Math.cos(a) * 0.5, 0.08, z + Math.sin(a) * 0.5], [x, 0.6, z], 0.08, KOL.belka); }
    this.daszek(x, 0.12, z, 0.34, 0.95, OGIEN, 5, 0.4, 2);
    return this;
  }
  /** Ciemna plama pod czymś, co się rusza i nie ma liczonego cienia. */
  cienPod(x: number, z: number, r: number): this { for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283, c = ((i + 1) / 6) * 6.283; this.tri([x, 0.06, z], [x + Math.cos(c) * r, 0.06, z + Math.sin(c) * r], [x + Math.cos(a) * r, 0.06, z + Math.sin(a) * r], [0.018, 0.016, 0.013]); } return this; }
  kolo(x: number, y: number, z: number, r: number, kat = 0): this {
    const c = Math.cos(kat), s = Math.sin(kat), n = 8, P = (a: number): V => [x + Math.cos(a) * r * c, y + Math.sin(a) * r, z + Math.cos(a) * r * s];
    for (let i = 0; i < n; i++) this.drag(P((i / n) * 6.283), P(((i + 1) / n) * 6.283), 0.07, KOL.belka);
    for (let i = 0; i < 4; i++) this.drag(P((i / 8) * 6.283), P((i / 8) * 6.283 + Math.PI), 0.045, KOL.deska);
    return this;
  }
}

// ───────── Główny budynek ─────────
function oboz(): Budowla {
  const b = new Budowla(3), n = (x: number, z: number, L: number, W: number, H: number, kat: number, pas: boolean) => {
    b.dach(x, 0, z, L, H, W, KOL.plotno, { okap: 0.05, rzedy: 3, kat, szczyt: razy(KOL.plotno, 0.72) });
    const c = Math.cos(kat), s = Math.sin(kat);
    for (const e of [-1, 1]) b.drag([x + (c * L * e) / 2, 0, z + (s * L * e) / 2], [x + (c * L * e) / 2, H + 0.45, z + (s * L * e) / 2], 0.08, KOL.belka);
    b.tri([x + c * (L / 2 + 0.03) + s * W * 0.17, 0, z + s * (L / 2 + 0.03) - c * W * 0.17], [x + c * (L / 2 + 0.03), H * 0.8, z + s * (L / 2 + 0.03)], [x + c * (L / 2 + 0.03) - s * W * 0.17, 0, z + s * (L / 2 + 0.03) + c * W * 0.17], KOL.dziura);
    if (pas) for (const str of [-1, 1]) { const q = (t: number, u: number): V => { const w = str * (W / 2) * (1 - t) * 1.03, v = H * t + 0.1; return [x + c * u - s * w, v, z + s * u + c * w]; }; b.czworo(q(0.02, -0.45), q(0.02, 0.45), q(0.99, 0.45), q(0.99, -0.45), GRACZ, 1); }
  };
  n(-1.3, -0.3, 4.2, 3.4, 2.7, 0, true); n(0.4, 3.2, 2.5, 2.1, 1.7, 0.7, false); n(0.2, -3.4, 2.5, 2.1, 1.7, -0.6, false);
  b.ognisko(2.6, 0.1);
  for (const [x, z, k] of [[2.4, 1.8, 0.2], [4, -0.8, 1.4]]) b.drag([x - Math.cos(k) * 0.7, 0.22, z - Math.sin(k) * 0.7], [x + Math.cos(k) * 0.7, 0.22, z + Math.sin(k) * 0.7], 0.22, KOL.deska);
  b.skrzynia(-2.6, 2.4, 0.8, 0.4).skrzynia(-3.3, 1.7, 0.65, 0.1).beczka(-3.6, -1.9).beczka(-3.1, -2.5, 0.85);
  return b.flaga(1.4, 0, -1.7, 4.4) as Budowla;
}
function dwor(p: 1 | 2): Budowla {
  const b = new Budowla(11), H = p === 1 ? 2.1 : 2.5;
  // długa hala pod wysoką strzechą
  b.blok(-0.4, -0.3, 0, 7, 0.6, 3.9, KOL.kamien).bale(-0.4, 0.3, 0, 6.6, H, 3.5, KOL.deska).dach(-0.4, 0.3 + H, 0, 6.6, 2.7, 3.5, KOL.strzecha, { okap: 0.6, rzedy: 6, ruina: 0.18 });
  b.drzwi(2.92, 0.3, 0, 1.1, 1.6, 0).okno(2.92, 1.5, 1.15, 0.5, 0.5, 0).okno(2.92, 1.5, -1.15, 0.5, 0.5, 0);
  for (const x of [-2.4, -0.4, 1.6]) b.okno(x, 1.3, 1.78, 0.55, 0.6, Math.PI / 2).okno(x, 1.3, -1.78, 0.55, 0.6, -Math.PI / 2);
  b.komin(-1.7, 2.6, 0.5, 2.7, 0.55).proporzec(2.95, 4.1, 0, 0.8, 1.2, 0);
  // spichlerz na palach
  const sp = (x: number, z: number, k: number) => { for (const i of [-1, 1]) for (const j of [-1, 1]) b.slup(x + i * 0.8 * k, 0, z + j * 0.8 * k, 0.9, 0.24, KOL.belka); b.bale(x, 0.9, z, 2.1 * k, 1.6 * k, 2.1 * k, KOL.jasna).daszek(x, 0.9 + 1.6 * k, z, 1.95 * k, 1.8 * k, KOL.strzecha); };
  sp(1.6, -3.5, 1);
  b.snopek(3.6, -2.4).snopek(3.9, -3.3, 0.9).snopek(3.1, -4.3, 0.95).beczka(3.4, 1.9).beczka(2.8, 2.4, 0.9).skrzynia(3.8, 2.7, 0.7, 0.3);
  if (p === 2) {
    // skrzydło, silos i bocianie gniazdo
    b.blok(-2.4, -0.3, 3.3, 3.6, 0.6, 3.6, KOL.kamien).bale(-2.4, 0.3, 3.3, 3.2, 2.2, 3.4, KOL.jasna, Math.PI / 2).dach(-2.4, 2.5, 3.3, 3.8, 2.1, 3.2, KOL.strzecha, { okap: 0.5, rzedy: 5, kat: Math.PI / 2 }).okno(-2.4, 1.2, 5.05, 0.7, 0.7, Math.PI / 2);
    b.rura([[-3.4, -0.2, -3.7], [-3.4, 2.4, -3.7], [-3.4, 4.6, -3.7]], [1.5, 1.42, 1.32], 10, (t) => razy(KOL.jasna, 0.8 + Math.floor(t * 7) % 2 * 0.25), 0, true); b.daszek(-3.4, 4.6, -3.7, 1.95, 2.1, KOL.slomka, 9, 0);
    sp(-0.7, -4.1, 0.85); b.snopek(4.6, -3).snopek(4.4, 1.2, 0.85);
    b.slup(-3.2, 5.2, 0, 1.1, 0.12, KOL.belka).daszek(-3.2, 6.7, 0, 0.75, -0.55, KOL.belka, 7, 0); b.blok(-3.2, 6.75, 0, 0.75, 0.4, 0.35, hex('#c4bca8')).blok(-3.55, 6.78, 0, 0.35, 0.3, 0.36, KOL.dziura).slup(-2.88, 7, 0, 0.55, 0.12, hex('#c4bca8')).blok(-2.62, 7.45, 0, 0.55, 0.09, 0.09, hex('#8a3a26'));
  }
  return b.flaga(4.3, 0, 0.9, p === 1 ? 4.8 : 6) as Budowla;
}
function kuznica(p: 1 | 2): Budowla {
  const b = new Budowla(21);
  b.blok(-0.8, -0.3, 0, 5.8, 2.7, 4.3, KOL.ciemnyKamien, { zwez: 0.97 });
  for (let i = 0; i < 26; i++) { const e = hash(i, 1, 21) < 0.5, u = (hash(i, 2, 21) - 0.5) * (e ? 5.2 : 3.8), y = 0.1 + hash(i, 3, 21) * 1.9, sg = hash(i, 4, 21) < 0.5 ? -1 : 1; b.blok(-0.8 + (e ? u : sg * 2.84), y, e ? sg * 2.1 : u, e ? 0.75 : 0.12, 0.4, e ? 0.12 : 0.75, razy(KOL.kamien, 0.85 + hash(i, 5, 21) * 0.45)); }
  b.bale(-0.8, 2.4, 0, 5.4, 0.8, 4, KOL.belka).dach(-0.8, 3.2, 0, 5.4, 2.1, 4, KOL.gont, { okap: 0.55, rzedy: 6 });
  // otwarta kuźnia z żarem
  b.blok(2.13, 0.1, 0.9, 0.1, 1.5, 1.6, KOL.dziura).blok(2.2, 0.1, 0.9, 0.06, 0.55, 1.2, ZAR, { tryb: 2 }).drzwi(2.08, 0, -1.2, 1, 1.6, 0);
  for (const z of [-2.1, 2.3]) b.slup(4.1, 0, z, 2.2, 0.22, KOL.belka);
  b.czworo([2, 3, 2.7], [4.5, 2.2, 2.7], [4.5, 2.2, -2.5], [2, 3, -2.5], KOL.gont).czworo([2, 2.95, -2.5], [4.5, 2.15, -2.5], [4.5, 2.15, 2.7], [2, 2.95, 2.7], razy(KOL.gont, 0.5));
  b.blok(3.5, 0, 1.2, 0.5, 0.55, 0.45, KOL.belka).blok(3.5, 0.55, 1.2, 0.95, 0.28, 0.36, KOL.zelazo);
  const kom = (x: number, z: number, h: number, g: number) => { b.blok(x, -0.2, z, g * 1.5, h * 0.35, g * 1.5, KOL.ciemnyKamien, { zwez: 0.8 }).komin(x, h * 0.33, z, h * 0.67, g).blok(x, h + 0.14, z, g * 0.6, 0.1, g * 0.6, ZAR, { tryb: 2 }); };
  kom(-3, -1.6, 7, 1.25);
  b.bale3(-1, 3.4, 3, 3).skrzynia(3.9, -2.9, 0.75, 0.2).blok(2.9, 0, -3.1, 0.9, 0.35, 0.5, KOL.zelazo, { kat: 0.4 }).proporzec(2.1, 4, 0, 0.8, 1.1, 0);
  if (p === 2) {
    // wielki piec i dźwig
    b.blok(-2.4, -0.3, -4, 3.4, 5.6, 3.2, KOL.kamien, { zwez: 0.62 }).blok(-2.4, 5.3, -4, 2.2, 0.35, 2.1, KOL.ciemnyKamien).blok(-2.4, 5.6, -4, 1.4, 0.16, 1.3, ZAR, { tryb: 2 }).blok(-0.86, 0, -4, 0.3, 1.2, 1, KOL.dziura, { zwez: 0.9 }).blok(-0.72, 0, -4, 0.1, 0.6, 0.7, OGIEN, { tryb: 2 });
    kom(-4.1, 2, 8.4, 1.15);
    b.slup(1.7, 0, 4.4, 4.8, 0.34, KOL.belka).drag([1.7, 4.6, 4.4], [4.6, 5.4, 3.6], 0.15, KOL.deska).drag([1.7, 2.6, 4.4], [3.4, 5, 3.95], 0.1, KOL.belka).drag([4.4, 5.3, 3.65], [4.4, 1.7, 3.65], 0.04, KOL.jasna).blok(4.4, 0.95, 3.65, 0.9, 0.75, 0.8, KOL.kamien);
    b.blok(0.9, 0, -4.4, 1.3, 0.4, 0.7, KOL.zelazo).blok(0.9, 0.4, -4.4, 0.9, 0.35, 0.6, KOL.zelazo).bale3(-3.2, 4.9, 2.6, 3);
  }
  return b.flaga(4.9, 0, -0.4, p === 1 ? 4.6 : 5.8) as Budowla;
}
function warownia(p: 1 | 2): Budowla {
  const b = new Budowla(31), mur = p === 2;
  const wieza = (x: number, z: number, w: number, h: number, kam: boolean, dachowa = true) => {
    if (kam) { b.blok(x, -0.3, z, w * 1.12, h * 0.3, w * 1.12, KOL.ciemnyKamien, { zwez: 0.94 }); for (let i = 0; i < 4; i++) b.blok(x, h * 0.27 + (i * h * 0.73) / 4, z, w + (i % 2) * 0.05, (h * 0.73) / 4, w + (i % 2) * 0.05, razy(KOL.kamien, 0.85 + hash(i, x | 0, 31) * 0.3)); }
    else b.blok(x, -0.3, z, w * 1.1, 1.1, w * 1.1, KOL.ciemnyKamien).bale(x, 0.8, z, w, h - 0.8, w, KOL.deska);
    if (kam) b.naroza(x, h * 0.3, z, w, h * 0.68).blok(x, h * 0.29, z, w * 1.1, 0.16, w * 1.1, razy(KOL.kamien, 1.2)).wsporniki(x, h, z, w, w > 2 ? 5 : 3, razy(KOL.kamien, 1.05));
    else {
      // Zręby na narożach, zastrzały pod pomostem i pas belek w połowie wysokości
      for (const i of [-1, 1]) for (const j of [-1, 1]) { b.slup(x + (i * w) / 2, 0.8, z + (j * w) / 2, h - 0.8, 0.3, KOL.belka); b.drag([x + i * w * 0.5, h - 1.1, z + j * w * 0.3], [x + i * w * 0.66, h, z + j * w * 0.3], 0.1, KOL.belka).drag([x + i * w * 0.3, h - 1.1, z + j * w * 0.5], [x + i * w * 0.3, h, z + j * w * 0.66], 0.1, KOL.belka); }
      b.blok(x, h * 0.5, z, w * 1.07, 0.24, w * 1.07, KOL.belka);
    }
    b.blok(x, h, z, w * 1.35, 0.3, w * 1.35, KOL.belka);
    // Blanki z przykrywami; między nimi widać, że ktoś tam pilnuje
    const B = Math.max(3, Math.round(w * 1.05));
    for (let s = 0; s < 4; s++) for (let i = 0; i < B; i++) {
      const k = (s * Math.PI) / 2, c = Math.cos(k), q = Math.sin(k), e = w * 0.62, u = ((i + 0.5) / B - 0.5) * w * 1.3, X = x + c * e - q * u, Z = z + q * e + c * u, dl = ((w * 1.3) / B) * 0.6;
      b.blok(X, h + 0.3, Z, 0.32, 0.62, dl, kam ? razy(KOL.kamien, 1.05) : KOL.deska, { kat: k }); if (kam) b.kostka(X, h + 0.92, Z, 0.42, 0.1, dl + 0.1, razy(KOL.kamien, 1.35), k);
    }
    if (dachowa) { for (const i of [-1, 1]) for (const j of [-1, 1]) b.slup(x + i * w * 0.5, h + 0.3, z + j * w * 0.5, 1.5, 0.18, KOL.belka); b.daszek(x, h + 1.7, z, w * 1.12, w * 0.75, KOL.gont); }
    for (const k of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) b.okno(x + Math.cos(k) * w * 0.52, h * 0.66, z + Math.sin(k) * w * 0.52, 0.28, 0.75, k);
  };
  wieza(-0.9, 0, mur ? 3.8 : 3.1, mur ? 7.6 : 6.2, mur);
  b.drzwi(-0.9 + (mur ? 2 : 1.62), mur ? 0 : 0.8, 0, 1, 1.6, 0).proporzec(-0.9 + (mur ? 1.93 : 1.58), mur ? 6.4 : 5.3, 0, 1.05, 2.1, 0).proporzec(-0.9, mur ? 6.4 : 5.3, mur ? 1.93 : 1.58, 1.05, 2.1, Math.PI / 2);
  if (mur) {
    const n = 26, R = 5.5;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 - Math.PI; if (Math.abs(a) < 0.26) continue; const x = Math.cos(a) * R, z = Math.sin(a) * R; b.blok(x, -0.4, z, 0.95, 2.6, 1.5, razy(KOL.kamien, 0.82 + hash(i, 8, 31) * 0.35), { kat: a }).kostka(x, 2.12, z, 1.08, 0.12, 1.42, razy(KOL.kamien, 1.25), a);
      if (i % 2) b.blok(x, 2.2, z, 0.9, 0.55, 0.75, KOL.kamien, { kat: a }).kostka(x, 2.75, z, 0.98, 0.1, 0.85, razy(KOL.kamien, 1.35), a);
      if (i % 4 === 1) { const X = Math.cos(a) * (R + 0.55), Z = Math.sin(a) * (R + 0.55); b.blok(X, -0.5, Z, 0.75, 2.1, 0.7, razy(KOL.kamien, 0.95), { kat: a, zwez: 0.72 }); } }
    for (const z of [-1.9, 1.9]) wieza(5.1, z, 1.35, 3.6, true, false);
    b.blok(5.1, 2.5, 0, 0.8, 0.9, 2.6, KOL.deska).proporzec(5.5, 3.3, 0, 1, 1.2, 0).blok(5.1, 3.4, 0, 0.95, 0.12, 2.7, KOL.belka).pochodnia(5.8, 1.6, -1.9, 0).pochodnia(5.8, 1.6, 1.9, 0);
    // Podniesiona krata
    for (let i = 0; i < 5; i++) b.slup(5.1, 1.75, -0.92 + i * 0.46, 0.85, 0.08, KOL.zelazo); b.drag([5.1, 2.05, -1.15], [5.1, 2.05, 1.15], 0.045, KOL.zelazo);
  } else {
    b.czestokol(4.7, 1.9, 0.27);
    for (const z of [-1.45, 1.45]) b.slup(4.6, -0.2, z, 3.1, 0.4, KOL.belka);
    b.blok(4.6, 2.5, 0, 0.35, 0.35, 3.4, KOL.deska);
  }
  // stojak na broń i manekin
  b.drag([1.6, 0, 2.5], [1.6, 1.1, 2.5], 0.09, KOL.belka).drag([2.8, 0, 2.5], [2.8, 1.1, 2.5], 0.09, KOL.belka).drag([1.5, 1, 2.5], [2.9, 1, 2.5], 0.07, KOL.deska);
  for (let i = 0; i < 4; i++) b.drag([1.75 + i * 0.3, 0, 2.75], [1.75 + i * 0.3, 1.9, 2.45], 0.045, KOL.zelazo);
  b.slup(2.1, 0, -2.4, 1.5, 0.16, KOL.belka).blok(2.1, 0.7, -2.4, 0.5, 0.65, 0.4, KOL.slomka).drag([2.1, 1.2, -3], [2.1, 1.2, -1.8], 0.07, KOL.belka);
  return b.flaga(-0.9, mur ? 12 : 10, 0, 2.2, 2.4, 1.4) as Budowla;
}
function zajazd(p: 1 | 2): Budowla {
  const b = new Budowla(41), w = 6.4, d = 3.8;
  // kamienny parter z podcieniem, piętro z muru pruskiego
  b.blok(-0.9, -0.3, 0, w - 1, 2.5, d, KOL.kamien);
  const pietro = (x: number, y: number, z: number, dx: number, dz: number, h: number) => {
    b.blok(x, y, z, dx, h, dz, KOL.tynk).blok(x, y - 0.12, z, dx + 0.12, 0.24, dz + 0.12, KOL.belka).blok(x, y + h - 0.12, z, dx + 0.1, 0.2, dz + 0.1, KOL.belka);
    for (const s of [-1, 1]) { for (let i = 0; i <= 4; i++) b.blok(x - dx / 2 + (dx * i) / 4, y, z + (s * dz) / 2, 0.2, h, 0.1, KOL.belka); for (let i = 0; i <= 3; i++) b.blok(x + (s * dx) / 2, y, z - dz / 2 + (dz * i) / 3, 0.1, h, 0.2, KOL.belka); }
  };
  pietro(-0.4, 2.2, 0, w, d + 0.4, 1.8); b.dach(-0.4, 4, 0, w, 2.3, d + 0.4, KOL.dachowka, { okap: 0.5, rzedy: 6, szczyt: KOL.tynk });
  for (const z of [-1.8, -0.6, 0.6, 1.8]) b.slup(2.65, 0, z, 2.2, 0.24, KOL.belka);
  b.drzwi(1.82, 0, 0, 1.1, 1.7, 0);
  for (const z of [-1.2, 1.2]) b.okno(2.86, 2.75, z, 0.6, 0.75, 0).okno(1.82, 0.7, z, 0.6, 0.7, 0);
  for (const x of [-2.6, -0.9, 0.9]) b.okno(x, 2.75, 2.16, 0.6, 0.75, Math.PI / 2).okno(x, 2.75, -2.16, 0.6, 0.75, -Math.PI / 2);
  b.komin(-2.3, 4.6, -0.9, 2.2, 0.6).proporzec(2.9, 5.2, 0, 0.8, 1.1, 0);
  // drogowskaz z proporcami, wóz i towar
  b.slup(4.2, 0, 2.6, 4.6, 0.2, KOL.belka); for (const [y, k] of [[2.3, 0.3], [2.9, 2.2], [3.5, -1]]) b.blok(4.2 + Math.cos(k) * 0.55, y, 2.6 + Math.sin(k) * 0.55, 1.3, 0.32, 0.1, KOL.jasna, { kat: k });
  b.blok(4.2, 4.3, 2.6, 0.42, 0.5, 0.42, OKNO.map((v) => v * 2.2) as V, { tryb: 2 }).daszek(4.2, 4.8, 2.6, 0.45, 0.4, KOL.belka);
  b.skrzynia(3.6, -2.4, 0.8, 0.2).skrzynia(4.4, -2.1, 0.65, 0.7).skrzynia(3.8, -2.3, 0.6, 0.5, 0.65).beczka(3.1, -3.1).beczka(3.8, -3.3, 0.9);
  b.blok(-0.6, 0.55, 3.7, 2.3, 0.2, 1.2, KOL.deska).blok(-0.6, 0.75, 4.25, 2.3, 0.4, 0.1, KOL.deska).blok(-0.6, 0.75, 3.15, 2.3, 0.4, 0.1, KOL.deska).kolo(-1.2, 0.45, 4.4, 0.45).kolo(0.2, 0.45, 4.4, 0.45).skrzynia(-0.9, 3.7, 0.7, 0.1, 0.7);
  if (p === 2) {
    // wieża z latarnią dla podróżnych i kolorowe kramy
    b.blok(-3.7, -0.3, -3.1, 2.7, 4.2, 2.7, KOL.kamien); pietro(-3.7, 3.9, -3.1, 2.9, 2.9, 2.2);
    for (const i of [-1, 1]) for (const j of [-1, 1]) b.slup(-3.7 + i * 0.85, 6.1, -3.1 + j * 0.85, 1.5, 0.2, KOL.belka);
    b.blok(-3.7, 6.2, -3.1, 0.85, 1, 0.85, OGIEN.map((v) => v * 0.7) as V, { tryb: 2 }).daszek(-3.7, 7.6, -3.1, 1.85, 1.9, KOL.dachowka).okno(-2.22, 4.5, -3.1, 0.6, 0.8, 0).okno(-3.7, 4.5, -1.6, 0.6, 0.8, Math.PI / 2);
    for (const [x, z, k] of [[1.6, -4.4, 0.3], [2.6, 4.7, -0.4]] as const) kram(b, x, z, k, 1);
  }
  return b.flaga(-0.4, 6.2, 0, p === 1 ? 2 : 2.8) as Budowla;
}
export function kram(b: Budowla, x: number, z: number, kat: number, k: number): void {
  const c = Math.cos(kat), s = Math.sin(kat), P = (u: number, y: number, w: number): V => [x + (u * c - w * s) * k, y * k, z + (u * s + w * c) * k];
  for (const u of [-0.7, 0.7]) for (const w of [-0.95, 0.95]) { const q = P(u, 0, w); b.slup(q[0], 0, q[2], (u > 0 ? 1.55 : 2) * k, 0.12, KOL.belka); }
  for (let i = 0; i < 5; i++) { const w0 = -1.15 + i * 0.46, w1 = w0 + 0.46, bialy = i % 2; b.czworo(P(1.05, 1.5, w1), P(1.05, 1.5, w0), P(-0.85, 2.15, w0), P(-0.85, 2.15, w1), bialy ? KOL.plotno : GRACZ, bialy ? 0 : 1); b.czworo(P(1.05, 1.22, w1), P(1.05, 1.22, w0), P(1.05, 1.5, w0), P(1.05, 1.5, w1), bialy ? razy(KOL.plotno, 0.85) : razy(GRACZ, 0.85), bialy ? 0 : 1); }
  b.blok(P(0.55, 0, 0)[0], 0, P(0.55, 0, 0)[2], 0.6 * k, 0.75 * k, 1.8 * k, KOL.jasna, { kat });
  for (let i = 0; i < 4; i++) { const q = P(0.55, 0, -0.65 + i * 0.43); b.blok(q[0], 0.75 * k, q[2], 0.3, 0.22, 0.3, [hex('#8a3a26'), hex('#8f7a34'), hex('#4f5a2f'), KOL.slomka][i], { kat }); }
}

// ───────── Zabudowa ─────────
function chata(poziom: number, s: number, biala = false): Budowla {
  const b = new Budowla(s), r = dice(s), wapno = hex('#c3bcaa');
  if (poziom === 0) {
    b.dach(-0.1, 0, 0, 3.2, 2.5, 3, KOL.strzecha, { okap: 0.1, rzedy: 5, ruina: 0.1, szczyt: biala ? wapno : KOL.belka }).drzwi(1.52, 0, 0, 0.8, 1.2, 0);
    for (const e of [-1, 1]) b.drag([1.65, 0, e * 1.5], [1.65, 2.9, -e * 0.25], 0.08, KOL.belka);
    return s % 2 ? b.beczka(1.6, 1.8, 0.8) : (b.bale3(0.3, -1.9, 1.3, 2) as Budowla);
  }
  if (poziom === 1) {
    b.blok(0, -0.3, 0, 3.6, 0.5, 2.9, KOL.kamien).bale(0, 0.2, 0, 3.4, 1.6, 2.7, biala ? wapno : s % 2 ? KOL.deska : KOL.jasna).dach(0, 1.8, 0, 3.4, 1.8, 2.7, KOL.strzecha, { okap: 0.4, rzedy: 5, ruina: 0.12, szczyt: biala ? wapno : KOL.belka });
    b.drzwi(1.73, 0.2, s % 2 ? 0.5 : -0.5, 0.75, 1.3, 0).okno(1.73, 0.9, s % 2 ? -0.7 : 0.7, 0.45, 0.45, 0).okno(-0.3, 0.9, 1.38, 0.5, 0.45, Math.PI / 2).okno(-0.3, 0.9, -1.38, 0.5, 0.45, -Math.PI / 2).komin(-0.9, 2.3, 0.4, 1.7, 0.45);
    return s % 3 ? (b.bale3(-0.4, -1.95, 1.8, 2) as Budowla) : b.beczka(1.7, -1.7, 0.85);
  }
  const h = 1.7 + r(0, 0.3);
  b.blok(0, -0.3, 0, 3.5, 1.9, 3, KOL.kamien).blok(0, 1.6, 0, 3.8, h, 3.3, biala ? razy(wapno, 1.08) : s % 2 ? KOL.tynk : razy(KOL.tynk, 0.85)).blok(0, 1.5, 0, 3.92, 0.22, 3.42, KOL.belka).blok(0, 1.5 + h, 0, 3.9, 0.2, 3.4, KOL.belka);
  for (const e of [-1, 1]) { for (const u of [-1, 0, 1]) b.blok(u * 1.85, 1.6, e * 1.66, 0.2, h, 0.09, KOL.belka); for (const u of [-1, 0.2, 1]) b.blok(e * 1.91, 1.6, u * 1.58, 0.09, h, 0.2, KOL.belka); }
  b.dach(0, 1.6 + h, 0, 3.8, 2, 3.3, s % 3 ? KOL.dachowka : KOL.gont, { okap: 0.35, rzedy: 6, szczyt: KOL.tynk });
  b.drzwi(1.76, 0, 0.6, 0.8, 1.4, 0).okno(1.76, 0.6, -0.7, 0.45, 0.5, 0).okno(1.93, 2.1, -0.7, 0.5, 0.6, 0).okno(1.93, 2.1, 0.85, 0.5, 0.6, 0);
  for (const e of [1, -1]) b.okno(0.8, 2.1, e * 1.68, 0.5, 0.6, (e * Math.PI) / 2).okno(-0.9, 2.1, e * 1.68, 0.5, 0.6, (e * Math.PI) / 2);
  return b.komin(-1, 3.8, -0.6, 2, 0.5);
}
const ZBOZA: [number, V, number, number][] = [[T.klosy, hex('#8e7a40'), 1.25, 1.35], [T.koniczyna, hex('#5d7038'), 1.15, 0.9], [T.chaber, hex('#5a6338'), 1.05, 1.05]];
/** Pole z płotem tylko tam, gdzie nie styka się z następnym: `boki` to po jednym bicie na bok, jak w `styk`. */
export function pole(rodzaj: number, boki = 0, ozdoba = true, jak: 'trojpolowka' | 'pastwisko' | '' = ''): Budowla {
  const b = new Budowla(60 + rodzaj), r = dice(60 + rodzaj + boki * 3), W = 6.6, D = 5, X = W / 2 + 0.2, Z = D / 2 + 0.2, lan = (k: number) => !!(boki & (1 << k));
  // Od strony sąsiedniego pola zagony kończą się wcześniej, żeby między łanami było widać miedzę
  const od = (k: number) => (lan(k) ? 0.38 : 0), x0 = -W / 2 + od(2), x1 = W / 2 - od(0), z0 = -D / 2 + od(3), z1 = D / 2 - od(1), sw = (x1 - x0) / 9, sd = (z1 - z0) / 6;
  if (jak === 'pastwisko') {
    // Sama trawa z kępami i kwiatami, wydeptana przy korycie i paśniku
    b.blok((x0 + x1) / 2, -0.25, (z0 + z1) / 2, x1 - x0, 0.32, z1 - z0, hex('#3d4a27'), { zwez: 0.98 });
    // Trawa nierówna: jaśniejsze i ciemniejsze łaty, a przy wodzie i sianie goła ziemia
    for (let i = 0; i < 26; i++) { const w = r(0.7, 1.7), d = r(0.5, 1.2), x = x0 + w / 2 + r(0, 1) * (x1 - x0 - w), z = z0 + d / 2 + r(0, 1) * (z1 - z0 - d); b.blok(x, 0.05, z, w, 0.022 + i * 0.0012, d, razy(hex('#465429'), r(0.8, 1.22)), { kat: r(-0.5, 0.5) }); }
    for (const [x, z, w, d] of [[1.9, 1.3, 1.9, 0.9], [-2, -1.1, 1.5, 1], [-1.6, 1.5, 1, 0.8]]) b.blok(x, 0.06, z, w, 0.05, d, hex('#4d4029'), { kat: r(-0.2, 0.2) });
    for (let i = 0; i < 150; i++) { const x = x0 + 0.25 + r(0, 1) * (x1 - x0 - 0.5), z = z0 + 0.25 + r(0, 1) * (z1 - z0 - 0.5), kwiat = r(0, 1) < 0.1; b.karta([x, 0.07, z], kwiat ? 0.5 : 0.7, r(0.24, 0.5), kwiat ? T.kwiatA : T.trawa, [0, 1, 0.1], kwiat ? hex('#a5a072') : razy(hex('#5c6d33'), r(0.75, 1.3)), 3, true); }
  } else for (let i = 0; i < 6; i++) {
    // Trójpolówka: dwa zagony zboża, dwa koniczyny i dwa zaoranego ugoru
    const uprawa = ZBOZA[jak ? [0, 0, 1, 1, -1, -1][i] : rodzaj] as (typeof ZBOZA)[number] | undefined;
    const z = z0 + (i + 0.5) * sd; b.blok((x0 + x1) / 2, -0.25, z, x1 - x0, 0.36, sd * 0.6, razy(KOL.ziemia, (uprawa ? 0.8 : 1.15) + (i % 2) * 0.2), { zwez: uprawa ? 0.95 : 0.8 });
    if (uprawa) for (let k = 0; k < 9; k++) b.karta([x0 + 0.4 + (k + r(-0.2, 0.2)) * sw, 0.05, z + r(-0.1, 0.1)], uprawa[2], uprawa[3] * r(0.85, 1.15), uprawa[0], [0, 1, 0.1], razy(uprawa[1], r(0.85, 1.2)), 3, true);
  }
  const zPlotem = [3, 2, 1].map((k) => !lan(k)), rogi: [number, number][] = [[X, -Z], [-X, -Z], [-X, Z], [X, Z]];
  zPlotem.forEach((jest, i) => { if (jest) b.plot([rogi[i], rogi[i + 1]], 0.75); });
  // Między sąsiednimi polami zostaje miedza: pas trawy z kwiatami, każdy narysowany tylko raz
  const miedza = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az), wzdluzX = bx !== ax, n = Math.round(L / 0.55);
    b.blok((ax + bx) / 2, -0.3, (az + bz) / 2, wzdluzX ? L : 0.8, 0.42, wzdluzX ? 0.8 : L, hex('#5b6637'));
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, kwiat = r(0, 1) < 0.25; b.karta([ax + (bx - ax) * t + r(-0.2, 0.2), 0.1, az + (bz - az) * t + r(-0.2, 0.2)], kwiat ? 0.5 : 0.6, r(0.28, 0.42), kwiat ? T.kwiatA : T.trawa, [0, 1, 0.1], kwiat ? hex('#9a9668') : razy(hex('#6d7a40'), r(0.85, 1.25)), 3, true); }
  };
  if (lan(0)) miedza(W / 2 + 0.1, -D / 2, W / 2 + 0.1, D / 2);
  if (lan(1)) miedza(-W / 2, D / 2 + 0.1, W / 2, D / 2 + 0.1);
  if (jak === 'pastwisko') {
    if (!ozdoba && boki) return b;
    // Paśnik z sianem, koryto z wodą i budka pasterza
    b.blok(-2.1, 0.35, -1.5, 1.2, 0.1, 0.6, KOL.deska).daszek(-2.1, 0.45, -1.5, 0.75, 0.7, hex('#8f7d45'), 6, 0.3); for (const e of [-1, 1]) b.drag([-2.1 + e * 0.6, 0, -1.8], [-2.1 + e * 0.35, 1.2, -1.2], 0.05, KOL.belka).drag([-2.1 + e * 0.6, 0, -1.2], [-2.1 + e * 0.35, 1.2, -1.8], 0.05, KOL.belka);
    return b.blok(1.9, 0, 1.75, 1.5, 0.34, 0.55, KOL.deska).blok(1.9, 0.3, 1.75, 1.32, 0.06, 0.4, hex('#2f4a55')).bale(-2.3, 0.05, 1.5, 1.2, 1, 1.1, KOL.deska).dach(-2.3, 1.05, 1.5, 1.2, 0.8, 1.1, KOL.strzecha, { okap: 0.22, rzedy: 3, szczyt: KOL.belka });
  }
  // Pług na ugorze
  if (jak) b.drag([0.2, 0.55, 1.35], [1.9, 0.35, 1.5], 0.07, KOL.belka).drag([0.2, 0.55, 1.35], [-0.35, 1.05, 1.15], 0.05, KOL.jasna).drag([0.2, 0.55, 1.35], [-0.35, 1.05, 1.6], 0.05, KOL.jasna).blok(0.45, 0.05, 1.38, 0.45, 0.4, 0.1, KOL.zelazo, { zwez: 0.4 });
  if (!ozdoba) return b;
  if (rodzaj === 0 || jak) b.slup(-1.2, 0, 0.4, 2, 0.13, KOL.belka).drag([-1.2, 1.5, -0.4], [-1.2, 1.5, 1.2], 0.07, KOL.belka).blok(-1.2, 1, 0.4, 0.35, 0.7, 0.5, hex('#5b4a3a')).daszek(-1.2, 2, 0.4, 0.45, 0.4, KOL.strzecha);
  else b.beczka(W / 2 - 0.1, D / 2 - 0.3, 0.8);
  return b;
}
function drwal(poziom: number): Budowla {
  const b = new Budowla(71);
  for (const x of [-2, 0.4]) for (const z of [-1.2, 1.2]) b.slup(x, -0.1, z, 1.9, 0.2, KOL.belka);
  b.bale(-2, 0, 0, 0.25, 1.7, 2.5, KOL.deska).dach(-0.8, 1.8, 0, 2.7, 1.2 + poziom * 0.25, 2.6, [KOL.strzecha, KOL.gont, KOL.dachowka][poziom], { okap: 0.35, rzedy: 4 });
  b.bale3(-0.8, 0, 2, 2).bale3(1.4, -1.5, 1.9, 3, Math.PI / 2);
  b.rura([[1.4, -0.1, 1.2], [1.4, 0.55, 1.2]], [0.42, 0.4], 7, () => KOL.deska); b.rura([[1.4, 0.55, 1.2], [1.4, 0.58, 1.2]], [0.36, 0.35], 7, () => KOL.jasna); b.drag([1.4, 0.55, 1.2], [1.75, 1.35, 1.35], 0.05, KOL.jasna).blok(1.4, 0.5, 1.2, 0.36, 0.26, 0.1, KOL.zelazo, { kat: 0.4 });
  if (poziom) b.skrzynia(0.2, 2, 0.7, 0.3).komin(-1.7, 1.9, 0.6, 1.6, 0.4);
  if (poziom === 2) b.drag([2, 0, 2.1], [2, 1.1, 2.1], 0.1, KOL.belka).drag([0.8, 1, 2.4], [2.4, 1, 1.9], 0.2, KOL.deska);
  return b;
}
function kamieniolom(poziom: number): Budowla {
  const b = new Budowla(81), r = dice(81);
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + r(0, 0.4), d = r(1.3, 2.7); b.blok(Math.cos(a) * d - 0.6, -0.1, Math.sin(a) * d, r(0.6, 1), r(0.45, 0.8), r(0.6, 0.9), razy(KOL.kamien, r(0.85, 1.35)), { kat: r(0, 3) }); }
  b.blok(-0.8, -0.1, -0.2, 1.3, 0.8, 1.1, razy(KOL.kamien, 1.25)).blok(-0.6, 0.7, -0.1, 0.9, 0.6, 0.8, razy(KOL.kamien, 1.1), { kat: 0.3 });
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; b.drag([Math.cos(a) * 1.7 - 0.7, 0, Math.sin(a) * 1.7], [-0.7, 3.9, 0], 0.12, KOL.belka); }
  b.drag([-0.7, 3.8, 0], [-0.7, 1.7, 0], 0.04, KOL.jasna);
  b.bale(1.9, 0, 1.6, 1.5, 1.3, 1.4, KOL.deska).dach(1.9, 1.3, 1.6, 1.5, 0.9, 1.4, [KOL.strzecha, KOL.gont, KOL.dachowka][poziom], { okap: 0.25, rzedy: 3 });
  b.blok(1.7, 0.45, -1.5, 1.7, 0.15, 1, KOL.deska).blok(1.7, 0.6, -1.5, 1, 0.55, 0.7, KOL.kamien).kolo(1.2, 0.4, -2.05, 0.4).kolo(2.2, 0.4, -2.05, 0.4);
  if (poziom) b.slup(-2.2, 0, -1.9, 3.3, 0.26, KOL.belka).drag([-2.2, 3.1, -1.9], [0.4, 3.9, -2.2], 0.12, KOL.deska).drag([0.2, 3.8, -2.2], [0.2, 1.6, -2.2], 0.04, KOL.jasna).blok(0.2, 1, -2.2, 0.7, 0.6, 0.6, KOL.kamien);
  return b;
}
export function mlyn(y = 0): Budowla {
  const b = new Budowla(91); if (!y) b.blok(0, -0.3, 0, 2.9, 0.8, 2.9, KOL.kamien, { zwez: 0.85 });
  for (const i of [-1, 1]) { b.drag([i * 1.4, y + 0.1, 0], [i * 0.3, y + 2.2, 0], 0.17, KOL.belka).drag([0, y + 0.1, i * 1.4], [0, y + 2.2, i * 0.3], 0.17, KOL.belka); }
  b.slup(0, y + 0.4, 0, 2, 0.45, KOL.belka).bale(0, y + 2.1, 0, 2.3, 2.7, 2.1, KOL.deska).dach(0, y + 4.8, 0, 2.3, 1.4, 2.1, KOL.gont, { okap: 0.25, rzedy: 4, szczyt: KOL.belka }).okno(-1.16, y + 3.1, 0, 0.5, 0.6, Math.PI).okno(0, y + 3.1, 1.07, 0.5, 0.6, Math.PI / 2);
  b.drag([-1.2, y + 2.2, 0.6], [-2.7, 0, 0.6], 0.1, KOL.deska).drag([-1.2, y + 2.2, -0.2], [-2.7, 0, -0.2], 0.1, KOL.deska).drag([1.1, y + 4.1, 0], [1.6, y + 4.1, 0], 0.17, KOL.belka);
  if (y) return b;
  for (const [x, z] of [[1.6, 1.7], [2.1, 1.1], [1.3, 2.2]]) b.blok(x, -0.05, z, 0.5, 0.55, 0.42, KOL.plotno, { kat: x, zwez: 0.75 });
  return b;
}
/** Śmigła młyna, osobno, bo się obracają; oś to x. */
function smigla(): Budowla {
  const b = new Budowla(92);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283, d: V = [0, Math.cos(a), Math.sin(a)], q: V = [0, -Math.sin(a), Math.cos(a)], P = (l: number, w: number): V => [0.03, d[1] * l + q[1] * w, d[2] * l + q[2] * w]; b.drag([0, 0, 0], P(3.3, 0), 0.08, KOL.belka); b.czworo(P(0.8, 0.05), P(3.2, 0.05), P(3.2, 0.72), P(0.8, 0.72), i % 2 ? KOL.plotno : razy(KOL.plotno, 0.85)); for (const l of [1.4, 2.1, 2.8]) b.drag(P(l, 0), P(l, 0.75), 0.04, KOL.belka); }
  return b;
}
function warsztat(): Budowla {
  const b = new Budowla(101); b.blok(-0.7, -0.3, 0, 3.4, 0.5, 3.8, KOL.kamien).bale(-0.9, 0.2, 0, 2.7, 1.9, 3.5, KOL.deska).dach(-0.4, 2.1, 0, 3.6, 1.5, 3.7, KOL.gont, { okap: 0.4, rzedy: 5, kat: 0 });
  for (const z of [-1.7, 1.7]) b.slup(1.35, 0, z, 2.1, 0.22, KOL.belka);
  b.blok(0.5, 0.2, 0.4, 0.08, 1.4, 1.9, KOL.dziura).blok(1.1, 0, 0.5, 0.7, 0.85, 1.9, KOL.jasna).blok(1.1, 0.85, 0.2, 0.3, 0.2, 0.5, KOL.zelazo).kolo(-0.7, 1.1, 2.05, 1.05).drag([-0.7, 1.1, 1.6], [-0.7, 1.1, 2.2], 0.1, KOL.belka);
  b.komin(-1.6, 2.6, -0.9, 2.1, 0.6).blok(-1.6, 4.8, -0.9, 0.35, 0.1, 0.35, ZAR, { tryb: 2 }); return b.bale3(1.4, -2, 1.7, 2).skrzynia(2, 1.8, 0.65, 0.3) as Budowla;
}
function koszary(): Budowla {
  const b = new Budowla(111); b.blok(-0.8, -0.3, 0, 2.9, 0.55, 5, KOL.kamien).bale(-0.8, 0.25, 0, 2.6, 1.7, 4.7, KOL.belka).dach(-0.8, 1.95, 0, 4.7, 1.6, 2.6, KOL.gont, { okap: 0.4, rzedy: 5, kat: Math.PI / 2, szczyt: KOL.belka }).drzwi(0.52, 0.2, 0, 0.9, 1.4, 0);
  for (const z of [-1.7, -0.95, 0.95, 1.7]) { const n = 7; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, c = ((i + 1) / n) * 6.283; b.tri([0.62, 1.2, z], [0.58, 1.2 + Math.cos(c) * 0.33, z + Math.sin(c) * 0.33], [0.58, 1.2 + Math.cos(a) * 0.33, z + Math.sin(a) * 0.33], i % 2 ? GRACZ : razy(GRACZ, 0.55), 1); } }
  for (const z of [-1.5, 1.4]) b.slup(2.2, 0, z, 1.5, 0.15, KOL.belka).blok(2.2, 0.65, z, 0.45, 0.7, 0.45, KOL.slomka).drag([2.2, 1.2, z - 0.55], [2.2, 1.2, z + 0.55], 0.06, KOL.belka);
  return b.flaga(1.5, 0, 2.5, 3.6) as Budowla;
}
function targ(): Budowla {
  const b = new Budowla(121); kram(b, -1.5, -1.6, 0.5, 1); kram(b, -1.6, 1.5, -0.4, 1); kram(b, 1.5, 1.9, -1.9, 0.92);
  b.rura([[0.7, -0.2, -0.6], [0.7, 0.75, -0.6]], [0.75, 0.7], 8, (_t, k) => razy(KOL.kamien, 0.85 + (k % 2) * 0.3), 0, true); b.slup(0.1, 0, -0.6, 2, 0.13, KOL.belka).slup(1.3, 0, -0.6, 2, 0.13, KOL.belka).dach(0.7, 1.95, -0.6, 1.3, 0.55, 1.1, KOL.gont, { okap: 0.15, rzedy: 2 });
  return b.skrzynia(2.6, -1.3, 0.75, 0.3).skrzynia(2.7, -2.1, 0.6, 0.1).beczka(1.9, -2.5, 0.9).beczka(3, 0.4, 0.8);
}
function rusztowanie(k: number): Budowla {
  const b = new Budowla(131), h = 2.4 * Math.sqrt(k), r = 1.7 * k;
  for (const i of [-1, 1]) for (const j of [-1, 1]) b.slup(i * r, -0.1, j * r, h + 0.4, 0.14, KOL.jasna);
  for (const y of [h * 0.5, h]) for (const e of [-1, 1]) b.drag([-r, y, e * r], [r, y, e * r], 0.07, KOL.deska).drag([e * r, y, -r], [e * r, y, r], 0.07, KOL.deska);
  b.drag([-r, 0, r], [r, h, r], 0.06, KOL.jasna).blok(0, h * 0.5, -r, r * 1.9, 0.08, 0.5, KOL.deska);
  return b.bale3(r + 0.7, 0, 1.6, 2, Math.PI / 2);
}

/** Jedna warstwa kamiennej podmurówki o boku i wysokości 1: pod budynkiem na nierównym leży ich kilka, każda niższa trochę szersza. */
function podmurowka(): Budowla {
  const b = new Budowla(151);
  for (let s = 0; s < 4; s++) for (let i = 0; i < 5; i++) {
    const u = -0.4 + i * 0.2 + (hash(i, s, 153) - 0.5) * 0.03, kat = (s * Math.PI) / 2, c = Math.cos(kat), q = Math.sin(kat), g = 0.008 + hash(i + s * 5, 1, 151) * 0.022;
    b.blok(c * (0.47 + g) - q * u, 0.04, q * (0.47 + g) + c * u, 0.06, 0.94, 0.188, razy(KOL.kamien, 0.68 + hash(i + s * 5, 2, 152) * 0.6), { kat, zwez: 0.97 });
  }
  return b.blok(0, 0, 0, 0.96, 1, 0.96, KOL.ciemnyKamien);
}
/** Pal o wysokości 1, wkopany w stok pod budynkiem, i drewniany pomost o boku 1, który leży na palach. */
const pal = (): Budowla => { const b = new Budowla(154); b.rura([[0, 0, 0], [0, 1, 0]], [0.17, 0.15], 7, (_t, k) => razy(KOL.belka, 0.9 + hash(k, 1, 154) * 0.7)); return b; };
function pomost(): Budowla {
  const b = new Budowla(155);
  for (let i = 0; i < 9; i++) b.blok(-0.445 + i * 0.111, 0.35, 0, 0.104, 0.65, 0.97 + hash(i, 1, 155) * 0.05, razy(KOL.deska, 0.75 + hash(i, 2, 155) * 0.5));
  for (const z of [-0.42, 0, 0.42]) b.blok(0, 0, z, 1.02, 0.5, 0.05, KOL.belka);
  return b;
}
/** Schody od (0,0,0) w stronę +x, na górę ściany o wysokości `h`. */
export function schody(L: number, h: number): Bryla {
  const b = new Budowla(161), n = Math.round(h / 0.36), W = 1.7;
  for (let i = 0; i < n; i++) b.blok(((i + 0.5) * L) / n, ((i + 0.55) * h) / n, 0, (L / n) * 1.25, 0.16, W, razy(KOL.jasna, 0.8 + hash(i, 1, 161) * 0.4));
  for (const z of [-W / 2, W / 2]) {
    b.drag([-0.1, 0.05, z], [L, h, z], 0.13, KOL.belka).drag([0, 0.95, z], [L + 0.3, h + 0.95, z], 0.07, KOL.deska);
    const m = Math.max(2, Math.round(L / 1.6));
    for (let i = 0; i <= m; i++) { const x = (i * L) / m, y = (i * h) / m; b.slup(x, -0.6, z, y + 1.6, 0.17, KOL.belka); if (i && i < m) b.drag([x, 0.1, z], [x - L / m, Math.max(0.1, y * 0.8), z], 0.06, KOL.belka); }
  }
  return b.blok(L + 0.45, h - 0.12, 0, 1.2, 0.18, W + 0.3, KOL.deska);
}
function klab(): Budowla {
  const b = new Budowla(171); b.glaz([0, 0, 0], [1, 0.85, 1], 7, () => GRACZ, 1, 5, 1); return b;
}

// ───────── Ludzie i wozy: modele są w modeleCialo.ts ─────────
export type Fach = 'wolny' | 'rolnik' | 'drwal' | 'kamieniarz' | 'rzemieslnik' | 'osadnik';
export const FACHY: Fach[] = ['wolny', 'rolnik', 'drwal', 'kamieniarz', 'rzemieslnik', 'osadnik'];

/** Nazwa modelu głównego budynku: obóz nie ma jeszcze kierunku, a każdy gród ma model swojej odnogi. */
export const modelDworu = (k: Kierunek | null, poziom: number, odnoga: Odnoga | null = null, padlMur = false) => (odnoga ? (odnoga === 'twierdza' && padlMur ? 'twierdzaRuina' : odnoga) : poziom && k ? `${k}${poziom}` : 'oboz');
/** Nazwa modelu zwykłego budynku: chaty, drwale i kamieniołomy zmieniają się z poziomem osady, a wapno bieli chaty. */
export function modelBudynku(r: Rodzaj, poziom: number, id: number, wapno = false, ulepszenie: Ulepszenie | null = null): string {
  if (ulepszenie) return `${modelBudynku(r, Math.max(1, poziom), id, wapno)}+${ulepszenie}`;
  if (r === 'chata') return `chata${poziom}/${id % 3}${wapno ? 'w' : ''}`;
  if (r === 'pole') return `pole/${id % 3}/0/1`;
  if (r === 'wieza') return `wieza${poziom === 2 ? 2 : 1}`;
  // Smolarnię i zagrodę mają też miejsca w krainie, a szyb Gwarkowie, więc budynki odnóg mają własne nazwy
  return r === 'drwal' || r === 'kamieniolom' ? `${r}${poziom}` : BUDYNKI[r].odnoga && r !== 'przystan' ? `g_${r}` : r;
}
export const MODELE: Record<string, () => Bryla> = {
  oboz, zywnosc1: () => dwor(1), zywnosc2: () => dwor(2), rzemioslo1: () => kuznica(1), rzemioslo2: () => kuznica(2), wojna1: () => warownia(1), wojna2: () => warownia(2), szlaki1: () => zajazd(1), szlaki2: () => zajazd(2),
  mlyn: () => mlyn(), smigla, warsztat, koszary, targ, podmurowka, pal, pomost, klab, rusztowanie: () => rusztowanie(1), rusztowanieDuze: () => rusztowanie(2.2),
};
for (let p = 0; p < 3; p++) {
  for (let i = 0; i < 3; i++) { MODELE[`chata${p}/${i}`] = () => chata(p, 200 + p * 10 + i); MODELE[`chata${p}/${i}w`] = () => chata(p, 200 + p * 10 + i, true); }
  MODELE[`drwal${p}`] = () => drwal(p); MODELE[`kamieniolom${p}`] = () => kamieniolom(p);
}
for (let i = 0; i < 3; i++) for (let boki = 0; boki < 16; boki++) for (const o of [0, 1]) MODELE[`pole/${i}/${boki}/${o}`] = () => pole(i, boki, !!o);
/** Model pola w łanie: `lan` wybiera uprawę, wspólną dla wszystkich pól, które się stykają, a strach na wróble stoi na co trzecim. */
export const modelPola = (lan: number, boki: number, id: number, ulepszenie: Ulepszenie | null = null): string => `pole/${lan % 3}/${boki}/${Number(!boki || id % 3 === 0)}${ulepszenie ? `+${ulepszenie}` : ''}`;

/** Skąd leci dym, a skąd światło: przesunięcia względem środka budynku. */
export const DYM: Record<string, V[]> = {
  oboz: [[2.6, 1, 0.1]], zywnosc1: [[-1.7, 5.5, 0.5]], zywnosc2: [[-1.7, 5.5, 0.5]], rzemioslo1: [[-3, 7.3, -1.6]], rzemioslo2: [[-3, 7.3, -1.6], [-4.1, 8.7, 2], [-2.4, 5.9, -4]],
  szlaki1: [[-2.3, 7, -0.9]], szlaki2: [[-2.3, 7, -0.9]], warsztat: [[-1.6, 4.9, -0.9]],
};
for (let i = 0; i < 3; i++) for (const w of ['', 'w']) { DYM[`chata1/${i}${w}`] = [[-0.9, 4.2, 0.4]]; DYM[`chata2/${i}${w}`] = [[-1, 6, -0.6]]; }
