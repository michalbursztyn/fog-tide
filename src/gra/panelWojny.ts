// Wojenne części paneli: szkolenie, mur, zagrożenie i szacunek bitwy.
// Szacunek nie wie, jak gracz ustawi wojsko, więc mówi tylko, kto ma większą siłę.
import { oswoi, opis, type Lokacja } from './lokacje';
import { opisLudu } from './ludy';
import { akcja, duza, liczba, mala, minuty, odmiana, pasekPracy, proc, sklad, wrogow, zolnierzy } from './napisy';
import { ikona } from './panelOddzialow';
import { srodek, type Rota } from './pole';
import { granica, type Osada, type Stan } from './stan';
import { ile, przewidz, type Prognoza } from './walka';
import type { Bitwa } from './wojna';
import { BITWA, BRAMA_SLABSZA, DWOR, JEDNOSTEK, JEDNOSTKI, MURY, ODNOGI, SOJUSZ_DO, SZKOLENIE, WALKA, Z_ODNOGI, type Jednostka } from './zasady';

const odl = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export const ilu = (roty: Rota[]): number => roty.reduce((n, q) => n + q.ludzie.length, 0);
/** Wrogowie, których gracz teraz widzi pod tą osadą. */
export const widoczni = (s: Stan, g: number, osada: number): Rota[] => s.wojna.wrogowie(osada).filter((q) => s.mgla.widziRote(g, q));
/** Jak idzie bitwa, w której gracz bierze udział: `p.wygrana` mówi o atakujących. */
export function jakIdzie(s: Stan, b: Bitwa, g: number): Prognoza | null {
  const { wojna } = s, tu = (g: number) => wojna.pole.roty.filter((q) => q.gracz === g && odl(srodek(q), b) < BITWA.zasieg + 6), atak = tu(b.kto), broni = tu(b.na);
  if (!atak.length) return null;
  const st = b.miejsce && (s.osady.some((o) => o.id === b.miejsce) || s.ludy.lud(b.miejsce)) ? wojna.starcie(b.miejsce, { gracz: b.kto, wojsko: wojna.sklad(atak), moc: atak[0].moc }, g) : null;
  if (st) return przewidz(st);
  return broni.length ? wojna.wPolu(atak, broni) : null;
}
export function prognoza(p: Prognoza | null, naszych: number, wrogich: number, bronimy = false): string {
  if (!p || !naszych) return '';
  const [nasze, ich] = bronimy ? [p.straty[1], p.straty[0]] : p.straty, dobrze = bronimy ? !p.wygrana : p.wygrana;
  const straty = nasze ? `, stracisz około ${nasze} z ${naszych}` : ' i nikt nie powinien zginąć', czas = p.czas > 590 || p.czas < 10 ? '' : ` Bitwa potrwa mniej więcej ${minuty(p.czas)}.`;
  const zle = wrogich === 1 ? 'Wróg jest dla Was za silny' : wrogich ? `Wróg ma przewagę, padnie około ${ich} z ${wrogow(wrogich)}` : 'To za mało, żeby zburzyć osadę';
  return `<p class="prognoza ${dobrze ? 'plus' : 'minus'}"><b>${dobrze ? `${bronimy ? 'Obrońcy mają' : 'Masz'} przewagę${straty}` : zle}.</b>${dobrze ? czas : ''}</p>`;
}
/** Czym płaci się za żołnierza: materiałami, a za zwierzęta i bestie żywnością. */
const cena = (k: { material: number; zywnosc: number }) => [k.material && `${k.material} mat.`, k.zywnosc && `${k.zywnosc} żywn.`].filter(Boolean).join(', ');

