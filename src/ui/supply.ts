import { AMBER } from '../content/supply';
import { amberIncoming, amberStock, coreCount, coreMachine, coreMachineName, supplyOn } from '../sim/supply-rules';
import { coreError, extractionError } from '../sim/supply';
import type { Delivery, GameState, Site, Unit } from '../sim/types';
import { dist, formatTime } from '../sim/world';

import { esc } from './kit/html';

/** Jawny etap zamówienia, bez pozornej wypłaty za samo zajęcie źródła. */
function deliveryLine(s: GameState, d: Delivery): string {
  const to = esc(s.settlements.find((st) => st.id === d.settlementId)?.name ?? 'utracona osada');
  const state = d.status === 'preparing'
    ? s.time >= (d.readyAt ?? s.time) ? 'Ładunek gotowy · czeka na wolny wyjazd' : `Wydobycie · wóz ruszy za ${formatTime(Math.max(0, (d.readyAt ?? s.time) - s.time))}`
    : d.status === 'travelling' ? 'Wóz w drodze · bursztyn jeszcze nie jest w magazynie'
      : d.status === 'delivered' ? 'Dostarczono do wspólnego magazynu' : 'Ładunek utracony · brak wypłaty';
  return `${state} · ${d.amount} bursztynu → ${to}`;
}

export function supplySummary(s: GameState, always = false, includeOrders = true): string {
  if (!supplyOn(s) || (!always && !s.factions[0].flags.amberKnown && !amberStock(s,0) && !amberIncoming(s,0))) return '';
  const orders = includeOrders ? (s.deliveries ?? []).filter(d => d.cargo === 'amber' && d.customer === 0).slice(-3) : [];
  return `<div class="supply-card"><b>Bursztyn · zaopatrzenie machin</b><p>W magazynie <strong>${amberStock(s,0)} / ${AMBER.capacity}</strong> · w dostawach ${amberIncoming(s,0)} · machiny z rdzeniem ${coreCount(s,0)} / ${AMBER.coreLimit}</p>
    <p class="hint">${AMBER.coreAmber} bursztynu + ${AMBER.coreCost.mat} materiałów + ${AMBER.coreCost.ess} Esencji → rdzeń ${coreMachineName(s).gen}: +${Math.round((AMBER.siegeMult - 1) * 100)}% obrażeń przeciw budowlom. Bez rdzenia machina działa w pełni. Wybierz własną machinę przy obsadzonym Warsztacie Machin i kliknij „Zamontuj rdzeń”. Rdzeń ginie z machiną.</p>
    ${orders.map(d => `<p class="supply-status">${deliveryLine(s, d)}</p>`).join('')}
    <p class="hint">Źródła: przejęte Bursztynowe Gniazdo lub dostawa Krasnoludów w Kontaktach. Zapas i jadące ładunki wspólnie zajmują magazyn.</p></div>`;
}

export function amberSourcePanel(s: GameState, site: Site): string {
  if (!supplyOn(s) || site.type !== 'amber_nest') return '';
  const towns = s.settlements.filter(st=>st.faction===0).sort((a,b)=>dist(a.x,a.y,site.x,site.y)-dist(b.x,b.y,site.x,site.y));
  const orders = (s.deliveries ?? []).filter((d) => d.cargo === 'amber' && d.customer === 0 && d.sourceSiteId === site.id).slice(-2);
  const button = (st: typeof towns[number]) => {
    const error = extractionError(s,0,site.id,st.id);
    return `<div class="supply-destination"><button class="btn ${error?'dis':'btn-primary'}" data-act="extract-amber" data-site="${site.id}" data-dest="${st.id}" ${error?'disabled':''}>Wydobądź → ${esc(st.name)}</button>${error?`<small>${esc(error)}</small>`:''}</div>`;
  };
  return `<div class="supply-card"><b>Zleć wydobycie i dostawę</b><p><strong>Samo przejęcie nie daje bursztynu.</strong> Wybierz osadę odbioru: ${AMBER.extractionCost.food} żywności + ${AMBER.extractionCost.mat} materiałów → ${AMBER.batch} bursztynu. Po ${AMBER.extractionTime} s wydobycia wyruszy wóz; zapas wzrośnie dopiero po jego dotarciu.</p>${orders.length ? orders.map((d) => `<p class="supply-status">${deliveryLine(s, d)}</p>`).join('') : '<p class="supply-status">Nie zlecono jeszcze wydobycia z tego gniazda.</p>'}${towns[0]?button(towns[0]):'<p>Potrzebna własna osada odbioru.</p>'}
    ${towns.length>1?`<details><summary>Inna osada odbioru</summary>${towns.slice(1).map(button).join('')}</details>`:''}</div>${supplySummary(s,true,false)}`;
}

export function corePanel(s: GameState, u: Unit): string {
  if (u.type !== coreMachine(s) || !supplyOn(s)) return '';
  if (u.amberCore) return '<div class="supply-card"><b>Bursztynowy rdzeń</b><p>Ta machina zadaje budowlom o 30% większe obrażenia. Atak przeciw wojsku pozostaje bez zmian. Rdzeń przepada po jej zniszczeniu.</p></div>';
  if (u.faction !== 0) return '';
  const error = coreError(s,0,u.id);
  return `<div class="supply-card"><b>Ulepszenie · bursztynowy rdzeń</b><p>2 bursztynu · 60 materiałów · 25 Esencji. Do ${AMBER.coreLimit} machin naraz.</p><button class="btn ${error?'dis':'btn-primary'}" data-act="fit-core" data-id="${u.id}" ${error?'disabled':''}>Zamontuj rdzeń · +30% przeciw budowlom</button>${error?`<p class="hint">${esc(error)}</p>`:''}</div>`;
}

export function cartPanel(s: GameState, u: Unit): string {
  if (u.type !== 'supply_cart') return '';
  const order = (s.deliveries ?? []).find(d=>d.unitId===u.id && d.customer===0);
  return `<div class="supply-card"><b>Ładunek bursztynu</b><p>${order?`${order.amount} bursztynu → ${esc(s.settlements.find(st=>st.id===order.settlementId)?.name??'osada odbioru')}. `:''}Zniszczony ładunek przepada. Zaznacz wojsko i kliknij wóz prawym przyciskiem, aby go eskortować.</p></div>`;
}
