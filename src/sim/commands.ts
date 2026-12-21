import { actContact, type ContactAction } from './factions/contacts';
import { fitAmberCore, orderExtraction } from './supply';
import { orderCapture, returnMount, setBreeding, setCaptureOrder, setForwarding } from './herds';
import type { HerdChange, PlanChange } from '../contracts/commands';
export type { HerdChange, PlanChange } from '../contracts/commands';
import { sendCommand } from '../net/bridge';
// Polecenia gracza. Interfejs woła tylko te funkcje, nigdy nie zmienia stanu bezpośrednio.
import { DISCOVERIES } from '../content/discoveries';
import { UNITS } from '../content/units';
import { demolish, enqueueTraining, foundError, placeBuilding, placeLine, placementError, trainError, upgradeError, upgradeSettlement, chooseSpec } from './build';
import { BUILDINGS } from '../content/buildings';
import { applyDiscovery } from './events';
import { type Building, type GameState, type Settlement, type Stance, type Unit } from './types';
import { playerId } from './player';
import { derived, discoveryFits, hostile } from './world';
import { orderUnit, breachCost, mistImmune } from './units';
import { canDeferArmyOrders, deferArmyOrders } from './army-orders';
import { formationSlots } from './formation';
import { castRitual, ritualError } from './rituals';
import { CRISIS_TIME, PLAN_MAX, planOf, plannable } from './recruit';
import { escortable } from './creatures';
import { upgradeWork, upgradeWorkError } from './works';
import { concealedFrom } from './vision';

export function cmdEscort(s: GameState, units: Unit[], targetId: number): string | null {
  if (sendCommand(s, { kind: 'escort', units: units.map(u => u.id), targetId })) return null;
  const target = s.units.find(u => u.id === targetId && u.hp > 0 && escortable(u));
  const actor = playerId(s);
  const visible = target && derived(s).visions[actor]?.[Math.floor(target.y) * s.map.w + Math.floor(target.x)];
  if (target && ['dwarf_caravan','supply_cart','herd_drive'].includes(target.type) && hostile(s, actor, target.faction)) return 'Najpierw zakończ wojnę z właścicielem transportu';
  if (!target || !visible || concealedFrom(s, target, actor)) return 'Stworzenie zniknęło z pola widzenia';
  const mine = units.filter(u => u.hp > 0 && u.faction === actor && u.id !== target.id);
  if (canDeferArmyOrders(s) && deferArmyOrders(s, mine.map(unit => ({ unit, order: { kind: 'escort' as const, targetId }, x: target.x, y: target.y,
    profile: { faction: unit.faction, avoidMist: !mistImmune(s, unit), breach: breachCost(unit.type) } })), target.x, target.y)) return null;
  for (const u of units) if (u.hp > 0 && u.faction === actor && u.id !== target.id) orderUnit(s, u, { kind: 'escort', targetId });
  return null;
}

export function cmdMove(s: GameState, units: Unit[], x: number, y: number, attackMove = false): void {
  if (sendCommand(s, {kind:'move', units:units.map(u=>u.id), x,y,attackMove})) return;
  const mine = units.filter((u) => u.faction === playerId(s));
  const slots = formationSlots(s, mine, x, y);
  if (canDeferArmyOrders(s) && deferArmyOrders(s, mine.map((unit, i) => ({ unit, order: { kind: attackMove ? 'amove' as const : 'move' as const, x: slots[i][0], y: slots[i][1] },
    x: slots[i][0], y: slots[i][1], profile: { faction: unit.faction, avoidMist: !mistImmune(s, unit), breach: breachCost(unit.type) } })), x, y)) return;
  mine.forEach((u, i) => orderUnit(s, u, { kind: attackMove ? 'amove' : 'move', x: slots[i][0], y: slots[i][1] }));
}

