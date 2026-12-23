// Panel lokacji i stada: co tam jest, co z tego będzie i czego brakuje, żeby wysłać ludzi.
import { NAZWY } from '../mapa/swiat';
import { opis, type Lokacja, type Oddzial, type Potrzeba } from './lokacje';
import { akcja, minuty, osob, pasekPracy, wojownikow } from './napisy';
import type { Osada, Stan } from './stan';
import { SKARBY, STADO, ZE_ZWIERZECIA, type Lup } from './zasady';

/** Wybór gracza w panelu: skąd idą ludzie (0: najlepsza osada) i ilu wojowników. */
export interface Wybor { osada: number; wojownicy: number }
type Cel = Oddzial['cel'];

export const opisLupu = (l: Lup) => [l.zywnosc && `${l.zywnosc} żywności`, l.material && `${Math.round(l.material)} materiałów`, l.ludzie && osob(l.ludzie)].filter(Boolean).join(', ');
const rozkaz = (o: Osada, l: Lokacja, cel: Cel, wojownicy: number) => (cel === 'zajmij' ? { typ: cel, osada: o.id, lokacja: l.id, wojownicy } : { typ: cel, osada: o.id, lokacja: l.id });

/** Osada, z której pójdą ludzie: wskazana przez gracza albo najbliższa z tych, które mogą ich wysłać. */
export function skad(s: Stan, g: number, l: Lokacja, cel: Cel, w: Wybor): Osada {
  const os = s.osadyGracza(g), dal = (o: Osada) => s.dojscia(o).koszt[s.teren.najblizsze(l.x, l.z)];
  return os.find((o) => o.id === w.osada) ?? [...os].sort((a, b) => Number(!!s.czemuNie(g, rozkaz(a, l, cel, w.wojownicy))) - Number(!!s.czemuNie(g, rozkaz(b, l, cel, w.wojownicy))) || dal(a) - dal(b))[0];
}
/** Co można tu teraz zrobić, w kolejności przycisków. */
export function cele(l: Lokacja): Cel[] {
  const op = opis(l);
  if (op.rodzaj === 'znalezisko') return l.pusta ? [] : ['zbadaj'];
  if (op.rodzaj === 'ruina') return ['zajmij'];
  return l.budowa !== null ? ['zajmij'] : op.skarb ? ['poluj', 'zajmij'] : ['poluj'];
}
function koszty(p: Potrzeba, o: Osada, zostaja: boolean): string {
  const ida = [p.ludzie && osob(p.ludzie), p.wojownicy && wojownikow(p.wojownicy)].filter(Boolean).join(' i ');
  const brak = p.ludzie - o.wolni, odejda = brak > 0 && o.ludzie > p.ludzie ? ` ${osob(brak)} odejdzie od pracy.` : '';
  const n = p.ludzie + p.wojownicy, idzie = n % 10 > 1 && n % 10 < 5 && (n < 10 || n > 20) ? 'Idą' : 'Idzie';
  return `${zostaja ? 'Zostają tam' : idzie}: ${ida}.${p.material ? ` Koszt: ${p.material} materiałów.` : ''} Droga ${minuty(p.marsz)}${p.praca > 0 ? `, na miejscu ${minuty(p.praca)}` : ''}.${odejda}`;
}

