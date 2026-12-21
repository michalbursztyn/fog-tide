import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import { T } from '../src/content/terrain';
import { makeBuilding } from '../src/sim/build';
import { captureSettlement } from '../src/sim/units';
import { buildingYield, updateEconomy, workMult } from '../src/sim/economy';
import { factionBuilding } from '../src/sim/factions/buildings';
import { derived } from '../src/sim/world';
import { workName, upgradeWork, upgradeWorkError } from '../src/sim/works';
import { migrate } from '../src/sim/save';
import { newKnowledge, project } from '../server/view';
import { workRows, workUpgradeBlock, worksBlock } from '../src/ui/works';

const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
function fixture(culture='elves') {
  const s=createWorld(777,.85,{names:['A','B'],aiCount:5});prime(s);
  const faction=s.factions.find(f=>f.defId===culture)!;
  const st=s.settlements.find(st=>st.faction===faction.id)!;
  const farm=s.buildings.find(b=>b.settlementId===st.id&&b.type==='farm')!;
  farm.progress=1;farm.workers=2;st.unrestUntil=0;
  s.map.terrain[farm.y*s.map.w+farm.x]=T.FOREST;s.map.elev[farm.y*s.map.w+farm.x]=1;
  prime(s);return {s,faction,st,farm};
}

test('zdobyty ogród Elfów zachowuje produkcję leśną, nazwę, obsadę i wytrzymałość',()=>{
  const {s,st,farm}=fixture();const before=buildingYield(s,farm,2).food!;
  assert.ok(before>0);captureSettlement(s,st,0);
  assert.equal(farm.origin,'elves');assert.equal(farm.faction,0);
  close(buildingYield(s,farm,2).food!,before*.6);
  assert.equal(factionBuilding(s,0,'farm',farm.origin).hp,85);
  assert.match(workName(s,farm),/Ogrody Podszytu/);
  assert.doesNotMatch(workRows(s,farm),/1 z 3/);
  assert.equal(workUpgradeBlock(s,farm),'');
  const icons:{type:string;origin?:string}[]=[];
  const html=worksBlock(s,st,{work:(type,_tier,origin)=>{icons.push({type,origin});return '';}});
  assert.ok(icons.some(x=>x.type==='farm'&&x.origin==='elves'));
  assert.match(html,/Przejęta budowla zachowuje własne działanie/);
  captureSettlement(s,st,4);assert.equal(farm.origin,'elves');
  st.unrestUntil=0;close(buildingYield(s,farm,2).food!,before);
  const restored=migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(restored.buildings.find(b=>b.id===farm.id)?.origin,'elves');
});

test('przystosowanie przejętej Grzybni zostaje w budowli bez przyznania zdobywcy badania',()=>{
  const {s,faction,st,farm}=fixture('spore');faction.discoveries.push('symbiosis');
  const before=buildingYield(s,farm,2).food!;assert.ok(before>0);
  captureSettlement(s,st,0);st.unrestUntil=0;
  assert.equal(farm.originAdapted,1);assert.ok(!s.factions[0].discoveries.includes('symbiosis'));
  close(buildingYield(s,farm,2).food!,before);
});

test('żywność podczas niepokoju nie kumuluje kary do 24%, pozostała praca i zaraza zachowują kary',()=>{
  const {s,st,farm}=fixture();captureSettlement(s,st,0);
  s.factions[0].flags[`beyond${st.id}`]=s.time;
  close(workMult(s,farm),.24);close(workMult(s,farm,true),.6);
  s.factions[0].flags.blightUntil=s.time+60;
  close(workMult(s,farm,true),.36);
});

test('przy niedoborze można rozbudować własną produkcję żywności mimo placówki i niepokoju',()=>{
  const s=createWorld(888,.85,{names:['A','B'],aiCount:0});prime(s);
  const st=s.settlements.find(st=>st.faction===0)!;
  const farm=s.buildings.find(b=>b.settlementId===st.id&&b.type==='farm')!;
  const lumber=s.buildings.find(b=>b.settlementId===st.id&&b.type==='lumber')!;
  st.unrestUntil=s.time+180;s.factions[0].flags[`beyond${st.id}`]=s.time;
  s.factions[0].res={food:0,mat:1000,ess:1000};
  assert.equal(upgradeWorkError(s,farm),null);assert.equal(upgradeWork(s,farm),true);
  assert.ok(farm.upgrade);assert.equal(s.factions[0].res.food,0);
  assert.match(upgradeWorkError(s,lumber)!,/ponad władzą/);
  delete farm.upgrade;farm.origin='elves';assert.match(upgradeWorkError(s,farm)!,/Przejęta budowla/);
});

