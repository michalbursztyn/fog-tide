// Odtwarza dźwięki: zdarzenia, tło zależne od miejsca i pory, bitwę słyszaną z daleka i cichą muzykę.
import { BOR, KOSCI, LEGI, POLANA, POPIEL, TOPIEL, TURNIE, WRZOS } from '../mapa/swiat';
import { czytaj, pisz } from './pamiec';
import type { Pora } from './zasady';
import { F, PROBKI, nutaHarfy, type Probka } from './syntezator';

/** Co słychać tam, gdzie patrzy kamera. Wszystko od 0 do 1. */
export interface Otoczenie { biom: number; blisko: number; woda: number; osada: number; bitwa: number; /** Pożary w pobliżu. */ pozar: number; noc: boolean; /** Ile teraz wiosny, lata, jesieni i zimy. */ pora: number[] }
/** Wiatr w krainie: siła i jasność. */
const WIATR: Record<number, [number, number]> = { [LEGI]: [0.4, 500], [BOR]: [0.5, 420], [TOPIEL]: [0.35, 330], [WRZOS]: [0.8, 700], [TURNIE]: [1, 950], [POPIEL]: [0.65, 380], [KOSCI]: [0.8, 560], [POLANA]: [0.4, 500] };
const PTAKI: Record<number, number> = { [LEGI]: 1, [BOR]: 0.9, [TOPIEL]: 0.25, [WRZOS]: 0.5, [TURNIE]: 0.2, [POPIEL]: 0, [KOSCI]: 0.1, [POLANA]: 1 };
/** Skala muzyki: d-moll bez dźwięków, które mogłyby zgrzytać z podkładem. */
const SKALA = [50, 53, 55, 57, 60, 62, 65, 67, 69, 72, 74];
/** Czym odzywa się każda pora: wiosna i lato idą w górę, jesień i zima w dół. */
const FRAZA: Record<Pora, number[]> = { wiosna: [62, 65, 69, 74], lato: [65, 69, 72, 77], jesien: [69, 65, 64, 62], zima: [74, 69, 65, 62] };

export class Dzwiek {
  private ctx: AudioContext | null = null;
  private efekty!: GainNode; private tlo!: GainNode; private muzyka!: GainNode;
  private petle: Partial<Record<Probka, { g: GainNode; filtr?: BiquadFilterNode }>> = {};
  private readonly bufory = new Map<string, AudioBuffer>();
  private readonly ostatnio = new Map<string, number>();
  private czas = 0; private doGlosu = 3; private doBitwy = 0; private doFrazy = 4; private nr = 5; private bije = 0;
  ustaw = { dzwieki: true, muzyka: true, ...czytaj<{ dzwieki: boolean; muzyka: boolean }>('dzwiek') };

