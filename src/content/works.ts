// Zakłady osad Ludzi w nowych światach (flaga `works`): miejsca zakładów według poziomu osady
// i rozbudowa trzech kluczowych zakładów w miejscu, zamiast stawiania kolejnych kopii.
// Poziom 1 to zwykły budynek z content/buildings. Poziom 2 może mieć każda osada objęta władzą,
// poziom 3 tylko osada o pasującej specjalizacji Grodu (Spichlerz, Warsztat, Port Mgły).
// Kopalnie (flaga `mines`, content/mines) rozbudowuje się tym samym mechanizmem: poziom 3 w Gwarectwie.
// Zasady i liczby czyta sim/works.ts; panel i grafika korzystają z tych samych danych.
import type { Res } from '../sim/types';
import { IRON, MINING } from './mines';

/** miejsca zakładów w osadzie według poziomu: Osada, Gród, Warownia */
export const WORK_PLOTS = [4, 6, 8];

export interface WorkTier {
  name: string;
  /** robotnicy rozbudowanego zakładu (zwykły budynek: z content/buildings) */
  workers: number;
  cost: Partial<Res>;
  /** czas rozbudowy w sekundach gry; zakład pracuje dalej na dotychczasowym poziomie */
  time: number;
  /** poziom 3: tylko w osadzie o tej specjalizacji */
  spec?: string;
  desc: string;
  /** krótkie efekty do panelu i dymków, po jednym zdaniu */
  gives: string[];
  /** wygląd na mapie, jednym zdaniem (dymek i Przegląd świata) */
  look: string;
  /** Pola: ile pól wokół (sąsiednie Pola i wolna ziemia uprawna) liczy się do premii sąsiedztwa */
  fields?: number;
  /** Wyrąb: promień lasu, z którego drwale biorą drewno (zwykły Wyrąb: 2) */
  forest?: number;
  /** Wyrąb: ile razy szybciej odrasta wycięty las w promieniu zakładu */
  regrow?: number;
  /** Skraplacz: promień zalanych pól liczonych do zbioru (zwykły: 1) */
  flood?: number;
  /** Skraplacz na palach: pracuje także, gdy mgła zaleje jego pole */
  stilts?: boolean;
  /** mnożnik zbioru zakładu */
  yieldMult?: number;
  /** dodatkowe miejsce w magazynach państwa */
  storage?: Partial<Record<'food' | 'mat', number>>;
  /** rozbudowa wymaga osady co najmniej na tym poziomie (Stajnie: Gród, Warownia) */
  minLevel?: number;
  /** Stajnie: miejsca na wybiegu (content/herds) */
  pen?: number;
  /** Stajnie: rozsyłanie gotowych wierzchowców do innych osad (Dwór Stadniny) */
  forward?: boolean;
}

/** żelazo na minutę kopalni danego poziomu przy pełnej obsadzie, bez premii złoża i osady */
const orePerMin = (workers: number, mult = 1) => Math.round(IRON.perWorker * workers * mult * 60 * 10) / 10;
const perMin = (v: number) => String(v).replace('.', ',');

