// Ustawienia partii singleplayer: rozmiar i ukształtowanie mapy, rywale, start i tempo.
// Wybór zapisujemy w GameState.flags (liczby), więc kształt stanu i wersja zapisu się nie zmieniają.
import { DEFAULT_RACE, isPlayerRace } from '../content/races';
import { spawnUnit } from './build';
import { createWorld, type WorldOptions } from './mapgen';
import type { GameState } from './types';

export interface SetupOption {
  id: string;
  name: string;
  /** krótki opis do dymka */
  tip: string;
}

export interface SetupGroup {
  key: SetupKey;
  title: string;
  options: SetupOption[];
  /** indeks opcji domyślnej (świat i zasady jak dotąd) */
  def: number;
}

export type SetupKey = 'difficulty' | 'size' | 'shape' | 'rivals' | 'start' | 'pace';
export type MatchSetup = Record<SetupKey, number>;

/** mnożnik trudności dla kolejnych opcji (zgodny z DIFFICULTIES w game.ts) */
export const DIFFICULTY_VALUES = [0.65, 0.85, 1.1];

export const SETUP: SetupGroup[] = [
  {
    key: 'difficulty',
    title: 'Trudność',
    def: 1,
    options: [
      { id: 'easy', name: 'Łagodny', tip: 'Rywale rosną wolniej i później ruszają na wojnę. Okres ochronny trwa około 17 minut.' },
      { id: 'normal', name: 'Normalny', tip: 'Rywale grają według tych samych zasad co ty. Okres ochronny trwa około 13 minut.' },
      { id: 'hard', name: 'Surowy', tip: 'Dla tych, którzy znają już mgłę. Rywale szybciej rosną i wcześniej atakują.' },
    ],
  },
  {
    key: 'size',
    title: 'Rozmiar mapy',
    def: 1,
    options: [
      { id: 'small', name: 'Mała', tip: 'Mapa 88 × 64 pól. Rywale są blisko, wojna przychodzi szybko, a miejsc do odkrycia jest mniej.' },
      { id: 'normal', name: 'Zwykła', tip: 'Mapa 107 × 107 pól. Kwadrat z miejscem na ekspansję, rywale w bezpiecznej odległości.' },
      { id: 'large', name: 'Duża', tip: 'Mapa 144 × 104 pól. Więcej miejsca na ekspansję, dłuższe marsze i więcej miejsc do odkrycia.' },
    ],
  },
  {
    key: 'shape',
    title: 'Ukształtowanie',
    def: 0,
    options: [
      { id: 'normal', name: 'Zwykłe', tip: 'Proporcje terenów jak dotąd.' },
      { id: 'marsh', name: 'Rozlewiska', tip: 'Dużo nizin. Mgła zalewa więcej ziemi, ale zostawia więcej żyznego mułu.' },
      { id: 'highland', name: 'Wyżyny', tip: 'Więcej wzgórz i gór, mniej nizin. Mgła zalewa mniej, a przejścia są węższe.' },
    ],
  },
  {
    key: 'rivals',
    title: 'Rywale',
    def: 0,
    options: [
      { id: 'both', name: 'Mieszkańcy świata', tip: 'Grzybnia, Szklani, Orkowie, Krasnoludy i Elfy. Odkryj ich siedziby, aby poznać możliwości kontaktu.' },
      { id: 'spore', name: 'Grzybnia', tip: 'Tylko Grzybnia Szeptów: liczna i rozrastająca się po wilgoci.' },
      { id: 'glass', name: 'Szklani', tip: 'Tylko Szklani Pielgrzymi: odporni na mgłę, ciężko opancerzeni.' },
      { id: 'new', name: 'Orkowie i Krasnoludy', tip: 'Łupieżcze najazdy i neutralny klan oferujący fizyczne dostawy materiałów.' },
      { id: 'elves', name: 'Elfy', tip: 'Strażnicy Starego Boru: ochrona drzew, umowa przejścia i przewodnik pod twoją komendą.' },
    ],
  },
  {
    key: 'start',
    title: 'Start',
    def: 1,
    options: [
      { id: 'poor', name: 'Skromny', tip: 'Mniej zapasów na początek: 35 żywności i 25 materiałów.' },
      { id: 'normal', name: 'Zwykły', tip: '70 żywności i 60 materiałów, jak dotąd.' },
      { id: 'rich', name: 'Zasobny', tip: '160 żywności, 150 materiałów, 25 Esencji i dodatkowi Osadnicy przy stolicy.' },
    ],
  },
  {
    key: 'pace',
    title: 'Pierwsza wyprawa rywali',
    def: 0,
    options: [
      { id: 'normal', name: 'Zwykła', tip: 'Rywale ruszają na pierwszą wyprawę według poziomu trudności: na Normalnym zwykle między 11. a 14. minutą, na Łagodnym później, na Surowym wcześniej.' },
      { id: 'calm', name: 'Spokojny początek', tip: 'Żaden rywal nie wyruszy na wyprawę wojenną przed 20. minutą, chyba że go sprowokujesz (np. nieudanym żądaniem trybutu). Rywale nadal rosną i bronią swoich ziem.' },
    ],
  },
];

