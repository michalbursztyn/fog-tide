// Strona gry: kamera, mysz, klawisze i panele. Każde kliknięcie zamienia się w rozkaz dla Stanu,
// a powody odmowy i wszystkie liczby na ekranie pochodzą prosto z zasad.
import './style.css';
import { U } from '../mapa/material';
import { PORY, Scena } from '../mapa/scena';
import { KRAINY, krainaMapy, type Kraina } from '../mapa/krainy';
import { N, NAZWY, UKLADY_GRY, stworz, type Punkt, type Swiat } from '../mapa/swiat';
import { OPISY } from './panelKrain';
import { Bot } from './bot';
import { Dzwiek, type Otoczenie } from './dzwiek';
import { MGLA, opis, oswoi, type Lokacja, type ZdarzenieTerenu } from './lokacje';
import { Kronika } from './kronika';
import { Lacze, znajdzKod } from './lacze';
import { opisLudu, type Pomoc, type Sprawa, type ZdarzenieLudu } from './ludy';
import { Menu } from './menu';
import { modelDworu } from './modele';
import './modeleOdnog';
import './modeleTrofeow';
import './modeleZapasow';
import { nazwaZnaku } from './napisyZnakow';
import './modeleGrodow';
import './modelePory';
import { BARWA_LUDU } from './modeleLudow';
import { akcja, liczba, mala, minuty, odmiana, opisLupu, osob, pasekPracy, proc, sklad, zolnierzy } from './napisy';
import { Dowodzenie } from './panelDowodzenia';
import { NIC, cele, panelLokacji, rozkazDo, skad, straznicy, type Wybor } from './panelLokacji';
import { oCoProsza, panelLudu, pomocLudow, posel, skadPosel } from './panelLudu';
import { panelOddzialow } from './panelOddzialow';
import { kalendarz, opisPola, radaPory, spichlerz, wiescPory } from './panelPory';
import { nazwaBudynku, radaUlepszen, ulepszenie, wLesie } from './panelUlepszen';
import { budynekGrodu, budynekOdnogi, podOstrzalem, radaGrodu, rzedyGrodu, wiescGrodu } from './panelOdnog';
import type { ZdarzenieGrodu } from './grody';
import { nazwaTrofeum, nagrodyKierunku, oferty, panelTrofeum, radaTrofeow, rzedyNagrody, trofeaOsady, trofeaRywala, wiescTrofeum, wpisTrofeum, znakTrofeum } from './panelTrofeow';
import { atak, ilu, jakIdzie, obrona, szkolenie, umocnienia, widoczni, zagrozenie } from './panelWojny';
import { czytaj, pisz, zapisana } from './pamiec';
import type { ZdarzeniePory } from './pory';
import { Partia, Powtorka, WERSJA, odcisk, type Zapis } from './partia';
import { Samouczek, bezRak, type Widziane } from './samouczek';
import { obrys, rzedy, styk, type Miejsce } from './obrys';
import type { ZdarzenieOgnia } from './ogien';
import { PROMIEN_DWORU, Stan, type Budynek, type Osada, type Rozkaz, type Zdarzenie } from './stan';
import type { Probka } from './syntezator';
import { odMuru } from './palisada';
import { srodek, type Rota } from './pole';
import { Teren, dlugosc } from './teren';
import { dosun, samObrot, wObrocie } from './ukladanie';
import type { ZdarzenieTrofeum } from './trofea';
import { ile } from './walka';
import { BARWY, Widok } from './widok';
import { Choragiewki, Minimapa } from './widokMapy';
import { MiejscaOsad } from './widokStawiania';
import type { ZdarzenieWojny } from './wojna';
import { Wspolna, ZLA_WERSJA, powitanie, type Wiesc } from './wspolna';
import {
  BALISTA, BOKOW_LANU, BUDYNKI, DRZEW_NA_DRWALA, GLEBSZY_WYKOP, JEDNOSTKI, KARCZMA, POWODZ, KIERUNKI, KIERUNKOW, KOMPANIA, KURS, MOCE, ODNOG, ODNOGI, OGIEN, PASTWISKO, PLON_ZYWNOSCI, SPICHLERZ, STUDNIA_SIEGA, WYKOP, odnogi, POZIOMY_OSADY, PREMIA_LANU, PREMIA_MLYNA, PREMIA_MLYNA_WYZEJ, PREMIA_POLA_NIZEJ, RODZAJE,
  SKARBOW, SKARBY, SZLAKOW, TARTAK, TIK, TROFEA, TROJPOLOWKA, ULEPSZENIA, WIELKIE, WIEZA_BIJE, WIEZA_WYZEJ, WIEZ, ZIEMIA, ZIEMIA_Z_POPIOLEM, ZOSTAJE, type Gablota, type Jednostka, type Kierunek, type Odnoga, type Oferta, type Rodzaj, type Ulepszenie,
} from './zasady';

/** Którym graczem jest ten, kto siedzi przed ekranem. Sam gra zawsze jako 0, ze znajomym także jako 1. */
let JA = 0;
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const znak = (v: number) => { const r = Math.round(v); return `<small class="${r < 0 ? 'minus' : 'plus'}">${r < 0 ? '−' : '+'}${Math.abs(r)} na min</small>`; };

const canvas = $<HTMLCanvasElement>('#c');
const scena = new Scena(canvas);
let swiat!: Swiat, stan!: Stan, widok!: Widok, partia!: Partia;
/** Gra ze znajomym: wspólny zegar i połączenie. */
let wspolna: Wspolna | null = null, lacze: Lacze | null = null, odbudowy = 0, doOdbudowy = false;
let powtorka: Powtorka | null = null, samouczek: Samouczek | null = null;
/** Zanim ktoś zacznie grać, kamera krąży nad mapą, a za menu nic się nie dzieje. */
let wstep = true;
/** Podczas odtwarzania i nadrabiania zdarzenia liczą się do kroniki, ale nic nie wyskakuje i nic nie gra. */
let cicho = false;
const dzwiek = new Dzwiek();
const zAdresu = Number(new URLSearchParams(location.search).get('mapa')) || 0;
let uklad = zAdresu || czytaj<number>('mapa') || UKLADY_GRY[0];
let predkosc = 1, przedPauza = 1, reszta = 0;

type Tryb = { typ: 'buduj'; rodzaj: Rodzaj } | { typ: 'osadnicy'; osada: number } | { typ: 'zbiorka'; osada: number };
let tryb: Tryb | null = null;
let wybrane: { typ: 'osada' | 'budynek' | 'lokacja' | 'trofeum'; id: number } | null = null;
/** Które z trzech trofeów osady gracz ogląda w panelu; bez wyboru panel sam pokazuje najważniejsze. */
let gablota: Gablota | null = null;
let wyslij: Wybor = NIC;
const mapka = new Minimapa($<HTMLCanvasElement>('#mapa'), scena), choragiewki = new Choragiewki($<HTMLCanvasElement>('#sztandary'), scena);
/** Zaznaczone oddziały i rozkazy, które wydaje im gracz. */
const dowodzi = new Dowodzenie({ get stan() { return stan; }, get widok() { return widok; }, get ja() { return JA; }, rozkaz: (r) => rozkaz(r), wiesc: (t, pilne) => wiesc(t, pilne), zmiana: () => odswiezPanele(true), pod: (x, y) => pod(x, y) }, scena, choragiewki);
let trudnosc = czytaj<number>('rywal') ?? 1;
/** Kraina następnych partii; null to za każdym razem inna. */
let wybranaKraina: Kraina | null = KRAINY.find((k) => k === czytaj<string>('kraina')) ?? null;
const ZERO = { zburzone: 0, stracone: 0, bossy: 0, polegli: 0, pokonani: 0, podpalone: 0, spalone: 0 };
let wynik = { ...ZERO }, kronika = new Kronika();
/** Obrót wybrany klawiszem; bez niego budynek sam równa do sąsiadów. Trzymany Ctrl wyłącza dosuwanie. */
let wlasnyKat: number | null = null, bezDosuwania = false, mysz = { x: 0, y: 0, nad: false };

/** Następna mapa z wybranej krainy, a przy losowej z kolejnej. Dla każdej pamięta, która była ostatnio. */
function nastepna(): number {
  const kraina = wybranaKraina ?? KRAINY[(KRAINY.indexOf(krainaMapy(uklad)) + 1) % KRAINY.length], lista = UKLADY_GRY.filter((m) => krainaMapy(m) === kraina), byla = czytaj<Record<string, number>>('mapy')?.[kraina] ?? 0;
  return lista[(lista.indexOf(byla) + 1) % lista.length];
}
const swieza = () => !(partia.tiki || partia.bot || partia.rozkazy.length) && (!wybranaKraina || krainaMapy(uklad) === wybranaKraina);
/** Zapamiętuje mapę i mówi, w jakiej krainie zaczyna się partia. */
function zaczeta(): void {
  const k = krainaMapy(partia.mapa);
  pisz('mapa', partia.mapa); pisz('mapy', { ...czytaj<Record<string, number>>('mapy'), [k]: partia.mapa });
  if (partia.tiki < 40) wiesc(`${OPISY[k].nazwa}. ${OPISY[k].opis}`);
}
const noweId = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (v) => v.toString(36)).join('');
/** Stawia nową, pustą partię na podanej mapie. Świeża mapa, na której nikt jeszcze nie grał, zostaje, jak jest. */
function otworz(nr: number, id: string, ja: number): void {
  JA = ja; powtorka = null; samouczek = null; dowodzi.zapomnij(); nowaMapa = true; znane.clear();
  if (nr !== uklad || !partia || partia.tiki || partia.rozkazy.length || partia.bot) {
    uklad = nr;
    widok?.usun();
    swiat = stworz(nr);
    scena.ustaw(swiat);
    partia = new Partia(id, nr, new Teren(swiat, scena.rozsypane.sztuki));
    scena.zalewane(partia.stan.pory.zalewane, POWODZ.promien);
    widok = new Widok(scena, partia.stan);
  } else partia = Object.assign(partia, { id });
  stan = partia.stan; mapka.ustaw(stan);
  if (!predkosc) predkosc = przedPauza;
  tryb = null; wybrane = null; reszta = 0; wyslij = NIC; wynik = { ...ZERO }; kronika = new Kronika(ja); radaDo = 0;
  canvas.classList.remove('stawia');
  document.documentElement.style.setProperty('--ja', BARWY[ja]); document.documentElement.style.setProperty('--on', BARWY[1 - ja]);
  $('#wiesci').replaceChildren();
  scena.mglaCel = -0.5;
}
/** Kamera nad własnym obozem. `lot` to dolot z miejsca, w którym była; bez niego skok. */
function doDomu(lot = false): void {
  const p = stan.osadyGracza(JA)[0] ?? swiat.starty[JA];
  Object.assign(scena.cel, { x: p.x, z: p.z, widok: 62, obrot: -0.5, nachyl: 0.7 });
  if (!lot) scena.skocz();
}
function graj(lot = false): void {
  const krazyla = wstep;
  wstep = false; document.body.classList.remove('wstep'); document.body.classList.toggle('film', !!powtorka);
  menu.zamknij(); doDomu(lot && krazyla); odswiezPanele(true);
}
function nowaGra(nr: number, id = noweId()): void {
  rozlacz(); otworz(nr, id, 0);
  partia.wpuscBota({ gracz: 1, od: 0, trudnosc });
  graj(true); zaczeta();
}
/** Oddaje na chwilę wątek, żeby napis się odświeżył. Zwykły zegar w ukrytej karcie zwalnia do jednego razu na sekundę, a to nie. */
const oddech = (): Promise<void> => new Promise((ok) => { const k = new MessageChannel(); k.port1.onmessage = () => { k.port1.close(); ok(); }; k.port2.postMessage(0); });
/** Liczy zapisaną partię do podanego tiku. Długa zajmuje kilkanaście sekund, więc idzie po kawałku i mówi, ile już jest. */
async function dogon(p: Powtorka, tik = Infinity): Promise<void> {
  const n = $('#laduje'), od = partia.tiki, ile = Math.max(1, Math.min(tik, p.z.tiki) - od);
  let kiedy = performance.now();
  cicho = true;
  while (partia.tiki < tik && p.tik()) {
    kronika.krok(stan); zdarzenia();
    if (performance.now() - kiedy < 80) continue;
    n.textContent = `Odtwarzam partię: ${Math.floor(100 * (partia.tiki - od) / ile)}%`;
    await oddech(); kiedy = performance.now();
  }
  cicho = false;
}
/** Wraca do przerwanej partii: rozkazy z zapisu lecą od początku. */
async function wczytaj(z: Zapis): Promise<void> {
  otworz(z.mapa, z.id, z.ja);
  await dogon(new Powtorka(partia, z));
}
async function ogladaj(z: Zapis, od = 0): Promise<void> {
  rozlacz(); otworz(z.mapa, z.id, z.ja);
  powtorka = new Powtorka(partia, z); predkosc = przedPauza = 2;
  if (od) await przewin(od);
  graj();
}
/** Przewija powtórkę do podanego tiku. Do tyłu można tylko od początku. */
async function przewin(tik: number): Promise<void> {
  if (!powtorka) return;
  if (tik < partia.tiki) { const { z } = powtorka, c = { ...scena.cel }, v = predkosc; await ogladaj(z, tik); predkosc = v; Object.assign(scena.cel, c); scena.skocz(); return; }
  await dogon(powtorka, tik);
  reszta = 0;
}
/** Każda zmiana mapy trwa sekundę albo dwie, więc najpierw pokazuje się napis. */
function potem(co: () => void | Promise<void>): void {
  if (buduje) { czekaja.push(() => potem(co)); return; }
  const n = $('#laduje'); n.textContent = 'Buduję mapę…'; n.hidden = false; buduje = true; (document.activeElement as HTMLElement | null)?.blur();
  // Zwykły zegar, a nie klatka obrazu: znajomy zwykle siedzi wtedy w komunikatorze, a karta z grą jest w tle
  setTimeout(async () => { await co(); n.hidden = true; buduje = false; ost = performance.now(); for (const t of listy.splice(0)) odbierz(t); for (const f of czekaja.splice(0)) f(); }, 60);
}
let buduje = false;
/** Co stało się w czasie wczytywania i musi poczekać na jego koniec. */
const czekaja: (() => void)[] = [];
/** Świeża mapa: mgła ma od razu wyglądać tak, jak trzeba, a nie dopiero się rozsuwać. */
let nowaMapa = true;
/** Miejsca i osady, o których odkryciu gracz już wie. */
const znane = new Set<number>();
const listy: string[] = [];
/** Rozkaz gracza. Sam wykonuje się od razu, ze znajomym leci do obu komputerów, a w powtórce nic już nie zmieni. */
function rozkaz(r: Rozkaz): string | null {
  const zle = buduje ? 'Partia jeszcze się wczytuje' : powtorka ? 'To jest powtórka' : wspolna ? wspolna.rozkaz(r) : partia.rozkaz(JA, r);
  if (!zle) dzwiek.graj(r.typ === 'buduj' || r.typ === 'umocnij' || r.typ === 'ulepsz' ? 'postaw' : r.typ === 'marsz' && (r.naRote || r.naOsade || r.naBudynek) ? 'beben' : 'klik');
  return zle;
}
/** Zapis partii, do której można wrócić, albo skończonej, którą można obejrzeć. */
function zapisz(): void {
  // W trakcie wczytywania partia jest odtworzona tylko do połowy: taki zapis skasowałby resztę
  if (buduje || powtorka || wstep || partia.tiki < 40) return;
  const m = partia.bot ? 'sam' : 'siec';
  if (stan.wygral === null) pisz(m, partia.zapis(JA)); else { pisz(m, null); pisz('film', partia.zapis(JA)); }
}

// ───────── Gra ze znajomym ─────────
function rozlacz(): void { wspolna?.pozegnaj(); lacze?.zamknij(); lacze = null; wspolna = null; }
function podepnij(l: Lacze, gospodarz: boolean): void {
  lacze?.zamknij(); lacze = l;
  l.naTekst = (t) => { if (lacze !== l) return; if (buduje) listy.push(t); else odbierz(t); };
  l.naKoniec = (bylo) => { if (lacze !== l) return; if (buduje) { czekaja.push(() => l.naKoniec(bylo)); return; } lacze = null; if (bylo) zerwane('Połączenie przerwane', 'Gra czeka i niczego nie zgubi.'); else menu.stan('Nie udało się połączyć. Najczęściej blokuje to sieć w pracy albo w telefonie. Spróbujcie z innej sieci i z nowym zaproszeniem.', true); };
  // Gospodarz mówi, w co gramy: dalej w przerwaną partię albo w nową na następnej mapie
  l.naOtwarcie = () => { if (gospodarz) { if (wspolna && stan.wygral === null) { wspolna.podlacz((t) => l.wyslij(t)); wspolna.witaj(); graj(); } else nowaWspolna(0, true); } };
}
/** Zegar gry we dwoje zawsze rusza od zwykłego tempa. */
function nowyZegar(l: Lacze | null): void { wspolna = new Wspolna(partia, JA, (t) => l?.wyslij(t), zSieci); odbudowy = 0; predkosc = przedPauza = 1; chceRewanz = [false, false]; zaczeta(); }
function nowaWspolna(ja: number, gospodarz: boolean, nr = nastepna(), id = noweId()): void {
  potem(() => { const l = lacze; otworz(nr, id, ja); nowyZegar(l); if (gospodarz) wspolna!.witaj(); graj(); });
}
function odbierz(t: string): void {
  const p = powitanie(t);
  if (!p) { wspolna?.odbierz(t); return; }
  if (p.wersja !== WERSJA) { lacze?.wyslij(ZLA_WERSJA); zSieci('wersja'); return; }
  if (!p.odp && !(wspolna && partia.id === p.id && !partia.bot)) {
    // Nowa partia albo powrót do niej z zapisu, gdy strona była w międzyczasie zamknięta
    const z = zapisana('siec'), moja = z?.id === p.id && z.ja === 1 - p.ja ? z : null;
    listy.unshift(t);
    potem(async () => { const l = lacze; if (moja) await wczytaj(moja); else otworz(p.mapa, p.id, 1 - p.ja); nowyZegar(l); graj(); });
    return;
  }
  if (!wspolna) return;
  if (!p.odp) { const l = lacze; wspolna.podlacz((q) => l?.wyslij(q)); wspolna.witaj(true); graj(); }
  wspolna.przywitany(p.ile);
  wiesc('Połączono z rywalem'); dzwiek.graj('skarb');
}
let chceRewanz = [false, false];
function rewanz(): void {
  if (!chceRewanz.every(Boolean)) return;
  // Nową mapę wybiera zawsze ten sam komputer, a strony się zamieniają
  if (JA === 0) nowaWspolna(1, true); else menu.stan('Rywal przygotowuje mapę…');
}
function zSieci(w: Wiesc): void {
  if (w === 'rozjazd') doOdbudowy = true;
  if (w === 'rewanz') { chceRewanz[1] = true; if (menu.karta !== 'koniec') ekranKonca(); menu.stan('Rywal proponuje rewanż.'); rewanz(); }
  if (w === 'wersja') { lacze?.zamknij(); lacze = null; if (menu.karta !== 'zapros' && menu.karta !== 'dolacz') menu.dolacz(); menu.stan('Macie różne wersje gry. Weźcie oboje ten sam plik i spróbujcie jeszcze raz.', true); }
  if (w === 'pa') { lacze?.zamknij(); lacze = null; zerwane('Rywal wyszedł z gry', 'Partia jest zapisana, więc można do niej wrócić.'); }
}
function zerwane(tytul: string, tekst: string): void {
  if (!wspolna) return;
  wspolna.podlacz(() => {}); zapisz();
  if (stan.wygral === null) menu.zerwane(tytul, tekst); else if (menu.karta === 'koniec') { wspolna = null; ekranKonca(); menu.stan('Rywal wyszedł z gry.'); }
}
/** Stany obu komputerów się różnią. To się nie powinno zdarzyć, ale z rozkazów da się wszystko policzyć od nowa. */
function odbuduj(): void {
  doOdbudowy = false;
  if (!wspolna) return;
  if (++odbudowy > 2) { lacze?.zamknij(); lacze = null; zerwane('Nie da się grać dalej razem', 'Oba komputery policzyły tę samą partię inaczej.'); return; }
  widok.usun();
  partia = new Partia(partia.id, partia.mapa, new Teren(swiat, scena.rozsypane.sztuki)); stan = partia.stan; widok = new Widok(scena, stan);
  wspolna = wspolna.odNowa(partia); wynik = { ...ZERO }; kronika = new Kronika(JA); wybrane = null; tryb = null; reszta = 0;
}
const menu: Menu = new Menu({
  kraina: (k) => { wybranaKraina = k; pisz('kraina', k); },
  sam: (t) => { trudnosc = t; pisz('rywal', t); potem(() => nowaGra(swieza() ? uklad : nastepna())); },
  samouczek: () => { trudnosc = 0; potem(() => { nowaGra(UKLADY_GRY[0]); trudnosc = czytaj<number>('rywal') ?? 1; samouczek = new Samouczek(); odswiezPanele(true); }); },
  wczytaj: (z) => potem(async () => { rozlacz(); await wczytaj(z); if (z.bot) { graj(); return; } nowyZegar(null); graj(); menu.zerwane('Partia ze znajomym', `Stanęła po ${minuty(stan.czas)}. Umówcie się i połączcie jeszcze raz.`); }),
  film: (z) => potem(() => ogladaj(z)),
  zapros: async () => { const q = await Lacze.zapros(); podepnij(q.lacze, true); return q.kod; },
  odpowiedz: async (o) => { const q = await Lacze.odpowiedz(o); podepnij(q.lacze, false); return q.kod; },
  przyjmij: async (o) => { await lacze?.przyjmij(o); },
  zBotem: () => { rozlacz(); partia.wpuscBota({ gracz: 1 - JA, od: partia.tiki, trudnosc: 1 }); pisz('siec', null); zapisz(); menu.zamknij(); wiesc('Rywalem dowodzi teraz bot'); },
  rewanz: () => { chceRewanz[0] = true; wspolna?.rewanz(); menu.stan('Czekam, aż rywal też się zgodzi.'); rewanz(); },
  poddaj: () => { const zle = rozkaz({ typ: 'poddaj' }); wiesc(zle ?? 'Rywal dostał prośbę o pokój', !!zle); },
  wyjdz: () => { zapisz(); rozlacz(); wstep = true; document.body.classList.add('wstep'); menu.start(); },
  dzwiek: (n) => dzwiek.graj(n),
}, () => ({ trwa: !wstep && !powtorka && stan.wygral === null, siec: !!wspolna, polaczeni: !!wspolna?.razem && !!lacze, sam: zapisana('sam'), zSieci: zapisana('siec'), film: zapisana('film'), nowicjusz: !czytaj('byl'), trudnosc, kraina: wybranaKraina }));

