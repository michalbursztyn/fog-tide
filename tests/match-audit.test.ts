import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { derived, fxQueue } from '../src/sim/world';
import { updateEconomy } from '../src/sim/economy';
import { captureSettlement } from '../src/sim/units';
import { recordRosterAudit, recordMineAudit } from '../src/sim/match-audit';
import { migrate } from '../src/sim/save';
import { finishMatch } from '../src/sim/player';
import { newKnowledge, project } from '../server/view';
import { summaryText } from '../src/sim/summary';
import { minesFixture } from '../scripts/mines-fixture';
import { minesTick } from '../src/sim/mines';
import { makeBuilding } from '../src/sim/build';

test('dokładny pomiar głodu i przepływów zaczyna się przy aktualizacji, odczyt dt=0 go nie zwiększa',()=>{
  const s=createWorld(777,.85,{names:['A','B'],aiCount:0});prime(s);
  if(s.chronicle)delete s.chronicle.audit;s.time=120;
  s.buildings=s.buildings.filter(b=>b.faction!==0||b.type==='hearth');
  const st=s.settlements.find(st=>st.faction===0)!;st.pop=30;s.factions[0].res.food=0;
  updateEconomy(s,1);s.time++;updateEconomy(s,1);
  const a=s.chronicle!.audit!.factions[0], food=derived(s).food[0];
  assert.equal(a.since,119);assert.equal(a.seconds,2);assert.equal(a.starving,2);assert.equal(a.deficit,2);
  assert.ok(Math.abs(a.lostPopulation-.1)<1e-8);assert.equal(a.foodMin,0);
  assert.ok(a.produced>0);assert.ok(a.population>a.produced);
  const before=JSON.stringify(a);updateEconomy(s,0);assert.equal(JSON.stringify(a),before);
  assert.ok(food.population>0);assert.match(summaryText(s,'MP'),/Głód: 2.00 s/);
});

test('przejęcie zapisuje bilans przed i pierwszy zaobserwowany po, z trwałością po wczytaniu',()=>{
  const s=createWorld(777,.85,{names:['A','B'],aiCount:5});prime(s);updateEconomy(s,1);
  const st=s.settlements.find(st=>s.factions[st.faction].defId==='elves')!;
  const before=derived(s).rates[0].food;
  s.time=121;captureSettlement(s,st,0);
  const c=s.chronicle!.audit!.factions[0].captures.at(-1)!;
  assert.equal(c.before,before);assert.equal(c.after,undefined);assert.equal(c.pop,st.pop);
  updateEconomy(s,1);assert.equal(c.after,derived(s).rates[0].food);assert.equal(c.afterAt,121);
  const restored=migrate(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(restored.chronicle!.audit,s.chronicle!.audit);
  assert.match(summaryText(restored,'MP'),/bilans przed.*po.*2:01/);
});

test('kopalnia mierzy faktyczny przyrost żelaza i rozróżnia postój bez pracowników od pracy',()=>{
  const {s,townA,depositA}=minesFixture();s.units=[];
  const mineA=makeBuilding(s,'mine',0,townA.id,depositA.x,depositA.y,1);s.buildings.push(mineA);mineA.workers=2;
  const before=s.factions[0].res.iron??0;minesTick(s);
  const a=s.chronicle!.audit!.factions[0];
  assert.equal(a.ironMined,(s.factions[0].res.iron??0)-before);assert.ok(a.ironMined>0);
  assert.equal(a.mineSeconds.working,1);
  mineA.workers=0;minesTick(s);assert.equal(a.mineSeconds.staff,1);
});

test('dodatkowe pomiary nie wyciekają aktywnemu graczowi ani rywalowi po jego porażce',()=>{
  const s=createWorld(777,.85,{names:['A','B'],aiCount:0});prime(s);updateEconomy(s,1);
  recordMineAudit(s,0,null,123);recordMineAudit(s,4,'staff',0);
  const context={offers:[],nextOffer:1};
  assert.equal(project(s,4,newKnowledge(s),context).chronicle,undefined);
  s.multiplayer!.players[4].outcome={win:false,reason:'test'};
  const view=project(s,4,newKnowledge(s),context);
  assert.deepEqual(Object.keys(view.chronicle!.audit!.factions),['0']);
  assert.equal(view.chronicle!.audit!.factions[0].ironMined,0);
  view.chronicle!.audit!.factions[0].mineSeconds.staff=999;
  assert.notEqual(s.chronicle!.audit!.factions[4].mineSeconds.staff,999);
  finishMatch(s,0,'test');assert.equal(project(s,0,newKnowledge(s),context).chronicle!.audit!.factions[0].ironMined,123);
});

test('szczyty składu i limity są jawnie próbkowane, a starszy zapis nie dostaje fikcyjnej historii',()=>{
  const s=createWorld(777,.85,{names:['A','B'],aiCount:0});
  if(s.chronicle)delete s.chronicle.audit;
  assert.match(summaryText(s,'MP'),/brak danych historycznych/);
  recordRosterAudit(s,0,{rider:4,catapult:2});s.time=60;recordRosterAudit(s,0,{rider:2,catapult:3});
  const a=s.chronicle!.audit!.factions[0];
  assert.deepEqual(a.rosterPeaks.rider,{v:4,t:0});assert.deepEqual(a.rosterPeaks.catapult,{v:3,t:60});
  assert.equal(a.samples,2);assert.match(summaryText(s,'MP'),/Chwila próbki nie jest dokładnym czasem rekrutacji/);
  prime(s);for(let i=0;i<30;i++){tick(s);fxQueue.length=0;}
  assert.ok(s.time>60);
});
