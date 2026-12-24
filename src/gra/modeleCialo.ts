// Ciała ludzi i zwierząt: zaokrąglone bryły i stawy, w których karta graficzna zgina kończyny.
// Model jest jeden dla wszystkich sztuk, a to, w której chwili kroku albo ciosu jest dana sztuka, dostaje przy rysowaniu.
import * as THREE from 'three';
import { hex, type V } from '../mapa/bryly';
import { Budowla, FACHY, GRACZ, KOL, MODELE, razy, type Fach } from './modele';

/** W której chwili ruchu jest jedna sztuka. */
export interface Ruch {
  /** Kąt w rytmie kroku: pełny obrót to dwa kroki. */ faza: number;
  /** Jak szeroko idzie, w radianach; 0, gdy stoi. */ chod?: number;
  /** Zamach: od -0.4 (odwiedzione do tyłu) przez 0 (spokój) do 1 (uderzenie). */ cios?: number;
  /** Druga poza: opuszczona głowa, broń gotowa do walki, droga kół. */ poza?: number;
}
/** Oś i to, co ją obraca. Dodatni kąt przenosi zwisającą kończynę do przodu, a stojącą tyczkę do tyłu. */
export interface Staw {
  x?: number; y?: number; z?: number;
  /** Oś: w bok (nogi, ręce, głowa), wzdłuż (skrzydła) albo pionowa (ogon). */ os?: 'bok' | 'wzdluz' | 'pion';
  /** Wysokość kolana: niżej noga dodatkowo się ugina. */ kolano?: number;
  chod?: number; cios?: number; poza?: number;
  /** Lekki ruch w spoczynku: oddech, ogon, skrzydła. */ luz?: number;
}
const BEZ_KOLANA = -99;
type Kolor = V | ((t: number, a: number) => V);

export class Cialo extends Budowla {
  private readonly os: number[] = [];
  private readonly sila: number[] = [];
  private dopelnij(st?: Staw): void {
    const { x = 0, y = 0, z = 0, os = 'bok', kolano = BEZ_KOLANA, chod = 0, cios = 0, poza = 0, luz = 0 } = st ?? {};
    while (this.os.length < (this.p.length / 3) * 4) {
      // Skrzydło po drugiej stronie obraca się w przeciwną stronę
      if (os === 'wzdluz') this.os.push(z, y, BEZ_KOLANA, z < 0 ? -1 : 1);
      else if (os === 'pion') this.os.push(x, z, BEZ_KOLANA, 2);
      else this.os.push(x, y, kolano, 0);
      this.sila.push(chod, cios, poza, luz);
    }
  }
  /** Wszystko, co powstanie w `co`, obraca się razem wokół tego stawu. */
  override staw(st: Staw, co: () => void): this { this.dopelnij(); co(); this.dopelnij(st); return this; }
  override geometria(): THREE.BufferGeometry {
    const g = super.geometria(); this.dopelnij();
    g.setAttribute('aStaw', new THREE.Float32BufferAttribute(this.os, 4)); g.setAttribute('aSila', new THREE.Float32BufferAttribute(this.sila, 4));
    return g;
  }

