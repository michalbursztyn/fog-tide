import { settlementBudget } from './factions/expansion';
import { governed, isBeyondAuthority } from './realm';
import { garrisonOf, supportingStronghold, WATCHTOWER_CLAIM } from './strongholds';
import { FRONTIER, SETTLEMENT_REACH_REALM } from './fortification-rules';
export { FRONTIER, SETTLEMENT_REACH_REALM } from './fortification-rules';
import { FACTIONS } from '../content/factions';
import { factionBuilding } from './factions/buildings';
import { heroError } from './heroes';
import { hasResonance } from './resonance';
import { finishMatch, humanIds, isHuman, isMultiplayer } from './player';
// Osady, budynki i terytorium.
import { BUILDINGS, cultureTerrainFor } from '../content/buildings';
import { UNITS } from '../content/units';
import { T, TERRAIN } from '../content/terrain';
import type { Building, FactionId, GameState, Settlement, TrainOrder, Unit } from './types';
import { findPath } from './path';
import { commandCap, commandUsed, scaledCost, specAvailable } from './specs';
import { SPECS } from '../content/specs';
import { chronicleEvent } from './chronicle';
import {
  blocksTile,
  buildingAt,
  buildingName,
  canAfford,
  derived,
  dist,
  effect,
  emit,
  fdef,
  garrisonMax,
  hasDisc,
  idx,
  inMap,
  LEVELS,
  levelName,
  log,
  nearestSettlement,
  newId,
  passable,
  pay,
  rebuildIndex,
  refreshWalls,
  settlementRadius,
  siteAt,
  unitName,
  says,
} from './world';
import { clearWallTile } from './units';
import { facilityPlacementError, localTrainBlock, raiseTime, recruitXp, trainTimeFor } from './military';
import { plotError, updateWorkUpgrades } from './works';
import { stableLost, takeMount } from './herds';
import { depositAt } from './mines-rules';
import { trainableFor } from './siege';

export function recomputeTerritory(s: GameState): void {
  const { w, h, owner, creep, terrain } = s.map;
  const best = new Float32Array(w * h).fill(Infinity);
  owner.fill(-1);
  const claim = (f: FactionId, cx: number, cy: number, r: number) => {
    for (let y = Math.max(0, cy - r); y <= Math.min(h - 1, cy + r); y++)
      for (let x = Math.max(0, cx - r); x <= Math.min(w - 1, cx + r); x++) {
        const i = y * w + x;
        if (terrain[i] === T.DEEP) continue;
        const d = dist(x, y, cx, cy);
        if (d > r + 0.35 || d >= best[i]) continue;
        best[i] = d;
        owner[i] = f;
      }
  };
  for (const st of s.settlements) claim(st.faction, st.x, st.y, settlementRadius(st, s));
  for (const b of s.buildings) {
    const r = factionBuilding(s, b.faction, b.type, b.origin).claim;
    if (r && b.progress >= 1 && b.type !== 'hearth') claim(b.faction, b.x, b.y, r);
  }
  // obsadzone Strażnice obejmują ziemie wokół wieży
  for (const site of s.sites) {
    const g = garrisonOf(site);
    if (g >= 0 && s.factions[g]?.alive) claim(g, site.x, site.y, WATCHTOWER_CLAIM);
  }
  for (let i = 0; i < w * h; i++) {
    const c = creep[i];
    if (owner[i] === -1 && c >= 0 && s.factions[c]?.alive) owner[i] = c;
  }
  const d = derived(s);
  d.territoryDirty = false;
  d.territoryVersion++;
}

export function createSettlement(s: GameState, f: FactionId, x: number, y: number, capital: boolean): Settlement {
  const def = fdef(s, f);
  const used = new Set(s.settlements.map((st) => st.name));
  const name = def.settlementNames.find((n) => !used.has(n)) ?? `${def.short} ${s.settlements.length + 1}`;
  const st: Settlement = {
    id: newId(s),
    faction: f,
    x,
    y,
    name,
    pop: capital ? 6 : 3,
    garrison: 0,
    isCapital: capital,
    lastAttacked: -99,
    lastAttacker: -1,
    founded: s.time,
    queue: [],
    rally: null,
    unrestUntil: 0,
    level: 1,
    spec: null,
  };
  s.settlements.push(st);
  st.garrison = garrisonMax(s, st);
  s.buildings.push(makeBuilding(s, 'hearth', f, st.id, x, y, 1));
  s.map.creep[idx(s, x, y)] = -1;
  rebuildIndex(s);
  derived(s).territoryDirty = true;
  return st;
}

