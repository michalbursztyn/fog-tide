// Specjalizacje osad. Wybierane przy rozbudowie do Grodu, wzmacniane w Warowni.
// Każda zmienia rolę osady: gdzie warto ją założyć i jak ją rozbudować.
import { MINING } from './mines';

export interface SpecDef {
  id: string;
  name: string;
  /** krótko: za co odpowiada */
  tagline: string;
  /** punkty do panelu: efekty liczbowe, po jednym zdaniu */
  perks: string[];
  /** dopisek dla Warowni */
  capstone: string;
  /** mnożniki produkcji w tej osadzie (wartość 1 = bez zmian) */
  food?: number;
  mat?: number;
  ess?: number;
  /** nety i skraplacze, czyli budynki żyjące z mgły */
  mist?: number;
  convert?: number;
  growth?: number;
  garrison?: number;
  trainTime?: number;
  towerDmg?: number;
  /** premia do kosztów budowy w osadzie (mnożnik) */
  buildCost?: number;
  /** Gwarectwo (sim/mines): żelazo z kopalń osady */
  iron?: number;
  /** dodatkowe miejsce wojskowe w limicie dowodzenia */
  command?: number;
  color: string;
  /** warunki zalecane: podpowiedź "gdzie to ma sens" */
  hint: string;
  /** budynek-centrum dzielnicy odblokowany przez specjalizację (Stadnina rozwija Stajnie w miejscu) */
  hub?: string;
  /** zaplecze Koszar, które w tej osadzie nie zajmuje miejsca i działa lepiej (rasy graczy); Gwarectwo go nie ma */
  affinity?: string;
  /** jednym zdaniem: co specjalizacja daje wojsku tej osady */
  war: string;
  /**
   * Inna rola w światach z hodowlą wierzchowców (flaga `mounts`, content/herds): Spichlerz oddaje Stajnie
   * Stadninie i zajmuje się Lazaretem. Dawne światy zachowują dawne przypisanie.
   */
  mounts?: { affinity: string; war: string };
  /** specjalizacja istnieje tylko w światach z hodowlą (Stadnina) */
  mountsOnly?: boolean;
  /** specjalizacja istnieje tylko w światach ze złożami rudy (Gwarectwo, flaga `mines`) */
  minesOnly?: boolean;
}