  /** Wstawia część ciała przesuniętą i rozciągniętą razem z jej stawami. */
  wstaw(d: V, k: V, co: () => void): this {
    this.dopelnij(); const od = this.p.length, os0 = this.os.length; co(); this.dopelnij();
    for (let i = od; i < this.p.length; i++) { this.p[i] = this.p[i] * k[i % 3] + d[i % 3]; this.n[i] /= k[i % 3]; }
    const na = (i: number, w: number): void => { this.os[i] = this.os[i] * k[w] + d[w]; };
    for (let i = os0; i < this.os.length; i += 4) { const rodzaj = this.os[i + 3]; na(i, Math.abs(rodzaj) === 1 ? 2 : 0); na(i + 1, rodzaj === 2 ? 2 : 1); if (this.os[i + 2] !== BEZ_KOLANA) na(i + 2, 1); }
    return this;
  }
  /** Trójkąt ułożony przodem na zewnątrz: od tego zależy, z której strony pada światło. */
  private plat(a: V, b: V, c: V, kol: V, tryb: number, n: [V, V, V]): void {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], g = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (n.reduce((s, q) => s + g[0] * q[0] + g[1] * q[1] + g[2] * q[2], 0) < 0) this.tri(a, c, b, kol, tryb, [n[0], n[2], n[1]]); else this.tri(a, b, c, kol, tryb, n);
  }
  /** Gładka bryła z eliptycznych przekrojów [x, y, z, promień w bok, promień w drugą stronę], ułożona wzdłuż x albo y i zamknięta kopułkami. */
  przekroje(wzdluz: 'x' | 'y', lista: [number, number, number, number, number][], kol: Kolor, o: { boki?: number; tryb?: number; otwarte?: boolean } = {}): this {
    const { boki = 8, tryb = 0, otwarte = false } = o, os: V = wzdluz === 'x' ? [1, 0, 0] : [0, 1, 0], pier = [...lista], n0 = lista.length - 1;
    const dalej = (q: (typeof lista)[number], d: number, k: number): (typeof lista)[number] => [q[0] + os[0] * d, q[1] + os[1] * d, q[2], q[3] * k, q[4] * k];
    if (!otwarte) { const a = lista[0], b = lista[n0], ra = Math.min(a[3], a[4]), rb = Math.min(b[3], b[4]); pier.unshift(dalej(a, -ra * 0.42, 0.62)); pier.push(dalej(b, rb * 0.42, 0.62)); }
    const P = pier.map(([x, y, z, bok, gora]) => Array.from({ length: boki }, (_, k): V => { const a = ((k + 0.5) / boki) * 6.2832, c = Math.cos(a), s = Math.sin(a); return wzdluz === 'x' ? [x, y + s * gora, z + c * bok] : [x + s * gora, y, z + c * bok]; }));
    const N = P.map((r, i) => r.map((_, k): V => {
      const a = P[Math.max(0, i - 1)][k], b = P[Math.min(P.length - 1, i + 1)][k], c = r[(k + boki - 1) % boki], d = r[(k + 1) % boki], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
      const n: V = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], L = Math.hypot(...n) || 1, q = pier[i], zewn = n[0] * (r[k][0] - q[0]) + n[1] * (r[k][1] - q[1]) + n[2] * (r[k][2] - q[2]) < 0 ? -1 : 1;
      return [(n[0] / L) * zewn, (n[1] / L) * zewn, (n[2] / L) * zewn];
    }));
    const barwa = (t: number, k: number): V => (typeof kol === 'function' ? kol(t, k) : kol), e = P.length - 1;
    for (let i = 0; i < e; i++) for (let k = 0; k < boki; k++) { const j = (k + 1) % boki, c = barwa((i + 0.5) / e, k); this.plat(P[i][k], P[i][j], P[i + 1][j], c, tryb, [N[i][k], N[i][j], N[i + 1][j]]); this.plat(P[i][k], P[i + 1][j], P[i + 1][k], c, tryb, [N[i][k], N[i + 1][j], N[i + 1][k]]); }
    if (!otwarte) for (const [i, zn] of [[0, -1], [e, 1]]) { const q = pier[i], d = Math.min(q[3], q[4]) * 0.3 * zn, s: V = [q[0] + os[0] * d, q[1] + os[1] * d, q[2]], n: V = [os[0] * zn, os[1] * zn, 0]; for (let k = 0; k < boki; k++) { const j = (k + 1) % boki; this.plat(s, P[i][k], P[i][j], barwa(i ? 1 : 0, k), tryb, [n, N[i][k], N[i][j]]); } }
    return this;
  }
  /** Kula albo jajo o promieniach do przodu, w górę i w bok. */
  kula(o: V, r: V, kol: Kolor, tryb = 0, boki = 8): this {
    return this.przekroje('y', [-0.62, 0, 0.62].map((t) => [o[0], o[1] + t * r[1], o[2], r[2] * Math.sqrt(1 - t * t), r[0] * Math.sqrt(1 - t * t)]), kol, { boki, tryb });
  }
  /** Zwężająca się kończyna przez podane punkty. */
  czlon(pts: V[], r: number[], kol: Kolor, tryb = 0, boki = 6): this { this.rura(pts, r, boki, typeof kol === 'function' ? kol : () => kol, tryb); return this; }
}

