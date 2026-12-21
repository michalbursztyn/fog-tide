import test from 'node:test';
import { PROTOCOL } from '../src/net/protocol';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, sep } from 'node:path';
import { WebSocket } from 'ws';
import { createConnection } from 'node:net';
import { createHost } from '../server/index';
import { project } from '../server/view';
import type { GameState } from '../src/sim/types';
import { OwnedMotion } from '../src/net/owned-motion';
import { applyEntities, readOwned } from '../src/net/client';
import { localMovePlans } from '../src/net/trajectory';
import { spawnUnit } from '../src/sim/build';
import { updateVision } from '../src/sim/vision';
import { T } from '../src/content/terrain';

type Host=Awaited<ReturnType<typeof createHost>>;
class Client {
  ws:WebSocket;
  messages:any[]=[];
  seq=0;
  state:GameState|null=null;
  revision=0;
  constructor(url:string,origin=url){
    this.ws=new WebSocket(url.replace('http','ws')+'/socket',{origin});
    this.ws.on('message',raw=>{
      const m=JSON.parse(String(raw));this.messages.push(m);
      // trasy własnych jednostek przychodzą w zapisie zwartym; tu jak w prawdziwym kliencie
      if('owned' in m){m.packed=m.owned;m.owned=readOwned(m.owned);}
      if(m.type==='snapshot'){this.state=m.state;this.revision=m.revision;}
      if(m.type==='patch'){
        assert.ok(this.state);assert.ok(m.revision>this.revision);this.revision=m.revision;
        const {tiles,network,...rest}=m.state;
        for(const key of ['units','buildings','settlements','sites'] as const)if(key in rest){applyEntities(this.state,key,rest[key]);delete rest[key];}
        Object.assign(this.state,rest);Object.assign(this.state.network!,network);
        for(const [i,t,e,si,o,cr,cu,ex,v,a] of tiles??[]){
          const s=this.state;s.map.terrain[i]=t;s.map.elev[i]=e;s.map.silt[i]=si;s.map.owner[i]=o;s.map.creep[i]=cr;s.map.cut[i]=cu;s.map.explored[i]=ex;s.network!.visible[i]=v;s.network!.anchor[i]=a;
        }
      }
    });
  }
  async wait(predicate:(m:any)=>boolean,from=0,timeout=5000):Promise<any>{
    const begin=Date.now();
    while(Date.now()-begin<timeout){const result=this.messages.slice(from).find(predicate);if(result)return result;await new Promise(r=>setTimeout(r,20));}
    throw Error('Nie otrzymano oczekiwanej wiadomości: '+JSON.stringify(this.messages.slice(-4).map(m=>m.type)));
  }
  async join(id:string,token:string,name?:string,diagnostics=false){
    await new Promise<void>((ok,no)=>{if(this.ws.readyState===WebSocket.OPEN)ok();else{this.ws.once('open',ok);this.ws.once('error',no);}});
    this.ws.send(JSON.stringify({type:'join',id,token,name,protocol:PROTOCOL,...(diagnostics?{diagnostics:1}:{})}));return this.wait(m=>m.type==='joined');
  }
  send(type:string,body:object={}){const at=this.messages.length;this.ws.send(JSON.stringify({type,seq:++this.seq,...body}));return at;}
  async command(command:object){const at=this.send('command',{command});return this.wait(m=>m.type==='result'||m.type==='error',at);}
  async close(){if(this.ws.readyState===WebSocket.CLOSED)return;await new Promise<void>(r=>{const t=setTimeout(()=>{this.ws.terminate();r();},1000);this.ws.once('close',()=>{clearTimeout(t);r();});this.ws.close();});}
}
async function lobby(host:Host,names=['Ala','Bartek'],diagnostics=false){
  const response=await fetch(host.url+'/api/lobbies',{method:'POST',headers:{origin:host.url,'content-type':'application/json'},body:JSON.stringify({name:names[0],maxPlayers:names.length,aiCount:2,difficulty:.85})});
  assert.equal(response.status,201);const created=await response.json() as {id:string;token:string;inviteUrl:string};
  const clients:Client[]=[],tokens:string[]=[];
  for(let i=0;i<names.length;i++){
    const c=new Client(host.url);clients.push(c);
    const joined=await c.join(created.id,i===0?created.token:created.inviteUrl.split('.').pop()!,names[i],i===0&&diagnostics);tokens.push(joined.token??created.token);
    const at=c.send('ready',{ready:true});await c.wait(m=>m.type==='lobby'&&m.lobby.seats[i].ready,at);
  }
  const at=clients[0].send('start');await clients[0].wait(m=>m.type==='snapshot',at);for(const c of clients)await c.wait(m=>m.type==='snapshot');
  return {created,clients,tokens,world:host.lobbies.get(created.id)!};
}
async function clean(path:string){assert.ok(resolve(path).startsWith(resolve(tmpdir())+sep));assert.ok(path.includes('fog-mp-'));await rm(path,{recursive:true,force:true});}

