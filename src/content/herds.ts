// Hodowla i zaopatrzenie jazdy Ludzi w nowych światach (flaga `mounts`): dzikie stado bladorogów →
// odłów → fizycznie przeprowadzone stado → Stajnie z ograniczonym wybiegiem → ujeżdżony wierzchowiec
// → szkolenie Jeźdźca na Bladorogu. Trzy etapy zabudowy idą za poziomem osady: zwykłe Stajnie stoją
// w każdej osadzie, a Stajnie Hodowlane (Gród) i Dwór Stadniny (Warownia) tylko w specjalizacji Stadnina.
// Reguły czyta sim/herds-rules.ts i sim/herds.ts; panel i grafika korzystają z tych samych liczb.
import type { WorkTier } from './works';

/** specjalizacja Grodu, która rozwija hodowlę (content/specs) */
export const STUD = 'stud';
/** zwierzę wierzchowe Ludzi: te same bladorogi co na pastwiskach */
export const MOUNT_ANIMAL = 'palehorn';
/** przeprowadzane stado: poganiacz z bladorogami na postronkach (jednostka bez walki) */
export const DRIVE = 'herd_drive';

export const HERDS = {
  /** miejsca na wybiegu według poziomu Stajni (Stajnie, Stajnie Hodowlane, Dwór Stadniny) */
  pen: [2, 5, 8],
  /** żywność na sekundę za każde zwierzę w Stajniach (także młode i ujeżdżane) */
  upkeep: 0.02,
  /** ujeżdżanie odłowionego bladoroga, zanim da się na nim szkolić jeźdźca */
  breakIn: 45,
  /** młode z rozrodu dorasta do siodła po tym czasie */
  mature: 75,
  /** para rozpłodowa: tyle gotowych bladorogów zostaje w Stajniach przy włączonym rozrodzie */
  pair: 2,
  /** jeden poród co tyle sekund (indeks: poziom Stajni - 1; poziom 1 nie rozmnaża) */
  breedEvery: [0, 120, 80],
  /** żywność płacona przy rozpoczęciu każdego rozrodu */
  breedFood: 25,
  /** odłów z dzikiego stada: najwyżej `batch` sztuk, przy pastwisku zostaje `leave`, żeby stado odrastało */
  capture: { batch: 2, leave: 2, time: 30, cost: { food: 20 }, cooldown: 45 },
  /** przeprowadzane stado: limit drogi i czekania na wolne miejsce w Stajniach */
  drive: { timeout: 600, wait: 90, speed: 1.3 },
  /** głód: co tyle sekund z każdych Stajni ucieka jeden bladoróg */
  starve: 45,
  /** Dwór Stadniny: przeprowadza gotowe wierzchowce do Stajni, w których jest ich mniej niż `below` */
  forward: { below: 2, batch: 2, keep: 1, cooldown: 60 },
  /** Orkowie Popielnego Kła sprzedają ujeżdżone bladorogi z obozu; zapas jest wspólny dla wszystkich ludzi */
  orcs: { cost: { food: 80, mat: 30 }, batch: 2, stock: 4, restock: 180, cooldown: 300 },
} as const;

/** kolejne poziomy Stajni: [poziom 2, poziom 3]; ten sam mechanizm rozbudowy w miejscu co zakłady */
export const STABLE_TIERS: WorkTier[] = [
  {
    name: 'Stajnie Hodowlane',
    workers: 2,
    cost: { food: 40, mat: 60 },
    time: 30,
    spec: STUD,
    minLevel: 2,
    pen: HERDS.pen[1],
    desc: 'Ogrodzony wybieg z zadaszonymi boksami dla matek. Para rozpłodowa daje młode, a stajenni ujeżdżają je do siodła.',
    gives: [`wybieg na ${HERDS.pen[1]} bladorogów zamiast ${HERDS.pen[0]}`, `rozród: młode co ${HERDS.breedEvery[1] / 60} min przy parze, wolnym miejscu i żywności`, '2 stajennych zamiast 1'],
    look: 'Długa stajnia z zadaszonymi boksami, wybieg z żerdzi i paśnik z sianem.',
  },
  {
    name: 'Dwór Stadniny',
    workers: 3,
    cost: { food: 60, mat: 110, ess: 20 },
    time: 45,
    spec: STUD,
    minLevel: 3,
    pen: HERDS.pen[2],
    forward: true,
    desc: 'Dwór koniuszego z siodlarnią i dwoma wybiegami. Rozród idzie szybciej, a nadwyżkę wierzchowców stajenni sami przeprowadzają do Stajni innych osad.',
    gives: [`wybieg na ${HERDS.pen[2]} bladorogów`, `młode co ${HERDS.breedEvery[2]} s`, 'zaopatrzenie jazdy: gotowe wierzchowce same trafiają do Stajni, w których ich brakuje', '3 stajennych'],
    look: 'Dwór pod dachówką z siodlarnią, stodoła z sianem i dwa ogrodzone wybiegi z bladorogami.',
  },
];
