// Powtarzalny pomiar prawdziwej logiki tras przy syntetycznym transporcie.
// To nie jest wynik pełnej rozgrywki ani pomiar Cloudflare.
import { execFileSync } from 'node:child_process';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import { updateUnits } from '../src/sim/units';
import { cmdMove } from '../src/sim/commands';
import { findPath } from '../src/sim/path';
import { UNITS } from '../src/content/units';
import { T } from '../src/content/terrain';
import { OwnedMotion } from '../src/net/owned-motion';
import { localMovePlans,type OwnedSample } from '../src/net/trajectory';
import { ownedSamples } from '../server/motion';
import type { MotionPoint } from '../src/net/motion';
import type { Unit } from '../src/sim/types';

const base='f7635624a012ad6d662c34499ef6f79264109401';
const dir=resolve('test-results/motion-baseline');await mkdir(dir,{recursive:true});
for(const name of ['motion','order-preview'])await writeFile(resolve(dir,name+'.ts'),execFileSync('git',['show',`${base}:src/net/${name}.ts`],{encoding:'utf8'}));
interface LegacyTimeline {
  push(units:readonly (MotionPoint&{id:number})[],time:number,at:number,speed:number):void;
  predictOwned(id:number,now:number):MotionPoint|null;
}
interface LegacyPreview {
  start(seq:number,id:number,origin:MotionPoint,path:MotionPoint[],speed:number,now:number):void;
  position(id:number,now:number):MotionPoint|null;
  result(seq:number,accepted:boolean):void;
}
const oldMotion=await import(pathToFileURL(resolve(dir,'motion.ts')).href) as {MotionTimeline:new()=>LegacyTimeline};
const oldPreview=await import(pathToFileURL(resolve(dir,'order-preview.ts')).href) as {OrderMotionPreview:new()=>LegacyPreview};
interface Order { at:number;seq:number;x:number;y:number }
interface Packet { at:number;time:number;unit:Unit;owned:OwnedSample[];ack?:number }
const round=(v:number)=>Number(v.toFixed(4));
const result:object[]=[];
for(const speed of [1,4])for(const jitter of [false,true])for(const storm of [false,true]){
  const s=createWorld(777,.85,{names:['A','B'],aiCount:0});prime(s);
  const u=s.units.find(u=>u.faction===0&&u.type==='warden')!;s.units=[u];
  s.map.terrain.fill(T.MEADOW);s.map.elev.fill(1);s.map.explored.fill(1);
  u.x=20.5;u.y=20.5;u.order=null;u.path=[];u.pathIdx=0;u.guardX=u.x;u.guardY=u.y;
  const orders:Order[]=storm?Array.from({length:30},(_,i)=>({at:1000+i*80,seq:i+1,x:i%2?14:27,y:i%3?20:26})):[{at:1000,seq:1,x:55,y:20}];
  const inputs=orders.map((o,i)=>({...o,at:o.at+(jitter?[50,90,30,130,60][i%5]:1)}));
  for(let i=1;i<inputs.length;i++)inputs[i].at=Math.max(inputs[i-1].at+1,inputs[i].at);
  const packets:Packet[]=[];let nextInput=0,lastDelivery=0,seq=0,serial=0;
  const add=(now:number,ack?:number)=>{
    const delay=jitter?[50,110,30,160,50,90,35][serial++%7]:1;
    lastDelivery=Math.max(lastDelivery+1,now+delay);
    packets.push({at:lastDelivery,time:s.time,unit:structuredClone(u),owned:ownedSamples(s,0,new Map([[u.id,seq]]),speed),ack});
  };
  const start=structuredClone(u);
  add(0);
  for(let now=1;now<=6000;now++){
    while(nextInput<inputs.length&&inputs[nextInput].at<=now){const o=inputs[nextInput++];cmdMove(s,[u],o.x,o.y);seq=o.seq;add(now,seq);}
    if(now%100===0){for(let i=0;i<speed;i++){updateUnits(s,.1);s.time+=.1;}add(now);}
  }
  for(const version of ['v4','new'] as const){
    const m=new OwnedMotion(),old=new oldMotion.MotionTimeline(),preview=new oldPreview.OrderMotionPreview();
    let p:MotionPoint={x:start.x,y:start.y},clientUnit=start,nextPacket=0,nextOrder=0,first:number|null=null;
    let maximum=0,backwards=0,paused=0,steps=0,totalError=0,maximumError=0;const ratios:number[]=[];
    const pathState={...s,units:[clientUnit]};
    for(let frame=0;frame<=360;frame++){
      const now=frame*1000/60;
      while(nextPacket<packets.length&&packets[nextPacket].at<=now){
        const packet=packets[nextPacket++];clientUnit=packet.unit;
        if(version==='v4'){old.push([clientUnit],packet.time,packet.at,speed);if(packet.ack)preview.result(packet.ack,true);}
        else {if(packet.ack)m.result(packet.ack,true,now);m.push(packet.owned,packet.time,now,speed);}
      }
      while(nextOrder<orders.length&&orders[nextOrder].at<=now){
        const o=orders[nextOrder++];
        if(version==='v4'){
          const path=findPath(pathState,Math.floor(clientUnit.x),Math.floor(clientUnit.y),o.x,o.y,true,1600);
          preview.start(o.seq,u.id,p,path.map(i=>({x:i%s.map.w+.5,y:Math.floor(i/s.map.w)+.5})),UNITS[u.type].speed*speed,now);
        }else{
          m.advance(now);
          m.order(o.seq,localMovePlans({...s,units:[clientUnit]},[u.id],new Map([[u.id,m.position(u.id)??p]]),o.x,o.y,speed),now);
        }
      }
      const before=p;
      if(version==='v4'){
        const target=preview.position(u.id,now)??old.predictOwned(u.id,now)??clientUnit;
        const ease=1-Math.exp(-40/60);
        p=Math.abs(target.x-p.x)+Math.abs(target.y-p.y)>5?target:{x:p.x+(target.x-p.x)*ease,y:p.y+(target.y-p.y)*ease};
      }else{m.advance(now);p=m.position(u.id)??p;}
      const step=Math.hypot(p.x-before.x,p.y-before.y),ratio=step/(UNITS[u.type].speed*speed/60);
      if(now>1000&&first===null&&Math.hypot(p.x-start.x,p.y-start.y)>.0001)first=now-1000;
      if(now>1050&&now<4400){maximum=Math.max(maximum,step);ratios.push(ratio);steps++;
        if(!storm&&p.x<before.x-1e-5)backwards++;
        if(!storm&&step<.0001)paused++;
        const error=Math.hypot(p.x-clientUnit.x,p.y-clientUnit.y);totalError+=error;maximumError=Math.max(maximumError,error);
      }
      if(version==='new'&&now>100&&nextPacket)assert.ok(ratio<=1.45+1e-7,`Budżet klatki przekroczony: ${ratio}`);
    }
    ratios.sort((a,b)=>a-b);
    result.push({version,speed,jitter,storm,firstMotionMs:round(first??-1),maxFrameTiles:round(maximum),p99SpeedRatio:round(ratios[Math.floor(ratios.length*.99)]),maxSpeedRatio:round(ratios.at(-1)??0),backwardFrames:storm?null:backwards,stillFrames:storm?null:paused,frames:steps,meanErrorTiles:round(totalError/steps),maxErrorTiles:round(maximumError)});
  }
}
await mkdir(resolve('test-results'),{recursive:true});
await writeFile(resolve('test-results/motion-measurements.json'),JSON.stringify({baseline:base,network:'Syntetyczny, uporządkowany transport WebSocket; 60 FPS, 10 Hz, opóźnienie 1 ms lub 30–160 ms w jedną stronę.',results:result},null,2));
console.log(JSON.stringify(result,null,2));
