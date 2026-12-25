// Pasek zaznaczonych oddziałów: kto to, w jakim jest stanie, na co się nadaje i co można mu kazać.
import { duza, odmiana, proc, zolnierzy } from './napisy';
import { ukryty, zycie, type Rota } from './pole';
import { nazwaZnaku, rysunekZnaku } from './napisyZnakow';
import { JEDNOSTKI, LESNICZOWKA, OPARY, PLATNERZ, POLE, PROPORZEC, TROFEUM, WALKA, WETERAN, ZNAKI, type Jednostka, type Ktokolwiek } from './zasady';

/** Znaki rodzajów wojska: te same na pasku, na chorągiewkach i przy szkoleniu. */
export const ZNAK: Record<Ktokolwiek, string> = {
  wojownik: 'M2.500 12.500 11 2M8.600 2.200 11.300 1.700 10.900 4.400M2.200 4.500h5v2.700c0 1.700-1.200 2.600-2.500 3.200C3.400 9.800 2.200 8.900 2.200 7.200z',
  lucznik: 'M3.500 1.500c6 1.500 6 9.500 0 11M3.500 1.500v11M1.500 7h10.500M9.900 5 12 7 9.900 9',
  zbrojny: 'M2.500 2.200h9v4.300c0 3.200-2.300 5-4.500 6-2.200-1-4.500-2.800-4.500-6zM7 2.200v10.300M2.500 5.800h9',
  konny: 'M4 12.700c0-3 .400-4.300 1.900-5.600L3.300 8.300 2 6.500 5.800 2.900 7.500 1.300v1.800c2.700.700 4 3.300 4 6.100v3.500',
  lowca: 'M7 12.700V1.500M3.300 2v2.700c0 2.600 7.400 2.600 7.400 0V2M5 10h4',
  taran: 'M1 5.800h8.600l3.200 1.600L9.600 9H1zM2.800 9v3.200M7.800 9v3.200M1.500 3h7.500M5.200 3v2.800',
  mlotnik: 'M2.800 2h8.400v3.800H2.800zM7 5.800v6.900',
  mglarz: 'M1.500 4.200c2-2 3.300 1.600 5.500 0s3.500-1.600 5.500 0M1.500 7.200c2-2 3.300 1.600 5.500 0s3.500-1.600 5.500 0M1.500 10.200c2-2 3.300 1.600 5.500 0s3.500-1.600 5.500 0',
  turBojowy: 'M1.500 1.800c0 3 1.500 4.200 3.300 4.200h4.400c1.800 0 3.300-1.200 3.300-4.200M4.300 6l.9 4.500L7 12.500l1.800-2L9.700 6',
  katapulta: 'M1.500 12.300h11M3.500 12.300 7 6.500l3.500 5.800M8.300 8.600 3.500 2.800M1.900 4 4.700 1.700',
  wilkOswojony: 'M2.700 1.700 4.600 4.200h4.800l1.900-2.500v5.200L9 10.200 7 12.700 5 10.200 2.700 6.900zM5.200 7h.1M8.700 7h.1',
  utopiecOswojony: 'M7 1.500c3 3.500 4.300 5.200 4.300 7.200a4.300 4.300 0 0 1-8.600 0C2.700 6.700 4 5 7 1.500zM5.300 8.500h.1M8.600 8.500h.1',
  ghulOswojony: 'M2.800 6.300c0-6.200 8.400-6.200 8.400 0 0 1.600-1 2.400-1.700 2.800v2.900h-5V9.100c-.7-.4-1.700-1.200-1.700-2.800zM5.200 6.300v.5M8.800 6.300v.5M7 9.800V12',
  pies: 'M3.200 2.500 5 4h4l1.800-1.500 1 4.500-1.800.5V9L7 12.500 4 9V7.500L2.200 7zM5.600 7h.1M8.300 7h.1',
  wilk: 'M2.700 1.700 4.600 4.200h4.800l1.900-2.500v5.200L9 10.200 7 12.700 5 10.200 2.700 6.900zM5.200 7h.1M8.700 7h.1',
  utopiec: 'M7 1.500c3 3.500 4.300 5.200 4.300 7.200a4.300 4.300 0 0 1-8.600 0C2.700 6.700 4 5 7 1.500zM5.300 8.500h.1M8.600 8.500h.1',
  ghul: 'M2.800 6.300c0-6.200 8.400-6.200 8.400 0 0 1.600-1 2.400-1.700 2.800v2.900h-5V9.100c-.7-.4-1.700-1.200-1.700-2.800zM5.200 6.300v.5M8.800 6.300v.5M7 9.800V12',
  leszy: 'M2 11.500h10l1-7.500-3.300 3L7 2 4.300 7 1 4z', gryf: 'M2 11.500h10l1-7.500-3.300 3L7 2 4.300 7 1 4z', zmora: 'M2 11.500h10l1-7.500-3.300 3L7 2 4.300 7 1 4z', kosciej: 'M2 11.500h10l1-7.500-3.300 3L7 2 4.300 7 1 4z', zmij: 'M2 11.500h10l1-7.500-3.300 3L7 2 4.300 7 1 4z',
};
/** Znak oddziału jako mały rysunek. */
export const znakIkona = (nr: number): string => `<svg class="znak" viewBox="0 0 14 14"><path d="${rysunekZnaku(nr)}"/></svg>`;
export const ikona = (k: Ktokolwiek): string => `<svg viewBox="0 0 14 14"><path d="${ZNAK[k]}"/></svg>`;

