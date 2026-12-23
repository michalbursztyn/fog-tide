// Wojenne części paneli: szkolenie, mur, wybór wojska i prognoza bitwy.
// Prognozę liczy ta sama symulacja, która rozegra bitwę, więc przed atakiem wiadomo, na co się idzie.
import { bezMachin, type Napasc } from './dowodca';
import type { Lokacja } from './lokacje';
import { opisLudu, type Lud } from './ludy';
import { akcja, duza, liczba, mala, minuty, pasekPracy, sklad, wrogow, zolnierzy } from './napisy';
import type { Osada, Stan } from './stan';
import { dodaj, ile, przewidz, rodzaje, type Prognoza, type Wojsko } from './walka';
import { oswoi } from './lokacje';
import { DWOR, JEDNOSTEK, JEDNOSTKI, MURY, ODNOGI, SOJUSZ_DO, SZKOLENIE, Z_ODNOGI, type Jednostka } from './zasady';

/** Wybór gracza w panelu: skąd idą ludzie (0: najlepsza osada) i które wojsko (null: domyślne). */
export interface Wybor { osada: number; wojsko: Wojsko | null; /** W panelu ludu: rozwinięta część o napaści. */ wojna?: boolean; /** Którzy sojusznicy idą na ten sam cel. */ ludy?: number[] }
export const NIC: Wybor = { osada: 0, wojsko: null };
/** Zamiast numeru osady: wszystkie osady naraz. */
export const WSZYSTKIE = -1;

/** To, co gracz wybrał, przycięte do tego, co naprawdę stoi w osadzie. */
export function wybrane(o: Osada, w: Wybor, domyslne: Wojsko): Wojsko {
  if (!w.wojsko) return { ...domyslne };
  const out: Wojsko = {};
  for (const k of rodzaje(w.wojsko)) { const n = Math.min(w.wojsko[k]!, o.wojsko[k] ?? 0); if (n) out[k] = n; }
  return out;
}
/** Po jednym liczniku na każdy rodzaj żołnierzy, którzy stoją w osadzie. */
export function licznik(o: Osada, idzie: Wojsko): string {
  const mam = JEDNOSTEK.filter((k) => o.wojsko[k]);
  if (!mam.length) return `<p class="minus">${o.nazwa}: nie ma tu teraz wojska.</p>`;
  const guzik = (k: Jednostka, n: number, znak: string, nie: boolean) => `<button data-a="wojsko" data-j="${k}" data-n="${n}" ${nie ? 'disabled' : ''} aria-label="${znak === '+' ? 'Więcej' : 'Mniej'}: ${JEDNOSTKI[k].nazwa[1]}">${znak}</button>`;
  return `<div class="wojsko">${mam.map((k) => { const n = idzie[k] ?? 0, z = o.wojsko[k]!; return `<div class="licznik" title="${JEDNOSTKI[k].opis}"><span>${duza(JEDNOSTKI[k].nazwa[1])}</span>${guzik(k, n - 1, '−', n <= 0)}<b>${n} z ${z}</b>${guzik(k, n + 1, '+', n >= z)}</div>`; }).join('')}<div class="wybor"><button data-a="wszyscy">Wszyscy</button><button data-a="nikt">Nikt</button></div></div>`;
}
export function prognoza(p: Prognoza | null, naszych: number, wrogich: number, bronimy = false): string {
  if (!p || !naszych) return '';
  const [nasze, ich] = bronimy ? [p.straty[1], p.straty[0]] : p.straty, dobrze = bronimy ? !p.wygrana : p.wygrana;
  const straty = nasze ? `stracisz ${nasze} z ${naszych}` : 'nikogo nie stracisz', czas = p.czas > 590 ? '' : ` Bitwa potrwa ${minuty(p.czas)}.`;
  return `<p class="prognoza ${dobrze ? 'plus' : 'minus'}"><b>${dobrze ? (bronimy ? 'Obronisz się' : 'Wygrasz') : bronimy ? 'Nie obronisz się' : 'Przegrasz'}, ${dobrze ? straty : wrogich === 1 ? (bronimy ? 'nikt nie ocaleje' : 'wróg przeżyje') : wrogich ? `padnie ${ich} z ${wrogow(wrogich)}` : 'zanim zburzysz osadę'}.</b>${dobrze ? czas : ''}</p>`;
}
const wybierzOsade = (osady: Osada[], o: Osada | null, wszystkie: boolean) => (osady.length < 2 ? '' : `<div class="wybor">${wszystkie ? `<button data-a="skad" data-n="${WSZYSTKIE}" class="${o ? '' : 'on'}">Wszystkie osady</button>` : ''}${osady.map((q) => `<button data-a="skad" data-n="${q.id}" class="${q === o ? 'on' : ''}">${q.nazwa}<small>${ile(q.wojsko)}</small></button>`).join('')}</div>`);

