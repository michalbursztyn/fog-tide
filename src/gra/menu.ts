// Menu: nowa gra, zaproszenie znajomego, powrót do partii i ekran końca. Samo niczego nie rozstrzyga, tylko woła czyny z main.ts.
import { RYWALE } from './bot';
import type { Kraina } from '../mapa/krainy';
import { znajdzKod } from './lacze';
import { minuty } from './napisy';
import { opisKrainy, wyborKrainy } from './panelKrain';
import type { Zapis } from './partia';

export interface Czyny {
  /** Gracz wybrał krainę następnej partii; null to losowa. */
  kraina(k: Kraina | null): void; sam(trudnosc: number): void; samouczek(): void; wczytaj(z: Zapis): void; film(z: Zapis): void;
  zapros(): Promise<string>; odpowiedz(kod: NonNullable<ReturnType<typeof znajdzKod>>['opis']): Promise<string>; przyjmij(kod: NonNullable<ReturnType<typeof znajdzKod>>['opis']): Promise<void>;
  zBotem(): void; rewanz(): void; poddaj(): void; wyjdz(): void; dzwiek(nazwa: 'klik' | 'odmowa'): void;
}
/** Co jest teraz na ekranie i co można z tym zrobić. */
export interface Sytuacja { /** Trwa partia, do której można wrócić. */ trwa: boolean; siec: boolean; polaczeni: boolean; sam: Zapis | null; zSieci: Zapis | null; film: Zapis | null; nowicjusz: boolean; trudnosc: number; kraina: Kraina | null }
export type Karta = 'start' | 'zapros' | 'dolacz' | 'zerwane' | 'koniec';

const przycisk = (co: string, tytul: string, opis = '', klasa = '') => `<button class="akcja ${klasa}" data-m="${co}">${tytul}${opis ? `<small>${opis}</small>` : ''}</button>`;
const oZapisie = (z: Zapis) => `${opisKrainy(z.mapa).nazwa}, ${minuty(z.czas)}${z.bot ? `, rywal ${RYWALE[z.bot.trudnosc].nazwa}` : ''}`;

export class Menu {
  karta: Karta | null = null;
  trudnosc = 1;
  private readonly el = document.querySelector<HTMLElement>('#ekran')!;
  /** Rośnie przy każdej zmianie karty, żeby spóźniony kod nie trafił na inną. */
  private nr = 0;
  constructor(private readonly czyny: Czyny, private readonly sytuacja: () => Sytuacja) {
    this.el.onclick = (e) => {
      const r = (e.target as HTMLElement).closest<HTMLElement>('[data-rywal]'), b = (e.target as HTMLElement).closest<HTMLElement>('[data-m]'), k = (e.target as HTMLElement).closest<HTMLElement>('[data-kraina]');
      if (k) { const kraina = (k.dataset.kraina || null) as Kraina | null; czyny.kraina(kraina); czyny.dzwiek('klik'); this.el.querySelector('.wyborKrainy')!.innerHTML = wyborKrainy(kraina); this.el.querySelector<HTMLElement>('.krainy .on')?.focus(); }
      if (r) { this.trudnosc = Number(r.dataset.rywal); this.el.querySelectorAll('[data-rywal]').forEach((q) => { q.classList.toggle('on', q === r); q.setAttribute('aria-pressed', String(q === r)); }); czyny.dzwiek('klik'); }
      if (b) { czyny.dzwiek('klik'); this.wybor(b.dataset.m!); }
    };
    this.el.oninput = (e) => { const p = e.target as HTMLTextAreaElement; if (p.dataset.wklej) void this.wklejony(p); };
  }
  get otwarte(): boolean { return !this.el.hidden; }
  zamknij(): void { this.karta = null; this.nr++; this.el.hidden = true; }

  private wybor(co: string): void {
    const s = this.sytuacja(), { czyny } = this;
    if (co === 'zacznij') czyny.sam(this.trudnosc);
    if (co === 'samouczek') czyny.samouczek();
    if (co === 'wczytaj') czyny.wczytaj(s.sam!);
    if (co === 'wczytajSiec') czyny.wczytaj(s.zSieci!);
    if (co === 'film') czyny.film(s.film!);
    if (co === 'zapros') void this.zapros();
    if (co === 'dolacz') this.dolacz();
    if (co === 'start') this.start();
    if (co === 'wroc') this.zamknij();
    if (co === 'zBotem') czyny.zBotem();
    if (co === 'rewanz') czyny.rewanz();
    if (co === 'poddaj') { this.zamknij(); czyny.poddaj(); }
    if (co === 'wyjdz') czyny.wyjdz();
    if (co === 'kopiuj') void this.kopiuj();
  }
  private pokaz(karta: Karta, tytul: string, html: string, klasa = ''): void {
    this.karta = karta; this.nr++;
    this.el.innerHTML = `<div role="dialog" aria-label="${tytul}" class="${klasa}">${html}</div>`;
    this.el.hidden = false; this.el.scrollTop = 0;
  }
  private rywale(): string { return `<div class="rywale">${RYWALE.map((r, i) => `<button class="akcja ${i === this.trudnosc ? 'on' : ''}" aria-pressed="${i === this.trudnosc}" data-rywal="${i}">${r.nazwa}<small>${r.opis}.</small></button>`).join('')}</div>`; }

