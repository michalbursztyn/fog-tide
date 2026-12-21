// Cały stan gry to zwykłe dane (bez klas i funkcji), więc zapis to po prostu JSON.

export type ResKey = 'food' | 'mat' | 'ess';
/** zasoby frakcji; żelazo (sim/mines) tylko w światach z kopalniami, dawne zapisy i SI go nie mają */
export type Res = Record<ResKey, number> & { iron?: number };

/** Indeks frakcji w GameState.factions. 0 = gracz zawsze. */
export type FactionId = number;
export const PLAYER: FactionId = 0;

export interface MapData {
  w: number;
  h: number;
  terrain: number[];
  /** wysokość 0..1; poniżej poziomu przypływu teren tonie w mgle */
  elev: number[];
  /** żyzny osad po ustąpieniu mgły, 0..1 */
  silt: number[];
  /** właściciel pola: indeks frakcji lub -1 */
  owner: number[];
  /** grzybnia: trwałe zarośnięcie pola (indeks frakcji lub -1) */
  creep: number[];
  /** gracz: 0 nieznane, 1 odkryte */
  explored: number[];
  /** wyrąb lasu 0..1 na polach (las odrasta powoli) */
  cut: number[];
  /** Stały biom (content/biomes): 1 popielny, 2 kamienny, 3 grzybowy; niezależny od własności. */
  habitat?: number[];
}

export interface AiState {
  thinkAt: number;
  attackAt: number;
  attacks: number;
  targetSettlementId: number | null;
  lastExpand: number;
  sporeAt: number;
  demandAt: number;
  /** trwająca wyprawa wojenna: cel i siła w chwili wymarszu */
  expedition: { targetId: number; power: number; units: number[] } | null;
  /** kiedy następny raz rozważyć dyplomację */
  diploAt: number;
  raid?: { targetId: number; units: number[]; stage: 'warning' | 'outbound' | 'returning'; at: number; until: number; food: number; mat: number };
}

export interface RitualZone {
  kind: 'flood' | 'purify' | 'reveal' | 'sanctuary';
  faction: FactionId;
  x: number;
  y: number;
  r: number;
  until: number;
}

export interface Faction {
  color?: number;
  css?: string;
  id: FactionId;
  /** definicja mechaniczna (content/factions.ts): 'kin' dla każdej rasy graczy, 'spore'/'glass' dla SI */
  defId: string;
  /** rasa gracza (content/races.ts): wyłącznie wygląd i nazwy; symulacja jej nie czyta */
  race?: string;
  name: string;
  res: Res;
  alive: boolean;
  discoveries: string[];
  /** dowolne flagi odblokowane przez zdarzenia (np. relikwie) */
  flags: Record<string, number>;
  /** rozejm do czasu (w sekundach gry) z daną frakcją */
  truce: Record<number, number>;
  /** trwały pokój (np. po odkryciu) */
  peace: Record<number, boolean>;
  /** nastawienie tej frakcji do innych (-100..100) */
  opinion: Record<number, number>;
  /** do kiedy nie przyjmie kolejnej propozycji od danej frakcji */
  diploCooldown: Record<number, number>;
  ai: AiState | null;
  stats: { unitsLost: number; kills: number; captured: number };
  /** pobór: wspólny plan armii (brak w starszych zapisach = brak planu) */
  plan?: ArmyPlan;
}

/** poziom ochrony zaplecza w poborze: pełna obsada pracy albo tylko pola i sieci */
export type GuardLevel = 'economy' | 'war';

/**
 * Plan armii całego państwa. Symulacja wykonuje go co sekundę zwykłymi zleceniami szkolenia
 * (sim/recruit.ts). Koszt i mieszkańcy są pobierane dopiero przy zleceniu, nigdy z góry.
 */
export interface ArmyPlan {
  /** zamówienia jednorazowe: ile jeszcze sztuk danego rodzaju zlecić */
  orders: Record<string, number>;
  /** stały skład: tyle sztuk (żywych i w kolejkach) utrzymywać, straty są uzupełniane */
  keep: Record<string, number>;
  /** osady wyłączone z poboru */
  off: number[];
  /** punkt zbiórki wojska z planu (null: punkty zbiórki osad) */
  rally: { x: number; y: number } | null;
  guard: GuardLevel;
  /** mobilizacja kryzysowa trwa do tej chwili (czas gry) */
  crisisUntil: number;
  paused: boolean;
  /** ile zleceń plan już złożył */
  made: number;
}