test('archiwalne zapisy nie blokują nowej partii, a limit otwartych lobby pozostaje',{timeout:20000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'fog-mp-'));let host=await createHost({port:0,dataDir:dir});
  const all:Client[]=[];
  try{
    const run=await lobby(host);all.push(...run.clients);await host.persist(run.world);
    await Promise.all(all.map(c=>c.close()));await host.close();
    const originalFile=resolve(dir,run.created.id+'.json'),original=await readFile(originalFile,'utf8');
    for(let i=0;i<16;i++){
      const saved=JSON.parse(original);saved.lobby.id=i.toString(16).padStart(16,'0');
      await writeFile(resolve(dir,saved.lobby.id+'.json'),JSON.stringify(saved));
    }
    host=await createHost({port:0,dataDir:dir});
    assert.equal(host.lobbies.size,17);
    const archived=await (await fetch(host.localUrl+'/api/sessions')).json() as {sessions:unknown[]};
    assert.equal(archived.sessions.length,17);
    const create=()=>fetch(host.localUrl+'/api/lobbies',{method:'POST',headers:{origin:host.localUrl,'content-type':'application/json'},body:JSON.stringify({name:'Nowa partia',maxPlayers:2,aiCount:0,difficulty:.85})});
    for(let i=0;i<16;i++){const response=await create();assert.equal(response.status,201,await response.text());}
    const full=await create();assert.equal(full.status,400);assert.match((await full.json() as {error:string}).error,/16 otwartych lobby/);
    // Samo odtworzenie i otwieranie nowych poczekalni nie przepisuje archiwalnego zapisu.
    assert.equal(await readFile(originalFile,'utf8'),original);
  }finally{await Promise.all(all.map(c=>c.close()));await host.close();await clean(dir);}
});

test('stara lub nieoznaczona wersja klienta nie otrzymuje świata ani nie zajmuje miejsca',{timeout:15000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'fog-mp-')),host=await createHost({port:0,dataDir:dir});const all:Client[]=[];
  try{
    const run=await lobby(host);all.push(...run.clients);
    for(const protocol of [undefined,PROTOCOL-1,PROTOCOL+1]){
      const c=new Client(host.url);all.push(c);await new Promise<void>((ok,no)=>{c.ws.once('open',ok);c.ws.once('error',no);});
      c.ws.send(JSON.stringify({type:'join',id:run.created.id,token:run.tokens[1],protocol}));
      const refusal=await c.wait(m=>m.type==='error');assert.match(refusal.error,/Odśwież stronę/);
      await new Promise(r=>setTimeout(r,50));
      assert.ok(!c.messages.some(m=>['joined','snapshot','patch','motion'].includes(m.type)));
      assert.equal(run.world.seats.length,2);assert.equal(run.clients[1].ws.readyState,WebSocket.OPEN,'stara karta nie wypiera działającego gracza');
    }
  }finally{for(const c of all)await c.close();await host.close();await clean(dir);}
});

