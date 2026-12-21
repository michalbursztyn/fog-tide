// Zrzuty pochodzą z prawdziwej sceny Phaser. Playwright jest opcjonalnym
// narzędziem weryfikacji, nie zależnością gry. Ścieżkę modułu można wskazać
// przez FOREST_PLAYWRIGHT_MODULE; domyślnie używamy lokalnego playwright.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname,'..');
const baseline = process.argv[2] ?? 'b87faf8';
const baselineDir = resolve(root,'test-results/forest-baseline');
const output = resolve(root,'test-results/forest-visual-upgrade');
const require = createRequire(import.meta.url);
let chromium;
try { ({chromium}=require(process.env.FOREST_PLAYWRIGHT_MODULE ?? 'playwright')); }
catch { throw Error('Weryfikacja wymaga Playwright. Wskaż zainstalowany moduł przez FOREST_PLAYWRIGHT_MODULE.'); }
for (const file of ['src/render/terrainArt.ts','src/content/terrain.ts','src/sim/noise.ts','src/sim/types.ts']) {
  const target = resolve(baselineDir,file);
  await mkdir(resolve(target,'..'),{recursive:true});
  await writeFile(target,execFileSync('git',['show',`${baseline}:${file}`],{cwd:root}));
}
await mkdir(output,{recursive:true});
const server = await createServer({root,server:{host:'127.0.0.1',port:5197,strictPort:true,open:false},clearScreen:false});
let browser;
try {
  await server.listen();
  browser=await chromium.launch({headless:true,channel:process.env.FOREST_BROWSER_CHANNEL ?? 'chrome'});
  const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:5197');
  await page.waitForFunction(()=>window.scene?.sys.isActive() && window.scene.textures.exists('shadow'));
  await page.waitForTimeout(1000);
  const fixture=await page.evaluate(async()=>{
    const {createWorld}=await import('/src/sim/mapgen.ts');
    const {prime}=await import('/src/sim/sim.ts');
    const {derived}=await import('/src/sim/world.ts');
    const s=createWorld(777,.85);prime(s);
    // Lokalna scena do oceny sztuki: nie zmieniamy terenu ani wysokości.
    // Nie pokazujemy miejsc, zdarzeń ani obcych jednostek. Przenosimy trzy
    // własne jednostki, by pokazać czytelność na tle tego samego lasu.
    s.sites=[];s.events=[];s.units=s.units.filter(u=>u.faction===0);
    s.settlements=s.settlements.filter(st=>st.faction===0);
    s.buildings=s.buildings.filter(b=>b.faction===0);
    s.map.explored.fill(1);derived(s).visible.fill(1);
    const cx=85,cy=36;
    s.units.forEach((u,i)=>{u.x=cx-1+i*.8;u.y=cy+1.5;u.path=[];u.order=null;});
    window.game.start(s);window.game.setSpeed(0);
    for(const key of ['fog','terr','mist'])window.scene.layers.overlays[key].img.setVisible(false);
    window.scene.cameras.main.centerOn((cx+.5)*32,(cy+.5)*32);
    return {seed:777,center:[cx,cy],viewport:[1280,800],zooms:{overview:1.5,detail:3},hiddenOverlays:['fog','terr','mist']};
  });
  await page.addStyleTag({content:'#ui,.network-bar,.network-overlay {display:none !important}'});
  await page.waitForTimeout(100);
  await page.evaluate(()=>window.scene.scene.pause());
  for(const version of ['before','after']) {
    await page.evaluate(async v=>{
      const module=await import(v==='before'?'/test-results/forest-baseline/src/render/terrainArt.ts':'/src/render/terrainArt.ts');
      const o=window.scene.layers.overlays.ground;
      module.paintTerrain(o.tex.getContext(),window.game.state.map,window.game.state.seed);o.tex.refresh();
    },version);
    for(const [name,zoom] of Object.entries(fixture.zooms)) {
      await page.evaluate(z=>window.scene.cameras.main.setZoom(z),zoom);
      await page.waitForTimeout(100);
      await page.screenshot({path:resolve(output,`${version}-${name}.png`)});
    }
  }
  const verification=await page.evaluate(async()=>{
    const old=await import('/test-results/forest-baseline/src/render/terrainArt.ts');
    const next=await import('/src/render/terrainArt.ts');
    const {createWorld}=await import('/src/sim/mapgen.ts');
    const map=createWorld(777,.85).map,seed=777;
    const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
    const timingCanvas=make(map.w*16,map.h*16),ink=timingCanvas.getContext('2d');
    const timingLocal=make(256,256),timingInk=timingLocal.getContext('2d');
    const region={x0:80,y0:32,x1:96,y1:48};
    const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
    const samples={before:{full:[],chunk:[]},after:{full:[],chunk:[]}};
    for(const paint of [old.paintTerrain,next.paintTerrain]){
      paint(ink,map,seed);paint(timingInk,map,seed,region,1280,512);
    }
    // Naprzemiennie: ograniczamy wpływ rozgrzewania procesora/przeglądarki.
    for(let i=0;i<9;i++)for(const name of i%2?['after','before']:['before','after']){
      const paint=name==='before'?old.paintTerrain:next.paintTerrain;
      let start=performance.now();paint(ink,map,seed);samples[name].full.push(performance.now()-start);
      start=performance.now();paint(timingInk,map,seed,region,1280,512);samples[name].chunk.push(performance.now()-start);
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
    const changed=[31*map.w+79,31*map.w+80,32*map.w+79,32*map.w+80];
    const incremental=[];
    for(const t of [0,2,3]){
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
  const report={baseline:execFileSync('git',['rev-parse',baseline],{cwd:root,encoding:'utf8'}).trim(),fixture,...verification,errors};
  await writeFile(resolve(output,'verification.json'),JSON.stringify(report,null,2)+'\n');
  assert.deepEqual(errors,[],'Błędy JavaScript w grze');
  for(const key of ['chunkMismatchedBytes','fallbackMismatchedBytes','sceneMismatchedBytes'])assert.equal(verification.parity[key],0,key);
  for(const row of verification.parity.incremental){assert.equal(row.fullMismatchedBytes,0);assert.equal(row.chunkMismatchedBytes,0);}
  console.log(JSON.stringify(report,null,2));
} finally {
  await browser?.close();
  await server.close();
}
