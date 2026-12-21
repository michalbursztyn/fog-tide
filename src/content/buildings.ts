import type { Res, ResKey } from '../sim/types';
import { IRON } from './mines';
import { T } from './terrain';

export interface CultureTerrain {
  terrain: number[];
  mult: Record<number, number>;
  /** odmiana gospodarcza otwierana odkryciem; bez niego obowiązują zwykłe zasady */
  requires?: string;
  /** na tych terenach materiały pochodzą z podłoża, bez premii i wyrębu lasu */
  forestIndependent?: number[];
  desc?: string;
  placement?: string;
}

/** zaplecze Koszar: co dana budowla otwiera w swojej osadzie */
export interface FacilityDef {
  /** jednostki, które osada szkoli dopiero z tym zapleczem */
  units: string[];
  /** Plac Ćwiczeń: doświadczenie nowych żołnierzy osady (xp, por. RANKS) */
  drill?: number;
  /** krótko, co daje w osadzie (do panelu) */
  gives: string;
  /** nazwa w dopełniaczu, do komunikatów („wymaga Stajni”) */
  of: string;
}

export interface BuildingDef {
  id: string;
  name: string;
  desc: string;
  /** po co to budować: korzyść dla gracza, jednym zdaniem */
  role: string;
  /** gdzie to stawiać: zasada położenia, jeśli ma znaczenie */
  placement?: string;
  cost: Partial<Res>;
  /** czas budowy w sekundach gry */
  buildTime: number;
  workers: number;
  hp: number;
  /** dozwolone tereny (domyślnie każdy budowlany) */
  terrain?: number[];
  /** odmiany dla kultur: inne tereny i mnożniki (np. korzeniarnie Grzybni na nizinach) */
  cultureTerrain?: Record<string, CultureTerrain>;
  /** opis różnic, które wynikają z zasad kultury, a nie z rodzaju terenu */
  cultureText?: Record<string, { desc?: string; placement?: string; role?: string }>;
  /** wymagane odkrycie */
  requires?: string;
  /** czy gracz może to postawić z menu budowy */
  buildable: boolean;
  /** maks. liczba na osadę */
  perSettlement?: number;
  /** maks. liczba na osadę według poziomu (Osada, Gród, Warownia); zastępuje perSettlement */
  perLevel?: number[];
  /** dodatkowe miejsca w osadzie o specjalizacji Twierdza */
  fortressBonus?: number;
  housing?: number;
  vision?: number;
  /** promień terytorium, który budynek zajmuje */
  claim?: number;
  attack?: { dmg: number; range: number; cooldown: number };
  /** pola w tym promieniu nie toną */
  anchor?: number;
  trains?: boolean;
  /** załoga: ile miejsc limitu dowodzenia zajmuje budynek */
  command?: number;
  /** w singleplayerze ukończenie kończy grę zwycięstwem; w multiplayerze patrz mpDesc */
  victory?: boolean;
  /** opis i rola w rozgrywce wieloosobowej, gdy budynek działa tam inaczej */
  mpDesc?: string;
  mpRole?: string;
  yield?: {
    res: ResKey;
    perWorker: number;
    terrainMult: Record<number, number>;
    /** premia za muł (0..1) */
    silt?: number;
    /** premia za każde zalane sąsiednie pole */
    floodAdj?: number;
    /** pracuje wyłącznie wtedy, gdy pole jest zalane */
    floodedOnly?: boolean;
  };
  /** przetwarzanie: zużywa jeden zasób, daje drugi (na robotnika na sekundę) */
  convert?: { from: ResKey; fromRate: number; to: ResKey; toRate: number };
  /** leczy jednostki właściciela w promieniu */
  heal?: { radius: number; hp: number };
  /** jednostki właściciela w promieniu nie cierpią od mgły */
  shelter?: number;
  /** centrum dzielnicy: wzmacnia wskazane budynki w promieniu */
  hub?: { radius: number; types: string[]; mult: number; label: string; towerDmg?: number; slowCut?: number };
  /** wymaga osady z daną specjalizacją */
  requiresSpec?: string;
  /** odcinek muru: zamyka pole dla ruchu; wrogowie muszą go skruszyć albo obejść */
  wall?: boolean;
  /** budowla zajmuje całe pole jak mur (wieża): nikt przez nią nie przejdzie, wróg musi ją skruszyć */
  solid?: boolean;
  /** brama w murze: przechodzi właściciel i ci, z którymi ma pokój */
  gate?: boolean;
  /** umocnienie: zwykła broń zadaje tylko ten ułamek obrażeń, machiny oblężnicze pełne */
  fortified?: number;
  /** można postawić kilka naraz, przeciągając linię */
  line?: boolean;
  /** zaplecze Koszar: stoi przy nich, zajmuje miejsce zaplecza osady i otwiera w niej szkolenie */
  facility?: FacilityDef;
  /** budowla tylko dla tych kultur (domyślnie dla wszystkich) */
  cultures?: string[];
  /** budowa wymaga osady co najmniej na tym poziomie (2 = Gród, 3 = Warownia) */
  minLevel?: number;
  /** opis i rola w światach z hodowlą wierzchowców (flaga `mounts`, content/herds) */
  mountsText?: { desc?: string; role?: string; placement?: string };
  /** budowla istnieje tylko w światach z tą flagą (Kopalnia: `mines`); w innych nie ma jej w menu */
  worldFlag?: string;
  /** Kopalnia (sim/mines): żelazo na górnika na sekundę, prosto do wspólnego zapasu */
  ore?: { perWorker: number };
}