test('strumień ruchu respektuje ukrycie w lesie tak samo jak prywatny widok',{timeout:15000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'fog-mp-')),host=await createHost({port:0,dataDir:dir});const all:Client[]=[];
  try{
    const run=await lobby(host);all.push(...run.clients);const guest=run.clients[1],s=run.world.state!;
    const cap=s.settlements.find(st=>st.faction===4&&st.isCapital)!;
    for(const u of s.units)if(u.faction===4){u.x=cap.x+.5;u.y=cap.y+.5;u.path=[];u.order=null;u.autoTarget=null;u.stance='defensive';u.guardX=u.x;u.guardY=u.y;}
    const x=cap.x+(cap.x<s.map.w/2?6:-6),y=cap.y;
    s.map.terrain[y*s.map.w+x]=T.FOREST;s.map.elev[y*s.map.w+x]=.9;
    const hidden=spawnUnit(s,'warden',0,x+.5,y+.5);hidden.stance='defensive';
    const buried=spawnUnit(s,'gravel_crawler',3,cap.x+(x>cap.x?-6:6)+.5,y+1.5);buried.bound=true;buried.wild={home:-1,mode:'buried',until:0};
    updateVision(s);const at=guest.messages.length;host.broadcast(run.world);
    await new Promise(r=>setTimeout(r,1000));
    const packets=guest.messages.slice(at).filter(m=>m.type==='motion');assert.ok(packets.length>=4);
    assert.ok(!guest.state!.units.some(u=>u.id===hidden.id));
    for(const p of packets){assert.ok(!p.units.some((row:number[])=>row[0]===hidden.id),'ukryty wojownik nie może wyciekać samymi współrzędnymi');assert.ok(!p.units.some((row:number[])=>row[0]===buried.id));}
    // Ogar odsłania zasadzkę z czterech pól; po odsunięciu węch nie zostawia
    // współrzędnych w strumieniu, mimo że samo pole nadal widać ze stolicy.
    const hound=spawnUnit(s,'dusk_hound',4,hidden.x+(x>cap.x?-4:4),hidden.y);hound.stance='defensive';
    const scentedAt=guest.messages.length;
    await guest.wait(m=>m.type==='motion'&&m.units.some((row:number[])=>row[0]===hidden.id),scentedAt);
    await guest.wait(m=>['snapshot','patch'].includes(m.type)&&guest.state!.units.some(u=>u.id===hidden.id),scentedAt);
    hound.x=cap.x+.5;hound.y=cap.y+.5;hound.guardX=hound.x;hound.guardY=hound.y;hound.autoTarget=null;hound.order=null;hound.path=[];
    const hideAt=guest.messages.length;
    await guest.wait(m=>['snapshot','patch'].includes(m.type)&&!guest.state!.units.some(u=>u.id===hidden.id),hideAt);
    const hiddenAgainAt=guest.messages.length;await new Promise(r=>setTimeout(r,350));
    const hiddenAgain=guest.messages.slice(hiddenAgainAt).filter(m=>m.type==='motion');assert.ok(hiddenAgain.length>=2);
    assert.ok(hiddenAgain.every(m=>!m.units.some((row:number[])=>row[0]===hidden.id)),'koniec węchu ukrywa pozycję także między migawkami');
    const scout=s.units.find(u=>u.faction===4&&u.type==='scout')!;scout.x=hidden.x+(x>cap.x?-1:1);scout.y=hidden.y;
    scout.guardX=scout.x;scout.guardY=scout.y;updateVision(s);
    const visibleAt=guest.messages.length;host.broadcast(run.world);
    await guest.wait(m=>m.type==='motion'&&m.units.some((row:number[])=>row[0]===hidden.id),visibleAt);
  }finally{await Promise.all(all.map(c=>c.close()));await host.close();await clean(dir);}
});