  start(): void {
    const s = this.sytuacja();
    this.trudnosc = s.trudnosc;
    // W trakcie gry z drugim człowiekiem menu to tylko kilka przycisków, a gra idzie dalej
    if (s.siec && s.trwa) { this.pokaz('start', 'Menu', `<h2>Gra ze znajomym</h2><p>Gra idzie dalej, dopóki to okno jest otwarte. Partia zapisuje się sama, więc można do niej wrócić.</p>${przycisk('wroc', 'Wróć do gry', '', 'glowna')}${przycisk('poddaj', 'Poproś o pokój', 'Jeśli rywal się zgodzi, wygra tę partię.')}${przycisk('wyjdz', 'Wyjdź z partii', 'Rywal dostanie wiadomość i będzie mógł dograć ją z botem.')}`); return; }
    const wroc = s.trwa ? przycisk('wroc', 'Wróć do gry', '', 'glowna') : s.sam ? przycisk('wczytaj', 'Wróć do partii', oZapisie(s.sam), 'glowna') : '', zSieci = s.zSieci && !s.siec ? przycisk('wczytajSiec', 'Wróć do partii ze znajomym', oZapisie(s.zSieci)) : '';
    this.pokaz('start', 'Menu', `<h1>Przypływ Mgły</h1><p>Buduj osady, układaj się z ludami i zostań ostatni na mapie.</p>${wroc}${zSieci}
      ${s.nowicjusz && !wroc ? przycisk('samouczek', 'Samouczek', 'Pierwsza partia krok po kroku, potem grasz dalej.', 'glowna') : ''}
      <h3>Kraina</h3><div class="wyborKrainy">${wyborKrainy(s.kraina)}</div>
      <h3>Zagraj sam</h3>${this.rywale()}<div class="dol">${przycisk('zacznij', 'Zacznij nową partię', '', wroc || s.nowicjusz ? '' : 'glowna')}${s.nowicjusz && !wroc ? '' : przycisk('samouczek', 'Samouczek')}</div>
      <h3>Zagraj ze znajomym przez internet</h3><div class="dol">${przycisk('zapros', 'Zaproś')}${przycisk('dolacz', 'Mam zaproszenie')}</div>
      ${s.film ? `<h3>Ostatnia skończona partia</h3>${przycisk('film', 'Obejrzyj powtórkę', `${oZapisie(s.film)}, ${s.film.wygral === s.film.ja ? 'wygrana' : 'przegrana'}`)}` : ''}`, 'startowe');
  }

