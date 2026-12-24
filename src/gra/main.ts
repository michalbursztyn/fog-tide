// Strona gry: kamera, mysz, klawisze i panele. Każde kliknięcie zamienia się w rozkaz dla Stanu,
// a powody odmowy i wszystkie liczby na ekranie pochodzą prosto z zasad.
import './style.css';
import { U } from '../mapa/material';
import { PORY, Scena } from '../mapa/scena';
import { N, NAZWY, UKLADY_GRY, stworz, type Punkt, type Swiat } from '../mapa/swiat';
import { Bot } from './bot';
import { ruszaj, zaplanuj, type Napasc } from './dowodca';
import { Dzwiek, type Otoczenie } from './dzwiek';
import { MGLA, opis, oswoi, type Oddzial, type Lokacja, type ZdarzenieTerenu } from './lokacje';
import { Kronika } from './kronika';
import { Lacze, znajdzKod } from './lacze';
import { opisLudu, type Pomoc, type Sprawa, type ZdarzenieLudu } from './ludy';
import { Menu } from './menu';
import { modelDworu } from './modele';
import './modeleOdnog';
import { BARWA_LUDU } from './modeleLudow';
import { akcja, liczba, mala, minuty, odmiana, opisLupu, osob, pasekPracy, proc, sklad, wrogow, zolnierzy } from './napisy';
import { cele, idacy, panelLokacji, skad } from './panelLokacji';
import { oCoProsza, panelLudu, pomocLudow, posel, skadPosel } from './panelLudu';
import { NIC, atak, obrona, pomoc, skadAtak, szkolenie, umocnienia, wybrane as wybraneWojsko, zabrani, zagrozenie, type Wybor } from './panelWojny';
import { czytaj, pisz, zapisana } from './pamiec';
import { Partia, Powtorka, WERSJA, odcisk, type Zapis } from './partia';
import { Samouczek, bezRak, type Widziane } from './samouczek';
import { PROMIEN_DWORU, Stan, obrotBudynku, type Budynek, type Osada, type Rozkaz, type Zdarzenie } from './stan';
import type { Probka } from './syntezator';
import { Teren, dlugosc, naDrodze } from './teren';
import { dodaj, ile, przewidz, rodzaje, type Wojsko } from './walka';
import { BARWY, Widok } from './widok';
import type { ZdarzenieWojny } from './wojna';
import { Wspolna, ZLA_WERSJA, powitanie, type Wiesc } from './wspolna';
import {
  BUDYNKI, DRZEW_NA_DRWALA, JEDNOSTKI, KIERUNKI, KIERUNKOW, KOMPANIA, KURS, MOCE, ODNOG, ODNOGI, WYKOP, odnogi, POZIOMY_OSADY, PREMIA_MLYNA_WYZEJ, PREMIA_POLA_NIZEJ, PREMIA_WARSZTATU, RODZAJE,
  SKARBOW, SKARBY, SZLAKOW, TIK, TROFEA, WIELKIE, WIEZA_BIJE, WIEZA_WYZEJ, WIEZ, ZIEMIA, ZIEMIA_Z_POPIOLEM, ZOSTAJE, type Jednostka, type Kierunek, type Odnoga, type Rodzaj,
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

type Tryb = { typ: 'buduj'; rodzaj: Rodzaj } | { typ: 'osadnicy'; osada: number };
let tryb: Tryb | null = null;
let wybrane: { typ: 'osada' | 'budynek' | 'lokacja'; id: number } | null = null;
let wyslij: Wybor = NIC;
/** Atak z kilku osad: kto daleko, rusza pierwszy, a reszta czeka na swoją porę. */
let napasc: Napasc | null = null;
let trudnosc = czytaj<number>('rywal') ?? 1;
const ZERO = { zburzone: 0, stracone: 0, bossy: 0, polegli: 0, pokonani: 0 };
let wynik = { ...ZERO }, kronika = new Kronika();
let obrot = 0, mysz = { x: 0, y: 0, nad: false };

const nastepna = () => UKLADY_GRY[(UKLADY_GRY.indexOf(uklad) + 1) % UKLADY_GRY.length];
const noweId = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (v) => v.toString(36)).join('');
/** Stawia nową, pustą partię na podanej mapie. Świeża mapa, na której nikt jeszcze nie grał, zostaje, jak jest. */
function otworz(nr: number, id: string, ja: number): void {
  JA = ja; powtorka = null; samouczek = null; napasc = null;
  if (nr !== uklad || !partia || partia.tiki || partia.rozkazy.length || partia.bot) {
    uklad = nr;
    widok?.usun();
    swiat = stworz(nr);
    scena.ustaw(swiat);
    partia = new Partia(id, nr, new Teren(swiat, scena.rozsypane.sztuki));
    widok = new Widok(scena, partia.stan);
  } else partia = Object.assign(partia, { id });
  stan = partia.stan;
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
  pisz('mapa', nr); graj(true);
}
/** Wraca do przerwanej partii: rozkazy z zapisu lecą od początku, co trwa ułamek sekundy. */
function wczytaj(z: Zapis): void {
  otworz(z.mapa, z.id, z.ja);
  const p = new Powtorka(partia, z);
  cicho = true; while (p.tik()) { kronika.krok(stan); zdarzenia(); } cicho = false;
}
function ogladaj(z: Zapis, od = 0): void {
  rozlacz(); otworz(z.mapa, z.id, z.ja);
  powtorka = new Powtorka(partia, z); predkosc = przedPauza = 2;
  if (od) przewin(od);
  graj();
}
/** Przewija powtórkę do podanego tiku. Do tyłu można tylko od początku. */
function przewin(tik: number): void {
  if (!powtorka) return;
  if (tik < partia.tiki) { const { z } = powtorka, c = { ...scena.cel }, v = predkosc; ogladaj(z, tik); predkosc = v; Object.assign(scena.cel, c); scena.skocz(); return; }
  cicho = true; while (partia.tiki < tik && powtorka.tik()) { kronika.krok(stan); zdarzenia(); } cicho = false;
  reszta = 0;
}
/** Każda zmiana mapy trwa sekundę albo dwie, więc najpierw pokazuje się napis. */
function potem(co: () => void): void {
  const n = $('#laduje'); n.hidden = false; buduje = true;
  // Zwykły zegar, a nie klatka obrazu: znajomy zwykle siedzi wtedy w komunikatorze, a karta z grą jest w tle
  setTimeout(() => { co(); n.hidden = true; buduje = false; ost = performance.now(); for (const t of listy.splice(0)) odbierz(t); }, 60);
}
let buduje = false;
const listy: string[] = [];
/** Rozkaz gracza. Sam wykonuje się od razu, ze znajomym leci do obu komputerów, a w powtórce nic już nie zmieni. */
function rozkaz(r: Rozkaz): string | null {
  const zle = powtorka ? 'To jest powtórka' : wspolna ? wspolna.rozkaz(r) : partia.rozkaz(JA, r);
  if (!zle) dzwiek.graj(r.typ === 'buduj' || r.typ === 'umocnij' || r.typ === 'ulepsz' ? 'postaw' : r.typ === 'atakuj' || r.typ === 'bij' ? 'beben' : 'klik');
  return zle;
}
/** Zapis partii, do której można wrócić, albo skończonej, którą można obejrzeć. */
function zapisz(): void {
  if (powtorka || wstep || partia.tiki < 40) return;
  const m = partia.bot ? 'sam' : 'siec';
  if (stan.wygral === null) pisz(m, partia.zapis(JA)); else { pisz(m, null); pisz('film', partia.zapis(JA)); }
}

// ───────── Gra ze znajomym ─────────
function rozlacz(): void { wspolna?.pozegnaj(); lacze?.zamknij(); lacze = null; wspolna = null; }
function podepnij(l: Lacze, gospodarz: boolean): void {
  lacze?.zamknij(); lacze = l;
  l.naTekst = (t) => { if (lacze !== l) return; if (buduje) listy.push(t); else odbierz(t); };
  l.naKoniec = (bylo) => { if (lacze !== l) return; lacze = null; if (bylo) zerwane('Połączenie przerwane', 'Gra czeka i niczego nie zgubi.'); else menu.stan('Nie udało się połączyć. Najczęściej blokuje to sieć w pracy albo w telefonie. Spróbujcie z innej sieci i z nowym zaproszeniem.', true); };
  // Gospodarz mówi, w co gramy: dalej w przerwaną partię albo w nową na następnej mapie
  l.naOtwarcie = () => { if (gospodarz) { if (wspolna && stan.wygral === null) { wspolna.podlacz((t) => l.wyslij(t)); wspolna.witaj(); graj(); } else nowaWspolna(0, true); } };
}
/** Zegar gry we dwoje zawsze rusza od zwykłego tempa. */
function nowyZegar(l: Lacze | null): void { wspolna = new Wspolna(partia, JA, (t) => l?.wyslij(t), zSieci); odbudowy = 0; predkosc = przedPauza = 1; chceRewanz = [false, false]; pisz('mapa', partia.mapa); }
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
    potem(() => { const l = lacze; if (moja) wczytaj(moja); else otworz(p.mapa, p.id, 1 - p.ja); nowyZegar(l); graj(); });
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
  sam: (t) => { trudnosc = t; pisz('rywal', t); potem(() => nowaGra(partia.tiki || partia.bot || partia.rozkazy.length ? nastepna() : uklad)); },
  samouczek: () => { trudnosc = 0; potem(() => { nowaGra(UKLADY_GRY[0]); trudnosc = czytaj<number>('rywal') ?? 1; samouczek = new Samouczek(); odswiezPanele(true); }); },
  wczytaj: (z) => potem(() => { rozlacz(); wczytaj(z); if (z.bot) { graj(); return; } nowyZegar(null); graj(); menu.zerwane('Partia ze znajomym', `Stanęła po ${minuty(stan.czas)}. Umówcie się i połączcie jeszcze raz.`); }),
  film: (z) => potem(() => ogladaj(z)),
  zapros: async () => { const q = await Lacze.zapros(); podepnij(q.lacze, true); return q.kod; },
  odpowiedz: async (o) => { const q = await Lacze.odpowiedz(o); podepnij(q.lacze, false); return q.kod; },
  przyjmij: async (o) => { await lacze?.przyjmij(o); },
  zBotem: () => { rozlacz(); partia.wpuscBota({ gracz: 1 - JA, od: partia.tiki, trudnosc: 1 }); pisz('siec', null); zapisz(); menu.zamknij(); wiesc('Rywalem dowodzi teraz bot'); },
  rewanz: () => { chceRewanz[0] = true; wspolna?.rewanz(); menu.stan('Czekam, aż rywal też się zgodzi.'); rewanz(); },
  poddaj: () => { const zle = rozkaz({ typ: 'poddaj' }); wiesc(zle ?? 'Rywal dostał prośbę o pokój', !!zle); },
  wyjdz: () => { zapisz(); rozlacz(); wstep = true; document.body.classList.add('wstep'); menu.start(); },
  dzwiek: (n) => dzwiek.graj(n),
}, () => ({ trwa: !wstep && !powtorka && stan.wygral === null, siec: !!wspolna, polaczeni: !!wspolna?.razem && !!lacze, sam: zapisana('sam'), zSieci: zapisana('siec'), film: zapisana('film'), nowicjusz: !czytaj('byl'), trudnosc }));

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
  const armia: Wojsko = {};
  for (const o of os) dodaj(armia, o.wojsko);
  const woj = ile(armia), wolni = suma((o) => o.wolni), poza = suma((o) => stan.kraina.poza(o.id).ludzie), wojPoza = suma((o) => stan.kraina.poza(o.id).wojownicy), skarby = SKARBOW.filter((k) => stan.kraina.ma(JA, k)), moce = WIELKIE.filter((k) => stan.kraina.ma(JA, k));
  wpisz($('#zasoby'), `<div title="Każdy mieszkaniec zjada 1 na minutę"><span>Żywność</span><b>${Math.floor(g.zywnosc)}</b>${znak(g.bilans.zywnosc)}</div>
    <div title="Na budynki, ulepszenia i osadników"><span>Materiały</span><b>${Math.floor(g.material)}</b>${znak(g.bilans.material)}</div>
    <div title="Wolni budują i zbierają chrust"><span>Mieszkańcy</span><b>${suma((o) => stan.mieszkancy(o))} z ${suma((o) => stan.miejsc(o))}</b><small>${odmiana(wolni, 'wolny', 'wolnych', 'wolnych')}${poza ? `, ${poza} poza osadą` : ''}</small></div>${woj + wojPoza ? `<div title="W osadach: ${sklad(armia) || 'nikt'}"><span>Wojsko</span><b>${woj + wojPoza}</b>${wojPoza ? `<small>${wojPoza} poza osadą</small>` : ''}</div>` : ''}`);
  wpisz($('#skarby'), skarby.map((k) => `<em title="${SKARBY[k].daje}">${SKARBY[k].nazwa}</em>`).join('') + moce.map((k) => `<em class="moc" title="${MOCE[k]}">${opis(stan.kraina.lokacje.find((l) => l.typ === k)!).nazwa}</em>`).join('') + g.trofea.map((k) => `<em class="moc" title="${TROFEA[k].daje}">${TROFEA[k].nazwa}</em>`).join('')
    + stan.ludy.lista.filter((l) => stan.ludy.umowa(JA, l) || l.miejsce.zaloga?.gracz === JA).map((l) => `<em class="${l.sojusznik === JA ? 'moc' : ''}" title="Na minutę: ${opisLupu(l.miejsce.zaloga ? opisLudu(l).hold : { [opisLudu(l).daje]: stan.ludy.handel(JA, l) })}">${opisLudu(l).nazwa[0]}: ${l.miejsce.zaloga ? 'hołd' : l.sojusznik === JA ? 'sojusz' : 'umowa'}</em>`).join(''));
  alarmy();
  $('#czas').textContent = minuty(stan.czas);
}

