// Hodowla wierzchowców w istniejących panelach (sim/herds): skąd zdobyć bladorogi, ile ich jest gotowych,
// ujeżdżanych, młodych, w drodze i w szkoleniu, czego brakuje do rozrodu albo jeźdźca i co daje kolejny etap.
// Bez nowych okien: wiersze i karty w panelu Stajni, pastwiska, osady, stada w drodze i kontaktu z Orkami.
// Liczy to samo co symulacja (sim/herds-rules.ts, sim/herds.ts), więc w multiplayerze mówi to, co zrobi serwer.
import { HERDS, STABLE_TIERS, STUD } from '../content/herds';
import { captureBatch, captureError, captureOrders, orcMountsError } from '../sim/herds';
import { animalsWord, breedingOn, forwardingOn, mountsFree, mountsRules, penCap, penIncoming, penOf, penQueued, penRoom, penUsed, stableOf, stableTier, staffed } from '../sim/herds-rules';
import { holderOf } from '../sim/resonance';
import { exploredFor } from '../sim/player';
import type { Building, Delivery, Faction, GameState, Settlement, Site, Unit } from '../sim/types';
import { dist, formatTime } from '../sim/world';

import { button, esc, kv } from './kit/html';
import type { Offer } from './contacts';
const town = (s: GameState, id: number) => s.settlements.find((st) => st.id === id);
const ownStables = (s: GameState) => s.buildings.filter((b) => b.type === 'stables' && b.faction === 0 && b.progress >= 1);
const stableLabel = (s: GameState, b: Building) => `Stajnie · ${town(s, b.settlementId)?.name ?? '?'}`;

/** Nawigacja tylko do pastwisk obecnych w odkrytym widoku gracza. */
function pastureLinks(s: GameState, b: Building): string {
  const known = exploredFor(s, 0);
  const sites = s.sites.filter((site) => site.type === 'pasture' && known[site.y * s.map.w + site.x])
    .sort((a, c) => Number(holderOf(c) === 0) - Number(holderOf(a) === 0) || dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y));
  if (!sites.length) return '<p class="hint">Odkryj Pastwisko Bladorogów na mapie. Zwierzęta odławia się przyciskiem w panelu pastwiska; atak jest polowaniem i ich nie oswaja.</p>';
  return `<div class="row">${sites.slice(0, 3).map((site) => button({ act: 'site-select', size: 's', label: `${holderOf(site) === 0 ? 'Twoje' : 'Odkryte'} pastwisko · ${Math.round(dist(b.x, b.y, site.x, site.y))} pól`, data: { id: site.id }, tip: 'Otwórz panel pastwiska\nPrzejmij miejsce, a potem wybierz Odłów. Atak na zwierzę jest polowaniem, nie odłowem.' })).join('')}</div>`;
}

/** krótki stan wybiegu: gotowe, para, ujeżdżane, młode, w drodze i w szkoleniu */
export function penLine(s: GameState, b: Building): string {
  const p = penOf(b);
  const parts: string[] = [];
  const pair = breedingOn(s, b) ? Math.min(p.ready, HERDS.pair) : 0;
  const free = p.ready - pair;
  parts.push(`${free} gotowe pod siodło`);
  if (pair) parts.push(`${pair} para rozpłodowa`);
  if (p.prep.length) parts.push(`${p.prep.length} w ujeżdżaniu`);
  if (p.young.length) parts.push(`${p.young.length} młode`);
  if (p.breed !== undefined) parts.push('poród w toku');
  const coming = penIncoming(s, b);
  if (coming) parts.push(`${coming} w drodze`);
  const queued = penQueued(s, b);
  if (queued) parts.push(`${queued} w szkoleniu`);
  return parts.join(' · ');
}