export function makeBuilding(s: GameState, type: string, f: FactionId, sid: number, x: number, y: number, progress: number): Building {
  return { id: newId(s), type, faction: f, settlementId: sid, x, y, progress, workers: 0, hp: factionBuilding(s, f, type).hp, cooldown: 0, lastAttacked: -99 };
}

/** Osada, do której należy pole (najbliższa własna w zasięgu granic). */
export function settlementForTile(s: GameState, f: FactionId, x: number, y: number): Settlement | null {
  let best: Settlement | null = null;
  let bd = Infinity;
  for (const st of s.settlements) {
    if (st.faction !== f) continue;
    const d = dist(st.x, st.y, x, y);
    if (d < bd) {
      bd = d;
      best = st;
    }
  }
  return best && bd <= (governed(s, f) ? SETTLEMENT_REACH_REALM : 9) ? best : null;
}

/** wolne pole najwyżej FRONTIER pól od własnej ziemi: tu gracz może stawiać umocnienia */
export function frontierTile(s: GameState, f: FactionId, x: number, y: number): boolean {
  if (!governed(s, f) || !inMap(s, x, y) || s.map.owner[idx(s, x, y)] !== -1) return false;
  const { w, h, owner } = s.map;
  for (let dy = -FRONTIER; dy <= FRONTIER; dy++)
    for (let dx = -FRONTIER; dx <= FRONTIER; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h || owner[yy * w + xx] !== f) continue;
      if (dx * dx + dy * dy <= (FRONTIER + 0.35) ** 2) return true;
    }
  return false;
}

/**
 * Osada, do której należałaby budowla na tym polu. Umocnienia przy obsadzonej Strażnicy, daleko od osad,
 * należą do najbliższej własnej osady (jej limit wież), bo Strażnica nie ma własnych mieszkańców.
 */
export function settlementForBuilding(s: GameState, f: FactionId, type: string, x: number, y: number): Settlement | null {
  const st = settlementForTile(s, f, x, y);
  if (st || !blocksTile(type) || !governed(s, f)) return st;
  for (const site of s.sites)
    if (garrisonOf(site) === f && dist(site.x, site.y, x, y) <= WATCHTOWER_CLAIM + FRONTIER + 0.5) return nearestSettlement(s, f, x, y);
  return null;
}

/** Ile budynków danego rodzaju zmieści osada; null, gdy bez limitu. */
export function buildingLimit(st: Settlement, type: string): number | null {
  const def = BUILDINGS[type];
  const level = st.level ?? 1;
  if (def.perLevel) return def.perLevel[Math.min(level, def.perLevel.length) - 1] + (st.spec === 'fortress' ? (def.fortressBonus ?? 0) : 0);
  if (!def.perSettlement) return null;
  return def.perSettlement + (type === 'huts' ? 3 * (level - 1) : 0);
}

/** Budynki danego rodzaju w osadzie, także w budowie. */
export function buildingCount(s: GameState, st: Settlement, type: string): number {
  let n = 0;
  for (const b of s.buildings) if (b.settlementId === st.id && b.type === type) n++;
  return n;
}

