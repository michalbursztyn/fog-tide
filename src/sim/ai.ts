import { humanResearch } from '../content/factions/kin';
import { factionBuilding } from './factions/buildings';
import { regionalAI } from './factions/regionalAI';
import { worldRole } from './factions/roles';
import { humanIds, isHuman, withPlayer, exploredFor } from './player';
import { applyDiscovery, queueEvent } from './events';
import { DISCOVERIES } from '../content/discoveries';
// Wspólne usługi gospodarki i rekrutacji; profile oraz moduły społeczności wybierają własne zachowanie.
import { BUILDINGS, cultureTerrainFor } from '../content/buildings';
import { BEAST_FACTION, FACTIONS } from '../content/factions';
import { T } from '../content/terrain';
import { UNITS } from '../content/units';
import { enqueueTraining, foundError, placeBuilding, placementError, spawnUnit, freeTileNear, upgradeSettlement, settlementForTile } from './build';
import { isWork, plotError, upgradeWork, upgradeWorkError, worksIn, worksRules } from './works';
import { WORK_LINES, WORK_TIERS } from '../content/works';
import { rand } from './rng';
import { tidePhase } from './tide';
import type { Building, Faction, GameState, Settlement, Site, Unit } from './types';
import { blocksTile, buildingAt, canAfford, derived, dist, garrisonMax, hostile, housing, idx, inMap, log, newId, settlementRadius, says } from './world';
import { orderUnit, towerDamageMult } from './units';
import { commandCap, commandUsed, siteMult } from './specs';
import { SPECS } from '../content/specs';
import { diplomacyTick, recallExpedition, targetScore } from './diplomacy';
import { SITES, type ResonancePower } from '../content/sites';
import { castRitual, ritualCost, ritualError } from './rituals';
import { CARAVAN, SHELLBACK_REACH, passiveTarget, shellback } from './creatures';
import { HOLD_R, claimant, guarded, holdable, holderOf } from './resonance';
import { canReach } from './regions';
import { guardLevel, planOf, plannable, reserveFor } from './recruit';
import { affinityOf, barracksOf, developed, facilityFor, facilityPlacementError, facilityUnlocked } from './military';

export function updateAI(s: GameState): void {
  for (const f of s.factions) {
    if (!f.ai || !f.alive) continue;
    if (s.time < f.ai.thinkAt) continue;
    f.ai.thinkAt = s.time + 2;
    think(s, f);
  }
}