  /** Dwa kody idą przez komunikator graczy: zaproszenie w jedną stronę i odpowiedź w drugą. */
  private async zapros(): Promise<void> {
    this.pokaz('zapros', 'Zaproszenie', `<h2>Zaproszenie</h2><h3>1. Wyślij to znajomemu</h3><textarea readonly data-kod rows="3" aria-label="Kod zaproszenia">Przygotowuję zaproszenie…</textarea>${przycisk('kopiuj', 'Skopiuj', '', 'glowna')}<p>${this.zAdresu ? 'Link otworzy grę i poda jej zaproszenie.' : 'Znajomy potrzebuje tego samego pliku z grą. W menu wybiera „Mam zaproszenie” i wkleja ten kod.'}</p>
      <h3>2. Wklej kod, który odeśle</h3><textarea data-wklej="O" rows="3" aria-label="Kod od znajomego" placeholder="Tu wklej odpowiedź" disabled></textarea><p class="stan" role="status">Nie zamykaj tego okna, dopóki się nie połączycie.</p>${this.oAdresie()}<div class="dol">${przycisk('start', 'Wróć')}</div>`);
    await this.kodem(this.czyny.zapros());
  }
  dolacz(kod = ''): void {
    this.pokaz('dolacz', 'Mam zaproszenie', `<h2>Mam zaproszenie</h2><h3>1. Wklej zaproszenie</h3><textarea data-wklej="M" rows="3" aria-label="Zaproszenie od znajomego" placeholder="Tu wklej kod od znajomego"></textarea>
      <h3>2. Odeślij znajomemu ten kod</h3><textarea readonly data-kod rows="3" aria-label="Twój kod" placeholder="Pojawi się po wklejeniu zaproszenia"></textarea>${przycisk('kopiuj', 'Skopiuj', '', 'glowna')}<p class="stan" role="status">Gra zacznie się, gdy znajomy wklei Twój kod.</p>${this.oAdresie()}<div class="dol">${przycisk('start', 'Wróć')}</div>`);
    const p = this.el.querySelector<HTMLTextAreaElement>('[data-wklej]')!;
    if (kod) { p.value = kod; void this.wklejony(p); } else p.focus();
  }
  private oAdresie(): string { return '<p class="maly">Łączycie się bezpośrednio, bez serwera gry. Dlatego w kodzie jest adres Twojego komputera w sieci: wysyłaj go tylko komuś, kogo znasz.</p>'; }
  private get zAdresu(): boolean { return location.protocol.startsWith('http') && !/^(localhost|127\.)/.test(location.hostname); }
  private async kodem(obietnica: Promise<string>): Promise<void> {
    const { nr } = this;
    try {
      const kod = await obietnica;
      if (nr !== this.nr) return;
      this.el.querySelector<HTMLTextAreaElement>('[data-kod]')!.value = kod[0] === 'M' && this.zAdresu ? `${location.origin}${location.pathname}#${kod}` : kod;
      const p = this.el.querySelector<HTMLTextAreaElement>('[data-wklej="O"]');
      if (p) p.disabled = false;
    } catch { if (nr === this.nr) this.stan('Ta przeglądarka nie pozwala na bezpośrednie połączenie. Spróbuj w innej.', true); }
  }
  private async kopiuj(): Promise<void> {
    const p = this.el.querySelector<HTMLTextAreaElement>('[data-kod]')!, b = this.el.querySelector<HTMLElement>('[data-m=kopiuj]')!;
    if (!/[MO]1\./.test(p.value)) return;
    try { await navigator.clipboard.writeText(p.value); } catch { p.select(); document.execCommand('copy'); }
    b.textContent = 'Skopiowane'; setTimeout(() => { b.textContent = 'Skopiuj'; }, 1600);
  }
  private async wklejony(p: HTMLTextAreaElement): Promise<void> {
    if (!p.value.trim()) return;
    const k = znajdzKod(p.value);
    if (!k) { this.stan('To nie wygląda na kod z gry. Skopiuj całą wiadomość jeszcze raz.', true); return; }
    if (k.znak !== p.dataset.wklej) { this.stan(k.znak === 'M' ? 'To jest zaproszenie, a tu potrzebny jest kod, który odesłał znajomy.' : 'To jest odpowiedź na zaproszenie. Wklej ją w oknie „Zaproszenie”.', true); return; }
    p.disabled = true;
    if (k.znak === 'M') { await this.kodem(this.czyny.odpowiedz(k.opis)); return; }
    this.stan('Łączę…');
    try { await this.czyny.przyjmij(k.opis); } catch { p.disabled = false; this.stan('Ten kod jest do innego zaproszenia. Poproś o nowy.', true); }
  }
  /** Jedno zdanie o tym, co się dzieje z połączeniem. */
  stan(tekst: string, zle = false): void { const p = this.el.querySelector<HTMLElement>('.stan'); if (p) { p.textContent = tekst; p.classList.toggle('minus', zle); } }

  zerwane(tytul: string, tekst: string): void {
    this.pokaz('zerwane', tytul, `<h2>${tytul}</h2><p>${tekst}</p><p>Żeby grać dalej razem, jedno z Was wybiera „Zaproś jeszcze raz”, a drugie „Mam zaproszenie”. Partia ruszy od miejsca, w którym stanęła.</p>
      ${przycisk('zapros', 'Zaproś jeszcze raz', '', 'glowna')}${przycisk('dolacz', 'Mam zaproszenie')}${przycisk('zBotem', 'Dograj z botem', 'Bot przejmie osady rywala w tym stanie, w jakim są.')}<div class="dol">${przycisk('wroc', 'Popatrz na mapę')}${przycisk('wyjdz', 'Menu')}</div>`);
  }
  koniec(tytul: string, tekst: string, dane: string): void {
    const s = this.sytuacja();
    this.pokaz('koniec', tytul, `<h2>${tytul}</h2><p>${tekst}</p>${dane}${s.polaczeni ? `<p class="stan" role="status"></p><div class="dol">${przycisk('rewanz', 'Rewanż na nowej mapie', '', 'glowna')}${przycisk('wroc', 'Popatrz na mapę')}${przycisk('wyjdz', 'Wyjdź')}</div>`
      : `<h3>Rywal na następnej mapie</h3>${this.rywale()}<div class="dol">${przycisk('zacznij', 'Zacznij', '', 'glowna')}${s.film ? przycisk('film', 'Powtórka') : ''}${przycisk('wroc', 'Popatrz na mapę')}${przycisk('start', 'Menu')}</div>`}`, 'koniec');
  }
}
