// Pory roku w panelu: co teraz daje i zabiera każda z nich, zapowiedzi, rady i to, czy zapasów starczy do wiosny.
import { minuty, odmiana, razy } from './napisy';
import type { Stan } from './stan';
import type { ZdarzeniePory } from './pory';
import { OPARY, PLON, ROK, SUSZA, type Pora } from './zasady';

const NAZWA: Record<Pora, [teraz: string, przyjdzie: string, doKiedy: string]> = {
  wiosna: ['Wiosna', 'wiosna', 'do wiosny'], lato: ['Lato', 'lato', 'do lata'], jesien: ['Jesień', 'jesień', 'do jesieni'], zima: ['Zima', 'zima', 'do zimy'],
};
/** Znaczki pór: kwiat, słońce, liść i płatek śniegu. */
const ZNAK: Record<Pora, string> = {
  wiosna: '<circle cx="12" cy="12" r="2.6"/><path d="M12 9.400C9.500 7 10 3.500 12 3.500S14.500 7 12 9.400M14.500 11.200c.6-3.400 4-4.500 5.300-2.800s-1.600 3.900-5.300 2.800M13.600 14.100c3.400.4 4.500 3.700 3 5s-3.700-1.200-3-5M10.400 14.100c-3.400.4-4.500 3.700-3 5s3.700-1.200 3-5M9.500 11.200c-.6-3.400-4-4.500-5.300-2.800s1.600 3.900 5.300 2.800"/>',
  lato: '<circle cx="12" cy="12" r="4.300"/><path d="M12 2.500v2.700M12 18.800v2.700M2.500 12h2.700M18.800 12h2.700M5.300 5.300l1.900 1.900M16.800 16.800l1.900 1.900M18.700 5.300l-1.900 1.900M7.200 16.800l-1.900 1.900"/>',
  jesien: '<path d="M5 20C5 10 10 4.500 20 4c.3 9.500-5 14.500-12.500 14M5 20c2-5 5.500-8.500 10-11"/>',
  zima: '<path d="M12 2.500v19M3.800 7.200l16.400 9.600M20.200 7.200 3.800 16.800M9.800 4.300 12 6.500l2.200-2.200M9.800 19.700 12 17.500l2.200 2.200M4.300 11l2.900-.9-.7-3M19.700 13l-2.900.9.7 3M19.700 11l-2.900-.9.7-3M4.300 13l2.900.9-.7 3"/>',
};
export const znakPory = (p: Pora): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ZNAK[p]}</svg>`;

/** Co się dzieje w tej porze: zawsze jedna rzecz dla gospodarza i jedna dla wojska. */
export function coDaje(s: Stan, p: Pora): string {
  if (p === 'wiosna') return `Woda zalewa ${odmiana(s.pory.zalewane.length, 'bród', 'brody', 'brodów')} z ${s.teren.swiat.brody.length}, te z tyczkami na brzegach. Wojsko musi iść mostem albo innym brodem. Pola dają tyle co zwykle.`;
  if (p === 'lato') return `Wszystko jest suche. Budynek zajmuje się ogniem ${razy(SUSZA.szybciej)} szybciej, a pożar przeskakuje ${razy(SUSZA.dalej)} dalej. Studnie nadal przed tym chronią.`;
  if (p === 'jesien') return `Żniwa: pola dają ${razy(PLON.jesien)} więcej. Nad rzeką i na najniższym tarasie leży mgła, która ukrywa wojsko, także w marszu. Zdradza je dopiero ktoś obcy bliżej niż ${OPARY.zdradza} m.`;
  return 'Rzeka jest zamarznięta i wojsko przejdzie po lodzie w każdym miejscu. Pola nic nie dają, za to ludzie z pól są wolni: mogą budować, zbierać chrust i iść na wyprawy.';
}
/** Znaczek pory, jej nazwa i ile zostało do następnej. */
export function kalendarz(s: Stan): { html: string; tytul: string; pora: Pora } {
  const { teraz, nastepna, doKonca } = s.pory;
  return { pora: teraz, html: `${znakPory(teraz)}<b>${NAZWA[teraz][0]}</b><span>${NAZWA[nastepna][2]} ${minuty(doKonca)}</span>`, tytul: `${coDaje(s, teraz)}\n\nPotem ${NAZWA[nastepna][1]}. ${coDaje(s, nastepna)}` };
}
/** Czy zapasów starczy do wiosny. Pusty napis wiosną i latem, bo wtedy jeszcze za wcześnie na taki rachunek. */
export function spichlerz(s: Stan, ja: number): string {
  const { teraz } = s.pory, { zje, bedzie } = s.pory.zima(ja);
  if ((teraz !== 'jesien' && teraz !== 'zima') || zje < 1) return '';
  const starczy = bedzie >= zje;
  return `<small class="${starczy ? 'plus' : 'minus'}" title="${teraz === 'zima' ? `Do wiosny osady zjedzą jeszcze około ${Math.round(zje)}, a w spichlerzach jest ${Math.round(bedzie)}.` : `Zima potrwa ${minuty(ROK.pora)} i zje około ${Math.round(zje)}. Przy takim bilansie jak teraz na jej początku będzie około ${Math.round(bedzie)}.`} Każdy nowy mieszkaniec i żołnierz też będzie jadł.">${teraz === 'zima' ? 'do wiosny' : 'zima'} zje ${Math.round(zje)}</small>`;
}
export function wiescPory(s: Stan, z: ZdarzeniePory): { tekst: string; pilne: boolean } {
  if (!z.wkrotce) return { tekst: { wiosna: 'Wiosna: lód puścił i woda zalała część brodów', lato: 'Lato: wszystko wyschło i łatwo o pożar', jesien: 'Jesień: żniwa, a w dolinach mgła', zima: 'Zima: rzeka zamarzła, po lodzie przejdzie każdy' }[z.pora], pilne: false };
  const za = `Za ${ROK.zapowiedz} sekund`;
  return { tekst: { wiosna: `${za} wiosna: lód pęka, zabierz z niego wojsko`, lato: `${za} lato: wszystko wyschnie i łatwo o pożar`, jesien: `${za} jesień: żniwa i mgła w dolinach`, zima: `${za} zima: pola przestaną dawać żywność` }[z.pora], pilne: z.pora === 'zima' || z.pora === 'wiosna' };
}
/** Rady, które mają sens tylko w tej porze. */
export function radaPory(s: Stan, ja: number): string {
  const { teraz } = s.pory, { zje, bedzie } = s.pory.zima(ja), pola = s.budynki.filter((b) => b.rodzaj === 'pole' && !b.budowa && s.osada(b.osada).gracz === ja).length;
  if (teraz === 'jesien' && bedzie < zje * 0.9) return `Zima zje około ${Math.round(zje)} żywności, a będzie jej około ${Math.round(bedzie)}. Postaw jeszcze pola, dopóki trwają żniwa, i nie szkol teraz na zapas: żołnierze też jedzą.`;
  if (teraz === 'zima' && bedzie < zje * 0.75 && s.gracze[ja].zywnosc > 0) return `Żywności może nie starczyć do wiosny. ${s.osadyGracza(ja).some((o) => !s.czemuNie(ja, { typ: 'handluj', osada: o.id, po: 'zywnosc' })) ? 'Kup ją u kupców' : 'Wyślij wolnych ludzi po zapasy albo upoluj zwierzynę'}, a do wiosny nowe pola nic nie dadzą.`;
  return teraz === 'zima' && s.pory.doKonca > ROK.pora - 60 && pola > 1 ? 'Ludzie z pól są wolni do wiosny. To dobra pora na budowę i wyprawy, a wojsko przejdzie prosto przez zamarzniętą rzekę.' : '';
}
/** Dopisek w panelu pola. */
export const opisPola = (s: Stan): string => (s.pory.teraz === 'zima' ? '<p>Zimą nic tu nie rośnie. Ludzie wrócą na wiosnę, a do tego czasu są wolni.</p>' : s.pory.teraz === 'jesien' ? `<p>Trwają żniwa: pole daje ${razy(PLON.jesien)} więcej niż zwykle.</p>` : '');
