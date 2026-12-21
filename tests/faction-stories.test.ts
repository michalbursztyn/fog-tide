import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/sim/types';
import { FACTIONS } from '../src/content/factions';
import { BUILDINGS } from '../src/content/buildings';
import { B } from '../src/content/biomes';
import { UNITS } from '../src/content/units';
import { applyAction } from '../server/actions';
import { newKnowledge,project,delta } from '../server/view';
import { createWorld,SAVE_VERSION } from '../src/sim/mapgen';
import { createSettlement,makeBuilding,spawnUnit } from '../src/sim/build';
import { prime,tick } from '../src/sim/sim';
import { actContact,contactError } from '../src/sim/factions/contacts';
import { factionStoriesTick } from '../src/sim/factions/stories';
import { recordForestCut } from '../src/sim/factions/forestLaw';
import { worldRole } from '../src/sim/factions/roles';
import { factionRelation } from '../src/sim/factions/relations';
import { factionBuilding } from '../src/sim/factions/buildings';
import { derived,flooded,fxQueue,gateOpen,rebuildIndex,recomputeAnchor } from '../src/sim/world';
import { withPlayer } from '../src/sim/player';
import { updateVision } from '../src/sim/vision';
import { ritualsTick } from '../src/sim/rituals';
import { migrate } from '../src/sim/save';
import { orderUnit,surrender } from '../src/sim/units';
import { updateEconomy } from '../src/sim/economy';

const context=()=>({offers:[],nextOffer:1});
function realm() {
  const s=createWorld(777,.85,{names:['Ala','Bartek'],aiCount:5});
  s.map.terrain.fill(2);s.map.elev.fill(.8);s.map.habitat!.fill(-1);s.map.creep.fill(-1);
  s.units=[];s.buildings=[];s.settlements=[];s.sites=[];s.events=[];s.rituals=[];
  s.factionStories={guides:[],pilgrimages:[],nests:[]};
  const ids=Object.fromEntries(s.factions.map(f=>[f.defId,f.id]));
  const a=createSettlement(s,0,18,45,true),b=createSettlement(s,4,86,45,true);
  createSettlement(s,ids.elves,45,24,true);createSettlement(s,ids.glass,55,70,true);createSettlement(s,ids.spore,49,45,true);
  for(const f of s.factions){f.res={food:2000,mat:2000,ess:500};if(f.ai)f.ai.thinkAt=1e8;}
  for(const p of Object.values(s.multiplayer!.players))p.explored.fill(1);
  Object.assign(s.flags,{nextCalm:1e9,nextGlassRain:1e9,nextCaravan:1e9,nextEclipse:1e9,caravanNext:1e9,shellbackNext:1e9,pilgrimsAt:-1});
  prime(s);fxQueue.length=0;
  return {s,a,b,elf:ids.elves,glass:ids.glass,spore:ids.spore};
}

test('pięć społeczności: Elfy mają stały własny bór, a czterej gracze zachowują Ludzi i indeksy',()=>{
  for(const seed of [4,123,777,4242])for(const names of [undefined,['A','B','C','D']]) {
    const s=createWorld(seed,.85,names?{names,aiCount:5}:undefined);
    assert.deepEqual(s.factions.filter(f=>f.ai).map(f=>f.defId),['spore','glass','orcs','dwarves','elves']);
    if(names)assert.deepEqual(s.multiplayer!.humans,[0,4,5,6]);
    const elf=s.factions.find(f=>f.defId==='elves')!,home=s.settlements.find(st=>st.faction===elf.id)!;
    assert.equal(s.map.habitat![home.y*s.map.w+home.x],B.ELDERWOOD);
    assert.ok(s.map.habitat!.filter(b=>b===B.ELDERWOOD).length>60);
    assert.ok(s.map.terrain.some((t,i)=>t===3&&s.map.habitat![i]===B.ELDERWOOD));
    assert.ok(s.factionStories!.nests.length>=2);
    assert.ok(s.factionStories!.nests.every(n=>s.buildings.some(b=>b.id===n.id&&b.type==='spore_nest')));
  }
});

