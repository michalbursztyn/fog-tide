// Oblężenie z żelazem w nowych światach (flaga `mines`, content/mines): katapulta Ludzi zamiast Rogu Echa
// i przebudowa zwykłej wieży w wieżę miotającą. Oba pociski lecą naprawdę: uderzają w punkt wskazany
// przy strzale, a wojsko, które zdąży zejść z miejsca uderzenia, unika trafienia. Żelazo zużywa się
// przy szkoleniu katapulty i przebudowie wieży, nie przy strzale. Taran pozostaje bez żelaza.
// Reguły czyta sim/siege.ts; panele i grafika korzystają z tych samych liczb.
import type { WorkTier } from './works';

/** katapulta Ludzi (content/factions/humanUnits): zastępuje Róg Echa w światach z kopalniami */
export const CATAPULT = 'catapult';
/** dawna machina rezonansu Ludzi; zostaje w dawnych zapisach */
export const HORN = 'horn';

/** pocisk wyrzucany łukiem: czas lotu `flight + perTile * dystans`, promień uderzenia i siła przeciw wojsku */
export interface LobDef {
  flight: number;
  perTile: number;
  radius: number;
  /** ułamek obrażeń jednostki zadawany wojsku w promieniu (budowle dostają pełne obrażenia z mnożnikiem oblężniczym) */
  unitMult: number;
  /** wysokość łuku w polach (oprawa i czas lotu) */
  arc: number;
}

/** wieża miotająca: ciężki, wolny ostrzał obszarowy; z bliska nie trafi (minimalny zasięg) */
export const THROWER = {
  dmg: 12,
  range: 6,
  minRange: 2,
  cooldown: 5,
  lob: { flight: 0.9, perTile: 0.12, radius: 1.1, unitMult: 1, arc: 2 } as LobDef,
} as const;

/** w pełnej sile uderza pole do tego ułamka promienia, dalej słabnie do `EDGE` na brzegu */
export const CORE_SHARE = 0.4;
export const EDGE = 0.4;

/** przebudowa zwykłej Wieży: ten sam mechanizm rozbudowy w miejscu co zakłady (sim/works); wspólny limit wież */
export const TOWER_TIERS: WorkTier[] = [
  {
    name: 'Wieża Miotająca',
    workers: 0,
    cost: { mat: 40, ess: 10, iron: 25 },
    time: 35,
    desc: `Na galerii staje machina miotająca kamienie łukiem. Ostrzał jest ciężki i obszarowy, ale wolny: kamień leci ponad sekundę, więc maszerujące wojsko zdąży zejść z miejsca uderzenia. Z bliska (do ${THROWER.minRange} pól) wieża nie trafia.`,
    gives: [`zasięg ${THROWER.range} pól zamiast 4,5 (na wzgórzu o 1 dalej)`, `uderzenie w promieniu ${String(THROWER.lob.radius).replace('.', ',')} pola, co ${String(THROWER.cooldown).replace('.', ',')} s`, `nie strzela do celów bliżej niż ${THROWER.minRange} pola`, 'katapulta wciąż sięga dalej'],
    look: 'Szersza galeria bez dachu, na niej drewniana machina z ramieniem, procą i skrzynią przeciwwagi.',
  },
];
