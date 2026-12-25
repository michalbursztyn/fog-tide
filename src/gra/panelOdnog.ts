// Budynki odnóg na ekranie: co który robi w tej chwili, czego jeszcze brakuje, rady i wieści o nich.
// Liczby biorą się z tych samych funkcji, których używają zasady.
import type { Punkt } from '../mapa/swiat';
import { duza, mala, odmiana, proc } from './napisy';
import type { ZdarzenieGrodu } from './grody';
import type { Budynek, Osada, Stan } from './stan';
import { dlugosc } from './teren';
import { BUDYNEK_ODNOGI, BUDYNKI, JEDNOSTKI, KANTOR, KLATKI, KOMPANIA_CO, OGIEN, PASTWISKA, SMOLARNIA, SZYB, TREBUSZ, WROTA, type Jednostka, type Odnoga, type Rodzaj } from './zasady';

const odl = (a: Punkt, b: Punkt) => Math.hypot(a.x - b.x, a.z - b.z);
const BESTIE: Jednostka[] = ['wilkOswojony', 'utopiecOswojony', 'ghulOswojony'];
/** Jedno zdanie o budynku tam, gdzie gracz dopiero wybiera odnogę. */
const KROTKO: Partial<Record<Rodzaj, string>> = {
  przystan: 'wyżywi więcej ludzi niż pole', zagroda: 'tury bojowe rosną w niej same i za darmo', szyb: 'znaleziska są częstsze, a co trzecie to skarb', smolarnia: 'katapulty rzucają płonącą smołą',
  klatki: 'bestie ze wszystkich krain i taniej', trebusz: `rzuca w mury rywala z ${TREBUSZ.siega} m`, kantor: 'kompanie weteranów w zbrojach, dwa razy częściej', wrota: 'wojsko przechodzi przez mgłę prosto pod dom rywala',
};
export const budynekOdnogi = (q: Odnoga): string => { const r = BUDYNEK_ODNOGI[q]; return `Własny budynek: ${mala(BUDYNKI[r].nazwa)}, ${KROTKO[r]}.`; };

const swoj = (s: Stan, o: Osada): Budynek | undefined => s.budynkiOsady(o.id).find((b) => b.rodzaj === BUDYNEK_ODNOGI[o.odnoga!]);
/** Najbliższa osada rywala, o której gracz wie. */
const znana = (s: Stan, g: number, p: Punkt): Osada | undefined => s.osady.filter((q) => q.gracz !== g && s.mgla.zna(g, q)).sort((a, b) => odl(a, p) - odl(b, p) || a.id - b.id)[0];
const sekundy = (n: number): string => `za ${Math.max(0, Math.ceil(n))} s`;

