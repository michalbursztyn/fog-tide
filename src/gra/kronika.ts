// Kronika partii: jak rosła siła obu stron i co ją zmieniło. Zbiera się w trakcie gry, a pokazuje na koniec.
import { minuty } from './napisy';
import type { Stan } from './stan';

const CO = 15, W = 560, H = 190, L = 34, P = 46, G = 12, D = 24;
/** Barwy graczy z mapy, trochę mocniejsze, żeby cienka linia była czytelna na ciemnym tle. */
const LINIE = ['#c2452b', '#3a88c4'];
interface Wpis { t: number; kto: number; tekst: string }

export class Kronika {
  private readonly probki: { t: number; sila: number[] }[] = [];
  private readonly wpisy: Wpis[] = [];
  private nast = 0;
  private readonly kto: string[];
  constructor(ja = 0) { this.kto = [0, 1].map((g) => (g === ja ? 'Ty' : 'Rywal')); }

  krok(s: Stan): void { if (s.czas >= this.nast) this.probka(s); }
  private probka(s: Stan): void { this.nast = s.czas + CO; this.probki.push({ t: s.czas, sila: s.gracze.map((g) => s.sila(g.id)) }); }
  wpis(t: number, kto: number, tekst: string): void { this.wpisy.push({ t, kto, tekst }); }
  koniec(s: Stan): void { this.probka(s); }

  private get max(): number { return Math.max(40, ...this.probki.flatMap((p) => p.sila)); }
  private get czas(): number { return Math.max(60, this.probki[this.probki.length - 1]?.t ?? 0); }
  private x(t: number): number { return L + (t / this.czas) * (W - L - P); }
  private y(v: number): number { return G + (1 - v / this.max) * (H - G - D); }
  private blisko(t: number): number { let i = 0; this.probki.forEach((p, k) => { if (Math.abs(p.t - t) < Math.abs(this.probki[i].t - t)) i = k; }); return i; }

  html(): string {
    if (this.probki.length < 3) return '';
    const krokY = [25, 50, 100, 200, 400].find((k) => this.max / k <= 4.5) ?? 800, krokX = [2, 5, 10, 20].find((k) => this.czas / 60 / k <= 7) ?? 30;
    let osie = '';
    for (let v = 0; v <= this.max; v += krokY) osie += `<line x1="${L}" x2="${W - P}" y1="${this.y(v)}" y2="${this.y(v)}"/><text x="${L - 6}" y="${this.y(v) + 4}" text-anchor="end">${v}</text>`;
    for (let m = 0; m * 60 <= this.czas; m += krokX) osie += `<text x="${this.x(m * 60)}" y="${H - 6}" text-anchor="middle">${m}${m ? '' : ' min'}</text>`;
    const linie = LINIE.map((k, g) => `<polyline points="${this.probki.map((p) => `${this.x(p.t).toFixed(1)},${this.y(p.sila[g]).toFixed(1)}`).join(' ')}" stroke="${k}"/>`).join('');
    const ost = this.probki[this.probki.length - 1], yy = ost.sila.map((v) => this.y(v)), razem = Math.abs(yy[0] - yy[1]) < 14, podpisy = LINIE.map((_, g) => `<text class="kto" x="${W - P + 6}" y="${yy[g] + 4 + (razem ? (yy[g] <= yy[1 - g] && (g === 0 || yy[0] !== yy[1]) ? -7 : 7) : 0)}">${this.kto[g]}</text>`).join('');
    const wazne = this.wpisy.map((w) => ({ w, p: this.probki[this.blisko(w.t)] })).map(({ w, p }) => `<circle cx="${this.x(w.t).toFixed(1)}" cy="${this.y(p.sila[w.kto]).toFixed(1)}" r="4" fill="${LINIE[w.kto]}"/>`).join('');
    const tabela = this.probki.filter((_, i) => i % 20 === 0 || i === this.probki.length - 1).map((p) => `<tr><td>${minuty(p.t)}</td><td>${p.sila[0]}</td><td>${p.sila[1]}</td></tr>`).join('');
    return `<h3>Kronika partii</h3><p class="maly">Siła: mieszkańcy, wojsko liczone podwójnie i 10 za każdy poziom osady. Kropki to ważne chwile.</p>
      <div class="wykres" data-wykres tabindex="0" role="img" aria-label="Siła obu stron w czasie partii"><svg viewBox="0 0 ${W} ${H}"><g class="osie">${osie}</g><g class="linie">${linie}</g>${wazne}${podpisy}<line class="wlos" y1="${G}" y2="${H - D}" visibility="hidden"/></svg><div class="dymekwykresu" hidden></div></div>
      <ul class="wpisy">${this.wpisy.map((w) => `<li><time>${minuty(w.t)}</time><i style="background:${LINIE[w.kto]}"></i>${w.tekst}</li>`).join('')}</ul>
      <details><summary>Siła w liczbach</summary><table><tr><th>Czas</th><th>${this.kto[0]}</th><th>${this.kto[1]}</th></tr>${tabela}</table></details>`;
  }

  /** Włos i dymek: najbliższa próbka i to, co się wtedy działo. */
  ozyw(el: HTMLElement | null): void {
    if (!el) return;
    const wlos = el.querySelector<SVGLineElement>('.wlos')!, d = el.querySelector<HTMLElement>('.dymekwykresu')!;
    let i = 0;
    const pokaz = (nr: number): void => {
      i = Math.max(0, Math.min(this.probki.length - 1, nr));
      const p = this.probki[i], x = this.x(p.t), r = el.getBoundingClientRect(), wtedy = this.wpisy.filter((w) => this.blisko(w.t) === i);
      wlos.setAttribute('x1', String(x)); wlos.setAttribute('x2', String(x)); wlos.setAttribute('visibility', 'visible');
      d.hidden = false; d.innerHTML = `<time>${minuty(p.t)}</time>${LINIE.map((k, g) => `<p><i style="background:${k}"></i><b>${p.sila[g]}</b> ${this.kto[g]}</p>`).join('')}${wtedy.map((w) => `<p class="wtedy">${w.tekst}</p>`).join('')}`;
      const px = (x / W) * r.width; d.style.left = `${px > r.width * 0.55 ? px - d.offsetWidth - 10 : px + 10}px`;
    }, schowaj = (): void => { d.hidden = true; wlos.setAttribute('visibility', 'hidden'); };
    el.onpointermove = (e) => { const r = el.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W; pokaz(this.blisko(((x - L) / (W - L - P)) * this.czas)); };
    el.onpointerleave = schowaj; el.onblur = schowaj; el.onfocus = () => pokaz(this.probki.length - 1);
    el.onkeydown = (e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); e.stopPropagation(); pokaz(i + (e.key === 'ArrowLeft' ? -1 : 1)); };
  }
}
