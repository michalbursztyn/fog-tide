import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { updateVision } from '../src/sim/vision';
import { derived, fxQueue, newId } from '../src/sim/world';
import { withPlayer, exploredFor } from '../src/sim/player';
import { cmdBuild, cmdResearch } from '../src/sim/commands';
import { expireEvents, makeCtx, queueEvent, resolveEvent, worldEvents } from '../src/sim/events';
import { captureSettlement } from '../src/sim/units';
import { updateObjectives } from '../src/sim/objectives';
import { foundError, placementError, spawnUnit, upgradeSettlement } from '../src/sim/build';
import { updateEconomy } from '../src/sim/economy';
import { EVENTS } from '../src/content/events';
import { T } from '../src/content/terrain';
import { applyAction, type ActionContext } from '../server/actions';
import { newKnowledge, project, projectFx, delta } from '../server/view';
import type { GameState } from '../src/sim/types';
const world=(names=['Ala','Bartek'],aiCount=2)=>{const s=createWorld(777,.85,{names,aiCount});prime(s);fxQueue.length=0;return s;};
const context=():ActionContext=>({offers:[],nextOffer:1});

test('2–4 ludzi mają tę samą kulturę, pełne starty i niezależną widoczność',()=>{
  for(const count of [2,3,4])for(const ai of [0,1,2]) {
    const s=world(['Ala','Bartek','Celina','Daniel'].slice(0,count),ai);
    assert.equal(s.multiplayer!.humans.length,count);
    assert.equal(s.factions.filter(f=>f.ai).length,ai);
    for(const f of s.multiplayer!.humans){assert.equal(s.factions[f].defId,'kin');assert.equal(s.factions[f].ai,null);assert.equal(s.units.filter(u=>u.faction===f).length,3);assert.equal(s.settlements.filter(st=>st.faction===f).length,1);assert.equal(s.buildings.filter(b=>b.faction===f).length,3);assert.deepEqual(s.factions[f].res,{food:70,mat:60,ess:0});}
    assert.notDeepEqual(exploredFor(s,0),exploredFor(s,4));
  }
});
test('zapis i kontynuacja wieloosobowego świata odtwarzają symulację',()=>{
  const a=world();for(let i=0;i<2400;i++){tick(a);fxQueue.length=0;}
  const b=JSON.parse(JSON.stringify(a)) as GameState;prime(b);
  for(let i=0;i<1800;i++){tick(a);tick(b);fxQueue.length=0;}
  assert.equal(JSON.stringify(a),JSON.stringify(b));
});
test('wydarzenia oraz ich nagrody należą do wykonawcy, świat nie czeka',()=>{
  const s=world(),site=s.sites.find(x=>x.type==='ruins')!;
  const ev={id:newId(s),eventId:'ruins',siteId:site.id,vars:{},faction:4};queueEvent(s,ev);
  const before={...s.factions[0].res};
  assert.equal(withPlayer(s,0,()=>resolveEvent(s,ev.id,0)),'');tick(s);assert.equal(s.time,.1);
  withPlayer(s,4,()=>resolveEvent(s,ev.id,1));
  assert.deepEqual(s.factions[0].res,before);assert.equal(s.factions[4].flags.visitedSite,1);
  assert.equal(s.events.length,0);
  delete s.flags.retiredCaravans; // harmonogram zachowany dla dawnych światów
  s.flags.nextCaravan=s.time;withPlayer(s,0,()=>worldEvents(s));
  assert.deepEqual(s.events.filter(e=>e.eventId==='caravan').map(e=>e.faction),[0,4]);
});
test('budowa, rozwój, szkolenie, wyrąb i cele są przypisane do gracza',()=>{
  const s=world(),f=4,st=s.settlements.find(st=>st.faction===f)!;
  s.factions[f].res={food:500,mat:1000,ess:500};
  let huts=false,barracks=false;
  for(let y=st.y-4;y<=st.y+4;y++)for(let x=st.x-4;x<=st.x+4;x++){
    if(!huts)huts=withPlayer(s,f,()=>cmdBuild(s,'huts',x,y))===null;
    if(huts&&!barracks)barracks=withPlayer(s,f,()=>cmdBuild(s,'barracks',x,y))===null;
  }
  assert.ok(huts&&barracks);for(const b of s.buildings.filter(b=>b.faction===f))b.progress=1;
  st.pop=22;assert.ok(upgradeSettlement(s,st,'granary'));assert.equal(st.level,1);assert.equal(st.raise?.level,2);
  for(let i=0;i<460;i++){tick(s);fxQueue.length=0;}assert.equal(st.level,2);assert.equal(st.spec,'granary');
  const ctx=context();assert.equal(applyAction(s,f,{kind:'train',id:st.id,type:'warden'},ctx),'');assert.equal(st.queue.length,1);
  withPlayer(s,f,()=>updateObjectives(s));assert.ok(s.multiplayer!.players[f].objectives.includes('huts'));assert.deepEqual(s.multiplayer!.players[0].objectives,[]);
  for(let i=0;i<400;i++){tick(s);fxQueue.length=0;}assert.equal(st.queue.length,0);assert.ok(s.units.filter(u=>u.faction===f).length>=4);
  assert.ok(s.map.cut.some(v=>v>0));
});
test('walidacja odrzuca obce obiekty, ukryte cele i nieprawidłowe dane bez zmian',()=>{
  const s=world(),ctx=context(),enemy=s.units.find(u=>u.faction===4)!,own=s.units.find(u=>u.faction===0)!;
  const requests=[{kind:'stop',units:[enemy.id]},{kind:'stance',units:[enemy.id],stance:'aggressive'},{kind:'move',units:[own.id,enemy.id],x:3,y:3},{kind:'attack',units:[own.id],targetId:enemy.id},{kind:'move',units:[own.id],x:NaN,y:2},{kind:'found',id:own.id,x:own.x,y:own.y},{kind:'train',id:s.settlements.find(st=>st.faction===4)!.id,type:'warden'},{kind:'research',id:'__proto__'},{kind:'build',type:'__proto__',x:1,y:1},{kind:'focus',id:s.settlements[0].id,focus:'constructor'},null,[],{kind:'anything'}];
  for(const request of requests){const before=JSON.stringify(s);assert.throws(()=>applyAction(s,0,request,ctx));assert.equal(JSON.stringify(s),before);}
});
test('widoki usuwają sekrety, obce zasoby, zdarzenia, rozkazy i nieznaną mapę',()=>{
  const s=world(),ctx=context();s.factions[4].flags.secret=123;queueEvent(s,{id:newId(s),eventId:'caravan',siteId:null,vars:{secret:999},faction:4});
  const a=project(s,0,newKnowledge(s),ctx),b=project(s,4,newKnowledge(s),ctx);
  assert.equal(a.seed,0);assert.equal(a.rng,0);assert.equal(a.nextId,0);assert.equal(a.multiplayer,undefined);
  assert.equal(a.events.length,0);assert.equal(b.events.length,1);assert.deepEqual(b.events[0].vars,{});assert.ok(b.events[0].presentation);
  assert.deepEqual(a.factions[4].res,{food:0,mat:0,ess:0});assert.deepEqual(a.factions[4].flags,{});assert.equal(b.factions[0].flags.secret,123);
  assert.ok(a.units.every(u=>u.faction===0));assert.ok(b.units.every(u=>u.faction===0));
  for(let i=0;i<a.map.explored.length;i++)if(!a.map.explored[i]){assert.equal(a.map.terrain[i],0);assert.equal(a.map.elev[i],0);assert.equal(a.map.owner[i],-1);assert.equal(a.network!.anchor[i],0);}
  assert.equal(projectFx(s,0,[{kind:'toast',text:'secret',tone:'info',audience:[4]}]).length,0);
});
test('ostatnio widziany teren nie ujawnia zmian i osłon pod mgłą',()=>{
  const s=world(),memory=newKnowledge(s),ctx=context(),st=s.settlements.find(st=>st.faction===4)!;
  const u=s.units.find(u=>u.faction===0)!;u.x=st.x;u.y=st.y;updateVision(s);
  const first=project(s,0,memory,ctx),i=st.y*s.map.w+st.x;
  u.x=s.settlements[0].x;u.y=s.settlements[0].y;updateVision(s);
  s.map.cut[i]=.97;s.map.owner[i]=2;s.map.terrain[i]=6;derived(s).anchor[i]=1;st.level=3;st.pop=99;
  const second=project(s,0,memory,ctx);
  assert.equal(second.map.cut[i],first.map.cut[i]);assert.equal(second.map.owner[i],first.map.owner[i]);assert.equal(second.map.terrain[i],first.map.terrain[i]);assert.equal(second.network!.anchor[i],first.network!.anchor[i]);
  assert.deepEqual(second.settlements.find(e=>e.id===st.id),first.settlements.find(e=>e.id===st.id));
  assert.equal(second.units.some(e=>e.faction===4),false);
});
test('dyplomacja ludzi wymaga odpowiedzi i nie decyduje za adresata',()=>{
  const s=world(),ctx=context();applyAction(s,0,{kind:'diplo',faction:4,action:'truce'},ctx);
  assert.equal(s.factions[0].truce[4],undefined);assert.equal(ctx.offers.length,1);
  assert.throws(()=>applyAction(s,0,{kind:'offer',id:ctx.offers[0].id,accept:true},ctx));
  applyAction(s,4,{kind:'offer',id:ctx.offers[0].id,accept:true},ctx);
  assert.equal(s.factions[0].truce[4],300);assert.equal(s.factions[4].truce[0],300);
  assert.ok(s.log.at(-1)!.audience!.includes(4));
});
test('eliminacja jednego człowieka nie kończy świata pozostałych',()=>{
  const s=world(['Ala','Bartek','Celina'],0),st=s.settlements.find(st=>st.faction===4)!;
  captureSettlement(s,st,5);assert.equal(s.outcome,null);assert.equal(s.multiplayer!.players[4].outcome?.win,false);tick(s);assert.equal(s.time,.1);
  for(const st of s.settlements.filter(st=>st.faction===0))captureSettlement(s,st,5);
  assert.equal(s.multiplayer!.winner,5);assert.equal(s.multiplayer!.players[5].outcome?.win,true);
});
test('prywatne odkrycie działa również dla drugiego człowieka',()=>{
  const s=world();s.factions[4].res.ess=500;
  assert.equal(withPlayer(s,4,()=>cmdResearch(s,'distill')),null);
  assert.ok(s.factions[4].discoveries.includes('distill'));assert.ok(!s.factions[0].discoveries.includes('distill'));
  const ev={id:123,eventId:'ruins',siteId:null,vars:{},faction:4};
  withPlayer(s,4,()=>makeCtx(s,ev).give({mat:10}));assert.equal(s.factions[4].res.mat,70);
});
test('przesyłanie zmian nie zawiera pełnej mapy ani ziarna',()=>{
  const s=world(),mem=newKnowledge(s),ctx=context(),a=project(s,0,mem,ctx);tick(s);const b=project(s,0,mem,ctx),p=delta(a,b);
  assert.equal(p.seed,undefined);assert.equal(p.map,undefined);assert.equal((p.network as Record<string,unknown>).visible,undefined);
});
test('rzadkie zmiany mapy zachowują format kafla i nie wysyłają niezmienionych pól',()=>{
  const s=world(),ctx=context(),memory=newKnowledge(s);
  const before=project(s,0,memory,ctx);
  const after=structuredClone(before);
  assert.equal(delta(before,after).tiles,undefined);

  const i=s.settlements[0].y*s.map.w+s.settlements[0].x;
  after.map.cut[i]+=0.125;
  after.network!.anchor[i]=after.network!.anchor[i]?0:1;
  const patch=delta(before,after);
  assert.equal(patch.map,undefined);
  assert.deepEqual(patch.tiles,[[
    i,after.map.terrain[i],after.map.elev[i],after.map.silt[i],
    after.map.owner[i],after.map.creep[i],after.map.cut[i],
    after.map.explored[i],after.network!.visible[i],after.network!.anchor[i],after.map.habitat?.[i]??-1,
  ]]);
});
test('każde pole kafla jest przesyłane bez zmiany formatu i pozostałych kafli',()=>{
  const s=world(),before=project(s,0,newKnowledge(s),context());
  const home=s.settlements[0],i=Math.floor(home.y)*s.map.w+Math.floor(home.x);
  const row=(after:GameState)=>[
    i,after.map.terrain[i],after.map.elev[i],after.map.silt[i],
    after.map.owner[i],after.map.creep[i],after.map.cut[i],
    after.map.explored[i],after.network!.visible[i],after.network!.anchor[i],after.map.habitat?.[i]??-1,
  ];
  for(const field of ['terrain','elev','silt','owner','creep','cut','explored'] as const){
    const after=structuredClone(before);
    after.map[field][i]+=1;
    assert.deepEqual(delta(before,after).tiles,[row(after)],`Zmiana pola: ${field}`);
  }
  for(const field of ['visible','anchor'] as const){
    const after=structuredClone(before);
    after.network![field][i]=after.network![field][i]===0?1:0;
    assert.deepEqual(delta(before,after).tiles,[row(after)],`Zmiana pola: ${field}`);
  }
});
test('terminy zwalniają miejsca i wykonują jawne warianty zdarzeń osobistych',()=>{
  const s=world(),site=s.sites.find(x=>x.type==='ruins')!;
  queueEvent(s,{id:newId(s),eventId:'ruins',siteId:site.id,vars:{},faction:4,expires:1});
  queueEvent(s,{id:newId(s),eventId:'blight',siteId:null,vars:{},faction:4,expires:1});
  const before=JSON.stringify(s.factions[0]);s.time=1;expireEvents(s);
  assert.equal(s.events.length,0);assert.equal(site.visited,false);assert.equal(s.factions[4].flags.blightUntil,301);assert.equal(JSON.stringify(s.factions[0]),before);
  assert.ok(s.log.some(l=>l.text.includes('czas decyzji')&&l.audience?.includes(4)));
  for(const id of ['tribute','caravan','plea','pact','voice','blight'])assert.ok(EVENTS[id].timeoutChoice!==undefined);
});
test('specjalizacja, Warownia i centrum dzielnicy działają przez rozkazy serwera',()=>{
  const s=world(),ctx=context(),st=s.settlements.find(st=>st.faction===4)!;s.factions[4].res={food:2000,mat:2000,ess:2000};st.pop=30;
  for(const spec of ['constructor','__proto__','toString']){
    const before=JSON.stringify(s);assert.throws(()=>applyAction(s,4,{kind:'upgrade',id:st.id,spec},ctx));assert.equal(JSON.stringify(s),before);
  }
  applyAction(s,4,{kind:'upgrade',id:st.id,spec:'granary'},ctx);assert.equal(st.raise?.spec,'granary');
  for(let i=0;i<460;i++){tick(s);fxQueue.length=0;}s.factions[4].res={food:2000,mat:2000,ess:2000};
  assert.equal(st.level,2);assert.equal(st.spec,'granary');prime(s);
  let built=false;for(let y=st.y-4;y<=st.y+4&&!built;y++)for(let x=st.x-4;x<=st.x+4&&!built;x++)if(!placementError(s,4,'mill',x,y)){applyAction(s,4,{kind:'build',type:'mill',x,y},ctx);built=true;}
  assert.ok(built);st.pop=40;applyAction(s,4,{kind:'upgrade',id:st.id},ctx);assert.equal(st.raise?.level,3);
  for(let i=0;i<760;i++){tick(s);fxQueue.length=0;}assert.equal(st.level,3);assert.equal(s.settlements.find(st=>st.faction===0)!.level,1);
});
test('osadnicy zakładają rzeczywistą nową osadę drugiego gracza',()=>{
  const s=world(['Ala','Bartek'],0),ctx=context(),home=s.settlements.find(st=>st.faction===4)!;s.factions[4].res={food:1000,mat:1000,ess:1000};
  let p:[number,number]|null=null;
  for(let y=home.y-15;y<=home.y+15&&!p;y++)for(let x=home.x-15;x<=home.x+15&&!p;x++)if(!foundError(s,4,x,y)&&s.map.elev[y*s.map.w+x]>.43)p=[x,y];
  assert.ok(p);const settler=spawnUnit(s,'settlers',4,p[0]+.5,p[1]+.5);updateVision(s);
  applyAction(s,4,{kind:'found',id:settler.id,x:p[0],y:p[1]},ctx);
  for(let i=0;i<20;i++){tick(s);fxQueue.length=0;}
  assert.equal(s.settlements.filter(st=>st.faction===4).length,2);assert.equal(s.settlements.filter(st=>st.faction===0).length,1);assert.ok(!s.units.some(u=>u.id===settler.id));
});
test('rzeczywiste ataki przejmują osadę i kończą partię z właściwym zwycięzcą',()=>{
  const s=world(['Ala','Bartek'],0),ctx=context(),target=s.settlements.find(st=>st.faction===0)!;
  const army=Array.from({length:16},()=>spawnUnit(s,'warden',4,target.x+.5,target.y+.5));updateVision(s);
  applyAction(s,4,{kind:'attack',units:army.map(u=>u.id),targetId:target.id},ctx);
  for(let i=0;i<500&&!s.outcome;i++){tick(s);fxQueue.length=0;}
  assert.equal(target.faction,4);assert.equal(s.multiplayer!.winner,4);assert.equal(s.multiplayer!.players[4].outcome?.win,true);assert.equal(s.multiplayer!.players[0].outcome?.win,false);
});
test('Serce Ciszy w multiplayerze nie kończy partii, tylko ucisza mgłę wokół budowniczego',()=>{
  const s=world(),ctx=context(),st=s.settlements.find(st=>st.faction===4)!;
  s.factions[4].discoveries.push('tongue');s.factions[4].res={food:1000,mat:1000,ess:1000};
  let built=false;for(let y=st.y-3;y<=st.y+3&&!built;y++)for(let x=st.x-3;x<=st.x+3&&!built;x++)if(!placementError(s,4,'heart',x,y)){applyAction(s,4,{kind:'build',type:'heart',x,y},ctx);built=true;}
  assert.ok(built);for(let i=0;i<1250&&!s.outcome;i++){tick(s);fxQueue.length=0;}
  assert.ok(s.buildings.some(b=>b.type==='heart'&&b.faction===4&&b.progress>=1));
  assert.equal(s.outcome,null);assert.equal(s.multiplayer!.winner,undefined);assert.equal(s.multiplayer!.players[4].outcome,null);assert.equal(s.multiplayer!.players[0].outcome,null);
});
test('prywatna prognoza oraz odrost lasu po eliminacji pierwszego gracza',()=>{
  const s=world(),ctx=context();let view=project(s,4,newKnowledge(s),ctx);assert.equal(view.tide.peaks.length,1);
  s.factions[4].discoveries.push('forecast');view=project(s,4,newKnowledge(s),ctx);assert.equal(view.tide.peaks.length,4);
  assert.equal(project(s,0,newKnowledge(s),ctx).tide.peaks.length,1);
  s.factions[0].alive=false;const i=s.map.terrain.findIndex(t=>t===T.FOREST);s.map.cut[i]=.5;updateEconomy(s,1);assert.ok(s.map.cut[i]<.5);
});
test('pełne starty czterech ludzi są zachowane na wielu ziarnach',()=>{
  for(let seed=100;seed<125;seed++){
    const s=createWorld(seed,.85,{names:['A','B','C','D'],aiCount:2});prime(s);
    for(const f of s.multiplayer!.humans)assert.equal(s.buildings.filter(b=>b.faction===f).length,3,`ziarno ${seed}, gracz ${f}`);
  }
});