test('Elfy: osobne prawo przejścia, fizyczny sterowalny przewodnik, zwiad i koniec umowy po zapisie',()=>{
  const {s,elf}=realm();
  assert.equal(factionRelation(s,0,elf),'neutral');assert.equal(gateOpen(s,0,elf),false);
  assert.equal(actContact(s,elf,'passage'),null);assert.equal(gateOpen(s,0,elf),true);assert.equal(gateOpen(s,4,elf),false);
  assert.equal(actContact(s,elf,'guide'),null);
  const g=s.factionStories!.guides[0],u=s.units.find(u=>u.id===g.unitId)!;
  assert.equal(u.faction,0);assert.equal(u.type,'elf_guide');assert.equal(UNITS[u.type].style,'elf');
  assert.ok(contactError(s,elf,'guide')?.includes('już'));
  const x=u.x;orderUnit(s,u,{kind:'move',x:x+9,y:u.y});
  for(let i=0;i<40;i++){tick(s);fxQueue.length=0;}
  assert.ok(u.x>x+5,'przewodnik wykonuje zwykły rozkaz ruchu');
  s.map.explored.fill(0);s.multiplayer!.players[0].explored=s.map.explored;updateVision(s);
  assert.equal(derived(s).visions[0][Math.floor(u.y)*s.map.w+Math.floor(u.x+8)],1);
  const loaded=migrate(JSON.parse(JSON.stringify(s)));assert.equal(loaded.factionStories!.guides[0].unitId,u.id);
  loaded.time=g.until+1;factionStoriesTick(loaded);
  assert.equal(loaded.factionStories!.guides.length,0);assert.ok(!loaded.units.some(o=>o.id===u.id));
});

test('prawo boru: jawny sprawca, 45 sekund ostrzeżenia, wojna i zerwanie tylko jego umowy',()=>{
  const {s,elf}=realm();actContact(s,elf,'passage');withPlayer(s,4,()=>actContact(s,elf,'passage'));
  const tile=24*s.map.w+46;s.map.habitat![tile]=B.ELDERWOOD;
  s.time=20;recordForestCut(s,4,tile,.1);
  assert.equal(s.factions[elf].flags['forestWarn.4'],65);assert.equal(s.factions[elf].flags['forestWarn.0'],undefined);
  s.time=64;recordForestCut(s,4,tile,.1);assert.equal(factionRelation(s,4,elf),'alliance');
  s.time=66;recordForestCut(s,4,tile,.1);assert.equal(factionRelation(s,4,elf),'war');
  assert.equal(factionRelation(s,0,elf),'alliance');assert.equal(gateOpen(s,4,elf),false);
  assert.ok(s.log.filter(l=>/wyrąb|wyrębu/.test(l.text)).every(l=>l.audience?.includes(4)));
  withPlayer(s,4,()=>assert.equal(actContact(s,elf,'atonement'),null));
  assert.equal(factionRelation(s,4,elf),'neutral');assert.equal(s.factions[elf].flags['forestWarn.4'],undefined);
});

test('rzeczywista praca drwali uruchamia prawo boru; zablokowane wyjście nie pobiera kosztu przewodnika',()=>{
  const {s,a,elf}=realm();
  const lumber=makeBuilding(s,'lumber',0,a.id,44,25,1);s.buildings.push(lumber);a.pop=20;
  for(let y=23;y<=27;y++)for(let x=42;x<=46;x++){const i=y*s.map.w+x;s.map.terrain[i]=3;s.map.habitat![i]=B.ELDERWOOD;}
  rebuildIndex(s);updateEconomy(s,1);
  assert.ok(s.map.cut.some(v=>v>0),'drwale faktycznie przerzedzili las');
  assert.equal(s.factions[elf].flags['forestWarn.0'],45);
  assert.equal(actContact(s,elf,'passage'),null);
  const home=s.settlements.find(st=>st.faction===elf)!;
  for(let y=home.y-1;y<=home.y+7;y++)for(let x=home.x-4;x<=home.x+4;x++)s.map.terrain[y*s.map.w+x]=5;
  prime(s);const before={...s.factions[0].res};
  assert.match(actContact(s,elf,'guide')!,/zablokowane/);assert.deepEqual(s.factions[0].res,before);
});