/** Co ten budynek robi właśnie teraz albo co robiłby w tym miejscu. */
export function rzedyGrodu(s: Stan, o: Osada, r: Rodzaj, b: Punkt & Partial<Budynek>): [string, string][] {
  const stoi = b.id !== undefined && !b.budowa, w: [string, string][] = [];
  if (r === 'zagroda') {
    const szybko = PASTWISKA.includes(o.biom);
    w.push(['Następny tur', !stoi ? `co ${s.grody.coIleTur(o)} s` : s.grody.wolnych(o) < 1 ? 'nie ma na niego miejsca w wojsku' : sekundy(o.zegar.zagroda)], [szybko ? 'Otwarta ziemia' : 'Zwykła ziemia', `co ${s.grody.coIleTur(o)} s`], ['Szkolony kosztuje', `${s.kosztJednostki(o, 'turBojowy').zywnosc} żywności, a ten nic`]);
  }
  if (r === 'szyb') {
    const zostalo = SZYB.skarb - (o.zegar.wykopane % SZYB.skarb), komu = s.grody.bezSkarbu(o.gracz);
    w.push(['Następne znalezisko', stoi ? sekundy(o.znajdzie) : `${proc(1 - SZYB.czeka)} szybciej`], ['Skarb', !komu ? 'każda osada ma już swój' : zostalo === 1 ? 'będzie w następnym' : `za ${odmiana(zostalo, 'znalezisko', 'znaleziska', 'znalezisk')}`]);
    if (komu) w.push(['Miejsce na skarb ma', komu.nazwa]);
  }
  if (r === 'smolarnia') { const n = s.wojna.pole.roty.filter((q) => q.gracz === o.gracz && q.kto === 'katapulta').reduce((k, q) => k + q.ludzie.length, 0); w.push(['Twoje katapulty', String(n)], ['Podpalają', `${SMOLARNIA.razy} razy szybciej`], ['Pożar po nich gasi się', `${SMOLARNIA.gasnie} razy dłużej`]); }
  if (r === 'klatki') for (const j of BESTIE) { const { zywnosc: k } = s.kosztJednostki(o, j); w.push([duza(JEDNOSTKI[j].nazwa[1]), stoi ? `${k} żywności zamiast ${Math.round(k / KLATKI.cena)}` : `${Math.round(k * KLATKI.cena)} żywności`]); }
  if (r === 'trebusz') {
    const c = s.grody.cel(o, b as Budynek), brak = s.gracze[o.gracz].material < TREBUSZ.koszt;
    if (c) { w.push(['Rzuca w mur', `${c.osada.nazwa}, ${Math.round(odl(b, c.odcinek))} m`], ['Ten odcinek ma jeszcze', c.odcinek.zycie > 0 ? `${Math.ceil(c.odcinek.zycie)} z ${s.zycieOdcinka(c.osada, c.odcinek.brama)}` : 'wyłom, nikt go nie zatka']); if (stoi) w.push(['Następny rzut', b.wstrzymany ? 'wstrzymany' : brak ? 'gdy będą materiały' : sekundy(o.zegar.trebusz)]); }
    else { const q = znana(s, o.gracz, b); w.push([`Mur rywala w zasięgu ${TREBUSZ.siega} m`, q ? `żaden, najbliższa osada jest ${Math.round(odl(q, b))} m stąd` : 'nie znasz jeszcze żadnego']); }
    w.push(['Rzut', `${TREBUSZ.mur} mniej muru za ${TREBUSZ.koszt} mat.`], ['Oblegających razi z', `${TREBUSZ.obrona} m, za darmo`]);
  }
  if (r === 'kantor') w.push(['Następna kompania', o.kompania > 0 ? sekundy(o.kompania) : 'czeka na zapłatę'], ['Stawia się', `co ${KOMPANIA_CO * KANTOR.czeka} s zamiast co ${KOMPANIA_CO}`]);
  if (r === 'wrota') {
    const q = znana(s, o.gracz, b);
    if (q) {
      const pieszo = dlugosc(s.drogaOd(o, q.x, q.z)), stad = dlugosc(s.drogaOd(q, b.x, b.z));
      if (pieszo && stad) w.push([`Do osady ${q.nazwa}`, `${Math.round(stad)} m zamiast ${Math.round(pieszo)}`], ['Oszczędza', pieszo - stad >= WROTA.zysk ? `${Math.round(pieszo - stad)} m drogi` : 'za mało, pójdą pieszo']);
    }
    w.push(['Od głównego budynku', `${Math.round(odl(o, b))} m`]);
  }
  return w;
}
/** Część panelu osady: budynek tej odnogi, a gdy go nie ma, przycisk, który pozwala go postawić. */
export function budynekGrodu(s: Stan, o: Osada): string {
  const r = o.odnoga && BUDYNEK_ODNOGI[o.odnoga];
  if (!r || r === 'przystan') return '';
  const b = swoj(s, o), op = BUDYNKI[r];
  if (b) {
    const stan = b.ogien ? 'płonie' : b.budowa ? 'w budowie' : b.wstrzymany ? 'praca wstrzymana' : !b.pracuje ? 'brakuje ludzi do pracy' : rzedyGrodu(s, o, r, b).slice(0, 1).map(([k, w]) => `${mala(k)}: ${w}`).join('');
    return `<p class="tu"><b>${op.nazwa}</b>, ${stan}.</p><button class="mapa" data-a="naMape" data-p="${Math.round(b.x)},${Math.round(b.z)}">Pokaż na mapie</button>`;
  }
  const koszt = s.kosztBudynku(o, r), brak = Math.ceil(koszt - s.gracze[o.gracz].material);
  return `<p><b>${op.nazwa}.</b> ${op.opis}</p><button class="glowny" data-a="postawNagrode" data-r="${r}">Postaw, ${koszt} mat.</button>${brak > 0 ? `<small class="minus">Brakuje materiałów: ${brak}</small>` : ''}`;
}
/** Ostrzeżenie w panelu osady, w której mur bije trebusz. */
export function podOstrzalem(s: Stan, o: Osada): string {
  if (s.czas - o.ostrzal > TREBUSZ.co * 2 || !o.mur) return '';
  const b = s.budynki.filter((q) => q.rodzaj === 'trebusz' && s.osada(q.osada).gracz !== o.gracz && odl(q, o) < TREBUSZ.siega + 60).sort((x, y) => odl(x, o) - odl(y, o))[0];
  return `<h3 class="minus">Trebusz rywala rzuca w mur</h3><p>Dopóki spadają głazy, nikt go nie naprawi. Spal albo zburz trebusz${b ? `: stoi ${Math.round(odl(b, o))} m stąd` : ''}.</p>${b ? `<button class="mapa" data-a="naMape" data-p="${Math.round(b.x)},${Math.round(b.z)}">Pokaż na mapie</button>` : ''}`;
}

/** Gród, który ma już za co postawić swój budynek, a jeszcze tego nie zrobił. */
export function radaGrodu(s: Stan, g: number, os: Osada[]): string {
  for (const o of os) {
    const r = o.odnoga && BUDYNEK_ODNOGI[o.odnoga];
    if (!r || r === 'przystan' || swoj(s, o) || s.gracze[g].material < s.kosztBudynku(o, r) || (r === 'wrota' && !znana(s, g, o))) continue;
    return `${o.nazwa}: ten gród może postawić coś, czego nie ma żaden inny. To ${mala(BUDYNKI[r].nazwa)}: ${KROTKO[r]}. <button data-o="${o.id}">Pokaż</button>`;
  }
  return '';
}
export function wiescGrodu(s: Stan, g: number, z: ZdarzenieGrodu): { tekst: string; pilne?: boolean } {
  const o = s.osady.find((q) => q.id === z.osada), cel = s.osady.find((q) => q.id === z.na);
  if (z.co === 'ostrzal' && cel?.gracz === g) return { tekst: `${cel.nazwa}: trebusz rywala rzuca w mur. Dopóki spadają głazy, nikt go nie naprawi`, pilne: true };
  if (!o || z.gracz !== g) return { tekst: '' };
  return { tekst: z.co === 'tur' ? `${o.nazwa}: w zagrodzie dorósł tur bojowy` : z.co === 'skarb' ? `${o.nazwa}: w szybie znaleźli skarb. Leży obok i czeka na oddział` : `${o.nazwa}: trebusz rzuca w mur, ${cel?.nazwa ?? 'osada rywala'}` };
}
/** O ile szybciej podpalają katapulty tego gracza niż jeden człowiek. */
export const silaKatapulty = (s: Stan, g: number): number => OGIEN.katapulta * (s.trofea.ma(g, 'smolarnia') ? SMOLARNIA.razy : 1);
