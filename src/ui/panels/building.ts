// Panel budowli: stan i produkcja, rozbudowa zakładu jako główna akcja, opis w sekcji, rozbiórka na końcu.
import { BUILDINGS } from '../../content/buildings';
import { FACTIONS } from '../../content/factions';
import { TERRAIN } from '../../content/terrain';
import { factionBuilding } from '../../sim/factions/buildings';
import { relation } from '../../sim/diplomacy';
import { buildingYield } from '../../sim/economy';
import { siteBonuses } from '../../sim/specs';
import { towerDamageMult, towerStats } from '../../sim/units';
import { isWork, tierOf, workName, workTier, workWorkers } from '../../sim/works';
import type { Building, GameState } from '../../sim/types';
import { fdef, flooded } from '../../sim/world';
import { barracksRows, facilityRows } from '../settlement';
import { stableBlock, stableRows } from '../herds';
import { workRows, workUpgradeBlock } from '../works';
import { supplySummary } from '../supply';
import { mineRows, mineState } from '../mines';
import { THROWER } from '../../content/siege';
import type { UiCtx } from '../context';
import { buildingDesc, buildingRole } from '../hud/buildbar';
import { button, chip, dec, esc, fold, hpMeter, kv, num, pct } from '../kit/html';
import { actions, foot, head, stats } from './common';
import { relationChip } from './relation';

const RES_GEN: Record<string, string> = { food: 'żywności', mat: 'materiałów', ess: 'Esencji' };