export function cmdAttack(s: GameState, units: Unit[], targetId: number): void {
  if (sendCommand(s,{kind:'attack',units:units.map(u=>u.id),targetId})) return;
  const target = derived(s).byId.get(targetId);
  const mine = units.filter(u => u.faction === playerId(s) && UNITS[u.type].dmg > 0);
  if (canDeferArmyOrders(s) && target && deferArmyOrders(s, mine.map(unit => ({ unit, order: { kind: 'attack' as const, targetId }, x: target.x, y: target.y,
    profile: { faction: unit.faction, avoidMist: !mistImmune(s, unit), breach: breachCost(unit.type) } })), target.x, target.y)) return;
  for (const u of units) if (u.faction === playerId(s) && UNITS[u.type].dmg > 0) orderUnit(s, u, { kind: 'attack', targetId });
}

export function cmdVisit(s: GameState, units: Unit[], siteId: number): void {
  if (sendCommand(s,{kind:'visit',units:units.map(u=>u.id),siteId})) return;
  const site = s.sites.find(site => site.id === siteId), mine = units.filter(u => u.faction === playerId(s));
  if (canDeferArmyOrders(s) && site && deferArmyOrders(s, mine.map((unit, i) => ({ unit,
    order: i === 0 ? { kind: 'visit' as const, siteId } : { kind: 'move' as const, x: site.x, y: site.y + 1 },
    x: site.x, y: site.y + (i === 0 ? 0 : 1), profile: { faction: unit.faction, avoidMist: !mistImmune(s, unit), breach: breachCost(unit.type) } })), site.x, site.y)) return;
  const u = units.find((x) => x.faction === playerId(s));
  if (u) orderUnit(s, u, { kind: 'visit', siteId });
  for (const o of units) if (o !== u && o.faction === playerId(s)) {
    const site = s.sites.find((x) => x.id === siteId);
    if (site) orderUnit(s, o, { kind: 'move', x: site.x, y: site.y + 1 });
  }
}

export function cmdFound(s: GameState, u: Unit, x: number, y: number): string | null {
  if (sendCommand(s,{kind:'found',id:u.id,x,y})) return null;
  if (u.faction !== playerId(s) || !UNITS[u.type]?.canFound) return 'Nie twoi osadnicy';
  const err = foundError(s, playerId(s), x, y);
  if (err) return err;
  if (canDeferArmyOrders(s) && deferArmyOrders(s, [{ unit: u, order: { kind: 'found', x, y }, x, y,
    profile: { faction: u.faction, avoidMist: !mistImmune(s, u), breach: breachCost(u.type) } }], x, y)) return null;
  orderUnit(s, u, { kind: 'found', x, y });
  return null;
}

export function cmdStop(s: GameState, units: Unit[]): void {
  if (sendCommand(s,{kind:'stop',units:units.map(u=>u.id)})) return;
  for (const u of units.filter(u => u.faction === playerId(s))) {
    orderUnit(s, u, null);
    u.guardX = u.x;
    u.guardY = u.y;
  }
}

export function cmdRally(st: Settlement, x: number, y: number, s?: GameState): void {
  if (sendCommand(st,{kind:'rally',id:st.id,x,y})) return;
  if (st.faction === (s ? playerId(s) : 0)) st.rally = { x, y };
}

export function cmdUpgrade(s: GameState, st: Settlement, spec?: string): string | null {
  if (st.faction !== playerId(s)) return 'To nie twoja osada';
  if (sendCommand(s,{kind:'upgrade',id:st.id,spec})) return null;
  const err = upgradeError(s, st, spec);
  if (err) return err;
  upgradeSettlement(s, st, spec);
  return null;
}

export function cmdChooseSpec(s: GameState, st: Settlement, spec: string): string | null {
  if (st.faction !== playerId(s)) return 'To nie twoja osada';
  if (sendCommand(s,{kind:'chooseSpec',id:st.id,spec})) return null;
  return chooseSpec(s, st, spec);
}

export function cmdFocus(st: Settlement, focus: 'food' | 'mat' | 'ess' | 'ore' | null, s?: GameState): void {
  if (sendCommand(st,{kind:'focus',id:st.id,focus})) return;
  if (st.faction === (s ? playerId(s) : 0)) st.focus = focus;
}

export function cmdStance(units: Unit[], stance: Stance): void {
  if (units.length && sendCommand(units[0],{kind:'stance',units:units.map(u=>u.id),stance})) return;
  for (const u of units) u.stance = stance;
}

