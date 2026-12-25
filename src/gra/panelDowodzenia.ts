// Dowodzenie: kogo gracz zaznaczył, co wskazuje kursorem i jaki rozkaz z tego wynika. Sam niczego nie rozstrzyga,
// każdy ruch zamienia w rozkaz dla zasad. Podgląd szyku liczy ta sama funkcja, która potem ustawi żołnierzy.
import { Vector3 } from 'three';
import type { Scena } from '../mapa/scena';
import type { Punkt } from '../mapa/swiat';
import { MGLA, opis, type Lokacja } from './lokacje';
import { LUD, opisLudu } from './ludy';
import { liczba, mala, odmiana, opisLupu, osob, zolnierzy } from './napisy';
import { rozkazDo, skad, straznicy, NIC } from './panelLokacji';
import { silaKatapulty } from './panelOdnog';
import { oOddziale } from './panelOddzialow';
import { nazwaTrofeum, wolneOsady } from './panelTrofeow';
import { ilu } from './panelWojny';
import { POD_MUR, srodek, ukryty, umiePalic, type Rota } from './pole';
import { naMurze, odMuru, odcinekPrzy, przed, type Obwod, type Odcinek } from './palisada';
import type { Budynek, Osada, Rozkaz, Stan } from './stan';
import { przesun, ustaw, wSzyku } from './szyk';
import type { Trofeum } from './trofea';
import { ile, type Prognoza } from './walka';
import type { Widok } from './widok';
import type { Choragiewki } from './widokMapy';
import { BUDYNKI, JEDNOSTKI, NAGRODY, OGIEN, POLE, PSIARNIA } from './zasady';

export interface Gra {
  readonly stan: Stan; readonly widok: Widok; readonly ja: number;
  rozkaz(r: Rozkaz): string | null; wiesc(tekst: string, pilne?: boolean): void; zmiana(): void;
  /** Osada, budynek albo lokacja pod kursorem. */
  pod(x: number, y: number): { typ: 'osada' | 'budynek' | 'lokacja' | 'trofeum'; id: number } | null;
}
type Cel = { co: 'wrog'; rota: Rota } | { co: 'budynek'; b: Budynek } | { co: 'osada'; osada: Osada } | { co: 'mur'; osada: Osada; w: Obwod; q: Odcinek } | { co: 'lokacja'; l: Lokacja } | { co: 'trofeum'; t: Trofeum } | { co: 'ziemia'; p: Punkt };
type Strzalka = { x: number; z: number; kat: number; kolor: string; skala?: number };
/** Ile widać muru nad ziemią: bez muru, palisada, kamień. */
const WYS_MURU = [0, 2.6, 3.7];
const ZLOTY = '#f0dca6', CZERWONY = '#ee6a45', BLADY = '#b8ab84';
const odl = (a: Punkt, b: Punkt) => Math.hypot(a.x - b.x, a.z - b.z);

export class Dowodzenie {
  readonly zaznaczone = new Set<number>();
  /** Grupy pod klawiszami od 1 do 9. */
  readonly grupy = new Map<number, Set<number>>();
  /** Oddział pod kursorem. */
  wskazany = 0;
  /** Linia, którą gracz właśnie wyznacza prawym przyciskiem. */
  private linia: [Punkt, Punkt] | null = null;
  /** Ślad po wydanym rozkazie: przez chwilę widać, kto gdzie stanie. */
  private slad: { l: Strzalka[]; do: number } = { l: [], do: 0 };
  private klikniety = { rota: 0, kiedy: 0 }; private wezwana = { nr: 0, kiedy: 0 };
  private droga = { klucz: '', jest: false };
  constructor(private readonly gra: Gra, private readonly scena: Scena, private readonly znaki: Choragiewki) {}

