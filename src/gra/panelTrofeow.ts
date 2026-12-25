// Trofea na ekranie: trzy karty w panelu osady, panel trofeum leżącego na mapie, oferty jarmarku, rady i wieści.
// Każda karta mówi, co odblokuje to miejsce, czego do niego brakuje i co można z tym zrobić od razu.
import type { Punkt } from '../mapa/swiat';
import { opis, type Lokacja } from './lokacje';
import { akcja, duza, liczba, mala, odmiana, opisLupu, pasekPracy, proc, zolnierzy } from './napisy';
import { srodek, type Rota } from './pole';
import type { Budynek, Osada, Stan } from './stan';
import type { Trofeum, ZdarzenieTrofeum } from './trofea';
import {
  BROWAR, BUDYNKI, CEGLY, DACHOWKI, DOZYNKI, GABLOTY, GOSCINIEC, JEDNOSTKI, KUCHNIA, LEGOWISKA, LUDZIE, MOST, NAGRODY, OFERTY, PAMIATKI, PLATNERZ, PROPORZEC, PSIARNIA, SKARBY, TROFEUM, WETERAN,
  type Bestia, type Gablota, type Kierunek, type Rodzaj, type Skarb,
} from './zasady';

const odl = (a: Punkt, b: Punkt) => Math.hypot(a.x - b.x, a.z - b.z);
export const GABLOTA: Record<Gablota, string> = { skarb: 'Skarb', bestia: 'Bestia', czyn: 'Czyn' };
const GLOWY: Record<Bestia, string> = { wilk: 'wilczy łeb', utopiec: 'głowa utopca', ghul: 'głowa ghula', leszy: 'poroże leszego', gryf: 'głowa gryfa', zmora: 'głowa Zmory', kosciej: 'czaszka Kościeja', zmij: 'łeb Żmija' };
export const nazwaTrofeum = (t: { co: 'skarb' | 'bestia'; rodzaj: Skarb | Bestia }): string => (t.co === 'skarb' ? PAMIATKI[t.rodzaj as Skarb] : GLOWY[t.rodzaj as Bestia]);
/** Znaki trzech miejsc: skrzynka, rogata głowa i chorągiew z gwiazdą. */
export const ZNAK_TROFEUM: Record<Gablota, string> = {
  skarb: '<path d="M2 6.500h10V12H2zM2 6.500 3.500 3h7L12 6.500M7 6.500v2.200M5.800 8.700h2.400"/>',
  bestia: '<path d="M4 6.200C1.500 5.500 1.500 3 2 1.500 3 3.300 4 3.800 5.200 4h3.600C10 3.800 11 3.300 12 1.500c.5 1.500.5 4-2 4.700l-.8 4L7 12.500l-2.200-2.300zM5.600 7.200h.1M8.300 7.200h.1"/>',
  czyn: '<path d="M3 12.800V1.500h8.500L9.500 4.500l2 3H3"/>',
};
export const znakTrofeum = (co: Gablota): string => `<svg viewBox="0 0 14 14">${ZNAK_TROFEUM[co]}</svg>`;
const naMape = (p: Punkt, co = 'Pokaż na mapie') => `<button class="mapa" data-a="naMape" data-p="${Math.round(p.x)},${Math.round(p.z)}">${co}</button>`;
/** Legowiska, z których zostaje głowa: „średnie albo duże”. */
const Z_GLOWA = LEGOWISKA.filter((l) => l.glowa).map((l) => l.nazwa).join(' albo ');