export function cmdBuild(s: GameState, type: string, x: number, y: number): string | null {
  if (sendCommand(s,{kind:'build',type,x,y})) return null;
  const err = placementError(s, playerId(s), type, x, y);
  if (err) return err;
  placeBuilding(s, playerId(s), type, x, y);
  return null;
}

/** Mur przeciągnięty od pola do pola. Pola zajęte murem są pomijane, reszta stawiana, póki starcza zasobów. */
export function cmdBuildLine(s: GameState, type: string, x0: number, y0: number, x1: number, y1: number): string | null {
  if (sendCommand(s, { kind: 'buildLine', type, x0, y0, x: x1, y: y1 })) return null;
  if (!BUILDINGS[type]?.line) return 'Tego nie da się stawiać linią';
  const { placed, error } = placeLine(s, playerId(s), type, x0, y0, x1, y1);
  return placed ? null : error ?? 'Nic nie postawiono';
}

export function cmdDemolish(s: GameState, b: Building): void {
  if (sendCommand(s,{kind:'demolish',id:b.id})) return;
  if (b.faction === playerId(s)) demolish(s, b);
}

/** rozbudowa zakładu w miejscu (nowe światy, sim/works) */
export function cmdUpgradeWork(s: GameState, b: Building): string | null {
  if (b.faction !== playerId(s)) return 'To nie twój zakład';
  if (sendCommand(s, { kind: 'upgradeWork', id: b.id })) return null;
  const err = upgradeWorkError(s, b);
  if (err) return err;
  upgradeWork(s, b);
  return null;
}

export function cmdTrain(s: GameState, st: Settlement, unit: string): string | null {
  if (st.faction !== playerId(s)) return 'To nie twoja osada';
  if (sendCommand(s,{kind:'train',id:st.id,type:unit})) return null;
  const err = trainError(s, st, unit);
  if (err) return err;
  enqueueTraining(s, st, unit);
  return null;
}

export function cmdCancelTraining(s: GameState, st: Settlement, i: number): void {
  if (sendCommand(s,{kind:'cancel',id:st.id,index:i})) return;
  const q = st.queue[i];
  if (!q || st.faction !== playerId(s)) return;
  const def = UNITS[q.unit];
  const f = s.factions[playerId(s)];
  f.res.food += def.cost.food ?? 0;
  f.res.mat += def.cost.mat ?? 0;
  f.res.ess += def.cost.ess ?? 0;
  if (def.cost.iron) f.res.iron = (f.res.iron ?? 0) + def.cost.iron;
  st.pop += def.pop;
  // zarezerwowany wierzchowiec wraca tylko do Stajni tej osady (sim/herds)
  returnMount(s, st, q);
  st.queue.splice(i, 1);
}

/** hodowla wierzchowców: odłów, stały odłów, rozród i rozsyłanie z Dworu Stadniny (sim/herds) */
export function cmdHerd(s: GameState, change: HerdChange): string | null {
  if (sendCommand(s, { kind: 'herd', ...change })) return null;
  const f = playerId(s);
  switch (change.op) {
    case 'capture': {
      // stały odłów zostaje ustawiony także wtedy, gdy stado jeszcze nie odrosło: ruszy samo
      if (change.repeat) {
        const err = setCaptureOrder(s, f, change.siteId, change.stableId);
        if (err) return err;
      }
      const err = orderCapture(s, f, change.siteId, change.stableId);
      return change.repeat ? null : err;
    }
    case 'standing': return setCaptureOrder(s, f, change.siteId, change.stableId ?? null);
    case 'breed': return setBreeding(s, f, change.id, change.on);
    case 'forward': return setForwarding(s, f, change.id, change.on);
    default: return 'Nieznane polecenie hodowli';
  }
}

export function cmdExtractAmber(s: GameState, siteId: number, settlementId: number): string | null {
  if (sendCommand(s, {kind:'extractAmber',siteId,settlementId})) return null;
  return orderExtraction(s, playerId(s), siteId, settlementId);
}

export function cmdFitCore(s: GameState, unitId: number): string | null {
  if (sendCommand(s, {kind:'fitCore',unitId})) return null;
  return fitAmberCore(s, playerId(s), unitId);
}

