import test from 'node:test';
import assert from 'node:assert/strict';
import { NetworkClient } from '../src/net/client';
import { game } from '../src/game';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import { project, newKnowledge } from '../server/view';
import { PeerTimings, WorldTimings } from '../server/diagnostics';

class Wire {
  static OPEN=1;readyState=1;messages:string[]=[];
  onopen:(()=>void)|null=null;onclose:((event:{code:number})=>void)|null=null;
  onmessage:((event:{data:string})=>void)|null=null;
  send(value:string){this.messages.push(value);}close(){this.readyState=3;}
  receive(value:object){this.onmessage?.({data:JSON.stringify(value)});}
}
test('real client negotiates diagnostics, refreshes reports, cleans visibility hooks and ignores stale connection data',async()=>{
  const descriptors=new Map(['WebSocket','localStorage','location','document'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const previous={state:game.state,remote:game.remote},listeners=new Set<()=>void>();
  Object.defineProperty(globalThis,'WebSocket',{configurable:true,value:Wire});
  Object.defineProperty(globalThis,'location',{configurable:true,value:{protocol:'http:',host:'localhost:8790'}});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null,setItem:()=>{}}});
  const documentMock={hidden:false,addEventListener:(_name:string,fn:()=>void)=>listeners.add(fn),removeEventListener:(_name:string,fn:()=>void)=>listeners.delete(fn)};
  Object.defineProperty(globalThis,'document',{configurable:true,value:documentMock});
  const client=new NetworkClient();
  try{
    const s=createWorld(777,.85,{names:['A','B'],aiCount:0});prime(s);game.state=project(s,0,newKnowledge(s),{offers:[],nextOffer:1});
    const credential={id:'0000000000000000',token:'private-token'};client.connect(credential);
    const first=client.socket as unknown as Wire;first.onopen!();
    assert.equal(JSON.parse(first.messages[0]).diagnostics,1);assert.equal(listeners.size,1);
    first.receive({type:'joined',id:credential.id,actor:0,seat:0,diagnostics:1});
    const pending=client.refreshDiagnostics();assert.equal(JSON.parse(first.messages.at(-1)!).type,'diagnostics');
    const world=new WorldTimings();world.tick.record(2);
    first.receive({type:'diagnostics',metrics:{...new PeerTimings().snapshot(world,0,0),token:'must-not-export'}});await pending;
    let report=client.diagnosticsText();assert.match(report,/Serwer: pojedynczy krok: n=1/);assert.ok(!report.includes('must-not-export'));assert.ok(!report.includes(credential.token));
    documentMock.hidden=true;for(const fn of listeners)fn();documentMock.hidden=false;for(const fn of listeners)fn();
    assert.match(client.diagnosticsText(),/okresy ukrycia karty: 1/);
    const interrupted=client.refreshDiagnostics();client.connect(credential);await interrupted;
    assert.equal(listeners.size,1);
    first.receive({type:'diagnostics',metrics:new PeerTimings().snapshot(world,0,0)});
    report=client.diagnosticsText();assert.match(report,/Serwer: brak nowej próbki/);
    const second=client.socket as unknown as Wire;second.onopen!();second.receive({type:'joined',id:credential.id,actor:0,seat:0});
    const count=second.messages.length;await client.refreshDiagnostics();assert.equal(second.messages.length,count,'old server never receives an unsupported diagnostic request');
    client.disconnect();assert.equal(listeners.size,0);
  }finally{
    client.disconnect();game.state=previous.state;game.remote=previous.remote;
    for(const [key,descriptor]of descriptors){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}
  }
});