/** Najbliższe znane miejsce, z którego da się przynieść takie trofeum. */
export function zrodlo(s: Stan, o: Osada, co: 'skarb' | 'bestia'): Lokacja | undefined {
  return s.kraina.lokacje.filter((l) => {
    if (!s.mgla.odkryl(o.gracz, l)) return false;
    const op = opis(l);
    return co === 'skarb' ? !!op.skarb && !l.dala && (!l.zaloga || l.zaloga.gracz === o.gracz || !s.mgla.widzi(o.gracz, l)) : op.rodzaj === 'legowisko' && l.typ !== 'boss' && !l.pusta && !!LEGOWISKA[l.wielkosc].glowa;
  }).sort((a, b) => odl(a, o) - odl(b, o) || a.id - b.id)[0];
}
/** Trofea tego rodzaju, o których gracz wie i które mógłby jeszcze zabrać do tej osady. */
const doWziecia = (s: Stan, o: Osada, co: 'skarb' | 'bestia'): Trofeum[] => s.trofea.lista.filter((t) => t.co === co && s.trofea.zna(o.gracz, t) && !(t.gracz === o.gracz && t.osada && t.osada !== o.id && (t.rota || t.idzie))).sort((a, b) => odl(a, o) - odl(b, o) || a.id - b.id);
/** Druga kuchnia w państwie niczego nie doda, więc takie miejsce jest zawsze ostatnie. */
const powtarza = (s: Stan, o: Osada, co: Gablota): boolean => { const r = NAGRODY[o.kierunek!][co].budynek; return r === 'kuchnia' && !!s.trofea.juzJest(o, r); };
/** Osady, w których to miejsce jest jeszcze wolne i nic innego tam nie idzie, od najbliższej. */
export const wolneOsady = (s: Stan, g: number, t: Trofeum): Osada[] => s.osadyGracza(g).filter((o) => { const inne = s.trofea.wDrodze(o, t.co); return s.trofea.wolne(o, t.co) && (!inne || inne === t); }).sort((a, b) => Number(powtarza(s, a, t.co)) - Number(powtarza(s, b, t.co)) || odl(a, t) - odl(b, t) || a.id - b.id);
const nagrodaZ = (s: Stan, o: Osada, co: Gablota): Budynek | undefined => { const r = NAGRODY[o.kierunek!][co].budynek; return r && s.budynkiOsady(o.id).find((b) => b.rodzaj === r); };

type Klasa = 'ma' | 'mozna' | 'brak';
interface Karta { co: Gablota; klasa: Klasa; stan: string; ile?: number }
function karta(s: Stan, o: Osada, co: Gablota): Karta {
  const { trofea } = s, n = NAGRODY[o.kierunek!][co];
  if (o.trofea[co]) { const b = nagrodaZ(s, o, co); return { co, klasa: 'ma', stan: !n.budynek ? 'działa' : !b ? (powtarza(s, o, co) ? 'druga, zbędna' : 'do postawienia') : b.budowa ? 'w budowie' : b.ogien ? 'płonie' : trofea.dziala(o, n.budynek) ? 'działa' : 'bez obsady' }; }
  if (co === 'czyn') { const { ma, trzeba } = trofea.postep(o), ile = Math.min(1, ma / trzeba); return { co, klasa: ile > 0 ? 'mozna' : 'brak', stan: o.kierunek === 'wojna' ? 'do zdobycia' : `${Math.min(ma, trzeba)} z ${trzeba}`, ile: o.kierunek === 'wojna' ? undefined : ile }; }
  const t = trofea.wDrodze(o, co);
  if (t?.rota) return { co, klasa: 'mozna', stan: 'w drodze' };
  if (t?.idzie) return { co, klasa: 'mozna', stan: 'idą po nie' };
  if (doWziecia(s, o, co).some((q) => !q.rota)) return { co, klasa: 'mozna', stan: 'do zabrania' };
  return zrodlo(s, o, co) ? { co, klasa: 'mozna', stan: 'wiesz, skąd wziąć' } : { co, klasa: 'brak', stan: 'nieodkryte' };
}
/** Karta, która jest teraz najważniejsza: coś do postawienia, coś do zabrania, a potem najbliższy cel. */
const wazna = (l: Karta[]): Gablota => (l.find((k) => k.stan === 'do postawienia' || k.stan === 'do zabrania') ?? l.find((k) => k.klasa === 'mozna' && k.co !== 'czyn') ?? l.find((k) => k.klasa !== 'ma') ?? l[0]).co;

