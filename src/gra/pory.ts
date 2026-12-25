// Pory roku: jak zmieniają rzekę, pola, ogień i to, co widać. Pora wynika z samego czasu gry, więc wszyscy znają ją
// z góry, a na mapie zawsze widać, która jest teraz.
import type { Punkt } from '../mapa/swiat';
import type { Brod } from '../mapa/krainy';
import { hypot } from '../mapa/liczby';
import { N, pole, wDolinie } from '../mapa/swiat';
import type { Stan } from './stan';
import { GLEBOKO_W_BRODZIE, OPARY, PLON, PORY, POWODZ, ROK, SUSZA, TIK, type Pora } from './zasady';

export interface ZdarzeniePory { typ: 'pora'; pora: Pora; /** Ta pora dopiero nadejdzie. */ wkrotce?: boolean }

export class Pory {
  /** Brody, których co roku nie widać spod wiosennej wody. */
  readonly zalewane: Brod[];
  private readonly podWoda: Uint8Array;
  /** Ile żywności na minutę dawałyby teraz pola każdego gracza w zwykłej porze i ile dają naprawdę. */
  private pola: { zwykle: number; teraz: number }[] = [];

  constructor(private readonly s: Stan) {
    this.podWoda = new Uint8Array(N * N);
    this.zalewane = this.wybierzBrody();
  }

  // ───────── Kalendarz ─────────
  private numer(czas = this.s.czas): number { return Math.floor(czas / ROK.pora); }
  get teraz(): Pora { return PORY[this.numer() % PORY.length]; }
  get nastepna(): Pora { return PORY[(this.numer() + 1) % PORY.length]; }
  /** Ile sekund zostało do następnej pory. */
  get doKonca(): number { return ROK.pora - (this.s.czas % ROK.pora); }
  get rok(): number { return Math.floor(this.numer() / PORY.length) + 1; }
  /** Za ile sekund zacznie się ta pora; zero, gdy już trwa. */
  zaIle(p: Pora): number { const ile = (PORY.indexOf(p) - PORY.indexOf(this.teraz) + PORY.length) % PORY.length; return ile ? this.doKonca + (ile - 1) * ROK.pora : 0; }

  // ───────── Pola i zapasy ─────────
  /** Ile razy więcej niż zwykle dają teraz pola. */
  get plon(): number { return PLON[this.teraz]; }
  /** Zimą nie ma co robić w polu, więc ludzie stamtąd zajmują się czym innym. */
  get odlogiem(): boolean { return PLON[this.teraz] === 0; }
  zeruj(): void { this.pola = this.s.gracze.map(() => ({ zwykle: 0, teraz: 0 })); }
  zPola(g: number, zwykle: number, teraz: number): void { this.pola[g].zwykle += zwykle; this.pola[g].teraz += teraz; }
  /** Bilans żywności na minutę uśredniony na cały rok: zimowy brak wyrównują żniwa. */
  naRok(g: number): number { const { zywnosc } = this.s.gracze[g].bilans, p = this.pola[g]; return p ? zywnosc + (p.zwykle - p.teraz) * this.s.gracze[g].zbiera : zywnosc; }
  /** Ile żywności trzeba mieć teraz w spichlerzu, żeby starczyło do wiosny; jesienią liczy się z tym, co jeszcze zejdzie z pól. */
  naZime(g: number): number {
    if (this.teraz === 'zima') return this.zima(g).zje;
    return this.nastepna === 'zima' ? Math.max(0, this.zima(g).zje - (Math.max(0, this.s.gracze[g].bilans.zywnosc) * this.doKonca) / 60) : 0;
  }

  /** Rachunek na zimę: ile żywności jeszcze zje i ile jej będzie na początku, a zimą ile jest teraz. */
  zima(g: number): { zje: number; bedzie: number } {
    const { bilans, zywnosc, zbiera } = this.s.gracze[g], brak = Math.max(0, (this.pola[g]?.teraz ?? 0) * zbiera - bilans.zywnosc);
    if (this.teraz === 'zima') return { zje: (brak * this.doKonca) / 60, bedzie: zywnosc };
    // Do zimy może jeszcze minąć pora, w której pola dają inaczej niż teraz
    let bedzie = zywnosc;
    for (let i = this.numer(), ile = this.doKonca; PORY[i % PORY.length] !== 'zima'; i++, ile = ROK.pora) bedzie = Math.max(0, bedzie + (((this.pola[g]?.zwykle ?? 0) * PLON[PORY[i % PORY.length]] * zbiera - brak) * ile) / 60);
    return { zje: (brak * ROK.pora) / 60, bedzie };
  }