test('dwa klienty: rozkazy, prywatne widoki, głosowanie, zapis i powrót po restarcie',{timeout:30000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'fog-mp-'));let host=await createHost({port:0,dataDir:dir});const all:Client[]=[];
  try{
    const {created,clients,tokens,world}=await lobby(host);all.push(...clients);const [a,b]=clients;
    assert.equal(a.state!.factions[0].name,'Ala');assert.equal(b.state!.factions[0].name,'Bartek');
    assert.notDeepEqual(a.state!.map.explored,b.state!.map.explored);assert.equal(b.state!.factions[0].defId,'kin');
    const unit=world.state!.units.find(u=>u.faction===4)!;
    // serwer symuluje w tle, więc porównujemy tylko to, co mógłby zmienić rozkaz
    const orderState=()=>JSON.stringify({order:unit.order,path:unit.path,stance:unit.stance,guardX:unit.guardX,guardY:unit.guardY,faction:unit.faction});
    const before=orderState();
    assert.equal((await a.command({kind:'stop',units:[unit.id],actor:4})).type,'error');assert.equal(orderState(),before);
    assert.equal((await b.command({kind:'move',units:[unit.id],x:unit.x+2,y:unit.y})).type,'result');assert.equal(unit.order?.kind,'move');
    const replay=a.messages.length;a.ws.send(JSON.stringify({type:'command',seq:a.seq,command:{kind:'stop',units:[unit.id]}}));await a.wait(m=>m.type==='error'&&m.error.includes('numer'),replay);
    const at=a.send('speed',{speed:2});await a.wait(m=>m.type==='lobby'&&m.lobby.vote?.count===1,at);assert.equal(world.speed,1);
    const vote=b.send('speed',{speed:2});await b.wait(m=>m.type==='lobby'&&m.lobby.speed===2&&!m.lobby.vote,vote);assert.equal(world.speed,2);
    const saveAt=a.send('suspend');await a.wait(m=>m.type==='lobby'&&m.lobby.paused,saveAt);
    const save=a.send('save');await a.wait(m=>m.type==='result'&&m.text.includes('zapisana'),save);assert.ok(world.savedAt);
    const snapshot=b.send('snapshot');await b.wait(m=>m.type==='snapshot',snapshot);
    assert.deepEqual(b.state,JSON.parse(JSON.stringify(project(world.state!,4,world.seats[1].memory!,world.action))));
    const time=world.state!.time;await new Promise(r=>setTimeout(r,250));assert.equal(world.state!.time,time);
    const raw=JSON.parse(await readFile(resolve(dir,created.id+'.json'),'utf8'));assert.equal(raw.lobby.state.time,time);assert.ok(!JSON.stringify(raw.lobby.seats).includes(tokens[1]));
    assert.equal((await b.command({kind:'stop',units:[unit.id]})).type,'error');
    await host.close();host=await createHost({port:0,dataDir:dir});
    const c=new Client(host.url),d=new Client(host.url);all.push(c,d);await c.join(created.id,tokens[0]);await d.join(created.id,tokens[1]);await d.wait(m=>m.type==='snapshot');
    const restored=host.lobbies.get(created.id)!;assert.equal(restored.state!.time,time);assert.ok(restored.manualPause);assert.equal(restored.state!.map.explored,restored.state!.multiplayer!.players[0].explored);
    assert.deepEqual(d.state!.map,b.state!.map);assert.equal(d.state!.factions[0].name,'Bartek');
    await c.close();await d.wait(m=>m.type==='lobby'&&!m.lobby.seats[0].connected);
    const c2=new Client(host.url);all.push(c2);await c2.join(created.id,tokens[0]);assert.equal(restored.disconnectUntil,0);
    const speed=c2.send('speed',{speed:1});await c2.wait(m=>m.type==='lobby'&&m.lobby.vote?.count===1,speed);
    const speed2=d.send('speed',{speed:1});await d.wait(m=>m.type==='lobby'&&!m.lobby.paused,speed2);
    const progress=d.messages.length;await d.wait(m=>m.type==='patch'&&m.state.time>time,progress);assert.ok(restored.state!.time>time);
  }finally{await Promise.all(all.map(c=>c.close()));await host.close();await clean(dir);}
});

