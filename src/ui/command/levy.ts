// Dowództwo · Pobór: wspólny plan armii państwa. Zamówienia jednorazowe, stały skład z uzupełnianiem
// strat, ochrona zaplecza, punkt zbiórki i udział osad. Zmiany idą przez cmdPlan (w MP na serwer);
// stan i powody postoju liczy ten sam kod co wykonanie planu.
import { UNITS } from '../../content/units';
import { SPECS } from '../../content/specs';
import { BUILDINGS } from '../../content/buildings';
import { game } from '../../game';
import { AUTO_DEPTH, CRISIS_TIME, autoQueued, crisisOn, emptyPlan, foodFloor, guardLevel, plannable, runPlan, settlementRecruit, unitBlock } from '../../sim/recruit';
import { facilityNeeded, trainingTowns } from '../../sim/military';
import type { GameState } from '../../sim/types';
import { formatTime, levelName, unitName } from '../../sim/world';
import { unitTitle } from '../races';
import type { UiCtx } from '../context';
import { button, costText, esc, ico, num, sec } from '../kit/html';

/** 1 osada, 2–4 osady, 0 i 5+ osad (także 12–14) */
function townWord(n: number): string {
  const last = n % 10, lastTwo = n % 100;
  return n === 1 ? 'osada' : last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14) ? 'osady' : 'osad';
}

