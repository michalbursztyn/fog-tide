// Strona gry: kamera, mysz, klawisze i panele. Każde kliknięcie zamienia się w rozkaz dla Stanu,
// a powody odmowy i wszystkie liczby na ekranie pochodzą prosto z zasad.
import './style.css';
import { U } from '../mapa/material';
import { PORY, Scena } from '../mapa/scena';
import { N, NAZWY, UKLADY_GRY, stworz, type Punkt, type Swiat } from '../mapa/swiat';
import { hash } from '../mapa/szum';
import { Bot, type Plan } from './bot';
import { opis, type Lokacja, type ZdarzenieTerenu } from './lokacje';
import { modelDworu } from './modele';
import { akcja, minuty, odmiana, osob, pasekPracy, proc, wojownikow } from './napisy';
import { cele, opisLupu, panelLokacji, skad, type Wybor } from './panelLokacji';
import { PROMIEN_DWORU, Stan, type Budynek, type Osada } from './stan';
import { Teren, dlugosc } from './teren';
import { BARWY, Widok } from './widok';
import {
  BUDYNKI, DRZEW_NA_DRWALA, KIERUNKI, KIERUNKOW, POZIOMY_OSADY, PREMIA_MLYNA_WYZEJ, PREMIA_POLA_NIZEJ, PREMIA_WARSZTATU, RODZAJE,
  SKARBOW, SKARBY, SZLAKOW, TIK, WOJOWNIK, ZIEMIA, ZIEMIA_Z_POPIOLEM, ZOSTAJE, type Kierunek, type Rodzaj,
} from './zasady';

const JA = 0;
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const znak = (v: number) => { const r = Math.round(v); return `<small class="${r < 0 ? 'minus' : 'plus'}">${r < 0 ? '−' : '+'}${Math.abs(r)} na min</small>`; };

const canvas = $<HTMLCanvasElement>('#c');
const scena = new Scena(canvas);
let swiat: Swiat, stan: Stan, widok: Widok, rywal: Bot;
let uklad = Number(new URLSearchParams(location.search).get('mapa')) || UKLADY_GRY[0];
let predkosc = 1, przedPauza = 1, reszta = 0;

type Tryb = { typ: 'buduj'; rodzaj: Rodzaj } | { typ: 'osadnicy'; osada: number };
let tryb: Tryb | null = null;
let wybrane: { typ: 'osada' | 'budynek' | 'lokacja'; id: number } | null = null;
let wyslij: Wybor = { osada: 0, wojownicy: 0 };
let obrot = 0, mysz = { x: 0, y: 0, nad: false };

function nowaGra(nr: number): void {
  uklad = nr;
  widok?.usun();
  swiat = stworz(nr);
  scena.ustaw(swiat);
  stan = new Stan(new Teren(swiat, scena.rozsypane.sztuki), ['Ty', 'Rywal']);
  // Rywal gra tym samym rozkazami co człowiek; kierunki zależą od mapy, więc mecze się różnią
  const plany: Plan['kierunki'][] = [['zywnosc', 'rzemioslo', 'szlaki'], ['rzemioslo', 'zywnosc', 'wojna'], ['wojna', 'zywnosc', 'rzemioslo'], ['szlaki', 'zywnosc', 'rzemioslo']];
  rywal = new Bot(1, { styl: 'rozwoj', kierunki: plany[Math.floor(hash(nr, 3, 9) * plany.length)] });
  widok = new Widok(scena, stan);
  tryb = null; wybrane = null; reszta = 0;
  const p = swiat.starty[JA];
  Object.assign(scena.cel, { x: p.x, z: p.z, widok: 62, obrot: -0.5, nachyl: 0.7 });
  scena.mglaCel = -0.5;
  scena.skocz();
  odswiezPanele(true);
}

// ───────── Napisy ─────────
/** Zmienia element tylko wtedy, gdy treść jest inna, żeby nie gubić kliknięć i zaznaczenia klawiaturą. */
function wpisz(el: HTMLElement, html: string): boolean {
  if (el.dataset.html === html) return false;
  el.dataset.html = html; el.innerHTML = html;
  return true;
}
function wiesc(tekst: string, pilne = false): void {
  const p = document.createElement('p');
  p.textContent = tekst; if (pilne) p.className = 'pilne';
  $('#wiesci').append(p);
  while ($('#wiesci').children.length > 3) $('#wiesci').firstElementChild!.remove();
  setTimeout(() => (p.style.opacity = '0'), 4200);
  setTimeout(() => p.remove(), 4800);
}

