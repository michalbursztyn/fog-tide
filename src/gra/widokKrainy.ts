// Pokazuje to, co poza osadami: wyprawy, załogi, stada i ptaki. Niczego nie rozstrzyga, czyta tylko Stan.
import { KOSCI, LEGI, N, POPIEL, TOPIEL, pole, type Punkt } from '../mapa/swiat';
import { hash } from '../mapa/szum';
import { opis, type Lokacja, type Oddzial } from './lokacje';
import { LUD, rozmiar } from './ludy';
import type { Ruch } from './modeleCialo';
import type { Zwierze } from './modeleLokacji';
import { BARWA_LUDU } from './modeleLudow';
import { ROZMIAR, jestJednostka } from './modeleWalki';
import { PROMIEN_DWORU, granica, type Stan } from './stan';
import { naDrodze } from './teren';
import { ile as ilu, rodzaje, type Wojsko } from './walka';
import { bieg, dogon, krokow, praca, skrec } from './widokRuchu';
import type { Bitwa } from './wojna';
import { BOSSY, JEDNOSTKI, MACHINY, SZKOLENIE, type Ktokolwiek, type TypLokacji } from './zasady';

/** Rysuje jedną figurkę: model, miejsce, wysokość, kierunek, skala, barwa. */
export type Rysuj = (co: string, x: number, y: number, z: number, kat: number, skala?: number, barwa?: string, jasnosc?: number, /** O ile radianów unosi przód. */ wznosi?: number, ruch?: Ruch) => void;

const GATUNEK: Partial<Record<TypLokacji, Zwierze>> = { sarny: 'sarna', tury: 'tur', tabun: 'kon' };
const SIERSC: Record<Zwierze, string[]> = { sarna: ['#8a6038', '#7a5231', '#94693f'], tur: ['#33291f', '#40301f', '#2a2320'], kon: ['#6b4a30', '#3d3029', '#8f7f69', '#7c5232'] };
const WYPAS = 7.5, W_ZAGRODZIE = 3, PLOCHLIWE = 8;
/** Jasne ptaki nad wodą, ciemne nad popiołem i kośćmi. */
const PIORA = (biom: number) => (biom === LEGI || biom === TOPIEL ? '#c4bfae' : biom === POPIEL || biom === KOSCI ? '#26211f' : '#574a3d');
const LOT = 15;
/** Promień placu w osadzie ludu: tędy chodzą mieszkańcy i straż. */
const PLAC = 4.7;

interface Sztuka { x: number; z: number; kat: number; cel: Punkt | null; czeka: number; pasie: boolean; sploszona: boolean; nr: number; /** Chwila kroku, szerokość kroku, opuszczenie głowy i zwrot na ekranie. */ faza: number; chod: number; glowa: number; zwrot: number }
/** Jeden walczący na ekranie. Zapamiętuje miejsce, więc do szyku dochodzi, a nie przeskakuje. */
interface Walczacy extends Punkt { kat: number; kto: Ktokolwiek; faza: number; chod: number }
interface Slad extends Punkt { kat: number; barwa?: string; czas: number }
/** Każdy żołnierz osobno, od pierwszego szeregu do ostatniego. */
const lista = (w: Wojsko): Ktokolwiek[] => rodzaje(w).sort((a, b) => JEDNOSTKI[a].szereg - JEDNOSTKI[b].szereg).flatMap((k) => Array<Ktokolwiek>(w[k]!).fill(k));
const MIEJSCA = { szereg: 1.25, rzad: 1.35 }, BIEG = 6, SLAD = 40;
/** Na końską derkę wsiada tylko człowiek: zwierzęta, bestie i machiny idą same. */
const siada = (k: string): boolean => !(k in SZKOLENIE) || (k !== 'konny' && !(MACHINY as string[]).includes(k) && !SZKOLENIE[k as keyof typeof SZKOLENIE].bezLudzi);
/** Ramię albo cięciwa: puszcza w chwili strzału, potem powoli wraca. */
const wystrzal = (t: number): number => (t < 0.06 ? 1 - t / 0.12 : t < 0.5 ? 0.5 * (1 - (t - 0.06) / 0.44) : (t - 0.5) * 2);
/** Ramię katapulty wyskakuje w chwili strzału, opada i czeka na następny pocisk. */
const wyrzut = (t: number): number => (t < 0.3 ? 1 - t / 0.3 : t > 0.95 ? (t - 0.95) * 20 : 0);
const Z_MGLY = 15;
const boss = (k: Ktokolwiek) => (BOSSY as Ktokolwiek[]).includes(k);
interface Klucz extends Punkt { ile: number; barwa: string; /** Sekundy od zerwania się do lotu; 0, gdy siedzą. */ lot: number; nr: number }

