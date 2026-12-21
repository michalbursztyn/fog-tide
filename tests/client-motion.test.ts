import test from 'node:test';
import { PROTOCOL } from '../src/net/protocol';
import assert from 'node:assert/strict';
import { NetworkClient } from '../src/net/client';
import { game } from '../src/game';
import { OwnedMotion } from '../src/net/owned-motion';
import { localMovePlans,type OwnedSample } from '../src/net/trajectory';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import { project,newKnowledge } from '../server/view';
import { ownedSamples } from '../server/motion';
import { T } from '../src/content/terrain';
import { derived } from '../src/sim/world';
import { encodeMotion, envelope, type MotionFrame } from '../src/net/frame-codec';

class Wire {
  static OPEN=1;readyState=1;
  onopen:(()=>void)|null=null;onclose:((e:{code:number})=>void)|null=null;
  onmessage:((e:{data:string|ArrayBuffer})=>void)|null=null;
  messages:string[]=[];
  send(value:string){this.messages.push(value);}
  close(){this.readyState=3;}
  receive(value:object){this.onmessage?.({data:JSON.stringify(value)});}
  binary(value:Uint8Array){this.onmessage?.({data:Uint8Array.from(value).buffer});}
}

test('local order prediction runs only after the command has actually been handed to the socket', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'WebSocket');
  Object.defineProperty(globalThis, 'WebSocket', { configurable: true, value: Wire });
  const client = new NetworkClient(), wire = new Wire();
  client.socket = wire as unknown as WebSocket;
  let active = true, calls = 0;
  game.on('network-local-order', () => { if (active) { calls++; assert.equal(JSON.parse(wire.messages.at(-1)!).type, 'command'); } });
  try { client.command({ kind: 'move', units: [123], x: 10, y: 10 }); assert.equal(calls, 1); }
  finally { active = false; client.disconnect(); if (descriptor) Object.defineProperty(globalThis, 'WebSocket', descriptor); else Reflect.deleteProperty(globalThis, 'WebSocket'); }
});

