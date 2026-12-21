// Izolowany Quick Tunnel: dwa klienty na tym samym komputerze, ruch naprawdę przez
// publiczny HTTPS/WSS. Nie jest pomiarem dwóch odległych urządzeń ani partii ludzi.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { performance } from 'node:perf_hooks';
import { WebSocket } from 'ws';
import { gunzipSync } from 'node:zlib';
import { createHost } from '../server/index.ts';
import { PROTOCOL } from '../src/net/protocol.ts';
const arg=(key,fallback)=>process.argv.find(a=>a.startsWith(`--${key}=`))?.slice(key.length+3)??fallback;
const root=resolve(import.meta.dirname,'..'),out=resolve('test-results/perf-01'),dir=await mkdtemp(resolve(tmpdir(),'perf-01-public-'));
const binary=resolve(arg('binary','tools/cloudflared.exe'));
const checks={transport:'Quick Tunnel HTTPS/WSS, two Node clients on one Windows computer; no remote devices',status:'UNAVAILABLE'};
checks.trustStore=process.execArgv.includes('--use-system-ca')?'system CA store; TLS verification enabled':'Node default CA store; TLS verification enabled';
const host=await createHost({root,port:0,localPort:0,requireTunnel:true,dataDir:dir});
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));let tunnel;const clients=[];
class Client{
  seq=0;messages=[];arrivals=[];compressed=0;payloadBytes=0;jsonBytes=0;recording=false;
  constructor(url){this.ws=new WebSocket(url.replace('https:','wss:')+'/socket',{origin:url});this.ws.on('error',()=>{});this.ws.on('message',(raw,binary)=>{if(binary)this.compressed++;const text=binary?gunzipSync(raw).toString():String(raw),value=JSON.parse(text);if(this.recording){this.payloadBytes+=raw.length;this.jsonBytes+=Buffer.byteLength(text);}this.messages.push({at:performance.now(),value});if(value.type==='motion')this.arrivals.push(performance.now());});}
  async wait(predicate){const end=performance.now()+15000;while(performance.now()<end){const item=this.messages.find(m=>predicate(m.value));if(item)return item;await sleep(10);}throw Error('Public WS timeout');}
  async join(id,token,name){if(this.ws.readyState!==1)await new Promise((ok,no)=>{this.ws.once('open',ok);this.ws.once('error',no);});this.ws.send(JSON.stringify({type:'join',id,token,name,protocol:PROTOCOL,wire:'gzip-v1'}));return this.wait(m=>m.type==='joined');}
  send(type,body={}){this.ws.send(JSON.stringify({type,seq:++this.seq,...body}));return this.seq;}
  async close(){if(this.ws.readyState===3)return;await new Promise(ok=>{const timer=setTimeout(()=>{this.ws.terminate();ok();},1000);this.ws.once('close',()=>{clearTimeout(timer);ok();});this.ws.close();});}
}
const dist=xs=>{const sorted=[...xs].sort((a,b)=>a-b),at=p=>sorted[Math.min(sorted.length-1,Math.floor(sorted.length*p))]??null;return {n:xs.length,median:at(.5),p95:at(.95),p99:at(.99),max:sorted.at(-1)??null};};
try{
  assert.equal(createHash('sha256').update(await readFile(binary)).digest('hex'),'86aee4017b26625cee8484c113558f48effa4cd47f7aa05fcf425604e5d2b23c','Przypięte binarium launchera');
  const config=resolve(dir,'empty.yml');await writeFile(config,'{}\n');let output='',publicUrl='';
  tunnel=spawn(binary,['tunnel','--config',config,'--no-autoupdate','--no-prechecks','--protocol','auto','--url',`http://127.0.0.1:${host.port}`],{windowsHide:true,stdio:['ignore','pipe','pipe']});
  for(const stream of [tunnel.stdout,tunnel.stderr])stream.on('data',raw=>{output=(output+String(raw)).slice(-20000);publicUrl ||= output.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/)?.[0]??'';});
  const deadline=performance.now()+60000;while(!publicUrl&&performance.now()<deadline&&tunnel.exitCode===null)await sleep(500);
  if(!publicUrl)throw Error('Quick Tunnel did not return a public address');
  checks.address=publicUrl;checks.healthErrors=[];
  console.log(JSON.stringify({phase:'address',url:publicUrl}));
  let healthy=false;for(let i=0;i<24&&!healthy;i++){try{const response=await fetch(publicUrl+'/health',{signal:AbortSignal.timeout(3000)});healthy=response.ok&&(await response.json()).ok===true;if(!healthy)checks.healthErrors.push('HTTP '+response.status);}catch(error){checks.healthErrors.push(error.cause?.code??error.message);}if(!healthy)await sleep(2000);}
  if(!healthy)throw Error('Public /health unavailable');host.setPublicUrl(publicUrl);checks.health=true;
  assert.equal((await fetch(publicUrl+'/api/sessions')).status,403);checks.publicAdminBlocked=true;
  const response=await fetch(host.localUrl+'/api/lobbies',{method:'POST',headers:{origin:host.localUrl,'content-type':'application/json'},body:JSON.stringify({dedicated:true,maxPlayers:2,aiCount:5,difficulty:.85})});assert.equal(response.status,201);const created=await response.json();
  const a=new Client(publicUrl),b=new Client(publicUrl);clients.push(a,b);const token=created.inviteUrl.split('.').at(-1);
  await a.join(created.id,token,'A');await b.join(created.id,token,'B');for(const c of clients)c.send('ready',{ready:true});await a.wait(m=>m.type==='lobby'&&m.lobby.seats.length===2&&m.lobby.seats.every(s=>s.ready));a.send('start');
  let snapshots=await Promise.all(clients.map(c=>c.wait(m=>m.type==='snapshot')));
  const size=Number(arg('battle','0'));
  if(size){
    const {makeBattle}=await import('./battle-fixture.ts'),world=await import('../src/sim/world.ts'),view=await import('../server/view.ts');
    const mods={...(await import('../src/sim/mapgen.ts')),...(await import('../src/sim/build.ts')),...(await import('../src/sim/sim.ts')),...(await import('../src/sim/units.ts')),world,...(await import('../src/sim/player.ts')),...(await import('../src/content/terrain.ts')),...(await import('../src/content/buildings.ts'))};
    const lobby=host.lobbies.get(created.id);lobby.manualPause=true;lobby.state=makeBattle(mods,size,1201,{towns:8});for(const seat of lobby.seats)seat.memory=view.newKnowledge(lobby.state);world.fxQueue.length=0;for(const c of clients)c.messages=[];host.broadcast(lobby,[],true);
    snapshots=await Promise.all(clients.map(c=>c.wait(m=>m.type==='snapshot'&&m.state.units.length>100)));lobby.manualPause=false;
  }
  checks.scenario=size?`battle-${size}-per-side-14-towns-338-buildings`:'new-world-five-AI';
  for(const s of snapshots){assert.equal(s.value.state.seed,0);assert.ok(s.value.state.factions.filter(f=>f.id!==0).every(f=>Object.values(f.res).every(v=>v===0)));}
  const rtts=[[],[]],started=performance.now();for(const c of clients)c.recording=true;
  for(let i=0;i<20;i++){
    await Promise.all(clients.map(async(c,j)=>{const u=snapshots[j].value.state.units.find(u=>u.faction===0),at=performance.now(),seq=c.send('command',{command:{kind:'move',units:[u.id],x:u.x+(i%2?2:-2),y:u.y}});const ack=await c.wait(m=>m.type==='result'&&m.seq===seq);rtts[j].push(ack.at-at);}));await sleep(200);
  }
  const seconds=(performance.now()-started)/1000;checks.payload=clients.map(c=>({seconds,wirePayloadKiBPerSecond:c.payloadBytes/1024/seconds,jsonKiBPerSecond:c.jsonBytes/1024/seconds}));
  checks.extensions=clients.map(c=>c.ws.extensions);checks.compressedFrames=clients.map(c=>c.compressed);assert.ok(checks.compressedFrames.every(n=>n>0));checks.serverTransport=host.transportStats();checks.commandRttMs=rtts.map(dist);checks.motionGapsMs=clients.map(c=>dist(c.arrivals.slice(1).map((t,i)=>t-c.arrivals[i])));checks.privateResources=true;checks.dedicated=true;checks.aiCount=size?0:5;checks.status='PASS';
  console.log(JSON.stringify(checks));
}catch(error){checks.error=error.message;console.log(JSON.stringify(checks));process.exitCode=1;}
finally{await Promise.allSettled(clients.map(c=>c.close()));await host.close();tunnel?.kill();await writeFile(resolve(arg('json',resolve(out,'public-tunnel.json'))),JSON.stringify(checks,null,2));}
