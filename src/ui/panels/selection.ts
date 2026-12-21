// Wybór panelu do zaznaczenia: jednostki, osada, budowla, lokacja, obca jednostka albo przegląd państwa.
import { UNITS } from '../../content/units';
import { FACTIONS } from '../../content/factions';
import { game } from '../../game';
import type { Building, GameState, Settlement, Site, Unit } from '../../sim/types';
import { derived, fdef, levelName, raceOf } from '../../sim/world';
import type { UiCtx } from '../context';
import { esc, kbd, num } from '../kit/html';
import { head } from './common';
import { buildingPanel } from './building';
import { settlementPanel } from './settlement';
import { sitePanel } from './site';
import { foreignUnitPanel, unitsPanel } from './unit';

export function selectionHtml(ctx: UiCtx, s: GameState, commandGroup: number[]): string {
  const d = derived(s);
  const sel = game.selection;
  if (sel.units.length) {
    const units = sel.units.map((id) => d.byId.get(id) as Unit).filter(Boolean);
    if (units.length) return unitsPanel(ctx, s, units);
  } else if (sel.settlement !== null) {
    const st = d.byId.get(sel.settlement) as Settlement | undefined;
    if (st) return settlementPanel(ctx, s, st);
  } else if (sel.building !== null) {
    const b = d.byId.get(sel.building) as Building | undefined;
    if (b) return buildingPanel(ctx, s, b);
  } else if (sel.site !== null) {
    const site = d.byId.get(sel.site) as Site | undefined;
    if (site) return sitePanel(ctx, s, site);
  } else if (sel.foreignUnit !== null) {
    const u = d.byId.get(sel.foreignUnit) as Unit | undefined;
    if (u) {
      const group = commandGroup.map((id) => d.byId.get(id) as Unit).filter((o) => o?.hp > 0 && o.faction === 0 && UNITS[o.type].dmg > 0 && !UNITS[o.type].structuresOnly);
      return foreignUnitPanel(ctx, s, u, group);
    }
  }
  return idlePanel(ctx, s);
}

/** bez zaznaczenia: lud, osady do szybkiego wyboru i najważniejsze skróty */
function idlePanel(ctx: UiCtx, s: GameState): string {
  const race = raceOf(s, 0);
  const portrait = race ? ctx.portraitKey(0) : null;
  const mine = s.settlements.filter((x) => x.faction === 0);
  const cap = mine.find((x) => x.isCapital);
  const towns = mine.slice(0, 6).map((st) => `<button class="rowi act" data-act="plan-town" data-id="${st.id}" data-tip="${esc(`${st.name}\nKliknij, aby pokazać i zaznaczyć osadę.`)}">${ctx.sprite(ctx.hearthKey(0, st.level ?? 1), 12)}<span>${st.isCapital ? '★ ' : ''}${esc(st.name)} <small class="muted">${levelName(st)}</small></span>${num(Math.floor(st.pop))}</button>`).join('');
  return `${head({ pic: portrait ? ctx.sprite(portrait, 26) : '<span class="ico ico-xl ico-lantern"></span>', title: esc(race?.name ?? FACTIONS[s.factions[0].defId]?.name ?? 'Ludzie'), color: fdef(s, 0).css, sub: cap ? `Stolica: ${esc(cap.name)}${race ? ` · bohater: ${esc(race.units.lanternkeeper.name)}` : ''}` : 'Bez stolicy' })}
    ${towns ? `<div class="sec">Osady<span class="v">${mine.length}</span></div><div class="rows">${towns}</div>` : ''}
    <p class="hint">Kliknij osadę, by szkolić i rozbudowywać. Budowle wybierasz z paska u dołu. Jednostki zaznaczasz kliknięciem lub ramką, rozkaz wydajesz prawym klikiem.</p>
    <p class="keys">${kbd('H')} stolica ${kbd('Tab')} kolejna osada ${kbd('Q')} armia ${kbd('Z')} alarm</p>`;
}