function zasoby(): void {
  const g = stan.gracze[JA], os = stan.osadyGracza(JA), suma = (f: (o: Osada) => number) => os.reduce((s, o) => s + f(o), 0);
  const woj = suma((o) => o.wojownicy), wolni = suma((o) => o.wolni), poza = suma((o) => stan.kraina.poza(o.id).ludzie), wojPoza = suma((o) => stan.kraina.poza(o.id).wojownicy), skarby = SKARBOW.filter((k) => stan.kraina.ma(JA, k));
  wpisz($('#zasoby'), `<div title="Każdy mieszkaniec zjada 1 na minutę"><span>Żywność</span><b>${Math.floor(g.zywnosc)}</b>${znak(g.bilans.zywnosc)}</div>
    <div title="Na budynki, ulepszenia i osadników"><span>Materiały</span><b>${Math.floor(g.material)}</b>${znak(g.bilans.material)}</div>
    <div title="Wolni budują i zbierają chrust"><span>Mieszkańcy</span><b>${suma((o) => stan.mieszkancy(o))} z ${suma((o) => stan.miejsc(o))}</b><small>${odmiana(wolni, 'wolny', 'wolnych', 'wolnych')}${poza ? `, ${poza} poza osadą` : ''}</small></div>${woj + wojPoza ? `<div><span>Wojownicy</span><b>${woj + wojPoza}</b>${wojPoza ? `<small>${wojPoza} poza osadą</small>` : ''}</div>` : ''}`);
  wpisz($('#skarby'), skarby.map((k) => `<em title="${SKARBY[k].daje}">${SKARBY[k].nazwa}</em>`).join(''));
  $('#czas').textContent = minuty(stan.czas);
}

/** Najbliższa lokacja, która spełnia warunek i do której da się teraz kogoś wysłać. */
function wPoblizu(warunek: (l: Lokacja) => boolean): Lokacja | undefined {
  const o = stan.osadyGracza(JA)[0], dal = (l: Lokacja) => stan.dojscia(o).koszt[stan.teren.najblizsze(l.x, l.z)];
  return stan.kraina.lokacje.filter((l) => warunek(l) && !stan.kraina.idzie(JA, l.id) && !stan.kraina.pilnowane(JA, l)).sort((a, b) => dal(a) - dal(b))[0];
}
const pokaz = (l: Lokacja) => ` <button data-l="${l.id}">Pokaż</button>`;
/** Jedna rada naraz: najpierw to, co grozi, potem następny krok rozwoju. */
function rada(): string {
  if (tryb?.typ === 'osadnicy') return 'Kliknij miejsce na nową osadę. Obręcze pokazują dobre miejsca, ale możesz wybrać też inne.';
  if (tryb?.typ === 'buduj') return tryb.rodzaj === 'schody' ? 'Kliknij krawędź między poziomami. Schody otwierają przejście na taras, na którym da się budować.' : 'Zielone kropki: tu stanie od razu. Pomarańczowe: najpierw trzeba wejść tam schodami.';
  const g = stan.gracze[JA], os = stan.osadyGracza(JA), o = os[0], b = stan.budynki.filter((q) => stan.osada(q.osada).gracz === JA), ma = (r: Rodzaj) => b.filter((q) => q.rodzaj === r).length;
  if (g.bilans.zywnosc < 0 && g.zywnosc < 45) return g.zywnosc <= 0 ? 'Głód: ludzie odchodzą. Postaw pola albo wstrzymaj inną pracę, żeby ktoś mógł je obsadzić.' : 'Żywności ubywa. Postaw kolejne pole i zostaw na nie 3 wolnych ludzi.';
  if (ma('pole') < 2) return 'Postaw dwa pola. W niecce, niżej niż główny budynek, dają o 20% więcej.';
  // Pierwsza wyprawa uczy, że poza osadą też jest co robić
  const byloCos = stan.kraina.lokacje.some((l) => l.pusta) || stan.kraina.oddzialy.some((q) => q.gracz === JA), blisko = wPoblizu((l) => l.typ === 'tulacze' && !l.pusta);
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
  const bez = os.find((q) => q.kierunek && !stan.budynkiOsady(q.id).some((c) => c.rodzaj === KIERUNKI[q.kierunek!].budynek));
  if (bez) return `${bez.nazwa}: postaw ${BUDYNKI[KIERUNKI[bez.kierunek!].budynek].nazwa.toLowerCase()}, budynek tego kierunku.${bez.kierunek === 'zywnosc' ? ' Na wyższym tarasie działa lepiej, wejdziesz tam po schodach.' : ''}`;
  if (!SKARBOW.some((k) => stan.kraina.ma(JA, k)) && !stan.kraina.lokacje.some((l) => l.zaloga?.gracz === JA) && !stan.kraina.oddzialy.some((q) => q.gracz === JA && q.cel === 'zajmij')) {
    const l = wPoblizu((q) => !!opis(q).skarb && !q.zaloga && (opis(q).rodzaj === 'ruina' || os.some((c) => c.kierunek === 'zywnosc')));
    if (l) return `Czas na pierwszy skarb. ${opis(l).nazwa}: ${SKARBY[opis(l).skarb!].daje[0].toLowerCase()}${SKARBY[opis(l).skarb!].daje.slice(1)}. Potrzeba: ${osob(opis(l).ludzie)} na stałe i ${stan.kosztOdbudowy(o, l)} materiałów.${pokaz(l)}`;
  }
  if (os.length === 1 && !stan.wyprawy.some((w) => w.gracz === JA)) { const k = stan.kosztOsady(o); return `Druga osada: potrzeba ${k.ludzie + ZOSTAJE} mieszkańców, ${k.material} materiałów i ${k.zywnosc} żywności. Osadników wysyłasz z panelu głównego budynku.`; }
  return '';
}