// ───────── Napisy ─────────
/** Zmienia element tylko wtedy, gdy treść jest inna, żeby nie gubić kliknięć i zaznaczenia klawiaturą. */
function wpisz(el: HTMLElement, html: string): boolean {
  if (el.dataset.html === html) return false;
  el.dataset.html = html; el.innerHTML = html;
  return true;
}
function wiesc(tekst: string, pilne = false): void {
  if (!tekst || cicho) return;
  const p = document.createElement('p');
  p.textContent = tekst; if (pilne) p.className = 'pilne';
  $('#wiesci').append(p);
  while ($('#wiesci').children.length > 3) $('#wiesci').firstElementChild!.remove();
  setTimeout(() => (p.style.opacity = '0'), 4200);
  setTimeout(() => p.remove(), 4800);
}

function zasoby(): void {
  const g = stan.gracze[JA], os = stan.osadyGracza(JA), suma = (f: (o: Osada) => number) => os.reduce((s, o) => s + f(o), 0);
  const wojska = stan.wojna.rotyGracza(JA).filter((q) => q.kto !== 'pies'), woj = ilu(wojska), { poza: wPolu } = stan.wojna.jedzacy(JA), miejsc = suma((o) => stan.miejscWojownikow(o)), wolni = suma((o) => o.wolni), poza = suma((o) => stan.kraina.poza(o.id).ludzie), skarby = SKARBOW.filter((k) => stan.kraina.ma(JA, k)), moce = WIELKIE.filter((k) => stan.kraina.ma(JA, k));
  wpisz($('#zasoby'), `<div title="Każdy mieszkaniec zjada 1 na minutę. Worki i stóg przy głównym budynku rosną razem z zapasem, u rywala też"><span>Żywność</span><b>${Math.floor(g.zywnosc)}</b>${znak(g.bilans.zywnosc)}${spichlerz(stan, JA)}</div>
    <div title="Na budynki, ulepszenia i osadników. Stos przy głównym budynku rośnie razem z zapasem, u rywala też"><span>Materiały</span><b>${Math.floor(g.material)}</b>${znak(g.bilans.material)}</div>
    <div title="Wolni budują i zbierają chrust"><span>Mieszkańcy</span><b>${suma((o) => stan.mieszkancy(o))} z ${suma((o) => stan.miejsc(o))}</b><small>${odmiana(wolni, 'wolny', 'wolnych', 'wolnych')}${poza ? `, ${poza} poza osadą` : ''}</small></div>${woj || miejsc ? `<div title="${sklad(stan.wojna.sklad(wojska)) || 'Nie masz jeszcze żołnierzy'}. Klawisz Z zaznacza wszystkich wolnych."><span>Wojsko</span><b>${woj}${miejsc ? ` z ${miejsc}` : ''}</b>${wPolu ? `<small>${wPolu} w polu</small>` : ''}</div>` : ''}`);
  wpisz($('#skarby'), skarby.map((k) => `<em title="${SKARBY[k].daje}">${SKARBY[k].nazwa}</em>`).join('') + moce.map((k) => `<em class="moc" title="${MOCE[k]}">${opis(stan.kraina.lokacje.find((l) => l.typ === k)!).nazwa}</em>`).join('') + g.trofea.map((k) => `<em class="moc" title="${TROFEA[k].daje}">${TROFEA[k].nazwa}</em>`).join('')
    + stan.ludy.lista.filter((l) => stan.ludy.umowa(JA, l) || l.miejsce.zaloga?.gracz === JA).map((l) => `<em class="${l.sojusznik === JA ? 'moc' : ''}" title="Na minutę: ${opisLupu(l.miejsce.zaloga ? opisLudu(l).hold : { [opisLudu(l).daje]: stan.ludy.handel(JA, l) })}">${opisLudu(l).nazwa[0]}: ${l.miejsce.zaloga ? 'hołd' : l.sojusznik === JA ? 'sojusz' : 'umowa'}</em>`).join(''));
  alarmy();
  $('#czas').textContent = minuty(stan.czas);
  const { html, tytul, pora } = kalendarz(stan), rok = $('#rok');
  wpisz(rok, html); rok.className = pora; rok.title = tytul;
}

/** Gdzie naprawdę się biją: bitwa przesuwa się razem z oddziałami. */
function srodekWalki(b: Punkt): Punkt {
  let x = 0, z = 0, n = 0;
  for (const q of stan.wojna.pole.roty) if (q.faza === 'walczy' && Math.hypot(q.x - b.x, q.z - b.z) < 34) { x += q.x; z += q.z; n++; }
  return n ? { x: x / n, z: z / n } : { x: b.x, z: b.z };
}
/** Nazwa miejsca, które gracz zna; o nieznanym mówi tylko, przy której z jego osad leży. */
function gdzieTo(miejsce: number, gdzie?: Punkt): string {
  const o = stan.osady.find((q) => q.id === miejsce), l = stan.kraina.lokacja(miejsce);
  if (o && widok.znana(o.gracz, o)) return o.nazwa;
  if (l && widok.zna(l)) return l.typ === 'boss' && stan.wojna.straz(l)[0] ? JEDNOSTKI[stan.wojna.straz(l)[0].kto].nazwa[0] : opis(l).nazwa;
  const blisko = gdzie && stan.osadyGracza(JA).map((q) => ({ q, d: Math.hypot(q.x - gdzie.x, q.z - gdzie.z) })).sort((a, b) => a.d - b.d)[0];
  return blisko && blisko.d < 90 ? `Pole koło osady ${blisko.q.nazwa}` : 'Otwarte pole';
}
/** Wszystko, co teraz grozi graczowi, i jego własne bitwy. Zostaje na ekranie, dopóki trwa. */
function alarmy(): void {
  if (stan.wygral !== null) { wpisz($('#alarmy'), ''); return; }
  const { kraina, wojna } = stan, out: string[] = [];
  if (wspolna && stan.wygral === null) {
    const cisza = Math.floor((performance.now() - wspolna.slychac) / 1000);
    if (!wspolna.razem) out.push('<p><b>Nie ma połączenia z rywalem.</b> Gra czeka. <button data-siec="zerwane">Co dalej</button></p>');
    else if (cisza > 4) out.push(`<p><b>Nie słychać rywala od ${cisza} s.</b> Gra czeka, aż wróci.</p>`);
    else if (!wspolna.jegoTempo) out.push('<p><b>Rywal wstrzymał grę.</b></p>');
    else if (wspolna.jegoTempo < predkosc) out.push(`<p class="dobrze"><b>Tempo ${wspolna.jegoTempo}×.</b> Szybciej będzie, gdy rywal też przyspieszy.</p>`);
    else if (!predkosc) out.push('<p class="dobrze"><b>Pauza.</b> Rywal też czeka, a rozkazy wykonają się po wznowieniu.</p>');
  }
  if (stan.poddaje === JA) out.push('<p class="dobrze"><b>Prosisz o pokój.</b> Czekasz na odpowiedź rywala.</p>');
  if (stan.poddaje !== null && stan.poddaje !== JA) out.push(`<p class="dobrze"><b>Rywal prosi o pokój.</b> ${partia.bot ? 'Nie ma już sił, żeby wygrać.' : 'Możesz wygrać już teraz.'} <button data-pokoj="1">Przyjmij i wygraj</button> <button data-pokoj="0">Walcz dalej</button></p>`);
  for (const b of wojna.bitwy) if (b.kto === JA || b.na === JA) {
    const p = jakIdzie(stan, b, JA), dobrze = !!p && p.wygrana === (b.kto === JA);
    out.push(`<p class="${!p || dobrze ? 'dobrze' : ''}"><b>${gdzieTo(b.miejsce, b)}: bitwa.</b> ${!p ? '' : dobrze ? 'Masz przewagę.' : b.kto === JA ? 'Wróg ma przewagę, możesz się wycofać.' : 'Wróg ma przewagę, przyślij pomoc.'} ${pokazTu(b)}</p>`);
  }
  // Wojsko, które gracz widzi w pobliżu czegoś swojego; bitwa ma już własny wpis
  const juz = new Set<number>(), blisko = (id: number, nazwa: string, l: Rota[], m: Punkt) => {
    const nowi = l.filter((q) => !juz.has(q.id) && q.faza !== 'walczy');
    for (const q of l) juz.add(q.id);
    if (!nowi.length || wojna.bitwa(id)) return;
    const p = srodek(nowi[0]);
    out.push(`<p><b>${nazwa}: ${nowi[0].gracz === MGLA ? JEDNOSTKI[nowi[0].kto].nazwa[0] : `rywal, ${zolnierzy(ilu(nowi))}`}.</b> ${Math.round(Math.hypot(p.x - m.x, p.z - m.z))} m stąd. ${pokazTu(p)}</p>`);
  };
  for (const o of stan.osadyGracza(JA)) blisko(o.id, o.nazwa, widoczni(stan, JA, o.id), o);
  for (const l of kraina.lokacje) if (l.zaloga?.gracz === JA) blisko(l.id, opis(l).nazwa, wojna.pole.roty.filter((q) => q.gracz !== JA && q.gracz >= MGLA && !(q.gracz < 0 && q.straz) && Math.hypot(q.x - l.x, q.z - l.z) < 40 && stan.mgla.widziRote(JA, q)), l);
  for (const o of stan.osadyGracza(JA)) {
    const pali = stan.budynkiOsady(o.id).filter((b) => b.ogien), gasi = pali.reduce((n, b) => n + b.gasi, 0);
    if (pali.length) out.push(`<p><b>${o.nazwa}: ${pali.length === 1 ? `płonie ${mala(BUDYNKI[pali[0].rodzaj].nazwa)}` : `${odmiana(pali.length, 'pożar', 'pożary', 'pożarów')}`}.</b> ${gasi ? `Gasi ${osob(gasi)}.` : pali.every((b) => stan.ogien.wrog(b)) ? 'Nikt nie gasi, dopóki wróg stoi obok.' : 'Ludzie biegną z wodą.'} ${pokazTu(pali[0])}</p>`);
  }
  for (const l of kraina.lokacje) if (l.typ === 'boss' && !l.pusta && l.naKogo === JA) { const b = wojna.straz(l)[0]; if (b) out.push(`<p><b>${JEDNOSTKI[b.kto].nazwa[0]} zbiera siły.</b> Ruszy na Ciebie za ${minuty(l.zbiera)}. <button data-l="${l.id}">Pokaż</button></p>`); }
  for (const t of stan.trofea.lista) {
    const q = t.rota ? wojna.pole.rota(t.rota) : undefined;
    if (q && q.gracz !== JA && stan.trofea.zna(JA, t)) out.push(`<p><b>Rywal niesie trofeum: ${nazwaTrofeum(t)}.</b> Pobij ten oddział, a będzie Twoje. ${pokazTu(t)}</p>`);
  }
  wpisz($('#alarmy'), out.slice(0, 4).join(''));
}

/** Najbliższa lokacja, która spełnia warunek i do której da się teraz kogoś wysłać. */
function wPoblizu(warunek: (l: Lokacja) => boolean): Lokacja | undefined {
  const o = stan.osadyGracza(JA)[0], dal = (l: Lokacja) => stan.daleko(o, l.x, l.z);
  return stan.kraina.lokacje.filter((l) => warunek(l) && stan.mgla.odkryl(JA, l) && !stan.kraina.idzie(JA, l.id) && !stan.kraina.pilnowane(JA, l)).sort((a, b) => dal(a) - dal(b))[0];
}
const pokaz = (l: Lokacja) => ` <button data-l="${l.id}">Pokaż</button>`;
const pokazTu = (p: Punkt) => `<button data-p="${Math.round(p.x)},${Math.round(p.z)}">Pokaż</button>`;
/** Jedna rada naraz: najpierw to, co grozi, potem następny krok rozwoju. */
function rada(): string {
  if (tryb?.typ === 'zbiorka') return 'Kliknij miejsce, w którym mają się zbierać nowi żołnierze.';
  if (tryb?.typ === 'osadnicy') return 'Osadę założysz wszędzie, gdzie ziemia świeci na zielono; widać to też na małej mapie. Obręcze podpowiadają dobre miejsca.';
  if (tryb?.typ === 'buduj') return tryb.rodzaj === 'most' ? 'Kliknij rzekę tam, gdzie świeci na zielono. Najjaśniej jest tam, gdzie i tak przeprawiają się Twoje wozy.' : tryb.rodzaj === 'wrota' ? 'Wrota mogą stanąć daleko od osady. Najjaśniej świeci miejsce pod bokiem rywala, z którego jeszcze nie usłyszy wojska.' : tryb.rodzaj === 'schody' ? 'Kliknij krawędź między poziomami. Schody otwierają przejście na taras, na którym da się budować.' : `Na zielonej ziemi stanie od razu, a im jaśniejsza, tym lepsza. Na pomarańczowej najpierw trzeba schodów.${RZEDAMI(tryb.rodzaj) ? ' Przeciągnij, a stanie cały rząd.' : ''}`;
  const g = stan.gracze[JA], os = stan.osadyGracza(JA), o = os[0], b = stan.budynki.filter((q) => stan.osada(q.osada).gracz === JA), ma = (r: Rodzaj) => b.filter((q) => q.rodzaj === r).length;
  const naPore = radaPory(stan, JA);
  if (g.bilans.zywnosc < 0 && g.zywnosc < 45 && !stan.pory.odlogiem) return g.zywnosc <= 0 ? 'Głód: ludzie odchodzą. Postaw pola albo wstrzymaj inną pracę, żeby ktoś mógł je obsadzić.' : 'Żywności ubywa. Postaw kolejne pole i zostaw na nie 3 wolnych ludzi.';
  if (naPore) return naPore;
  if (g.zywnosc <= 0 && stan.pory.odlogiem) return 'Głód: ludzie odchodzą. Pola ruszą dopiero na wiosnę, więc kup żywność u kupców, poluj albo wyślij ludzi po znaleziska.';
  const rece = bezRak(stan, JA);
  if (rece) return rece;
  if (ma('pole') < 2) return 'Postaw dwa pola. W niecce, niżej niż główny budynek, dają o 20% więcej.';
  // Pierwsza wyprawa uczy, że poza osadą też jest co robić
  const byloCos = stan.kraina.lokacje.some((l) => l.pusta && opis(l).rodzaj === 'znalezisko') || stan.kraina.oddzialy.some((q) => q.gracz === JA), blisko = wPoblizu((l) => l.typ === 'tulacze' && !l.pusta);
  if (!byloCos && blisko && o.wolni) return `W pobliżu koczują tułacze. Wyślij po nich 1 osobę, a do osady dołączą 3 nowe.${pokaz(blisko)}`;
  // Ludzi przybywa, a jedzenia nie: lepiej ostrzec, zanim zapasy zaczną topnieć
  if (stan.pory.naRok(JA) < 4 && g.zywnosc < 150 && !stan.pory.odlogiem && ma('drwal') + ma('kamieniolom') && !b.some((q) => q.rodzaj === 'pole' && (q.budowa || q.pracuje < stan.rak(JA, 'pole'))) && os.some((q) => q.wolni >= stan.rak(JA, 'pole'))) return 'Nowi ludzie zjedzą całą nadwyżkę żywności. Postaw kolejne pole, masz do niego wolne ręce.';
  if (!ma('drwal') && !ma('kamieniolom')) return 'Postaw drwala tam, gdzie sięgnie dużo drzew, albo kamieniołom pod skalną ścianą.';
  // Zwiad: wojsko, które stoi bezczynnie, a wokół mgła
  const wolne = dowodzi.wolne(), nieIda = wolne.length > 0 && wolne.every((q) => q.faza === 'stoi');
  if (nieIda && stan.mgla.czesc(JA) < 0.2 && stan.czas > 60) return 'Dalej leży mgła i nie wiadomo, co w niej jest. Zaznacz żołnierzy i kliknij w nią prawym przyciskiem, a pokażą Ci okolicę. <button data-w="wszyscy">Zaznacz</button>';
  const znalezisko = wPoblizu((l) => opis(l).rodzaj === 'znalezisko' && !l.pusta);
  if (stan.czas < 480 && znalezisko && o.wolni > opis(znalezisko).ludzie && !stan.kraina.oddzialy.some((q) => q.gracz === JA)) return `Masz wolne ręce, a niedaleko jest ${opis(znalezisko).nazwa.toLowerCase()}. Wyślij tam ludzi.${pokaz(znalezisko)}`;
  const ciasno = os.find((q) => stan.mieszkancy(q) >= stan.miejsc(q) - 1 && !b.some((c) => c.osada === q.id && c.rodzaj === 'chata' && c.budowa));
  const p1 = POZIOMY_OSADY[1];
  if (!o.poziom && !o.ulepsza && stan.mieszkancy(o) >= p1.ludzie) return 'Kliknij główny budynek i wybierz kierunek osady. Każdy daje co innego i inaczej wygląda.';
  if (ciasno) return `${ciasno.nazwa}: brakuje miejsca dla nowych ludzi. Postaw chatę.`;
  // Trofeum na ziemi może zabrać rywal, więc ta rada nie czeka w kolejce
  const trofeum = radaTrofeow(stan, JA, os);
  if (trofeum) return trofeum;
  if (!o.poziom) return o.ulepsza ? 'Wolni ludzie rozbudowują główny budynek.' : `Rozrastaj się: do rozbudowy obozu potrzeba ${p1.ludzie} mieszkańców i ${p1.koszt} materiałów.`;
  const doGrodu = os.find((q) => q.poziom === 1 && !q.ulepsza && odnogi(q.kierunek!).some((d) => !stan.czemuNie(JA, { typ: 'ulepsz', osada: q.id, odnoga: d })));
  if (doGrodu) return `${doGrodu.nazwa} może zostać grodem. Wybierz, kim będzie: każda odnoga daje coś, czego nie ma żadna inna. <button data-o="${doGrodu.id}">Pokaż</button>`;
  const bezPrzystani = os.find((q) => q.odnoga === 'rybacy' && !b.some((c) => c.osada === q.id && c.rodzaj === 'przystan'));
  if (bezPrzystani) return `${bezPrzystani.nazwa}: postaw nad wodą przystań. Dwie osoby wyżywią z niej więcej ludzi niż trzy z pola.`;
  const grod = radaGrodu(stan, JA, os);
  if (grod) return grod;
  const lud = radaLudu(o);
  if (lud) return lud;
  const bez = os.find((q) => q.kierunek && !stan.budynkiOsady(q.id).some((c) => c.rodzaj === KIERUNKI[q.kierunek!].budynek));
  if (bez) return `${bez.nazwa}: postaw ${BUDYNKI[KIERUNKI[bez.kierunek!].budynek].nazwa.toLowerCase()}, budynek tego kierunku.${bez.kierunek === 'zywnosc' ? ' Na wyższym tarasie działa lepiej, wejdziesz tam po schodach.' : ''}`;
  // Studnia, spichlerz i karczma mają sens dopiero wtedy, gdy jest z czego skorzystać
  const poPozarze = os.find((q) => stan.budynkiOsady(q.id).some((c) => c.spalone && !stan.ogien.studnia(JA, c))), bezSpichlerza = os.find((q) => q.poziom && stan.budynkiOsady(q.id).filter((c) => c.rodzaj === 'pole').length >= 4 && !stan.budynkiOsady(q.id).some((c) => c.rodzaj === 'spichlerz'));
  if (poPozarze) return `${poPozarze.nazwa}: po pożarze postaw studnię blisko tego, co spłonęło. Ogień nie przeskakuje tam z budynku na budynek i gaśnie ${OGIEN.studnia} razy szybciej.`;
  if (bezSpichlerza) return `${bezSpichlerza.nazwa}: przy tylu polach opłaca się spichlerz. Każde da o ${proc(SPICHLERZ.pola)} więcej, a rabusie zabiorą o połowę mniej.`;
  const lepiej = radaUlepszen(stan, JA, os);
  if (lepiej) return lepiej;
  if (!SKARBOW.some((k) => stan.kraina.ma(JA, k)) && !stan.kraina.lokacje.some((l) => l.zaloga?.gracz === JA) && !stan.kraina.oddzialy.some((q) => q.gracz === JA && q.cel === 'zajmij')) {
    const l = wPoblizu((q) => !!opis(q).skarb && !q.zaloga && (opis(q).rodzaj === 'ruina' || os.some((c) => c.kierunek === 'zywnosc')));
    if (l) return `Czas na pierwszy skarb. ${opis(l).nazwa}: ${SKARBY[opis(l).skarb!].daje[0].toLowerCase()}${SKARBY[opis(l).skarb!].daje.slice(1)}. Potrzeba: ${osob(opis(l).ludzie)} na stałe i ${stan.kosztOdbudowy(o, l)} materiałów.${pokaz(l)}`;
  }
  const wojna = radaWojenna(os);
  if (wojna) return wojna;
  if (os.length === 1 && !stan.wyprawy.some((w) => w.gracz === JA)) { const k = stan.kosztOsady(o); if (!swiat.osady.some((p) => stan.mgla.odkryl(JA, p) && !stan.osady.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 40))) return 'Na drugą osadę trzeba najpierw znaleźć miejsce. Poślij oddział tam, gdzie jeszcze nikt nie był.'; return `Druga osada: potrzeba ${k.ludzie + ZOSTAJE} mieszkańców, ${k.material} materiałów i ${k.zywnosc} żywności. Osadników wysyłasz z panelu głównego budynku.`; }
  return '';
}