/** kolejne poziomy rozbudowy: [poziom 2, poziom 3] */
export const WORK_TIERS: Record<string, WorkTier[]> = {
  farm: [
    {
      name: 'Zagroda',
      workers: 3,
      cost: { mat: 40 },
      time: 20,
      fields: 5,
      desc: 'Gospodarstwo ze stodołą. Obsiewa wolną ziemię wokół: każde wolne pole niziny albo łąki obok liczy się jak sąsiednie Pola.',
      gives: ['3 robotników zamiast 2', 'łany: do 5 sąsiednich pól, także wolnej ziemi uprawnej'],
      look: 'Stodoła z wrotami i stóg; wokół obsiane łany za płotem.',
    },
    {
      name: 'Folwark',
      workers: 4,
      cost: { mat: 80, ess: 15 },
      time: 35,
      spec: 'granary',
      fields: 8,
      storage: { food: 100 },
      desc: 'Dwór z murowanym spichrzem. Uprawia cały pierścień ziemi wokół i trzyma zapas ziarna dla państwa.',
      gives: ['4 robotników', 'łany: wszystkie 8 pól wokół', '+100 miejsca na żywność'],
      look: 'Dwór pod dachówką, spichrz na podmurówce i ogrodzone podwórze; łany dookoła.',
    },
  ],
  lumber: [
    {
      name: 'Leśniczówka',
      workers: 3,
      cost: { mat: 40 },
      time: 20,
      forest: 3,
      regrow: 4,
      desc: 'Leśnik sadzi młody las. Drwale sięgają 3 pola, a wycięty bór w tym promieniu odrasta 4 razy szybciej.',
      gives: ['3 robotników zamiast 2', 'drewno z promienia 3 zamiast 2', 'las wokół odrasta 4 razy szybciej'],
      look: 'Ta sama chata drwala, teraz pod gontem i z zielonymi okiennicami; z prawej dobudowana wiata na drewno. Na zrębie wokół rosną sadzonki.',
    },
    {
      name: 'Ciesielnia',
      workers: 4,
      cost: { mat: 80, ess: 15 },
      time: 35,
      spec: 'forge',
      forest: 3,
      regrow: 4,
      storage: { mat: 100 },
      desc: 'Zadaszony skład i warsztat cieśli. Przerabia drewno na gotowy budulec i przechowuje go dla całego państwa.',
      gives: ['4 robotników', 'zasięg i sadzenie lasu jak Leśniczówka', '+100 miejsca na materiały'],
      look: 'Chata drwala na kamiennej podmurówce pod dachówką, z kominem; wiata urosła w piętrowy skład belek z żurawiem i tablicą Warsztatu.',
    },
  ],
  condenser: [
    {
      name: 'Skraplarnia',
      workers: 3,
      cost: { mat: 40, ess: 10 },
      time: 20,
      flood: 2,
      stilts: true,
      desc: 'Kolektor na palach. Pracuje także wtedy, gdy mgła zaleje jego pole, i zbiera z zalanych pól w promieniu 2.',
      gives: ['3 robotników zamiast 2', 'pracuje pod mgłą', 'zalane pola w promieniu 2'],
      look: 'Wysoki kolektor na palach z dwiema czaszami i rynną do zbiornika.',
    },
    {
      name: 'Destylarnia Mgły',
      workers: 4,
      cost: { mat: 70, ess: 25 },
      time: 35,
      spec: 'port',
      flood: 3,
      stilts: true,
      yieldMult: 1.2,
      desc: 'Alembiki i kadzie przy brzegu przypływu. Zbiera mgłę z szerokiego pasa wokół i oczyszcza ją w Esencję.',
      gives: ['4 robotników', 'zalane pola w promieniu 3, pracuje pod mgłą', 'Esencja z zakładu +20%'],
      look: 'Dwie wieże kolektorów, miedziany alembik i świecące kadzie.',
    },
  ],
  mine: [
    {
      name: 'Kopalnia Szybowa',
      workers: 3,
      cost: { mat: 70, ess: 10 },
      time: 30,
      yieldMult: 1.35,
      desc: 'Szyb z kołowrotem nad sztolnią. Urobek wyjeżdża wózkami po torze na plac, a górnicy schodzą głębiej w żyłę.',
      gives: ['3 górników zamiast 2', `ok. ${perMin(orePerMin(3, 1.35))} żelaza na minutę zamiast ${perMin(orePerMin(2))}`],
      look: 'Kołowrót z kołem nad szybem, tor z wózkiem urobku i zadaszona sortownia pod skałą.',
    },
    {
      name: 'Głęboki Szyb',
      workers: 4,
      cost: { mat: 120, ess: 25 },
      time: 45,
      spec: MINING,
      yieldMult: 1.7,
      desc: 'Wieża szybowa nad głębokim szybem gwarków. Kilka chodników naraz, zasyp urobku przy torach i cechownia górników.',
      gives: ['4 górników', `ok. ${perMin(orePerMin(4, 1.7))} żelaza na minutę, z premią Gwarectwa więcej`],
      look: 'Wysoka wieża szybowa z kołem linowym, kamienna cechownia pod dachówką, tory i zasyp pełen rudy.',
    },
  ],
};

/** rodzaje z rozbudową, w kolejności paneli */
export const WORK_LINES = Object.keys(WORK_TIERS);