test('czterech klientów, izolacja lobby, odrzucanie złych zaproszeń i źródeł',{timeout:20000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'fog-mp-')),host=await createHost({port:0,dataDir:dir});const all:Client[]=[];
  try{
    const badOrigin=await fetch(host.url+'/api/lobbies',{method:'POST',headers:{origin:'http://localhost:9999','content-type':'application/json'},body:'{}'});assert.equal(badOrigin.status,403);
    const four=await lobby(host,['A','B','C','D']);all.push(...four.clients);assert.deepEqual(four.clients.map(c=>c.state!.factions[0].name),['A','B','C','D']);
    assert.deepEqual(four.clients.map(c=>c.state!.network!.humans.length),[4,4,4,4]);
    for(const c of four.clients){assert.equal(c.state!.settlements.filter(st=>st.faction===0).length,1);assert.equal(c.state!.buildings.filter(b=>b.faction===0).length,3);}
    const second=await lobby(host,['E','F']);all.push(...second.clients);assert.notEqual(second.created.id,four.created.id);
    assert.ok(!JSON.stringify(second.clients[0].state).includes('"name":"A"'));
    const invalid=new Client(host.url);all.push(invalid);await new Promise<void>((ok,no)=>{invalid.ws.once('open',ok);invalid.ws.once('error',no);});
    invalid.ws.send(JSON.stringify({type:'join',id:four.created.id,token:second.tokens[0],name:'Nieproszony',protocol:PROTOCOL}));await invalid.wait(m=>m.type==='error');assert.equal(four.world.seats.length,4);
    const denied=new WebSocket(host.url.replace('http','ws')+'/socket',{origin:'http://evil.example'});
    await new Promise<void>(r=>{denied.on('error',e=>{assert.match(e.message,/403/);r();});});
    const hidden=await fetch(host.url+'/server/index.ts');assert.equal(hidden.status,404);assert.ok(!(await hidden.text()).includes('C:\\'));
  }finally{await Promise.all(all.map(c=>c.close()));await host.close();await clean(dir);}
});

test('uszkodzony ostatni zapis odtwarza poprzednią kompletną kopię',{timeout:15000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'fog-mp-'));let host=await createHost({port:0,dataDir:dir});const all:Client[]=[];
  try{
    const run=await lobby(host);all.push(...run.clients);run.world.manualPause=true;await host.persist(run.world);await host.persist(run.world);
    const time=run.world.state!.time;await host.close();await writeFile(resolve(dir,run.created.id+'.json'),'{truncated');
    host=await createHost({port:0,dataDir:dir});assert.equal(host.lobbies.get(run.created.id)!.state!.time,time);assert.ok(host.lobbies.get(run.created.id)!.manualPause);
  }finally{await Promise.all(all.map(c=>c.close()));await host.close();await clean(dir);}
});

test('zamknięcie kończy również klienta z niedokończonym żądaniem HTTP',{timeout:7000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'fog-mp-')),host=await createHost({port:0,dataDir:dir});
  const socket=createConnection(host.port,'127.0.0.1');socket.on('error',()=>{});
  try{
    await new Promise<void>(r=>socket.once('connect',r));
    socket.write(`POST /api/lobbies HTTP/1.1\r\nHost: localhost\r\nOrigin: ${host.url}\r\nContent-Type: application/json\r\nContent-Length: 999\r\n\r\n{}`);
    await new Promise(r=>setTimeout(r,30));const at=Date.now();await host.close();assert.ok(Date.now()-at<4000);
  }finally{socket.destroy();await host.close();await clean(dir);}
});



