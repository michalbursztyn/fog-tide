import test from 'node:test';
import { PROTOCOL } from '../src/net/protocol';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {WebSocket} from 'ws';
import {createHost} from '../server/index';

type Host=Awaited<ReturnType<typeof createHost>>;
class Client {
  ws:WebSocket;messages:any[]=[];seq=0;
  constructor(url:string,origin=url){this.ws=new WebSocket(url.replace('http','ws')+'/socket',{origin});this.ws.on('message',raw=>this.messages.push(JSON.parse(String(raw))));}
  async wait(predicate:(m:any)=>boolean,from=0):Promise<any>{
    const end=Date.now()+6000;
    while(Date.now()<end){const m=this.messages.slice(from).find(predicate);if(m)return m;await new Promise(r=>setTimeout(r,15));}
    throw Error('Brak oczekiwanej wiadomości: '+this.messages.slice(-4).map(m=>m.type).join(', '));
  }
  async join(id:string,token:string,name?:string,manager=true){
    await new Promise<void>((ok,no)=>{if(this.ws.readyState===WebSocket.OPEN)ok();else{this.ws.once('open',ok);this.ws.once('error',no);}});
    this.ws.send(JSON.stringify({type:'join',id,token,name,manager,protocol:PROTOCOL}));return this.wait(m=>m.type==='joined'||m.type==='error');
  }
  send(type:string,body:object={}){const at=this.messages.length;this.ws.send(JSON.stringify({type,seq:++this.seq,...body}));return at;}
  async denied(type:string,body:object={}){const from=this.send(type,body);return this.wait(m=>m.type==='error'&&m.seq===this.seq,from);}
  async close(){if(this.ws.readyState===WebSocket.CLOSED)return;await new Promise<void>(ok=>{const t=setTimeout(()=>{this.ws.terminate();ok();},1000);this.ws.once('close',()=>{clearTimeout(t);ok();});this.ws.close();});}
}
async function create(host:Host){
  const r=await fetch(host.localUrl+'/api/lobbies',{method:'POST',headers:{origin:host.localUrl,'content-type':'application/json'},body:JSON.stringify({dedicated:true,maxPlayers:2,aiCount:0,difficulty:.85})});
  assert.equal(r.status,201);return await r.json() as {id:string;token:string;inviteUrl:string};
}
async function ready(c:Client,seat:number){const from=c.send('ready',{ready:true});await c.wait(m=>m.type==='lobby'&&m.lobby.seats[seat]?.ready,from);}
async function cleanup(dir:string){assert.ok(dir.startsWith(resolve(tmpdir(),'mgla-dedicated-')));await rm(dir,{recursive:true,force:true});}

test('sam serwer: dwóch publicznych graczy, brak trzeciej frakcji, panel bez świata i zamknięcie bez pauzy',{timeout:20000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'mgla-dedicated-')),host=await createHost({port:0,localPort:0,requireTunnel:true,dataDir:dir});
  host.setPublicUrl('https://dedicated-test.trycloudflare.com');const clients:Client[]=[];
  try{
    const created=await create(host),world=host.lobbies.get(created.id)!;
    const admin=new Client(host.localUrl);clients.push(admin);
    const joined=await admin.join(created.id,created.token);assert.equal(joined.manager,true);assert.equal(joined.seat,-1);assert.equal(joined.actor,-1);assert.equal(world.seats.length,0);
    assert.match((await admin.denied('ready',{ready:true})).error,/nie jest graczem/);
    const entry=`http://127.0.0.1:${host.port}`,origin='https://dedicated-test.trycloudflare.com';
    const a=new Client(entry,origin),b=new Client(entry,origin);clients.push(a,b);
    const token=created.inviteUrl.split('.').at(-1)!;
    const aa=await a.join(created.id,token,'Laptop'),bb=await b.join(created.id,token,'Kolega');
    assert.equal(aa.seat,0);assert.equal(bb.seat,1);assert.equal(aa.host,false);assert.equal(bb.host,false);assert.equal(aa.manager,false);assert.equal(aa.inviteUrl,undefined);
    assert.equal(world.seats.length,2);
    for(const type of ['save','suspend','invite','return-link'])assert.match((await a.denied(type,{seat:1})).error,/lokalnego/);
    assert.match((await b.denied('start')).error,/lokalnego/);
    assert.match((await a.denied('start')).error,/gotowi/);
    await ready(a,0);await ready(b,1);a.send('start');
    const first=await a.wait(m=>m.type==='snapshot'),second=await b.wait(m=>m.type==='snapshot');
    assert.deepEqual(world.state!.multiplayer!.humans,[0,4]);assert.equal(first.state.factions[0].name,'Laptop');assert.equal(second.state.factions[0].name,'Kolega');
    assert.equal(world.state!.settlements.filter(st=>[0,4].includes(st.faction)&&st.isCapital).length,2);
    assert.equal(admin.messages.some(m=>['snapshot','patch','motion'].includes(m.type)),false);
    assert.match((await admin.denied('snapshot')).error,/nie jest graczem/);
    assert.match((await admin.denied('command',{command:{kind:'surrender',confirm:true}})).error,/nie jest graczem/);
    for(const [client,faction] of [[a,0],[b,4]] as const){
      const unit=world.state!.units.find(u=>u.faction===faction)!;
      const from=client.send('command',{command:{kind:'stop',units:[unit.id]}});
      await client.wait(m=>m.type==='result',from);
    }
    const serialized=JSON.stringify(a.messages);assert.ok(!serialized.includes(world.managerTokenHash!));assert.ok(!serialized.includes(created.token));
    const before=world.state!.time;await admin.close();
    await a.wait(m=>m.type==='patch'&&m.state.time>before);
    assert.equal(world.disconnectUntil,0);assert.equal(world.manualPause,false);
    const replacement=new Client(entry,origin);clients.push(replacement);
    const denied=await replacement.join(created.id,created.token);assert.equal(denied.type,'error');assert.match(denied.error,/tylko lokalnie/);
    const local=new Client(host.localUrl);clients.push(local);assert.equal((await local.join(created.id,created.token)).manager,true);
    const save=local.send('save');await local.wait(m=>m.type==='result',save);
    const saved=JSON.parse(await readFile(resolve(dir,created.id+'.json'),'utf8'));assert.equal(saved.lobby.seats.length,2);assert.ok(saved.lobby.managerTokenHash);
  }finally{await Promise.all(clients.map(c=>c.close()));await host.close();await cleanup(dir);}
});

