// Panel osady: własna (rozwój, szkolenie, zakłady, zaplecze) albo obca (relacja, garnizon, kontakt).
import { SPECS } from '../../content/specs';
import { BUILDINGS } from '../../content/buildings';
import { authority, governed, isBeyondAuthority } from '../../sim/realm';
import { settlementRecruit } from '../../sim/recruit';
import { CAPTURE_GRACE, holdLeft } from '../../sim/units';
import type { GameState, Settlement } from '../../sim/types';
import { buildingName, derived, fdef, formatTime, garrisonMax, housing, levelName, settlementRadius, unitName } from '../../sim/world';
import { workWorkers } from '../../sim/works';
import { freeWorkers, settlementTip } from '../advisor';
import { growthBlock, militaryBlock, trainingBlock, type PanelIcons } from '../settlement';
import { worksBlock } from '../works';
import { supplySummary } from '../supply';
import { mountsSummary } from '../herds';
import { minesSummary } from '../mines';
import type { UiCtx } from '../context';
import { button, chip, esc, fold, fmt, kv, meter, num } from '../kit/html';
import { actions, head, stats, tally } from './common';
import { relationChip } from './relation';

export function settlementPanel(ctx: UiCtx, s: GameState, st: Settlement): string {
  return st.faction === 0 ? ownSettlement(ctx, s, st) : foreignSettlement(ctx, s, st);
}

function foreignSettlement(ctx: UiCtx, s: GameState, st: Settlement): string {
  const def = fdef(s, st.faction);
  const gm = garrisonMax(s, st);
  const hold = holdLeft(s, st);
  const ai = !!s.factions[st.faction].ai;
  return `${head({ pic: ctx.sprite(ctx.hearthKey(st.faction, st.level ?? 1), 24), title: esc(st.name), color: def.css, sub: `${esc(def.name)}${st.isCapital ? ' · stolica' : ''}`, chips: relationChip(s, st.faction) })}
    ${actions(ai ? button({ act: 'diplomacy', label: 'Kontakty', icon: 'contacts', tone: 'primary', data: { f: st.faction }, tip: 'Otwórz Kontakty z tą społecznością.' }) : '')}
    ${stats(`${kv('Ludność', `ok. ${num(Math.round(st.pop / 5) * 5)}`, 'pop')}${kv('Garnizon', `${num(Math.floor(st.garrison))}<span class="muted"> / ${gm}</span>${meter(st.garrison / gm, 'steel', true)}`, 'shield')}`)}
    <p class="hint">${hold > 0 ? `Świeżo zdobyta: jeszcze przez ${Math.ceil(hold)} s nikt jej nie odbije.` : 'Gdy garnizon spadnie do zera, a przy ognisku stoi twój wojownik bez obrońców obok, przejmiesz osadę. Machiny kruszą garnizon, ale osady same nie zajmą.'}</p>
    ${fold('foreign.about', 'O tej społeczności', `<p class="desc">${esc(def.desc)}</p>`)}`;
}

