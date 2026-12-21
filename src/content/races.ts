// Nowe partie udostępniają graczom Ludzi. Pozostałe oprawy zostają dla dawnych zapisów,
// przeglądu i grafiki SI. Oprawa nie określa mechaniki: dawne rasy graczy korzystają z kin,
// a frakcje świata mają własne definicje w content/factions/.
import type { Style } from './factions';

export type RaceId = 'humans' | 'orcs' | 'elves' | 'dwarves';

/** definicja mechaniczna, z której korzystają wszystkie rasy graczy */
export const RACE_RULES = 'kin';

/** wspólne nazwy funkcji jednostek (te same w każdej rasie, łatwe do porównania) */
export const ROLE_NAMES: Record<string, string> = {
  settlers: 'osadnicy',
  warden: 'piechota tarczowa',
  slinger: 'strzelec',
  scout: 'zwiadowca',
  herbalist: 'uzdrowiciel',
  rider: 'kawaleria',
  mistwalker: 'wojownik mgły',
  ram: 'taran',
  horn: 'machina rezonansu',
  lanternkeeper: 'bohater',
};

export interface RaceUnitText {
  name: string;
  /** krótki opis wyglądu (mechanika zostaje w opisie wspólnej jednostki) */
  look: string;
}

export interface RaceDef {
  id: RaceId;
  /** nazwa ludu (liczba mnoga, jak nazwy frakcji SI) */
  name: string;
  /** przymiotnik do krótkich podpisów */
  adjective: string;
  style: Style;
  /** barwa ludu na kartach wyboru (kolor właściciela na mapie jest od rasy niezależny) */
  css: string;
  desc: string;
  /** czym rasa wyróżnia się wyglądem */
  look: string[];
  units: Record<string, RaceUnitText>;
  settlementNames: string[];
  /** proste podpisy rytuału latarni (wspólny rytuał, inny opis światła) */
  lanternRite: string;
}

const COMMON_RULES = 'Barwa i znak właściciela wyróżniają jego osady i wojsko. Wszyscy gracze korzystają ze wspólnych zasad rozwoju Ludzi.';