// ───────── Pasek budowy ─────────
/** Budynek zawsze należy do najbliższej własnej osady, więc nie trzeba jej wcześniej wybierać. */
function osadaDla(p: Punkt): Osada { return stan.osadyGracza(JA).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; }
const KOLEJ: Rodzaj[] = ['chata', 'pole', 'drwal', 'kamieniolom', 'schody', 'mlyn', 'warsztat', 'koszary', 'targ'];
if (KOLEJ.length !== RODZAJE.length) throw new Error('Pasek budowy nie zna wszystkich budynków');
function pasek(): void {
  const o = osadaDla(scena.cel), g = stan.gracze[JA], kierunki = new Set(stan.osadyGracza(JA).map((q) => q.kierunek));
  wpisz($('#budowa'), KOLEJ.filter((r) => !BUDYNKI[r].kierunek || kierunki.has(BUDYNKI[r].kierunek!)).map((r) => {
    const op = BUDYNKI[r], k = stan.kosztBudynku(o, r), zly = op.kierunek && o.kierunek !== op.kierunek, nie = zly || g.material < k;
    return `<button data-r="${r}" class="${tryb?.typ === 'buduj' && tryb.rodzaj === r ? 'on' : ''} ${nie ? 'nie' : ''} ${op.kierunek ? 'inny' : ''}">${op.nazwa}<kbd>${KOLEJ.indexOf(r) + 1}</kbd><small>${zly ? 'inny kierunek' : `${k} mat.${op.ludzie ? `, ${stan.rak(JA, r)} os.` : ''}`}</small></button>`;
  }).join(''));
}
function opisBudynku(r: Rodzaj): string {
  const op = BUDYNKI[r], ile = Stan.zMinuty(r);
  return `<b>${op.nazwa}</b><p>${op.opis}${ile ? ` Pełna praca: ${ile} na minutę.` : ''}${op.ludzie ? ` Do pracy: ${osob(stan.rak(JA, r))}.` : ''}${op.kierunek ? ` Tylko w osadzie o kierunku ${KIERUNKI[op.kierunek].nazwa}.` : ''}</p>`;
}

