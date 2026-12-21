// Rodzaje mgły. Każdy cykl przypływu ma swój rodzaj, który zmienia reguły na ten cykl.
export interface TideFlavor {
  id: string;
  name: string;
  /** opis widoczny po odkryciu Przepowiedni Przypływu */
  desc: string;
  /** wpis w kronice, gdy mgła zaczyna wzbierać */
  omen: string;
  /** kolor mgły (r, g, b) */
  color: [number, number, number];
  siltMult: number;
  /** mnożnik dla budynków żyjących z mgły (skraplacze, sieci) */
  mistYield: number;
  beastMult: number;
  mistDamage: number;
  weight: number;
  /** rodzaj rzadki: pojawia się dopiero od tego cyklu */
  from?: number;
}

const F: TideFlavor[] = [
  { id: 'common', name: 'zwykła', desc: 'Zwyczajna mgła.', omen: 'Mgła zaczyna wzbierać.', color: [205, 221, 232], siltMult: 1, mistYield: 1, beastMult: 1, mistDamage: 1, weight: 5 },
  { id: 'salt', name: 'słona', desc: 'Zostawia dwa razy więcej mułu.', omen: 'Mgła wzbiera i pachnie solą.', color: [226, 228, 220], siltMult: 2, mistYield: 1, beastMult: 0.8, mistDamage: 1, weight: 2 },
  { id: 'glow', name: 'lśniąca', desc: 'Skraplacze i sieci dają o 70% więcej, ale budzi więcej Mgławców.', omen: 'Mgła wzbiera i lśni od środka fioletowym światłem.', color: [204, 190, 240], siltMult: 1, mistYield: 1.7, beastMult: 1.6, mistDamage: 1, weight: 2 },
  { id: 'silver', name: 'srebrna', desc: 'Rzadka. Zostawia o połowę więcej mułu, rani słabo i budzi mało Mgławców.', omen: 'Mgła wzbiera cicha i srebrzysta jak szron. Nawet ptaki milkną.', color: [226, 234, 246], siltMult: 1.5, mistYield: 1.3, beastMult: 0.6, mistDamage: 0.5, weight: 0.6, from: 5 },
  { id: 'living', name: 'żywa', desc: 'Rzadka. Skraplacze i sieci dają dwa razy więcej, ale roi się od Mgławców, a mgła rani mocniej.', omen: 'Mgła wzbiera i pulsuje, jakby oddychała. Coś w niej mruga.', color: [222, 196, 210], siltMult: 1, mistYield: 2, beastMult: 1.8, mistDamage: 1.3, weight: 0.6, from: 5 },
  { id: 'bitter', name: 'gorzka', desc: 'Rani dwa razy mocniej, za to Mgławców jest mniej.', omen: 'Mgła wzbiera, zielonkawa i gorzka w ustach.', color: [196, 222, 196], siltMult: 1, mistYield: 1, beastMult: 0.5, mistDamage: 2, weight: 2 },
];

export const TIDE_FLAVORS: Record<string, TideFlavor> = Object.fromEntries(F.map((f) => [f.id, f]));
export const FLAVOR_LIST = F;
