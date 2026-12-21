import { recordForestCut } from './factions/forestLaw';
import { buildingTerrain, factionBuilding } from './factions/buildings';
import { flagsFor, isHuman } from './player';
// Gospodarka: przydział robotników, produkcja, zużycie żywności, wzrost populacji.
import { BEAST_FACTION } from '../content/factions';
import { UNITS } from '../content/units';
import { flavor } from './tide';
import { resonates, siteResonance } from './resonance';
import { hubFor, isCapstone, siteMult, specMult, storageCap } from './specs';
import { rand } from './rng';
import { BEYOND_GROWTH, BEYOND_WORK } from './realm';
import { supplyOn } from './supply-rules';
import { floodReach, forestReach, tierOf, workWorkers } from './works';
import { penUpkeep } from './herds-rules';
import { recordFoodAudit } from './match-audit';
import { T } from '../content/terrain';
import type { Building, FoodBalance, GameState, Res, ResKey } from './types';
import { derived, effect, fdef, flooded, housing, idx, inMap, log } from './world';

/** Produkcja budynku na sekundę przy danej liczbie robotników. */
/** niepokój po podboju i zaraza na polach osłabiają pracę (także wydobycie kopalń, sim/mines) */
export function workMult(s: GameState, b: Building, food = false): number {
  let m = 1;
  const st = s.settlements.find((x) => x.id === b.settlementId);
  if (st && st.unrestUntil > s.time) m *= 0.4;
  // placówka ponad władzą (sim/realm): oznaczenie we flagach frakcji
  if (st && s.factions[st.faction]?.flags[`beyond${st.id}`] !== undefined) m *= BEYOND_WORK;
  // Żywność utrzymuje pozostałych po podboju mieszkańców (60%). Kary pracy
  // nie mogą zbić jej do 24% przy jednoczesnym niepokoju i przekroczeniu władzy.
  // Pozostała produkcja nadal podlega pełnym karom. Zaraza/zalanie pozostają zagrożeniem.
  if (food && st && st.unrestUntil > s.time) m = Math.max(0.6, m);
  if (b.type === 'farm' && isHuman(s, b.faction) && (s.factions[b.faction].flags.blightUntil ?? s.flags.blightUntil ?? 0) > s.time) m *= 0.6;
  return m;
}

export function buildingYield(s: GameState, b: Building, workers: number): Partial<Res> {
  const def = factionBuilding(s, b.faction, b.type, b.origin);
  if (b.progress < 1) return {};
  if (b.type === 'hearth') {
    if (flooded(s, b.x, b.y)) return {};
    const lv = s.settlements.find((x) => x.id === b.settlementId)?.level ?? 1;
    const work = workMult(s, b);
    return { food: 0.35 * lv * workMult(s, b, true), mat: 0.2 * lv * work };
  }
  if (def.convert) {
    if (workers <= 0 || flooded(s, b.x, b.y)) return {};
    const c = def.convert;
    const work = workMult(s, b);
    if (s.factions[b.faction].res[c.from] < c.fromRate * workers * work + 1) return {};
    const st = s.settlements.find((x) => x.id === b.settlementId);
    return { [c.from]: -c.fromRate * workers * work, [c.to]: c.toRate * workers * work * specMult(st, 'convert') * specMult(st, c.to) * (c.to === 'ess' ? effect(s, b.faction, 'essMult') : 1) };
  }
  const y = def.yield;
  if (!y || workers <= 0) return {};
  const wet = flooded(s, b.x, b.y);
  // rozbudowany Skraplacz stoi na palach i pracuje także pod mgłą (sim/works)
  const tier = tierOf(s, b);
  if (y.floodedOnly ? !wet : wet && !tier?.stilts) return {};
  const i = idx(s, b.x, b.y);
  const ter = s.map.terrain[i];
  const st = s.settlements.find((x) => x.id === b.settlementId);
  const mults = buildingTerrain(s, b)?.mult ?? y.terrainMult;
  let v = y.perWorker * workers * (mults[ter] ?? 0);
  if (y.silt) v *= 1 + s.map.silt[i] * y.silt * effect(s, b.faction, 'siltFarmMult') * (isCapstone(st, 'granary') ? 1.5 : 1);
  v *= siteMult(s, b.type, b.x, b.y, b.faction, b.id);
  v *= specMult(st, y.res);
  if (y.floodAdj || y.floodedOnly) v *= specMult(st, 'mist');
  if (y.floodAdj) {
    const r = floodReach(s, b);
    let n = 0;
    let tiles = 0;
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (!dx && !dy) continue;
        tiles++;
        if (inMap(s, b.x + dx, b.y + dy) && flooded(s, b.x + dx, b.y + dy)) n++;
      }
    // szerszy zasięg daje pewniejszy zbiór, nie wielokrotność: udział zalanych pól przeliczony na 8 sąsiadów
    const eq = r === 1 ? n : ((n * 8) / tiles) * (1 + 0.25 * (r - 1));
    v += y.floodAdj * eq * workers * (y.terrainMult[ter] ?? 1);
  }
  if (tier?.yieldMult) v *= tier.yieldMult;
  if (y.res === 'ess') v *= effect(s, b.faction, 'essMult');
  if (y.floodAdj || y.floodedOnly) v *= flavor(s).mistYield;
  return { [y.res]: v * workMult(s, b, y.res === 'food') };
}

