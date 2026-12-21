// Doradca: na podstawie stanu gry wskazuje, które budynki są teraz przydatne i dlaczego.
// Mówi tylko o podstawowych zasadach, nigdy o ukrytych mechanikach.
import { BUILDINGS } from '../content/buildings';
import type { GameState, Settlement } from '../sim/types';
import { buildingName, derived, housing, unitName } from '../sim/world';
import { developed, FACILITIES, facilityUnlocked } from '../sim/military';
import { upgradeError } from '../sim/build';
import { SPECS } from '../content/specs';
import { WORK_TIERS } from '../content/works';
import { isWork, plotsUsed, workName, workPlots, workWorkers, worksRules } from '../sim/works';
import { anyPlotFree, upgradeCandidate } from './works';

export interface Need {
  reason: string;
  /** im wyżej, tym pilniej */
  weight: number;
}

const fmt = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1).replace('.', ',')}`;

export function freeWorkers(s: GameState, st: Settlement): number {
  const work = s.buildings.filter((b) => b.settlementId === st.id).reduce((a, b) => a + b.workers, 0);
  return Math.max(0, Math.floor(st.pop) - work);
}

export function openSlots(s: GameState, st: Settlement): number {
  return s.buildings
    .filter((b) => b.settlementId === st.id && b.progress >= 1)
    .reduce((a, b) => a + Math.max(0, workWorkers(s, b) - b.workers), 0);
}

function count(s: GameState, type: string, built = false): number {
  return s.buildings.filter((b) => b.faction === 0 && b.type === type && (!built || b.progress >= 1)).length;
}

/** budynki, które warto teraz postawić, z krótkim powodem */
export function buildingNeeds(s: GameState): Map<string, Need> {
  const out = new Map<string, Need>();
  const f = s.factions[0];
  const r = derived(s).rates[0] ?? { food: 0, mat: 0, ess: 0 };
  const mine = s.settlements.filter((x) => x.faction === 0);
  if (!mine.length) return out;
  const pending = (type: string) => s.buildings.some((b) => b.faction === 0 && b.type === type && b.progress < 1);

  if ((r.food < 0 || (f.res.food < 40 && r.food < 0.3)) && !pending('farm'))
    out.set('farm', { reason: `Żywność ${r.food < 0 ? 'ubywa' : 'rośnie bardzo wolno'} (${fmt(r.food)}/s).`, weight: r.food < 0 ? 5 : 3 });

  const full = mine.find((st) => st.pop >= housing(s, st) - 0.05 && st.unrestUntil <= s.time);
  if (full && !pending('huts')) {
    const limit = 7 + 3 * ((full.level ?? 1) - 1);
    const n = s.buildings.filter((b) => b.settlementId === full.id && b.type === 'huts').length;
    if (n < limit) out.set('huts', { reason: `Osada ${full.name} nie ma wolnych miejsc i przestała rosnąć.`, weight: 4 });
  }

  const idle = mine.find((st) => freeWorkers(s, st) >= 2 && openSlots(s, st) === 0 && !(worksRules(s, 0) && plotsUsed(s, st) >= workPlots(st)));
  if (idle && !out.has('farm')) {
    const t = r.mat < r.food ? 'lumber' : 'farm';
    if (!pending(t)) out.set(t, { reason: `W osadzie ${idle.name} są ludzie bez pracy.`, weight: 2 });
  }
  if (!out.has('lumber') && r.mat < 0.3 && count(s, 'lumber') < 2 && !pending('lumber'))
    out.set('lumber', { reason: `Materiały przybywają powoli (${fmt(r.mat)}/s).`, weight: 2 });

  if (count(s, 'barracks') === 0 && s.time > 90) out.set('barracks', { reason: 'Bez koszar nie wyszkolisz wojska ani osadników.', weight: 3 });
  if (count(s, 'condenser') === 0 && s.time > 150) out.set('condenser', { reason: 'Nie masz żadnego źródła Esencji, więc nie zbadasz odkryć.', weight: 2 });

  for (const st of mine) {
    const hub = st.spec ? SPECS[st.spec].hub : null;
    if (hub && !s.buildings.some((b) => b.settlementId === st.id && b.type === hub)) out.set(hub, { reason: `Osada ${st.name} nie ma jeszcze swojego centrum dzielnicy.`, weight: 2 });
  }
  // zaplecze Koszar: Pobór czeka na rodzaj, którego żadna osada nie szkoli, albo badanie otworzyło nowe zaplecze
  if (developed(s, 0) && count(s, 'barracks', true)) {
    const plan = f.plan;
    for (const type of FACILITIES) {
      if (!facilityUnlocked(s, 0, type) || count(s, type) || pending(type)) continue;
      const wanted = BUILDINGS[type].facility!.units.find((u) => (plan?.keep[u] ?? 0) + (plan?.orders[u] ?? 0) > 0);
      if (wanted) out.set(type, { reason: `Pobór czeka na: ${unitName(s, 0, wanted)}. Postaw ${buildingName(s, 0, type)} przy Koszarach osady, która ma ich szkolić.`, weight: 3 });
      else if (BUILDINGS[type].requires) out.set(type, { reason: `Badanie otworzyło ${buildingName(s, 0, type)}. Postaw je przy Koszarach osady, która ma szkolić ${BUILDINGS[type].facility!.gives}.`, weight: 1 });
    }
  }
  // nowe światy: przy pełnych miejscach zakładów pasek budowy nie poleca kolejnych kopii (doradza rozbudowę osady)
  if (!anyPlotFree(s)) for (const id of [...out.keys()]) if (isWork(id)) out.delete(id);
  const attacked = mine.find((st) => s.time - st.lastAttacked < 60);
  if (attacked && !s.buildings.some((b) => b.settlementId === attacked.id && b.type === 'tower'))
    out.set('tower', { reason: `Osada ${attacked.name} była niedawno atakowana.`, weight: 4 });
  return out;
}

/** najważniejsza wskazówka dla osady, tylko gdy jest jakiś problem */
export function settlementTip(s: GameState, st: Settlement): string | null {
  const r = derived(s).rates[0] ?? { food: 0, mat: 0, ess: 0 };
  // głód, niepokój i brak miejsc widać już w wierszu Ludność
  if (s.factions[0].res.food <= 0) return 'Wybierz priorytet Żywność i rozbuduj istniejące Pola lub Sieci. Przy niedoborze wolno to zrobić także w placówce i podczas niepokoju. Sprawdź obsadę, zalanie i utrzymanie armii.';
  if (st.unrestUntil > s.time || st.pop >= housing(s, st) - 0.05) return null;
  if (r.food < -0.05) return `Żywność ubywa (${fmt(r.food)}/s). Gdy się skończy, osady zaczną się wyludniać.`;
  const free = freeWorkers(s, st);
  if (free >= 2 && openSlots(s, st) === 0 && worksRules(s, st.faction) && plotsUsed(s, st) >= workPlots(st)) {
    const b = upgradeCandidate(s, st);
    if (b) return `Miejsca zakładów zajęte, a ${free} mieszkańców nie ma pracy. Rozbuduj ${workName(s, b)} w ${WORK_TIERS[b.type][(b.tier ?? 1) - 1].name}: więcej stanowisk i inny sposób pracy.`;
  } else if (free >= 2 && openSlots(s, st) === 0) return `${free} mieszkańców nie ma pracy. Postaw budynek produkcyjny, a zaczną wytwarzać zasoby.`;
  const missing = openSlots(s, st);
  if (missing >= 2) return `Budynkom brakuje ${missing} robotników. Osada musi urosnąć, żeby obsadzić wszystkie.`;
  if ((st.level ?? 1) === 1 && !upgradeError(s, st, 'granary')) return 'Osada może stać się Grodem. Wybierz powyżej, czym ma się zajmować.';
  const hub = st.spec ? SPECS[st.spec].hub : null;
  if (hub && !s.buildings.some((b) => b.settlementId === st.id && b.type === hub)) return `Postaw ${BUILDINGS[hub].name}: wzmacnia budynki w swoim promieniu, więc liczy się, gdzie stanie.`;
  return null;
}

/** Esencja leży bezczynnie, a są odkrycia do zbadania: krótka zachęta przy przycisku Odkryć */
export function essenceNag(s: GameState, affordable: number): string | null {
  const ess = s.factions[0].res.ess;
  if (affordable === 0 || s.time < 300 || ess < 120) return null;
  return `Masz ${Math.floor(ess)} Esencji i ${affordable} ${affordable === 1 ? 'odkrycie' : affordable < 5 ? 'odkrycia' : 'odkryć'} w zasięgu. Niewydana Esencja nic nie daje: odkrycia wzmacniają gospodarkę, wojsko i wieże.`;
}
