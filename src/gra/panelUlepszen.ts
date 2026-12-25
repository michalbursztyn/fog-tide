// Ulepszenia w panelu budynku: dwie karty obok siebie, a na każdej to, co ulepszenie da dokładnie temu budynkowi.
import { akcja, liczba, mala, odmiana, osob, pasekPracy } from './napisy';
import { Stan, type Budynek, type Osada } from './stan';
import { BUDYNKI, DLUGIE_SMIGI, DRZEW_NA_DRWALA, LATARNIA, LESNICZOWKA, MURY, PRZEROBKA, SZLAKOW, TARTAK, ULEPSZA_OD, ULEPSZENIA, WIEZA_SIEGA, WZROK, POZIOMY_OSADY, doWyboru, type Ulepszenie } from './zasady';

/** Budynek po ulepszeniu nazywa się inaczej. */
export const nazwaBudynku = (b: Pick<Budynek, 'rodzaj' | 'ulepszenie'>): string => (b.ulepszenie ? ULEPSZENIA[b.ulepszenie].nazwa : BUDYNKI[b.rodzaj].nazwa);
/** Rachunek tak, jakby ten budynek był już ulepszony i miał obsadę. */
function jakby<T>(b: Budynek, u: Ulepszenie | null, co: () => T): T {
  const bylo = { ulepszenie: b.ulepszenie, pracuje: b.pracuje };
  b.ulepszenie = u; if (BUDYNKI[b.rodzaj].ludzie) b.pracuje = Math.max(BUDYNKI[b.rodzaj].ludzie, b.pracuje);
  try { return co(); } finally { Object.assign(b, bylo); }
}
const raz = (n: number): string => liczba(Math.round(n * 10) / 10);
/** Drzew w zasięgu: tartak liczy je co do jednego, bo każde kiedyś zetnie. */
export const wLesie = (s: Stan, b: Budynek): number => s.drzew(b, BUDYNKI.drwal.zasieg!);