  // ───────── Rzeka ─────────
  get lod(): boolean { return this.teraz === 'zima'; }
  /** Ile w obrazie jest każdej pory: następna nadchodzi stopniowo od chwili, gdy gra ją zapowie, a lód jest cały dokładnie wtedy, gdy da się po nim iść. */
  wObrazie(czas = this.s.czas): number[] {
    const n = this.numer(czas), k = Math.max(0, 1 - (ROK.pora - (czas - n * ROK.pora)) / ROK.zapowiedz), out = PORY.map(() => 0);
    out[n % PORY.length] += 1 - k; out[(n + 1) % PORY.length] += k;
    return out;
  }
  get powodz(): boolean { return this.teraz === 'wiosna'; }
  /** Czy to miejsce leży w brodzie, który zalewa wiosna. */
  wZalewanym(p: Punkt, r = POWODZ.promien): Punkt | undefined { return this.zalewane.find((b) => hypot(b.x - p.x, b.z - p.z) <= r); }
  /** Co drugi bród, ale tylko taki, bez którego nadal wszędzie da się dojść. */
  private wybierzBrody(): Punkt[] {
    const { teren } = this.s, { brody, starty, osady, miejsca, znaki } = teren.swiat, out: Brod[] = [];
    const cele = [...osady, ...miejsca, ...znaki.map((p) => ({ x: p.x, z: p.z + 6 }))].filter((p) => teren.polaczone(starty[0].x, starty[0].z, p.x, p.z));
    const kolej = [...brody.filter((_, i) => i % 2 === 1), ...brody.filter((_, i) => i % 2 === 0)];
    for (const b of kolej) {
      if (out.length >= brody.length * POWODZ.brodow) break;
      const bylo = this.podWoda.slice();
      this.zalej(b);
      teren.ustawWode(false, this.podWoda);
      if (teren.polaczone(starty[0].x, starty[0].z, starty[1].x, starty[1].z) && cele.every((p) => teren.polaczone(starty[0].x, starty[0].z, p.x, p.z))) out.push(b); else this.podWoda.set(bylo);
    }
    teren.ustawWode(false, this.powodz ? this.podWoda : null);
    return out;
  }
  private zalej(b: Punkt): void {
    const { teren } = this.s, R = POWODZ.promien;
    for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { const p = { x: Math.floor(b.x + x) + 0.5, z: Math.floor(b.z + z) + 0.5 }; if (hypot(x, z) <= R && teren.woda(p.x, p.z) > GLEBOKO_W_BRODZIE) this.podWoda[pole(p.x, p.z)] = 1; }
  }

  // ───────── Mgła i ogień ─────────
  get opary(): boolean { return this.teraz === 'jesien'; }
  /** Czy jesienią leży tu mgła: nad rzeką i na najniższym tarasie. */
  wDolinie(p: Punkt): boolean { return wDolinie(this.s.teren.swiat, pole(p.x, p.z)); }
  /** Ile razy szybciej zajmuje się budynek i ile razy dalej przeskakuje ogień. */
  get susza(): typeof SUSZA { return this.teraz === 'lato' ? SUSZA : { szybciej: 1, dalej: 1 }; }

  krok(): void {
    const { s } = this, teraz = this.numer(), bylo = this.numer(s.czas - TIK);
    if (this.doKonca === ROK.zapowiedz) s.zdarzenia.push({ typ: 'pora', pora: this.nastepna, wkrotce: true });
    if (teraz === bylo) return;
    s.teren.ustawWode(this.lod, this.powodz ? this.podWoda : null);
    // Lód puścił, a rzeka wezbrała: kto stał na wodzie, schodzi na brzeg
    if (this.powodz) s.wojna.pole.naBrzeg();
    s.wersja++;
    s.zdarzenia.push({ typ: 'pora', pora: this.teraz });
  }
}