/** Czym płaci się za żołnierza: materiałami, a za zwierzęta i bestie żywnością. */
const cena = (k: { material: number; zywnosc: number }) => [k.material && `${k.material} mat.`, k.zywnosc && `${k.zywnosc} żywn.`].filter(Boolean).join(', ');

// ───────── Własna osada ─────────
export function szkolenie(s: Stan, o: Osada): string {
  const miejsc = s.miejscWojownikow(o), jest = s.wojskaOsady(o), [kto] = o.szkoli.kolejka;
  if (!miejsc) return '';
  // Powód, który dotyczy wszystkich, wystarczy napisać raz
  const umie = JEDNOSTEK.filter((j) => s.umie(o, j)), czemu = umie.map((j) => s.czemuNie(o.gracz, { typ: 'szkol', osada: o.id, jednostka: j })), wspolny = czemu.every((p) => p === czemu[0]) ? czemu[0] : null;
  let h = `<h3>Wojsko: ${jest} z ${miejsc}</h3>${wspolny ? `<p class="minus">${wspolny}.</p>` : ''}`;
  for (const [i, j] of umie.entries()) {
    const zle = czemu[i], czeka = o.szkoli.kolejka.filter((k) => k === j).length;
    h += `<button class="akcja jednostka" data-a="szkol" data-j="${j}" ${zle ? 'disabled' : ''}><b>${o.wojsko[j] ?? 0}</b>${duza(JEDNOSTKI[j].nazwa[0])}${czeka ? ` <i>+${czeka}</i>` : ''}<em>${cena(s.kosztJednostki(o, j))}</em><small>${JEDNOSTKI[j].opis}.</small>${zle && !wspolny ? `<small class="czemu">${zle}</small>` : ''}</button>`;
  }
  if (kto) h += `${pasekPracy(o.szkoli.czas / SZKOLENIE[kto].praca)}<p>Szkoli się: ${JEDNOSTKI[kto].nazwa[0]}${o.szkoli.kolejka.length > 1 ? `, w kolejce ${o.szkoli.kolejka.length - 1}` : ''}.</p>`;
  // Żołnierze odnóg są na liście tylko tam, gdzie tę odnogę da się jeszcze wybrać
  const osiagalny = (j: Jednostka) => { const q = Z_ODNOGI[j]; return !q || (o.poziom < 2 && ODNOGI[q].kierunek === o.kierunek && (q !== 'pogromcy' || oswoi(o.biom) === j)); };
  const inne = JEDNOSTEK.filter((j) => !umie.includes(j) && osiagalny(j)).map((j) => `${JEDNOSTKI[j].nazwa[1]} (${SZKOLENIE[j].wymaga})`);
  if (inne.length) h += `<p>Do odblokowania: ${inne.join(', ')}.</p>`;
  return h;
}
export function umocnienia(s: Stan, o: Osada): string {
  const nast = MURY[o.mur + 1];
  let h = '';
  if (o.umacnia) h += `<h3>Budowa: ${mala(nast.nazwa)}</h3>${pasekPracy(1 - o.umacnia.praca / o.umacnia.razem)}`;
  else if (nast && o.poziom) h += akcja('umocnij', `Zbuduj: ${mala(nast.nazwa)}`, `${s.kosztMuru(o)} materiałów. Dopóki stoi, obrońcom nic się nie dzieje. Wytrzymałość ${s.zycieMuru(o, o.mur + 1)}${o.mur ? ` zamiast ${s.zycieMuru(o)}` : ''}.`, s.czemuNie(o.gracz, { typ: 'umocnij', osada: o.id }));
  return h;
}
export function obrona(s: Stan, o: Osada): string {
  return `<dt>Strzały na sekundę</dt><dd>${liczba(s.wojna.strzaly(o))}</dd>${o.mur ? `<dt>${MURY[o.mur].nazwa}</dt><dd>${Math.round(o.murZycie)} z ${s.zycieMuru(o)}</dd>` : ''}${o.odnoga === 'twierdza' ? `<dt>Drugi mur</dt><dd>${Math.round(o.drugiMur)} z ${s.zycieDrugiegoMuru(o)}</dd>` : ''}${o.dwor < DWOR.zycie[o.poziom] ? `<dt>Główny budynek</dt><dd>${Math.round(o.dwor)} z ${DWOR.zycie[o.poziom]}</dd>` : ''}`;
}
/** Skąd i kogo przysłać na pomoc: domyślnie wszystkich poza machinami z najbliższej osady, która ma wojsko. */
export function pomoc(s: Stan, o: Osada, w: Wybor): { inne: Osada[]; z: Osada; idzie: Wojsko } | null {
  const inne = s.osadyGracza(o.gracz).filter((q) => q !== o && ile(q.wojsko));
  if (!inne.length) return null;
  const z = inne.find((q) => q.id === w.osada) ?? [...inne].sort((a, b) => s.kraina.droga(a, o).t - s.kraina.droga(b, o).t)[0];
  return { inne, z, idzie: wybrane(z, w, bezMachin(z.wojsko)) };
}
/** Kto idzie na tę osadę, jak to się skończy i skąd można przysłać pomoc. */
export function zagrozenie(s: Stan, o: Osada, w: Wybor): string {
  const wrogowie = s.wojna.wrogowie(o.id);
  if (!wrogowie.length) return '';
  const sila: Wojsko = {}, wDrodze = s.kraina.oddzialy.filter((q) => q.miejsce === o.id && q.cel === 'wesprzyj' && q.faza !== 'powrot'), bitwa = s.wojna.bitwa(o.id);
  for (const q of wrogowie) dodaj(sila, q.wojsko);
  const zaIle = Math.min(...wrogowie.map((q) => (q.faza === 'tam' ? (q.dlugosc - q.przeszla) / s.kraina.predkosc(q.gracz) : 0)));
  const st = bitwa ? s.wojna.starcie(o.id) : s.wojna.starcie(o.id, { gracz: wrogowie[0].gracz, wojsko: sila, moc: Math.max(...wrogowie.map((q) => q.moc)) });
  let h = `<h3 class="minus">${bitwa ? 'Trwa bitwa' : `Wróg dojdzie za ${minuty(zaIle)}`}: ${sklad(sila)}</h3>`;
  if (st) {
    st.obrona.grupy.push(...wDrodze.filter((q) => q.faza === 'tam').map((q) => q.wojsko));
    const naszych = st.obrona.grupy.reduce((n, q) => n + ile(q), 0), p = przewidz(st);
    h += naszych ? prognoza(p, naszych, ile(sila), true) : `<p class="prognoza ${p.wygrana ? 'minus' : 'plus'}"><b>${p.wygrana ? 'Nie ma tu wojska: osada nie obroni się sama.' : 'Mur i strzały wystarczą, żeby się obronić.'}</b></p>`;
  }
  const naMiejscu = wDrodze.filter((q) => q.faza === 'czeka').reduce((n, q) => n + ile(q.wojsko), 0), ida = wDrodze.filter((q) => q.faza === 'tam').map((q) => `${ile(q.wojsko)} za ${minuty((q.dlugosc - q.przeszla) / s.kraina.predkosc(q.gracz))}`);
  if (wDrodze.length) h += `<p>Pomoc: ${[naMiejscu && `${zolnierzy(naMiejscu)} na miejscu`, ...ida].filter(Boolean).join(', ')}.</p>`;
  const p = pomoc(s, o, w);
  if (p) {
    const { inne, z, idzie } = p;
    h += `<h3>Przyślij pomoc</h3>${wybierzOsade(inne, z, false)}${licznik(z, idzie)}${akcja('wesprzyj', `Wyślij: ${z.nazwa}`, `Dojdą za ${minuty(s.kraina.droga(z, o).t)} i wrócą, gdy będzie po wszystkim.`, s.czemuNie(o.gracz, { typ: 'wesprzyj', osada: z.id, cel: o.id, wojsko: idzie }), `data-n="${z.id}"`)}`;
  }
  return h;
}