test('sam serwer: zapis i restart zachowują obu graczy, odzyskanie panelu nie zmienia klucza pierwszego gracza',{timeout:20000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'mgla-dedicated-'));let host=await createHost({port:0,localPort:0,dataDir:dir});const clients:Client[]=[];
  try{
    const created=await create(host),token=created.inviteUrl.split('.').at(-1)!;
    const a=new Client(host.url),b=new Client(host.url);clients.push(a,b);
    const first=await a.join(created.id,token,'Ala'),second=await b.join(created.id,token,'Bartek');
    await ready(a,0);await ready(b,1);a.send('start');await a.wait(m=>m.type==='snapshot');
    const world=host.lobbies.get(created.id)!;world.manualPause=true;await host.persist(world);const before=world.state!.time;
    await host.close();host=await createHost({port:0,localPort:0,dataDir:dir});
    const restored=host.lobbies.get(created.id)!;assert.ok(restored.managerTokenHash);assert.equal(restored.state!.time,before);assert.equal(restored.seats.length,2);
    const response=await fetch(host.localUrl+'/api/recover/'+created.id,{method:'POST',headers:{origin:host.localUrl}});assert.equal(response.status,200);
    const recovery=await response.json() as {id:string;token:string};
    const manager=new Client(host.localUrl),aa=new Client(host.url),bb=new Client(host.url);clients.push(manager,aa,bb);
    assert.equal((await manager.join(recovery.id,recovery.token)).manager,true);
    assert.equal((await aa.join(created.id,first.token)).seat,0);assert.equal((await bb.join(created.id,second.token)).seat,1);
    await aa.wait(m=>m.type==='snapshot');await bb.wait(m=>m.type==='snapshot');
    aa.send('speed',{speed:1});bb.send('speed',{speed:1});await aa.wait(m=>m.type==='lobby'&&!m.lobby.paused);
    assert.equal(restored.manualPause,false);assert.equal(restored.disconnectUntil,0);
    await aa.close();await manager.wait(m=>m.type==='lobby'&&!m.lobby.seats[0].connected);
    const from=manager.send('return-link',{seat:0});const link=await manager.wait(m=>m.type==='return-link',from);
    const replacement=new Client(host.url);clients.push(replacement);const newToken=link.url.split('.').at(-1)!;
    assert.equal((await replacement.join(created.id,newToken)).seat,0);await replacement.wait(m=>m.type==='snapshot');
    assert.equal(restored.disconnectUntil,0);
    assert.equal(manager.messages.some(m=>['snapshot','patch','motion'].includes(m.type)),false);
  }finally{await Promise.all(clients.map(c=>c.close()));await host.close();await cleanup(dir);}
});

test('sam serwer: pierwszy gracz może zwolnić miejsce przed startem, następny przejmuje rozpoczęcie partii',{timeout:15000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'mgla-dedicated-')),host=await createHost({port:0,dataDir:dir});const clients:Client[]=[];
  try{
    const created=await create(host),token=created.inviteUrl.split('.').at(-1)!;
    const a=new Client(host.url),b=new Client(host.url);clients.push(a,b);
    await a.join(created.id,token,'Pierwszy');await b.join(created.id,token,'Drugi');
    a.send('leave');await a.wait(m=>m.type==='left');await b.wait(m=>m.type==='lobby'&&m.seat===0&&m.lobby.seats.length===1);
    const c=new Client(host.url);clients.push(c);assert.equal((await c.join(created.id,token,'Trzeci')).seat,1);
    await ready(b,0);await ready(c,1);b.send('start');const snapshot=await b.wait(m=>m.type==='snapshot');
    assert.equal(snapshot.state.factions[0].name,'Drugi');assert.deepEqual(host.lobbies.get(created.id)!.seats.map(s=>s.name),['Drugi','Trzeci']);
  }finally{await Promise.all(clients.map(c=>c.close()));await host.close();await cleanup(dir);}
});
