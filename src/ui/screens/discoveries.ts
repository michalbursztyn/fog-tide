// Odkrycia jako atlas Esencji: zapisane karty pogrupowane według dziedziny, z rzeczywistą oprawą
// tego, co otwierają. Układ odpowiada mechanice: badania nie mają drzewka, a zależności to Esencja,
// kultura, poziom osady potrzebny budowli oraz wiedza zdobywana w świecie. Rytuały gracza tylko w dawnych zapisach (UI-04).
import { discoveryText, trainableFor } from '../../sim/siege';
import { BUILDINGS } from '../../content/buildings';
import { DISCOVERIES, DISCOVERY_ORDER, type DiscoveryDef } from '../../content/discoveries';
import { RITUALS, RITUAL_ORDER } from '../../content/rituals';
import { UNITS } from '../../content/units';
import { researchError } from '../../sim/commands';
import { ritualCost, ritualError } from '../../sim/rituals';
import type { GameState } from '../../sim/types';
import { derived, discoveryFits, LEVELS, raceOf, unitName, buildingName } from '../../sim/world';
import type { UiCtx } from '../context';
import { cost, esc, ico, num, rate, type IconName } from '../kit/html';

type Domain = 'economy' | 'mist' | 'war' | 'defense' | 'secret';
const DOMAINS: { id: Domain; name: string; icon: IconName; lead: string }[] = [
  { id: 'economy', name: 'Gospodarka i Esencja', icon: 'field', lead: 'Plony, przetwarzanie i źródła Esencji.' },
  { id: 'mist', name: 'Mgła i przypływ', icon: 'mist', lead: 'Przewidywanie przypływu i ochrona przed zalaniem.' },
  { id: 'war', name: 'Wojsko i zaplecze', icon: 'swords', lead: 'Zaplecze Koszar otwiera specjalne wojsko w jednej osadzie.' },
  { id: 'defense', name: 'Obrona osad', icon: 'tower', lead: 'Garnizony i wieże.' },
  { id: 'secret', name: 'Wiedza ze świata', icon: 'eye', lead: 'Odsłaniają ją miejsca, istoty i trofea, nie sama Esencja.' },
];

const opensBuildings = (s: GameState, id: string) => Object.values(BUILDINGS).filter((b) => b.buildable && b.requires === id && (!b.cultures || b.cultures.includes(s.factions[0].defId)));
const opensUnits = (s: GameState, id: string) => trainableFor(s, 0).filter((t) => UNITS[t].requires === id);

function domainOf(s: GameState, d: DiscoveryDef): Domain {
  if (d.hidden || d.needsFlag || d.relic) return 'secret';
  const e = d.effects;
  if (e.garrisonMult || e.towerDmgMult) return 'defense';
  if (e.unitDmgMult || opensUnits(s, d.id).length || opensBuildings(s, d.id).some((b) => b.facility)) return 'war';
  if (e.tideForecast || opensBuildings(s, d.id).some((b) => !b.yield && !b.convert)) return 'mist';
  return 'economy';
}

/** ilustracja: budowla albo jednostka, którą odkrycie otwiera; inaczej znak dziedziny */
function picture(ctx: UiCtx, s: GameState, d: DiscoveryDef, domain: Domain): string {
  const b = opensBuildings(s, d.id)[0];
  if (b) return ctx.sprite(ctx.buildingKey(b.id), 22);
  const u = opensUnits(s, d.id)[0];
  if (u) return ctx.sprite(ctx.unitKey(u), 20);
  const icon: IconName = d.effects.essMult ? 'ess' : d.effects.siltFarmMult ? 'field' : d.effects.tideForecast ? 'mist' : d.effects.unitDmgMult ? 'sword' : d.effects.garrisonMult ? 'shield' : DOMAINS.find((x) => x.id === domain)!.icon;
  return `<span class="ico ico-xl ico-${icon}"></span>`;
}

function card(ctx: UiCtx, s: GameState, id: string): string {
  const f = s.factions[0];
  const d = DISCOVERIES[id];
  const done = f.discoveries.includes(id);
  const domain = domainOf(s, d);
  if (d.hidden && !done && !(d.needsFlag && f.flags[d.needsFlag]))
    return `<article class="disc unknown f-paper"><div class="disc-pic"><span class="ico ico-xl ico-mist"></span></div><div class="disc-body"><h4 class="title">Nieznana wiedza</h4><p>Może ją odsłonić coś, co znajdziesz w świecie.</p></div></article>`;
  const err = done ? null : researchError(s, id);
  const units = opensUnits(s, id);
  const builds = opensBuildings(s, id);
  const opens = [
    ...builds.map((b) => `<span class="open" data-tip="${esc(`${buildingName(s, 0, b.id)}\n${b.role}${b.minLevel ? `\nStawiana w osadzie od poziomu ${LEVELS[b.minLevel - 1].name}.` : ''}${b.facility ? '\nZaplecze Koszar: otwiera szkolenie w tej osadzie.' : ''}`)}">${ctx.sprite(ctx.buildingKey(b.id), 12)}${esc(buildingName(s, 0, b.id))}</span>`),
    ...units.map((u) => `<span class="open" data-tip="${esc(`${unitName(s, 0, u)}\n${UNITS[u].desc}`)}">${ctx.sprite(ctx.unitKey(u), 12)}${esc(unitName(s, 0, u))}</span>`),
  ].join('');
  const needs: string[] = [];
  for (const b of builds) if (b.minLevel) needs.push(`${buildingName(s, 0, b.id)} od poziomu ${LEVELS[b.minLevel - 1].name}`);
  if (d.needsFlag) needs.push('wiedza odnaleziona w świecie');
  const lack = !done && f.res.ess < d.cost;
  const action = done
    ? `<span class="stamp">${ico('check')}Odkryte</span>`
    : d.relic
      ? '<span class="stamp relic">Trofeum</span>'
      : `<button class="btn ${err ? 'dis' : 'btn-primary'}" ${err ? 'disabled' : ''} data-act="research" data-id="${id}"${err ? ` data-tip="${esc(err)}"` : ''}>Zbadaj${cost({ ess: d.cost }, f.res)}</button>${err && !lack ? `<small class="why">${esc(err)}</small>` : ''}`;
  return `<article class="disc f-paper${done ? ' done' : ''}${d.relic ? ' relic' : ''}${!done && !err ? ' ready' : ''}" data-disc="${id}">
    <div class="disc-pic">${picture(ctx, s, d, domain)}</div>
    <div class="disc-body"><h4 class="title">${esc(discoveryText(s, id).name)}</h4><p>${esc(discoveryText(s, id).desc)}</p>
      ${opens ? `<div class="opens"><span class="label">Otwiera</span>${opens}</div>` : ''}
      ${needs.length ? `<div class="needs">${ico('lock')}${esc(needs.join(' · '))}</div>` : ''}
      <div class="disc-act">${action}</div></div></article>`;
}

