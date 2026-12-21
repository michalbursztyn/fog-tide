// Rozwój osad ras graczy: zaplecze Koszar i rozbudowa osady, która trwa.
// Państwo odblokowuje rodzaje wojska badaniami, ale szkoli je tylko osada, która ma przy Koszarach
// właściwe zaplecze (Stajnie, Lazaret, Plac Ćwiczeń, Warsztat Machin, Krąg Mgły). Miejsc na zaplecze
// jest tyle, ile pozwala poziom osady; zaplecze pasujące do specjalizacji nie zajmuje miejsca.
// Ręczne szkolenie, Pobór, SI i interfejs korzystają z tych samych funkcji.
// Grzybnia i Szklani (frakcje bez `development`) szkolą jak dawniej: nic tu ich nie dotyczy.
import { BUILDINGS } from '../content/buildings';
import { AFFINITY_DRILL, AFFINITY_TRAIN, SPECS } from '../content/specs';
import { UNITS } from '../content/units';
import type { Building, FactionId, GameState, Settlement } from './types';
import { buildingName, dist, fdef, hasDisc, LEVELS } from './world';
import { specAffinity, specMult } from './specs';
import { mountBlock, realmMountBlock } from './herds-rules';

/** miejsca zaplecza Koszar według poziomu osady (Osada, Gród, Warownia) */
export const FACILITY_SLOTS = [1, 2, 3];
/** zaplecze stoi najwyżej tyle pól od Koszar swojej osady */
export const FACILITY_REACH = 3;
/** budowle zaplecza w kolejności paska budowy */
export const FACILITIES = Object.values(BUILDINGS).filter((b) => b.facility).map((b) => b.id);

const UNIT_FACILITY: Record<string, string> = {};
for (const id of FACILITIES) for (const u of BUILDINGS[id].facility!.units) UNIT_FACILITY[u] = id;

/** czy frakcja rozwija osady według zasad ras graczy */
export function developed(s: GameState, f: FactionId): boolean {
  return !!s.factions[f] && !!fdef(s, f).development;
}

/** zaplecze, którego wymaga jednostka (null: wystarczą Koszary) */
export function facilityFor(unit: string): string | null {
  return UNIT_FACILITY[unit] ?? null;
}

/** zaplecze, którego jednostka wymaga u tej frakcji (Grzybnia i Szklani: nigdy) */
export function facilityNeeded(s: GameState, f: FactionId, unit: string): string | null {
  return developed(s, f) ? facilityFor(unit) : null;
}

/** Koszary osady (także w budowie) */
export function barracksOf(s: GameState, st: Settlement): Building | undefined {
  return s.buildings.find((b) => b.settlementId === st.id && BUILDINGS[b.type].trains);
}

export function hasReadyBarracks(s: GameState, st: Settlement): boolean {
  return s.buildings.some((b) => b.settlementId === st.id && BUILDINGS[b.type].trains && b.progress >= 1);
}

export function facilitySlots(st: Settlement): number {
  return FACILITY_SLOTS[Math.min(st.level ?? 1, FACILITY_SLOTS.length) - 1];
}

/** zaplecze pasujące do specjalizacji osady: nie zajmuje miejsca i działa lepiej (zależy od świata: sim/specs) */
export function affinityOf(s: GameState, st: Settlement | undefined): string | null {
  const sp = st?.spec ? SPECS[st.spec] : undefined;
  return sp ? specAffinity(s, sp) : null;
}

export function facilitiesIn(s: GameState, st: Settlement): Building[] {
  return s.buildings.filter((b) => b.settlementId === st.id && BUILDINGS[b.type].facility);
}

/** zajęte miejsca zaplecza (zaplecze pasujące do specjalizacji się nie liczy) */
export function slotsUsed(s: GameState, st: Settlement): number {
  const free = affinityOf(s, st);
  let n = 0;
  for (const b of facilitiesIn(s, st)) if (b.type !== free) n++;
  return n;
}

export type FacilityState = 'ready' | 'building' | 'idle' | 'none';

/** stan zaplecza w osadzie: gotowe i obsadzone, w budowie, bez obsady albo brak */
export function facilityState(s: GameState, st: Settlement, type: string): FacilityState {
  const b = s.buildings.find((x) => x.settlementId === st.id && x.type === type);
  if (!b) return 'none';
  if (b.progress < 1) return 'building';
  return b.workers >= BUILDINGS[type].workers ? 'ready' : 'idle';
}

/**
 * Dlaczego zaplecza nie da się postawić na tym polu (null: można). Wołane z placementError
 * dla osady, do której należy pole.
 */
export function facilityPlacementError(s: GameState, st: Settlement, type: string, x: number, y: number): string | null {
  const bar = barracksOf(s, st);
  if (!bar) return 'Najpierw postaw Koszary w tej osadzie';
  if (dist(bar.x, bar.y, x, y) > FACILITY_REACH + 0.5) return `Za daleko od Koszar (najwyżej ${FACILITY_REACH} pola)`;
  if (affinityOf(s, st) !== type) {
    const used = slotsUsed(s, st);
    const slots = facilitySlots(st);
    if (used >= slots) return `Brak miejsca zaplecza (${used}/${slots})${(st.level ?? 1) < LEVELS.length ? ': rozbuduj osadę' : ''}`;
  }
  return null;
}