const zaIle = (q: { dlugosc: number; przeszla: number; gracz: number }) => (q.dlugosc - q.przeszla) / stan.kraina.predkosc(q.gracz);
/** Wszystko, co teraz grozi graczowi, i jego własne bitwy. Zostaje na ekranie, dopóki trwa. */
function alarmy(): void {
  if (stan.wygral !== null) { wpisz($('#alarmy'), ''); return; }
  const { kraina, wojna } = stan, out: string[] = [], pokazO = (id: number) => (stan.osady.some((o) => o.id === id) ? `<button data-o="${id}">Pokaż</button>` : `<button data-l="${id}">Pokaż</button>`);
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
  const stoja = kraina.oddzialy.filter((q) => q.gracz === JA && q.faza === 'oboz');
  if (stoja.length) out.push(oboz(stoja));
  for (const b of wojna.bitwy) if (b.kto === JA || b.na === JA) {
    const st = wojna.starcie(b.miejsce), p = st && przewidz(st), dobrze = !!p && p.wygrana === (b.kto === JA);
    out.push(`<p class="${dobrze ? 'dobrze' : ''}"><b>${wojna.nazwa(b.miejsce)}: bitwa.</b> ${dobrze ? 'Wygrywasz.' : b.kto === JA ? 'Przegrywasz, możesz się wycofać.' : 'Przegrywasz, przyślij pomoc.'} ${pokazO(b.miejsce)}</p>`);
  }
  if (kraina.oddzialy.some((q) => q.gracz !== JA && q.faza === 'oboz')) out.push('<p><b>Wojsko rywala stoi na zgliszczach.</b> Za chwilę wróci do siebie albo ruszy na kolejną osadę.</p>');
  // Kilka kolumn na tę samą osadę to jedno zagrożenie: razem liczą się ludzie, a czas mówi, kiedy dojdzie pierwsza
  const ida = new Map<string, { q: Oddzial; ilu: number; za: number }>();
  for (const q of kraina.oddzialy) {
    if (q.gracz === JA || q.faza !== 'tam' || !ile(q.wojsko)) continue;
    const o = stan.osady.find((p) => p.id === q.miejsce), l = kraina.lokacja(q.miejsce), klucz = `${q.gracz}|${q.miejsce}`, juz = ida.get(klucz);
    if (q.cel === 'atakuj' ? o?.gracz !== JA : l?.zaloga?.gracz !== JA) continue;
    if (juz) { juz.ilu += ile(q.wojsko); juz.za = Math.min(juz.za, zaIle(q)); } else ida.set(klucz, { q, ilu: ile(q.wojsko), za: zaIle(q) });
  }
  for (const { q, ilu, za } of ida.values()) out.push(`<p><b>${wojna.nazwa(q.miejsce)}: ${q.gracz === MGLA ? JEDNOSTKI[rodzaje(q.wojsko)[0]].nazwa[0] : `rywal, ${zolnierzy(ilu)}`}.</b> Dojdzie za ${minuty(za)}. ${pokazO(q.miejsce)}</p>`);
  for (const l of kraina.lokacje) if (l.typ === 'boss' && !l.pusta && l.naKogo === JA) out.push(`<p><b>${JEDNOSTKI[rodzaje(l.bestie)[0]].nazwa[0]} zbiera siły.</b> Ruszy na Ciebie za ${minuty(l.zbiera)}. ${pokazO(l.id)}</p>`);
  wpisz($('#alarmy'), out.slice(0, 4).join(''));
}

/** Zwycięskie wojsko czeka na zgliszczach: dokąd może iść dalej i z jakim skutkiem. */
function oboz(stoja: Oddzial[]): string {
  const wojsko: Wojsko = {}, p = naDrodze(stoja[0].droga, stoja[0].dlugosc);
  for (const q of stoja) dodaj(wojsko, q.wojsko);
  const cele = stan.osady.filter((o) => o.gracz !== JA).map((o) => ({ o, k: stan.daleko(o, p.x, p.z), w: stan.wojna.prognoza(JA, wojsko, o.id) })).filter((q) => Number.isFinite(q.k)).sort((a, b) => Number(!!b.w?.wygrana) - Number(!!a.w?.wygrana) || a.k - b.k).slice(0, 2);
  return `<p class="dobrze"><b>${zolnierzy(ile(wojsko))} na zgliszczach.</b> Wrócą za ${minuty(stoja[0].praca)}, chyba że pójdą dalej: ${cele.map(({ o, w }) => `<button data-dalej="${o.id}">${o.nazwa}</button> (${w?.wygrana ? `wygrasz, stracisz ${w.straty[0]}` : 'przegrasz'})`).join(', ')}. <button data-dalej="0">Wracajcie</button></p>`;
}

