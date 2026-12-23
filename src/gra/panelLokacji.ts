// Panel lokacji, stada i legowiska: co tam jest, co z tego będzie i czego brakuje, żeby wysłać ludzi.
import { NAZWY } from '../mapa/swiat';
import { bezTaranow } from './dowodca';
import { MGLA, opis, type Lokacja, type Oddzial, type Potrzeba, type RozkazTerenu } from './lokacje';
import { akcja, minuty, opisLupu, osob, pasekPracy, sklad } from './napisy';
import { licznik, starcieO, wybrane, type Wybor } from './panelWojny';
import type { Osada, Stan } from './stan';
import { ile, przewidz, rodzaje, type Wojsko } from './walka';
import { BOSS, JEDNOSTKI, MOCE, SKARBY, STADO, TROFEA, ZE_ZWIERZECIA, type Boss } from './zasady';

type Cel = Oddzial['cel'];
const rozkaz = (o: Osada, l: Lokacja, cel: Cel, wojsko: Wojsko) => (cel === 'zajmij' || cel === 'bij' ? { typ: cel, osada: o.id, lokacja: l.id, wojsko } : { typ: cel, osada: o.id, lokacja: l.id }) as RozkazTerenu;

/** Kto idzie, jeśli gracz sam nie wybrał: na wroga wszyscy, a do pustego miejsca tylu, ilu trzeba. */
export function idacy(s: Stan, o: Osada, l: Lokacja, cel: Cel, w: Wybor): Wojsko {
  const wrog = cel === 'bij' || (cel === 'zajmij' && l.zaloga && l.zaloga.gracz !== o.gracz), moja = l.zaloga?.gracz === o.gracz;
  const trzeba = () => s.kraina.potrzeba(o, l, cel).wojsko, w0 = wybrane(o, w, wrog ? (l.zaloga || !s.ludy.lud(l.id)?.mur ? bezTaranow(o.wojsko) : o.wojsko) : moja ? {} : trzeba());
  return wrog || moja || ile(w0) ? w0 : trzeba();
}
/** Osada, z której pójdą ludzie: wskazana przez gracza albo najbliższa z tych, które mogą ich wysłać; do walki najsilniejsza. */
export function skad(s: Stan, g: number, l: Lokacja, cel: Cel, w: Wybor): Osada {
  const os = s.osadyGracza(g), dal = (o: Osada) => s.dojscia(o).koszt[s.teren.najblizsze(l.x, l.z)], nie = (o: Osada) => Number(!!s.czemuNie(g, rozkaz(o, l, cel, idacy(s, o, l, cel, w))));
  // Do walki i do własnej załogi idą sami żołnierze, więc liczy się, gdzie ich jest najwięcej
  const walka = cel === 'bij' || (cel === 'zajmij' && !!l.zaloga);
  return os.find((o) => o.id === w.osada) ?? [...os].sort((a, b) => nie(a) - nie(b) || (walka ? ile(b.wojsko) - ile(a.wojsko) : 0) || dal(a) - dal(b))[0];
}
/** Co można tu teraz zrobić, w kolejności przycisków. */
export function cele(l: Lokacja): Cel[] {
  const op = opis(l);
  if (op.rodzaj === 'znalezisko') return l.pusta ? [] : ['zbadaj'];
  if (op.rodzaj === 'legowisko' || op.rodzaj === 'lud') return l.pusta ? [] : ['bij'];
  if (op.rodzaj === 'ruina' || op.rodzaj === 'wielkie') return ['zajmij'];
  return l.budowa !== null ? ['zajmij'] : op.skarb ? ['poluj', 'zajmij'] : ['poluj'];
}
function koszty(p: Potrzeba, o: Osada, zostaja: boolean): string {
  const ida = [p.ludzie && osob(p.ludzie), sklad(p.wojsko)].filter(Boolean).join(' i ');
  const brak = p.ludzie - o.wolni, odejda = brak > 0 && o.ludzie > p.ludzie ? ` ${osob(brak)} odejdzie od pracy.` : '';
  const n = p.ludzie + ile(p.wojsko), idzie = n % 10 > 1 && n % 10 < 5 && (n < 10 || n > 20) ? 'Idą' : 'Idzie';
  return `${ida ? `${zostaja ? 'Zostają tam' : idzie}: ${ida}.` : ''}${p.material ? ` Koszt: ${p.material} materiałów.` : ''} Droga ${minuty(p.marsz)}${p.praca > 0 ? `, na miejscu ${minuty(p.praca)}` : ''}.${odejda}`;
}
function opisMiejsca(s: Stan, g: number, l: Lokacja): string {
  const op = opis(l), { kraina } = s, moja = l.zaloga?.gracz === g;
  if (op.skarb) {
    const mam = kraina.ma(g, op.skarb) && !(moja && l.budowa === 0);
    return `<p><b>Skarb: ${SKARBY[op.skarb].nazwa}. ${SKARBY[op.skarb].daje}.</b>${mam ? ' Masz go już z innego miejsca, więc to nic nie doda.' : ''}</p>`;
  }
  if (op.moc) return `<p><b>${MOCE[op.moc]}.</b> Działa, dopóki stoi tu załoga.</p>${l.budzi ? `<p class="minus">Kto pierwszy je zajmie, obudzi bossa. Boss wyjdzie z mgły, przez ${BOSS.zbiera} s będzie zbierał siły, a potem ruszy na jedną z Twoich osad.</p>` : ''}`;
  if (op.rodzaj !== 'legowisko' || l.pusta) return op.lup ? `<p><b>Do zabrania: ${opisLupu(op.lup)}.</b></p>` : '';
  const [kto] = rodzaje(l.bestie);
  if (l.typ === 'boss') {
    const t = TROFEA[kto as Boss];
    return `<p class="minus"><b>${l.naKogo === g ? 'Idzie na Ciebie' : 'Idzie na rywala'}, ruszy za ${minuty(l.zbiera)}.</b></p><p>Możesz uderzyć pierwszy albo czekać za murem. Za pokonanie: ${opisLupu(l.lup)} i trofeum na zawsze.</p>${s.gracze[g].trofea.includes(kto as Boss) ? '' : `<p><b>${t.nazwa}: ${t.daje[0].toLowerCase()}${t.daje.slice(1)}.</b></p>`}`;
  }
  return `<p><b>Łup: ${opisLupu(l.lup)}.</b>${s.gracze[g].pokonal ? '' : ' Po pierwszym pokonanym legowisku szkolisz łowców bestii.'}</p>`;
}

