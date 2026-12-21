// Długie przebiegi obciążeniowe. Boty testowe zastępują decyzje ludzi,
// ale świat, zdarzenia i perspektywy używają normalnej logiki multiplayera.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { FACTIONS } from '../src/content/factions';
import { DISCOVERY_ORDER } from '../src/content/discoveries';
import { EVENTS } from '../src/content/events';
import { createWorld } from '../src/sim/mapgen';
import { prime,tick } from '../src/sim/sim';
import { withPlayer } from '../src/sim/player';
import { makeCtx,resolveEvent } from '../src/sim/events';
import { cmdResearch } from '../src/sim/commands';
import { fxQueue } from '../src/sim/world';
import { newKnowledge,project,delta } from '../server/view';
import type { GameState } from '../src/sim/types';

const minutes=Number(process.argv[2]??60),seeds=process.argv.slice(3).map(Number);
if(!Number.isFinite(minutes)||minutes<1||minutes>240)throw Error('Przebieg: 1–240 minut');
FACTIONS.kin.ai={aggression:.9,maxSettlements:4,army:[{unit:'warden',weight:2},{unit:'slinger',weight:2}],playerBias:0};
for(const count of [2,4])for(const seed of seeds.length?seeds:[777,12345,98765]){
  const s=createWorld(seed,.85,{names:['A','B','C','D'].slice(0,count),aiCount:2});
  for(const f of s.multiplayer!.humans)s.factions[f].ai={thinkAt:3,attackAt:600,attacks:0,targetSettlementId:null,lastExpand:0,sporeAt:1e9,demandAt:1e9,expedition:null,diploAt:1e9};
  prime(s);const memories=s.multiplayer!.humans.map(()=>newKnowledge(s)),last:GameState[]=[];
  const ctx={offers:[],nextOffer:1};let frames=0,bytes=0,maxBytes=0,viewMs=0,maxEntities=0;
  const start=performance.now();let ticks=0;
  for(;ticks<minutes*600&&!s.outcome;ticks++){
    for(const ev of [...s.events])withPlayer(s,ev.faction??0,()=>{
      const c=makeCtx(s,ev),choice=EVENTS[ev.eventId].choices.findIndex(ch=>!ch.can||ch.can(c));
      if(choice>=0)resolveEvent(s,ev.id,choice);
    });
    if(ticks%100===0)for(const f of s.multiplayer!.humans)if(s.factions[f].alive)withPlayer(s,f,()=>{
      for(const id of DISCOVERY_ORDER)cmdResearch(s,id);
    });
    tick(s);fxQueue.length=0;maxEntities=Math.max(maxEntities,s.units.length+s.buildings.length+s.settlements.length);
    if(ticks%300===0){
      for(const f of s.factions)for(const value of Object.values(f.res))assert.ok(Number.isFinite(value)&&value>=0);
      const ids=[...s.units,...s.buildings,...s.settlements,...s.sites].map(e=>e.id);assert.equal(new Set(ids).size,ids.length);
      const at=performance.now();
      for(const [i,f]of s.multiplayer!.humans.entries()){
        const v=project(s,f,memories[i],ctx),payload=JSON.stringify(last[i]?delta(last[i],v):v);last[i]=v;
        const size=Buffer.byteLength(payload);bytes+=size;maxBytes=Math.max(maxBytes,size);frames++;
        assert.equal(v.seed,0);assert.ok(v.events.every(e=>e.faction===0));assert.ok(v.units.every(u=>u.faction===0||v.network!.visible[Math.floor(u.y)*v.map.w+Math.floor(u.x)]));
      }
      viewMs+=performance.now()-at;
    }
  }
  const elapsed=performance.now()-start,copy=JSON.parse(JSON.stringify(s)) as GameState;prime(copy);
  for(let i=0;i<600;i++){tick(s);tick(copy);fxQueue.length=0;}
  assert.equal(JSON.stringify(s),JSON.stringify(copy));
  console.log(JSON.stringify({humans:count,ai:2,seed,gameMinutes:Number((s.time/60).toFixed(1)),finished:!!s.outcome,ticks,wallSeconds:Number((elapsed/1000).toFixed(2)),msPerTick:Number((elapsed/Math.max(ticks,1)).toFixed(3)),maxEntities,
    sampledViews:frames,averageViewMs:Number((viewMs/frames).toFixed(2)),averageSampleKB:Number((bytes/frames/1024).toFixed(1)),maxSampleKB:Number((maxBytes/1024).toFixed(1)),continuation:'identical'}));
}
