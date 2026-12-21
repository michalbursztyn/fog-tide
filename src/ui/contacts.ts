// Kontakty: lista społeczności świata (i innych graczy) z własnymi znakami oraz karta wybranej.
// Karta odpowiada na pytania gracza: jaka jest relacja, co obowiązuje, co mogę zrobić i ile to kosztuje,
// co jest w drodze. Warunki i koszty liczą moduły umów (sim/factions), a serwer je sprawdza.
import { worldRole } from '../sim/factions/roles';
import { storyContactTerms } from './storyContacts';
import { FACTIONS } from '../content/factions';
import { CHARTER_COST, DELIVERY_AMOUNT, DELIVERY_COST, RANSOM_COST, contactError, hasContact, type ContactAction } from '../sim/factions/contacts';
import { AMBER } from '../content/supply';
import { factionRelation } from '../sim/factions/relations';
import { GIFTS, canTalk, opinion, opinionWord, power, relation } from '../sim/diplomacy';
import type { Faction, GameState, Res } from '../sim/types';
import { fdef, formatTime } from '../sim/world';
import { coreMachineName, supplyOn } from '../sim/supply-rules';
import { orcMountsOffer } from './herds';
import type { UiCtx } from './context';
import { chip, cost, esc, ico, meter, type IconName } from './kit/html';

/** oferta społeczności: co dajesz (koszt z danych umowy), co dostajesz, co już trwa i przyciski działania */
export interface Offer { title: string; icon: IconName; cost?: Partial<Res>; gives: string; note?: string; active?: string; actions: string }
/** stan dostawy, stada albo pielgrzymki: ikona z rodziny gry i krótki napis */
const SHIP_ICON: Record<string, IconName> = { preparing: 'hammer', travelling: 'cart', ritual: 'lantern', delivered: 'check', completed: 'check', lost: 'cross' };
export const shipState = (status: string, text: string): string => `<span class="ship-state">${ico(SHIP_ICON[status] ?? 'cart')}<b>${esc(text)}</b></span>`;

export interface ContactTerms { law?: { title: string; text: string; alert: string }; offers: Offer[]; moving: string[] }

function termsHtml(s: GameState, t: ContactTerms): string {
  const have = s.factions[0].res;
  const law = t.law ? `<div class="contact-law">${ico('scroll')}<div><b>${esc(t.law.title)}</b><p>${esc(t.law.text)}</p>${t.law.alert ? `<span class="contact-state warn">${esc(t.law.alert)}</span>` : ''}</div></div>` : '';
  const offers = t.offers.map((o) => `<div class="offer${o.active ? ' live' : ''}"><header>${ico(o.icon)}<b>${esc(o.title)}</b>${o.cost ? cost(o.cost, have) : ''}</header><p class="gives">${esc(o.gives)}</p>${o.note ? `<p class="hint">${esc(o.note)}</p>` : ''}${o.active ? `<span class="contact-state">${ico('time')}${esc(o.active)}</span>` : ''}${o.actions ? `<div class="offer-acts">${o.actions}</div>` : ''}</div>`).join('');
  const moving = t.moving.length ? `<div class="contact-moving"><div class="sec">W drodze i ostatnie</div>${t.moving.join('')}</div>` : '';
  return `<div class="contact-terms">${law}<div class="offers">${offers}</div>${moving}</div>`;
}

const EMBLEM: Record<string, IconName> = { orcs: 'orcs', dwarves: 'dwarves', elves: 'elves', glass: 'glass', spore: 'spore', beast: 'beast' };
const HOMELAND: Record<string, string> = { raider: 'Popielne Pogranicze', merchant: 'Kamienna Kotlina', warden: 'Stary Bór', pilgrim: 'Szkliwne Pustkowia', mycelium: 'Las Wielkich Kapeluszy' };
const ROLE: Record<string, string> = { raider: 'najazdy, okup, wierzchowce', merchant: 'przymierze i dostawy', warden: 'prawo boru, przejście, przewodnik', pilgrim: 'pielgrzymki i ochrona przed mgłą', mycelium: 'symbioza i wymiana plonów' };

/** frakcje w Kontaktach: społeczności SI i inni ludzcy gracze; najpierw znane */
export function contactFactions(s: GameState): Faction[] {
  const human = (f: Faction) => !!s.network?.humans.includes(f.id) && f.id !== 0;
  return s.factions
    .filter((f) => f.ai || human(f))
    .sort((a, b) => Number(human(b) || hasContact(s, 0, b.id)) - Number(human(a) || hasContact(s, 0, a.id)) || a.id - b.id);
}

