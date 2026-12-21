// Rytuały Mgły: aktywne wydatki Esencji. Każdy wpływa na mgłę albo korzysta z niej,
// ma długie odnowienie, a każde kolejne użycie kosztuje więcej (koszt rośnie o połowę bazowego).

export type RitualTarget = 'none' | 'point' | 'enemySettlement';

export interface RitualDef {
  id: string;
  name: string;
  desc: string;
  /** koszt pierwszego użycia w Esencji */
  cost: number;
  /** odnowienie w sekundach gry */
  cooldown: number;
  target: RitualTarget;
  /** promień skutku w polach (dla celów punktowych) */
  radius?: number;
  /** czas trwania skutku w sekundach */
  duration?: number;
  /** rytuał tylko tych kultur (domyślnie wspólny) */
  cultures?: string[];
}

const R: RitualDef[] = [
  {
    id: 'silence',
    name: 'Cisza',
    desc: 'Mgła zamiera na 60 s na całym świecie: przypływ nie rośnie ani nie opada. Zatrzymaj odpływ, gdy zalewa wrogie niziny, albo wstrzymaj przypływ przed żniwami.',
    cost: 120,
    cooldown: 300,
    target: 'none',
    duration: 60,
  },
  {
    id: 'flood',
    name: 'Zalew',
    desc: 'Mgła zatapia wskazany obszar (promień 4 pól) na 30 s, jakby nadszedł przypływ: wieże w niej strzelają bliżej i wolniej, a jednostki bez odporności cierpią. Kotwice Mgły chronią przed zalewem.',
    cost: 160,
    cooldown: 180,
    target: 'point',
    radius: 4,
    duration: 30,
  },
  {
    id: 'beckon',
    name: 'Wezwanie Mgławców',
    desc: 'Z mgły pod wskazaną wrogą osadą wychodzą Mgławce i atakują ją. Stwory nie odróżniają przyjaciół od wrogów: trzymaj armię z daleka.',
    cost: 200,
    cooldown: 240,
    target: 'enemySettlement',
  },
  {
    id: 'purify',
    name: 'Oczyszczenie',
    desc: 'Twoje jednostki w promieniu 5 pól odzyskują połowę zdrowia od razu i leczą się przez 20 s.',
    cost: 100,
    cooldown: 150,
    target: 'point',
    radius: 5,
    duration: 20,
  },
  {
    id: 'lanterns',
    name: 'Latarnie w Mgle',
    desc: 'Rytuał ras graczy. Na 40 s zapalasz w mgle krąg świateł (promień 8 pól): widzisz wszystko w środku, także oddziały ukryte w borze.',
    cost: 80,
    cooldown: 120,
    target: 'point',
    radius: 8,
    duration: 40,
    cultures: ['kin'],
  },
  {
    id: 'bloom',
    name: 'Wysyp',
    desc: 'Rytuał Grzybni. Na twojej ziemi albo grzybni wyrasta 6 Zarodników gotowych do walki.',
    cost: 110,
    cooldown: 150,
    target: 'point',
    radius: 2,
    cultures: ['spore'],
  },
  {
    id: 'eternal',
    name: 'Wieczne Szkło',
    desc: 'Rytuał Szklanych. Twoje budowle w promieniu 6 pól odrastają o 40% wytrzymałości, a garnizony osad w tym kręgu o połowę maksimum.',
    cost: 120,
    cooldown: 150,
    target: 'point',
    radius: 6,
    cultures: ['glass'],
  },
];

export const RITUALS: Record<string, RitualDef> = Object.fromEntries(R.map((r) => [r.id, r]));
export const RITUAL_ORDER = R.map((r) => r.id);
/** rytuały pojawiają się po 6. minucie, kiedy osady mają już skraplacze */
export const RITUALS_FROM = 360;
