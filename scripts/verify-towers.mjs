// Identyczna scena przed/po w grze: wolne wieże i połączenia z murami.
// --phase=before wymaga starego kodu; samo oznaczenie nie przełącza źródeł.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const arg=(key,fallback)=>process.argv.find((a)=>a.startsWith(`--${key}=`))?.slice(key.length+3)??fallback;
const root=resolve(import.meta.dirname,'..'), phase=arg('phase','after');
const out=resolve(root,arg('out','test-results/wieze'),phase), port=Number(arg('port','5236'));
const req=createRequire(import.meta.url);
let chromium;
try { ({chromium}=req('playwright')); } catch { ({chromium}=req('playwright-core')); }
await mkdir(out,{recursive:true});
const vite=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,open:false}});
let browser;
const errors=[],shots=[];
try {
  await vite.listen();
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH??'/opt/pw-browsers/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.on('pageerror',(e)=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}`);
  await page.waitForFunction(()=>window.scene?.textures.exists('shadow'),null,{timeout:60000});
  await page.evaluate(async()=>{
    const {createWorld}=await import('/src/sim/mapgen.ts');
    const {createSettlement,makeBuilding,recomputeTerritory}=await import('/src/sim/build.ts');
    const {derived,rebuildIndex}=await import('/src/sim/world.ts');
    const {prime}=await import('/src/sim/sim.ts');
    const {FACTIONS}=await import('/src/content/factions.ts');
    const {T}=await import('/src/content/terrain.ts');
    const s=createWorld(777,0.85);
    s.units=[];s.buildings=[];s.settlements=[];s.sites=[];s.events=[];
    s.map.terrain.fill(T.MEADOW);s.map.elev.fill(.8);s.map.silt.fill(0);s.map.creep.fill(-1);s.map.cut.fill(0);s.map.explored.fill(1);
    const towers=[];
    for(const [f,culture] of ['kin','spore','glass'].entries()) {
      const x=22+f*20,y=28,st=createSettlement(s,f,x,y,true);
      st.level=3;st.spec='fortress';st.pop=28;st.name=FACTIONS[culture].name;
      const add=(type,px,py)=>{const b=makeBuilding(s,type,f,st.id,px,py,1);s.buildings.push(b);if(type==='tower')towers.push({id:b.id,culture});return b;};
      for(let dy=-5;dy<=5;dy++)for(let dx=-5;dx<=5;dx++){
        if(Math.max(Math.abs(dx),Math.abs(dy))!==5)continue;
        add(Math.abs(dx)===5&&Math.abs(dy)===5?'tower':dx===0||dy===0?'gate':'wall',x+dx,y+dy);
      }
      add('barracks',x-3,y);add('armory',x+3,y);
      for(const [dx,dy] of [[-2,-2],[2,-2],[-2,2],[2,2]])add('huts',x+dx,y+dy);
      // Trzy obiekty obok siebie na neutralnym gruncie, w kolejności kultur.
      add('tower',38+f*4,15);
    }
    recomputeTerritory(s);rebuildIndex(s);prime(s);window.game.start(s);window.game.setSpeed(0);window.game.select({units:[]});
    derived(s).visible.fill(1);derived(s).visionVersion++;
    document.querySelector('#ui').style.display='none';
    for(const key of ['fog','terr','mist'])window.scene.layers.overlays[key]?.img.setVisible(false);
    window.towerFixture=towers;
  });
  const view=async(x,y,zoom)=>{await page.evaluate(({x,y,zoom})=>window.scene.cameras.main.setZoom(zoom).centerOn(x*32+16,y*32+16),{x,y,zoom});await page.waitForTimeout(450);};
  const shot=async(name,clip)=>{await page.screenshot({path:resolve(out,name+'.png'),clip});shots.push(name);};
  await view(42,15,2.7);await shot('trzy-wieze',{x:180,y:200,width:1080,height:500});
  await view(42,28,.8);await shot('fortyfikacje');
  for(const [f,culture] of ['kin','spore','glass'].entries()){
    await view(17+f*20,33,4);await shot('naroznik-'+culture,{x:430,y:210,width:580,height:500});
  }
  const towers=await page.evaluate(()=>window.towerFixture.map((b)=>{
    const v=window.scene.views.get(b.id),tex=window.scene.textures.get(v.key),can=tex.getSourceImage();
    const c=can.getContext('2d'),data=c.getImageData(0,0,can.width,can.height).data;
    let clipped=false;
    for(let y=0;y<can.height;y++)for(let x=0;x<can.width;x++)if((x===0||y===0||x===can.width-1||y===can.height-1)&&data[(y*can.width+x)*4+3])clipped=true;
    return {...b,key:v.key,width:can.width,height:can.height,originY:v.sprite.originY,clipped};
  }));
  assert.equal(towers.length,15);
  assert.equal(new Set(towers.map((t)=>t.key)).size,3);
  let preview;
  if(phase==='after'){
    for(const t of towers){assert.equal(t.clipped,false,'korona i podstawa mieszczą się w teksturze');assert.equal(t.width,38);assert.equal(t.height,46);assert.equal(t.originY,32/46);}
    await page.evaluate(()=>window.game.setMode({kind:'build',type:'tower'}));
    await view(20,27,2.7);await page.mouse.move(720,450);
    await page.waitForFunction(()=>window.scene.ghost.visible&&window.scene.ghost.texture.key==='b_kin_tower');
    preview=await page.evaluate(()=>({originY:window.scene.ghost.originY,width:window.scene.ghost.texture.getSourceImage().width,height:window.scene.ghost.texture.getSourceImage().height}));
    assert.deepEqual(preview,{originY:32/46,width:38,height:46});
    await shot('podglad-budowy');
    await page.evaluate(()=>window.game.setMode({kind:'select'}));
    // Dwie takie same kultury mogą mieć inne barwy graczy; materiały pozostają własne.
    const recolors=await page.evaluate(async()=>{
      const {ensureBuildingTexture}=await import('/src/render/settlementArt.ts');
      return ['kin','spore','glass'].map((style)=>{
        const key=ensureBuildingTexture(window.scene,'tower',style,'#ef745c'),tex=window.scene.textures.get(key);
        return {style,key,width:tex.getSourceImage().width,height:tex.getSourceImage().height};
      });
    });
    assert.ok(recolors.every((t)=>t.key.endsWith('_ef745c')&&t.width===38&&t.height===46));
    preview.recolors=recolors;
  }
  assert.deepEqual(errors,[]);
  await writeFile(resolve(out,'verification.json'),JSON.stringify({phase,seed:777,towers,preview,shots,errors},null,2)+'\n');
  console.log(JSON.stringify({phase,towers:towers.length,shots,errors}));
} finally {await browser?.close();await vite.close();}