/** Zwraca powód, dla którego nie można budować, albo null. */
export function placementError(s: GameState, f: FactionId, type: string, x: number, y: number, checkCost = true): string | null {
  const def = factionBuilding(s, f, type);
  const available = FACTIONS[s.factions[f].defId]?.ai?.structures;
  if (available && !available.includes(type)) return 'Ta frakcja nie używa takiego budynku';
  if (!inMap(s, x, y)) return 'Poza mapą';
  // Kopalnia (sim/mines) stoi wyłącznie na złożu rudy, a złoże jest zarezerwowane dla kopalni
  if (def.worldFlag && !s.flags[def.worldFlag]) return 'Niedostępne w tym świecie';
  const deposit = depositAt(s, x, y);
  if (type === 'mine' && !deposit) return 'Kopalnia stoi tylko na złożu rudy';
  if (deposit && type !== 'mine') return 'Na złożu rudy stawia się tylko Kopalnię';
  const ter = s.map.terrain[idx(s, x, y)];
  if (!TERRAIN[ter].buildable) return 'Tu nie da się budować';
  const fac = s.factions[f];
  const allowed = cultureTerrainFor(def, fac.defId, fac.discoveries)?.terrain ?? def.terrain;
  if (allowed && !allowed.includes(ter)) return `Wymaga terenu: ${allowed.map((t) => TERRAIN[t].name).join(' / ')}`;
  if (s.map.owner[idx(s, x, y)] !== f && !(blocksTile(type) && frontierTile(s, f, x, y)))
    return blocksTile(type) && governed(s, f) ? `Umocnienia: na własnej ziemi albo do ${FRONTIER} pól za granicą, na wolnym terenie` : type === 'mine' ? 'Złoże leży poza twoimi ziemiami: załóż przy nim osadę albo poszerz jej ziemie' : 'Tylko na własnym terytorium';
  if (buildingAt(s, x, y) || siteAt(s, x, y)) return 'Pole zajęte';
  if (def.requires && !hasDisc(s, f, def.requires)) return 'Wymaga odkrycia';
  if (def.cultures && !def.cultures.includes(fac.defId)) return 'Niedostępne dla twojej kultury';
  const st = settlementForBuilding(s, f, type, x, y);
  if (!st) return 'Za daleko od osady';
  if (def.minLevel && (st.level ?? 1) < def.minLevel) return `Wymaga osady na poziomie ${LEVELS[def.minLevel - 1].name}`;
  const limit = buildingLimit(st, type);
  if (limit !== null && buildingCount(s, st, type) >= limit) {
    if (limit === 1 && !def.perLevel) return 'Osada ma już taki budynek';
    const more = (st.level ?? 1) < LEVELS.length ? ' (rozbuduj osadę)' : def.fortressBonus && st.spec !== 'fortress' ? ' (więcej w Twierdzy)' : '';
    return `Limit ${def.attack ? 'wież ' : ''}w tej osadzie: ${limit}${more}`;
  }
  if (def.requiresSpec && st.spec !== def.requiresSpec) return `Tylko w osadzie o specjalizacji ${SPECS[def.requiresSpec].name}`;
  // nowe światy: miejsca zakładów według poziomu osady (sim/works)
  const plots = plotError(s, f, st, type);
  if (plots) return plots;
  if (def.facility) {
    const err = facilityPlacementError(s, st, type, x, y);
    if (err) return err;
  }
  if (def.command && commandUsed(s, f) + def.command > commandCap(s, f)) return `Limit dowodzenia (${commandUsed(s, f)}/${commandCap(s, f)}): wieża potrzebuje załogi`;
  if (def.victory && s.buildings.some((b) => b.faction === f && b.type === type)) return 'Może istnieć tylko jedno';
  if (checkCost && !canAfford(s.factions[f], scaledCost(st, def.cost))) return 'Brak zasobów';
  return null;
}

/** Ile wież może mieć osada: 3 / 5 / 8 według poziomu, +3 dla Twierdzy (`perLevel` i `fortressBonus` Wieży). */
export function towerLimit(st: Settlement): number {
  return buildingLimit(st, 'tower') ?? Infinity;
}

export function towersIn(s: GameState, st: Settlement): number {
  return buildingCount(s, st, 'tower');
}