export function buildingPanel(ctx: UiCtx, s: GameState, b: Building): string {
  const def = factionBuilding(s, b.faction, b.type, b.origin);
  const fac = fdef(s, b.faction);
  const name = isWork(b.type) || tierOf(s, b) ? workName(s, b) : b.origin ? def.name : fac.buildingNames?.[b.type] ?? def.name;
  const tierN = tierOf(s, b) ? workTier(s, b) : 1;
  const pic = ctx.sprite(ctx.buildingKey(b.type, b.faction, tierN, b.origin), 24);
  if (b.faction !== 0) {
    const war = relation(s, 0, b.faction) === 'war';
    return `${head({ pic, title: esc(name), color: fac.css, sub: esc(fac.name), chips: relationChip(s, b.faction) })}
      ${actions(s.factions[b.faction].ai ? button({ act: 'diplomacy', label: 'Kontakty', icon: 'contacts', data: { f: b.faction } }) : '')}
      ${stats(`${kv('Wytrzymałość', `${num(Math.ceil(b.hp))}<span class="muted"> / ${def.hp}</span>${hpMeter(b.hp / def.hp, true)}`, 'heart')}${stableRows(s, b)}${mineRows(s, b)}`)}
      <p class="hint">${war ? 'Prawy klik wybranymi jednostkami, aby zaatakować.' : 'Neutralna lub przyjazna budowla. Zasady współpracy znajdziesz w Kontaktach.'}</p>`;
  }
  const staff = workWorkers(s, b);
  let state: [string, string] = ['gotowy', 'good'];
  let output = '';
  if (b.progress < 1) state = [`w budowie ${Math.floor(b.progress * 100)}%`, 'lantern'];
  else if (flooded(s, b.x, b.y) && !def.yield?.floodedOnly && (def.yield || def.convert || b.type === 'hearth')) state = ['zalany: nie pracuje', 'mist'];
  else if (def.convert) {
    const y = buildingYield(s, b, b.workers);
    const parts = Object.entries(y).map(([k, v]) => `${v! >= 0 ? '+' : '−'}${Math.abs(v!).toFixed(2).replace('.', ',')} ${RES_GEN[k]}/s`);
    output = parts.join(', ') || '<span class="warn">brak materiałów</span>';
    state = [`obsada ${b.workers}/${staff}`, b.workers < staff ? 'warn' : 'good'];
  } else if (def.yield?.floodedOnly && !flooded(s, b.x, b.y)) {
    state = ['czeka na przypływ', 'mist'];
  } else if (def.ore) {
    // kopalnia (sim/mines): postój albo praca; wydobycie żelaza podaje mineRows
    state = mineState(s, b) ?? state;
  } else if (def.yield) {
    const v = Object.entries(buildingYield(s, b, b.workers))[0];
    output = v ? `+${v[1]!.toFixed(2).replace('.', ',')} ${RES_GEN[v[0]]}/s` : 'brak produkcji';
    state = b.workers < staff ? ['brakuje robotników', 'warn'] : ['pracuje', 'good'];
  }
  const i = b.y * s.map.w + b.x;
  let rows = '';
  if (def.yield || def.convert) rows += kv('Obsada', `${num(b.workers)}<span class="muted"> / ${staff}</span>`, 'hammer');
  if (output) rows += kv('Wydajność', output, def.yield?.res ?? 'ess');
  if (def.yield?.silt && s.map.silt[i] > 0.05) rows += kv('Muł', `${Math.round(s.map.silt[i] * 100)}% (premia do plonów)`, 'field');
  for (const sb of siteBonuses(s, b.type, b.x, b.y, b.faction, b.id)) rows += kv('Położenie', `<span class="${sb.mult >= 1 ? 'ok' : 'warn'}">${esc(sb.label)}: ${pct(sb.mult)}</span>`);
  if (def.attack && b.progress >= 1) {
    const ts = towerStats(s, b);
    const notes = [ts.hill ? 'wzgórze: +1 zasięgu' : '', ts.flooded ? 'zalana mgłą: bliżej i wolniej' : '', ts.dazzled ? 'oślepiona przez Soczewnicę' : ''].filter(Boolean);
    // wieża miotająca (sim/siege): kamień łukiem w promieniu uderzenia, z bliska nie trafia
    if (ts.minRange > 0) notes.unshift(`obszar ${dec(THROWER.lob.radius)} pola, lot ok. ${dec(THROWER.lob.flight + THROWER.lob.perTile * ts.range * 0.6)} s`, `nie trafia bliżej niż ${dec(ts.minRange)} pola`);
    rows += kv('Ostrzał', `${num((ts.dmg * towerDamageMult(s, b)).toFixed(0))} co ${dec(ts.cooldown)} s · zasięg ${dec(ts.range)}${notes.length ? `<br><small class="${ts.flooded || ts.dazzled ? 'warn' : 'muted'}">${notes.join(' · ')}</small>` : ''}`, 'bow');
  }
  if (def.fortified) rows += kv('Umocnienie', `zwykła broń zadaje ${Math.round(def.fortified * 100)}% obrażeń, machiny pełne`, 'wall');
  if (def.hub) {
    const hub = def.hub;
    const n = s.buildings.filter((o) => o.faction === b.faction && hub.types.includes(o.type) && Math.hypot(o.x - b.x, o.y - b.y) <= hub.radius + 0.5).length;
    rows += kv('W zasięgu', `${n} budynków`, 'flag');
  }
  if (def.facility) rows += facilityRows(s, b);
  rows += stableRows(s, b);
  if (def.trains) rows += barracksRows(s, b);
  rows += workRows(s, b);
  rows += mineRows(s, b);
  const tier = tierOf(s, b);
  const terrain = TERRAIN[s.map.terrain[i]].name;
  return `${head({ pic, title: esc(name), sub: `${esc(terrain)}${tier ? ` · ${esc(BUILDINGS[b.type].name)}, poziom ${workTier(s, b)}` : ''}`, chips: chip(state[0], state[1]) })}
    ${b.origin && b.origin !== s.factions[b.faction].defId ? `<p class="hint">Przejęta budowla: ${esc(FACTIONS[b.origin]?.name ?? b.origin)}. Zachowuje własne działanie i wymagania terenu; pracuje dla ciebie.</p>` : ''}
    ${b.progress >= 1 ? workUpgradeBlock(s, b) : ''}${stableBlock(s, b)}
    ${stats(`${kv('Wytrzymałość', `${num(Math.ceil(b.hp))}<span class="muted"> / ${def.hp}</span>${hpMeter(b.hp / def.hp, true)}`, 'heart')}${rows}`)}
    ${b.type === 'siegeworks' ? supplySummary(s, true) : ''}
    ${fold('building.about', 'Opis i rola', `<p class="desc">${esc(tier?.desc ?? buildingDesc(s, def))}</p><p class="role">${esc(buildingRole(s, def))}</p>`)}
    ${foot(button({ act: 'demolish', label: 'Rozbierz', size: 's', tone: 'danger', data: { id: b.id }, tip: isWork(b.type) ? 'Rozbiórka zwalnia miejsce zakładu, ale nie zwraca kosztów budowy ani rozbudowy.' : 'Rozbiórka nie zwraca kosztów.' }))}`;
}
