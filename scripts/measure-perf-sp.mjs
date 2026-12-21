// Singleplayer: prawdziwy renderer, lokalna symulacja i otwarte Odkrycia.
// Ten sam operator sceny dla jawnej bazy i wersji z optymalizacjami.
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createServer} from 'vite';
const arg=(k,d)=>process.argv.find(a=>a.startsWith(`--${k}=`))?.slice(k.length+3)??d;
const root=resolve(arg('root','.')),seconds=Number(arg('seconds','12')),port=Number(arg('port','5422'));
const fixture=resolve(import.meta.dirname,'battle-fixture.ts').replaceAll('\\','/');
const server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,open:false,hmr:false,fs:{strict:false}}});
const {chromium}=createRequire(import.meta.url)('playwright-core');let browser;const errors=[],resourceErrors=[];
try{
  await server.listen();browser=await chromium.launch({headless:true,channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  const page=await browser.newPage({viewport:{width:1440,height:900}});page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')resourceErrors.push({text:m.text(),location:m.location()});});
  await page.goto(`http://127.0.0.1:${port}`,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.scene?.textures.exists('shadow'),null,{timeout:120000});
  const initial=await page.evaluate(async fixture=>{
    const sim=await import('/src/sim/sim.ts'),{makeBattle}=await import('/@fs/'+fixture);
    const mods={...(await import('/src/sim/mapgen.ts')),...(await import('/src/sim/build.ts')),...sim,...(await import('/src/sim/units.ts')),world:await import('/src/sim/world.ts'),...(await import('/src/sim/player.ts')),...(await import('/src/content/terrain.ts')),...(await import('/src/content/buildings.ts'))};
    const s=makeBattle(mods,240,1201,{towns:8});delete s.multiplayer;s.map.explored.fill(1);sim.prime(s);
    const bytes=new TextEncoder().encode(JSON.stringify(s)),hash=await crypto.subtle.digest('SHA-256',bytes);
    window.game.start(s);window.game.setSpeed(1);window.scene.cameras.main.setZoom(1).centerOn(s.map.w*16,s.map.h*16);
    return {sha256:Array.from(new Uint8Array(hash)).map(x=>x.toString(16).padStart(2,'0')).join(''),units:s.units.length,buildings:s.buildings.length,towns:s.settlements.length,works:s.buildings.filter(b=>b.tier>1).length};
  },fixture);
  await page.waitForTimeout(6000);
  const measure=seconds=>new Promise(done=>{
    const scene=window.scene,g=window.phaser,acc={scene:0,step:0,frames:0};
    const wrap=(obj,key,slot)=>{const native=obj[key];obj[key]=function(...args){const at=performance.now();try{return native.apply(this,args);}finally{acc[slot]+=performance.now()-at;if(slot==='step')acc.frames++;}};};
    wrap(scene.sys,'sceneUpdate','scene');wrap(g.loop,'callback','step');
    const started=performance.now(),gameTime=window.game.state.time,frames=[];let last=started;
    const step=t=>{frames.push(t-last);last=t;if(t-started<seconds*1000)requestAnimationFrame(step);else{
      frames.sort((a,b)=>a-b);const at=p=>frames[Math.min(frames.length-1,Math.floor(frames.length*p))],r=g.renderer,gl=r.gl,ext=gl?.getExtension('WEBGL_debug_renderer_info');
      done({fps:frames.length/(t-started)*1000,p50:at(.5),p95:at(.95),p99:at(.99),max:frames.at(-1),frames:frames.length,longFrames:frames.filter(x=>x>50).length,sceneMsPerFrame:acc.scene/acc.frames,wholeStepMsPerFrame:acc.step/acc.frames,simRate:(window.game.state.time-gameTime)/((t-started)/1000),environment:{backend:gl?'WebGL':'Canvas',renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null}});
    }};requestAnimationFrame(step);
  });
  const playing=await page.evaluate(measure,seconds);
  if(playing.simRate<=0)throw Error('Active SP simulation did not advance');
  await page.locator('[data-act="discoveries"]').click();
  const panel=await page.evaluate(measure,seconds);
  const result={root,mode:'SP synthetic late battle: active local simulation, then discoveries (normal pause)',warmupSeconds:6,secondsPerPhase:seconds,initial,playing,panel,errors,resourceErrors};
  await writeFile(resolve(arg('json','test-results/perf-01/sp.json')),JSON.stringify(result,null,2),{flag:'wx'});console.log(JSON.stringify(result));
  if(errors.length)throw Error(errors.join('\n'));
}finally{await browser?.close();await server.close();}
