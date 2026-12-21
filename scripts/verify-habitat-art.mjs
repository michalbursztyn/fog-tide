// Actual Phaser textures and world renders; baseline is the source snapshot before this change.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'..');
const out=resolve(root,process.argv.find(a=>a.startsWith('--out='))?.slice(6)??'test-results/habitats-2026-10-23');
const base=resolve(root,process.argv.find(a=>a.startsWith('--base='))?.slice(7)??'test-results/habitats-2026-10-23/baseline').replaceAll('\\','/');
const port=Number(process.argv.find(a=>a.startsWith('--port='))?.slice(7)??5411);
const {chromium}=createRequire(import.meta.url)('playwright-core');
await mkdir(out,{recursive:true});
const server=await createServer({root,cacheDir:resolve(out,'.vite-cache'),logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,open:false,hmr:false,fs:{strict:false}}});
const result={base,changed:[],unchanged:[],frames:[],clicks:[],errors:[],warnings:[]};let browser;
try{
 await server.listen();browser=await chromium.launch({headless:true,channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1600,height:1000}});
 page.on('pageerror',e=>result.errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'){
  const entry={text:m.text(),location:m.location()};
  (entry.location.url.endsWith('/favicon.ico')?result.warnings:result.errors).push(entry);
 }});
 await page.goto(`http://127.0.0.1:${port}`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.scene?.textures.exists('site_treant_grove'),null,{timeout:90000});
 const atlas=await page.evaluate(async base=>{
  const {pixelCanvas}=await import('/src/render/textures.ts'),current=await import('/src/render/lairArt.ts');
  const old=await import('/@fs/'+base+'/src/render/lairArt.ts');
  const {SITE_TYPES}=await import('/src/render/siteArt.ts'),oldSites=await import('/@fs/'+base+'/src/render/siteArt.ts');
  const oldTower=await import('/@fs/'+base+'/src/render/strongholdArt.ts');
  const {SITES}=await import('/src/content/sites.ts'),scene=window.scene;
  const targets=['hound_den','troll_crag','treant_grove','amber_nest'],changed=[],unchanged=[];
  const image=key=>scene.textures.get(key).getSourceImage();
  const pixels=im=>im.getContext('2d').getImageData(0,0,im.width,im.height).data;
  const compare=(a,b)=>{const x=pixels(a),y=pixels(b);if(x.length!==y.length)return Infinity;let diff=0;for(let i=0;i<x.length;i+=4)if(x[i]!==y[i]||x[i+1]!==y[i+1]||x[i+2]!==y[i+2]||x[i+3]!==y[i+3])diff++;return diff;};
  const keyOf=(type,look)=>'site_'+type+(look==='live'?'':'_'+look);
  for(const [type,looks]of Object.entries(current.LAIR_LOOKS))for(const look of looks){
   const key=keyOf(type,look),copy='before_'+key;
   pixelCanvas(scene,copy,old.LAIR_CANVAS.width,old.LAIR_CANVAS.height,c=>old.drawLair(c,type,look));
   const a=image(key),b=image(copy),d=pixels(a);let edge=0,solid=0;
   for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++)if(d[(y*a.width+x)*4+3]>=240){solid++;if(x===0||y===0||x===a.width-1||y===a.height-1)edge++;}
   const row={key,type,look,w:a.width,h:a.height,differentPixels:compare(a,b),edge,solid};
   (targets.includes(type)?changed:unchanged).push(row);
  }
  for(const type of SITE_TYPES){const f=oldSites.siteFrame(type),oldCanvas=document.createElement('canvas');oldCanvas.width=f.w;oldCanvas.height=f.h;oldSites.drawSiteArt(oldCanvas.getContext('2d'),type);const key='site_'+type;unchanged.push({key,differentPixels:compare(image(key),oldCanvas)});}
  pixelCanvas(scene,'before_tower',oldTower.STRONGHOLD_CANVAS.width,oldTower.STRONGHOLD_CANVAS.height,c=>oldTower.drawStronghold(c,false));unchanged.push({key:'site_watchtower',differentPixels:compare(image('site_watchtower'),image('before_tower'))});
  const sheet=(w,h)=>{const s=document.createElement('canvas');s.width=w;s.height=h;const g=s.getContext('2d');g.imageSmoothingEnabled=false;g.fillStyle='#282a29';g.fillRect(0,0,w,h);g.font='17px sans-serif';return {s,g};};
  const summary=sheet(960,680),states=sheet(1440,1280);
  const drawPair=(g,type,look,x,y,width)=>{
   g.fillStyle='#5f7348';g.fillRect(x+8,y+34,width-16,240);g.fillStyle='#e1d7b8';g.fillText('PRZED',x+30,y+62);g.fillText('PO',x+width/2+30,y+62);
   for(const [key,cx]of [['before_'+keyOf(type,look),x+width*.25],[keyOf(type,look),x+width*.75]]){const im=image(key),z=3;g.drawImage(im,cx-im.width*z/2,y+246-current.LAIR_ROOT*z,im.width*z,im.height*z);}
  };
  targets.forEach((type,i)=>{
   const sx=(i%2)*480,sy=Math.floor(i/2)*340;
   summary.g.fillStyle='#e1d7b8';summary.g.fillText(SITES[type].name,sx+15,sy+26);drawPair(summary.g,type,'live',sx,sy+30,480);
   const looks=current.LAIR_LOOKS[type];looks.forEach((look,j)=>{const x=j*480,y=i*320;states.g.fillStyle='#e1d7b8';states.g.fillText(SITES[type].name+' · '+({live:'zamieszkane',empty:'puste',kept:'przejęte'})[look],x+15,y+25);drawPair(states.g,type,look,x,y+25,480);});
  });
  const variants=targets.map(type=>({type,distinct:current.LAIR_LOOKS[type].every((look,i,all)=>all.slice(i+1).every(next=>compare(image(keyOf(type,look)),image(keyOf(type,next)))>5))}));
  return {changed,unchanged,variants,summary:summary.s.toDataURL(),states:states.s.toDataURL()};
 },base);
 result.changed=atlas.changed;result.unchanged=atlas.unchanged;result.variants=atlas.variants;
 for(const [name,data]of [['before-after',atlas.summary],['states',atlas.states]])await writeFile(resolve(out,name+'.png'),Buffer.from(data.split(',')[1],'base64'));
 assert.equal(result.changed.length,11);assert.ok(result.changed.every(r=>r.differentPixels>100&&r.edge===0&&r.solid>200),JSON.stringify(result.changed));
 assert.ok(result.unchanged.every(r=>r.differentPixels===0));assert.ok(result.variants.every(r=>r.distinct));
 await page.locator('[data-act="showcase"]').click();await page.locator('[data-act="showcase-exhibition"]').click();await page.waitForFunction(()=>window.game.state?.showcase);
 const shot=async(name,type,zoom,variant)=>{
  await page.mouse.move(1590,990);
  const at=await page.evaluate(({type,zoom})=>{const s=window.game.state,site=s.sites.find(t=>t.type===type);s.showcase.labels=false;window.game.clearSelection();window.game.emit('showcase-focus',site.x,site.y,zoom);return {id:site.id,x:site.x,y:site.y,seed:s.seed};},{type,zoom});
  await page.waitForTimeout(450);await page.screenshot({path:resolve(out,name+'.png')});result.frames.push({name,type,zoom,variant,...at});return at;
 };
 for(const type of ['hound_den','troll_crag','treant_grove','amber_nest']){
  await shot('exhibition-'+type,type,1.5,'exhibition');
  const click=await page.evaluate(async type=>{
   const {siteFrame}=await import('/src/render/siteArt.ts'),site=window.game.state.sites.find(t=>t.type===type),f=siteFrame(type),im=window.scene.textures.get('site_'+type).getSourceImage(),a=im.getContext('2d').getImageData(0,0,im.width,im.height).data;
   for(let y=2;y<f.root-8;y++)for(let x=2;x<f.w-2;x++)if(a[(y*f.w+x)*4+3]>240){const wx=(site.x+.5)*32-f.w+x*2+1,wy=(site.y+.5)*32-f.root*2+y*2+1;return {id:site.id,...window.scene.worldToScreen(wx/32,wy/32)};}
  },type);await page.mouse.click(click.x,click.y);assert.equal(await page.evaluate(()=>window.game.selection.site),click.id);result.clicks.push(type);
 }
 for(const seed of [104729,987654321]){
  await page.evaluate(async seed=>{const {createShowcaseWorld}=await import('/src/sim/showcase-world.ts');window.game.start(createShowcaseWorld(seed));},seed);
  for(const type of ['hound_den','troll_crag','treant_grove','amber_nest'])for(const zoom of [1,1.75])await shot(`world-${seed}-${type}-${zoom}`,type,zoom,'world');
 }
 assert.deepEqual(result.errors,[]);console.log(JSON.stringify({changed:result.changed.length,unchanged:result.unchanged.length,clicks:result.clicks,frames:result.frames.length}));
}finally{
 await writeFile(resolve(out,'results.json'),JSON.stringify(result,null,2));await browser?.close();await server.close();
}