/** Najbliższa lokacja, która spełnia warunek i do której da się teraz kogoś wysłać. */
function wPoblizu(warunek: (l: Lokacja) => boolean): Lokacja | undefined {
  const o = stan.osadyGracza(JA)[0], dal = (l: Lokacja) => stan.daleko(o, l.x, l.z);
  return stan.kraina.lokacje.filter((l) => warunek(l) && !stan.kraina.idzie(JA, l.id) && !stan.kraina.pilnowane(JA, l)).sort((a, b) => dal(a) - dal(b))[0];
}
const pokaz = (l: Lokacja) => ` <button data-l="${l.id}">Pokaż</button>`;
/** Jedna rada naraz: najpierw to, co grozi, potem następny krok rozwoju. */
function rada(): string {
  if (tryb?.typ === 'osadnicy') return 'Kliknij miejsce na nową osadę. Obręcze pokazują dobre miejsca, ale możesz wybrać też inne.';
  if (tryb?.typ === 'buduj') return tryb.rodzaj === 'schody' ? 'Kliknij krawędź między poziomami. Schody otwierają przejście na taras, na którym da się budować.' : 'Zielone kropki: tu stanie od razu. Pomarańczowe: najpierw trzeba wejść tam schodami.';
  const g = stan.gracze[JA], os = stan.osadyGracza(JA), o = os[0], b = stan.budynki.filter((q) => stan.osada(q.osada).gracz === JA), ma = (r: Rodzaj) => b.filter((q) => q.rodzaj === r).length;
  if (g.bilans.zywnosc < 0 && g.zywnosc < 45) return g.zywnosc <= 0 ? 'Głód: ludzie odchodzą. Postaw pola albo wstrzymaj inną pracę, żeby ktoś mógł je obsadzić.' : 'Żywności ubywa. Postaw kolejne pole i zostaw na nie 3 wolnych ludzi.';
  const rece = bezRak(stan, JA);
  if (rece) return rece;
  if (ma('pole') < 2) return 'Postaw dwa pola. W niecce, niżej niż główny budynek, dają o 20% więcej.';
  // Pierwsza wyprawa uczy, że poza osadą też jest co robić
  const byloCos = stan.kraina.lokacje.some((l) => l.pusta && opis(l).rodzaj === 'znalezisko') || stan.kraina.oddzialy.some((q) => q.gracz === JA), blisko = wPoblizu((l) => l.typ === 'tulacze' && !l.pusta);
  if (!byloCos && blisko && o.wolni) return `W pobliżu koczują tułacze. Wyślij po nich 1 osobę, a do osady dołączą 3 nowe.${pokaz(blisko)}`;
  // Ludzi przybywa, a jedzenia nie: lepiej ostrzec, zanim zapasy zaczną topnieć
  if (g.bilans.zywnosc < 4 && ma('drwal') + ma('kamieniolom') && !b.some((q) => q.rodzaj === 'pole' && (q.budowa || q.pracuje < stan.rak(JA, 'pole'))) && os.some((q) => q.wolni >= stan.rak(JA, 'pole'))) return 'Nowi ludzie zjedzą całą nadwyżkę żywności. Postaw kolejne pole, masz do niego wolne ręce.';
  if (!ma('drwal') && !ma('kamieniolom')) return 'Postaw drwala tam, gdzie sięgnie dużo drzew, albo kamieniołom pod skalną ścianą.';
  const znalezisko = wPoblizu((l) => opis(l).rodzaj === 'znalezisko' && !l.pusta);
  if (stan.czas < 480 && znalezisko && o.wolni > opis(znalezisko).ludzie && !stan.kraina.oddzialy.some((q) => q.gracz === JA)) return `Masz wolne ręce, a niedaleko jest ${opis(znalezisko).nazwa.toLowerCase()}. Wyślij tam ludzi.${pokaz(znalezisko)}`;
  const ciasno = os.find((q) => stan.mieszkancy(q) >= stan.miejsc(q) - 1 && !b.some((c) => c.osada === q.id && c.rodzaj === 'chata' && c.budowa));
  const p1 = POZIOMY_OSADY[1];
  if (!o.poziom && !o.ulepsza && stan.mieszkancy(o) >= p1.ludzie) return 'Kliknij główny budynek i wybierz kierunek osady. Każdy daje co innego i inaczej wygląda.';
  if (ciasno) return `${ciasno.nazwa}: brakuje miejsca dla nowych ludzi. Postaw chatę.`;
  if (!o.poziom) return o.ulepsza ? 'Wolni ludzie rozbudowują główny budynek.' : `Rozrastaj się: do rozbudowy obozu potrzeba ${p1.ludzie} mieszkańców i ${p1.koszt} materiałów.`;
  const doGrodu = os.find((q) => q.poziom === 1 && !q.ulepsza && odnogi(q.kierunek!).some((d) => !stan.czemuNie(JA, { typ: 'ulepsz', osada: q.id, odnoga: d })));
  if (doGrodu) return `${doGrodu.nazwa} może zostać grodem. Wybierz, kim będzie: każda odnoga daje coś, czego nie ma żadna inna. <button data-o="${doGrodu.id}">Pokaż</button>`;
  const bezPrzystani = os.find((q) => q.odnoga === 'rybacy' && !b.some((c) => c.osada === q.id && c.rodzaj === 'przystan'));
  if (bezPrzystani) return `${bezPrzystani.nazwa}: postaw nad wodą przystań. Dwie osoby wyżywią z niej więcej ludzi niż trzy z pola.`;
  const lud = radaLudu(o);
  if (lud) return lud;
  const bez = os.find((q) => q.kierunek && !stan.budynkiOsady(q.id).some((c) => c.rodzaj === KIERUNKI[q.kierunek!].budynek));
  if (bez) return `${bez.nazwa}: postaw ${BUDYNKI[KIERUNKI[bez.kierunek!].budynek].nazwa.toLowerCase()}, budynek tego kierunku.${bez.kierunek === 'zywnosc' ? ' Na wyższym tarasie działa lepiej, wejdziesz tam po schodach.' : ''}`;
  if (!SKARBOW.some((k) => stan.kraina.ma(JA, k)) && !stan.kraina.lokacje.some((l) => l.zaloga?.gracz === JA) && !stan.kraina.oddzialy.some((q) => q.gracz === JA && q.cel === 'zajmij')) {
    const l = wPoblizu((q) => !!opis(q).skarb && !q.zaloga && (opis(q).rodzaj === 'ruina' || os.some((c) => c.kierunek === 'zywnosc')));
    if (l) return `Czas na pierwszy skarb. ${opis(l).nazwa}: ${SKARBY[opis(l).skarb!].daje[0].toLowerCase()}${SKARBY[opis(l).skarb!].daje.slice(1)}. Potrzeba: ${osob(opis(l).ludzie)} na stałe i ${stan.kosztOdbudowy(o, l)} materiałów.${pokaz(l)}`;
  }
  const wojna = radaWojenna(os);
  if (wojna) return wojna;
  if (os.length === 1 && !stan.wyprawy.some((w) => w.gracz === JA)) { const k = stan.kosztOsady(o); return `Druga osada: potrzeba ${k.ludzie + ZOSTAJE} mieszkańców, ${k.material} materiałów i ${k.zywnosc} żywności. Osadników wysyłasz z panelu głównego budynku.`; }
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

/** Najsilniejsza osada i to, co da się nią teraz wygrać. */
function radaWojenna(os: Osada[]): string {
  const z = [...os].sort((a, b) => ile(b.wojsko) - ile(a.wojsko))[0], moje = os.reduce((n, o) => n + stan.wojskaOsady(o), 0), miejsc = os.reduce((n, o) => n + stan.miejscWojownikow(o), 0), n = ile(z.wojsko);
  if (!moje) return `${z.nazwa}: wyszkol pierwszych żołnierzy. Bez nich nie obronisz osady ani nie zajmiesz strażnicy.`;
  const walczy = stan.kraina.oddzialy.some((q) => q.gracz === JA && ile(q.wojsko));
  if (n > 2 && !walczy) {
    const dal = (l: Lokacja) => stan.daleko(z, l.x, l.z);
    const jama = stan.kraina.lokacje.filter((l) => opis(l).rodzaj === 'legowisko' && !l.pusta && l.typ !== 'boss' && Number.isFinite(dal(l))).map((l) => ({ l, p: stan.wojna.prognoza(JA, z.wojsko, l.id) })).filter((q) => q.p?.wygrana && q.p.straty[0] <= n * 0.4).sort((a, b) => dal(a.l) - dal(b.l))[0];
    if (jama) return `${z.nazwa} ma dość wojska, żeby zdobyć: ${opis(jama.l).nazwa}. Łup: ${opisLupu(jama.l.lup)}.${stan.gracze[JA].pokonal ? '' : ' Potem możesz szkolić łowców bestii.'}${pokaz(jama.l)}`;
  }
  const bezMuru = os.find((o) => o.poziom && !o.mur && !o.umacnia);
  if (stan.czas > 420 && bezMuru && stan.gracze[JA].material > stan.kosztMuru(bezMuru)) return `${bezMuru.nazwa} nie ma jeszcze muru. Dopóki mur stoi, obrońcom nic się nie dzieje. <button data-o="${bezMuru.id}">Pokaż</button>`;
  const bezWiezy = os.find((o) => o.poziom && !stan.budynkiOsady(o.id).some((b) => b.rodzaj === 'wieza'));
  if (stan.czas > 420 && bezWiezy) return `${bezWiezy.nazwa}: postaw wieżę na najwyższym tarasie. Strzela stamtąd mocniej i pozwala szkolić łuczników.`;
  if (os.length > 1 && n > 7 && !walczy) {
    const armia: Wojsko = {};
    for (const o of os) dodaj(armia, o.wojsko);
    const cel = stan.osady.filter((o) => o.gracz !== JA).find((o) => stan.wojna.prognoza(JA, armia, o.id)?.wygrana);
    if (cel) return `Twoje wojsko z wszystkich osad wygra teraz z osadą rywala: ${cel.nazwa}. <button data-o="${cel.id}">Pokaż</button>`;
    const moc = stan.kraina.lokacje.find((l) => opis(l).moc && !l.zaloga && !stan.kraina.pilnowane(JA, l));
    if (moc && !WIELKIE.some((k) => stan.kraina.ma(JA, k))) return `${opis(moc).nazwa}: ${mala(MOCE[opis(moc).moc!])}. Zajęcie obudzi bossa, więc najpierw się przygotuj.${pokaz(moc)}`;
  }
  return miejsc > moje && os.length > 1 && stan.czas > 600 ? `Masz miejsce na ${zolnierzy(miejsc - moje)} więcej. Żeby wygrać, trzeba zburzyć wszystkie osady rywala.` : '';
}

// ───────── Pasek budowy ─────────
/** Budynek zawsze należy do najbliższej własnej osady, więc nie trzeba jej wcześniej wybierać. */
function osadaDla(p: Punkt): Osada { return stan.osadyGracza(JA).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; }
const KOLEJ: Rodzaj[] = ['chata', 'pole', 'drwal', 'kamieniolom', 'schody', 'wieza', 'mlyn', 'warsztat', 'koszary', 'targ', 'przystan'];
const KLAWISZ = (r: Rodzaj): string => '1234567890P'[KOLEJ.indexOf(r)];
if (KOLEJ.length !== RODZAJE.length) throw new Error('Pasek budowy nie zna wszystkich budynków');
function pasek(): void {
  if (!stan.osadyGracza(JA).length) { wpisz($('#budowa'), ''); return; }
  const o = osadaDla(scena.cel), g = stan.gracze[JA], kierunki = new Set(stan.osadyGracza(JA).map((q) => q.kierunek)), odn = new Set(stan.osadyGracza(JA).map((q) => q.odnoga));
  wpisz($('#budowa'), KOLEJ.filter((r) => (!BUDYNKI[r].kierunek || kierunki.has(BUDYNKI[r].kierunek!)) && (!BUDYNKI[r].odnoga || odn.has(BUDYNKI[r].odnoga!))).map((r) => {
    const op = BUDYNKI[r], k = stan.kosztBudynku(o, r), zly = op.kierunek && o.kierunek !== op.kierunek ? 'inny kierunek' : op.odnoga && o.odnoga !== op.odnoga ? `gród: ${ODNOGI[op.odnoga].nazwa}` : r === 'wieza' && !WIEZ[o.poziom] ? 'od poziomu Osada' : '', nie = zly || g.material < k;
    return `<button data-r="${r}" class="${tryb?.typ === 'buduj' && tryb.rodzaj === r ? 'on' : ''} ${nie ? 'nie' : ''} ${op.kierunek || op.odnoga ? 'inny' : ''}">${op.nazwa}<kbd>${KLAWISZ(r)}</kbd><small>${zly || `${k} mat.${op.ludzie ? `, ${stan.rak(JA, r)} os.` : ''}`}</small></button>`;
  }).join(''));
}
function opisBudynku(r: Rodzaj): string {
  const op = BUDYNKI[r], ile = Stan.zMinuty(r);
  return `<b>${op.nazwa}</b><p>${op.opis}${ile ? ` Pełna praca: ${ile} na minutę.` : ''}${op.ludzie ? ` Do pracy: ${osob(stan.rak(JA, r))}.` : ''}${op.kierunek ? ` Tylko w osadzie o kierunku ${KIERUNKI[op.kierunek].nazwa}.` : ''}${op.odnoga ? ` Tylko w grodzie z odnogą ${ODNOGI[op.odnoga].nazwa}.` : ''}</p>`;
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
    return h + akcja('handluj', 'Najmij kompanię', `${sklad(KOMPANIA.wojsko)}, od razu gotowi do walki. Koszt: ${KOMPANIA.material} materiałów i ${KOMPANIA.zywnosc} żywności.`, r('kompania'), 'data-co="kompania"');
  }
  return `${h}<p>${ODNOGI[q].daje}.</p>`;
}
function panelOsady(o: Osada): string {
  const p = POZIOMY_OSADY[o.poziom], nast = POZIOMY_OSADY[o.poziom + 1], k = o.kierunek ? KIERUNKI[o.kierunek] : null, moja = o.gracz === JA;
  let h = `<button class="x" data-a="zamknij" aria-label="Zamknij">×</button><h2>${o.nazwa}</h2><p>${nazwaDworu(o)}, poziom ${o.poziom + 1} z 3${k ? `, kierunek ${k.nazwa}` : ''}. ${NAZWY[o.biom]}.${moja ? '' : ' Osada rywala.'}</p>`;
  if (!moja) return h + atak(stan, JA, o, wyslij, napasc?.cel === o.id ? napasc : undefined) + pomocLudow(stan, JA, o);
  h += zagrozenie(stan, o, wyslij) + pomocLudow(stan, JA, o);
  const poza = stan.kraina.poza(o.id), przybedzie = stan.mieszkancy(o) >= stan.miejsc(o) ? 'brak miejsca' : `za ${Math.ceil(o.przybedzie)} s`;
  // Przy wyborze kierunku liczby idą w jedną linię, żeby wszystkie możliwości były widoczne naraz
  if (nast && !o.ulepsza && (!o.kierunek || stan.mieszkancy(o) >= nast.ludzie)) h += `<p>Mieszkańcy: <b>${stan.mieszkancy(o)} z ${stan.miejsc(o)}</b>, bez pracy <b>${o.wolni}</b>, następny: <b>${przybedzie}</b>.</p>`;
  else h += `<dl><dt>Mieszkańcy</dt><dd>${stan.mieszkancy(o)} z ${stan.miejsc(o)}</dd><dt>Bez pracy</dt><dd>${o.wolni}</dd>${poza.ludzie + poza.wojownicy ? `<dt>Poza osadą</dt><dd>${[poza.ludzie && osob(poza.ludzie), poza.wojownicy && zolnierzy(poza.wojownicy)].filter(Boolean).join(', ')}</dd>` : ''}<dt>Następny przybędzie</dt><dd>${przybedzie}</dd>${o.poziom ? obrona(stan, o) : ''}</dl>`;
  if (k) h += `<p><b>${k.daje[o.poziom - 1]}.</b> ${k.stale}</p>`;
  if (o.odnoga) h += odnogaGrodu(o);
  if (o.ulepsza) {
    h += `<h3>Rozbudowa: ${o.ulepsza.odnoga ? ODNOGI[o.ulepsza.odnoga].dwor : KIERUNKI[o.ulepsza.kierunek].dwor}</h3>${pasekPracy(1 - o.ulepsza.praca / o.ulepsza.razem)}<p>Budują wolni mieszkańcy. Im więcej ich jest, tym szybciej.</p>`;
  } else if (nast && !o.kierunek) {
    const zle = stan.czemuNie(JA, { typ: 'ulepsz', osada: o.id, kierunek: 'zywnosc' });
    h += `<h3>Wybierz kierunek</h3><p>Koszt: ${stan.kosztUlepszenia(o)} materiałów, potrzeba ${nast.ludzie} mieszkańców. ${zle ? `<span class="minus">${zle}.</span>` : 'Wybór jest na stałe, ale każda osada wybiera osobno.'}</p>`;
    h += KIERUNKOW.map((q) => akcja('ulepsz', `${KIERUNKI[q].nazwa}: ${KIERUNKI[q].dwor}`, `${KIERUNKI[q].daje[0]}. ${KIERUNKI[q].stale} ${BUDYNKI[KIERUNKI[q].budynek].nazwa}: ${BUDYNKI[KIERUNKI[q].budynek].opis[0].toLowerCase()}${BUDYNKI[KIERUNKI[q].budynek].opis.slice(1)}`, null, `data-k="${q}"`)).join('');
  } else if (nast) {
    // Oba grody kosztują tyle samo, więc wspólny powód odmowy wystarczy napisać raz
    const dwie = odnogi(o.kierunek!), zle = dwie.map((q) => stan.czemuNie(JA, { typ: 'ulepsz', osada: o.id, odnoga: q })), wspolny = zle[0] === zle[1] ? zle[0] : null;
    h += `<h3>Rozbuduj w gród i wybierz odnogę</h3><p>Koszt: ${stan.kosztUlepszenia(o)} materiałów, potrzeba ${nast.ludzie} mieszkańców. ${k!.daje[1]}. Chaty mieszczą ${nast.chata} osób zamiast ${p.chata}. ${wspolny ? `<span class="minus">${wspolny}.</span>` : 'Wybór jest na stałe.'}</p>`;
    h += dwie.map((q, i) => akcja('ulepsz', ODNOGI[q].nazwa, `${ODNOGI[q].daje}.<span class="tu"> ${tuOdnoga(o, q)}</span>`, wspolny ? null : zle[i], `data-q="${q}"`)).join('');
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
  let h = `<button class="x" data-a="zamknij" aria-label="Zamknij">×</button><h2>${op.nazwa}</h2><p>${o.nazwa}${moj ? '' : ', osada rywala'}. ${op.opis}</p>`;
  if (b.budowa) h += `${pasekPracy(1 - b.budowa / op.praca)}<p>${o.wolni ? `Budują wolni mieszkańcy: ${o.wolni}.` : 'Nikt nie jest wolny, więc budowa idzie bardzo powoli.'}</p>`;
  else if (op.ludzie) {
    const q = stan.ocena(o, b.rodzaj, b.x, b.z, b.id), ile = Stan.zMinuty(b.rodzaj);
    h += `<dl><dt>Pracuje</dt><dd>${b.pracuje} z ${stan.rak(o.gracz, b.rodzaj)}</dd>${ile ? `<dt>Daje na minutę</dt><dd>${(ile * b.wydajnosc).toFixed(1).replace('.', ',')}</dd>` : ''}${powody(o, b.rodzaj, b, q)}</dl>`;
    if (!b.wstrzymany && b.pracuje < stan.rak(o.gracz, b.rodzaj)) h += '<p class="minus">Brakuje ludzi do pracy.</p>';
  }
  if (!moj) return h;
  if (!b.budowa && op.ludzie) h += akcja('wstrzymaj', b.wstrzymany ? 'Wznów pracę' : 'Wstrzymaj pracę', b.wstrzymany ? 'Ludzie wrócą do pracy, jeśli są wolni.' : 'Ludzie stąd zajmą się czym innym.', null);
  return h + akcja('rozbierz', b.budowa ? 'Przerwij budowę' : 'Rozbierz', b.budowa ? 'Oddaje cały koszt.' : 'Oddaje połowę kosztu.', stan.czemuNie(JA, { typ: 'rozbierz', budynek: b.id }));
}
/** Z czego bierze się wydajność: ziemia, drzewa, wysokość, młyn i warsztat. */
function powody(o: Osada, r: Rodzaj, p: Punkt, q: ReturnType<Stan['ocena']>): string {
  const z = ZIEMIA[swiat.biomAt(p.x, p.z)], w: [string, string][] = [];
  if (r === 'pole') { const popiol = stan.kraina.ma(o.gracz, 'popiol') && z.pole < ZIEMIA_Z_POPIOLEM; w.push([popiol ? 'Ziemia z popiołem' : 'Ziemia', proc(popiol ? ZIEMIA_Z_POPIOLEM : z.pole)]); if (q.nizej) w.push(['Niżej niż główny budynek', `+${proc(PREMIA_POLA_NIZEJ)}`]); if (q.premia) w.push([q.premia > PREMIA_WARSZTATU ? 'Młyn na wzniesieniu' : 'Młyn w zasięgu', `+${proc(q.premia)}`]); }
  if (r === 'drwal') w.push(['Drzewa w zasięgu', `${Math.floor(q.drzew)} z ${DRZEW_NA_DRWALA}`]);
  if (r === 'kamieniolom') { w.push(['Skała', proc(z.skala)]); if (q.dzieli) w.push(['Dzieli skałę z innym kamieniołomem', proc(1 / (1 + q.dzieli))]); }
  if ((r === 'drwal' || r === 'kamieniolom') && q.premia) w.push(['Warsztat w zasięgu', `+${proc(q.premia)}`]);
  if (r === 'przystan') w.push(q.dzieli ? ['Dzieli ryby z innymi przystaniami', proc(1 / (1 + q.dzieli))] : ['Ryby', 'cała zatoka dla siebie']);
  if (r === 'mlyn') w.push([stan.wyzej(o, p.x, p.z) > 0 ? 'Stoi wyżej niż główny budynek' : 'Stoi nisko', `pola +${proc(stan.wyzej(o, p.x, p.z) > 0 ? PREMIA_MLYNA_WYZEJ : PREMIA_WARSZTATU)}`]);
  if (r === 'wieza') { const wyzej = stan.wyzej(o, p.x, p.z) > 0; w.push(['Strzela z siłą', liczba(WIEZA_BIJE * (wyzej ? WIEZA_WYZEJ : 1))], wyzej ? ['Wyżej niż główny budynek', `+${proc(WIEZA_WYZEJ - 1)}`] : ['Na wyższym tarasie miałaby', liczba(WIEZA_BIJE * WIEZA_WYZEJ)]); }
  if (r === 'targ') w.push(['Szlaki', `${stan.szlaki.filter((s) => s.z === o.id).length} z ${SZLAKOW[Math.max(0, o.poziom - 1)]}`]);
  return w.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}
function panel(): void {
  const el = $('#panel');
  const o = wybrane?.typ === 'osada' ? stan.osady.find((q) => q.id === wybrane!.id) : undefined, b = wybrane?.typ === 'budynek' ? stan.budynek(wybrane.id) : undefined;
  const l = wybrane?.typ === 'lokacja' ? stan.kraina.lokacja(wybrane.id) : undefined;
  el.hidden = !o && !b && !l;
  if (!el.hidden) wpisz(el, o ? panelOsady(o) : b ? panelBudynku(b) : opis(l!).rodzaj === 'lud' ? panelLudu(stan, JA, l!, wyslij) : panelLokacji(stan, JA, l!, wyslij));
}
function listaOsad(): void {
  const os = stan.osadyGracza(JA);
  wpisz($('#osady'), os.length < 2 ? '' : os.map((o) => `<button data-o="${o.id}">${o.nazwa}<small>${o.odnoga ? ODNOGI[o.odnoga].nazwa : o.kierunek ? KIERUNKI[o.kierunek].nazwa : 'Obóz'}, ${stan.mieszkancy(o)} os.${ile(o.wojsko) ? `, ${ile(o.wojsko)} woj.` : ''}</small></button>`).join(''));
}
/** Podpisy osad, gdy widok jest na tyle daleki, że budynków prawie nie widać. */
function podpisy(): void {
  const el = $('#podpisy'), daleko = scena.jest.widok > 95;
  el.hidden = !daleko;
  if (!daleko) return;
  wpisz(el, stan.osady.map((o) => `<span style="--k:${BARWY[o.gracz]}">${o.nazwa}</span>`).join(''));
  stan.osady.forEach((o, i) => {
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
  stado: '<path d="M2.500 2c0 2.600 1 3.700 2.600 3.800h3.800C10.500 5.700 11.500 4.600 11.500 2M4.700 5.900l.8 4.300L7 12.200l1.500-2 .8-4.300"/>',
};
const barwaZnaku = (l: Lokacja): string => { const lud = stan.ludy.lud(l.id), g = l.zaloga?.gracz ?? lud?.sojusznik; return g !== undefined && g !== null ? BARWY[g] : lud ? BARWA_LUDU[lud.typ] : ''; };
/** Ruiny po złupionym ludzie zostają na mapie, dopóki ktoś się na nich nie osiedli. */
const ruiny = (l: Lokacja) => l.pusta && !!stan.ludy.lud(l.id) && !stan.osady.some((o) => stan.ludy.ruiny(o)?.miejsce === l);
const zyje = (l: Lokacja) => (l.pusta ? ruiny(l) : opis(l).rodzaj !== 'stado' || l.sztuk > 0);
/** Znaki nad lokacjami, żeby było je widać z każdej odległości; kolor obwódki mówi, kto trzyma to miejsce. */
function znaki(): void {
  const el = $('#znaki'), { wojna, kraina } = stan, svg = (k: keyof typeof ZNAKI) => `<svg viewBox="0 0 14 14">${ZNAKI[k]}</svg>`;
  const lista: { x: number; z: number; h: number; html: string }[] = kraina.lokacje.filter(zyje).map((l) => {
    const op = opis(l), bije = wojna.bitwa(l.id), bossem = l.typ === 'boss';
    return { x: l.x, z: l.z, h: { ruina: 6.5, wielkie: 5.5, legowisko: bossem ? 10 : 5, znalezisko: 3.6, stado: 3.6, lud: 8 }[op.rodzaj], html: `<button data-l="${l.id}" title="${bossem ? JEDNOSTKI[rodzaje(l.bestie)[0]].nazwa[0] : l.pusta ? `Ruiny osady ${op.rodzaj === 'lud' ? opisLudu(stan.ludy.lud(l.id)!).nazwa[1] : ''}` : op.nazwa}${stan.ludy.lud(l.id)?.prosba ? ', mają prośbę' : ''}" class="${op.rodzaj} ${bossem ? 'boss' : ''} ${bije ? 'bitwa' : ''} ${l.zaloga || op.rodzaj === 'lud' ? 'trzyma' : ''} ${kraina.idzie(JA, l.id) ? 'ida' : ''} ${stan.ludy.lud(l.id)?.prosba ? 'prosi' : ''}" style="--k:${barwaZnaku(l)}">${svg(bije ? 'bitwa' : op.rodzaj)}</button>` };
  });
  for (const b of wojna.bitwy) { const o = stan.osady.find((q) => q.id === b.miejsce); if (o) lista.push({ x: o.x, z: o.z, h: 11, html: `<button data-o="${o.id}" title="Bitwa: ${o.nazwa}" class="bitwa">${svg('bitwa')}</button>` }); }
  // Wojsko w marszu na osadę niesie znak ze sobą
  for (const q of kraina.oddzialy) if (q.cel === 'atakuj' && q.faza === 'tam') { const p = naDrodze(q.droga, q.przeszla); lista.push({ ...p, h: q.gracz === MGLA ? 10 : 5, html: `<button data-o="${q.miejsce}" title="Idzie na: ${wojna.nazwa(q.miejsce)}" class="trzyma marsz" style="--k:${BARWY[q.gracz] ?? '#d9d2c0'}">${svg('bitwa')}</button>` }); }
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
function wybierzOsade(id: number, idz: boolean): void {
  const o = stan.osady.find((q) => q.id === id);
  if (!o) return;
  if (idz) { idzDo(o); if (scena.cel.widok > 110) scena.cel.widok = 80; }
  tryb = null; canvas.classList.remove('stawia');
  wybrane = { typ: 'osada', id }; wyslij = NIC;
  odswiezPanele(true);
}
let wersjaPodgladu = '', radaDo = 0;
function odswiezPanele(wszystko = false): void {
  zasoby(); pasek(); panel(); listaOsad();
  // Rada liczy prognozy bitew, więc wystarczy raz na sekundę
  if (wszystko || performance.now() > radaDo) { radaDo = performance.now() + 1000; if (!samouczek) wpisz($('#dalej'), stan.wygral === null && !powtorka && stan.osadyGracza(JA).length ? rada() : ''); }
  if (samouczek) uczen();
  if (wszystko) { wersjaPodgladu = ''; kropki(); }
  document.querySelectorAll<HTMLElement>('[data-t]').forEach((b) => b.classList.toggle('on', Number(b.dataset.t) === predkosc));
}

const widziane = (): Widziane => ({ stan, ja: JA, cel: scena.cel, tryb: tryb?.typ === 'buduj' ? tryb.rodzaj : tryb?.typ ?? null, wybrane, predkosc });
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
  let x = -99, y = -99;
  if (typeof w === 'string') { const r = document.querySelector<HTMLElement>(w)?.getBoundingClientRect(); if (r?.width) { x = r.left + r.width / 2; y = r.top; } } else if (w) { const e = scena.naEkranie(w.x, stan.teren.podNogami(w.x, w.z) + w.h, w.z); x = e.x; y = e.y; }
  el.hidden = x < 0 || x > innerWidth || y < 0 || y > innerHeight + 30;
  // Przy górnej krawędzi strzałka pokazuje od dołu
  if (!el.hidden) { const dol = y < 44; el.classList.toggle('dol', dol); el.style.transform = `translate(${Math.round(x)}px, ${Math.round(dol ? y + 34 : Math.min(y, innerHeight - 12))}px)`; }
}

// ───────── Podgląd na mapie ─────────
let nadKierunkiem: Kierunek | null = null, nadOdnoga: Odnoga | null = null, dworPodmieniony = 0;
function kropki(): void {
  if (tryb?.typ !== 'buduj') {
    // Zaznaczona lokacja pokazuje drogę, którą pójdą ludzie
    const obca = wybrane?.typ === 'osada' ? stan.osady.find((o) => o.id === wybrane!.id && o.gracz !== JA) : undefined, z = obca && (skadAtak(stan, JA, wyslij) ?? stan.osadyGracza(JA)[0]);
    if (z) { widok.pokazDroge(stan.kraina.droga(z, obca!).droga); return; }
    const l = wybrane?.typ === 'lokacja' ? stan.kraina.lokacja(wybrane.id) : undefined, co = l && l.zaloga?.gracz !== JA && stan.osadyGracza(JA).length ? cele(l) : [];
    if (!l || !co.length) { widok.pokazMiejsca(null, null); return; }
    widok.pokazDroge(stan.drogaZ(skad(stan, JA, l, co[co.length - 1], wyslij), l.x, l.z));
    return;
  }
  const o = osadaDla(scena.cel);
  widok.pokazMiejsca(o, tryb.rodzaj, POZIOMY_OSADY[o.poziom].teren);
}
/** Rysuje zaznaczenie, stawiany budynek albo cel osadników i podpis przy kursorze. */
function podglad(): void {
  const p = mysz.nad && tryb ? scena.punkt(mysz.x, mysz.y) : null;
  const klucz = JSON.stringify([tryb, wybrane, nadKierunkiem, nadOdnoga, stan.wersja, obrot, p && [Math.round(p.x * 4), Math.round(p.z * 4)], Math.floor(stan.gracze[JA].material / 5)]);
  if (klucz === wersjaPodgladu) { if (!$('#dymek').hidden && tryb) dymekPrzyMyszy(); return; }
  wersjaPodgladu = klucz;
  widok.czyscPodglad();
  if (dworPodmieniony) { const o = stan.osady.find((q) => q.id === dworPodmieniony); if (o) widok.podgladDworu(o, null); dworPodmieniony = 0; }
  if (!tryb) {
    $('#dymek').hidden = true;
    if (wybrane?.typ === 'osada') {
      const o = stan.osady.find((q) => q.id === wybrane!.id);
      if (o) { widok.zaznacz(o.x, o.z, PROMIEN_DWORU[o.poziom] + 1.2, o.gracz === JA ? POZIOMY_OSADY[o.poziom].teren : 0); if (nadKierunkiem || nadOdnoga) { widok.podgladDworu(o, nadOdnoga ?? modelDworu(nadKierunkiem, 1), nadOdnoga ? 2 : 1); dworPodmieniony = o.id; } }
    } else if (wybrane?.typ === 'lokacja') { const l = stan.kraina.lokacja(wybrane.id)!; if (zyje(l)) widok.zaznacz(l.x, l.z, opis(l).r + 0.8, l.typ === 'straznica' ? stan.kraina.zasieg(l) : 0); else { wybrane = null; odswiezPanele(true); }
    } else if (wybrane) { const b = stan.budynek(wybrane.id); if (b) widok.zaznacz(b.x, b.z, BUDYNKI[b.rodzaj].r + 0.6, b.rodzaj === 'kamieniolom' ? 0 : BUDYNKI[b.rodzaj].zasieg); else wybrane = null; }
    return;
  }
  if (tryb.typ === 'osadnicy') {
    const o = stan.osada(tryb.osada);
    for (const t of [...swiat.osady, ...stan.ludy.podOsade()]) if (!stan.czemuNieOsada(JA, t.x, t.z)) widok.cel(t.x, t.z, 9, 'mozliwy');
    if (!p) { $('#dymek').hidden = true; return; }
    const zle = stan.czemuNie(JA, { typ: 'osadnicy', osada: o.id, x: p.x, z: p.z }), z = ZIEMIA[swiat.biomAt(p.x, p.z)], e = stan.eskorta(o, p.x, p.z);
    widok.cel(p.x, p.z, 7, zle ? 'nie' : 'tak');
    const czas = Number.isFinite(e) ? dlugosc(stan.drogaZ(o, p.x, p.z)) / stan.kraina.predkosc(JA) : 0, pasuja = ODNOG.filter((q) => ODNOGI[q].biomy.includes(swiat.biomAt(p.x, p.z)));
    dymek(`<b>${NAZWY[swiat.biomAt(p.x, p.z)]}</b><p>Pola ${proc(z.pole)}, kamieniołomy ${proc(z.skala)}.${czas ? ` Droga: ${minuty(czas)}.` : ''}${e && Number.isFinite(e) ? ` Eskorta: ${e}.` : ''}${pasuja.length ? ` Tu najlepiej radzą sobie: ${pasuja.map((q) => mala(ODNOGI[q].nazwa)).join(', ')}.` : ''}${stan.ludy.ruiny(p) ? ` Ruiny: wystarczy ${stan.kosztOsady(o, p).material} materiałów.` : ''}</p>${zle ? `<span class="minus">${zle}</span>` : '<span class="plus">Kliknij, żeby założyć tu osadę</span>'}`);
    return;
  }
  if (!p) { $('#dymek').hidden = true; return; }
  const o = osadaDla(p), r = tryb.rodzaj, kat = obrot + obrotBudynku(stan, o, r, p), zle = stan.czemuNie(JA, { typ: 'buduj', osada: o.id, rodzaj: r, x: p.x, z: p.z, obrot: kat });
  widok.podgladBudynku(o, r, p.x, p.z, kat, !zle);
  const miejsce = stan.czemuNieTu(o, r, p.x, p.z), q = stan.ocena(o, r, p.x, p.z), ile = Stan.zMinuty(r);
  dymek(miejsce ? `<span class="minus">${miejsce}</span>` : `<b>${BUDYNKI[r].nazwa}${ile ? `: ${(ile * q.ile).toFixed(1).replace('.', ',')} na minutę` : ''}</b><dl>${powody(o, r, p, q).replace(/<dt>/g, '<p>').replace(/<\/dt><dd>/g, ': ').replace(/<\/dd>/g, '</p>')}</dl>${zle ? `<span class="minus">${zle}</span>` : ''}`);
}
function dymek(html: string): void { const d = $('#dymek'); d.hidden = false; wpisz(d, html); dymekPrzyMyszy(); }
function dymekPrzyMyszy(): void {
  const d = $('#dymek'), r = d.getBoundingClientRect();
  d.style.left = `${Math.min(innerWidth - r.width - 8, mysz.x + 20)}px`;
  d.style.top = `${mysz.y + 18 + r.height > innerHeight - 100 ? mysz.y - r.height - 14 : mysz.y + 18}px`;
}

// ───────── Rozkazy z ekranu ─────────
function ustawTryb(t: Tryb | null): void {
  tryb = t; obrot = 0;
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
  for (const o of stan.osady) spr(o, PROMIEN_DWORU[o.poziom] * 0.95, 2.4, { typ: 'osada', id: o.id });
  for (const l of stan.kraina.lokacje) if (zyje(l)) spr(l, opis(l).r, 1.4, { typ: 'lokacja', id: l.id });
  for (const b of stan.budynki) spr(b, BUDYNKI[b.rodzaj].r + 0.3, b.rodzaj === 'pole' ? 0.3 : 1.4, { typ: 'budynek', id: b.id });
  return best;
}
function klik(x: number, y: number, wiele: boolean): void {
  if (!tryb) { const co = pod(x, y); if (co?.typ === 'lokacja') wybierzLokacje(co.id, false); else if (co?.typ === 'osada') wybierzOsade(co.id, false); else { wybrane = co; odswiezPanele(true); } return; }
  const p = scena.punkt(x, y);
  if (!p) return;
  if (tryb.typ === 'osadnicy') {
    const zle = rozkaz({ typ: 'osadnicy', osada: tryb.osada, x: p.x, z: p.z });
    if (zle) wiesc(zle, true); else ustawTryb(null);
    return;
  }
  const o = osadaDla(p), zle = rozkaz({ typ: 'buduj', osada: o.id, rodzaj: tryb.rodzaj, x: p.x, z: p.z, obrot: obrot + obrotBudynku(stan, o, tryb.rodzaj, p) });
  if (zle) { wiesc(zle, true); return; }
  if (wiele) odswiezPanele(true); else ustawTryb(null);
}
function wybierzBudynek(r: Rodzaj): void {
  if (!stan.osadyGracza(JA).length) return;
  if (tryb?.typ === 'buduj' && tryb.rodzaj === r) { ustawTryb(null); return; }
  const op = BUDYNKI[r];
  if (op.odnoga && !stan.osadyGracza(JA).some((o) => o.odnoga === op.odnoga)) { wiesc(`${op.nazwa} wymaga grodu z odnogą ${ODNOGI[op.odnoga].nazwa}`, true); return; }
  if (op.kierunek && !stan.osadyGracza(JA).some((o) => o.kierunek === op.kierunek)) { wiesc(`${op.nazwa} wymaga osady o kierunku ${KIERUNKI[op.kierunek].nazwa}`, true); return; }
  ustawTryb({ typ: 'buduj', rodzaj: r });
}
function idzDo(p: Punkt): void { Object.assign(scena.cel, { x: p.x, z: p.z }); }

for (const gdzie of ['#znaki', '#dalej', '#alarmy']) $(gdzie).addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-l],[data-o]'); if (!b) return; if (b.dataset.l) wybierzLokacje(Number(b.dataset.l), gdzie !== '#znaki'); else wybierzOsade(Number(b.dataset.o), gdzie !== '#znaki'); b.blur(); });
$('#dalej').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-samouczek]'); if (!b) return; samouczek?.zakoncz(); dzwiek.graj('klik'); odswiezPanele(true); });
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
$('#panel').addEventListener('pointerover', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k],[data-q]'); nadKierunkiem = (b?.dataset.k as Kierunek) ?? null; nadOdnoga = (b?.dataset.q as Odnoga) ?? null; });
$('#panel').addEventListener('pointerleave', () => { nadKierunkiem = null; nadOdnoga = null; });
$('#alarmy').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-dalej],[data-pokoj],[data-siec]');
  if (!b) return;
  if (b.dataset.siec) { menu.zerwane('Nie ma połączenia', 'Gra czeka i niczego nie zgubi.'); return; }
  if (b.dataset.pokoj) rozkaz({ typ: 'przyjmij', zgoda: b.dataset.pokoj === '1' });
  else for (const q of stan.kraina.oddzialy.filter((p) => p.gracz === JA && p.faza === 'oboz')) { const zle = rozkaz(Number(b.dataset.dalej) ? { typ: 'dalej', oddzial: q.id, cel: Number(b.dataset.dalej) } : { typ: 'zawroc', oddzial: q.id }); if (zle) wiesc(zle, true); }
  odswiezPanele(true);
});
/** Kto poszedłby teraz z otwartego panelu; od tego składu liczą się przyciski „+” i „−”. */
function idzieTeraz(): { z: Osada; idzie: Wojsko } | null {
  if (!stan.osadyGracza(JA).length) return null;
  if (wybrane?.typ === 'lokacja') { const l = stan.kraina.lokacja(wybrane.id)!, co = cele(l), cel = co[co.length - 1], z = skad(stan, JA, l, cel, wyslij); return { z, idzie: idacy(stan, z, l, cel, wyslij) }; }
  const o = stan.osady.find((q) => q.id === wybrane?.id);
  if (!o) return null;
  if (o.gracz === JA) return pomoc(stan, o, wyslij);
  const z = skadAtak(stan, JA, wyslij);
  return z && { z, idzie: wybraneWojsko(z, wyslij, z.wojsko) };
}
/** Wybór wojska działa tak samo w każdym panelu. Zwraca `true`, gdy przycisk do niego należał. */
function wyborWojska(b: HTMLElement): boolean {
  const n = Number(b.dataset.n), a = b.dataset.a;
  if (a === 'skad') { wyslij = { ...wyslij, osada: n, wojsko: null }; return true; }
  if (a === 'wojna') { wyslij = { ...NIC, wojna: !wyslij.wojna }; return true; }
  if (a === 'zlud') { const l = wyslij.ludy ?? []; wyslij = { ...wyslij, ludy: l.includes(n) ? l.filter((q) => q !== n) : [...l, n] }; return true; }
  if (a !== 'wojsko' && a !== 'wszyscy' && a !== 'nikt') return false;
  const t = idzieTeraz();
  if (t) wyslij = { ...wyslij, osada: t.z.id, wojsko: a === 'wszyscy' ? { ...t.z.wojsko } : a === 'nikt' ? {} : { ...t.idzie, [b.dataset.j as Jednostka]: n } };
  return true;
}
function wojenne(a: string, cel: Osada, b: HTMLElement): string | null {
  if (a === 'wesprzyj') { const p = pomoc(stan, cel, wyslij); return p && rozkaz({ typ: 'wesprzyj', osada: p.z.id, cel: cel.id, wojsko: p.idzie }); }
  if (a === 'popros') return rozkaz({ typ: 'popros', lokacja: Number(b.dataset.n), co: b.dataset.co as Pomoc, cel: cel.id });
  if (a === 'umocnij') return rozkaz({ typ: 'umocnij', osada: cel.id });
  if (a === 'szkol') return rozkaz({ typ: 'szkol', osada: cel.id, jednostka: b.dataset.j as Jednostka });
  if (a === 'atakuj') {
    const t = idzieTeraz(), ludy = zabrani(stan, JA, cel, wyslij);
    if (t && !ludy.length) return rozkaz({ typ: 'atakuj', osada: t.z.id, cel: cel.id, wojsko: t.idzie });
    const n = zaplanuj(stan, t ? [t.z] : stan.osadyGracza(JA).filter((o) => ile(o.wojsko)), cel, ludy);
    if (t) n.oddzialy.find((q) => q.skad === t.z.id)!.wojsko = t.idzie;
    napasc = ruszaj(stan, JA, n, rozkaz) ? n : null;
    return null;
  }
  // Odwołanie i odwrót: kto już wyszedł, ten zawraca
  if (a === 'odwolaj') napasc = null;
  if (a === 'odwolaj' || a === 'odwrot') for (const q of stan.kraina.oddzialy.filter((p) => p.gracz === JA && p.miejsce === cel.id && p.cel === 'atakuj' && p.faza !== 'powrot')) rozkaz({ typ: 'zawroc', oddzial: q.id });
  return null;
}
$('#panel').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-a]');
  if (!b || b.disabled || !wybrane) return;
  const { id } = wybrane, a = b.dataset.a;
  let zle: string | null = null;
  const l = wybrane.typ === 'lokacja' ? stan.kraina.lokacja(id) : undefined;
  if (a === 'zamknij') { wybrane = null; odswiezPanele(true); return; }
  if (wyborWojska(b)) { odswiezPanele(true); return; }
  if (l) {
    const n = Number(b.dataset.n);
    if (a === 'zawroc') zle = rozkaz({ typ: 'zawroc', oddzial: n });
    else if (a === 'pokaz') { wybierzLokacje(n, true); return; }
    else if (a === 'dar' || a === 'wymiana' || a === 'prosba') zle = rozkaz(posel(skadPosel(stan, JA, l, a), l, a));
    else if (a === 'zlup') zle = rozkaz({ typ: 'zlup', lokacja: id });
    else if (a === 'wycofaj' || a === 'odeslij') zle = rozkaz({ typ: a, lokacja: id });
    else if (a === 'zbadaj' || a === 'poluj') zle = rozkaz({ typ: a, osada: skad(stan, JA, l, a, wyslij).id, lokacja: id });
    else if (a === 'zajmij' || a === 'bij') { const o = skad(stan, JA, l, a, wyslij); zle = rozkaz({ typ: a, osada: o.id, lokacja: id, wojsko: idacy(stan, o, l, a, wyslij) }); if (!zle) wyslij = NIC; }
    if (zle) wiesc(zle, true);
    odswiezPanele(true);
    return;
  }
  if (a === 'osadnicy') { ustawTryb({ typ: 'osadnicy', osada: id }); if (scena.cel.widok < 150) scena.cel.widok = 150; return; }
  else if (a === 'ulepsz') { zle = rozkaz({ typ: 'ulepsz', osada: id, kierunek: b.dataset.k as Kierunek | undefined, odnoga: b.dataset.q as Odnoga | undefined }); if (!zle) { nadKierunkiem = null; nadOdnoga = null; } }
  else if (a === 'kop') zle = b.classList.contains('on') ? null : rozkaz({ typ: 'kop', osada: id, czego: b.dataset.co as 'zapasy' | 'bron' });
  else if (a === 'handluj') { for (let i = 0; i < (e.shiftKey && b.dataset.co !== 'kompania' ? 5 : 1) && !zle; i++) { zle = rozkaz({ typ: 'handluj', osada: id, po: b.dataset.co as 'zywnosc' | 'material' | 'kompania' }); if (zle && i) { zle = null; break; } } }
  else if (wybrane.typ === 'osada' && a) {
    // Z Shiftem od razu pięciu
    for (let i = 0; i < (a === 'szkol' && e.shiftKey ? 5 : 1) && !zle; i++) { zle = wojenne(a, stan.osada(id), b); if (zle && i) { zle = null; break; } }
    if (!zle && (a === 'atakuj' || a === 'wesprzyj')) wyslij = NIC;
  }
  else if (a === 'wstrzymaj') zle = rozkaz({ typ: 'wstrzymaj', budynek: id });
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
let ciag: { x: number; y: number; x0: number; y0: number; b: number; ruszyl: boolean } | null = null;
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); ciag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, b: e.button, ruszyl: false }; };
canvas.onpointermove = (e) => {
  mysz = { x: e.clientX, y: e.clientY, nad: true };
  if (!ciag) { if (!tryb) canvas.classList.toggle('nad', !!pod(e.clientX, e.clientY)); return; }
  // Drobne drgnięcie ręki to jeszcze nie przeciąganie
  if (!ciag.ruszyl && Math.hypot(e.clientX - ciag.x0, e.clientY - ciag.y0) < 6) return;
  ciag.ruszyl = true; canvas.classList.add('ciag');
  const dx = e.clientX - ciag.x, dy = e.clientY - ciag.y; ciag.x = e.clientX; ciag.y = e.clientY;
  if (ciag.b === 2) { scena.cel.obrot -= dx * 0.005; scena.cel.nachyl = Math.min(1.25, Math.max(0.42, scena.cel.nachyl + dy * 0.003)); } else przesun(-dx * scena.skalaEkranu, -dy * scena.skalaEkranu);
};
canvas.onpointerup = (e) => {
  const c = ciag; ciag = null; canvas.classList.remove('ciag');
  if (!c || c.ruszyl) return;
  if (c.b === 2) { if (tryb) ustawTryb(null); else { wybrane = null; odswiezPanele(); } } else if (c.b === 0) klik(e.clientX, e.clientY, e.shiftKey);
};
canvas.onpointercancel = () => { ciag = null; canvas.classList.remove('ciag'); };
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
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
  if (menu.otwarte && e.code !== 'Escape') return;
  klawisze.add(e.code);
  const n = e.code === 'KeyP' ? KOLEJ.length : /^[0-9]$/.test(e.key) ? Number(e.key) || 10 : 0;
  if (n && n <= KOLEJ.length) wybierzBudynek(KOLEJ[n - 1]);
  else if (e.code === 'Escape') { if (menu.otwarte) { if (!wstep && menu.karta !== 'zapros' && menu.karta !== 'dolacz') menu.zamknij(); } else if (tryb) ustawTryb(null); else { wybrane = null; odswiezPanele(); } }
  else if (e.code === 'KeyR') obrot += Math.PI / 4;
  else if (e.code === 'KeyT') poziomy();
  else if (e.code === 'KeyH') document.body.classList.toggle('czysto');
  else if (e.code === 'KeyM') przelacz('dzwieki');
  else if (e.code === 'Space') { e.preventDefault(); tempo(predkosc ? 0 : przedPauza); }
});
addEventListener('keyup', (e) => klawisze.delete(e.code));
addEventListener('blur', () => klawisze.clear());
$('#tempo').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-t]'); if (b) { tempo(Number(b.dataset.t)); b.blur(); } });
$('#pory').innerHTML = PORY.map((p, i) => `<button data-p="${i}">${p.nazwa}</button>`).join('');
function pora(i: number): void { scena.ustawPore(i); document.querySelectorAll<HTMLElement>('[data-p]').forEach((b) => b.classList.toggle('on', Number(b.dataset.p) === i)); }
$('#pory').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-p]'); if (b) pora(Number(b.dataset.p)); });
$('#poziomy').onclick = poziomy;
function przelacz(co: 'dzwieki' | 'muzyka'): void { dzwiek.przelacz(co); guzikiDzwieku(); }
function guzikiDzwieku(): void { for (const k of ['dzwieki', 'muzyka'] as const) { $(`#${k}`).classList.toggle('on', dzwiek.ustaw[k]); $(`#${k}`).setAttribute('aria-pressed', String(dzwiek.ustaw[k])); } }
for (const k of ['dzwieki', 'muzyka'] as const) $(`#${k}`).onclick = () => { przelacz(k); $(`#${k}`).blur(); };
for (const z of ['pointerdown', 'keydown']) addEventListener(z, () => dzwiek.obudz(), { capture: true });
/** Wynik po skończonej partii. */
function ekranKonca(): void {
  const wygrana = stan.wygral === JA, w = wynik, on = 1 - JA;
  const tekst = wygrana ? (stan.osadyGracza(on).length ? 'Rywal się poddał. Mgła cofa się na bagna, a kraina jest Twoja.' : 'Rywal nie ma już ani jednej osady. Mgła się cofa, a kraina jest Twoja.') : stan.osadyGracza(JA).length ? 'Rywal przyjął Twoją prośbę o pokój. Kraina jest teraz jego.' : 'Twoja ostatnia osada została zburzona. Resztę zabierze mgła.';
  menu.koniec(wygrana ? 'Zwycięstwo' : 'Porażka', tekst, `<dl><dt>Czas gry</dt><dd>${minuty(stan.czas)}</dd><dt>Zburzone osady rywala</dt><dd>${w.zburzone}</dd><dt>Stracone osady</dt><dd>${w.stracone}</dd><dt>Pokonane bossy</dt><dd>${w.bossy}</dd><dt>Pokonani wrogowie</dt><dd>${w.pokonani}</dd><dt>Polegli żołnierze</dt><dd>${w.polegli}</dd></dl>${kronika.html()}`);
  kronika.ozyw(document.querySelector<HTMLElement>('[data-wykres]'));
}
$('#nowa').onclick = () => { dzwiek.graj('klik'); zapisz(); menu.start(); };
$('#tasma').oninput = (e) => { const v = Number((e.target as HTMLInputElement).value); $('#tasma b').textContent = minuty(v * TIK); };
$('#tasma').onchange = (e) => { const v = Number((e.target as HTMLInputElement).value); if (v < partia.tiki) potem(() => przewin(v)); else przewin(v); (e.target as HTMLElement).blur(); };
$('#tasma button').onclick = () => { powtorka = null; wstep = true; document.body.classList.remove('film'); document.body.classList.add('wstep'); menu.start(); };

