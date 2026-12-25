// Mała mapa w rogu i chorągiewki nad oddziałami. Obie rysują się na płaskich płótnach nad obrazem gry
// i pokazują tylko to, co gracz widzi albo już poznał.
import type { Scena } from '../mapa/scena';
import { BOR, KOSCI, LEGI, N, POLANA, POPIEL, TOPIEL, TURNIE, WRZOS, type Punkt } from '../mapa/swiat';
import { MGLA, opis, type Lokacja } from './lokacje';
import { LUD } from './ludy';
import { OCZEK } from './mgla';
import { rysunekZnaku } from './napisyZnakow';
import { ZNAK, zdrowie } from './panelOddzialow';
import { ukryty, type Rota } from './pole';
import type { Stan } from './stan';
import { BARWY, type Widok } from './widok';
import { BOSSY, POLE, TIK, type Ktokolwiek, type Pora } from './zasady';

type RGB = [number, number, number];
const ZIEMIA: Record<number, RGB> = { [LEGI]: [112, 128, 66], [BOR]: [58, 80, 48], [TOPIEL]: [84, 92, 62], [WRZOS]: [126, 92, 112], [TURNIE]: [134, 134, 132], [POPIEL]: [82, 72, 68], [KOSCI]: [160, 148, 120], [POLANA]: [134, 142, 76] };
const WODA: RGB = [66, 104, 122], LOD: RGB = [150, 186, 204];
/** Jaki odcień ma ziemia w każdej porze i jak mocno go widać. */
const ODCIEN: Record<Pora, [RGB, number]> = { wiosna: [[96, 132, 66], 0.12], lato: [[158, 140, 78], 0.16], jesien: [[158, 98, 48], 0.28], zima: [[212, 216, 222], 0.62] };
/** Kłęby nieodkrytej mgły: miękkie, ciemne plamy, żeby odkryty teren był na małej mapie najjaśniejszy. */
const kleb = (i: number): RGB => { const x = i % OCZEK, z = Math.floor(i / OCZEK), v = Math.sin(x * 0.31 + Math.sin(z * 0.23) * 2.1) * Math.sin(z * 0.37 + Math.sin(x * 0.19) * 1.7) * 0.5 + Math.sin(x * 0.83 + z * 0.57) * Math.sin(z * 0.71 - x * 0.45) * 0.28; return [66 + v * 17, 78 + v * 18, 88 + v * 18]; };
const BESTIE_KOLOR = '#d98a5c', LUD_KOLOR = '#d9d2c0';
export const barwaRoty = (g: number): string => (g === MGLA ? BESTIE_KOLOR : g === LUD ? LUD_KOLOR : BARWY[g]);

/** Mapa obrócona tak samo jak kamera, więc „w górę” na niej znaczy to samo co na ekranie. */
export class Minimapa {
  private readonly teren = document.createElement('canvas'); private readonly mgla = document.createElement('canvas');
  private wersja = -1; private oczy: number | null = -9 as number | null;
  private skala = 1; private kat = 0; private pora: Pora | null = null;
  /** Obrazek kładziony na mapę, na przykład miejsca, w których można założyć osadę. */
  nakladka: HTMLCanvasElement | null = null;
  constructor(readonly plotno: HTMLCanvasElement, private readonly scena: Scena) { this.mgla.width = this.mgla.height = OCZEK; }

