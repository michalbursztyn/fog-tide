import { factionBuilding } from './factions/buildings';
// Pobór: wspólny plan armii całego państwa. Gracz (albo SI) ustala, ile i jakiego wojska chce,
// a symulacja co sekundę rozdziela legalne zlecenia między osady z Koszarami. Każde zlecenie przechodzi
// przez zwykłe szkolenie (trainError / enqueueTraining): ten sam koszt, ci sami mieszkańcy, ta sama
// kolejka i ten sam limit dowodzenia co przy kliknięciu w osadzie. Plan niczego nie płaci z góry.
import { trainableFor } from './siege';
import { BUILDINGS } from '../content/buildings';
import { UNITS } from '../content/units';
import { enqueueTraining, trainError } from './build';
import { commandCap, commandUsed } from './specs';
import type { ArmyPlan, FactionId, GameState, GuardLevel, ResKey, Settlement } from './types';
import { derived, dist, hasDisc, housing, unitName } from './world';
import { affinityOf, facilityNeeded, localTrainBlock, realmFacilityBlock } from './military';
import { workWorkers } from './works';

/** ile zleceń planu może naraz czekać w kolejce jednej osady (jedno szkoli się, drugie czeka) */
export const AUTO_DEPTH = 2;
/** tyle sekund po ataku osada nie oddaje ludzi do poboru (chyba że trwa mobilizacja kryzysowa) */
export const UNDER_ATTACK = 15;
/** jak długo trwa mobilizacja kryzysowa */
export const CRISIS_TIME = 120;
/** najwyższa liczba w jednym wierszu planu */
export const PLAN_MAX = 300;

export function emptyPlan(): ArmyPlan {
  return { orders: {}, keep: {}, off: [], rally: null, guard: 'economy', crisisUntil: 0, paused: false, made: 0 };
}

/** plan frakcji; tworzony przy pierwszej zmianie */
export function planOf(s: GameState, f: FactionId): ArmyPlan {
  const fac = s.factions[f];
  fac.plan ??= emptyPlan();
  return fac.plan;
}

/** jednostki, które plan może zamawiać: wojsko i wsparcie kultury, bez bohaterów i osadników */
export function plannable(s: GameState, f: FactionId): string[] {
  return trainableFor(s, f).filter((u) => UNITS[u] && !UNITS[u].hero && !UNITS[u].canFound);
}

export function crisisOn(s: GameState, plan: ArmyPlan): boolean {
  return plan.crisisUntil > s.time;
}

/** obowiązujący poziom ochrony (mobilizacja kryzysowa ma pierwszeństwo, dopóki trwa) */
export function guardLevel(s: GameState, plan: ArmyPlan): GuardLevel | 'crisis' {
  return crisisOn(s, plan) ? 'crisis' : plan.guard;
}

/** miejsca pracy osady: ukończone budynki z robotnikami (wszystkie albo tylko żywność) */
function jobs(s: GameState, st: Settlement, foodOnly: boolean): number {
  let n = 0;
  for (const b of s.buildings) {
    if (b.settlementId !== st.id || b.progress < 1) continue;
    const d = factionBuilding(s, b.faction, b.type, b.origin);
    if (!d.workers) continue;
    // pobór wojenny zostawia ludzi do pól, sieci i obsady zaplecza Koszar
    if (foodOnly && !d.facility && (d.yield?.res ?? d.convert?.to) !== 'food') continue;
    // rozbudowany zakład ma więcej stanowisk (sim/works)
    n += workWorkers(s, b);
  }
  return n;
}

/**
 * Ilu mieszkańców pobór zostawia w osadzie.
 * - Zaplecze (domyślnie): pełna obsada pracy, ale nie więcej niż mieszkania minus jeden (osada stale
 *   rośnie i oddaje przyrost), oraz próg 10/20 mieszkańców, od którego zależą jej ziemie.
 * - Pobór wojenny: tylko ludzie do pól i sieci; materiały i Esencja mogą stanąć.
 * - Mobilizacja kryzysowa: wszyscy poza dwoma mieszkańcami (twarde minimum szkolenia).
 */
export function reserveFor(s: GameState, st: Settlement, level: GuardLevel | 'crisis'): number {
  if (level === 'crisis') return 2;
  const cap = housing(s, st);
  if (level === 'war') return Math.max(2, Math.min(jobs(s, st, true), cap - 1));
  const border = st.pop >= 20 ? 20 : st.pop >= 10 ? 10 : 0;
  return Math.max(2, Math.min(jobs(s, st, false), cap - 1), border);
}