// ───────── Pętla ─────────
/** Wieści z wypraw: własnych zawsze, rywala tylko wtedy, gdy dotyczą gracza. */
function zTerenu(z: ZdarzenieTerenu): void {
  const l = stan.kraina.lokacja(z.lokacja)!, op = opis(l), n = op.nazwa, obcy = z.gracz !== JA;
  if (obcy) {
    if (z.co === 'odbudowali' && op.skarb) wiesc(`Rywal ma skarb: ${SKARBY[op.skarb].nazwa}`);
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
  const n = z.nazwa ?? stan.wojna.nazwa(z.miejsce), moje = z.kto === JA, nam = z.na === JA, lup = z.lup && opisLupu(z.lup), boss = z.boss && JEDNOSTKI[z.boss].nazwa[0];
  if (z.co === 'wynik' && z.polegli && (moje || nam)) {
    const [nasi, oni] = moje ? z.polegli : [z.polegli[1], z.polegli[0]], dobrze = moje === !!z.wygrana;
    wynik.polegli += ile(nasi); wynik.pokonani += ile(oni);
    // O zburzonej osadzie mówi osobna wieść
    if (n) wiesc(`${n}: ${dobrze ? (moje ? 'wygrana' : 'atak odparty') : moje ? 'przegrana' : 'obrona padła'}. ${ile(nasi) ? `Polegli: ${sklad(nasi)}` : 'Nikt z Twoich nie zginął'}${ile(oni) ? `. Pokonani: ${ile(oni)}` : ''}`, !dobrze);
  }
  if (z.co === 'mur' && z.drugi && (moje || nam)) wiesc(`${n}: runął drugi mur`, nam);
  if (z.co === 'mur' && !z.drugi && (moje || nam)) wiesc(moje ? `${n}: mur runął, Twoi wchodzą do środka` : `${n}: mur runął`, nam);
  if (z.co === 'podkopany' && (moje || nam)) wiesc(`${n}: Gwarkowie podkopali mur`, nam);
  if (z.co === 'zburzona') {
    if (moje) wynik.zburzone++;
    if (nam) { wynik.stracone++; wyslij = NIC; if (tryb && (tryb.typ === 'osadnicy' ? tryb.osada === z.miejsce : !stan.osadyGracza(JA).length)) ustawTryb(null); }
    wiesc(moje ? `Osada rywala zburzona: ${n}. Wojsko niesie ${lup}` : `${n} zburzona. Ocaleni uciekli do najbliższej osady`, nam);
  }
  if (z.co === 'budzi') wiesc(`Z mgły wychodzi ${boss}. ${nam ? 'Idzie po Ciebie' : 'Idzie po rywala'}`, nam);
  if (z.co === 'rusza' && nam) wiesc(`${boss} rusza na: ${n}`, true);
  if (z.co === 'padl') { if (moje) wynik.bossy++; wiesc(moje ? `${boss} pokonany. Trofeum: ${TROFEA[z.boss!].nazwa}. ${TROFEA[z.boss!].daje}` : `Rywal pokonał: ${boss}. Ma teraz ${TROFEA[z.boss!].nazwa}`, !moje); }
  if (z.co === 'spladrowal') wiesc(nam ? `${n} splądrowana. Przepadło ${lup}` : `Boss splądrował osadę rywala: ${n}`, nam);
}
/** Wieści od ludów. O prośbach mówią znak na mapie i rada, więc tu są tylko zmiany w relacjach. */
function zLudow(z: ZdarzenieLudu): void {
  const op = opisLudu(stan.ludy.lud(z.lokacja)!), [kto, kogo, zKim] = op.nazwa, moje = z.gracz === JA, gdzie = z.cel ? stan.wojna.nazwa(z.cel) : '';
  if (z.co === 'rosnie') wiesc(`Osada ${kogo} się rozrasta`);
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
  if (z.co === 'zlupiony') wiesc(moje ? `Osada ${kogo} złupiona. Wojsko niesie ${opisLupu(z.lup!)}` : `Rywal złupił osadę ${kogo}`, !moje);
}
const MGLA_OPADA = -3, MGLA_ZALEWA = 4;
/** Jak głośno słychać coś, co dzieje się w tym miejscu: im bliżej środka ekranu i im większe zbliżenie, tym głośniej. */
const slychac = (p: Punkt | undefined): number => (p ? Math.max(0, 1 - Math.hypot(p.x - scena.jest.x, p.z - scena.jest.z) / (30 + scena.jest.widok * 0.7)) * Math.min(1, 90 / scena.jest.widok) : 0);
const strona = (p: Punkt): number => (scena.naEkranie(p.x, 0, p.z).x / innerWidth) * 2 - 1;
/** Dźwięk zdarzenia. Ważne dla gracza słychać zawsze, resztę tylko w pobliżu. */
function brzmi(z: Zdarzenie): void {
  const w = (co: Probka, p?: Punkt, najmniej = 0) => dzwiek.graj(co, Math.max(najmniej, slychac(p)), p ? strona(p) : 0);
  if (z.typ === 'gotowe') { const b = stan.budynek(z.budynek); if (b) w('gotowe', b, stan.osady.find((o) => o.id === b.osada)?.gracz === JA ? 0.25 : 0); }
  if (z.typ === 'ulepszona' || z.typ === 'zalozona') { const o = stan.osady.find((q) => q.id === z.osada); if (o?.gracz === JA && stan.czas > 1) w('ulepszona', o, 0.6); }
  if (z.typ === 'teren' && z.gracz === JA && (z.co === 'odbudowali' || z.co === 'znalezli')) w('skarb', undefined, z.co === 'odbudowali' ? 0.9 : 0.45);
  if (z.typ === 'lud' && z.gracz === JA && (z.co === 'umowa' || z.co === 'sojusz')) w('skarb', undefined, 0.9);
  if (z.typ === 'poddaje' && z.gracz !== JA) w('rog', undefined, 0.6);
  if (z.typ !== 'wojna') return;
  const o = stan.osady.find((q) => q.id === z.miejsce) ?? stan.kraina.lokacja(z.miejsce) ?? z.gdzie;
  if (z.co === 'mur') w('mur', o, z.na === JA || z.kto === JA ? 0.5 : 0);
  if (z.co === 'zburzona') w('zburzona', z.gdzie, z.na === JA || z.kto === JA ? 0.7 : 0);
  if (z.co === 'budzi' || (z.co === 'rusza' && z.na === JA)) w('ryk', o, 0.7);
}
/** Najważniejsze chwile obu stron trafiają do kroniki. */
function doKroniki(z: Zdarzenie): void {
  const t = stan.czas;
  if (z.typ === 'ulepszona') { const o = stan.osady.find((q) => q.id === z.osada); if (o?.odnoga) kronika.wpis(t, o.gracz, `${o.nazwa}: gród, ${mala(ODNOGI[o.odnoga].nazwa)}`); }
  if (z.typ === 'wojna' && z.co === 'zburzona' && z.kto !== MGLA) kronika.wpis(t, z.na, `${z.nazwa ?? ''} zburzona`);
  if (z.typ === 'wojna' && z.co === 'padl' && z.kto !== MGLA) kronika.wpis(t, z.kto, `Pokonany boss: ${JEDNOSTKI[z.boss!].nazwa[0]}`);
  if (z.typ === 'lud' && z.co === 'sojusz') kronika.wpis(t, z.gracz, `Sojusz z ${opisLudu(stan.ludy.lud(z.lokacja)!).nazwa[2]}`);
}
function zdarzenia(): void {
  for (const z of stan.zdarzenia.splice(0)) {
    doKroniki(z);
    if (!cicho) brzmi(z);
    if (z.typ === 'gotowe' || z.typ === 'wyszkolony') continue;
    if (z.typ === 'wojna') { zWojny(z); continue; }
    if (z.typ === 'lud') { zLudow(z); continue; }
    if (z.typ === 'koniec') {
      napasc = null; wybrane = null; ustawTryb(null); kronika.koniec(stan);
      // Mgła rozstrzyga ostatnia: przed zwycięzcą opada, pokonanego zalewa
      scena.mglaCel = z.wygral === JA ? MGLA_OPADA : MGLA_ZALEWA;
      zapisz(); if (!cicho) dzwiek.graj(z.wygral === JA ? 'zwyciestwo' : 'porazka');
      ekranKonca(); continue;
    }
    if (z.typ === 'poddaje' || z.typ === 'odmowa') { if (z.typ === 'poddaje' && z.gracz !== JA) wiesc('Rywal prosi o pokój'); if (z.typ === 'odmowa' && z.gracz === JA) wiesc('Rywal nie zgodził się na pokój', true); continue; }
    if (z.typ === 'teren') { zTerenu(z); continue; }
    if (z.typ === 'wyszli') { const w = stan.wyprawy.find((q) => q.id === z.wyprawa); if (w?.gracz === JA) wiesc(`Osadnicy ruszyli: ${odmiana(w.ludzie, 'osoba', 'osoby', 'osób')}`); continue; }
    const o = stan.osady.find((q) => q.id === z.osada);
    if (!o || !stan.czas) continue;
    if (o.gracz !== JA) { if (z.typ === 'zalozona') wiesc(`Rywal założył osadę: ${o.nazwa}, ${NAZWY[o.biom]}`); continue; }
    if (z.typ === 'zalozona') wiesc(`Nowa osada: ${o.nazwa}, ${NAZWY[o.biom]}`);
    if (z.typ === 'ulepszona') wiesc(`${o.nazwa}: gotowe, ${nazwaDworu(o)}`);
    if (z.typ === 'wykopane') wiesc(z.uzbrojeni ? `${o.nazwa}: kopacze znaleźli broń, nowi zbrojni: ${z.uzbrojeni}` : `${o.nazwa}: kopacze znaleźli ${opisLupu(z.lup!)}`);
    if (z.typ === 'umocniona') wiesc(`${o.nazwa}: ${o.mur === 2 ? 'kamienny mur stoi' : 'palisada stoi'}`);
    if (z.typ === 'glod') wiesc(`${o.nazwa}: ktoś odszedł z głodu`, true);
  }
}
let ost = performance.now(), odPaneli = 0, wersjaKropek = -1;
/** Jeden krok gry: najpierw to, co zaplanował gracz, potem rywal i czas. Ta kolejność jest też w zapisie, więc musi zostać. */
function tik(): void { atakuj(); partia.krok(); poTiku(); }
function atakuj(): void { if (napasc && !ruszaj(stan, JA, napasc, rozkaz)) napasc = null; }
function poTiku(): void { kronika.krok(stan); zdarzenia(); }
/** Dolicza czas, który upłynął, w partii samotnej, wspólnej albo w powtórce. */
function uplynelo(dt: number): void {
  if (wspolna) {
    if (doOdbudowy) odbuduj();
    const w = wspolna; cicho = w.nadrabia;
    reszta = w.uplynelo(reszta, dt, atakuj, poTiku); cicho = false;
    return;
  }
  reszta += dt * predkosc;
  while (reszta >= TIK && stan.wygral === null) { if (powtorka) { if (!powtorka.tik()) break; poTiku(); } else tik(); reszta -= TIK; }
}
const stoi = () => stan.wygral !== null || wstep || (!wspolna && menu.otwarte);
/** Co słychać w miejscu, na które patrzy kamera. */
const wokol: Otoczenie = { biom: 0, blisko: 0, woda: 0, osada: 0, bitwa: 0, noc: false };
let odUcha = 0;
function nasluchuj(dt: number): void {
  if ((odUcha -= dt) <= 0) {
    odUcha = 0.4;
    const { x, z, widok: w } = scena.jest, o = stan.osady.reduce((n, q) => Math.max(n, 1 - Math.hypot(q.x - x, q.z - z) / 26), 0);
    let woda = 0;
    for (let a = 0; a < 8; a++) for (const d of [4, 12, 20]) if (stan.teren.woda(x + Math.cos(a * 0.785) * d, z + Math.sin(a * 0.785) * d) > 0.2) woda += 0.12;
    Object.assign(wokol, { biom: swiat.biomAt(Math.min(N - 1, Math.max(0, x)), Math.min(N - 1, Math.max(0, z))), blisko: Math.min(1, Math.max(0.12, 1.25 - w / 130)), woda: Math.min(1, woda), osada: Math.max(0, o), noc: scena.pora >= PORY.length - 1, bitwa: stan.wygral !== null ? 0 : Math.min(1, stan.wojna.bitwy.reduce((n, b) => n + slychac(stan.osady.find((q) => q.id === b.miejsce) ?? stan.kraina.lokacja(b.miejsce)), 0)) });
  }
  dzwiek.klatka(dt, wokol);
}
let bylAlarm = false, odZapisu = 5, odPingu = 0;
function petla(t: number): void {
  // Najpierw następna klatka: jeden błąd w rysowaniu nie może zatrzymać gry na dobre
  requestAnimationFrame(petla);
  // Po wczytaniu zegar bywa o ułamek przed klatką, a czas nie może iść do tyłu
  const minelo = Math.min(2, Math.max(0, t - ost) / 1000), dt = Math.min(0.1, minelo); ost = t;
  if (buduje) return;
  const v = scena.jest.widok * 0.85 * dt, s = (...k: string[]) => (k.some((q) => klawisze.has(q)) ? 1 : 0);
  const mx = s('KeyD', 'ArrowRight') - s('KeyA', 'ArrowLeft'), my = s('KeyS', 'ArrowDown') - s('KeyW', 'ArrowUp');
  if (mx || my) przesun(mx * v, my * v);
  scena.cel.obrot += (s('KeyQ') - s('KeyE')) * dt * 1.3 + (wstep ? dt * 0.035 : 0);
  // Sam gracz pod oknem menu ma pauzę, we dwoje gra idzie dalej; po zakończeniu partii zostaje sama mapa
  const przed = partia.tiki, bylo = reszta;
  if (!stoi()) uplynelo(wspolna ? minelo : dt);
  zdarzenia();
  const plynie = !stoi() && (partia.tiki !== przed || reszta !== bylo);
  widok.klatka(plynie ? dt * (wspolna ? wspolna.wspolneTempo : predkosc) : 0, reszta);
  if (wersjaKropek !== stan.wersja) { wersjaKropek = stan.wersja; kropki(); }
  podglad(); podpisy(); znaki(); wskaznik(); nasluchuj(dt);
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
Object.assign(window, { gra: { scena, dzwiek, menu, get stan() { return stan; }, get widok() { return widok; }, get partia() { return partia; }, get wspolna() { return wspolna; }, get lacze() { return lacze; }, get ja() { return JA; }, nowaGra, wczytaj, ogladaj, rozkaz, uplynelo, pora, odcisk: () => odcisk(stan), naprzod: (sek: number) => { for (let i = 0; i < sek / TIK && stan.wygral === null; i++) tik(); }, Bot } });
