// Dwie prawdziwe przeglądarki, sam serwer i ukształtowany WS drugiego klienta.
// Mierzy klik -> obraz -> ACK -> trasa; sprawdza wybieranie widocznego obiektu.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { createHost } from '../server/index.ts';
import { newKnowledge } from '../server/view.ts';
import { makeBattle } from './battle-fixture.ts';
import { shapedLink } from './lib/shaped-link.mjs';
import * as map from '../src/sim/mapgen.ts';
import * as build from '../src/sim/build.ts';
import * as sim from '../src/sim/sim.ts';
import * as units from '../src/sim/units.ts';
import * as world from '../src/sim/world.ts';
import * as player from '../src/sim/player.ts';
import { T } from '../src/content/terrain.ts';
import { BUILDINGS } from '../src/content/buildings.ts';
const root=resolve(import.meta.dirname,'..'),out=resolve(process.argv.find(a=>a.startsWith('--out='))?.slice(6)??'test-results/perf-01');
await mkdir(out,{recursive:true});
const host=await createHost({root,port:0,localPort:0,dataDir:await mkdtemp(resolve(tmpdir(),'perf-01-controls-'))});
const link=await shapedLink(host.url),servers=[],pages=[],contexts=[],errors=[];let browser;
const {chromium}=createRequire(import.meta.url)('playwright-core');
try{
  for(const [port,target]of [[5414,host.url],[5415,link.url]]){
    const server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,open:false,hmr:false,proxy:{'/socket':{target,changeOrigin:true,ws:true,headers:{origin:host.url}}}}});servers.push(server);await server.listen();
  }
  browser=await chromium.launch({headless:true,channel:'chrome',args:['--disable-webgl','--disable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
  const response=await fetch(host.localUrl+'/api/lobbies',{method:'POST',headers:{origin:host.localUrl,'content-type':'application/json'},body:JSON.stringify({dedicated:true,maxPlayers:2,aiCount:0,difficulty:.85})});assert.equal(response.status,201);const created=await response.json();
  const credential={id:created.id,token:created.inviteUrl.split('.').at(-1)};
  for(const [i,port]of [5414,5415].entries()){
    const context=await browser.newContext({viewport:{width:1440,height:900}});contexts.push(context);const page=await context.newPage();pages.push(page);page.on('pageerror',e=>errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}`,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.scene?.textures.exists('shadow'));
    await page.evaluate(async({credential,name})=>{window.net=(await import('/src/net/client.ts')).network;window.net.connect(credential,name);},{credential,name:i?'B':'A'});
    await page.waitForFunction(()=>window.net.lobby?.seats.length>=1);await page.evaluate(()=>window.net.send('ready',{ready:true}));
  }
  await pages[0].waitForFunction(()=>window.net.lobby.seats.length===2&&window.net.lobby.seats.every(s=>s.ready));await pages[0].evaluate(()=>window.net.send('start'));
  for(const page of pages)await page.waitForFunction(()=>window.game.state?.network);
  const lobby=host.lobbies.get(created.id);lobby.manualPause=true;lobby.state=makeBattle({...map,...build,...sim,...units,world,...player,T,BUILDINGS},20,1201,{towns:8});
  const scouts=[build.spawnUnit(lobby.state,'scout',0,34.5,20.5),build.spawnUnit(lobby.state,'scout',4,70.5,20.5)];
  world.rebuildIndex(lobby.state);sim.prime(lobby.state);for(const seat of lobby.seats)seat.memory=newKnowledge(lobby.state);world.fxQueue.length=0;host.broadcast(lobby,[],true);
  for(const [i,page]of pages.entries()){
    await page.waitForFunction(id=>window.game.state.units.some(u=>u.id===id),scouts[i].id);
    await page.evaluate(id=>{const u=window.game.state.units.find(u=>u.id===id);window.scene.cameras.main.setZoom(1.5).centerOn(u.x*32,u.y*32);window.__probe={id,home:{x:u.x,y:u.y},commands:[],maxSpeedRatio:0,frames:[]};
      const probe=window.__probe;
      window.game.on('network-local-order',(c,seq,at)=>{if(c.kind==='move'&&c.units.includes(id)){const v=window.scene.views.get(id);probe.commands.push({seq,at,origin:{x:v.x/32,y:v.y/32}});}});
      window.game.on('network-order-response',(seq,accepted,at)=>{const row=probe.commands.find(c=>c.seq===seq);if(row){row.accepted=accepted;row.ackMs=at-row.at;}});
      window.game.on('network-owned-motion',(owned,_t,_s,at)=>{for(const sample of owned)if(sample.id===id){const row=probe.commands.find(c=>c.seq===sample.seq);if(row&&row.routeMs===undefined)row.routeMs=at-row.at;}});
      // Próbka dokładnie po aktualizacji sprite'a, z zegarem tego wywołania.
      // Osobny rAF może czytać model przesunięty przez pakiet między klatkami,
      // a jego timestamp pochodzi z początku klatki; iloraz prędkości jest wtedy fałszywy.
      let last=null;const scene=window.scene,native=scene.syncObjects;
      scene.syncObjects=function(...args){const t=performance.now();const result=native.apply(this,args);const v=this.views.get(id);
        if(v&&!probe.done){const p={x:v.x/32,y:v.y/32};for(const c of probe.commands)if(c.visibleMs===undefined&&Math.hypot(p.x-c.origin.x,p.y-c.origin.y)>.02)c.visibleMs=performance.now()-c.at;
          if(last&&t>last.at){const distance=Math.hypot(p.x-last.x,p.y-last.y),dt=(t-last.at)/1000;probe.maxSpeedRatio=Math.max(probe.maxSpeedRatio,distance/dt/2.7);probe.frames.push({at:t,dt,distance,x:p.x,y:p.y});}last={...p,at:t};}
        return result;};
    },scouts[i].id);
    await page.waitForTimeout(250);
    const point=await page.evaluate(id=>{const v=window.scene.views.get(id);return window.scene.worldToScreen(v.x/32,v.y/32);},scouts[i].id);
    await page.mouse.click(point.x,point.y);assert.ok(await page.evaluate(id=>window.game.selection.units.includes(id),scouts[i].id));
  }
  link.configure({latencyMs:65,jitterMs:45,bytesPerSecond:64*1024});lobby.manualPause=false;host.broadcast(lobby);
  for(const page of pages)await page.waitForFunction(()=>window.game.speed>0&&!window.net.lobby.paused);
  await pages[0].waitForTimeout(200);
  for(let n=0;n<6;n++){
    for(const [i,page]of pages.entries()){
      const target=await page.evaluate(n=>{const home=window.__probe.home;return window.scene.worldToScreen(home.x+(n%2?-3:3),home.y+2);},n);
      await page.mouse.click(target.x,target.y,{button:'right'});
    }
    await pages[0].waitForTimeout(700);
  }
  await pages[0].waitForTimeout(600);const results=[];
  for(const [i,page]of pages.entries()){
    const result=await page.evaluate(()=>{window.__probe.done=true;return window.__probe;});assert.equal(result.commands.length,6);assert.ok(result.commands.every(c=>c.accepted&&c.visibleMs!==undefined&&c.routeMs!==undefined));
    // Sprawdzamy realną szybkość jednostki, nie założoną wartość opisu scenariusza.
    const {UNITS}=await import('../src/content/units.ts');result.maxSpeedRatio*=2.7/UNITS.scout.speed;
    await writeFile(resolve(out,`control-player-${i}.json`),JSON.stringify(result,null,2));
    assert.ok(result.maxSpeedRatio<1.6,`bounded visual movement ${result.maxSpeedRatio}`);
    const point=await page.evaluate(id=>{const v=window.scene.views.get(id);return window.scene.worldToScreen(v.x/32,v.y/32);},scouts[i].id);
    await page.mouse.click(point.x,point.y);assert.ok(await page.evaluate(id=>window.game.selection.units.includes(id),scouts[i].id));results.push(result);
  }
  await pages[1].keyboard.press('F8');await pages[1].waitForTimeout(600);await pages[1].screenshot({path:resolve(out,'mp-control.png')});
  const f8=await pages[1].evaluate(()=>window.scene.netDebug.textContent);assert.match(f8,/MULTIPLAYER/);assert.deepEqual(errors,[]);
  await writeFile(resolve(out,'control.json'),JSON.stringify({renderer:'Canvas, two contexts on one computer',profile:{latencyMs:65,jitterMs:45,bytesPerSecond:64*1024},link:link.stats(),results,f8,errors},null,2));console.log(JSON.stringify({ok:true,commands:results.map(r=>r.commands),maxSpeedRatio:results.map(r=>r.maxSpeedRatio),errors}));
}finally{for(const context of contexts)await context.close();await browser?.close();for(const server of servers)await server.close();await link.close();await host.close();}
