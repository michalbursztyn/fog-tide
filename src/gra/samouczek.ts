// Pierwsza partia krok po kroku. Każdy krok mówi, co zrobić, pokazuje strzałką gdzie i sam sprawdza, czy już się udało.
import { PROMIEN_DWORU, type Stan } from './stan';
import type { Rota } from './pole';
import { POCZATEK, POZIOMY_OSADY, type Rodzaj } from './zasady';

export interface Widziane { stan: Stan; ja: number; cel: { x: number; z: number; widok: number; obrot: number }; tryb: string | null; wybrane: { typ: string; id: number } | null; predkosc: number; /** Zaznaczone oddziały. */ zaznaczone: Rota[] }
/** Na co wskazać: element strony albo miejsce na mapie. */
export type Wskaz = string | { x: number; z: number; h: number } | null;
interface Krok { tekst(w: Widziane): string; gotowe(w: Widziane, start: Widziane['cel']): boolean; wskaz(w: Widziane): Wskaz }

const osada = (w: Widziane) => w.stan.osadyGracza(w.ja)[0];
const dom = (w: Widziane): Wskaz => { const o = osada(w); return o && { x: o.x, z: o.z, h: 7 + PROMIEN_DWORU[o.poziom] }; };
const ma = (w: Widziane, r: Rodzaj) => w.stan.budynki.filter((b) => b.rodzaj === r && w.stan.osada(b.osada).gracz === w.ja).length;
const buduj = (r: Rodzaj) => (w: Widziane): Wskaz => (w.tryb === r ? null : `#budowa [data-r="${r}"]`);
/** Najbliżsi tułacze, także ci, których jeszcze zakrywa mgła: samouczek sam do nich prowadzi. */
const tulacze = (w: Widziane) => { const o = osada(w); return o && w.stan.kraina.lokacje.filter((l) => l.typ === 'tulacze' && !l.pusta && w.stan.daleko(o, l.x, l.z) < 170).sort((a, b) => w.stan.daleko(o, a.x, a.z) - w.stan.daleko(o, b.x, b.z))[0]; };
const odkryci = (w: Widziane) => { const l = tulacze(w); return !!l && w.stan.mgla.odkryl(w.ja, l); };
const doNich = (w: Widziane): Wskaz => { const l = tulacze(w); return l ? { x: l.x, z: l.z, h: 3 } : null; };
const naDomu = (w: Widziane) => w.wybrane?.typ === 'osada' && w.wybrane.id === osada(w)?.id;
const moznaRozbudowac = (w: Widziane) => { const o = osada(w); return !!o && !w.stan.czemuNie(w.ja, { typ: 'ulepsz', osada: o.id, kierunek: 'zywnosc' }); };
/** Pola biorą ludzi pierwsze, więc przy zbyt wielu polach nikt nie zostaje do drzew i skał. Bez tej rady łatwo utknąć. */
export function bezRak(s: Stan, ja: number): string {
  const stoi = s.budynki.filter((b) => (b.rodzaj === 'drwal' || b.rodzaj === 'kamieniolom') && !b.budowa && s.osada(b.osada).gracz === ja);
  return stoi.length && stoi.every((b) => !b.pracuje && !b.wstrzymany) && s.gracze[ja].material < 60 ? 'Materiałów nie przybywa, bo wszyscy pracują na polach. Kliknij jedno pole i wstrzymaj na nim pracę.' : '';
}
const NA_POCZATKU = Object.values(POCZATEK).reduce((n, k) => n + k, 0);
/** Najbliższy oddział przy osadzie: na nim gracz uczy się dowodzić. */
const druzyna = (w: Widziane) => w.stan.wojna.rotyGracza(w.ja).find((q) => q.ludzie.length);
const postaw = (w: Widziane, r: Rodzaj, jak: string) => (w.tryb === r ? 'Kliknij na zielonej ziemi: im jaśniejsza, tym lepsze miejsce. Esc anuluje.' : jak);

