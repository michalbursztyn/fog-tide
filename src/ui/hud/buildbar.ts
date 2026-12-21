// Pasek budowy w grupach. Nowa budowla trafia do grupy z własności katalogu (zaplecze, umocnienie,
// centrum dzielnicy, produkcja), więc nie wymaga osobnej obsługi w interfejsie.
import { discoveryText } from '../../sim/siege';
import { BUILDINGS, cultureTerrainFor, type BuildingDef } from '../../content/buildings';
import { TERRAIN } from '../../content/terrain';
import { factionBuilding } from '../../sim/factions/buildings';
import { mountsOn } from '../../sim/herds-rules';
import { isMultiplayer } from '../../sim/player';
import type { GameState } from '../../sim/types';
import { buildingName, derived, housing } from '../../sim/world';
import { game } from '../../game';
import { buildingNeeds, freeWorkers } from '../advisor';
import { facilityCardLines } from '../settlement';
import { stableCardLines } from '../herds';
import { workCardLines } from '../works';
import type { UiCtx } from '../context';
import { cost, esc, ico, rate } from '../kit/html';
import { BUILD_GROUPS, buildGroup, buildItems, type BuildGroup } from './build-groups';
export { BUILD_GROUPS, buildGroup, buildItems, type BuildGroup };

const terrainRule = (s: GameState, d: BuildingDef) => cultureTerrainFor(d, s.factions[0].defId, s.factions[0].discoveries);
export const buildingDesc = (s: GameState, d: BuildingDef): string => (mountsOn(s) && d.mountsText?.desc) || (isMultiplayer(s) && d.mpDesc) || d.cultureText?.[s.factions[0].defId]?.desc || terrainRule(s, d)?.desc || d.desc;
export const buildingRole = (s: GameState, d: BuildingDef): string => (mountsOn(s) && d.mountsText?.role) || (isMultiplayer(s) && d.mpRole) || d.cultureText?.[s.factions[0].defId]?.role || d.role;

export class BuildBar {
  private group: BuildGroup = 'economy';
  private pinned = false;

  constructor(private ctx: UiCtx) {}

  /** wybór grupy z zakładki; tryb budowy przełącza grupę na właściwą budowli */
  pick(group: BuildGroup): void { this.group = group; this.pinned = true; }

  html(s: GameState): string {
    const f = s.factions[0];
    const items = buildItems(s);
    const needs = [...buildingNeeds(s)].sort((a, b) => b[1].weight - a[1].weight).slice(0, 2).map(([id]) => id);
    const groups = BUILD_GROUPS.filter((g) => items.some((id) => buildGroup(BUILDINGS[id]) === g.id));
    if (game.mode.kind === 'build' && !this.pinned) this.group = buildGroup(BUILDINGS[game.mode.type]);
    if (!groups.some((g) => g.id === this.group)) this.group = groups[0]?.id ?? 'economy';
    const tabs = groups.map((g) => {
      const need = items.some((id) => needs.includes(id) && buildGroup(BUILDINGS[id]) === g.id);
      return `<button class="tab${g.id === this.group ? ' on' : ''}${need ? ' need' : ''}" data-act="build-group" data-v="${g.id}" data-tip="${esc(g.name)}">${ico(g.icon)}<span class="nl">${g.name}</span></button>`;
    }).join('');
    const slots = items.filter((id) => buildGroup(BUILDINGS[id]) === this.group).map((id) => {
      const d = BUILDINGS[id];
      const poor = (d.cost.mat ?? 0) > f.res.mat || (d.cost.ess ?? 0) > f.res.ess || (d.cost.food ?? 0) > f.res.food;
      const on = game.mode.kind === 'build' && game.mode.type === id;
      return `<button class="bslot${on ? ' on' : ''}${poor ? ' poor' : ''}${needs.includes(id) ? ' need' : ''}" data-act="build" data-id="${id}" data-tipfn="build:${id}">
        <span class="bs-pic">${this.ctx.sprite(this.ctx.buildingKey(id), 22)}</span><span class="nm">${esc(buildingName(s, 0, id))}</span>${cost(d.cost, f.res)}</button>`;
    }).join('');
    return `<div class="bt-tabs tabs">${tabs}</div><div class="bt-slots">${slots}</div>`;
  }
}

/** karta budowli w dymku: co robi, po co, czy jest teraz potrzebna */
export function buildCard(s: GameState, id: string): string {
  const d = id === 'tower' && s.factions[0].defId === 'kin' ? factionBuilding(s, 0, id) : BUILDINGS[id];
  const f = s.factions[0];
  const r = derived(s).rates[0] ?? { food: 0, mat: 0, ess: 0 };
  const lines: string[] = [];
  const need = buildingNeeds(s).get(id);
  const placement = (mountsOn(s) && d.mountsText?.placement) || (d.cultureText?.[f.defId]?.placement ?? terrainRule(s, d)?.placement ?? d.placement);
  if (placement) lines.push(`<div class="place-line">${esc(placement)}</div>`);
  if (need) lines.push(`<div class="need-line">${esc(need.reason)}</div>`);
  const kv = (k: string, v: string, warn = false) => `<div class="kv2"><span>${k}</span><span class="${warn ? 'warn' : ''}">${v}</span></div>`;
  if (d.yield) {
    const res = d.yield.res;
    const names = { food: 'Żywność', mat: 'Materiały', ess: 'Esencja' };
    lines.push(kv(`${names[res]} teraz`, `${rate(r[res])}/s`, r[res] < 0));
  }
  if (d.workers) {
    const free = s.settlements.filter((x) => x.faction === 0).reduce((a, st) => a + freeWorkers(s, st), 0);
    lines.push(kv('Robotnicy', `potrzeba ${d.workers}, wolnych ${free}`, free < d.workers));
  }
  if (d.housing) {
    const mine = s.settlements.filter((x) => x.faction === 0);
    lines.push(kv('Ludność', `${Math.floor(mine.reduce((a, b) => a + b.pop, 0))} / ${mine.reduce((a, b) => a + housing(s, b), 0)} miejsc`));
  }
  const ter = terrainRule(s, d)?.terrain ?? d.terrain;
  if (ter) lines.push(kv('Teren', ter.map((t) => TERRAIN[t].name).join(', ')));
  if (d.facility) lines.push(...facilityCardLines(s, id));
  if (id === 'stables') lines.push(...stableCardLines(s));
  lines.push(...workCardLines(s, id));
  if (d.requires && !f.discoveries.includes(d.requires)) lines.push(`<div class="need-line">Wymaga odkrycia: ${esc(discoveryText(s, d.requires).name)}</div>`);
  const missing: string[] = [];
  if ((d.cost.mat ?? 0) > f.res.mat) missing.push(`${Math.ceil((d.cost.mat ?? 0) - f.res.mat)} materiałów`);
  if ((d.cost.ess ?? 0) > f.res.ess) missing.push(`${Math.ceil((d.cost.ess ?? 0) - f.res.ess)} Esencji`);
  if (missing.length) lines.push(kv('Brakuje', missing.join(', '), true));
  return `<div class="th"><b>${esc(buildingName(s, 0, id))}</b>${cost(d.cost, f.res)}</div><div>${esc(buildingDesc(s, d))}</div><div class="role">${esc(buildingRole(s, d))}</div>${lines.join('')}<div class="keys">Lewy klik na mapie stawia · Shift: kilka · prawy klik / Esc: koniec</div>`;
}