test('priorytet Żywność faktycznie obsadza pola przed zapleczem wojskowym',()=>{
  const s=createWorld(999,.85,{names:['A','B'],aiCount:0});prime(s);
  const st=s.settlements.find(st=>st.faction===0)!;
  const farm=s.buildings.find(b=>b.settlementId===st.id&&b.type==='farm')!;
  const stable=makeBuilding(s,'stables',0,st.id,st.x+2,st.y+1,1);s.buildings.push(stable);
  s.buildings=s.buildings.filter(b=>b.faction!==0||b.type==='hearth'||b===farm||b===stable);
  st.pop=2;st.focus='food';prime(s);updateEconomy(s,1);
  assert.equal(farm.workers,2);assert.equal(stable.workers,0);
});

test('bilans jedzenia uwzględnia wzrost i żywe wojsko oraz odpowiada zmianie zapasu',()=>{
  const s=createWorld(999,.85,{names:['A','B'],aiCount:0});prime(s);
  s.factions[0].res.food=40;const before=s.factions[0].res.food;
  s.settlements.find(st=>st.faction===0)!.pop=5;
  const dead=s.units.find(u=>u.faction===0)!;dead.hp=0;
  updateEconomy(s,1);const f=derived(s).food[0];
  assert.ok(f.growth>0);
  close(f.production-f.population-f.army-f.mounts-f.growth,derived(s).rates[0].food);
  close(derived(s).rates[0].food,s.factions[0].res.food-before);
  const view=project(s,4,newKnowledge(s),{offers:[],nextOffer:1});
  assert.deepEqual(view.network!.food,derived(s).food[4]);
  assert.ok(view.network!.food!.settlements.every(x=>view.settlements.some(st=>st.id===x.id&&st.faction===0)));
  assert.ok(!view.network!.food!.settlements.some(x=>s.settlements.find(st=>st.id===x.id)?.faction===0));
});

test('samowystarczalna leśna osada po zdobyciu nie wywołuje głodu stolicy przez cały niepokój',()=>{
  const {s,faction,st}=fixture();
  const capital=s.settlements.find(x=>x.faction===0)!;capital.pop=6;
  st.pop=30;
  for(let i=0;i<7;i++) {
    const x=st.x-3+i,y=st.y+2;
    if(s.buildings.some(b=>b.x===x&&b.y===y))continue;
    s.map.terrain[y*s.map.w+x]=T.FOREST;s.map.elev[y*s.map.w+x]=1;
    s.buildings.push(makeBuilding(s,'farm',faction.id,st.id,x,y,1));
  }
  for(const b of s.buildings.filter(b=>b.settlementId===st.id&&b.type==='farm')) {
    s.map.terrain[b.y*s.map.w+b.x]=T.FOREST;s.map.elev[b.y*s.map.w+b.x]=1;
  }
  s.units=s.units.filter(u=>u.faction!==0);s.factions[0].res.food=40;
  captureSettlement(s,st,0);s.factions[0].flags[`beyond${st.id}`]=s.time;prime(s);
  for(let i=0;i<200;i++){s.time++;updateEconomy(s,1);assert.ok(s.factions[0].res.food>0,`głód w ${i}`);}
  assert.ok(capital.pop>=6);
});

test('migracja odrzuca nieznane pochodzenie i nie zgaduje pochodzenia dawnych przejęć',()=>{
  const {s,farm}=fixture();farm.origin='unknown';farm.originAdapted=1;
  const restored=migrate(s);assert.equal(farm.origin,undefined);assert.equal(farm.originAdapted,undefined);
  assert.ok(restored.buildings.every(b=>!b.origin));
});

test('wyeliminowany gracz nie zachowuje starego dochodu i bilansu jako bieżących',()=>{
  const s=createWorld(999,.85,{names:['A','B'],aiCount:0});prime(s);updateEconomy(s,1);
  assert.ok(derived(s).rates[0]);assert.ok(derived(s).food[0]);
  s.factions[0].alive=false;updateEconomy(s,1);
  assert.equal(derived(s).rates[0],undefined);assert.equal(derived(s).food[0],undefined);
});