  // ───────── Zaznaczanie ─────────
  /** Zaznaczone oddziały, które jeszcze istnieją. */
  roty(): Rota[] {
    if (!this.zaznaczone.size) return [];
    const { stan, ja } = this.gra, l = stan.wojna.pole.roty.filter((q) => q.gracz === ja && q.ludzie.length && this.zaznaczone.has(q.id));
    if (l.length !== this.zaznaczone.size) { this.zaznaczone.clear(); for (const q of l) this.zaznaczone.add(q.id); }
    return l;
  }
  moje(): Rota[] { return this.gra.stan.wojna.rotyGracza(this.gra.ja).filter((q) => q.ludzie.length && q.kto !== 'pies'); }
  /** Całe wojsko poza strażami, które pilnują kopalń i strażnic. */
  wolne(): Rota[] { return this.moje().filter((q) => !q.straz); }
  zaznacz(roty: Rota[], dodaj = false): void {
    if (!dodaj) this.zaznaczone.clear();
    for (const q of roty) if (dodaj && roty.length === 1 && this.zaznaczone.has(q.id)) this.zaznaczone.delete(q.id); else this.zaznaczone.add(q.id);
    this.gra.zmiana();
  }
  zapomnij(): void { this.zaznaczone.clear(); this.grupy.clear(); this.linia = null; this.slad = { l: [], do: 0 }; this.wskazany = 0; }
  /** Kto jest w prostokącie na ekranie. Straże tylko wtedy, gdy nie ma w nim nikogo wolnego. */
  prostokat(x0: number, y0: number, x1: number, y1: number, dodaj: boolean): void {
    const a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(y0, y1), d = Math.max(y0, y1), w = (p: { x: number; y: number }) => p.x >= a && p.x <= b && p.y >= c && p.y <= d;
    const znak = new Set(this.znaki.znaczniki.filter((q) => w({ x: q.x + q.w / 2, y: q.y + q.h / 2 })).flatMap((q) => q.roty.map((r) => r.id)));
    const sa = this.moje().filter((q) => znak.has(q.id) || q.ludzie.some((u) => w(this.naEkranie(u, 0.9)))), wolni = sa.filter((q) => !q.straz);
    this.zaznacz(wolni.length ? wolni : sa, dodaj);
  }
  private naEkranie(p: Punkt, h: number) { return this.scena.naEkranie(p.x, this.gra.stan.teren.podNogami(p.x, p.z) + h, p.z); }
  /** Oddział pod kursorem: własny albo wrogi, którego widać. */
  rotaPod(x: number, y: number): Rota | undefined {
    const { stan, widok, ja } = this.gra, znak = this.znaki.pod(x, y);
    if (znak) return znak.roty.reduce((a, b) => (b.ludzie.length > a.ludzie.length ? b : a));
    let best: Rota | undefined, naj = 1;
    for (const q of stan.wojna.pole.roty) {
      if (!q.ludzie.length || (q.gracz !== ja && ukryty(q))) continue;
      const s = this.naEkranie(q.ludzie[0], 0.8);
      if (Math.hypot(s.x - x, s.y - y) > 40 + 14 / this.scena.skalaEkranu) continue;
      const wielki = POLE[q.kto].r > 1, r = Math.max(10, (wielki ? POLE[q.kto].r * 1.3 : 0.85) / this.scena.skalaEkranu);
      for (const u of q.ludzie) { const e = this.naEkranie(u, wielki ? 1.6 : 0.8), d = Math.hypot(e.x - x, e.y - y) / r; if (d < naj && (q.gracz === ja || widok.widzi(u))) { naj = d; best = q; } }
    }
    return best;
  }
  /** Kliknięcie lewym przyciskiem. `true`, gdy trafiło w oddział. */
  klik(x: number, y: number, dodaj: boolean): boolean {
    const q = this.rotaPod(x, y), teraz = performance.now();
    // Psy słuchają tylko swojej psiarni
    if (!q || q.gracz !== this.gra.ja || q.kto === 'pies') return false;
    const grupa = this.znaki.pod(x, y)?.roty ?? [q];
    // Drugie kliknięcie zaznacza wszystkich tego samego rodzaju, których widać na ekranie
    if (this.klikniety.rota === q.id && teraz - this.klikniety.kiedy < 380) this.zaznacz(this.moje().filter((r) => r.kto === q.kto && !!r.straz === !!q.straz && this.naWidoku(r)), dodaj);
    else this.zaznacz(grupa, dodaj);
    this.klikniety = { rota: q.id, kiedy: teraz };
    return true;
  }
  private naWidoku(q: Rota): boolean { const e = this.naEkranie(srodek(q), 0.8); return e.x > 0 && e.y > 0 && e.x < innerWidth && e.y < innerHeight; }
  wszyscy(): void { const l = this.wolne(); if (l.length) this.zaznacz(l); else this.gra.wiesc('Nie masz teraz wolnych oddziałów', true); }
  zapiszGrupe(nr: number): void { const l = this.roty(); if (!l.length) return; this.grupy.set(nr, new Set(l.map((q) => q.id))); this.gra.wiesc(`Grupa ${nr}: ${zolnierzy(ilu(l))}`); this.gra.zmiana(); }
  grupa(nr: number): Rota[] { const g = this.grupy.get(nr); return g ? this.moje().filter((q) => g.has(q.id)) : []; }
  /** Zaznacza grupę; wezwana dwa razy pod rząd zwraca miejsce, na które ma popatrzeć kamera. */
  wezwij(nr: number): Punkt | null {
    const l = this.grupa(nr), teraz = performance.now(), znow = this.wezwana.nr === nr && teraz - this.wezwana.kiedy < 450;
    this.wezwana = { nr, kiedy: teraz };
    if (!l.length) return null;
    this.zaznacz(l);
    return znow ? srodek(l[0]) : null;
  }