export function researchError(s: GameState, id: string): string | null {
  const def = DISCOVERIES[id];
  if (!def) return 'Nieznane odkrycie';
  const f = s.factions[playerId(s)];
  if (f.discoveries.includes(id)) return 'Już odkryte';
  if (def.relic) return 'Trofeum zdobywa się w świecie';
  if (!discoveryFits(s, playerId(s), id)) return 'Niedostępne dla twojej kultury';
  if (def.needsFlag && !f.flags[def.needsFlag]) return 'Brakuje czegoś, co trzeba znaleźć w świecie';
  if (f.res.ess < def.cost) return 'Za mało Esencji';
  return null;
}

export function cmdRitual(s: GameState, id: string, x?: number, y?: number): string | null {
  if (sendCommand(s, { kind: 'ritual', id, x, y })) return null;
  const err = ritualError(s, playerId(s), id, x, y);
  if (err) return err;
  castRitual(s, playerId(s), id, x, y);
  return null;
}

export function cmdResearch(s: GameState, id: string): string | null {
  if (sendCommand(s,{kind:'research',id})) return null;
  const err = researchError(s, id);
  if (err) return err;
  const f = s.factions[playerId(s)];
  f.res.ess -= DISCOVERIES[id].cost;
  f.discoveries.push(id);
  applyDiscovery(s, playerId(s), id);
  derived(s).territoryDirty = true;
  return null;
}

export function planError(s: GameState, change: PlanChange): string | null {
  const f = playerId(s);
  switch (change.op) {
    case 'order':
    case 'keep':
      if (!plannable(s, f).includes(change.unit)) return 'Tej jednostki nie ma w poborze';
      if (!Number.isInteger(change.delta) || Math.abs(change.delta) > PLAN_MAX) return 'Nieprawidłowa liczba';
      return null;
    case 'settlement':
      return s.settlements.some((st) => st.id === change.id && st.faction === f) ? null : 'To nie twoja osada';
    case 'rally':
      return Number.isFinite(change.x) && Number.isFinite(change.y) && change.x >= 0 && change.y >= 0 && change.x < s.map.w && change.y < s.map.h ? null : 'Poza mapą';
    case 'guard':
      return change.level === 'economy' || change.level === 'war' ? null : 'Nieznany poziom ochrony';
    case 'crisis':
    case 'pause':
      return typeof change.on === 'boolean' ? null : 'Nieprawidłowa wartość';
    case 'rallyClear':
    case 'clearOrders':
      return null;
    default:
      return 'Nieznana zmiana planu';
  }
}

export function cmdPlan(s: GameState, change: PlanChange): string | null {
  if (sendCommand(s, { kind: 'plan', ...change })) return null;
  const err = planError(s, change);
  if (err) return err;
  const plan = planOf(s, playerId(s));
  switch (change.op) {
    case 'order':
    case 'keep': {
      const book = change.op === 'order' ? plan.orders : plan.keep;
      const v = Math.max(0, Math.min(PLAN_MAX, (book[change.unit] ?? 0) + change.delta));
      if (v) book[change.unit] = v;
      else delete book[change.unit];
      break;
    }
    case 'guard':
      plan.guard = change.level;
      break;
    case 'crisis':
      plan.crisisUntil = change.on ? s.time + CRISIS_TIME : 0;
      break;
    case 'settlement':
      plan.off = plan.off.filter((id) => id !== change.id);
      if (!change.on) plan.off.push(change.id);
      break;
    case 'rally':
      plan.rally = { x: Math.floor(change.x), y: Math.floor(change.y) };
      break;
    case 'rallyClear':
      plan.rally = null;
      break;
    case 'pause':
      plan.paused = change.on;
      break;
    case 'clearOrders':
      plan.orders = {};
      break;
  }
  return null;
}

export function cmdContact(s: GameState, faction: number, action: ContactAction, settlementId?: number): string | null {
  if (sendCommand(s, { kind: 'contact', faction, action, ...(settlementId === undefined ? {} : { settlementId }) })) return null;
  return actContact(s, faction, action, settlementId);
}
