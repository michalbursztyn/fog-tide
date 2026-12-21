// Życie między osadami: wspólne pojęcia i proste pytania o dzikie stworzenia.
// Moduł nie importuje symulacji jednostek, więc mogą z niego korzystać creatures, resonance,
// vision, widok serwera i oprawa bez cyklicznych zależności.
import { BEAST_FACTION } from '../../content/factions';
import { TRACKER } from '../../content/wildlife';
import type { GameState, Site, Unit } from '../types';

/**
 * Stan dzikiego stworzenia. `graze`: pasie się albo krąży przy domu; `rest`: odpoczywa w legowisku;
 * `hunt`: obława; `flee`: ucieczka; `home`: powrót; `rage`: rozjuszenie; `buried`: zakopany, niewidoczny;
 * `rise`: wychodzi spod ziemi lub szkła; `guard`: broni kręgu legowiska.
 * Drzewiec (także oswojony): `rooting` wpuszcza korzenie, `rooted` zakorzeniony, `uproot` wyrywa korzenie.
 */
export type WildMode = 'graze' | 'rest' | 'hunt' | 'flee' | 'home' | 'rage' | 'buried' | 'rise' | 'guard' | 'rooting' | 'rooted' | 'uproot';

export interface WildState {
  /** dom stworzenia (id miejsca); -1 dla wędrowca */
  home: number;
  mode: WildMode;
  /** koniec bieżącego stanu w czasie gry */
  until: number;
  /** frakcja, na którą stworzenie jest rozjuszone */
  foe?: number;
  /** ofiara obławy albo napastnik (id jednostki) */
  prey?: number;
  /** zmęczenie ucieczką w sekundach (bladoróg zwalnia po długim biegu) */
  tire?: number;
  /** rany zadane przez cywilizacje (udział w łupie z dużej istoty) */
  hits?: Record<number, number>;
  /** bladoróg zaganiany przez pastuchów do odłowu (id dostawy, sim/herds); widzi to tylko serwer */
  caught?: number;
}

export const PALEHORN = 'palehorn';
export const HOUND = 'dusk_hound';
export const PACK_MOTHER = 'pack_mother';
export const AUROCHS = 'moss_aurochs';
export const CRAWLER = 'gravel_crawler';
export const LURKER = 'glass_lurker';
export const STRIDER = 'stilt_strider';
export const TROLL = 'boulder_troll';
export const TREANT = 'treant';

export const WILD_TYPES: readonly string[] = [PALEHORN, HOUND, PACK_MOTHER, AUROCHS, CRAWLER, LURKER, STRIDER, TROLL, TREANT];
const WILD_SET = new Set(WILD_TYPES);
export function isWildType(type: string): boolean {
  return WILD_SET.has(type);
}

/** Legowiska i miejsca dzikiego życia. */
export const DEN = 'hound_den';
export const PASTURE = 'pasture';
export const AMBER = 'amber_nest';
export const SNARE = 'glass_snare';
/** siedliska istot do pozyskania: Głazowisko trolla i Śpiący Gaj drzewca */
export const CRAG = 'troll_crag';
export const GROVE = 'treant_grove';
export const LAIR_TYPES: readonly string[] = [DEN, PASTURE, AMBER, SNARE, CRAG, GROVE];
const LAIR_SET = new Set(LAIR_TYPES);
export function isLairType(type: string): boolean {
  return LAIR_SET.has(type);
}
export function isLair(site: Site): boolean {
  return LAIR_SET.has(site.type);
}

/** stan legowiska w `site.data.ls`: zamieszkane, puste (do przejęcia), rozbite sidła */
export const LAIR_OCCUPIED = 0;
export const LAIR_EMPTY = 1;
export const LAIR_BROKEN = 2;
/** troll Głazowiska służy komuś (jest poza siedliskiem) */
export const LAIR_SERVING = 3;

/** świat z życiem między osadami (nowe partie); stare zapisy grają po staremu */
export function wildlifeOn(s: GameState): boolean {
  return s.flags.wildlife === 1;
}

/** dzikie stworzenie pod władzą przyrody (nie oswojone) */
export function wildUnit(u: Unit): boolean {
  return !!u.wild && u.faction === BEAST_FACTION;
}

/**
 * Stworzenie, którego nikt nie atakuje samoczynnie: stado, zakopany pełzacz i spokojny Tur.
 * Rozkaz ataku nadal działa (polowanie, zaczepka).
 */