/** status rozrodu: co trwa albo czego brakuje */
function breedLine(s: GameState, b: Building): string {
  const tier = stableTier(s, b);
  const p = penOf(b);
  if (tier < 2) return '';
  if (p.hold) return '<span class="muted">wstrzymany</span>';
  if (p.breed !== undefined) return `młode za ${formatTime(Math.max(0, p.breed - s.time))}`;
  const need: string[] = [];
  if (p.ready < HERDS.pair) need.push(`para gotowych bladorogów (${p.ready}/${HERDS.pair})`);
  if (penRoom(s, b) < 1) need.push('wolne miejsce na wybiegu');
  if (s.factions[0].res.food < HERDS.breedFood) need.push(`${HERDS.breedFood} żywności`);
  if (!staffed(b)) need.push('stajenni (wolni mieszkańcy)');
  return need.length ? `<span class="warn">brakuje: ${esc(need.join(', '))}</span>` : 'zaraz ruszy';
}

/** wiersze panelu własnych Stajni */
export function stableRows(s: GameState, b: Building): string {
  if (b.type !== 'stables' || !mountsRules(s, b.faction)) return '';
  if (b.faction !== 0) {
    const n = penOf(b).ready;
    return kv('Wybieg', n ? animalsWord(n) : 'pusty', 'mount');
  }
  const tier = stableTier(s, b);
  let out = kv('Wybieg', `${penUsed(s, b)} / ${penCap(s, b)} miejsc<br><small class="muted">${esc(penLine(s, b))}</small>`, 'mount');
  out += kv('Jeźdźcy', mountsFree(s, b) ? `<span class="ok">${mountsFree(s, b)} ${mountsFree(s, b) === 1 ? 'wierzchowiec gotowy' : 'wierzchowce gotowe'}</span>` : '<span class="warn">brak gotowego wierzchowca</span>');
  if (tier >= 2) out += kv('Rozród', breedLine(s, b));
  if (tier >= 3) {
    const out2 = (s.deliveries ?? []).filter((d) => d.cargo === 'mounts' && d.origin === 'stud' && d.fromId === b.id && d.status === 'travelling');
    out += kv('Zaopatrzenie', penOf(b).keep ? '<span class="muted">wstrzymane</span>' : out2.length ? `stado w drodze do ${esc(town(s, out2[0].settlementId)?.name ?? '?')}` : `rozsyła, gdy w innych Stajniach jest mniej niż ${HERDS.forward.below} gotowe`, 'cart');
  }
  const eat = (penOf(b).ready + penOf(b).prep.length + penOf(b).young.length) * HERDS.upkeep * 60;
  out += kv('Utrzymanie', `${eat.toFixed(1).replace('.', ',')} żywności na minutę (${(HERDS.upkeep * 60).toFixed(1).replace('.', ',')} za zwierzę)`, 'food');
  return out;
}