export function placeBuilding(s: GameState, f: FactionId, type: string, x: number, y: number): Building | null {
  if (placementError(s, f, type, x, y)) return null;
  const st = settlementForBuilding(s, f, type, x, y)!;
  pay(s.factions[f], scaledCost(st, factionBuilding(s, f, type).cost));
  const b = makeBuilding(s, type, f, st.id, x, y, 0);
  if (blocksTile(type)) {
    const site = supportingStronghold(s, f, x, y);
    if (site) b.strongholdId = site.id;
  }
  b.hp = Math.round(factionBuilding(s, f, type).hp * 0.3);
  s.buildings.push(b);
  s.map.creep[idx(s, x, y)] = s.map.creep[idx(s, x, y)] === f ? f : -1;
  rebuildIndex(s);
  if (BUILDINGS[type].victory) {
    log(s, `${says(s, f, 'wznosi', 'wznoszą')} Serce Ciszy! Cały świat to czuje.`, 'war', x, y, true);
    for (const o of s.factions) if (o.ai && o.alive) o.ai.attackAt = Math.min(o.ai.attackAt, s.time + 25);
  }
  return b;
}

/** najdłuższy odcinek muru stawiany jednym przeciągnięciem */
export const MAX_LINE = 24;

/** Pola linii od (x0, y0) do (x1, y1): algorytm Bresenhama, kolejne pola stykają się bokiem lub rogiem. */
export function linePoints(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const out: [number, number][] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    out.push([x, y]);
    if (out.length >= MAX_LINE || (x === x1 && y === y1)) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return out;
}

/**
 * Cały odcinek muru naraz: stawia kolejne pola, na których wolno budować, dopóki starcza zasobów.
 * Zwraca liczbę postawionych odcinków i powód pominięcia pierwszego odrzuconego pola.
 */
export function placeLine(s: GameState, f: FactionId, type: string, x0: number, y0: number, x1: number, y1: number): { placed: number; error: string | null } {
  let placed = 0;
  let error: string | null = null;
  for (const [x, y] of linePoints(x0, y0, x1, y1)) {
    const err = placementError(s, f, type, x, y);
    if (err) {
      // pola już zajęte murem lub bramą po prostu pomijamy (domykanie istniejącego muru)
      const here = buildingAt(s, x, y);
      if (!(here && BUILDINGS[here.type].wall)) error ??= err;
      if (err === 'Brak zasobów') break;
      continue;
    }
    if (placeBuilding(s, f, type, x, y)) placed++;
  }
  return { placed, error };
}

export function demolish(s: GameState, b: Building): void {
  if (b.type === 'hearth') return;
  stableLost(s, b);
  s.buildings = s.buildings.filter((x) => x !== b);
  rebuildIndex(s);
  const d = derived(s);
  if (factionBuilding(s, b.faction, b.type, b.origin).claim) d.territoryDirty = true;
  if (factionBuilding(s, b.faction, b.type, b.origin).anchor) d.anchorDirty = true;
}

export function foundError(s: GameState, f: FactionId, x: number, y: number): string | null {
  if (s.settlements.filter(st => st.faction === f).length >= settlementBudget(s,f)) return 'Ta cywilizacja utrzymuje już pełną liczbę osad';
  if (!inMap(s, x, y) || !passable(s, x, y)) return 'Nieprzejezdny teren';
  const ter = s.map.terrain[idx(s, x, y)];
  if (!TERRAIN[ter].buildable) return 'Tu nie da się osiąść';
  const o = s.map.owner[idx(s, x, y)];
  if (o !== -1 && o !== f) return 'To cudze ziemie';
  if (buildingAt(s, x, y) || siteAt(s, x, y)) return 'Pole zajęte';
  if (depositAt(s, x, y)) return 'Na złożu rudy nie zakłada się osady: stań obok';
  const gap = governed(s, f) ? REALM_GAP : 6;
  for (const st of s.settlements) if (dist(st.x, st.y, x, y) < gap) return 'Za blisko innej osady';
  return null;
}

/** najmniejsza odległość nowej osady gracza od innych osad w nowych światach (ziemie mają promień 4–7) */
export const REALM_GAP = 8;