// ───────── Człowiek ─────────
export interface Postac {
  ubior: V; tryb?: number; szer?: number; nogi?: V; buty?: V; rekaw?: V; dlonie?: V; pas?: V | null;
  /** Jak ułożone są ręce: zwisa, trzyma coś przed sobą albo nie ma jej wcale, bo robi ją model. */
  lewa?: 'zwisa' | 'trzyma' | null; prawa?: 'zwisa' | 'trzyma' | null;
  /** Do jakiej wysokości sięga ubranie. */ dol?: number; wlosy?: V | null; /** W siodle: nogi zgięte po bokach konia. */ siedzi?: boolean;
}
/** Dłoń, która coś trzyma: tu zaczyna się każde narzędzie i broń. */
export const DLON: V = [0.31, 0.84, 0.35];
/** Biodro człowieka; od niego zależy długość kroku. */
export const NOGA = 0.62;
/** Człowiek bez nakrycia głowy i bez narzędzi. Trochę większy niż w rzeczywistości, żeby było go widać z daleka. */
export function postac(b: Cialo, o: Postac): Cialo {
  const { ubior, tryb = 0, szer = 1, nogi = KOL.belka, buty = razy(KOL.belka, 0.6), rekaw = razy(ubior, 0.82), dlonie = KOL.skora, pas = razy(KOL.belka, 0.8), lewa = 'zwisa', prawa = 'zwisa', dol = 0.46, wlosy = hex('#4a3524') } = o, w = szer;
  if (o.siedzi) for (const e of [-1, 1]) b.czlon([[0, 0.66, e * 0.12], [0.24, 0.56, e * 0.32], [0.26, 0.48, e * 0.35], [0.16, 0.14, e * 0.36]], [0.125, 0.11, 0.1, 0.075], nogi).kula([0.22, 0.1, e * 0.36], [0.15, 0.075, 0.085], buty, 0, 6);
  else b.cienPod(0, 0, 0.5);
  if (!o.siedzi) for (const e of [-1, 1]) b.staw({ y: NOGA, kolano: 0.34, chod: e }, () => { b.czlon([[0, 0.68, e * 0.125 * w], [0.02, 0.4, e * 0.13 * w], [0.015, 0.28, e * 0.13 * w], [-0.01, 0.06, e * 0.13 * w]], [0.12 * w, 0.105, 0.095, 0.08], nogi); b.kula([0.05, 0.065, e * 0.13 * w], [0.15, 0.075, 0.09], buty, 0, 6); });
  b.przekroje('y', [[0, dol, 0, 0.29 * w, 0.225], [0, 0.66, 0, 0.255 * w, 0.195], [0, 0.95, 0, 0.3 * w, 0.205], [0, 1.12, 0, 0.27 * w, 0.17], [0, 1.2, 0, 0.13 * w, 0.12]], ubior, { boki: 9, tryb });
  if (pas) b.przekroje('y', [[0, 0.66, 0, 0.275 * w, 0.215], [0, 0.74, 0, 0.275 * w, 0.215]], pas, { boki: 9, otwarte: true });
  const reka = (e: 1 | -1, jak: 'zwisa' | 'trzyma'): void => {
    const z = 0.29 * w;
    if (jak === 'zwisa') b.staw({ y: 1.1, chod: -e * 0.8, cios: 0.9, luz: 0.05 }, () => { b.czlon([[0, 1.12, e * z], [-0.03, 0.9, e * (z + 0.07)], [0.05, 0.68, e * (z + 0.07)]], [0.1, 0.085, 0.065], rekaw); b.kula([0.07, 0.62, e * (z + 0.07)], [0.07, 0.075, 0.06], dlonie, 0, 6); });
    else b.staw({ y: 1.1, chod: -e * 0.12, cios: 0.35, luz: 0.03 }, () => { b.czlon([[0, 1.12, e * z], [-0.05, 0.9, e * (z + 0.08)], [0.24, 0.84, e * 0.35 * w]], [0.1, 0.09, 0.065], rekaw); b.kula([DLON[0], DLON[1], e * DLON[2] * w], [0.075, 0.07, 0.07], dlonie, 0, 6); });
  };
  if (lewa) reka(-1, lewa); if (prawa) reka(1, prawa);
  b.czlon([[0, 1.16, 0], [0.01, 1.28, 0]], [0.09, 0.085], razy(KOL.skora, 0.85));
  b.kula([0.02, 1.42, 0], [0.175, 0.195, 0.17], KOL.skora).kula([0.195, 1.4, 0], [0.04, 0.045, 0.035], razy(KOL.skora, 1.1), 0, 5);
  if (wlosy) b.kula([-0.035, 1.47, 0], [0.18, 0.185, 0.185], wlosy);
  return b;
}
/** Tyczka albo narzędzie w prawej dłoni; przy zamachu idzie do tyłu, a potem w dół przed siebie. */
export const wDloni = (b: Cialo, st: Staw, co: () => void, z = DLON[2]): Cialo => b.staw({ x: DLON[0], y: DLON[1], z, cios: -1.55, ...st }, co);