/** przełączniki rozrodu i rozsyłania oraz skąd zdobyć zwierzęta */
export function stableBlock(s: GameState, b: Building): string {
  if (b.type !== 'stables' || b.faction !== 0 || !mountsRules(s, 0) || b.progress < 1) return '';
  const tier = stableTier(s, b);
  const p = penOf(b);
  let out = `<div class="supply-card herd-card"><b>Od pastwiska do jeźdźca</b><p>1. Przejmij Pastwisko Bladorogów. 2. W jego panelu wybierz <strong>Odłów → te Stajnie</strong>. 3. Poczekaj na stado i ${HERDS.breakIn} s ujeżdżania. 4. Zleć szkolenie jeźdźca w osadzie tych Stajni.</p>${pastureLinks(s, b)}</div>`;
  if (tier >= 2) out += `<div class="row">${button({ act: 'herd', size: 's', on: breedingOn(s, b), label: `Rozród: ${breedingOn(s, b) ? 'trwa' : 'wstrzymany'}`, data: { op: 'breed', id: b.id, v: breedingOn(s, b) ? 0 : 1 }, tip: `Rozród\nPara gotowych bladorogów zostaje na wybiegu i co ${HERDS.breedEvery[tier - 1]} s daje młode za ${HERDS.breedFood} żywności, gdy jest wolne miejsce. Młode dorasta do siodła w ${HERDS.mature} s. Wyłączony rozród oddaje parę pod siodło.` })}${tier >= 3 ? button({ act: 'herd', size: 's', on: forwardingOn(s, b), label: `Rozsyłanie: ${forwardingOn(s, b) ? 'tak' : 'nie'}`, data: { op: 'forward', id: b.id, v: forwardingOn(s, b) ? 0 : 1 }, tip: `Zaopatrzenie jazdy\nGdy Dwór ma nadwyżkę gotowych wierzchowców (poza parą i jednym zapasowym), stajenni przeprowadzają do ${HERDS.forward.batch} sztuk do najbliższych Stajni innej osady, w których gotowych jest mniej niż ${HERDS.forward.below}.` }) : ''}</div>`;
  const st = town(s, b.settlementId);
  if (tier === 1) {
    const next = STABLE_TIERS[0];
    out += st?.spec === STUD
      ? ''
      : `<p class="hint">Rozród i większy wybieg ma tylko Stadnina: Gród o tej specjalizacji rozbuduje Stajnie w ${esc(next.name)}, a Warownia w ${esc(STABLE_TIERS[1].name)}.</p>`;
  }
  if (!p.ready && !p.prep.length && !p.young.length && !penIncoming(s, b))
    out += `<p class="hint">Skąd bladorogi: obejmij Pastwisko Bladorogów i zleć odłów w jego panelu, kup ujeżdżone stado u Orków w czasie rozejmu${ownStables(s).some((o) => stableTier(s, o) >= 3) ? ' albo poczekaj na stado z Dworu Stadniny' : ''}. Nowe Stajnie stoją puste.</p>`;
  return out;
}

/** dopiski do dymka Stajni na pasku budowy */
export function stableCardLines(s: GameState): string[] {
  if (!mountsRules(s, 0)) return [];
  return [`<div class="kv2"><span>Wybieg</span><span>${HERDS.pen.join(' / ')} miejsc: Stajnie, Stajnie Hodowlane, Dwór Stadniny</span></div>`,
    '<div class="need-line">Każdy jeździec zużywa ujeżdżonego bladoroga z tych Stajni. Nowe Stajnie stoją puste: zwierzęta przeprowadza się z pastwiska albo kupuje u Orków.</div>'];
}

/** krótki znacznik wybiegu na karcie zaplecza w panelu osady */
export function stableChip(s: GameState, st: Settlement): string {
  const b = stableOf(s, st);
  if (!b || !mountsRules(s, 0)) return '';
  return ` <span class="${mountsFree(s, b) ? 'ok' : 'warn'}">· ${mountsFree(s, b)} gotowe, wybieg ${penUsed(s, b)}/${penCap(s, b)}</span>`;
}

function deliveryText(s: GameState, d: Delivery): string {
  const to = esc(town(s, d.settlementId)?.name ?? 'utracona osada');
  const from = d.origin === 'orcs' ? 'od Orków' : d.origin === 'stud' ? 'z Dworu Stadniny' : 'z pastwiska';
  if (d.status === 'preparing') return `Odłów · ${animalsWord(d.amount)} · ${s.time >= (d.readyAt ?? s.time) ? 'czeka na wolny wyjazd' : `rusza za ${formatTime(Math.max(0, (d.readyAt ?? s.time) - s.time))}`} → ${to}`;
  if (d.status === 'travelling') return `${d.waitFrom !== undefined ? 'Stado czeka na miejsce w Stajniach' : 'Stado w drodze'} ${from} · ${animalsWord(d.amount)} → ${to}`;
  if (d.status === 'delivered') return `Dotarło ${from} · ${animalsWord(d.amount)} → ${to}`;
  return `Stado utracone · ${animalsWord(d.amount)}`;
}

