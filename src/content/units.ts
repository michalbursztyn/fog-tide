import type { Res } from '../sim/types';

export interface UnitDef {
  id: string;
  name: string;
  /** Wariant istniejącej oprawy; nie dziedziczy statystyk. */
  art?: string;
  /** Własna oprawa także u przewodnika pod komendą człowieka. */
  style?: import('./factions').Style;
  /** Łupieżcy rabują, ale nie przejmują osad. */
  noCapture?: boolean;
  desc: string;
  hp: number;
  dmg: number;
  /** zasięg w polach; <= 1.2 to walka wręcz */
  range: number;
  cooldown: number;
  /** pola na sekundę */
  speed: number;
  vision: number;
  cost: Partial<Res>;
  /** ilu mieszkańców zabiera z osady */
  pop: number;
  trainTime: number;
  /** zużycie żywności na sekundę */
  upkeep: number;
  requires?: string;
  mistImmune?: boolean;
  /** leczy się w mgle */
  mistHeal?: boolean;
  /** mnożnik obrażeń przeciw osadom i budynkom */
  siege?: number;
  canFound?: boolean;
  /** leczy najbardziej rannego sojusznika w zasięgu (hp/s) */
  healer?: number;
  /** kategorie: melee, ranged, mounted, siege, beast, heavy, civil */
  tags: string[];
  /** mnożnik obrażeń przeciw celom z daną kategorią */
  bonus?: Record<string, number>;
  /** mnożnik obrażeń otrzymywanych od pocisków */
  rangedArmor?: number;
  /** pociski przebijają pancerz (kwas): rangedArmor celu nie działa */
  pierce?: boolean;
  /** rezonans: trafiona budowla przenosi ułamek obrażeń na wrogie budowle w tym promieniu */
  splash?: number;
  /** zwiadowca: na wzgórzach widzi o 2 pola dalej */
  lookout?: boolean;
  /** bohater kultury: jeden na cywilizację; aura w promieniu `aura` (dmg: +x obrażeń, guard: -x otrzymywanych, heal: HP/s, rebirth: szansa na Zarodnika) */
  hero?: { aura: number; dmg?: number; guard?: number; heal?: number; rebirth?: number };
  /** rozmiar sprite'a (skala) */
  size: number;
  /** szkolenie wymaga osady co najmniej na tym poziomie (2 = Gród, 3 = Warownia) */
  minLevel?: number;
  /** atakuje wyłącznie budowle i osady; wojsko wroga go nie rozprasza */
  structuresOnly?: boolean;
  /** pęka przy budowli: obrażenia obszarowe dla wrogich budowli, garnizonu i wojska; sam ginie */
  burst?: { dmg: number; radius: number; garrison: number; unitDmg: number };
  /** oślepia wrogie wieże w promieniu: krótszy zasięg i wolniejszy ostrzał (nie kumuluje się) */
  dazzle?: { radius: number; range: number; cooldown: number };
  /** w światach z hodowlą (sim/herds) szkolenie zużywa ujeżdżonego bladoroga ze Stajni osady */
  mount?: boolean;
  /** pocisk łukiem (sim/siege): leci do punktu wskazanego przy strzale i rani wszystko w promieniu uderzenia */
  lob?: import('./siege').LobDef;
}


import { humanUnits } from './factions/humanUnits';
import { sporeUnits } from './factions/sporeUnits';
import { glassUnits } from './factions/glassUnits';
import { wildUnits } from './factions/wildUnits';
import { wildlifeUnits } from './factions/wildlifeUnits';
import { WORLD_UNITS } from './factions/worldUnits';

export const UNITS: Record<string, UnitDef> = Object.fromEntries([...humanUnits, ...sporeUnits, ...glassUnits, ...wildUnits, ...wildlifeUnits, ...WORLD_UNITS].map(u => [u.id, u]));