const PRIORITY: Record<string, number> = { farm: 0, nets: 1, lumber: 2, condenser: 3, workshop: 4 };

export function updateEconomy(s: GameState, dt: number): void {
  const d = derived(s);
  for (const f of s.factions) {
    if (!f.alive || f.id === BEAST_FACTION) {
      delete d.rates[f.id];
      delete d.food[f.id];
      continue;
    }
    const def = fdef(s, f.id);
    const rate = { food: 0, mat: 0, ess: 0 };
    const food: FoodBalance = { production: 0, population: 0, army: 0, mounts: 0, growth: 0, settlements: [] };
    // Konwersje rezerwują istniejący zapas w całym państwie: każda Pracownia nie może
    // ponownie zużyć tych samych materiałów widocznych przed rozliczeniem tej sekundy.
    const committed: Res = { food: 0, mat: 0, ess: 0 };
    const mine = s.buildings.filter((b) => b.faction === f.id);
    for (const st of s.settlements) {
      if (st.faction !== f.id) continue;
      const blds = mine.filter((b) => b.settlementId === st.id);
      // przydział robotników po kolei, najpierw żywność gdy jej brakuje
      // priorytet ustawiony przez gracza idzie pierwszy, potem domyślny porządek
      const focusRank = (b: Building) => {
        if (!st.focus) return 0;
        const d = factionBuilding(s, b.faction, b.type, b.origin);
        // priorytet „Urobek” obsadza najpierw kopalnie (sim/mines)
        const res = d.yield?.res ?? d.convert?.to ?? (d.ore ? 'ore' : undefined);
        return res === st.focus ? -10 : 0;
      };
      const workplaces = blds
        .filter((b) => b.progress >= 1 && workWorkers(s, b) > 0)
        .sort((a, b) => focusRank(a) - focusRank(b) || (PRIORITY[a.type] ?? 5) - (PRIORITY[b.type] ?? 5) || a.id - b.id);
      let free = Math.floor(st.pop);
      for (const b of workplaces) b.workers = 0;
      const assign = (b: Building) => {
        const n = Math.min(free, workWorkers(s, b) - b.workers);
        b.workers += n; free -= n;
      };
      // Wybrany priorytet żywności naprawdę wyprzedza zaplecze wojskowe.
      if (st.focus === 'food') for (const b of workplaces) if (focusRank(b) < 0) assign(b);
      // zaplecze Koszar ma obsadę przed produkcją: bez niej osada nie szkoli swojego wojska
      for (const b of workplaces) {
        if (!factionBuilding(s, b.faction, b.type, b.origin).facility || free <= 0) continue;
        // rozbudowane Stajnie mają więcej stajennych (sim/herds)
        assign(b);
      }
      if (st.focus) {
        for (const b of workplaces) {
          if (focusRank(b) >= 0) continue;
          assign(b);
        }
      }
      let progress = true;
      while (free > 0 && progress) {
        progress = false;
        for (const b of workplaces) {
          if (free <= 0) break;
          if (b.workers < workWorkers(s, b)) {
            b.workers++;
            free--;
            progress = true;
          }
        }
      }
      const local = { id: st.id, production: 0, population: st.pop * 0.1 * def.mods.foodUse, growth: 0 };
      for (const b of blds) {
        const y = buildingYield(s, b, b.workers);
        const inputs = (Object.keys(y) as ResKey[]).filter(k => (y[k] ?? 0) < 0);
        if (inputs.some(k => f.res[k] - committed[k] < -(y[k] ?? 0) * dt + 1)) continue;
        for (const k of inputs) committed[k] -= (y[k] ?? 0) * dt;
        rate.food += y.food ?? 0;
        local.production += y.food ?? 0;
        rate.mat += y.mat ?? 0;
        rate.ess += y.ess ?? 0;
      }
      rate.food -= local.population;
      food.production += local.production;
      food.population += local.population;
      food.settlements.push(local);
    }
    for (const u of s.units) if (u.faction === f.id && u.hp > 0) food.army += UNITS[u.type].upkeep;
    rate.food -= food.army;
    // bladorogi w Stajniach jedzą także wtedy, gdy czekają na jeźdźca albo dorastają (sim/herds)
    food.mounts = penUpkeep(s, f.id);
    rate.food -= food.mounts;
    // rezonans: dochód z miejsc mocy, które frakcja trzyma
    for (const site of s.sites) {
      const echo = siteResonance(s, site.type, f.id)?.income;
      if (echo && !(supplyOn(s) && site.type === 'amber_nest') && resonates(s, site, f.id)) {
        rate[echo.res] += echo.rate;
        if (echo.res === 'food') food.production += echo.rate;
      }
    }

    if (isHuman(s, f.id) || f.ai) harvestForest(s, f.id, dt);

    f.res.food += rate.food * dt;
    f.res.mat += rate.mat * dt;
    f.res.ess += rate.ess * dt;
    d.rates[f.id] = rate;

    f.res.food = Math.min(f.res.food, storageCap(s, f.id, 'food'));
    f.res.mat = Math.min(f.res.mat, storageCap(s, f.id, 'mat'));
    const starving = f.res.food <= 0;
    let lostPopulation = 0;
    if (starving) f.res.food = 0;
    for (const st of s.settlements) {
      if (st.faction !== f.id) continue;
      const cap = housing(s, st);
      if (starving) {
        const before = st.pop;
        st.pop = Math.max(1, st.pop - 0.05 * dt);
        lostPopulation += before - st.pop;
      } else if (st.pop < cap && f.res.food > 8 && st.unrestUntil <= s.time) {
        // przyrost kosztuje żywność: nadwyżki zamieniają się w ludzi
        // duże osady rosną wolniej
        const crowd = st.pop > 25 ? 25 / st.pop : 1;
        const beyond = f.flags[`beyond${st.id}`] !== undefined ? BEYOND_GROWTH : 1;
        const grow = Math.min(cap - st.pop, (0.025 + Math.min(f.res.food, 150) / 6000) * crowd * beyond * specMult(st, 'growth') * dt);
        st.pop += grow;
        f.res.food -= grow * 10;
        const cost = dt > 0 ? grow * 10 / dt : 0;
        food.growth += cost;
        const local = food.settlements.find(x => x.id === st.id);
        if (local) local.growth = cost;
      } else if (st.pop > cap) {
        st.pop = Math.max(cap, st.pop - 0.05 * dt);
      }
    }
    rate.food -= food.growth;
    d.food[f.id] = food;
    recordFoodAudit(s, f.id, food, rate.food, starving, lostPopulation, dt);
    if (starving && isHuman(s, f.id) && (flagsFor(s, f.id).starveLog ?? -99) < s.time - 30) {
      flagsFor(s, f.id).starveLog = s.time;
      log(s, 'Głód! Spichlerze są puste, ludzie odchodzą.', 'bad', undefined, undefined, true, [f.id]);
    }
  }
}

