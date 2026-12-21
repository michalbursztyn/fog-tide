// Izolowana scena akceptacyjna SP/MP. Nie czyta i nie zapisuje sesji użytkownika.
import { createWorld } from '../src/sim/mapgen';
import { createSettlement, makeBuilding, spawnUnit } from '../src/sim/build';
import { prime } from '../src/sim/sim';
import { T } from '../src/content/terrain';
import { fxQueue, newId, rebuildIndex } from '../src/sim/world';
import type { Site } from '../src/sim/types';
import { coreMachine } from '../src/sim/supply-rules';

export function supplyFixture() {
  const s=createWorld(777,.85,{names:['A','B'],aiCount:5});
  const dwarf=s.factions.find(f=>f.defId==='dwarves')!.id;
  s.units=[];s.buildings=[];s.settlements=[];s.sites=[];s.events=[];
  s.map.terrain.fill(T.MEADOW);s.map.elev.fill(.9);s.map.creep.fill(-1);s.map.owner.fill(-1);s.map.cut.fill(0);
  for(const p of Object.values(s.multiplayer!.players))p.explored.fill(1);
  const a=createSettlement(s,0,20,20,true), b=createSettlement(s,4,80,75,true);
  createSettlement(s,dwarf,70,20,true);
  const site:Site={id:newId(s),type:'amber_nest',x:30,y:20,visited:false,data:{ls:1,n:0},hp:0,hold:{f:0,held:true,p:1,by:-1,quiet:false}};
  s.sites.push(site);
  const workshop=makeBuilding(s,'siegeworks',0,a.id,22,20,1);workshop.workers=2;s.buildings.push(workshop);
  // machina z rdzeniem tego świata: katapulta w światach z żelazem (sim/siege), dawniej Róg Echa
  const machine=spawnUnit(s,coreMachine(s),0,23.5,20.5);
  for(const f of s.factions){f.res={food:1000,mat:1000,ess:1000};if(f.ai){f.ai.thinkAt=1e9;f.ai.attackAt=1e9;}}
  rebuildIndex(s);prime(s);fxQueue.length=0;
  return {s,a,b,site,dwarf,workshop,machine};
}
