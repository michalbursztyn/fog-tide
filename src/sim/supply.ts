import { AMBER } from '../content/supply';
import { spawnUnit } from './build';
import { hasContact } from './factions/known';
import { factionRelation } from './factions/relations';
import { factionBuilding } from './factions/buildings';
import { exploredFor, humanIds } from './player';
import { canReach } from './regions';
import { guarded, holderOf, resonates } from './resonance';
import { amberIncoming, amberRoom, amberStock, coreCount, coreMachine, coreMachineName, supplyOn } from './supply-rules';
import type { Delivery, GameState } from './types';
import { orderUnit } from './units';
import { buildingAt, canAfford, dist, emit, fdef, log, newId, passable, pay } from './world';

/** Wóz (albo przeprowadzane stado, sim/herds) od początku stoi na drodze i nie przecina umocnień ani budynków. */
export function departure(s: GameState, x: number, y: number, mover: number, dest: { x: number; y: number }): [number, number] | null {
  for (let r = 1; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const nx = x + dx, ny = y + dy;
    if (passable(s, nx, ny) && !buildingAt(s, nx, ny) && canReach(s, mover, false, nx, ny, dest.x, dest.y + 1)) return [nx, ny];
  }
  return null;
}

function commonError(s: GameState, actor: number, destId: number): string | null {
  if (!supplyOn(s) || !s.factions[actor]?.alive || !fdef(s, actor).development || s.outcome) return 'Zaopatrzenie jest niedostępne w tej partii.';
  if (!s.settlements.some(st => st.id === destId && st.faction === actor)) return 'Wybierz własną osadę odbioru.';
  if (!amberRoom(s, actor)) return `Magazyn bursztynu: ${amberStock(s, actor)} + ${amberIncoming(s, actor)} w dostawach / ${AMBER.capacity}. Najpierw wykorzystaj rdzenie.`;
  return null;
}

export function extractionError(s: GameState, actor: number, siteId: number, destId: number): string | null {
  const common = commonError(s, actor, destId); if (common) return common;
  const site = s.sites.find(x => x.id === siteId);
  if (!site || site.type !== 'amber_nest' || !exploredFor(s, actor)[site.y * s.map.w + site.x]) return 'Najpierw odkryj Bursztynowe Gniazdo.';
  if (holderOf(site) !== actor || !resonates(s, site, actor) || (s.network ? site.data.ls !== 1 : guarded(s, site))) return 'Oczyść i przejmij gniazdo. Wrogowie przy nim wstrzymują wydobycie.';
  if ((s.deliveries ?? []).some(d => d.cargo === 'amber' && d.sourceSiteId === site.id && d.status === 'preparing')) return 'W tym gnieździe trwa wydobycie.';
  const next = s.factions[actor].flags[`amberSource.${site.id}`] ?? 0;
  if (next > s.time) return `Następne wydobycie za ${Math.ceil(next - s.time)} s.`;
  if (!canAfford(s.factions[actor], AMBER.extractionCost)) return 'Wydobycie wymaga 30 żywności i 25 materiałów.';
  const dest = s.settlements.find(st => st.id === destId)!;
  if (!s.network && !departure(s, site.x, site.y, actor, dest)) return 'Brak wolnego wyjazdu i drogi do osady odbioru.';
  return null;
}

export function orderExtraction(s: GameState, actor: number, siteId: number, destId: number): string | null {
  const error = extractionError(s, actor, siteId, destId); if (error) return error;
  pay(s.factions[actor], AMBER.extractionCost);
  s.factions[actor].flags[`amberSource.${siteId}`] = s.time + AMBER.sourceCooldown;
  (s.deliveries ??= []).push({ id: newId(s), customer: actor, supplier: actor, sourceSiteId: siteId, cargo: 'amber', amount: AMBER.batch,
    unitId: 0, settlementId: destId, status: 'preparing', startedAt: s.time, readyAt: s.time + AMBER.extractionTime });
  log(s, `Rozpoczęto wydobycie: ${AMBER.batch} bursztynu. Za ${AMBER.extractionTime} s wyruszy wóz do wybranej osady. Utrzymaj gniazdo.`, 'good', undefined, undefined, true, [actor]);
  return null;
}