/** zlecenia planu w kolejce osady */
export function autoQueued(st: Settlement): number {
  let n = 0;
  for (const q of st.queue) if (q.auto) n++;
  return n;
}

function hasBarracks(s: GameState, st: Settlement): boolean {
  return s.buildings.some((b) => b.settlementId === st.id && b.progress >= 1 && factionBuilding(s, b.faction, b.type, b.origin).trains);
}

export interface SettlementRecruit {
  /** czy osada może teraz przyjąć zlecenie planu (pomijając koszt i rodzaj jednostki) */
  ok: boolean;
  /** krótki opis stanu dla gracza */
  text: string;
  /** ilu mieszkańców pobór w niej zostawia */
  reserve: number;
}

/** stan osady w poborze: czy uczestniczy, a jeśli nie może szkolić, to dlaczego */
export function settlementRecruit(s: GameState, st: Settlement, plan: ArmyPlan): SettlementRecruit {
  const level = guardLevel(s, plan);
  const reserve = reserveFor(s, st, level);
  const no = (text: string): SettlementRecruit => ({ ok: false, text, reserve });
  if (plan.off.includes(st.id)) return no('wyłączona z poboru');
  if (!hasBarracks(s, st)) return no('brak Koszar');
  if (level !== 'crisis' && s.time - st.lastAttacked < UNDER_ATTACK) return no('broni się, nie oddaje ludzi');
  if (level !== 'crisis' && st.unrestUntil > s.time) return no('niepokój po podboju');
  if (st.queue.length >= 5) return no('kolejka pełna');
  if (Math.floor(st.pop) - 1 < reserve) return no(`chroni mieszkańców (zostaje ${reserve})`);
  const busy = st.queue.find((q) => q.auto);
  return { ok: true, text: busy ? `szkoli: ${unitName(s, st.faction, busy.unit)}` : 'gotowa', reserve };
}

/** ile sztuk każdego rodzaju jest w państwie: żywe jednostki i wszystkie kolejki (ręczne też) */
function haveCounts(s: GameState, f: FactionId): Record<string, number> {
  const have: Record<string, number> = {};
  for (const u of s.units) if (u.faction === f && u.hp > 0) have[u.type] = (have[u.type] ?? 0) + 1;
  for (const st of s.settlements) if (st.faction === f) for (const q of st.queue) have[q.unit] = (have[q.unit] ?? 0) + 1;
  return have;
}

export interface PlanNeed {
  unit: string;
  /** brak do stałego składu */
  keep: number;
  /** pozostałe zamówienie jednorazowe */
  order: number;
  /** obecnie w państwie (żywe i w kolejkach) */
  have: number;
}

/** czego plan jeszcze potrzebuje, w kolejności rodzajów kultury */
export function planNeeds(s: GameState, f: FactionId, plan: ArmyPlan): PlanNeed[] {
  const have = haveCounts(s, f);
  const out: PlanNeed[] = [];
  for (const unit of plannable(s, f)) {
    const h = have[unit] ?? 0;
    const keep = Math.max(0, (plan.keep[unit] ?? 0) - h);
    const order = Math.max(0, plan.orders[unit] ?? 0);
    if (keep || order) out.push({ unit, keep, order, have: h });
  }
  return out;
}

/** czy rodzaj jednostki jest w ogóle dostępny frakcji (odkrycia, poziom osady z Koszarami) */
export function unitBlock(s: GameState, f: FactionId, unit: string): string | null {
  const d = UNITS[unit];
  if (d.requires && !hasDisc(s, f, d.requires)) return 'wymaga odkrycia';
  if (d.minLevel && !s.settlements.some((st) => st.faction === f && (st.level ?? 1) >= d.minLevel! && hasBarracks(s, st)))
    return d.minLevel >= 3 ? 'wymaga Warowni z Koszarami' : 'wymaga Grodu z Koszarami';
  return realmFacilityBlock(s, f, unit);
}

type RecruitResource = ResKey | 'iron';
const RES_NAME: Record<RecruitResource, string> = { food: 'żywności', mat: 'materiałów', ess: 'Esencji', iron: 'żelaza' };

/**
 * Zapas żywności, którego pobór nie rusza. Osady rosną tym szybciej, im więcej jedzenia w spichlerzach
 * (do 150), a przy pustych spichlerzach głodują. Przy ujemnym bilansie zapas rośnie o minutę deficytu
 * (przy poborze wojennym o pół minuty). Mobilizacja kryzysowa wydaje wszystko.
 */