/** Ostrzeżenie, że to samo daje już inna osada. */
function juzJest(s: Stan, o: Osada, co: Gablota): string {
  const q = s.trofea.juzJest(o, NAGRODY[o.kierunek!][co].budynek);
  return !q ? '' : NAGRODY[o.kierunek!][co].budynek === 'kuchnia' ? `Taką kuchnię ma już ${q.nazwa}, a druga niczego nie doda.` : `Zniżkę masz już dzięki osadzie ${q.nazwa}. Tutaj zyskasz tylko dachówki.`;
}
/** Jak żyje nagroda, która nie jest budynkiem. */
function czynDziala(s: Stan, o: Osada): string {
  if (o.kierunek === 'zywnosc') return s.trofea.dozynki(o) ? `Trwają dożynki, jeszcze ${Math.ceil(DOZYNKI.trwa - o.zegar.dozynki)} s.` : `Następne dożynki za ${Math.ceil(DOZYNKI.co - o.zegar.dozynki)} s.`;
  if (o.kierunek === 'rzemioslo') return o.mur ? 'Zostaw łuczników w osadzie. Gdy podejdzie wróg, sami wejdą na mur.' : 'Czeka, aż mur znowu stanie.';
  const q = s.wojna.pole.roty.find((r) => r.proporzec === o.id && r.gracz === o.gracz);
  return q ? `Niosą go ${zolnierzy(q.ludzie.length)}, ${Math.round(odl(srodek(q), o))} m stąd.` : o.zegar.proporzec > 0 ? `Szyją nowy, jeszcze ${Math.ceil(o.zegar.proporzec)} s.` : 'Czeka na oddział z tej osady: nie strzelców, w którym większość jest stąd.';
}
/** To, co trzeba zrobić, żeby zapełnić puste miejsce, razem z przyciskami. */
function jakZdobyc(s: Stan, o: Osada, co: 'skarb' | 'bestia', roty: Rota[]): string {
  const { trofea } = s, t = trofea.wDrodze(o, co), nosza = roty.filter((q) => trofea.nosi(q)), skad = zrodlo(s, o, co);
  if (t?.rota) return `<p class="tu">Oddział niesie: ${nazwaTrofeum(t)}. Jest ${Math.round(odl(t, o))} m stąd. Idzie wolniej niż zwykle, więc pilnuj go: rywal może to odebrać.</p>${naMape(t, 'Pokaż oddział')}`;
  if (t?.idzie) return `<p class="tu">Oddział idzie po trofeum: ${nazwaTrofeum(t)}. Leży ${Math.round(odl(t, o))} m stąd.</p>${naMape(t)}`;
  let h = '';
  for (const q of doWziecia(s, o, co).slice(0, 2)) {
    if (q.rota) { h += `<p class="${q.gracz === o.gracz ? 'tu' : 'minus'}">${q.gracz === o.gracz ? `Twój oddział ma już: ${nazwaTrofeum(q)}.` : `Rywal niesie: ${nazwaTrofeum(q)}. Pobij ten oddział, a będzie Twoje.`}</p>${q.gracz === o.gracz ? akcja('przynies', 'Każ zanieść tutaj', `Jest ${Math.round(odl(q, o))} m stąd.`, s.czemuNie(o.gracz, { typ: 'przynies', trofeum: q.id, osada: o.id, roty: [] }), `data-n="${q.id}"`) : naMape(q, 'Pokaż oddział')}`; continue; }
    const zle = s.czemuNie(o.gracz, { typ: 'przynies', trofeum: q.id, osada: o.id, roty: nosza.map((r) => r.id) });
    h += akcja('przynies', `Przynieś: ${nazwaTrofeum(q)}`, `Leży ${Math.round(odl(q, o))} m stąd. Pójdzie ${nosza.length ? 'najbliższy z zaznaczonych oddziałów' : 'najbliższy wolny oddział'}.`, zle, `data-n="${q.id}"`) + naMape(q);
  }
  if (h) return h;
  if (co === 'bestia') return `<p>Pokonaj ${Z_GLOWA} legowisko, obojętnie które, i przynieś stamtąd głowę.</p>${skad ? naMape(skad) : '<p>Nie znasz jeszcze takiego legowiska. Poślij zwiad we mgłę.</p>'}`;
  const moje = skad?.zaloga?.gracz === o.gracz;
  return `<p>${moje ? `Trwa odbudowa: ${opis(skad!).nazwa}. Pierwszy zbiór będzie leżał obok i poczeka na Twój oddział.` : `Odbuduj i obsadź dowolne miejsce, które daje skarb, i przynieś stamtąd pierwszy zbiór. Wystarczy jeden z ${Object.keys(SKARBY).length} skarbów.`}</p>${skad ? naMape(skad) : '<p>Nie znasz jeszcze takiego miejsca. Poślij zwiad we mgłę.</p>'}`;
}
function szczegoly(s: Stan, o: Osada, k: Karta, roty: Rota[]): string {
  const n = NAGRODY[o.kierunek!][k.co], ma = o.trofea[k.co], juz = juzJest(s, o, k.co);
  let h = `<b>${GABLOTA[k.co]}: ${mala(n.nazwa)}</b><p>${n.daje}</p>${juz && !(ma && nagrodaZ(s, o, k.co)) ? `<p class="minus">${juz}</p>` : ''}`;
  if (ma) {
    const b = nagrodaZ(s, o, k.co), wisi = k.co === 'czyn' ? '' : `Wisi: ${nazwaTrofeum({ co: k.co, rodzaj: ma as Skarb | Bestia })}. `;
    if (!n.budynek) return `${h}<p class="tu">${wisi}${czynDziala(s, o)}</p>`;
    if (!b) { const koszt = s.kosztBudynku(o, n.budynek), brak = Math.ceil(koszt - s.gracze[o.gracz].material); return `${h}<p class="tu">${wisi}Odblokowane na stałe.</p><button class="glowny" data-a="postawNagrode" data-r="${n.budynek}">Postaw, ${koszt} mat.</button>${brak > 0 ? `<small class="minus">Brakuje materiałów: ${brak}</small>` : ''}`; }
    return `${h}<p class="tu">${wisi}${BUDYNKI[n.budynek].nazwa}: ${k.stan}.</p>${naMape(b)}`;
  }
  if (k.co === 'czyn') { const { zadanie, stan } = s.trofea.postep(o); return `${h}<p>${zadanie}.</p>${k.ile === undefined ? '' : pasekPracy(k.ile)}<p class="tu">${duza(stan)}.</p>`; }
  return h + jakZdobyc(s, o, k.co, roty);
}
/** Trzy karty obok siebie, a pod nimi szczegóły tej, którą gracz wybrał. */
export function trofeaOsady(s: Stan, o: Osada, wybrana: Gablota | null, roty: Rota[]): string {
  if (!o.kierunek) return '';
  const l = GABLOTY.map((co) => karta(s, o, co)), jest = l.filter((k) => k.klasa === 'ma').length, ta = l.find((k) => k.co === (wybrana ?? wazna(l)))!;
  return `<h3>Trofea: ${jest} z ${l.length}</h3><div class="trofea" role="tablist">${l.map((k) => `<button role="tab" data-a="gablota" data-co="${k.co}" aria-selected="${k === ta}" class="${k.klasa}">${znakTrofeum(k.co)}<b>${NAGRODY[o.kierunek!][k.co].nazwa}</b><small>${k.stan}</small>${k.ile === undefined || k.klasa === 'ma' ? '' : pasekPracy(k.ile)}</button>`).join('')}</div><div class="gablota ${ta.klasa}">${szczegoly(s, o, ta, roty)}</div>`;
}
/** Co odblokują trofea w osadzie o tym kierunku: jedno zdanie przy wyborze. */
export const nagrodyKierunku = (k: Kierunek): string => `Trofea odblokują: ${GABLOTY.map((co) => mala(NAGRODY[k][co].nazwa)).join(', ')}.`;
/** Co wisi u rywala i co się z tym stanie. */
export function trofeaRywala(o: Osada): string {
  const { skarb, bestia, czyn } = o.trofea, wisi = [skarb && nazwaTrofeum({ co: 'skarb', rodzaj: skarb }), bestia && nazwaTrofeum({ co: 'bestia', rodzaj: bestia })].filter(Boolean);
  if (!o.kierunek || (!wisi.length && !czyn)) return '';
  return `<h3>Trofea</h3><p>${[...wisi, czyn && mala(NAGRODY[o.kierunek].czyn.nazwa)].filter(Boolean).join(', ')}.${wisi.length ? ' Po zburzeniu osady będą leżały w zgliszczach i możesz je zabrać.' : ''}</p>`;
}