test('serwer odrzuca nieodkryte kontakty, obce akcje, cudzy cel, duplikaty i utrzymuje prywatność umów',()=>{
  const {s,a,b,elf,glass}=realm();const c=context();
  s.multiplayer!.players[0].explored.fill(0);const before={...s.factions[0].res};
  assert.throws(()=>applyAction(s,0,{kind:'contact',faction:elf,action:'passage'},c),/odkryj/);
  assert.deepEqual(s.factions[0].res,before);s.multiplayer!.players[0].explored.fill(1);
  applyAction(s,0,{kind:'contact',faction:elf,action:'passage'},c);
  applyAction(s,0,{kind:'contact',faction:elf,action:'guide'},c);
  applyAction(s,0,{kind:'contact',faction:glass,action:'pilgrim_pact'},c);
  const paid={...s.factions[0].res};
  assert.throws(()=>applyAction(s,0,{kind:'contact',faction:elf,action:'pilgrimage',settlementId:a.id},c),/nie oferuje/);
  assert.throws(()=>applyAction(s,0,{kind:'contact',faction:glass,action:'pilgrimage',settlementId:b.id},c),/własną osadę/);
  assert.throws(()=>applyAction(s,0,{kind:'contact',faction:elf,action:'passage'},c),/obowiązuje/);
  assert.deepEqual(s.factions[0].res,paid);
  applyAction(s,0,{kind:'contact',faction:glass,action:'pilgrimage',settlementId:a.id},c);
  const k=newKnowledge(s),own=project(s,0,k,c),other=project(s,4,newKnowledge(s),c);
  assert.equal(own.factionStories!.guides.length,1);assert.equal(own.factionStories!.pilgrimages.length,1);
  assert.equal(other.factionStories!.guides.length,0);assert.equal(other.factionStories!.pilgrimages.length,0);
  assert.deepEqual(own.factionStories!.nests,[]);assert.deepEqual(other.factionStories!.nests,[]);
  assert.equal(other.factions[elf].flags['passage.0'],undefined);
  s.factionStories!.pilgrimages[0].status='ritual';
  const after=project(s,0,k,c);assert.equal((delta(own,after).factionStories as GameState['factionStories'])?.pilgrimages[0].status,'ritual');
  assert.equal(other.factions[glass].flags['pilgrimPact.0'],undefined);
});

test('pielgrzymka: prawdziwy marsz, trzydziestosekundowy obrzęd, faktyczna ochrona przed mgłą i wygaśnięcie',()=>{
  const {s,a,glass}=realm();actContact(s,glass,'pilgrim_pact');actContact(s,glass,'pilgrimage',a.id);
  const p=s.factionStories!.pilgrimages[0],u=s.units.find(u=>u.id===p.unitId)!,x=u.x;
  for(let i=0;i<40;i++){tick(s);fxQueue.length=0;}assert.ok(u.x<x-2,'pochód maszeruje przez zwykły ruch');
  for(let i=0;i<1100&&p.status!=='completed';i++){tick(s);fxQueue.length=0;}
  assert.equal(p.status,'completed');assert.equal(s.rituals!.filter(r=>r.kind==='sanctuary').length,1);
  const zone=s.rituals!.find(r=>r.kind==='sanctuary')!;assert.ok(zone.until-s.time>179);
  const tile=a.y*s.map.w+a.x;s.map.elev[tile]=.3;s.tide.level=.5;recomputeAnchor(s);
  assert.equal(flooded(s,a.x,a.y),false,'obrzęd naprawdę usuwa zalanie');
  factionStoriesTick(s);assert.equal(s.rituals!.filter(r=>r.kind==='sanctuary').length,1,'bez ponownej nagrody');
  s.time=zone.until+1;ritualsTick(s);recomputeAnchor(s);assert.equal(flooded(s,a.x,a.y),true,'ochrona naprawdę wygasa');
});