test('streams: future motion waits for its snapshot, survives reset, and old metadata cannot rewind or revive units', async () => {
  const descriptors=new Map(['WebSocket','localStorage','location'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const previous={state:game.state,remote:game.remote};
  Object.defineProperty(globalThis,'WebSocket',{configurable:true,value:Wire});
  Object.defineProperty(globalThis,'location',{configurable:true,value:{protocol:'http:',host:'localhost:8790'}});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null,setItem:()=>{}}});
  const client=new NetworkClient();let active=true,visible:number[]=[],events:string[]=[];
  game.on('network-owned-reset',()=>{if(active)events.push('reset');});
  game.on('network-owned-motion',()=>{if(active)events.push('motion');});
  game.on('network-motion-visible',ids=>{if(active)visible=ids as number[];});
  const wait=async(condition:()=>boolean)=>{const until=Date.now()+3000;while(!condition()&&Date.now()<until)await new Promise(ok=>setTimeout(ok,2));assert.ok(condition());};
  try {
    game.state=null;game.remote=null;
    const source=createWorld(777,.85,{names:['A','B'],aiCount:0});prime(source);
    const view=project(source,0,newKnowledge(source),{offers:[],nextOffer:1}),own=view.units.find(unit=>unit.faction===0)!;
    const x=Math.round(own.x*1e5)/1e5,y=Math.round(own.y*1e5)/1e5;
    const point=(offset:number)=>Math.round((x+offset)*1e5)/1e5;
    client.connect({id:'0000000000000000',token:'test'});
    const wire=client.socket as unknown as Wire;
    const send=async(frame:MotionFrame)=>{const before=client.processing.messages;wire.binary(envelope(encodeMotion(frame)!,'motion',2));await wait(()=>client.processing.messages>before);};
    const frame:MotionFrame={type:'motion',base:7,serial:1,tick:1,time:.1,speed:1,units:[],gone:[],owned:[[own.id,1,1.6,point(.1),y,.1,point(.2),y]]};
    await send(frame);assert.equal(game.state,null);assert.deepEqual(events,[]);
    wire.receive({type:'snapshot',revision:7,base:7,state:view,owned:[],fx:[]});
    assert.deepEqual(events,['reset','motion']);
    assert.equal(game.state!.units.find(unit=>unit.id===own.id)!.x,point(.1));
    wire.receive({type:'patch',revision:8,baseRevision:7,state:{time:.05,units:{set:[{...own,hp:own.hp-1}],del:[]},network:{}},fx:[]});
    assert.equal(game.state!.units.find(unit=>unit.id===own.id)!.x,point(.1),'old unit metadata cannot rewind picking positions');
    await send({...frame,base:9,serial:2,time:.3,tick:3,owned:[[own.id,2,1.6,point(.3),y,.1,point(.4),y]]});
    assert.equal(events.length,2,'new snapshot epoch stays queued');
    wire.receive({type:'snapshot',revision:9,base:9,state:view,owned:[],fx:[]});
    assert.deepEqual(events,['reset','motion','reset','motion']);
    assert.equal(game.state!.units.find(unit=>unit.id===own.id)!.x,point(.3));
    await send({...frame,serial:999});
    assert.equal(events.length,4,'stale epoch cannot overwrite the new model even with a higher serial');
    await send({...frame,base:9,serial:3,time:.4,tick:4,owned:[],gone:[own.id]});
    assert.equal(visible.includes(own.id),false);
    wire.receive({type:'patch',revision:10,baseRevision:9,state:{units:{set:[own],del:[]},network:{}},fx:[]});
    assert.equal(visible.includes(own.id),false,'late metadata must not revive an authoritative gone unit');
    const current=JSON.stringify(game.state);
    wire.receive({type:'patch',revision:11,baseRevision:1,state:{time:999,network:{}},fx:[]});
    assert.equal(JSON.stringify(game.state),current);
    assert.equal(JSON.parse(wire.messages.at(-1)!).type,'snapshot','broken revision chain requires a fresh baseline');
  } finally {
    active=false;client.disconnect();game.state=previous.state;game.remote=previous.remote;
    for(const [key,descriptor]of descriptors){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}
  }
});

test('patch: fog i indeks pozostają ważne do rzeczywistej zmiany; pełna migawka je odtwarza',()=>{
  const descriptors=new Map(['WebSocket','localStorage','location'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const previous={state:game.state,remote:game.remote};
  Object.defineProperty(globalThis,'WebSocket',{configurable:true,value:Wire});
  Object.defineProperty(globalThis,'location',{configurable:true,value:{protocol:'http:',host:'localhost:8790'}});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null,setItem:()=>{}}});
  const client=new NetworkClient();
  try{
    game.state=null;game.remote=null;
    const world=createWorld(777,.85,{names:['A','B'],aiCount:0});prime(world);
    const state=project(world,0,newKnowledge(world),{offers:[],nextOffer:1});
    client.connect({id:'0000000000000000',token:'test'});
    const wire=client.socket as unknown as Wire;
    wire.receive({type:'snapshot',revision:1,state,fx:[]});
    const s=game.state!,d=derived(s),vision=d.visible,anchor=d.anchor,version=d.visionVersion;
    const oldBuilding=d.byId.get(s.buildings[0].id);
    wire.receive({type:'patch',revision:2,state:{time:s.time+.2,network:{rates:{food:1,mat:2,ess:3}}},fx:[]});
    assert.equal(d.visionVersion,version);assert.equal(d.visible,vision);assert.equal(d.anchor,anchor);
    assert.equal(d.byId.get(s.buildings[0].id),oldBuilding);assert.equal(d.rates[0].mat,2);
    const i=0,m=s.map,n=s.network!;
    const tile=[i,m.terrain[i],m.elev[i],m.silt[i],m.owner[i],m.creep[i],m.cut[i],1,1-n.visible[i],1-n.anchor[i],m.habitat?.[i]??-1];
    wire.receive({type:'patch',revision:3,state:{tiles:[tile]},fx:[]});
    assert.equal(d.visionVersion,version+1);assert.equal(d.visible[i],tile[8]);assert.equal(d.anchor[i],tile[9]);
    wire.receive({type:'patch',revision:4,state:{tiles:[tile]},fx:[]});
    assert.equal(d.visionVersion,version+1,'identyczny kafel nie przemalowuje mgły');
    const building={...s.buildings[0],progress:.4};
    wire.receive({type:'patch',revision:5,state:{buildings:{set:[building],del:[]}},fx:[]});
    assert.equal((d.byId.get(building.id) as typeof building).progress,.4,'ten sam id i inny stan przebudowuje indeks');
    wire.receive({type:'snapshot',revision:6,state,fx:[]});
    assert.ok(d.visionVersion>version+1);assert.equal((d.byId.get(building.id) as typeof building).progress,state.buildings[0].progress);
  }finally{
    client.disconnect();game.state=previous.state;game.remote=previous.remote;
    for(const [key,descriptor]of descriptors){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}
  }
});

