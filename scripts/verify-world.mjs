// Actual Phaser screenshots and browser interaction, followed by Canvas parity.
// Playwright is optional, outside the runtime bundle. Requires local Chrome.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { createServer } from 'vite';
const root=resolve(import.meta.dirname,'..'),baseline=process.argv[2]??'32d57b3';
const baselineDir=resolve(root,'test-results/world-baseline'),output=resolve(root,'test-results/world-enrichment');
const {chromium}=createRequire(import.meta.url)(process.env.FOREST_PLAYWRIGHT_MODULE??'playwright');
// Preserve the complete original renderer/UI, including site size and motion.
const files=execFileSync('git',['ls-tree','-r','--name-only',baseline,'--','src'],{cwd:root,encoding:'utf8'}).trim().split('\n');
for(const file of files){const target=resolve(baselineDir,file);await mkdir(resolve(target,'..'),{recursive:true});
 await writeFile(target,execFileSync('git',['show',`${baseline}:${file}`],{cwd:root}));}
await writeFile(resolve(baselineDir,'index.html'),execFileSync('git',['show',`${baseline}:index.html`],{cwd:root,encoding:'utf8'}).replaceAll('/src/','/test-results/world-baseline/src/'));
await mkdir(output,{recursive:true});
const server=await createServer({root,server:{host:'127.0.0.1',port:5200,strictPort:true,open:false},clearScreen:false});
let browser;
try {
 await server.listen();browser=await chromium.launch({headless:true,channel:'chrome'});
 const pages={},errors=[];
 for(const version of ['before','after']){
  const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});pages[version]=p;
  p.on('pageerror',e=>errors.push(`${version}: ${e.message}`));
  await p.goto('http://127.0.0.1:5200'+(version==='before'?'/test-results/world-baseline/index.html':'/'));
  await p.waitForFunction(()=>window.scene?.textures.exists('site_ruins'));
  await p.waitForTimeout(500);
  await p.evaluate(async prefix=>{
   const {createWorld}=await import(prefix+'/sim/mapgen.ts');
   const {rebuildIndex}=await import(prefix+'/sim/world.ts');
   const s=createWorld(777,.85);s.sites=[];s.events=[];s.units=s.units.filter(u=>u.faction===0);
   s.settlements=[];s.buildings=[];s.map.explored.fill(1);
   for(const [i,type] of ['ruins','well','wreck','exiles','observatory','spring'].entries())
    s.sites.push({id:1000+i,type,x:60+i%3*5,y:i===1||i===2?34:32+Math.floor(i/3)*5,visited:false,hp:0,data:{}});
   s.units.forEach((u,i)=>{u.x=64+i*.8;u.y=35;u.path=[];u.order=null;});
   rebuildIndex(s);window.game.start(s);window.game.setSpeed(0);
   for(const key of ['fog','terr','mist'])window.scene.layers.overlays[key].img.setVisible(false);
  },version==='before'?'/test-results/world-baseline/src':'/src');
  await p.addStyleTag({content:'#ui,.network-bar,.network-overlay {display:none !important}'});
  await p.waitForTimeout(150);await p.evaluate(()=>{window.scene.scene.pause();window.scene.time.now=1000;window.scene.syncObjects(0);});
  for(const [name,x,y,zoom] of [['sites',65.5,34.5,2.5],['landscape',65.5,33.5,1.5],['ridges',63,30,3]]){
   await p.evaluate(({x,y,zoom})=>window.scene.cameras.main.setZoom(zoom).centerOn(x*32,y*32),{x,y,zoom});
   await p.waitForTimeout(120);await p.screenshot({path:resolve(output,`${version}-${name}.png`)});
  }
 }
 const page=pages.after;
 await page.evaluate(()=>window.scene.scene.resume());
 await page.evaluate(()=>{document.querySelector('#ui').style.display='';
  for(const node of document.querySelectorAll('style'))if(node.textContent.includes('#ui,.network-bar'))node.remove();
  window.scene.cameras.main.setZoom(2).centerOn(65.5*32,34.5*32);});
 const point=await page.evaluate(()=>{
  const cam=window.scene.cameras.main;const wx=60*32+16,wy=32*32+16-40;
  return {x:cam.width/2+(wx-cam.midPoint.x)*cam.zoom,y:cam.height/2+(wy-cam.midPoint.y)*cam.zoom};
 });
 await page.waitForTimeout(180);await page.mouse.click(point.x,point.y);
 await page.waitForFunction(()=>window.game.selection.site===1000);
 await page.waitForFunction(()=>document.querySelector('.sel').textContent.includes('Ruiny Bezimiennych'));
 const roofSelected=true;
 // Same mouse action sends a real visit order to the entrance.
 const unit=await page.evaluate(()=>{const u=window.game.state.units[0];window.game.select({units:[u.id]});return u.id;});
 await page.mouse.click(point.x,point.y,{button:'right'});
 await page.waitForFunction(id=>window.game.state.units.find(u=>u.id===id).order?.kind==='visit',unit);
 const visitOrder=true;
 const visitArrival=await page.evaluate(async()=>{
  const {createWorld}=await import('/src/sim/mapgen.ts');const {prime,tick}=await import('/src/sim/sim.ts');
  const {cmdVisit}=await import('/src/sim/commands.ts');const {fxQueue,passable}=await import('/src/sim/world.ts');
  const s=createWorld(777,.85);prime(s);const site=s.sites.find(x=>x.type==='ruins'),u=s.units.find(x=>x.faction===0);
  for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]])if(passable(s,site.x+dx,site.y+dy)){u.x=site.x+dx+.5;u.y=site.y+dy+.5;break;}
  cmdVisit(s,[u],site.id);for(let n=0;n<150&&!s.events.length;n++){tick(s);fxQueue.length=0;}
  return s.events.some(e=>e.eventId==='ruins'&&e.siteId===site.id);
 });
 assert.equal(visitArrival,true);
 await page.evaluate(()=>{for(const u of window.game.state.units){u.order=null;u.path=[];}
  window.game.state.sites[0].visited=true;window.game.select({site:1000});});
 await page.waitForTimeout(180);
 await page.mouse.move(1440,900);
 await page.screenshot({path:resolve(output,'visited-ui.png')});
 assert.ok((await page.locator('.sel').innerText()).includes('Zbadane.'));
 const saveBefore=await page.evaluate(()=>{const s=window.game.state;window.game.save('3');return JSON.stringify(s);});
 await page.reload();await page.waitForFunction(()=>window.scene?.textures.exists('site_ruins'));
 await page.waitForTimeout(500);
 const restored=await page.evaluate(()=>{const ok=window.game.load('3');window.game.setSpeed(0);return {ok,state:JSON.stringify(window.game.state)};});
 assert.equal(restored.ok,true);assert.equal(restored.state,saveBefore);
 // An older version-2 browser save migrates without dropping the sites.
 const oldSave=await page.evaluate(async()=>{
  const {migrate}=await import('/src/sim/save.ts');const old=structuredClone(window.game.state);
  old.version=2;delete old.map.cut;const next=migrate(old);
  return {version:next.version,visited:next.sites[0].visited,cut:next.map.cut.length};
 });
 assert.equal(oldSave.visited,true);assert.equal(oldSave.version,4);
 // Mechanic demonstrated through the normal fog renderer and selected-unit panel.
 const lookout=await page.evaluate(async()=>{
  const {createWorld}=await import('/src/sim/mapgen.ts');const {spawnUnit}=await import('/src/sim/build.ts');
  const {updateVision,unitVision}=await import('/src/sim/vision.ts');const {derived}=await import('/src/sim/world.ts');
  const s=createWorld(777,.85);s.units=[];s.sites=[];s.events=[];s.settlements=[];s.buildings=[];
  const x=65,y=34;s.map.terrain[y*s.map.w+x]=4;
  const u=spawnUnit(s,'scout',0,x+.5,y+.5);window.game.start(s);window.game.setSpeed(0);
  window.game.select({units:[u.id]});window.scene.cameras.main.setZoom(1.5).centerOn((x+.5)*32,(y+.5)*32);
  window.lookoutUnit=u.id;
  s.map.explored.fill(0);s.map.terrain[y*s.map.w+x]=2;updateVision(s);
  window.scene.layers.paintGround();window.scene.layers.refresh(true);
  return {x,y,base:unitVision(s,u),baseTiles:derived(s).visible.filter(x=>x).length};
 });
 await page.waitForTimeout(450);await page.screenshot({path:resolve(output,'scout-meadow.png')});
 const bonus=await page.evaluate(async()=>{
  const {updateVision,unitVision}=await import('/src/sim/vision.ts');const {derived}=await import('/src/sim/world.ts');
  const s=window.game.state,u=s.units.find(u=>u.id===window.lookoutUnit);
  s.map.explored.fill(0);s.map.terrain[Math.floor(u.y)*s.map.w+Math.floor(u.x)]=4;updateVision(s);
  window.scene.layers.paintGround();window.scene.layers.refresh(true);
  return {hill:unitVision(s,u),hillTiles:derived(s).visible.filter(x=>x).length};
 });
 await page.waitForTimeout(450);await page.screenshot({path:resolve(output,'scout-hill.png')});
 assert.equal(lookout.base,8);assert.equal(bonus.hill,10);assert.ok(bonus.hillTiles>lookout.baseTiles);
 const ui=await page.locator('.sel').innerText();assert.ok(ui.includes('10 pól'));assert.ok(ui.includes('punkt obserwacyjny'));
 const interaction={roofSelected,visitOrder,visitArrival,browserReloadExact:true,olderSave:oldSave,lookout:{...lookout,...bonus}};
  const verification=await page.evaluate(async()=>{
    const old=await import('/test-results/world-baseline/src/render/terrainArt.ts');
    const next=await import('/src/render/terrainArt.ts');
    const {createWorld}=await import('/src/sim/mapgen.ts');
    const map=createWorld(777,.85).map,seed=777;
    const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
    const timingCanvas=make(map.w*16,map.h*16),ink=timingCanvas.getContext('2d');
    const timingLocal=make(256,256),timingInk=timingLocal.getContext('2d');
    const region={x0:56,y0:24,x1:72,y1:40};
    const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
    const samples={before:{full:[],chunk:[]},after:{full:[],chunk:[]}};
    for(const paint of [old.paintTerrain,next.paintTerrain]){
      paint(ink,map,seed);paint(timingInk,map,seed,region,896,384);
    }
    // Naprzemiennie: ograniczamy wpływ rozgrzewania procesora/przeglądarki.
    for(let i=0;i<9;i++)for(const name of i%2?['after','before']:['before','after']){
      const paint=name==='before'?old.paintTerrain:next.paintTerrain;
      let start=performance.now();paint(ink,map,seed);samples[name].full.push(performance.now()-start);
      start=performance.now();paint(timingInk,map,seed,region,896,384);samples[name].chunk.push(performance.now()-start);
    }
    const measurements=Object.fromEntries(Object.entries(samples).map(([name,s])=>[name,{
      fullMedianMs:median(s.full),chunkMedianMs:median(s.chunk),samples:s,
    }]));
    // Odczytujemy kopię, by kolejne getImageData nie przełączały badanej
    // tekstury GPU→CPU. Gra odświeża swoje tekstury bez odczytu pikseli.
    const bytes=c=>{
      const copy=make(c.width,c.height),read=copy.getContext('2d');
      read.drawImage(c,0,0);return read.getImageData(0,0,c.width,c.height).data;
    };
    const mismatch=(a,b)=>{let n=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;return n;};
    const full=make(map.w*16,map.h*16),ctx=full.getContext('2d');
    const local=make(256,256),lc=local.getContext('2d');
    next.paintTerrain(ctx,map,seed);
    const expected=bytes(full);
    // Porównanie bitmap atlasu z wersją pasmową (bez OffscreenCanvas).
    const fallback=make(full.width,full.height),fc=fallback.getContext('2d');
    const proxy=new Proxy(fc,{get:(target,key)=>key==='drawImage'?undefined:typeof target[key]==='function'?target[key].bind(target):target[key],
      set:(target,key,value)=>{target[key]=value;return true;}});
    next.paintTerrain(proxy,map,seed);
    const fallbackMismatchedBytes=mismatch(expected,bytes(fallback));
    const tiled=make(full.width,full.height),tc=tiled.getContext('2d');
    const renderChunk=r=>{
      local.width=(r.x1-r.x0)*16;local.height=(r.y1-r.y0)*16;
      next.paintTerrain(lc,map,seed,r,r.x0*16,r.y0*16);tc.drawImage(local,r.x0*16,r.y0*16);
    };
    const regions=[];
    for(let y=0;y<map.h;y+=16)for(let x=0;x<map.w;x+=16)
      regions.push({x0:x,y0:y,x1:Math.min(map.w,x+16),y1:Math.min(map.h,y+16)});
    for(const r of [...regions].reverse())renderChunk(r);
    const chunkMismatchedBytes=mismatch(expected,bytes(tiled));
    const changed=[31*map.w+63,31*map.w+64,32*map.w+63,32*map.w+64];
    const incremental=[];
    for(const t of [0,4,5,3]){
      for(const i of changed){map.terrain[i]=t;map.elev[i]=t===0?.2:.55;}
      const dirty=next.dirtyTerrainRegions(changed,map.w,map.h);
      for(const r of dirty)next.paintTerrain(ctx,map,seed,r);
      for(const r of regions)if(dirty.some(d=>d.x0<r.x1&&d.x1>r.x0&&d.y0<r.y1&&d.y1>r.y0))renderChunk(r);
      const fresh=make(full.width,full.height);next.paintTerrain(fresh.getContext('2d'),map,seed);
      const reference=bytes(fresh);
      incremental.push({terrain:t,fullMismatchedBytes:mismatch(reference,bytes(full)),chunkMismatchedBytes:mismatch(reference,bytes(tiled))});
    }
    // Także scenowa ścieżka tekstur, której faktycznie używa multiplayer.
    const s=window.game.state;
    s.network={visible:s.map.explored.map(()=>1),anchor:s.map.explored.map(()=>0),rates:{food:0,mat:0,ess:0},humans:[0],offers:[],strength:{}};
    window.game.start(s);window.game.setSpeed(0);
    const sceneGround=make(s.map.w*16,s.map.h*16),sg=sceneGround.getContext('2d');
    for(const chunk of window.scene.layers.groundChunks.values())sg.drawImage(chunk.tex.getSourceImage(),chunk.region.x0*16,chunk.region.y0*16);
    const sceneFull=make(sceneGround.width,sceneGround.height);next.paintTerrain(sceneFull.getContext('2d'),s.map,s.seed);
    const sceneMismatchedBytes=mismatch(bytes(sceneFull),bytes(sceneGround));
    return {measurements,parity:{comparedBytes:expected.length,chunkMismatchedBytes,fallbackMismatchedBytes,sceneMismatchedBytes,incremental},
      sceneChunks:window.scene.layers.groundChunks.size,browser:navigator.userAgent};
  });
  const report={baseline:execFileSync('git',['rev-parse',baseline],{cwd:root,encoding:'utf8'}).trim(),
    fixture:{seed:777,viewport:[1440,900],sites:'six common landmarks placed in the art fixture; original generated terrain',
      cameras:{sites:[65.5,34.5,2.5],landscape:[65.5,33.5,1.5],ridges:[63,30,3]},overlaysHidden:['fog','terr','mist']},
    interaction,...verification,errors};
  await writeFile(resolve(output,'verification.json'),JSON.stringify(report,null,2)+'\n');
  assert.deepEqual(errors,[]);
  for(const key of ['chunkMismatchedBytes','fallbackMismatchedBytes','sceneMismatchedBytes'])assert.equal(verification.parity[key],0,key);
  for(const row of verification.parity.incremental){assert.equal(row.fullMismatchedBytes,0);assert.equal(row.chunkMismatchedBytes,0);}
  console.log(JSON.stringify(report,null,2));
} finally {await browser?.close();await server.close();}
