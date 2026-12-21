// Porównanie rzeczywistych tekstur Phasera z bazą zachowaną przez git archive.
// Użycie: node scripts/verify-pixel-textures.mjs --base=test-results/repair-baseline
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createServer} from 'vite';
const baseArg=process.argv.find(a=>a.startsWith('--base='))?.slice(7);
assert.ok(baseArg,'Wskaż --base: katalog src zachowany przed zmianą.');
const root=resolve(import.meta.dirname,'..'),base=resolve(baseArg).replaceAll('\\','/');
const out=resolve(root,'test-results/pixel-textures');await mkdir(out,{recursive:true});
const server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',port:5377,strictPort:true,open:false,hmr:false,fs:{strict:false}}});
const {chromium}=createRequire(import.meta.url)('playwright-core');let browser;
try{
 await server.listen();browser=await chromium.launch({headless:true,channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:960,height:640}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5377',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.scene?.textures.exists('shadow'));
 const results=await page.evaluate(async(base)=>{
   const before=await import('/@fs/'+base+'/src/render/textures.ts'),after=await import('/src/render/textures.ts');
   const {UNITS}=await import('/src/content/units.ts'),scene=window.scene,rows=[];
   const gallery=document.createElement('canvas');gallery.width=1280;gallery.height=2400;
   const g=gallery.getContext('2d');g.fillStyle='#211e28';g.fillRect(0,0,gallery.width,gallery.height);g.imageSmoothingEnabled=false;
   window.phaser.loop.sleep();
   const pixels=key=>{const canvas=scene.textures.get(key).getSourceImage();return {w:canvas.width,h:canvas.height,data:new Uint8Array(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data)};};
   const compare=(name,draw)=>{
     const oldKey=draw(before),a=pixels(oldKey);scene.textures.remove(oldKey);
     const key=draw(after),b=pixels(key);let changed=0,alpha=0,maxDelta=0,premultipliedError=0;
     for(let i=0;i<Math.max(a.data.length,b.data.length);i++){
       if(a.data[i]!==b.data[i]){changed++;if(i%4===3)alpha++;maxDelta=Math.max(maxDelta,Math.abs(a.data[i]-b.data[i]));}
       if(i%4!==3)premultipliedError+=Math.abs(a.data[i]*a.data[i-i%4+3]/255-b.data[i]*b.data[i-i%4+3]/255);
     }
     const x=(rows.length%4)*320,y=Math.floor(rows.length/4)*200;
     g.fillStyle='#eee';g.font='12px sans-serif';g.fillText(name,x+8,y+16);g.fillText('GPU / CPU',x+8,y+32);
     for(const [k,p]of [a,b].entries()){const c=document.createElement('canvas');c.width=p.w;c.height=p.h;const ctx=c.getContext('2d');ctx.putImageData(new ImageData(new Uint8ClampedArray(p.data),p.w,p.h),0,0);const scale=Math.min(4,145/p.w,155/p.h);g.drawImage(c,x+8+k*155,y+40,p.w*scale,p.h*scale);}
     rows.push({name,width:b.w,height:b.h,changed,alpha,maxDelta,meanRGBError:premultipliedError/(a.w*a.h*3),dimensions:a.w===b.w&&a.h===b.h});scene.textures.remove(key);
   };
   for(const style of ['kin','orc','elf','dwarf'])for(const type of ['warden','slinger','ram'])for(const pose of ['idle','step','strike'])
     compare(`${style}/${type}/${pose}`,m=>m.ensureUnitTexture(scene,type,90,'#709ca8',UNITS[type].size,style,pose));
   for(const style of ['kin','orc','elf','dwarf','glass'])compare(`portrait/${style}`,m=>m.ensurePortraitTexture(scene,style,'#709ca8'));
   for(const color of [undefined,'#709ca8','#ad7760'])compare(`watchtower/${color??'ruin'}`,m=>m.ensureStrongholdTexture(scene,color));
   for(const type of ['shellback','caravan','leviathan','mistbeast'])compare(type,m=>m.ensureUnitTexture(scene,type,90,'#709ca8',UNITS[type].size));
   return {rows,gallery:gallery.toDataURL()};
 },base);
 await writeFile(resolve(out,'comparison.png'),Buffer.from(results.gallery.split(',')[1],'base64'));
 await writeFile(resolve(out,'results.json'),JSON.stringify({base,results:results.rows,errors},null,2));
 assert.deepEqual(errors,[]);assert.ok(results.rows.every(r=>r.changed===0&&r.dimensions),JSON.stringify(results.rows.filter(r=>r.changed||!r.dimensions)));
 console.log(`${results.rows.length} tekstur: identyczne wymiary i każdy kanał RGBA przed/po.`);
}finally{await browser?.close();await server.close();}
