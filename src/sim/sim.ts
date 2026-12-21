import { factionStoriesTick } from './factions/stories';
import { contactsTick } from './factions/contacts';
import { creaturesTick } from './creatures';
import { holdTick, initHolds } from './resonance';
import { ritualsTick } from './rituals';
import { humanIds, withPlayer } from './player';
import { expireEvents } from './events';
// Główna pętla symulacji. Stały krok czasu, niezależny od renderowania.
import { updateAI } from './ai';
import { garrisonRegen, recomputeTerritory, repairFortifications, updateConstructionAndTraining } from './build';
import { updateEconomy } from './economy';
import { worldEvents } from './events';
import { updateObjectives } from './objectives';
import { depositSilt, spawnBeasts, updateTide } from './tide';
import type { GameState } from './types';
import { updateAuras, updateDefenses, updateUnits } from './units';
import { updateVision } from './vision';
import { cultureTick } from './culture';
import { recruitTick } from './recruit';
import { leviathanTick } from './leviathan';
import { CHRONICLE_EVERY, recordSample } from './chronicle';
import { derived, recomputeAnchor } from './world';
import { realmTick } from './realm';
import { strongholdTick } from './strongholds';
import { wildlifeTick } from './wildlife/index';
import { supplyTick } from './supply';
import { herdsTick } from './herds';
import { minesTick } from './mines';
import { updateShells } from './siege';
import { applyReadyArmyOrders } from './army-orders';

export const TICK = 0.1;

function crossed(s: GameState, period: number): boolean {
  if (s.flags.preciseTicks === 1) {
    // Wszystkie okresy są wielokrotnością TICK. 4.1 - .1 bywa mniejsze od 4,
    // więc odejmowanie sekund potrafiło uruchomić ten sam okres ponownie.
    const now = Math.round(s.time / TICK), every = Math.round(period / TICK);
    return Math.floor(now / every) !== Math.floor((now - 1) / every);
  }
  // Dawne światy zachowują rytm swojej zapisanej symulacji.
  return Math.floor(s.time / period) !== Math.floor((s.time - TICK) / period);
}

/** Jeden krok symulacji (TICK sekund gry). */
export function tick(s: GameState): void {
  if (s.showcase?.mode === 'inspect') return;
  if (s.outcome || (!s.multiplayer && s.events.length)) return;
  s.time = Math.round((s.time + TICK) * 1000) / 1000;
  const d = derived(s);
  if (d.anchorDirty) recomputeAnchor(s);

  updateTide(s, TICK);
  updateConstructionAndTraining(s, TICK);
  applyReadyArmyOrders(s);
  updateUnits(s, TICK);
  updateDefenses(s, TICK);
  // pociski łukiem (sim/siege) spadają po ruchu i ostrzale: kto zszedł z miejsca uderzenia, ten uniknął
  updateShells(s);
  updateAuras(s, TICK);
  garrisonRegen(s, TICK);

  if (crossed(s, 1)) {
    holdTick(s, 1);
    strongholdTick(s);
    realmTick(s);
    updateEconomy(s, 1);
    recruitTick(s);
    repairFortifications(s, 1);
    depositSilt(s);
    if (!s.showcase || s.showcase.variant==='world') for (const actor of humanIds(s)) if (s.factions[actor].alive) withPlayer(s, actor, () => { worldEvents(s); updateObjectives(s); });
    if (s.multiplayer) expireEvents(s);
    leviathanTick(s);
    ritualsTick(s);
    creaturesTick(s);
    wildlifeTick(s);
    supplyTick(s);
    herdsTick(s);
    minesTick(s);
    contactsTick(s);
    factionStoriesTick(s);
  }
  if (crossed(s, CHRONICLE_EVERY)) recordSample(s);
  if (crossed(s, 2)) {
    if (!s.showcase || s.showcase.variant==='world') spawnBeasts(s);
    cultureTick(s);
  }
  if (crossed(s, 0.5)) updateAI(s);
  if (d.territoryDirty || crossed(s, 5)) recomputeTerritory(s);
  if (crossed(s, 0.3)) updateVision(s);
}

/** Przygotowanie pochodnych danych po wczytaniu lub utworzeniu świata. */
export function prime(s: GameState): void {
  if(s.multiplayer)s.map.explored=s.multiplayer.players[0].explored;
  const d = derived(s);
  recomputeAnchor(s);
  recomputeTerritory(s);
  initHolds(s);
  updateVision(s);
  d.terrainVersion++;
}
