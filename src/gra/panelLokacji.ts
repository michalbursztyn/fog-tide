// Panel lokacji, stada i legowiska: co tam jest, co z tego będzie i czego brakuje, żeby wysłać ludzi.
import { NAZWY } from '../mapa/swiat';
import { MGLA, opis, type Lokacja, type Oddzial, type Potrzeba, type RozkazTerenu } from './lokacje';
import { akcja, minuty, opisLupu, osob, pasekPracy, sklad, zolnierzy } from './napisy';
import { ilu, jakIdzie, starcieO } from './panelWojny';
import type { Rota } from './pole';
import { nazwaTrofeum } from './panelTrofeow';
import type { Osada, Stan } from './stan';
import { BOSS, JEDNOSTKI, LEGOWISKA, MOCE, SKARBY, STADO, TROFEA, ZE_ZWIERZECIA, type Boss } from './zasady';

/** Wybór gracza w panelu: skąd idą ludzie (0: najlepsza osada). */
export interface Wybor { osada: number; /** W panelu ludu: rozwinięta część o napaści. */ wojna?: boolean }
export const NIC: Wybor = { osada: 0 };
type Cel = Extract<Oddzial['cel'], 'zbadaj' | 'poluj' | 'zajmij'>;
export const rozkazDo = (o: Osada, l: Lokacja, cel: Cel, roty: Rota[] = []): RozkazTerenu => (cel === 'zajmij' ? { typ: cel, osada: o.id, lokacja: l.id, roty: roty.map((q) => q.id) } : { typ: cel, osada: o.id, lokacja: l.id });

/** Osada, z której pójdą ludzie: wskazana przez gracza albo najbliższa z tych, które mogą ich wysłać. */
export function skad(s: Stan, g: number, l: Lokacja, cel: Cel, w: Wybor, roty: Rota[] = []): Osada {
  const os = s.osadyGracza(g), dal = (o: Osada) => s.dojscia(o).koszt[s.teren.najblizsze(l.x, l.z)], nie = (o: Osada) => Number(!!s.czemuNie(g, rozkazDo(o, l, cel, roty)));
  return os.find((o) => o.id === w.osada) ?? [...os].sort((a, b) => nie(a) - nie(b) || dal(a) - dal(b))[0];
}
/** Kto z tych oddziałów stanie na straży: tylko tylu, ilu trzeba, a reszta zostaje wolna. Machiny się do tego nie nadają. */
export function straznicy(s: Stan, g: number, l: Lokacja, roty: Rota[]): Rota[] {
  const trzeba = Math.max(1, opis(l).wojownicy ?? 0) - (l.zaloga?.gracz === g ? s.kraina.wyznaczeni(g, l) : 0);
  const kolej = roty.filter((q) => q.straz !== l.id && !['taran', 'katapulta'].includes(q.kto)).sort((a, b) => a.ludzie.length - b.ludzie.length), jeden = kolej.find((q) => q.ludzie.length >= trzeba), staja: Rota[] = jeden && trzeba > 0 ? [jeden] : [];
  for (const q of kolej) if (ilu(staja) < trzeba && !staja.includes(q)) staja.push(q);
  return staja;
}
/** Kogo można tu teraz wysłać, w kolejności przycisków. */
export function cele(l: Lokacja): Cel[] {
  const op = opis(l);
  if (op.rodzaj === 'znalezisko') return l.pusta ? [] : ['zbadaj'];
  if (op.rodzaj === 'legowisko' || op.rodzaj === 'lud') return [];
  if (op.rodzaj === 'ruina' || op.rodzaj === 'wielkie') return ['zajmij'];
  return l.budowa !== null ? ['zajmij'] : op.skarb ? ['poluj', 'zajmij'] : ['poluj'];
}
function koszty(p: Potrzeba, o: Osada, zostaja: boolean, zolnierze = ''): string {
  const ida = [p.ludzie && osob(p.ludzie), zolnierze].filter(Boolean).join(' i '), brak = p.ludzie - o.wolni, odejda = brak > 0 && o.ludzie > p.ludzie ? ` ${osob(brak)} odejdzie od pracy.` : '';
  return `${ida ? `${zostaja ? 'Zostają tam' : 'Idzie'}: ${ida}.` : ''}${p.material ? ` Koszt: ${p.material} materiałów.` : ''} Droga ${minuty(p.marsz)}${p.praca > 0 ? `, na miejscu ${minuty(p.praca)}` : ''}.${odejda}`;
}
function opisMiejsca(s: Stan, g: number, l: Lokacja): string {
  const op = opis(l), { kraina } = s, moja = l.zaloga?.gracz === g;
  if (op.skarb) {
    const mam = kraina.ma(g, op.skarb) && !(moja && l.budowa === 0);
    return `<p><b>Skarb: ${SKARBY[op.skarb].nazwa}. ${SKARBY[op.skarb].daje}.</b>${mam ? ' Masz go już z innego miejsca, więc to nic nie doda.' : ''}</p>${l.dala ? '' : `<p>Po odbudowie będzie tu leżało trofeum: ${nazwaTrofeum({ co: 'skarb', rodzaj: op.skarb })}. Oddział może je zanieść do osady, a tam odblokuje nowy budynek.</p>`}`;
  }
  if (op.moc) return `<p><b>${MOCE[op.moc]}.</b> Działa, dopóki stoi tu załoga.</p>${l.budzi ? `<p class="minus">Kto pierwszy je zajmie, obudzi bossa. Boss wyjdzie z mgły, przez ${BOSS.zbiera} s będzie zbierał siły, a potem ruszy na jedną z Twoich osad.</p>` : ''}`;
  if (op.rodzaj !== 'legowisko' || l.pusta) return op.lup ? `<p><b>Do zabrania: ${opisLupu(op.lup)}.</b></p>` : '';
  const kto = s.wojna.straz(l)[0]?.kto;
  if (l.typ === 'boss') {
    const t = TROFEA[kto as Boss];
    return `<p class="minus"><b>${l.naKogo === g ? 'Idzie na Ciebie' : 'Idzie na rywala'}, ruszy za ${minuty(l.zbiera)}.</b></p><p>Możesz uderzyć pierwszy albo czekać za murem. Za pokonanie: ${opisLupu(l.lup)} i trofeum na zawsze.</p>${s.gracze[g].trofea.includes(kto as Boss) ? '' : `<p><b>${t.nazwa}: ${t.daje[0].toLowerCase()}${t.daje.slice(1)}.</b></p>`}`;
  }
  return `<p><b>Łup: ${opisLupu(l.lup)}.</b>${s.gracze[g].pokonal ? '' : ' Po pierwszym pokonanym legowisku szkolisz łowców bestii.'}${LEGOWISKA[l.wielkosc].glowa ? ' Zostanie też głowa: zanieś ją do osady, a odblokuje nowy budynek.' : ' Jest małe, więc nie zostanie z niego żadne trofeum.'}</p>`;
}