export function amberTradeError(s: GameState, actor: number, supplier: number, destId: number): string | null {
  const common = commonError(s, actor, destId); if (common) return common;
  const f = s.factions[supplier];
  if (!f?.alive || f.defId !== 'dwarves' || !f.ai || !hasContact(s, actor, supplier)) return 'Najpierw odkryj siedzibę Krasnoludów.';
  if (factionRelation(s, actor, supplier) === 'war' || (f.flags[`charter.${actor}`] ?? 0) <= s.time) return 'Wymaga przymierza kupieckiego z Krasnoludami.';
  if ((s.factions[actor].flags[`amberTrade.${supplier}`] ?? 0) > s.time) return `Klan przygotuje następną partię za ${Math.ceil(s.factions[actor].flags[`amberTrade.${supplier}`] - s.time)} s.`;
  if (!canAfford(s.factions[actor], AMBER.merchantCost)) return 'Dostawa bursztynu kosztuje 100 żywności i 40 materiałów.';
  const home = s.settlements.find(st => st.faction === supplier && st.isCapital), dest = s.settlements.find(st => st.id === destId)!;
  if (!home) return 'Siedziba klanu upadła.';
  if (!s.network && !departure(s, home.x, home.y, supplier, dest)) return 'Brak przejezdnej drogi z siedziby klanu do osady odbioru.';
  return null;
}

export function orderAmberTrade(s: GameState, actor: number, supplier: number, destId: number): string | null {
  const error = amberTradeError(s, actor, supplier, destId); if (error) return error;
  const home = s.settlements.find(st => st.faction === supplier && st.isCapital)!, dest = s.settlements.find(st => st.id === destId)!;
  const pos = departure(s, home.x, home.y, supplier, dest)!;
  const u = spawnUnit(s, 'supply_cart', supplier, pos[0] + .5, pos[1] + .5);
  u.stance = 'defensive'; orderUnit(s, u, { kind: 'move', x: dest.x, y: dest.y + 1 });
  pay(s.factions[actor], AMBER.merchantCost);
  s.factions[supplier].res.food += AMBER.merchantCost.food; s.factions[supplier].res.mat += AMBER.merchantCost.mat;
  s.factions[actor].flags[`amberTrade.${supplier}`] = s.time + AMBER.merchantCooldown;
  (s.deliveries ??= []).push({ id: newId(s), supplier, customer: actor, cargo: 'amber', amount: AMBER.batch, unitId: u.id,
    settlementId: destId, status: 'travelling', startedAt: s.time });
  log(s, 'Krasnoludzki wóz z 2 bursztynu wyruszył. Ładunek trafi do magazynu dopiero po dotarciu.', 'good', home.x, home.y, true, [actor]);
  return null;
}

export function coreError(s: GameState, actor: number, unitId: number): string | null {
  const u = s.units.find(u => u.id === unitId && u.faction === actor && u.hp > 0);
  const m = coreMachineName(s);
  if (!supplyOn(s) || !u || u.type !== coreMachine(s) || s.outcome) return `Wybierz ${m.own}.`;
  if (u.amberCore) return 'Ta machina ma już rdzeń.';
  if (coreCount(s, actor) >= AMBER.coreLimit) return `Możesz utrzymywać najwyżej ${AMBER.coreLimit} machiny z rdzeniem.`;
  if (!s.buildings.some(b => b.faction === actor && b.type === 'siegeworks' && b.progress >= 1 && b.workers >= factionBuilding(s, actor, b.type).workers && dist(b.x + .5, b.y + .5, u.x, u.y) <= AMBER.workshopReach)) return `Podejdź ${m.ins} do obsadzonego Warsztatu Machin (3,5 pola).`;
  if (amberStock(s, actor) < AMBER.coreAmber) return 'Montaż wymaga 2 bursztynu dostarczonego do osady.';
  if (!canAfford(s.factions[actor], AMBER.coreCost)) return 'Montaż wymaga także 60 materiałów i 25 Esencji.';
  return null;
}