/** karta osady: wierzchowce całego państwa i stada w drodze */
export function mountsSummary(s: GameState): string {
  if (!mountsRules(s, 0)) return '';
  const stables = ownStables(s);
  const orders = (s.deliveries ?? []).filter((d) => d.cargo === 'mounts' && d.customer === 0 && (d.status === 'preparing' || d.status === 'travelling' || s.time - (d.endedAt ?? 0) < 60));
  if (!stables.length && !orders.length) return '';
  let ready = 0, prep = 0, cap = 0;
  for (const b of stables) { ready += mountsFree(s, b); prep += penOf(b).prep.length + penOf(b).young.length; cap += penCap(s, b); }
  return `<div class="supply-card herd-card"><b>Wierzchowce · zaopatrzenie jazdy</b><p>Gotowe pod siodło <strong>${ready}</strong> · w przygotowaniu ${prep} · w drodze ${orders.filter((d) => d.status !== 'delivered' && d.status !== 'lost').reduce((n, d) => n + d.amount, 0)} · wybiegi ${stables.reduce((n, b) => n + penUsed(s, b), 0)}/${cap}</p>
    ${orders.slice(-3).map((d) => `<p class="supply-status">${deliveryText(s, d)}</p>`).join('')}
    <p class="hint">Jeździec zużywa ujeżdżonego bladoroga ze Stajni swojej osady. Źródła: odłów z pastwiska, Orkowie w czasie rozejmu, rozród w Stadninie.</p></div>`;
}

/** panel pastwiska: odłów do wybranych Stajni i stały odłów */
export function pastureCapture(s: GameState, site: Site): string {
  if (site.type !== 'pasture' || !mountsRules(s, 0)) return '';
  const stables = ownStables(s).sort((a, b) => Number(penRoom(s, a) < 1) - Number(penRoom(s, b) < 1) || dist(a.x, a.y, site.x, site.y) - dist(b.x, b.y, site.x, site.y));
  const orders = captureOrders(s, 0);
  const standing = orders.find((o) => o.siteId === site.id);
  const active = (s.deliveries ?? []).filter((d) => d.cargo === 'mounts' && d.customer === 0 && d.sourceSiteId === site.id && d.status === 'preparing');
  if (!stables.length) return `<div class="supply-card herd-card"><b>Odłów bladorogów · wierzchowce dla jazdy</b><p><strong>Atak zabija zwierzę; nie służy do odłowu.</strong> Przejmij pastwisko, odkryj Jeździectwo i ukończ Stajnie przy Koszarach. Tutaj wybierzesz Stajnie odbioru. Odłowione zwierzęta zostaną do nich przeprowadzone i ujeżdżone.</p></div>`;
  const button = (b: Building) => {
    const err = captureError(s, 0, site.id, b.id);
    const n = err ? 0 : captureBatch(s, site, b);
    return `<div class="supply-destination"><button class="btn ${err ? 'dis' : 'btn-primary'}" data-act="herd" data-op="capture" data-site="${site.id}" data-stable="${b.id}" ${err ? 'disabled' : ''}>Odłów ${n ? `${n} ` : ''}→ ${esc(stableLabel(s, b))}</button>
      <button class="btn btn-s ${standing?.stableId === b.id ? 'on' : ''}" data-act="herd" data-op="standing" data-site="${site.id}" data-stable="${standing?.stableId === b.id ? '' : b.id}" data-tip="${esc('Stały odłów\nPastusi wracają po kolejne sztuki, gdy stado odrośnie, na wybiegu jest miejsce, a przy pastwisku spokojnie. Przy pastwisku zawsze zostaje para.')}">${standing?.stableId === b.id ? 'stały odłów: tak' : 'stały'}</button>
      <small>${esc(err ?? `Wybieg ${penUsed(s, b)}/${penCap(s, b)}`)}</small></div>`;
  };
  const head = holderOf(site) === 0 ? '' : '<p class="hint warn">Najpierw obejmij pastwisko wojskiem albo granicą osady.</p>';
  const recent = (s.deliveries ?? []).filter((d) => d.cargo === 'mounts' && d.customer === 0 && d.sourceSiteId === site.id && (d.status === 'travelling' || d.status === 'delivered' && s.time - (d.endedAt ?? 0) < 90)).slice(-2);
  return `<div class="supply-card herd-card"><b>Odłów bladorogów · wierzchowce dla jazdy</b><p><strong>Nie atakuj stada, jeśli chcesz jeźdźców.</strong> Wybierz Stajnie odbioru poniżej. ${HERDS.capture.cost.food} żywności → do ${HERDS.capture.batch} zwierząt; para zostaje na pastwisku.</p>${head}
    ${button(stables[0])}${stables.length > 1 ? `<details><summary>Inne Stajnie</summary>${stables.slice(1).map(button).join('')}</details>` : ''}
    ${[...active, ...recent].map((d) => `<p class="supply-status">${deliveryText(s, d)}</p>`).join('')}
    <p class="hint">Pastusi zaganiają stado przez ${HERDS.capture.time} s; potem prowadzą je do Stajni. Po dotarciu ujeżdżanie trwa ${HERDS.breakIn} s. Dopiero gotowy wierzchowiec pozwala szkolić jeźdźca w osadzie odbioru.</p>
    ${standing ? `<p class="hint">Stały odłów do: ${esc(stableLabel(s, stables.find((b) => b.id === standing.stableId) ?? stables[0]))}${(() => { const e = captureError(s, 0, site.id, standing.stableId); return e ? ` · czeka: ${esc(e)}` : ''; })()}</p>` : ''}</div>`;
}