// ───────── Własna osada ─────────
export function szkolenie(s: Stan, o: Osada): string {
  const miejsc = s.miejscWojownikow(o), jest = s.wojskaOsady(o), [kto] = o.szkoli.kolejka, tu = s.wojna.wojsko(o);
  if (!miejsc) return '';
  // Powód, który dotyczy wszystkich, wystarczy napisać raz
  const umie = JEDNOSTEK.filter((j) => s.umie(o, j)), czemu = umie.map((j) => s.czemuNie(o.gracz, { typ: 'szkol', osada: o.id, jednostka: j })), wspolny = czemu.every((p) => p === czemu[0]) ? czemu[0] : null;
  let h = `<h3>Wojsko: ${jest} z ${miejsc}</h3>${ile(tu) ? `<div class="wybor"><button data-a="zaloga">Zaznacz tych, którzy są w osadzie<small>${ile(tu)}</small></button></div>` : ''}${wspolny ? `<p class="minus">${wspolny}.</p>` : ''}`;
  for (const [i, j] of umie.entries()) {
    const zle = czemu[i], czeka = o.szkoli.kolejka.filter((k) => k === j).length;
    h += `<button class="akcja jednostka" data-a="szkol" data-j="${j}" ${zle ? 'disabled' : ''}><b>${tu[j] ?? 0}</b>${ikona(j)}${duza(JEDNOSTKI[j].nazwa[0])}${czeka ? ` <i>+${czeka}</i>` : ''}<em>${cena(s.kosztJednostki(o, j))}</em><small>${JEDNOSTKI[j].opis}.</small>${zle && !wspolny ? `<small class="czemu">${zle}</small>` : ''}</button>`;
  }
  if (kto) h += `${pasekPracy(o.szkoli.czas / s.czasSzkolenia(o, kto))}<p>Szkoli się: ${JEDNOSTKI[kto].nazwa[0]} (${Math.round(s.czasSzkolenia(o, kto))} s)${o.szkoli.kolejka.length > 1 ? `, w kolejce ${o.szkoli.kolejka.length - 1}` : ''}.${s.osadyGracza(o.gracz).length > 1 ? ' Im więcej masz osad, tym dłużej to trwa.' : ''}</p>`;
  h += o.zbiorka ? akcja('bezZbiorki', 'Nowi zostają w osadzie', 'Teraz idą prosto na wskazane miejsce zbiórki.', null) : akcja('zbiorka', 'Wyznacz miejsce zbiórki', 'Nowi żołnierze sami tam pójdą. Możesz też kliknąć mapę prawym przyciskiem.', null);
  // Żołnierze odnóg są na liście tylko tam, gdzie tę odnogę da się jeszcze wybrać
  const osiagalny = (j: Jednostka) => { const q = Z_ODNOGI[j]; return !q || (o.poziom < 2 && ODNOGI[q].kierunek === o.kierunek && (q !== 'pogromcy' || oswoi(o.biom) === j)) || (q === 'pogromcy' && o.odnoga === q); };
  const inne = JEDNOSTEK.filter((j) => !umie.includes(j) && osiagalny(j)).map((j) => `${JEDNOSTKI[j].nazwa[1]} (${SZKOLENIE[j].wymaga})`);
  if (inne.length) h += `<p>Do odblokowania: ${inne.join(', ')}.</p>`;
  h += `<h3>Bitwa w polu</h3><p>${PRZEWAGI}</p>`;
  return h;
}
export function umocnienia(s: Stan, o: Osada): string {
  const nast = MURY[o.mur + 1];
  let h = '';
  if (o.umacnia) h += `<h3>Budowa: ${mala(nast.nazwa)}</h3>${pasekPracy(1 - o.umacnia.praca / o.umacnia.razem)}`;
  else if (nast && o.poziom) h += akcja('umocnij', `Zbuduj: ${mala(nast.nazwa)}`, `${s.kosztMuru(o)} materiałów. ${o.mur ? 'Stanie w miejscu palisady.' : 'Otoczy domy, warsztaty i wieże, a pola zostawi na zewnątrz. Na mapie widać, którędy pobiegnie; jasne miejsca to bramy.'} Każdy odcinek wytrzyma ${s.zycieMuru(o, o.mur + 1)}${o.mur ? ` zamiast ${s.zycieMuru(o)}` : ''}, brama ${Math.round(BRAMA_SLABSZA * 100)}% tego.`, s.czemuNie(o.gracz, { typ: 'umocnij', osada: o.id }));
  return h;
}
/** Mur w liczbach: ile ma odcinków i co z najsłabszym. */
function opisMuru(s: Stan, o: Osada): string {
  const w = s.murOsady(o);
  if (!w) return '';
  const wylomow = w.odcinki.filter((q) => q.zycie <= 0).length, bramy = w.odcinki.filter((q) => q.brama).length, slaby = [...w.odcinki].sort((a, b) => a.zycie / s.zycieOdcinka(o, a.brama) - b.zycie / s.zycieOdcinka(o, b.brama))[0], caly = s.zycieOdcinka(o, slaby.brama);
  return `<dt>${MURY[o.mur].nazwa}</dt><dd>${odmiana(w.odcinki.length, 'odcinek', 'odcinki', 'odcinków')}, w tym ${odmiana(bramy, 'brama', 'bramy', 'bram')}</dd>` + (wylomow ? `<dt class="minus">Wyłomy</dt><dd class="minus">${wylomow}, wróg może tędy wejść</dd>` : slaby.zycie < caly ? `<dt>Najsłabszy odcinek</dt><dd>${Math.round(slaby.zycie)} z ${caly}</dd>` : `<dt>Odcinek wytrzyma</dt><dd>${s.zycieOdcinka(o, false)}, brama ${s.zycieOdcinka(o, true)}</dd>`);
}
export function obrona(s: Stan, o: Osada): string {
  return `<dt>Strzały na sekundę</dt><dd>${liczba(s.wojna.strzaly(o))}</dd>${opisMuru(s, o)}${o.odnoga === 'twierdza' ? `<dt>Drugi mur</dt><dd>${Math.round(o.drugiMur)} z ${s.zycieDrugiegoMuru(o)}</dd>` : ''}${o.dwor < DWOR.zycie[o.poziom] ? `<dt>Główny budynek</dt><dd>${Math.round(o.dwor)} z ${DWOR.zycie[o.poziom]}</dd>` : ''}`;
}
/** Kto idzie na tę osadę i jak to się zapewne skończy. */
export function zagrozenie(s: Stan, o: Osada): string {
  const wrogowie = widoczni(s, o.gracz, o.id), bitwa = s.wojna.bitwa(o.id);
  if (!wrogowie.length) return '';
  const sila = s.wojna.sklad(wrogowie), st = s.wojna.starcie(o.id, { gracz: wrogowie[0].gracz, wojsko: sila, moc: Math.max(...wrogowie.map((q) => q.moc)) }, o.gracz);
  const daleko = Math.max(0, Math.min(...wrogowie.map((q) => odl(srodek(q), o))) - granica(o.poziom));
  let h = `<h3 class="minus">${bitwa ? 'Trwa bitwa' : daleko > 4 ? `Wróg jest ${Math.round(daleko)} m stąd` : 'Wróg stoi pod osadą'}: ${sklad(sila)}</h3>`;
  if (!st) return h;
  const naszych = ile(s.wojna.wojsko(o)), p = przewidz(st);
  h += naszych ? prognoza(p, naszych, ile(sila), true) : `<p class="prognoza ${p.wygrana ? 'minus' : 'plus'}"><b>${p.wygrana ? 'Nie ma tu wojska: osada nie obroni się sama.' : 'Mur i strzały wystarczą, żeby się obronić.'}</b></p>`;
  const inni = s.wojna.rotyGracza(o.gracz).filter((q) => !q.straz && q.faza !== 'walczy' && odl(srodek(q), o) > granica(o.poziom) + 7);
  return inni.length ? h + akcja('naPomoc', 'Ściągnij wolne oddziały', `${duza(zolnierzy(ilu(inni)))} poza tą osadą, najbliżsi są ${Math.round(Math.min(...inni.map((q) => odl(srodek(q), o))))} m stąd. Ruszą tu od razu.`, null) : h;
}

