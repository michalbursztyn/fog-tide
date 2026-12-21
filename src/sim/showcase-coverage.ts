// Sprawdza znaczenie eksponatów i warianty, bez stałej liczby obszarów czy współrzędnych.
import { BUILDINGS } from '../content/buildings';
import { BIOMES } from '../content/biomes';
import { AI_FACTIONS, FACTIONS } from '../content/factions';
import { SITES } from '../content/sites';
import { SPECS } from '../content/specs';
import { TERRAIN } from '../content/terrain';
import { UNITS } from '../content/units';
import { HISTORICAL_UNITS } from './showcase';
import type { GameState } from './types';
import { tiersOf } from './works';
import { trainableFor } from './siege';

export function showcaseCoverage(s:GameState):string[] {
  const missing:string[]=[],check=(ok:boolean,name:string)=>{if(!ok)missing.push(name);};
  for(const type of Object.keys(UNITS))if(!HISTORICAL_UNITS.has(type))check(s.units.some(u=>u.type===type),`Jednostka: ${UNITS[type].name} (${type})`);
  for(const [type,def] of Object.entries(BUILDINGS)){
    check(s.buildings.some(b=>b.type===type),`Budowla: ${def.name} (${type})`);
    for(let tier=2;tier<=(tiersOf(type)?.length??0)+1;tier++)check(s.buildings.some(b=>b.type===type&&b.tier===tier),`Poziom: ${tiersOf(type)![tier-2].name} (${type}, ${tier})`);
    if(tiersOf(type))check(s.buildings.some(b=>b.type===type&&b.upgrade),`Rozbudowa w toku: ${def.name}`);
  }
  for(const type of Object.keys(SITES))check(s.sites.some(site=>site.type===type),`Lokacja: ${SITES[type].name}`);
  for(const defId of ['kin',...AI_FACTIONS]){
    const faction=s.factions.find(f=>f.defId===defId);
    check(!!faction,`Społeczność: ${FACTIONS[defId].name}`);if(!faction)continue;
    // Ludzie w świecie z żelazem szkolą katapultę zamiast Rogu Echa (sim/siege)
    for(const type of trainableFor(s,faction.id))check(s.units.some(u=>u.faction===faction.id&&u.type===type),`${FACTIONS[defId].name}: ${UNITS[type].name}`);
    for(const type of Object.keys(FACTIONS[defId].buildings??{}))check(s.buildings.some(b=>b.faction===faction.id&&b.type===type),`${FACTIONS[defId].name}: budowla ${type}`);
  }
  for(const spec of Object.values(SPECS))for(const level of [2,3])check(s.settlements.some(st=>st.faction===0&&st.spec===spec.id&&st.level===level),`Specjalizacja: ${spec.name}, poziom ${level}`);
  for(const t of TERRAIN)check(s.map.terrain.includes(t.id),`Podłoże: ${t.name}`);
  for(const b of Object.values(BIOMES))check(s.map.habitat!.includes(b.id),`Biom: ${b.name}`);
  for(const state of ['buried','rise','guard','rest','rage','rooted'])check(s.units.some(u=>u.wild?.mode===state),`Stan stworzenia: ${state}`);
  check(s.units.some(u=>u.type==='catapult'&&u.amberCore),'Katapulta: bursztynowy rdzeń');
  check(!!s.shells?.some(sh=>sh.from==='unit')&&!!s.shells?.some(sh=>sh.from==='tower'),'Kamienie w locie: katapulta i wieża miotająca');
  check(s.buildings.some(b=>b.type==='stables'&&b.pen?.young.length),'Stajnie: młode');
  check(s.buildings.some(b=>b.type==='stables'&&b.pen?.breed!==undefined),'Stajnie: rozród');
  for(const origin of ['wild','stud','orcs'])check(!!s.deliveries?.some(d=>d.cargo==='mounts'&&d.origin===origin),`Stado w drodze: ${origin}`);
  check(s.sites.some(site=>site.type==='watchtower'&&site.hold?.held),'Strażnica: obsadzona');
  // kopalnie (sim/mines): oba rodzaje złóż, hałda i każdy powód postoju widoczny w panelu
  check(!!s.deposits?.some(d=>!d.rich),'Złoże rudy');
  check(!!s.deposits?.some(d=>d.rich),'Bogate złoże rudy');
  for(const stall of ['full','staff','enemy'])check(s.buildings.some(b=>b.type==='mine'&&b.stall===stall),`Kopalnia: postój ${stall}`);
  return missing;
}