const KROKI: Krok[] = [
  { tekst: () => 'Rozejrzyj się. Mapę przesuwasz klawiszami WSAD, strzałkami albo kursorem przy krawędzi ekranu. Kółko przybliża, a Q i E obracają.', gotowe: (w, s) => Math.hypot(w.cel.x - s.x, w.cel.z - s.z) > 6 && (Math.abs(w.cel.widok - s.widok) > 6 || Math.abs(w.cel.obrot - s.obrot) > 0.15), wskaz: () => null },
  { tekst: () => 'To jest Twój obóz. Kliknij jego główny budynek, a zobaczysz, kto tu mieszka i czego osada potrzebuje.', gotowe: naDomu, wskaz: dom },
  { tekst: () => 'Obok obozu stoją Twoi pierwsi żołnierze. Zaznacz ich: przeciągnij po nich prostokąt lewym przyciskiem myszy.', gotowe: (w) => w.zaznaczone.length > 0 || !druzyna(w), wskaz: (w) => { const q = druzyna(w); return q ? { x: q.x, z: q.z, h: 4 } : null; } },
  { tekst: (w) => (w.zaznaczone.length ? 'Dalej wszystko zakrywa mgła. Kliknij w nią prawym przyciskiem tam, gdzie wskazuje strzałka: żołnierze pójdą i odsłonią mapę. Tak samo potem atakuje się wroga.' : 'Zaznacz żołnierzy jeszcze raz, przeciągając po nich lewym przyciskiem.'), gotowe: (w) => w.stan.wojna.rotyGracza(w.ja).some((q) => q.faza === 'idzie') || !druzyna(w), wskaz: (w) => { const q = druzyna(w); return w.zaznaczone.length || !q ? doNich(w) : { x: q.x, z: q.z, h: 4 }; } },
  { tekst: (w) => (w.tryb === 'pole' ? (ma(w, 'pole') ? 'Postaw drugie pole obok pierwszego, samo się dosunie. Pola, które stykają się bokami, dają więcej.' : 'Naciśnij lewy przycisk na zielonej ziemi i przeciągnij: staną od razu dwa pola obok siebie. Klawisz R je obraca, a Esc anuluje.') : `Każdy mieszkaniec je. Postaw dwa pola: wybierz Pole na dole ekranu, a potem miejsce na mapie. ${ma(w, 'pole') ? 'Jedno już jest.' : ''}`), gotowe: (w) => ma(w, 'pole') > 1, wskaz: buduj('pole') },
  { tekst: (w) => postaw(w, 'drwal', 'Na budowę potrzeba materiałów. Postaw drwala: liczba przy kursorze mówi, ile da w tym miejscu. Im więcej drzew dookoła, tym lepiej.'), gotowe: (w) => ma(w, 'drwal') > 0, wskaz: buduj('drwal') },
  { tekst: () => 'Wolni mieszkańcy budują sami. Żeby nie czekać, przyspiesz grę. Spacja w każdej chwili ją zatrzyma, a na pauzie też możesz wydawać polecenia.', gotowe: (w) => w.predkosc > 1, wskaz: () => '#tempo [data-t="2"]' },
  { tekst: () => 'Tutaj widać porę roku i ile zostało do następnej. Zimą pola nie rodzą, więc jesienią zbierz zapas. Rzeka wtedy zamarza i wojsko przejdzie po lodzie, a wiosną woda zalewa połowę brodów. <button data-samouczek="krok">Rozumiem</button>', gotowe: () => false, wskaz: () => '#rok' },
  { tekst: (w) => (!odkryci(w) ? (druzyna(w)?.faza === 'idzie' ? 'Żołnierze odkrywają mapę. Mgła kryje dużo miejsc, do których warto zajrzeć: gdzieś tam, gdzie wskazuje strzałka, są tułacze.' : 'Mgła kryje dużo miejsc, do których warto zajrzeć. Wyślij żołnierzy tam, gdzie wskazuje strzałka: znajdą tułaczy.') : w.wybrane?.typ === 'lokacja' && w.wybrane.id === tulacze(w)?.id ? 'Tułacze szukają domu. Wyślij po nich jedną osobę, a wrócą z nią trzy nowe.' : 'Żołnierze znaleźli tułaczy. Kliknij ich znak na mapie.'), gotowe: (w) => w.stan.kraina.oddzialy.some((q) => q.gracz === w.ja) || !tulacze(w), wskaz: (w) => { const l = tulacze(w); return !l ? null : !odkryci(w) ? doNich(w) : w.wybrane?.typ === 'lokacja' && w.wybrane.id === l.id ? '#panel [data-a="zbadaj"]' : `#znaki [data-l="${l.id}"]`; } },
  { tekst: (w) => postaw(w, 'chata', 'Nowi ludzie muszą gdzieś mieszkać. Postaw chatę.'), gotowe: (w) => ma(w, 'chata') > 0, wskaz: buduj('chata') },
  { tekst: (w) => { const o = osada(w), p = POZIOMY_OSADY[1], g = w.stan.gracze[w.ja]; if (moznaRozbudowac(w)) return naDomu(w) ? 'Wybierz kierunek. Każdy daje co innego i zostaje na zawsze; najedź na przycisk, a zobaczysz, jak osada będzie wyglądać.' : 'Możesz rozbudować obóz. Kliknij główny budynek i wybierz kierunek.'; const rada = bezRak(w.stan, w.ja) || (g.bilans.zywnosc < 2 ? 'Żywności prawie nie przybywa, więc postaw kolejne pole.' : o && w.stan.mieszkancy(o) >= w.stan.miejsc(o) ? 'Nie ma miejsca dla nowych: postaw jeszcze jedną chatę.' : 'Przyspiesz grę albo wyślij wolnych ludzi do innych znaków na mapie.'); return `Obóz może zostać osadą, gdy ma ${p.ludzie} mieszkańców i ${p.koszt} materiałów. Masz ${o ? w.stan.mieszkancy(o) : 0} i ${Math.floor(g.material)}. ${rada}`; }, gotowe: (w) => { const o = osada(w); return !!o && (o.poziom > 0 || !!o.ulepsza); }, wskaz: (w) => (naDomu(w) || !moznaRozbudowac(w) ? null : dom(w)) },
  { tekst: (w) => (osada(w)?.poziom ? 'Osada potrzebuje obrony. W panelu głównego budynku wyszkol następnych żołnierzy.' : 'Wolni mieszkańcy rozbudowują osadę. Zaraz będzie można szkolić żołnierzy.'), gotowe: (w) => { const o = osada(w); return !!o && (o.szkoli.kolejka.length > 0 || w.stan.wojskaOsady(o) > NA_POCZATKU); }, wskaz: (w) => (!osada(w)?.poziom ? null : naDomu(w) ? '#panel [data-a="szkol"]:not(:disabled)' : dom(w)) },
  { tekst: () => 'Wygrywa ten, kto zostanie ostatni na mapie, a rywal gra tak samo jak Ty. W bitwie liczy się ustawienie: przeciągnij prawym przyciskiem, a wojsko stanie w linii. Dalsze rady będą w tym miejscu. <button data-samouczek="dalej">Gram dalej</button>', gotowe: () => false, wskaz: () => null },
];

export class Samouczek {
  private nr = 0;
  private start: Widziane['cel'] | null = null;
  get koniec(): boolean { return this.nr >= KROKI.length; }
  zakoncz(): void { this.nr = KROKI.length; }
  /** Krok, w którym wystarczy coś przeczytać. */
  przeczytane(): void { this.nr++; }
  /** Sprawdza bieżący krok; `true`, gdy właśnie się udał. */
  krok(w: Widziane): boolean {
    if (this.koniec) return false;
    this.start ??= { ...w.cel };
    if (!osada(w)) { this.zakoncz(); return false; }
    if (!KROKI[this.nr].gotowe(w, this.start)) return false;
    // Kto wyprzedził samouczek, nie musi robić tego samego drugi raz
    while (!this.koniec && KROKI[this.nr].gotowe(w, this.start)) this.nr++;
    return true;
  }
  html(w: Widziane): string { return `<b>Krok ${this.nr + 1} z ${KROKI.length}.</b> ${KROKI[this.nr].tekst(w)}${this.nr < KROKI.length - 1 ? ' <button data-samouczek="pomin">Pomiń samouczek</button>' : ''}`; }
  wskaz(w: Widziane): Wskaz { return this.koniec ? null : KROKI[this.nr].wskaz(w); }
}