export interface Settlement {
  id: number;
  faction: FactionId;
  x: number;
  y: number;
  name: string;
  pop: number;
  garrison: number;
  isCapital: boolean;
  lastAttacked: number;
  lastAttacker: FactionId;
  founded: number;
  /** kolejka szkolenia jednostek */
  queue: TrainOrder[];
  /** punkt zbiórki dla nowych jednostek */
  rally: { x: number; y: number } | null;
  /** poziom rozbudowy: 1 osada, 2 gród, 3 warownia */
  level: number;
  /** specjalizacja wybrana przy rozbudowie do Grodu */
  spec: string | null;
  /** priorytet pracy: który zasób obsadzać najpierw (null = zrównoważony; 'ore': kopalnie, sim/mines) */
  focus?: 'food' | 'mat' | 'ess' | 'ore' | null;
  /** niepokój po podboju: do tej chwili osada pracuje słabiej */
  unrestUntil: number;
  /**
   * trwająca rozbudowa (rasy graczy): docelowy poziom, pozostały i pełny czas oraz specjalizacja
   * wybrana przy rozbudowie do Grodu (obowiązuje po ukończeniu). Koszt jest już zapłacony.
   */
  raise?: { level: number; left: number; total: number; spec?: string | null };
}

/** zlecenie szkolenia w kolejce osady */
export interface TrainOrder {
  unit: string;
  left: number;
  /** zlecenie z planu armii (Pobór) */
  auto?: boolean;
  /** wierzchowiec zarezerwowany ze Stajni (id budynku, sim/herds); zajmuje tam miejsce do końca szkolenia */
  mount?: number;
}

/**
 * Wybieg Stajni w nowych światach (sim/herds): bladorogi gotowe pod siodło, odłowione w ujeżdżaniu
 * i młode z rozrodu (chwile, w których będą gotowe). Wierzchowce zarezerwowane do szkolenia są w kolejce osady.
 */
export interface Pen {
  ready: number;
  /** ujeżdżane bladorogi z odłowu: czas gotowości */
  prep: number[];
  /** młode z rozrodu: czas dorośnięcia */
  young: number[];
  /** trwający rozród: chwila porodu (miejsce na młode jest już zajęte) */
  breed?: number;
  /** rozród wstrzymany przez gracza */
  hold?: 1;
  /** Dwór Stadniny: rozsyłanie wierzchowców wyłączone */
  keep?: 1;
  /** następne rozesłanie wierzchowców nie wcześniej niż */
  sendAt?: number;
  /** ostatnia ucieczka z głodu */
  starve?: number;
}

export interface Building {
  id: number;
  type: string;
  faction: FactionId;
  /** Katalog pochodzenia przejętej budowli; właściciel i jego barwa są niezależne. Brak: katalog właściciela. */
  origin?: string;
  /** Przejęta budowla miała odblokowane własne przystosowanie terenu (bez ujawniania badań frakcji). */
  originAdapted?: 1;
  settlementId: number;
  /** Umocnienie Strażnicy; osada zapewnia wyłącznie zaplecze i limit wież. Brak w dawnych zapisach. */
  strongholdId?: number;
  x: number;
  y: number;
  /** 0..1, 1 = ukończony */
  progress: number;
  workers: number;
  hp: number;
  cooldown: number;
  lastAttacked: number;
  /** poziom zakładu w nowych światach (sim/works); brak = 1 */
  tier?: number;
  /** trwająca rozbudowa zakładu: docelowy poziom, pozostały i pełny czas. Koszt jest już zapłacony. */
  upgrade?: { tier: number; left: number; total: number };
  /** wybieg Stajni (sim/herds); brak w dawnych światach i zapisach */
  pen?: Pen;
  /** Kopalnia stoi: powód z ostatniego rozliczenia (content/mines: STALLS); brak = pracuje albo w budowie */
  stall?: import('../content/mines').MineStall;
}

/**
 * Pocisk w locie (sim/siege): wystrzelony w chwili `t0` z (x0,y0), spada w `t1` na (x,y) i rani wszystko
 * wrogie w promieniu `radius`. Cel nie jest śledzony: kto zejdzie z miejsca uderzenia, unika trafienia.
 */
export interface Shell {
  id: number;
  faction: FactionId;
  /** katapulta (id jednostki) albo wieża miotająca (id budowli) */
  from: 'unit' | 'tower';
  sourceId: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  t0: number;
  t1: number;
  /** obrażenia w środku uderzenia: przeciw budowlom (już z mnożnikiem oblężniczym) i przeciw wojsku */
  dmg: number;
  unitDmg: number;
  radius: number;
  /** pocisk oblężniczy kruszy umocnienia w pełni (mnożnik oblężniczy co najmniej 2) */
  siege?: 1;
  /** bursztynowy ładunek katapulty (oprawa) */
  amber?: 1;
  /** wysokość łuku w polach (oprawa) */
  arc: number;
}