const UBIOR: Record<Fach, V> = { wolny: hex('#6d5a45'), rolnik: hex('#8b7a4a'), drwal: hex('#4d5a3a'), kamieniarz: hex('#66625c'), rzemieslnik: hex('#6b4030'), osadnik: hex('#7a6248') };
function czlowiek(fach: Fach): Cialo {
  const c = UBIOR[fach], b = new Cialo(1), [dx, dy, dz] = DLON, narzedzie = fach === 'rolnik' || fach === 'drwal' || fach === 'kamieniarz' || fach === 'osadnik';
  postac(b, { ubior: c, prawa: narzedzie ? 'trzyma' : 'zwisa', nogi: fach === 'drwal' ? hex('#4a3a2a') : KOL.belka, dol: fach === 'wolny' ? 0.38 : 0.46, wlosy: fach === 'wolny' ? hex('#6a4a2c') : hex('#4a3524') });
  if (fach === 'rolnik') {
    // słomkowy kapelusz i widły
    b.przekroje('y', [[0, 1.5, 0, 0.34, 0.34], [0, 1.53, 0, 0.3, 0.3], [0, 1.57, 0, 0.17, 0.17], [0, 1.67, 0, 0.13, 0.13]], (t) => razy(KOL.slomka, t < 0.5 ? 0.9 : 1.1), { boki: 9 });
    wDloni(b, {}, () => { b.drag([dx, 0.12, dz], [dx, 1.72, dz], 0.035, KOL.jasna); for (const e of [-1, 0, 1]) b.drag([dx, 1.68, dz + e * 0.09], [dx + 0.05, 2, dz + e * 0.1], 0.018, KOL.zelazo); b.drag([dx, 1.7, dz - 0.1], [dx, 1.7, dz + 0.1], 0.02, KOL.zelazo); });
  } else if (fach === 'drwal') {
    b.kula([-0.01, 1.55, 0], [0.18, 0.13, 0.185], hex('#6a3226')).przekroje('y', [[0, 0.5, 0, 0.3, 0.232], [0, 0.64, 0, 0.27, 0.212]], hex('#5b4632'), { otwarte: true });
    wDloni(b, {}, () => { b.drag([dx, 0.5, dz], [dx, 1.6, dz], 0.035, KOL.jasna); b.blok(dx + 0.12, 1.42, dz, 0.3, 0.2, 0.05, KOL.zelazo, { zwez: 1.25 }).blok(dx - 0.06, 1.45, dz, 0.1, 0.13, 0.08, KOL.zelazo); });
  } else if (fach === 'kamieniarz') {
    b.kula([-0.01, 1.54, 0], [0.19, 0.12, 0.19], KOL.plotno).przekroje('y', [[0.02, 0.42, 0, 0.2, 0.235], [0.02, 0.95, 0, 0.18, 0.215]], hex('#4d3b2c'), { otwarte: true });
    wDloni(b, {}, () => { b.drag([dx, 0.5, dz], [dx, 1.58, dz], 0.035, KOL.jasna); b.czlon([[dx - 0.36, 1.4, dz], [dx, 1.55, dz], [dx + 0.36, 1.4, dz]], [0.02, 0.05, 0.02], KOL.zelazo, 0, 4); });
  } else if (fach === 'osadnik') {
    // tobołek na plecach, zrolowany koc i kij wędrowca
    b.kula([-0.33, 0.92, 0], [0.19, 0.3, 0.25], KOL.plotno).czlon([[-0.32, 1.27, -0.3], [-0.32, 1.27, 0.3]], [0.085, 0.085], hex('#6b4030')).przekroje('y', [[0, 1.5, 0, 0.27, 0.27], [0, 1.53, 0, 0.24, 0.24], [0, 1.58, 0, 0.15, 0.15], [0, 1.66, 0, 0.1, 0.1]], razy(c, 0.75), { boki: 9 });
    wDloni(b, {}, () => b.drag([dx, 0.02, dz], [dx - 0.03, 1.5, dz], 0.035, KOL.jasna));
  } else if (fach === 'rzemieslnik') {
    // skórzany fartuch i czapka
    b.przekroje('y', [[0.025, 0.34, 0, 0.2, 0.225], [0.025, 1.02, 0, 0.17, 0.21]], hex('#8a6a48'), { otwarte: true }).kula([-0.01, 1.55, 0], [0.185, 0.11, 0.185], razy(c, 1.25));
  } else b.przekroje('y', [[-0.03, 1.12, 0, 0.21, 0.2], [-0.02, 1.24, 0, 0.17, 0.16]], razy(c, 0.7), { otwarte: true });
  return b;
}