export function foodFloor(s: GameState, f: FactionId, level: GuardLevel | 'crisis'): number {
  if (level === 'crisis') return 0;
  const drain = Math.max(0, -(derived(s).rates[f]?.food ?? 0));
  return level === 'war' ? Math.round(40 + drain * 30) : Math.round(150 + drain * 60);
}

function missing(s: GameState, f: FactionId, unit: string, floor: number): RecruitResource[] {
  const res = s.factions[f].res;
  const cost = UNITS[unit].cost;
  return (Object.keys(cost) as RecruitResource[]).filter((k) => (cost[k] ?? 0) + (k === 'food' ? floor : 0) > (res[k] ?? 0));
}

/**
 * Najlepsza osada na kolejne zlecenie: taka, która lokalnie może szkolić ten rodzaj (Koszary, poziom,
 * zaplecze), z najkrótszą kolejką, najwięcej wolnych ludzi i najbliżej zbiórki. Zwykłe wojsko omija
 * osady, których zaplecze jest teraz potrzebne innym rodzajom z planu, a rodzaj z pasującym zapleczem
 * woli osadę, w której szkoli się szybciej.
 */
function bestSettlement(s: GameState, f: FactionId, plan: ArmyPlan, unit: string, ready: Settlement[], special: string[]): Settlement | null {
  const d = UNITS[unit];
  const level = guardLevel(s, plan);
  const need = facilityNeeded(s, f, unit);
  let best: Settlement | null = null;
  let bk = Infinity;
  for (const st of ready) {
    if (st.queue.length >= 5 || autoQueued(st) >= AUTO_DEPTH) continue;
    if (localTrainBlock(s, st, unit)) continue;
    const spare = Math.floor(st.pop) - d.pop - reserveFor(s, st, level);
    if (spare < 0) continue;
    const far = plan.rally ? dist(st.x, st.y, plan.rally.x, plan.rally.y) : 0;
    // osada, której zaplecze czeka na inne rodzaje z planu, nie przyjmuje zwykłego wojska
    if (!need && special.some((u) => !localTrainBlock(s, st, u))) continue;
    const fast = need && need === affinityOf(s, st) ? 5e5 : 0;
    const key = st.queue.length * 1e6 - fast - Math.min(spare, 99) * 1e3 + Math.min(far, 999);
    if (key < bk) {
      bk = key;
      best = st;
    }
  }
  return best;
}

export interface PlanStatus {
  needs: PlanNeed[];
  /** zlecenia planu w kolejkach */
  queued: number;
  /** co teraz zatrzymuje pobór (null: plan pracuje albo nie ma czego robić) */
  stop: string | null;
  /** osady, które mogą przyjąć zlecenie */
  ready: number;
}

/**
 * Wykonanie planu jednej frakcji. Zleca po kolei rodzaj z największym brakiem, w osadzie wybranej przez
 * bestSettlement, aż zabraknie wolnych osad, zasobów albo dowodzenia. Gdy rodzaj z pierwszeństwem czeka
 * na zasób, tańsze rodzaje nie zjadają tego zasobu (inaczej drogie jednostki nigdy by nie powstały).
 * Z `apply = false` niczego nie zmienia i tylko mówi, co blokuje pobór (do panelu, także w multiplayerze).
 */
