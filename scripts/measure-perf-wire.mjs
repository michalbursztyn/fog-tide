// Prawdziwy host + dwa WS. Emulacja w TCP obejmuje WS (także kompresję),
// zachowuje kolejność i mierzy bajty na łączu, nie długość rozpakowanego JSON.
import assert from 'node:assert/strict';
import { performance, monitorEventLoopDelay } from 'node:perf_hooks';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WebSocket } from 'ws';
import { createHash } from 'node:crypto';
import { shapedLink } from './lib/shaped-link.mjs';
import { makeBattle } from './battle-fixture.ts';
import { applyEntities, readOwned } from '../src/net/client.ts';
import { OwnedMotion } from '../src/net/owned-motion.ts';
import { OrderedReceiver } from '../src/net/wire.ts';
import { MotionInbox } from '../src/net/motion-inbox.ts';

const arg = (key, fallback) => process.argv.find(a => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
const streams = arg('streams', '2') === '2';
const diagnostics = arg('diagnostics', 'true') === 'true';
const root = resolve(arg('root', '.')), load = p => import(pathToFileURL(resolve(root, p)).href);
const { createHost } = await load('server/index.ts'), { PROTOCOL } = await load('src/net/protocol.ts');
const view = await load('server/view.ts'), world = await load('src/sim/world.ts');
const mods = { ...(await load('src/sim/mapgen.ts')), ...(await load('src/sim/build.ts')), ...(await load('src/sim/sim.ts')), ...(await load('src/sim/units.ts')), world, ...(await load('src/sim/player.ts')), ...(await load('src/content/terrain.ts')), ...(await load('src/content/buildings.ts')) };
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
const distribution = values => { const xs = [...values].sort((a, b) => a - b); const at = p => xs[Math.min(xs.length - 1, Math.floor(xs.length * p))] ?? null; return { n: xs.length, median: at(.5), p95: at(.95), p99: at(.99), max: xs.at(-1) ?? null }; };
class Client {
  seq = 0; messages = []; counts = {}; bytes = {}; gaps = []; lastMotion = 0; rtts = []; sent = new Map(); state = null; revision = 0; receiveMs = []; model = new OwnedMotion(); recording = false;
  constructor(url, origin, compression = true) {
    this.inbox = new MotionInbox();
    this.ws = new WebSocket(url.replace('http', 'ws') + '/socket', { origin, perMessageDeflate: compression });
    this.ws.on('error', () => {});
    const motion = (message, at) => {
      this.model.push(readOwned(message.owned), message.time, at, message.speed, message.gone);
      if (this.recording && this.lastMotion) this.gaps.push(at - this.lastMotion);
      this.lastMotion = at;
    };
    this.incoming = new OrderedReceiver((text, parsed, textUnits) => {
      const at = performance.now(), message = parsed ?? JSON.parse(text);
      this.messages.push(message); if (this.messages.length > 200) this.messages.shift();
      if (message.type === 'snapshot') { this.state = message.state; this.revision = message.revision; this.model.clear(); this.model.reset(readOwned(message.owned), message.state.time, at, 1); for (const packet of this.inbox.snapshot(message.base ?? 0)) motion(packet, at); }
      if (message.type === 'patch') {
        assert.ok(message.revision > this.revision); if (message.baseRevision !== undefined) assert.equal(message.baseRevision, this.revision); this.revision = message.revision;
        const { tiles, network, ...rest } = message.state;
        for (const key of ['units', 'buildings', 'settlements', 'sites', 'factions']) if (key in rest) { applyEntities(this.state, key, rest[key]); delete rest[key]; }
        Object.assign(this.state, rest); Object.assign(this.state.network, network);
        for (const [i,t,e,si,o,cr,cu,ex,v,a,habitat] of tiles ?? []) {
          const m = this.state.map; m.terrain[i]=t;m.elev[i]=e;m.silt[i]=si;m.owner[i]=o;m.creep[i]=cr;m.cut[i]=cu;m.explored[i]=ex;(m.habitat ??=[])[i]=habitat??-1;this.state.network.visible[i]=v;this.state.network.anchor[i]=a;
        }
      }
      if (message.type === 'motion') {
        if (this.inbox.accept(message)) motion(message, at);
      }
      if (message.type === 'result' || message.type === 'error') {
        if (this.sent.has(message.seq)) { this.rtts.push(at - this.sent.get(message.seq)); this.sent.delete(message.seq); }
      }
      if (this.recording) { this.counts[message.type]=(this.counts[message.type]??0)+1;this.bytes[message.type]=(this.bytes[message.type]??0)+(textUnits ?? text.length);this.receiveMs.push(performance.now()-at); }
    }, () => { throw Error('Wire decode failed'); }, undefined, { streams });
    this.ws.on('message', (raw, binary) => this.incoming.push(binary ? Uint8Array.from(raw).buffer : String(raw)));
  }
  async wait(predicate, timeout = 15000) { const end = performance.now() + timeout; while (performance.now() < end) { const m=this.messages.find(predicate);if(m)return m;await sleep(10); } throw Error('Wire timeout: '+this.messages.slice(-5).map(m=>m.type)); }
  async join(id, token, name) { if (this.ws.readyState!==WebSocket.OPEN) await new Promise((ok,no)=>{this.ws.once('open',ok);this.ws.once('error',no);});this.ws.send(JSON.stringify({type:'join',id,token,name,protocol:PROTOCOL,wire:'gzip-v1',...(streams?{streams:2}:{}),...(diagnostics?{diagnostics:1}:{})}));return this.wait(m=>m.type==='joined'); }
  send(type, body={}) { const seq=++this.seq;if(type==='command')this.sent.set(seq,performance.now());this.ws.send(JSON.stringify({type,seq,...body}));return seq; }
  async close() { this.incoming.close(); if(this.ws.readyState===WebSocket.CLOSED)return;await new Promise(ok=>{const timer=setTimeout(()=>{this.ws.terminate();ok();},1000);this.ws.once('close',()=>{clearTimeout(timer);ok();});this.ws.close();}); }
}
const profiles = {
  lan: {},
  wan: { latencyMs: 65, jitterMs: 45, bytesPerSecond: 64*1024 },
  slow: { latencyMs: 65, jitterMs: 45, bytesPerSecond: 16*1024 },
  stalled: { latencyMs: 35, jitterMs: 20, bytesPerSecond: 64*1024, pauseAtMs: 2000, pauseForMs: 1800 },
};
const rows=[];
for(let repeat=0;repeat<Number(arg('repeats','2'));repeat++)for(const name of arg('cases','lan,wan,slow,stalled').split(',')){
  assert.ok(profiles[name]);
  const dedicated=name!=='lan',dir=await mkdtemp(resolve(tmpdir(),'perf-01-wire-'));
  const host=await createHost({port:0,...(dedicated?{localPort:0}:{}),dataDir:dir,root});
  const aLink=await shapedLink(host.url),bLink=await shapedLink(host.url);const clients=[];
  const lag=monitorEventLoopDelay({resolution:10});
  let animation;
  try{
    const response=await fetch(host.localUrl+'/api/lobbies',{method:'POST',headers:{origin:host.localUrl,'content-type':'application/json'},body:JSON.stringify({name:'A',dedicated,maxPlayers:2,aiCount:0,difficulty:.85})});
    assert.equal(response.status,201);const created=await response.json();const token=created.inviteUrl.split('.').at(-1);
    const a=new Client(aLink.url,host.url,arg('compression','true')!=='false'),b=new Client(bLink.url,host.url,arg('compression','true')!=='false');clients.push(a,b);
    const aa=await a.join(created.id,dedicated?token:created.token,'A'),bb=await b.join(created.id,token,'B');
    for(const c of clients)c.send('ready',{ready:true});await a.wait(m=>m.type==='lobby'&&m.lobby.seats.length===2&&m.lobby.seats.every(s=>s.ready));
    a.send('start');for(const c of clients)await c.wait(m=>m.type==='snapshot');
    const lobby=host.lobbies.get(created.id);lobby.manualPause=true;lobby.state=makeBattle(mods,240,1201,{towns:8});for(const seat of lobby.seats)seat.memory=view.newKnowledge(lobby.state);world.fxQueue.length=0;
    const initialStateSha256=createHash('sha256').update(JSON.stringify(lobby.state)).digest('hex');
    const initialWorks={tier2:lobby.state.buildings.filter(b=>b.tier===2).length,tier3:lobby.state.buildings.filter(b=>b.tier===3).length,upgrading:lobby.state.buildings.filter(b=>b.upgrade).length};
    for(const c of clients)c.messages=[];host.broadcast(lobby,[],true);for(const c of clients)await c.wait(m=>m.type==='snapshot'&&m.state.units.length>100);await sleep(150);
    aLink.configure({});bLink.configure(profiles[name]);
    for(const c of clients){c.recording=true;c.lastMotion=0;}lobby.manualPause=false;
    const started=performance.now(),time=lobby.state.time,cpu=process.cpuUsage(),elu=performance.eventLoopUtilization();lag.enable();
    const commanded=lobby.seats.map(seat=>{const own=lobby.state.units.filter(u=>u.faction===seat.faction).slice(0,Number(arg('group','125')));return {ids:own.map(u=>u.id),x:own[0].x,y:own[0].y};});
    const interval=Number(arg('interval','100'));assert.ok(interval>=25);
    const seconds=Number(arg('seconds','10')),orderCount=Math.floor(seconds*1000/interval);
    const queues=[],serverQueues=[];let order=0;
    animation=setInterval(()=>{for(const c of clients)c.model.advance(performance.now());},16);
    while(order<orderCount){
      for(const [i,c] of clients.entries()){
        const group=commanded[i];
        c.send('command',{command:{kind:'move',units:group.ids,x:group.x+(order%2?2:-2),y:group.y}});
      }
      order++;
      if(host.transportStats)serverQueues.push(...host.transportStats().map(p=>p.bufferedBytes));
      queues.push(...clients.map(c=>c.ws.bufferedAmount));await sleep(Math.max(0,started+order*interval-performance.now()));
    }
    await sleep(Math.max(0,started+seconds*1000-performance.now()));
    const elapsed=performance.now()-started,usage=process.cpuUsage(cpu),loop=performance.eventLoopUtilization(elu);lag.disable();clearInterval(animation);
    const report=c=>({counts:{...c.counts},jsonTextUnits:{...c.bytes},receiver:{...c.incoming.metrics},commandRttMs:distribution(c.rtts),motionGapsMs:distribution(c.gaps),receiveMs:distribution(c.receiveMs),pendingCommands:c.sent.size,extensions:c.ws.extensions,owned:c.model.stats()});
    const row={case:name,repeat,dedicated,streams,diagnostics,profile:profiles[name],commandSchedule:{countPerClient:orderCount,intervalMs:interval,groups:commanded},seconds:elapsed/1000,simRate:(lobby.state.time-time)/(elapsed/1000),cpuMs:(usage.user+usage.system)/1000,eventLoopUtilization:loop.utilization,eventLoopDelayMs:{median:lag.percentile(50)/1e6,p95:lag.percentile(95)/1e6,p99:lag.percentile(99)/1e6,max:lag.max/1e6},outboundClientQueue:distribution(queues),serverQueue:distribution(serverQueues),fast:report(a),shaped:report(b),fastLink:aLink.stats(),shapedLink:bLink.stats()};
    for(const c of clients)c.recording=false;
    // Po opróżnieniu łącza klient musi mieć kompletny punkt odniesienia.
    lobby.manualPause=true;aLink.configure({});bLink.configure({});await sleep(1500);const revision=lobby.revision;host.broadcast(lobby);for(const c of clients)await c.wait(m=>m.type==='patch'&&m.revision>revision);
    for(const [i,c] of clients.entries()){
      const expected=view.project(lobby.state,lobby.seats[i].faction,lobby.seats[i].memory,lobby.action),copy=JSON.parse(JSON.stringify(expected));
      for(const key of ['map','buildings','settlements','sites','factions','flags','network'])assert.deepEqual(c.state[key],copy[key],key);
      // Przy powrocie widoczności patch dopisuje jednostkę; kolejność tablicy klienta
      // nie jest częścią kontraktu (tak samo porównują istniejące testy delta).
      const noPos=xs=>xs.map(({x,y,...u})=>u).sort((a,b)=>a.id-b.id);assert.deepEqual(noPos(c.state.units),noPos(copy.units));
      assert.equal(c.state.seed,0);assert.ok(c.state.factions.filter(f=>f.id!==0).every(f=>Object.values(f.res).every(v=>v===0)));
      assert.ok(c.state.units.filter(u=>u.faction!==0).every(u=>u.path.length===0&&u.order===null));
    }
    row.initialStateSha256=initialStateSha256;row.initialWorks=initialWorks;
    row.recoveryOwned=clients.map(c=>c.model.stats());
    // Rzeczywiste zamknięcie TCP i powrót z nową migawką, bez przejmowania miejsca.
    const credential=bb.token??token;await b.close();const reconnect=new Client(bLink.url,host.url);clients.push(reconnect);await reconnect.join(created.id,credential,'B');await reconnect.wait(m=>m.type==='snapshot');assert.equal(reconnect.state.time,lobby.state.time);
    row.privateViews='equal-after-drain';row.reconnect='snapshot-equal';rows.push(row);console.log(JSON.stringify(row));
  }finally{clearInterval(animation);lag.disable();await Promise.allSettled(clients.map(c=>c.close()));await aLink.close();await bLink.close();await host.close();}
}
await writeFile(arg('json','test-results/perf-01/wire.json'),JSON.stringify({root,transport:'loopback TCP proxy shaping actual WS bytes in both directions; no remote devices',rows},null,2),{flag:'wx'});