/** Jak używać każdego rodzaju wojska. Liczby są prosto z zasad, więc nie rozminą się z tym, co dzieje się w polu. */
export const JAK: Record<Jednostka, string> = {
  wojownik: `Włócznie w stojącym szeregu zatrzymują szarżę konnych, a tarcza z przodu zatrzymuje ${proc(WALKA.tarcza)} strzał. Uważaj na wroga od tyłu.`,
  lucznik: `Strzela na ${POLE.lucznik.zasieg} m, z wyższego tarasu dalej. Trzymaj go za piechotą: gdy ktoś do niego dobiegnie, bije ${Math.round(1 / WALKA.strzelecZBliska)} razy słabiej.`,
  zbrojny: 'Najtwardszy w szeregu, ale wolny. Postaw go na środku, a resztą zajdź wroga z boku.',
  konny: `Po ${WALKA.rozbieg} m rozpędu pierwszy cios jest ${WALKA.szarza} razy mocniejszy. Uderzaj w łuczników i w plecy, nie od przodu na włócznie.`,
  lowca: 'Weź go na legowiska i bossy: bestie bije 4 razy mocniej. Z ludźmi walczy jak wojownik.',
  taran: 'Kruszy mur i bramę, z ludźmi nie walczy. Prowadź go za piechotą, bo sam się nie obroni.',
  mlotnik: 'Walczy z ludźmi i sam kruszy mur. Wolny, więc niech reszta na niego zaczeka.',
  mglarz: `Mgła na ${WALKA.mglaSiega} m dookoła osłabia ciosy wroga. Trzymaj go tuż za pierwszym szeregiem.`,
  turBojowy: 'Szarżuje jak konny i taranuje mury rogami. Dobry na początek szturmu.',
  katapulta: `Rzuca na ${POLE.katapulta.zasieg} m, także ponad murem, i rani stojących obok siebie. Bardzo wolna i bezbronna z bliska.`,
  wilkOswojony: 'Szybki. W watasze bije mocniej, więc trzymaj wilki razem i poluj na łuczników.',
  utopiecOswojony: 'Długo wytrzyma w pierwszym szeregu. W wodzie, jak wszyscy, idzie wolniej.',
  ghulOswojony: 'Zjada poległych i rośnie w siłę. Trzymaj go blisko walki, nawet gdy jej nie prowadzi.',
};
/** Jaka część zdrowia została oddziałowi. */
export const zdrowie = (roty: Rota[]): number => { let ma = 0, moze = 0; for (const q of roty) for (const u of q.ludzie) { ma += u.hp; moze += zycie(q.kto); } return moze ? Math.min(1, ma / moze) : 0; };
const co = (q: Rota): string => (q.faza === 'walczy' ? 'walczy' : q.odwrot ? 'wycofuje się' : q.faza === 'idzie' ? (q.cel?.co === 'budynek' ? 'idzie z ogniem' : q.cel ? 'idzie do ataku' : q.wMgle ? 'idzie we mgle' : 'idzie') : q.straz ? 'na straży' : q.cel?.co === 'budynek' ? 'podkłada ogień' : q.ukryta ? 'ukryty w lesie' : q.wMgle ? 'ukryty we mgle' : 'stoi');
const PRZYCISKI: [string, string, string, string][] = [
  ['stoj', 'Stój', 'F', 'Zatrzymuje oddziały tam, gdzie są'],
  ['polowa', 'Połowa', 'X', 'Zostawia zaznaczoną połowę wojska, a samotny oddział dzieli na dwa'],
  ['polacz', 'Połącz', 'C', 'Uzupełnia niepełne oddziały żołnierzami stojącymi obok'],
  ['dodomu', 'Do domu', 'B', 'Wracają do najbliższej osady, tam rany goją się szybciej'],
];
/** Co oddział zyskał dzięki nagrodom: zbroje, weteranów i proporzec. */
const wyposazenie = (roty: Rota[]): string[] => {
  const l = roty.flatMap((q) => q.ludzie), zbroje = l.filter((u) => u.zbroja).length, weterani = l.filter((u) => u.weteran).length;
  return [zbroje ? `w zbrojach ${zbroje}` : '', weterani ? odmiana(weterani, 'weteran', 'weterani', 'weteranów') : '', roty.some((q) => q.proporzec) ? 'z proporcem' : '', ...(roty.length > 1 ? [...new Set(roty.filter((q) => q.znak).map((q) => nazwaZnaku(q.znak)))] : [])].filter(Boolean);
};
export function panelOddzialow(roty: Rota[], naCzas: (q: Rota) => string, niesie: (q: Rota) => string): string {
  if (!roty.length) return '';
  const n = roty.reduce((s, q) => s + q.ludzie.length, 0), rodzaje = [...new Set(roty.map((q) => q.kto))], jeden = rodzaje.length === 1 ? (rodzaje[0] as Jednostka) : null, robi = [...new Set(roty.map(co))];
  const oddzial = (q: Rota) => { const z = zdrowie([q]); return `<button data-rota="${q.id}" title="${duza(JEDNOSTKI[q.kto].nazwa[1])}: ${q.ludzie.length}, zdrowie ${proc(z)}, ${co(q)}${niesie(q) ? `, niesie: ${niesie(q)}` : ''}${naCzas(q)}" class="${q.faza === 'walczy' ? 'walczy' : ''} ${niesie(q) ? 'niesie' : ''}">${ikona(q.kto)}<b>${q.ludzie.length}</b><i style="width:${Math.round(z * 100)}%" class="${z < 0.4 ? 'zle' : ''}"></i></button>`; };
  const sam = roty.length === 1 ? roty[0] : null, nowicjusze = sam ? sam.ludzie.filter((u) => !u.weteran).length : 0;
  const tytul = sam?.znak ? `${znakIkona(sam.znak)}${nazwaZnaku(sam.znak)}, ${odmiana(n, ...JEDNOSTKI[sam.kto].nazwa)}` : jeden && roty.length === 1 ? duza(odmiana(n, ...JEDNOSTKI[jeden].nazwa)) : `${odmiana(roty.length, 'oddział', 'oddziały', 'oddziałów')}, ${zolnierzy(n)}`;
  const nosi = roty.map(niesie).find(Boolean), nowe = [...wyposazenie(roty), ...(sam && !sam.znak && sam.bitew ? [`przeżyte bitwy: ${sam.bitew}`] : [])];
  const rada = nosi ? `Niesie: ${nosi}. Idzie o ${proc(1 - TROFEUM.wolniej)} wolniej, a gdy przegra, trofeum weźmie zwycięzca. Reszta niech idzie razem z nim.` : roty.every((q) => q.ukryta) ? `Rywal nie widzi tu nikogo, dopóki sam nie podejdzie na ${LESNICZOWKA.zdradza} m. Sami z siebie nie ruszą: czekają na Twój rozkaz albo na wroga tuż obok.` : roty.every(ukryty) ? `Jesienna mgła w dolinie ukrywa ten oddział, także w marszu. Zdradzi go obcy żołnierz albo budynek bliżej niż ${OPARY.zdradza} m i światło latarni.` : sam?.znak && nowicjusze ? `Starzy uczą nowych: gdy oddział stoi, co ${ZNAKI.uczy} s jeden żołnierz zostaje weteranem. Jeszcze ${nowicjusze}.` : jeden && JAK[jeden] ? JAK[jeden] : 'Przeciągnij prawym przyciskiem, a staną w linii: piechota z przodu, strzelcy za nią, konni na skrzydłach.';
  return `<div class="kto"><b>${tytul}</b><small>${robi.join(', ')}, zdrowie ${proc(zdrowie(roty))}</small>${nowe.length ? `<small class="nowe" title="Zbroja: +${proc(PLATNERZ.zycie - 1)} wytrzymałości. Weteran: +${proc(WETERAN.atak - 1)} siły ciosu. Proporzec: +${proc(PROPORZEC.razy - 1)} siły ciosu wszystkich w pobliżu. Po bitwie, w której padło co najmniej ${WETERAN.padlo} wrogów, oddział z największą liczbą przeżytych bitew, ale nie mniejszą niż ${ZNAKI.bitew}, dostaje własny znak i uczy nowych. Naraz możesz mieć ${ZNAKI.ile} takich oddziałów.">${nowe.join(', ')}</small>` : ''}</div><div class="roty">${roty.map(oddzial).join('')}</div><div class="rozkazy">${PRZYCISKI.map(([a, t, k, o]) => `<button data-w="${a}" title="${o} (${k})">${t}<kbd>${k}</kbd></button>`).join('')}</div><p>${rada}</p>`;
}
/** Krótko o oddziale pod kursorem. */
export const oOddziale = (roty: Rota[], czyj: string): string => {
  const w = new Map<Ktokolwiek, number>();
  for (const q of roty) w.set(q.kto, (w.get(q.kto) ?? 0) + q.ludzie.length);
  const znaki = roty.length === 1 && roty[0].znak ? `${znakIkona(roty[0].znak)}${nazwaZnaku(roty[0].znak)}, ` : '';
  return `<b>${znaki || ''}${(znaki ? (t: string) => t : duza)([...w].map(([k, n]) => (n === 1 && JEDNOSTKI[k].nazwa[0] === duza(JEDNOSTKI[k].nazwa[0]) ? JEDNOSTKI[k].nazwa[0] : odmiana(n, ...JEDNOSTKI[k].nazwa))).join(', '))}</b><p>${czyj}Zdrowie ${proc(zdrowie(roty))}.${roty.every((q) => q.ukryta) ? ' Ukryci w lesie: rywal ich nie widzi.' : ''}${wyposazenie(roty).length ? ` ${duza(wyposazenie(roty).join(', '))}.` : ''}</p>`;
};