/** Szkolenie: koszt płacony od razu, mieszkańcy odchodzą z osady. */
export function trainError(s: GameState, st: Settlement, unit: string): string | null {
  const def = UNITS[unit];
  const f = s.factions[st.faction];
  if (!trainableFor(s, st.faction).includes(unit)) return 'Niedostępne';
  if (def.requires && !hasDisc(s, st.faction, def.requires)) return 'Wymaga odkrycia';
  const local = localTrainBlock(s, st, unit);
  if (local) return local;
  if (st.queue.length >= 5) return 'Kolejka pełna';
  const hero = heroError(s, st.faction, unit);
  if (hero) return hero;
  if (st.pop - def.pop < 2) return 'Za mało mieszkańców';
  if (!def.tags.includes('civil')) {
    const cap = commandCap(s, st.faction);
    if (commandUsed(s, st.faction) + def.pop > cap) return `Limit dowodzenia (${commandUsed(s, st.faction)}/${cap}): rozbuduj osady`;
  }
  if ((def.cost.iron ?? 0) > (f.res.iron ?? 0)) return `Brak żelaza (${Math.floor(f.res.iron ?? 0)}/${def.cost.iron})`;
  if (!canAfford(f, def.cost)) return 'Brak zasobów';
  return null;
}

export function enqueueTraining(s: GameState, st: Settlement, unit: string, auto = false): boolean {
  if (trainError(s, st, unit)) return false;
  const def = UNITS[unit];
  pay(s.factions[st.faction], def.cost);
  st.pop -= def.pop;
  const left = trainTimeFor(s, st, unit);
  const order: TrainOrder = auto ? { unit, left, auto: true } : { unit, left };
  // jeździec w świecie z hodowlą: wierzchowiec schodzi z wybiegu do kolejki (sim/herds)
  takeMount(s, st, unit, order);
  st.queue.push(order);
  return true;
}

export function spawnUnit(s: GameState, type: string, f: FactionId, x: number, y: number): Unit {
  const def = UNITS[type];
  const u: Unit = {
    id: newId(s),
    type,
    faction: f,
    x,
    y,
    hp: def.hp,
    order: null,
    path: [],
    pathIdx: 0,
    autoTarget: null,
    cooldown: 0,
    stance: 'aggressive',
    guardX: x,
    guardY: y,
    dryTime: 0,
    retargetAt: 0,
    bound: false,
  };
  s.units.push(u);
  derived(s).byId.set(u.id, u);
  return u;
}

/** Wolne pole obok punktu (spirala). */
export function freeTileNear(s: GameState, x: number, y: number, maxR = 4): [number, number] | null {
  for (let r = 1; r <= maxR; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (passable(s, nx, ny) && !buildingAt(s, nx, ny)) return [nx, ny];
      }
  return null;
}

