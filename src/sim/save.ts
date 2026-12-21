// Zapis i wczytywanie w localStorage przeglądarki.
import { DEFAULT_RACE, isPlayerRace, RACE_RULES, RACES } from '../content/races';
import { MIN_SAVE_VERSION, SAVE_VERSION } from './mapgen';
import type { GameState } from './types';
import { formatTime, LEVELS } from './world';
import { SPECS } from '../content/specs';
import { sanitizePlan } from './recruit';
import { tiersOf } from './works';
import { sanitizeHerds } from './herds';
import { sanitizeMines } from './mines';
import { sanitizeShells } from './siege';
import { FACTIONS } from '../content/factions';

export const SLOTS = ['auto', '1', '2', '3'] as const;
/** dawna nazwa frakcji Ludzi w zapisach do wersji 4 */
const LEGACY_KIN_NAME = 'Dom Czuwania';
export type Slot = (typeof SLOTS)[number];

const key = (slot: Slot) => `przyplyw.multiplayer-variant.solo.${slot}`;

export interface SaveInfo {
  slot: Slot;
  time: number;
  savedAt: number;
  label: string;
}

export function saveGame(s: GameState, slot: Slot): boolean {
  if (s.showcase) return false;
  try {
    localStorage.setItem(key(slot), JSON.stringify({ savedAt: Date.now(), state: s }));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(slot: Slot): GameState | null {
  try {
    const raw = localStorage.getItem(key(slot));
    if (!raw) return null;
    const data = JSON.parse(raw) as { state: GameState };
    if (!data.state || data.state.version < MIN_SAVE_VERSION || data.state.version > SAVE_VERSION) return null;
    return migrate(data.state);
  } catch {
    return null;
  }
}

export function saveInfo(slot: Slot): SaveInfo | null {
  try {
    const raw = localStorage.getItem(key(slot));
    if (!raw) return null;
    const data = JSON.parse(raw) as { savedAt: number; state: GameState };
    if (!data.state || data.state.version < MIN_SAVE_VERSION || data.state.version > SAVE_VERSION) return null;
    const when = new Date(data.savedAt).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
    const pop = data.state.settlements.filter((x) => x.faction === 0).length;
    return { slot, time: data.state.time, savedAt: data.savedAt, label: `${when} · czas gry ${formatTime(data.state.time)} · osady: ${pop}` };
  } catch {
    return null;
  }
}

/** Przenosi zapis ze starszej wersji do bieżącej, zachowując postęp. */
export function migrate(s: GameState): GameState {
  const n = s.map.w * s.map.h;
  // 4 -> 5: rasy graczy. Dawny Dom Czuwania to Ludzie; frakcja zachowuje zasady i cały dobytek.
  // Człowiek grający w starszej sesji Grzybnią albo Szklanymi zostaje przy swojej kulturze (bez rasy).
  for (const f of s.factions) {
    if (f.defId !== RACE_RULES || isPlayerRace(f.race)) continue;
    f.race = DEFAULT_RACE;
    if (f.name === LEGACY_KIN_NAME) f.name = RACES[DEFAULT_RACE].name;
  }
  // 2 -> 3: wyrąb lasu i specjalizacje osad
  if (!s.map.cut || s.map.cut.length !== n) s.map.cut = new Array(n).fill(0);
  for (const st of s.settlements) {
    if (st.spec === undefined) st.spec = null;
    if (st.level === undefined) st.level = 1;
    // 5 -> 6: trwająca rozbudowa osady (starsze zapisy jej nie mają; uszkodzoną pomijamy)
    if (st.raise !== undefined) {
      const r = st.raise;
      const ok = r && Number.isInteger(r.level) && r.level === (st.level ?? 1) + 1 && r.level <= LEVELS.length && Number.isFinite(r.left) && Number.isFinite(r.total) && r.total > 0;
      if (ok) st.raise = { level: r.level, left: Math.max(0, Math.min(r.left, r.total)), total: r.total, ...(r.spec === undefined ? {} : { spec: r.spec && SPECS[r.spec] ? r.spec : null }) };
      else delete st.raise;
    }
  }
  // zakłady nowych światów (sim/works): poziom i trwająca rozbudowa; uszkodzone wartości pomijamy
  for (const b of s.buildings) {
    // Brak pochodzenia w starym zapisie nie pozwala odgadnąć dawnego właściciela.
    if (b.origin !== undefined && (typeof b.origin !== 'string' || !FACTIONS[b.origin])) delete b.origin;
    if (!b.origin || b.originAdapted !== 1) delete b.originAdapted;
    const top = 1 + (tiersOf(b.type)?.length ?? 0);
    if (b.tier !== undefined && !(Number.isInteger(b.tier) && b.tier >= 1 && b.tier <= top)) delete b.tier;
    if (b.tier === 1) delete b.tier;
    if (b.upgrade !== undefined) {
      const u = b.upgrade;
      const ok = u && u.tier === (b.tier ?? 1) + 1 && u.tier <= top && Number.isFinite(u.left) && Number.isFinite(u.total) && u.total > 0;
      if (ok) b.upgrade = { tier: u.tier, left: Math.max(0, Math.min(u.left, u.total)), total: u.total };
      else delete b.upgrade;
    }
  }
  s.objectives ??= [];
  // hodowla wierzchowców (sim/herds): wybiegi, rezerwacje w kolejkach, stada w drodze; uszkodzone wartości pomijamy
  sanitizeHerds(s);
  // kopalnie (sim/mines): złoża nowych światów, zapas żelaza i powód postoju; pociski w locie (sim/siege)
  sanitizeMines(s);
  sanitizeShells(s);
  // plan armii (Pobór): zapisy sprzed niego go nie mają i grają jak dotąd
  for (const f of s.factions) {
    const plan = sanitizePlan(f.plan);
    if (plan) f.plan = plan;
    else delete f.plan;
  }
  s.version = SAVE_VERSION;
  return s;
}
