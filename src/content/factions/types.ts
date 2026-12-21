import type { BuildingDef } from '../buildings';
import type { BiomeDef } from '../biomes';
/** Style grafiki Ludzi, społeczności świata, dawnych ras w zapisach i dzikich stworów. */
export type Style = 'kin' | 'orc' | 'elf' | 'dwarf' | 'spore' | 'glass' | 'beast';

export interface AiProfile {
  /** ile jednostek armii na minutę gry dokłada do celu */
  aggression: number;
  maxSettlements: number;
  army: { unit: string; weight: number }[];
  /** atakuje tylko, gdy mgła wzbiera */
  tideRaider?: boolean;
  /** rozrasta terytorium samoistnie */
  creep?: boolean;
  /** preferowany teren pod osady */
  favoredTerrain?: number[];
  /** żąda trybutu od gracza */
  demandsTribute?: boolean;
  /** jak bardzo woli atakować gracza niż innych (0..1) */
  playerBias: number;
  mode?: 'raider' | 'merchant' | 'warden' | 'pilgrim' | 'mycelium';
  armyCap?: number;
  /** Budżet nowych światów; maxSettlements zachowuje zasady dawnych zapisów. */
  realmLimit?: number;
  expansionDelay?: number;
  specializations?: string[];
  research?: string[];
  structures?: string[];
}

export interface FactionDef {
  id: string;
  name: string;
  short: string;
  color: number;
  css: string;
  style: Style;
  desc: string;
  /** krótko dla graczy wybierających kulturę w lobby (bez sekretów) */
  pitch?: string[];
  trainable: string[];
  /** Startowy oddział frakcji. */
  startUnits: string[];
  /** nazwy budynków w tej kulturze */
  buildingNames?: Record<string, string>;
  mods: {
    mistImmune?: boolean;
    /** mnożnik zużycia żywności przez mieszkańców */
    foodUse: number;
    /** leczenie jednostek na własnym terytorium (hp/s) */
    territoryHeal: number;
    /** grzybnia samoistnie zarasta wolne pola przy granicy */
    creep?: boolean;
    /** osady same rodzą darmowe jednostki tego typu (ludzie; AI ma własny rytm) */
    spawn?: string;
  };
  ai?: AiProfile;
  settlementNames: string[];
  /**
   * rozwój osad ras graczy: rozbudowa Grodu i Warowni trwa (rusztowania na mapie), a jeźdźców,
   * uzdrowicieli, wojowników mgły, machiny i weteranów szkolą tylko osady z zapleczem Koszar
   * (sim/military.ts). Grzybnia i Szklani rozwijają się po dawnemu.
   */
  development?: boolean;
  /** Region i sposób kontaktu są własnością frakcji, nie ludzkiego drzewa rozwoju. */
  startStock?: { food?: number; mat?: number; ess?: number };
  capitalLevel?: number;
  homeland?: { radius: number; kind: BiomeDef['kind'] };
  initialRelation?: 'neutral' | 'war';
  buildings?: Record<string, BuildingDef>;
}