/** HTML całego okna; stała struktura pozwala aktualizować dane bez gubienia przewinięcia i fokusu */
export function discoveriesHtml(ctx: UiCtx, s: GameState): string {
  const f = s.factions[0];
  const ids = DISCOVERY_ORDER.filter((id) => discoveryFits(s, 0, id) && (!DISCOVERIES[id].relic || f.discoveries.includes(id)));
  const affordable = ids.filter((id) => !researchError(s, id)).length;
  const known = ids.filter((id) => f.discoveries.includes(id)).length;
  const r = derived(s).rates[0] ?? { ess: 0 };
  const sections = DOMAINS.map((dm) => {
    const list = ids.filter((id) => domainOf(s, DISCOVERIES[id]) === dm.id);
    if (!list.length) return '';
    return `<section class="disc-domain" data-domain="${dm.id}"><header>${ico(dm.icon, 'ico-l')}<div><h3 class="title">${dm.name}</h3><p>${dm.lead}</p></div><span class="num muted">${list.filter((id) => f.discoveries.includes(id)).length}/${list.length}</span></header><div class="discs">${list.map((id) => card(ctx, s, id)).join('')}</div></section>`;
  }).join('');
  return `<div class="modal f-panel f-brass screen-disc">
    <header class="screen-head"><div class="sh-title">${ico('discoveries', 'ico-l')}<div><h1 class="title">Odkrycia</h1><p class="sub">Atlas Esencji · ${known} z ${ids.length} poznanych</p></div></div>
      <div class="ess-pool" data-tip="${esc('Esencja\nWaluta wiedzy. Zdobywasz ją ze Skraplaczy, Pracowni i miejsc mocy. Niewydana nic nie daje.')}">${ico('ess', 'ico-l')}<span class="px-l">${Math.floor(f.res.ess)}</span><small class="${r.ess < 0 ? 'warn' : 'ok'}">${rate(r.ess)}/s</small><span class="chip ess">w zasięgu: ${num(affordable)}</span></div>
      <button class="btn btn-icon close" data-act="close" data-tip="Zamknij (Esc)" aria-label="Zamknij">${ico('cross')}</button></header>
    <div class="screen-body">${sections}${legacyRites(s)}</div>
    <footer class="screen-foot"><span class="hint">Badanie działa w całym państwie. Zaplecze Koszar otwiera specjalne wojsko w osadzie, która je postawi.</span><button class="btn" data-act="close">Zamknij</button></footer>
  </div>`;
}

/** Rytuały Mgły gracza zostają tylko w zapisach sprzed UI-04; skromna lista bez nowej oprawy */
function legacyRites(s: GameState): string {
  if (s.flags.retiredRites === 1) return '';
  const f = s.factions[0];
  const rites = RITUAL_ORDER.filter((id) => !RITUALS[id].cultures || RITUALS[id].cultures!.includes(f.defId)).map((id) => {
    const r = RITUALS[id];
    const err = ritualError(s, 0, id, r.target === 'none' ? undefined : -1, -1);
    const blocking = err && !/Wskaż|zbadaj/.test(err) ? err : null;
    const look = id === 'lanterns' ? raceOf(s, 0)?.lanternRite : undefined;
    return `<div class="rite rowi"><span class="ico ico-mist"></span><span><b>${esc(r.name)}</b> <small class="muted">${esc(r.desc)}${look ? ` ${esc(look)}` : ''}</small></span><button class="btn btn-s ${blocking ? 'dis' : ''}" ${blocking ? 'disabled' : ''} data-act="ritual" data-id="${id}" data-tip="${esc(blocking ?? (r.target === 'none' ? '' : 'Potem wskaż miejsce na mapie'))}">${r.target === 'none' ? 'Odpraw' : 'Wybierz cel'}${cost({ ess: ritualCost(s, 0, id) }, f.res)}</button></div>`;
  }).join('');
  return `<section class="disc-domain legacy"><header>${ico('mist', 'ico-l')}<div><h3 class="title rites-title">Rytuały Mgły</h3><p>Zapis sprzed zmiany zasad: rytuały gracza pozostają tylko w dawnych światach. Nowe partie ich nie mają.</p></div></header><div class="rows">${rites}</div></section>`;
}
