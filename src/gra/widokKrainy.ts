// Pokazuje wojsko i to, co poza osadami: wyprawy, załogi, stada i ptaki. Niczego nie rozstrzyga, czyta tylko Stan.
import { KOSCI, LEGI, N, POPIEL, TOPIEL, pole, type Punkt } from '../mapa/swiat';
import { hash } from '../mapa/szum';
import { opis, type Lokacja, type Oddzial } from './lokacje';
import { rozmiar } from './ludy';
import { doSzturmu, odMuru, przed } from './palisada';
import type { Ruch } from './modeleCialo';
import type { Zwierze } from './modeleLokacji';
import { BARWA_LUDU } from './modeleLudow';
import { GANEK, pamiatka } from './modeleTrofeow';
import { ROZMIAR, jestJednostka } from './modeleWalki';
import { ukryty, type Rota, type Zolnierz } from './pole';
import { PROMIEN_DWORU, granica, type Osada, type Stan } from './stan';
import { strzelec } from './szyk';
import { naDrodze } from './teren';
import { rodzaje, type Wojsko } from './walka';
import { bieg, dogon, krokow, praca, skrec } from './widokRuchu';
import { BOSSY, JEDNOSTKI, MACHINY, POLE, SZKOLENIE, TIK, TREBUSZ, type Ktokolwiek, type TypLokacji } from './zasady';

/** Rysuje jedną figurkę: model, miejsce, wysokość, kierunek, skala, barwa. */
export type Rysuj = (co: string, x: number, y: number, z: number, kat: number, skala?: number, barwa?: string, jasnosc?: number, /** O ile radianów unosi przód. */ wznosi?: number, ruch?: Ruch) => void;

const GATUNEK: Partial<Record<TypLokacji, Zwierze>> = { sarny: 'sarna', tury: 'tur', tabun: 'kon' };
const SIERSC: Record<Zwierze, string[]> = { sarna: ['#8a6038', '#7a5231', '#94693f'], tur: ['#33291f', '#40301f', '#2a2320'], kon: ['#6b4a30', '#3d3029', '#8f7f69', '#7c5232'], owca: ['#b3ab97', '#a39a85', '#bdb5a2', '#5a5148'] };
const WYPAS = 7.5, W_ZAGRODZIE = 3, PLOCHLIWE = 8;
/** Jasne ptaki nad wodą, ciemne nad popiołem i kośćmi. */
const PIORA = (biom: number) => (biom === LEGI || biom === TOPIEL ? '#c4bfae' : biom === POPIEL || biom === KOSCI ? '#26211f' : '#574a3d');
const LOT = 15;
/** Promień placu w osadzie ludu: tędy chodzą mieszkańcy i straż. */
const PLAC = 4.7;