/** `roty` to zaznaczone oddziały; `pan` to ten, kto według wiedzy gracza trzyma to miejsce. */
export function panelLokacji(s: Stan, g: number, l: Lokacja, w: Wybor, roty: Rota[], pan: number | null): string {
  const op = opis(l), z = l.zaloga, moja = z?.gracz === g, obca = pan !== null && pan !== g, { kraina, wojna } = s, widac = s.mgla.widzi(g, l), straz = wojna.straz(l), bestia = z ? undefined : straz[0]?.kto, jestBoss = l.typ === 'boss';
  const rodzaj = { lud: '', znalezisko: 'Znalezisko', stado: `Stado${widac ? `, ${l.sztuk} z ${STADO} sztuk` : ''}`, ruina: l.budowa === 0 ? 'Odbudowana lokacja' : 'Ruina', legowisko: jestBoss ? 'Boss z mgły' : 'Legowisko', wielkie: 'Wielkie miejsce' }[op.rodzaj];
  let h = `<button class="x" data-a="zamknij" aria-label="Zamknij">×</button><h2>${jestBoss && bestia ? JEDNOSTKI[bestia].nazwa[0] : op.nazwa}</h2><p>${rodzaj}. ${NAZWY[l.biom]}. ${jestBoss && bestia ? `${JEDNOSTKI[bestia].opis}.` : op.opis}</p>${opisMiejsca(s, g, l)}`;
  if (op.rodzaj === 'legowisko' && !l.pusta && bestia) { const n = ilu(straz), m = straz[0].moc; h += `<dl>${jestBoss ? '' : `<dt>Pilnuje</dt><dd>${sklad(wojna.sklad(straz))}</dd>`}<dt>Bije na sekundę</dt><dd>${Math.round(JEDNOSTKI[bestia].atak * m * n)}</dd><dt>Wytrzyma</dt><dd>${Math.round(JEDNOSTKI[bestia].zycie * m * n)}</dd></dl>`; }
  if (moja || obca) h += `<dl><dt>Trzyma</dt><dd>${moja ? 'Ty' : s.gracze[pan!].nazwa}</dd><dt>Załoga</dt><dd>${moja || widac ? [z?.ludzie && osob(z.ludzie), sklad(wojna.bronia(l))].filter(Boolean).join(', ') || 'nikt' : 'nie wiadomo'}</dd></dl>`;
  if (z && l.budowa && (moja || widac)) h += `${pasekPracy(1 - l.budowa / op.praca)}<p>${op.rodzaj === 'stado' ? 'Załoga oswaja zwierzęta i stawia zagrodę.' : 'Załoga odbudowuje.'}</p>`;

  const b = wojna.bitwa(l.id);
  if (b && (b.kto === g || b.na === g)) { const p = jakIdzie(s, b, g), dobrze = p && p.wygrana === (b.kto === g); h += `<h3>Trwa walka</h3>${p ? `<p class="prognoza ${dobrze ? 'plus' : 'minus'}"><b>${dobrze ? 'Masz przewagę.' : 'Wróg ma przewagę.'}</b></p>` : ''}`; }
  const ida = kraina.idzie(g, l.id);
  if (ida) {
    const zostalo = ida.faza === 'praca' ? ida.praca : (ida.dlugosc - ida.przeszla) / kraina.predkosc(g);
    h += `<h3>${ida.faza === 'czeka' ? 'Twoi ludzie czekają na żołnierzy' : `${ida.faza === 'praca' ? 'Twoi ludzie są na miejscu' : 'Twoi ludzie idą'}, jeszcze ${minuty(zostalo)}`}</h3>`;
    return h + akcja('zawroc', 'Zawróć', 'Wracają do swojej osady z tym, co niosą.', null, `data-n="${ida.id}"`);
  }
  const osady = s.osadyGracza(g);
  if (!osady.length) return h;
  if (op.rodzaj === 'legowisko' && !l.pusta) return `${h}${starcieO(s, g, l, roty)}${jestBoss && l.naKogo !== MGLA ? '<p>Łowcy bestii biją go 4 razy mocniej.</p>' : ''}`;
  if (obca) return widac ? h + starcieO(s, g, l, roty) : `${h}<p>${roty.length ? 'Kliknij to miejsce prawym przyciskiem, żeby je zdobyć.' : 'Podejdź oddziałem, a zobaczysz, kto go pilnuje.'}</p>`;
  if (l.oplacil === g) h += `<h3>${s.wojna.pole.roty.some((q) => q.straz === l.id && q.gracz === g && q.faza !== 'stoi') ? 'Twoi żołnierze tam idą' : 'Twoi żołnierze zaczynają pracę'}</h3>`;
  const co = cele(l), wolne = moja ? roty.filter((q) => q.straz !== l.id) : straznicy(s, g, l, roty);
  if (co.length && osady.length > 1 && !moja) {
    const o = skad(s, g, l, co[co.length - 1], w, wolne);
    h += `<h3>Skąd idą ludzie</h3><div class="wybor">${osady.map((q) => `<button data-a="skad" data-n="${q.id}" class="${q === o ? 'on' : ''}">${q.nazwa}</button>`).join('')}</div>`;
  }
  for (const cel of co) {
    const o = skad(s, g, l, cel, w, wolne), p = kraina.potrzeba(o, l, cel), czemu = s.czemuNie(g, rozkazDo(o, l, cel, wolne));
    if (cel === 'zbadaj') h += akcja(cel, 'Wyślij ludzi', koszty(p, o, false), czemu);
    else if (cel === 'poluj') h += akcja(cel, 'Poluj', `${koszty(p, o, false)} Przyniosą ${ZE_ZWIERZECIA} żywności. Zostaw co najmniej 2 sztuki, to stado się odrodzi.`, czemu);
    else if (moja) h += wolne.length ? akcja(cel, 'Dołóż zaznaczonych', `Na straży: ${zolnierzy(ilu(wolne))}.`, czemu) : '';
    else h += akcja(cel, l.budowa === null ? (op.rodzaj === 'stado' ? 'Oswój' : 'Odbuduj i obsadź') : 'Obsadź', koszty(p, o, true, wolne.length ? `${zolnierzy(ilu(wolne))} z zaznaczonych` : p.min ? `${zolnierzy(p.min)} z osady ${o.nazwa}` : ''), czemu);
  }
  if (moja) {
    if (straz.length) h += `<div class="wybor"><button data-a="straz">Zaznacz straż<small>${ilu(straz)}</small></button></div>`;
    h += akcja('wycofaj', 'Wycofaj wszystkich', `Wracają do swojej osady.${op.skarb || op.moc ? ' Miejsce przestaje działać, a budynek zostaje.' : ''}`, null);
  }
  return h;
}