export function runPlan(s: GameState, f: FactionId, apply = true): PlanStatus {
  const fac = s.factions[f];
  const plan = fac.plan ?? emptyPlan();
  const mine = s.settlements.filter((st) => st.faction === f);
  let queued = 0;
  for (const st of mine) queued += autoQueued(st);
  const needs = planNeeds(s, f, plan);
  const ready = mine.filter((st) => settlementRecruit(s, st, plan).ok);
  const status: PlanStatus = { needs, queued, stop: null, ready: ready.length };
  if (!needs.length) return status;
  if (plan.paused) return { ...status, stop: 'Pobór wstrzymany' };
  if (!fac.alive) return status;

  const left = new Map(needs.map((n) => [n.unit, { ...n }]));
  const cap = commandCap(s, f);
  let used = commandUsed(s, f);
  const held = new Set<RecruitResource>();
  const why: string[] = [];
  const floor = foodFloor(s, f, guardLevel(s, plan));
  const order = plannable(s, f);
  const guardAll = mine.length > 0 && !ready.length;
  // rodzaje z planu, które szkoli tylko osada z zapleczem i na które stać państwo: ich osady nie
  // zapychamy zwykłym wojskiem (liczone na nowo po każdym zleceniu)
  const special = () =>
    [...left.values()].filter((x) => x.keep + x.order > 0 && facilityNeeded(s, f, x.unit) && !unitBlock(s, f, x.unit) && !missing(s, f, x.unit, floor).length).map((x) => x.unit);
  for (let n = 0; n < mine.length * AUTO_DEPTH + 1; n++) {
    // rodzaj z największym brakiem; przy remisie wcześniejszy na liście kultury
    const cands = [...left.values()].filter((x) => x.keep + x.order > 0).sort((a, b) => b.keep + b.order - (a.keep + a.order) || order.indexOf(a.unit) - order.indexOf(b.unit));
    let placed = false;
    for (const need of cands) {
      const d = UNITS[need.unit];
      const block = unitBlock(s, f, need.unit);
      if (block) {
        why.push(`${unitName(s, f, need.unit)}: ${block}`);
        continue;
      }
      if (!d.tags.includes('civil') && used + d.pop > cap) {
        why.push(`Limit dowodzenia (${used}/${cap})`);
        continue;
      }
      const lack = missing(s, f, need.unit, floor);
      if (lack.length || (d.cost && (Object.keys(d.cost) as RecruitResource[]).some((k) => held.has(k)))) {
        if (lack.length === 1 && lack[0] === 'food' && floor > 0 && (d.cost.food ?? 0) <= s.factions[f].res.food) why.push(`Chroni zapas żywności (zostaje ${floor})`);
        else if (lack.length) why.push(`Brakuje ${lack.map((k) => RES_NAME[k]).join(' i ')} (${unitName(s, f, need.unit)})`);
        for (const k of lack) held.add(k);
        continue;
      }
      const st = bestSettlement(s, f, plan, need.unit, ready, special());
      if (!st) {
        // wszystkie osady już szkolą zlecenia planu: to pełne tempo, nie postój
        const busy = ready.some((x) => autoQueued(x) >= AUTO_DEPTH && !localTrainBlock(s, x, need.unit));
        const where = facilityNeeded(s, f, need.unit);
        if (!busy)
          why.push(
            guardAll
              ? 'Żadna osada nie może teraz szkolić'
              : where
                ? `${unitName(s, f, need.unit)}: osady z zapleczem (${BUILDINGS[where].name}) nie mają wolnych ludzi`
                : d.minLevel
                  ? `${unitName(s, f, need.unit)}: żadna osada na wymaganym poziomie nie ma wolnych ludzi`
                  : 'Osady nie mają wolnych ludzi',
          );
        continue;
      }
      if (!apply) {
        placed = true;
        break;
      }
      const err = trainError(s, st, need.unit);
      if (err || !enqueueTraining(s, st, need.unit, true)) {
        why.push(`${st.name}: ${err ?? 'odmowa'}`);
        ready.splice(ready.indexOf(st), 1);
        continue;
      }
      if (!d.tags.includes('civil')) used += d.pop;
      plan.made++;
      if (need.keep > 0) need.keep--;
      else {
        need.order--;
        plan.orders[need.unit] = Math.max(0, (plan.orders[need.unit] ?? 0) - 1);
        if (!plan.orders[need.unit]) delete plan.orders[need.unit];
      }
      placed = true;
      break;
    }
    if (!placed || !apply) break;
  }
  if (!apply && why.length === 0) return status;
  if (why.length) status.stop = why[0];
  return status;
}

/** co sekundę: wszystkie frakcje z planem (ludzie i SI tym samym kodem) */
export function recruitTick(s: GameState): void {
  for (const f of s.factions) if (f.alive && f.plan && !f.plan.paused) runPlan(s, f.id, true);
}

/** porządkuje plan wczytany z zapisu albo przysłany z zewnątrz */
export function sanitizePlan(p: ArmyPlan | undefined): ArmyPlan | undefined {
  if (!p || typeof p !== 'object') return undefined;
  const clean = (r: unknown) => {
    const out: Record<string, number> = {};
    if (r && typeof r === 'object') for (const [k, v] of Object.entries(r)) if (UNITS[k] && Number.isFinite(v) && (v as number) > 0) out[k] = Math.min(PLAN_MAX, Math.floor(v as number));
    return out;
  };
  return {
    orders: clean(p.orders),
    keep: clean(p.keep),
    off: Array.isArray(p.off) ? p.off.filter((x) => Number.isSafeInteger(x)) : [],
    rally: p.rally && Number.isFinite(p.rally.x) && Number.isFinite(p.rally.y) ? { x: p.rally.x, y: p.rally.y } : null,
    guard: p.guard === 'war' ? 'war' : 'economy',
    crisisUntil: Number.isFinite(p.crisisUntil) ? p.crisisUntil : 0,
    paused: !!p.paused,
    made: Number.isFinite(p.made) ? p.made : 0,
  };
}