export function updateConstructionAndTraining(s: GameState, dt: number): void {
  const d = derived(s);
  for (const b of s.buildings) {
    if (b.progress >= 1) continue;
    const def = factionBuilding(s, b.faction, b.type, b.origin);
    b.progress = Math.min(1, b.progress + dt / def.buildTime);
    b.hp = Math.min(def.hp, b.hp + (def.hp * 0.7 * dt) / def.buildTime);
    if (b.progress >= 1) {
      b.hp = def.hp;
      emit({ kind: 'built', x: b.x, y: b.y });
      if (def.claim) d.territoryDirty = true;
      if (def.anchor) d.anchorDirty = true;
      if (blocksTile(b.type)) {
        refreshWalls(s, d);
        clearWallTile(s, b);
      }
      const fname = fdef(s, b.faction).buildingNames?.[b.type] ?? def.name;
      if (isHuman(s, b.faction) && !def.wall) log(s, `Ukończono: ${fname}`, 'good', b.x, b.y, false, [b.faction]);
      if (def.victory) {
        // multiplayer kończy się wyłącznie podbojem; Serce ucisza mgłę wokół budowniczego
        chronicleEvent(s, `${says(s, b.faction, 'wznosi', 'wznoszą')} ${buildingName(s, b.faction, b.type)}.`, b.faction);
        if (isMultiplayer(s)) log(s, `${says(s, b.faction, 'ucisza', 'uciszają')} przypływ. Mgła nie szkodzi już jego wojskom, a Mgławce omijają jego ziemie.`, 'war', b.x, b.y, true, humanIds(s));
        else finishMatch(s, b.faction, `${says(s, b.faction, 'osiąga', 'osiągają')} zwycięstwo. Przypływ został uciszony.`);
      }
    }
  }
  for (const st of s.settlements) {
    const q = st.queue[0];
    if (!q) continue;
    q.left -= dt;
    if (q.left > 0) continue;
    st.queue.shift();
    const spot = freeTileNear(s, st.x, st.y) ?? [st.x, st.y];
    const u = spawnUnit(s, q.unit, st.faction, spot[0] + 0.5, spot[1] + 0.5);
    if (UNITS[q.unit].dmg > 0 && hasResonance(s, st.faction, 'ancestors')) u.xp = Math.max(u.xp ?? 0, 3);
    // Plac Ćwiczeń: rekruci wychodzą jako weterani
    const drill = recruitXp(s, st, q.unit);
    if (drill) u.xp = Math.max(u.xp ?? 0, drill);
    // Wspólna zbiórka obejmuje Pobór i ręczne szkolenie; po jej usunięciu wracają punkty osad.
    const rally = s.factions[st.faction].plan?.rally || st.rally;
    if (rally && !UNITS[q.unit].canFound) {
      u.order = { kind: 'move', x: rally.x, y: rally.y };
      u.path = findPath(s, spot[0], spot[1], rally.x, rally.y, true, 9000, st.faction);
      u.pathIdx = 0;
      u.guardX = rally.x + 0.5;
      u.guardY = rally.y + 0.5;
    }
    if (isHuman(s, st.faction) && !q.auto) log(s, `Gotowe w osadzie ${st.name}: ${unitName(s, st.faction, q.unit)}`, 'info', st.x, st.y, false, [st.faction]);
    if (isHuman(s, st.faction) && st.queue.length === 0) emit({ kind: 'built', x: spot[0], y: spot[1] });
    void u;
  }
  updateRaises(s, dt);
  updateWorkUpgrades(s, dt);
}

/** trwające rozbudowy osad: rusztowania znikają, a osada wchodzi na wyższy poziom */
export function updateRaises(s: GameState, dt: number): void {
  for (const st of s.settlements) {
    const r = st.raise;
    if (!r) continue;
    r.left -= dt;
    if (r.left > 0) continue;
    delete st.raise;
    completeRaise(s, st, r.spec);
    emit({ kind: 'raised', x: st.x, y: st.y, level: st.level, faction: st.faction });
  }
}

export function upgradeError(s: GameState, st: Settlement, spec?: string | null): string | null {
  const next = LEVELS[st.level ?? 1];
  if (!next) return 'Najwyższy poziom';
  if (st.raise) return 'Rozbudowa już trwa';
  if ((st.level ?? 1) === 1 && !(spec && SPECS[spec])) return 'Wybierz specjalizację';
  if ((st.level ?? 1) === 1 && !specAvailable(s, spec)) return 'Ta specjalizacja nie istnieje w tym świecie';
  if (st.pop < next.pop) return `Wymaga ${next.pop} mieszkańców`;
  if (st.unrestUntil > s.time) return 'Niepokój w osadzie';
  if (isBeyondAuthority(s, st)) return 'Placówka ponad władzą: rozbuduj stolicę albo obsadź Strażnicę';
  if (!canAfford(s.factions[st.faction], next.cost)) return 'Brak zasobów';
  return null;
}

/**
 * Rozbudowa osady. Koszt jest pobierany od razu. U ras graczy osada stawia rusztowania i wchodzi
 * na wyższy poziom po czasie z LEVELS (updateRaises); Grzybnia i Szklani rosną od razu, jak dawniej.
 */
