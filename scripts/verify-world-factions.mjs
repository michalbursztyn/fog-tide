import { spawnUnit } from '../src/sim/build.ts';
import { createHost } from '../server/index.ts';
import { prime } from '../src/sim/sim.ts';
import { derived } from '../src/sim/world.ts';
import { tmpdir } from 'node:os';
// Prawdziwy renderer i interfejs. Izolowany Vite/Chromium, bez danych sesji użytkownika.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '..'), out = resolve(root, 'test-results/world-factions');
const { chromium } = createRequire(import.meta.url)('playwright-core');
await mkdir(out, { recursive: true });
const dir = await mkdtemp(resolve(tmpdir(),'mgla-world-ui-'));
const host = await createHost({port:0,dataDir:dir,root});
const server = await createServer({ root, logLevel: 'error', server: { host:'127.0.0.1', port:5283, strictPort:true, open:false, hmr:false, proxy:{'/api':{target:host.localUrl,changeOrigin:true,headers:{origin:host.localUrl}},'/socket':{target:host.localUrl,changeOrigin:true,ws:true,headers:{origin:host.localUrl}}} } });
let browser;
const errors = [], checks = {};
try {
  await server.listen();
  browser = await chromium.launch({ headless:true, channel:'chrome', args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport:{ width:1600, height:1000 } });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:5283', { waitUntil:'domcontentloaded', timeout:120000 });
  await page.waitForFunction(() => window.scene?.textures.exists('shadow'));
  await page.waitForTimeout(500);
  await page.locator('[data-act="new"]').click();await page.locator('[data-act="start"]').click();
  await page.waitForFunction(()=>window.game.state);
  checks.fiveCommunities=await page.evaluate(()=>window.game.state.factions.filter(f=>f.ai).map(f=>f.defId));
  assert.deepEqual(checks.fiveCommunities,['spore','glass','orcs','dwarves','elves']);
  await page.evaluate(()=>window.game.quit());await page.locator('[data-act="showcase"]').click();
  await page.locator('[data-act="showcase-exhibition"]').click();await page.waitForFunction(()=>window.game?.state?.showcase);
  await page.locator('.showcase-panel').waitFor();await page.locator('[data-showcase="labels"]').click();
  for(const district of ['elves','glass','spore']) {
    await page.locator('[data-tab="browse"]').click();await page.locator('[data-showcase-district]').selectOption(district);
    await page.waitForTimeout(600);await page.screenshot({path:resolve(out,district+'-showcase-overview.png')});
    await page.locator('.showcase-entry').first().click();await page.waitForTimeout(400);
    await page.screenshot({path:resolve(out,district+'-showcase-close.png')});
  }
  checks.showcaseStories=true;
  const atlas=await page.evaluate(async()=>{
    const {ensureBuildingTexture,ensureHearthTexture}=await import('/src/render/settlementArt.ts');
    const {ensureUnitTexture,ensurePortraitTexture}=await import('/src/render/textures.ts');
    const {FACTIONS}=await import('/src/content/factions.ts');
    const rows=[];for(const type of ['hearth','huts','farm','lumber','condenser','barracks','tower','anchor','nets','workshop','shrine','lighthouse','mill','bellhouse','sawmill','armory'])rows.push([type,ensureBuildingTexture(window.scene,type,'glass',FACTIONS.glass.css)]);
    for(const level of [2,3])rows.push(['hearth '+level,ensureHearthTexture(window.scene,'glass',FACTIONS.glass.css,level)]);
    for(const type of ['shard','mirror','colossus','lens','choir','prism','glass_procession'])for(const pose of ['idle','step','strike'])rows.push([type+' '+pose,ensureUnitTexture(window.scene,type,2,FACTIONS.glass.css,1,'glass',pose)]);
    rows.push(['portrait',ensurePortraitTexture(window.scene,'glass',FACTIONS.glass.css)]);
    const gallery=document.createElement('canvas');gallery.width=1120;gallery.height=Math.ceil(rows.length/7)*135;const g=gallery.getContext('2d');g.fillStyle='#242a35';g.fillRect(0,0,gallery.width,gallery.height);g.imageSmoothingEnabled=false;
    const edges=[];
    rows.forEach(([label,key],i)=>{const image=window.scene.textures.get(key).getSourceImage();const temp=document.createElement('canvas');temp.width=image.width;temp.height=image.height;const c=temp.getContext('2d');c.drawImage(image,0,0);const data=c.getImageData(0,0,temp.width,temp.height).data;let ink=0,edge=0;for(let y=0;y<temp.height;y++)for(let x=0;x<temp.width;x++){const a=data[(y*temp.width+x)*4+3];if(a){ink++;if(x===0||y===0||x===temp.width-1||y===temp.height-1&&label!=='portrait')edge++; // portret jest popiersiem, celowo kończy się na dolnej krawędzi
}}if(!ink||edge)edges.push({label,ink,edge});
      const x=i%7*160,y=Math.floor(i/7)*135;g.fillStyle='#d9d4c4';g.font='12px sans-serif';g.fillText(label,x+7,y+122);const scale=Math.min(3,100/image.height);g.drawImage(image,x+80-image.width*scale/2,y+6,image.width*scale,image.height*scale);
    });return {png:gallery.toDataURL().split(',')[1],edges,count:rows.length};
  });
  await writeFile(resolve(out,'glass-atlas.png'),Buffer.from(atlas.png,'base64'));checks.glassAssetBounds={edges:atlas.edges,count:atlas.count};assert.deepEqual(atlas.edges,[]);

  await page.evaluate(async () => {
    const { createWorld } = await import('/src/sim/mapgen.ts');
    const { makeBuilding, spawnUnit, recomputeTerritory } = await import('/src/sim/build.ts');
    const { factionBuilding } = await import('/src/sim/factions/buildings.ts');
    const { derived, rebuildIndex } = await import('/src/sim/world.ts');
    const s = createWorld(777, .85, undefined, { rivals:[4,5] });
    s.sites = []; s.events = []; s.time = 300;
    s.map.explored.fill(1);
    s.factions[0].res = { food:1000, mat:1000, ess:200 };
    for (const f of s.factions) if (f.ai) {
      f.ai.thinkAt = 1e9;
      const home = s.settlements.find(st => st.faction === f.id);
      const types = f.defId === 'dwarves' ? ['barracks','tower','huts'] : ['barracks','huts','tower'];
      const positions = [[2,1],[-2,-1],[0,-2]];
      for (let i=0;i<types.length;i++) {
        const [dx,dy] = positions[i];
        s.buildings.push(makeBuilding(s, types[i], f.id, home.id, home.x+dx, home.y+dy, 1));
      }
      const troops = f.defId === 'dwarves' ? ['dwarf_guard','dwarf_arbalest','dwarf_guard'] : ['orc_raider','orc_hunter','orc_brute'];
      troops.forEach((t,i) => spawnUnit(s,t,f.id,home.x-2+i*1.2,home.y+3));
    }
    for (const b of s.buildings) b.hp = factionBuilding(s,b.faction,b.type).hp;
    rebuildIndex(s); recomputeTerritory(s);
    window.game.start(s); window.game.setSpeed(0);
    derived(s).visible.fill(1); derived(s).visionVersion++;
    window.__world = s;
  });
  const shot = name => page.screenshot({ path:resolve(out,name+'.png') });
  for (const def of ['orcs','dwarves']) {
    await page.evaluate(def => {
      const s=window.__world, f=s.factions.find(f=>f.defId===def), home=s.settlements.find(st=>st.faction===f.id);
      window.scene.cameras.main.setZoom(1.8).centerOn(home.x*32,home.y*32);
    }, def);
    await page.waitForTimeout(700); await shot(def+'-homeland');
  }
  await page.locator('.top [data-act="diplomacy"]').click();
  await page.locator('.contact-card').first().waitFor();
  // lista społeczności po lewej, karta wybranej po prawej
  checks.cards = await page.locator('.contact-entry').count(); assert.equal(checks.cards,2);
  await page.locator('[data-act="contact-pick"][data-def="dwarves"]').click();
  await shot('contacts');
  await page.locator('[data-act="contact"][data-k="charter"]').click();
  await page.waitForFunction(() => window.game.state.factions.find(f=>f.defId==='dwarves').flags['charter.0']>window.game.state.time);
  await page.locator('[data-act="contact"][data-k="delivery"]').first().click();
  checks.delivery = await page.evaluate(() => window.game.state.deliveries?.[0]?.status); assert.equal(checks.delivery,'travelling');
  await shot('contract-and-delivery');
  await page.locator('[data-act="close"]').click();
  await page.evaluate(() => {
    const s=window.__world, u=s.units.find(u=>u.type==='dwarf_caravan');
    window.scene.cameras.main.setZoom(2.5).centerOn(u.x*32,u.y*32);
    window.game.select({ foreignUnit:u.id });
  });
  await page.waitForTimeout(700); await shot('supply-wagon');
  // Składanie terenu z odwróconych fragmentów zachowuje regiony i dekoracje co do piksela.
  checks.chunkParity = await page.evaluate(async () => {
    const { paintTerrain } = await import('/src/render/terrainArt.ts');
    const s=window.__world;
    const a=document.createElement('canvas'), b=document.createElement('canvas');
    a.width=b.width=s.map.w*16;a.height=b.height=s.map.h*16;
    paintTerrain(a.getContext('2d'),s.map,s.seed);
    const chunks=[];
    for(let y=0;y<s.map.h;y+=16)for(let x=0;x<s.map.w;x+=16)chunks.push({x0:x,y0:y,x1:Math.min(s.map.w,x+16),y1:Math.min(s.map.h,y+16)});
    for(const r of chunks.reverse()) paintTerrain(b.getContext('2d'),s.map,s.seed,r);
    const aa=a.getContext('2d').getImageData(0,0,a.width,a.height).data,bb=b.getContext('2d').getImageData(0,0,b.width,b.height).data;
    let count=0;const samples=[];
    for(let i=0;i<aa.length;i+=4)if(aa[i]!==bb[i]||aa[i+1]!==bb[i+1]||aa[i+2]!==bb[i+2]||aa[i+3]!==bb[i+3]){count++;if(samples.length<12)samples.push({x:(i/4)%a.width,y:Math.floor(i/4/a.width),a:[...aa.slice(i,i+4)],b:[...bb.slice(i,i+4)]});}
    return {ok:count===0,count,samples};
  });
  assert.equal(checks.chunkParity.ok,true);
  // Na wąskim ekranie kontakt pozostaje obsługiwalny.
  await page.setViewportSize({width:800,height:900});
  await page.locator('.top [data-act="diplomacy"]').click(); await page.waitForTimeout(250); await shot('contacts-narrow');
  checks.noHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth);
  assert.equal(checks.noHorizontalOverflow,true);
  // Dwa klienty z prawdziwym protokołem; tylko gość zawiera umowę i płaci za transport.
  const open = async () => {
    const p=await browser.newPage({viewport:{width:1440,height:1000}});
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto('http://127.0.0.1:5283',{waitUntil:'domcontentloaded',timeout:90000});await p.waitForFunction(()=>window.scene?.textures.exists('shadow'),null,{timeout:120000});
    await p.evaluate(async()=>{window.net=(await import('/src/net/client.ts')).network;});
    return p;
  };
  await page.close();
  const a=await open(),b=await open();
  await a.evaluate(()=>window.net.create('Ala',2,5,.85));
  await a.waitForFunction(()=>window.net.lobby?.seats.length===1);
  const invite=await a.evaluate(()=>({id:window.net.lobby.id,token:window.net.inviteUrl.split('.').at(-1)}));
  await b.evaluate(c=>window.net.connect(c,'Bartek'),invite);
  await b.waitForFunction(()=>window.net.lobby?.seats.length===2);
  checks.multiplayerHumans=await b.evaluate(()=>window.net.lobby.seats.every(s=>s.race==='humans'));
  assert.equal(checks.multiplayerHumans,true);
  await a.screenshot({path:resolve(out,'multiplayer-lobby.png')});
  for(const p of [a,b])await p.evaluate(()=>window.net.send('ready',{ready:true}));
  await a.waitForFunction(()=>window.net.lobby.seats.every(s=>s.ready));await a.evaluate(()=>window.net.send('start'));
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>window.game.state?.network)));
  const lobby=host.lobbies.get(invite.id),s=lobby.state;
  lobby.speed=0;lobby.manualPause=false;
  for(const actor of s.multiplayer.humans){s.multiplayer.players[actor].explored.fill(1);s.factions[actor].res={food:1000,mat:1000,ess:200};}
  const biomeHomes=s.settlements.filter(st=>['dwarves','orcs','spore','elves','glass'].includes(s.factions[st.faction].defId));
  for(const actor of s.multiplayer.humans)for(const home of biomeHomes)spawnUnit(s,'scout',actor,home.x+2,home.y+2);
  prime(s);for(const actor of s.multiplayer.humans)derived(s).visions[actor].fill(1);
  host.broadcast(lobby,[],true);
  const dwarf=s.factions.find(f=>f.defId==='dwarves');
  await b.waitForFunction(()=>window.game.state.factions[0].res.food===1000);
  await b.locator('.top [data-act="diplomacy"]').click();
  await b.locator('[data-act="contact-pick"][data-def="dwarves"]').click();
  await b.locator('[data-act="contact"][data-k="charter"]').click();
  await b.waitForFunction(()=>window.game.state.factions.find(f=>f.defId==='dwarves').flags['charter.0']>0);
  await b.locator('[data-act="contact"][data-k="delivery"]').first().click();
  await b.waitForFunction(()=>window.game.state.deliveries?.length===1);
  assert.equal(s.deliveries[0].customer,4);
  checks.multiplayerPrivate=await a.evaluate(()=>window.game.state.deliveries.length===0&&!window.game.state.factions.find(f=>f.defId==='dwarves').flags['charter.0']);
  assert.equal(checks.multiplayerPrivate,true);
  assert.equal(s.factions[4].res.food,890);assert.equal(s.factions[0].res.food,1000);
  await b.screenshot({path:resolve(out,'multiplayer-guest-contract.png')});
  checks.serverCharter=dwarf.flags['charter.4']>s.time;assert.equal(checks.serverCharter,true);
  await b.locator('[data-act="contact-pick"][data-def="elves"]').click();
  await b.locator('[data-act="contact"][data-k="passage"]').click();
  await b.waitForFunction(()=>window.game.state.factions.find(f=>f.defId==='elves').flags['passage.0']>0);
  await b.locator('[data-act="contact"][data-k="guide"]').click();
  await b.waitForFunction(()=>window.game.state.factionStories?.guides.length===1);
  await b.locator('[data-act="contact-pick"][data-def="glass"]').click();
  await b.locator('[data-act="contact"][data-k="pilgrim_pact"]').click();
  await b.waitForFunction(()=>window.game.state.factions.find(f=>f.defId==='glass').flags['pilgrimPact.0']>0);
  await b.locator('[data-act="contact"][data-k="pilgrimage"]').first().click();
  await b.waitForFunction(()=>window.game.state.factionStories?.pilgrimages.length===1);
  assert.equal(s.factionStories.guides[0].customer,4);assert.equal(s.factionStories.pilgrimages[0].customer,4);
  checks.privateStories=await a.evaluate(()=>window.game.state.factionStories.guides.length===0&&window.game.state.factionStories.pilgrimages.length===0&&!window.game.state.factions.find(f=>f.defId==='elves').flags['passage.0']);
  assert.equal(checks.privateStories,true);
  await b.screenshot({path:resolve(out,'multiplayer-stories-contracts.png')});

  await b.locator('[data-act="close"]').click();
  checks.multiplayerBiomes=await b.evaluate(async()=>{
    const {paintTerrain}=await import('/src/render/terrainArt.ts');
    const s=window.game.state;window.scene.layers.refresh(true);
    const a=document.createElement('canvas'),b=document.createElement('canvas');a.width=b.width=s.map.w*16;a.height=b.height=s.map.h*16;
    const ac=a.getContext('2d'),bc=b.getContext('2d');paintTerrain(ac,s.map,s.seed);
    for(const chunk of window.scene.layers.groundChunks.values())bc.drawImage(chunk.tex.getSourceImage(),chunk.region.x0*16,chunk.region.y0*16);
    const aa=ac.getImageData(0,0,a.width,a.height).data,bb=bc.getImageData(0,0,b.width,b.height).data;
    let bytes=0;for(let i=0;i<aa.length;i++)if(aa[i]!==bb[i])bytes++;
    return {ids:[...new Set(s.map.habitat)].sort(),mismatchedBytes:bytes};
  });
  assert.deepEqual(checks.multiplayerBiomes.ids,[-1,1,2,3,4]);assert.equal(checks.multiplayerBiomes.mismatchedBytes,0);
  const sporeHome=s.settlements.find(st=>s.factions[st.faction].defId==='spore');
  await b.evaluate(({x,y})=>window.scene.cameras.main.setZoom(1.6).centerOn((x+.5)*32,(y+.5)*32),{x:sporeHome.x,y:sporeHome.y});
  await b.waitForTimeout(400);await b.screenshot({path:resolve(out,'multiplayer-mycelium.png')});
  assert.deepEqual(errors,[]);
  for(const p of [a,b]) await p.evaluate(()=>window.net.disconnect());
  await new Promise(r=>setTimeout(r,100));
} finally {
  await writeFile(resolve(out,'visual-results.json'),JSON.stringify({checks,errors},null,2));
  await browser?.close(); await server.close(); await host.close();
  assert.ok(dir.startsWith(resolve(tmpdir(),'mgla-world-ui-'))); await rm(dir,{recursive:true,force:true});
}
console.log(JSON.stringify(checks,null,2));
