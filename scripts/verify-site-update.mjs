// Lokacje: rzeczywiste tekstury, Przegląd, kliknięcie powiększonego modelu i zwykłe mapy.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'..');
const out=resolve(root,process.argv.find(a=>a.startsWith('--out='))?.slice(6)??'test-results/sites-update-2026-10-23');
const base=process.argv.find(a=>a.startsWith('--base='))?.slice(7);
const port=Number(process.argv.find(a=>a.startsWith('--port='))?.slice(7)??5398);
const {chromium}=createRequire(import.meta.url)('playwright-core');
await mkdir(out,{recursive:true});
const server=await createServer({root,cacheDir:resolve(out,'.vite-cache'),logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,open:false,hmr:false,fs:{strict:false}}});
let browser;const checks={errors:[],console:[],warnings:[],frames:[]};
try{
 await server.listen();browser=await chromium.launch({headless:true,channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1600,height:1000}});page.on('pageerror',e=>checks.errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)checks.errors.push(`HTTP ${r.status()}: ${r.url()}`);});
 page.on('console',m=>{if(m.type()==='error'){
  const entry={text:m.text(),location:m.location()};
  // Chrome pyta o nieobowiązkową ikonę karty poza żądaniami strony.
  (entry.location.url.endsWith('/favicon.ico')?checks.warnings:checks.console).push(entry);
 }});
 await page.goto(`http://127.0.0.1:${port}`,{waitUntil:'domcontentloaded'});
 try{await page.waitForFunction(()=>window.scene?.textures.exists('site_ruins'),null,{timeout:90000});}
 catch(e){await page.screenshot({path:resolve(out,'startup-failure.png')});checks.body=await page.locator('body').innerText();throw e;}
 const atlas=await page.evaluate(async base=>{
  const {SITE_TYPES,siteFrame}=await import('/src/render/siteArt.ts');const {SITES}=await import('/src/content/sites.ts');
  const before=base?await import('/@fs/'+base+'/src/render/siteArt.ts'):null;
  const sheet=document.createElement('canvas');sheet.width=1440;sheet.height=1900;const g=sheet.getContext('2d');g.imageSmoothingEnabled=false;
  g.fillStyle='#26282a';g.fillRect(0,0,sheet.width,sheet.height);g.font='16px sans-serif';const rows=[];
  SITE_TYPES.forEach((type,i)=>{
   const image=window.scene.textures.get('site_'+type).getSourceImage(),f=siteFrame(type),pixels=image.getContext('2d').getImageData(0,0,image.width,image.height);
   let ink=0,edge=0,solid=0;
   for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++){const k=(y*image.width+x)*4,d=pixels.data;if(d[k+3]>=240){solid++;if(x===0||y===0||x===image.width-1||y===image.height-1)edge++;if(d[k]===22&&d[k+1]===17&&d[k+2]===28)ink++;}}
   const x=(i%3)*480,y=Math.floor(i/3)*240;g.fillStyle='#e6d8b3';g.fillText(SITES[type].name,x+12,y+22);g.fillStyle='#637649';g.fillRect(x+10,y+45,460,185);
   if(before){const b=before.siteFrame(type),old=document.createElement('canvas');old.width=b.w;old.height=b.h;before.drawSiteArt(old.getContext('2d'),type);g.drawImage(old,x+90-old.width,y+196-b.root*2,old.width*2,old.height*2);g.fillStyle='#ece6d8';g.fillText('PRZED',x+25,y+220);}
   g.drawImage(image,x+345-f.w,y+196-f.root*2,image.width*2,image.height*2);g.fillStyle='#ece6d8';g.fillText('PO',x+280,y+220);
   rows.push({type,w:image.width,h:image.height,root:f.root,ink,solid,edge});
  });
  g.fillStyle='#e6d8b3';g.fillText('Punkt odniesienia: niezmieniona Straznica i nowsze siedliska',15,1715);
  for(const [key,x] of [['site_watchtower',120],['site_troll_crag',420],['site_treant_grove',740],['site_hound_den',1080]]){const im=window.scene.textures.get(key).getSourceImage();g.drawImage(im,x,1740,im.width*1.5,im.height*1.5);}
  return {rows,png:sheet.toDataURL()};
 },base?resolve(root,base).replaceAll('\\','/'):null);
 await writeFile(resolve(out,'atlas-before-after.png'),Buffer.from(atlas.png.split(',')[1],'base64'));checks.atlas=atlas.rows;
 assert.ok(atlas.rows.every(r=>r.ink>12&&r.edge===0),JSON.stringify(atlas.rows.filter(r=>r.ink<=12||r.edge>0)));
 if(base){checks.newerArt=await page.evaluate(async base=>{
  const oldTextures=await import('/@fs/'+base+'/src/render/textures.ts'),oldLairs=await import('/@fs/'+base+'/src/render/lairArt.ts'),oldTower=await import('/@fs/'+base+'/src/render/strongholdArt.ts');
  const types=['hound_den','pasture','amber_nest','glass_snare','troll_crag','treant_grove'],rows=[];
  const pixels=key=>{const im=window.scene.textures.get(key).getSourceImage();return im.getContext('2d').getImageData(0,0,im.width,im.height).data;};
  const equal=(key,copy)=>{const a=pixels(key),b=pixels(copy);return a.length===b.length&&a.every((n,i)=>n===b[i]);};
  for(const t of types)for(const look of oldLairs.LAIR_LOOKS[t]){const copy='old_'+t+'_'+look;oldTextures.pixelCanvas(window.scene,copy,oldLairs.LAIR_CANVAS.width,oldLairs.LAIR_CANVAS.height,c=>oldLairs.drawLair(c,t,look));const key=look==='live'?'site_'+t:'site_'+t+'_'+look;rows.push({key,equal:equal(key,copy)});}
  oldTextures.pixelCanvas(window.scene,'old_tower',oldTower.STRONGHOLD_CANVAS.width,oldTower.STRONGHOLD_CANVAS.height,c=>oldTower.drawStronghold(c,false));rows.push({key:'site_watchtower',equal:equal('site_watchtower','old_tower')});return rows;
 },resolve(root,base).replaceAll('\\','/'));assert.ok(checks.newerArt.every(r=>r.equal));}
 await page.locator('[data-act="showcase"]').click();await page.locator('[data-act="showcase-exhibition"]').click();await page.waitForFunction(()=>window.game.state?.showcase);
 await page.locator('[data-showcase-district]').selectOption('sites');
 const shot=async(name,x,y,z)=>{await page.evaluate(({x,y,z})=>{const s=window.game.state;s.showcase.labels=false;window.game.emit('showcase-focus',x,y,z);},{x,y,z});await page.waitForTimeout(350);await page.screenshot({path:resolve(out,name+'.png')});checks.frames.push({name,seed:await page.evaluate(()=>window.game.state.seed),x,y,zoom:z});};
 await page.waitForTimeout(300);await page.screenshot({path:resolve(out,'exhibition-all.png')});
 for(const [name,x,y] of [['exhibition-upper',28,105],['exhibition-middle',28,120],['exhibition-lower',28,136]])await shot(name,x,y,1.5);
 const point=await page.evaluate(async()=>{
  const {siteFrame}=await import('/src/render/siteArt.ts');const s=window.game.state,site=s.sites.find(t=>t.type==='bones');window.game.clearSelection();window.game.emit('showcase-focus',site.x,site.y,2);
  const f=siteFrame(site.type),im=window.scene.textures.get('site_bones').getSourceImage(),a=im.getContext('2d').getImageData(0,0,im.width,im.height).data;
  for(let y=1;y<f.root-15;y++)for(let x=3;x<f.w-3;x++)if(a[(y*f.w+x)*4+3]>240){return {id:site.id,wx:(site.x+.5)*32-f.w+x*2+1,wy:(site.y+.5)*32-f.root*2+y*2+1};}
 });
 await page.waitForTimeout(200);const screen=await page.evaluate(p=>window.scene.worldToScreen(p.wx/32,p.wy/32),point);await page.mouse.click(screen.x,screen.y);assert.equal(await page.evaluate(()=>window.game.selection.site),point.id);checks.enlargedModelClick=true;
 for(const seed of [104729,987654321]){
  await page.evaluate(async seed=>{const {createShowcaseWorld}=await import('/src/sim/showcase-world.ts');window.game.start(createShowcaseWorld(seed));},seed);
  assert.deepEqual(await page.evaluate(()=>[window.game.state.map.w,window.game.state.map.h]),[107,107]);
  await shot('world-'+seed+'-overview',53,53,.255);
  const locations=await page.evaluate(()=>['ruins','bones','wreck','legion','harpstone'].map(type=>window.game.state.sites.find(t=>t.type===type)).filter(Boolean).map(t=>({type:t.type,x:t.x,y:t.y})));
  for(const [i,p]of locations.entries())await shot('world-'+seed+'-'+p.type+'-'+i,p.x,p.y,1.5);
 }
 assert.deepEqual(checks.errors,[]);assert.deepEqual(checks.console,[]);console.log(JSON.stringify({models:checks.atlas.length,newerUnchanged:checks.newerArt?.length,click:checks.enlargedModelClick,frames:checks.frames.length}));
}finally{await writeFile(resolve(out,'visual-results.json'),JSON.stringify(checks,null,2));await browser?.close();await server.close();}