export function wildPassive(u: Unit): boolean {
  const w = u.wild;
  if (!w || u.faction !== BEAST_FACTION) return false;
  if (u.type === PALEHORN) return true;
  if (w.mode === 'buried' || w.mode === 'rise') return true;
  // troll przy Głazowisku i w drodze do niego oraz śpiący drzewiec nikogo nie zaczepiają
  if (u.type === TROLL || u.type === TREANT) return w.mode !== 'guard';
  return u.type === AUROCHS && w.mode !== 'rage';
}

/** zakopany pod żwirem albo szkłem: niewidoczny dla graczy */
export function wildHidden(u: Unit): boolean {
  return u.wild?.mode === 'buried' && u.faction === BEAST_FACTION;
}

/** Nora i gniazdo są strzeżone, dopóki żyje choć jeden ich mieszkaniec (gdziekolwiek jest). */
export function lairGuarded(s: GameState, site: Site): boolean {
  if (site.type !== DEN && site.type !== AMBER) return false;
  for (const u of s.units) if (u.hp > 0 && u.faction === BEAST_FACTION && u.wild?.home === site.id) return true;
  return false;
}

/** stworzenia, które nie bronią miejsca i nie blokują jego przejęcia */
export function wildPeaceful(u: Unit): boolean {
  if (u.faction !== BEAST_FACTION) return false;
  if (u.type === TROLL || u.type === TREANT) return u.wild?.mode !== 'guard';
  return u.type === PALEHORN || (u.type === AUROCHS && u.wild?.mode !== 'rage');
}

/** zakorzeniony drzewiec (dziki albo oswojony) */
export function rooted(u: Unit): boolean {
  return u.type === TREANT && u.wild?.mode === 'rooted';
}

const scentCache = new WeakMap<GameState, { t: number; by: Map<number, number[]> }>();

/**
 * Węch tropiciela: czy żywy, oswojony Ogar Zmierzchu gracza `viewer` jest w zasięgu pola.
 * Zasięg jest jawny i krótki; poza nim węch niczego nie zdradza.
 */
export function scented(s: GameState, viewer: number, x: number, y: number): boolean {
  if (viewer < 0 || viewer === BEAST_FACTION) return false;
  let c = scentCache.get(s);
  if (!c || c.t !== s.time) {
    // pozycje ogarów wszystkich graczy w jednym przejściu na krok symulacji
    const by = new Map<number, number[]>();
    for (const u of s.units) {
      if (u.type !== HOUND || u.hp <= 0 || u.faction === BEAST_FACTION) continue;
      let pts = by.get(u.faction);
      if (!pts) by.set(u.faction, (pts = []));
      pts.push(u.x, u.y);
    }
    scentCache.set(s, (c = { t: s.time, by }));
  }
  const pts = c.by.get(viewer);
  if (!pts) return false;
  const r2 = TRACKER.scent * TRACKER.scent;
  for (let i = 0; i < pts.length; i += 2) if ((pts[i] - x) ** 2 + (pts[i + 1] - y) ** 2 <= r2) return true;
  return false;
}

/** Część stanu stworzenia widoczna dla gracza (projekcja serwera). Bez ofiar i czasów. */
export function publicWild(w: WildState, swap: (f: number) => number): WildState {
  return { home: w.home, mode: w.mode, until: 0, ...(w.foe !== undefined ? { foe: swap(w.foe) } : {}) };
}

/**
 * Jawna część danych legowiska: stan i mieszkańcy (reszta zostaje na serwerze). Zakopanych pełzaczy
 * i odłamników nie liczymy na głos: gracz wie tylko, że gniazdo lub sidła są strzeżone.
 */
export function publicLairData(site: Site): Record<string, number> {
  if (!isLair(site)) return {};
  const n = site.data.n ?? 0;
  return { ls: site.data.ls ?? LAIR_OCCUPIED, n: site.type === AMBER || site.type === SNARE ? Math.min(1, n) : n, ...(site.data.mother ? { mother: 1 } : {}) };
}

/** Osobne losowanie życia: reszta symulacji ma ten sam strumień co bez dzikich stworzeń. */
export function wrand(s: GameState): number {
  let x = (s.flags.wildSeed ?? 1) | 0;
  x = (x + 0x6d2b79f5) | 0;
  s.flags.wildSeed = x;
  let t = Math.imul(x ^ (x >>> 15), 1 | x);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