// ───────── Osada rywala ─────────
/** Szacunek ataku zaznaczonych i przycisk, który robi to samo co prawy przycisk myszy na tym miejscu. */
export function atakZaznaczonymi(s: Stan, g: number, roty: Rota[], miejsce: number, naMiejscu: number, tytul = 'Zaatakuj zaznaczonymi'): string {
  if (!roty.length) return '<p>Żeby zaatakować, zaznacz oddziały i kliknij to miejsce prawym przyciskiem.</p>';
  const w = s.wojna.sklad(roty), bezTaranow = rada(s, miejsce, roty);
  // W trwającej bitwie szacunek jest już wyżej, z tymi, którzy naprawdę walczą
  return `${s.wojna.bitwa(miejsce)?.kto === g ? '' : prognoza(s.wojna.prognoza(g, w, miejsce), ile(w), naMiejscu)}${bezTaranow}${akcja('atakuj', tytul, `${duza(sklad(w))}.`, null)}`;
}
function rada(s: Stan, miejsce: number, roty: Rota[]): string {
  const o = s.osady.find((q) => q.id === miejsce), mur = o ? s.najslabszy(o) : s.ludy.lud(miejsce)?.mur ?? 0;
  return mur > 0 && !roty.some((q) => JEDNOSTKI[q.kto].burzy >= 3) ? '<p>Stoi mur, a nikt z zaznaczonych nie umie szybko go zburzyć. Pomogą tarany, młotnicy, tury albo katapulty.</p>' : '';
}
function sojusznicy(s: Stan, g: number, cel: Osada): string {
  const ludy = s.ludy.lista.filter((l) => l.sojusznik === g);
  return ludy.length ? `<h3>Wezwij sojuszników do ataku</h3>${ludy.map((l) => {
    const cena = s.ludy.cena(g, 'atak'), n = Math.round(l.przychylnosc[g]), zle = s.czemuNie(g, { typ: 'popros', lokacja: l.miejsce.id, co: 'atak', cel: cel.id });
    return akcja('popros', opisLudu(l).nazwa[0], zle ? '' : `${duza(zolnierzy(s.ludy.doWyslania(l)))} przyjdzie tu za ${minuty(s.ludy.marsz(l, cel))} i przez jakiś czas posłucha Twoich rozkazów. Koszt: ${cena} z ${n} przychylności${n - cena < SOJUSZ_DO ? ', a to zerwie sojusz' : ''}.`, zle, `data-n="${l.miejsce.id}" data-co="atak"`);
  }).join('')}` : '';
}
export function atak(s: Stan, g: number, cel: Osada, roty: Rota[]): string {
  const widac = s.mgla.widzi(g, cel), stoi = s.wojna.wojsko(cel, g), b = s.wojna.bitwa(cel.id);
  let h = widac ? `<dl><dt>Mieszkańcy</dt><dd>${s.mieszkancy(cel)}</dd><dt>Broni jej</dt><dd>${sklad(stoi) || 'nikt'}</dd>${obrona(s, cel)}</dl>` : `<dl>${cel.mur ? `<dt>Mur</dt><dd>${mala(MURY[cel.mur].nazwa)}</dd>` : ''}<dt>Broni jej</dt><dd>nie wiadomo</dd></dl><p>Nikt z Twoich tam teraz nie patrzy. Podejdź oddziałem, a zobaczysz, kto jej broni.</p>`;
  if (b?.kto === g) { const p = jakIdzie(s, b, g); h += `<h3>Trwa bitwa</h3>${p ? `<p class="prognoza ${p.wygrana ? 'plus' : 'minus'}"><b>${p.wygrana ? 'Masz przewagę.' : 'Obrońcy mają przewagę. Możesz się jeszcze wycofać.'}</b></p>` : ''}`; }
  h += '<h3>Atak</h3>';
  h += widac ? atakZaznaczonymi(s, g, roty, cel.id, ile(stoi)) : roty.length ? akcja('atakuj', 'Zaatakuj zaznaczonymi', `${duza(sklad(s.wojna.sklad(roty)))}.`, null) : '<p>Zaznacz oddziały i kliknij osadę prawym przyciskiem.</p>';
  h += '<p>Nie musisz od razu szturmować. Prawy przycisk na polu albo domu poza murem wysyła oddział z ogniem: spali to, zabierze łup i wróci.</p>';
  return `${h}<p>Zburzona osada oddaje część zapasów, materiał z budynków i jeńców. Powie Ci też, gdzie są pozostałe.</p>${sojusznicy(s, g, cel)}`;
}

// ───────── Walka o lokację ─────────
export function starcieO(s: Stan, g: number, l: Lokacja, roty: Rota[]): string {
  return atakZaznaczonymi(s, g, roty, l.id, ile(s.wojna.bronia(l)), opis(l).rodzaj === 'legowisko' ? 'Zaatakuj zaznaczonymi' : 'Zdobądź zaznaczonymi');
}
/** Co daje przewagę w polu: krótko, liczbami prosto z zasad. */
const PRZEWAGI = `Cios w plecy jest ${liczba(WALKA.odTylu)} raza mocniejszy, z wyższego tarasu ${liczba(WALKA.zGory)} raza. Tarcza zatrzymuje z przodu ${proc(WALKA.tarcza)} strzał. Po ${WALKA.odpoczynek} s spokoju rany się goją. Przeciągnij prawym przyciskiem, a wojsko stanie w linii.`;
