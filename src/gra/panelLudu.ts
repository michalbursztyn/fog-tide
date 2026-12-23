// Panel ludu: komu ufa, o co prosi, co da za przychylność i co się stanie po jego pokonaniu.
import { NAZWY } from '../mapa/swiat';
import { opis, type Lokacja } from './lokacje';
import { opisLudu, rozmiar, type Lud, type RozkazLudu, type Sprawa } from './ludy';
import { akcja, duza, mala, minuty, opisLupu, osob, sklad, zolnierzy } from './napisy';
import { idacy, skad } from './panelLokacji';
import { licznik, starcieO, type Wybor } from './panelWojny';
import type { Osada, Stan } from './stan';
import { ile, przewidz } from './walka';
import { DAR, HANDEL, JEDNOSTKI, LOKACJE, POSLOW, POSLOWIE_SZLAKOW, PROSBA, PRZEWAGA, RUINY, SOJUSZ, SOJUSZ_DO, UMOWA, URAZA, ZLUPIENIE_BOLI, type Czyn, type Lup } from './zasady';

const WIELKOSC = ['mała osada', 'średnia osada', 'duża osada'];
const CZYNY: Record<Czyn, string> = { legowisko: 'pokonane legowisko', boss: 'pokonany boss', budzi: 'przebudzony boss' };
const znakiem = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)}`;

/** Osada, z której pójdą posłowie: najbliższa z tych, które mogą ich wysłać, a z darem najchętniej z osady o kierunku Szlaki. */
export function skadPosel(s: Stan, g: number, l: Lokacja, sprawa: Sprawa): Osada {
  const dal = (o: Osada) => s.dojscia(o).koszt[s.teren.najblizsze(l.x, l.z)], nie = (o: Osada) => Number(!!s.czemuNie(g, posel(o, l, sprawa))), szlaki = (o: Osada) => Number(sprawa === 'dar' && o.kierunek === 'szlaki');
  return [...s.osadyGracza(g)].sort((a, b) => nie(a) - nie(b) || szlaki(b) - szlaki(a) || dal(a) - dal(b))[0];
}
export const posel = (o: Osada, l: Lokacja, sprawa: Sprawa): RozkazLudu => ({ typ: 'posel', osada: o.id, lokacja: l.id, sprawa });

/** O co proszą, jednym zdaniem. */
export function oCoProsza(s: Stan, l: Lud): string {
  const p = l.prosba;
  if (!p) return '';
  if (p.rodzaj === 'dowoz') return `Przywieź ${opisLupu({ [opisLudu(l).chce]: p.ile })}`;
  const cel = s.kraina.lokacja(p.cel)!;
  return p.rodzaj === 'pokonaj' ? `Pokonajcie bestie: ${opis(cel).nazwa}` : `${opis(cel).nazwa}: niech ktoś to miejsce odbuduje i obsadzi`;
}
function paski(s: Stan, g: number, l: Lud): string {
  const pas = (q: number, kto: string) => { const v = Math.round(l.przychylnosc[q]); return `<div class="przychylnosc"><span>${kto}</span><i class="tor"><i class="${q === g ? 'ja' : 'on'}" style="width:${v}%"></i><u style="left:${UMOWA}%"></u><u style="left:${SOJUSZ}%"></u></i><b>${v}</b></div>`; };
  return `<h3>Przychylność</h3>${pas(g, 'Ty')}${s.gracze.filter((q) => q.id !== g).map((q) => pas(q.id, q.nazwa)).join('')}`;
}
/** Trzy szczeble: co już działa, a co dopiero będzie. */
function szczeble(s: Stan, g: number, l: Lud): string {
  const op = opisLudu(l), daje = (n: number) => opisLupu({ [op.daje]: n }), umowa = s.ludy.umowa(g, l), sojusz = l.sojusznik === g, j = JEDNOSTKI[op.jednostka];
  const p = (jest: boolean, tytul: string, tekst: string) => `<p class="szczebel ${jest ? 'jest' : ''}"><b>${tytul}</b> ${tekst}</p>`;
  return p(umowa, `${UMOWA}: umowa.`, `Przysyłają ${daje(HANDEL.umowa)} na minutę, wymieniają się i można do nich poprowadzić szlak z targu.`)
    + p(sojusz, `${SOJUSZ}: sojusz.`, `Przysyłają ${daje(HANDEL.sojusz)} na minutę, idą z Tobą na wojnę, a Ty możesz szkolić ${j.nazwa[2]}. ${duza(j.nazwa[0])}: ${mala(j.opis)}. ${sojusz ? `Trwa, dopóki masz co najmniej ${SOJUSZ_DO}, a rywal nie ma o ${PRZEWAGA} więcej od Ciebie.` : l.sojusznik !== null ? `Teraz są sojusznikami rywala. Przejdą do Ciebie, gdy będziesz mieć o ${PRZEWAGA} więcej od niego.` : ''}`);
}
function rozmowy(s: Stan, g: number, l: Lud): string {
  const m = l.miejsce, op = opisLudu(l), pr = l.prosba;
  let h = '';
  const przycisk = (sprawa: Sprawa, tytul: string, tekst: string): string => {
    const o = skadPosel(s, g, m, sprawa), zle = s.czemuNie(g, posel(o, m, sprawa)), marsz = s.kraina.potrzeba(o, m, 'posel').marsz;
    return akcja(sprawa, tytul, `${tekst} Idą ${osob(POSLOW)}: ${o.nazwa}, droga ${minuty(marsz)}.`, zle);
  };
  if (pr) {
    const cel = s.kraina.lokacja(pr.cel);
    h += `<h3>Proszą, jeszcze ${minuty(pr.do - s.czas)}</h3><p><b>${oCoProsza(s, l)}.</b> Kto zrobi to pierwszy, dostanie +${PROSBA.daje}.</p>`;
    h += pr.rodzaj === 'dowoz' ? przycisk('prosba', 'Zawieź, o co proszą', `+${PROSBA.daje} przychylności.`) : cel ? akcja('pokaz', `Pokaż: ${opis(cel).nazwa}`, 'Otwiera panel tego miejsca.', null, `data-n="${cel.id}"`) : '';
  }
  const szlaki = skadPosel(s, g, m, 'dar').kierunek === 'szlaki', dar = s.ludy.dar(g, l);
  h += `<h3>Poselstwa</h3>${przycisk('dar', `Zawieź dar: ${opisLupu(dar)}`, `+${Math.round(DAR.daje * (szlaki ? POSLOWIE_SZLAKOW : 1))} przychylności${szlaki ? ' dzięki osadzie na szlaku' : ''}. Każdy następny dar jest większy.`)}`;
  if (s.ludy.umowa(g, l)) h += przycisk('wymiana', `Wymień ${opisLupu({ [op.chce]: op.wymiana[0] })}`, `Posłowie wrócą i przyniosą ${opisLupu({ [op.daje]: op.wymiana[1] })}.`);
  return h;
}
const ocenia = (l: Lud): string => {
  const o = Object.entries(opisLudu(l).ocenia) as [Czyn, number][], lista = (dobre: boolean) => o.filter(([, n]) => n > 0 === dobre).map(([k, n]) => `${CZYNY[k]} ${znakiem(n)}`).join(', ');
  return `<p>Lubią: ${lista(true)}. Nie lubią: ${lista(false)}, złupienie sąsiadów ${znakiem(-ZLUPIENIE_BOLI)}.</p>`;
};
/** Co się stanie po wygranej: dwie drogi, obie wypisane przed walką. */
const poWygranej = (l: Lud): string => `<p><b>Hołd:</b> rządzą się sami i płacą ${opisLupu(opisLudu(l).hold)} na minutę, dopóki stoi u nich Twoja straż. <b>Złupienie:</b> od razu ${opisLupu(opisLudu(l).lup)}, a po osadzie zostają ruiny.</p>`;

export function panelLudu(s: Stan, g: number, m: Lokacja, w: Wybor): string {
  const l = s.ludy.lud(m.id)!, op = opisLudu(l), { kraina, wojna } = s, z = m.zaloga, moja = z?.gracz === g, osady = s.osadyGracza(g);
  let h = `<button class="x" data-a="zamknij" aria-label="Zamknij">×</button><h2>${m.pusta ? `Ruiny osady ${op.nazwa[1]}` : op.nazwa[0]}</h2>${m.pusta ? '' : `<p>${duza(WIELKOSC[rozmiar(l)])}. ${NAZWY[m.biom]}. ${LOKACJE[l.typ].opis}</p>`}`;
  if (m.pusta) return `${h}<p>Osadnicy mogą zamieszkać na ruinach. Jest tam z czego budować, więc materiały kosztują ${Math.round((1 - RUINY.taniej) * 100)}% mniej.</p>`;
  const ida = kraina.oddzialy.filter((q) => q.gracz === g && q.miejsce === m.id && q.faza !== 'powrot');
  for (const q of ida) {
    const st = q.faza === 'walka' ? wojna.starcie(m.id) : null, p = st && przewidz(st), zostalo = q.faza === 'praca' ? q.praca : (q.dlugosc - q.przeszla) / kraina.predkosc(g);
    h += `<h3>${q.faza === 'walka' ? `Trwa walka: ${sklad(q.wojsko)}` : `${q.cel === 'posel' ? 'Posłowie' : zolnierzy(ile(q.wojsko))}: ${q.faza === 'praca' ? 'rozmawiają' : 'w drodze'}, jeszcze ${minuty(Math.max(0, zostalo))}`}</h3>`;
    if (p) h += `<p class="prognoza ${p.wygrana ? 'plus' : 'minus'}"><b>${p.wygrana ? 'Wygrywasz' : 'Przegrywasz'}.</b></p>`; else if (q.cel === 'bij') h += starcieO(s, g, m, q.wojsko);
    h += akcja('zawroc', q.faza === 'walka' ? 'Odwrót' : 'Zawróć', 'Wracają do swojej osady z tym, co niosą.', null, `data-n="${q.id}"`);
  }
  if (!osady.length) return h;
  const walczy = ida.some((q) => q.cel === 'bij' || q.cel === 'zajmij');
  if (walczy && !moja) return h;
  if (z) {
    h += `<dl><dt>Płacą hołd</dt><dd>${moja ? 'Tobie' : s.gracze[z.gracz].nazwa}</dd><dt>Na minutę</dt><dd>${opisLupu(op.hold)}</dd><dt>Straż</dt><dd>${sklad(z.wojsko) || 'nikt'}</dd></dl>`;
    if (moja) {
      h += akcja('zlup', 'Złup i odejdź', `Od razu ${opisLupu(op.lup)}. Osada znika na zawsze, zostają ruiny, a drugi lud straci do Ciebie ${ZLUPIENIE_BOLI} przychylności.`, s.czemuNie(g, { typ: 'zlup', lokacja: m.id }));
      if (ile(z.wojsko) > kraina.straz(m)) h += akcja('odeslij', 'Zostaw samą straż', `Reszta żołnierzy wraca do osady, na miejscu zostaje ${kraina.straz(m)}.`, null);
      return h + akcja('wycofaj', 'Wycofaj straż', 'Przestają płacić i znów rządzą się sami.', null);
    }
  } else if (!w.wojna) {
    if (l.uraza[g] > s.czas) h += `<p class="minus">Pamiętają Twoją napaść i nie chcą rozmawiać, jeszcze ${minuty(l.uraza[g] - s.czas)}.</p>`;
    h += paski(s, g, l) + szczeble(s, g, l);
    if (l.sojusznik === g) h += `<h3>Sojusznicy</h3><p>W panelu osady rywala zabierzesz ich na wspólny atak i poprosisz o ${op.czyn.biernik}. O obronę poprosisz w panelu własnej osady, gdy ktoś na nią idzie. ${duza(mala(op.czyn.opis))}.</p>`;
    h += rozmowy(s, g, l) + ocenia(l);
    const pamieta = l.pamieta.filter((q) => q.gracz === g).slice(0, 3);
    if (pamieta.length) h += `<p>Ostatnio: ${pamieta.map((q) => `${q.za} ${znakiem(q.ile)}`).join(', ')}.</p>`;
  }
  if (!z && !w.wojna) return h + akcja('wojna', 'Zamiast tego napadnij…', 'Pokaże, kto ich broni, co dałaby wygrana i co stracisz.', null);
  const o = skad(s, g, m, 'bij', w), wojsko = idacy(s, o, m, 'bij', w), strzaly = z ? 0 : op.strzaly;
  if (!z) h += akcja('wojna', 'Wróć do rozmów', 'Dary, prośby i przychylność.', null);
  h += `<h3>${z ? 'Odbij ich' : 'Napaść'}</h3><dl><dt>Broni ich</dt><dd>${sklad(z ? z.wojsko : m.bestie) || 'nikt'}</dd>${!z && op.mur ? `<dt>Kamienny mur</dt><dd>${Math.round(l.mur)}</dd>` : ''}${strzaly ? `<dt>Strzały na sekundę</dt><dd>${strzaly}</dd>` : ''}</dl>${z ? '' : `<p class="minus">Stracisz całą przychylność i przez ${minuty(URAZA)} nie będą z Tobą rozmawiać.</p>`}${poWygranej(l)}`;
  if (osady.length > 1) h += `<div class="wybor">${osady.map((q) => `<button data-a="skad" data-n="${q.id}" class="${q === o ? 'on' : ''}">${q.nazwa}${ile(q.wojsko) ? `<small>${ile(q.wojsko)}</small>` : ''}</button>`).join('')}</div>`;
  return `${h}${licznik(o, wojsko)}${starcieO(s, g, m, wojsko)}${akcja('bij', 'Napadnij', `Droga ${minuty(kraina.potrzeba(o, m, 'bij', wojsko).marsz)}. Tarany pomagają na mur.`, s.czemuNie(g, { typ: 'bij', osada: o.id, lokacja: m.id, wojsko }))}`;
}

/** O co można teraz poprosić sojuszników w sprawie tej osady, własnej albo cudzej. */
export function pomocLudow(s: Stan, g: number, o: Osada): string {
  const swoja = o.gracz === g;
  if (swoja && !s.wojna.zagrozona(o.id)) return '';
  const sprzymierzeni = s.ludy.lista.filter((l) => l.sojusznik === g);
  if (!sprzymierzeni.length) return '';
  return `<h3>${swoja ? 'Sojusznicy' : 'Poproś sojuszników'}</h3>${sprzymierzeni.map((l) => {
    const op = opisLudu(l), n = Math.round(l.przychylnosc[g]), id = l.miejsce.id, marsz = minuty(s.ludy.marsz(l, o)), guzik = (co: 'obrona' | 'czyn', tytul: string, tekst: string) => akcja('popros', `${op.nazwa[0]}: ${tytul}`, `${tekst} Koszt: ${s.ludy.cena(g, co)} z ${n} przychylności${n - s.ludy.cena(g, co) < SOJUSZ_DO ? ', a to zerwie sojusz' : ''}.`, s.czemuNie(g, { typ: 'popros', lokacja: id, co, cel: o.id }), `data-n="${id}" data-co="${co}"`);
    if (swoja && s.ludy.wDrodze(l)) return `<p>${op.nazwa[0]}: ich wojsko jest już w drodze.</p>`;
    return swoja ? guzik('obrona', 'pomóżcie w obronie', `Przyjdą: ${sklad(s.ludy.doWyslania(l)) || 'nikt'}, za ${marsz}.`) : guzik('czyn', mala(op.czyn.nazwa), `${op.czyn.opis}. Dojdą za ${marsz}.`);
  }).join('')}`;
}