export class WidokKrainy {
  private readonly stada = new Map<number, Sztuka[]>();
  private readonly ptaki: Klucz[] = [];
  private czas = 0;
  private readonly walczacy = new Map<string, Walczacy[]>();
  private slady: Slad[] = [];
  /** Gdzie mgła ma się podnieść w tej klatce: tam, gdzie są bossy. */
  opary: { x: number; z: number; r: number; h: number }[] = [];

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
    this.czas += dt; this.opary = [];
    const idacy = this.oddzialy(reszta, blisko);
    for (const w of this.s.wyprawy) { idacy.push(naDrodze(w.droga, w.przeszla)); this.zMgly(w, w.z, w.przeszla); }
    for (const l of this.s.kraina.lokacje) { this.zaloga(l, blisko); if (GATUNEK[l.typ]) this.stado(l, dt, idacy, blisko); }
    this.bitwy(dt, blisko);
    this.woly(blisko);
    // Mgła, którą przynieśli Mglarze, i ta, w której sami mieszkają; bossy mają pierwszeństwo
    for (const o of this.s.osady) if (this.s.ludy.zaslona(o.id)) this.opary.unshift({ x: o.x, z: o.z, r: granica(o.poziom) + 9, h: 5.5 });
    for (const l of this.s.ludy.lista) if (l.typ === 'mglarze' && !l.miejsce.pusta) this.opary.push({ x: l.miejsce.x, z: l.miejsce.z, r: 17, h: 1.5 });
    for (const k of this.ptaki) this.lot(k, dt, idacy, blisko);
  }

  // ───────── Ludzie ─────────
  /** `droga` to przebyta odległość, z której wynika chwila kroku; `chod` mówi, jak szeroko idzie, od 0 do 1. */
  private czlowiek(fach: string, x: number, z: number, kat: number, gracz: number, droga: number, chod: number, nr: number, konno = false, cios = 0): void {
    const y = this.s.teren.podNogami(x, z), pieszo = !konno || !siada(fach) || gracz < 0, skala = ROZMIAR[fach as Ktokolwiek]?.skala ?? 1.15;
    if (!pieszo) {
      const kon: Ruch = { faza: krokow('kon', 1.05, droga) + nr * 1.3, chod }, wys = y - bieg('kon', 1.05, kon) + Math.sin(kon.faza * 2) * 0.03;
      this.rysuj('kon', x, wys, z, kat, 1.05, SIERSC.kon[gracz], 1, 0, kon); this.rysuj(fach, x, wys + 0.92, z, kat, skala, this.barwa(fach, gracz), 1, 0, { faza: nr }); return;
    }
    const ruch: Ruch = { faza: krokow(fach, skala, droga) + nr * 1.3, chod, cios, poza: (MACHINY as string[]).includes(fach) ? droga : 0 };
    this.rysuj(fach, x, y - bieg(fach, skala, ruch), z, kat, skala, this.barwa(fach, gracz), 1, 0, ruch);
  }
  /** Wojsko ludu, które broni własnego domu, nosi barwy ludu, a nie gracza. */
  private barwa(kto: string, gracz: number): string { return this.barwy[gracz] ?? BARWA_LUDU[kto === 'mglarz' ? 'mglarze' : 'gwarkowie']; }
  /** Rysuje oddziały w drodze i na miejscu, zwraca pozycje ich czoła. */
  private oddzialy(reszta: number, blisko: boolean): Punkt[] {
    const { kraina } = this.s, out: Punkt[] = [];
    for (const q of kraina.oddzialy) {
      if (q.faza === 'walka') { out.push(naDrodze(q.droga, q.dlugosc)); continue; }
      if (q.faza === 'praca' && (q.cel === 'podkop' || q.cel === 'mgla')) { this.kopacze(q, blisko); continue; }
      if (q.faza === 'praca') { const l = kraina.lokacja(q.miejsce)!; out.push(l); if (blisko) this.wkolo(l, q.ludzie, q.wojsko, q.gracz, q.cel === 'poluj' ? WYPAS * 0.6 : opis(l).r + (q.cel === 'posel' ? 1.6 : 0.4), 'osadnik'); continue; }
      const ile = q.przeszla + kraina.predkosc(q.gracz) * reszta, czolo = naDrodze(q.droga, ile);
      out.push(czolo);
      if (q.faza === 'oboz') { this.obozuje(q, czolo, blisko); continue; }
      if (!q.zPola) this.zMgly(q, q.osada, q.faza === 'powrot' ? q.dlugosc - ile : ile);
      if (q.gracz < 0) this.opary.push({ x: czolo.x, z: czolo.z, r: 17, h: 3.4 });
      if (blisko) this.kolumna(q, ile, czolo);
    }
    return out;
  }
  /** Ludzie latarników wychodzą z mgły daleko od domu: w tym miejscu na chwilę gęstnieje. */
  private zMgly(q: { droga: Punkt[]; faza?: string }, osada: number, odWyjscia: number): void {
    const o = this.s.osady.find((p) => p.id === osada), p = q.faza === 'powrot' ? q.droga[q.droga.length - 1] : q.droga[0];
    if (o?.odnoga === 'latarnicy' && p && odWyjscia < Z_MGLY && Math.hypot(p.x - o.x, p.z - o.z) > 14) this.opary.push({ x: p.x, z: p.z, r: 13, h: 5 * (1 - odWyjscia / Z_MGLY) + 0.6 });
  }
  /** Wojsko na zgliszczach: ognisko, wóz z łupem i ludzie dookoła. */
  private obozuje(q: Oddzial, p: Punkt, blisko: boolean): void {
    if (!blisko) return;
    const { podNogami } = this.s.teren, y = podNogami.call(this.s.teren, p.x, p.z);
    for (let i = 0; i < 6; i++) { const t = (this.czas * 0.3 + i / 6) % 1; this.rysuj('klab', p.x + t * 0.9, y + 0.3 + t * 3.2, p.z + Math.sin(i + t * 4) * 0.2, i, 0.16 + Math.sin(t * Math.PI) * 0.36, i % 3 || t > 0.3 ? '#6f6b66' : '#d9742a', 1); }
    if (q.lup.material || q.lup.zywnosc) this.rysuj('woz', p.x + 2.6, podNogami.call(this.s.teren, p.x + 2.6, p.z - 2.2), p.z - 2.2, 0.6, 1.05, this.barwy[q.gracz]);
    this.wkolo(p, q.lup.ludzie ?? 0, q.wojsko, q.gracz, 3.2 + Math.min(3, ilu(q.wojsko) * 0.12), 'wolny');
  }
  /** Gwarkowie kopią pod murem: widać ich i kurz, który leci z dołu. */
  private kopacze(q: Oddzial, blisko: boolean): void {
    if (!blisko) return;
    const p = naDrodze(q.droga, q.dlugosc), { teren } = this.s, o = this.s.osada(q.miejsce), poza = Math.max(1, (granica(o.poziom) + 1.8) / Math.hypot(p.x - o.x, p.z - o.z));
    // Osada mogła w tym czasie urosnąć, a kopacze zawsze stoją przed murem
    p.x = o.x + (p.x - o.x) * poza; p.z = o.z + (p.z - o.z) * poza;
    lista(q.wojsko).forEach((k, i) => { const x = p.x - Math.sin(p.kat) * (i - 0.5) * 1.6, z = p.z + Math.cos(p.kat) * (i - 0.5) * 1.6; this.czlowiek(k, x, z, p.kat, q.gracz, 0, 0, i, false, praca(this.czas * 0.85 + i * 0.4)); });
    for (let i = 0; i < 6; i++) { const t = (this.czas * 0.8 + i / 6) % 1, a = i * 1.1; this.rysuj('klab', p.x + Math.cos(p.kat) * 1.2 + Math.cos(a) * t, teren.podNogami(p.x, p.z) + t * 1.6, p.z + Math.sin(p.kat) * 1.2 + Math.sin(a) * t, i, (0.2 + t * 0.6) * (1 - t * 0.7), '#6a5a48', 0.8); }
  }
  private kolumna(q: Oddzial, ile: number, czolo: ReturnType<typeof naDrodze>): void {
    const konno = this.s.kraina.ma(q.gracz, 'konie'), { podNogami } = this.s.teren, towar = q.lup.material || q.lup.zywnosc || q.wiezie || q.towar;
    if (towar) this.rysuj('woz', czolo.x, podNogami.call(this.s.teren, czolo.x, czolo.z), czolo.z, czolo.kat, 1.05, this.barwy[q.gracz], 1, 0, { faza: krokow('woz', 1.05, ile), chod: 0.5, poza: ile / 1.05 });
    const zolnierze = lista(q.wojsko), woj = zolnierze.length, razem = woj + q.ludzie + (q.lup.ludzie ?? 0);
    for (let i = 0; i < razem; i++) {
      const p = naDrodze(q.droga, Math.max(0, ile - (towar ? 3.2 : 0) - Math.floor(i / 2) * (konno ? 2.4 : 1.3))), b = (i % 2 ? 0.6 : -0.6) * (razem > 1 ? 1 : 0) + (hash(i, q.id, 4) - 0.5) * 0.4;
      const fach = i < woj ? zolnierze[i] : i < woj + q.ludzie ? 'osadnik' : 'wolny';
      this.czlowiek(fach, p.x - Math.sin(p.kat) * b, p.z + Math.cos(p.kat) * b, p.kat, q.gracz, ile, 1, i, konno);
    }
  }
  /** Ludzie krzątają się dookoła miejsca: chodzą po łuku tam i z powrotem. */
  private wkolo(l: Punkt, ludzie: number, wojsko: Wojsko, gracz: number, r: number, fach: string): void {
    const zolnierze = lista(wojsko), n = ludzie + zolnierze.length;
    for (let i = 0; i < n; i++) {
      // Tam i z powrotem po łuku; na końcach zwalnia i odwraca się twarzą na zewnątrz
      const faza = this.czas * 0.32 + i * 1.9, luk = Math.sin(faza) * 0.4, wprzod = Math.cos(faza), kat = 1.9 + ((i + 0.5) / n - 0.5) * 4.2 + luk, k = 1 + Math.sin(i * 5.1) * 0.1, x = l.x + Math.cos(kat) * r * k, z = l.z + Math.sin(kat) * r * k;
      if (this.s.teren.chodliwe[pole(x, z)] || Math.abs(this.s.teren.podNogami(x, z) - this.s.teren.podNogami(l.x, l.z)) < 2) this.czlowiek(zolnierze[i] ?? fach, x, z, kat + (Math.PI / 2) * Math.max(-1, Math.min(1, wprzod * 5)), gracz, luk * r * k * Math.sign(wprzod), Math.min(1, Math.abs(wprzod) * r * 0.4), i);
    }
  }
  private zaloga(l: Lokacja, blisko: boolean): void {
    const bestie = l.pusta ? [] : lista(l.bestie), walczy = !!this.s.wojna.bitwa(l.id);
    if (bestie.some(boss)) this.opary.push({ x: l.x, z: l.z, r: 19, h: 4 });
    if (!blisko) return;
    if (opis(l).rodzaj === 'lud') {
      const lud = this.s.ludy.lud(l.id)!;
      if (!l.pusta && !walczy) { this.wkolo(l, 0, l.zaloga?.wojsko ?? l.bestie, l.zaloga?.gracz ?? -2, PLAC, 'wolny'); this.wkolo(l, 3 + rozmiar(lud) * 2, {}, l.zaloga?.gracz ?? -2, PLAC + 0.9, 'wolny'); }
      return;
    }
    if (!walczy) bestie.forEach((k, i) => {
      // Samotnik stoi pośrodku i patrzy dookoła, stado kręci się przy legowisku
      if (bestie.length === 1) { const kat = 1.9 + Math.sin(this.czas * 0.4) * 0.7, w = boss(k) || k === 'leszy' ? 0 : 1.2; this.zywy(k, l.x + Math.cos(1.9) * w, l.z + Math.sin(1.9) * w, kat, -1, { faza: i }); return; }
      const f = this.czas * 0.25 + i * 1.7, luk = Math.sin(f) * 0.35, w = Math.cos(f), a = 1.9 + ((i + 0.5) / bestie.length - 0.5) * 4.6 + luk, d = opis(l).r + 0.6 + Math.sin(i * 4.1) * 0.7;
      this.zywy(k, l.x + Math.cos(a) * d, l.z + Math.sin(a) * d, a + 1.5 * Math.max(-1, Math.min(1, w * 5)), -1, { faza: krokow(k, ROZMIAR[k]?.skala ?? 1.15, luk * d * Math.sign(w)) + i, chod: Math.min(1, Math.abs(w) * 1.2) });
    });
    if (l.zaloga && !walczy) this.wkolo(l, l.zaloga.ludzie, l.zaloga.wojsko, l.zaloga.gracz, opis(l).r + 0.7, 'rzemieslnik');
    else if (l.typ === 'tulacze' && !l.pusta) for (let i = 0; i < 3; i++) { const a = 1.2 + i * 1.7, x = l.x + Math.cos(a) * 2, z = l.z + Math.sin(a) * 2; this.rysuj('wolny', x, this.s.teren.podNogami(x, z), z, a + Math.PI, 1.15); }
  }
  private zywy(k: Ktokolwiek, x: number, z: number, kat: number, gracz: number, ruch: Ruch): void {
    const skala = ROZMIAR[k]?.skala ?? 1.15;
    this.rysuj(k, x, this.s.teren.podNogami(x, z) - bieg(k, skala, ruch), z, kat, skala, jestJednostka(k) ? this.barwa(k, gracz) : undefined, 1, 0, ruch);
  }

  // ───────── Bitwy ─────────
  /** Gdzie stoją obie strony: przy murze, w wyłomie albo pod głównym budynkiem. `d` to kierunek od broniących do atakujących. */
  private front(b: Bitwa): { x: number; z: number; d: Punkt; atak: number; obrona: number } | null {
    const { s } = this, o = s.osady.find((q) => q.id === b.miejsce), l = s.kraina.lokacja(b.miejsce), q = s.kraina.oddzialy.find((p) => p.miejsce === b.miejsce && p.faza === 'walka' && p.gracz === b.kto), cel = o ?? l;
    if (!q || !cel) return null;
    const skad = naDrodze(q.droga, Math.max(0, q.dlugosc - (o ? 0 : 7))), L = Math.hypot(skad.x - cel.x, skad.z - cel.z) || 1, d = { x: (skad.x - cel.x) / L, z: (skad.z - cel.z) / L };
    const lud = o ? undefined : s.ludy.lud(b.miejsce);
    if (lud) return { x: cel.x, z: cel.z, d, atak: lud.mur > 0 && b.na < 0 ? 11 : 8.6, obrona: lud.mur > 0 && b.na < 0 ? 7.6 : 5.6 };
    if (!o) return { x: cel.x, z: cel.z, d, atak: opis(l!).r + 3.4, obrona: opis(l!).r + 1.2 };
    const R = granica(o.poziom), broni = ilu(o.wojsko) || s.kraina.oddzialy.some((p) => p.miejsce === o.id && p.cel === 'wesprzyj' && p.faza === 'czeka');
    if (o.murZycie > 0) return { x: o.x, z: o.z, d, atak: R + 2, obrona: R - 1.8 };
    if (o.drugiMur > 0) return { x: o.x, z: o.z, d, atak: 8.8, obrona: 4.4 };
    return broni ? { x: o.x, z: o.z, d, atak: R - 1, obrona: R - 3.4 } : { x: o.x, z: o.z, d, atak: PROMIEN_DWORU[o.poziom] + 2.4, obrona: PROMIEN_DWORU[o.poziom] };
  }
  private bitwy(dt: number, blisko: boolean): void {
    const { s } = this, trwa = new Set<string>();
    for (const b of s.wojna.bitwy) {
      const f = this.front(b), o = s.osady.find((q) => q.id === b.miejsce), l = s.kraina.lokacja(b.miejsce);
      if (!f) continue;
      const razem = (w: Wojsko[]) => w.flatMap(lista).sort((p, q) => JEDNOSTKI[p].szereg - JEDNOSTKI[q].szereg), kraina = s.kraina.oddzialy.filter((q) => q.miejsce === b.miejsce);
      const atak = razem(kraina.filter((q) => q.faza === 'walka' && q.gracz === b.kto).map((q) => q.wojsko)), obrona = razem(o ? [o.wojsko, ...kraina.filter((q) => q.cel === 'wesprzyj' && q.faza === 'czeka').map((q) => q.wojsko)] : [l!.zaloga?.wojsko ?? l!.bestie]);
      const A = this.szyk(`${b.id}a`, atak, f, f.atak, 1, b.kto, dt, trwa), B = this.szyk(`${b.id}o`, obrona, f, f.obrona, -1, b.na, dt, trwa);
      for (const q of [...A, ...B]) if (boss(q.kto)) this.opary.push({ x: q.x, z: q.z, r: 17, h: 3.4 });
      if (!blisko) continue;
      this.bija(A, b.kto, B.length ? B : null, b.id); this.bija(B, b.na, A, b.id + 7);
      if (o && A.length) this.wieze(o.id, A);
      if (!o && b.na === LUD && A.length) for (let i = 0; i < 2; i++) this.strzal({ x: f.x + i - 0.5, z: f.z }, 6, A, b.id * 5 + i);
      // Kurz tam, gdzie obie strony się zderzają albo gdzie sypie się mur
      const m = (f.atak + f.obrona) / 2, szer = Math.min(8, 1.5 + atak.length * 0.25);
      for (let i = 0; i < 7; i++) { const t = (this.czas * 0.7 + i / 7) % 1, w = (hash(i, Math.floor(this.czas * 0.7 + i / 7), b.id) - 0.5) * 2 * szer, x = f.x + f.d.x * m - f.d.z * w, z = f.z + f.d.z * m + f.d.x * w; this.rysuj('klab', x, s.teren.podNogami(x, z) + 0.2 + t * 1.3, z, i, (0.2 + t * 0.55) * (1 - t * 0.6), '#7a6c58', 0.8); }
    }
    for (const k of this.walczacy.keys()) if (!trwa.has(k)) this.walczacy.delete(k);
    this.slady = this.slady.filter((q) => (q.czas -= dt) > 0);
    if (blisko) for (const q of this.slady) this.rysuj('slad', q.x, s.teren.podNogami(q.x, q.z) - Math.max(0, 1 - q.czas / 3) * 0.2, q.z, q.kat, 1.1, q.barwa);
  }
  /** Ustawia stronę w szeregach zwróconych do wroga. Kto ubył, zostawia po sobie ślad na ziemi. */
  private szyk(klucz: string, sklad: Ktokolwiek[], f: { x: number; z: number; d: Punkt }, odleglosc: number, str: 1 | -1, gracz: number, dt: number, trwa: Set<string>): Walczacy[] {
    trwa.add(klucz);
    const nowa = !this.walczacy.has(klucz), w = this.walczacy.get(klucz) ?? this.walczacy.set(klucz, []).get(klucz)!;
    for (let i = w.length - 1; i >= 0; i--) {
      const mam = w.filter((q) => q.kto === w[i].kto).length;
      if (mam <= sklad.filter((k) => k === w[i].kto).length) continue;
      const [p] = w.splice(w.findIndex((q) => q.kto === w[i].kto), 1);
      if (jestJednostka(p.kto) && siada(p.kto) && this.slady.length < 160) this.slady.push({ x: p.x, z: p.z, kat: p.kat + 1, barwa: this.barwa(p.kto, gracz), czas: SLAD });
    }
    const wSzeregu = Math.min(12, Math.max(3, Math.ceil(Math.sqrt(sklad.length * 2.4)))), kat = Math.atan2(-f.d.z * str, -f.d.x * str), zajete = new Set<Walczacy>();
    let szereg = 0, kolumna = 0;
    for (const [i, k] of sklad.entries()) {
      const r = ROZMIAR[k]?.r ?? 0.6, duzy = r > 1.2;
      if (kolumna >= wSzeregu || (duzy && kolumna)) { szereg++; kolumna = 0; }
      const tuz = Math.min(wSzeregu, sklad.length - i + kolumna), bok = duzy ? 0 : (kolumna - (tuz - 1) / 2) * MIEJSCA.szereg * (r > 0.8 ? 1.35 : 1), d = odleglosc + str * (szereg * MIEJSCA.rzad + (duzy ? r * 0.8 : 0) + hash(i, 3, 5) * 0.4);
      const x = f.x + f.d.x * d - f.d.z * bok, z = f.z + f.d.z * d + f.d.x * bok;
      if (duzy) { szereg += Math.ceil(r); kolumna = 0; } else kolumna++;
      let q = w.find((p) => p.kto === k && !zajete.has(p));
      if (!q) { const tyl = nowa && str < 0 ? 0 : 7; w.push((q = { kto: k, x: x + f.d.x * str * tyl, z: z + f.d.z * str * tyl, kat, faza: i * 1.3, chod: 0 })); }
      zajete.add(q);
      const dx = x - q.x, dz = z - q.z, L = Math.hypot(dx, dz), v = BIEG * dt;
      q.chod = dogon(q.chod, L > v && dt ? 1 : 0, dt * 6); q.faza += krokow(k, ROZMIAR[k]?.skala ?? 1.15, Math.min(L, v));
      if (L > v) { q.x += (dx / L) * v; q.z += (dz / L) * v; } else { q.x = x; q.z = z; }
      q.kat = skrec(q.kat, L > 1.5 ? Math.atan2(dz, dx) : kat, dt * 9);
    }
    return w;
  }
  /** Zamachy z bliska i strzały łuczników. */
  private bija(kto: Walczacy[], gracz: number, wrog: Walczacy[] | null, ziarno: number): void {
    kto.forEach((q, i) => {
      // Każdy bije we własnym rytmie: odwód, cios z krokiem do przodu i powrót. Strzelcy napinają łuk w rytm strzał
      const strzela = q.kto === 'lucznik' || q.kto === 'katapulta', f1 = strzela ? this.rytm(i + ziarno, q.kto === 'katapulta') : this.czas * (boss(q.kto) ? 0.3 : 0.55) + i * 0.37 + ziarno * 0.13;
      const cios = q.chod > 0.5 ? 0 : strzela ? (q.kto === 'katapulta' ? wyrzut : wystrzal)(f1 % 1) : praca(f1), wypad = strzela ? 0 : cios * (ROZMIAR[q.kto]?.r ?? 0.6) * 0.75;
      this.zywy(q.kto, q.x + Math.cos(q.kat) * wypad, q.z + Math.sin(q.kat) * wypad, q.kat + (strzela ? 0 : Math.sin(f1 * 2.2) * 0.15), gracz, { faza: q.faza, chod: q.chod, cios, poza: (MACHINY as string[]).includes(q.kto) ? q.faza * 0.4 : 1 - q.chod });
      if (q.kto === 'lucznik' && wrog?.length) this.strzal(q, 1.5, wrog, i + ziarno);
      if (q.kto === 'katapulta' && wrog?.length) this.strzal(q, 2.6, wrog, i + ziarno, 'pocisk');
    });
  }
  /** Rytm strzałów jednego strzelca; całkowita część to numer strzału. */
  private rytm(i: number, pocisk: boolean): number { return this.czas * (pocisk ? 0.4 : 0.75) + hash(i, 1, 21); }
  private strzal(skad: Punkt, wys: number, wrog: Walczacy[], i: number, co = 'strzala'): void {
    const t0 = this.rytm(i, co === 'pocisk'), t = (t0 % 1) / 0.5;
    if (t >= 1) return;
    const cel = wrog[Math.floor(hash(i, Math.floor(t0), 22) * wrog.length)], { podNogami } = this.s.teren, y0 = podNogami.call(this.s.teren, skad.x, skad.z) + wys, y1 = podNogami.call(this.s.teren, cel.x, cel.z) + 1, dx = cel.x - skad.x, dz = cel.z - skad.z, L = Math.hypot(dx, dz), luk = L * (co === 'pocisk' ? 0.42 : 0.16);
    this.rysuj(co, skad.x + dx * t, y0 + (y1 - y0) * t + luk * 4 * t * (1 - t), skad.z + dz * t, Math.atan2(dz, dx), 1.25, undefined, 1, Math.atan2(y1 - y0 + luk * 4 * (1 - 2 * t), L));
  }
  /** Strzały z wież i z głównego budynku. */
  private wieze(osada: number, wrog: Walczacy[]): void {
    const { s } = this, o = s.osada(osada);
    if (s.ludy.zaslona(osada)) return;
    for (let i = 0; i <= o.poziom; i++) this.strzal({ x: o.x + i - 1, z: o.z }, 6, wrog, o.id * 9 + i);
    for (const b of s.gotowe(osada, 'wieza')) if (b.pracuje) for (let i = 0; i < 2; i++) this.strzal(b, o.poziom === 2 ? 7 : 6, wrog, b.id * 3 + i);
  }
  /** Woły ciągną pług po polach właściciela. */
  private woly(blisko: boolean): void {
    if (!blisko) return;
    for (const b of this.s.budynki) {
      const o = this.s.osada(b.osada);
      if (b.rodzaj !== 'pole' || b.budowa || !b.pracuje || !this.s.kraina.ma(o.gracz, 'woly')) continue;
      const t = this.czas * 0.16 + b.id * 0.37, u = Math.sin(t) * 2.4, w = -1.6 + Math.floor((((t / Math.PI) % 5) + 5) % 5) * 0.8, c = Math.cos(b.obrot), k = Math.sin(b.obrot), x = b.x + u * c - w * k, z = b.z + u * k + w * c;
      this.rysuj('tur', x, Math.max(this.s.teren.podNogami(x, z), this.s.teren.podNogami(b.x, b.z)) + 0.12, z, b.obrot + (Math.cos(t) > 0 ? 0 : Math.PI), 0.78, '#8a765c', 1, 0, { faza: krokow('tur', 0.78, u * Math.sign(Math.cos(t))), chod: 0.5 * Math.min(1, Math.abs(Math.cos(t)) * 2), poza: 0.35 });
    }
  }

  // ───────── Zwierzęta ─────────
  private stado(l: Lokacja, dt: number, idacy: Punkt[], blisko: boolean): void {
    const gat = GATUNEK[l.typ]!, dom = l.budowa !== null, r = dom ? W_ZAGRODZIE : WYPAS, lista = this.stada.get(l.id) ?? this.stada.set(l.id, []).get(l.id)!;
    while (lista.length > l.sztuk) lista.pop();
    while (lista.length < l.sztuk) { const i = lista.length, nr = l.id * 20 + i, a = i * 2.4 + l.id, p = [1, 0.7, 0.4, 0].map((k) => { const d = Math.sqrt((i + 0.5) / 6) * r * k; return this.ziemia({ x: l.x + Math.cos(a) * d, z: l.z + Math.sin(a) * d }); }).find(Boolean) ?? l; lista.push({ x: p.x, z: p.z, kat: hash(nr, 1, 9) * 6.283, cel: null, czeka: hash(nr, 3, 9) * 6, pasie: hash(nr, 4, 9) < 0.6, sploszona: false, nr, faza: nr, chod: 0, glowa: 0, zwrot: hash(nr, 1, 9) * 6.283 }); }
    for (const q of lista) {
      // Oswojone wracają do zagrody od razu
      if (dom && !q.cel && Math.hypot(q.x - l.x, q.z - l.z) > r + 1) q.czeka = 0;
      const wrog = dom ? undefined : idacy.find((p) => Math.hypot(p.x - q.x, p.z - q.z) < PLOCHLIWE);
      if (wrog && !q.sploszona) { const a = Math.atan2(q.z - wrog.z, q.x - wrog.x) + (hash(q.nr, 5, 9) - 0.5); q.cel = this.ziemia({ x: q.x + Math.cos(a) * 9, z: q.z + Math.sin(a) * 9 }) ?? q.cel; q.sploszona = !!q.cel; }
      if (q.cel) {
        const dx = q.cel.x - q.x, dz = q.cel.z - q.z, d = Math.hypot(dx, dz), v = (q.sploszona ? 5.2 : 0.9) * dt;
        q.faza += krokow(gat, 1.1, Math.min(d, v), q.sploszona ? 1.4 : 0.7);
        q.kat = Math.atan2(dz, dx);
        if (d <= v) { q.cel = null; q.czeka = 2 + hash(q.nr, Math.floor(this.czas), 6) * 7; q.pasie = hash(q.nr, Math.floor(this.czas), 7) < 0.7; q.sploszona = false; }
        else { q.x += (dx / d) * v; q.z += (dz / d) * v; }
      } else if ((q.czeka -= dt) <= 0) {
        const a = hash(q.nr, Math.floor(this.czas * 3), 8) * 6.283, d = Math.sqrt(hash(q.nr, Math.floor(this.czas * 3), 10)) * r, p = { x: l.x + Math.cos(a) * d + (dom ? 0.9 : 0), z: l.z + Math.sin(a) * d };
        q.cel = lista.some((i) => i !== q && Math.hypot((i.cel ?? i).x - p.x, (i.cel ?? i).z - p.z) < 2) ? null : this.ziemia(p); q.czeka = q.cel ? 1 : 0.3;
      }
      // Głowa opada do trawy powoli, a podrywa się szybko; spłoszona sztuka biegnie długimi susami
      q.chod = dogon(q.chod, q.cel ? (q.sploszona ? 1.4 : 0.7) : 0, dt * 5); q.glowa = dogon(q.glowa, !q.cel && q.pasie ? 1 : 0, dt * (q.sploszona ? 4 : 1.1)); q.zwrot = skrec(q.zwrot, q.kat, dt * (q.sploszona ? 9 : 2.5));
      if (!blisko) continue;
      const ruch: Ruch = { faza: q.faza, chod: q.chod, poza: q.glowa * (0.93 + Math.sin(this.czas * 2.3 + q.nr) * 0.07) }, sus = q.sploszona ? Math.abs(Math.sin(q.faza)) * 0.2 : 0;
      this.rysuj(gat, q.x, this.s.teren.podNogami(q.x, q.z) - bieg(gat, 1.1, ruch) + sus, q.z, q.zwrot, 1.1, SIERSC[gat][q.nr % SIERSC[gat].length], 1, 0, ruch);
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
      if (!t) { const dziob = Math.sin(this.czas * 1.7 + i * 2.1 + k.nr); this.rysuj('ptakSiedzi', sx, this.s.teren.podNogami(sx, sz), sz, a0 + Math.floor(this.czas * 0.25 + i * 0.4) * 1.3, 1.25, k.barwa, 1, 0, { faza: i, poza: Math.max(0, Math.min(1, (dziob - 0.2) * 3)) * (0.75 + Math.sin(this.czas * 11 + i) * 0.25) }); continue; }
      const kat = a0 + t * (0.75 + hash(i, k.nr, 4) * 0.2), R = r0 + wGorze * (5 + hash(i, k.nr, 5) * 4), x = k.x + Math.cos(kat) * R, z = k.z + Math.sin(kat) * R;
      // Przy wzbijaniu się i lądowaniu macha bez przerwy, w górze co chwilę szybuje
      const szybuje = wGorze > 0.98 && Math.sin(t * 1.4 + i * 2) > 0.35;
      this.rysuj('ptak', x, ziemia + wGorze * (8 + hash(i, k.nr, 6) * 4), z, kat + Math.PI / 2, 1.35, k.barwa, 1, 0, { faza: szybuje ? 0.35 : this.czas * 15 + i * 1.3, chod: szybuje ? 0.5 : 0.85 });
    }
  }
}