interface Sztuka { x: number; z: number; kat: number; cel: Punkt | null; czeka: number; pasie: boolean; sploszona: boolean; nr: number; /** Chwila kroku, szerokość kroku, opuszczenie głowy i zwrot na ekranie. */ faza: number; chod: number; glowa: number; zwrot: number }
/** Jeden żołnierz na ekranie: gdzie go teraz widać i w której chwili kroku i ciosu jest. */
interface Figurka extends Punkt { zwrot: number; faza: number; chod: number; cios: number; droga: number; /** Jak bardzo krąży dookoła legowiska, od 0 do 1. */ krazy: number; klatka: number; /** Jak wysoko stoi na ganku za murem. */ wys: number }
interface Slad extends Punkt { kat: number; kto: Ktokolwiek; barwa?: string; czas: number }
/** Strzała albo kamień w locie. */
interface Leci { co: 'strzala' | 'pocisk' | 'belt' | 'smola' | 'glaz'; barwa?: string; x: number; y: number; z: number; dx: number; dy: number; dz: number; czas: number; razem: number }
/** Okrąg pod nogami zaznaczonego żołnierza. */
export interface Krag { x: number; y: number; z: number; r: number; kolor: string }
/** Każdy żołnierz osobno, od pierwszego szeregu do ostatniego. */
const lista = (w: Wojsko): Ktokolwiek[] => rodzaje(w).sort((a, b) => JEDNOSTKI[a].szereg - JEDNOSTKI[b].szereg).flatMap((k) => Array<Ktokolwiek>(w[k]!).fill(k));
const SLAD = 45, PADA = 0.5;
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
  /** Czyimi oczami patrzy ekran; `null` pokazuje wszystko, jak w powtórce. */
  oczy: number | null = null;
  /** Oddziały zaznaczone przez gracza i ten, nad którym jest kursor. */
  zaznaczone: ReadonlySet<number> = new Set();
  wskazany = 0;
  /** Okręgi pod nogami w tej klatce. */
  kregi: Krag[] = [];
  private readonly figurki = new Map<number, Figurka>();
  private slady: Slad[] = [];
  private leca: Leci[] = [];
  private nrKlatki = 0;
  private krokPola = -1;
  /** Gdzie mgła ma się podnieść w tej klatce: tam, gdzie są bossy. */
  opary: { x: number; z: number; r: number; h: number }[] = [];

  constructor(private readonly s: Stan, private readonly rysuj: Rysuj, private readonly barwy: string[], /** Na jakiej wysokości stoi budynek: na pochyłości pole leży na podmurówce. */ private readonly poziom: (b: Punkt & { id: number }) => number, /** Na czym stoi wóz: na ziemi albo na tratwie. */ private readonly podWozem: (p: Punkt & { kat: number }) => number) {
    const { swiat, chodliwe } = s.teren;
    for (let i = 0; i < 900 && this.ptaki.length < 46; i++) {
      const p = { x: 8 + hash(i, 1, swiat.seed + 77) * (N - 16), z: 8 + hash(i, 2, swiat.seed + 77) * (N - 16) };
      if (!chodliwe[pole(p.x, p.z)] || swiat.krawedz[pole(p.x, p.z)] < 3 || s.teren.woda(p.x, p.z) > 0) continue;
      if (swiat.starty.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 34) || this.ptaki.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 24)) continue;
      this.ptaki.push({ ...p, ile: 4 + Math.floor(hash(i, 3, swiat.seed) * 4), barwa: PIORA(swiat.biomAt(p.x, p.z)), lot: 0, nr: i });
    }
  }

  /** Czy to miejsce teraz widać i czy gracz już w nim był. */
  widzi(p: Punkt): boolean { return this.oczy === null || this.s.mgla.widzi(this.oczy, p); }
  zna(p: Punkt): boolean { return this.oczy === null || this.s.mgla.odkryl(this.oczy, p); }

  klatka(dt: number, reszta: number, blisko: boolean): void {
    this.czas += dt; this.opary = []; this.kregi = []; this.nrKlatki++;
    const idacy = this.oddzialy(reszta, blisko);
    for (const w of this.s.wyprawy) { const p = naDrodze(w.droga, w.przeszla); idacy.push(p); if (this.widzi(p)) this.zMgly(w, w.z, w.przeszla); }
    this.wojsko(dt, reszta, blisko, idacy);
    for (const l of this.s.kraina.lokacje) { if (blisko && this.widzi(l)) this.zaloga(l); if (GATUNEK[l.typ]) this.stado(l, dt, idacy, blisko && this.widzi(l)); }
    this.grody(blisko);
    if (blisko) { this.woly(); this.pasa(dt); this.kurz(); this.lezace(); this.dozynki(); this.wozyJarmarku(); }
    // Mgła, którą przynieśli Mglarze, i ta, w której sami mieszkają; bossy mają pierwszeństwo
    for (const o of this.s.osady) if (this.s.ludy.zaslona(o.id) && this.zna(o)) this.opary.unshift({ x: o.x, z: o.z, r: granica(o.poziom) + 9, h: 5.5 });
    for (const l of this.s.ludy.lista) if (l.typ === 'mglarze' && !l.miejsce.pusta && this.zna(l.miejsce)) this.opary.push({ x: l.miejsce.x, z: l.miejsce.z, r: 17, h: 1.5 });
    // Ptaki widać wszędzie tam, gdzie gracz już był: gdy się zrywają, ktoś tamtędy idzie, nawet jeśli jego samego nie widać
    for (const k of this.ptaki) this.lot(k, dt, idacy, blisko && this.zna(k));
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
  /** Rysuje ludzi bez broni w drodze i na miejscu, zwraca pozycje ich czoła. */
  private oddzialy(reszta: number, blisko: boolean): Punkt[] {
    const { kraina } = this.s, out: Punkt[] = [];
    for (const q of kraina.oddzialy) {
      if (q.faza === 'praca' && (q.cel === 'podkop' || q.cel === 'mgla')) { if (blisko && this.widzi(kraina.gdzie(q))) this.kopacze(q); continue; }
      if (q.faza === 'praca' || q.faza === 'czeka') { const l = kraina.lokacja(q.miejsce); if (!l) continue; out.push(l); if (blisko && this.widzi(l)) this.wkolo(l, q.ludzie, q.wojsko, q.gracz, q.cel === 'poluj' ? WYPAS * 0.6 : opis(l).r + (q.cel === 'posel' ? 1.6 : 0.4), 'osadnik'); continue; }
      const ile = q.przeszla + kraina.predkosc(q.gracz) * reszta, czolo = naDrodze(q.droga, ile);
      out.push(czolo);
      if (!this.widzi(czolo)) continue;
      if (!q.zPola) this.zMgly(q, q.osada, q.faza === 'powrot' ? q.dlugosc - ile : ile);
      if (blisko) this.kolumna(q, ile, czolo);
    }
    return out;
  }
  /** Ludzie latarników wychodzą z mgły daleko od domu: w tym miejscu na chwilę gęstnieje. */
  private zMgly(q: { droga: Punkt[]; faza?: string }, osada: number, odWyjscia: number): void {
    const o = this.s.osady.find((p) => p.id === osada), p = q.faza === 'powrot' ? q.droga[q.droga.length - 1] : q.droga[0];
    if (o?.odnoga === 'latarnicy' && p && odWyjscia < Z_MGLY && Math.hypot(p.x - o.x, p.z - o.z) > 14) this.opary.push({ x: p.x, z: p.z, r: 13, h: 5 * (1 - odWyjscia / Z_MGLY) + 0.6 });
  }
  /** Gwarkowie kopią pod murem: widać ich i kurz, który leci z dołu. */
  private kopacze(q: Oddzial): void {
    const p = naDrodze(q.droga, q.dlugosc), { teren } = this.s, o = this.s.osady.find((r) => r.id === q.miejsce);
    if (!o) return;
    // Osada mogła w tym czasie urosnąć, a kopacze zawsze stoją przed murem
    if (o.obwod) { const q = doSzturmu(o.obwod, p); Object.assign(p, przed(q, 1.9), { kat: q.kat + Math.PI }); }
    lista(q.wojsko).forEach((k, i) => { const x = p.x - Math.sin(p.kat) * (i - 0.5) * 1.6, z = p.z + Math.cos(p.kat) * (i - 0.5) * 1.6; this.czlowiek(k, x, z, p.kat, q.gracz, 0, 0, i, false, praca(this.czas * 0.85 + i * 0.4)); });
    for (let i = 0; i < 6; i++) { const t = (this.czas * 0.8 + i / 6) % 1, a = i * 1.1; this.rysuj('klab', p.x + Math.cos(p.kat) * 1.2 + Math.cos(a) * t, teren.podNogami(p.x, p.z) + t * 1.6, p.z + Math.sin(p.kat) * 1.2 + Math.sin(a) * t, i, (0.2 + t * 0.6) * (1 - t * 0.7), '#6a5a48', 0.8); }
  }
  /** Odcinek muru właśnie runął: kurz wali na obie strony i opada. */
  private readonly runely: { x: number; z: number; kat: number; dl: number; od: number }[] = [];
  runal(p: Punkt & { kat: number; dl: number }): void { this.runely.push({ ...p, od: this.czas }); }
  private kurz(): void {
    for (let i = this.runely.length - 1; i >= 0; i--) {
      const q = this.runely[i], t = (this.czas - q.od) / 2.6;
      if (t > 1 || t < 0) { this.runely.splice(i, 1); continue; }
      if (!this.widzi(q)) continue;
      for (let k = 0; k < 22; k++) {
        const bok = (hash(k, 1, 5) - 0.5) * q.dl, d = (hash(k, 2, 5) - 0.5) * 7 * Math.sqrt(t), x = q.x - Math.sin(q.kat) * bok + Math.cos(q.kat) * d, z = q.z + Math.cos(q.kat) * bok + Math.sin(q.kat) * d;
        this.rysuj('klab', x, this.s.teren.podNogami(x, z) + 0.2 + hash(k, 3, 5) * 2.4 * Math.sqrt(t), z, k, (0.5 + hash(k, 4, 5) * 1.1) * Math.min(1, t * 6) * (1 - t), '#8a7a62', 0.9);
      }
    }
  }
  private kolumna(q: Oddzial, ile: number, czolo: ReturnType<typeof naDrodze>): void {
    const konno = this.s.kraina.ma(q.gracz, 'konie'), towar = q.cel === 'lup' || q.lup.material || q.lup.zywnosc || q.wiezie || q.towar;
    if (towar) this.rysuj('woz', czolo.x, this.podWozem(czolo), czolo.z, czolo.kat, 1.05, this.barwy[q.gracz], 1, 0, { faza: krokow('woz', 1.05, ile), chod: 0.5, poza: ile / 1.05 });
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
  /** Mieszkańcy i robotnicy w lokacjach; żołnierze, którzy ich pilnują, stoją obok jako zwykłe oddziały. */
  private zaloga(l: Lokacja): void {
    if (this.s.wojna.bitwa(l.id)) return;
    if (opis(l).rodzaj === 'lud') { if (!l.pusta) this.wkolo(l, 3 + rozmiar(this.s.ludy.lud(l.id)!) * 2, {}, l.zaloga?.gracz ?? -2, PLAC + 0.9, 'wolny'); return; }
    if (l.zaloga) this.wkolo(l, l.zaloga.ludzie, {}, l.zaloga.gracz, opis(l).r + 0.7, 'rzemieslnik');
    else if (l.typ === 'tulacze' && !l.pusta) for (let i = 0; i < 3; i++) { const a = 1.2 + i * 1.7, x = l.x + Math.cos(a) * 2, z = l.z + Math.sin(a) * 2; this.rysuj('wolny', x, this.s.teren.podNogami(x, z), z, a + Math.PI, 1.15); }
  }

  // ───────── Wojsko ─────────
  /** Rysuje każdego żołnierza dokładnie tam, gdzie liczy go pole bitwy, a między krokami prowadzi go płynnie. */
  private wojsko(dt: number, reszta: number, blisko: boolean, idacy: Punkt[]): void {
    const { pole: p } = this.s.wojna, t = Math.min(1, reszta / TIK);
    if (p.tik !== this.krokPola) { this.krokPola = p.tik; if (blisko && dt) this.nowe(); }
    for (const q of p.roty) {
      // Kto kryje się w lesie, tego obcy nie zobaczy; swoim zielony okrąg mówi, że są niewidoczni
      const kryje = ukryty(q);
      if (kryje && this.oczy !== null && q.gracz !== this.oczy) continue;
      if (q.faza !== 'stoi') idacy.push({ x: q.x, z: q.z });
      const zaz = this.zaznaczone.has(q.id), r = ROZMIAR[q.kto]?.r ?? POLE[q.kto].r, skala = ROZMIAR[q.kto]?.skala ?? 1.15, barwa = jestJednostka(q.kto) ? this.barwa(q.kto, q.gracz) : undefined, wielki = boss(q.kto);
      for (const u of q.ludzie) this.zolnierz(q, u, t, reszta, dt, { blisko, r, skala, barwa, wielki, krag: zaz ? '#f1e6cc' : this.wskazany === q.id ? (q.gracz === this.oczy ? '#c9bf9f' : '#e08466') : kryje ? '#86a85a' : '' });
    }
    if (this.nrKlatki % 120 === 0) for (const [id, f] of this.figurki) if (this.nrKlatki - f.klatka > 60) this.figurki.delete(id);
    this.polegli(dt, blisko); this.pociski(dt, blisko);
  }
  private zolnierz(q: Rota, u: Zolnierz, t: number, reszta: number, dt: number, w: { blisko: boolean; r: number; skala: number; barwa?: string; wielki: boolean; krag: string }): void {
    const { teren } = this.s;
    let x = u.px + (u.x - u.px) * t, z = u.pz + (u.z - u.pz) * t, kat = u.kat;
    const byl = this.figurki.get(u.id), f: Figurka = byl ?? { x, z, zwrot: kat, faza: u.id * 1.3, chod: 0, cios: 0, droga: 0, krazy: 0, klatka: 0, wys: 0 };
    if (!byl) this.figurki.set(u.id, f);
    f.klatka = this.nrKlatki;
    // Bestie, których nikt nie zaczepia, kręcą się dookoła legowiska
    f.krazy = dogon(f.krazy, q.gracz < 0 && q.faza === 'stoi' && !w.wielki ? 1 : 0, dt * 0.9);
    if (f.krazy) {
      const a = this.czas * 0.23 + u.id * 1.7, b = this.czas * 0.19 + u.id * 2.9, d = f.krazy * (w.r > 1.2 ? 0.7 : 1.6), nx = x + Math.sin(a) * d, nz = z + Math.cos(b) * d;
      if (teren.prosto(x, z, nx, nz)) { x = nx; z = nz; if (q.faza === 'stoi') kat = Math.atan2(-Math.sin(b) * 0.19, Math.cos(a) * 0.23); }
    } else if (w.wielki && q.faza === 'stoi') kat += Math.sin(this.czas * 0.4) * 0.6;
    const L = Math.hypot(x - f.x, z - f.z), skok = L > 6;
    f.x = x; f.z = z;
    if (dt) {
      const idzie = !skok && L / dt > 0.3;
      f.chod = dogon(f.chod, idzie ? Math.min(1, L / dt / 1.6 + 0.35) : 0, dt * 6);
      if (idzie) { f.faza += krokow(q.kto, w.skala, L); f.droga += L; }
      f.zwrot = skrec(f.zwrot, kat, dt * 8);
    }
    const widac = q.gracz === this.oczy || this.widzi(f);
    if (w.wielki && widac) this.opary.push({ x, z, r: q.faza === 'stoi' ? 19 : 17, h: q.faza === 'stoi' ? 4 : 3.4 });
    if (!widac) return;
    // Łucznicy z osady, która zasłużyła na strzelców, wchodzą na ganek za murem
    const mur = q.naMurze ? this.zaMurem(q.gracz, x, z) : null;
    if (dt || !byl) f.wys = byl ? dogon(f.wys, mur ? GANEK[mur.mur] : 0, dt * 2.6) : mur ? GANEK[mur.mur] : 0;
    const y = teren.podNogami(x, z) + f.wys;
    if (w.krag) this.kregi.push({ x, y, z, r: w.r * 1.15 + 0.12, kolor: w.krag });
    if (!w.blisko) return;
    // Cios trafia dokładnie wtedy, gdy liczy go pole bitwy: potem broń wraca, a przed następnym się podnosi
    const op = POLE[q.kto], bije = q.faza === 'walczy' && u.cios > 0 && f.chod < 0.6, od = op.co - u.cios + reszta, strzela = strzelec(q.kto), c = !bije ? 0 : q.kto === 'katapulta' ? wyrzut(Math.min(1, od / op.co)) : strzela ? wystrzal(Math.min(1, od / op.co)) : praca(0.57 + Math.min(1, od / op.co));
    f.cios = dt ? dogon(f.cios, c, dt * 14) : f.cios;
    const wypad = strzela ? 0 : f.cios * w.r * 0.6, X = x + Math.cos(f.zwrot) * wypad, Z = z + Math.sin(f.zwrot) * wypad, machina = (MACHINY as string[]).includes(q.kto);
    const ruch: Ruch = { faza: f.faza, chod: f.chod, cios: f.cios, poza: machina ? f.droga : q.faza === 'walczy' ? 1 - f.chod : 0 };
    this.rysuj(q.kto, X, y - bieg(q.kto, w.skala, ruch), Z, f.zwrot, w.skala, w.barwa, 1, 0, ruch);
    this.naSobie(q, u, X, y - bieg(q.kto, w.skala, ruch), Z, f.zwrot, w.skala, w.barwa, ruch);
    // Podpalacze niosą pochodnie
    if (q.cel?.co === 'budynek' && q.kto !== 'katapulta') { const a = f.zwrot + 0.95, drga = 1 + Math.sin(this.czas * 11 + u.id) * 0.18; this.rysuj('plomien', X + Math.cos(a) * w.r * 0.95, y + (siada(q.kto) || q.kto === 'konny' ? 1.55 : 1.2), Z + Math.sin(a) * w.r * 0.95, u.id + this.czas * 2, 0.42 * drga); }
    // Kurz spod nóg walczących i z kruszonego muru
    if (bije && !strzela && od < 0.6 && u.id % 2 === 0) { const k = od / 0.6, d = w.r + 0.7; this.rysuj('klab', x + Math.cos(f.zwrot) * d + Math.sin(u.id) * k * 0.5, y + 0.15 + k * 1.1, z + Math.sin(f.zwrot) * d + Math.cos(u.id) * k * 0.5, u.id, (0.16 + k * 0.42) * (1 - k * 0.6), '#7a6c58', 0.8); }
  }
  /** Osada, za której murem stoi łucznik. */
  private zaMurem(g: number, x: number, z: number): Osada | null {
    for (const o of this.s.osady) { if (o.gracz !== g || !o.obwod || !this.s.trofea.naMurze(o) || Math.hypot(o.x - x, o.z - z) > o.obwod.najdalej + 1) continue; const d = odMuru(o.obwod, x, z); if (d < -0.6 && d > -3) return o; }
    return null;
  }
  /** Co po nagrodach widać na żołnierzu: zbroja od płatnerza, pióro weterana, proporzec osady i trofeum na żerdzi. */
  private naSobie(q: Rota, u: Zolnierz, x: number, y: number, z: number, kat: number, skala: number, barwa: string | undefined, ruch: Ruch): void {
    const siodlo = q.kto === 'konny' ? 0.92 * skala : 0, nr = q.ludzie.indexOf(u);
    if (u.zbroja) this.rysuj('zbroja', x, y + siodlo, z, kat, skala, barwa, 1, 0, ruch);
    if (u.weteran) this.rysuj('pioropusz', x, y + siodlo, z, kat, skala, barwa, 1, 0, ruch);
    if (q.proporzec && nr === (q.niesie && q.ludzie.length > 1 ? 1 : 0)) this.rysuj('sztandar', x, y + siodlo, z, kat, skala, barwa, 1, 0, ruch);
    // Znak oddziału niesie następny wolny: pierwszy ma już zajęte ręce, gdy trzyma trofeum albo proporzec osady
    if (q.znak && nr === Math.min(q.ludzie.length - 1, (q.niesie ? 1 : 0) + (q.proporzec ? 1 : 0))) this.rysuj(`znak${q.znak}`, x, y + siodlo, z, kat, skala, barwa, 1, 0, ruch);
    if (!q.niesie || nr) return;
    const t = this.s.trofea.niesie(q);
    if (!t) return;
    const X = x - Math.cos(kat) * 0.34, Z = z - Math.sin(kat) * 0.34, h = y + siodlo + 0.75 + Math.abs(Math.sin(ruch.faza)) * (ruch.chod ?? 0) * 0.09, chwieje = Math.sin(ruch.faza) * (ruch.chod ?? 0) * 0.07;
    this.rysuj('zerdz', X, h, Z, kat, 1, barwa, 1, chwieje);
    this.rysuj(pamiatka(t.co, t.rodzaj), X - Math.cos(kat) * 2.05 * chwieje, h + 2.08, Z - Math.sin(kat) * 2.05 * chwieje, kat, 0.85, barwa, 1, chwieje);
  }
  /** Trofea, które leżą na ziemi i czekają, aż ktoś je podniesie. */
  private lezace(): void {
    for (const t of this.s.trofea.lista) {
      if (t.rota || (this.oczy !== null && !this.s.trofea.zna(this.oczy, t))) continue;
      const y = this.s.teren.podNogami(t.x, t.z), kat = 0.8 + t.id * 0.7, barwa = this.barwy[t.gracz];
      this.rysuj('nosze', t.x, y, t.z, kat, 1); this.rysuj(pamiatka(t.co, t.rodzaj), t.x, y + 0.27 + Math.sin(this.czas * 1.6 + t.id) * 0.03, t.z, kat, 1.05, barwa);
      for (let i = 0; i < 5; i++) { const f = (this.czas * 0.22 + i / 5) % 1, a = i * 2.4 + t.id; this.rysuj('blask', t.x + Math.cos(a) * 0.75, y + f * 2.6, t.z + Math.sin(a) * 0.75, a, 0.5 * Math.sin(f * Math.PI)); }
    }
  }
  /** W czasie dożynek na łanie stoją snopy, a dookoła wieńca tańczą ludzie. */
  private dozynki(): void {
    for (const o of this.s.osady) {
      if (!this.s.trofea.dozynki(o)) continue;
      const pola = this.s.budynkiOsady(o.id).filter((b) => b.rodzaj === 'pole' && !b.budowa && !b.ogien && b.ulepszenie !== 'pastwisko');
      for (const [nr, b] of pola.sort((a, c) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(c.x - o.x, c.z - o.z)).entries()) {
        if (!this.widzi(b)) continue;
        const y = this.poziom(b) + 0.08, c = Math.cos(b.obrot), k = Math.sin(b.obrot), w = (u: number, v: number) => [b.x + u * c - v * k, b.z + u * k + v * c] as const;
        if (nr) { for (let i = 0; i < 5; i++) { const [x, z] = w(-2.2 + (i % 3) * 2.2 + hash(b.id, i, 21) * 0.6, i < 3 ? -1.4 : 1.3); this.rysuj('snop', x, y, z, i + b.id, 0.95 + hash(b.id, i, 22) * 0.25); } continue; }
        this.rysuj('wieniec', b.x, y, b.z, b.obrot, 1.3, this.barwy[o.gracz]);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + this.czas * 0.55, x = b.x + Math.cos(a) * 2, z = b.z + Math.sin(a) * 2; this.rysuj(i % 3 ? 'wolny' : 'rolnik', x, y + Math.abs(Math.sin(this.czas * 4 + i)) * 0.12, z, a + Math.PI / 2, 1.1, undefined, 1, 0, { faza: this.czas * 4 + i, chod: 0.6 }); }
      }
    }
  }
  /** Dopóki oferty czekają, przy jarmarku stoją wozy kupców. */
  private wozyJarmarku(): void {
    for (const b of this.s.budynki) {
      if (b.rodzaj !== 'jarmark' || b.budowa || b.ogien || !this.widzi(b)) continue;
      const o = this.s.osada(b.osada);
      if (!this.s.trofea.oferty(o).length) continue;
      for (const e of [-1, 1]) { const a = b.obrot + e * 1.25, x = b.x + Math.cos(a) * 5.4, z = b.z + Math.sin(a) * 5.4; if (this.s.teren.chodliwe[pole(x, z)]) this.rysuj('woz', x, this.s.teren.podNogami(x, z), z, b.obrot + e * 0.5, 0.95, e < 0 ? '#7a6a9a' : '#5f8a5a', 1, 0, { faza: 0, chod: 0 }); }
    }
  }
  /** To, co wydarzyło się w ostatnim kroku pola: kto padł i co wystrzelono. */
  private nowe(): void {
    const { pole: p } = this.s.wojna, { podNogami } = this.s.teren, grunt = (x: number, z: number) => podNogami.call(this.s.teren, x, z);
    for (const q of p.padli) if (this.widzi(q) && this.slady.length < 220) this.slady.push({ x: q.x, z: q.z, kat: q.kat, kto: q.kto, barwa: jestJednostka(q.kto) ? this.barwa(q.kto, q.gracz) : undefined, czas: 0 });
    for (const q of p.pociski) {
      if (!this.widzi(q) && !this.widzi({ x: q.dx, z: q.dz })) continue;
      const L = Math.hypot(q.dx - q.x, q.dz - q.z);
      if (q.co === 'glaz') this.rzuty.set(`${q.x}|${q.z}`, this.czas);
      if (this.odglosy.length < 40) this.odglosy.push({ co: q.co === 'glaz' ? 'rzut' : q.co === 'pocisk' || q.co === 'smola' ? 'wyrzut' : 'strzaly', x: q.x, z: q.z });
      this.leca.push({ co: q.co, barwa: q.co === 'belt' ? this.barwy[q.gracz ?? 0] : undefined, x: q.x, y: grunt(q.x, q.z) + q.wys, z: q.z, dx: q.dx, dy: grunt(q.dx, q.dz) + 1, dz: q.dz, czas: 0, razem: q.co === 'glaz' ? Math.min(TREBUSZ.lot, Math.max(0.6, L / 30)) : Math.max(0.22, L / (q.co === 'pocisk' || q.co === 'smola' ? 13 : 26)) });
    }
    for (const q of p.skoki) this.mgielki.push({ ...q.z, od: this.czas }, { ...q.do, od: this.czas });
  }
  /** Poległy przewraca się, a potem zostaje po nim ślad na ziemi. */
  private polegli(dt: number, blisko: boolean): void {
    this.slady = this.slady.filter((q) => (q.czas += dt) < SLAD);
    if (!blisko) return;
    for (const q of this.slady) {
      if (!this.zna(q)) continue;
      const y = this.s.teren.podNogami(q.x, q.z), skala = ROZMIAR[q.kto]?.skala ?? 1.15, maly = jestJednostka(q.kto) && siada(q.kto);
      if (q.czas < PADA || (!maly && q.czas < 6)) { const k = Math.min(1, q.czas / PADA); this.rysuj(q.kto, q.x, y - Math.max(0, q.czas - 3) * 0.4, q.z, q.kat, skala, q.barwa, 1, k * k * 1.45, { faza: 0 }); } else if (maly) this.rysuj('slad', q.x, y - Math.max(0, 1 - (SLAD - q.czas) / 3) * 0.2, q.z, q.kat + 1, 1.1, q.barwa);
    }
  }
  private pociski(dt: number, blisko: boolean): void {
    this.leca = this.leca.filter((q) => { if ((q.czas += dt) < q.razem) return true; if (q.co === 'glaz' || q.co === 'smola') this.upadly.push({ x: q.dx, y: q.dy, z: q.dz, co: q.co, od: this.czas }); if (this.odglosy.length < 40 && (q.co === 'glaz' || q.co === 'smola' || q.co === 'pocisk')) this.odglosy.push({ co: q.co === 'smola' ? 'garniec' : 'glaz', x: q.dx, z: q.dz }); return false; });
    this.upadly = this.upadly.filter((q) => this.czas - q.od < 1.3);
    if (!blisko) return;
    for (const q of this.leca) {
      const t = q.czas / q.razem, dx = q.dx - q.x, dz = q.dz - q.z, L = Math.hypot(dx, dz) || 1, luk = L * (q.co === 'pocisk' || q.co === 'smola' ? 0.42 : q.co === 'glaz' ? 0.3 : 0.16);
      // Za garncem ze smołą ciągnie się ogień i dym, za głazem sam kurz
      if (q.co === 'smola' || q.co === 'glaz') for (let i = 0; i < 4; i++) { const u = Math.max(0, t - i * (0.05 / q.razem)), y = q.y + (q.dy - q.y) * u + luk * 4 * u * (1 - u); this.rysuj(q.co === 'smola' && i < 3 ? 'plomien' : 'klab', q.x + dx * u, y - 0.1, q.z + dz * u, i + this.czas * 5, q.co === 'smola' ? 0.62 - i * 0.12 : 0.3 - i * 0.05, q.co === 'smola' && i < 3 ? undefined : '#7a7268', 0.8); }
      this.rysuj(q.co, q.x + dx * t, q.y + (q.dy - q.y) * t + luk * 4 * t * (1 - t), q.z + dz * t, Math.atan2(dz, dx), 1.25, q.barwa, 1, q.co === 'glaz' ? -this.czas * 7 : Math.atan2(q.dy - q.y + luk * 4 * (1 - 2 * t), L));
    }
    for (const q of this.upadly) for (let i = 0; i < 9; i++) { const t = (this.czas - q.od) / 1.3, a = i * 0.7, d = Math.sqrt(t) * (q.co === 'glaz' ? 3 : 1.6) * (0.5 + hash(i, 1, 6)); this.rysuj(q.co === 'smola' && i % 2 ? 'plomien' : 'klab', q.x + Math.cos(a) * d, q.y - 0.7 + Math.sin(t * Math.PI) * (0.6 + hash(i, 2, 6) * 2), q.z + Math.sin(a) * d, i, (0.35 + hash(i, 3, 6) * 0.6) * (1 - t), q.co === 'smola' && i % 2 ? undefined : '#8a7d68', 0.9); }
  }
  /** Co właśnie było słychać i gdzie; dźwięki odbiera główna pętla. */
  readonly odglosy: { co: 'rzut' | 'wyrzut' | 'strzaly' | 'glaz' | 'garniec'; x: number; z: number }[] = [];
  /** Kiedy z tego miejsca poleciał ostatni głaz, gdzie spadły pociski i gdzie ktoś przeszedł przez mgłę. */
  private readonly rzuty = new Map<string, number>();
  private upadly: { x: number; y: number; z: number; co: 'glaz' | 'smola'; od: number }[] = [];
  private mgielki: { x: number; z: number; od: number }[] = [];
  /** O ile przód ramienia trebusza jest uniesiony: po rzucie przewraca się przez oś, chwieje i powoli wraca na dół. */
  ramie(b: Punkt): number {
    const t = this.czas - (this.rzuty.get(`${b.x}|${b.z}`) ?? -99), DOL = 0.62, GORA = -1.5, g = (a: number, c: number) => { const k = Math.max(0, Math.min(1, (t - a) / (c - a))); return k * k * (3 - 2 * k); };
    return t < 0.4 ? DOL + (GORA - DOL) * (t / 0.4) ** 2 : t < 2.4 ? GORA + Math.sin((t - 0.4) * 7) * 0.22 * (1 - (t - 0.4) / 2) : GORA + (DOL - GORA) * g(2.4, 9);
  }
  /** Co żyje w budynkach odnóg: tur, który rośnie, bestie w klatkach i mgła we wrotach. */
  private grody(blisko: boolean): void {
    for (const b of this.s.budynki) {
      if (b.budowa || b.ogien || (b.rodzaj !== 'zagroda' && b.rodzaj !== 'klatki' && b.rodzaj !== 'wrota')) continue;
      const o = this.s.osada(b.osada), c = Math.cos(b.obrot), k = Math.sin(b.obrot), w = (u: number, v: number): Punkt => ({ x: b.x + u * c - v * k, z: b.z + u * k + v * c });
      if (b.rodzaj === 'wrota') {
        if (!b.pracuje || !(o.gracz === this.oczy || this.widzi(b))) continue;
        this.opary.push({ x: b.x, z: b.z, r: 8, h: 2.2 }); const dom = { x: o.x, z: o.z + PROMIEN_DWORU[o.poziom] + 2 }; if (this.widzi(dom)) this.opary.push({ ...dom, r: 6, h: 1.1 });
        continue;
      }
      if (!blisko || !this.widzi(b)) continue;
      const y = this.poziom(b) + 0.06;
      if (b.rodzaj === 'zagroda') {
        // Chodzi tam i z powrotem po zagrodzie; gdy dorośnie, dostaje rząd bojowy i czeka przy bramie na miejsce w wojsku
        const wiek = Math.max(0, Math.min(1, 1 - o.zegar.zagroda / this.s.grody.coIleTur(o))), dorosly = wiek > 0.8, stoi = wiek >= 1 || !b.pracuje, t = this.czas * 0.3 + b.id, u = stoi ? 1.2 : 0.75 + Math.sin(t) * 0.95, v = stoi ? 0 : Math.cos(t * 0.7) * 1.1, kat = stoi ? 0 : Math.atan2(-Math.sin(t * 0.7) * 0.77, Math.cos(t) * 0.95), p = w(u, v);
        this.rysuj(dorosly ? 'turBojowy' : 'tur', p.x, y, p.z, b.obrot + kat, 0.42 + wiek * 0.6, dorosly ? this.barwy[o.gracz] : SIERSC.tur[b.id % 3], 1, 0, { faza: this.czas * 1.6, chod: stoi ? 0 : 0.35, poza: stoi ? 0 : 0.2 });
      } else for (const [i, co] of (['wilkOswojony', 'utopiecOswojony', 'ghulOswojony'] as const).entries()) {
        const t = this.czas * (0.42 + i * 0.07) + b.id + i * 2, p = w(-0.3 + Math.sin(t) * 0.62, -1.8 + i * 1.8), chod = Math.abs(Math.cos(t));
        this.rysuj(co, p.x, y + 0.24, p.z, b.obrot + (Math.cos(t) > 0 ? 0 : Math.PI), 0.82, this.barwy[o.gracz], 1, 0, { faza: this.czas * 2.4 + i, chod: chod * 0.5 });
      }
    }
    // Tam, gdzie oddział wszedł w mgłę, i tam, gdzie z niej wyszedł, na chwilę gęstnieje
    this.mgielki = this.mgielki.filter((q) => this.czas - q.od < 3.2 && this.czas >= q.od);
    for (const q of this.mgielki) {
      if (!this.widzi(q)) continue;
      const t = (this.czas - q.od) / 3.2, y = this.s.teren.podNogami(q.x, q.z);
      this.opary.push({ x: q.x, z: q.z, r: 11, h: 4.5 * (1 - t) + 0.4 });
      if (blisko) for (let i = 0; i < 14; i++) { const a = i * 2.4, d = (0.8 + hash(i, 7, 6) * 3) * (0.5 + t); this.rysuj('kopec', q.x + Math.cos(a) * d, y + 0.3 + hash(i, 8, 6) * 1.4 + t * 0.9, q.z + Math.sin(a) * d, i, (0.4 + hash(i, 9, 6) * 0.5) * (1 - t) * Math.min(1, t * 12), '#a9c4be', 1.05); }
    }
  }
  /** Owce na pastwiskach: przechodzą kawałek, schylają głowę do trawy i idą dalej. */
  private readonly owce = new Map<number, Sztuka[]>();
  /** Pole, które gracz ogląda właśnie jako pastwisko, zanim je wybierze. */
  naProbe = 0;
  private pasa(dt: number): void {
    for (const b of this.s.budynki) {
      if ((b.ulepszenie !== 'pastwisko' && b.id !== this.naProbe) || b.budowa || b.ogien || !this.widzi(b)) continue;
      const c = Math.cos(b.obrot), k = Math.sin(b.obrot), y = this.poziom(b) + 0.07;
      const l = this.owce.get(b.id) ?? this.owce.set(b.id, Array.from({ length: 5 }, (_, i): Sztuka => { const a = hash(b.id, i, 91) * 6.283; return { x: -0.6 + hash(b.id, i, 92) * 2.8, z: -1.7 + hash(b.id, i, 93) * 2.7, kat: a, cel: null, czeka: hash(b.id, i, 94) * 6, pasie: i % 2 === 0, sploszona: false, nr: i, faza: i, chod: 0, glowa: 0, zwrot: a }; })).get(b.id)!;
      for (const q of l) {
        const los = (n: number) => hash(q.nr * 7 + n, Math.floor(this.czas * 3), b.id);
        if (q.cel) {
          const dx = q.cel.x - q.x, dz = q.cel.z - q.z, d = Math.hypot(dx, dz), krok = Math.min(d, dt * 0.55);
          q.kat = Math.atan2(dz, dx); q.x += (dx / (d || 1)) * krok; q.z += (dz / (d || 1)) * krok; q.faza += krokow('owca', 0.85, krok);
          if (d < 0.08) { q.cel = null; q.pasie = los(1) < 0.8; q.czeka = 2 + los(2) * 7; }
        } else if ((q.czeka -= dt) <= 0) q.cel = { x: -1 + los(3) * 3.6, z: -1.9 + los(4) * 3 };
        q.chod = dogon(q.chod, q.cel ? 0.6 : 0, dt * 5); q.glowa = dogon(q.glowa, !q.cel && q.pasie ? 1 : 0, dt * 1.6); q.zwrot = skrec(q.zwrot, q.kat, dt * 4);
        const x = b.x + q.x * c - q.z * k, z = b.z + q.x * k + q.z * c;
        this.rysuj('owca', x, y, z, b.obrot + q.zwrot, 0.85, SIERSC.owca[(b.id + q.nr) % 9 ? q.nr % 3 : 3], 1, 0, { faza: q.faza, chod: q.chod, poza: q.glowa });
      }
    }
  }
  /** Woły ciągną pług po polach właściciela. */
  private woly(): void {
    for (const b of this.s.budynki) {
      const o = this.s.osada(b.osada);
      if (b.rodzaj !== 'pole' || b.ulepszenie === 'pastwisko' || b.id === this.naProbe || b.budowa || !b.pracuje || !this.s.kraina.ma(o.gracz, 'woly') || !this.widzi(b)) continue;
      const t = this.czas * 0.16 + b.id * 0.37, u = Math.sin(t) * 2.4, w = -1.6 + Math.floor((((t / Math.PI) % 5) + 5) % 5) * 0.8, c = Math.cos(b.obrot), k = Math.sin(b.obrot), x = b.x + u * c - w * k, z = b.z + u * k + w * c;
      this.rysuj('tur', x, this.poziom(b) + 0.1, z, b.obrot + (Math.cos(t) > 0 ? 0 : Math.PI), 0.78, '#8a765c', 1, 0, { faza: krokow('tur', 0.78, u * Math.sign(Math.cos(t))), chod: 0.5 * Math.min(1, Math.abs(Math.cos(t)) * 2), poza: 0.35 });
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