const known = (s: GameState, f: Faction) => !!s.network?.humans.includes(f.id) || (worldRole(s, f.id) ? hasContact(s, 0, f.id) : s.settlements.some((st) => st.faction === f.id && s.map.explored[st.y * s.map.w + st.x]));

/** znak społeczności na proporcu w jej barwie */
export function emblem(s: GameState, f: Faction, big = false): string {
  const def = fdef(s, f.id);
  const icon = EMBLEM[f.defId] ?? 'lantern';
  return `<span class="pennant${big ? ' big' : ''}" style="--contact:${def.css}">${ico(icon, big ? 'ico-l' : '')}</span>`;
}

function relationLabel(s: GameState, f: Faction): { text: string; tone: string } {
  const role = worldRole(s, f.id);
  const rel = role ? factionRelation(s, 0, f.id) : relation(s, 0, f.id);
  if (rel === 'alliance') return { text: role === 'merchant' ? 'przymierze' : role === 'warden' ? 'przejście' : role === 'pilgrim' ? 'umowa pielgrzymia' : role === 'mycelium' ? 'symbioza' : 'przymierze', tone: 'good' };
  if (rel === 'neutral') return { text: 'neutralność', tone: '' };
  if (rel === 'peace') return { text: 'pokój', tone: 'good' };
  if (rel === 'truce') return { text: 'rozejm', tone: 'mist' };
  return { text: 'wojna', tone: 'bad' };
}

/** aktywne umowy i dostawy jako małe znaczniki na liście */
function liveMarks(s: GameState, f: Faction): string {
  const marks: string[] = [];
  for (const key of ['charter.', 'passage.', 'pilgrimPact.', 'sporePact.']) {
    const left = (f.flags[key + '0'] ?? 0) - s.time;
    if (left > 0) marks.push(`<span class="mark" data-tip="${esc(`Umowa obowiązuje jeszcze ${formatTime(left)}`)}">${ico('scroll')}</span>`);
  }
  const moving = (s.deliveries ?? []).filter((d) => d.customer === 0 && d.supplier === f.id && (d.status === 'travelling' || d.status === 'preparing')).length;
  if (moving) marks.push(`<span class="mark" data-tip="${esc(`Dostawy w drodze: ${moving}`)}">${ico('cart')}</span>`);
  const truce = Math.max(f.truce[0] ?? 0, s.factions[0].truce[f.id] ?? 0) - s.time;
  if (truce > 0) marks.push(`<span class="mark" data-tip="${esc(`Rozejm: ${formatTime(truce)}`)}">${ico('time')}</span>`);
  return marks.join('');
}

export function contactListHtml(s: GameState, list: Faction[], selected: number): string {
  return list.map((f) => {
    const def = FACTIONS[f.defId];
    const isKnown = known(s, f);
    const rel = relationLabel(s, f);
    const role = worldRole(s, f.id);
    return `<button class="contact-entry${f.id === selected ? ' on' : ''}${isKnown ? '' : ' unknown'}${f.alive ? '' : ' fallen'}" data-act="contact-pick" data-f="${f.id}" data-def="${f.defId}" style="--contact:${fdef(s, f.id).css}">
      ${emblem(s, f)}<span class="ce-tx"><b>${esc(isKnown || !role ? f.name : def.short)}</b><small>${!f.alive ? 'siedziba upadła' : isKnown ? (role ? ROLE[role] : s.network?.humans.includes(f.id) ? 'gracz' : 'cywilizacja') : 'nieodkryta siedziba'}</small></span>
      <span class="ce-state">${isKnown && f.alive ? chip(rel.text, rel.tone) : ''}${liveMarks(s, f)}</span></button>`;
  }).join('');
}