test('tunel: publiczne wejście blokuje administrację mimo loopback i fałszywych nagłówków',{timeout:20000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'fog-mp-')),host=await createHost({port:0,localPort:0,requireTunnel:true,dataDir:dir});const all:Client[]=[];
  const publicOrigin='https://pierwszy-test.trycloudflare.com',secondOrigin='https://drugi-test.trycloudflare.com',publicEntry=`http://127.0.0.1:${host.port}`;
  const create=()=>fetch(host.localUrl+'/api/lobbies',{method:'POST',headers:{origin:host.localUrl,'content-type':'application/json'},body:JSON.stringify({name:'Gospodarz',maxPlayers:2,aiCount:0,difficulty:.85})});
  try{
    assert.equal((await create()).status,503);assert.throws(()=>host.setPublicUrl('https://evil.example'),/Nieprawidłowy/);assert.equal((await create()).status,503);host.setPublicUrl(publicOrigin);
    const c=await (await create()).json() as {id:string;token:string;inviteUrl:string};assert.ok(c.inviteUrl.startsWith(publicOrigin+'/#join='));
    for(const [method,path] of [['GET','/api/sessions'],['POST','/api/lobbies'],['POST','/api/recover/'+c.id],['GET','/api/connection'],['POST','/api/shutdown']]){
      const response=await fetch(publicEntry+path,{method,headers:{origin:host.localUrl,'cf-connecting-ip':'127.0.0.1','x-forwarded-for':'127.0.0.1','content-type':'application/json'},...(method==='POST'?{body:'{}'}:{})});
      assert.equal(response.status,403);
    }
    assert.equal((await fetch(host.localUrl+'/api/lobbies',{method:'POST',headers:{origin:publicOrigin,'content-type':'application/json'},body:'{}'})).status,403);
    const leakedHost=new Client(publicEntry,publicOrigin);all.push(leakedHost);
    await new Promise<void>((ok,no)=>{leakedHost.ws.once('open',ok);leakedHost.ws.once('error',no);});
    leakedHost.ws.send(JSON.stringify({type:'join',id:c.id,token:c.token,protocol:PROTOCOL}));await leakedHost.wait(m=>m.type==='error'&&m.error.includes('lokalny'));
    const a=new Client(host.localUrl),b=new Client(publicEntry,publicOrigin);all.push(a,b);
    await a.join(c.id,c.token);const joined=await b.join(c.id,c.inviteUrl.split('.').pop()!,'Gość');assert.equal(joined.host,false);
    for(const type of ['start','save','suspend','invite','return-link']){const at=b.send(type,{seat:1});await b.wait(m=>m.type==='error'&&m.error.includes('lokalnego'),at);}
    a.send('ready',{ready:true});b.send('ready',{ready:true});await a.wait(m=>m.type==='lobby'&&m.lobby.seats.every((s:any)=>s.ready));a.send('start');await b.wait(m=>m.type==='snapshot');
    assert.equal(b.state!.factions[0].name,'Gość');assert.equal(host.lobbies.size,1);
    const active=host.lobbies.get(c.id)!,u=active.state!.units.find(u=>u.faction===4)!;
    assert.equal((await b.command({kind:'move',units:[u.id],x:u.x+1,y:u.y})).type,'result');assert.equal(u.order?.kind,'move');
    assert.equal((await b.command({kind:'move',units:[active.state!.units.find(u=>u.faction===0)!.id],x:u.x,y:u.y})).type,'error');
    const at=a.messages.length;host.setPublicUrl(secondOrigin);await a.wait(m=>m.type==='invite'&&m.url.startsWith(secondOrigin),at);
    const linkAt=a.send('return-link',{seat:1}),link=await a.wait(m=>m.type==='return-link',linkAt);assert.ok(link.url.startsWith(secondOrigin+'/#resume='));assert.ok(active.savedAt);
    const revoked=new Client(publicEntry,secondOrigin);all.push(revoked);await new Promise<void>((ok,no)=>{revoked.ws.once('open',ok);revoked.ws.once('error',no);});revoked.ws.send(JSON.stringify({type:'join',id:c.id,token:joined.token,protocol:PROTOCOL}));await revoked.wait(m=>m.type==='error');
    const returned=new Client(publicEntry,secondOrigin);all.push(returned);await returned.join(c.id,link.url.split('.').pop()!);await returned.wait(m=>m.type==='snapshot');assert.equal(returned.state!.factions[0].name,'Gość');
    const paused=a.send('suspend');await a.wait(m=>m.type==='lobby'&&m.lobby.paused,paused);
    const saved=a.send('save');await a.wait(m=>m.type==='result'&&m.text.includes('zapisana'),saved);
    assert.equal((await fetch(host.localUrl+'/api/sessions')).status,200);
    host.setPublicUrl();const offlineAt=a.send('invite');await a.wait(m=>m.type==='invite'&&m.url==='',offlineAt);
    const health=await fetch(publicEntry+'/health');assert.equal(health.status,200);
  }finally{await Promise.all(all.map(c=>c.close()));await host.close();await clean(dir);}
});