  /** Przeglądarka pozwala grać dopiero po pierwszym kliknięciu albo klawiszu. */
  obudz(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, limit = c.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 8; limit.connect(c.destination);
    const szyna = (v: number) => { const g = c.createGain(); g.gain.value = v; g.connect(limit); return g; };
    this.efekty = szyna(this.ustaw.dzwieki ? 0.9 : 0); this.tlo = szyna(this.ustaw.dzwieki ? 0.5 : 0); this.muzyka = szyna(this.ustaw.muzyka ? 0.5 : 0);
  }
  przelacz(co: 'dzwieki' | 'muzyka'): void {
    this.ustaw[co] = !this.ustaw[co]; pisz('dzwiek', this.ustaw); this.obudz();
    if (!this.ctx) return;
    const cel = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, this.ctx!.currentTime, 0.15);
    cel(this.efekty, this.ustaw.dzwieki ? 0.9 : 0); cel(this.tlo, this.ustaw.dzwieki ? 0.5 : 0); cel(this.muzyka, this.ustaw.muzyka ? 0.5 : 0);
  }
  private bufor(klucz: string, zrob: () => Float32Array<ArrayBuffer>): AudioBuffer {
    let b = this.bufory.get(klucz);
    if (!b) { const f = zrob(); b = this.ctx!.createBuffer(1, f.length, F); b.copyToChannel(f, 0); this.bufory.set(klucz, b); }
    return b;
  }
  private zagraj(b: AudioBuffer, gdzie: GainNode, glosno: number, tempo = 1, strona = 0, za = 0): void {
    const c = this.ctx!, s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner();
    s.buffer = b; s.playbackRate.value = tempo; g.gain.value = glosno; p.pan.value = Math.max(-0.8, Math.min(0.8, strona));
    s.connect(g).connect(p).connect(gdzie); s.start(c.currentTime + za);
  }
  /** Odgłos zdarzenia. Ten sam nie gra dwa razy naraz, choćby zdarzeń było pięć. */
  graj(co: Probka, glosno = 1, strona = 0): void {
    if (!this.ctx || !this.ustaw.dzwieki || this.ctx.state !== 'running' || glosno < 0.03) return;
    const t = this.ctx.currentTime;
    if (t - (this.ostatnio.get(co) ?? -9) < (co === 'klik' || co === 'postaw' ? 0.05 : 0.6)) return;
    this.ostatnio.set(co, t);
    this.zagraj(this.bufor(co, PROBKI[co]), this.efekty, glosno, 1, strona);
  }
  /** Nadeszła nowa pora: krótka fraza harfy, a gdy rzeka zamarza albo puszcza, także trzask lodu. */
  pora(p: Pora): void {
    if (!this.ctx || !this.ustaw.dzwieki || this.ctx.state !== 'running') return;
    FRAZA[p].forEach((n, i) => this.zagraj(this.bufor(`h${n}`, () => nutaHarfy(n)), this.efekty, 0.55, 1, (i - 1.5) * 0.2, i * 0.17));
    if (p === 'zima' || p === 'wiosna') this.graj('lod', 0.9);
  }
  private petla(co: Probka, glosno: number, jasno?: number): void {
    const c = this.ctx!;
    let p = this.petle[co];
    if (!p) {
      if (glosno < 0.01) return;
      const s = c.createBufferSource(), g = c.createGain(), filtr = jasno ? c.createBiquadFilter() : undefined;
      s.buffer = this.bufor(co, PROBKI[co]); s.loop = true; g.gain.value = 0;
      if (filtr) { filtr.type = 'lowpass'; s.connect(filtr).connect(g); } else s.connect(g);
      g.connect(co === 'burdon' ? this.muzyka : this.tlo); s.start();
      p = this.petle[co] = { g, filtr };
    }
    p.g.gain.setTargetAtTime(glosno, c.currentTime, 0.6);
    if (jasno) p.filtr?.frequency.setTargetAtTime(jasno, c.currentTime, 0.8);
  }
  private los(): number { this.nr = (this.nr * 16807) % 2147483647; return this.nr / 2147483647; }

  /** Wołane co klatkę: dopasowuje tło do tego, co widać. */
  klatka(dt: number, o: Otoczenie): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.czas += dt;
    if (this.ustaw.dzwieki) {
      const [, lato, jesien, zima] = o.pora, [sila, jasno] = WIATR[o.biom] ?? [0.5, 500], podmuch = 0.65 + 0.35 * Math.sin(this.czas * 0.23) * Math.sin(this.czas * 0.081 + 2);
      this.petla('wiatr', (sila + zima * 0.35) * podmuch * (0.45 + 0.55 * (1 - o.blisko)), jasno * (0.7 + 0.6 * podmuch) * (1 + zima * 0.35));
      this.petla('woda', o.woda * o.blisko * 0.5 * (1 - zima * 0.88)); this.petla('ogien', Math.max(o.osada * o.blisko * 0.32, o.pozar));
      if ((this.doGlosu -= dt) <= 0) {
        this.doGlosu = 1.5 + this.los() * 6;
        const g = o.blisko * (0.4 + this.los() * 0.6), strona = this.los() * 1.6 - 0.8, chce = this.los() + jesien * 0.35 + zima * 0.72;
        if (o.biom === TOPIEL && chce < 0.6) this.zagraj(this.bufor('zaba', PROBKI.zaba), this.tlo, g, 0.85 + this.los() * 0.4, strona);
        else if (o.noc) { if (chce < 0.12) this.zagraj(this.bufor('sowa', PROBKI.sowa), this.tlo, g, 0.95 + this.los() * 0.1, strona); else if (PTAKI[o.biom] > 0.2) this.zagraj(this.bufor('swierszcz', PROBKI.swierszcz), this.tlo, g, 0.94 + this.los() * 0.12, strona); }
        else if (lato && PTAKI[o.biom] > 0.2 && this.los() < lato * 0.4) this.zagraj(this.bufor('swierszcz', PROBKI.swierszcz), this.tlo, g * 0.8, 0.94 + this.los() * 0.12, strona);
        else if (chce < (PTAKI[o.biom] ?? 0)) { const k = (['ptak1', 'ptak2', 'ptak3'] as const)[Math.floor(this.los() * 3)]; this.zagraj(this.bufor(k, PROBKI[k]), this.tlo, g * 0.8, 0.88 + this.los() * 0.3, strona); }
      }
      // Bitwa brzęczy nierówno; im jest bliżej i im większe zbliżenie, tym głośniej
      this.bije += (o.bitwa - this.bije) * Math.min(1, dt * 3);
      if (this.bije > 0.04 && (this.doBitwy -= dt) <= 0) { this.doBitwy = 0.16 + this.los() * 0.4; const k = (['bitwa1', 'bitwa2', 'bitwa3'] as const)[Math.floor(this.los() * 3)]; this.zagraj(this.bufor(k, PROBKI[k]), this.efekty, this.bije * (0.35 + this.los() * 0.4), 0.85 + this.los() * 0.35, this.los() - 0.5); }
    }
    if (this.ustaw.muzyka) {
      this.petla('burdon', 0.22 + 0.1 * Math.sin(this.czas * 0.05));
      if ((this.doFrazy -= dt) <= 0) {
        // Krótka fraza harfy, potem dużo ciszy: ma towarzyszyć, a nie prowadzić
        const ile = 3 + Math.floor(this.los() * 4), krok = 0.42 + this.los() * 0.22; let n = 2 + Math.floor(this.los() * 6), za = 0;
        for (let i = 0; i < ile; i++) { const k = SKALA[n]; this.zagraj(this.bufor(`h${k}`, () => nutaHarfy(k)), this.muzyka, 0.55 + this.los() * 0.35, 1, (n - 5) * 0.08, za); za += krok * (this.los() < 0.25 ? 2 : 1); n = Math.max(0, Math.min(SKALA.length - 1, n + Math.floor(this.los() * 5) - 2)); }
        this.doFrazy = za + 5 + this.los() * 9;
      }
    }
  }
  /** Do sprawdzania w przeglądarce. */
  get stan(): { dziala: boolean; petle: string[]; bufory: number } { return { dziala: this.ctx?.state === 'running', petle: Object.keys(this.petle), bufory: this.bufory.size }; }
}