function think(s: GameState, f: Faction): void {
  const def = FACTIONS[f.defId];
  const prof = def.ai!;
  const ai = f.ai!;
  if (worldRole(s,f.id)) { research(s,f); regionalAI(s, f, { economy, recruit: aiRecruit }); return; }
  const mine = s.settlements.filter((st) => st.faction === f.id);
  if (!mine.length) return;
  const capital = mine.find((st) => st.isCapital) ?? mine[0];
  const minutes = s.time / 60;

  for (const st of mine) economy(s, f, st);
  if (developed(s, f.id)) aiFacilities(s, f, mine);
  research(s, f);
  // rozbudowa osad, gdy stać
  for (const st of mine) if (f.res.mat > 200 && upgradeSettlement(s, st, aiSpec(s, f, st))) break;
  for (const actor of humanIds(s)) withPlayer(s, actor, () => diplomacyTick(s, f));

  const units = s.units.filter((u) => u.faction === f.id);
  const army = units.filter((u) => !UNITS[u.type].canFound);
  const diff = s.flags.difficulty ?? 1;
  const rich = f.res.food > 250 && f.res.mat > 200 ? 1.4 : 1;
  // większe państwo wystawia nieco większą armię (najwyżej o połowę); resztę ogranicza dowodzenie
  const realm = Math.min(1.5, 1 + 0.05 * Math.max(0, mine.length - 4));
  const target = Math.floor((3 + minutes * prof.aggression * diff) * rich * realm);

  // szkolenie: gdy wszystkie cele są umocnione albo otoczone murem, więcej machin i ciężkich jednostek
  let strike = 0;
  for (const u of army) strike += strikePower(u.type);
  const walled = s.time > 600 && enemyWalls(s, f) >= 6;
  const fortified = walled || (s.time > 600 && fortifiedRatio(s, f, strike) > 0.9);
  aiRecruit(s, f, mine, capital, army, target, fortified);

  // zarodniki rodzą się same
  if (def.mods.spawn && s.time >= ai.sporeAt) {
    ai.sporeAt = s.time + 50;
    if (army.length < target * 1.3) {
      for (const st of mine) {
        const p = freeTileNear(s, st.x, st.y, 3);
        if (p) spawnUnit(s, 'sporeling', f.id, p[0] + 0.5, p[1] + 0.5);
      }
    }
  }

  // ekspansja
  const settlers = units.filter((u) => UNITS[u.type].canFound);
  if (mine.length + settlers.length < (s.flags.worldFactions ? (prof.realmLimit ?? prof.maxSettlements) : prof.maxSettlements) && s.time - ai.lastExpand > (s.flags.worldFactions ? (prof.expansionDelay ?? 110) : 110) && s.time > 140 && capital.pop >= 9 && f.res.food > 60) {
    if (enqueueTraining(s, capital, 'settlers')) ai.lastExpand = s.time;
  }
  for (const u of settlers) {
    if (u.order) continue;
    const spot = findSettleSpot(s, f, mine, prof.favoredTerrain ?? []);
    if (spot) orderUnit(s, u, { kind: 'found', x: spot[0], y: spot[1] });
  }

  // obrona
  const attacked = mine.find((st) => s.time - st.lastAttacked < 6);
  if (attacked) {
    for (const u of army) {
      if (u.order && u.order.kind !== 'amove') continue;
      if (dist(u.x, u.y, attacked.x, attacked.y) < 16 && (!u.order || s.time - attacked.lastAttacked < 6)) {
        if (!u.order || dist(u.x, u.y, attacked.x, attacked.y) < 8) orderUnit(s, u, { kind: 'amove', x: attacked.x, y: attacked.y });
      }
    }
  }

  // atak
  const tt = ai.targetSettlementId !== null ? s.settlements.find((x) => x.id === ai.targetSettlementId) : undefined;
  if (tt && (tt.faction === f.id || !hostile(s, f.id, tt.faction))) ai.targetSettlementId = null;

  // trwająca wyprawa: odwrót, gdy poniesie zbyt duże straty
  if (ai.expedition) {
    const ex = ai.expedition;
    const alive = s.units.filter((u) => ex.units.includes(u.id));
    const goal = s.settlements.find((x) => x.id === ex.targetId);
    let p = 0;
    for (const u of alive) p += (UNITS[u.type].hp / 40 + UNITS[u.type].dmg / 3) * (0.4 + 0.6 * (u.hp / UNITS[u.type].hp));
    if (!goal || goal.faction === f.id || !hostile(s, f.id, goal.faction)) {
      // po zdobyciu osady wyprawa szybko wybiera kolejny cel, zamiast czekać kilka minut
      if (goal?.faction === f.id && alive.length >= 4) ai.attackAt = Math.min(ai.attackAt, s.time + 40);
      ai.expedition = null;
      ai.targetSettlementId = null;
      for (const u of alive) if (u.order?.kind === 'amove') u.order = null;

    } else if (alive.length && p >= ex.power * 0.35) {
      aiExpeditionRituals(s, f, alive, goal);
    } else if (p < ex.power * 0.35) {
      if (isHuman(s, goal.faction)) log(s, `${says(s, f.id, 'wycofuje', 'wycofują')} się spod osady ${goal.name}!`, 'good', goal.x, goal.y, true, [goal.faction]);
      recallExpedition(s, f.id);
      ai.attackAt = s.time + 160 + rand(s) * 60;
    }
  }

  // próg rośnie z kolejnymi wyprawami, ale nie bez końca (dawniej w późnej grze blokował ataki)
  const threshold = Math.min(16, 6 + ai.attacks * 2);
  const tideOk = !prof.tideRaider || (tidePhase(s) > 0.25 && tidePhase(s) < 0.7) || ai.attacks > 2;
  if (!ai.expedition && s.time >= ai.attackAt && army.length >= threshold && tideOk) {
    // straże przy miejscach mocy zostają na posterunkach
    const sorted = army.filter((u) => !postedAt(s, u)).sort((a, b) => dist(a.x, a.y, capital.x, capital.y) - dist(b.x, b.y, capital.x, capital.y));
    const send = sorted.slice(Math.min(3, Math.floor(army.length * 0.25)));
    let myPower = 0;
    for (const u of send) myPower += UNITS[u.type].hp / 40 + UNITS[u.type].dmg / 3;
    let strikeSent = 0;
    for (const u of send) strikeSent += strikePower(u.type);
    // zebrana pełna armia może uderzyć także na silniej bronione cele
    const massed = army.length >= target || commandUsed(s, f.id) >= commandCap(s, f.id) - 2;
    const goal = pickTarget(s, f, capital, prof.playerBias, strikeSent, massed ? 1.3 : 0.9);
    if (goal) {
      ai.targetSettlementId = goal.id;
      ai.attacks++;
      ai.attackAt = s.time + 140 + rand(s) * 80;
      ai.expedition = { targetId: goal.id, power: myPower, units: send.map((u) => u.id) };
      // bogata AI zmiękcza cel Mgławcami, zanim dojdzie armia
      if (f.res.ess > ritualCost(s, f.id, 'beckon') + 250 && !ritualError(s, f.id, 'beckon', goal.x + 0.5, goal.y + 0.5)) castRitual(s, f.id, 'beckon', goal.x + 0.5, goal.y + 0.5);
      for (const u of send) orderUnit(s, u, { kind: 'amove', x: goal.x, y: goal.y });
      if (isHuman(s, goal.faction) && exploredFor(s, goal.faction)[goal.y * s.map.w + goal.x]) {
        // zwiadowcy gracza dostrzegają wymarsz
        log(s, `Zwiadowcy donoszą: ${says(s, f.id, 'wyrusza', 'wyruszają')} na wojnę w stronę osady ${goal.name}!`, 'bad', goal.x, goal.y, true, [goal.faction]);
      }
    } else ai.attackAt = s.time + 30;
  }
  // Dźwigacz na postoju niedaleko: oddział idzie zebrać plon z jego grzbietu
  const sb = shellback(s);
  if (sb && !sb.order && (s.flags.shellbackRestUntil ?? 0) > s.time + 15 && dist(sb.x, sb.y, capital.x, capital.y) < 22) {
    const near = army.filter((u) => dist(u.x, u.y, sb.x, sb.y) < SHELLBACK_REACH).length;
    if (near < 4) {
      const free = army.filter((u) => !u.order && !u.autoTarget && !isSiegeKit(u.type) && !ai.expedition?.units.includes(u.id)).slice(0, 5);
      if (free.length >= 3) for (const u of free) orderUnit(s, u, { kind: 'move', x: sb.x + (rand(s) - 0.5) * 2, y: sb.y + (rand(s) - 0.5) * 2 });
    }
  }

  aiSites(s, f, army, mine);

  // obrona rytuałem kultury: atakowana osada dostaje Zarodniki (Grzybnia) albo odrasta (Szklani)
  const besieged = mine.find((st) => s.time - st.lastAttacked < 8 && st.garrison < garrisonMax(s, st) * 0.6);
  if (besieged && f.res.ess > 250) {
    const rite = f.defId === 'spore' ? 'bloom' : f.defId === 'glass' ? 'eternal' : null;
    if (rite && !ritualError(s, f.id, rite, besieged.x + 0.5, besieged.y + 0.5)) castRitual(s, f.id, rite, besieged.x + 0.5, besieged.y + 0.5);
  }

  // nadwyżka Esencji w późnej grze: Mgławce na najbliższą wrogą osadę, Cisza w wysokim przypływie
  if (f.res.ess > 1200) {
    const foe = s.settlements.filter((st) => hostile(s, f.id, st.faction) && st.faction !== BEAST_FACTION && !(isHuman(s, st.faction) && s.time < 660))
      .sort((a, b) => dist(a.x, a.y, capital.x, capital.y) - dist(b.x, b.y, capital.x, capital.y))[0];
    if (foe && !ritualError(s, f.id, 'beckon', foe.x + 0.5, foe.y + 0.5)) castRitual(s, f.id, 'beckon', foe.x + 0.5, foe.y + 0.5);
    else if (s.tide.level > 0.4 && FACTIONS[f.defId].mods.mistImmune && !ritualError(s, f.id, 'silence')) castRitual(s, f.id, 'silence');
  }

  // cudza karawana blisko stolicy: AI z przewagą łupi ją, gdy nie toczy wyprawy (i godzi się na Klątwę Masek)
  const cv = s.units.find((u) => u.type === CARAVAN && u.hp > 0);
  const cvGoal = cv ? s.settlements.find((st) => st.id === s.flags.caravanGoal) : undefined;
  if (cv && cvGoal && cvGoal.faction !== f.id && !ai.expedition && army.length >= 12 && dist(cv.x, cv.y, capital.x, capital.y) < 14 && hostile(s, f.id, cvGoal.faction)) {
    const free = army.filter((u) => !u.order && !u.autoTarget && !isSiegeKit(u.type)).slice(0, 6);
    if (free.length >= 4) for (const u of free) orderUnit(s, u, { kind: 'attack', targetId: cv.id });
  }

  // posiłki dla trwającej wyprawy
  if (ai.targetSettlementId !== null) {
    const goal = s.settlements.find((x) => x.id === ai.targetSettlementId);
    if (goal) {
      const idle = army.filter((u) => !u.order && !u.autoTarget && dist(u.x, u.y, capital.x, capital.y) < 6);
      if (idle.length >= 4)
        for (const u of idle.slice(2)) {
          orderUnit(s, u, { kind: 'amove', x: goal.x, y: goal.y });
          ai.expedition?.units.push(u.id);
        }
    }
  }

  // trybut
  if (prof.demandsTribute && s.time >= ai.demandAt) {
    ai.demandAt = s.time + 400 + rand(s) * 200;
    for (const actor of humanIds(s)) {
      if (s.factions[actor].alive && hostile(s, f.id, actor) && s.time > 300 && !s.events.some(e => e.eventId === 'tribute' && (e.faction ?? 0) === actor))
        queueEvent(s, { id: newId(s), eventId: 'tribute', siteId: null, vars: { amount: Math.round(25 + minutes * 2.5) }, faction: actor });
    }
  }
}