export const RACES: Record<RaceId, RaceDef> = {
  humans: {
    id: 'humans',
    name: 'Ludzie',
    adjective: 'ludzki',
    style: 'kin',
    css: '#f2a541',
    desc: 'Ludzie, którzy nauczyli się żyć z oddechem mgły. Osady z ciemnego drewna i wapiennego kamienia, ciepłe latarnie i zużyte płótno.',
    look: ['Ciemne drewno, wapienny kamień i płótno; osady jak schronienie przed mgłą.', 'Tarcze, kaptury i płaszcze; najbardziej klasyczna sylwetka wojska.', COMMON_RULES],
    units: {
      settlers: { name: 'Osadnicy', look: 'Wóz z dobytkiem i proporzec nowej osady.' },
      warden: { name: 'Strażnik', look: 'Okrągła tarcza i włócznia, hełm z nosalem.' },
      slinger: { name: 'Procarz', look: 'Kaptur w barwach osady i proca.' },
      scout: { name: 'Zwiadowca', look: 'Lekki płaszcz i krótki miecz.' },
      herbalist: { name: 'Zielarka', look: 'Zielony kaptur i torba ziół.' },
      rider: { name: 'Jeździec na Bladorogu', look: 'Bladoróg o jasnej sierści i rogach jak lira, w czapraku barwy osady; jeździec z kopią.' },
      mistwalker: { name: 'Mgłochód', look: 'Wysoki wojownik w bladym płaszczu, otulony mgłą.' },
      ram: { name: 'Taran', look: 'Okuta belka pod dachem z mokrych skór.' },
      horn: { name: 'Róg Echa', look: 'Wielki mosiężny róg na wozie.' },
      lanternkeeper: { name: 'Marszałek Latarni', look: 'Płaszcz barwy osady, kaptur i laska z latarnią.' },
    },
    settlementNames: ['Czuwanie', 'Brzask', 'Przystań Popiołu', 'Rdzawy Gród', 'Cicha Wola', 'Ostoja', 'Wrzosowe Echo', 'Kres', 'Latarnia', 'Mostek', 'Sól Ziemi', 'Ostatni Brzeg'],
    lanternRite: 'Krąg latarni z kutego żelaza i płótna.',
  },
  orcs: {
    id: 'orcs',
    name: 'Orkowie',
    adjective: 'orczy',
    style: 'orc',
    css: '#b5793a',
    desc: 'Klany z ciężkich bali i kamienia, które przetrwały mgłę dzięki ogniom kuźni. Szerokie dachy, skóry, żelazne klamry i dym palenisk.',
    look: ['Ciężkie bale na kamiennych podstawach, skóry i żelazne klamry; niskie, szerokie dachy.', 'Szerokie barki, duże tarcze, topory i oszczepy.', COMMON_RULES],
    units: {
      settlers: { name: 'Tabor Klanu', look: 'Ciężki wóz z balami i tobołami skór.' },
      warden: { name: 'Tarczownik', look: 'Szeroka tarcza z żelaznym umbem i topór.' },
      slinger: { name: 'Oszczepnik', look: 'Wiązka oszczepów na plecach; rzuca z tego samego dystansu co procarz.' },
      scout: { name: 'Tropiciel', look: 'Lekka skóra, krótki topór i rogaty kaptur.' },
      herbalist: { name: 'Znachorka', look: 'Laska z kości, wory ziół i amulety.' },
      rider: { name: 'Jeździec na Dziku', look: 'Masywny dzik z kłami i jeździec z włócznią.' },
      mistwalker: { name: 'Rębacz Mgły', look: 'Nagie barki, dwuręczny topór, mgła wokół nóg.' },
      ram: { name: 'Taran Klanu', look: 'Pień w żelaznych obręczach pod dachem ze skór.' },
      horn: { name: 'Bęben Wojny', look: 'Wielki bęben rezonansu na wozie z bali.' },
      lanternkeeper: { name: 'Wódz Żelaznego Ognia', look: 'Wódz w żelaznym napierśniku z żarzącym się koszem ognia.' },
    },
    settlementNames: ['Żelazny Kosz', 'Popielna Skała', 'Gniazdo Kłów', 'Ogień Wodza', 'Kamienny Bród', 'Dymne Pola', 'Kuźnia Klanu', 'Czarny Bal', 'Wilcza Jama', 'Rdzawy Kieł', 'Twarda Ziemia', 'Ostatnie Palenisko'],
    lanternRite: 'Krąg żelaznych koszy z żywym ogniem.',
  },
  elves: {
    id: 'elves',
    name: 'Elfy',
    adjective: 'elfi',
    style: 'elf',
    css: '#9cc8a0',
    desc: 'Lud smukłych drewnianych konstrukcji i jasnego kamienia. Ich światła są dyskretne, a gaje pełne pracy: pola, warsztaty i stawy.',
    look: ['Smukłe drewniane łuki, jasny kamień, zużyte tkaniny i ciche światła.', 'Smukłe sylwetki, długie płaszcze, łuki i włócznie.', COMMON_RULES],
    units: {
      settlers: { name: 'Wędrowcy Gaju', look: 'Lekki wóz z sadzonkami i jasnym płótnem.' },
      warden: { name: 'Obrońca Gaju', look: 'Wysoka tarcza w kształcie liścia i włócznia.' },
      slinger: { name: 'Łucznik', look: 'Długi łuk; strzela z tego samego dystansu co procarz.' },
      scout: { name: 'Tropicielka', look: 'Ciemnozielony płaszcz i krótkie ostrze.' },
      herbalist: { name: 'Uzdrowicielka', look: 'Jasna szata i świecący kwiat na lasce.' },
      rider: { name: 'Jeździec na Jeleniu', look: 'Biały jeleń o wysokim porożu i jeździec z lancą.' },
      mistwalker: { name: 'Tancerz Mgły', look: 'Dwa sierpowe ostrza i płaszcz rozwiany w mgłę.' },
      ram: { name: 'Taran Gaju', look: 'Żywiczny pień pod dachem z liści i kory.' },
      horn: { name: 'Harfa Echa', look: 'Wielka rezonansowa harfa na smukłym wozie.' },
      lanternkeeper: { name: 'Strażniczka Blednącej Gwiazdy', look: 'Wysoka postać z gwiezdną latarnią na długiej lasce.' },
    },
    settlementNames: ['Srebrny Gaj', 'Cicha Łąka', 'Brzozowy Łuk', 'Blada Gwiazda', 'Szept Liści', 'Jasny Bród', 'Zmierzch', 'Rosa', 'Wysoka Paproć', 'Księżycowy Staw', 'Długi Cień', 'Ostatnie Światło'],
    lanternRite: 'Krąg bladych, gwiezdnych świateł.',
  },
  dwarves: {
    id: 'dwarves',
    name: 'Krasnoludy',
    adjective: 'krasnoludzki',
    style: 'dwarf',
    css: '#c98a5a',
    desc: 'Rody kamieniarzy i kowali, którzy zeszli z gór w doliny mgły. Kamienne cokoły, masywne belki, miedziane okucia i ogień palenisk.',
    look: ['Kamienne cokoły, masywne belki, miedziane okucia i strome dachy.', 'Niskie, zwarte sylwetki, kolczugi, młoty i kusze.', COMMON_RULES],
    units: {
      settlers: { name: 'Osadnicy Rodu', look: 'Okuty wóz z narzędziami i kamieniem węgielnym.' },
      warden: { name: 'Tarczownik Rodu', look: 'Prostokątna tarcza z miedzianym okuciem i młot.' },
      slinger: { name: 'Kusznik', look: 'Ciężka kusza; strzela z tego samego dystansu co procarz.' },
      scout: { name: 'Wypatrywacz', look: 'Lekka kurta, luneta i krótki topór.' },
      herbalist: { name: 'Medyk Rodu', look: 'Skórzany fartuch, torba z maściami i lampka.' },
      rider: { name: 'Jeździec na Kozicy', look: 'Górska kozica o zakręconych rogach i jeździec z młotem.' },
      mistwalker: { name: 'Górnik Mgły', look: 'Hełm z lampką, kilof i maska do oddychania w mgle.' },
      ram: { name: 'Żelazny Taran', look: 'Kuty łeb taranu pod dachem z blachy.' },
      horn: { name: 'Dzwon Echa', look: 'Wielki spiżowy dzwon rezonansu na wozie.' },
      lanternkeeper: { name: 'Strażnik Kamiennej Latarni', look: 'Krępy strażnik z kamienną latarnią na drzewcu.' },
    },
    settlementNames: ['Kamienny Próg', 'Miedziana Brama', 'Głęboki Szyb', 'Kowadło', 'Dom Młota', 'Żelazny Ród', 'Twarda Skała', 'Szary Komin', 'Ruda', 'Wysoka Kuźnia', 'Stara Sztolnia', 'Ostatni Kamień'],
    lanternRite: 'Krąg kamiennych latarni z miedzianym blaskiem.',
  },
};

/** kolejność na ekranach wyboru */
export const PLAYER_RACES: RaceId[] = ['humans'];
export const DEFAULT_RACE: RaceId = 'humans';

export function isPlayerRace(id: unknown): id is RaceId {
  return typeof id === 'string' && Object.hasOwn(RACES, id);
}

/** styl grafiki rasy; brak rasy = styl samej definicji frakcji */
export function raceStyle(id: string | undefined): Style | undefined {
  return id && isPlayerRace(id) ? RACES[id].style : undefined;
}
