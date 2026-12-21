// Władza: ile osad cywilizacja gracza prowadzi w pełni w nowych światach (flaga `realm`).
// Źródła są widoczne i do odebrania: poziom stolicy oraz obsadzone Strażnice na mapie.
// To miękki limit: osadę można założyć albo zdobyć zawsze, ale ta ponad władzą jest placówką
// przygraniczną. Pracuje słabiej, rośnie powoli, nie rozbudowuje się i nie dokłada dowodzenia
// ani magazynów, dopóki władza znów jej nie obejmie (najpierw tracą ją osady objęte najpóźniej).
// Dawne światy i społeczności SI mają własne zasady (settlementBudget w factions/expansion).
import { UNITS } from '../content/units';
import { strongholdsHeld } from './strongholds';
import { isHuman } from './player';
import type { FactionId, GameState, Settlement } from './types';
import { fdef, levelName, log } from './world';

/** władza bez stolicy i Strażnic: stolica oraz jedna osada więcej */
export const AUTHORITY_BASE = 2;
/** osada ponad władzą: tyle pracy i przyrostu ludności co osada objęta władzą */
export const BEYOND_WORK = 0.6;
export const BEYOND_GROWTH = 0.35;

/** czy świat ma zasady władzy i ziem według poziomu (nowe światy) */
export function realmRules(s: GameState): boolean {
  return !!s.flags.realm;
}

/** czy cywilizacja podlega władzy: Ludzie graczy (także boty testowe) w nowym świecie */
export function governed(s: GameState, f: FactionId): boolean {
  return realmRules(s) && !!s.factions[f] && !!fdef(s, f).development;
}

export function capitalOf(s: GameState, f: FactionId): Settlement | undefined {
  return s.settlements.find((st) => st.faction === f && st.isCapital);
}

/** źródła władzy do panelu: stolica (2 + jej poziom) i każda obsadzona Strażnica */
export function authoritySources(s: GameState, f: FactionId): { label: string; value: number }[] {
  const capital = capitalOf(s, f);
  const out = [{ label: 'Rdzeń państwa', value: AUTHORITY_BASE }];
  if (capital) out.push({ label: `Stolica ${capital.name} (${levelName(capital)})`, value: capital.level ?? 1 });
  const towers = strongholdsHeld(s, f);
  if (towers) out.push({ label: `Obsadzone Strażnice (${towers})`, value: towers });
  // Przegląd świata to lokalna pracownia z kilkunastoma osadami gracza: każdą dzielnicę da się wypróbować w pełni
  if (s.showcase && s.showcase.variant!=='world') out.push({ label: 'Przegląd świata: wszystkie osady do prób', value: s.settlements.filter((st) => st.faction === f).length });
  return out;
}

/** ile osad utrzyma cywilizacja (Infinity: brak zasad władzy) */
export function authority(s: GameState, f: FactionId): number {
  if (!governed(s, f)) return Infinity;
  return authoritySources(s, f).reduce((n, x) => n + x.value, 0);
}

/** chwila objęcia osady: założenie albo ostatnie zdobycie */
function acquired(s: GameState, st: Settlement): number {
  return Math.max(st.founded, s.flags[`taken${st.id}`] ?? -Infinity);
}

/** osady cywilizacji w kolejności władzy: stolica, potem od najdawniej objętej */
export function governedOrder(s: GameState, f: FactionId): Settlement[] {
  return s.settlements
    .filter((st) => st.faction === f)
    .sort((a, b) => Number(b.isCapital) - Number(a.isCapital) || acquired(s, a) - acquired(s, b) || a.id - b.id);
}

/** osady ponad władzę (najpóźniej objęte) */
export function beyondAuthority(s: GameState, f: FactionId): Settlement[] {
  const limit = authority(s, f);
  if (limit === Infinity) return [];
  return governedOrder(s, f).slice(Math.max(1, limit));
}

/**
 * Czy osada jest ponad władzę: według oznaczenia z ostatniego kroku (realmTick). Oznaczenie leży we flagach
 * frakcji, więc widok gracza w multiplayerze pokazuje to samo co serwer, bez znajomości cudzych zdobyczy.
 */
export function isBeyondAuthority(s: GameState, st: Settlement): boolean {
  return s.factions[st.faction]?.flags[`beyond${st.id}`] !== undefined;
}

/** osadnicy już wyszkoleni albo w kolejce: każdy z nich zajmie miejsce we władzy */
export function settlersPending(s: GameState, f: FactionId): number {
  let n = 0;
  for (const u of s.units) if (u.faction === f && u.hp > 0 && UNITS[u.type].canFound) n++;
  for (const st of s.settlements) if (st.faction === f) for (const q of st.queue) if (UNITS[q.unit].canFound) n++;
  return n;
}

/**
 * Ostrzeżenie przy zakładaniu kolejnej osady ponad władzę (null: mieści się we władzy).
 * Nie blokuje: nowa osada powstanie jako placówka przygraniczna.
 */
export function authorityWarning(s: GameState, f: FactionId, withSettlers: boolean): string | null {
  const limit = authority(s, f);
  if (limit === Infinity) return null;
  const used = s.settlements.filter((st) => st.faction === f).length + (withSettlers ? settlersPending(s, f) : 0);
  if (used < limit) return null;
  return `Władza ${Math.min(used, limit)}/${limit}: nowa osada będzie placówką przygraniczną (słabsza praca, powolny wzrost, bez rozbudowy), dopóki nie rozbudujesz stolicy albo nie obsadzisz Strażnicy`;
}

/** raz na sekundę: oznacza osady ponad władzę; pierwsze wejście w ten stan ogłaszamy */
export function realmTick(s: GameState): void {
  if (!realmRules(s)) return;
  for (const f of s.factions) {
    if (!f.alive || !governed(s, f.id)) continue;
    const over = beyondAuthority(s, f.id);
    for (const st of over) {
      const key = `beyond${st.id}`;
      if (f.flags[key] === undefined && isHuman(s, f.id))
        log(s, `${st.name} wykracza poza twoją władzę (${authority(s, f.id)} osad): jest placówką przygraniczną. Pracuje słabiej, rośnie powoli i nie rozbudowuje się, dopóki nie rozbudujesz stolicy albo nie obsadzisz Strażnicy.`, 'bad', st.x, st.y, true, [f.id]);
      f.flags[key] = s.time;
    }
    for (const key of Object.keys(f.flags)) {
      if (!key.startsWith('beyond')) continue;
      const id = Number(key.slice(6));
      if (!over.some((st) => st.id === id)) delete f.flags[key];
    }
  }
}