const FLAG = (k: SetupKey) => `setup_${k}`;
const SIZES: Record<string, { w: number; h: number } | undefined> = { small: { w: 88, h: 64 }, normal: undefined, large: { w: 144, h: 104 } };
const BANDS: Record<string, WorldOptions['bands']> = { normal: undefined, marsh: [0.22, 0.47, 0.88, 0.96], highland: [0.18, 0.28, 0.76, 0.91] };
const RIVALS: Record<string, number[] | undefined> = { both: undefined, spore: [1], glass: [2], new: [4, 5], elves: [6] };
const CALM_UNTIL = 1200;

export function defaultSetup(): MatchSetup {
  return Object.fromEntries(SETUP.map((g) => [g.key, g.def])) as MatchSetup;
}

/** poprawia indeksy spoza zakresu (np. z localStorage starszej wersji) */
export function normalizeSetup(v: Partial<MatchSetup> | null | undefined): MatchSetup {
  const out = defaultSetup();
  for (const g of SETUP) {
    const i = v?.[g.key];
    if (typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < g.options.length) out[g.key] = i;
  }
  return out;
}

const opt = (setup: MatchSetup, k: SetupKey) => SETUP.find((g) => g.key === k)!.options[setup[k]].id;

/**
 * Tworzy świat według ustawień; te same ziarno i ustawienia dają ten sam świat.
 * Dawny argument rasy zachowano dla zgodności wywołań; nowe partie gracz prowadzi Ludźmi.
 */
export function createMatch(seed: number, setup: MatchSetup, race: string = DEFAULT_RACE): GameState {
  const world: WorldOptions = { size: SIZES[opt(setup, 'size')], bands: BANDS[opt(setup, 'shape')], rivals: RIVALS[opt(setup, 'rivals')] };
  const plain = !world.size && !world.bands && !world.rivals;
  // rasa od początku: stolica dostaje nazwę z listy rasy, a losowanie świata pozostaje to samo
  const s = createWorld(seed, DIFFICULTY_VALUES[setup.difficulty], undefined, plain ? undefined : world, isPlayerRace(race) ? race : DEFAULT_RACE);
  const me = s.factions[0];
  const start = opt(setup, 'start');
  if (start === 'poor') me.res = { food: 35, mat: 25, ess: 0 };
  if (start === 'rich') {
    me.res = { food: 160, mat: 150, ess: 25 };
    const cap = s.settlements.find((st) => st.faction === 0 && st.isCapital);
    if (cap) {
      const u = spawnUnit(s, 'settlers', 0, cap.x + 0.5, cap.y + 2.4);
      u.guardX = u.x;
      u.guardY = u.y;
      u.stance = 'defensive';
    }
  }
  if (opt(setup, 'pace') === 'calm') for (const f of s.factions) if (f.ai) f.ai.attackAt = Math.max(f.ai.attackAt, CALM_UNTIL);
  for (const g of SETUP) s.flags[FLAG(g.key)] = setup[g.key];
  return s;
}

/** ustawienia zapisane w stanie; null dla partii sprzed ekranu ustawień i dla multiplayera */
export function readSetup(s: GameState): MatchSetup | null {
  if (s.flags[FLAG('size')] === undefined) return null;
  return normalizeSetup(Object.fromEntries(SETUP.map((g) => [g.key, s.flags[FLAG(g.key)]])) as Partial<MatchSetup>);
}

/** krótki opis ustawień: tylko to, co różni się od domyślnych (trudność zawsze) */
export function setupSummary(setup: MatchSetup): string {
  return SETUP.filter((g) => g.key === 'difficulty' || setup[g.key] !== g.def)
    .map((g) => (g.key === 'difficulty' ? g.options[setup[g.key]].name : `${g.title.toLowerCase()}: ${g.options[setup[g.key]].name.toLowerCase()}`))
    .join(' · ');
}

/** ziarno z pola tekstowego: same cyfry to numer świata, inny tekst jest haszowany */
export function seedFrom(text: string): number {
  const t = text.trim();
  if (/^\d{1,10}$/.test(t) && Number(t)<=0xffffffff) return Number(t);
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return h >>> 0;
}
