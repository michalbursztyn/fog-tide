import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,process.argv.find(a=>a.startsWith('--out='))?.slice(6)??'test-results/habitats-2026-10-23');
const base=resolve(root,process.argv.find(a=>a.startsWith('--base='))?.slice(7)??'test-results/habitats-2026-10-23/baseline').replaceAll('\\','/');
const atlasOnly=process.argv.includes('--atlas-only'),port=Number(process.argv.find(a=>a.startsWith('--port='))?.slice(7)??5412);
const targets=(process.argv.find(a=>a.startsWith('--only='))?.slice(7)??'boulder_troll,treant').split(',');
assert.ok(targets.length&&new Set(targets).size===targets.length&&targets.every(t=>['boulder_troll','treant'].includes(t)),'Unknown or repeated --only target');
const {chromium}=createRequire(import.meta.url)('playwright-core');await mkdir(out,{recursive:true});
const server=await createServer({root,cacheDir:resolve(out,'.vite-creatures'),logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,open:false,hmr:false,fs:{strict:false}}});
const results={changed:[],unchanged:[],frames:[],errors:[],warnings:[]};let browser;
try{
 await server.listen();browser=await chromium.launch({headless:true,channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1600,height:1000}});
 page.on('pageerror',e=>results.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')
  (m.location().url.endsWith('/favicon.ico')?results.warnings:results.errors).push(m.text());});
 await page.goto(`http://127.0.0.1:${port}`,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.scene?.textures.exists('shadow'),null,{timeout:90000});
 const atlas=await page.evaluate(async ({base,targets})=>{
  const now=await import('/src/render/wildlifeArt.ts'),old=await import('/@fs/'+base+'/src/render/wildlifeArt.ts');
  const {ensureUnitTexture,pixelCanvas}=await import('/src/render/textures.ts'),{UNITS}=await import('/src/content/units.ts');
  const scene=window.scene,colors=[null,'#709ca8','#ad7760'],changed=[],unchanged=[];
  const img=key=>scene.textures.get(key).getSourceImage();
  const px=key=>{const im=img(key);return im.getContext('2d').getImageData(0,0,im.width,im.height).data;};
  const make=(type,pose,color)=>{
   const size=UNITS[type].size,frame=old.WILD_CANVAS[type],before=`old_${type}_${pose}_${color}`;
   pixelCanvas(scene,before,Math.round(frame.w*size),Math.round(frame.h*size),c=>{c.scale(size,size);old.drawWildCreature(c,type,pose,color);});
   const after=ensureUnitTexture(scene,type,color?90:3,color??'',size,undefined,pose);return {before,after};
  };
  const imageSheet=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.imageSmoothingEnabled=false;g.fillStyle='#282a29';g.fillRect(0,0,w,h);g.font='17px sans-serif';return {c,g};};
  const preview=imageSheet(targets.length*550,400),poses=imageSheet(1680,targets.length*690);
  for(const [typeIndex,type]of targets.entries())for(const [colorIndex,color]of colors.entries())for(const [i,pose]of now.wildFrames(type).entries()){
   const pair=make(type,pose,color),a=img(pair.after),d=px(pair.after);let edge=0,solid=0,colorPixels=0;
   for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){const k=(y*a.width+x)*4;if(d[k+3]<240)continue;solid++;if(x===0||y===0||x===a.width-1||y===a.height-1)edge++;
    if(color&&d[k]===parseInt(color.slice(1,3),16)&&d[k+1]===parseInt(color.slice(3,5),16)&&d[k+2]===parseInt(color.slice(5,7),16))colorPixels++;}
   changed.push({type,pose,color,w:a.width,h:a.height,edge,solid,colorPixels});
   const x=i*240,y=(typeIndex*3+colorIndex)*230;poses.g.fillStyle='#e1d7b8';poses.g.fillText(`${type==='treant'?'Drzewiec':'Troll'} · ${pose}`,x+10,y+25);
   poses.g.drawImage(a,x+120-a.width*1.5,y+213-(now.WILD_CANVAS[type].foot*UNITS[type].size/2+1)*3,a.width*3,a.height*3);
   if(pose==='idle'&&!color){const x=typeIndex*550,g=preview.g;g.fillStyle='#e1d7b8';g.fillText(type==='treant'?'Drzewiec':'Troll Głazownik',x+20,30);g.fillStyle='#5f7348';g.fillRect(x+10,52,530,330);
    g.fillStyle='#e1d7b8';g.fillText('PRZED',x+35,80);g.fillText('PO',x+310,80);
    for(const [key,cx,foot]of [[pair.before,x+130,old.WILD_CANVAS[type].foot],[pair.after,x+390,now.WILD_CANVAS[type].foot]]){const im=img(key),z=4;g.drawImage(im,cx-im.width*z/2,346-(foot*UNITS[type].size/2+1)*z,im.width*z,im.height*z);}
   }
  }
  for(const type of Object.keys(now.WILD_CANVAS).filter(t=>!targets.includes(t)))for(const pose of now.wildFrames(type))for(const color of ['boulder_troll','treant'].includes(type)?colors:[null]){
   const pair=make(type,pose,color),a=px(pair.before),b=px(pair.after);unchanged.push({type,pose,color,equal:a.length===b.length&&a.every((n,i)=>n===b[i])});
  }
  const differentPoses=targets.map(type=>{const keys=now.wildFrames(type).map(pose=>make(type,pose,null).after);return {type,unique:keys.every((key,i)=>keys.slice(i+1).every(next=>{const a=px(key),b=px(next);return a.some((n,j)=>n!==b[j]);}))};});
  return {changed,unchanged,differentPoses,preview:preview.c.toDataURL(),poses:poses.c.toDataURL()};
 },{base,targets});
 results.changed=atlas.changed;results.unchanged=atlas.unchanged;results.differentPoses=atlas.differentPoses;
 for(const [name,data]of [['creatures-before-after',atlas.preview],['creature-poses',atlas.poses]])await writeFile(resolve(out,name+'.png'),Buffer.from(data.split(',')[1],'base64'));
 assert.equal(results.changed.length,targets.length*21);assert.ok(results.changed.every(r=>r.edge===0&&r.solid>200&&(!r.color||r.colorPixels>=8)),JSON.stringify(results.changed.filter(r=>r.edge||r.solid<=200||r.color&&r.colorPixels<8)));
 assert.ok(results.unchanged.every(r=>r.equal));assert.ok(results.differentPoses.every(r=>r.unique));
 if(!atlasOnly){
  await page.locator('[data-act="showcase"]').click();await page.locator('[data-act="showcase-exhibition"]').click();await page.waitForFunction(()=>window.game.state?.showcase);
  for(const type of targets)for(const zoom of [1,1.75]){
   const at=await page.evaluate(({type,zoom})=>{const s=window.game.state,u=s.units.find(u=>u.type===type&&u.faction===3);window.game.clearSelection();s.showcase.labels=false;window.game.emit('showcase-focus',u.x,u.y,zoom);return {id:u.id,x:u.x,y:u.y,seed:s.seed};},{type,zoom});
   await page.mouse.move(1590,990);await page.waitForTimeout(400);const name=`creature-exhibition-${type}-${zoom}`;await page.screenshot({path:resolve(out,name+'.png')});results.frames.push({name,type,zoom,variant:'exhibition',...at});
  }
  for(const seed of [104729,987654321]){
   await page.evaluate(async seed=>{const {createShowcaseWorld}=await import('/src/sim/showcase-world.ts');window.game.start(createShowcaseWorld(seed));},seed);
   for(const type of targets)for(const zoom of [1,1.75]){
    const at=await page.evaluate(({type,zoom})=>{const s=window.game.state,u=s.units.find(u=>u.type===type&&u.faction===3);window.game.clearSelection();s.showcase.labels=false;window.game.emit('showcase-focus',u.x,u.y,zoom);return {id:u.id,x:u.x,y:u.y};},{type,zoom});
    await page.mouse.move(1590,990);await page.waitForTimeout(400);const name=`creature-world-${seed}-${type}-${zoom}`;await page.screenshot({path:resolve(out,name+'.png')});results.frames.push({name,type,zoom,seed,variant:'world',...at});
   }
  }
 }
 assert.deepEqual(results.errors,[]);console.log(JSON.stringify({poses:results.changed.length,unchanged:results.unchanged.length,frames:results.frames.length}));
}finally{await writeFile(resolve(out,'creatures-results.json'),JSON.stringify(results,null,2));await browser?.close();await server.close();}