/**
 * Pobór SI: ten sam plan armii i to samo wykonanie co u gracza (sim/recruit.ts). SI ustala stały skład
 * według swoich wag (machiny tylko przy umocnionych celach), a straty uzupełniają się same we wszystkich
 * osadach z Koszarami, bez dawnego limitu jednej jednostki na dwie sekundy dla całego państwa.
 * Ochrona zaplecza zależy od sytuacji: zwykle pełna, w wojnie pobór wojenny, przy oblężeniu krótka mobilizacja.
 */
function aiRecruit(s: GameState, f: Faction, mine: Settlement[], capital: Settlement, army: Unit[], target: number, fortified: boolean): void {
  const prof = FACTIONS[f.defId].ai!;
  const plan = planOf(s, f.id);
  const top = Math.max(...mine.map((st) => st.level ?? 1));
  const can = new Set(plannable(s, f.id));
  const ready = prof.army.filter((a) => (!UNITS[a.unit].requires || f.discoveries.includes(UNITS[a.unit].requires!)) && (UNITS[a.unit].minLevel ?? 1) <= top);
  // bohater: jeden, szkolony osobno, gdy armia jeszcze rośnie
  const hero = ready.find((a) => UNITS[a.unit].hero);
  if (hero && army.length < target && army.length >= 6 && f.res.ess > (UNITS[hero.unit].cost.ess ?? 0) + 30) {
    // bohater też nie wyludnia osady: tylko tam, gdzie zostanie ochrona zaplecza
    const level = guardLevel(s, plan);
    for (const st of mine) if (st.pop - UNITS[hero.unit].pop >= reserveFor(s, st, level) && enqueueTraining(s, st, hero.unit)) break;
  }
  const pool = ready.filter((a) => can.has(a.unit));
  const kitShare = fortified ? 0.25 : 0.12;
  const weight = (a: { unit: string; weight: number }) => a.weight * (fortified && (UNITS[a.unit].siege ?? 1) >= 2 ? 1.8 : 1);
  const total = pool.reduce((n, a) => n + weight(a), 0);
  const keep: Record<string, number> = {};
  for (const a of pool) {
    let n = Math.round((target * weight(a)) / Math.max(0.001, total));
    if (isSiegeKit(a.unit)) n = Math.min(n, Math.floor(target * kitShare));
    if (n > 0) keep[a.unit] = n;
  }
  plan.keep = keep;
  plan.orders = {};
  // zbiórka przy stolicy: stamtąd SI wysyła posiłki i wyprawy
  plan.rally = mine.length > 1 ? { x: capital.x, y: capital.y } : null;
  const attacked = mine.some((st) => s.time - st.lastAttacked < 60);
  const besieged = mine.find((st) => s.time - st.lastAttacked < 8 && st.garrison < garrisonMax(s, st) * 0.6);
  plan.guard = f.ai!.expedition || attacked || (s.time > 600 && army.length < target * 0.6) ? 'war' : 'economy';
  if (besieged && army.length < target * 0.5 && plan.crisisUntil <= s.time) plan.crisisUntil = s.time + 60;
}