/** Zaznaczenie samego zwierzęcia także prowadzi do właściwej, istniejącej akcji odłowu. */
export function animalCapture(s: GameState, u: Unit): string {
  if (u.type !== 'palehorn' || u.faction !== 3 || !mountsRules(s, 0)) return '';
  const site = s.sites.find((site) => site.id === u.wild?.home && site.type === 'pasture');
  if (!site || !exploredFor(s, 0)[site.y * s.map.w + site.x]) return '';
  return pastureCapture(s, site);
}

/** panel przeprowadzanego stada */
export function drivePanel(s: GameState, u: Unit): string {
  if (u.type !== 'herd_drive') return '';
  const d = (s.deliveries ?? []).find((x) => x.cargo === 'mounts' && x.unitId === u.id && x.customer === 0);
  return `<div class="supply-card herd-card"><b>Przeprowadzane stado</b><p>${animalsWord(u.herd ?? d?.amount ?? 0)}${d ? ` → ${esc(town(s, d.settlementId)?.name ?? 'Stajnie')}` : ''}. ${d?.origin === 'wild' ? 'Dzikie zwierzęta po dotarciu trzeba ujeżdżać.' : d ? 'Zwierzęta są już ujeżdżone.' : ''} Rozbite stado ucieka na najbliższe pastwisko. Zaznacz wojsko i kliknij stado prawym przyciskiem, aby je eskortować.</p></div>`;
}

/** kontakt z Orkami: ograniczona sprzedaż ujeżdżonych bladorogów w czasie rozejmu (karta oferty) */
export function orcMountsOffer(s: GameState, f: Faction, btn: (action: 'mounts', label: string, dest?: number) => string): Offer | null {
  if (f.defId !== 'orcs' || !mountsRules(s, 0)) return null;
  const towns = s.settlements.filter((st) => st.faction === 0 && stableOf(s, st));
  const stock = f.flags.herdStock ?? HERDS.orcs.stock;
  const err = towns[0] ? orcMountsError(s, 0, f.id, towns[0].id) : null;
  return { title: `Bladorogi z obozu · ${HERDS.orcs.batch} ujeżdżone`, icon: 'mount', cost: HERDS.orcs.cost,
    gives: `Poganiacz Orków przyprowadza stado do wybranych Stajni. Obóz ma teraz ${stock} na sprzedaż.`,
    note: `Tylko w czasie rozejmu, jedno stado co ${HERDS.orcs.cooldown / 60} min.`,
    actions: err && /rozejmu/.test(err) ? `<p class="hint">${esc(err)}</p>` : towns.length ? towns.map((st) => btn('mounts', `Stado → ${st.name}`, st.id)).join('') : '<p class="hint">Potrzebne własne Stajnie.</p>' };
}