  /** Rysuje teren nowej mapy: krainy, tarasy ze światłem od północnego zachodu i wodę. */
  ustaw(s: Stan): void {
    const { swiat } = s.teren, M = N / 2, c = this.teren; c.width = c.height = M; this.pora = s.pory.teraz;
    const [odcien, ile] = ODCIEN[this.pora];
    const k = c.getContext('2d')!, d = k.createImageData(M, M);
    for (let z = 0; z < M; z++) for (let x = 0; x < M; x++) {
      const X = x * 2 + 1, Z = z * 2 + 1, mokro = s.teren.woda(X, Z) > 0.12, p = s.teren.poziom(X, Z), obok = s.teren.poziom(Math.max(0, X - 2), Math.max(0, Z - 2)), z0 = ZIEMIA[swiat.biomAt(X, Z)], q = mokro ? (s.pory.lod ? LOD : WODA) : z0.map((v, i) => v + (odcien[i] - v) * ile);
      const j = mokro ? 1 : (0.74 + p * 0.105) * (p > obok ? 1.32 : p < obok ? 0.56 : 1) + swiat.szlak[Z * N + X] * 0.16;
      for (let i = 0; i < 3; i++) d.data[(z * M + x) * 4 + i] = Math.min(255, q[i] * j);
      d.data[(z * M + x) * 4 + 3] = 255;
    }
    k.putImageData(d, 0, 0); this.wersja = -1;
  }
  private zaslon(s: Stan, oczy: number): void {
    if (this.wersja === s.mgla.wersja && this.oczy === oczy) return;
    this.wersja = s.mgla.wersja; this.oczy = oczy;
    const k = this.mgla.getContext('2d')!, d = k.createImageData(OCZEK, OCZEK), widac = s.mgla.widac[oczy], od = s.mgla.odkryte[oczy];
    for (let i = 0; i < widac.length; i++) { const v = od[i] ? (widac[i] ? 0 : 104) : 252, kol = od[i] ? [14, 18, 22] : kleb(i); d.data.set([kol[0], kol[1], kol[2], v], i * 4); }
    k.putImageData(d, 0, 0);
  }
  /** Punkt świata pod punktem płótna. */
  gdzie(ex: number, ey: number): Punkt {
    const r = this.plotno.getBoundingClientRect(), x = (ex - r.left - r.width / 2) / this.skala, y = (ey - r.top - r.height / 2) / this.skala, k = Math.cos(this.kat), s = Math.sin(this.kat), w = (v: number) => Math.min(N - 4, Math.max(4, v));
    return { x: w(N / 2 + x * k + y * s), z: w(N / 2 - x * s + y * k) };
  }
  rysuj(s: Stan, widok: Widok, ja: number, zaznaczone: ReadonlySet<number>, czas: number): void {
    const c = this.plotno, bok = c.clientWidth, gest = Math.min(2, devicePixelRatio || 1);
    if (!bok) return;
    if (this.pora !== s.pory.teraz) this.ustaw(s);
    if (c.width !== Math.round(bok * gest)) c.width = c.height = Math.round(bok * gest);
    const k = c.getContext('2d')!, { jest } = this.scena, co = Math.cos(jest.obrot), si = Math.sin(jest.obrot), sk = (bok - 6) / (N * (Math.abs(co) + Math.abs(si)));
    this.kat = jest.obrot; this.skala = sk;
    const na = (p: Punkt): [number, number] => { const x = p.x - N / 2, z = p.z - N / 2; return [bok / 2 + (x * co - z * si) * sk, bok / 2 + (x * si + z * co) * sk]; };
    k.setTransform(gest, 0, 0, gest, 0, 0); k.clearRect(0, 0, bok, bok);
    k.save(); k.transform(co * sk, si * sk, -si * sk, co * sk, bok / 2, bok / 2); k.translate(-N / 2, -N / 2);
    k.imageSmoothingEnabled = true; k.drawImage(this.teren, 0, 0, N, N);
    if (widok.oczy !== null) { this.zaslon(s, widok.oczy); k.drawImage(this.mgla, 0, 0, N, N); }
    if (this.nakladka) k.drawImage(this.nakladka, 0, 0, N, N);
    k.lineWidth = 1.2 / sk; k.strokeStyle = 'rgba(233,226,208,.4)'; k.strokeRect(0, 0, N, N); k.restore();
    const kropka = (p: Punkt, r: number, kol: string, obwodka = 'rgba(12,13,12,.85)') => { const [x, y] = na(p); k.beginPath(); k.arc(x, y, r, 0, 6.2832); k.fillStyle = kol; k.fill(); k.lineWidth = 1; k.strokeStyle = obwodka; k.stroke(); };
    // Zalane brody: czerwone krzyżyki w poprzek rzeki
    if (s.pory.powodz) for (const b of s.pory.zalewane) if (widok.zna(b)) { const [x, y] = na(b); for (const [kol, gr] of [['#10181c', 4], ['#f0a08c', 2]] as const) { k.strokeStyle = kol; k.lineWidth = gr; k.beginPath(); k.moveTo(x - 3, y - 3); k.lineTo(x + 3, y + 3); k.moveTo(x + 3, y - 3); k.lineTo(x - 3, y + 3); k.stroke(); } }
    for (const l of s.kraina.lokacje) if (widok.zna(l) && (!l.pusta || opis(l).rodzaj === 'lud') && (opis(l).rodzaj !== 'stado' || l.sztuk)) this.lokacja(kropka, l, s);
    for (const o of s.osady) {
      if (!widok.znana(o.gracz, o)) continue;
      const [x, y] = na(o), r = 4 + o.poziom;
      k.fillStyle = BARWY[o.gracz]; k.strokeStyle = o.gracz === ja ? '#f1e6cc' : '#0d0f0f'; k.lineWidth = 1.4;
      k.beginPath(); k.moveTo(x - r, y + r * 0.9); k.lineTo(x - r, y - r * 0.2); k.lineTo(x, y - r * 1.15); k.lineTo(x + r, y - r * 0.2); k.lineTo(x + r, y + r * 0.9); k.closePath(); k.fill(); k.stroke();
    }
    for (const q of s.wojna.pole.roty) {
      if (!q.ludzie.length || (q.gracz < 0 && q.straz) || !(q.gracz === ja || (!ukryty(q) && widok.widzi(q.ludzie[0])))) continue;
      kropka(q.ludzie[0], zaznaczone.has(q.id) ? 3 : 2.3, zaznaczone.has(q.id) ? '#fff3d0' : barwaRoty(q.gracz), q.gracz === ja ? 'rgba(12,13,12,.9)' : '#2a0d08');
    }
    // Trofea: złote romby, w rękach rywala czerwone
    for (const t of s.trofea.lista) {
      if (!s.trofea.zna(ja, t)) continue;
      const [x, y] = na(t), r = 4.2;
      k.beginPath(); k.moveTo(x, y - r); k.lineTo(x + r, y); k.lineTo(x, y + r); k.lineTo(x - r, y); k.closePath(); k.fillStyle = t.rota && t.gracz !== ja ? '#ee6a45' : '#f0c85e'; k.fill(); k.lineWidth = 1.2; k.strokeStyle = '#1a1409'; k.stroke();
    }
    // Miejsce bitwy pulsuje, żeby nie trzeba było go szukać
    for (const b of s.wojna.bitwy) if (b.kto === ja || b.na === ja || widok.widzi(b)) { const [x, y] = na(b), t = (czas * 1.1) % 1; k.beginPath(); k.arc(x, y, 4 + t * 9, 0, 6.2832); k.strokeStyle = `rgba(240,130,96,${1 - t})`; k.lineWidth = 2; k.stroke(); }
    // To, co widać teraz na ekranie
    const w = (jest.widok * innerWidth) / innerHeight * sk, h = (jest.widok / Math.sin(jest.nachyl)) * sk, [x, y] = na(jest);
    k.strokeStyle = 'rgba(255,248,226,.95)'; k.lineWidth = 1.5; k.strokeRect(x - w / 2, y - h / 2, w, h);
  }
  private lokacja(kropka: (p: Punkt, r: number, kol: string, ob?: string) => void, l: Lokacja, s: Stan): void {
    const r = opis(l).rodzaj, pan = l.zaloga?.gracz ?? s.ludy.lud(l.id)?.sojusznik;
    kropka(l, r === 'wielkie' || r === 'lud' || l.typ === 'boss' ? 3.2 : 2.1, pan !== undefined && pan !== null ? BARWY[pan] : r === 'legowisko' ? '#a8502f' : r === 'wielkie' ? '#e0b25c' : r === 'lud' ? LUD_KOLOR : '#8d8a78');
  }
}