/** Lud, z którym warto teraz porozmawiać: pierwsze poselstwo, a potem prośby, które da się spełnić od ręki. */
function radaLudu(o: Osada): string {
  if (stan.czas < 200) return '';
  for (const l of stan.ludy.lista) {
    const m = l.miejsce, op = opisLudu(l), moje = l.przychylnosc[JA], sprawa: Sprawa = l.prosba?.rodzaj === 'dowoz' ? 'prosba' : 'dar';
    if (!stan.ludy.wolny(l) || moje >= (l.prosba ? 100 : 30) || (moje > 0 && !l.prosba) || o.ludzie < 12 || stan.czemuNie(JA, posel(skadPosel(stan, JA, m, sprawa), m, sprawa))) continue;
    if (sprawa === 'prosba') return `${op.nazwa[0]} proszą: ${mala(oCoProsza(stan, l))}. Za to zaufają Ci bardziej.${pokaz(m)}`;
    if (!moje) return `${LUD_RADA[l.typ]} Zacznij od daru.${pokaz(m)}`;
  }
  return '';
}
const LUD_RADA = { gwarkowie: 'W górach mieszkają Gwarkowie. Przyjmują żywność, a sojusznikom dają młotników i podkopują mury.', mglarze: 'Na bagnach mieszkają Mglarze. Przyjmują materiały, a sojusznikom zasłaniają mgłą wieże rywala.' };

/** Co da się teraz wygrać wolnym wojskiem i czego brakuje do obrony. */
function radaWojenna(os: Osada[]): string {
  const { wojna, kraina } = stan, wolne = dowodzi.wolne().filter((q) => !q.do), w = wojna.sklad(wolne), n = ile(w), z = os[0], moje = os.reduce((k, o) => k + stan.wojskaOsady(o), 0), miejsc = os.reduce((k, o) => k + stan.miejscWojownikow(o), 0);
  if (!moje) return `${z.nazwa}: wyszkol pierwszych żołnierzy. Bez nich nie obronisz osady ani nie zajmiesz strażnicy.`;
  const zajeci = wolne.some((q) => q.cel || q.faza === 'walczy');
  if (n > 2 && !zajeci) {
    const jama = wPoblizu((l) => { if (opis(l).rodzaj !== 'legowisko' || l.pusta || l.typ === 'boss') return false; const p = wojna.prognoza(JA, w, l.id); return !!p?.wygrana && p.straty[0] <= n * 0.4; });
    if (jama) return `Masz dość wojska, żeby zdobyć: ${opis(jama).nazwa}. Łup: ${opisLupu(jama.lup)}.${stan.gracze[JA].pokonal ? '' : ' Potem możesz szkolić łowców bestii.'}${pokaz(jama)}`;
  }
  const bezMuru = os.find((o) => o.poziom && !o.mur && !o.umacnia);
  if (stan.czas > 420 && bezMuru && stan.gracze[JA].material > stan.kosztMuru(bezMuru)) return `${bezMuru.nazwa} nie ma jeszcze muru. Otoczy domy i warsztaty, a wróg będzie musiał najpierw zrobić wyłom. <button data-o="${bezMuru.id}">Pokaż</button>`;
  const bezWiezy = os.find((o) => o.poziom && !stan.budynkiOsady(o.id).some((b) => b.rodzaj === 'wieza'));
  if (stan.czas > 420 && bezWiezy) return `${bezWiezy.nazwa}: postaw wieżę na najwyższym tarasie. Strzela stamtąd mocniej i pozwala szkolić łuczników.`;
  if (os.length > 1 && n > 7 && !zajeci) {
    const znaneOsady = stan.osady.filter((o) => o.gracz !== JA && stan.mgla.zna(JA, o)), cel = znaneOsady.find((o) => wojna.prognoza(JA, w, o.id)?.wygrana);
    if (cel) return `Twoje wolne wojsko ma przewagę nad osadą rywala: ${cel.nazwa}. <button data-o="${cel.id}">Pokaż</button>`;
    // Podpowiedź tylko do pierwszego podpalenia: potem gracz już wie, jak to działa
    const pole = wynik.podpalone ? undefined : stan.budynki.find((b) => b.rodzaj === 'pole' && stan.osada(b.osada).gracz !== JA && stan.mgla.zna(JA, b) && stan.ogien.palny(b) && stan.ogien.dostepny(b, wolne[0]));
    if (pole) return `Na szturm jeszcze za wcześnie, ale pola osady ${stan.osada(pole.osada).nazwa} nie mają osłony. Wyślij tam prawym przyciskiem mały oddział: podpali je, zabierze żywność i wróci. ${pokazTu(pole)}`;
    if (!znaneOsady.length) return 'Nie wiesz jeszcze, gdzie mieszka rywal. Poślij szybki oddział na drugą stronę mapy.';
    const moc = kraina.lokacje.find((l) => opis(l).moc && stan.mgla.odkryl(JA, l) && !l.zaloga && !kraina.pilnowane(JA, l));
    if (moc && !WIELKIE.some((k) => kraina.ma(JA, k))) return `${opis(moc).nazwa}: ${mala(MOCE[opis(moc).moc!])}. Zajęcie obudzi bossa, więc najpierw się przygotuj.${pokaz(moc)}`;
  }
  return miejsc > moje && os.length > 1 && stan.czas > 600 ? `Masz miejsce na ${zolnierzy(miejsc - moje)} więcej. Żeby wygrać, trzeba zburzyć wszystkie osady rywala.` : '';
}

// ───────── Pasek budowy ─────────
/** Budynek zawsze należy do najbliższej własnej osady, więc nie trzeba jej wcześniej wybierać. */
function osadaDla(p: Punkt, r?: Rodzaj): Osada { const os = stan.osadyGracza(JA), moga = r === 'most' ? os.filter((o) => odblokowany(o, r) && !maBudynek(o, r)) : r === 'wrota' ? os.filter((o) => o.odnoga === 'latarnicy' && !maBudynek(o, r)) : []; return (moga.length ? moga : os).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; }
const KOLEJ: Rodzaj[] = ['chata', 'pole', 'drwal', 'kamieniolom', 'schody', 'wieza', 'mlyn', 'warsztat', 'koszary', 'targ', 'przystan', 'studnia', 'spichlerz', 'karczma', 'browar', 'psiarnia', 'cegielnia', 'platnerz', 'kuchnia', 'plac', 'jarmark', 'gosciniec', 'most', 'zagroda', 'szyb', 'smolarnia', 'klatki', 'trebusz', 'kantor', 'wrota'];
const KLAWISZ = (r: Rodzaj): string => '1234567890PUIO'[KOLEJ.indexOf(r)] ?? '';
/** Czy osada ma trofeum, które odblokowuje ten budynek. */
const odblokowany = (o: Osada, r: Rodzaj): boolean => { const { trofeum, kierunek } = BUDYNKI[r]; return !trofeum || (o.kierunek === kierunek && !!o.trofea[trofeum]); };
const maBudynek = (o: Osada, r: Rodzaj): boolean => stan.budynkiOsady(o.id).some((b) => b.rodzaj === r);
if (KOLEJ.length !== RODZAJE.length) throw new Error('Pasek budowy nie zna wszystkich budynków');
function pasek(): void {
  if (!stan.osadyGracza(JA).length) { wpisz($('#budowa'), ''); return; }
  const g = stan.gracze[JA], kierunki = new Set(stan.osadyGracza(JA).map((q) => q.kierunek)), odn = new Set(stan.osadyGracza(JA).map((q) => q.odnoga));
  wpisz($('#budowa'), KOLEJ.filter((r) => (!BUDYNKI[r].kierunek || kierunki.has(BUDYNKI[r].kierunek!)) && (!BUDYNKI[r].odnoga || odn.has(BUDYNKI[r].odnoga!))
    // Budynek z nagrody pojawia się razem z trofeum i znika, gdy już wszędzie stoi
    && (!BUDYNKI[r].trofeum || stan.osadyGracza(JA).some((q) => odblokowany(q, r) && !maBudynek(q, r)))
    && (!BUDYNKI[r].odnoga || !BUDYNKI[r].jeden || stan.osadyGracza(JA).some((q) => q.odnoga === BUDYNKI[r].odnoga && !maBudynek(q, r)))).map((r) => {
    const o = osadaDla(scena.cel, r), op = BUDYNKI[r], k = stan.kosztBudynku(o, r), zly = op.kierunek && o.kierunek !== op.kierunek ? 'inny kierunek' : op.odnoga && o.odnoga !== op.odnoga ? `gród: ${ODNOGI[op.odnoga].nazwa}` : r === 'wieza' && !WIEZ[o.poziom] ? 'od poziomu Osada' : !odblokowany(o, r) ? 'tu brak trofeum' : op.jeden && maBudynek(o, r) ? 'już stoi' : '', nie = zly || g.material < k;
    return `<button data-r="${r}" class="${tryb?.typ === 'buduj' && tryb.rodzaj === r ? 'on' : ''} ${nie ? 'nie' : ''} ${op.trofeum || (op.odnoga && op.jeden) ? 'inny nagroda' : op.kierunek || op.odnoga ? 'inny' : ''}">${op.nazwa}<kbd>${KLAWISZ(r)}</kbd><small>${zly || `${k} mat.${op.ludzie ? `, ${stan.rak(JA, r)} os.` : ''}`}</small></button>`;
  }).join(''));
  dwaRzedy();
}
/** Gdy przyciski nie mieszczą się w jednym rzędzie, stają w dwóch równych, a to, co jest nad paskiem, podnosi się. Mierzy tylko po zmianie. */
let zmierzony = '';
function dwaRzedy(): void {
  const el = $('#budowa'), n = el.childElementCount, klucz = `${n}|${innerWidth}|${el.textContent!.length >> 3}`;
  if (klucz === zmierzony) return;
  zmierzony = klucz;
  el.classList.remove('dwa'); el.style.gridTemplateColumns = '';
  const dwa = innerWidth > 760 && el.scrollWidth > el.clientWidth + 1;
  el.classList.toggle('dwa', dwa); if (dwa) el.style.gridTemplateColumns = `repeat(${Math.ceil(n / 2)}, auto)`;
  document.documentElement.style.setProperty('--rzad', dwa ? '40px' : '0px');
}
function opisBudynku(r: Rodzaj): string {
  const op = BUDYNKI[r], ile = Stan.zMinuty(r);
  return `<b>${op.nazwa}</b><p>${op.opis}${ile ? ` Pełna praca: ${ile} na minutę.` : ''}${op.ludzie ? ` Do pracy: ${osob(stan.rak(JA, r))}.` : ''}${op.kierunek ? ` Tylko w osadzie o kierunku ${KIERUNKI[op.kierunek].nazwa}${op.trofeum ? ', która zdobyła trofeum' : ''}.` : ''}${op.odnoga ? ` Tylko w grodzie z odnogą ${ODNOGI[op.odnoga].nazwa}.` : ''}</p>`;
}