/**
 * Rytuały w trakcie wyprawy: Zalew na umocnioną osadę, gdy armia stoi pod murami,
 * Oczyszczenie, gdy oddział jest mocno poraniony. AI zostawia zapas Esencji na odkrycia.
 */
function aiExpeditionRituals(s: GameState, f: Faction, alive: Unit[], goal: Settlement): void {
  let cx = 0, cy = 0, hurt = 0;
  for (const u of alive) {
    cx += u.x;
    cy += u.y;
    if (u.hp < UNITS[u.type].hp * 0.55) hurt++;
  }
  cx /= alive.length;
  cy /= alive.length;
  const reserve = 120;
  if (dist(cx, cy, goal.x + 0.5, goal.y + 0.5) < 8) {
    const towers = s.buildings.filter((b) => b.faction === goal.faction && BUILDINGS[b.type].attack && dist(b.x, b.y, goal.x, goal.y) < 7).length;
    if (towers >= 2 && f.res.ess > ritualCost(s, f.id, 'flood') + reserve && !ritualError(s, f.id, 'flood', goal.x + 0.5, goal.y + 0.5))
      castRitual(s, f.id, 'flood', goal.x + 0.5, goal.y + 0.5);
  }
  if (alive.length >= 6 && hurt >= alive.length * 0.5 && f.res.ess > ritualCost(s, f.id, 'purify') + reserve && !ritualError(s, f.id, 'purify', cx, cy))
    castRitual(s, f.id, 'purify', cx, cy);
}

/** jednostki do łamania umocnień, które nie walczą z wojskiem (taran, pękacz, soczewnica) */
function isSiegeKit(type: string): boolean {
  const d = UNITS[type];
  return !!d.structuresOnly || !!d.dazzle;
}

/** ile ukończonych odcinków muru mają wrodzy sąsiedzi (liczone co myśl, mury są rzadkie) */
function enemyWalls(s: GameState, f: Faction): number {
  if (!derived(s).wallCount) return 0;
  let n = 0;
  for (const b of s.buildings) if (BUILDINGS[b.type].wall && b.progress >= 1 && hostile(s, f.id, b.faction)) n++;
  return n;
}

/** szacunek obrony osady: garnizon i wojsko w pobliżu */
function defense(s: GameState, st: Settlement): number {
  let p = st.garrison / 40;
  for (const u of s.units) {
    if (u.faction !== st.faction || dist(u.x, u.y, st.x, st.y) > 9) continue;
    const d = UNITS[u.type];
    if (d.dmg) p += d.hp / 40 + d.dmg / 3;
  }
  for (const b of s.buildings) {
    const atk = factionBuilding(s,b.faction,b.type,b.origin).attack;
    if (b.settlementId === st.id && atk && b.progress >= 1) p += factionBuilding(s,b.faction,b.type,b.origin).hp / 40 + (atk.dmg * towerDamageMult(s, b)) / 3;
    // mur sam nie strzela, ale zatrzymuje napastników pod ostrzałem
    else if (b.settlementId === st.id && BUILDINGS[b.type].wall && b.progress >= 1) p += 0.15;
  }
  return p;
}

/** siła uderzenia jednostki przeciw umocnieniom: machiny i ciężkie jednostki liczą się mocniej */
function strikePower(type: string): number {
  const d = UNITS[type];
  // Soczewnica nie bije, ale gasi wieże: liczy się jak średni wojownik
  if (d.dazzle) return 2.5;
  if (d.burst) return d.burst.dmg / 25;
  if (!d.dmg) return 0;
  return (d.hp / 40 + d.dmg / 3) * ((d.siege ?? 1) >= 2 ? 1.3 : 1) * (d.rangedArmor ? 1.15 : 1);
}

/** do tej chwili (s) SI nie planuje wypraw na inną SI: żadna nie pożera sąsiada w 10. minucie i nie rośnie w potwora */
export const AI_PEACE = 900;

