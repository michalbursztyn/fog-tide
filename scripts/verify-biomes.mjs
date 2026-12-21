// Prawdziwy Canvas2D/Phaser, nowe światy i narzędzia dostępne z menu.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { execFileSync } from 'node:child_process';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'test-results/biomes');
const {chromium}=createRequire(import.meta.url)('playwright-core');
await mkdir(out,{recursive:true});
// Niezmienione zwykłe biomy porównujemy z prawdziwą bazą, nie z kopią oczekiwań.
const baseline=execFileSync('git',['show','9ead971:src/render/terrainArt.ts'],{cwd:root,encoding:'utf8'})
  .replace("import { homelandProp } from './homelandArt';",'const homelandProp = (..._args: unknown[]) => {};')
  .replaceAll("from '../sim/","from '/src/sim/")
  .replaceAll("from '../content/","from '/src/content/")
  .replaceAll("from './","from '/src/render/");
await writeFile(resolve(out,'baseline-terrain.ts'),baseline);
const server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',port:5287,strictPort:true,open:false,hmr:false}});
let browser;const errors=[],checks={};
try {
  await server.listen();browser=await chromium.launch({headless:true,channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1600,height:1000}});page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:5287',{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>window.scene?.textures.exists('shadow'));
  const shot=name=>page.screenshot({path:resolve(out,`${name}.png`)});
  checks.world=await page.evaluate(async()=>{
    const {createWorld}=await import('/src/sim/mapgen.ts');
    const {derived}=await import('/src/sim/world.ts');
    const s=createWorld(777,.85);s.map.explored.fill(1);window.game.start(s);window.game.setSpeed(0);derived(s).visible.fill(1);derived(s).visionVersion++;
    return {biomes:[...new Set(s.map.habitat)].sort(),seed:s.seed};
  });
  assert.deepEqual(checks.world.biomes,[-1,1,2,3,4]);
  for(const id of ['dwarves','orcs','spore','elves']) {
    await page.evaluate(id=>{const s=window.game.state,f=s.factions.find(f=>f.defId===id),st=s.settlements.find(st=>st.faction===f.id);window.scene.cameras.main.setZoom(1.65).centerOn((st.x+.5)*32,(st.y+.5)*32);},id);
    await page.waitForTimeout(500);await shot(`world-${id}`);
  }
  checks.raster=await page.evaluate(async()=>{
    const {paintTerrain,dirtyTerrainRegions}=await import('/src/render/terrainArt.ts');
    const {T}=await import('/src/content/terrain.ts');
    const w=49,h=35,terrain=Array.from({length:w*h},(_,i)=>[T.FOREST,T.MEADOW,T.HILLS,T.MOUNT,T.LOW][Math.floor(i%w/10)%5]);
    const map={w,h,terrain,elev:Array(w*h).fill(.64),habitat:Array.from({length:w*h},(_,i)=>1+Math.floor(i/w/12)%3)};
    const mk=()=>{const c=document.createElement('canvas');c.width=w*16;c.height=h*16;return c;};
    const a=mk(),b=mk(),partial=mk();const ac=a.getContext('2d'),bc=b.getContext('2d'),pc=partial.getContext('2d');
    const start=performance.now();paintTerrain(ac,map,777);const ms=performance.now()-start;
    const regions=[];for(let y=0;y<h;y+=16)for(let x=0;x<w;x+=16)regions.push({x0:x,y0:y,x1:Math.min(w,x+16),y1:Math.min(h,y+16)});
    for(const r of regions.reverse()){
      const local=document.createElement('canvas');local.width=(r.x1-r.x0)*16;local.height=(r.y1-r.y0)*16;
      paintTerrain(local.getContext('2d'),map,777,r,r.x0*16,r.y0*16);bc.drawImage(local,r.x0*16,r.y0*16);
    }
    const mismatch=(a,b)=>{const aa=a.getImageData(0,0,w*16,h*16).data,bb=b.getImageData(0,0,w*16,h*16).data;let n=0;for(let i=0;i<aa.length;i+=4)if(aa[i]!==bb[i]||aa[i+1]!==bb[i+1]||aa[i+2]!==bb[i+2]||aa[i+3]!==bb[i+3])n++;return n;};
    const chunks=mismatch(ac,bc);pc.drawImage(a,0,0);
    const changed=[15*w+15,15*w+16,16*w+15,16*w+16,0,w*h-1];for(const i of changed)map.habitat[i]=3;
    for(const r of dirtyTerrainRegions(changed,w,h))paintTerrain(pc,map,777,r);paintTerrain(ac,map,777);
    const partialMismatch=mismatch(ac,pc);
    const {paintTerrain:oldPaint}=await import('/test-results/biomes/baseline-terrain.ts');
    // Turnie have their own intentional art update and exact pre-change comparison
    // in verify:mountains. Here the historic baseline protects the other six terrains.
    const ordinary=[T.DEEP,T.LOW,T.MEADOW,T.FOREST,T.HILLS,T.GLASS];
    const normal={...map,habitat:undefined,terrain:Array.from({length:w*h},(_,i)=>ordinary[Math.floor(i%w/8)%ordinary.length])};
    paintTerrain(ac,normal,777);oldPaint(bc,normal,777);
    return {chunks,partial:partialMismatch,ordinaryBaseline:mismatch(ac,bc),fullMs:Math.round(ms)};
  });
  assert.equal(checks.raster.chunks,0);assert.equal(checks.raster.partial,0);
  assert.equal(checks.raster.ordinaryBaseline,0);
  // Menu i rzeczywisty pędzel: nie wywołujemy editShowcase z pominięciem interfejsu.
  await page.evaluate(()=>window.game.quit());await page.locator('[data-act="showcase"]').click();await page.locator('[data-act="showcase-exhibition"]').click();
  await page.waitForFunction(()=>window.game.state?.showcase);
  for(const district of ['dwarves','orcs','spore','terrain']){
    await page.locator('[data-showcase-district]').selectOption(district);await page.waitForTimeout(350);await shot(`showcase-${district}`);
  }
  await page.locator('[data-showcase="yard"]').first().click();
  await page.locator('[data-tab="editor"]').click();await page.locator('[data-showcase-tool]').selectOption('terrain');
  await page.locator('[data-showcase-radius]').selectOption('4');await page.locator('[data-showcase="model"][data-type="3"]').click();
  const point=await page.evaluate(()=>window.scene.worldToScreen(200.5,200.5));
  await page.mouse.click(point.x,point.y);await page.waitForTimeout(300);
  await page.locator('[data-showcase-tool]').selectOption('biome');
  checks.palette=await page.locator('.showcase-model').allTextContents();assert.equal(checks.palette.length,5);
  assert.equal(await page.locator('.showcase-model img').count(),4);
  await page.locator('[data-showcase="model"][data-type="3"]').click();
  await page.mouse.click(point.x,point.y);await page.waitForTimeout(350);
  assert.equal(await page.evaluate(()=>window.game.state.map.habitat[200*window.game.state.map.w+200]),3);
  assert.equal(await page.evaluate(()=>window.game.state.map.terrain[200*window.game.state.map.w+200]),3);
  await shot('editor-mycelium');
  await page.locator('[data-showcase="undo"]').click();assert.equal(await page.evaluate(()=>window.game.state.map.habitat[200*window.game.state.map.w+200]),-1);
  await page.locator('[data-showcase="redo"]').click();assert.equal(await page.evaluate(()=>window.game.state.map.habitat[200*window.game.state.map.w+200]),3);
  checks.editor=true;
  await page.locator('[data-showcase-tool]').selectOption('biome');await page.locator('[data-showcase="model"][data-type="-1"]').click();
  await page.mouse.click(point.x,point.y);assert.equal(await page.evaluate(()=>window.game.state.map.habitat[200*window.game.state.map.w+200]),-1);
  assert.equal(await page.evaluate(()=>window.game.state.map.terrain[200*window.game.state.map.w+200]),3);checks.removeBiomeKeepsForest=true;
  assert.deepEqual(errors,[]);
} finally {
  await writeFile(resolve(out,'results.json'),JSON.stringify({checks,errors},null,2));
  await browser?.close();await server.close();
}
console.log(JSON.stringify(checks,null,2));