const B: BuildingDef[] = [
  {
    id: 'hearth',
    name: 'Ognisko',
    desc: 'Serce osady. Mieszkania, magazyn i garnizon.',
    role: 'Serce osady: daje dach pierwszym mieszkańcom, trochę żywności i materiałów oraz broni okolicy.',
    cost: {},
    buildTime: 1,
    workers: 0,
    hp: 300,
    buildable: false,
    housing: 6,
    vision: 6,
    claim: 3,
  },
  {
    id: 'huts',
    name: 'Chaty',
    desc: '+5 miejsc dla mieszkańców. Najwyżej 7 w jednej osadzie.',
    role: 'Więcej miejsc to więcej mieszkańców, a każdy z nich to robotnik, siła garnizonu albo przyszły żołnierz.',
    placement: 'Chata z co najmniej dwiema sąsiednimi Chatami mieści o 1 osobę więcej, a przy Kapliczce jeszcze o 1.',
    cost: { mat: 16 },
    buildTime: 12,
    workers: 0,
    hp: 80,
    buildable: true,
    perSettlement: 7,
    housing: 5,
  },
  {
    id: 'farm',
    name: 'Pola',
    desc: 'Żywność. Najlepsze na nizinach i na mule, który zostawia mgła.',
    role: 'Żywi mieszkańców i wojsko. Nadwyżka jedzenia pozwala osadom rosnąć, niedobór je wyludnia.',
    placement: 'Każde sąsiednie pole dodaje 12% (do trzech). Muł po przypływie podnosi plony.',
    cost: { mat: 15 },
    buildTime: 10,
    workers: 2,
    hp: 60,
    buildable: true,
    terrain: [T.LOW, T.MEADOW],
    // Ogrody Soli Szklanych rosną na szkliwie, które ta kultura wytwarza wokół siebie
    cultureTerrain: {
      glass: { terrain: [T.LOW, T.MEADOW, T.GLASS], mult: { [T.LOW]: 1.5, [T.MEADOW]: 1, [T.GLASS]: 1.1 }, desc: 'Ogrody Soli dają żywność na nizinach, łąkach i szkliwie. Szkliwo rodzi o 10% więcej niż łąka; muł nadal wzmacnia plony.' },
      spore: { requires: 'symbiosis', terrain: [T.LOW, T.MEADOW, T.FOREST], mult: { [T.LOW]: 1.5, [T.MEADOW]: 1, [T.FOREST]: 0.9 }, desc: 'Żerowiska rosną także pod borem dzięki Symbiozie. Leśne plony są o 10% niższe niż na łące, ale nie wymagają wyrębu.' },
    },
    yield: { res: 'food', perWorker: 0.36, terrainMult: { [T.LOW]: 1.5, [T.MEADOW]: 1 }, silt: 1.2 },
  },
  {
    id: 'lumber',
    name: 'Wyrąb',
    desc: 'Materiały z boru albo kamień ze wzgórz.',
    role: 'Materiały są potrzebne do każdej budowy, rozbudowy osad i szkolenia.',
    placement: 'Im gęstszy las w promieniu 2, tym więcej materiałów. Drwale przerzedzają las, który powoli odrasta.',
    cost: { mat: 10 },
    buildTime: 10,
    workers: 2,
    hp: 60,
    buildable: true,
    terrain: [T.FOREST, T.HILLS],
    cultureTerrain: {
      spore: { terrain: [T.FOREST, T.HILLS, T.LOW], mult: { [T.FOREST]: 1, [T.HILLS]: 1, [T.LOW]: 0.9 }, desc: 'Korzeniarnia zbiera materiały w borze, na wzgórzach i nizinach. Potrzebuje lasu w pobliżu; na nizinach daje 90% podstawowego zbioru.' },
      glass: { requires: 'glasswork', terrain: [T.FOREST, T.HILLS, T.GLASS], mult: { [T.FOREST]: 1, [T.HILLS]: 1.25, [T.GLASS]: 0.7 }, forestIndependent: [T.GLASS], desc: 'Szlifiernia po Obróbce Szkliwa zbiera materiały także ze szkliwa: 70% podstawowego zbioru, bez zużywania lasu. W borze i na wzgórzach nadal prowadzi zwykły wyrąb.', placement: 'Na szkliwie nie zależy od lasu i go nie wycina. Gęsty bór daje więcej materiałów. Zalana Szlifiernia nie pracuje.' },
    },
    yield: { res: 'mat', perWorker: 0.26, terrainMult: { [T.FOREST]: 1, [T.HILLS]: 1.25 } },
  },
  {
    id: 'condenser',
    name: 'Skraplacz',
    desc: 'Zbiera Esencję z mgły. Im więcej zalanych pól obok, tym lepiej. Na szkliwie podwójnie.',
    role: 'Esencja otwiera odkrycia, a one nowe budynki, jednostki i przewagi.',
    placement: 'Każde zalewane pole obok zwiększa zbiór Esencji. Sam skraplacz nie pracuje pod mgłą.',
    cost: { mat: 30 },
    buildTime: 16,
    workers: 2,
    hp: 70,
    buildable: true,
    yield: {
      res: 'ess',
      perWorker: 0.045,
      terrainMult: { [T.LOW]: 1, [T.MEADOW]: 1, [T.FOREST]: 1, [T.HILLS]: 1, [T.GLASS]: 2 },
      floodAdj: 0.025,
    },
  },
  {
    id: 'mine',
    name: 'Kopalnia',
    desc: 'Sztolnia wykuta w skale nad złożem rudy. Górnicy wydobywają rudę, a żelazo trafia do wspólnego zapasu państwa.',
    role: 'Daje żelazo na katapulty i wieże miotające. Zapas żelaza mieści się w magazynach państwa; nadmiar wstrzymuje wydobycie.',
    placement: 'Tylko na złożu rudy w ziemiach osady. Złoża leżą na wzgórzach, zwykle u stóp turni; bogate złoże daje o połowę więcej. Zajmuje miejsce zakładu.',
    cost: { mat: 50 },
    buildTime: 20,
    workers: 2,
    hp: 110,
    buildable: true,
    terrain: [T.HILLS],
    worldFlag: 'mines',
    ore: { perWorker: IRON.perWorker },
  },
  {
    id: 'barracks',
    name: 'Koszary',
    desc: 'Pozwala szkolić wojsko i osadników w tej osadzie.',
    role: 'Bez koszar osada nie wyszkoli wojska ani osadników, którzy zakładają nowe osady.',
    cultureText: {
      kin: {
        desc: 'Szkoli piechotę tarczową, strzelców, zwiadowców i osadników. Wokół Koszar rośnie zaplecze, które otwiera w tej osadzie jeźdźców, uzdrowicieli, wojowników mgły, machiny i weteranów.',
        role: 'Serce wojskowej dzielnicy osady. Każda osada z Koszarami broni się sama; specjalne wojsko szkolą tylko osady z odpowiednim zapleczem.',
        placement: 'Zostaw wolne pola wokół: zaplecze staje najwyżej 3 pola od Koszar.',
      },
    },
    cost: { mat: 40 },
    buildTime: 18,
    workers: 0,
    hp: 120,
    buildable: true,
    perSettlement: 1,
    trains: true,
  },
  // --- zaplecze Koszar (rasy graczy): każda budowla otwiera w swojej osadzie inną część wojska
  {
    id: 'stables',
    name: 'Stajnie',
    desc: 'Zaplecze Koszar. Osada ze Stajniami szkoli jeźdźców.',
    role: 'Konnica powstaje tylko tam, gdzie stoją Stajnie: ile osad ze Stajniami, tyle naraz szkoli jeźdźców.',
    placement: 'Najwyżej 3 pola od Koszar tej osady. Zajmuje miejsce zaplecza, w Spichlerzu nie.',
    cost: { food: 30, mat: 50 },
    buildTime: 20,
    workers: 1,
    hp: 150,
    buildable: true,
    requires: 'riding',
    perSettlement: 1,
    cultures: ['kin'],
    facility: { units: ['rider'], gives: 'jeźdźcy', of: 'Stajni' },
    mountsText: {
      desc: 'Zaplecze Koszar z wybiegiem na 2 bladorogi. Przyjmuje zwierzęta odłowione na pastwisku albo kupione u Orków, ujeżdża je i daje wierzchowce jeźdźcom tej osady.',
      role: 'Każdy Jeździec na Bladorogu zużywa jednego ujeżdżonego bladoroga z wybiegu. W Stadninie Stajnie rozbudujesz w Stajnie Hodowlane (rozród) i Dwór Stadniny (zaopatrzenie innych osad).',
      placement: 'Najwyżej 3 pola od Koszar tej osady. Zajmuje miejsce zaplecza, w Stadninie nie.',
    },
  },
  {
    id: 'infirmary',
    name: 'Lazaret',
    desc: 'Zaplecze Koszar. Osada z Lazaretem szkoli uzdrowicieli, a ranni w promieniu 3 pól wracają do sił.',
    role: 'Uzdrowiciele dla armii i szybsze leczenie przy osadzie, która często się broni.',
    placement: 'Najwyżej 3 pola od Koszar tej osady. Zajmuje miejsce zaplecza.',
    cost: { mat: 35, ess: 10 },
    buildTime: 16,
    workers: 1,
    hp: 120,
    buildable: true,
    requires: 'herbs',
    perSettlement: 1,
    cultures: ['kin'],
    heal: { radius: 3, hp: 2 },
    facility: { units: ['herbalist'], gives: 'uzdrowiciele, leczenie rannych', of: 'Lazaretu' },
    mountsText: { placement: 'Najwyżej 3 pola od Koszar tej osady. Zajmuje miejsce zaplecza, w Spichlerzu nie.' },
  },
  {
    id: 'drillyard',
    name: 'Plac Ćwiczeń',
    desc: 'Zaplecze Koszar Grodu. Każdy żołnierz z tej osady wychodzi z pierwszą rangą weterana (w Twierdzy z drugą).',
    role: 'Mniej wojska, ale lepsze: weteran zadaje o 12% większe obrażenia i otrzymuje o 8% mniejsze na każdą rangę.',
    placement: 'Najwyżej 3 pola od Koszar tej osady. Zajmuje miejsce zaplecza, w Twierdzy nie.',
    cost: { food: 20, mat: 60 },
    buildTime: 22,
    workers: 1,
    hp: 160,
    buildable: true,
    minLevel: 2,
    perSettlement: 1,
    cultures: ['kin'],
    facility: { units: [], drill: 3, gives: 'weterani z pierwszą rangą', of: 'Placu Ćwiczeń' },
  },
  {
    id: 'siegeworks',
    name: 'Warsztat Machin',
    desc: 'Zaplecze Koszar Grodu. Osada z Warsztatem buduje tarany, a po odkryciu machin także ciężkie machiny oblężnicze (Róg Echa, w światach z żelazem katapultę).',
    role: 'Bez machin mury i wieże wroga trzeba kruszyć zwykłą bronią, która zadaje im tylko 30% obrażeń.',
    placement: 'Najwyżej 3 pola od Koszar tej osady. Zajmuje miejsce zaplecza, w Warsztacie nie.',
    cost: { mat: 70, ess: 10 },
    buildTime: 24,
    workers: 1,
    hp: 160,
    buildable: true,
    minLevel: 2,
    perSettlement: 1,
    cultures: ['kin'],
    facility: { units: ['ram', 'horn', 'catapult'], gives: 'tarany i machiny oblężnicze', of: 'Warsztatu Machin' },
  },
  {
    id: 'mistyard',
    name: 'Krąg Mgły',
    desc: 'Zaplecze Koszar Grodu. Osada z Kręgiem Mgły szkoli wojowników mgły.',
    role: 'Wojownicy, których mgła leczy zamiast ranić: trzon armii na zalewanych nizinach.',
    placement: 'Najwyżej 3 pola od Koszar tej osady. Zajmuje miejsce zaplecza, w Porcie Mgły nie.',
    cost: { mat: 45, ess: 25 },
    buildTime: 22,
    workers: 1,
    hp: 140,
    buildable: true,
    requires: 'mistwalkers',
    minLevel: 2,
    perSettlement: 1,
    cultures: ['kin'],
    facility: { units: ['mistwalker'], gives: 'wojownicy mgły', of: 'Kręgu Mgły' },
  },
  {
    id: 'tower',
    name: 'Wieża',
    desc: 'Kamienna wieża: widzi daleko, ostrzeliwuje wrogów i poszerza granice. Zwykła broń zadaje jej tylko połowę obrażeń, machiny oblężnicze pełne. Załoga zajmuje 1 miejsce limitu dowodzenia. Osada utrzyma 3 wieże, Gród 5, Warownia 8, a Twierdza o 3 więcej.',
    role: 'Odstrasza najazdy i poszerza granice, czyli daje miejsce pod kolejne budynki. Kilka wież przy murze zatrzyma armię bez machin; tarany i machiny oblężnicze kruszą je szybko. Każda wieża to załoga, której zabraknie w armii.',
    placement: 'Zamyka swoje pole jak mur, więc może być narożnikiem muru. Na wzgórzach strzela o 1 pole dalej. Gdy zaleje ją mgła, strzela o 1,5 pola bliżej i wolniej, chyba że chroni ją Kotwica.',
    cultureText: { glass: { placement: 'Zamyka swoje pole jak mur, więc może być narożnikiem muru. Na wzgórzach strzela o 1 pole dalej. Kryształowa Iglica nie traci zasięgu ani szybkostrzelności w mgle, ale wroga Soczewnica nadal może ją oślepić.' } },
    cost: { mat: 45, ess: 10 },
    buildTime: 24,
    workers: 0,
    hp: 260,
    buildable: true,
    vision: 7,
    claim: 2,
    command: 1,
    perLevel: [3, 5, 8],
    fortressBonus: 3,
    attack: { dmg: 7, range: 4.5, cooldown: 1.2 },
    solid: true,
    fortified: 0.5,
  },
  {
    id: 'wall',
    name: 'Mur',
    desc: 'Odcinek muru. Zamyka przejście: wróg musi go skruszyć albo obejść. Zwykła broń zadaje murom tylko 30% obrażeń, machiny oblężnicze pełne.',
    role: 'Kieruje najazd tam, gdzie stoją twoje wieże, i kupuje czas na obronę. Twoi strzelcy tuż za murem sięgają o pole dalej, a pociski wroga ranią ich słabiej. Twoje wojsko też nie przejdzie przez mur: zostaw bramę.',
    placement: 'Przeciągnij, żeby postawić cały odcinek. Mury łączą się z wieżami i bramami. Umocnienia stawiasz na swojej ziemi, a w nowych światach także do 3 pól za granicą, na wolnym terenie. Po 20 s bez ataku osada łata uszkodzone umocnienia za materiały.',
    cost: { mat: 8 },
    buildTime: 6,
    workers: 0,
    hp: 300,
    buildable: true,
    wall: true,
    fortified: 0.3,
    line: true,
  },
  {
    id: 'gate',
    name: 'Brama',
    desc: 'Przejście w murze dla twoich wojsk i osadników oraz cywilizacji, z którymi masz pokój. Rozejm bramy nie otwiera. Dla wroga to kolejny mur, tylko słabszy.',
    role: 'Bez bramy mur zamyka także twoje własne wojsko.',
    cost: { mat: 20 },
    buildTime: 10,
    workers: 0,
    hp: 260,
    buildable: true,
    wall: true,
    gate: true,
    fortified: 0.3,
  },
  {
    id: 'anchor',
    name: 'Kotwica Mgły',
    desc: 'Pola w promieniu 2 nigdy nie toną.',
    role: 'Pozwala budynkom na nizinach pracować także w czasie przypływu.',
    cost: { mat: 30, ess: 20 },
    buildTime: 20,
    workers: 0,
    hp: 120,
    buildable: true,
    requires: 'anchors',
    anchor: 2,
  },
  {
    id: 'nets',
    name: 'Sieci Mgielne',
    desc: 'Łowią to, co niesie przypływ. Dają żywność tylko wtedy, gdy pole jest zalane.',
    role: 'Zamienia przypływ w jedzenie, gdy zwykłe pola na nizinach stoją zalane.',
    placement: 'Pracują tylko pod mgłą. Sąsiednie sieci dodają po 12%.',
    cost: { mat: 18 },
    buildTime: 12,
    workers: 2,
    hp: 50,
    buildable: true,
    requires: 'nets',
    terrain: [T.LOW],
    yield: { res: 'food', perWorker: 0.75, terrainMult: { [T.LOW]: 1 }, floodedOnly: true },
  },
  {
    id: 'workshop',
    name: 'Pracownia Esencji',
    desc: 'Przetapia materiały w Esencję. Zużywa materiały, póki jakieś są.',
    role: 'Zamienia nadmiar materiałów w Esencję na odkrycia.',
    cost: { mat: 40 },
    buildTime: 18,
    workers: 2,
    hp: 90,
    buildable: true,
    requires: 'alchemy',
    perSettlement: 1,
    convert: { from: 'mat', fromRate: 0.22, to: 'ess', toRate: 0.06 },
  },
  {
    id: 'shrine',
    name: 'Kapliczka Ciszy',
    desc: 'Twoje jednostki w promieniu 3 leczą się szybciej.',
    role: 'Ranni szybciej wracają do sił, więc mniej wojska tracisz w długich walkach.',
    placement: 'Chaty w promieniu 2 mieszczą o 1 osobę więcej.',
    cost: { mat: 25, ess: 5 },
    buildTime: 14,
    workers: 0,
    hp: 80,
    buildable: true,
    heal: { radius: 3, hp: 2.5 },
  },
  {
    id: 'lighthouse',
    name: 'Latarnia',
    desc: 'Światło prowadzi przez mgłę: twoje jednostki w promieniu 4 nie cierpią w mgle. Widzi bardzo daleko i poszerza granice.',
    role: 'Wojsko w jej świetle przetrwa w mgle, a ty widzisz daleko poza granice.',
    cultureText: { glass: { desc: 'Latarnia Pryzmatu widzi na 11 pól i poszerza granice o 3 pola. Szklana armia już jest odporna na mgłę.', role: 'Punkt dalekiej obserwacji i ekspansji. Nie chroni gospodarki przed zalaniem — do tego służy Kotwica.' } },
    cost: { mat: 50, ess: 25 },
    buildTime: 26,
    workers: 0,
    hp: 180,
    buildable: true,
    requires: 'lanterns',
    vision: 11,
    claim: 3,
    shelter: 4,
  },
  {
    id: 'mill',
    name: 'Młyn',
    desc: 'Serce rolniczej dzielnicy: Pola i Sieci w promieniu 3 rodzą o 25% więcej.',
    role: 'Opłaca się postawić w środku dużego pola, a nie na jego skraju.',
    cost: { mat: 60 },
    buildTime: 22,
    workers: 0,
    hp: 120,
    buildable: true,
    requiresSpec: 'granary',
    perSettlement: 1,
    hub: { radius: 3, types: ['farm', 'nets'], mult: 1.25, label: 'Młyn' },
  },
  {
    id: 'bellhouse',
    name: 'Dzwonnica Mgły',
    desc: 'Skraplacze i Sieci w promieniu 3 pracują o 30% wydajniej. Jej dzwon trzyma mgłę z dala od najbliższych pól.',
    role: 'Stawiaj ją przy brzegu, między skraplaczami, tam gdzie mgła przychodzi najczęściej.',
    cost: { mat: 50, ess: 20 },
    buildTime: 22,
    workers: 0,
    hp: 120,
    buildable: true,
    requiresSpec: 'port',
    perSettlement: 1,
    anchor: 1,
    hub: { radius: 3, types: ['condenser', 'nets'], mult: 1.3, label: 'Dzwonnica Mgły' },
  },
  {
    id: 'sawmill',
    name: 'Tartak',
    desc: 'Wyręby w promieniu 3 dają o 25% więcej materiałów i wycinają las o połowę wolniej.',
    role: 'Dzięki niemu las wokół osady nie znika tak szybko. Postaw go między obozami drwali.',
    cost: { mat: 55 },
    buildTime: 22,
    workers: 0,
    hp: 120,
    buildable: true,
    requiresSpec: 'forge',
    perSettlement: 1,
    hub: { radius: 3, types: ['lumber'], mult: 1.25, label: 'Tartak', slowCut: 0.5 },
  },
  {
    id: 'armory',
    name: 'Zbrojownia',
    desc: 'Wieże w promieniu 4 zadają o 40% większe obrażenia, a ranni w promieniu 3 szybko wracają do sił.',
    role: 'Zamienia granicę w twierdzę. Postaw ją tam, skąd przychodzą najazdy.',
    cost: { mat: 60, ess: 10 },
    buildTime: 24,
    workers: 0,
    hp: 220,
    buildable: true,
    requiresSpec: 'fortress',
    perSettlement: 1,
    heal: { radius: 3, hp: 3 },
    hub: { radius: 4, types: ['tower'], mult: 1, label: 'Zbrojownia', towerDmg: 1.4 },
  },
  {
    id: 'heart',
    name: 'Serce Ciszy',
    desc: 'Budowla, która może uciszyć przypływ na zawsze. Jej budowa nie umknie niczyjej uwadze.',
    role: 'Wymaga dużych zasobów i dobrej obrony. Przygotuj się, zanim zaczniesz.',
    cost: { mat: 220, ess: 140 },
    buildTime: 120,
    workers: 0,
    hp: 400,
    buildable: true,
    requires: 'tongue',
    perSettlement: 1,
    victory: true,
    mpDesc: 'Budowla, która ucisza przypływ wokół ziem budowniczego. Póki stoi, twoje wojska nie cierpią w mgle i nie zwalnia ich ona, a Mgławce nie rodzą się przy twoich osadach. Jej budowa nie umknie niczyjej uwadze.',
    mpRole: 'Nie kończy partii: w multiplayerze wygrywa tylko ostatnia cywilizacja. Rywal, który zdobędzie jej osadę, przejmuje także Serce.',
    vision: 5,
  },
];

import { sporeNest } from './factions/npcStructures';
export const BUILDINGS: Record<string, BuildingDef> = Object.fromEntries([...B,sporeNest].map((b) => [b.id, b]));
export const BUILD_MENU = B.filter((b) => b.buildable).map((b) => b.id);
/** typy budowli, które zamykają pole dla ruchu (mury i bramy) */
export const WALL_TYPES = B.filter((b) => b.wall).map((b) => b.id);

/** Jedna reguła dla budowy, produkcji, podpowiedzi i AI; odkrycie należy do właściciela. */
export function cultureTerrainFor(def: BuildingDef, culture: string, discoveries: readonly string[]): CultureTerrain | undefined {
  const rule = def.cultureTerrain?.[culture];
  return rule && (!rule.requires || discoveries.includes(rule.requires)) ? rule : undefined;
}