/**
 * Okres ochronny na starcie: gracz ma czas się rozwinąć, a cywilizacje SI nie najeżdżają się nawzajem.
 * Dotyczy tylko zaplanowanych wypraw; potyczki przy granicy i stwory działają jak zwykle.
 */
function startProtected(s: GameState, st: Settlement): boolean {
  if (st.faction === BEAST_FACTION) return false;
  if (isHuman(s, st.faction)) return s.time < 660 / (s.flags.difficulty ?? 1);
  return s.time < AI_PEACE;
}

/** jak bardzo najsłabszy dostępny cel przewyższa siłę armii (powyżej 1: wszystko silniejsze) */
function fortifiedRatio(s: GameState, f: Faction, strike: number): number {
  let best = Infinity;
  for (const st of s.settlements) {
    if (!hostile(s, f.id, st.faction) || startProtected(s, st)) continue;
    best = Math.min(best, defense(s, st) / Math.max(1, strike));
  }
  return best === Infinity ? 0 : best;
}

/** Odkrycia obsługiwane przez planowanie gospodarki i dobór dostępnego wojska AI. */


/** AI płaci za odkrycia Esencją jak gracz; zostawia zapas na wojsko i wieże */
function research(s: GameState, f: Faction): void {
  const next = (FACTIONS[f.defId].ai?.research ?? (f.defId === 'kin' ? humanResearch : [])).find((id) => !f.discoveries.includes(id));
  if (!next) return;
  const cost = DISCOVERIES[next].cost;
  if (f.res.ess < cost + 30) return;
  f.res.ess -= cost;
  f.discoveries.push(next);
  applyDiscovery(s, f.id, next);
}

function pickTarget(s: GameState, f: Faction, capital: Settlement, playerBias: number, myPower: number, reach = 0.9): Settlement | null {
  let best: Settlement | null = null;
  let bs = Infinity;
  const heart = s.buildings.find((b) => b.type === 'heart' && b.faction !== f.id && b.progress < 1);
  for (const st of s.settlements) {
    if (!hostile(s, f.id, st.faction) || startProtected(s, st)) continue;
    const def = defense(s, st);
    // nie atakuje celów wyraźnie silniejszych od wyprawy (chyba że to Serce Ciszy)
    const isHeart = heart && heart.settlementId === st.id;
    if (!isHeart && def > myPower * reach) continue;
    let score = targetScore(s, f.id, capital, st, playerBias) + def * 0.8;
    if (isHeart) score *= 0.2;
    if (score < bs) {
      bs = score;
      best = st;
    }
  }
  return best;
}

function economy(s: GameState, f: Faction, st: Settlement): void {
  const blds = s.buildings.filter((b) => b.settlementId === st.id);
  const count = (t: string) => blds.filter((b) => b.type === t).length;
  const rate = derived(s).rates[f.id] ?? { food: 0, mat: 0, ess: 0 };
  const cap = housing(s, st);
  const wants: string[] = [];
  if (rate.food < -0.2) wants.push('farm');
  else if (count('farm') < 1 + Math.floor(st.pop / 5) && rate.food < 1 + st.pop * 0.03) wants.push('farm');
  if (count('lumber') < 1 + Math.floor(st.pop / 8)) wants.push('lumber');
  if (st.pop >= cap - 1.5) wants.push('huts');
  if (!count('barracks') && (st.isCapital ? s.time > 50 : s.time > 700)) wants.push('barracks');
  if (count('condenser') < Math.min(3, 1 + Math.floor(s.time / 420)) && s.time > 120) wants.push('condenser');
  if (count('tower') < (s.time - st.lastAttacked < 90 ? 2 : s.time > 800 ? 1 : 0)) wants.push('tower');
  const hub = st.spec ? SPECS[st.spec]?.hub : undefined;
  if (hub && !count(hub) && s.time > 300) wants.push(hub);
  for (const type of wants) {
    if (FACTIONS[f.defId].ai?.structures && !FACTIONS[f.defId].ai!.structures!.includes(type)) continue;
    if (!canAfford(f, factionBuilding(s, f.id, type).cost)) continue;
    const spot = findBuildSpot(s, f, st, type);
    if (spot && placeBuilding(s, f.id, type, spot[0], spot[1])) return;
  }
  if (aiUpgradeWork(s, f, st, wants)) return;
  wallRing(s, f, st);
}

/**
 * Bot grający Ludźmi w nowym świecie: gdy osada nie ma miejsca na potrzebny zakład albo zbywa materiałów,
 * rozbudowuje istniejący (najpierw potrzebny rodzaj, potem zakład pasujący do specjalizacji).
 * Społeczności SI nie podlegają zasadom zakładów i tu nie wchodzą.
 */
function aiUpgradeWork(s: GameState, f: Faction, st: Settlement, wants: string[]): boolean {
  if (!worksRules(s, f.id)) return false;
  const blocked = wants.some((type) => isWork(type) && plotError(s, f.id, st, type));
  if (!blocked && f.res.mat < 220) return false;
  const line = st.spec ? WORK_LINES.find((type) => WORK_TIERS[type][1]?.spec === st.spec) : undefined;
  const rank = (b: Building) => (wants.includes(b.type) ? 0 : 2) + (b.type === line ? 0 : 1);
  const works = worksIn(s, st)
    .filter((b) => !upgradeWorkError(s, b))
    .sort((a, b) => rank(a) - rank(b) || (a.tier ?? 1) - (b.tier ?? 1) || a.id - b.id);
  return !!works[0] && upgradeWork(s, works[0]);
}