export function panelLokacji(s: Stan, g: number, l: Lokacja, w: Wybor): string {
  const op = opis(l), z = l.zaloga, moja = z?.gracz === g, obca = !!z && !moja, { kraina } = s;
  const rodzaj = op.rodzaj === 'znalezisko' ? 'Znalezisko' : op.rodzaj === 'stado' ? `Stado, ${l.sztuk} z ${STADO} sztuk` : l.budowa === 0 ? 'Odbudowana lokacja' : 'Ruina';
  let h = `<button class="x" data-a="zamknij" aria-label="Zamknij">×</button><h2>${op.nazwa}</h2><p>${rodzaj}. ${NAZWY[l.biom]}. ${op.opis}</p>`;
  if (op.skarb) {
    const mam = kraina.ma(g, op.skarb) && !(moja && l.budowa === 0);
    h += `<p><b>Skarb: ${SKARBY[op.skarb].nazwa}. ${SKARBY[op.skarb].daje}.</b>${mam ? ' Masz go już z innego miejsca, więc to nic nie doda.' : ''}</p>`;
  }
  if (op.lup) h += `<p><b>Do zabrania: ${opisLupu(op.lup)}.</b></p>`;
  if (z) h += `<dl><dt>Trzyma</dt><dd>${moja ? 'Ty' : s.gracze[z.gracz].nazwa}</dd><dt>Załoga</dt><dd>${[z.ludzie && osob(z.ludzie), wojownikow(z.wojownicy)].filter(Boolean).join(', ')}</dd></dl>`;
  if (z && l.budowa) h += `${pasekPracy(1 - l.budowa / op.praca)}<p>${op.rodzaj === 'stado' ? 'Załoga oswaja zwierzęta i stawia zagrodę.' : 'Załoga odbudowuje.'}</p>`;

  const ida = kraina.idzie(g, l.id);
  if (ida) {
    const zostalo = ida.faza === 'praca' ? ida.praca : (ida.dlugosc - ida.przeszla) / kraina.predkosc(g);
    h += `<h3>${ida.faza === 'praca' ? 'Twoi ludzie są na miejscu' : 'Twoi ludzie idą'}, jeszcze ${minuty(zostalo)}</h3>`;
    return h + akcja('zawroc', 'Zawróć', 'Wracają do swojej osady z tym, co niosą.', null, `data-n="${ida.id}"`);
  }
  const co = cele(l), osady = s.osadyGracza(g);
  if (co.length && osady.length > 1 && !moja) {
    const o = skad(s, g, l, co[co.length - 1], w);
    h += `<h3>Kto idzie</h3><div class="wybor">${osady.map((q) => `<button data-a="skad" data-n="${q.id}" class="${q === o ? 'on' : ''}">${q.nazwa}</button>`).join('')}</div>`;
  }
  for (const cel of co) {
    const o = skad(s, g, l, cel, w);
    if (cel !== 'zajmij') {
      const p = kraina.potrzeba(o, l, cel);
      h += cel === 'zbadaj'
        ? akcja('zbadaj', 'Wyślij ludzi', koszty(p, o, false), s.czemuNie(g, rozkaz(o, l, cel, 0)))
        : akcja('poluj', 'Poluj', `${koszty(p, o, false)} Przyniosą ${ZE_ZWIERZECIA} żywności. Zostaw co najmniej 2 sztuki, to stado się odrodzi.`, s.czemuNie(g, rozkaz(o, l, cel, 0)));
      continue;
    }
    const p = kraina.potrzeba(o, l, 'zajmij', w.wojownicy), min = kraina.potrzeba(o, l, 'zajmij').wojownicy, czemu = s.czemuNie(g, rozkaz(o, l, 'zajmij', moja ? Math.max(1, w.wojownicy) : w.wojownicy));
    const tytul = moja ? 'Dołóż wojowników' : obca ? 'Przejmij' : l.budowa === null ? (op.rodzaj === 'stado' ? 'Oswój' : 'Odbuduj i obsadź') : 'Obsadź';
    h += `<div class="licznik"><span>${moja ? 'Ilu wojowników dosłać' : obca ? 'Ilu wojowników idzie' : 'Wojownicy do obrony'}</span><button data-a="wojownicy" data-n="${p.wojownicy - 1}" ${p.wojownicy <= min ? 'disabled' : ''} aria-label="Mniej">−</button><b>${p.wojownicy}</b><button data-a="wojownicy" data-n="${p.wojownicy + 1}" ${p.wojownicy >= o.wojownicy ? 'disabled' : ''} aria-label="Więcej">+</button></div>`;
    h += akcja('zajmij', tytul, koszty(moja ? { ...p, praca: 0 } : p, o, true), czemu);
  }
  if (moja) h += akcja('wycofaj', 'Wycofaj załogę', `Wracają do swojej osady.${op.skarb ? ' Skarb przestaje działać, a budynek zostaje.' : ''}`, null);
  if (op.rodzaj !== 'znalezisko' && (op.skarb || l.typ === 'straznica')) h += '<p>Kto przyjdzie z większą liczbą wojowników, niż stoi w załodze, ten przejmuje to miejsce.</p>';
  return h;
}