// ───────── Panel osady i budynku ─────────
/** Nazwa głównego budynku: najpierw kierunku, a w grodzie jego odnogi. */
const nazwaDworu = (o: Osada): string => (o.odnoga ? ODNOGI[o.odnoga].dwor : o.kierunek ? KIERUNKI[o.kierunek].dwor : POZIOMY_OSADY[o.poziom].nazwa);
/** Co odnoga da akurat w tym miejscu, żeby wybór nie był zgadywaniem. */
function tuOdnoga(o: Osada, q: Odnoga): string {
  if (q === 'rybacy') { const n = stan.miejscNadWoda(o); return n ? `Tutaj zmieści się ${odmiana(n, 'przystań', 'przystanie', 'przystani')}.` : ''; }
  if (q === 'hodowcy') return `Tutaj tur kosztuje ${stan.kosztJednostki(o, 'turBojowy').zywnosc} żywności.`;
  if (q === 'kopacze') return `Tutaj znajdują coś co ${stan.coIleWykop(o)} s.`;
  if (q === 'ciesle') return `Tutaj katapulta kosztuje ${stan.kosztJednostki(o, 'katapulta').material} materiałów.`;
  if (q === 'pogromcy') { const j = oswoi(o.biom); return `Tutaj oswoją ${JEDNOSTKI[j].nazwa[1].replace('oswojone ', '')}, każdy za ${stan.kosztJednostki(o, j).zywnosc} żywności.`; }
  if (q === 'twierdza') return `Tutaj drugi mur wytrzyma ${stan.zycieDrugiegoMuru({ ...o, odnoga: 'twierdza' })}.`;
  if (q === 'kupcy') return `Teraz za ${KURS.bierze} dają ${stan.kurs(JA)}.`;
  const n = stan.osadyGracza(JA).length - 1 + stan.kraina.lokacje.filter((l) => l.zaloga?.gracz === JA && l.budowa === 0).length;
  return n ? `Teraz mają ${odmiana(n, 'wyjście', 'wyjścia', 'wyjść')} z mgły poza tą osadą.` : 'Teraz nie masz jeszcze żadnego miejsca, z którego mogliby wyjść.';
}
/** Przyciski, które ma tylko gród z daną odnogą. */
function odnogaGrodu(o: Osada): string {
  const q = o.odnoga!;
  let h = `<h3>${ODNOGI[q].nazwa}</h3>`;
  if (q === 'kopacze') {
    h += `<div class="wybor">${(['zapasy', 'bron'] as const).map((c) => `<button data-a="kop" data-co="${c}" class="${o.kopie === c ? 'on' : ''}">${c === 'zapasy' ? 'Szukają materiałów' : 'Szukają broni'}</button>`).join('')}</div>${pasekPracy(1 - o.znajdzie / stan.coIleWykop(o))}`;
    return `${h}<p>${o.kopie === 'zapasy' ? `Za ${Math.ceil(o.znajdzie)} s znajdą ${WYKOP.material} materiałów.` : `Za ${Math.ceil(o.znajdzie)} s ${WYKOP.zbroi} mieszkańców zostanie zbrojnymi. Gdy brakuje na to ludzi albo miejsca dla wojska, przyniosą materiały.`}</p>`;
  }
  if (q === 'kupcy') {
    const r = (po: 'zywnosc' | 'material' | 'kompania') => stan.czemuNie(JA, { typ: 'handluj', osada: o.id, po }), n = stan.kurs(JA);
    h += `<p>Twoje osady leżą w ${odmiana(stan.krain(JA), 'krainie', 'krainach', 'krainach')}. Każda następna kraina poprawia kurs o ${KURS.zaKraine}.</p>`;
    h += akcja('handluj', `Kup ${n} żywności`, `Za ${KURS.bierze} materiałów.`, r('zywnosc'), 'data-co="zywnosc"') + akcja('handluj', `Kup ${n} materiałów`, `Za ${KURS.bierze} żywności.`, r('material'), 'data-co="material"');
    return h + akcja('handluj', 'Najmij kompanię', `${sklad(KOMPANIA.wojsko)}, ${stan.grody.budynek(o, 'kantor') ? 'sami weterani w dobrych zbrojach' : 'od razu gotowi do walki'}. Koszt: ${KOMPANIA.material} materiałów i ${KOMPANIA.zywnosc} żywności.`, r('kompania'), 'data-co="kompania"');
  }
  return `${h}<p>${ODNOGI[q].daje}.</p>`;
}
function panelOsady(o: Osada): string {
  const p = POZIOMY_OSADY[o.poziom], nast = POZIOMY_OSADY[o.poziom + 1], k = o.kierunek ? KIERUNKI[o.kierunek] : null, moja = o.gracz === JA;
  let h = `<button class="x" data-a="zamknij" aria-label="Zamknij">×</button><h2>${o.nazwa}</h2><p>${nazwaDworu(o)}, poziom ${o.poziom + 1} z 3${k ? `, kierunek ${k.nazwa}` : ''}. ${NAZWY[o.biom]}.${moja ? '' : ' Osada rywala.'}</p>`;
  if (!moja) return h + atak(stan, JA, o, dowodzi.roty()) + trofeaRywala(o) + pomocLudow(stan, JA, o);
  h += zagrozenie(stan, o) + podOstrzalem(stan, o) + pomocLudow(stan, JA, o);
  const poza = stan.kraina.poza(o.id), przybedzie = stan.mieszkancy(o) >= stan.miejsc(o) ? 'brak miejsca' : `za ${Math.ceil(o.przybedzie)} s`;
  // Przy wyborze kierunku liczby idą w jedną linię, żeby wszystkie możliwości były widoczne naraz
  if (nast && !o.ulepsza && (!o.kierunek || stan.mieszkancy(o) >= nast.ludzie)) h += `<p>Mieszkańcy: <b>${stan.mieszkancy(o)} z ${stan.miejsc(o)}</b>, bez pracy <b>${o.wolni}</b>, następny: <b class="czas">${przybedzie}</b>.</p>`;
  else h += `<dl><dt>Mieszkańcy</dt><dd>${stan.mieszkancy(o)} z ${stan.miejsc(o)}</dd><dt>Bez pracy</dt><dd>${o.wolni}</dd>${poza.ludzie ? `<dt>Poza osadą</dt><dd>${osob(poza.ludzie)}</dd>` : ''}<dt>Następny przybędzie</dt><dd>${przybedzie}</dd>${o.poziom ? obrona(stan, o) : ''}</dl>`;
  if (k) h += `<p><b>${k.daje[o.poziom - 1]}.</b> ${k.stale}</p>`;
  if (o.odnoga) h += odnogaGrodu(o) + budynekGrodu(stan, o);
  if (k) h += trofeaOsady(stan, o, gablota, dowodzi.roty());
  if (o.ulepsza) {
    h += `<h3>Rozbudowa: ${o.ulepsza.odnoga ? ODNOGI[o.ulepsza.odnoga].dwor : KIERUNKI[o.ulepsza.kierunek].dwor}</h3>${pasekPracy(1 - o.ulepsza.praca / o.ulepsza.razem)}<p>Budują wolni mieszkańcy. Im więcej ich jest, tym szybciej.</p>`;
  } else if (nast && !o.kierunek) {
    const zle = stan.czemuNie(JA, { typ: 'ulepsz', osada: o.id, kierunek: 'zywnosc' });
    h += `<h3>Wybierz kierunek</h3><p>Koszt: ${stan.kosztUlepszenia(o)} materiałów, potrzeba ${nast.ludzie} mieszkańców. ${zle ? `<span class="minus">${zle}.</span>` : 'Wybór jest na stałe, ale każda osada wybiera osobno.'}</p>`;
    h += KIERUNKOW.map((q) => akcja('ulepsz', `${KIERUNKI[q].nazwa}: ${KIERUNKI[q].dwor}`, `${KIERUNKI[q].daje[0]}. ${KIERUNKI[q].stale} ${BUDYNKI[KIERUNKI[q].budynek].nazwa}: ${BUDYNKI[KIERUNKI[q].budynek].opis[0].toLowerCase()}${BUDYNKI[KIERUNKI[q].budynek].opis.slice(1)}<span class="tu"> ${nagrodyKierunku(q)}</span>`, null, `data-k="${q}"`)).join('');
  } else if (nast) {
    // Oba grody kosztują tyle samo, więc wspólny powód odmowy wystarczy napisać raz
    const dwie = odnogi(o.kierunek!), zle = dwie.map((q) => stan.czemuNie(JA, { typ: 'ulepsz', osada: o.id, odnoga: q })), wspolny = zle[0] === zle[1] ? zle[0] : null;
    h += `<h3>Rozbuduj w gród i wybierz odnogę</h3><p>Koszt: ${stan.kosztUlepszenia(o)} materiałów, potrzeba ${nast.ludzie} mieszkańców. ${k!.daje[1]}. Chaty mieszczą ${nast.chata} osób zamiast ${p.chata}. ${wspolny ? `<span class="minus">${wspolny}.</span>` : 'Wybór jest na stałe.'}</p>`;
    h += dwie.map((q, i) => akcja('ulepsz', ODNOGI[q].nazwa, `${ODNOGI[q].daje}.<span class="tu"> ${tuOdnoga(o, q)} ${budynekOdnogi(q)}</span>`, wspolny ? null : zle[i], `data-q="${q}"`)).join('');
  }
  if (o.poziom) {
    h += szkolenie(stan, o) + umocnienia(stan, o);
    // Na ruinach złupionego ludu jest taniej, więc przycisk nie może patrzeć tylko na zwykłą cenę
    const naRuinach = stan.ludy.podOsade().find((p) => !stan.czemuNieOsada(JA, p.x, p.z)), c = stan.kosztOsady(o, naRuinach), brak = o.ludzie < c.ludzie + ZOSTAJE || stan.gracze[JA].material < c.material || stan.gracze[JA].zywnosc < c.zywnosc;
    h += akcja('osadnicy', 'Wyślij osadników', `Idzie ${odmiana(c.ludzie, 'osoba', 'osoby', 'osób')}, ${ZOSTAJE} musi zostać. Koszt: ${c.material} materiałów${naRuinach ? ' na ruinach' : ''} i ${c.zywnosc} żywności. Każda następna osada kosztuje więcej.`, brak ? stan.czemuNie(JA, { typ: 'osadnicy', osada: o.id, x: 0, z: 0 }) : null);
  }
  return h;
}
function panelBudynku(b: Budynek): string {
  const o = stan.osada(b.osada), op = BUDYNKI[b.rodzaj], moj = o.gracz === JA;
  let h = `<button class="x" data-a="zamknij" aria-label="Zamknij">×</button><h2>${nazwaBudynku(b)}</h2><p>${o.nazwa}${moj ? '' : ', osada rywala'}. ${op.opis}</p>`;
  if (b.ogien) return h + `<h3>Pożar</h3>${pasekPracy(b.spalone)}<p>Spłonęło ${proc(b.spalone)}. ${!moj ? (stan.ogien.wrog(b) ? 'Dopóki stoją tu Twoi żołnierze, nikt nie gasi.' : b.gasi ? 'Rywal już gasi.' : 'Rywal zaraz zacznie gasić.') : b.gasi ? `Gasi ${osob(b.gasi)}${stan.ogien.studnia(o.gracz, b) ? `, a dzięki studni idzie im ${OGIEN.studnia} razy szybciej` : '. Ze studnią w pobliżu poszłoby szybciej'}.` : stan.ogien.wrog(b) ? 'Nikt nie gasi, bo wróg stoi obok. Przepędź go.' : 'Ludzie już biegną z wodą.'}</p>${moj ? '<p>Płonący budynek nie działa. Co spłonie, to wolni mieszkańcy odbudują bez materiałów, ale potrzebują na to czasu.</p>' : ''}`;
  if (b.budowa && b.spalone) h += `<h3>Po pożarze</h3>${pasekPracy(1 - b.budowa / (op.praca * OGIEN.odbudowa * b.spalone))}<p>${!moj ? 'Rywal to odbudowuje.' : stan.ogien.wrog(b) ? 'Odbudowa ruszy, gdy wróg odejdzie.' : o.wolni ? 'Wolni mieszkańcy odbudowują bez materiałów.' : 'Nikt nie jest wolny, więc odbudowa idzie bardzo powoli.'}</p>`;
  else if (b.budowa) h += `${pasekPracy(1 - b.budowa / op.praca)}<p>${o.wolni ? `Budują wolni mieszkańcy: ${o.wolni}.` : 'Nikt nie jest wolny, więc budowa idzie bardzo powoli.'}</p>`;
  else if (op.ludzie) {
    const q = stan.ocena(o, b.rodzaj, b.x, b.z, b.obrot, b.id, b.ulepszenie), ile = Stan.zMinuty(b.rodzaj);
    h += `<dl><dt>Pracuje</dt><dd>${b.pracuje} z ${stan.rakDo(b)}</dd>${ile ? `<dt>Daje na minutę</dt><dd>${(ile * b.wydajnosc).toFixed(1).replace('.', ',')}</dd>` : ''}${powody(o, b.rodzaj, b, q)}</dl>`;
    if (b.rodzaj === 'pole') h += opisPola(stan);
    if (!b.wstrzymany && !stan.spi(b) && b.pracuje < stan.rakDo(b)) h += '<p class="minus">Brakuje ludzi do pracy.</p>';
  } else { const w = powody(o, b.rodzaj, b, stan.ocena(o, b.rodzaj, b.x, b.z, b.obrot, b.id)); if (w) h += `<dl>${w}</dl>`; }
  if (moj && b.ulepszenie === 'tartak' && !b.budowa && wLesie(stan, b) < DRZEW_NA_DRWALA) h += '<p class="minus">Las się kończy. Leśniczówka w pobliżu posadzi nowe drzewa.</p>';
  if (moj && b.rodzaj === 'jarmark' && !b.budowa) h += oferty(stan, o);
  h += ulepszenie(stan, JA, b);
  if (!moj) return h + (stan.niepalny(b) || b.budowa ? '' : '<p>Zaznacz oddziały i kliknij tu prawym przyciskiem, a podpalą to i zabiorą, co zdążą.</p>');
  if (!b.budowa && op.ludzie) h += akcja('wstrzymaj', b.wstrzymany ? 'Wznów pracę' : 'Wstrzymaj pracę', b.wstrzymany ? 'Ludzie wrócą do pracy, jeśli są wolni.' : 'Ludzie stąd zajmą się czym innym.', null);
  return h + akcja('rozbierz', b.budowa && !b.spalone ? 'Przerwij budowę' : 'Rozbierz', b.budowa && !b.spalone ? 'Oddaje cały koszt.' : b.spalone ? 'Oddaje tylko to, co nie spłonęło, i to połowę.' : 'Oddaje połowę kosztu.', stan.czemuNie(JA, { typ: 'rozbierz', budynek: b.id }));
}
/** Z czego bierze się wydajność: ziemia, drzewa, wysokość, młyn i warsztat. */
function powody(o: Osada, r: Rodzaj, p: Punkt & Partial<Budynek>, q: ReturnType<Stan['ocena']>): string {
  const z = ZIEMIA[swiat.biomAt(p.x, p.z)], w: [string, string][] = [], u = p.ulepszenie;
  if (r === 'pole') { const popiol = stan.kraina.ma(o.gracz, 'popiol') && z.pole < ZIEMIA_Z_POPIOLEM; w.push([popiol ? 'Ziemia z popiołem' : 'Ziemia', proc(popiol ? ZIEMIA_Z_POPIOLEM : z.pole)]); if (q.nizej) w.push(['Niżej niż główny budynek', `+${proc(PREMIA_POLA_NIZEJ)}`]); if (q.premia) w.push([q.premia > PREMIA_MLYNA ? 'Młyn łapie pełny wiatr' : 'Młyn w zasięgu', `+${proc(q.premia)}`]); if (q.lan) w.push([`Łan: styka się ${q.lan === 1 ? 'jednym bokiem' : `${q.lan} bokami`}`, `+${proc(Math.min(BOKOW_LANU, q.lan) * PREMIA_LANU)}`]); }
  if (u === 'trojpolowka') w.push(['Trójpolówka', `+${proc(TROJPOLOWKA)}`]);
  if (u === 'pastwisko') w.push(['Pastwisko zamiast zboża', `${proc(PASTWISKO.plon)} plonu`]);
  if (r === 'drwal' && u !== 'lesniczowka') w.push(['Drzewa w zasięgu', `${Math.floor(q.drzew)} z ${DRZEW_NA_DRWALA}`]);
  if (u === 'tartak') w.push(['Tartak', `+${proc(TARTAK.wiecej)}`], ['Zostało do ścięcia', odmiana(stan.drzew(p, BUDYNKI.drwal.zasieg!), 'drzewo', 'drzewa', 'drzew')]);
  if (u === 'wykop') w.push(['Głęboki wykop', `+${proc(GLEBSZY_WYKOP)}`]);
  if (r === 'kamieniolom') { w.push(['Skała', proc(z.skala)]); if (q.dzieli) w.push(['Dzieli skałę z innym kamieniołomem', proc(1 / (1 + q.dzieli))]); }
  if ((r === 'drwal' || r === 'kamieniolom') && q.premia) w.push(['Warsztat w zasięgu', `+${proc(q.premia)}`]);
  if (r === 'przystan') w.push(q.dzieli ? ['Dzieli ryby z innymi przystaniami', proc(1 / (1 + q.dzieli))] : ['Ryby', 'cała zatoka dla siebie']);
  if (r === 'mlyn') { const wieje = stan.wieje({ osada: o.id, x: p.x, z: p.z, ulepszenie: u ?? null }); w.push([stan.wyzej(o, p.x, p.z) > 0 ? 'Stoi wyżej niż główny budynek' : wieje ? 'Stoi nisko, ale ma długie śmigi' : 'Stoi nisko', `pola +${proc(wieje ? PREMIA_MLYNA_WYZEJ : PREMIA_MLYNA)}`]); }
  if (r === 'wieza') { const wyzej = stan.wyzej(o, p.x, p.z) > 0, strzela = stan.strzelcy(o).find((s) => s.id === p.id); if (strzela) w.push(['Sięga na', `${strzela.zasieg} m`]); if (u === 'balista') w.push(['W machiny i bossy z siłą', liczba(WIEZA_BIJE * (wyzej ? WIEZA_WYZEJ : 1) * BALISTA.mocniej)]); w.push(['Strzela z siłą', liczba(WIEZA_BIJE * (wyzej ? WIEZA_WYZEJ : 1))], wyzej ? ['Wyżej niż główny budynek', `+${proc(WIEZA_WYZEJ - 1)}`] : ['Na wyższym tarasie miałaby', liczba(WIEZA_BIJE * WIEZA_WYZEJ)]); }
  if (r === 'pole' && o.kierunek === 'zywnosc') w.push([`${KIERUNKI.zywnosc.nazwa}: lepsze pola`, `+${proc(PLON_ZYWNOSCI)}`]);
  if (r === 'pole' && q.spichlerz) w.push(['Spichlerz w osadzie', `+${proc(SPICHLERZ.pola)}`]);
  if (r === 'studnia') { const blisko = stan.budynki.filter((b) => stan.osada(b.osada).gracz === o.gracz && !stan.niepalny(b) && Math.hypot(b.x - p.x, b.z - p.z) < STUDNIA_SIEGA); w.push(['Chroni przed ogniem', odmiana(blisko.length, 'budynek', 'budynki', 'budynków')]); }
  if (r === 'spichlerz') w.push(['Pola tej osady', `${stan.budynkiOsady(o.id).filter((b) => b.rodzaj === 'pole').length}, każde +${proc(SPICHLERZ.pola)}`], ['Rabusie zabiorą', 'połowę tego, co zwykle']);
  if (r === 'karczma') { const stoi = stan.karczma(o); w.push(['Nowi mieszkańcy', `${proc(1 - KARCZMA.czeka)} szybciej`], ['Wieści od podróżnych', stoi ? `za ${minuty(Math.max(0, o.plotka))}` : `co ${minuty(KARCZMA.plotka)}`]); }
  if (r === 'targ') w.push(['Szlaki', `${stan.szlaki.filter((s) => s.z === o.id).length} z ${p.rodzaj ? stan.ileSzlakow(o, p as Budynek) : SZLAKOW[Math.max(0, o.poziom - 1)]}`]);
  if (BUDYNKI[r].trofeum && o.gracz === JA) w.push(...rzedyNagrody(stan, o, r, p));
  if (BUDYNKI[r].odnoga && o.gracz === JA) w.push(...rzedyGrodu(stan, o, r, p));
  return w.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}
/** Trofeum, o którym gracz teraz wie. */
const trofeum = (id: number) => stan.trofea.lista.find((t) => t.id === id && stan.trofea.zna(JA, t));
function panel(): void {
  const el = $('#panel');
  const o = wybrane?.typ === 'osada' ? stan.osady.find((q) => q.id === wybrane!.id) : undefined, b = wybrane?.typ === 'budynek' ? stan.budynek(wybrane.id) : undefined;
  const l = wybrane?.typ === 'lokacja' ? stan.kraina.lokacja(wybrane.id) : undefined, t = wybrane?.typ === 'trofeum' ? trofeum(wybrane.id) : undefined;
  if (wybrane?.typ === 'trofeum' && !t) wybrane = null;
  el.hidden = !o && !b && !l && !t;
  if (!el.hidden) wpisz(el, t ? panelTrofeum(stan, JA, t, dowodzi.roty()) : o ? panelOsady(o) : b ? panelBudynku(b) : opis(l!).rodzaj === 'lud' ? panelLudu(stan, JA, l!, wyslij, dowodzi.roty()) : panelLokacji(stan, JA, l!, wyslij, dowodzi.roty(), widok.trzyma(l!)));
}
function listaOsad(): void {
  const os = stan.osadyGracza(JA);
  wpisz($('#osady'), os.length < 2 ? '' : os.map((o) => `<button data-o="${o.id}">${o.nazwa}<small>${o.odnoga ? ODNOGI[o.odnoga].nazwa : o.kierunek ? KIERUNKI[o.kierunek].nazwa : 'Obóz'}, ${stan.mieszkancy(o)} os.${ile(stan.wojna.wojsko(o)) ? `, ${ile(stan.wojna.wojsko(o))} woj.` : ''}</small></button>`).join(''));
}
/** Pasek zaznaczonych oddziałów i grupy pod klawiszami. */
function oddzialy(): void {
  const roty = powtorka ? [] : dowodzi.roty(), moje = dowodzi.moje();
  wpisz($('#oddzialy'), panelOddzialow(roty, (q) => (q.do ? `, sojusznicy jeszcze przez ${minuty(Math.max(0, q.do - stan.czas))}` : ''), (q) => { const t = stan.trofea.niesie(q); return t ? `${nazwaTrofeum(t)}${t.osada ? ` do osady ${stan.osada(t.osada).nazwa}` : ''}` : ''; }));
  document.body.classList.toggle('wojsko', !!roty.length);
  const wszyscy = moje.filter((q) => !q.straz);
  wpisz($('#grupy'), !wszyscy.length ? '' : `<button data-w="wszyscy" title="Zaznacza wszystkie wolne oddziały (Z)">Całe wojsko <b>${ilu(wszyscy)}</b><kbd>Z</kbd></button>${[...dowodzi.grupy.keys()].sort().map((n) => ({ n, k: ilu(dowodzi.grupa(n)) })).filter((q) => q.k).map((q) => `<button data-g="${q.n}" title="Grupa ${q.n} (Shift+${q.n})">${q.n}: <b>${q.k}</b></button>`).join('')}`);
}
/** Podpisy osad, gdy widok jest na tyle daleki, że budynków prawie nie widać. */
function podpisy(): void {
  const el = $('#podpisy'), daleko = scena.jest.widok > 95;
  el.hidden = !daleko;
  if (!daleko) return;
  const znaneOsady = stan.osady.filter((o) => widok.znana(o.gracz, o));
  wpisz(el, znaneOsady.map((o) => `<span style="--k:${BARWY[o.gracz]}">${o.nazwa}</span>`).join(''));
  znaneOsady.forEach((o, i) => {
    const e = scena.naEkranie(o.x, stan.teren.podNogami(o.x, o.z) + 9, o.z);
    (el.children[i] as HTMLElement).style.transform = `translate(${Math.round(e.x)}px, ${Math.round(e.y)}px) translate(-50%, -100%)`;
  });
}
const ZNAKI = {
  lud: '<path d="M2 7.200 5.700 3.500l3.700 3.700M3 6.500V12h5.400V6.500M5 12V9.300h1.500V12M11 12V2.500l2 1-2 1.200"/>',
  znalezisko: '<path d="M2.500 5.500h9v6.500h-9zM2.500 5.500 4 3h6l1.500 2.500M7 5.500V12"/>',
  ruina: '<path d="M3 12.500V3.500h2v1.500h1.300V3.500h1.500v3l3.200 1v5zM6.200 12.500V10h1.800v2.500"/>',
  legowisko: '<path d="M3 6.500c0-6 8-6 8 0 0 1.500-1 2.300-1.700 2.700V12H4.700V9.200C4 8.800 3 8 3 6.500zM5.300 6.400v.4M8.700 6.400v.4M7 9.800V12"/>',
  wielkie: '<path d="M7 1.800 8.600 5.300 12.300 5.700 9.500 8.200 10.300 12 7 10 3.700 12 4.500 8.200 1.700 5.700 5.400 5.300z"/>',
  bitwa: '<path d="M2 2l8.500 8.500M12 2 3.500 10.500M8.800 12l3.200-3.200M5.200 12 2 8.800"/>',
  ogien: '<path d="M7.200 1.500c.6 2.600 3.800 3.900 3.800 7.200a4 4 0 0 1-8 0c0-1.700.9-2.600 1.500-3.700.4 1 .9 1.400 1.500 1.600C5.700 4.700 5.900 3 7.200 1.500zM7 12.600c-1.200 0-1.900-.8-1.900-1.800s.9-1.600 1.700-2.500c.9.900 2.100 1.400 2.100 2.500S8.200 12.600 7 12.600z"/>',
  stado: '<path d="M2.500 2c0 2.600 1 3.700 2.600 3.800h3.800C10.500 5.700 11.500 4.600 11.500 2M4.700 5.900l.8 4.300L7 12.200l1.500-2 .8-4.300"/>',
};
const barwaZnaku = (l: Lokacja): string => { const lud = stan.ludy.lud(l.id), g = widok.trzyma(l) ?? lud?.sojusznik; return g !== undefined && g !== null ? BARWY[g] : lud ? BARWA_LUDU[lud.typ] : ''; };
/** Ruiny po złupionym ludzie zostają na mapie, dopóki ktoś się na nich nie osiedli. */
const ruiny = (l: Lokacja) => l.pusta && !!stan.ludy.lud(l.id) && !stan.osady.some((o) => stan.ludy.ruiny(o)?.miejsce === l);
const zyje = (l: Lokacja) => widok.zna(l) && (l.pusta ? ruiny(l) : opis(l).rodzaj !== 'stado' || l.sztuk > 0);
/** Znaki nad lokacjami, żeby było je widać z każdej odległości; kolor obwódki mówi, kto trzyma to miejsce. */
function znaki(): void {
  const el = $('#znaki'), { wojna, kraina } = stan, svg = (k: keyof typeof ZNAKI) => `<svg viewBox="0 0 14 14">${ZNAKI[k]}</svg>`;
  const lista: { x: number; z: number; h: number; html: string }[] = kraina.lokacje.filter(zyje).map((l) => {
    const op = opis(l), b = wojna.bitwa(l.id), bije = b && (b.kto === JA || b.na === JA || widok.widzi(b)), bossem = l.typ === 'boss';
    return { x: l.x, z: l.z, h: { ruina: 6.5, wielkie: 5.5, legowisko: bossem ? 10 : 5, znalezisko: 3.6, stado: 3.6, lud: 8 }[op.rodzaj], html: `<button data-l="${l.id}" title="${bossem ? gdzieTo(l.id) : l.pusta ? `Ruiny osady ${op.rodzaj === 'lud' ? opisLudu(stan.ludy.lud(l.id)!).nazwa[1] : ''}` : op.nazwa}${stan.ludy.lud(l.id)?.prosba ? ', mają prośbę' : ''}" class="${op.rodzaj} ${bossem ? 'boss' : ''} ${bije ? 'bitwa' : ''} ${widok.trzyma(l) !== null || op.rodzaj === 'lud' ? 'trzyma' : ''} ${kraina.idzie(JA, l.id) ? 'ida' : ''} ${stan.ludy.lud(l.id)?.prosba ? 'prosi' : ''}" style="--k:${barwaZnaku(l)}">${svg(bije ? 'bitwa' : op.rodzaj)}</button>` };
  });
  for (const b of wojna.bitwy) if (!kraina.lokacja(b.miejsce) && (b.kto === JA || b.na === JA || widok.widzi(b))) lista.push({ ...srodekWalki(b), h: 9, html: `<button data-p="${Math.round(b.x)},${Math.round(b.z)}" title="Bitwa: ${gdzieTo(b.miejsce, b)}" class="bitwa">${svg('bitwa')}</button>` });
  // Jeden znak na kilka pożarów obok siebie
  const pali: Budynek[] = [];
  for (const b of stan.budynki) if (b.ogien && widok.widzi(b) && !pali.some((q) => Math.hypot(q.x - b.x, q.z - b.z) < 13)) { pali.push(b); lista.push({ x: b.x, z: b.z, h: b.rodzaj === 'pole' ? 3.4 : 6.5, html: `<button data-p="${Math.round(b.x)},${Math.round(b.z)}" title="Pożar: ${stan.osada(b.osada).nazwa}" class="ogien">${svg('ogien')}</button>` }); }
  for (const t of stan.trofea.lista) {
    if (!stan.trofea.zna(JA, t)) continue;
    const q = t.rota ? wojna.pole.rota(t.rota) : undefined, czyje = !q ? 'lezy' : q.gracz === JA ? 'nasze' : 'obce';
    lista.push({ x: t.x, z: t.z, h: q ? 5.6 : 2.4, html: `<button data-tr="${t.id}" title="${!q ? 'Trofeum do zabrania' : q.gracz === JA ? 'Twój oddział niesie trofeum' : 'Rywal niesie trofeum'}: ${nazwaTrofeum(t)}" class="trofeum ${czyje}">${znakTrofeum(t.co)}</button>` });
  }
  wpisz(el, lista.map((q) => q.html).join(''));
  lista.forEach((l, i) => {
    const e = scena.naEkranie(l.x, stan.teren.podNogami(l.x, l.z) + l.h, l.z), b = el.children[i] as HTMLElement, widac = e.x > -20 && e.y > -20 && e.x < innerWidth + 20 && e.y < innerHeight + 40;
    b.style.display = widac ? '' : 'none';
    if (widac) b.style.transform = `translate(${Math.round(e.x)}px, ${Math.round(e.y)}px) translate(-50%, -100%)`;
  });
}
function wybierzLokacje(id: number, idz: boolean): void {
  const l = stan.kraina.lokacja(id)!;
  if (idz) { idzDo(l); if (scena.cel.widok > 90) scena.cel.widok = 70; }
  if (tryb) ustawTryb(null);
  wybrane = { typ: 'lokacja', id }; wyslij = NIC;
  odswiezPanele(true);
}
function wybierzTrofeum(id: number, idz: boolean): void {
  const t = trofeum(id);
  if (!t) return;
  if (idz) { idzDo(t); if (scena.cel.widok > 90) scena.cel.widok = 64; }
  if (tryb) ustawTryb(null);
  wybrane = { typ: 'trofeum', id };
  odswiezPanele(true);
}
function wybierzOsade(id: number, idz: boolean): void {
  const o = stan.osady.find((q) => q.id === id);
  if (!o) return;
  if (idz) { idzDo(o); if (scena.cel.widok > 110) scena.cel.widok = 80; }
  tryb = null; canvas.classList.remove('stawia');
  if (wybrane?.id !== id) gablota = null;
  wybrane = { typ: 'osada', id }; wyslij = NIC;
  odswiezPanele(true);
}
let wersjaPodgladu = '', radaDo = 0;
const POMOC = $('#pomoc').innerHTML;
/** Dolna linijka mówi, co robi mysz: inaczej zwykle, inaczej podczas stawiania. */
function pomoc(): void {
  wpisz($('#pomoc'), tryb?.typ !== 'buduj' ? POMOC : `${RZEDAMI(tryb.rodzaj) ? 'Kliknięcie stawia jeden budynek · przeciągnięcie stawia cały rząd' : 'Kliknięcie stawia budynek'}${tryb.rodzaj === 'schody' || tryb.rodzaj === 'most' || tryb.rodzaj === 'przystan' ? '' : ' · R obraca, a z Shiftem po trochu · z Ctrl stoi dokładnie pod kursorem'} · Shift zostawia wybrany budynek · Esc anuluje`);
}
function odswiezPanele(wszystko = false): void {
  pomoc(); zasoby(); pasek(); panel(); listaOsad(); oddzialy();
  // Rada liczy prognozy bitew, więc wystarczy raz na sekundę
  if (wszystko || performance.now() > radaDo) { radaDo = performance.now() + 1000; if (!samouczek) wpisz($('#dalej'), stan.wygral === null && !powtorka && stan.osadyGracza(JA).length ? rada() : ''); }
  if (samouczek) uczen();
  if (wszystko) { wersjaPodgladu = ''; kropki(); }
  document.querySelectorAll<HTMLElement>('[data-t]').forEach((b) => b.classList.toggle('on', Number(b.dataset.t) === predkosc));
}

