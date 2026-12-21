import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { createSettlement, makeBuilding, spawnUnit, foundError } from '../src/sim/build';
import { prime } from '../src/sim/sim';
import { AMBER } from '../src/content/supply';
import { declareWar } from '../src/sim/diplomacy';
import { canReach } from '../src/sim/regions';
import { supplyFixture as fixture } from '../scripts/supply-fixture';
import { amberStock, coreMachine, coreSiege } from '../src/sim/supply-rules';
import { amberTradeError, coreError, extractionError, fitAmberCore, orderAmberTrade, orderExtraction, supplyTick } from '../src/sim/supply';
import { damage, updateUnits } from '../src/sim/units';
import { derived, fxQueue, newId, rebuildIndex } from '../src/sim/world';
import { updateVision } from '../src/sim/vision';
import { updateEconomy } from '../src/sim/economy';
import { applyAction } from '../server/actions';
import { newKnowledge, project } from '../server/view';
import { migrate } from '../src/sim/save';
import { contactsTick } from '../src/sim/factions/contacts';
import { wildlifeTick } from '../src/sim/wildlife/index';
import { queueEvent, resolveEvent } from '../src/sim/events';
import { commandCap, commandUsed } from '../src/sim/specs';
import { buildingYield } from '../src/sim/economy';
import { realm } from '../scripts/recruit-fixture';
import type { GameState, Site } from '../src/sim/types';

function run(s:GameState,sec:number){
  for(let k=0;k<sec*10;k++){s.time=+(s.time+.1).toFixed(2);updateUnits(s,.1);if(k%10===9){supplyTick(s);contactsTick(s);}fxQueue.length=0;}
}
const context=()=>({offers:[],nextOffer:1});

test('nowe mapy: każdy z dwóch graczy ma osiągalne gniazdo w swoim sąsiedztwie',()=>{
  for(const seed of [13,77,123,777,1201,2026,9001,49152]){
    const s=createWorld(seed,.85,{names:['A','B'],aiCount:5});prime(s);
    for(const actor of s.multiplayer!.humans){
      const home=s.settlements.find(st=>st.faction===actor&&st.isCapital)!;
      const sources=s.sites.filter(site=>site.type==='amber_nest'&&Math.hypot(site.x-home.x,site.y-home.y)<=40);
      assert.ok(sources.some(site=>canReach(s,actor,false,site.x,site.y,home.x,home.y+1)),`mapa ${seed}, gracz ${actor}: brak osiągalnego źródła w 40 polach`);
    }
  }
});

test('dostawa kupiecka przepada po wojnie, a czekający ładunek ma ograniczony czas',()=>{
  const {s,a,site,dwarf}=fixture();s.factions[dwarf].flags['charter.0']=1000;
  assert.equal(orderAmberTrade(s,0,dwarf,a.id),null);
  assert.equal(declareWar(s,dwarf).ok,true);supplyTick(s);
  assert.equal(s.deliveries![0].status,'lost');assert.equal(amberStock(s,0),0);
  assert.equal(orderExtraction(s,0,site.id,a.id),null);
  s.time=AMBER.transportTimeout+1;supplyTick(s);
  assert.equal(s.deliveries![1].status,'lost');assert.equal(amberStock(s,0),0);
});

test('bursztyn: wydobycie, rzeczywisty przejazd i jedna wypłata dopiero po dostawie',()=>{
  const {s,a,site}=fixture();
  const food=s.factions[0].res.food;
  assert.equal(orderExtraction(s,0,site.id,a.id),null);
  assert.equal(s.factions[0].res.food,food-AMBER.extractionCost.food);
  assert.ok(orderExtraction(s,0,site.id,a.id));
  assert.equal(s.factions[0].res.food,food-AMBER.extractionCost.food,'powtórka niczego nie pobiera');
  run(s,74);assert.equal(amberStock(s,0),0);assert.equal(s.deliveries![0].status,'preparing');
  run(s,2);assert.equal(s.deliveries![0].status,'travelling');assert.equal(amberStock(s,0),0);
  assert.ok(s.units.some(u=>u.type==='supply_cart'&&u.hp>0));
  run(s,35);assert.equal(s.deliveries![0].status,'delivered');assert.equal(amberStock(s,0),2);
  supplyTick(s);contactsTick(s);assert.equal(amberStock(s,0),2);
});