// ───────── Osada rywala ─────────
/** Najsilniejsza osada gracza albo ta, którą sam wskazał; null znaczy: wszystkie naraz. */
export function skadAtak(s: Stan, g: number, w: Wybor): Osada | null {
  const os = s.osadyGracza(g);
  if (w.osada === WSZYSTKIE && os.length > 1) return null;
  return os.find((o) => o.id === w.osada) ?? [...os].sort((a, b) => ile(b.wojsko) - ile(a.wojsko))[0];
}
/** Sojusznicy, którzy pójdą razem z wojskiem gracza: wskazani w panelu i gotowi do drogi. */
export function zabrani(s: Stan, g: number, cel: Osada, w: Wybor): Lud[] {
  return s.ludy.lista.filter((l) => w.ludy?.includes(l.miejsce.id) && !s.czemuNie(g, { typ: 'popros', lokacja: l.miejsce.id, co: 'atak', cel: cel.id }));
}
function sojusznicy(s: Stan, g: number, cel: Osada, w: Wybor): string {
  const ludy = s.ludy.lista.filter((l) => l.sojusznik === g), ida = zabrani(s, g, cel, w);
  return ludy.length ? `<h3>Zabierz sojuszników</h3>${ludy.map((l) => {
    const cena = s.ludy.cena(g, 'atak'), n = Math.round(l.przychylnosc[g]), zle = s.czemuNie(g, { typ: 'popros', lokacja: l.miejsce.id, co: 'atak', cel: cel.id });
    return akcja('zlud', `${opisLudu(l).nazwa[0]}${ida.includes(l) ? ': idą z Tobą' : ''}`, zle ? '' : `${duza(sklad(s.ludy.doWyslania(l)))}. Koszt: ${cena} z ${n} przychylności${n - cena < SOJUSZ_DO ? ', a to zerwie sojusz' : ''}.`, zle, `data-n="${l.miejsce.id}"${ida.includes(l) ? ' aria-pressed="true"' : ''}`);
  }).join('')}` : '';
}
export function atak(s: Stan, g: number, cel: Osada, w: Wybor, napasc?: Napasc): string {
  const os = s.osadyGracza(g), { kraina, wojna } = s, wDrodze = kraina.oddzialy.filter((q) => q.gracz === g && q.miejsce === cel.id && q.cel === 'atakuj' && q.faza !== 'powrot'), bitwa = wojna.bitwa(cel.id);
  let h = `<dl><dt>Mieszkańcy</dt><dd>${s.mieszkancy(cel)}</dd><dt>Broni jej</dt><dd>${sklad(cel.wojsko) || 'nikt'}</dd>${obrona(s, cel)}</dl>`;
  if (napasc) return `${h}<h3>Napaść zaplanowana, dojdą razem za ${minuty(napasc.dojda - s.czas)}</h3><p>Kto ma dalej, ten rusza pierwszy, żeby wszyscy uderzyli w tej samej chwili.</p>${akcja('odwolaj', 'Odwołaj', 'Kto już idzie, ten zawróci.', null)}`;
  if (wDrodze.length) {
    const razem: Wojsko = {};
    for (const q of wDrodze) dodaj(razem, q.wojsko);
    const p = bitwa?.kto === g ? (() => { const st = wojna.starcie(cel.id); return st && przewidz(st); })() : wojna.prognoza(g, razem, cel.id);
    h += `<h3>${bitwa?.kto === g ? 'Trwa bitwa' : `Twoje wojsko dojdzie za ${minuty(Math.min(...wDrodze.map((q) => (q.dlugosc - q.przeszla) / kraina.predkosc(g))))}`}: ${sklad(razem)}</h3>${prognoza(p, ile(razem), ile(cel.wojsko))}`;
    h += akcja('odwrot', 'Odwrót', 'Wszyscy, którzy tu są albo tu idą, wracają do swoich osad.', null);
  }
  if (wDrodze.length && !os.some((o) => ile(o.wojsko))) return h;
  const z = skadAtak(s, g, w), idacy: Wojsko = {};
  for (const q of wDrodze) dodaj(idacy, q.wojsko);
  h += `<h3>${wDrodze.length ? 'Poślij więcej wojska' : 'Napadnij'}</h3>${wybierzOsade(os, z, true)}`;
  const idzie: Wojsko = {};
  if (z) { dodaj(idzie, wybrane(z, w, z.wojsko)); h += licznik(z, idzie); } else { for (const o of os) dodaj(idzie, o.wojsko); h += `<p>${sklad(idzie) || 'Nie masz teraz wojska w osadach'}. Ruszą o różnych porach, żeby dojść razem.</p>`; }
  h += sojusznicy(s, g, cel, w);
  const razem = { ...idacy }, ludy = zabrani(s, g, cel, w); dodaj(razem, idzie);
  if (ile(idzie)) for (const l of ludy) dodaj(razem, s.ludy.doWyslania(l));
  const zle = z ? s.czemuNie(g, { typ: 'atakuj', osada: z.id, cel: cel.id, wojsko: idzie }) : ile(idzie) ? null : 'Nie masz wojska w osadach', t = Math.max(z ? kraina.droga(z, cel).t : 0, ...(z ? [] : os.filter((o) => ile(o.wojsko)).map((o) => kraina.droga(o, cel).t)), ...ludy.map((l) => s.ludy.marsz(l, cel)));
  if (!bitwa) h += prognoza(wojna.prognoza(g, razem, cel.id), ile(razem), ile(cel.wojsko));
  return h + akcja('atakuj', 'Atakuj', `${zolnierzy(ile(idzie))}${ludy.length ? `, ${ludy.map((l) => opisLudu(l).nazwa[0]).join(' i ')}` : ''}, ${ludy.length ? 'dojdą razem za' : 'droga'} ${minuty(Number.isFinite(t) ? t : 0)}. Zburzona osada oddaje część zapasów, materiał z budynków i jeńców.`, zle);
}

// ───────── Walka o lokację ─────────
export function starcieO(s: Stan, g: number, l: Lokacja, idzie: Wojsko): string {
  const wrog = l.zaloga?.wojsko ?? l.bestie;
  return ile(idzie) ? prognoza(s.wojna.prognoza(g, idzie, l.id), ile(idzie), ile(wrog)) : '';
}