/**
 * Złoże rudy (sim/mines) na wzgórzu, zwykle u stóp turni. Stała część świata nowych partii (flaga `mines`):
 * gracz widzi je po odkryciu pola, jak teren. Na złożu stawia się wyłącznie Kopalnię.
 */
export interface Deposit {
  /** numer złoża w tym świecie (własna numeracja, nie identyfikator obiektu) */
  id: number;
  x: number;
  y: number;
  /** bogate złoże: więcej urobku */
  rich?: 1;
}

export type Stance = 'aggressive' | 'defensive';

export type Order =
  | { kind: 'move'; x: number; y: number }
  /** ruch z atakowaniem napotkanych wrogów */
  | { kind: 'amove'; x: number; y: number }
  | { kind: 'attack'; targetId: number }
  /** Podążanie za łagodnym stworzeniem i obrona najbliższego otoczenia. */
  | { kind: 'escort'; targetId: number }
  | { kind: 'found'; x: number; y: number }
  | { kind: 'visit'; siteId: number };

export interface Unit {
  /** Zamontowany przy Warsztacie Machin rdzeń; brak w dawnych zapisach. */
  amberCore?: boolean;
  id: number;
  type: string;
  faction: FactionId;
  x: number;
  y: number;
  hp: number;
  order: Order | null;
  path: number[];
  pathIdx: number;
  /** cel wybrany automatycznie */
  autoTarget: number | null;
  cooldown: number;
  stance: Stance;
  guardX: number;
  guardY: number;
  dryTime: number;
  retargetAt: number;
  /** strażnik miejsca, nie rozpływa się */
  bound: boolean;
  /** doświadczenie z walki (rangi weteranów) */
  xp?: number;
  /** wrogi odcinek muru, który zagradza trasę i który jednostka właśnie kruszy */
  breach?: number;
  /** dzikie stworzenie życia między osadami (sim/wildlife); brak = zwykła jednostka */
  wild?: import('./wildlife/state').WildState;
  /** przeprowadzane stado: ile bladorogów idzie na postronkach (jawne, widać je na mapie) */
  herd?: number;
}

export interface Site {
  id: number;
  type: string;
  x: number;
  y: number;
  visited: boolean;
  /** dodatkowe dane zależne od typu */
  data: Record<string, number>;
  hp: number;
  /** władanie miejscem mocy (brak w starych zapisach: ustala je pierwszy krok symulacji) */
  hold?: SiteHold;
}

/**
 * Kto trzyma miejsce mocy. Wpływ `p` (0..1) należy do frakcji `f`; po dojściu do 1 miejsce jest jej
 * (`held`) i zostaje jej, dopóki wróg nie zbije wpływu do zera. `by`: kto teraz zmienia wpływ
 * (-1 nikt, -2 spór dwóch wrogich oddziałów). `quiet`: przy miejscu stoi wróg właściciela, rezonans milczy.
 */
export interface SiteHold {
  f: FactionId;
  p: number;
  held: boolean;
  by: number;
  quiet: boolean;
}

export interface PendingEvent {
  faction?: number;
  expires?: number;
  presentation?: { title: string; text: string; choices: { label: string; hint?: string; enabled: boolean }[] };
  id: number;
  eventId: string;
  siteId: number | null;
  vars: Record<string, number>;
}

export type LogKind = 'info' | 'good' | 'bad' | 'tide' | 'discovery' | 'war';

export interface LogEntry {
  audience?: number[];
  t: number;
  text: string;
  kind: LogKind;
  x?: number;
  y?: number;
}

export interface TideState {
  level: number;
  /** zegar przypływu (staje w czasie Ciszy) */
  clock: number;
  /** numer bieżącego cyklu */
  cycle: number;
  /** szczyty kolejnych cykli: [bieżący, następny, ...] */
  peaks: number[];
  calmUntil: number;
  /** stan zalania z poprzedniej sekundy (do osadzania mułu) */
  wasFlooded: number[];
  /** rodzaj mgły w bieżącym i kolejnych cyklach (równoległe do peaks) */
  flavors: string[];
}

/** kronika partii: próbki co minutę i trwała lista wielkich wydarzeń */
export interface Chronicle {
  samples: { t: number; f: Record<number, number[]> }[];
  events: { t: number; text: string; f?: number }[];
  /** Opcjonalny pomiar od chwili aktualizacji, bez dopowiadania historii starszego zapisu. */
  audit?: import('./match-audit').MatchAudit;
}

/** Bilans ostatniego kroku gospodarki; wyłącznie własne dane w prywatnym widoku MP. */
export interface FoodBalance {
  production: number;
  population: number;
  army: number;
  mounts: number;
  growth: number;
  settlements: { id: number; production: number; population: number; growth: number }[];
}