  // ───────── Rozkazy ─────────
  /** Co stoi pod kursorem, kiedy gracz wydaje rozkaz. */
  cel(x: number, y: number): Cel | null {
    const { stan, ja } = this.gra, q = this.rotaPod(x, y);
    if (q && q.gracz !== ja && q.gracz !== LUD) return { co: 'wrog', rota: q };
    const co = q ? null : this.gra.pod(x, y), mur = q ? null : this.murPod(x, y, co);
    if (mur && mur.osada.gracz !== ja) return { co: 'mur', ...mur };
    if (co?.typ === 'lokacja') return { co: 'lokacja', l: stan.kraina.lokacja(co.id)! };
    if (co?.typ === 'trofeum') return { co: 'trofeum', t: stan.trofea.lista.find((t) => t.id === co.id)! };
    if (co) { const o = co.typ === 'osada' ? stan.osady.find((r) => r.id === co.id) : stan.osady.find((r) => r.id === stan.budynek(co.id)?.osada), b = co.typ === 'budynek' ? this.doPodpalenia(co.id, this.roty()) : null; if (b) return { co: 'budynek', b }; if (o && o.gracz !== ja) return { co: 'osada', osada: o }; }
    const p = this.scena.punkt(x, y);
    return p && { co: 'ziemia', p };
  }
  /** Budynek rywala, który zaznaczone oddziały mogą podpalić. Gdy stoi za całym murem, zostaje szturm, chyba że rzucają same katapulty. */
  private doPodpalenia(id: number, roty: Rota[]): Budynek | null {
    const { stan, ja } = this.gra, b = stan.budynek(id);
    if (!b || !roty.length || stan.osada(b.osada).gracz === ja || !stan.ogien.palny(b) || !roty.some((q) => umiePalic(q.kto))) return null;
    if (roty.every((q) => q.kto === 'katapulta')) return b;
    // Droga liczy się raz na sekundę gry, bo kursor pyta o nią w każdej klatce
    const klucz = `${id}|${roty.map((q) => q.id)}|${Math.floor(stan.czas)}|${stan.wersja}`;
    if (this.droga.klucz !== klucz) this.droga = { klucz, jest: stan.wojna.dojdzie(b, srodek(roty[0]), ja) };
    return this.droga.jest ? b : null;
  }
  /** Odcinek muru pod kursorem: mur taki, jakim go widać, od ziemi po czubki pali, albo ziemia tuż przy nim. */
  murPod(x: number, y: number, co: ReturnType<Gra['pod']>): { osada: Osada; w: Obwod; q: Odcinek } | null {
    const { stan, widok } = this.gra, p = this.scena.punkt(x, y);
    if (!p) return null;
    // Pole jest płaskie, więc muru nie zasłoni; każdy inny budynek tak, o ile stoi bliżej patrzącego
    const b = co && (co.typ === 'osada' ? stan.osady.find((o) => o.id === co.id) : co.typ === 'lokacja' ? stan.kraina.lokacja(co.id) : stan.budynek(co.id)), przod = b && !('rodzaj' in b && b.rodzaj === 'pole') ? this.naEkranie(b, 0).y : -1e9;
    const d = this.scena.camera.getWorldDirection(new Vector3()), dalej = (m: Punkt) => (p.x - m.x) * d.x + (p.z - m.z) * d.z;
    let widac: { osada: Osada; w: Obwod; q: Odcinek } | null = null, naj = przod;
    for (const osada of stan.osady) {
      const w = stan.murOsady(osada);
      if (!w || odl(osada, p) > w.najdalej + 14 || !widok.znana(osada.gracz, osada)) continue;
      for (const q of w.odcinki) {
        const n = Math.ceil(q.dl / 1.2), h = q.zycie > 0 ? WYS_MURU[osada.mur] : 0.7;
        const slupy = Array.from({ length: n + 1 }, (_, i) => { const m = naMurze(w, q.od + (q.dl * i) / n); return { m, dol: this.naEkranie(m, 0), gora: this.naEkranie(m, h) }; });
        for (let i = 0; i < n; i++) {
          const a = slupy[i], c = slupy[i + 1], t = (x - a.dol.x) / (c.dol.x - a.dol.x);
          if (!(t >= 0 && t <= 1)) continue;
          const dol = a.dol.y + (c.dol.y - a.dol.y) * t, gora = a.gora.y + (c.gora.y - a.gora.y) * t;
          if (y <= dol + 2 && y >= gora - 2 && dol > naj && dalej(a.m) > -2) { naj = dol; widac = { osada, w, q }; }
        }
      }
    }
    if (widac) return widac;
    for (const osada of stan.osady) {
      const w = stan.murOsady(osada);
      if (!w || odl(osada, p) > w.najdalej + 4 || !widok.znana(osada.gracz, osada)) continue;
      if (Math.abs(odMuru(w, p.x, p.z)) < (co ? 1.1 : 2.4)) return { osada, w, q: odcinekPrzy(w, p) };
    }
    return null;
  }
  private kierunek(p: Punkt, roty: Rota[]): number { let x = 0, z = 0; for (const q of roty) { const s = srodek(q); x += s.x / roty.length; z += s.z / roty.length; } return Math.hypot(p.x - x, p.z - z) < 1 ? roty[0].kat : Math.atan2(p.z - z, p.x - x); }
  /** Prawy przycisk: rozkaz zależy od tego, na co wskazuje. */
  rozkaz(c: Cel | null): boolean {
    const roty = this.roty();
    if (!c || !roty.length) return false;
    if (c.co === 'wrog') { const s = srodek(c.rota); return this.wyslij(roty, s, this.kierunek(s, roty), 0, { naRote: c.rota.id }); }
    if (c.co === 'budynek') return this.wyslij(roty, c.b, this.kierunek(c.b, roty), 0, { naBudynek: c.b.id });
    if (c.co === 'osada') return this.naOsade(c.osada.id);
    if (c.co === 'mur') {
      const { w, q } = c;
      if (!this.wyslij(roty, q, this.kierunek(q, roty), 0, { naOsade: c.osada.id })) return false;
      // Strzałki stają wzdłuż odcinka, w który uderzą
      const n = 6; this.pokaz(Array.from({ length: n }, (_, i) => { const m = naMurze(w, q.od + ((i + 0.5) * q.dl) / n); return { ...przed(m, 2.4), kat: m.kat + Math.PI, kolor: CZERWONY, skala: 1.5 }; }));
      return true;
    }
    if (c.co === 'lokacja') return this.naLokacje(c.l, roty);
    if (c.co === 'trofeum') return this.poTrofeum(c.t, roty);
    return this.wyslij(roty, c.p, this.kierunek(c.p, roty), 0);
  }
  /** Rozkaz z małej mapy albo z przycisku: na wskazane miejsce. */
  idz(p: Punkt, roty = this.roty()): boolean { return !!roty.length && this.wyslij(roty, p, this.kierunek(p, roty), 0); }
  naOsade(id: number): boolean {
    const { stan } = this.gra, roty = this.roty(), m: Punkt | undefined = stan.osady.find((o) => o.id === id) ?? stan.kraina.lokacja(id);
    return !!m && !!roty.length && this.wyslij(roty, m, this.kierunek(m, roty), 0, { naOsade: id });
  }
  private wyslij(roty: Rota[], p: Punkt, kat: number, szer: number, atak: { naRote?: number; naOsade?: number; naBudynek?: number } = {}): boolean {
    const zle = this.gra.rozkaz({ typ: 'marsz', roty: roty.map((q) => q.id), x: p.x, z: p.z, kat, szer, ...atak });
    if (zle) { this.gra.wiesc(zle, true); return false; }
    const wrogi = atak.naRote || atak.naOsade || atak.naBudynek, dom = atak.naBudynek ? this.gra.stan.budynek(atak.naBudynek) : undefined;
    this.pokaz(wrogi ? this.wokol(p, atak.naOsade ? 9 : dom ? BUDYNKI[dom.rodzaj].r + 1.6 : 3.4) : this.miejsca(roty, p, kat, szer, ZLOTY));
    return true;
  }
  private pokaz(l: Strzalka[]): void { this.slad = { l, do: performance.now() + 1500 }; }
  /** Strzałki dookoła celu ataku, zwrócone do środka. */
  private wokol(p: Punkt, r: number): Strzalka[] { const n = Math.max(6, Math.round(r * 1.5)); return Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832; return { x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, kat: a + Math.PI, kolor: CZERWONY, skala: 1.5 }; }); }
  /** Gdzie stanie każdy żołnierz, gdy dojdzie. */
  private miejsca(roty: Rota[], p: Punkt, kat: number, szer: number, kolor: string): Strzalka[] {
    const m = ustaw(roty.map((q) => ({ id: q.id, kto: q.kto, ile: q.ludzie.length })), p, kat, szer);
    return roty.flatMap((q) => { const s = m.get(q.id)!, n = q.ludzie.length; return q.ludzie.map((_, i) => { const w = wSzyku(i, n, q.kto); return { ...przesun(s, kat, w.bok, w.tyl), kat, kolor, skala: Math.max(1, POLE[q.kto].r * 1.5) }; }); });
  }
  /** Osada, której to trofeum najbardziej się przyda: najbliższa z tych, które mają na nie miejsce. */
  private dokad(t: Trofeum, roty: Rota[]): Osada | undefined { const { stan, ja } = this.gra; return wolneOsady(stan, ja, t).find((o) => !stan.czemuNie(ja, { typ: 'przynies', trofeum: t.id, osada: o.id, roty: roty.map((q) => q.id) })); }
  /** Po trofeum idzie jeden oddział, a reszta staje przy nim, żeby je osłonić. */
  private poTrofeum(t: Trofeum, roty: Rota[]): boolean {
    const { stan, ja } = this.gra, nosza = roty.filter((q) => stan.trofea.nosi(q)), o = this.dokad(t, nosza);
    if (!nosza.length) this.gra.wiesc('Trofeum unosi tylko piechota albo konni, którzy niczego nie pilnują', true);
    if (!nosza.length || !o) return this.wyslij(roty, t, this.kierunek(t, roty), 0);
    const niesie = stan.trofea.kto(ja, t, nosza.map((q) => q.id))!, reszta = roty.filter((q) => q !== niesie);
    if (reszta.length) this.gra.rozkaz({ typ: 'marsz', roty: reszta.map((q) => q.id), x: t.x, z: t.z, kat: this.kierunek(t, roty), szer: 0 });
    const zle = this.gra.rozkaz({ typ: 'przynies', trofeum: t.id, osada: o.id, roty: [niesie.id] });
    if (zle) { this.gra.wiesc(zle, true); return false; }
    this.pokaz(this.wokol(t, 2.2).map((q) => ({ ...q, kolor: ZLOTY })));
    return true;
  }
  /** Do miejsca na mapie: legowisko atakują, kopalnię obsadzają, a resztę tylko odwiedzają. */
  private naLokacje(l: Lokacja, roty: Rota[]): boolean {
    const { stan, ja } = this.gra, { kraina, wojna } = stan, op = opis(l), z = l.zaloga, straz = wojna.straz(l), kat = this.kierunek(l, roty);
    if (op.rodzaj === 'legowisko' && !l.pusta && straz.length) return this.wyslij(roty, l, kat, 0, { naRote: straz[0].id });
    // Obok miejsca, od tej strony, z której przyszli
    const obok = { x: l.x - Math.cos(kat) * (op.r + 3), z: l.z - Math.sin(kat) * (op.r + 3) }, tam = stan.teren.najblizsze(obok.x, obok.z, 1) >= 0 ? obok : l;
    const obsadza = kraina.doObsady(l) || (op.rodzaj === 'lud' && !!z), trzeba = Math.max(1, op.wojownicy ?? 0) - (z?.gracz === ja ? kraina.wyznaczeni(ja, l) : 0);
    if (!obsadza || trzeba <= 0) return this.wyslij(roty, tam, kat, 0);
    // Na straży zostaje tylko tylu, ilu trzeba; reszta staje obok i dalej jest wolna
    const staja = straznicy(stan, ja, l, roty), o = skad(stan, ja, l, 'zajmij', NIC, staja), zle = !staja.length ? 'Machiny nie staną na straży' : o ? this.gra.rozkaz(rozkazDo(o, l, 'zajmij', staja)) : 'Nie masz osady, z której przyjdą robotnicy';
    if (zle) { this.gra.wiesc(`${op.nazwa}: ${mala(zle)}. Wojsko stanie obok`, true); return this.wyslij(roty, tam, kat, 0); }
    const reszta = roty.filter((q) => !staja.includes(q)), wrog = z && z.gracz !== ja ? straz.find((q) => stan.mgla.widziRote(ja, q)) : undefined;
    if (reszta.length) this.gra.rozkaz({ typ: 'marsz', roty: reszta.map((q) => q.id), x: tam.x, z: tam.z, kat, szer: 0, ...(wrog ? { naRote: wrog.id } : {}) });
    this.pokaz(this.wokol(l, op.r + 1).map((q) => (wrog ? q : { ...q, kolor: ZLOTY })));
    return true;
  }
  polecenie(co: string): void {
    const roty = this.roty(), ids = roty.map((q) => q.id);
    if (!roty.length) return;
    let zle: string | null = null;
    if (co === 'stoj' || co === 'dodomu' || co === 'polacz') zle = this.gra.rozkaz({ typ: co, roty: ids });
    if (co === 'polowa') {
      const rodzaje = new Map<string, Rota[]>();
      for (const q of roty) (rodzaje.get(q.kto) ?? rodzaje.set(q.kto, []).get(q.kto)!).push(q);
      if ([...rodzaje.values()].every((l) => l.length === 1)) zle = this.gra.rozkaz({ typ: 'podziel', roty: ids });
      // Z każdego rodzaju zostaje co drugi oddział, więc obie połowy mają podobny skład
      else this.zaznacz([...rodzaje.values()].flatMap((l) => l.filter((_, i) => i % 2 === 0)));
    }
    if (zle) this.gra.wiesc(zle, true);
    this.gra.zmiana();
  }

  // ───────── Linia frontu ─────────
  /** Gracz ciągnie prawym przyciskiem: od lewego do prawego skrzydła, przodem od siebie. */
  ciagnie(a: Punkt, b: Punkt): void { this.linia = [a, b]; }
  zLinii([a, b]: [Punkt, Punkt]): { p: Punkt; kat: number; szer: number } { return { p: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, kat: Math.atan2(b.z - a.z, b.x - a.x) - Math.PI / 2, szer: Math.max(3, odl(a, b)) }; }
  pusc(wydaj: boolean): void {
    const l = this.linia, roty = this.roty(); this.linia = null;
    if (!l || !wydaj || !roty.length) return;
    const { p, kat, szer } = this.zLinii(l);
    this.wyslij(roty, p, kat, szer);
  }
  /** Strzałki na ziemi w tej klatce: podgląd linii, ślad rozkazu i cele tych, którzy jeszcze idą. */
  klatka(): void {
    const roty = this.roty(), l: Strzalka[] = [];
    if (this.linia && roty.length) { const { p, kat, szer } = this.zLinii(this.linia); l.push(...this.miejsca(roty, p, kat, szer, ZLOTY)); } else if (performance.now() < this.slad.do) l.push(...this.slad.l);
    else for (const q of roty) if (q.faza === 'idzie' && !q.cel) l.push({ x: q.post.x, z: q.post.z, kat: q.post.kat, kolor: BLADY, skala: 1.7 });
    this.gra.widok.pokazSzyk(l);
    this.gra.widok.zaznaczone(this.zaznaczone, this.wskazany);
  }

  // ───────── Podpowiedź pod kursorem ─────────
  private szacunek(p: Prognoza | null, nasi: number): string {
    if (!p) return '';
    return p.wygrana ? `<p class="plus">Przewaga jest Twoja${p.straty[0] ? `, stracisz około ${p.straty[0]} z ${nasi}` : ''}.</p>` : `<p class="minus">Wróg ma przewagę: padnie około ${p.straty[1]} z nich.</p>`;
  }
  /** Odcinek muru: ile wytrzyma, kto go pilnuje i co zrobi prawy przycisk. */
  private oMurze(o: Osada, q: Odcinek, roty: Rota[]): string {
    const { stan, widok, ja } = this.gra, wrog = o.gracz !== ja, widac = !wrog || widok.widzi(q), caly = stan.zycieOdcinka(o, q.brama), wyl = q.zycie <= 0, wiez = stan.wojna.ogien(o, przed(q, 2)).ilu;
    const nazwa = !widac ? (q.brama ? 'Brama' : 'Odcinek muru') : wyl ? (q.brama ? 'Wyłamana brama' : 'Wyłom') : q.brama ? 'Brama' : 'Odcinek muru';
    let h = `<b>${o.nazwa}: ${mala(nazwa)}</b>`;
    if (!widac) h += '<p>Nie widać, w jakim jest stanie.</p>';
    else if (wyl) h += wrog ? '<p>Tędy można wejść do środka.</p>' : `<p>${stan.wojna.bitwa(o.id) ? 'Naprawa zacznie się po bitwie.' : 'Trwa naprawa.'}</p>`;
    else h += `<p>Wytrzyma jeszcze ${liczba(Math.round(q.zycie))} z ${liczba(caly)}${q.brama ? '. Brama jest słabsza od reszty muru' : ''}.</p>`;
    if (!q.dostep && !wyl) return `${h}<p>${wrog ? 'Nie da się tu podejść: wojsko uderzy w najbliższe dostępne miejsce.' : 'Od tej strony nikt nie podejdzie.'}</p>`;
    h += `<p>${wiez ? `Dosięga tu ${odmiana(wiez, 'strzelnica', 'strzelnice', 'strzelnic')}.` : 'Nie dosięga tu żadna strzelnica.'}</p>`;
    if (!wrog || !roty.length) return h;
    const rozne = new Set(roty.map((r) => stan.wojna.pole.predkosc(r))).size > 1 && roty.every((r) => odl(r, q) < POD_MUR);
    return `${h}<p>Prawy przycisk: ${wyl && widac ? 'wejdź tędy' : 'zrób tu wyłom'}.${rozne ? ' Szybsi zwolnią i wszyscy dojdą razem.' : ''}</p>${widac ? this.szacunek(stan.wojna.prognoza(ja, stan.wojna.sklad(roty), o.id, q.zycie), ilu(roty)) : ''}`;
  }
  /** Co jest pod kursorem i co zrobi prawy przycisk; `atak` mówi, czy kursor ma wyglądać groźnie. */
  opis(x: number, y: number): { html: string; atak: boolean; nad: boolean } {
    const { stan, ja } = this.gra, q = this.rotaPod(x, y), roty = this.roty();
    this.wskazany = q?.id ?? 0;
    const { widok } = this.gra, co = q ? null : this.gra.pod(x, y), mur = q ? null : this.murPod(x, y, co), wrogi = mur && mur.osada.gracz !== ja && roty.length ? mur : null;
    widok.wskazOdcinek(wrogi?.w ?? null, wrogi?.q ?? null);
    if (q && q.gracz === ja) return { html: q.kto === 'pies' ? `<b>${odmiana(q.ludzie.length, 'pies', 'psy', 'psów')} z psiarni</b><p>Same rzucają się na każdego obcego, który podejdzie na ${PSIARNIA.siega} m.</p>` : oOddziale(this.znaki.pod(x, y)?.roty ?? [q], q.do ? 'Sojusznicy pod Twoją komendą. ' : ''), atak: false, nad: true };
    if (q) {
      const obok = stan.wojna.pole.roty.filter((r) => r.gracz === q.gracz && odl(srodek(r), srodek(q)) < 14 && stan.mgla.widziRote(ja, r)), lud = q.gracz === LUD && stan.ludy.lud(q.straz), wrog = !lud;
      return { html: oOddziale(obok, lud ? `${opisLudu(lud).nazwa[0]}. ` : q.gracz === MGLA ? '' : 'Rywal. ') + (wrog && roty.length ? this.szacunek(stan.wojna.wPolu(roty, obok), ilu(roty)) : ''), atak: wrog && roty.length > 0, nad: true };
    }
    if (mur && (wrogi || !co)) return { html: this.oMurze(mur.osada, mur.q, roty), atak: !!wrogi, nad: true };
    if (!co) return { html: '', atak: false, nad: false };
    if (co.typ === 'trofeum') {
      const t = stan.trofea.lista.find((r) => r.id === co.id)!, nosza = roty.filter((r) => stan.trofea.nosi(r)), o = nosza.length ? this.dokad(t, nosza) : undefined;
      return { html: `<b>Trofeum: ${nazwaTrofeum(t)}</b><p>${!roty.length ? 'Kliknij, żeby zobaczyć, co odblokuje.' : o ? `Prawy przycisk: zanieś do osady ${o.nazwa}. Odblokuje: ${mala(NAGRODY[o.kierunek!][t.co].nazwa)}.` : 'Prawy przycisk: podejdź.'}</p>`, atak: false, nad: true };
    }
    if (!roty.length) return { html: '', atak: false, nad: true };
    const w = stan.wojna.sklad(roty), n = ile(w);
    if (co.typ === 'lokacja') {
      const l = stan.kraina.lokacja(co.id)!, op = opis(l), straz = stan.wojna.straz(l), pan = this.gra.widok.trzyma(l);
      if (op.rodzaj === 'legowisko' && !l.pusta) return { html: `<b>${l.typ === 'boss' && straz[0] ? JEDNOSTKI[straz[0].kto].nazwa[0] : op.nazwa}</b><p>Prawy przycisk: atak.</p>${this.szacunek(stan.wojna.prognoza(ja, w, l.id), n)}`, atak: true, nad: true };
      if (pan !== null && pan !== ja) return { html: `<b>${op.nazwa}</b><p>Trzyma to rywal. Prawy przycisk: zdobądź.</p>${this.gra.widok.widzi(l) ? this.szacunek(stan.wojna.prognoza(ja, w, l.id), n) : ''}`, atak: true, nad: true };
      if (stan.kraina.doObsady(l) && !l.zaloga) { const o = skad(stan, ja, l, 'zajmij', NIC, roty), p = o && stan.kraina.potrzeba(o, l, 'zajmij'), zle = o && stan.czemuNie(ja, rozkazDo(o, l, 'zajmij', roty)); return { html: `<b>${op.nazwa}</b><p>Prawy przycisk: obsadź.${p ? ` Na straż idzie co najmniej ${Math.max(1, p.min)} z zaznaczonych${p.ludzie ? `. Potrzeba też: ${osob(p.ludzie)} z osady ${o.nazwa}` : ''}${p.material ? ` i ${p.material} materiałów` : ''}.` : ''}</p>${zle ? `<span class="minus">${zle}</span>` : ''}`, atak: false, nad: true }; }
      return { html: `<b>${op.rodzaj === 'lud' ? opisLudu(stan.ludy.lud(l.id)!).nazwa[0] : op.nazwa}</b><p>Prawy przycisk: podejdź.</p>`, atak: false, nad: true };
    }
    const o = co.typ === 'osada' ? stan.osady.find((r) => r.id === co.id) : stan.osady.find((r) => r.id === stan.budynek(co.id)?.osada);
    if (!o || o.gracz === ja) return { html: '', atak: false, nad: true };
    const widac = this.gra.widok.widzi(o), b = co.typ === 'budynek' ? stan.budynek(co.id) : undefined, dom = b && this.doPodpalenia(b.id, roty);
    if (dom) {
      const sila = roty.reduce((s, r) => s + (umiePalic(r.kto) ? r.ludzie.length * (r.kto === 'katapulta' ? silaKatapulty(stan, ja) : 1) : 0), 0), lup = opisLupu(stan.ogien.lup(dom)), { ilu: wiez } = stan.wojna.ogien(o, dom), rola = dom.rodzaj === 'pole';
      return { html: `<b>${BUDYNKI[dom.rodzaj].nazwa}, ${o.nazwa}</b><p>Prawy przycisk: podpal. ${zolnierzy(ilu(roty))}: to potrwa ${Math.max(1, Math.ceil(stan.ogien.trzeba(dom) / sila))} s${lup ? `, a łup to ${lup}` : ''}.</p><p>${rola ? 'Potem same pójdą na następne pole, a na końcu wrócą.' : 'Potem same pójdą do następnego budynku w pobliżu, a na końcu wrócą.'}</p><p class="${wiez ? 'minus' : 'plus'}">${wiez ? `Dosięga tu ${odmiana(wiez, 'strzelnica', 'strzelnice', 'strzelnic')}.` : 'Nie dosięga tu żadna strzelnica.'}</p>`, atak: true, nad: true };
    }
    if (b?.ogien) return { html: `<b>${BUDYNKI[b.rodzaj].nazwa}, ${o.nazwa}</b><p>Płonie: spaliło się już ${Math.round(b.spalone * 100)}%. Prawy przycisk: szturm na osadę.</p>`, atak: true, nad: true };
    return { html: `<b>${o.nazwa}</b><p>${b && stan.ogien.palny(b) && roty.some((r) => umiePalic(r.kto)) ? `${BUDYNKI[b.rodzaj].nazwa}: droga prowadzi przez mur, więc najpierw trzeba się przebić.` : 'Osada rywala.'} Prawy przycisk: szturm.${stan.murOsady(o) ? ' Możesz też wskazać miejsce na murze.' : ''}${roty.some((r) => umiePalic(r.kto)) ? ' Po drodze żołnierze podpalą to, co miną.' : ''}</p>${widac ? this.szacunek(stan.wojna.prognoza(ja, w, o.id), n) : '<p>Nie wiadomo, kto jej broni.</p>'}`, atak: true, nad: true };
  }
}