/** Panel trofeum na mapie: do której osady je zanieść i co tam odblokuje. */
export function panelTrofeum(s: Stan, g: number, t: Trofeum, roty: Rota[]): string {
  const niesie = t.rota ? s.wojna.pole.rota(t.rota) : undefined, moje = niesie?.gracz === g, nosza = roty.filter((q) => s.trofea.nosi(q));
  let h = `<button class="x" data-a="zamknij" aria-label="Zamknij">×</button><h2>${duza(nazwaTrofeum(t))}</h2><p>${t.co === 'skarb' ? 'Skarb do zawieszenia w osadzie' : 'Głowa bestii do zawieszenia w osadzie'}. ${!niesie ? 'Leży na ziemi i czeka na oddział.' : moje ? `Niesie to Twój oddział${t.osada ? ` do osady ${s.osada(t.osada).nazwa}` : ''}.` : 'Niesie to rywal.'}</p>`;
  if (niesie && !moje) return `${h}<p class="minus">Pobij ten oddział, a trofeum zostanie na ziemi.</p>`;
  h += `<p>Oddział z trofeum idzie o ${proc(1 - TROFEUM.wolniej)} wolniej, a gdy przegra, trofeum bierze zwycięzca.</p><h3>Dokąd zanieść</h3>`;
  const os = s.osadyGracza(g), wolne = wolneOsady(s, g, t);
  // Ta sama nagroda w kilku osadach: opis wystarczy raz
  for (const [i, o] of wolne.entries()) { const n = NAGRODY[o.kierunek!][t.co], znane = wolne.findIndex((q) => q.kierunek === o.kierunek) < i; h += akcja('przynies', `${o.nazwa}: ${mala(n.nazwa)}${t.osada === o.id ? ' (teraz)' : ''}`, `${znane ? '' : `${n.daje} `}${juzJest(s, o, t.co)} ${Math.round(odl(t, o))} m stąd.`.replace('  ', ' ').trim(), s.czemuNie(g, { typ: 'przynies', trofeum: t.id, osada: o.id, roty: niesie ? [] : nosza.map((q) => q.id) }), `data-n="${t.id}" data-o="${o.id}"`); }
  if (!wolne.length) h += `<p class="minus">${os.some((o) => !o.kierunek) ? 'Osada bez kierunku nie wie jeszcze, co z tym zrobić. Rozbuduj ją i wybierz kierunek.' : 'W każdej Twojej osadzie to miejsce jest już zajęte.'}</p><p>Możesz to i tak zabrać, żeby nie wziął tego rywal: zaznacz oddział i kliknij tu prawym przyciskiem.</p>`;
  else if (!niesie) h += `<p>${nosza.length ? 'Pójdzie najbliższy z zaznaczonych oddziałów.' : 'Pójdzie najbliższy wolny oddział. Żeby wybrać inny, zaznacz go i kliknij trofeum prawym przyciskiem.'}</p>`;
  return h;
}