const widziane = (): Widziane => ({ stan, ja: JA, cel: scena.cel, tryb: tryb?.typ === 'buduj' ? tryb.rodzaj : tryb?.typ ?? null, wybrane, predkosc, zaznaczone: dowodzi.roty() });
/** Samouczek stoi w miejscu rad, dopóki się nie skończy. */
function uczen(): void {
  if (!samouczek) return;
  if (samouczek.krok(widziane())) dzwiek.graj('skarb', 0.5);
  if (samouczek.koniec || stan.wygral !== null) { samouczek = null; pisz('byl', 1); $('#wskaznik').hidden = true; radaDo = 0; return; }
  wpisz($('#dalej'), samouczek.html(widziane()));
}
/** Strzałka nad tym, w co trzeba teraz kliknąć. */
function wskaznik(): void {
  const el = $('#wskaznik'), w = menu.otwarte ? null : samouczek?.wskaz(widziane()) ?? null;
  let x = -99, y = -99, kat: number | null = null;
  if (typeof w === 'string') { const r = document.querySelector<HTMLElement>(w)?.getBoundingClientRect(); if (r?.width) { x = r.left + r.width / 2; y = r.top; } } else if (w) { const e = scena.naEkranie(w.x, stan.teren.podNogami(w.x, w.z) + w.h, w.z); x = e.x; y = e.y;
    // Miejsce poza ekranem pokazuje strzałka przy krawędzi, odwrócona w jego stronę
    const [l, p, g, d] = [90, innerWidth - 90, 110, innerHeight - 190], sx = (l + p) / 2, sy = (g + d) / 2;
    if (x < 20 || x > innerWidth - 20 || y < 40 || y > innerHeight - 120) { const k = Math.min((p - sx) / Math.max(1, Math.abs(x - sx)), (d - sy) / Math.max(1, Math.abs(y - sy))); kat = Math.atan2(y - sy, x - sx) - Math.PI / 2; x = sx + (x - sx) * Math.min(1, k); y = sy + (y - sy) * Math.min(1, k); }
  }
  el.hidden = x < 0 || x > innerWidth || y < 0 || y > innerHeight + 30;
  // Przy górnej krawędzi strzałka pokazuje od dołu
  el.classList.toggle('skraj', kat !== null);
  if (kat !== null) el.style.setProperty('--kat', `${kat.toFixed(2)}rad`);
  if (!el.hidden) { const dol = y < 44; el.classList.toggle('dol', dol); el.style.transform = `translate(${Math.round(x)}px, ${Math.round(dol ? y + 34 : Math.min(y, innerHeight - 12))}px)`; }
}

// ───────── Podgląd na mapie ─────────
let nadUlepszeniem: Ulepszenie | null = null, budynekPodmieniony = 0;
let nadKierunkiem: Kierunek | null = null, nadOdnoga: Odnoga | null = null, nadMurem = false, dworPodmieniony = 0;
function kropki(): void {
  if (tryb?.typ !== 'buduj') {
    // Zaznaczona lokacja pokazuje drogę, którą pójdą ludzie
    const l = wybrane?.typ === 'lokacja' ? stan.kraina.lokacja(wybrane.id) : undefined, co = l && widok.trzyma(l) !== JA && stan.osadyGracza(JA).length ? cele(l) : [];
    if (tryb?.typ === 'osadnicy') { if (sprawdzaneDla !== tryb) { sprawdzaneDla = tryb; miejscaOsad.odNowa(stan, JA, tryb.osada); } miejscaOsad.rysuj(widok.swiatlo); } else widok.swiatlo.czysc();
    if (!l || !co.length) { widok.schowajDroge(); return; }
    widok.pokazDroge(stan.drogaZ(skad(stan, JA, l, co[co.length - 1], wyslij, dowodzi.roty()), l.x, l.z));
    return;
  }
  const o = osadaDla(scena.cel, tryb.rodzaj);
  widok.pokazMiejsca(o, tryb.rodzaj, POZIOMY_OSADY[o.poziom].teren, wlasnyKat);
}
const miejscaOsad = new MiejscaOsad();
let sprawdzaneDla: Tryb | null = null;
/** Te budynki da się postawić od razu całym rzędem. */
const RZEDAMI = (r: Rodzaj): boolean => !BUDYNKI[r].jeden && r !== 'schody' && r !== 'przystan' && r !== 'wieza' && r !== 'studnia';
/** Gdzie i jak obrócony stanąłby budynek wskazany kursorem: sam równa do sąsiadów i dosuwa się do nich. */
function przymiarka(r: Rodzaj, p: Punkt): Miejsce {
  const o = osadaDla(p, r), kat = (r === 'przystan' ? null : wlasnyKat) ?? samObrot(stan, o, r, p);
  return (!bezDosuwania && dosun(stan, o, r, p, kat)) || { x: p.x, z: p.z, kat };
}
/** Wszystko, co stanie po puszczeniu przycisku: jeden budynek albo cały rząd od miejsca, w którym zaczęło się przeciąganie. */
function doPostawienia(r: Rodzaj, p: Punkt): { o: Osada; lista: (Miejsce & { ok: 'tak' | 'nie' | 'drogo'; zle: string | null })[] } {
  const od = ciag?.co === 'rzad' && ciag.ruszyl ? ciag.miejsce : null, o = osadaDla(od ?? p, r), k = stan.kosztBudynku(o, r);
  let mam = stan.gracze[JA].material;
  return { o, lista: (od ? rzedy(r, od, p) : [przymiarka(r, p)]).map((m) => {
    const zle = stan.czemuNieTu(o, r, m.x, m.z, m.kat);
    if (!zle) mam -= k;
    return { ...m, zle, ok: zle ? 'nie' : mam < 0 ? 'drogo' : 'tak' };
  }) };
}
/** Rysuje zaznaczenie, stawiany budynek albo cel osadników i podpis przy kursorze. */
function podglad(): void {
  const p = mysz.nad && tryb ? scena.punkt(mysz.x, mysz.y) : null;
  const klucz = JSON.stringify([tryb, stan.osady.find((o) => o.id === wybrane?.id)?.zbiorka, wybrane, nadKierunkiem, nadOdnoga, nadMurem, nadUlepszeniem, stan.wersja, wlasnyKat, bezDosuwania, ciag?.co === 'rzad' && ciag.ruszyl, p && [Math.round(p.x * 4), Math.round(p.z * 4)], Math.floor(stan.gracze[JA].material / 5)]);
  if (klucz === wersjaPodgladu) { if (!$('#dymek').hidden && (tryb || podKursorem)) dymekPrzyMyszy(); return; }
  wersjaPodgladu = klucz;
  widok.czyscPodglad();
  if (dworPodmieniony) { const o = stan.osady.find((q) => q.id === dworPodmieniony); if (o) widok.podgladDworu(o, null); dworPodmieniony = 0; }
  if (budynekPodmieniony) { const b = stan.budynek(budynekPodmieniony); if (b) widok.podgladUlepszenia(b, null); budynekPodmieniony = 0; }
  if (!tryb) {
    if (!podKursorem) $('#dymek').hidden = true;
    if (wybrane?.typ === 'osada') {
      const o = stan.osady.find((q) => q.id === wybrane!.id);
      if (o) { widok.zaznacz(o.x, o.z, PROMIEN_DWORU[o.poziom] + 1.2, o.gracz === JA ? POZIOMY_OSADY[o.poziom].teren : 0); if (o.zbiorka && o.gracz === JA) widok.cel(o.zbiorka.x, o.zbiorka.z, 2.4, 'mozliwy'); if (nadKierunkiem || nadOdnoga) { widok.podgladDworu(o, nadOdnoga ?? modelDworu(nadKierunkiem, 1), nadOdnoga ? 2 : 1); dworPodmieniony = o.id; } if (o.gracz === JA && nadMurem) widok.podgladMuru(o.obwod ?? stan.planMuru(o)); }
    } else if (wybrane?.typ === 'lokacja') { const l = stan.kraina.lokacja(wybrane.id)!; if (zyje(l)) widok.zaznacz(l.x, l.z, opis(l).r + 0.8, l.typ === 'straznica' ? stan.kraina.zasieg(l) : 0); else { wybrane = null; odswiezPanele(true); }
    } else if (wybrane?.typ === 'trofeum') { const t = trofeum(wybrane.id); if (t && !t.rota) widok.zaznacz(t.x, t.z, 1.3, 0);
    } else if (wybrane) { const b = stan.budynek(wybrane.id); if (b) { widok.zaznaczBudynek(b, b.rodzaj === 'kamieniolom' ? 0 : stan.zasieg(b)); if (nadUlepszeniem && !b.ulepszenie && ULEPSZENIA[nadUlepszeniem].z === b.rodzaj && stan.osada(b.osada).gracz === JA) { widok.podgladUlepszenia(b, nadUlepszeniem); budynekPodmieniony = b.id; } } else wybrane = null; }
    return;
  }
  if (tryb.typ === 'zbiorka') { if (p) { const zle = stan.czemuNie(JA, { typ: 'zbiorka', osada: tryb.osada, x: p.x, z: p.z }); widok.cel(p.x, p.z, 2.4, zle ? 'nie' : 'tak'); dymek(zle ? `<span class="minus">${zle}</span>` : '<b>Miejsce zbiórki</b><p>Kliknij, a nowi żołnierze będą przychodzić tutaj.</p>'); } else $('#dymek').hidden = true; return; }
  if (tryb.typ === 'osadnicy') {
    const o = stan.osada(tryb.osada);
    for (const t of [...swiat.osady, ...stan.ludy.podOsade()]) if (!stan.czemuNieOsada(JA, t.x, t.z)) widok.cel(t.x, t.z, 9, 'mozliwy');
    if (!p) { $('#dymek').hidden = true; return; }
    const zle = stan.czemuNie(JA, { typ: 'osadnicy', osada: o.id, x: p.x, z: p.z }), z = ZIEMIA[swiat.biomAt(p.x, p.z)];
    widok.cel(p.x, p.z, 7, zle ? 'nie' : 'tak');
    const czas = dlugosc(stan.drogaZ(o, p.x, p.z)) / stan.kraina.predkosc(JA), pasuja = ODNOG.filter((q) => ODNOGI[q].biomy.includes(swiat.biomAt(p.x, p.z)));
    dymek(`<b>${NAZWY[swiat.biomAt(p.x, p.z)]}</b><p>Pola ${proc(z.pole)}, kamieniołomy ${proc(z.skala)}.${czas ? ` Droga: ${minuty(czas)}.` : ''}${pasuja.length ? ` Tu najlepiej radzą sobie: ${pasuja.map((q) => mala(ODNOGI[q].nazwa)).join(', ')}.` : ''}${stan.ludy.ruiny(p) ? ` Ruiny: wystarczy ${stan.kosztOsady(o, p).material} materiałów.` : ''}</p>${zle ? `<span class="minus">${zle}</span>` : '<span class="plus">Kliknij, żeby założyć tu osadę</span><p>Osadnicy idą bez broni. Jeśli w okolicy kręci się rywal, poślij z nimi oddział.</p>'}`);
    return;
  }
  if (!p) { $('#dymek').hidden = true; return; }
  const r = tryb.rodzaj, { o, lista } = doPostawienia(r, p), [m] = lista;
  widok.podgladBudynkow(o, r, lista);
  // Mur rośnie razem z osadą, więc od razu widać, dokąd się przesunie
  const stana = lista.filter((q) => q.ok === 'tak').map((q) => ({ ...obrys(r, q.x, q.z, q.kat), rodzaj: r })), przesunie = r !== 'schody' && r !== 'most' && r !== 'wrota' && stana.some((q) => stan.zaMurem(o, q)), zewn = !!o.obwod && r !== 'wrota' && !przesunie && !!stana[0] && odMuru(o.obwod, stana[0].x, stana[0].z) > 0;
  if (przesunie) widok.podgladMuru(stan.planMuru(o, stana));
  if (lista.length > 1) { dymek(opisRzedu(o, r, lista)); return; }
  const zle = stan.czemuNie(JA, { typ: 'buduj', osada: o.id, rodzaj: r, x: m.x, z: m.z, obrot: m.kat }), miejsce = m.zle, q = zLanem(o, r, m), ile = Stan.zMinuty(r);
  dymek(miejsce ? `<span class="minus">${miejsce}</span>` : `<b>${BUDYNKI[r].nazwa}${ile ? `: ${(ile * q.ile).toFixed(1).replace('.', ',')} na minutę` : ''}</b><dl>${powody(o, r, m, q).replace(/<dt>/g, '<p>').replace(/<\/dt><dd>/g, ': ').replace(/<\/dd>/g, '</p>')}</dl>${przesunie ? `<p>Mur przesunie się i otoczy to miejsce.${o.mur ? ' Nowe odcinki będą najpierw słabsze.' : ''}</p>` : zewn ? '<p>Zostanie na zewnątrz muru.</p>' : ''}${zle ? `<span class="minus">${zle}</span>` : ''}`);
}
/** Ocena miejsca tak, jakby wszystkie sąsiednie pola, także te z tego samego rzędu, były już gotowe. */
function zLanem(o: Osada, r: Rodzaj, m: Miejsce, rzad: Miejsce[] = []): ReturnType<Stan['ocena']> {
  const q = stan.ocena(o, r, m.x, m.z, m.kat);
  if (r !== 'pole') return q;
  const p = obrys(r, m.x, m.z, m.kat), premia = (n: number) => Math.min(BOKOW_LANU, n) * PREMIA_LANU, reszta = 1 + q.premia + (q.nizej ? PREMIA_POLA_NIZEJ : 0) + (q.spichlerz ? SPICHLERZ.pola : 0) + (o.kierunek === 'zywnosc' ? PLON_ZYWNOSCI : 0);
  let boki = stan.miedze(JA, p, -1, true);
  for (const w of rzad) { const s = w === m ? -1 : styk(p, obrys(r, w.x, w.z, w.kat)); if (s >= 0) boki |= 1 << s; }
  const lan = [0, 1, 2, 3].filter((s) => boki & (1 << s)).length;
  return { ...q, lan, ile: (q.ile / (reszta + premia(q.lan))) * (reszta + premia(lan)) };
}
/** Podpis pod całym rzędem: ile stanie, za ile i ile razem da, gdy wszystko będzie gotowe. */
function opisRzedu(o: Osada, r: Rodzaj, lista: ReturnType<typeof doPostawienia>['lista']): string {
  const op = BUDYNKI[r], stanie = lista.filter((m) => m.ok === 'tak'), drogo = lista.filter((m) => m.ok === 'drogo').length, nie = lista.filter((m) => m.ok === 'nie'), ile = Stan.zMinuty(r), k = stan.kosztBudynku(o, r);
  const razem = r !== 'pole' ? 0 : stanie.reduce((n, m) => n + zLanem(o, r, m, stanie).ile * ile, 0);
  const powody = [...new Set(nie.map((m) => m.zle!))].map(mala).join(', ');
  return `<b>${op.nazwa}: ${stanie.length}</b><p>Koszt: ${k * stanie.length} mat.${op.ludzie ? ` Do pracy: ${osob(stan.rak(JA, r) * stanie.length)}.` : ''}</p>${razem ? `<p class="plus">Razem ${liczba(Math.round(razem))} żywności na minutę, gdy staną wszystkie</p>` : ''}${drogo ? `<span class="minus">Na ${drogo === 1 ? 'jeden budynek' : `${drogo} dalsze`} brakuje materiałów</span>` : ''}${nie.length ? `<span class="minus">Nie stanie ${nie.length}: ${powody}</span>` : ''}`;
}
function dymek(html: string): void { const d = $('#dymek'); d.hidden = false; wpisz(d, html); dymekPrzyMyszy(); }
function dymekPrzyMyszy(): void {
  const d = $('#dymek'), r = d.getBoundingClientRect();
  d.style.left = `${Math.min(innerWidth - r.width - 8, mysz.x + 20)}px`;
  d.style.top = `${mysz.y + 18 + r.height > innerHeight - 100 ? mysz.y - r.height - 14 : mysz.y + 18}px`;
}