export interface GameState {
  /** Lokalny, odtwarzalny przegląd zawartości. Nigdy nie trafia do slotów normalnej gry. */
  showcase?: ShowcaseState;
  deliveries?: Delivery[];
  /** złoża rudy nowych światów (sim/mines); dawne zapisy ich nie mają */
  deposits?: Deposit[];
  /** pociski lecące łukiem (sim/siege): katapulty i wieże miotające; uderzają po czasie lotu */
  shells?: Shell[];
  factionStories?: import('./factions/storyTypes').FactionStories;
  network?: { visible: number[]; anchor: number[]; rates: { food: number; mat: number; ess: number }; food?: FoodBalance; matchEnded?: boolean; humans: number[]; offers: { id: number; from: number; kind: string; expires: number }[]; strength: Record<number, string> };
  multiplayer?: {
    humans: number[];
    players: Record<number, { explored: number[]; objectives: string[]; flags: Record<string, number>; outcome: GameState['outcome'] }>;
    winner?: number;
  };
  version: number;
  seed: number;
  time: number;
  rng: number;
  nextId: number;
  map: MapData;
  factions: Faction[];
  settlements: Settlement[];
  buildings: Building[];
  units: Unit[];
  sites: Site[];
  tide: TideState;
  events: PendingEvent[];
  log: LogEntry[];
  outcome: null | { win: boolean; reason: string };
  /** ukończone cele */
  objectives: string[];
  flags: Record<string, number>;
  /** kronika partii (od 10.10.2026; starsze zapisy jej nie mają) */
  chronicle?: Chronicle;
  /** trwające skutki Rytuałów Mgły na mapie (brak pola w starych zapisach = brak rytuałów) */
  rituals?: RitualZone[];
}

export interface ShowcaseItem {
  id: string;
  name: string;
  category: 'district' | 'settlement' | 'building' | 'unit' | 'site' | 'terrain' | 'appearance';
  district: string;
  x: number;
  y: number;
  description: string;
  entityId?: number;
  bounds?: { x: number; y: number; w: number; h: number };
}

export interface ShowcaseState {
  variant?: 'exhibition' | 'world';
  setup?: import('./setup').MatchSetup;
  archive?: boolean;
  mode: 'inspect' | 'simulate';
  labels: boolean;
  items: ShowcaseItem[];
}

export interface Delivery {
  id: number; supplier: number; customer: number; unitId: number; settlementId: number;
  /** Brak cargo oznacza dawną dostawę zwykłych materiałów. */
  cargo?: 'amber' | 'mounts'; sourceSiteId?: number; readyAt?: number;
  amount: number; status: 'preparing' | 'travelling' | 'delivered' | 'lost'; startedAt: number; endedAt?: number;
  /** wierzchowce (sim/herds): Stajnie odbioru, skąd stado (dzikie pastwisko, Dwór Stadniny, Orkowie) */
  stableId?: number; origin?: 'wild' | 'stud' | 'orcs';
  /** odłów: dzikie bladorogi zagonione przez pastuchów; Dwór Stadniny: Stajnie, z których wyszło stado */
  animals?: number[]; fromId?: number;
  /** ostatnie znane położenie stada i początek czekania na wolne miejsce */
  at?: [number, number]; waitFrom?: number;
}

/** Efekty wizualne emitowane przez symulację, zużywane przez renderer (nie zapisywane). */
export type Fx = ({ audience?: number[] } & (
  /** id: strzelająca jednostka (tylko do klatki ataku w rendererze) */
  | { kind: 'shot'; fromX: number; fromY: number; toX: number; toY: number; faction: FactionId; id?: number }
  | { kind: 'hit'; x: number; y: number; id?: number }
  | { kind: 'swing'; id: number; dx: number; dy: number }
  /** id: uzdrowiciel (tylko do klatki pracy w rendererze) */
  | { kind: 'heal'; x: number; y: number; id?: number }
  | { kind: 'death'; x: number; y: number; faction: FactionId }
  | { kind: 'burst'; x: number; y: number; radius: number }
  /** wyrzut pocisku łukiem (sim/siege): id katapulty do klatki strzału; wieża bez id */
  | { kind: 'launch'; x: number; y: number; id?: number }
  /** uderzenie pocisku łukiem: kurz i odłamki w promieniu; `heavy`: kamień oblężniczy */
  | { kind: 'impact'; x: number; y: number; radius: number; heavy: boolean }
  | { kind: 'built'; x: number; y: number }
  /** osada ukończyła rozbudowę do poziomu `level` */
  | { kind: 'raised'; x: number; y: number; level: number; faction: FactionId }
  | { kind: 'capture'; x: number; y: number; faction: FactionId }
  | { kind: 'reveal'; x: number; y: number }
  | { kind: 'rank'; id: number; x: number; y: number; rank: number }
  | { kind: 'toast'; text: string; tone: LogKind }));