/** karta społeczności świata (rola z ai.mode); null dla dawnych cywilizacji i graczy */
export function worldContactCard(ctx: UiCtx, s: GameState, f: Faction): string | null {
  const def = FACTIONS[f.defId];
  const role = worldRole(s, f.id);
  if (!role) return null;
  if (!hasContact(s, 0, f.id)) return `<article class="contact-card contact-unknown" style="--contact:${def.css}"><header>${emblem(s, f, true)}<div><small class="label">Nieodkryta siedziba</small><h2 class="title">${esc(def.short)}</h2></div></header><p>Odszukaj ich siedzibę zwiadowcą. Dopiero wtedy poznasz warunki kontaktu.</p><p class="hint">${esc(ROLE[role] ? `Znani z: ${ROLE[role]}.` : '')}</p></article>`;
  const portrait = ctx.portraitKey(f.id);
  const rel = factionRelation(s, 0, f.id);
  const status = relationLabel(s, f);
  const btn = (action: ContactAction, label: string, dest?: number) => {
    const error = contactError(s, f.id, action, dest);
    return `<div class="offer-act"><button class="btn ${error ? 'dis' : 'btn-primary'}" data-act="contact" data-f="${f.id}" data-k="${action}" ${dest === undefined ? '' : `data-dest="${dest}"`} ${error ? 'disabled' : ''} data-tip="${esc(error ?? label)}">${esc(label)}</button>${error ? `<small class="contact-reason">${esc(error)}</small>` : ''}</div>`;
  };
  const towns = s.settlements.filter((st) => st.faction === 0);
  let terms = storyContactTerms(s, f, btn);
  if (!terms && role === 'raider') {
    const left = Math.max(f.truce[0] ?? 0, s.factions[0].truce[f.id] ?? 0) - s.time;
    const herds = (s.deliveries ?? []).filter((d) => d.customer === 0 && d.supplier === f.id && d.cargo === 'mounts').slice(-2);
    const mounts = orcMountsOffer(s, f, btn);
    terms = {
      law: { title: 'Bębny przed najazdem', text: 'Ostrzeżenie przychodzi 45 sekund przed wymarszem. Łupieżcy kradną zapasy i wracają do obozu; nie zakładają nowych osad.', alert: '' },
      offers: [
        { title: 'Okup i rozejm', icon: 'time', cost: RANSOM_COST, gives: '6 minut rozejmu: obóz nie wyrusza na twoje osady.', active: left > 0 ? `Rozejm: ${formatTime(left)}` : '', actions: left > 0 ? '' : btn('ransom', 'Uzgodnij okup') },
        ...(mounts ? [mounts] : []),
      ],
      moving: herds.map((d) => `<p class="contact-shipment ${d.status}">${shipState(d.status, d.status === 'travelling' ? 'W drodze' : d.status === 'delivered' ? 'Dostarczono' : 'Stado utracone')} · ${esc(s.settlements.find((st) => st.id === d.settlementId)?.name ?? 'dawna osada')} · ${d.amount} bladorogi</p>`),
    };
  } else if (!terms) {
    const until = (f.flags['charter.0'] ?? 0) - s.time;
    const deliveries = (s.deliveries ?? []).filter((d) => d.customer === 0 && d.supplier === f.id).slice(-3);
    const needCharter = '<p class="hint">Najpierw przymierze kupieckie.</p>';
    terms = {
      offers: [
        { title: 'Przymierze kupieckie', icon: 'scroll', cost: CHARTER_COST, gives: '10 minut współpracy i dostęp do transportów klanu.', active: until > 0 ? `Przymierze: ${formatTime(until)}` : '', actions: until > 0 ? '' : btn('charter', 'Zawrzyj przymierze') },
        { title: 'Dostawa materiałów', icon: 'cart', cost: DELIVERY_COST, gives: `${DELIVERY_AMOUNT} materiałów z zapasów klanu, fizycznym wozem do wybranej osady.`, actions: until > 0 ? towns.map((st) => btn('delivery', st.name, st.id)).join('') : needCharter },
        ...(supplyOn(s) ? [{ title: 'Dostawa bursztynu', icon: 'amber' as IconName, cost: AMBER.merchantCost, gives: `${AMBER.batch} bursztynu do rdzeni ${coreMachineName(s).gen}. Jedna partia co ${AMBER.merchantCooldown / 60} minut; wóz można zniszczyć.`, actions: until > 0 ? towns.map((st) => btn('amber_delivery', st.name, st.id)).join('') : needCharter }] : []),
      ],
      moving: deliveries.map((d) => `<p class="contact-shipment ${d.status}">${shipState(d.status, d.status === 'preparing' ? 'Wydobycie' : d.status === 'travelling' ? 'W drodze' : d.status === 'delivered' ? 'Dostarczono' : 'Transport utracony')} · ${esc(s.settlements.find((st) => st.id === d.settlementId)?.name ?? 'dawna osada')} · ${d.amount} ${d.cargo === 'amber' ? 'bursztynu' : 'materiałów'}</p>`),
    };
  }
  const actions = termsHtml(s, terms);
  const war = rel !== 'war'
    ? `<button class="btn btn-danger btn-s" data-act="diplo" data-f="${f.id}" data-k="war" data-tip="Wypowiedz wojnę\nZerwanie umów; społeczność to zapamięta.">Wypowiedz wojnę</button>`
    : def.ai?.mode === 'merchant' ? `<button class="btn btn-s" data-act="diplo" data-f="${f.id}" data-k="truce">Zaproponuj rozejm</button><button class="btn btn-s" data-act="diplo" data-f="${f.id}" data-k="food" data-tip="80 żywności. Odbudowuje nastawienie klanu po konflikcie.">Dar pojednania · 80 żyw.</button>` : '';
  return `<article class="contact-card" style="--contact:${def.css}">
    <header>${portrait ? `<div class="cc-portrait">${ctx.sprite(portrait, 30)}</div>` : emblem(s, f, true)}<div><small class="label">${HOMELAND[role] ?? ''}</small><h2 class="title">${esc(f.name)}</h2><div class="cc-chips">${chip(status.text, status.tone)}${chip(ROLE[role] ?? '', '')}</div></div></header>
    <p class="desc">${esc(def.desc)}</p>
    ${f.alive ? `${actions}<footer>${war}</footer>` : '<p class="note bad">Siedziba upadła. Umowy są niedostępne.</p>'}</article>`;
}