const CUT_RATE = 0.012;
const REGROW = 0.0006;

/** Wyrąb: pracujące obozy drwali wyniszczają pobliski las, który powoli odrasta. */
function harvestForest(s: GameState, f: number, dt: number): void {
  const { w, h, terrain, cut } = s.map;
  const d = derived(s);
  if (isHuman(s, f) || s.factions[f].ai) {
    for (const b of s.buildings) {
      if (b.faction !== f || b.type !== 'lumber' || b.progress < 1 || b.workers <= 0 || flooded(s, b.x, b.y)) continue;
      const rule = buildingTerrain(s, b);
      if (rule?.forestIndependent?.includes(terrain[b.y * w + b.x])) continue;
      // pole z największym zapasem w zasięgu 5×5 (Leśniczówka 7×7), z lekkim losowaniem
      const r = forestReach(s, b);
      let best = -1;
      let bv = -1;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const x = b.x + dx;
          const y = b.y + dy;
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          const i = y * w + x;
          if (terrain[i] !== T.FOREST || cut[i] >= 0.98) continue;
          const v = 1 - cut[i] + rand(s) * 0.5 - (Math.abs(dx) + Math.abs(dy)) * 0.05;
          if (v > bv) {
            bv = v;
            best = i;
          }
        }
      if (best >= 0) {
        const before = cut[best];
        const saw = hubFor(s, 'lumber', b.x, b.y, b.faction);
        const slow = saw ? factionBuilding(s, saw.faction, saw.type, saw.origin).hub!.slowCut ?? 1 : 1;
        cut[best] = Math.min(1, before + CUT_RATE * slow * b.workers * dt);
        recordForestCut(s,b.faction,best,cut[best]-before);
        if (Math.floor(before * 3) !== Math.floor(cut[best] * 3)) d.cutVersion++;
      }
    }
    // Leśniczówka i Ciesielnia sadzą las: wycięty bór w ich zasięgu odrasta szybciej (każde pole raz)
    const planted = new Set<number>();
    for (const b of s.buildings) {
      if (b.faction !== f || b.type !== 'lumber' || b.progress < 1 || b.workers <= 0) continue;
      const tier = tierOf(s, b);
      if (!tier?.regrow) continue;
      const r = tier.forest ?? 2;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const x = b.x + dx;
          const y = b.y + dy;
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          const i = y * w + x;
          if (terrain[i] !== T.FOREST || cut[i] <= 0 || planted.has(i)) continue;
          planted.add(i);
          const before = cut[i];
          cut[i] = Math.max(0, before - REGROW * (tier.regrow - 1) * dt);
          if (Math.floor(before * 3) !== Math.floor(cut[i] * 3)) d.cutVersion++;
        }
    }
  }
  if (f !== s.factions.find(x=>x.alive&&x.id!==BEAST_FACTION)?.id) return;
  // Odrost raz na gospodarkę, również po eliminacji pierwszego gracza.
  for (let i = 0; i < cut.length; i++) {
    if (cut[i] <= 0) continue;
    const before = cut[i];
    cut[i] = Math.max(0, before - REGROW * dt);
    if (Math.floor(before * 3) !== Math.floor(cut[i] * 3)) d.cutVersion++;
  }
}