/**
 * Zaplecze Koszar dla SI grającej zasadami ras graczy (boty testowe): dla każdego rodzaju z profilu
 * armii, którego żadna osada nie szkoli, stawia potrzebne zaplecze w osadzie z pasującą
 * specjalizacją, a gdy takiej nie ma, w stolicy albo innej osadzie z Koszarami i wolnym miejscem.
 */
function aiFacilities(s: GameState, f: Faction, mine: Settlement[]): void {
  const prof = FACTIONS[f.defId].ai;
  if (!prof) return;
  for (const a of prof.army) {
    const type = facilityFor(a.unit);
    const u = UNITS[a.unit];
    if (!type || (u.requires && !f.discoveries.includes(u.requires)) || !facilityUnlocked(s, f.id, type)) continue;
    if (s.buildings.some((b) => b.faction === f.id && b.type === type)) continue;
    if (!canAfford(f, factionBuilding(s, f.id, type).cost)) return;
    const towns = mine
      .filter((st) => barracksOf(s, st) && (st.level ?? 1) >= (BUILDINGS[type].minLevel ?? 1))
      .sort((x, y) => Number(affinityOf(s, y) === type) - Number(affinityOf(s, x) === type) || Number(y.isCapital) - Number(x.isCapital));
    for (const st of towns) {
      const bar = barracksOf(s, st)!;
      let spot: [number, number] | null = null;
      for (let r = 1; r <= 3 && !spot; r++)
        for (let dy = -r; dy <= r && !spot; dy++)
          for (let dx = -r; dx <= r && !spot; dx++) {
            const x = bar.x + dx;
            const y = bar.y + dy;
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !inMap(s, x, y) || facilityPlacementError(s, st, type, x, y)) continue;
            if (!placementError(s, f.id, type, x, y) && !gateNear(s, f.id, x, y)) spot = [x, y];
          }
      if (spot && placeBuilding(s, f.id, type, spot[0], spot[1])) return;
    }
  }
}

/**
 * Pierścień murów wokół stolicy, Twierdzy albo Warowni przy wrogu: kilka odcinków na raz, z bramami na
 * czterech stronach świata. Stawiany z nadwyżki materiałów, po pierwszych wojnach.
 */
function wallRing(s: GameState, f: Faction, st: Settlement): void {
  if ((st.level ?? 1) < 2 || s.time < 900 || f.res.mat < 200) return;
  // mury tylko wokół stolicy i Twierdz (oraz Warowni przy wrogu): reszta osad zostaje otwarta
  const exposed = (st.level ?? 1) >= 3 && s.settlements.some((o) => o.faction !== f.id && hostile(s, f.id, o.faction) && dist(o.x, o.y, st.x, st.y) < 22);
  if (!(st.spec === 'fortress' || st.isCapital || exposed)) return;
  const r = Math.min(5, settlementRadius(st, s) - 0.5);
  if (r < 3.5) return;
  const ringAt = (radius: number) => {
    const out: { x: number; y: number; a: number }[] = [];
    const R = radius + 1;
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) if (Math.round(Math.hypot(dx, dy)) === radius) out.push({ x: st.x + dx, y: st.y + dy, a: Math.atan2(dy, dx) });
    return out;
  };
  // dziury w pierścieniu: pola zajęte przez zwykłe budynki albo poza ziemiami osady (tamtędy wróg wejdzie bez kruszenia)
  const holes = (ring: { x: number; y: number }[]) => {
    let n = 0;
    for (const p of ring) {
      const b = inMap(s, p.x, p.y) ? buildingAt(s, p.x, p.y) : undefined;
      if (!inMap(s, p.x, p.y) || (b && !blocksTile(b.type)) || settlementForTile(s, f.id, p.x, p.y) !== st) n++;
    }
    return n;
  };
  // promień już zaczętego pierścienia zostaje; nowy: ten z najmniejszą liczbą dziur (przy remisie szerszy)
  const started = s.buildings.filter((b) => b.settlementId === st.id && BUILDINGS[b.type].wall).map((b) => Math.round(Math.hypot(b.x - st.x, b.y - st.y)));
  let radius = Math.round(r);
  if (started.length) {
    const votes = new Map<number, number>();
    for (const v of started) votes.set(v, (votes.get(v) ?? 0) + 1);
    radius = [...votes.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
  } else {
    let best = Infinity;
    for (const c of [Math.round(r), Math.round(r) - 1]) {
      if (c < 3) continue;
      const hn = holes(ringAt(c));
      if (hn < best) {
        best = hn;
        radius = c;
      }
    }
  }
  const ring = ringAt(radius);
  ring.sort((a, b) => a.a - b.a);
  let placed = 0;
  for (const p of ring) {
    if (placed >= 4 || f.res.mat < 60) break;
    if (!inMap(s, p.x, p.y) || settlementForTile(s, f.id, p.x, p.y) !== st) continue;
    // bramy tam, gdzie pierścień przecina osie osady
    const gate = Math.abs(p.x - st.x) <= 0 || Math.abs(p.y - st.y) <= 0;
    const type = gate ? 'gate' : 'wall';
    if (placementError(s, f.id, type, p.x, p.y)) continue;
    if (placeBuilding(s, f.id, type, p.x, p.y)) placed++;
  }
}

