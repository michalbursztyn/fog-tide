// Niezależny replay starej i nowej symulacji. Porównanie stanu, nie tylko testów.
import { execFileSync } from 'node:child_process';
import { mkdir,rm,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { prime,tick } from '../src/sim/sim';
import { fxQueue } from '../src/sim/world';
import { cmdMove,cmdStop } from '../src/sim/commands';
import { ownedSamples } from '../server/motion';
import type { GameState } from '../src/sim/types';
import { makeBattle } from './battle-fixture';
// --base=<commit>: wersja odniesienia (domyślnie ostatnia zmiana, która miała zachować zasady)
// --ignore=version: pomija wskazane pola najwyższego poziomu stanu (np. numer wersji zapisu po świadomej zmianie formatu)
const out=resolve(process.argv.find(a=>a.startsWith('--out='))?.slice(6)??'test-results');
const base=process.argv.find(a=>a.startsWith('--base='))?.slice(7)??'fb299c5',dir=resolve(out,'parity-baseline');
const ignored=(process.argv.find(a=>a.startsWith('--ignore='))?.slice(9)??'').split(',').filter(Boolean);
const snap=(s:object)=>JSON.stringify(ignored.length?Object.fromEntries(Object.entries(s).filter(([k])=>!ignored.includes(k))):s);
await rm(dir,{recursive:true,force:true});
await mkdir(dir,{recursive:true});const archive=resolve(dir,'source.tar');
execFileSync('git',['archive','--format=tar','-o',archive,base,'src']);execFileSync('tar',['-xf',archive,'-C',dir]);
const load=(name:string)=>import(pathToFileURL(resolve(dir,'src/sim',name+'.ts')).href);
const oldMap=await load('mapgen') as {createWorld:typeof createWorld};
const oldSim=await load('sim') as {prime:typeof prime;tick:typeof tick};
const oldCommands=await load('commands') as {cmdMove:typeof cmdMove;cmdStop:typeof cmdStop};
const oldWorld=await load('world') as {fxQueue:typeof fxQueue};
const results:object[]=[];
for(const count of [2,4])for(const seed of [777,12345,98765]){
  const options={names:['A','B','C','D'].slice(0,count),aiCount:2};
  const a=oldMap.createWorld(seed,.85,options),b=createWorld(seed,.85,options);
  oldSim.prime(a);prime(b);
  assert.equal(snap(a),snap(b));
  const order=(s:GameState,i:number,old:boolean)=>{
    const units=s.units.filter(u=>u.faction===0);
    if(!units.length)return;
    const commands=old?oldCommands:{cmdMove,cmdStop};
    if(i%300===0)commands.cmdStop(s,units);
    else commands.cmdMove(s,units,units[0].x+(i%200?2:-2),units[0].y+(i%100?2:-2));
  };
  for(let i=0;i<6000;i++){
    if(i%80===0){order(a,i,true);order(b,i,false);}
    oldSim.tick(a);tick(b);oldWorld.fxQueue.length=0;fxQueue.length=0;
    for(const actor of b.multiplayer!.humans)ownedSamples(b,actor,new Map(),i%2?1:4);
    if(i%100===0)assert.equal(snap(a),snap(b),`Replay rozjechał się: ${count} ludzi, seed ${seed}, krok ${i}`);
  }
  assert.equal(snap(a),snap(b));
  const row={players:count,seed,ticks:6000,gameMinutes:Number((b.time/60).toFixed(2)),state:'identical',sha256:createHash('sha256').update(JSON.stringify(b)).digest('hex')};
  results.push(row);console.log(JSON.stringify(row));
}
// wielka bitwa późnej gry: wieże, osady, uzdrowiciele i szukanie dróg przez bór i wzgórza
const battleModules=async(load:(name:string)=>Promise<any>)=>{
  const [map,build,units,world,player,terrain,buildings]=await Promise.all(['sim/mapgen','sim/build','sim/units','sim/world','sim/player','content/terrain','content/buildings'].map(load));
  const sim=await load('sim/sim');
  return {mods:{createWorld:map.createWorld,createSettlement:build.createSettlement,spawnUnit:build.spawnUnit,prime:sim.prime,orderUnit:units.orderUnit,world,flagsFor:player.flagsFor,T:terrain.T,BUILDINGS:buildings.BUILDINGS},tick:sim.tick,fx:world.fxQueue};
};
const oldBattle=await battleModules(name=>import(pathToFileURL(resolve(dir,'src',name+'.ts')).href));
const newBattle=await battleModules(name=>import(pathToFileURL(resolve('src',name+'.ts')).href));
for(const [size,towns] of [[120,0],[200,6]]){
  const a=makeBattle(oldBattle.mods,size,1201,{towns}),b=makeBattle(newBattle.mods,size,1201,{towns});
  assert.equal(snap(a),snap(b));
  for(let i=0;i<900;i++){
    oldBattle.tick(a);newBattle.tick(b);oldBattle.fx.length=0;newBattle.fx.length=0;
    if(i%25===0)assert.equal(snap(a),snap(b),`Bitwa rozjechała się: ${size} na stronę, krok ${i}`);
  }
  assert.equal(snap(a),snap(b));
  const row={battle:size,towns,ticks:900,unitsLeft:b.units.length,state:'identical',sha256:createHash('sha256').update(JSON.stringify(b)).digest('hex')};
  results.push(row);console.log(JSON.stringify(row));
}
// Zwykły singleplayer: decyzje zdarzeń są identyczne po obu stronach.
const oldEvents=await load('events') as typeof import('../src/sim/events');
const newEvents=await import('../src/sim/events');
const {EVENTS:oldDefs}=await import(pathToFileURL(resolve(dir,'src/content/events.ts')).href) as typeof import('../src/content/events');
const {EVENTS:newDefs}=await import('../src/content/events');
for(const seed of [777,12345]){
  const a=oldMap.createWorld(seed,.85),b=createWorld(seed,.85);oldSim.prime(a);prime(b);
  for(let i=0;i<6000;i++){
    for(const [s,events,defs] of [[a,oldEvents,oldDefs],[b,newEvents,newDefs]] as const)for(const event of [...s.events]){
      const ctx=events.makeCtx(s,event),choice=defs[event.eventId].choices.findIndex(c=>!c.can||c.can(ctx));
      if(choice>=0)events.resolveEvent(s,event.id,choice);
    }
    if(i%80===0){orderSingle(a,i,true);orderSingle(b,i,false);}
    oldSim.tick(a);tick(b);oldWorld.fxQueue.length=0;fxQueue.length=0;
    if(i%100===0)assert.equal(snap(a),snap(b),`SP seed ${seed}, tick ${i}`);
  }
  assert.equal(snap(a),snap(b));const row={mode:'sp',seed,ticks:6000,gameMinutes:b.time/60,state:'identical'};results.push(row);console.log(JSON.stringify(row));
}
function orderSingle(s:GameState,i:number,old:boolean):void {
  const own=s.units.filter(u=>u.faction===0),commands=old?oldCommands:{cmdMove,cmdStop};
  if(own.length)commands.cmdMove(s,own,own[0].x+(i%200?2:-2),own[0].y);
}
await writeFile(resolve(out,'simulation-parity.json'),JSON.stringify({baseline:base,ignored,results},null,2));
