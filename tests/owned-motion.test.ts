import test from 'node:test';
import assert from 'node:assert/strict';
import { OwnedMotion } from '../src/net/owned-motion';
import { type OwnedSample,localMovePlans,ownTrajectory,sampleTrajectory } from '../src/net/trajectory';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import { T } from '../src/content/terrain';
import { movementSpeed,orderUnit,updateUnits } from '../src/sim/units';
import { project,newKnowledge } from '../server/view';
import { ownedSamples } from '../server/motion';
import { cmdMove,cmdStop } from '../src/sim/commands';
import { UNITS } from '../src/content/units';

const sample=(seq=0,x=1,y=1,dx=0,dy=0):OwnedSample=>({id:5,seq,x,y,rate:2,knots:[[0,x,y],[.1,x+dx*.1,y+dy*.1],[.3,x+dx*.3,y+dy*.3]]});
const seeded=()=>{const m=new OwnedMotion();m.reset([sample()],0,1000,1);return m;};
test('własny ruch: pierwsza klatka po rozkazie i odbiór potwierdzenia są ciągłe',()=>{
  const m=seeded();m.order(1,new Map([[5,sample(1,1,1,2,0)]]),1000);
  assert.deepEqual(m.position(5),{x:1,y:1});m.advance(1016);
  assert.ok(m.position(5)!.x>1);
  const before={...m.position(5)!};m.result(1,true,1016);m.push([sample(1,1,1,2,0)],0,1016,1);
  assert.deepEqual(m.position(5),before);
});
test('własny ruch: 100 kolejnych przekierowań, starsze ACK i ten sam tick nie przestawiają sprite’a',()=>{
  const m=seeded();let t=1000;
  for(let seq=1;seq<=100;seq++){
    const p={...m.position(5)!};
    m.order(seq,new Map([[5,sample(seq,p.x,p.y,seq%2?2:-2,0)]]),t);
    assert.deepEqual(m.position(5),p);
    m.result(seq-1,false,t);
    m.push([sample(seq-1,1,1,-2,0)],0,t,1);
    assert.deepEqual(m.position(5),p);
    t+=16;m.advance(t);
    assert.ok(Math.hypot(m.position(5)!.x-p.x,m.position(5)!.y-p.y)<=2*.016*1.45+1e-8);
  }
});
test('własny ruch: odmowa i koniec horyzontu nie przełączają na inne położenie',()=>{
  const m=seeded();m.order(2,new Map([[5,sample(2,1,1,2,0)]]),1000);
  for(let t=1016;t<=1320;t+=16)m.advance(t);
  const p={...m.position(5)!};m.result(2,false,1320);assert.deepEqual(m.position(5),p);
  let last=p;
  for(let t=1336;t<2700;t+=16){m.advance(t);const q={...m.position(5)!};assert.ok(Math.hypot(q.x-last.x,q.y-last.y)<=.04640001);last=q;}
  assert.ok(Math.abs(m.position(5)!.x-1)<.01);
});
test('własny ruch: regularna sieć oraz jitter zachowują budżet klatki i ciągły marsz',()=>{
  for(const jitter of [false,true]){
    const m=new OwnedMotion();let next=0,last={x:1,y:1},still=0,moves=0;
    const arrivals=Array.from({length:100},(_,i)=>1000+i*100+(jitter?[0,30,70,0,120,30,0][i%7]:0));
    for(let now=1000;now<10900;now+=10){
      while(next<arrivals.length&&arrivals[next]<=now){
        m.push([sample(0,1+next*.2,1,2,0)],next*.1,now,1);next++;
      }
      m.advance(now);const p=m.position(5);if(!p)continue;
      const step=Math.hypot(p.x-last.x,p.y-last.y);
      assert.ok(step<=.0290001,`Zbyt duża prędkość przy jitter=${jitter}: ${step}`);
      assert.ok(p.x>=last.x-1e-6,'Cofnięcie przy prostym marszu');
      if(now>1400){moves++;if(step<1e-6)still++;}last={...p};
    }
    assert.ok(still/moves<.01,`Postoje: ${still}/${moves}`);
  }
});
test('własny ruch: pauza, x4, zatrzymanie sieci, usunięcie i powrót',()=>{
  const m=seeded();m.order(1,new Map([[5,sample(1,1,1,2,0)]]),1000);m.advance(1040);
  m.setSpeed(0,1040);const p={...m.position(5)!};m.advance(3000);assert.deepEqual(m.position(5),p);
  m.reset([sample(0,1,1,2,0)],0,3000,4);assert.deepEqual(m.position(5),p);
  for(let t=3010;t<5000;t+=10)m.advance(t);
  const stopped={...m.position(5)!};m.advance(5010);assert.ok(Math.hypot(m.position(5)!.x-stopped.x,m.position(5)!.y-stopped.y)<1e-7);
  m.push([],1,5010,4);assert.equal(m.position(5),null);
  m.clear();m.reset([sample()],0,5100,1);assert.deepEqual(m.position(5),{x:1,y:1});
});
test('trasa: wspólny krok odtwarza symulację z zakrętami, terenem i mgłą bez mutacji',()=>{
  const s=createWorld(777,.85,{names:['A','B'],aiCount:0});prime(s);
  s.units=s.units.filter(u=>u.faction===0).slice(0,1);const u=s.units[0];
  s.map.terrain.fill(T.MEADOW);s.map.elev.fill(1);s.map.explored.fill(1);
  u.x=10.5;u.y=10.5;orderUnit(s,u,{kind:'move',x:13,y:12});
  s.map.terrain[10*s.map.w+11]=T.FOREST;s.map.elev[10*s.map.w+12]=0;
  const before=JSON.stringify(u),knots=ownTrajectory(s,u,s.map.explored,24);
  assert.equal(JSON.stringify(u),before);
  for(const knot of knots.slice(1)){updateUnits(s,.1);assert.ok(Math.hypot(u.x-knot[1],u.y-knot[2])<1e-10);}
  assert.ok(movementSpeed(s,u)>0);
});
test('trasy: wyłącznie własne, odkryte pola i brak zależności od ukrytej mapy',()=>{
  const s=createWorld(777,.85,{names:['A','B'],aiCount:0});prime(s);
  const u=s.units.find(u=>u.faction===0)!;s.units=[u];s.map.terrain.fill(T.MEADOW);s.map.elev.fill(1);
  u.x=10.5;u.y=10.5;s.map.explored.fill(0);
  for(let y=9;y<=11;y++)for(let x=9;x<=11;x++)s.map.explored[y*s.map.w+x]=1;
  orderUnit(s,u,{kind:'move',x:20,y:10});
  const samples=ownedSamples(s,0,new Map(),4);
  for(const p of samples)for(const [,x,y]of p.knots)assert.ok(s.map.explored[Math.floor(y)*s.map.w+Math.floor(x)]);
  assert.ok(samples.every(p=>s.units.find(unit=>unit.id===p.id)!.faction===0));
  const view=project(s,0,newKnowledge(s),{offers:[],nextOffer:1});view.map.explored=[...s.map.explored];
  const a=localMovePlans(view,[u.id],new Map([[u.id,{x:10.5,y:10.5}]]),11,10,1);
  for(let i=0;i<view.map.terrain.length;i++)if(!view.map.explored[i])view.map.terrain[i]=T.FOREST;
  const b=localMovePlans(view,[u.id],new Map([[u.id,{x:10.5,y:10.5}]]),11,10,1);
  assert.deepEqual(a,b);
});