function findBuildSpot(s: GameState, f: Faction, st: Settlement, type: string): [number, number] | null {
  let best: [number, number] | null = null;
  let bs = -Infinity;
  const y = factionBuilding(s, f.id, type).yield;
  for (let dy = -5; dy <= 5; dy++)
    for (let dx = -5; dx <= 5; dx++) {
      const x = st.x + dx;
      const yy = st.y + dy;
      if (!inMap(s, x, yy) || placementError(s, f.id, type, x, yy, false)) continue;
      // wieża zamyka pole: nie przed własną bramą
      if (factionBuilding(s, f.id, type).solid && gateNear(s, f.id, x, yy)) continue;
      const i = idx(s, x, yy);
      const ter = s.map.terrain[i];
      let score = -dist(x, yy, st.x, st.y) * 0.15 + rand(s) * 0.1;
      const mults = cultureTerrainFor(factionBuilding(s, f.id, type), f.defId, f.discoveries)?.mult ?? y?.terrainMult;
      if (y && mults) score += (mults[ter] ?? 0) * 2 + (y.silt ? s.map.silt[i] : 0);
      if (s.map.elev[i] < 0.37 && !FACTIONS[f.defId].mods.mistImmune) score -= 1.2;
      if (type === 'farm' || type === 'lumber' || type === 'nets') score += (siteMult(s, type, x, yy, f.id) - 1) * 4;
      const hdef = factionBuilding(s, f.id, type).hub;
      if (hdef) for (const o of s.buildings) if (o.faction === f.id && hdef.types.includes(o.type) && Math.hypot(o.x - x, o.y - yy) <= hdef.radius + 0.5) score += 1.5;
      if (type === 'condenser') {
        let n = 0;
        for (let a = -1; a <= 1; a++)
          for (let b = -1; b <= 1; b++) if (inMap(s, x + b, yy + a) && s.map.elev[idx(s, x + b, yy + a)] < 0.4) n++;
        score += n * 0.4 + (ter === T.GLASS ? 2 : 0);
      }
      if (score > bs) {
        bs = score;
        best = [x, yy];
      }
    }
  return best;
}

/** brama właściciela na sąsiednim polu (w czterech kierunkach) */
function gateNear(s: GameState, f: number, x: number, y: number): boolean {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const b = inMap(s, x + dx, y + dy) ? buildingAt(s, x + dx, y + dy) : undefined;
    if (b && b.faction === f && BUILDINGS[b.type].gate) return true;
  }
  return false;
}

/** jak bardzo SI zależy na miejscu mocy: dochód na minutę albo umowna wartość zdolności */
const POWER_WORTH: Record<ResonancePower, number> = { bulwark: 14, echo: 6, stars: 6, ancestors: 12, leviathan: 16, legion: 22, beacon: 9 };
export function siteWorth(site: Site): number {
  const r = SITES[site.type].resonance;
  if (!r) return 0;
  return (r.income ? r.income.rate * 60 : 0) + (r.power ? POWER_WORTH[r.power] : 0) + (r.sight ? 4 : 0);
}

/** jednostka stoi na straży miejsca mocy swojej cywilizacji */
function postedAt(s: GameState, u: Unit): Site | undefined {
  if (u.order) return undefined;
  for (const site of s.sites) if (holdable(site) && dist(u.x, u.y, site.x + 0.5, site.y + 0.5) <= HOLD_R + 1 && (holderOf(site) === u.faction || site.hold?.f === u.faction)) return site;
  return undefined;
}

/** siła wojska frakcji innych niż `f`, wrogich jej, w promieniu od punktu */
function hostilePower(s: GameState, f: number, x: number, y: number, r: number): number {
  let p = 0;
  for (const u of s.units) {
    if (u.hp <= 0 || u.faction === f || !hostile(s, f, u.faction) || dist(u.x, u.y, x, y) > r) continue;
    const d = UNITS[u.type];
    if (d.dmg > 0 && !passiveTarget(u)) p += d.hp / 40 + d.dmg / 3;
  }
  return p;
}

/** frakcja jeszcze w okresie ochronnym (jak dla wypraw: gracz do 11. minuty, SI do AI_PEACE) */
function factionProtected(s: GameState, other: number): boolean {
  if (other < 0 || other === BEAST_FACTION) return false;
  return isHuman(s, other) ? s.time < 660 / (s.flags.difficulty ?? 1) : s.time < AI_PEACE;
}

/**
 * Miejsca mocy: SI broni swoich (wróg przy miejscu ściąga pobliskie wolne wojsko) i co jakiś czas
 * wysyła oddział, by przejąć cenne miejsce w swoim zasięgu. Oddział zostaje przy miejscu jako straż.
 * Pomija miejsca, do których nie dojdzie, które zaleje najbliższy przypływ (chyba że jest odporna
 * na mgłę), przy których stoi silniejszy wróg, oraz cywilizacje w okresie ochronnym albo w pokoju.
 */