export function upgradeSettlement(s: GameState, st: Settlement, spec?: string | null): boolean {
  if (upgradeError(s, st, spec)) return false;
  const time = raiseTime(s, st);
  pay(s.factions[st.faction], LEVELS[st.level ?? 1].cost);
  const chosen = (st.level ?? 1) === 1 ? spec ?? null : undefined;
  if (time > 0) {
    st.raise = { level: (st.level ?? 1) + 1, left: time, total: time, ...(chosen !== undefined ? { spec: chosen } : {}) };
    emit({ kind: 'built', x: st.x, y: st.y });
    if (isHuman(s, st.faction)) log(s, `${st.name}: rozpoczęto rozbudowę w ${LEVELS[st.level ?? 1].into}${chosen ? ` (${SPECS[chosen].name})` : ''}.`, 'info', st.x, st.y, false, [st.faction]);
    return true;
  }
  completeRaise(s, st, chosen);
  return true;
}

/** wejście osady na wyższy poziom (od razu albo po rusztowaniach) */
function completeRaise(s: GameState, st: Settlement, spec: string | null | undefined): void {
  if (spec !== undefined) st.spec = spec;
  st.level = (st.level ?? 1) + 1;
  if (st.level === 3) chronicleEvent(s, `${st.name} (${s.factions[st.faction].name}) staje się Warownią.`, st.faction);
  derived(s).anchorDirty = true;
  st.garrison = garrisonMax(s, st);
  derived(s).territoryDirty = true;
  emit({ kind: 'built', x: st.x, y: st.y });
  if (isHuman(s, st.faction)) log(s, `${st.name} staje się: ${levelName(st)}${st.spec ? ` (${SPECS[st.spec].name})` : ''}.`, 'good', st.x, st.y, true, [st.faction]);
}

/** Wybór specjalizacji dla osady, która awansowała bez niej (np. w starym zapisie). */
export function chooseSpec(s: GameState, st: Settlement, spec: string): string | null {
  if (st.spec) return 'Osada ma już specjalizację';
  if ((st.level ?? 1) < 2) return 'Wymaga Grodu';
  if (!SPECS[spec] || !specAvailable(s, spec)) return 'Nieznana specjalizacja';
  st.spec = spec;
  derived(s).anchorDirty = true;
  derived(s).territoryDirty = true;
  if (isHuman(s, st.faction)) log(s, `${st.name}: specjalizacja ${SPECS[spec].name}.`, 'good', st.x, st.y, true, [st.faction]);
  return null;
}

/** Obrona osady: garnizon ostrzeliwuje wrogów w pobliżu. */
/** tyle sekund bez ataku, zanim osada zacznie łatać umocnienie */
export const REPAIR_CALM = 20;
/** punkty życia umocnienia naprawiane na sekundę */
export const REPAIR_RATE = 4;
/** koszt naprawy: 1 materiał za tyle punktów życia */
export const REPAIR_HP_PER_MAT = 40;

/**
 * Mury, bramy i wieże na własnych ziemiach, których nikt nie atakuje od REPAIR_CALM sekund, osada łata
 * za materiały. Oblężenie trzeba więc prowadzić bez przerwy, a obrońca płaci za każdy wyłom.
 */
export function repairFortifications(s: GameState, dt: number): void {
  const w = s.map.w;
  for (const b of s.buildings) {
    if (b.progress < 1 || !blocksTile(b.type)) continue;
    const max = factionBuilding(s, b.faction, b.type, b.origin).hp;
    const land = s.map.owner[b.y * w + b.x];
    // umocnienia w pasie przygranicznym (wolna ziemia) też są łatane; na cudzej ziemi nie
    if (b.hp >= max || s.time - b.lastAttacked < REPAIR_CALM || (land !== b.faction && !(land === -1 && governed(s, b.faction)))) continue;
    const f = s.factions[b.faction];
    if (!f?.alive) continue;
    const hp = Math.min(max - b.hp, REPAIR_RATE * dt);
    const cost = hp / REPAIR_HP_PER_MAT;
    if (f.res.mat < cost) continue;
    f.res.mat -= cost;
    b.hp += hp;
  }
}

export function garrisonRegen(s: GameState, dt: number): void {
  for (const st of s.settlements) {
    const max = garrisonMax(s, st);
    if (s.time - st.lastAttacked > 8) st.garrison = Math.min(max, st.garrison + 3 * dt);
    st.garrison = Math.min(st.garrison, max);
  }
  void effect;
}