// ───────── Panel osady i budynku ─────────
function panelOsady(o: Osada): string {
  const p = POZIOMY_OSADY[o.poziom], nast = POZIOMY_OSADY[o.poziom + 1], k = o.kierunek ? KIERUNKI[o.kierunek] : null, moja = o.gracz === JA;
  const tytul = k ? k.dwor[o.poziom - 1] : p.nazwa;
  let h = `<button class="x" data-a="zamknij" aria-label="Zamknij">×</button><h2>${o.nazwa}</h2><p>${tytul}, poziom ${o.poziom + 1} z 3${k ? `, kierunek ${k.nazwa}` : ''}. ${NAZWY[o.biom]}.${moja ? '' : ' Osada rywala.'}</p>`;
  if (!moja) return `${h}<dl><dt>Mieszkańcy</dt><dd>${stan.mieszkancy(o)}</dd></dl>`;
  const poza = stan.kraina.poza(o.id), przybedzie = stan.mieszkancy(o) >= stan.miejsc(o) ? 'brak miejsca' : `za ${Math.ceil(o.przybedzie)} s`;
  // Przy wyborze kierunku liczby idą w jedną linię, żeby wszystkie cztery kierunki były widoczne naraz
  if (nast && !o.kierunek && !o.ulepsza) h += `<p>Mieszkańcy: <b>${stan.mieszkancy(o)} z ${stan.miejsc(o)}</b>, bez pracy <b>${o.wolni}</b>, następny: <b>${przybedzie}</b>.</p>`;
  else h += `<dl><dt>Mieszkańcy</dt><dd>${stan.mieszkancy(o)} z ${stan.miejsc(o)}</dd><dt>Bez pracy</dt><dd>${o.wolni}</dd>${poza.ludzie + poza.wojownicy ? `<dt>Poza osadą</dt><dd>${[poza.ludzie && osob(poza.ludzie), poza.wojownicy && wojownikow(poza.wojownicy)].filter(Boolean).join(', ')}</dd>` : ''}<dt>Następny przybędzie</dt><dd>${przybedzie}</dd>${stan.miejscWojownikow(o) ? `<dt>Wojownicy</dt><dd>${o.wojownicy + poza.wojownicy}${o.szkoli.ile ? ` (+${o.szkoli.ile})` : ''} z ${stan.miejscWojownikow(o)}</dd>` : ''}</dl>`;
  if (k) h += `<p><b>${k.daje[o.poziom - 1]}.</b></p>`;
  if (o.ulepsza) {
    h += `<h3>Rozbudowa: ${KIERUNKI[o.ulepsza.kierunek].dwor[o.poziom]}</h3>${pasekPracy(1 - o.ulepsza.praca / o.ulepsza.razem)}<p>Budują wolni mieszkańcy. Im więcej ich jest, tym szybciej.</p>`;
  } else if (nast && !o.kierunek) {
    const zle = stan.czemuNie(JA, { typ: 'ulepsz', osada: o.id, kierunek: 'zywnosc' });
    h += `<h3>Wybierz kierunek</h3><p>Koszt: ${stan.kosztUlepszenia(o)} materiałów, potrzeba ${nast.ludzie} mieszkańców. ${zle ? `<span class="minus">${zle}.</span>` : 'Wybór jest na stałe, ale każda osada wybiera osobno.'}</p>`;
    h += KIERUNKOW.map((q) => akcja('ulepsz', `${KIERUNKI[q].nazwa}: ${KIERUNKI[q].dwor[0]}`, `${KIERUNKI[q].daje[0]}. ${BUDYNKI[KIERUNKI[q].budynek].nazwa}: ${BUDYNKI[KIERUNKI[q].budynek].opis[0].toLowerCase()}${BUDYNKI[KIERUNKI[q].budynek].opis.slice(1)}`, null, `data-k="${q}"`)).join('');
  } else if (nast) {
    h += akcja('ulepsz', `Rozbuduj: ${k!.dwor[1]}`, `${stan.kosztUlepszenia(o)} materiałów, ${nast.ludzie} mieszkańców. ${k!.daje[1]}. Chaty mieszczą ${nast.chata} osób zamiast ${p.chata}.`, stan.czemuNie(JA, { typ: 'ulepsz', osada: o.id }));
  }
  if (o.poziom) {
    const c = stan.kosztOsady(o), brak = o.ludzie < c.ludzie + ZOSTAJE || stan.gracze[JA].material < c.material || stan.gracze[JA].zywnosc < c.zywnosc;
    h += akcja('osadnicy', 'Wyślij osadników', `Idzie ${odmiana(c.ludzie, 'osoba', 'osoby', 'osób')}, ${ZOSTAJE} musi zostać. Koszt: ${c.material} materiałów i ${c.zywnosc} żywności. Każda następna osada kosztuje więcej.`, brak ? stan.czemuNie(JA, { typ: 'osadnicy', osada: o.id, x: 0, z: 0 }) : null);
    h += akcja('szkol', 'Wyszkol wojownika', `1 mieszkaniec i ${stan.kosztWojownika(o)} materiałów, ${WOJOWNIK.praca} s. Broni lokacji i chodzi jako eskorta.`, stan.czemuNie(JA, { typ: 'szkol', osada: o.id }));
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
  if (r === 'mlyn') w.push([stan.wyzej(o, p.x, p.z) > 0 ? 'Stoi wyżej niż główny budynek' : 'Stoi nisko', `pola +${proc(stan.wyzej(o, p.x, p.z) > 0 ? PREMIA_MLYNA_WYZEJ : PREMIA_WARSZTATU)}`]);
  if (r === 'targ') w.push(['Szlaki', `${stan.szlaki.filter((s) => s.z === o.id).length} z ${SZLAKOW[Math.max(0, o.poziom - 1)]}`]);
  return w.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}
function panel(): void {
  const el = $('#panel');
  const o = wybrane?.typ === 'osada' ? stan.osady.find((q) => q.id === wybrane!.id) : undefined, b = wybrane?.typ === 'budynek' ? stan.budynek(wybrane.id) : undefined;
  const l = wybrane?.typ === 'lokacja' ? stan.kraina.lokacja(wybrane.id) : undefined;
  el.hidden = !o && !b && !l;
  if (!el.hidden) wpisz(el, o ? panelOsady(o) : b ? panelBudynku(b) : panelLokacji(stan, JA, l!, wyslij));
}
function listaOsad(): void {
  const os = stan.osadyGracza(JA);
  wpisz($('#osady'), os.length < 2 ? '' : os.map((o) => `<button data-o="${o.id}">${o.nazwa}<small>${o.kierunek ? KIERUNKI[o.kierunek].nazwa : 'Obóz'}, ${stan.mieszkancy(o)} os.</small></button>`).join(''));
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
  znalezisko: '<path d="M2.500 5.500h9v6.500h-9zM2.500 5.500 4 3h6l1.500 2.500M7 5.500V12"/>',
  ruina: '<path d="M3 12.500V3.500h2v1.500h1.300V3.500h1.500v3l3.200 1v5zM6.200 12.500V10h1.800v2.500"/>',
  stado: '<path d="M2.500 2c0 2.600 1 3.700 2.600 3.800h3.800C10.500 5.700 11.500 4.600 11.500 2M4.700 5.900l.8 4.300L7 12.200l1.500-2 .8-4.300"/>',
};
const zyje = (l: Lokacja) => !l.pusta && (opis(l).rodzaj !== 'stado' || l.sztuk > 0);
/** Znaki nad lokacjami, żeby było je widać z każdej odległości; kolor obwódki mówi, kto trzyma to miejsce. */
function znaki(): void {
  const el = $('#znaki'), lista = stan.kraina.lokacje.filter(zyje);
  wpisz(el, lista.map((l) => `<button data-l="${l.id}" title="${opis(l).nazwa}" class="${l.zaloga ? 'trzyma' : ''} ${stan.kraina.idzie(JA, l.id) ? 'ida' : ''}" style="--k:${l.zaloga ? BARWY[l.zaloga.gracz] : ''}"><svg viewBox="0 0 14 14">${ZNAKI[opis(l).rodzaj]}</svg></button>`).join(''));
  lista.forEach((l, i) => {
    const e = scena.naEkranie(l.x, stan.teren.podNogami(l.x, l.z) + (opis(l).rodzaj === 'ruina' ? 6.5 : 3.6), l.z), b = el.children[i] as HTMLElement, widac = e.x > -20 && e.y > -20 && e.x < innerWidth + 20 && e.y < innerHeight + 40;
    b.style.display = widac ? '' : 'none';
    if (widac) b.style.transform = `translate(${Math.round(e.x)}px, ${Math.round(e.y)}px) translate(-50%, -100%)`;
  });
}
function wybierzLokacje(id: number, idz: boolean): void {
  const l = stan.kraina.lokacja(id)!;
  if (idz) { idzDo(l); if (scena.cel.widok > 90) scena.cel.widok = 70; }
  if (tryb) ustawTryb(null);
  wybrane = { typ: 'lokacja', id }; wyslij = { osada: 0, wojownicy: 0 };
  odswiezPanele(true);
}
let wersjaPodgladu = '';
function odswiezPanele(wszystko = false): void {
  zasoby(); pasek(); panel(); listaOsad(); wpisz($('#dalej'), rada());
  if (wszystko) { wersjaPodgladu = ''; kropki(); }
  document.querySelectorAll<HTMLElement>('[data-t]').forEach((b) => b.classList.toggle('on', Number(b.dataset.t) === predkosc));
}

// ───────── Podgląd na mapie ─────────
let nadKierunkiem: Kierunek | null = null, dworPodmieniony = 0;
function kropki(): void {
  if (tryb?.typ !== 'buduj') {
    // Zaznaczona lokacja pokazuje drogę, którą pójdą ludzie
    const l = wybrane?.typ === 'lokacja' ? stan.kraina.lokacja(wybrane.id) : undefined, co = l && l.zaloga?.gracz !== JA ? cele(l) : [];
    if (!l || !co.length) { widok.pokazMiejsca(null, null); return; }
    widok.pokazDroge(stan.teren.droga(stan.dojscia(skad(stan, JA, l, co[co.length - 1], wyslij)), l.x, l.z));
    return;
  }
  const o = osadaDla(scena.cel);
  widok.pokazMiejsca(o, tryb.rodzaj, POZIOMY_OSADY[o.poziom].teren);
}
/** Rysuje zaznaczenie, stawiany budynek albo cel osadników i podpis przy kursorze. */
function podglad(): void {
  const p = mysz.nad && tryb ? scena.punkt(mysz.x, mysz.y) : null;
  const klucz = JSON.stringify([tryb, wybrane, nadKierunkiem, stan.wersja, obrot, p && [Math.round(p.x * 4), Math.round(p.z * 4)], Math.floor(stan.gracze[JA].material / 5)]);
  if (klucz === wersjaPodgladu) { if (!$('#dymek').hidden && tryb) dymekPrzyMyszy(); return; }
  wersjaPodgladu = klucz;
  widok.czyscPodglad();
  if (dworPodmieniony) { const o = stan.osady.find((q) => q.id === dworPodmieniony); if (o) widok.podgladDworu(o, null); dworPodmieniony = 0; }
  if (!tryb) {
    $('#dymek').hidden = true;
    if (wybrane?.typ === 'osada') {
      const o = stan.osady.find((q) => q.id === wybrane!.id);
      if (o) { widok.zaznacz(o.x, o.z, PROMIEN_DWORU[o.poziom] + 1.2, o.gracz === JA ? POZIOMY_OSADY[o.poziom].teren : 0); if (nadKierunkiem) { widok.podgladDworu(o, modelDworu(nadKierunkiem, 1)); dworPodmieniony = o.id; } }
    } else if (wybrane?.typ === 'lokacja') { const l = stan.kraina.lokacja(wybrane.id)!; if (zyje(l)) widok.zaznacz(l.x, l.z, opis(l).r + 0.8, l.typ === 'straznica' ? stan.kraina.zasieg(l) : 0); else { wybrane = null; odswiezPanele(true); }
    } else if (wybrane) { const b = stan.budynek(wybrane.id); if (b) widok.zaznacz(b.x, b.z, BUDYNKI[b.rodzaj].r + 0.6, b.rodzaj === 'kamieniolom' ? 0 : BUDYNKI[b.rodzaj].zasieg); else wybrane = null; }
    return;
  }
  if (tryb.typ === 'osadnicy') {
    const o = stan.osada(tryb.osada);
    for (const t of swiat.osady) if (!stan.czemuNieOsada(JA, t.x, t.z)) widok.cel(t.x, t.z, 9, 'mozliwy');
    if (!p) { $('#dymek').hidden = true; return; }
    const zle = stan.czemuNie(JA, { typ: 'osadnicy', osada: o.id, x: p.x, z: p.z }), z = ZIEMIA[swiat.biomAt(p.x, p.z)], e = stan.eskorta(o, p.x, p.z);
    widok.cel(p.x, p.z, 7, zle ? 'nie' : 'tak');
    const czas = Number.isFinite(e) ? dlugosc(stan.teren.droga(stan.dojscia(o), p.x, p.z)) / stan.kraina.predkosc(JA) : 0;
    dymek(`<b>${NAZWY[swiat.biomAt(p.x, p.z)]}</b><p>Pola ${proc(z.pole)}, kamieniołomy ${proc(z.skala)}.${czas ? ` Droga: ${minuty(czas)}.` : ''}${e && Number.isFinite(e) ? ` Eskorta: ${e}.` : ''}</p>${zle ? `<span class="minus">${zle}</span>` : '<span class="plus">Kliknij, żeby założyć tu osadę</span>'}`);
    return;
  }
  if (!p) { $('#dymek').hidden = true; return; }
  const o = osadaDla(p), r = tryb.rodzaj, kat = obrot + Math.atan2(o.z - p.z, o.x - p.x), zle = stan.czemuNie(JA, { typ: 'buduj', osada: o.id, rodzaj: r, x: p.x, z: p.z, obrot: kat });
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
  if (!tryb) { const co = pod(x, y); if (co?.typ === 'lokacja') wybierzLokacje(co.id, false); else { wybrane = co; odswiezPanele(true); } return; }
  const p = scena.punkt(x, y);
  if (!p) return;
  if (tryb.typ === 'osadnicy') {
    const zle = stan.rozkaz(JA, { typ: 'osadnicy', osada: tryb.osada, x: p.x, z: p.z });
    if (zle) wiesc(zle, true); else ustawTryb(null);
    return;
  }
  const o = osadaDla(p), zle = stan.rozkaz(JA, { typ: 'buduj', osada: o.id, rodzaj: tryb.rodzaj, x: p.x, z: p.z, obrot: obrot + Math.atan2(o.z - p.z, o.x - p.x) });
  if (zle) { wiesc(zle, true); return; }
  if (wiele) odswiezPanele(true); else ustawTryb(null);
}
function wybierzBudynek(r: Rodzaj): void {
  if (tryb?.typ === 'buduj' && tryb.rodzaj === r) { ustawTryb(null); return; }
  const op = BUDYNKI[r];
  if (op.kierunek && !stan.osadyGracza(JA).some((o) => o.kierunek === op.kierunek)) { wiesc(`${op.nazwa} wymaga osady o kierunku ${KIERUNKI[op.kierunek].nazwa}`, true); return; }
  ustawTryb({ typ: 'buduj', rodzaj: r });
}
function idzDo(p: Punkt): void { Object.assign(scena.cel, { x: p.x, z: p.z }); }

for (const gdzie of ['#znaki', '#dalej']) $(gdzie).addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-l]'); if (b) { wybierzLokacje(Number(b.dataset.l), gdzie === '#dalej'); b.blur(); } });
$('#budowa').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-r]'); if (b) wybierzBudynek(b.dataset.r as Rodzaj); });
$('#budowa').addEventListener('pointerover', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-r]');
  if (!b) return;
  const d = $('#dymek'), r = b.getBoundingClientRect();
  d.hidden = false; wpisz(d, opisBudynku(b.dataset.r as Rodzaj));
  d.style.left = `${Math.max(8, Math.min(innerWidth - 300, r.left))}px`; d.style.top = `${r.top - d.getBoundingClientRect().height - 10}px`;
});
$('#budowa').addEventListener('pointerleave', () => { $('#dymek').hidden = true; wersjaPodgladu = ''; });
$('#osady').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-o]'); if (b) { const o = stan.osada(Number(b.dataset.o)); idzDo(o); wybrane = { typ: 'osada', id: o.id }; tryb = null; odswiezPanele(true); } });
$('#panel').addEventListener('pointerover', (e) => { nadKierunkiem = ((e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k as Kierunek) ?? null; });
$('#panel').addEventListener('pointerleave', () => (nadKierunkiem = null));
$('#panel').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-a]');
  if (!b || b.disabled || !wybrane) return;
  const { id } = wybrane, a = b.dataset.a;
  let zle: string | null = null;
  const l = wybrane.typ === 'lokacja' ? stan.kraina.lokacja(id) : undefined;
  if (a === 'zamknij') { wybrane = null; odswiezPanele(true); return; }
  if (l) {
    const n = Number(b.dataset.n);
    if (a === 'skad') wyslij = { osada: n, wojownicy: 0 };
    else if (a === 'wojownicy') wyslij = { ...wyslij, wojownicy: n };
    else if (a === 'zawroc') zle = stan.rozkaz(JA, { typ: 'zawroc', oddzial: n });
    else if (a === 'wycofaj') zle = stan.rozkaz(JA, { typ: 'wycofaj', lokacja: id });
    else if (a === 'zbadaj' || a === 'poluj') zle = stan.rozkaz(JA, { typ: a, osada: skad(stan, JA, l, a, wyslij).id, lokacja: id });
    else if (a === 'zajmij') { const o = skad(stan, JA, l, a, wyslij); zle = stan.rozkaz(JA, { typ: a, osada: o.id, lokacja: id, wojownicy: l.zaloga?.gracz === JA ? Math.max(1, wyslij.wojownicy) : wyslij.wojownicy }); if (!zle) wyslij = { osada: 0, wojownicy: 0 }; }
    if (zle) wiesc(zle, true);
    odswiezPanele(true);
    return;
  }
  if (a === 'osadnicy') { ustawTryb({ typ: 'osadnicy', osada: id }); if (scena.cel.widok < 150) scena.cel.widok = 150; return; }
  else if (a === 'ulepsz') { zle = stan.rozkaz(JA, { typ: 'ulepsz', osada: id, kierunek: b.dataset.k as Kierunek | undefined }); if (!zle) nadKierunkiem = null; }
  else if (a === 'szkol') zle = stan.rozkaz(JA, { typ: 'szkol', osada: id });
  else if (a === 'wstrzymaj') zle = stan.rozkaz(JA, { typ: 'wstrzymaj', budynek: id });
  else if (a === 'rozbierz') { zle = stan.rozkaz(JA, { typ: 'rozbierz', budynek: id }); if (!zle) wybrane = null; }
  if (zle) wiesc(zle, true);
  odswiezPanele();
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
function tempo(v: number): void { if (v) przedPauza = v; predkosc = v; odswiezPanele(); }
function poziomy(): void { U.uPoz.value = U.uPoz.value ? 0 : 1; $('#poziomy').classList.toggle('on', !!U.uPoz.value); }
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  klawisze.add(e.code);
  const n = Number(e.key);
  if (n >= 1 && n <= KOLEJ.length) wybierzBudynek(KOLEJ[n - 1]);
  else if (e.code === 'Escape') { if (tryb) ustawTryb(null); else { wybrane = null; odswiezPanele(); } }
  else if (e.code === 'KeyR') obrot += Math.PI / 4;
  else if (e.code === 'KeyT') poziomy();
  else if (e.code === 'KeyH') document.body.classList.toggle('czysto');
  else if (e.code === 'Space') { e.preventDefault(); tempo(predkosc ? 0 : przedPauza); }
});
addEventListener('keyup', (e) => klawisze.delete(e.code));
addEventListener('blur', () => klawisze.clear());
$('#tempo').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-t]'); if (b) { tempo(Number(b.dataset.t)); b.blur(); } });
$('#pory').innerHTML = PORY.map((p, i) => `<button data-p="${i}">${p.nazwa}</button>`).join('');
function pora(i: number): void { scena.ustawPore(i); document.querySelectorAll<HTMLElement>('[data-p]').forEach((b) => b.classList.toggle('on', Number(b.dataset.p) === i)); }
$('#pory').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-p]'); if (b) pora(Number(b.dataset.p)); });
$('#poziomy').onclick = poziomy;
let pewny = 0;
$('#nowa').onclick = () => {
  // Trwającej partii nie kasuje jedno przypadkowe kliknięcie
  if (stan.czas > 60 && performance.now() > pewny) {
    pewny = performance.now() + 4000; $('#nowa').textContent = 'Zakończyć tę grę?';
    setTimeout(() => ($('#nowa').textContent = 'Nowa mapa'), 4000);
    return;
  }
  pewny = 0; $('#nowa').textContent = 'Nowa mapa';
  nowaGra(UKLADY_GRY[(UKLADY_GRY.indexOf(uklad) + 1) % UKLADY_GRY.length]);
  wiesc('Nowa mapa, gra od początku');
};