test('wydobycie: wróg wstrzymuje pracę, przejęcie przerywa, wywieziony ładunek jedzie dalej',()=>{
  const {s,a,site}=fixture();orderExtraction(s,0,site.id,a.id);
  site.hold!.quiet=true;run(s,20);assert.equal(s.deliveries![0].readyAt,95);
  site.hold!.quiet=false;run(s,30);site.hold!.f=4;supplyTick(s);
  assert.equal(s.deliveries![0].status,'lost');assert.equal(amberStock(s,0),0);
  site.hold!.f=0;s.time=200;assert.equal(orderExtraction(s,0,site.id,a.id),null);
  run(s,76);site.hold!.f=4;run(s,35);
  assert.equal(s.deliveries![1].status,'delivered','po załadunku liczy się wóz i cel, nie dawne źródło');
});

test('transport: zniszczenie wozu i utrata celu nie wypłacają ładunku',()=>{
  for(const loss of ['cart','town']){
    const {s,a,site}=fixture();orderExtraction(s,0,site.id,a.id);run(s,76);
    const d=s.deliveries![0],u=s.units.find(u=>u.id===d.unitId)!;
    if(loss==='cart')damage(s,null,4,u,1e6);else a.faction=4;
    supplyTick(s);assert.equal(d.status,'lost');assert.equal(amberStock(s,0),0);
  }
});

test('magazyn: rezerwacje jadących i wydobywanych partii nie pozwalają przekroczyć pojemności',()=>{
  const {s,a,site,dwarf}=fixture();s.factions[0].flags.amberStock=4;
  assert.equal(orderExtraction(s,0,site.id,a.id),null);
  s.factions[dwarf].flags['charter.0']=1000;
  assert.match(amberTradeError(s,0,dwarf,a.id)!,/Magazyn/);
  run(s,110);assert.equal(amberStock(s,0),6);
  assert.match(extractionError(s,0,site.id,a.id)!,/Magazyn/);
});

test('Krasnoludy: alternatywna dostawa z przymierzem, kosztem, odstępem i fizycznym wozem',()=>{
  const {s,a,dwarf}=fixture();
  assert.ok(amberTradeError(s,0,dwarf,a.id));
  s.factions[dwarf].flags['charter.0']=1000;
  const mat=s.factions[0].res.mat;
  assert.equal(orderAmberTrade(s,0,dwarf,a.id),null);
  assert.equal(s.factions[0].res.mat,mat-AMBER.merchantCost.mat);
  assert.equal(amberStock(s,0),0);
  const d=s.deliveries![0];assert.ok(s.units.some(u=>u.id===d.unitId&&u.faction===dwarf));
  assert.ok(orderAmberTrade(s,0,dwarf,a.id));
  run(s,80);assert.equal(d.status,'delivered');assert.equal(amberStock(s,0),2);
  assert.match(amberTradeError(s,0,dwarf,a.id)!,/następną partię/);
});

test('rdzeń: własna machina przy obsadzonym warsztacie, koszt tylko raz, bez uzdrowienia',()=>{
  const {s,machine,workshop}=fixture();s.factions[0].flags.amberStock=4;
  machine.hp=17;workshop.workers=0;assert.ok(coreError(s,0,machine.id));
  workshop.workers=2;assert.equal(fitAmberCore(s,0,machine.id),null);
  assert.equal(machine.hp,17);assert.equal(machine.amberCore,true);assert.equal(amberStock(s,0),2);
  const before={...s.factions[0].res};assert.ok(fitAmberCore(s,0,machine.id));
  assert.deepEqual(s.factions[0].res,before);assert.equal(amberStock(s,0),2);
  assert.ok(fitAmberCore(s,4,machine.id));
});

test('rdzeń: limit aktywnych machin, strata zwalnia miejsce i wymaga nowego rdzenia',()=>{
  const {s,machine}=fixture();s.factions[0].flags.amberStock=6;
  for(let i=0;i<AMBER.coreLimit;i++)spawnUnit(s,coreMachine(s),0,23.5,21.5).amberCore=true;
  assert.match(coreError(s,0,machine.id)!,/najwyżej/);
  const u=s.units.find(u=>u.amberCore)!;damage(s,null,4,u,1e6);
  assert.equal(fitAmberCore(s,0,machine.id),null);assert.equal(amberStock(s,0),4);
});