/**
 * Lokalne warunki szkolenia w osadzie: Koszary, poziom osady, zaplecze i (w światach z hodowlą)
 * gotowy wierzchowiec w Stajniach osady, bez kosztu, kolejki i ludzi. Te same dla ręcznego szkolenia, Poboru i SI.
 */
export function localTrainBlock(s: GameState, st: Settlement, unit: string): string | null {
  const def = UNITS[unit];
  if (def.minLevel && (st.level ?? 1) < def.minLevel) return `Wymaga osady na poziomie ${LEVELS[def.minLevel - 1].name}`;
  if (!hasReadyBarracks(s, st)) return 'Wymaga koszar';
  const need = facilityNeeded(s, st.faction, unit);
  if (need) {
    const name = buildingName(s, st.faction, need);
    switch (facilityState(s, st, need)) {
      case 'none':
        return `Wymaga: ${name} w tej osadzie`;
      case 'building':
        return `${name} w budowie`;
      case 'idle':
        return `${name} bez obsady (brak wolnych mieszkańców)`;
    }
  }
  return mountBlock(s, st, unit);
}

/** czas szkolenia w osadzie: specjalizacja (Twierdza) i zaplecze pasujące do specjalizacji */
export function trainTimeFor(s: GameState, st: Settlement, unit: string): number {
  const base = UNITS[unit].trainTime * specMult(st, 'trainTime');
  const need = facilityNeeded(s, st.faction, unit);
  return need && need === affinityOf(s, st) ? base * AFFINITY_TRAIN : base;
}

/** doświadczenie, z którym rekrut wychodzi z Koszar (Plac Ćwiczeń; w Twierdzy druga ranga) */
export function recruitXp(s: GameState, st: Settlement, unit: string): number {
  if (!developed(s, st.faction) || UNITS[unit].dmg <= 0) return 0;
  for (const b of facilitiesIn(s, st)) {
    const drill = BUILDINGS[b.type].facility!.drill;
    if (!drill || facilityState(s, st, b.type) !== 'ready') continue;
    return affinityOf(s, st) === b.type ? AFFINITY_DRILL : drill;
  }
  return 0;
}

/**
 * Co w całym państwie blokuje dany rodzaj z powodu zaplecza (null: jakaś osada z Koszarami go szkoli
 * albo zaplecze nie jest potrzebne). Do Poboru i panelu planu.
 */
export function realmFacilityBlock(s: GameState, f: FactionId, unit: string): string | null {
  const need = facilityNeeded(s, f, unit);
  if (!need) return null;
  const block = realmFacility(s, f, need);
  return block ?? realmMountBlock(s, f, unit);
}

function realmFacility(s: GameState, f: FactionId, need: string): string | null {
  let building = false;
  let idle = false;
  for (const st of s.settlements) {
    if (st.faction !== f || !hasReadyBarracks(s, st)) continue;
    const state = facilityState(s, st, need);
    if (state === 'ready') return null;
    if (state === 'building') building = true;
    if (state === 'idle') idle = true;
  }
  const of = BUILDINGS[need].facility!.of;
  if (idle) return `${buildingName(s, f, need)} bez obsady`;
  if (building) return `${buildingName(s, f, need)} w budowie`;
  return `wymaga ${of} przy Koszarach`;
}

/** osady, które teraz mogą szkolić dany rodzaj (lokalnie: Koszary, poziom, zaplecze) */
export function trainingTowns(s: GameState, f: FactionId, unit: string): Settlement[] {
  return s.settlements.filter((st) => st.faction === f && !localTrainBlock(s, st, unit));
}

/** czas rozbudowy osady do następnego poziomu (0: od razu, jak u Grzybni i Szklanych) */
export function raiseTime(s: GameState, st: Settlement): number {
  const next = LEVELS[st.level ?? 1];
  return next && developed(s, st.faction) ? next.time : 0;
}

/** wymagania jednostki w państwie: odkrycie, poziom i zaplecze (do opisów, bez stanu gry) */
export function unitPath(unit: string): { discovery?: string; level?: number; facility?: string } {
  const d = UNITS[unit];
  const facility = facilityFor(unit) ?? undefined;
  const fd = facility ? BUILDINGS[facility] : undefined;
  const level = Math.max(d.minLevel ?? 1, fd?.minLevel ?? 1);
  return { discovery: d.requires ?? fd?.requires, level: level > 1 ? level : undefined, facility };
}

/** czy państwo zna odkrycie wymagane przez zaplecze */
export function facilityUnlocked(s: GameState, f: FactionId, type: string): boolean {
  const d = BUILDINGS[type];
  return (!d.requires || hasDisc(s, f, d.requires)) && (!d.cultures || d.cultures.includes(s.factions[f].defId));
}