// ───────── Rozkazy z ekranu ─────────
function ustawTryb(t: Tryb | null): void {
  tryb = t; wlasnyKat = null;
  canvas.classList.toggle('stawia', !!t);
  if (t) wybrane = null;
  odswiezPanele(true);
}
/** Osada albo budynek pod kursorem, liczone na ekranie, więc trafia się też w dach. */
function pod(x: number, y: number): typeof wybrane {
  let best: typeof wybrane = null, naj = 1;
  const px = 1 / scena.skalaEkranu, spr = (p: Punkt, r: number, h: number, w: NonNullable<typeof wybrane>) => {
    const e = scena.naEkranie(p.x, stan.teren.podNogami(p.x, p.z) + h, p.z), d = Math.hypot(e.x - x, (e.y - y) * 0.9) / (r * px);
    if (d < naj) { naj = d; best = w; }
  };
  for (const o of stan.osady) if (widok.znana(o.gracz, o)) spr(o, PROMIEN_DWORU[o.poziom] * 0.95, 2.4, { typ: 'osada', id: o.id });
  for (const l of stan.kraina.lokacje) if (zyje(l)) spr(l, opis(l).r, 1.4, { typ: 'lokacja', id: l.id });
  for (const t of stan.trofea.lista) if (!t.rota && stan.trofea.zna(JA, t)) spr(t, 1.7, 0.5, { typ: 'trofeum', id: t.id });
  for (const b of stan.budynki) if (widok.znana(stan.osada(b.osada).gracz, b)) spr(b, BUDYNKI[b.rodzaj].r + 0.3, b.rodzaj === 'pole' ? 0.3 : 1.4, { typ: 'budynek', id: b.id });
  return best;
}
function klik(x: number, y: number, wiele: boolean): void {
  if (!tryb) {
    // Oddziały są nad wszystkim innym, bo to w nie trafić najtrudniej
    if (!powtorka && dowodzi.klik(x, y, wiele)) { wybrane = null; dzwiek.graj('klik', 0.5); odswiezPanele(true); return; }
    const co = pod(x, y);
    // Kliknięte miejsce otwiera swój panel, a zaznaczone wojsko zostaje: panel policzy, czy wygra
    if (co?.typ === 'lokacja') wybierzLokacje(co.id, false); else if (co?.typ === 'trofeum') wybierzTrofeum(co.id, false); else if (co?.typ === 'osada') wybierzOsade(co.id, false); else { wybrane = co; if (!co && !wiele) dowodzi.zaznacz([]); odswiezPanele(true); }
    return;
  }
  const p = scena.punkt(x, y);
  if (!p) return;
  if (tryb.typ === 'zbiorka') { const { osada } = tryb, zle = rozkaz({ typ: 'zbiorka', osada, x: p.x, z: p.z }); if (zle) wiesc(zle, true); else { ustawTryb(null); wybierzOsade(osada, false); } return; }
  if (tryb.typ === 'osadnicy') {
    const zle = rozkaz({ typ: 'osadnicy', osada: tryb.osada, x: p.x, z: p.z });
    if (zle) wiesc(zle, true); else ustawTryb(null);
    return;
  }
  postaw(tryb.rodzaj, przymiarka(tryb.rodzaj, p), wiele);
}
function postaw(r: Rodzaj, m: Miejsce, wiele: boolean): void {
  const zle = rozkaz({ typ: 'buduj', osada: osadaDla(m, r).id, rodzaj: r, x: m.x, z: m.z, obrot: m.kat });
  if (zle) { wiesc(zle, true); return; }
  if (wiele) odswiezPanele(true); else ustawTryb(null);
}
/** Puszczony przycisk po przeciąganiu: staje wszystko, co się mieści i na co wystarcza. */
function postawRzad(r: Rodzaj, p: Punkt, wiele: boolean): void {
  const { o, lista } = doPostawienia(r, p), stanie = lista.filter((m) => m.ok === 'tak');
  if (lista.length === 1) { postaw(r, lista[0], wiele); return; }
  if (!stanie.length) { wiesc(lista.find((m) => m.zle)?.zle ?? 'Brakuje materiałów', true); return; }
  for (const m of stanie) { const zle = rozkaz({ typ: 'buduj', osada: o.id, rodzaj: r, x: m.x, z: m.z, obrot: m.kat }); if (zle) { wiesc(zle, true); break; } }
  if (wiele) odswiezPanele(true); else ustawTryb(null);
}
/** Obraca przymierzany budynek o ćwierć obrotu albo po trochu, licząc od tego, jak stoi teraz. */
function obroc(r: Rodzaj, potrochu: boolean): void {
  const p = mysz.nad && !ciag ? scena.punkt(mysz.x, mysz.y) : null;
  if (!p) return;
  wlasnyKat = wObrocie(przymiarka(r, p).kat + (potrochu ? Math.PI / 12 : Math.PI / 2)); kropki();
}
function wybierzBudynek(r: Rodzaj): void {
  if (!stan.osadyGracza(JA).length) return;
  if (tryb?.typ === 'buduj' && tryb.rodzaj === r) { ustawTryb(null); return; }
  const op = BUDYNKI[r];
  if (op.odnoga && !stan.osadyGracza(JA).some((o) => o.odnoga === op.odnoga)) { wiesc(`${op.nazwa} wymaga grodu z odnogą ${ODNOGI[op.odnoga].nazwa}`, true); return; }
  if (op.kierunek && !stan.osadyGracza(JA).some((o) => o.kierunek === op.kierunek)) { wiesc(`${op.nazwa} wymaga osady o kierunku ${KIERUNKI[op.kierunek].nazwa}`, true); return; }
  if (!stan.osadyGracza(JA).some((o) => odblokowany(o, r))) { wiesc(`${op.nazwa} wymaga trofeum`, true); return; }
  ustawTryb({ typ: 'buduj', rodzaj: r });
}
/** Z karty trofeum: kamera staje tam, gdzie da się to postawić, a budynek czeka już pod kursorem. */
function postawNagrode(o: Osada, r: Rodzaj): void {
  const rzeka = r === 'most' ? stan.trofea.przeprawa(o) : null;
  if (r === 'most' && !rzeka) { wiesc('W pobliżu nie ma odkrytej rzeki, przez którą da się przerzucić most', true); return; }
  // Kamera sama jedzie w dobre miejsce na wrota: tam, skąd do rywala jest już blisko
  const gdzie = r === 'wrota' ? stan.grody.gdzieWrota(o) : null;
  if (r === 'wrota' && !gdzie) wiesc('Nie znasz jeszcze drogi pod osadę rywala. Wrota postawisz tam, gdzie już ktoś od Ciebie był', true);
  idzDo(rzeka ?? gdzie ?? o);
  if (scena.cel.widok > 90) scena.cel.widok = 80;
  if (tryb?.typ !== 'buduj' || tryb.rodzaj !== r) wybierzBudynek(r);
}
function idzDo(p: Punkt): void { Object.assign(scena.cel, { x: p.x, z: p.z }); }

for (const gdzie of ['#znaki', '#dalej', '#alarmy']) $(gdzie).addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-l],[data-o],[data-p],[data-w],[data-b],[data-tr]'); if (!b) return; if (b.dataset.tr) wybierzTrofeum(Number(b.dataset.tr), gdzie !== '#znaki'); else if (b.dataset.w) dowodzi.wszyscy(); else if (b.dataset.b) { const q = stan.budynek(Number(b.dataset.b)); if (q) { idzDo(q); if (scena.cel.widok > 90) scena.cel.widok = 64; wybrane = { typ: 'budynek', id: q.id }; odswiezPanele(true); } } else if (b.dataset.p) { const [x, z] = b.dataset.p.split(',').map(Number); idzDo({ x, z }); if (scena.cel.widok > 90) scena.cel.widok = 64; } else if (b.dataset.l) wybierzLokacje(Number(b.dataset.l), gdzie !== '#znaki'); else wybierzOsade(Number(b.dataset.o), gdzie !== '#znaki'); b.blur(); });
$('#dalej').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-samouczek]'); if (!b) return; if (b.dataset.samouczek === 'krok') samouczek?.przeczytane(); else samouczek?.zakoncz(); dzwiek.graj('klik'); odswiezPanele(true); });
$('#budowa').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-r]'); if (b) wybierzBudynek(b.dataset.r as Rodzaj); });
$('#budowa').addEventListener('pointerover', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-r]');
  if (!b) return;
  const d = $('#dymek'), r = b.getBoundingClientRect();
  d.hidden = false; wpisz(d, opisBudynku(b.dataset.r as Rodzaj));
  d.style.left = `${Math.max(8, Math.min(innerWidth - 300, r.left))}px`; d.style.top = `${r.top - d.getBoundingClientRect().height - 10}px`;
});
$('#budowa').addEventListener('pointerleave', () => { $('#dymek').hidden = true; wersjaPodgladu = ''; });
$('#osady').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-o]'); if (b) wybierzOsade(Number(b.dataset.o), true); });
$('#panel').addEventListener('pointerover', (e) => { nadUlepszeniem = ((e.target as HTMLElement).closest<HTMLElement>('[data-u]')?.dataset.u as Ulepszenie) ?? null; const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k],[data-q],[data-a="umocnij"]'); nadMurem = b?.dataset.a === 'umocnij'; nadKierunkiem = (b?.dataset.k as Kierunek) ?? null; nadOdnoga = (b?.dataset.q as Odnoga) ?? null; });
$('#panel').addEventListener('pointerleave', () => { nadUlepszeniem = null; nadKierunkiem = null; nadOdnoga = null; nadMurem = false; });
$('#alarmy').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pokoj],[data-siec]');
  if (!b) return;
  if (b.dataset.siec) { menu.zerwane('Nie ma połączenia', 'Gra czeka i niczego nie zgubi.'); return; }
  rozkaz({ typ: 'przyjmij', zgoda: b.dataset.pokoj === '1' });
  odswiezPanele(true);
});
function wojenne(a: string, cel: Osada, b: HTMLElement): string | null {
  if (a === 'popros') return rozkaz({ typ: 'popros', lokacja: Number(b.dataset.n), co: b.dataset.co as Pomoc, cel: cel.id });
  if (a === 'umocnij') return rozkaz({ typ: 'umocnij', osada: cel.id });
  if (a === 'szkol') return rozkaz({ typ: 'szkol', osada: cel.id, jednostka: b.dataset.j as Jednostka });
  if (a === 'zaloga') dowodzi.zaznacz(stan.wojna.wOsadzie(cel));
  if (a === 'atakuj') dowodzi.naOsade(cel.id);
  if (a === 'naPomoc') dowodzi.idz(cel, dowodzi.wolne().filter((q) => q.faza !== 'walczy' && Math.hypot(q.x - cel.x, q.z - cel.z) > 24));
  if (a === 'bezZbiorki') return rozkaz({ typ: 'zbiorka', osada: cel.id });
  return null;
}
$('#panel').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-a]');
  if (!b || b.disabled || !wybrane) return;
  const { id } = wybrane, a = b.dataset.a;
  let zle: string | null = null;
  const l = wybrane.typ === 'lokacja' ? stan.kraina.lokacja(id) : undefined;
  if (a === 'zamknij') { wybrane = null; odswiezPanele(true); return; }
  if (a === 'skad') { wyslij = { ...wyslij, osada: Number(b.dataset.n) }; odswiezPanele(true); return; }
  if (a === 'wojna') { wyslij = { ...NIC, wojna: !wyslij.wojna }; odswiezPanele(true); return; }
  if (a === 'gablota') { gablota = b.dataset.co as Gablota; odswiezPanele(true); return; }
  if (a === 'naMape') { const [x, z] = b.dataset.p!.split(',').map(Number); idzDo({ x, z }); if (scena.cel.widok > 90) scena.cel.widok = 64; return; }
  if (a === 'postawNagrode') { postawNagrode(stan.osada(id), b.dataset.r as Rodzaj); return; }
  if (a === 'przynies') {
    const nr = Number(b.dataset.n), roty = stan.trofea.lista.find((t) => t.id === nr)?.rota ? [] : dowodzi.roty().filter((q) => stan.trofea.nosi(q)).map((q) => q.id), zle = rozkaz({ typ: 'przynies', trofeum: nr, osada: Number(b.dataset.o) || id, roty });
    if (zle) wiesc(zle, true);
    odswiezPanele(true); return;
  }
  if (a === 'oferta') { const dom = stan.budynek(id)?.osada, zle = dom ? rozkaz({ typ: 'oferta', osada: dom, ktora: b.dataset.co as Oferta }) : null; if (zle) wiesc(zle, true); else dzwiek.graj('skarb', 0.5); odswiezPanele(true); return; }
  if (l) {
    const n = Number(b.dataset.n);
    if (a === 'zawroc') zle = rozkaz({ typ: 'zawroc', oddzial: n });
    else if (a === 'pokaz') { wybierzLokacje(n, true); return; }
    else if (a === 'dar' || a === 'wymiana' || a === 'prosba') zle = rozkaz(posel(skadPosel(stan, JA, l, a), l, a));
    else if (a === 'zlup') zle = rozkaz({ typ: 'zlup', lokacja: id });
    else if (a === 'wycofaj') zle = rozkaz({ typ: a, lokacja: id });
    else if (a === 'straz') dowodzi.zaznacz(stan.wojna.straz(l));
    else if (a === 'atakuj') { if (stan.ludy.lud(id) && !l.zaloga) dowodzi.naOsade(id); else dowodzi.rozkaz({ co: 'lokacja', l }); }
    else if (a === 'zbadaj' || a === 'poluj') zle = rozkaz(rozkazDo(skad(stan, JA, l, a, wyslij), l, a));
    else if (a === 'zajmij') { const roty = l.zaloga?.gracz === JA ? dowodzi.roty().filter((q) => q.straz !== id) : straznicy(stan, JA, l, dowodzi.roty()); zle = rozkaz(rozkazDo(skad(stan, JA, l, a, wyslij, roty), l, a, roty)); if (!zle) wyslij = NIC; }
    if (zle) wiesc(zle, true);
    odswiezPanele(true);
    return;
  }
  if (a === 'zbiorka') { ustawTryb({ typ: 'zbiorka', osada: id }); return; }
  if (a === 'osadnicy') { ustawTryb({ typ: 'osadnicy', osada: id }); if (scena.cel.widok < 150) scena.cel.widok = 150; return; }
  else if (a === 'ulepsz') { zle = rozkaz({ typ: 'ulepsz', osada: id, kierunek: b.dataset.k as Kierunek | undefined, odnoga: b.dataset.q as Odnoga | undefined }); if (!zle) { nadKierunkiem = null; nadOdnoga = null; } }
  else if (a === 'kop') zle = b.classList.contains('on') ? null : rozkaz({ typ: 'kop', osada: id, czego: b.dataset.co as 'zapasy' | 'bron' });
  else if (a === 'handluj') { for (let i = 0; i < (e.shiftKey && b.dataset.co !== 'kompania' ? 5 : 1) && !zle; i++) { zle = rozkaz({ typ: 'handluj', osada: id, po: b.dataset.co as 'zywnosc' | 'material' | 'kompania' }); if (zle && i) { zle = null; break; } } }
  else if (wybrane.typ === 'osada' && a) {
    // Z Shiftem od razu pięciu
    for (let i = 0; i < (a === 'szkol' && e.shiftKey ? 5 : 1) && !zle; i++) { zle = wojenne(a, stan.osada(id), b); if (zle && i) { zle = null; break; } }
  }
  else if (a === 'wstrzymaj') zle = rozkaz({ typ: 'wstrzymaj', budynek: id });
  else if (a === 'przerwij') zle = rozkaz({ typ: 'przerwij', budynek: id });
  else if (a === 'przerob' || a === 'przerobWszystkie') {
    // „Wszystkie” zaczyna od klikniętego budynku i obejmuje takie same w tej osadzie
    const na = b.closest<HTMLElement>('[data-u]')!.dataset.u as Ulepszenie, ten = stan.budynek(id);
    if (ten) for (const q of a === 'przerob' ? [ten] : [ten, ...stan.budynkiOsady(ten.osada).filter((r) => r.rodzaj === ten.rodzaj && r !== ten && !stan.czemuNie(JA, { typ: 'przerob', budynek: r.id, na }))]) { zle = rozkaz({ typ: 'przerob', budynek: q.id, na }); if (zle) { if (q !== ten) zle = null; break; } }
    if (!zle) nadUlepszeniem = null;
  }
  else if (a === 'rozbierz') { zle = rozkaz({ typ: 'rozbierz', budynek: id }); if (!zle) wybrane = null; }
  if (zle) wiesc(zle, true);
  odswiezPanele(true);
});

// ───────── Kamera, mysz i klawisze ─────────
const wMapie = (v: number) => Math.min(N - 6, Math.max(6, v)), klawisze = new Set<string>();
function przesun(dx: number, dy: number): void {
  const c = scena.cel, s = Math.sin(scena.jest.obrot), k = Math.cos(scena.jest.obrot), d = dy / Math.sin(scena.jest.nachyl);
  c.x = wMapie(c.x + dx * k + d * s); c.z = wMapie(c.z - dx * s + d * k);
}
type Ciag = { x: number; y: number; x0: number; y0: number; b: number; ruszyl: boolean; /** Co robi przeciąganie. */ co: 'ramka' | 'linia' | 'mapa' | 'obrot' | 'rzad'; od: Punkt | null; /** Pierwszy budynek rzędu. */ miejsce?: Miejsce };
let ciag: Ciag | null = null;
canvas.oncontextmenu = (e) => e.preventDefault();
// Środkowy przycisk przesuwa mapę, więc przeglądarka nie może włączyć własnego przewijania
canvas.onmousedown = (e) => { if (e.button === 1) e.preventDefault(); };
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  const linia = e.button === 2 && !tryb && !powtorka && dowodzi.roty().length > 0, p = e.button === 0 && tryb?.typ === 'buduj' && RZEDAMI(tryb.rodzaj) ? scena.punkt(e.clientX, e.clientY) : null;
  bezDosuwania = e.ctrlKey;
  if (p && tryb?.typ === 'buduj') { ciag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, b: 0, ruszyl: false, co: 'rzad', od: p, miejsce: przymiarka(tryb.rodzaj, p) }; return; }
  ciag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, b: e.button, ruszyl: false, co: e.button === 2 ? (linia ? 'linia' : 'obrot') : e.button === 0 && !tryb && !powtorka ? 'ramka' : 'mapa', od: linia ? scena.punkt(e.clientX, e.clientY) : null };
};
canvas.onpointermove = (e) => {
  mysz = { x: e.clientX, y: e.clientY, nad: true }; bezDosuwania = e.ctrlKey;
  if (!ciag) return;
  // Drobne drgnięcie ręki to jeszcze nie przeciąganie
  if (!ciag.ruszyl && Math.hypot(e.clientX - ciag.x0, e.clientY - ciag.y0) < (ciag.co === 'linia' || ciag.co === 'rzad' ? 12 : 6)) return;
  ciag.ruszyl = true; canvas.classList.toggle('ciag', ciag.co === 'mapa' || ciag.co === 'obrot');
  const dx = e.clientX - ciag.x, dy = e.clientY - ciag.y; ciag.x = e.clientX; ciag.y = e.clientY;
  if (ciag.co === 'obrot') { scena.cel.obrot -= dx * 0.005; scena.cel.nachyl = Math.min(1.25, Math.max(0.42, scena.cel.nachyl + dy * 0.003)); } else if (ciag.co === 'mapa') przesun(-dx * scena.skalaEkranu, -dy * scena.skalaEkranu);
  else if (ciag.co === 'rzad') return;
  else if (ciag.co === 'linia') { const p = scena.punkt(e.clientX, e.clientY); if (p && ciag.od) dowodzi.ciagnie(ciag.od, p); } else ramka(ciag);
};
/** Prostokąt zaznaczania. */
function ramka(c: Ciag | null): void {
  const r = $('#ramka'); r.hidden = !c;
  if (c) Object.assign(r.style, { left: `${Math.min(c.x0, c.x)}px`, top: `${Math.min(c.y0, c.y)}px`, width: `${Math.abs(c.x - c.x0)}px`, height: `${Math.abs(c.y - c.y0)}px` });
}
canvas.onpointerup = (e) => {
  const c = ciag; ciag = null; canvas.classList.remove('ciag'); ramka(null);
  if (!c) return;
  if (c.ruszyl) {
    if (c.co === 'rzad' && tryb?.typ === 'buduj') { const p = scena.punkt(e.clientX, e.clientY); if (p) { ciag = c; postawRzad(tryb.rodzaj, p, e.shiftKey); ciag = null; } }
    if (c.co === 'ramka') { dowodzi.prostokat(c.x0, c.y0, c.x, c.y, e.shiftKey); if (dowodzi.zaznaczone.size) { wybrane = null; dzwiek.graj('klik', 0.5); } odswiezPanele(true); }
    if (c.co === 'linia') { dowodzi.pusc(true); odswiezPanele(true); }
    return;
  }
  if (c.b === 0) klik(e.clientX, e.clientY, e.shiftKey);
  if (c.b === 2) prawy(e.clientX, e.clientY);
};
/** Prawy przycisk bez przeciągania: rozkaz dla zaznaczonych, miejsce zbiórki dla wybranej osady albo anulowanie. */
function prawy(x: number, y: number): void {
  if (tryb) { ustawTryb(null); return; }
  if (!powtorka && dowodzi.roty().length) { dowodzi.rozkaz(dowodzi.cel(x, y)); odswiezPanele(true); return; }
  const o = !powtorka && wybrane?.typ === 'osada' ? stan.osady.find((q) => q.id === wybrane!.id && q.gracz === JA && q.poziom) : undefined, p = o && !pod(x, y) && scena.punkt(x, y);
  if (o && p) { const zle = rozkaz({ typ: 'zbiorka', osada: o.id, x: p.x, z: p.z }); wiesc(zle ?? `${o.nazwa}: nowi żołnierze będą się tu zbierać`, !!zle); odswiezPanele(true); return; }
  wybrane = null; odswiezPanele();
}
canvas.onpointercancel = () => { ciag = null; canvas.classList.remove('ciag'); ramka(null); dowodzi.pusc(false); };
// Kursor przy samej krawędzi okna przesuwa mapę, także wtedy, gdy jest nad którymś z paneli
let krawedz = { x: 0, y: 0 };
addEventListener('pointermove', (e) => { const K = 3; krawedz = ciag || e.pointerType !== 'mouse' ? { x: 0, y: 0 } : { x: e.clientX <= K ? -1 : e.clientX >= innerWidth - 1 - K ? 1 : 0, y: e.clientY <= K ? -1 : e.clientY >= innerHeight - 1 - K ? 1 : 0 }; });
document.addEventListener('pointerleave', () => { krawedz = { x: 0, y: 0 }; });
canvas.onpointerleave = () => { mysz.nad = false; };
const kolko = (e: WheelEvent) => {
  e.preventDefault();
  const w0 = scena.cel.widok, w1 = Math.min(N * 1.1, Math.max(22, w0 * Math.exp(e.deltaY * 0.0011)));
  scena.cel.widok = w1;
  if (w1 < w0) { const k = (1 - w1 / w0) * scena.skalaEkranu * (w0 / scena.jest.widok); przesun((e.clientX - innerWidth / 2) * k, (e.clientY - innerHeight / 2) * k); }
};
canvas.addEventListener('wheel', kolko, { passive: false });
$('#znaki').addEventListener('wheel', kolko, { passive: false });
function tempo(v: number): void { if (v) przedPauza = v; predkosc = v; wspolna?.tempo(v); dzwiek.graj('klik'); odswiezPanele(); }
function poziomy(): void { U.uPoz.value = U.uPoz.value ? 0 : 1; $('#poziomy').classList.toggle('on', !!U.uPoz.value); }
/** Mała mapa: lewy przycisk przenosi kamerę, prawy posyła tam zaznaczone oddziały. */
{ const m = $<HTMLCanvasElement>('#mapa'), patrz = (e: PointerEvent) => { const p = mapka.gdzie(e.clientX, e.clientY); idzDo(p); };
  m.oncontextmenu = (e) => e.preventDefault();
  m.onpointerdown = (e) => { if (e.button === 2) { if (!powtorka) dowodzi.idz(mapka.gdzie(e.clientX, e.clientY)); odswiezPanele(true); return; } m.setPointerCapture(e.pointerId); patrz(e); };
  m.onpointermove = (e) => { if (e.buttons & 5) patrz(e); };
  m.addEventListener('wheel', kolko, { passive: false }); }