test('utrata pielgrzymów, celu, zerwanie umowy i niedotarcie nie przyznają obrzędu',()=>{
  for(const cause of ['death','capture','war','timeout','during-ritual']) {
    const {s,a,glass}=realm();actContact(s,glass,'pilgrim_pact');actContact(s,glass,'pilgrimage',a.id);
    const p=s.factionStories!.pilgrimages[0],u=s.units.find(u=>u.id===p.unitId)!;
    if(cause==='death')u.hp=0;
    if(cause==='capture')a.faction=4;
    if(cause==='war')applyAction(s,0,{kind:'diplo',faction:glass,action:'war'},context());
    if(cause==='timeout')s.time=601;
    if(cause==='during-ritual'){u.x=a.x;u.y=a.y;factionStoriesTick(s);assert.equal(p.status,'ritual');u.hp=0;s.time+=31;}
    factionStoriesTick(s);assert.equal(p.status,'lost',cause);assert.ok(!s.rituals?.some(r=>r.kind==='sanctuary'));
  }
});

test('zapis odtwarza czynną pielgrzymkę; ważne zaproszenie działa po wygaśnięciu umowy',()=>{
  const {s,a,glass}=realm();actContact(s,glass,'pilgrim_pact');s.time=599;
  assert.equal(actContact(s,glass,'pilgrimage',a.id),null);
  const copy=migrate(JSON.parse(JSON.stringify(s)));prime(copy);copy.time=601;
  const p=copy.factionStories!.pilgrimages[0],u=copy.units.find(u=>u.id===p.unitId)!;
  u.x=a.x+.5;u.y=a.y+2;factionStoriesTick(copy);assert.equal(p.status,'ritual');
  copy.time=632;factionStoriesTick(copy);assert.equal(p.status,'completed');
  assert.ok(copy.rituals!.some(r=>r.kind==='sanctuary'&&r.faction===0));
});

test('Grzybnia: symbioza wymaga Pieśni, wymiana pobiera własne zapasy i nie daje się powielić',()=>{
  const {s,spore}=realm();assert.match(contactError(s,spore,'spore_pact')!,/Pieśń/);
  s.factions[0].flags.sporesong=1;assert.equal(actContact(s,spore,'spore_pact'),null);
  const own=s.factions[0].res.ess,stock=s.factions[spore].res.ess;
  assert.equal(actContact(s,spore,'spore_exchange'),null);
  assert.equal(s.factions[0].res.ess,own+20);assert.equal(s.factions[spore].res.ess,stock-20);
  const paid={...s.factions[0].res};assert.ok(actContact(s,spore,'spore_exchange'));assert.deepEqual(s.factions[0].res,paid);
  assert.equal(factionRelation(s,0,spore),'alliance');assert.equal(factionRelation(s,4,spore),'war');
});