// ───────── Pętla ─────────
/** Wieści z wypraw: własnych zawsze, rywala tylko wtedy, gdy dotyczą gracza. */
function zTerenu(z: ZdarzenieTerenu): void {
  const l = stan.kraina.lokacja(z.lokacja)!, op = opis(l), n = op.nazwa, rywal = z.gracz !== JA;
  if (rywal) {
    const q = stan.kraina.idzie(z.gracz, l.id);
    if (z.co === 'wyruszyli' && z.rywal === JA && q) wiesc(`Rywal idzie na Twoją lokację: ${n}. Wojownicy: ${q.wojownicy}, dojdą za ${minuty(q.dlugosc / stan.kraina.predkosc(z.gracz))}`, true);
    if (z.co === 'wyparli' && z.rywal === JA) wiesc(`${n}: rywal był silniejszy, Twoja załoga wraca do osady`, true);
    if (z.co === 'odparci' && z.rywal === JA) wiesc(`${n}: Twoja załoga nie ustąpiła rywalowi`);
    if (z.co === 'odbudowali' && op.skarb) wiesc(`Rywal ma skarb: ${SKARBY[op.skarb].nazwa}`);
    return;
  }
  if (z.co === 'znalezli') wiesc(l.typ === 'zbrojownia' ? `${n}: Twoi ludzie wracają uzbrojeni jako wojownicy` : `${n}: do osady idzie ${opisLupu(z.lup!)}`);
  if (z.co === 'upolowali') wiesc(`${n}: do osady idzie ${opisLupu(z.lup!)}`);
  if (z.co === 'spoznieni') wiesc(`${n}: nic tu już nie ma, Twoi ludzie wracają`, true);
  if (z.co === 'zajeli' && l.budowa) wiesc(`${n}: załoga na miejscu, zaczyna pracę`);
  if (z.co === 'wyparli') wiesc(`${n}: załoga rywala ustąpiła, miejsce jest Twoje`);
  if (z.co === 'odparci') wiesc(`${n}: załoga rywala jest silniejsza, Twoi ludzie wracają`, true);
  if (z.co === 'odbudowali') wiesc(op.skarb ? `Nowy skarb: ${SKARBY[op.skarb].nazwa}. ${SKARBY[op.skarb].daje}` : `${n} działa`);
}
function zdarzenia(): void {
  for (const z of stan.zdarzenia.splice(0)) {
    if (z.typ === 'gotowe') continue;
    if (z.typ === 'teren') { zTerenu(z); continue; }
    if (z.typ === 'wyszli') { const w = stan.wyprawy.find((q) => q.id === z.wyprawa); if (w?.gracz === JA) wiesc(`Osadnicy ruszyli: ${odmiana(w.ludzie, 'osoba', 'osoby', 'osób')}`); continue; }
    const o = stan.osady.find((q) => q.id === z.osada);
    if (!o || !stan.czas) continue;
    if (o.gracz !== JA) { if (z.typ === 'zalozona') wiesc(`Rywal założył osadę: ${o.nazwa}, ${NAZWY[o.biom]}`); continue; }
    if (z.typ === 'zalozona') wiesc(`Nowa osada: ${o.nazwa}, ${NAZWY[o.biom]}`);
    if (z.typ === 'ulepszona') wiesc(`${o.nazwa}: gotowe, ${KIERUNKI[o.kierunek!].dwor[o.poziom - 1]}`);
    if (z.typ === 'glod') wiesc(`${o.nazwa}: ktoś odszedł z głodu`, true);
  }
}
let ost = performance.now(), odPaneli = 0, wersjaKropek = -1;
function petla(t: number): void {
  const dt = Math.min(0.1, (t - ost) / 1000); ost = t;
  const v = scena.jest.widok * 0.85 * dt, s = (...k: string[]) => (k.some((q) => klawisze.has(q)) ? 1 : 0);
  const mx = s('KeyD', 'ArrowRight') - s('KeyA', 'ArrowLeft'), my = s('KeyS', 'ArrowDown') - s('KeyW', 'ArrowUp');
  if (mx || my) przesun(mx * v, my * v);
  scena.cel.obrot += (s('KeyQ') - s('KeyE')) * dt * 1.3;
  reszta += dt * predkosc;
  while (reszta >= TIK) { rywal.krok(stan); stan.krok(); reszta -= TIK; }
  zdarzenia();
  widok.klatka(dt * predkosc, reszta);
  if (wersjaKropek !== stan.wersja) { wersjaKropek = stan.wersja; kropki(); }
  podglad(); podpisy(); znaki();
  if ((odPaneli -= dt) <= 0) { odPaneli = 0.2; odswiezPanele(); }
  scena.klatka(dt);
  requestAnimationFrame(petla);
}
nowaGra(uklad); pora(1);
$('#laduje').remove();
requestAnimationFrame(petla);
Object.assign(window, { gra: { scena, get stan() { return stan; }, get widok() { return widok; }, nowaGra, pora, naprzod: (sek: number) => { for (let i = 0; i < sek / TIK; i++) { rywal.krok(stan); stan.krok(); } }, Bot } });