/** dawne cywilizacje SI i inni gracze: relacja, nastawienie, siła i klasyczna dyplomacja */
export function legacyContactCard(ctx: UiCtx, s: GameState, f: Faction): string {
  const def = fdef(s, f.id);
  if (!f.alive) return `<article class="contact-card" style="--contact:${def.css}"><header>${emblem(s, f, true)}<div><h2 class="title">${esc(def.name)}</h2></div></header><p class="note bad">Ta cywilizacja przestała istnieć.</p></article>`;
  const isKnown = known(s, f);
  const rel = relation(s, 0, f.id);
  const relTxt = rel === 'peace' ? chip('pokój', 'good') : rel === 'truce' ? chip(`rozejm ${formatTime(Math.max(f.truce[0] ?? 0, s.factions[0].truce[f.id] ?? 0) - s.time)}`, 'mist') : chip('wojna', 'bad');
  const op = opinion(s, f.id, 0);
  const ratio = (power(s, f.id) + 1) / (power(s, 0) + 1);
  const strength = s.network?.strength[f.id] ?? (!isKnown ? 'nieznana' : ratio > 1.6 ? 'znacznie większa od twojej' : ratio > 1.15 ? 'większa od twojej' : ratio > 0.85 ? 'podobna do twojej' : ratio > 0.55 ? 'mniejsza od twojej' : 'znacznie mniejsza od twojej');
  const others = s.network ? '' : s.factions.filter((o) => o.ai && o.id !== f.id && o.alive).map((o) => `${o.name}: ${relation(s, f.id, o.id) === 'war' ? 'wojna' : 'rozejm'}`).join(', ');
  const talk = canTalk(s, f.id);
  const btn = (k: string, label: string, title: string) => `<button class="btn btn-s" data-act="diplo" data-f="${f.id}" data-k="${k}" data-tip="${esc(title)}">${label}</button>`;
  const actions = !isKnown ? '<p class="hint">Odkryj ich osadę, aby nawiązać kontakt.</p>' : !talk
    ? '<p class="hint">Grzybnia nie rozumie słów. Może istnieje inny sposób, by się z nią porozumieć.</p>'
    : `<div class="contact-terms"><b>Rozmowy</b><div class="row">
        ${rel === 'war' ? btn('truce', 'Zaproponuj rozejm', 'Przyjmą, jeśli są nastawieni życzliwie albo boją się twojej siły.') : ''}
        ${rel === 'truce' ? btn('peace', 'Zaproponuj pokój', 'Trwały pokój. Wymaga dobrego nastawienia.') : ''}
        ${rel !== 'war' ? `<button class="btn btn-s btn-danger" data-act="diplo" data-f="${f.id}" data-k="war" data-tip="${esc('Złamanie słowa zapamiętają wszyscy.')}">Wypowiedz wojnę</button>` : btn('tribute', 'Zażądaj trybutu', 'Zapłacą tylko, jeśli naprawdę się ciebie boją.')}
      </div><b>Dary</b><div class="row">${GIFTS.map((g) => btn(g.id, `Dar: ${g.label}`, 'Poprawia nastawienie. Kolejne dary w krótkim czasie cieszą mniej.')).join('')}</div></div>`;
  const portrait = ctx.portraitKey(f.id);
  return `<article class="contact-card" style="--contact:${def.css}"><header>${portrait ? `<div class="cc-portrait">${ctx.sprite(portrait, 30)}</div>` : emblem(s, f, true)}<div><small class="label">${s.network?.humans.includes(f.id) ? 'Gracz' : 'Cywilizacja'}</small><h2 class="title">${esc(def.name)}</h2><div class="cc-chips">${relTxt}</div></div></header>
    <dl class="kv"><dt>Nastawienie</dt><dd>${opinionWord(op)}${meter((op + 100) / 200, 'lantern', true)}</dd><dt>Siła</dt><dd>${strength}</dd>${others ? `<dt>Z innymi</dt><dd>${esc(others)}</dd>` : ''}</dl>${actions}</article>`;
}
