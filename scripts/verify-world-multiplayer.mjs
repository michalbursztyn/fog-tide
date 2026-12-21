import {createRequire} from 'node:module';
import {mkdir,mkdtemp,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {createServer} from 'vite';
import {createHost} from '../server/index.ts';
import {prime} from '../src/sim/sim.ts';
import {updateVision,unitVision} from '../src/sim/vision.ts';
import {derived,newId,rebuildIndex} from '../src/sim/world.ts';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.FOREST_PLAYWRIGHT_MODULE??'playwright');
const root=resolve(import.meta.dirname,'..'),dir=await mkdtemp(resolve(tmpdir(),'fog-world-browser-'));
await mkdir(resolve(root,'test-results/world-enrichment'),{recursive:true});
const host=await createHost({port:0,dataDir:dir,root});
const server=await createServer({root,server:{host:'127.0.0.1',port:5201,strictPort:true,open:false,
 proxy:{'/api':{target:host.localUrl,changeOrigin:true,headers:{origin:host.localUrl}},'/socket':{target:host.localUrl,changeOrigin:true,ws:true,headers:{origin:host.localUrl}}}}});
let browser;
try{
 await server.listen();browser=await chromium.launch({headless:true,channel:'chrome'});
 const pages=[],errors=[];
 for(let i=0;i<2;i++){
  const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage();pages.push(page);
  page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:5201');
  await page.waitForFunction(()=>window.scene?.textures.exists('site_ruins'));await page.waitForTimeout(500);
  await page.evaluate(async()=>{window.worldNet=(await import('/src/net/client.ts')).network;});
 }
 const [a,b]=pages;await a.evaluate(()=>window.worldNet.create('Wędrowiec A',2,0,.85));
 await a.waitForFunction(()=>window.worldNet.lobby?.seats.length===1);
 const invite=await a.evaluate(()=>({id:window.worldNet.lobby.id,token:window.worldNet.inviteUrl.split('.').at(-1)}));
 await b.evaluate(c=>window.worldNet.connect(c,'Wędrowiec B'),invite);
 await b.waitForFunction(()=>window.worldNet.lobby?.seats.length===2);
 for(const p of pages)await p.evaluate(()=>window.worldNet.send('ready',{ready:true}));
 await a.waitForFunction(()=>window.worldNet.lobby.seats.every(s=>s.ready));await a.evaluate(()=>window.worldNet.send('start'));
 for(const p of pages)await p.waitForFunction(()=>window.game.state?.network&&window.scene.layers.groundChunks.size>0);
 const lobby=host.lobbies.get(invite.id),s=lobby.state;lobby.manualPause=true;
 // A small server-side test fixture: two scouts, on natural hill boundaries.
 // Network commands, projections, rendering and persistence remain real.
 const scouts=[];
 for(const faction of [0,4]){
  const home=s.settlements.find(st=>st.faction===faction);let best=null,dist=Infinity;
  for(let y=3;y<s.map.h-3;y++)for(let x=3;x<s.map.w-3;x++)if(s.map.terrain[y*s.map.w+x]===4){
   for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
    const t=s.map.terrain[(y+dy)*s.map.w+x+dx];if([0,4,5].includes(t))continue;
    const d=Math.hypot(x-home.x,y-home.y);if(d<dist){dist=d;best={x,y,dx,dy};}
   }
  }
  assert.ok(best);const u=s.units.find(u=>u.faction===faction&&u.type==='warden');
  u.type='scout';u.hp=32;u.x=best.x+best.dx+.5;u.y=best.y+best.dy+.5;u.order=null;u.path=[];u.guardX=u.x;u.guardY=u.y;
  scouts.push({id:u.id,faction,x:best.x+.5,y:best.y+.5,base:unitVision(s,u)});
 }
 s.sites=[];s.events=[];
 const ua=s.units.find(u=>u.id===scouts[0].id);
 s.sites.push({id:newId(s),type:'ruins',x:Math.floor(ua.x)+4,y:Math.floor(ua.y)+2,visited:false,hp:0,data:{}});
 s.sites.push({id:newId(s),type:'spring',x:Math.floor(ua.x)-3,y:Math.floor(ua.y)+2,visited:false,hp:0,data:{}});
 rebuildIndex(s);prime(s);host.broadcast(lobby,[],true);
 for(let i=0;i<2;i++)await pages[i].waitForFunction(id=>window.game.state.units.some(u=>u.id===id&&u.type==='scout'),scouts[i].id);
 // Start each visual scene at the controlled fixture boundary, as on load.
 for(const page of pages)await page.evaluate(()=>window.game.start(window.game.state));
 lobby.manualPause=false;lobby.speed=1;host.broadcast(lobby);
 for(let i=0;i<2;i++)await pages[i].evaluate(c=>window.worldNet.command({kind:'move',units:[c.id],x:c.x,y:c.y}),scouts[i]);
 for(let i=0;i<2;i++)await pages[i].waitForFunction(c=>{
  const u=window.game.state.units.find(u=>u.id===c.id);return Math.hypot(u.x-c.x,u.y-c.y)<.1;
 },scouts[i],{timeout:15000});
 lobby.manualPause=true;host.broadcast(lobby);updateVision(s);
 const clients=[];
 for(let i=0;i<2;i++){
  const page=pages[i],scout=scouts[i];
  assert.equal(unitVision(s,s.units.find(u=>u.id===scout.id)),10);
  const client=await page.evaluate(async c=>{
   const {unitVision}=await import('/src/sim/vision.ts');const {paintTerrain}=await import('/src/render/terrainArt.ts');
   const s=window.game.state,u=s.units.find(u=>u.id===c.id);window.game.select({units:[u.id]});
   window.scene.cameras.main.setZoom(1.5).centerOn(u.x*32,u.y*32);
   const make=()=>{const x=document.createElement('canvas');x.width=s.map.w*16;x.height=s.map.h*16;return x;};
   const bytes=x=>{const copy=make(),ctx=copy.getContext('2d');ctx.drawImage(x,0,0);return ctx.getImageData(0,0,x.width,x.height).data;};
   const full=make();paintTerrain(full.getContext('2d'),s.map,s.seed);
   const image=make(),ctx=image.getContext('2d');for(const chunk of window.scene.layers.groundChunks.values())ctx.drawImage(chunk.tex.getSourceImage(),chunk.region.x0*16,chunk.region.y0*16);
   const a=bytes(full),b=bytes(image);let diff=0;for(let n=0;n<a.length;n++)if(a[n]!==b[n])diff++;
   const view=window.scene.views.get(u.id);
   const displayDistance=Math.hypot(view.x/32-u.x,view.y/32-u.y);
   const positions=s.sites.map(site=>{const v=window.scene.views.get(site.id);return {id:site.id,x:v.root.x,y:v.root.y,alpha:v.sprite.alpha};});
   window.scene.layers.paintGround();window.scene.syncObjects(0);
   const stable=s.sites.every(site=>{const v=window.scene.views.get(site.id),p=positions.find(x=>x.id===site.id);return p.x===v.root.x&&p.y===v.root.y&&p.alpha===v.sprite.alpha;});
   return {vision:unitVision(s,u),displayDistance,visible:s.network.visible,siteCount:s.sites.length,siteStable:stable,chunks:window.scene.layers.groundChunks.size,mismatchedBytes:diff,seedRedacted:s.seed===0,
    unknownTerrainRedacted:s.map.terrain.every((t,n)=>s.map.explored[n]||t===0)};
  },scout);
  assert.deepEqual(client.visible,Array.from(derived(s).visions[scout.faction]));delete client.visible;
  assert.ok(client.displayDistance<.3,'scout sprite stays near the authoritative hill position');
  assert.equal(client.vision,10);assert.equal(client.mismatchedBytes,0);assert.equal(client.siteStable,true);
  assert.equal(client.seedRedacted,true);assert.equal(client.unknownTerrainRedacted,true);
  clients.push(client);await page.waitForTimeout(450);
 }
 await a.screenshot({path:resolve(root,'test-results/world-enrichment/multiplayer.png')});
 await a.evaluate(()=>window.worldNet.send('save'));
 await a.waitForFunction(()=>window.worldNet.lobby.savedAt>0);
 await host.persist(lobby);
 const persisted=JSON.parse(await readFile(resolve(dir,lobby.id+'.json'),'utf8'));
 for(const scout of scouts)assert.equal(unitVision(persisted.lobby.state,persisted.lobby.state.units.find(u=>u.id===scout.id)),10);
 const savedScouts=scouts.map(c=>({id:c.id,vision:unitVision(s,s.units.find(u=>u.id===c.id))}));
 const credential=await a.evaluate(()=>window.worldNet.resumeCredential);
 await a.reload();await a.waitForFunction(()=>window.scene?.textures.exists('site_ruins'));await a.waitForTimeout(500);
 await a.evaluate(async c=>{window.worldNet=(await import('/src/net/client.ts')).network;window.worldNet.connect(c);},credential);
 await a.waitForFunction(id=>window.game.state?.network&&window.game.state.units.some(u=>u.id===id),scouts[0].id);
 const restored=await a.evaluate(async id=>{const {unitVision}=await import('/src/sim/vision.ts');const s=window.game.state;return {vision:unitVision(s,s.units.find(u=>u.id===id)),siteCount:s.sites.length};},scouts[0].id);
 assert.equal(restored.vision,10);assert.equal(restored.siteCount,clients[0].siteCount);
 const result={realServer:true,clients,bothScoutsMovedByNetworkCommand:true,savedScouts,reloadRestored:true,serverFileVerified:true,errors};
 assert.deepEqual(errors,[]);await writeFile(resolve(root,'test-results/world-enrichment/multiplayer-browser.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result,null,2));
}finally{await browser?.close();await server.close();await host.close();}