// ───────── Zwierzęta kopytne ─────────
export interface Budowa {
  dl: number; gr: number; wys: number; /** Od ziemi do brzucha. */ noga: number; /** Długość szyi i głowy. */ szyja: number; glowa: number;
  /** Garb nad łopatkami. */ grzbiet?: number; /** Kąt szyi nad poziomem i o ile obraca się, gdy zwierzę się pasie. */ kat?: number; schyla?: number;
  kol: V; tryb?: number; /** Przesunięcie całego zwierzęcia, na przykład przed dyszel wozu. */ x?: number; kopyto?: V;
}
/** Biodro nad ziemią: do niego dobiera się długość kroku. */
export const biodro = (p: Budowa): number => p.noga + p.wys * 0.3;
/** Tułów, cztery nogi z kolanami i szyja z głową. `glowa` dostaje miejsce, w którym głowa łączy się z szyją. */
export function kopytne(b: Cialo, p: Budowa, glowa: (x: number, y: number) => void): Cialo {
  const { dl: L, gr, wys: H, noga, kol, tryb = 0, x: x0 = 0, kat = 0.95, schyla = -1.55, kopyto = hex('#1f1915') } = p, yc = noga + H / 2, yb = biodro(p), ciemne = razy(kol, 0.62), g = p.glowa;
  b.cienPod(x0, 0, L * 0.5);
  for (const przod of [false, true]) for (const e of [-1, 1]) {
    const x = x0 + (przod ? L * 0.33 : -L * 0.36), z = e * gr * 0.27, kolano = noga * 0.52, dx = przod ? 0.01 : -L * 0.035;
    b.staw({ x, y: yb, kolano, chod: (przod ? 1 : -1) * e }, () => {
      b.czlon([[x, yb + H * 0.12, z], [x + (przod ? 0 : 0.03), noga * 0.86, z], [x + dx, kolano, z], [x + (przod ? 0 : -L * 0.02), noga * 0.13, z]], [gr * (przod ? 0.2 : 0.27), gr * (przod ? 0.155 : 0.19), gr * 0.1, gr * 0.075], (t) => (t < 0.35 ? razy(kol, 0.82) : ciemne), tryb);
      b.przekroje('y', [[x + (przod ? 0.02 : 0), 0.015, z, gr * 0.13, gr * 0.16], [x + (przod ? 0.01 : -0.01), noga * 0.14, z, gr * 0.09, gr * 0.1]], kopyto, { boki: 6 });
    });
  }
  const brzuch = (_t: number, a: number): V => (a >= 5 && a <= 6 ? razy(kol, 0.72) : a === 1 || a === 2 ? razy(kol, 1.06) : kol);
  b.przekroje('x', [[x0 - L * 0.47, yc + H * 0.08, 0, gr * 0.3, H * 0.36], [x0 - L * 0.32, yc + H * 0.05, 0, gr * 0.47, H * 0.48], [x0 - L * 0.05, yc - H * 0.03, 0, gr * 0.5, H * 0.47], [x0 + L * 0.2, yc + H * 0.02, 0, gr * 0.48, H * 0.51], [x0 + L * 0.42, yc + H * 0.08, 0, gr * 0.34, H * 0.42]], brzuch, { tryb });
  if (p.grzbiet) b.przekroje('x', [[x0 - L * 0.06, noga + H * 0.8, 0, gr * 0.2, H * 0.12], [x0 + L * 0.18, noga + H * 0.82 + p.grzbiet * 0.4, 0, gr * 0.36, H * 0.2 + p.grzbiet * 0.5], [x0 + L * 0.4, noga + H * 0.72, 0, gr * 0.3, H * 0.22]], razy(kol, 0.88), { tryb });
  const nx = x0 + L * 0.38, ny = noga + H * 0.66, gx = nx + Math.cos(kat) * p.szyja, gy = ny + Math.sin(kat) * p.szyja;
  b.staw({ x: nx, y: ny, poza: schyla, luz: 0.035, cios: -0.35 }, () => {
    b.czlon([[nx - gr * 0.16, ny - H * 0.12, 0], [(nx + gx) / 2, (ny + gy) / 2, 0], [gx, gy, 0]], [gr * 0.4, gr * 0.27, gr * 0.21], razy(kol, 0.96), tryb, 8);
    b.przekroje('x', [[gx - g * 0.12, gy + g * 0.06, 0, g * 0.2, g * 0.22], [gx + g * 0.14, gy + g * 0.02, 0, g * 0.235, g * 0.27], [gx + g * 0.5, gy - g * 0.13, 0, g * 0.16, g * 0.19], [gx + g * 0.82, gy - g * 0.27, 0, g * 0.135, g * 0.15]], (t) => razy(kol, t > 0.72 ? 0.42 : 1.04), { tryb });
    for (const e of [-1, 1]) b.czlon([[gx - g * 0.06, gy + g * 0.2, e * g * 0.14], [gx - g * 0.12, gy + g * 0.5, e * g * 0.24]], [g * 0.075, g * 0.02], razy(kol, 0.75), tryb, 4);
    glowa(gx, gy);
  });
  return b;
}
/** Ogon machający na boki. */
export const ogon = (b: Cialo, pts: V[], r: number[], kol: V, tryb = 0, luz = 0.35): Cialo => b.staw({ os: 'pion', x: pts[0][0], z: pts[0][2], luz, chod: 0.2 }, () => b.czlon(pts, r, kol, tryb, 5));
/** Grzywa i ogon konia. */
export const konskie = (b: Cialo, x: number, y: number, kol: V, tryb = 0): Cialo => ogon(b, [[x, y, 0], [x - 0.14, y - 0.12, 0], [x - 0.2, y - 0.5, 0], [x - 0.14, y - 0.8, 0]], [0.06, 0.09, 0.1, 0.02], kol, tryb);
export const KON: Omit<Budowa, 'kol'> = { dl: 1.6, gr: 0.56, wys: 0.62, noga: 0.86, szyja: 0.74, glowa: 0.58 };
/** Grzywa leży na karku, więc musi powstać razem z szyją. */
export const grzywa = (b: Cialo, x: number, y: number, kol: V, tryb = 0, dl = 0.74): void => { b.czlon([[x + 0.1, y + 0.16, 0], [x - 0.13, y + 0.06, 0], [x - 0.12 - dl * 0.32, y - dl * 0.45, 0], [x - 0.1 - dl * 0.55, y - dl * 0.8, 0]], [0.05, 0.075, 0.085, 0.04], kol, tryb, 5); };