$('#oddzialy').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-w],[data-rota]');
  if (!b) return;
  if (b.dataset.w) dowodzi.polecenie(b.dataset.w);
  // Kliknięty na pasku zostaje sam, a z Shiftem właśnie on odchodzi
  else { const id = Number(b.dataset.rota); dowodzi.zaznacz(dowodzi.roty().filter((q) => (q.id === id) !== e.shiftKey)); }
  b.blur();
});
$('#grupy').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-w],[data-g]'); if (!b) return; wybrane = null; if (b.dataset.g) { const p = dowodzi.wezwij(Number(b.dataset.g)); if (p) idzDo(p); } else dowodzi.wszyscy(); b.blur(); odswiezPanele(true); });
/** Klawisze wojska. Zwraca `true`, gdy klawisz do nich należał. */
function klawiszWojska(e: KeyboardEvent): boolean {
  if (powtorka || wstep) return false;
  const nr = /^(Digit|Numpad)[1-9]$/.test(e.code) ? Number(e.code.at(-1)) : 0;
  if (nr && (e.ctrlKey || e.altKey)) { e.preventDefault(); if (dowodzi.roty().length) dowodzi.zapiszGrupe(nr); return true; }
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  if (nr && e.shiftKey) { const p = dowodzi.wezwij(nr); if (p) idzDo(p); if (dowodzi.zaznaczone.size) wybrane = null; odswiezPanele(true); return true; }
  if (e.code === 'KeyZ') { dowodzi.wszyscy(); wybrane = null; odswiezPanele(true); return true; }
  const co = { KeyF: 'stoj', KeyX: 'polowa', KeyC: 'polacz', KeyB: 'dodomu' }[e.code];
  if (co) dowodzi.polecenie(co);
  return !!co;
}
addEventListener('keydown', (e) => {
  if (buduje || e.repeat || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
  if (menu.otwarte && e.code !== 'Escape') return;
  // Razem z Ctrl też obraca: przeglądarka odświeżyłaby stronę komuś, kto właśnie stawia bez dosuwania
  if (e.code === 'KeyR' && tryb?.typ === 'buduj') { e.preventDefault(); obroc(tryb.rodzaj, e.shiftKey); return; }
  if (klawiszWojska(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  klawisze.add(e.code);
  const n = { KeyP: 11, KeyU: 12, KeyI: 13, KeyO: 14 }[e.code] ?? (/^[0-9]$/.test(e.key) ? Number(e.key) || 10 : 0);
  if (n && n <= KOLEJ.length) wybierzBudynek(KOLEJ[n - 1]);
  else if (e.code === 'Escape') { if (menu.otwarte) { if (!wstep && menu.karta !== 'zapros' && menu.karta !== 'dolacz') menu.zamknij(); } else if (tryb) ustawTryb(null); else if (wybrane) { wybrane = null; odswiezPanele(); } else dowodzi.zaznacz([]); }
  else if (e.code === 'KeyT') poziomy();
  else if (e.code === 'KeyH') document.body.classList.toggle('czysto');
  else if (e.code === 'KeyM') przelacz('dzwieki');
  else if (e.code === 'Space') { e.preventDefault(); tempo(predkosc ? 0 : przedPauza); }
});
addEventListener('keyup', (e) => klawisze.delete(e.code));
for (const z of ['keydown', 'keyup'] as const) addEventListener(z, (e) => { if (e.key === 'Control') bezDosuwania = z === 'keydown'; });
addEventListener('blur', () => { klawisze.clear(); bezDosuwania = false; });
$('#tempo').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-t]'); if (b) { tempo(Number(b.dataset.t)); b.blur(); } });
$('#pory').innerHTML = PORY.map((p, i) => `<button data-p="${i}">${p.nazwa}</button>`).join('');
function pora(i: number): void { scena.ustawPore(i); document.querySelectorAll<HTMLElement>('[data-p]').forEach((b) => b.classList.toggle('on', Number(b.dataset.p) === i)); }
$('#pory').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-p]'); if (b) pora(Number(b.dataset.p)); });
$('#poziomy').onclick = poziomy;
function punkty(wlacz = !scena.zmiennePunkty): void { scena.zmiennePunkty = wlacz; pisz('punkty', wlacz); $('#punkty').classList.toggle('on', wlacz); }
$('#punkty').onclick = () => { punkty(); $('#punkty').blur(); }; punkty(czytaj<boolean>('punkty') ?? false);
function przelacz(co: 'dzwieki' | 'muzyka'): void { dzwiek.przelacz(co); guzikiDzwieku(); }
function guzikiDzwieku(): void { for (const k of ['dzwieki', 'muzyka'] as const) { $(`#${k}`).classList.toggle('on', dzwiek.ustaw[k]); $(`#${k}`).setAttribute('aria-pressed', String(dzwiek.ustaw[k])); } }
for (const k of ['dzwieki', 'muzyka'] as const) $(`#${k}`).onclick = () => { przelacz(k); $(`#${k}`).blur(); };
for (const z of ['pointerdown', 'keydown']) addEventListener(z, () => dzwiek.obudz(), { capture: true });
/** Wynik po skończonej partii. */
function ekranKonca(): void {
  const wygrana = stan.wygral === JA, w = wynik, on = 1 - JA;
  const tekst = wygrana ? (stan.osadyGracza(on).length ? 'Rywal się poddał. Mgła cofa się na bagna, a kraina jest Twoja.' : 'Rywal nie ma już ani jednej osady. Mgła się cofa, a kraina jest Twoja.') : stan.osadyGracza(JA).length ? 'Rywal przyjął Twoją prośbę o pokój. Kraina jest teraz jego.' : 'Twoja ostatnia osada została zburzona. Resztę zabierze mgła.';
  menu.koniec(wygrana ? 'Zwycięstwo' : 'Porażka', tekst, `<dl><dt>Czas gry</dt><dd>${minuty(stan.czas)}</dd><dt>Zburzone osady rywala</dt><dd>${w.zburzone}</dd><dt>Stracone osady</dt><dd>${w.stracone}</dd><dt>Pokonane bossy</dt><dd>${w.bossy}</dd><dt>Pokonani wrogowie</dt><dd>${w.pokonani}</dd><dt>Polegli żołnierze</dt><dd>${w.polegli}</dd>${w.podpalone ? `<dt>Podpalone budynki rywala</dt><dd>${w.podpalone}</dd>` : ''}${w.spalone ? `<dt>Twoje spalone budynki</dt><dd>${w.spalone}</dd>` : ''}</dl>${kronika.html()}`);
  kronika.ozyw(document.querySelector<HTMLElement>('[data-wykres]'));
}
$('#nowa').onclick = () => { dzwiek.graj('klik'); zapisz(); menu.start(); };
$('#tasma').oninput = (e) => { const v = Number((e.target as HTMLInputElement).value); $('#tasma b').textContent = minuty(v * TIK); };
$('#tasma').onchange = (e) => { const v = Number((e.target as HTMLInputElement).value); potem(() => przewin(v)); (e.target as HTMLElement).blur(); };
$('#tasma button').onclick = () => { powtorka = null; wstep = true; document.body.classList.remove('film'); document.body.classList.add('wstep'); menu.start(); };

// ───────── Pętla ─────────
/** Wieści z wypraw: własnych zawsze, rywala tylko wtedy, gdy dotyczą gracza. */
function zTerenu(z: ZdarzenieTerenu): void {
  if (z.co === 'napad') {
    const lup = z.lup && opisLupu(z.lup);
    if (z.gracz === JA) wiesc(`Rywal napadł na Twoich ludzi w drodze.${lup ? ` Przepadło ${lup}` : ' Uciekli do osady'}`, true);
    if (z.rywal === JA) wiesc(lup ? `Twoi żołnierze przejęli wóz rywala: ${lup}` : 'Twoi żołnierze przepędzili ludzi rywala');
    return;
  }
  const l = stan.kraina.lokacja(z.lokacja);
  if (!l) return;
  const op = opis(l), n = op.nazwa, obcy = z.gracz !== JA;
  if (obcy) {
    if (z.co === 'odbudowali' && op.skarb && widok.widzi(l)) wiesc(`Rywal ma skarb: ${SKARBY[op.skarb].nazwa}`);
    if (z.co === 'odbudowali' && op.moc) wiesc(`Rywal trzyma wielkie miejsce: ${n}`, true);
    return;
  }
  if (z.co === 'znalezli') wiesc(l.typ === 'zbrojownia' ? `${n}: Twoi ludzie wracają uzbrojeni jako wojownicy` : `${n}: do osady idzie ${opisLupu(z.lup!)}`);
  if (z.co === 'upolowali') wiesc(`${n}: do osady idzie ${opisLupu(z.lup!)}`);
  if (z.co === 'spoznieni') wiesc(`${n}: nic tu już nie ma, Twoi ludzie wracają`, true);
  if (z.co === 'zajeli' && l.budowa) wiesc(`${n}: załoga na miejscu, zaczyna pracę`);
  if (z.co === 'odbudowali') wiesc(op.skarb ? `Nowy skarb: ${SKARBY[op.skarb].nazwa}. ${SKARBY[op.skarb].daje}` : op.moc ? `${n} jest Twoja moc: ${mala(MOCE[op.moc])}` : `${n} działa`);
}
/** Wieści z wojny. Na bieżąco o wszystkim mówią alarmy, więc tu jest tylko to, co się właśnie rozstrzygnęło. */
function zWojny(z: ZdarzenieWojny): void {
  const n = z.nazwa ?? gdzieTo(z.miejsce, z.gdzie), moje = z.kto === JA, nam = z.na === JA, lup = z.lup && opisLupu(z.lup), boss = z.boss && JEDNOSTKI[z.boss].nazwa[0];
  if (z.co === 'wynik' && z.polegli && (moje || nam)) {
    const [nasi, oni] = moje ? z.polegli : [z.polegli[1], z.polegli[0]], dobrze = moje === !!z.wygrana, zebrane = z.zebrane?.[moje ? 0 : 1];
    wynik.polegli += ile(nasi); wynik.pokonani += ile(oni);
    // O zburzonej osadzie mówi osobna wieść
    if (!moje && !dobrze && !ile(nasi)) wiesc(`${n}: nikt nie zatrzymał wroga`, true);
    else if (stan.osady.some((o) => o.id === z.miejsce) || !z.nazwa) wiesc(`${n}: ${dobrze ? (moje ? 'wygrana' : 'atak odparty') : moje ? 'odwrót' : 'obrona przełamana'}. ${ile(nasi) ? `Polegli: ${sklad(nasi)}` : 'Nikt z Twoich nie zginął'}${ile(oni) ? `. Pokonani: ${ile(oni)}` : ''}${zebrane ? `, łup: ${zebrane} materiałów` : ''}`, !dobrze);
  }
  if (z.co === 'mur' && z.drugi && (moje || nam)) wiesc(`${n}: runął drugi mur`, nam);
  if (z.co === 'mur' && z.glaz && (moje || nam)) wiesc(`${n}: ${moje ? 'Twój trebusz' : 'trebusz rywala'} zrobił wyłom w ${z.brama ? 'bramie' : 'murze'}`, nam);
  if (z.co === 'mur' && !z.drugi && !z.glaz && (moje || nam)) wiesc(moje ? `${n}: ${z.brama ? 'brama wyłamana' : 'wyłom w murze'}, Twoi wchodzą do środka` : `${n}: wróg ${z.brama ? 'wyłamał bramę' : 'zrobił wyłom w murze'}`, nam);
  if ((z.co === 'mur' || z.co === 'podkopany') && z.gdzie) { const o = stan.osady.find((q) => q.id === z.miejsce); if (o) widok.runal(o, z.gdzie); }
  if (z.co === 'podkopany' && (moje || nam)) wiesc(`${n}: Gwarkowie podkopali mur i zrobili wyłom`, nam);
  if (z.co === 'zburzona') {
    if (moje) wynik.zburzone++;
    if (nam) { wynik.stracone++; wyslij = NIC; if (tryb && (tryb.typ !== 'buduj' ? tryb.osada === z.miejsce : !stan.osadyGracza(JA).length)) ustawTryb(null); }
    wiesc(moje ? `Osada rywala zburzona: ${n}. Wóz z łupem: ${lup}${z.ilu ? `. Zapiski ze dworu zdradziły, gdzie leży jeszcze ${odmiana(z.ilu, 'osada', 'osady', 'osad')}` : ''}` : `${n}: osada zburzona. Ocaleni uciekli do najbliższej osady`, nam);
  }
  if (z.co === 'znak' && moje) { const q = stan.wojna.pole.rota(z.rota!); if (q) wiesc(`${JEDNOSTKI[q.kto].nazwa[1][0].toUpperCase()}${JEDNOSTKI[q.kto].nazwa[1].slice(1)} przeżyli najwięcej bitew i mają własny znak: ${nazwaZnaku(q.znak)}. Będą uczyć nowych`); }
  if (z.co === 'zdobyte' && moje && stan.kraina.lokacja(z.miejsce)?.typ !== 'boss') wiesc(`${n}: zdobyte. Do osady jedzie wóz: ${lup}`);
  if (z.co === 'budzi') wiesc(`Z mgły wychodzi ${boss}. ${nam ? 'Idzie po Ciebie' : 'Idzie po rywala'}`, nam);
  if (z.co === 'rusza' && nam) wiesc(`${boss} rusza na: ${n}`, true);
  if (z.co === 'padl') { if (moje) wynik.bossy++; wiesc(moje ? `${boss} pokonany. Trofeum: ${TROFEA[z.boss!].nazwa}. ${TROFEA[z.boss!].daje}` : `Rywal pokonał: ${boss}. Ma teraz ${TROFEA[z.boss!].nazwa}`, !moje); }
  if (z.co === 'spladrowal') wiesc(nam ? `${n}: osada splądrowana i podpalona. Przepadło ${lup}` : `Boss splądrował i podpalił osadę rywala: ${n}`, nam);
}
/** Kiedy ostatnio była mowa o ogniu w tej osadzie: o następnych polach obok nie trzeba mówić osobno. */
const oOgniu = new Map<number, number>();
function zTrofeow(z: ZdarzenieTrofeum): void {
  const { tekst, pilne } = wiescTrofeum(stan, JA, z, widok.widzi(z.gdzie), (id) => gdzieTo(id));
  if (tekst) wiesc(tekst, pilne);
}
function zGrodow(z: ZdarzenieGrodu): void {
  const { tekst, pilne } = wiescGrodu(stan, JA, z);
  if (tekst) wiesc(tekst, pilne);
}
function zPory(z: ZdarzeniePory): void {
  const { tekst, pilne } = wiescPory(stan, z);
  if (stan.wygral === null) wiesc(tekst, pilne);
  if (!cicho && !z.wkrotce) dzwiek.pora(z.pora);
}
function zOgnia(z: ZdarzenieOgnia): void {
  const o = stan.osady.find((q) => q.id === z.osada), nam = z.gracz === JA;
  if (!o) return;
  const b = stan.budynek(z.budynek), co = b ? mala(nazwaBudynku(b)) : 'budynek', lup = z.lup && opisLupu(z.lup), inne = stan.budynkiOsady(o.id).some((q) => q.ogien && q.id !== z.budynek);
  const cicho = stan.czas - (oOgniu.get(o.id) ?? -99) <= 20;
  // W szturmie płonie jedno po drugim, więc wystarczy jedna wiadomość na jakiś czas
  if (z.co === 'plonie' && z.kto === JA) { wynik.podpalone++; if (!z.szturm) wiesc(`${o.nazwa}: ${co} w ogniu${lup ? `, łup: ${lup}` : ''}`); else if (!cicho) wiesc(`${o.nazwa}: Twoi żołnierze podpalają wszystko, co mijają`); }
  if (z.co === 'splonal' && nam) wynik.spalone++;
  if (z.co === 'plonie' && z.szturm && !nam) oOgniu.set(o.id, stan.czas);
  if (!nam || z.kto === MGLA) return;
  if (z.co === 'plonie' && (z.przeskok || !cicho)) wiesc(z.przeskok ? `${o.nazwa}: ogień przeskoczył, płonie ${co}` : z.szturm ? `${o.nazwa}: rywal szturmuje i podpala wszystko, co mija` : `${o.nazwa}: rywal podpalił budynek, ${co}${lup ? `, i zabrał ${lup}` : ''}`, true);
  if (z.co === 'plonie') oOgniu.set(o.id, stan.czas);
  if (z.co !== 'plonie' && !inne) wiesc(z.co === 'zgaszony' ? `${o.nazwa}: pożar ugaszony` : `${o.nazwa}: ogień się wypalił, zaczyna się odbudowa`);
}
/** Wieści od ludów. O prośbach mówią znak na mapie i rada, więc tu są tylko zmiany w relacjach. */
function zLudow(z: ZdarzenieLudu): void {
  const op = opisLudu(stan.ludy.lud(z.lokacja)!), [kto, kogo, zKim] = op.nazwa, moje = z.gracz === JA, gdzie = z.cel ? gdzieTo(z.cel) : '';
  if (z.co === 'rosnie' && stan.mgla.odkryl(JA, stan.kraina.lokacja(z.lokacja)!)) wiesc(`Osada ${kogo} się rozrasta`);
  if (z.co === 'wolny') wiesc(`${kto} znów rządzą się sami`);
  if (z.co === 'spelniona') wiesc(moje ? `${kto} dziękują za pomoc, przychylność +${z.ile}` : `Rywal spełnił prośbę: ${kto}`);
  if (z.co === 'dar' && moje) wiesc(`${kto} przyjęli dar, przychylność +${z.ile}`);
  if (z.co === 'wymiana' && moje) wiesc(`${kto}: posłowie wracają i niosą ${opisLupu(z.lup!)}`);
  if (z.co === 'umowa' && moje) wiesc(`Umowa z ${zKim}: będą przysyłać ${op.daje === 'zywnosc' ? 'żywność' : 'materiały'}`);
  if (z.co === 'sojusz') wiesc(moje ? `Sojusz z ${zKim}. Możesz szkolić ${JEDNOSTKI[op.jednostka].nazwa[2]}` : `Rywal zawarł sojusz z ${zKim}`, !moje);
  if (z.co === 'zerwany' && moje) wiesc(`Koniec sojuszu z ${zKim}`, true);
  if (z.co === 'pomoc') wiesc(moje ? `${kto} ruszają: ${gdzie}` : `${kto} idą pomóc rywalowi: ${gdzie}`, !moje);
  if (z.co === 'czyn') wiesc(moje ? `${kto} ruszają: ${gdzie}, ${mala(op.czyn.nazwa)}` : `${kto} idą na: ${gdzie}. Rywal poprosił ich o ${op.czyn.biernik}`, !moje);
  if (z.co === 'mgla') wiesc(`${gdzie}: mgła zasłoniła wieże`, !moje);
  if (z.co === 'podbity') wiesc(moje ? `${kto} pokonani i płacą hołd. W ich panelu możesz ich też złupić` : `Rywal podbił ${kogo}`, !moje);
  if (z.co === 'zlupiony') wiesc(moje ? `Osada ${kogo} złupiona. Do osady jedzie wóz: ${opisLupu(z.lup!)}` : `Rywal złupił osadę ${kogo}`, !moje);
}
const MGLA_OPADA = -3, MGLA_ZALEWA = 4;
/** Jak głośno słychać coś, co dzieje się w tym miejscu: im bliżej środka ekranu i im większe zbliżenie, tym głośniej. */
const slychac = (p: Punkt | undefined): number => (p ? Math.max(0, 1 - Math.hypot(p.x - scena.jest.x, p.z - scena.jest.z) / (30 + scena.jest.widok * 0.7)) * Math.min(1, 90 / scena.jest.widok) : 0);
const strona = (p: Punkt): number => (scena.naEkranie(p.x, 0, p.z).x / innerWidth) * 2 - 1;
/** Dźwięk zdarzenia. Ważne dla gracza słychać zawsze, resztę tylko w pobliżu. */
function brzmi(z: Zdarzenie): void {
  const w = (co: Probka, p?: Punkt, najmniej = 0) => dzwiek.graj(co, Math.max(najmniej, slychac(p)), p ? strona(p) : 0);
  if (z.typ === 'gotowe' || z.typ === 'przerobiony') { const b = stan.budynek(z.budynek); if (b) w('gotowe', b, stan.osady.find((o) => o.id === b.osada)?.gracz === JA ? 0.25 : 0); }
  if (z.typ === 'ulepszona' || z.typ === 'zalozona') { const o = stan.osady.find((q) => q.id === z.osada); if (o?.gracz === JA && stan.czas > 1) w('ulepszona', o, 0.6); }
  if (z.typ === 'teren' && z.gracz === JA && (z.co === 'odbudowali' || z.co === 'znalezli')) w('skarb', undefined, z.co === 'odbudowali' ? 0.9 : 0.45);
  if (z.typ === 'lud' && z.gracz === JA && (z.co === 'umowa' || z.co === 'sojusz')) w('skarb', undefined, 0.9);
  if (z.typ === 'trofeum' && z.gracz === JA) { if (z.co === 'zawieszone' || z.co === 'czyn') w('ulepszona', z.gdzie, 0.7); else if (z.co !== 'upuszczone') w('skarb', z.gdzie, 0.5); }
  if (z.typ === 'trofeum' && z.rywal === JA) w('rog', z.gdzie, 0.5);
  if (z.typ === 'grod') { if (z.co !== 'ostrzal') w('skarb', z.gdzie, z.gracz === JA ? 0.4 : 0); else if (z.gracz !== JA) w('rog', stan.osady.find((q) => q.id === z.na), 0.6); }
  if (z.typ === 'poddaje' && z.gracz !== JA) w('rog', undefined, 0.6);
  if (z.typ === 'plotka' && stan.osady.find((q) => q.id === z.osada)?.gracz === JA) w('skarb', undefined, 0.35);
  if (z.typ === 'ogien' && z.co === 'plonie') w('pozar', z.gdzie, z.gracz === JA ? 0.55 : z.kto === JA ? 0.35 : 0);
  if (z.typ !== 'wojna') return;
  const o = stan.osady.find((q) => q.id === z.miejsce) ?? stan.kraina.lokacja(z.miejsce) ?? z.gdzie;
  if (z.co === 'walka' && (z.kto === JA || z.na === JA)) w('beben', z.gdzie, 0.45);
  if (z.co === 'znak' && z.kto === JA) w('znak', z.gdzie, 0.6);
  if (z.co === 'mur') w('mur', o, z.na === JA || z.kto === JA ? 0.5 : 0);
  if (z.co === 'zburzona') w('zburzona', z.gdzie, z.na === JA || z.kto === JA ? 0.7 : 0);
  if (z.co === 'budzi' || (z.co === 'rusza' && z.na === JA)) w('ryk', o, 0.7);
}
const najazdy = new Map<number, number>(), oUlepszeniu = new Map<string, number>();
/** Najważniejsze chwile obu stron trafiają do kroniki. */
function doKroniki(z: Zdarzenie): void {
  const t = stan.czas;
  if (z.typ === 'ulepszona') { const o = stan.osady.find((q) => q.id === z.osada); if (o?.odnoga) kronika.wpis(t, o.gracz, `${o.nazwa}: gród, ${mala(ODNOGI[o.odnoga].nazwa)}`); }
  if (z.typ === 'wojna' && z.co === 'zburzona' && z.kto !== MGLA) kronika.wpis(t, z.na, `${z.nazwa ? `${z.nazwa}: ` : ''}osada zburzona`);
  if (z.typ === 'wojna' && z.co === 'padl' && z.kto !== MGLA) kronika.wpis(t, z.kto, `Pokonany boss: ${JEDNOSTKI[z.boss!].nazwa[0]}`);
  if (z.typ === 'wojna' && z.co === 'znak') { const q = stan.wojna.pole.rota(z.rota!); if (q) kronika.wpis(t, z.kto, `Własny znak: ${nazwaZnaku(q.znak)}`); }
  if (z.typ === 'trofeum') { const w = wpisTrofeum(stan, z); if (w) kronika.wpis(t, z.gracz, w); }
  if (z.typ === 'grod' && z.co === 'ostrzal') kronika.wpis(t, z.gracz, `Trebusz bije w mur: ${stan.osady.find((q) => q.id === z.na)?.nazwa ?? ''}`);
  // Jeden najazd to jeden wpis, choćby spłonęło kilka pól
  if (z.typ === 'ogien' && z.co === 'plonie' && !z.przeskok && !z.szturm && z.kto !== undefined && z.kto !== MGLA) { if (t - (najazdy.get(z.osada) ?? -999) > 90) kronika.wpis(t, z.kto, `Najazd: ${stan.osady.find((q) => q.id === z.osada)?.nazwa ?? ''}`); najazdy.set(z.osada, t); }
  if (z.typ === 'lud' && z.co === 'sojusz') kronika.wpis(t, z.gracz, `Sojusz z ${opisLudu(stan.ludy.lud(z.lokacja)!).nazwa[2]}`);
}
function zdarzenia(): void {
  for (const z of stan.zdarzenia.splice(0)) {
    doKroniki(z);
    if (!cicho) brzmi(z);
    if (z.typ === 'gotowe' || z.typ === 'wyszkolony') continue;
    if (z.typ === 'przerobiony' || z.typ === 'bezLasu') {
      const b = stan.budynek(z.budynek), dom = b && stan.osada(b.osada);
      // Kilka takich samych budynków skończonych naraz to jedna wiadomość
      const co = `${dom?.id}${b?.ulepszenie}${z.typ}`, niedawno = stan.czas - (oUlepszeniu.get(co) ?? -99) < 25;
      if (dom?.gracz === JA) oUlepszeniu.set(co, stan.czas);
      if (dom?.gracz === JA && !niedawno) wiesc(z.typ === 'bezLasu' ? `${dom.nazwa}: tartak ściął ostatnie drzewo w pobliżu` : `${dom.nazwa}: gotowe, ${mala(nazwaBudynku(b!))}`, z.typ === 'bezLasu');
      continue;
    }
    if (z.typ === 'wojna') { zWojny(z); continue; }
    if (z.typ === 'lud') { zLudow(z); continue; }
    if (z.typ === 'ogien') { zOgnia(z); continue; }
    if (z.typ === 'plotka') { const o = stan.osady.find((q) => q.id === z.osada); if (o?.gracz === JA) { znane.add(z.miejsce); wiesc(`${o.nazwa}: podróżni w karczmie mówią o nowym miejscu, ${gdzieTo(z.miejsce)}`); } continue; }
    if (z.typ === 'koniec') {
      wybrane = null; dowodzi.zaznacz([]); ustawTryb(null); kronika.koniec(stan);
      // Mgła rozstrzyga ostatnia: przed zwycięzcą opada, pokonanego zalewa
      scena.mglaCel = z.wygral === JA ? MGLA_OPADA : MGLA_ZALEWA;
      zapisz(); if (!cicho) dzwiek.graj(z.wygral === JA ? 'zwyciestwo' : 'porazka');
      ekranKonca(); continue;
    }
    if (z.typ === 'poddaje' || z.typ === 'odmowa') { if (z.typ === 'poddaje' && z.gracz !== JA) wiesc('Rywal prosi o pokój'); if (z.typ === 'odmowa' && z.gracz === JA) wiesc('Rywal nie zgodził się na pokój', true); continue; }
    if (z.typ === 'teren') { zTerenu(z); continue; }
    if (z.typ === 'trofeum') { zTrofeow(z); continue; }
    if (z.typ === 'grod') { zGrodow(z); continue; }
    if (z.typ === 'pora') { zPory(z); continue; }
    if (z.typ === 'wyszli') { const w = stan.wyprawy.find((q) => q.id === z.wyprawa); if (w?.gracz === JA) wiesc(`Osadnicy ruszyli: ${odmiana(w.ludzie, 'osoba', 'osoby', 'osób')}`); continue; }
    const o = stan.osady.find((q) => q.id === z.osada);
    if (!o || !stan.czas) continue;
    if (o.gracz !== JA) continue;
    if (z.typ === 'zalozona') wiesc(`Nowa osada: ${o.nazwa}, ${NAZWY[o.biom]}`);
    if (z.typ === 'ulepszona') wiesc(`${o.nazwa}: gotowe, ${nazwaDworu(o)}`);
    if (z.typ === 'wykopane') wiesc(z.uzbrojeni ? `${o.nazwa}: kopacze znaleźli broń, nowi zbrojni: ${z.uzbrojeni}` : `${o.nazwa}: kopacze znaleźli ${opisLupu(z.lup!)}`);
    if (z.typ === 'umocniona') wiesc(`${o.nazwa}: ${o.mur === 2 ? 'kamienny mur stoi' : 'palisada stoi'}`);
    if (z.typ === 'glod') wiesc(`${o.nazwa}: ktoś odszedł z głodu`, true);
  }
}
let ost = performance.now(), odPaneli = 0, wersjaKropek = -1;
function tik(): void { partia.krok(); poTiku(); }
function poTiku(): void { kronika.krok(stan); zdarzenia(); if (partia.tiki % 4 === 0) odkrycia(); }
/** Mówi o każdym nowym miejscu i o każdej osadzie rywala, którą gracz zobaczył pierwszy raz. */
function odkrycia(): void {
  if (powtorka) return;
  const nowe: string[] = [];
  for (const l of stan.kraina.lokacje) if (!znane.has(l.id) && stan.mgla.odkryl(JA, l)) { znane.add(l.id); if (l.typ !== 'boss' && !l.pusta) nowe.push(stan.ludy.lud(l.id) ? opisLudu(stan.ludy.lud(l.id)!).nazwa[0] : opis(l).nazwa); }
  for (const o of stan.osady) if (o.gracz !== JA && !znane.has(o.id) && stan.mgla.zna(JA, o)) { znane.add(o.id); if (!cicho && stan.czas > 3) { wiesc(`Zwiad: osada rywala, ${o.nazwa}`, true); dzwiek.graj('rog', 0.35); } }
  if (nowe.length && stan.czas > 3 && !cicho) { wiesc(`Odkryte: ${nowe.join(', ')}`); dzwiek.graj('skarb', 0.22); }
}
/** Dolicza czas, który upłynął, w partii samotnej, wspólnej albo w powtórce. */
function uplynelo(dt: number): void {
  if (wspolna) {
    if (doOdbudowy) odbuduj();
    const w = wspolna; cicho = w.nadrabia;
    reszta = w.uplynelo(reszta, dt, () => {}, poTiku); cicho = false;
    return;
  }
  reszta += dt * predkosc;
  while (reszta >= TIK && stan.wygral === null) { if (powtorka) { if (!powtorka.tik()) break; poTiku(); } else tik(); reszta -= TIK; }
}
const stoi = () => stan.wygral !== null || wstep || (!wspolna && menu.otwarte);
/** Co słychać w miejscu, na które patrzy kamera. */
const wokol: Otoczenie = { biom: 0, blisko: 0, woda: 0, osada: 0, bitwa: 0, pozar: 0, noc: false, pora: [1, 0, 0, 0] };
let odUcha = 0;
function nasluchuj(dt: number): void {
  if ((odUcha -= dt) <= 0) {
    odUcha = 0.4;
    const { x, z, widok: w } = scena.jest, o = stan.osady.reduce((n, q) => Math.max(n, 1 - Math.hypot(q.x - x, q.z - z) / 26), 0);
    let woda = 0;
    for (let a = 0; a < 8; a++) for (const d of [4, 12, 20]) if (stan.teren.woda(x + Math.cos(a * 0.785) * d, z + Math.sin(a * 0.785) * d) > 0.2) woda += 0.12;
    Object.assign(wokol, { pora: stan.pory.wObrazie(), pozar: Math.min(1, stan.budynki.reduce((n, b) => n + (b.ogien && widok.widzi(b) ? slychac(b) * b.ogien : 0), 0)), biom: swiat.biomAt(Math.min(N - 1, Math.max(0, x)), Math.min(N - 1, Math.max(0, z))), blisko: Math.min(1, Math.max(0.12, 1.25 - w / 130)), woda: Math.min(1, woda), osada: Math.max(0, o), noc: scena.pora >= PORY.length - 1, bitwa: stan.wygral !== null ? 0 : Math.min(1, stan.wojna.bitwy.reduce((n, b) => n + (widok.widzi(b) ? slychac(b) : 0), 0)) });
  }
  dzwiek.klatka(dt, wokol);
}
let bylAlarm = false, odZapisu = 5, odPingu = 0, odMapki = 0, odKursora = 0, podKursorem = false;
/** Kursor i podpowiedź mówią, co stanie się po kliknięciu. */
function kursor(): void {
  if (tryb || ciag || !mysz.nad || wstep || menu.otwarte) { if (podKursorem && !tryb) $('#dymek').hidden = true; podKursorem = false; dowodzi.wskazany = 0; widok.wskazOdcinek(null, null); canvas.classList.remove('nad', 'atak'); return; }
  const o = powtorka ? { html: '', atak: false, nad: !!pod(mysz.x, mysz.y) } : dowodzi.opis(mysz.x, mysz.y);
  canvas.classList.toggle('nad', o.nad && !o.atak); canvas.classList.toggle('atak', o.atak);
  if (o.html) { podKursorem = true; dymek(o.html); } else if (podKursorem) { podKursorem = false; $('#dymek').hidden = true; }
}
function petla(t: number): void {
  // Najpierw następna klatka: jeden błąd w rysowaniu nie może zatrzymać gry na dobre
  requestAnimationFrame(petla);
  // Po wczytaniu zegar bywa o ułamek przed klatką, a czas nie może iść do tyłu
  const minelo = Math.min(2, Math.max(0, t - ost) / 1000), dt = Math.min(0.1, minelo); ost = t;
  if (buduje) return;
  const v = scena.jest.widok * 0.85 * dt, s = (...k: string[]) => (k.some((q) => klawisze.has(q)) ? 1 : 0);
  const mx = s('KeyD', 'ArrowRight') - s('KeyA', 'ArrowLeft'), my = s('KeyS', 'ArrowDown') - s('KeyW', 'ArrowUp');
  const kx = mx || (menu.otwarte ? 0 : krawedz.x), ky = my || (menu.otwarte ? 0 : krawedz.y);
  if (kx || ky) przesun(kx * v, ky * v);
  scena.cel.obrot += (s('KeyQ') - s('KeyE')) * dt * 1.3 + (wstep ? dt * 0.035 : 0);
  // Sam gracz pod oknem menu ma pauzę, we dwoje gra idzie dalej; po zakończeniu partii zostaje sama mapa
  const przed = partia.tiki, bylo = reszta;
  if (!stoi()) uplynelo(wspolna ? minelo : dt);
  zdarzenia();
  const plynie = !stoi() && (partia.tiki !== przed || reszta !== bylo);
  // Przed grą, w powtórce i po końcu partii mapa jest odkryta; w grze widać tyle, ile widzą swoi
  widok.oczy = wstep || powtorka || stan.wygral !== null ? null : JA;
  dowodzi.klatka();
  widok.klatka(plynie ? dt * (wspolna ? wspolna.wspolneTempo : predkosc) : 0, reszta, nowaMapa); nowaMapa = false;
  for (const q of widok.kraina.odglosy.splice(0)) if (!cicho) dzwiek.graj(q.co, slychac(q), strona(q));
  if (wersjaKropek !== stan.wersja) { wersjaKropek = stan.wersja; kropki(); }
  if (tryb?.typ === 'osadnicy' && stan.osady.some((o) => tryb?.typ === 'osadnicy' && o.id === tryb.osada)) { if (miejscaOsad.krok(stan, JA, tryb.osada)) miejscaOsad.rysuj(widok.swiatlo); mapka.nakladka = miejscaOsad.obrazek; } else mapka.nakladka = null;
  podglad(); podpisy(); znaki(); wskaznik(); nasluchuj(dt);
  const mapa = !wstep && !document.body.classList.contains('czysto');
  choragiewki.rysuj(stan, widok, JA, dowodzi.zaznaczone, dowodzi.wskazany, reszta, mapa);
  if (mapa && (odMapki -= dt) <= 0) { odMapki = 0.05; mapka.rysuj(stan, widok, JA, dowodzi.zaznaczone, t / 1000); }
  if ((odKursora -= dt) <= 0) { odKursora = 0.1; kursor(); }
  if ((odPaneli -= dt) <= 0) {
    odPaneli = 0.2; odswiezPanele();
    // Róg odzywa się raz, gdy zaczyna coś grozić, a nie co chwilę
    const alarm = !!document.querySelector('#alarmy p:not(.dobrze)');
    if (alarm && !bylAlarm && !stoi()) dzwiek.graj('rog', 0.7);
    bylAlarm = alarm;
    if (powtorka) tasma();
  }
  if (wspolna && (odPingu -= minelo) <= 0) { odPingu = 2; wspolna.pinguj(); }
  if ((odZapisu -= minelo) <= 0) { odZapisu = 8; zapisz(); }
  scena.poraRoku(stan.pory.wObrazie());
  scena.klatka(dt);
}
function tasma(): void {
  const p = $<HTMLInputElement>('#tasma input'), { z } = powtorka!;
  if (document.activeElement === p) return;
  p.max = String(z.tiki); p.value = String(partia.tiki); $('#tasma b').textContent = minuty(stan.czas); $('#tasma i').textContent = minuty(z.czas);
}
// Ukryta karta nie dostaje klatek, a rywal nie może przez to stać: wtedy tyka zwykły zegar
setInterval(() => { const t = performance.now(); if (t - ost < 400 || !wspolna || buduje || stoi()) return; uplynelo(Math.min(5, (t - ost) / 1000)); ost = t; if ((odPingu -= 0.25) <= 0) { odPingu = 2; wspolna?.pinguj(); } }, 250);
addEventListener('pagehide', () => { zapisz(); wspolna?.pozegnaj(); });
otworz(uklad, noweId(), 0); pora(1); guzikiDzwieku();
{ const p = swiat.starty[0], q = swiat.starty[1]; Object.assign(scena.cel, { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, widok: 150, obrot: -0.5, nachyl: 0.62 }); scena.skocz(); }
$('#laduje').hidden = true;
// Link z zaproszeniem otwiera od razu właściwe okno
if (znajdzKod(location.hash)) { const kod = location.hash; history.replaceState(null, '', location.pathname + location.search); menu.dolacz(kod); } else menu.start();
requestAnimationFrame(petla);
Object.assign(window, { gra: { scena, dzwiek, menu, dowodzi, get stan() { return stan; }, get widok() { return widok; }, get partia() { return partia; }, get wspolna() { return wspolna; }, get lacze() { return lacze; }, get ja() { return JA; }, nowaGra, wczytaj, ogladaj, rozkaz, uplynelo, pora, odcisk: () => odcisk(stan), naprzod: (sek: number) => { for (let i = 0; i < sek / TIK && stan.wygral === null; i++) tik(); }, Bot } });
