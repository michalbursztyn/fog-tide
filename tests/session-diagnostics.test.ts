import test from 'node:test';
import assert from 'node:assert/strict';
import { network } from '../src/net/client';
import { game } from '../src/game';
import { copySummary } from '../src/ui/summary';
import { PROTOCOL } from '../src/net/protocol';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import { newKnowledge, project } from '../server/view';
import { derived } from '../src/sim/world';
import { updateEconomy } from '../src/sim/economy';

class Wire {
  static OPEN=1;readyState=1;
  onmessage:((e:{data:string})=>void)|null=null;
  onclose:((e:{code:number})=>void)|null=null;
  messages:string[]=[];
  received:string[]=[];
  send(text:string){this.messages.push(text);}
  close(){this.readyState=3;}
  receive(value:object){const text=JSON.stringify(value);this.received.push(text);this.onmessage?.({data:text});}
}

test('local diagnostics survive reconnect/disconnect, reset for another session and are copied without credentials',async()=>{
  const descriptors=new Map(['WebSocket','location','localStorage','navigator','performance'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const previous={state:game.state,remote:game.remote};let copied='',clock=100;
  Object.defineProperty(globalThis,'WebSocket',{configurable:true,value:Wire});
  Object.defineProperty(globalThis,'location',{configurable:true,value:{protocol:'https:',host:'secret-host.invalid'}});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null,setItem:()=>{}}});
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async(text:string)=>{copied=text;}}}});
  Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>clock}});
  try{
    game.state=null;game.remote=null;
    assert.match(network.diagnosticsText(),/brak danych/);
    const session='abcdefabcdefabcd',token='DO_NOT_EXPORT_CREDENTIAL';
    network.connect({id:session,token});
    const wire=network.socket as unknown as Wire;
    const s=createWorld(555,.85,{names:['A','B'],aiCount:0});prime(s);updateEconomy(s,.1);
    const view=project(s,0,newKnowledge(s),{offers:[],nextOffer:1});
    wire.receive({type:'snapshot',revision:1,state:view,fx:[]});
    assert.ok(view.network!.food);
    assert.deepEqual(derived(game.state!).food,{0:view.network!.food},'klient przyjmuje tylko własny bilans jedzenia');
    const order=(delay:number,accepted=true)=>{
      network.command({kind:'stop',units:[game.state!.units.find(u=>u.faction===0)!.id]});
      const {seq}=JSON.parse((network.socket as unknown as Wire).messages.at(-1)!);
      clock+=delay;
      (network.socket as unknown as Wire).receive(accepted?{type:'result',seq}:{type:'error',seq,error:'DO_NOT_EXPORT_RAW_ERROR_OR_CREDENTIAL'});
    };
    order(300);
    wire.receive({type:'motion',serial:1,tick:1,time:.1,speed:1,units:[],owned:[]});
    wire.receive({type:'motion',serial:2,tick:2,time:.2,speed:1,units:[],owned:[]});
    wire.onclose?.({code:4001});
    assert.match(network.diagnosticsText(),/Nieoczekiwane rozłączenia: 1/);
    network.connect({id:session,token:'REPLACEMENT_SECRET'});
    const resumedWire=network.socket as unknown as Wire;
    resumedWire.receive({type:'joined',id:session,token:'REPLACEMENT_SECRET',actor:0,seat:0,host:true});
    game.state!.time=125;
    order(1100,false);network.disconnect();
    const report=network.diagnosticsText();
    assert.match(report,/Rozkaz → odpowiedź \(także odmowy\): próbek 2/);
    assert.match(report,/średnio 700.0 ms, maksimum 1100.0 ms; co najmniej 250 ms: 2, w tym co najmniej 1000 ms: 1/);
    assert.match(report,/Odstępy próbek ruchu: próbek 1/);
    assert.match(report,/Ping RTT: brak danych/);
    assert.match(report,/Nieoczekiwane rozłączenia: 1/);
    assert.match(report,/Rozkazy: wysłane 2, zaakceptowane 1, odrzucone 1, bez odnotowanej odpowiedzi 0/);
    assert.match(report,/maksimum przy 2:05 gry,/);
    assert.match(report,/Odpowiedź na rozkaz 1100.0 ms · 2:05 gry,/);
    const received=[...wire.received,...resumedWire.received];
    const wireBytes=received.reduce((n,text)=>n+Buffer.byteLength(text,'utf8'),0);
    assert.match(report,new RegExp(`Odbiór WS: ${received.length} ramek, ${wireBytes} B danych`));
    for(const secret of [session,token,'REPLACEMENT_SECRET','secret-host.invalid','DO_NOT_EXPORT_RAW_ERROR_OR_CREDENTIAL'])assert.ok(!report.includes(secret));
    assert.equal(await copySummary(game.state!),true);
    assert.match(copied,/Przypływ Mgły/);assert.match(copied,new RegExp(`protokół: ${PROTOCOL}`));
    assert.ok(copied.includes(report));assert.match(copied,/Oś opóźnień v1/);
    assert.match(copied,/zbiera się automatycznie, również przy zamkniętym F8/);
    network.connect({id:'1234567890abcdef',token});
    assert.match(network.diagnosticsText(),/Rozkaz → odpowiedź \(także odmowy\): brak danych/);
    assert.match(network.diagnosticsText(),/Nieoczekiwane rozłączenia: 0/);
    assert.match(network.diagnosticsText(),/Odbiór WS: 0 ramek, 0 B danych/);
    assert.doesNotMatch(network.diagnosticsText(),/Największe zarejestrowane skoki/);
    for(let i=0;i<8;i++)order(300+i*100);
    const bounded=network.diagnosticsText();
    assert.equal(bounded.split('\n').filter(l=>l.startsWith('  Odpowiedź na rozkaz')).length,5);
    assert.ok(bounded.indexOf('Odpowiedź na rozkaz 1000.0 ms')<bounded.indexOf('Odpowiedź na rozkaz 900.0 ms'));
    assert.doesNotMatch(bounded,/  Odpowiedź na rozkaz 300.0 ms/);
    // Ta sama odpowiedź nie nabija licznika drugi raz; rozkaz bez połączenia jest jawnie osobny.
    const lastSeq=JSON.parse((network.socket as unknown as Wire).messages.at(-1)!).seq;
    (network.socket as unknown as Wire).receive({type:'result',seq:lastSeq});
    assert.match(network.diagnosticsText(),/Rozkazy: wysłane 8, zaakceptowane 8, odrzucone 0/);
    network.disconnect();network.command({kind:'stop',units:[]});
    assert.match(network.diagnosticsText(),/niewysłane przez brak połączenia 1/);
  }finally{
    network.disconnect();game.state=previous.state;game.remote=previous.remote;
    for(const [key,descriptor]of descriptors){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}
  }
});