function aiSites(s: GameState, f: Faction, army: Unit[], mine: Settlement[]): void {
  if (s.time < 150) return;
  const busy = new Set(f.ai!.expedition?.units ?? []);
  const free = army.filter((u) => !u.order && u.autoTarget === null && claimant(u) && !busy.has(u.id) && !postedAt(s, u));
  const power = (u: Unit) => UNITS[u.type].hp / 40 + UNITS[u.type].dmg / 3;
  const send = (site: Site, need: number, min: number): boolean => {
    const cx = site.x + 0.5, cy = site.y + 0.5;
    const pool = free.filter((u) => dist(u.x, u.y, cx, cy) < 30).sort((a, b) => dist(a.x, a.y, cx, cy) - dist(b.x, b.y, cx, cy));
    const squad: Unit[] = [];
    let p = 0;
    for (const u of pool) {
      if (squad.length >= min && p >= need) break;
      squad.push(u);
      p += power(u);
    }
    if (squad.length < min || p < need) return false;
    for (const u of squad) {
      orderUnit(s, u, { kind: 'amove', x: site.x, y: site.y });
      free.splice(free.indexOf(u), 1);
    }
    return true;
  };
  // obrona: wróg zbija wpływ przy naszym miejscu
  for (const site of s.sites) {
    if (!holdable(site) || holderOf(site) !== f.id || !site.hold!.quiet) continue;
    send(site, hostilePower(s, f.id, site.x + 0.5, site.y + 0.5, 6) * 1.2, 2);
  }
  if (s.time < (f.flags.siteOpAt ?? 0)) return;
  f.flags.siteOpAt = s.time + 20;
  const posted = army.filter((u) => postedAt(s, u)).length;
  if (posted >= Math.max(3, army.length * 0.35) || free.length < 3) return;
  const mistImmune = !!FACTIONS[f.defId].mods.mistImmune;
  const peak = s.tide.peaks[0] ?? 0.4;
  let best: Site | null = null, bs = 0, need = 0, guard = false;
  for (const site of s.sites) {
    if (!holdable(site) || holderOf(site) === f.id) continue;
    const h = holderOf(site);
    if (h >= 0 && (!hostile(s, f.id, h) || factionProtected(s, h))) continue;
    const land = s.map.owner[site.y * s.map.w + site.x];
    if (land >= 0 && land !== f.id && land !== BEAST_FACTION && (!hostile(s, f.id, land) || factionProtected(s, land))) continue;
    let near = Infinity;
    for (const st of mine) near = Math.min(near, dist(st.x, st.y, site.x, site.y));
    if (near > 24) continue;
    if (!mistImmune && s.map.elev[site.y * s.map.w + site.x] < peak + 0.01) continue;
    if (!canReach(s, f.id, false, mine[0].x, mine[0].y, site.x, site.y)) continue;
    const guarded_ = guarded(s, site);
    if (guarded_ && army.length < 14) continue;
    const foe = hostilePower(s, f.id, site.x + 0.5, site.y + 0.5, 7);
    const score = (siteWorth(site) * (h >= 0 ? 1.3 : 1)) / (1 + near / 12) - foe * 0.5;
    // strażnicy miejsca liczą się do siły wroga: oddział musi ich przeważyć
    if (score > bs) (bs = score), (best = site), (need = foe * 1.3), (guard = guarded_);
  }
  if (best) send(best, need, guard ? 6 : 3);
}

function findSettleSpot(s: GameState, f: Faction, mine: Settlement[], favored: number[]): [number, number] | null {
  let best: [number, number] | null = null;
  let bs = -Infinity;
  for (let t = 0; t < 160; t++) {
    const base = mine[Math.floor(rand(s) * mine.length)];
    const a = rand(s) * Math.PI * 2;
    const r = 7 + rand(s) * 9;
    const x = Math.round(base.x + Math.cos(a) * r);
    const y = Math.round(base.y + Math.sin(a) * r);
    if (foundError(s, f.id, x, y)) continue;
    let score = 0;
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        if (!inMap(s, x + dx, y + dy)) continue;
        const i = idx(s, x + dx, y + dy);
        const ter = s.map.terrain[i];
        if (ter === T.DEEP || ter === T.MOUNT) score -= 0.5;
        else score += 1 + (favored.includes(ter) ? 0.8 : 0);
        if (s.map.owner[i] >= 0 && s.map.owner[i] !== f.id) score -= 2;
      }
    if (s.map.elev[idx(s, x, y)] < 0.38) score -= 10;
    // osada przy miejscu mocy obejmie je granicą i obroni
    for (const site of s.sites) if (holdable(site) && holderOf(site) !== f.id && !guarded(s, site) && dist(site.x, site.y, x, y) <= 3) score += 2 + siteWorth(site) * 0.4;
    score -= r * 0.4;
    if (score > bs) {
      bs = score;
      best = [x, y];
    }
  }
  return best;
}

export function aiUnitsIdle(s: GameState, f: number): Unit[] {
  return s.units.filter((u) => u.faction === f && !u.order);
}

/** wybór specjalizacji przez AI: zależnie od kultury i położenia osady */
function aiSpec(s: GameState, f: Faction, st: Settlement): string | null {
  if ((st.level ?? 1) !== 1) return null;
  const order = FACTIONS[f.defId].ai?.specializations ?? (f.defId === 'kin' ? ['granary','fortress'] : ['granary']);
  const have = s.settlements.filter((x) => x.faction === f.id && x.spec).map((x) => x.spec);
  // pierwsza nieużyta, a jeśli osada jest przy granicy z innym wrogiem, Twierdza
  const border = s.settlements.some((o) => o.faction !== f.id && dist(o.x, o.y, st.x, st.y) < 22 && hostile(s, f.id, o.faction));
  if (border && !have.includes('fortress')) return 'fortress';
  return order.find((x) => !have.includes(x)) ?? order[0];
}