export function levyHtml(ctx: UiCtx, s: GameState): string {
  const f = 0;
  const plan = s.factions[f].plan ?? emptyPlan();
  const status = runPlan(s, f, false);
  const mine = s.settlements.filter((st) => st.faction === f);
  const have: Record<string, number> = {};
  const queued: Record<string, number> = {};
  for (const u of s.units) if (u.faction === f && u.hp > 0) have[u.type] = (have[u.type] ?? 0) + 1;
  for (const st of mine) for (const q of st.queue) queued[q.unit] = (queued[q.unit] ?? 0) + 1;
  const level = guardLevel(s, plan);
  const crisis = crisisOn(s, plan);
  const anything = Object.keys(plan.orders).length + Object.keys(plan.keep).length > 0;

  const training = mine.filter((st) => st.queue.some((q) => q.auto)).length;
  let state: string;
  if (!anything) state = '<div class="note">Plan jest pusty. Zamów jednostki albo ustaw stały skład, a Pobór sam zleci szkolenie w osadach.</div>';
  else if (plan.paused) state = '<div class="note bad">Pobór wstrzymany. Zlecenia już w kolejkach szkolą się dalej.</div>';
  else if (!status.needs.length) state = `<div class="note ok-note">Plan wykonany${Object.keys(plan.keep).length ? ': straty będą uzupełniane' : ''}.</div>`;
  else if (status.stop) state = `<div class="note bad">${esc(status.stop)}${training ? ` · szkoli ${training} ${townWord(training)}` : ''}</div>`;
  else state = `<div class="note ok-note">Szkoli ${training} ${townWord(training)} · w kolejkach ${status.queued} · zleconych łącznie ${plan.made}</div>`;

  const step = (op: string, unit: string, d: number, label: string, tip: string) => `<button class="btn btn-s step" data-act="plan" data-op="${op}" data-u="${unit}" data-d="${d}" data-tip="${esc(tip)}">${label}</button>`;
  const rows = plannable(s, f)
    .filter((u) => !UNITS[u].requires || s.factions[f].discoveries.includes(UNITS[u].requires!) || plan.orders[u] || plan.keep[u])
    .map((u) => {
      const d = UNITS[u];
      const block = unitBlock(s, f, u);
      const need = status.needs.find((n) => n.unit === u);
      const k = plan.keep[u] ?? 0;
      const o = plan.orders[u] ?? 0;
      const name = unitName(s, f, u);
      const where = trainingTowns(s, f, u);
      const facility = facilityNeeded(s, f, u);
      const whereText = facility ? `${where.length ? `Szkolą: ${where.map((st) => st.name).join(', ')}` : 'Żadna osada nie ma gotowego zaplecza'} (${BUILDINGS[facility].name})` : `Szkolą osady z Koszarami: ${where.length}`;
      const tip = `${unitTitle(name, u)}\nKoszt: ${costText(d.cost)} · ${d.pop} ${d.pop === 1 ? 'mieszkaniec' : 'mieszkańców'} · ${d.trainTime} s\n${whereText}${block ? `\n(${block})` : ''}`;
      const short = need && need.keep > 0 ? `<small class="warn" data-tip="${esc(`Brakuje ${need.keep} do stałego składu`)}">−${need.keep}</small>` : '';
      return `<div class="prow${block ? ' dim' : ''}">
        <span class="pr-pic">${ctx.sprite(ctx.unitKey(u), 12)}</span><span class="nm" data-tip="${esc(tip)}"><b>${esc(name)}</b>${facility ? `<small class="${where.length ? 'muted' : 'warn'}">${where.length ? `${where.length} ${townWord(where.length)}` : esc(block ?? 'brak zaplecza')}</small>` : block ? `<small class="warn">${esc(block)}</small>` : ''}</span>
        <span class="have" data-tip="${esc('W państwie: żywe jednostki tego rodzaju i (po plusie) czekające w kolejkach')}">${num(have[u] ?? 0)}${queued[u] ? `<small>+${queued[u]}</small>` : ''}${short}</span>
        <span class="grp">${step('order', u, -1, '−', 'Zamów mniej')}<b class="num">${o}</b>${step('order', u, 1, '+', 'Zamów jedną więcej')}${step('order', u, 5, '+5', 'Zamów pięć więcej')}</span>
        <span class="grp">${step('keep', u, -1, '−', 'Utrzymuj mniej')}<b class="num">${k}</b>${step('keep', u, 1, '+', 'Utrzymuj jedną więcej')}${step('keep', u, 5, '+5', 'Utrzymuj pięć więcej')}</span>
      </div>`;
    }).join('');

  const guardBtn = (v: 'economy' | 'war', label: string, tip: string) => button({ act: 'plan', size: 's', on: plan.guard === v && !crisis, label, data: { op: 'guard', v }, tip });
  const guard = `<div class="seg">${guardBtn('economy', 'Zaplecze', 'Ochrona zaplecza (zalecana)\nOsada oddaje do wojska tylko tych, bez których jej praca i ziemie się obejdą: zostaje pełna obsada budynków (najwyżej mieszkania minus jeden, żeby osada dalej rosła) i próg 10 albo 20 mieszkańców, od którego zależą ziemie.\nWolni mieszkańcy ponad obsadę zakładów są gotowymi rekrutami. Pobór zostawia też zapas żywności.')}${guardBtn('war', 'Pobór wojenny', 'Pobór wojenny\nW osadach zostają tylko ludzie do pól i sieci. Wyręby, Skraplacze i reszta mogą stanąć, a ziemie osad się skurczą. Zapas żywności jest mniejszy.')}</div>
    ${button({ act: 'plan', size: 's', tone: crisis ? 'danger' : '', on: crisis, label: crisis ? `Mobilizacja ${formatTime(plan.crisisUntil - s.time)} · zakończ` : 'Mobilizacja kryzysowa', data: { op: 'crisis', v: crisis ? 0 : 1 }, tip: crisis ? 'Zakończ mobilizację teraz' : `Mobilizacja kryzysowa na ${CRISIS_TIME / 60} min\nPobór bierze wszystkich poza dwoma mieszkańcami w każdej osadzie, także w osadach pod atakiem i po podboju, i wydaje cały zapas żywności. Produkcja, garnizony i ziemie osad spadną. Potem wraca wybrany poziom ochrony.` })}`;
  const floor = foodFloor(s, f, level);

  const rally = `<div class="prow2"><span class="muted">${plan.rally ? `Wspólna zbiórka: pole ${plan.rally.x}, ${plan.rally.y}` : 'Przy osadach albo w ich punktach zbiórki'}</span>
    ${button({ act: 'plan-rally', size: 's', icon: 'rally', on: game.mode.kind === 'planRally', label: 'Wskaż na mapie', tip: 'Wspólny punkt dla wszystkich nowo szkolonych wojsk i Zielarek, także szkolonych ręcznie. Ma pierwszeństwo przed punktami osad. Osadnicy i istniejące oddziały zachowują swoje rozkazy.' })}
    ${plan.rally ? `${button({ act: 'focus', size: 's', label: 'Pokaż', data: { x: plan.rally.x, y: plan.rally.y } })}${button({ act: 'plan', size: 's', label: 'Usuń', data: { op: 'rallyClear' }, tip: 'Usuń punkt zbiórki planu' })}` : ''}</div>`;

  const towns = mine.map((st) => {
    const r = settlementRecruit(s, st, plan);
    const on = !plan.off.includes(st.id);
    const auto = autoQueued(st);
    const spec = st.spec ? SPECS[st.spec]?.name : '';
    return `<div class="trow">
      <button class="btn btn-s btn-icon ${on ? 'on' : ''}" data-act="plan" data-op="settlement" data-id="${st.id}" data-v="${on ? 0 : 1}" data-tip="${esc(on ? 'Osada bierze udział w poborze. Kliknij, aby ją wyłączyć.' : 'Osada nie bierze udziału w poborze. Kliknij, aby ją włączyć.')}">${ico(on ? 'check' : 'cross')}</button>
      <span class="nm" data-act="plan-town" data-id="${st.id}" data-tip="${esc(`${st.name} · ${levelName(st)}${spec ? ` · ${spec}` : ''}\nKliknij, aby pokazać osadę.`)}">${st.isCapital ? '★ ' : ''}${esc(st.name)}</span>
      <span class="muted" data-tip="${esc(`Mieszkańcy teraz / ilu pobór w niej zostawia przy obecnej ochronie (${r.reserve})`)}">${ico('pop')}${Math.floor(st.pop)} · zost. ${r.reserve}</span>
      <span class="${r.ok ? 'ok' : 'muted'}">${esc(r.text)}${auto && !r.text.startsWith('szkoli') ? ` · w kolejce ${auto}` : ''}</span>
    </div>`;
  }).join('');

  return `<div class="levy-top">${state}${button({ act: 'plan', size: 's', on: plan.paused, icon: plan.paused ? 'play' : 'pause', label: plan.paused ? 'Wznów' : 'Wstrzymaj', data: { op: 'pause', v: plan.paused ? 0 : 1 }, tip: plan.paused ? 'Wznów pobór' : 'Wstrzymaj pobór. Zlecenia już w kolejkach szkolą się dalej.' })}</div>
    <div class="phead"><span></span><span>Rodzaj</span><span data-tip="${esc('Ile masz: żywe jednostki i (po plusie) czekające w kolejkach')}">Masz</span><span data-tip="${esc('Zamówienie jednorazowe\nTyle nowych jednostek pobór jeszcze wyszkoli. Liczba maleje z każdym zleceniem.')}">Zamów</span><span data-tip="${esc('Stały skład\nPobór pilnuje, żeby tylu było zawsze (żywych i w kolejkach), i sam uzupełnia straty. Wlicza się też wojsko szkolone ręcznie.')}">Utrzymuj</span></div>
    <div class="prows">${rows}</div>
    ${Object.keys(plan.orders).length ? `<div class="prow2">${button({ act: 'plan', size: 's', label: 'Wyczyść zamówienia', data: { op: 'clearOrders' }, tip: 'Usuń wszystkie zamówienia jednorazowe (stały skład zostaje)' })}</div>` : ''}
    ${sec('Ochrona zaplecza', level === 'crisis' ? 'mobilizacja' : '', level === 'crisis' ? 'warn' : '', 'Ochrona zaplecza\nIlu mieszkańców i ile żywności pobór zostawia osadom. Ręczne szkolenie w osadzie działa jak dawniej.')}<div class="prow2">${guard}</div>
    <p class="hint">${level === 'crisis' ? 'Mobilizacja: pobór bierze prawie wszystkich ludzi i całą żywność.' : `Pobór zostawia co najmniej ${floor} żywności${level === 'war' ? ' i ludzi do pól' : ' i ludzi do pracy'}.`}</p>
    ${sec('Punkt zbiórki')}${rally}
    ${sec('Osady', `${mine.filter((st) => !plan.off.includes(st.id)).length}/${mine.length}`, '', 'Pobór rozdziela zlecenia między zaznaczone osady z Koszarami: najpierw te z najkrótszą kolejką i największym zapasem ludzi. Specjalne wojsko trafia tylko do osad z odpowiednim zapleczem, a zwykłe omija je, gdy zaplecze jest potrzebne.')}
    <div class="towns">${towns}</div>
    <p class="hint">Koszt i mieszkańcy są pobierane dopiero przy zleceniu, w osadzie, która szkoli. Każda osada ma najwyżej ${AUTO_DEPTH} zlecenia z planu w kolejce naraz.</p>`;
}
