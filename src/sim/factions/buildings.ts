import { FACTIONS } from '../../content/factions';
import { BUILDINGS, cultureTerrainFor, type BuildingDef } from '../../content/buildings';
import type { Building, GameState } from '../types';

const { fortified: _fortified, ...towerBase } = BUILDINGS.tower;
/**
 * Dawne światy (bez flagi realm) zachowują dawną wieżę Ludzi: 160 HP i pełne obrażenia od zwykłej broni.
 * Zapisy sprzed władzy grają dalej dokładnie tak, jak w wersji, w której powstały.
 */
const LEGACY_TOWER: BuildingDef = {
  ...towerBase, hp: 160,
  desc: 'Widzi daleko, ostrzeliwuje wrogów i poszerza granice. Załoga zajmuje 1 miejsce limitu dowodzenia. Osada utrzyma 3 wieże, Gród 5, Warownia 8, a Twierdza o 3 więcej.',
  role: 'Odstrasza najazdy i poszerza granice, czyli daje miejsce pod kolejne budynki. Każda wieża to załoga, której zabraknie w armii.',
};

/** Własne parametry siedzib SI, przy wspólnych rolach i rendererze budowli. */
export function factionBuilding(s: GameState, faction: number, type: string, origin?: string): BuildingDef {
  const own = FACTIONS[origin ?? s.factions[faction].defId]?.buildings?.[type];
  if (own) return own;
  return type === 'tower' && !s.flags.realm ? LEGACY_TOWER : BUILDINGS[type];
}

/** Własne przystosowanie przejętego zakładu pozostaje w nim, nie przyznaje zdobywcy całego badania. */
export function buildingTerrain(s: GameState, b: Building) {
  const def = factionBuilding(s, b.faction, b.type, b.origin), f = s.factions[b.faction];
  const culture = b.origin ?? f.defId, required = def.cultureTerrain?.[culture]?.requires;
  return cultureTerrainFor(def, culture, b.originAdapted && required ? [required] : f.discoveries);
}