const S: SpecDef[] = [
  {
    id: 'granary',
    name: 'Spichlerz',
    tagline: 'Osada rolnicza: żywi całe państwo.',
    perks: ['Żywność z osady +15%', 'Ludność rośnie o 30% szybciej', 'Odblokowuje Młyn'],
    capstone: 'Premie rosną o 60%, a muł daje polom osady jeszcze więcej plonów.',
    food: 1.15,
    growth: 1.3,
    hub: 'mill',
    affinity: 'stables',
    war: 'Hodowla wierzchowców: Stajnie nie zajmują miejsca zaplecza, a jeźdźcy szkolą się o 30% szybciej.',
    mounts: { affinity: 'infirmary', war: 'Ogrody ziół: Lazaret nie zajmuje miejsca zaplecza, a zielarki szkolą się o 30% szybciej.' },
    color: '#d8bf63',
    hint: 'Najlepiej przy nizinach i żyznym mule.',
  },
  {
    id: 'port',
    name: 'Port Mgły',
    tagline: 'Osada żyjąca z przypływu.',
    perks: ['Skraplacze i Sieci +15%', 'Esencja z osady +10%', 'Odblokowuje Dzwonnicę Mgły'],
    capstone: 'Premie rosną o 60%, a pola wokół ogniska nigdy nie toną.',
    ess: 1.1,
    mist: 1.15,
    hub: 'bellhouse',
    affinity: 'mistyard',
    war: 'Brzeg przypływu: Krąg Mgły nie zajmuje miejsca zaplecza, a wojownicy mgły szkolą się o 30% szybciej.',
    color: '#7fd8ef',
    hint: 'Najlepiej na wybrzeżu, przy zalewanych polach.',
  },
  {
    id: 'forge',
    name: 'Warsztat',
    tagline: 'Osada rzemieślnicza: materiały i wynalazki.',
    perks: ['Materiały z osady +15%', 'Pracownia Esencji +40%', 'Budowa w osadzie tańsza o 10%', 'Odblokowuje Tartak'],
    capstone: 'Premie rosną o 60%.',
    mat: 1.15,
    convert: 1.4,
    buildCost: 0.9,
    hub: 'sawmill',
    affinity: 'siegeworks',
    war: 'Ciesielka wojenna: Warsztat Machin nie zajmuje miejsca zaplecza, a machiny powstają o 30% szybciej.',
    color: '#c79a6a',
    hint: 'Najlepiej przy borach i wzgórzach.',
  },
  {
    id: 'fortress',
    name: 'Twierdza',
    tagline: 'Osada warowna: tarcza i kuźnia armii.',
    perks: ['Garnizon +50%, wieże osady +30% obrażeń', 'Szkolenie o 25% szybsze', 'Limit dowodzenia +6', 'Odblokowuje Zbrojownię'],
    capstone: 'Premie rosną o 60%, a ziemie osady sięgają o pole dalej.',
    hub: 'armory',
    affinity: 'drillyard',
    war: 'Szkoła weteranów: Plac Ćwiczeń nie zajmuje miejsca zaplecza, a rekruci wychodzą z drugą rangą zamiast pierwszej.',
    garrison: 1.5,
    trainTime: 0.75,
    towerDmg: 1.3,
    command: 6,
    color: '#b8c7cf',
    hint: 'Najlepiej na granicy z rywalem.',
  },
  {
    id: 'stud',
    name: 'Stadnina',
    tagline: 'Osada hodowców: wierzchowce dla jazdy.',
    perks: ['Stajnie rozbudujesz w Stajnie Hodowlane: rozród bladorogów', 'Warownia: Dwór Stadniny rozsyła wierzchowce do innych osad', 'Stajnie nie zajmują miejsca zaplecza'],
    capstone: 'Stajnie rozbudujesz w Dwór Stadniny: szybszy rozród, 8 miejsc na wybiegu i zaopatrzenie jazdy w innych osadach.',
    affinity: 'stables',
    war: 'Stadnina: Stajnie nie zajmują miejsca zaplecza, a jeźdźcy szkolą się o 30% szybciej.',
    mountsOnly: true,
    color: '#a9c47f',
    hint: 'Najlepiej blisko pastwisk bladorogów, z dala od frontu.',
  },
  {
    id: MINING,
    name: 'Gwarectwo',
    tagline: 'Osada górników: kopalnie w skale i żelazo dla machin.',
    perks: ['Kopalnie rozbudujesz w Głęboki Szyb (poziom 3)', 'Żelazo z kopalń osady +20%', 'Magazyn żelaza państwa +40 za każdy poziom ponad Osadę'],
    capstone: 'Premia do żelaza rośnie o 60%.',
    iron: 1.2,
    war: 'Gwarectwo nie ma zaplecza Koszar bez miejsca: jego siłą są kopalnie.',
    minesOnly: true,
    color: '#c0634a',
    hint: 'Najlepiej przy złożach rudy na wzgórzach pod turniami.',
  },
];

export const SPECS: Record<string, SpecDef> = Object.fromEntries(S.map((x) => [x.id, x]));
export const SPEC_LIST = S;

/** mnożnik premii w Warowni (poziom 3) */
export const CAPSTONE_FACTOR = 1.6;

/** szkolenie jednostek z zaplecza, które pasuje do specjalizacji osady (mnożnik czasu) */
export const AFFINITY_TRAIN = 0.7;
/** doświadczenie rekrutów z Placu Ćwiczeń w Twierdzy (druga ranga) */
export const AFFINITY_DRILL = 8;
