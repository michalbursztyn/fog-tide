// Dymek nad mapą: teren, biom, właściciel, lokacja, budowla, jednostki; w trybie budowy ocena miejsca.
import { BIOMES } from '../../content/biomes';
import { BUILDINGS } from '../../content/buildings';
import { SITES } from '../../content/sites';
import { T, TERRAIN } from '../../content/terrain';
import { UNITS } from '../../content/units';
import { game } from '../../game';
import { escortable } from '../../sim/creatures';
import { authorityWarning } from '../../sim/realm';
import { buildingCount, buildingLimit, foundError, placementError, settlementForTile } from '../../sim/build';
import { buildingYield } from '../../sim/economy';
import { siteBonuses } from '../../sim/specs';
import { garrisonOf, isStronghold, manned, WATCHTOWER_HP } from '../../sim/strongholds';
import { isLair } from '../../sim/wildlife/state';
import { isWork, workName } from '../../sim/works';
import { isVisible } from '../../sim/vision';
import type { Building, GameState, Unit } from '../../sim/types';
import { buildingAt, derived, fdef, flooded, siteAt, unitName } from '../../sim/world';
import { creatureInfo } from '../creature-info';
import { lairTip } from '../wildlife-info';
import { workPlotHint } from '../works';
import { depositTip } from '../mines';
import { esc, pct } from '../kit/html';

export function creatureTipHtml(s: GameState, creature: Unit): string | null {
  const info = creatureInfo(s, creature);
  if (!info || game.mode.kind !== 'select') return null;
  return `<b>${esc(UNITS[creature.type].name)}</b><span class="muted">${esc(info.role)}</span><div>${esc(info.state)}</div><div class="keys">Lewy klik: szczegóły i akcje · prawy klik oddziałem: ${escortable(creature) ? 'eskorta' : 'atak'}</div>`;
}

export function mapTipHtml(s: GameState, tx: number, ty: number, site: ReturnType<typeof siteAt>): string | null {
  const i = ty * s.map.w + tx;
  if (!s.map.explored[i]) return null;
  const t = TERRAIN[s.map.terrain[i]];
  const e = s.map.elev[i];
  const height = t.id === 0 ? '' : e < 0.36 ? 'bardzo nisko' : e < 0.42 ? 'nisko' : e < 0.5 ? 'średnio' : e < 0.66 ? 'wysoko' : 'bardzo wysoko';
  const biome = t.id === T.DEEP ? undefined : BIOMES[s.map.habitat?.[i] ?? -1];
  const lines: string[] = [`<b>${esc(biome?.name ?? t.name)}</b>${height ? `<span class="muted"> · ${height}</span>` : ''}`];
  if (biome) lines.push(`<span class="muted">${esc(t.id === T.FOREST ? biome.forestName : t.name)} · ${esc(t.desc)}</span>`);
  if (t.id !== 0 && flooded(s, tx, ty)) lines.push('<span class="mistc">Zalane przez mgłę</span>');
  if (derived(s).anchor[i]) lines.push('<span class="mistc">Chronione Kotwicą</span>');
  if (s.map.silt[i] > 0.05) lines.push(`Muł: ${Math.round(s.map.silt[i] * 100)}%`);
  const ow = s.map.owner[i];
  if (ow >= 0) lines.push(`Ziemie: <span style="color:${fdef(s, ow).css}">${esc(s.factions[ow].name)}</span>`);
  if (site && isStronghold(site)) {
    const g = garrisonOf(site);
    lines.push(`<b>${SITES[site.type].name}</b><span class="muted"> · ${g < 0 ? 'ruina' : g === 0 ? 'twoja' : esc(s.factions[g]?.name ?? 'obca')}${manned(site) ? `, ${Math.ceil(site.hp)} / ${WATCHTOWER_HP}` : ''}</span><br><span class="muted">${g < 0 ? 'Obsadź wojskiem: +1 władzy, ziemie i ostrzał.' : g === 0 ? 'Daje ci władzę, ziemie wokół i ostrzał.' : 'Skrusz wieżę (najlepiej machinami), potem obsadź ją wojskiem.'}</span>`);
  } else if (site && isLair(site)) lines.push(lairTip(s, site, SITES[site.type].name)!);
  else if (site) lines.push(`<b>${SITES[site.type].name}</b><br><span class="muted">${esc(SITES[site.type].desc)}${site.visited ? ' (zbadane)' : ''}</span>`);
  // złoże rudy (sim/mines): stała część terenu
  const ore = depositTip(s, tx, ty);
  if (ore) lines.push(ore);
  const b = buildingAt(s, tx, ty);
  if (b && b.type !== 'hearth') lines.push(esc(isWork(b.type) ? workName(s, b) : fdef(s, b.faction).buildingNames?.[b.type] ?? BUILDINGS[b.type].name));
  const m = game.mode;
  if (m.kind === 'build') {
    const err = placementError(s, 0, m.type, tx, ty);
    lines.push(err ? `<span class="warn">${esc(err)}</span>` : '<span class="ok">Można budować</span>');
    const def = BUILDINGS[m.type];
    const lst = def.perLevel ? settlementForTile(s, 0, tx, ty) : null;
    if (lst) lines.push(`<span class="muted">${esc(fdef(s, 0).buildingNames?.[m.type] ?? def.name)} w osadzie ${esc(lst.name)}: ${buildingCount(s, lst, m.type)}/${buildingLimit(lst, m.type)}</span>`);
    const plots = workPlotHint(s, isWork(m.type) ? settlementForTile(s, 0, tx, ty) : null, m.type);
    if (plots) lines.push(`<span class="muted">${esc(plots)}</span>`);
    if (!err) {
      for (const sb of siteBonuses(s, m.type, tx, ty, 0)) lines.push(`<span class="${sb.mult >= 1 ? 'ok' : 'warn'}">${esc(sb.label)}: ${pct(sb.mult)}</span>`);
      const hub = def.hub;
      if (hub) {
        const n = s.buildings.filter((o) => o.faction === 0 && hub.types.includes(o.type) && Math.hypot(o.x - tx, o.y - ty) <= hub.radius + 0.5).length;
        lines.push(`<span class="${n ? 'ok' : 'muted'}">W zasięgu: ${n} budynków</span>`);
      }
      if (def.yield) {
        const st = settlementForTile(s, 0, tx, ty) ?? undefined;
        const fake: Building = { id: -1, type: m.type, faction: 0, settlementId: st?.id ?? -1, x: tx, y: ty, progress: 1, workers: def.workers, hp: 1, cooldown: 0, lastAttacked: 0 };
        const y = Object.entries(buildingYield(s, fake, def.workers))[0];
        if (y) lines.push(`Szacowana produkcja: +${y[1]!.toFixed(2).replace('.', ',')}/s`);
      }
    }
  } else if (m.kind === 'found') {
    const err = foundError(s, 0, tx, ty);
    lines.push(err ? `<span class="warn">${esc(err)}</span>` : '<span class="ok">Dobre miejsce na osadę</span>');
    const beyond = err ? null : authorityWarning(s, 0, false);
    if (beyond) lines.push(`<span class="warn">${esc(beyond)}</span>`);
  }
  const units = s.units.filter((u) => Math.floor(u.x) === tx && Math.floor(u.y) === ty && (u.faction === 0 || isVisible(s, u.x, u.y)));
  if (units.length) lines.push(units.map((u) => `<span style="color:${fdef(s, u.faction).css}">${esc(unitName(s, u.faction, u.type))}</span>`).join(', '));
  return lines.join('<br>');
}