test('niszczalne ognisko: ograniczony rozrost i obrońcy, walka wygasza źródło bez odrastania',()=>{
  const {s,spore}=realm(),home=s.settlements.find(st=>st.faction===spore)!;
  const nest=makeBuilding(s,'spore_nest',spore,home.id,53,45,1);s.buildings.push(nest);
  s.factionStories!.nests.push({id:nest.id,faction:spore,x:53,y:45,exhausted:false,nextSpawn:90});
  prime(s);s.time=100;factionStoriesTick(s);
  assert.ok(s.map.creep.some(f=>f===spore));assert.ok(s.units.some(u=>u.type==='sporeling'));
  for(let i=0;i<s.map.creep.length;i++)if(s.map.creep[i]===spore)assert.ok(Math.hypot(i%s.map.w-53,Math.floor(i/s.map.w)-45)<=3);
  for(let k=0;k<6;k++){const u=spawnUnit(s,'warden',0,55+k*.15,45);u.hp=1000;orderUnit(s,u,{kind:'attack',targetId:nest.id});}
  rebuildIndex(s);for(let i=0;i<400&&!s.factionStories!.nests[0].exhausted;i++){tick(s);fxQueue.length=0;}
  assert.equal(s.factionStories!.nests[0].exhausted,true);
  assert.ok(!s.map.creep.some(f=>f===spore));
  const count=s.units.filter(u=>u.faction===spore).length;s.time+=1000;factionStoriesTick(s);
  assert.equal(s.units.filter(u=>u.faction===spore).length,count);assert.equal(s.factions[spore].flags.nestsAlive,0);
  const captured=makeBuilding(s,'spore_nest',0,home.id,53,45,1);s.buildings.push(captured);
  s.factionStories!.nests.push({id:captured.id,faction:spore,x:53,y:45,exhausted:false,nextSpawn:s.time+90});
  factionStoriesTick(s);assert.ok(!s.buildings.some(b=>b.id===captured.id),'przejęte źródło wygasa i znika zamiast udawać czynną budowlę');
});

test('ostrzeżenie o ognisku nie ujawnia pozycji źródła poza odkrytą mapą gracza',()=>{
  const {s,spore}=realm(),home=s.settlements.find(st=>st.faction===spore)!;
  const nest=makeBuilding(s,'spore_nest',spore,home.id,53,45,1);s.buildings.push(nest);
  s.factionStories!.nests.push({id:nest.id,faction:spore,x:53,y:45,exhausted:false,nextSpawn:90});
  spawnUnit(s,'ram',0,57.8,45);s.multiplayer!.players[0].explored.fill(0);
  factionStoriesTick(s);assert.equal(s.factions[0].flags[`nestWarning.${nest.id}`],undefined);
  assert.ok(!s.log.some(l=>l.x===53&&l.y===45&&l.audience?.includes(0)));
  s.multiplayer!.players[0].explored[45*s.map.w+53]=1;
  factionStoriesTick(s);assert.equal(s.factions[0].flags[`nestWarning.${nest.id}`],1);
});

test('katalogi wszystkich SI są niezależne od parametrów Ludzi; dawne światy nie dostają nowych zachowań',()=>{
  const {s,elf,glass,spore}=realm();const old=BUILDINGS.barracks.hp;
  try {BUILDINGS.barracks.hp=999999;for(const f of [elf,glass,spore])assert.notEqual(factionBuilding(s,f,'barracks').hp,999999);}
  finally {BUILDINGS.barracks.hp=old;}
  const legacy=JSON.parse(JSON.stringify(s));delete legacy.flags.factionStories;delete legacy.factionStories;
  legacy.factions=legacy.factions.filter((f:{defId:string})=>f.defId!=='elves');
  const names=legacy.factions.map((f:{name:string})=>f.name),terrain=[...legacy.map.terrain];legacy.version=7;migrate(legacy);
  assert.equal(legacy.version,SAVE_VERSION);assert.deepEqual(legacy.factions.map((f:{name:string})=>f.name),names);
  assert.deepEqual(legacy.map.terrain,terrain);assert.equal(worldRole(legacy,glass),undefined);assert.equal(worldRole(legacy,spore),undefined);
  factionStoriesTick(legacy);assert.equal(legacy.factionStories,undefined);
  assert.ok(FACTIONS.elves.ai?.mode==='warden');
});

test('chwilowa symbioza z agresywną Grzybnią nie kończy partii po odejściu ostatniego ludzkiego rywala',()=>{
  const {s,spore}=realm();
  for(const f of s.factions)if(f.ai&&f.id!==spore){f.alive=false;f.ai=null;}
  s.factions[0].flags.sporesong=1;assert.equal(actContact(s,spore,'spore_pact'),null);
  surrender(s,4);assert.equal(s.multiplayer!.winner,undefined,'czasowy pakt nie jest pokonaniem wrogiej cywilizacji');
  surrender(s,spore);assert.equal(s.multiplayer!.winner,0);
});
