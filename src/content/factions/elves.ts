import type { FactionDef } from './types';
import { elvesBuildings } from './elvesBuildings';

export const elves: FactionDef = {
  id:'elves',name:'Elfy Starego Boru',short:'Elfy',style:'elf',color:0x9fae91,css:'#9fae91',
  desc:'Strażnicy starego boru. Pozwalają przechodzić przez gaj, lecz bronią żywych drzew. Współpracującym oddają pod komendę przewodnika.',
  trainable:['elf_warden','elf_archer'],startUnits:['elf_warden','elf_archer','elf_archer'],
  mods:{foodUse:.85,territoryHeal:1.2},initialRelation:'neutral',capitalLevel:2,
  homeland:{radius:10,kind:'grove'},startStock:{mat:120,ess:35},
  buildings:elvesBuildings,buildingNames:Object.fromEntries(Object.entries(elvesBuildings).map(([id,b])=>[id,b.name])),
  ai:{mode:'warden',aggression:.2,armyCap:12,maxSettlements:1,realmLimit:2,playerBias:0,research:[],structures:['farm','lumber','huts','barracks','tower'],army:[{unit:'elf_warden',weight:2},{unit:'elf_archer',weight:3}]},
  settlementNames:['Stary Bór','Korona Ciszy','Gaj Blednącej Gwiazdy'],
};