/** Koń ciągnie wóz z beczkami i pakunkami; koła toczą się tyle, ile wóz przejechał. */
function woz(): Cialo {
  const b = new Cialo(141), k = KOL.siersc;
  b.cienPod(-1, 0, 1.4).blok(-1, 0.5, 0, 2.4, 0.18, 1.3, KOL.deska);
  for (const z of [-0.65, 0.65]) { b.blok(-1, 0.68, z, 2.4, 0.18, 0.09, KOL.jasna).blok(-1, 0.89, z, 2.4, 0.17, 0.09, razy(KOL.jasna, 0.85)); for (const x of [-2, -1, 0]) b.slup(x, 0.6, z * 1.06, 0.52, 0.08, KOL.belka); for (const x of [-1.7, -0.3]) b.staw({ x, y: 0.45, poza: -1 / 0.48 }, () => b.kolo(x, 0.45, z * 1.15, 0.48)); }
  b.skrzynia(-1.5, 0, 0.8, 0.2, 0.68).kula([-0.62, 0.95, 0.12], [0.4, 0.32, 0.4], GRACZ, 1).kula([-0.95, 0.88, -0.3], [0.3, 0.24, 0.26], KOL.plotno);
  for (const z of [-0.36, 0.36]) b.drag([0.1, 0.6, z], [2.3, 0.95, z], 0.05, KOL.belka);
  // chomąto i uprząż
  kopytne(b, { ...KON, kol: k, x: 1.65 }, (x, y) => { grzywa(b, x, y, KOL.belka); b.czlon([[x + 0.3, y + 0.12, -0.13], [x + 0.32, y - 0.2, -0.1], [x + 0.32, y - 0.2, 0.1], [x + 0.3, y + 0.12, 0.13]], [0.02, 0.02, 0.02, 0.02], KOL.zelazo, 0, 4); });
  b.przekroje('x', [[2.16, 1.27, 0, 0.27, 0.4], [2.26, 1.29, 0, 0.27, 0.4]], hex('#6b4030'), { otwarte: true });
  return konskie(b, 0.92, 1.42, KOL.belka);
}
Object.assign(MODELE, { woz, ...Object.fromEntries(FACHY.map((f) => [f, () => czlowiek(f)])) });