test('własny zegar: zmiana x4 → x1 i pauza nie przestawia pozycji ani horyzontu',()=>{
  const m=seeded();m.setSpeed(4,1000);
  m.push([{...sample(0,1,1),knots:[[0,1,1],[1.2,3.4,1]]}],0,1000,4);
  for(let t=1010;t<=1200;t+=10)m.advance(t);
  const before={...m.position(5)!};m.setSpeed(1,1200);
  assert.deepEqual(m.position(5),before);assert.ok(m.stats().leadMs<=300);
  m.advance(1210);assert.ok(Math.hypot(m.position(5)!.x-before.x,m.position(5)!.y-before.y)<=.0290001);
  const p={...m.position(5)!};m.setSpeed(0,1210);m.advance(2200);assert.deepEqual(m.position(5),p);
});
test('kolizje, atak, marsz z atakiem, koniec trasy i stop: ograniczona korekta wraca do serwera',()=>{
  for(const fighting of [false,'attack','amove'] as const){
    const s=createWorld(777,.85,{names:['A','B'],aiCount:0});prime(s);
    s.map.terrain.fill(T.MEADOW);s.map.elev.fill(1);s.map.explored.fill(1);
    const own=s.units.filter(u=>u.faction===0&&u.type==='warden').slice(0,1)[0];
    const other={...own,id:100001,faction:fighting?4:0,x:10.65,y:10.5,hp:10000};
    s.factions[0].truce[4]=0;s.factions[0].peace[4]=false;s.factions[4].truce[0]=0;s.factions[4].peace[0]=false;
    own.x=10.5;own.y=10.5;own.guardX=10.5;own.guardY=10.5;own.hp=10000;
    other.guardX=other.x;other.guardY=other.y;
    s.units=[own,other];prime(s);const m=new OwnedMotion();
    m.reset(ownedSamples(s,0,new Map(),1),0,0,1);
    if(fighting==='attack')orderUnit(s,own,{kind:'attack',targetId:other.id});
    else if(fighting==='amove')cmdMove(s,[own],15,11,true);
    else cmdMove(s,[own,other],15,11);
    let previous={...m.position(own.id)!};
    for(let now=10;now<=6000;now+=10){
      if(now===3000){cmdStop(s,[own,other]);own.autoTarget=null;other.autoTarget=null;}
      if(now%100===0){updateUnits(s,.1);s.time+=.1;m.push(ownedSamples(s,0,new Map(),1),s.time,now,1);}
      m.advance(now);const p={...m.position(own.id)!};
      assert.ok(Math.hypot(p.x-previous.x,p.y-previous.y)<=UNITS[own.type].speed*.01*1.45+1e-7);
      previous=p;
    }
    assert.ok(Math.hypot(m.position(own.id)!.x-own.x,m.position(own.id)!.y-own.y)<.05);
    if(fighting)assert.ok(own.hp<10000||other.hp<10000,'Test musi rzeczywiście obejmować walkę');
  }
});
test('kompaktowa trasa serwera zachowuje zakręty i prędkość z dokładnością poniżej piksela',()=>{
  const s=createWorld(777,.85,{names:['A','B'],aiCount:0});prime(s);
  s.map.terrain.fill(T.MEADOW);s.map.elev.fill(1);s.map.explored.fill(1);
  const u=s.units.find(u=>u.faction===0)!;s.units=[u];u.x=10.512345;u.y=10.56789;
  for(const target of [[20,10],[20,20],[10,20]]){
    orderUnit(s,u,{kind:'move',x:target[0],y:target[1]});
    const raw=ownTrajectory(s,u,s.map.explored,12),wire=ownedSamples(s,0,new Map(),4)[0].knots;
    assert.ok(wire.length<=raw.length);
    for(let age=0;age<=1.2;age+=.005){const a=sampleTrajectory(raw,age),b=sampleTrajectory(wire,age);
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-5);}
  }
});
test('rozkaz grupowy: formacja serwera i 100 jednostek, bez limitu pierwszych dwunastu',()=>{
  const s=createWorld(777,.85,{names:['A','B'],aiCount:0});prime(s);
  s.map.terrain.fill(T.MEADOW);s.map.elev.fill(1);s.map.explored.fill(1);
  const template=s.units.find(u=>u.faction===0)!;
  s.units=Array.from({length:100},(_,i)=>({...template,id:1000+i,x:20.5+i%10,y:20.5+Math.floor(i/10),path:[]}));prime(s);
  const ids=s.units.map(u=>u.id),origins=new Map(s.units.map(u=>[u.id,{x:u.x,y:u.y}]));
  const plans=localMovePlans(s,ids,origins,30,30,1);
  assert.equal(plans.size,100);cmdMove(s,s.units,30,30);
  for(const u of s.units)assert.deepEqual(plans.get(u.id)!.knots,ownTrajectory(s,u,s.map.explored,6));
});
test('daleki rozkaz dużej armii: wspólna trasa oddziału, prognoza zgodna z serwerem i bez zamrożenia',()=>{
  const s=createWorld(777,.85,{names:['A','B'],aiCount:0});prime(s);
  s.map.terrain.fill(T.MEADOW);s.map.elev.fill(1);s.map.explored.fill(1);
  // jezioro w poprzek drogi: oddział musi je obejść
  for(let y=14;y<=40;y++)for(let x=50;x<=53;x++)s.map.terrain[y*s.map.w+x]=T.DEEP;
  const template=s.units.find(u=>u.faction===0)!;
  s.units=Array.from({length:120},(_,i)=>({...template,id:1000+i,x:20.5+i%12,y:20.5+Math.floor(i/12),path:[]}));prime(s);
  const ids=s.units.map(u=>u.id),origins=new Map(s.units.map(u=>[u.id,{x:u.x,y:u.y}]));
  localMovePlans(s,ids,origins,92,26,1);
  const t0=performance.now();const plans=localMovePlans(s,ids,origins,92,26,1);const ms=performance.now()-t0;
  assert.equal(plans.size,120);assert.ok(ms<60,`prognoza trwała ${ms.toFixed(1)} ms`);
  cmdMove(s,s.units,92,26);
  let sum=0,worst=0;
  for(const u of s.units){
    const ref=ownTrajectory(s,u,s.map.explored,6),got=plans.get(u.id)!.knots,k=Math.min(ref.length,got.length)-1;
    const d=Math.hypot(ref[k][1]-got[k][1],ref[k][2]-got[k][2]);sum+=d;worst=Math.max(worst,d);
  }
  assert.ok(sum/s.units.length<0.25,`średnia rozbieżność ${(sum/s.units.length).toFixed(2)}`);
  assert.ok(worst<1.5,`największa rozbieżność ${worst.toFixed(2)}`);
});
test('własny ruch: nieaktualny obraz po powrocie (rozbieżność > 4 pola) wraca od razu, mała korekta pozostaje płynna',()=>{
  const m=seeded();m.advance(1016);
  // świat poszedł dalej podczas rozłączenia: serwer przysyła jednostkę 10 pól dalej
  m.reset([sample(0,11,1)],5,2000,1);
  assert.deepEqual(m.position(5),{x:11,y:1});
  // niewielka rozbieżność (1 pole) jest dalej wygładzana, a nie przeskakiwana
  m.push([sample(0,12,1)],5.1,2100,1);
  assert.deepEqual(m.position(5),{x:11,y:1});
  m.advance(2116);
  const p=m.position(5)!;assert.ok(p.x>11&&p.x<11.1);
});