// ───────── Budynki z nagród ─────────
/** Oferty na jarmarku: trzy do wyboru i czas do następnych. */
export function oferty(s: Stan, o: Osada): string {
  const l = s.trofea.oferty(o), co = (d: { material?: number; zywnosc?: number; ludzie?: number; wojownik?: number }) => [opisLupu(d), d.wojownik && odmiana(d.wojownik, ...JEDNOSTKI.wojownik.nazwa)].filter(Boolean).join(', '), za = `${Math.max(0, Math.ceil(o.zegar.jarmark))} s`;
  if (!s.trofea.dziala(o, 'jarmark')) return '';
  if (!l.length) return `<h3>Oferty kupców</h3><p>Ta już wzięta. Następne trzy za ${za}.</p>`;
  return `<h3>Oferty kupców: wybierz jedną</h3>${l.map((k) => { const q = OFERTY[k], placi = co(q.placi); return akcja('oferta', q.nazwa, `${placi ? `Za ${placi}: ` : 'Za darmo: '}${co(q.daje)}.`, s.czemuNie(o.gracz, { typ: 'oferta', osada: o.id, ktora: k }), `data-co="${k}"`); }).join('')}<p>Nowe oferty za ${za}.</p>`;
}
/** Co ten budynek robi właśnie teraz, w liczbach. */
export function rzedyNagrody(s: Stan, o: Osada, r: Rodzaj, b: Punkt & Partial<Budynek>): [string, string][] {
  const g = s.gracze[o.gracz], stoi = b.id !== undefined && !b.budowa, w: [string, string][] = [];
  if (r === 'browar') {
    const miejsca = s.osadyGracza(o.gracz).some((q) => s.miejsc(q) - s.mieszkancy(q) >= 1);
    w.push(['Następna osoba', !stoi ? `co ${BROWAR.co} s` : !miejsca ? 'brak miejsca w chatach' : g.zywnosc < BROWAR.zapas + BROWAR.zywnosc ? `gdy zapas przekroczy ${BROWAR.zapas + BROWAR.zywnosc} żywności` : `za ${Math.ceil(o.zegar.browar)} s`], ['Każda kosztuje', `${BROWAR.zywnosc} żywności`]);
  }
  if (r === 'psiarnia') { const psow = s.wojna.pole.roty.filter((q) => q.straz === b.id).reduce((n, q) => n + q.ludzie.length, 0); const pol = s.budynkiOsady(o.id).filter((q) => q.rodzaj === 'pole' && odl(q, b) < PSIARNIA.siega).length; if (stoi) w.push(['Psów', `${psow} z ${PSIARNIA.psow}`]); if (stoi && psow < PSIARNIA.psow) w.push(['Następny dorośnie', `za ${Math.ceil(o.zegar.psy)} s`]); w.push(['Pilnują', `${PSIARNIA.siega} m dookoła, w tym ${odmiana(pol, 'pole', 'pola', 'pól')}`]); }
  if (r === 'cegielnia') w.push(['Budynki i mury we wszystkich osadach', `${proc(1 - CEGLY)} taniej`], ['Podpalenie domu w tej osadzie', `trwa ${DACHOWKI} razy dłużej`]);
  if (r === 'platnerz') { const tu = s.wojna.wOsadzie(o).filter((q) => LUDZIE.includes(q.kto)).flatMap((q) => q.ludzie); w.push(['W zbrojach w tej osadzie', `${tu.filter((u) => u.zbroja).length} z ${tu.length}`], ['Zbroja', `${PLATNERZ.koszt} mat., +${proc(PLATNERZ.zycie - 1)} zdrowia`]); }
  if (r === 'kuchnia') w.push(['Wojsko poza osadami', zolnierzy(s.wojna.jedzacy(o.gracz).poza)], ['Je tam', `${proc(KUCHNIA.je)} zwykłej porcji`], ['Rany goją się', `${KUCHNIA.leczy} razy szybciej`]);
  if (r === 'plac') w.push(['Twoich weteranów', String(s.wojna.pole.roty.filter((q) => q.gracz === o.gracz).reduce((n, q) => n + q.ludzie.filter((u) => u.weteran).length, 0))], ['Weteran bije', `+${proc(WETERAN.atak - 1)}`]);
  if (r === 'gosciniec') { const drogi = s.szlaki.filter((q) => q.z === o.id); w.push(['Brukowane szlaki', drogi.length ? `${drogi.length}, razem ${Math.round(drogi.reduce((n, q) => n + q.dlugosc, 0))} m` : 'targ nie ma jeszcze szlaków'], ['Wojsko na bruku', `+${proc(GOSCINIEC.szybciej - 1)} szybkości`]); }
  if (r === 'most') { const n = s.szlaki.filter((q) => q.most && s.osada(q.z).gracz === o.gracz).length; w.push(['Szlaki, które nim jadą', String(n)], ['Myto na minutę', `${n * MOST.myto} żywn. i ${n * MOST.myto} mat.`]); const m = b.schody ?? s.teren.most(b.x, b.z); if (typeof m !== 'string') w.push(['Długość', `${liczba(m.dlugosc)} m`]); if (!stoi) { const obok = s.szlaki.filter((q) => s.osada(q.z).gracz === o.gracz && q.droga.some((p) => odl(p, b) < 14)).length; w[0] = ['Szlaki, które i tak tędy jadą', String(obok)]; w[1] = ['Myto z każdego', `${MOST.myto} żywn. i ${MOST.myto} mat. na min`]; } }
  return w;
}