export function panelLokacji(s: Stan, g: number, l: Lokacja, w: Wybor): string {
  const op = opis(l), z = l.zaloga, moja = z?.gracz === g, obca = !!z && !moja, { kraina, wojna } = s, [bestia] = rodzaje(l.bestie), jestBoss = l.typ === 'boss';
  const rodzaj = { lud: '', znalezisko: 'Znalezisko', stado: `Stado, ${l.sztuk} z ${STADO} sztuk`, ruina: l.budowa === 0 ? 'Odbudowana lokacja' : 'Ruina', legowisko: jestBoss ? 'Boss z mgły' : 'Legowisko', wielkie: 'Wielkie miejsce' }[op.rodzaj];
  let h = `<button class="x" data-a="zamknij" aria-label="Zamknij">×</button><h2>${jestBoss && bestia ? JEDNOSTKI[bestia].nazwa[0] : op.nazwa}</h2><p>${rodzaj}. ${NAZWY[l.biom]}. ${jestBoss && bestia ? `${JEDNOSTKI[bestia].opis}.` : op.opis}</p>${opisMiejsca(s, g, l)}`;
  if (op.rodzaj === 'legowisko' && !l.pusta && bestia) h += `<dl>${jestBoss ? '' : `<dt>Pilnuje</dt><dd>${sklad(l.bestie)}</dd>`}<dt>Bije na sekundę</dt><dd>${Math.round(JEDNOSTKI[bestia].atak * l.moc * ile(l.bestie))}</dd><dt>Wytrzyma</dt><dd>${Math.round(JEDNOSTKI[bestia].zycie * l.moc * ile(l.bestie))}</dd></dl>`;
  if (z) h += `<dl><dt>Trzyma</dt><dd>${moja ? 'Ty' : s.gracze[z.gracz].nazwa}</dd><dt>Załoga</dt><dd>${[z.ludzie && osob(z.ludzie), sklad(z.wojsko)].filter(Boolean).join(', ') || 'nikt'}</dd>${wojna.premiaMiejsca(l) > 1 ? `<dt>Broni się mocniej o</dt><dd>${Math.round((wojna.premiaMiejsca(l) - 1) * 100)}%</dd>` : ''}</dl>`;
  if (z && l.budowa) h += `${pasekPracy(1 - l.budowa / op.praca)}<p>${op.rodzaj === 'stado' ? 'Załoga oswaja zwierzęta i stawia zagrodę.' : 'Załoga odbudowuje.'}</p>`;

  const ida = kraina.idzie(g, l.id);
  if (ida) {
    const st = ida.faza === 'walka' ? wojna.starcie(l.id) : null, zostalo = ida.faza === 'praca' ? ida.praca : (ida.dlugosc - ida.przeszla) / kraina.predkosc(g);
    h += `<h3>${ida.faza === 'walka' ? `Trwa walka: ${sklad(ida.wojsko)}` : ida.faza === 'czeka' ? 'Twoi ludzie czekają, aż skończy się walka' : `${ida.faza === 'praca' ? 'Twoi ludzie są na miejscu' : 'Twoi ludzie idą'}, jeszcze ${minuty(zostalo)}`}</h3>`;
    if (st) { const p = przewidz(st); h += `<p class="prognoza ${p.wygrana ? 'plus' : 'minus'}"><b>${p.wygrana ? 'Wygrywasz' : 'Przegrywasz'}.</b></p>`; } else if (ida.cel === 'bij' || obca) h += starcieO(s, g, l, ida.wojsko);
    return h + akcja('zawroc', ida.faza === 'walka' ? 'Odwrót' : 'Zawróć', 'Wracają do swojej osady z tym, co niosą.', null, `data-n="${ida.id}"`);
  }
  const co = cele(l), osady = s.osadyGracza(g);
  if (!osady.length) return h;
  if (co.length && osady.length > 1) {
    const o = skad(s, g, l, co[co.length - 1], w);
    h += `<h3>Kto idzie</h3><div class="wybor">${osady.map((q) => `<button data-a="skad" data-n="${q.id}" class="${q === o ? 'on' : ''}">${q.nazwa}${ile(q.wojsko) ? `<small>${ile(q.wojsko)}</small>` : ''}</button>`).join('')}</div>`;
  }
  for (const cel of co) {
    const o = skad(s, g, l, cel, w), wojsko = idacy(s, o, l, cel, w), p = kraina.potrzeba(o, l, cel, wojsko), czemu = s.czemuNie(g, rozkaz(o, l, cel, wojsko));
    if (cel === 'zbadaj') h += akcja(cel, 'Wyślij ludzi', koszty(p, o, false), czemu);
    else if (cel === 'poluj') h += akcja(cel, 'Poluj', `${koszty(p, o, false)} Przyniosą ${ZE_ZWIERZECIA} żywności. Zostaw co najmniej 2 sztuki, to stado się odrodzi.`, czemu);
    else if (cel === 'bij') h += `${licznik(o, wojsko)}${starcieO(s, g, l, wojsko)}${akcja(cel, 'Walcz', `Droga ${minuty(p.marsz)}. Kto przeżyje, wróci z łupem.`, czemu)}`;
    else {
      const tytul = moja ? 'Dołóż żołnierzy' : obca ? 'Zdobądź' : l.budowa === null ? (op.rodzaj === 'stado' ? 'Oswój' : 'Odbuduj i obsadź') : 'Obsadź';
      if (ile(o.wojsko) || p.min) h += licznik(o, wojsko);
      if (obca) h += starcieO(s, g, l, wojsko);
      h += akcja(cel, tytul, koszty(moja ? { ...p, praca: 0 } : p, o, true), moja && !ile(wojsko) ? 'Wybierz, kogo dosłać' : czemu);
    }
  }
  if (moja) {
    if (ile(z.wojsko) > kraina.straz(l)) h += akcja('odeslij', 'Zostaw samą straż', `Reszta żołnierzy wraca do osady, na miejscu zostaje ${kraina.straz(l)}.`, null);
    h += akcja('wycofaj', 'Wycofaj wszystkich', `Wracają do swojej osady.${op.skarb || op.moc ? ' Miejsce przestaje działać, a budynek zostaje.' : ''}`, null);
  }
  if (l.naKogo !== MGLA && jestBoss) h += '<p>Łowcy bestii biją go 4 razy mocniej.</p>';
  return h;
}