test('NetworkClient zatrzymuje niezgodny protokół przed próbą wczytania świata',()=>{
  const descriptors=new Map(['WebSocket','localStorage','location'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const previous={state:game.state,remote:game.remote};
  Object.defineProperty(globalThis,'WebSocket',{configurable:true,value:Wire});
  Object.defineProperty(globalThis,'location',{configurable:true,value:{protocol:'http:',host:'localhost:8790'}});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null,setItem:()=>{}}});
  const client=new NetworkClient();
  try{
    game.state=null;game.remote=null;client.connect({id:'0000000000000000',token:'test'});
    const wire=client.socket as unknown as Wire;wire.onopen!();assert.equal(JSON.parse(wire.messages[0]).protocol,PROTOCOL);
    wire.receive({type:'lobby',lobby:{protocol:PROTOCOL-1,started:true,paused:false,speed:1}});
    wire.receive({type:'snapshot',revision:1,state:{units:[{type:'unknown'}]},fx:[]});
    assert.equal(game.state,null);assert.equal(wire.readyState,3);assert.match(client.connectionMessage,/Ctrl\+F5/);
  }finally{
    client.disconnect();game.state=previous.state;game.remote=previous.remote;
    for(const [key,descriptor]of descriptors){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}
  }
});

test('prawdziwy NetworkClient: po zwolnieniu miejsca w lobby dyplomacja trafia do właściwej frakcji', () => {
  const descriptors=new Map(['WebSocket','localStorage','location'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const previous={state:game.state,remote:game.remote};
  Object.defineProperty(globalThis,'WebSocket',{configurable:true,value:Wire});
  Object.defineProperty(globalThis,'location',{configurable:true,value:{protocol:'http:',host:'localhost:8790'}});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null,setItem:()=>{}}});
  const client=new NetworkClient();
  try {
    game.state=null;game.remote=null;
    client.connect({id:'0000000000000000',token:'test'});
    const wire=client.socket as unknown as Wire;
    wire.receive({type:'joined',id:'0000000000000000',actor:5,seat:2,host:false});
    wire.receive({type:'lobby',actor:4,seat:1,host:false,lobby:{protocol:PROTOCOL,started:false,paused:false,speed:1,seats:[{name:'A'},{name:'C'}]}});
    assert.equal(client.seat,1);
    assert.equal(client.actor,4,'serwer przeniósł gracza z frakcji 5 do 4');
    client.command({kind:'diplo',faction:4,action:'mat'});
    assert.equal(JSON.parse(wire.messages.at(-1)!).command.faction,0,'gospodarz w widoku gościa to nadal gospodarz na serwerze');
    assert.equal(client.canonical(5),5,'pozostałe frakcje zachowują identyfikatory');
  } finally {
    client.disconnect();game.state=previous.state;game.remote=previous.remote;
    for(const [key,descriptor]of descriptors){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}
  }
});
test('prawdziwy NetworkClient: nowe trasy w jednym ticku, stare ACK, patch i odmowa',{timeout:5000},()=>{
  const descriptors=new Map(['WebSocket','localStorage','location'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const store=new Map<string,string>();
  Object.defineProperty(globalThis,'WebSocket',{configurable:true,value:Wire});
  Object.defineProperty(globalThis,'location',{configurable:true,value:{protocol:'http:',host:'localhost:8790'}});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v)}});
  const client=new NetworkClient(),motion=new OwnedMotion();let active=true,received=0;
  game.on('network-owned-reset',(owned,time,speed,now)=>{if(active)motion.reset(owned as OwnedSample[],Number(time),Number(now),Number(speed));});
  game.on('network-owned-motion',(owned,time,speed,now)=>{if(active){received++;motion.push(owned as OwnedSample[],Number(time),Number(now),Number(speed));}});
  game.on('network-order-response',(seq,accepted,now)=>{if(active)motion.result(Number(seq),!!accepted,Number(now));});
  game.on('network-local-order',(value,seq,now)=>{
    if(!active)return;const c=value as {units:number[];x:number;y:number};
    motion.order(Number(seq),localMovePlans(game.state!,c.units,new Map(c.units.map(id=>[id,motion.position(id)!])),c.x,c.y,1),Number(now));
  });
  try{
    game.state=null;game.remote=null;
    const s=createWorld(777,.85,{names:['A','B'],aiCount:0});prime(s);
    s.map.terrain.fill(T.MEADOW);s.map.elev.fill(1);s.map.explored.fill(1);
    const view=project(s,0,newKnowledge(s),{offers:[],nextOffer:1}),initial=ownedSamples(s,0,new Map(),1);
    const u=view.units.find(u=>u.faction===0)!;
    client.connect({id:'0000000000000000',token:'test'});const wire=client.socket as unknown as Wire;
    wire.receive({type:'lobby',host:true,lobby:{protocol:PROTOCOL,started:true,paused:false,speed:1}});
    wire.receive({type:'snapshot',revision:1,state:view,fx:[],owned:initial});
    const state=JSON.stringify(game.state);
    client.command({kind:'move',units:[u.id],x:u.x+3,y:u.y});const seq1=JSON.parse(wire.messages.at(-1)!).seq;
    client.command({kind:'move',units:[u.id],x:u.x-3,y:u.y});const seq2=JSON.parse(wire.messages.at(-1)!).seq;
    const packet=(serial:number,seq:number)=>({type:'motion',serial,tick:0,time:0,speed:1,units:view.units.map(u=>[u.id,u.x,u.y]),owned:initial.map(p=>({...p,seq:p.id===u.id?seq:p.seq}))});
    wire.receive(packet(1,seq1));assert.equal(motion.stats().pending,1);
    wire.receive({type:'result',seq:seq1});assert.equal(motion.stats().pending,1);
    wire.receive(packet(2,seq2));assert.equal(motion.stats().pending,0);assert.equal(received,2);
    wire.receive(packet(1,seq1));assert.equal(received,2);
    // próbki ruchu przesuwają wyłącznie położenie jednostek w widoku stanu, nic poza tym
    const strip=(v:string)=>JSON.stringify(JSON.parse(v),(k,x)=>k==='x'||k==='y'?undefined:x);
    assert.equal(strip(JSON.stringify(game.state)),strip(state),'Próbki ruchu nie mogą nadpisywać stanu poza położeniem');
    const position={...motion.position(u.id)!};
    wire.receive({type:'patch',revision:2,state:{time:.1,units:view.units.map(v=>({...v,x:v.x+2})),tiles:[],network:{}},fx:[]});
    assert.deepEqual(motion.position(u.id),position,'Patch nie zmienia pozycji wizualnej');
    client.command({kind:'move',units:[u.id],x:u.x+3,y:u.y});const seq3=JSON.parse(wire.messages.at(-1)!).seq;
    assert.equal(motion.stats().pending,1);wire.receive({type:'error',seq:seq3,error:'Odrzucono'});assert.equal(motion.stats().pending,0);
    assert.equal(wire.messages.filter(v=>JSON.parse(v).type==='snapshot').length,0,'Poprawny transport nie wywołuje awaryjnych snapshotów');
  }finally{
    active=false;client.disconnect();game.state=null;game.remote=null;
    for(const [key,descriptor]of descriptors){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}
  }
});
