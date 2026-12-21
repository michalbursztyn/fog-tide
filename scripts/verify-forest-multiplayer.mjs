import {createRequire} from 'node:module';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {createServer} from 'vite';
import {createHost} from '../server/index.ts';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.FOREST_PLAYWRIGHT_MODULE ?? 'playwright');
const root=resolve(import.meta.dirname,'..');
await mkdir(resolve(root,'test-results/forest-visual-upgrade'),{recursive:true});
const dir=await mkdtemp(resolve(tmpdir(),'fog-forest-browser-'));
const host=await createHost({port:0,dataDir:dir,root});
const server=await createServer({root,server:{host:'127.0.0.1',port:5198,strictPort:true,open:false,proxy:{'/api':{target:host.localUrl,changeOrigin:true,headers:{origin:host.localUrl}},'/socket':{target:host.localUrl,changeOrigin:true,ws:true,headers:{origin:host.localUrl}}}}});
let browser;
try{
  await server.listen();browser=await chromium.launch({headless:true,channel:'chrome'});
  const pages=[],errors=[];
  for(let i=0;i<2;i++){
    const context=await browser.newContext({viewport:{width:1280,height:800}}),page=await context.newPage();pages.push(page);
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:5198');await page.waitForFunction(()=>window.scene?.sys.isActive());
    await page.waitForTimeout(800);
    await page.evaluate(async()=>{window.forestNetwork=(await import('/src/net/client.ts')).network;});
  }
  const [a,b]=pages;
  await a.evaluate(()=>window.forestNetwork.create('Las A',2,0,.85));
  await a.waitForFunction(()=>window.forestNetwork.lobby?.seats.length===1);
  const credential=await a.evaluate(()=>{
    const n=window.forestNetwork;return {id:n.lobby.id,token:n.inviteUrl.split('.').at(-1)};
  });
  await b.evaluate(c=>window.forestNetwork.connect(c,'Las B'),credential);
  await b.waitForFunction(()=>window.forestNetwork.lobby?.seats.length===2);
  for(const page of pages)await page.evaluate(()=>window.forestNetwork.send('ready',{ready:true}));
  await a.waitForFunction(()=>window.forestNetwork.lobby.seats.every(s=>s.ready));
  await a.evaluate(()=>window.forestNetwork.send('start'));
  for(const page of pages)await page.waitForFunction(()=>window.game.state?.network&&window.scene.layers.groundChunks.size>0);
  const before=await a.evaluate(()=>{
    const s=window.game.state;const u=s.units.find(u=>u.faction===0&&u.type==='warden');
    window.forestUnit=u.id;return {id:u.id,x:u.x,y:u.y};
  });
  const destination=await a.evaluate(()=>{
    const s=window.game.state,u=s.units.find(u=>u.id===window.forestUnit);
    let best=null,d=Infinity;
    for(let i=0;i<s.map.terrain.length;i++)if(s.map.terrain[i]===3&&s.map.explored[i]){
      const x=i%s.map.w+.5,y=Math.floor(i/s.map.w)+.5,dist=Math.hypot(x-u.x,y-u.y);
      if(dist>1&&dist<d){d=dist;best={x,y};}
    }
    if(!best)best={x:Math.floor(u.x)+1.5,y:Math.floor(u.y)+.5};
    window.forestNetwork.command({kind:'move',units:[u.id],...best});return {...best,wasForest:s.map.terrain[Math.floor(best.y)*s.map.w+Math.floor(best.x)]===3};
  });
  await a.waitForFunction(origin=>{
    const u=window.game.state.units.find(u=>u.id===origin.id);return Math.hypot(u.x-origin.x,u.y-origin.y)>.1;
  },before,{timeout:8000});
  await a.evaluate(()=>window.forestNetwork.send('speed',{speed:0}));
  await a.waitForFunction(()=>window.game.speed===0);
  const clients=[];
  for(const page of pages)clients.push(await page.evaluate(async()=>{
    const {paintTerrain}=await import('/src/render/terrainArt.ts');
    const s=window.game.state,c=document.createElement('canvas');c.width=s.map.w*16;c.height=s.map.h*16;
    const ctx=c.getContext('2d');paintTerrain(ctx,s.map,s.seed);const expected=ctx.getImageData(0,0,c.width,c.height).data;
    ctx.clearRect(0,0,c.width,c.height);
    for(const chunk of window.scene.layers.groundChunks.values())ctx.drawImage(chunk.tex.getSourceImage(),chunk.region.x0*16,chunk.region.y0*16);
    const actual=ctx.getImageData(0,0,c.width,c.height).data;
    let mismatched=0;for(let i=0;i<actual.length;i++)if(actual[i]!==expected[i])mismatched++;
    return {chunks:window.scene.layers.groundChunks.size,knownForestTiles:s.map.terrain.filter(t=>t===3).length,mismatchedBytes:mismatched};
  }));
  assert.deepEqual(errors,[]);for(const c of clients){assert.equal(c.mismatchedBytes,0);assert.ok(c.knownForestTiles>0);}
  const result={clients,realServer:true,ownUnitMoved:true,targetWasForest:destination.wasForest,errors};
  await writeFile(resolve(root,'test-results/forest-visual-upgrade/multiplayer-browser.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
}finally{await browser?.close();await server.close();await host.close();}