export function fitAmberCore(s: GameState, actor: number, unitId: number): string | null {
  const error = coreError(s, actor, unitId); if (error) return error;
  const u = s.units.find(u => u.id === unitId)!;
  s.factions[actor].flags.amberStock = amberStock(s, actor) - AMBER.coreAmber;
  pay(s.factions[actor], AMBER.coreCost); u.amberCore = true;
  emit({ kind: 'built', x: u.x, y: u.y });
  log(s, `Zamontowano bursztynowy rdzeń. ${coreMachineName(s).nom} zadaje teraz budowlom o 30% większe obrażenia. Po jej utracie rdzeń przepada.`, 'good', u.x, u.y, true, [actor]);
  return null;
}

function lost(s: GameState, d: Delivery, reason: string): void {
  d.status = 'lost'; d.endedAt = s.time;
  const u = s.units.find(u => u.id === d.unitId); if (u) u.hp = 0;
  log(s, `Dostawa bursztynu przepadła: ${reason}.`, 'bad', undefined, undefined, true, [d.customer]);
}

export function supplyTick(s: GameState): void {
  if (!supplyOn(s)) return;
  for (const f of humanIds(s)) if (s.factions[f].alive && !s.factions[f].flags.amberKnown && s.sites.some(site => site.type === 'amber_nest' && exploredFor(s, f)[site.y * s.map.w + site.x])) {
    s.factions[f].flags.amberKnown = 1;
    log(s, 'Bursztynowe Gniazdo może dostarczać rdzenie do machin. Oczyść je, przejmij i wybierz osadę odbioru w panelu gniazda. Alternatywą jest dostawa Krasnoludów w Kontaktach.', 'info', undefined, undefined, true, [f]);
  }
  for (const d of s.deliveries ?? []) {
    if (d.cargo !== 'amber' || d.status === 'lost' || d.status === 'delivered') continue;
    const dest = s.settlements.find(st => st.id === d.settlementId && st.faction === d.customer);
    if (!dest || !s.factions[d.customer]?.alive || s.time - d.startedAt > AMBER.transportTimeout) { lost(s, d, 'utrata osady odbioru lub przekroczenie czasu dostawy'); continue; }
    if (d.supplier !== d.customer && factionRelation(s, d.supplier, d.customer) === 'war') { lost(s, d, 'wybuchła wojna z dostawcą'); continue; }
    if (d.status === 'preparing') {
      const site = s.sites.find(site => site.id === d.sourceSiteId);
      if (!site || holderOf(site) !== d.customer || guarded(s, site)) { lost(s, d, 'utrata kontroli nad gniazdem podczas wydobycia'); continue; }
      if (!resonates(s, site, d.customer)) { d.readyAt = (d.readyAt ?? s.time) + 1; continue; }
      if (s.time < (d.readyAt ?? 0)) continue;
      const pos = departure(s, site.x, site.y, d.customer, dest);
      if (!pos) continue; // zablokowany wyjazd: nadal czeka, bez teleportowania ładunku
      const u = spawnUnit(s, 'supply_cart', d.customer, pos[0] + .5, pos[1] + .5);
      u.stance = 'defensive'; orderUnit(s, u, { kind: 'move', x: dest.x, y: dest.y + 1 });
      d.unitId = u.id; d.status = 'travelling';
      log(s, 'Wóz z 2 bursztynu wyjechał z gniazda. Możesz go eskortować; zniszczenie wozu oznacza utratę ładunku.', 'good', site.x, site.y, true, [d.customer]);
      continue;
    }
    const u = s.units.find(u => u.id === d.unitId && u.hp > 0);
    if (!u) { lost(s, d, 'wóz został zniszczony'); continue; }
    if (dist(u.x, u.y, dest.x + .5, dest.y + .5) <= 2.5) {
      s.factions[d.customer].flags.amberStock = Math.min(AMBER.capacity, amberStock(s, d.customer) + d.amount);
      d.status = 'delivered'; d.endedAt = s.time; u.hp = 0;
      log(s, `Do ${dest.name} dotarło ${d.amount} bursztynu. Wybierz ${coreMachineName(s).acc} przy Warsztacie Machin, aby zamontować rdzeń.`, 'good', dest.x, dest.y, true, [d.customer]);
    } else if (!u.order) orderUnit(s, u, { kind: 'move', x: dest.x, y: dest.y + 1 });
  }
}