test('ruch sieciowy 10 Hz nie zawiera ukrytych jednostek ani mapy', {timeout:20000}, async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'fog-mp-'));
  const host=await createHost({port:0,dataDir:dir});
  const all:Client[]=[];
  try {
    const run=await lobby(host);all.push(...run.clients);
    const guest=run.clients[1], start=guest.messages.length;
    await new Promise(r=>setTimeout(r,1200));
    const motion=guest.messages.slice(start).filter(m=>m.type==='motion');
    assert.ok(motion.length>=5,`Zbyt malo probek ruchu: ${motion.length}`);
    assert.ok(motion.length<=17,`Zbyt wiele probek ruchu: ${motion.length}`);
    const times=motion.map(m=>m.time);
    assert.ok(times.every((v,i)=>Number.isFinite(v)&&(i===0||v>times[i-1])));
    const localIds=new Set(run.world.state!.units.filter(u=>u.faction===4).map(u=>u.id));
    const hiddenIds=new Set(run.world.state!.units.filter(u=>u.faction===0).map(u=>u.id));
    assert.ok(localIds.size>=1);
    for(const packet of motion){
      assert.equal(packet.map,undefined);
      assert.equal(packet.state,undefined);
      assert.ok(packet.units.every((u:unknown)=>Array.isArray(u)&&(u as number[]).length===3));
      // własne jednostki są opisane trasami (migawka + zmiany), nie wierszami pozycji
      for(const id of localIds)assert.ok(!packet.units.some((row:number[])=>row[0]===id));
      assert.ok(Array.isArray(packet.gone));
      for(const id of hiddenIds)assert.ok(!packet.units.some((row:number[])=>row[0]===id),
        'Ruch nie moze ujawniac przeciwnika spod mgly wojny');
      assert.ok(packet.owned.every((sample:{id:number})=>localIds.has(sample.id)));
      assert.ok(packet.owned.every((sample:{id:number})=>!hiddenIds.has(sample.id)));
      assert.ok([1,2,4].includes(packet.speed));
    }
    const snapshot=guest.messages.filter(m=>m.type==='snapshot').at(-1)!;
    for(const id of localIds)assert.ok(snapshot.owned.some((sample:{id:number})=>sample.id===id),'Migawka zawiera trasę każdej własnej jednostki');
    const at=guest.send('ping',{id:42});
    const pong=await guest.wait(m=>m.type==='pong'&&m.id===42,at);
    assert.ok(Number.isFinite(pong.serverAt));
  } finally {
    await Promise.all(all.map(c=>c.close()));
    await host.close();
    await clean(dir);
  }
});

test('WebSocket: 30 przekierowań, odrzucenie z seq, prywatne trasy i izolowany snapshot',{timeout:15000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'fog-mp-')),host=await createHost({port:0,dataDir:dir});const all:Client[]=[];
  try{
    const run=await lobby(host);all.push(...run.clients);const [a,b]=run.clients;
    const own=b.state!.units.find(u=>u.faction===0)!,foreign=a.state!.units.find(u=>u.faction===0)!;
    const motion=new OwnedMotion();motion.reset(ownedFrom(b),b.state!.time,performance.now(),1);
    const origin={...motion.position(own.id)!};const at=b.messages.length;
    for(let i=0;i<30;i++){
      const seq=b.seq+1,x=own.x+(i%2?2:-2),y=own.y+(i%3?0:2),now=performance.now();
      motion.order(seq,localMovePlans(b.state!,[own.id],new Map([[own.id,motion.position(own.id)!]]),x,y,1),now);
      b.send('command',{command:{kind:'move',units:[own.id],x,y}});
    }
    const finalSeq=b.seq;await b.wait(m=>m.type==='motion'&&m.owned?.some((p:any)=>p.id===own.id&&p.seq===finalSeq),at);
    const messages=b.messages.slice(at),responses=messages.filter(m=>m.type==='result');
    assert.equal(responses.length,30);assert.equal(messages.filter(m=>m.type==='error').length,0);
    const samples=messages.filter(m=>m.type==='motion');
    assert.ok(samples.length>=1);assert.ok(samples.every((p,i)=>i===0||p.serial>samples[i-1].serial));
    // Thirty ACKs need not repeat the exact same heartbeat thirty times while the
    // final plan is pending. The actual committed final sequence must still arrive.
    assert.ok(samples.some(p=>p.owned.some((u:any)=>u.id===own.id&&u.seq===finalSeq)));
    assert.ok(samples.every((p,i)=>i===0||p.time!==samples[i-1].time||p.owned.length||p.gone.length||JSON.stringify(p.units)!==JSON.stringify(samples[i-1].units)),
      'Identical same-time heartbeats contain no new route and should be suppressed');
    assert.ok(samples.every(m=>m.owned.every((p:any)=>b.state!.units.some(u=>u.id===p.id&&u.faction===0))));
    for(const packet of samples){const now=performance.now();const before={...motion.position(own.id)!};
      motion.push(packet.owned,packet.time,now,packet.speed,packet.gone);assert.ok(Math.hypot(motion.position(own.id)!.x-before.x,motion.position(own.id)!.y-before.y)<.15);}
    assert.ok(Math.hypot(motion.position(own.id)!.x-origin.x,motion.position(own.id)!.y-origin.y)<1);
    const badAt=b.send('command',{command:{kind:'stop',units:[foreign.id]}}),badSeq=b.seq;
    const error=await b.wait(m=>m.type==='error'&&m.seq===badSeq,badAt);assert.ok(error.error);
    const hostAt=a.messages.length,snapshotAt=b.send('snapshot');await b.wait(m=>m.type==='snapshot',snapshotAt);
    assert.equal(a.messages.slice(hostAt).filter(m=>m.type==='snapshot').length,0);
  }finally{await Promise.all(all.map(c=>c.close()));await host.close();await clean(dir);}
});
function ownedFrom(c:Client){return c.messages.filter(m=>m.type==='snapshot').at(-1).owned;}

