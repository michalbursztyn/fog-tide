// Piksele minimapy i tekstów oraz polecenia rysowania obiektów, baza wskazana jawnie.
// Porównujemy prawdziwe obiekty Phasera, następnie wykonujemy próbę SP na ekranie.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { createServer } from 'vite';
const root=resolve(import.meta.dirname,'..');
const arg=(key,fallback)=>process.argv.find(a=>a.startsWith(`--${key}=`))?.slice(key.length+3)??fallback;
const base=resolve(arg('base','test-results/perf-01/baseline')),out=resolve(arg('out','test-results/perf-01'));
const server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',port:5412,strictPort:true,open:false,hmr:false}});
const {chromium}=createRequire(import.meta.url)('playwright-core');let browser;const errors=[];
await mkdir(out,{recursive:true});
try{
  await server.listen();browser=await chromium.launch({headless:true,channel:'chrome',args:['--disable-webgl','--disable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  const page=await browser.newPage({viewport:{width:1440,height:900}});page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:5412',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.scene?.textures.exists('shadow'),null,{timeout:120000});
  const result=await page.evaluate(async baseUrl=>{
    const {WorldScene}=await import('/src/render/WorldScene.ts'),{WorldScene:OldScene}=await import(baseUrl+'/src/render/WorldScene.ts');
    const {game:oldGame}=await import(baseUrl+'/src/game.ts');
    const sim=await import('/src/sim/sim.ts'),oldSim=await import(baseUrl+'/src/sim/sim.ts');
    const {Minimap}=await import('/src/ui/minimap.ts'),{Minimap:OldMinimap}=await import(baseUrl+'/src/ui/minimap.ts');
    const {makeBattle}=await import('/scripts/battle-fixture.ts');
    const mods={...(await import('/src/sim/mapgen.ts')),...(await import('/src/sim/build.ts')),...sim,...(await import('/src/sim/units.ts')),world:await import('/src/sim/world.ts'),...(await import('/src/sim/player.ts')),...(await import('/src/content/terrain.ts')),...(await import('/src/content/buildings.ts'))};
    const scene=window.scene;window.phaser.loop.sleep();const current=window.game.state;
    const clock={now:2000},host={add:scene.add,textures:scene.textures,cameras:scene.cameras,time:clock,tweens:scene.tweens};
    const old=Object.assign(new OldScene(),host),next=Object.assign(new WorldScene(),host);
    const source=makeBattle(mods,120,1201,{towns:8});delete source.network;delete source.multiplayer;source.map.explored.fill(1);
    const a=structuredClone(source),b=structuredClone(source);oldSim.prime(a);sim.prime(b);
    oldGame.state=a;window.game.state=b;old.view=a;next.view=b;
    const parent=document.createElement('div');const om=new OldMinimap(parent,scene),nm=new Minimap(parent,scene);
    const same=(a,b,label)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(label);};
    const pixelHash=canvas=>{const bytes=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;let h=2166136261;for(const v of bytes)h=Math.imul(h^v,16777619);return (h>>>0).toString(16);};
    const draw=()=>{om.lastDraw=0;nm.lastDraw=0;om.draw(a);nm.draw(b);const ac=om.canvas,bc=nm.canvas;same(ac.width,bc.width,'minimap size');same(pixelHash(ac),pixelHash(bc),'minimap pixels');};
    const inspect=sc=>[...sc.views].map(([id,v])=>({id,key:v.key,x:v.x,y:v.y,visible:v.root.visible,depth:v.root.depth,bar:v.bar.commandBuffer,label:v.label?{text:v.label.text,color:v.label.style.color,pixels:pixelHash(v.label.canvas)}:null}));
    const rows=[];old.dust=next.dust=()=>{};
    try{
      for(const phase of ['start','selection','damage','capture','construction','terrain','camera']){
        for(const [s,g,sc] of [[a,oldGame,old],[b,window.game,next]]){
          if(phase==='selection'){g.selection.settlement=s.settlements[0].id;g.selection.building=s.buildings.find(x=>x.type==='tower').id;}
          if(phase==='damage'){s.buildings[10].hp-=10;s.settlements[0].garrison-=5;s.units[0].hp-=2;}
          if(phase==='capture'){s.settlements[0].faction=4;s.settlements[0].name='Nowa nazwa';s.buildings[10].faction=4;}
          if(phase==='construction'){s.buildings[10].progress=.65;s.settlements[1].level=3;}
          if(phase==='terrain'){s.map.elev[0]=.1;s.map.habitat[0]=4;s.map.explored[1]=0;}
          if(phase==='camera'){scene.cameras.main.setZoom(.5).centerOn(300,300);scene.cameras.main.preRender();}
          sc.syncObjects(.016);
        }
        same(inspect(old),inspect(next),phase+' objects');draw();rows.push(phase);clock.now+=20;
      }
      let oldText=0,newText=0;const wrap=(sc,count)=>{for(const v of sc.views.values())if(v.label){const native=v.label.updateText;v.label.updateText=function(...args){count();return native.apply(this,args);};}};
      wrap(old,()=>oldText++);wrap(next,()=>newText++);
      const times={before:[],after:[]};
      for(let i=0;i<90;i++){let at=performance.now();old.syncObjects(.016);times.before.push(performance.now()-at);at=performance.now();next.syncObjects(.016);times.after.push(performance.now()-at);clock.now+=16;}
      same(inspect(old),inspect(next),'retained text');
      // Nowe poziomy nie czekają na sekundowy zegar tekstur. Początek/koniec
      // rozbudowy i usunięcie obiektu sprawdzamy także w tej samej chwili klatki.
      const farm=b.buildings.find(x=>x.type==='farm'),id=farm.id;
      const {ensureWorkTexture}=await import('/src/render/settlementArt.ts');
      const {townSignature,paintTown}=await import('/src/render/townArt.ts');
      const townPixels=()=>{const cv=document.createElement('canvas');cv.width=b.map.w*16;cv.height=b.map.h*16;const ctx=cv.getContext('2d'),data=ctx.createImageData(cv.width,cv.height);paintTown(data.data,cv.width,cv.height,b);ctx.putImageData(data,0,0);return pixelHash(cv);};
      const check=(ok,label)=>{if(!ok)throw Error(label);};
      farm.tier=1;delete farm.upgrade;next.syncObjects(0);
      const ground1=townPixels(),sig1=townSignature(b);
      farm.upgrade={tier:2,left:10,total:20};next.syncObjects(0);check(!!next.views.get(id).scaffold,'work scaffold');
      farm.tier=2;delete farm.upgrade;next.syncObjects(0);
      check(next.views.get(id).key.includes('farm_t2')&&!next.views.get(id).scaffold,'work completion in same frame');
      check(sig1!==townSignature(b)&&ground1!==townPixels(),'fields invalidate and repaint');
      farm.tier=3;next.syncObjects(0);check(next.views.get(id).key.includes('farm_t3'),'tier3 immediate');
      const origin=ensureWorkTexture(scene,'farm',3,b.factions[farm.faction].defId,b.factions[farm.faction].css).origin;
      check(next.views.get(id).sprite.originY===origin,'tier3 origin after completion');
      next.views.get(id).root.destroy();next.views.delete(id);next.syncObjects(0);
      check(next.views.get(id).sprite.originY===origin,'tier3 origin after loading');
      const previousKey=next.views.get(id).key;farm.faction=farm.faction===0?4:0;next.syncObjects(0);
      check(previousKey!==next.views.get(id).key,'capture recolors work');
      b.buildings=b.buildings.filter(x=>x.id!==id);clock.now++;next.syncObjects(0);
      check(!next.views.has(id),'destroyed work disappears');
      rows.push('works-immediate-level-origin-fields-capture-destroy');
      for(const sc of [old,next])for(const v of sc.views.values())v.root.destroy();
      return {rows,oldTextUpdates:oldText,newTextUpdates:newText,times};
    }finally{window.game.state=current;}
  },'/'+relative(root,base).replaceAll('\\','/'));
  assert.ok(result.oldTextUpdates>100);assert.equal(result.newTextUpdates,0);
  await page.evaluate(async()=>{const {createWorld}=await import('/src/sim/mapgen.ts');window.game.start(createWorld(1201,.85));window.game.setSpeed(0);window.phaser.loop.wake();});
  await page.locator('[data-act="discoveries"]').click();await page.screenshot({path:resolve(out,'sp-panel.png')});
  await page.locator('[data-act="close"]').click();
  const cameraBefore=await page.evaluate(()=>window.scene.cameras.main.scrollX);
  await page.keyboard.down('KeyD');await page.waitForTimeout(300);await page.keyboard.up('KeyD');
  const cameraAfter=await page.evaluate(()=>window.scene.cameras.main.scrollX);assert.ok(cameraAfter>cameraBefore,'panoramic camera responds');
  await page.mouse.wheel(0,-200);await page.waitForTimeout(300);await page.keyboard.press('F8');await page.waitForTimeout(600);
  result.f8=await page.evaluate(()=>window.scene.netDebug.textContent);assert.match(result.f8,/SINGLEPLAYER/);assert.match(result.f8,/p50\/p95\/p99/);
  await page.screenshot({path:resolve(out,'sp-camera.png')});
  assert.deepEqual(errors,[]);await writeFile(resolve(out,'render-parity.json'),JSON.stringify({...result,errors},null,2));console.log(JSON.stringify({rows:result.rows,oldTextUpdates:result.oldTextUpdates,newTextUpdates:result.newTextUpdates,errors}));
}finally{await browser?.close();await server.close();}
