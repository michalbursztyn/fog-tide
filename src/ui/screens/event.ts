// Spotkania i decyzje: oprawa miejsca, opis sytuacji, wybory z znanymi kosztami i skutkami.
// Wynik, którego gra nie zdradza, zostaje tajemnicą (podpowiedź wyboru jest tylko tym, co wiadomo).
// W multiplayerze świat działa dalej: okno pokazuje czas na decyzję i pozwala ją odłożyć.
import { EVENTS } from '../../content/events';
import { SITES } from '../../content/sites';
import { makeCtx } from '../../sim/events';
import type { GameState, PendingEvent } from '../../sim/types';
import type { UiCtx } from '../context';
import { esc, ico } from '../kit/html';

/** obraz miejsca: tekstura lokacji z mgłą wokół */
function vignette(ctx: UiCtx, key: string | null): string {
  return `<div class="ev-vignette">${key ? ctx.sprite(key, 40) : `<span class="ico ico-xl ico-eye"></span>`}</div>`;
}

function choiceHtml(label: string, hint: string | undefined, i: number, enabled: boolean): string {
  return `<button class="ev-choice${enabled ? '' : ' dis'}" ${enabled ? '' : 'disabled aria-disabled="true"'} data-act="${enabled ? 'choice' : ''}" data-i="${i}"><span class="ev-n num">${i + 1}</span><span class="ev-tx"><b>${esc(label)}</b>${hint ? `<small>${esc(hint)}</small>` : ''}</span></button>`;
}

/** podpis nad tytułem: nazwa miejsca, a gdy tytuł ją powtarza, sam rodzaj sytuacji */
const placeLabel = (place: string | undefined, title: string, fallback: string): string =>
  place && place !== title ? esc(place) : place ? 'Odkryte miejsce' : fallback;

/** decyzja lokalna (SP): czas stoi */
export function eventHtml(ctx: UiCtx, s: GameState, ev: PendingEvent): string {
  const def = EVENTS[ev.eventId];
  const c = makeCtx(s, ev);
  const site = c.site ? SITES[c.site.type] : null;
  const choices = def.choices.map((ch, i) => choiceHtml(ch.label, ch.hint, i, !ch.can || ch.can(c))).join('');
  return `<div class="modal f-panel f-brass screen-event">${vignette(ctx, site?.icon ?? null)}
    <div class="ev-main"><small class="label">${placeLabel(site?.name, def.title, 'Wydarzenie')}</small><h1 class="title">${esc(def.title)}</h1><p class="ev-text">${esc(def.text(c))}</p>
    <div class="choices">${choices}</div><div class="ev-foot">${ico('pause')}<span>Czas stoi, dopóki nie zdecydujesz.</span></div></div></div>`;
}

/** decyzja w multiplayerze: świat działa, licznik czasu i odłożenie */
export function networkEventHtml(ctx: UiCtx, s: GameState, ev: PendingEvent): string {
  const p = ev.presentation!;
  const site = ev.siteId !== null ? s.sites.find((x) => x.id === ev.siteId) : undefined;
  const left = Math.max(0, Math.ceil((ev.expires ?? s.time) - s.time));
  return `<div class="modal f-panel f-brass screen-event live">${vignette(ctx, site ? SITES[site.type].icon : null)}
    <div class="ev-main"><small class="label">${placeLabel(site ? SITES[site.type].name : undefined, p.title, 'Decyzja')}</small><h1 class="title">${esc(p.title)}</h1><p class="ev-text">${esc(p.text)}</p>
    <div class="choices">${p.choices.map((c, i) => choiceHtml(c.label, c.hint, i, c.enabled)).join('')}</div>
    <div class="ev-foot live">${ico('time')}<span><b>Świat nadal działa.</b> Na decyzję zostało <span class="num" data-event-time>${left}</span> s czasu gry; potem zapadnie domyślna.</span><button class="btn btn-s" data-act="close" data-tip="Odłóż decyzję\nOkno wróci z paska sesji (Wydarzenia).">Odłóż</button></div></div></div>`;
}

/** skutek decyzji */
export function eventResultHtml(ctx: UiCtx, title: string, text: string, siteIcon: string | null): string {
  return `<div class="modal f-panel f-brass screen-event result">${vignette(ctx, siteIcon)}
    <div class="ev-main"><small class="label">Skutek</small><h1 class="title">${esc(title)}</h1><p class="ev-text">${esc(text)}</p>
    <div class="choices"><button class="btn btn-primary" data-act="event-done">Dalej</button></div></div></div>`;
}