test('rdzeń: +30% tylko budowlom, bez dodatkowych obrażeń przeciw wojsku',()=>{
  const {s,a,machine}=fixture();
  const wall=makeBuilding(s,'wall',4,a.id,40,40,1);wall.hp=1000;s.buildings.push(wall);rebuildIndex(s);
  damage(s,machine,0,wall,10);const normal=1000-wall.hp;
  wall.hp=1000;machine.amberCore=true;damage(s,machine,0,wall,10);
  assert.ok(Math.abs((1000-wall.hp)/normal-1.3)<1e-9);
  const enemy=spawnUnit(s,'warden',4,40.5,40.5);enemy.hp=1000;
  machine.amberCore=false;damage(s,machine,0,enemy,10);const vsUnit=1000-enemy.hp;
  enemy.hp=1000;machine.amberCore=true;damage(s,machine,0,enemy,10);
  assert.equal(1000-enemy.hp,vsUnit);assert.equal(coreSiege({...machine,type:'warden'}),1);
});

test('serwer: cudzy cel, nieodkryte źródło i sfałszowane identyfikatory nie pobierają zasobów',()=>{
  const {s,a,b,site,machine}=fixture();const before={...s.factions[0].res};
  for(const command of [{kind:'extractAmber',siteId:site.id,settlementId:b.id},{kind:'extractAmber',siteId:NaN,settlementId:a.id},{kind:'fitCore',unitId:machine.id+.5}])
    assert.throws(()=>applyAction(s,0,command,context()));
  s.multiplayer!.players[0].explored.fill(0);
  assert.throws(()=>applyAction(s,0,{kind:'extractAmber',siteId:site.id,settlementId:a.id},context()));
  assert.deepEqual(s.factions[0].res,before);assert.equal(s.deliveries?.length??0,0);
});

test('projekcja: własny zapas i zamówienia, bez cudzych kosztów, źródeł i stanu dostawy',()=>{
  const {s,a,b,site,machine}=fixture();orderExtraction(s,0,site.id,a.id);s.factions[0].flags.amberStock=3;machine.amberCore=true;
  s.multiplayer!.players[4].explored.fill(0);updateVision(s);
  const own=project(s,0,newKnowledge(s),context()),other=project(s,4,newKnowledge(s),context());
  assert.equal(own.flags.strategicSupply,1);assert.equal(own.factions[0].flags.amberStock,3);assert.equal(own.deliveries!.length,1);
  assert.equal(other.factions[4].flags.amberStock,undefined);assert.equal(other.deliveries!.length,0);
  assert.ok(!other.units.some(u=>u.id===machine.id));
  assert.ok(!other.sites.some(x=>x.id===site.id));
  const bSite={...site,id:newId(s),x:b.x-8,y:b.y,hold:{f:4,held:true,p:1,by:-1,quiet:false},data:{ls:1,n:0}};
  s.sites.push(bSite);s.multiplayer!.players[4].explored.fill(1);prime(s);
  assert.equal(applyAction(s,4,{kind:'extractAmber',siteId:bSite.id,settlementId:b.id},context()),'');
  const v=project(s,4,newKnowledge(s),context());assert.equal(v.deliveries!.length,1);assert.equal(v.deliveries![0].customer,0);
});

test('zapis: zachowany ładunek i rdzeń; stary świat nadal ma zwykły dochód z gniazda',()=>{
  const {s,a,site,machine}=fixture();orderExtraction(s,0,site.id,a.id);s.factions[0].flags.amberStock=4;fitAmberCore(s,0,machine.id);run(s,25);
  const back=migrate(JSON.parse(JSON.stringify(s)));prime(back);
  assert.equal(back.units.find(u=>u.id===machine.id)!.amberCore,true);assert.equal(amberStock(back,0),2);assert.equal(back.deliveries![0].readyAt,75);
  run(back,85);assert.equal(amberStock(back,0),4);
  const fresh=fixture();updateEconomy(fresh.s,1);const newRate=derived(fresh.s).rates[0].mat;
  delete fresh.s.flags.strategicSupply;updateEconomy(fresh.s,1);const oldRate=derived(fresh.s).rates[0].mat;
  assert.ok(Math.abs(oldRate-newRate-.13)<1e-9);assert.ok(orderExtraction(fresh.s,0,fresh.site.id,fresh.a.id));
});

