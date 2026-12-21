import { playerId } from '../sim/player';
// Cele prowadzące przez pierwszą godzinę gry. Widoczne są trzy naraz, w tej kolejności.
import type { GameState, Res } from '../sim/types';

export interface ObjectiveDef {
  id: string;
  title: string;
  /** tytuł w innej kulturze (nazwy budowli w poprawnej odmianie) */
  titles?: Record<string, string>;
  hint: string;
  reward: Partial<Res>;
  check: (s: GameState) => boolean;
}

const mine = (s: GameState) => s.settlements.filter((x) => x.faction === playerId(s));
const built = (s: GameState, type: string, n = 1) => s.buildings.filter((b) => b.faction === playerId(s) && b.type === type && b.progress >= 1).length >= n;
const army = (s: GameState) => s.units.filter((u) => u.faction === playerId(s) && !['settlers', 'herbalist'].includes(u.type)).length;

export const OBJECTIVES: ObjectiveDef[] = [
  { id: 'huts', title: 'Zbuduj Chaty', titles: { spore: 'Zbuduj Komory', glass: 'Zbuduj Kokony' }, hint: 'Osada przestała rosnąć, bo brakuje miejsc.', reward: { food: 25 }, check: (s) => built(s, 'huts') },
  { id: 'lumber', title: 'Postaw Wyrąb', titles: { spore: 'Postaw Korzeniarnię', glass: 'Postaw Szlifiernię' }, hint: 'Materiały z boru albo kamień ze wzgórz.', reward: { mat: 20 }, check: (s) => built(s, 'lumber', 2) || (built(s, 'lumber') && s.time > 60) },
  { id: 'explore', title: 'Zbadaj tajemnicze miejsce', hint: 'Zaznacz zwiadowcę i kliknij prawym przyciskiem na miejsce na mapie.', reward: { ess: 10 }, check: (s) => s.multiplayer ? !!s.factions[playerId(s)].flags.visitedSite : s.sites.some((x) => x.visited) },
  { id: 'barracks', title: 'Zbuduj Koszary', titles: { spore: 'Wyhoduj Sporangium', glass: 'Zbuduj Kuźnię Szkła' }, hint: 'Bez nich nie wyszkolisz wojska ani osadników.', reward: { mat: 20 }, check: (s) => built(s, 'barracks') },
  { id: 'condenser', title: 'Postaw Skraplacz przy nizinach', titles: { spore: 'Postaw Pijawkę przy nizinach', glass: 'Postaw Pryzmat przy nizinach' }, hint: 'Esencja płynie z mgły. Najwięcej przy polach, które zalewa.', reward: { ess: 10 }, check: (s) => built(s, 'condenser') },
  { id: 'army', title: 'Wyszkol 5 wojowników', hint: 'Rywale prędzej czy później przyjdą.', reward: { food: 40 }, check: (s) => army(s) >= 5 },
  { id: 'research', title: 'Zbadaj pierwsze odkrycie', hint: 'Przycisk Odkrycia na górnym pasku.', reward: { mat: 30 }, check: (s) => s.factions[playerId(s)].discoveries.length >= 1 },
  { id: 'second', title: 'Załóż drugą osadę', hint: 'Wyszkol Osadników w osadzie z Koszarami.', reward: { food: 40, mat: 30 }, check: (s) => mine(s).length >= 2 },
  { id: 'grod', title: 'Rozbuduj osadę w Gród', hint: 'Zaznacz osadę z co najmniej 18 mieszkańcami i wybierz jej specjalizację.', reward: { ess: 20, mat: 30 }, check: (s) => mine(s).some((x) => (x.level ?? 1) >= 2) },
  { id: 'tower', title: 'Ufortyfikuj granicę', hint: 'Wieża broni i poszerza ziemie.', reward: { ess: 15 }, check: (s) => built(s, 'tower') || built(s, 'lighthouse') },
  { id: 'great', title: 'Przetrwaj Wielki Przypływ', hint: 'Co kilka cykli mgła sięga znacznie wyżej niż zwykle.', reward: { ess: 25 }, check: (s) => s.tide.cycle >= 4 && mine(s).length > 0 },
  { id: 'pop40', title: 'Zgromadź 40 mieszkańców', hint: 'Więcej osad, więcej Chat, więcej żywności.', reward: { mat: 60 }, check: (s) => mine(s).reduce((a, b) => a + b.pop, 0) >= 40 },
  { id: 'diplo', title: 'Wpłyń na rywala', hint: 'Rozejm, dar albo zdobyta osada. Każda droga coś zmienia.', reward: { ess: 25 }, check: (s) => s.factions.some((f) => f.id !== playerId(s) && (f.truce[playerId(s)] ?? 0) > s.time) || s.factions[playerId(s)].stats.captured > 0 || s.factions.some((f) => (f.flags[`lastGift.${playerId(s)}`] ?? f.flags.lastGift ?? -1) >= 0) },
  { id: 'four', title: 'Rządź czterema osadami', hint: 'Ekspansja albo podbój. Czwarta osada działa w pełni dopiero z większą władzą: rozbuduj stolicę w Gród albo obsadź Opuszczoną Strażnicę.', reward: { ess: 40 }, check: (s) => mine(s).length >= 4 },
];