function ownSettlement(ctx: UiCtx, s: GameState, st: Settlement): string {
  const gm = garrisonMax(s, st);
  const cap = housing(s, st);
  const blds = s.buildings.filter((b) => b.settlementId === st.id && b.type !== 'hearth');
  const work = blds.reduce((a, b) => a + b.workers, 0);
  const slots = blds.filter((b) => b.progress >= 1).reduce((a, b) => a + workWorkers(s, b), 0);
  const starving = s.factions[0].res.food <= 0;
  const unrest = st.unrestUntil > s.time;
  const hold = holdLeft(s, st);
  const beyond = isBeyondAuthority(s, st);
  const growth: [string, string] = starving ? ['głód', 'bad'] : beyond && !unrest ? ['rośnie powoli', 'warn'] : unrest ? [`niepokój ${formatTime(st.unrestUntil - s.time)}`, 'bad'] : st.pop >= cap - 0.05 ? ['brak miejsc', 'warn'] : ['rośnie', 'good'];
  const icons: PanelIcons = { building: (t) => ctx.sprite(ctx.buildingKey(t), 16), unit: (t) => ctx.sprite(ctx.unitKey(t), 16) };
  const spec = st.spec ? SPECS[st.spec] : null;
  const chips = `${chip(levelName(st), 'lantern')}${spec ? `<span class="chip spec" style="--spec:${spec.color}" data-tip="${esc(`${spec.name}\n${spec.tagline}\n${spec.perks.map((p) => '• ' + p).join('\n')}${(st.level ?? 1) >= 3 ? '\nWarownia: ' + spec.capstone : ''}`)}">${spec.name}</span>` : ''}${chip(growth[0], growth[1])}${hold > 0 ? chip(`okopuje się ${Math.ceil(hold)} s`, 'mist') : ''}`;
  const landTip = governed(s, st.faction)
    ? 'Ziemie osady\nNa swoich ziemiach możesz budować. Osada sięga 4 pola, Gród 5, Warownia 6 (Twierdza w Warowni o pole dalej). Wieże poszerzają je dalej. Mury, bramy i wieże możesz stawiać także do 3 pól za granicą, na wolnym terenie.'
    : 'Ziemie osady\nNa swoich ziemiach możesz budować. Rosną co 10 mieszkańców i z każdą rozbudową osady. Wieże poszerzają je dalej.';
  const beyondNote = beyond ? `<div class="note bad">Placówka ponad limitem osad (${s.settlements.filter((x) => x.faction === 0).length}/${authority(s, 0)}): pracuje słabiej, rośnie powoli, nie daje punktów wojska ani magazynów. Rozbuduj stolicę albo obsadź Strażnicę. Przy niedoborze jedzenia wolno rozbudować własne Pola i Sieci.</div>` : '';
  const food = s.network?.food ?? derived(s).food[0];
  const foodRate = derived(s).rates[0]?.food ?? 0;
  const localFood = food?.settlements.find(x => x.id === st.id);
  const foodNote = starving || foodRate < -0.05 ? `<div class="note bad"><b>${starving ? 'Brakuje żywności' : 'Żywności ubywa'}: ${fmt(foodRate)}/s.</b>${localFood ? ` Ta osada produkuje ${fmt(localFood.production)}/s; mieszkańcy zużywają ${fmt(localFood.population)}/s.` : ''} Wspólny zapas żywi też wojsko i zwierzęta; wzrost ludności ma osobny koszt. Szczegóły są pod Żywnością na górnym pasku.<div class="row">${button({act:'focus-work',label:'Najpierw żywność',size:'s',on:st.focus==='food',data:{s:st.id,v:'food'}})}</div><p class="hint">Rozbuduj własne Pola lub Sieci — podczas niedoboru jest to dozwolone także przy niepokoju i ponad limitem osad. Nie musisz zakładać kolejnej osady ani burzyć domów.</p></div>` : '';

  // szkolenie: kolejka, zbiórka i udział w Poborze
  const hasBarracks = blds.some((b) => BUILDINGS[b.type].trains && b.progress >= 1);
  // kolejka (co się szkoli) stoi pod nagłówkiem Szkolenia, nad listą jednostek
  const queue = hasBarracks && st.queue.length ? `<div class="queue">${st.queue.map((q, i) => `<span class="qitem${q.auto ? ' auto' : ''}"${q.auto ? ` data-tip="${esc('Zlecenie z Poboru. Anulowanie zwraca koszt i mieszkańców; brak w stałym składzie pobór uzupełni znowu.')}"` : ''}>${ctx.sprite(ctx.unitKey(q.unit), 12)}${i === 0 ? `<span class="num">${Math.ceil(q.left)}</span>` : ''}<span class="x" data-act="cancel" data-s="${st.id}" data-i="${i}" data-tip="${esc(`Anuluj: ${unitName(s, st.faction, q.unit)}\nZwraca koszt i mieszkańców.`)}">×</span></span>`).join('')}</div>` : '';
  let train = trainingBlock(s, st, icons, queue);
  if (hasBarracks) {
    const plan = s.factions[0].plan;
    train += `<p class="hint">${plan?.rally ? 'Aktywna wspólna zbiórka z Poboru obowiązuje także rekrutów ręcznych. Usuń ją w Poborze, żeby używać punktów osad.' : 'Prawy klik na mapie ustawia punkt zbiórki tej osady. Wspólny punkt dla wszystkich ustawisz w Poborze (R).'}</p>`;
    if (plan) {
      const r = settlementRecruit(s, st, plan);
      const on = !plan.off.includes(st.id);
      train += `<div class="recruitline"><span class="label" data-tip="${esc('Pobór (R)\nWspólny plan armii państwa sam zleca szkolenie w osadach z Koszarami. Specjalne wojsko trafia tylko do osad z odpowiednim zapleczem. Tu widać, czy ta osada w nim uczestniczy i dlaczego teraz nie szkoli.')}">Pobór</span><span class="${r.ok ? 'ok' : 'muted'}">${esc(r.text)}</span>${button({ act: 'plan', size: 's', on, label: on ? 'uczestniczy' : 'wyłączona', data: { op: 'settlement', id: st.id, v: on ? 0 : 1 } })}</div>`;
    }
  }

  const focusBtn = (f: string, label: string, title: string) => button({ act: 'focus-work', size: 's', on: (st.focus ?? 'none') === f, label, data: { s: st.id, v: f }, tip: title });
  // priorytet „Urobek” ma sens tylko w osadzie z kopalnią (sim/mines)
  const mining = blds.some((b) => b.type === 'mine');
  const focus = `<div class="row">${focusBtn('none', 'Równo', 'Zrównoważony podział pracy (najpierw pola, potem reszta)')}${focusBtn('food', 'Żywność', 'Najpierw obsadzaj Pola i Sieci')}${focusBtn('mat', 'Materiały', 'Najpierw obsadzaj Wyręby')}${focusBtn('ess', 'Esencja', 'Najpierw obsadzaj Skraplacze i Pracownię')}${mining || st.focus === 'ore' ? focusBtn('ore', 'Żelazo', 'Najpierw obsadzaj Kopalnie') : ''}</div><p class="hint">Gdy ludzi jest mniej niż miejsc pracy, najpierw obsadzane są budynki wybranego zasobu.${mining ? ' Bez priorytetu kopalnie dostają górników po innych zakładach.' : ''}</p>`;
  const counts = new Map<string, number>();
  for (const b of blds) counts.set(b.type, (counts.get(b.type) ?? 0) + 1);
  const tip = settlementTip(s, st);
  const free = freeWorkers(s, st);

  return `${head({ pic: ctx.sprite(ctx.hearthKey(0, st.level ?? 1), 24), title: `${st.isCapital ? '<span class="cap" data-tip="Stolica">★</span> ' : ''}${esc(st.name)}`, sub: `${st.isCapital ? 'Stolica · ' : ''}<span class="tl" data-tip="${esc(landTip)}">ziemie ${settlementRadius(st, s)} pola</span>`, chips })}
    ${foodNote}${beyondNote}${tally([
      { icon: 'pop', value: `${fmt(st.pop)}<span class="muted">/${cap}</span>`, label: 'ludność', tone: st.pop >= cap - 0.05 ? 'warn' : '', tip: `Ludność: ${fmt(st.pop)} z ${cap} miejsc\nMieszkańcy pracują w budynkach, wzmacniają garnizon, poszerzają ziemie i są potrzebni do szkolenia wojska. Każdy zjada żywność. Osada rośnie, gdy jest jedzenie i wolne miejsca w Chatach.` },
      { icon: 'hammer', value: `${free}`, label: `wolnych · ${work} w pracy`, tone: free > 0 && work < slots ? 'warn' : '', tip: `Robotnicy: ${work} w pracy, ${free} wolnych, miejsc pracy ${slots}\nBudynki produkcyjne pracują tylko z obsadą. Wolni mieszkańcy wzmacniają garnizon i to z nich Pobór bierze rekrutów.` },
      { icon: 'shield', value: `${Math.floor(st.garrison)}<span class="muted">/${gm}</span>`, label: 'garnizon', extra: meter(st.garrison / gm, 'steel', true), tip: `Garnizon\nObrona osady: strzela do wrogów w pobliżu i odnawia się w czasie pokoju. Gdy spadnie do zera przy wrogim wojsku, osada przechodzi w obce ręce. Świeżo zdobytej osady przez ${CAPTURE_GRACE} s nikt nie odbije.` },
    ])}
    ${growthBlock(s, st)}
    ${tip ? `<div class="note">${esc(tip)}</div>` : ''}
    ${train}
    ${worksBlock(s, st, { work: (t, tier, origin) => ctx.sprite(ctx.buildingKey(t, 0, tier, origin), 16) })}
    ${militaryBlock(s, st, icons)}
    ${fold('settlement.focus', 'Priorytet pracy', focus, { value: { none: 'równo', food: 'żywność', mat: 'materiały', ess: 'Esencja', ore: 'żelazo' }[st.focus ?? 'none'] ?? '' })}
    ${minesSummary(s, st)}${supplySummary(s)}${mountsSummary(s)}
    ${fold('settlement.buildings', 'Budynki osady', `<div class="blist">${[...counts].map(([t, n]) => `<span class="bitem">${ctx.sprite(ctx.buildingKey(t), 12)}${esc(buildingName(s, st.faction, t))}<span class="num">×${n}</span></span>`).join('') || '<span class="muted">tylko Ognisko</span>'}</div>`, { value: String(blds.length) })}`;
}