/** Chorągiewka: jeden oddział albo kilka stojących blisko siebie, gdy z daleka nie da się ich rozróżnić. */
export interface Znacznik { x: number; y: number; w: number; h: number; gracz: number; roty: Rota[] }
const SCIEZKI = new Map<Ktokolwiek, Path2D>();
const sciezka = (k: Ktokolwiek): Path2D => SCIEZKI.get(k) ?? SCIEZKI.set(k, new Path2D(ZNAK[k])).get(k)!;
export class Choragiewki {
  znaczniki: Znacznik[] = [];
  constructor(private readonly plotno: HTMLCanvasElement, private readonly scena: Scena) {}
  /** Chorągiewka pod kursorem. */
  pod(x: number, y: number): Znacznik | undefined { return this.znaczniki.findLast((q) => x > q.x - 2 && x < q.x + q.w + 2 && y > q.y - 2 && y < q.y + q.h + 5); }
  rysuj(s: Stan, widok: Widok, ja: number, zaznaczone: ReadonlySet<number>, wskazany: number, reszta: number, wolno: boolean): void {
    const c = this.plotno, gest = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight, k = c.getContext('2d')!;
    if (c.width !== Math.round(W * gest) || c.height !== Math.round(H * gest)) { c.width = Math.round(W * gest); c.height = Math.round(H * gest); }
    k.setTransform(gest, 0, 0, gest, 0, 0); k.clearRect(0, 0, W, H); this.znaczniki = [];
    if (!wolno) return;
    const daleko = this.scena.jest.widok > 78, t = Math.min(1, reszta / TIK), l: Znacznik[] = [];
    for (const q of s.wojna.pole.roty) {
      if (!q.ludzie.length) continue;
      const moj = q.gracz === ja, zaz = zaznaczone.has(q.id), bije = q.faza === 'walczy', dzikie = ((q.gracz < 0 && q.straz) || q.kto === 'pies') && !bije;
      if (dzikie ? q.id !== wskazany : !(daleko || zaz || bije || q.id === wskazany || !moj)) continue;
      let x = 0, z = 0;
      for (const u of q.ludzie) { x += u.px + (u.x - u.px) * t; z += u.pz + (u.z - u.pz) * t; }
      x /= q.ludzie.length; z /= q.ludzie.length;
      if (!moj && (ukryty(q) || !widok.widzi({ x, z }))) continue;
      const wys = (POLE[q.kto].r > 1 ? 4.6 : 2.7) + ((BOSSY as Ktokolwiek[]).includes(q.kto) ? 3 : 0), e = this.scena.naEkranie(x, s.teren.podNogami(x, z) + wys, z);
      if (e.x < -30 || e.y < -20 || e.x > W + 30 || e.y > H + 40) continue;
      const szer = daleko || !moj ? 40 : 24, juz = l.find((p) => p.gracz === q.gracz && zaznaczone.has(p.roty[0].id) === zaz && Math.abs(p.x - e.x) < szer && Math.abs(p.y - e.y) < szer * 0.65);
      if (juz) { juz.x += (e.x - juz.x) / (juz.roty.length + 1); juz.y = Math.min(juz.y, e.y); juz.roty.push(q); } else l.push({ x: e.x, y: e.y, w: 0, h: 21, gracz: q.gracz, roty: [q] });
    }
    k.font = '700 12.5px Nun,system-ui,sans-serif'; k.textBaseline = 'middle'; k.textAlign = 'left';
    // Najniższa zostaje na swoim miejscu, a te, które by ją zasłoniły, odsuwają się w górę
    for (const q of l.sort((a, b) => b.y - a.y)) for (const p of l) { if (p === q) break; if (Math.abs(p.x - q.x) < 40 && Math.abs(p.y - q.y) < 27) q.y = p.y - 27; }
    for (const q of l) this.jedna(k, q, zaznaczone.has(q.roty[0].id));
    this.mury(k, s, widok);
  }
  /** W czasie szturmu pod każdym naruszonym odcinkiem muru widać, ile jeszcze wytrzyma. */
  private mury(k: CanvasRenderingContext2D, s: Stan, widok: Widok): void {
    for (const o of s.osady) {
      const w = s.murOsady(o);
      if (!w || !s.wojna.bitwa(o.id) || !widok.znana(o.gracz, o)) continue;
      for (const q of w.odcinki) {
        const c = q.zycie / s.zycieOdcinka(o, q.brama);
        if (c <= 0 || c > 0.995 || !widok.widzi(q)) continue;
        const e = this.scena.naEkranie(q.x, s.teren.podNogami(q.x, q.z), q.z), x = Math.round(e.x) - 21, y = Math.round(e.y) + 7;
        k.fillStyle = 'rgba(12,13,12,.88)'; k.fillRect(x - 1.5, y - 1.5, 45, 8); k.fillStyle = 'rgba(233,226,208,.2)'; k.fillRect(x, y, 42, 5);
        k.fillStyle = c < 0.36 ? '#e08466' : c < 0.72 ? '#d9b24c' : '#c9bfa4'; k.fillRect(x, y, 42 * c, 5);
      }
    }
  }
  private readonly znaki = new Map<number, Path2D>();
  private jedna(k: CanvasRenderingContext2D, q: Znacznik, zaz: boolean): void {
    const znaki = [...new Set(q.roty.map((r) => r.znak).filter(Boolean))].slice(0, 2);
    const n = q.roty.reduce((s, r) => s + r.ludzie.length, 0), rodzaje = [...new Set(q.roty.map((r) => r.kto))].sort((a, b) => q.roty.filter((r) => r.kto === b).length - q.roty.filter((r) => r.kto === a).length).slice(0, 3), tekst = String(n), kol = barwaRoty(q.gracz);
    const szer = k.measureText(tekst).width; q.w = 8 + rodzaje.length * 15 + szer + 5 + znaki.length * 14; q.x -= q.w / 2; q.y -= q.h + 4;
    const { x, y, w, h } = q;
    k.beginPath(); k.roundRect(x, y, w, h, 3); k.fillStyle = zaz ? 'rgba(40,34,22,.95)' : 'rgba(17,18,17,.86)'; k.fill();
    k.lineWidth = zaz ? 2 : 1.6; k.strokeStyle = zaz ? '#f1e6cc' : q.roty.every(ukryty) ? '#93b765' : kol; k.stroke();
    k.beginPath(); k.moveTo(x + w / 2 - 3.5, y + h + 0.5); k.lineTo(x + w / 2 + 3.5, y + h + 0.5); k.lineTo(x + w / 2, y + h + 4.5); k.fillStyle = zaz ? '#f1e6cc' : kol; k.fill();
    k.strokeStyle = zaz ? '#f1e6cc' : '#e9e2d0'; k.lineWidth = 1.35; k.lineJoin = k.lineCap = 'round';
    rodzaje.forEach((r, i) => { k.save(); k.translate(x + 5 + i * 15, y + 2); k.scale(0.98, 0.98); k.stroke(sciezka(r)); k.restore(); });
    k.fillStyle = '#f1e6cc'; k.fillText(tekst, x + 6 + rodzaje.length * 15, y + 9.5);
    // Doświadczony oddział poznaje się po znaku obok liczby
    znaki.forEach((nr, i) => { if (!this.znaki.has(nr)) this.znaki.set(nr, new Path2D(rysunekZnaku(nr))); k.save(); k.translate(x + 10 + rodzaje.length * 15 + szer + i * 14, y + 3.5); k.scale(0.82, 0.82); k.fillStyle = '#e6bd5c'; k.fill(this.znaki.get(nr)!); k.restore(); });
    const z = zdrowie(q.roty); k.fillStyle = 'rgba(233,226,208,.18)'; k.fillRect(x + 3, y + h - 4, w - 6, 2.4); k.fillStyle = z < 0.4 ? '#e08466' : z < 0.75 ? '#d9b24c' : '#a9c97a'; k.fillRect(x + 3, y + h - 4, (w - 6) * z, 2.4);
    this.znaczniki.push(q);
  }
}