test('Psiarnia: legalna osada przy norze nie blokuje oswojonych szczeniąt',()=>{
  const s=createWorld(777,.85,{names:['A','B'],aiCount:5});prime(s);
  const den=s.sites.find(x=>x.type==='hound_den'&&!x.data.mother)!;
  for(const u of s.units)if(u.wild?.home===den.id)u.hp=0;
  den.hold={f:0,p:1,held:true,by:-1,quiet:false};
  const p=[[1,0],[-1,0],[0,1],[0,-1]].find(([dx,dy])=>!foundError(s,0,den.x+dx,den.y+dy))!;
  assert.ok(p);createSettlement(s,0,den.x+p[0],den.y+p[1],false);prime(s);
  wildlifeTick(s);s.time=31;wildlifeTick(s);
  assert.equal(s.units.filter(u=>u.hp>0&&u.type==='dusk_hound'&&u.faction===0).length,1);
});

test('Szczudlarz: pełne dowodzenie nie pozwala odebrać jednostki, miejsce nadal czeka',()=>{
  const {s,a}=fixture();
  while(commandUsed(s,0)<commandCap(s,0))spawnUnit(s,'warden',0,a.x+.5,a.y+.5);
  const site:Site={id:newId(s),type:'glass_snare',x:25,y:30,visited:false,data:{ls:0,cleared:1},hp:0};s.sites.push(site);
  const ev={id:newId(s),eventId:'glass_snare',siteId:site.id,vars:{},faction:0};queueEvent(s,ev);
  assert.equal(resolveEvent(s,ev.id,0),'');assert.equal(site.visited,false);
  const keep=commandUsed(s,0);assert.equal(commandUsed(s,0),keep);
  for(const u of s.units)if(u.type==='warden')u.hp=0;
  s.units=s.units.filter(u=>u.hp>0);
  assert.ok(resolveEvent(s,ev.id,0));assert.ok(s.units.some(u=>u.type==='stilt_strider'&&u.faction===0));
});

test('placówka: osłabiona praca obejmuje Ognisko i Pracownię, w tym jej pobór materiałów',()=>{
  const {s,a}=fixture();
  const hearth=s.buildings.find(b=>b.type==='hearth'&&b.settlementId===a.id)!;
  const converter=makeBuilding(s,'workshop',0,a.id,21,21,1);converter.workers=2;
  const base=buildingYield(s,hearth,0),converted=buildingYield(s,converter,2);
  s.factions[0].flags[`beyond${a.id}`]=0;
  const weaker=buildingYield(s,hearth,0),slow=buildingYield(s,converter,2);
  assert.equal(weaker.mat,base.mat!*.6);assert.equal(weaker.food,base.food!*.6);
  assert.equal(slow.mat,converted.mat!*.6);assert.equal(slow.ess,converted.ess!*.6);
});

test('wiele Pracowni nie przetapia wielokrotnie tego samego zapasu materiałów',()=>{
  const s=realm([16,1],{pop:30,standing:0});
  // Gracz rozebrał produkcję; w każdej osadzie zostawił legalną pojedynczą Pracownię.
  s.buildings=s.buildings.filter(b=>b.type==='hearth'||b.type==='huts');
  for(const st of s.settlements.filter(st=>st.faction===0))s.buildings.push(makeBuilding(s,'workshop',0,st.id,st.x+1,st.y,1));
  s.factions[0].res.mat=1.5;const ess=s.factions[0].res.ess;
  updateEconomy(s,1);
  assert.ok(s.factions[0].res.mat>=0,'nie wolno produkować Esencji na ujemnym rachunku materiałów');
  assert.ok(s.factions[0].res.ess-ess<=1.5*.06/.22,'dostępny zapas jest rezerwowany między osadami');
});