test('diagnostic capability exposes only own aggregate stages, is rate limited and never enters saves',{timeout:15000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'fog-mp-')),host=await createHost({port:0,dataDir:dir});let clients:Client[]=[];
  try{
    const run=await lobby(host,['Ala','Bartek'],true);clients=run.clients;const [a,b]=clients;
    const own=a.state!.units.find(u=>u.faction===0)!,foreign=b.state!.units.find(u=>u.faction===0)!;
    assert.equal(a.messages.find(m=>m.type==='joined').diagnostics,1);assert.equal(b.messages.find(m=>m.type==='joined').diagnostics,undefined);
    const start=a.messages.length,good=a.send('command',{command:{kind:'stop',units:[own.id]}}),seq=a.seq;
    await a.wait(m=>m.type==='result'&&m.seq===seq,good);
    await a.wait(m=>m.type==='motion'&&m.owned.some((p:any)=>p.id===own.id&&p.seq===seq),start);
    const bad=a.send('command',{command:{kind:'stop',units:[foreign.id]}}),badSeq=a.seq;
    assert.equal((await a.wait(m=>m.type==='error'&&m.seq===badSeq,bad)).code,'INVALID_TARGET');
    run.world.manualPause=true;const frozen=JSON.stringify(run.world.state);
    const request=a.send('diagnostics');const report=await a.wait(m=>m.type==='diagnostics',request);
    assert.equal(report.metrics.accepted,1);assert.equal(report.metrics.rejected,1);assert.equal(report.metrics.reasons.INVALID_TARGET,1);
    assert.ok(report.metrics.player.firstPlan.n>=1);assert.ok(report.metrics.player.allPlans.n>=1);
    const publicText=JSON.stringify(report);for(const key of ['token','invite','units','position','faction','targets','remaining'])assert.ok(!publicText.includes(key),key);
    const count=a.messages.filter(m=>m.type==='diagnostics').length;
    a.send('diagnostics');await new Promise(ok=>setTimeout(ok,150));assert.equal(a.messages.filter(m=>m.type==='diagnostics').length,count);
    assert.equal(b.messages.some(m=>m.type==='diagnostics'),false);assert.equal(JSON.stringify(run.world.state),frozen);
    await host.persist(run.world);const save=await readFile(resolve(dir,run.created.id+'.json'),'utf8');
    for(const key of ['compressionQueue','plannerSlice','diagnostics','planRequests'])assert.ok(!save.includes(key),key);
  }finally{await Promise.all(clients.map(c=>c.close()));await host.close();await clean(dir);}
});