// ───────── Rady i wieści ─────────
/** Trofeum, które na coś czeka: leży wolne, jest odblokowane, ale nic jeszcze nie stoi, albo kupcy stoją z ofertami. */
export function radaTrofeow(s: Stan, g: number, os: Osada[]): string {
  const { trofea } = s;
  for (const t of trofea.lista) {
    if (t.rota || t.idzie || !trofea.zna(g, t)) continue;
    const o = wolneOsady(s, g, t)[0];
    if (o && !powtarza(s, o, t.co) && !s.czemuNie(g, { typ: 'przynies', trofeum: t.id, osada: o.id, roty: [] })) return `Na mapie leży trofeum: ${nazwaTrofeum(t)}. Zanieś je, zanim zrobi to rywal. ${o.nazwa} odblokuje za nie: ${mala(NAGRODY[o.kierunek!][t.co].nazwa)}. <button data-tr="${t.id}">Pokaż</button>`;
  }
  for (const o of os) for (const co of GABLOTY) {
    const r = o.kierunek && o.trofea[co] ? NAGRODY[o.kierunek][co].budynek : undefined;
    if (r && !powtarza(s, o, co) && !nagrodaZ(s, o, co) && s.gracze[g].material >= s.kosztBudynku(o, r)) return `${o.nazwa}: ${r === 'most' ? 'osada zasłużyła na własny most. Postaw go tam, gdzie przez rzekę jeżdżą Twoje wozy.' : `trofeum już wisi, więc możesz postawić nowy budynek. To ${mala(BUDYNKI[r].nazwa)}.`} <button data-o="${o.id}">Pokaż</button>`;
  }
  const j = os.find((o) => trofea.oferty(o).length && o.jarmark.nr < 3), b = j && s.budynkiOsady(j.id).find((q) => q.rodzaj === 'jarmark');
  return b ? `${j.nazwa}: na jarmarku czekają trzy oferty. Wybierz jedną, zanim kupcy odjadą. <button data-b="${b.id}">Pokaż</button>` : '';
}
/** Co powiedzieć graczowi `g`; pusty napis, gdy nie powinien o tym wiedzieć. `widzi` mówi, czy patrzy teraz na to miejsce. */
export function wiescTrofeum(s: Stan, g: number, z: ZdarzenieTrofeum, widzi: boolean, osada: (id: number) => string): { tekst: string; pilne?: boolean } {
  const moje = z.gracz === g, co = z.trofeum && nazwaTrofeum(z.trofeum), o = z.osada ? s.osady.find((q) => q.id === z.osada) : undefined, n = o?.kierunek && (z.trofeum || z.co === 'czyn') ? NAGRODY[o.kierunek][z.trofeum?.co ?? 'czyn'] : undefined;
  if (z.co === 'czeka') return moje || widzi ? { tekst: `Trofeum czeka na oddział, który je zabierze: ${co}` } : { tekst: '' };
  if (z.co === 'wziete') return { tekst: moje ? `Oddział niesie: ${co}${o ? `. Idzie do: ${o.nazwa}` : ''}` : widzi ? `Rywal podniósł trofeum: ${co}` : '', pilne: !moje };
  if (z.co === 'odbite') return moje ? { tekst: `Trofeum odebrane rywalowi: ${co}` } : z.rywal === g ? { tekst: `Rywal zabrał Ci trofeum: ${co}`, pilne: true } : { tekst: '' };
  if (z.co === 'upuszczone') return moje || widzi ? { tekst: `Trofeum leży na ziemi: ${co}. Kto pierwszy, ten je weźmie`, pilne: moje } : { tekst: '' };
  if (!n || !o || (!moje && !widzi)) return { tekst: '' };
  if (!moje) return { tekst: `Rywal, ${osada(o.id)}: ${mala(n.nazwa)}`, pilne: true };
  return { tekst: z.co === 'czyn' ? `${o.nazwa}: ${n.budynek ? 'możesz postawić ' : ''}${mala(n.nazwa)}` : `${o.nazwa}: wisi ${co}. Możesz postawić: ${mala(n.nazwa)}` };
}
/** Wpis do kroniki partii. */
export function wpisTrofeum(s: Stan, z: ZdarzenieTrofeum): string {
  const o = z.osada ? s.osady.find((q) => q.id === z.osada) : undefined, n = o?.kierunek ? NAGRODY[o.kierunek][z.trofeum?.co ?? 'czyn'] : undefined;
  return z.co === 'odbite' && z.trofeum ? `Odebrane rywalowi: ${nazwaTrofeum(z.trofeum)}` : (z.co === 'zawieszone' || z.co === 'czyn') && n && o ? `${o.nazwa}: ${mala(n.nazwa)}` : '';
}