/** Co to ulepszenie zmieni akurat tutaj, w liczbach. */
function tu(s: Stan, b: Budynek, u: Ulepszenie): string {
  const o = s.osada(b.osada), zamiast = <T>(co: () => T): [T, T] => [jakby(b, u, co), jakby(b, null, co)], plon = () => Stan.zMinuty(b.rodzaj)! * s.ocena(o, b.rodzaj, b.x, b.z, b.obrot, b.id, b.ulepszenie).ile;
  const minuta = () => { const [po, przed] = zamiast(plon); return `${raz(po)} zamiast ${raz(przed)} na minutę`; };
  if (u === 'dlugiDom') { const [po, przed] = zamiast(() => s.miejsc(o)); return `Miejsc w osadzie: ${po} zamiast ${przed}. Teraz mieszka tu ${osob(s.mieszkancy(o))}.`; }
  if (u === 'straznicy') { const [po, przed] = zamiast(() => s.strzelcy(o).reduce((n, q) => n + q.sila, 0)); return `Osada będzie strzelać z siłą ${raz(po)} zamiast ${raz(przed)}.`; }
  if (u === 'trojpolowka' || u === 'wykop') return `${minuta()}.`;
  if (u === 'pastwisko') return `${minuta()}. Zwolni ${osob(s.rak(o.gracz, 'pole') - 1)}.`;
  if (u === 'tartak') { const n = wLesie(s, b), min = Math.floor(((n - DRZEW_NA_DRWALA) * TARTAK.co) / 60); return `${minuta()}. ${min > 0 ? `Drzew wystarczy na około ${min} min pełnej pracy.` : 'Drzew jest już mało, więc szybko osłabnie.'}`; }
  if (u === 'lesniczowka') return `${minuta()}. Teraz rośnie tu ${odmiana(wLesie(s, b), 'drzewo', 'drzewa', 'drzew')}.`;
  if (u === 'kamieniarze') { if (!MURY[o.mur + 1]) return 'Mur jest już najwyższy, więc zostaje szybsza naprawa.'; const [po, przed] = zamiast(() => s.kosztMuru(o)); return `${MURY[o.mur + 1].nazwa}: ${po} mat. zamiast ${przed}.`; }
  if (u === 'balista') { const [po, przed] = zamiast(() => s.strzelcy(o).find((q) => q.id === b.id)?.zasieg ?? WIEZA_SIEGA); return `Sięgnie na ${po} m zamiast ${przed} m.`; }
  if (u === 'latarnia') return `Odsłoni ${LATARNIA.widzi} m dookoła zamiast ${WZROK.wieza} m.`;
  if (u === 'smigi') { const pol = (r: number) => s.budynki.filter((q) => q.rodzaj === 'pole' && s.osada(q.osada).gracz === o.gracz && Math.hypot(q.x - b.x, q.z - b.z) <= r).length; const po = pol(DLUGIE_SMIGI), przed = pol(BUDYNKI.mlyn.zasieg!), doda = jakby(b, null, () => s.zeSmigami(b)); return `${po > przed ? `Obejmie ${odmiana(po, 'pole', 'pola', 'pól')} zamiast ${przed}. ` : ''}${doda > 0 ? `Pola dadzą razem o ${raz(doda)} żywności na minutę więcej.` : 'Na razie nic nie doda: młyn stoi wysoko, a dalej nie ma pól.'}`; }
  if (u === 'piekarnia') { const n = o.ludzie + o.szkoli.kolejka.length, [po, przed] = zamiast(() => s.jedza(o)); return `${odmiana(n, 'osoba zje', 'osoby zjedzą', 'osób zje')} ${raz(po)} żywności na minutę zamiast ${raz(przed)}.`; }
  if (u === 'kuznia' || u === 'ciesielnia') { const j = u === 'kuznia' ? 'wojownik' : 'taran', [po, przed] = zamiast(() => s.kosztJednostki(o, j).material); return `${j === 'taran' ? 'Taran' : 'Wojownik'}: ${po} mat. zamiast ${przed}.`; }
  if (u === 'izby') { const [po, przed] = zamiast(() => s.miejscWojownikow(o)); return `Miejsc dla wojska: ${po} zamiast ${przed}. Zajętych: ${s.wojskaOsady(o)}.`; }
  if (u === 'strzelnica') { const [po, przed] = zamiast(() => Math.round(s.czasSzkolenia(o, 'wojownik'))); return `Wojownik: ${po} s zamiast ${przed} s.`; }
  const szlaki = s.szlaki.filter((q) => q.z === o.id), daje = szlaki.reduce((n, q) => n + q.daje, 0);
  if (u === 'sklad') { const [po, przed] = zamiast(() => s.ileSzlakow(o, b)); return `Najwięcej szlaków: ${po} zamiast ${przed}. Teraz działa ${szlaki.length}.`; }
  const [po, przed] = zamiast(() => s.zeSzlaku(b));
  return szlaki.length ? `Szlaki przywiozą ${raz((daje * po) / przed)} na minutę zamiast ${raz(daje)}.` : 'Teraz nie działa stąd żaden szlak.';
}
/** Dwie karty z wyborem, postęp prac albo to, co budynek już umie. */
export function ulepszenie(s: Stan, g: number, b: Budynek): string {
  const o = s.osada(b.osada), wybor = doWyboru(b.rodzaj), moj = o.gracz === g;
  if (b.ulepszenie) return `<h3>Ulepszony: ${mala(BUDYNKI[b.rodzaj].nazwa)}</h3><p>${ULEPSZENIA[b.ulepszenie].daje}</p>${b.ulepszenie === 'lesniczowka' && moj ? las(s, b) : ''}`;
  if (!wybor.length || !moj || b.budowa || b.ogien) return '';
  if (b.przerabia) {
    const q = b.przerabia;
    return `<h3>Powstaje: ${mala(ULEPSZENIA[q.na].nazwa)}</h3>${pasekPracy(1 - q.praca / q.razem)}<p>${o.wolni ? 'Pracują wolni, a budynek cały czas działa.' : 'Nikt nie jest wolny, więc idzie to bardzo powoli.'}</p>${akcja('przerwij', 'Przerwij ulepszenie', 'Oddaje cały koszt.', null)}`;
  }
  const [a, c] = wybor.map((u) => ULEPSZENIA[u].nazwa);
  if (o.poziom < ULEPSZA_OD) return `<h3>Ulepszenie</h3><p>Gdy ${o.nazwa} osiągnie poziom ${POZIOMY_OSADY[ULEPSZA_OD].nazwa}, wybierzesz tu jedno z dwóch: ${a} albo ${c}.</p>`;
  const k = s.kosztPrzerobki(o, b.rodzaj), takie = s.budynkiOsady(o.id).filter((q) => q.rodzaj === b.rodzaj && !q.ulepszenie && !q.przerabia && !q.budowa && !q.ogien);
  return `<h3>Ulepsz: jedno z dwóch, na stałe</h3><div class="dwie">${wybor.map((u) => {
    const op = ULEPSZENIA[u], zle = s.czemuNie(g, { typ: 'przerob', budynek: b.id, na: u }), n = op.jeden ? 1 : takie.length, stac = s.gracze[g].material >= k * n;
    return `<div class="karta" data-u="${u}"><b>${op.nazwa}</b><p>${op.daje}</p><p class="tu">${tu(s, b, u)}</p><button data-a="przerob" ${zle ? 'disabled' : ''}>Wybierz, ${k} mat.</button>${n > 1 && stac && !zle ? `<button class="wszystkie" data-a="przerobWszystkie">Wszystkie ${n} za ${k * n}</button>` : ''}${zle ? `<small class="minus">${zle}</small>` : ''}</div>`;
  }).join('')}</div><p>Praca trwa ${Math.ceil(PRZEROBKA[b.rodzaj]!.praca / 2)} s, gdy pomagają dwie wolne osoby.</p>`;
}
/** Jak gęsty jest już las leśniczego i kto się w nim kryje. */
function las(s: Stan, b: Budynek): string {
  const o = s.osada(b.osada), n = wLesie(s, b), gesto = s.posadzone.some((d) => Math.hypot(d.x - b.x, d.z - b.z) <= BUDYNKI.drwal.zasieg! && s.wLesie(o.gracz, d) === b), ukryci = s.wojna.rotyGracza(o.gracz).filter((q) => q.ukryta && s.wLesie(o.gracz, q) === b).reduce((k, q) => k + q.ludzie.length, 0);
  return `<dl><dt>Drzew w zasięgu</dt><dd>${n}</dd><dt>Można się tu ukryć</dt><dd>${gesto ? 'tak' : `jeszcze nie, potrzeba ${LESNICZOWKA.drzew} drzew obok siebie`}</dd>${ukryci ? `<dt>Ukrytych żołnierzy</dt><dd>${ukryci}</dd>` : ''}</dl>`;
}
/** Podpowiedź, dopóki gracz niczego jeszcze nie ulepszył, a także wtedy, gdy tartakowi kończy się las. */
export function radaUlepszen(s: Stan, g: number, os: Osada[]): string {
  const moje = os.flatMap((o) => s.budynkiOsady(o.id)), pokaz = (b: Budynek) => ` <button data-b="${b.id}">Pokaż</button>`;
  const suchy = moje.find((b) => b.ulepszenie === 'tartak' && !b.budowa && wLesie(s, b) < DRZEW_NA_DRWALA);
  if (suchy) return `${s.osada(suchy.osada).nazwa}: tartakowi kończy się las. Leśniczówka w pobliżu posadzi nowe drzewa, a jeśli jej nie chcesz, rozbierz go i postaw drwala gdzie indziej.${pokaz(suchy)}`;
  if (moje.some((b) => b.ulepszenie || b.przerabia)) return '';
  const o = os.find((q) => q.poziom >= ULEPSZA_OD && q.wolni > 0), b = o && ['pole', 'kamieniolom', 'drwal', 'chata'].map((r) => s.budynkiOsady(o.id).find((q) => q.rodzaj === r && !q.budowa && !q.ogien)).find(Boolean);
  return b && s.gracze[g].material > s.kosztPrzerobki(o, b.rodzaj) + 30 ? `${o.nazwa}: masz zapas materiałów. Kliknij dowolny budynek i wybierz dla niego jedno z dwóch ulepszeń.${pokaz(b)}` : '';
}
