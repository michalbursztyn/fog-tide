// Prawdziwy interfejs: lokalny panel bez gracza i dwa osobne klienty przez wejście gościnne.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {createServer} from 'vite';
import {createHost} from '../server/index.ts';

const root=resolve(import.meta.dirname,'..'),out=resolve(root,process.argv.find(a=>a.startsWith('--out='))?.slice(6)??'test-results/dedicated-host');
const firstPort=Number(process.argv.find(a=>a.startsWith('--port='))?.slice(7)??'5339');
const dir=await mkdtemp(resolve(tmpdir(),'mgla-dedicated-ui-'));
const host=await createHost({root,port:0,localPort:0,dataDir:dir});
const {chromium}=createRequire(import.meta.url)('playwright-core');
const built=process.argv.includes('--built'),webgl=process.argv.includes('--webgl'),servers=[],errors=[],checks={built,renderer:webgl?'webgl':'canvas'};
let browser;
await mkdir(out,{recursive:true});
try{
  let local=host.localUrl,guest=host.url;
  if(!built){
    for(const [port,target] of [[firstPort,host.localUrl],[firstPort+1,host.url]]){
      const server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,open:false,hmr:false,proxy:{'/api':{target,changeOrigin:true,headers:{origin:target}},'/socket':{target,changeOrigin:true,ws:true,headers:{origin:target}}}}});
      servers.push(server);await server.listen();
    }
    local=`http://127.0.0.1:${firstPort}`;guest=`http://127.0.0.1:${firstPort+1}`;
  }
  // Funkcjonalne testy DOM/sesji nie konkurują o kilka programowo renderowanych kontekstów GPU.
  // --webgl sprawdza także ten backend; osobny pomiar klatek pozostaje w measure-battle-render.
  browser=await chromium.launch({headless:true,channel:'chrome',args:[...(webgl?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--disable-webgl','--disable-gpu']),'--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
  const managerContext=await browser.newContext({viewport:{width:1440,height:1000}});
  const aContext=await browser.newContext({viewport:{width:1440,height:1000}}),bContext=await browser.newContext({viewport:{width:1440,height:1000}});
  for(const context of [managerContext,aContext,bContext])context.setDefaultTimeout(60000);
  const open=async(context,url)=>{const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
    page.on('websocket',ws=>{
      ws.on('framesent',frame=>{try{const m=JSON.parse(String(frame.payload));if(m.type==='join')console.log('Wysłano wejście do sesji.');}catch{}});
      ws.on('framereceived',frame=>{try{const m=JSON.parse(String(frame.payload));if(m.type==='error')console.error('Odmowa serwera:',m.error);if(m.type==='joined')console.log('Przyjęto miejsce:',m.seat,'panel:',m.manager===true);}catch{}});
    });
    await page.bringToFront();await page.goto(url,{waitUntil:'domcontentloaded',timeout:120000});return page;};
  const shot=async(page,name)=>{await page.bringToFront();await page.screenshot({path:resolve(out,name+'.png'),timeout:15000});};
  const manager=await open(managerContext,local);
  // Trzy udawane urządzenia dzielą tutaj jeden programowy GPU. Panel nie potrzebuje animacji mapy.
  if(webgl&&!built)await manager.evaluate(()=>window.phaser.loop.sleep());
  await manager.locator('[data-act="multiplayer"]').click();
  await manager.locator('#mp-hosting').selectOption('dedicated');
  assert.equal(await manager.locator('#mp-name').isVisible(),false);
  await manager.locator('#mp-ai').selectOption('0');
  await shot(manager,'create-server');
  await manager.locator('#mp-create').click();
  await manager.getByRole('heading',{name:'Panel serwera',exact:true}).waitFor();
  assert.equal(await manager.locator('#mp-ready').count(),0);
  const invitation=await manager.locator('#mp-link').inputValue(),hash=new URL(invitation).hash;
  const id=hash.slice(6).split('.')[0];assert.equal(host.lobbies.get(id).seats.length,0);
  await shot(manager,'server-empty');console.log('Panel bez miejsca gracza: OK.');
  // Zamknięty panel odłącza jego WebSocket; ludzie rozpoczynają bez lokalnego uczestnika.
  await manager.locator('#mp-panel-close').click();
  await manager.close();
  const a=await open(aContext,guest+'/'+hash),b=await open(bContext,guest+'/'+hash);
  for(const [page,name] of [[a,'Laptop'],[b,'Kolega']]){await page.bringToFront();await page.locator('#mp-name').fill(name);await page.locator('#mp-create').click();await page.getByRole('heading',{name:'Prywatne lobby',exact:true}).waitFor();}
  await a.waitForFunction(()=>document.querySelectorAll('.network-players>div').length===2);
  assert.equal(await a.locator('#mp-start').count(),1);assert.equal(await b.locator('#mp-start').count(),0);
  await a.bringToFront();await a.locator('#mp-ready').click();await b.bringToFront();await b.locator('#mp-ready').click();
  await a.waitForFunction(()=>[...document.querySelectorAll('.network-players>div')].every(e=>e.textContent.includes('gotowy')));
  await shot(a,'two-remote-players');
  await a.locator('#mp-start').click();
  for(const page of [a,b])await page.locator('.network-bar').waitFor({state:'visible'});
  const lobby=host.lobbies.get(id);assert.deepEqual(lobby.state.multiplayer.humans,[0,4]);assert.deepEqual(lobby.seats.map(s=>s.name),['Laptop','Kolega']);
  const time=lobby.state.time;await a.waitForTimeout(900);assert.ok(lobby.state.time>time);assert.equal(lobby.disconnectUntil,0);
  await shot(a,'laptop-playing');checks.twoRemotePlayers=true;checks.noLocalPlayer=true;console.log('Dwie perspektywy graczy, start bez lokalnego uczestnika: OK.');
  if (!built) for (const page of [a,b]) {
    const proof = await page.evaluate(() => {
      const scene = window.scene; scene.syncObjects(0);
      let checked = 0, maximumError = 0;
      for (const unit of window.game.state.units) if (unit.faction === 0) {
        const point = scene.ownedMotion.position(unit.id), view = scene.views.get(unit.id);
        if (point && view && (!scene.motionVisible || scene.motionVisible.has(unit.id))) {
          checked++; maximumError = Math.max(maximumError, Math.hypot(view.root.x - point.x * 32, view.root.y - point.y * 32));
        }
      }
      return { checked, maximumError };
    });
    assert.ok(proof.checked > 0); assert.ok(proof.maximumError < .001);
  }
  if (!built) checks.renderedOwnedPositions=true;
  await a.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(text)=>{window.__diagnosticReport=text;}}}));
  await a.locator('.top [data-act="menu"]').click();await a.locator('#mp-copy-report').click();
  await a.waitForFunction(()=>!!window.__diagnosticReport);
  const liveReport=await a.evaluate(()=>window.__diagnosticReport);
  assert.match(liveReport,/Wersja raportu: 2/);assert.match(liveReport,/Stan własny przy kopii/);
  assert.match(liveReport,/Rozkazy: wysłane/);assert.ok(!liveReport.includes(id));
  assert.match(liveReport,/dekoder: worker [1-9]\d* ramek, tryb zgodności 0/);
  assert.match(liveReport,/Oś opóźnień v1/);
  assert.match(liveReport,/Odstęp widocznych klatek: n=[1-9]\d*/);
  assert.match(liveReport,/Serwer: pojedynczy krok: n=[1-9]\d*/);
  assert.match(liveReport,/Dostarczenie ramki → zastosowanie: n=[1-9]\d*/);
  checks.automaticLatencyTimeline=true;checks.serverDiagnosticsOnCopy=true;
  checks.realWorkerDecode=true;
  await a.locator('#mp-close').click();checks.liveDiagnosticCopy=true;
  if(!built){
    lobby.state.factions[0].res.ess=1000;host.broadcast(lobby);
    await a.locator('.top [data-act="discoveries"]').click();
    await a.evaluate(()=>{const modal=document.querySelector('#ui .veil .screen-body');modal.scrollTop=450;window.__disc={modal,top:modal.scrollTop};});
    for(let i=0;i<8;i++){lobby.state.factions[0].res.ess+=10;host.broadcast(lobby);await a.waitForTimeout(120);}
    assert.equal(await a.evaluate(()=>window.__disc.modal===document.querySelector('#ui .veil .screen-body')&&window.__disc.modal.scrollTop===window.__disc.top&&window.__disc.top>0),true);
    await a.keyboard.press('Escape',{delay:50});
    await a.locator('#ui .veil').waitFor({state:'detached'});
    // Menu w multiplayerze to jedno menu sesji (bez drugiego przycisku „Sesja”), bez pauzy i tempa
    await a.locator('.top [data-act="menu"]').click();
    assert.equal(await a.locator('#ui .veil').count(),0);assert.equal(await a.locator('.network-overlay').count(),1);
    assert.equal(await a.locator('.network-overlay [data-speed]').count(),0);assert.equal(await a.locator('.top [data-act="speed"]').count(),0);
    const speedBefore=lobby.speed;await a.keyboard.press('Escape',{delay:50});await a.locator('.network-overlay').waitFor({state:'detached'});await a.evaluate(()=>document.activeElement?.blur());await a.keyboard.press('Space',{delay:50});await a.keyboard.press('Digit3',{delay:50});await a.waitForTimeout(300);
    assert.equal(lobby.speed,speedBefore);assert.equal(lobby.vote,null);assert.equal(lobby.pauseUntil,0);checks.noTimeControls=true;
    await a.locator('.top [data-act="menu"]').click();
    await a.keyboard.press('Escape',{delay:50});await a.locator('.network-overlay').waitFor({state:'detached'});
    checks.livePanelUpdates=true;checks.singleModal=true;
    // Rzeczywista projekcja zmiany właściciela i istniejący sprite na obu klientach.
    const {placeBuilding,placementError,spawnUnit}=await import('../src/sim/build.ts');
    const {strongholdTaken,strongholdBreached}=await import('../src/sim/strongholds.ts');
    const {prime}=await import('../src/sim/sim.ts');
    const {T}=await import('../src/content/terrain.ts');
    const s=lobby.state,home=s.settlements.find(st=>st.faction===0&&st.isCapital);
    s.factions[0].res={food:1000,mat:1000,ess:1000};
    const site=s.sites.filter(site=>site.type==='watchtower').sort((x,y)=>Math.hypot(x.x-home.x,x.y-home.y)-Math.hypot(y.x-home.x,y.y-home.y))[0];
    assert.ok(site);
    for(let dx=1;dx<=3;dx++){const i=site.y*s.map.w+site.x+dx;s.map.terrain[i]=T.MEADOW;s.map.elev[i]=0.9;}
    site.hold={f:0,p:1,held:true,by:-1,quiet:false};strongholdTaken(s,site,0);prime(s);
    const forts=['wall','gate','tower'].map((type,i)=>{const x=site.x+1+i;assert.equal(placementError(s,0,type,x,site.y),null,type);const b=placeBuilding(s,0,type,x,site.y);assert.ok(b,type);b.progress=1;return b;});
    spawnUnit(s,'scout',0,site.x+0.5,site.y+1.5).hp=2000;prime(s);host.broadcast(lobby,[],true);
    const wallId=forts[0].id;
    await a.waitForFunction(id=>window.scene.views.has(id),wallId);
    const textureBefore=await a.evaluate(id=>window.scene.views.get(id).sprite.texture.key,wallId);
    strongholdBreached(s,site,4);site.hold={f:4,p:1,held:true,by:-1,quiet:false};strongholdTaken(s,site,4);prime(s);host.broadcast(lobby,[],true);
    await a.waitForFunction(ids=>ids.every(id=>window.game.state.buildings.find(b=>b.id===id)?.faction===4),forts.map(b=>b.id));
    await b.waitForFunction(ids=>ids.every(id=>window.game.state.buildings.find(b=>b.id===id)?.faction===0),forts.map(b=>b.id));
    await a.waitForFunction(({id,key})=>window.scene.views.get(id)?.sprite.texture.key!==key,{id:wallId,key:textureBefore});
    checks.strongholdOwnership=true;checks.capturedWallRepaint=true;
  }
  const panel=await open(managerContext,local);await panel.bringToFront();await panel.locator('[data-act="multiplayer"]').click();await panel.locator(`[data-resume="${id}"]`).click();
  await panel.getByRole('heading',{name:'Panel serwera',exact:true}).waitFor();
  console.log('Powrót lokalnego panelu: OK.');
  assert.equal(await panel.locator('.network-bar').isVisible(),false);assert.equal(await panel.locator('[data-act="army"]').isVisible(),false);
  const previousSave=lobby.savedAt;await panel.locator('#mp-save').click();
  for(let i=0;i<100&&lobby.savedAt<=previousSave;i++)await panel.waitForTimeout(20);assert.ok(lobby.savedAt>previousSave);
  const previousKey=await a.evaluate(()=>JSON.parse(localStorage.getItem('przyplyw.multiplayer.credentials'))[0]);
  await a.close();await panel.locator('[data-return-seat="0"]').waitFor();await panel.locator('[data-return-seat="0"]').click();
  await panel.getByRole('heading',{name:'Nowy link powrotu gracza',exact:true}).waitFor();
  console.log('Rotacja klucza pierwszego gracza w panelu: OK.');
  await panel.waitForTimeout(700);
  const resume=new URL(await panel.locator('.network-overlay input[readonly]').inputValue()).hash;
  await panel.locator('#mp-return-back').click();
  // Podczas zimnego startu kolejnej karty drugi klient nadal odbiera sieć, ale nie obciąża tego samego GPU.
  if(webgl&&!built)await b.evaluate(()=>window.phaser.loop.sleep());
  const rejectedContext=await browser.newContext({viewport:{width:960,height:700}});
  rejectedContext.setDefaultTimeout(60000);
  const rejected=await open(rejectedContext,guest+'/#resume='+previousKey.id+'.'+previousKey.token);
  await rejected.getByRole('alert').filter({hasText:/Nieprawidłowe zaproszenie/}).waitFor();
  assert.equal(await rejected.locator('.network-bar').isVisible(),false);
  await rejected.locator('#mp-cancel-connect').click();await rejected.locator('[data-act="multiplayer"]').waitFor();
  await rejectedContext.close();checks.previousKeyRejected=true;checks.connectionFeedback=true;
  const recovery=await browser.newContext({viewport:{width:1440,height:1000}});
  recovery.setDefaultTimeout(60000);
  const again=await open(recovery,guest+'/'+resume);await again.locator('.network-bar').waitFor({state:'visible',timeout:60000});
  if(webgl&&!built)await b.evaluate(()=>window.phaser.loop.wake());
  assert.ok((await again.locator('.network-status').textContent()).includes('Laptop'));assert.equal(lobby.disconnectUntil,0);checks.firstPlayerRecovery=true;
  await panel.bringToFront();await panel.setViewportSize({width:800,height:850});await panel.waitForTimeout(250);
  assert.equal(await panel.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await shot(panel,'server-panel');console.log('Powrót pierwszego gracza: OK.');
  await panel.locator('#mp-panel-close').click();const before=lobby.state.time;await again.waitForTimeout(600);assert.ok(lobby.state.time>before);assert.equal(lobby.disconnectUntil,0);checks.panelMayClose=true;
  // Klasyczny gospodarz nadal może wybrać zwykłą grę na komputerze serwera.
  await panel.locator('[data-act="multiplayer"]').click();assert.equal(await panel.locator('#mp-hosting').inputValue(),'player');await panel.locator('#mp-ai').selectOption('0');await panel.locator('#mp-create').click();
  await panel.locator('#mp-ready').waitFor();assert.equal(await panel.locator('.network-players>div').count(),1);checks.classicHost=true;
  await b.locator('.top [data-act="menu"]').click();await b.locator('#mp-surrender').click();await b.locator('#mp-surrender').click();
  for(const page of [again,b]){
    await page.locator('[data-act="observe"]').waitFor();
    assert.equal(await page.locator('[data-act="observe"]').textContent(),'Obejrzyj mapę');
    await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(text)=>{window.__copiedSummary=text;}}});});
    await page.locator('[data-act="copy-summary"]').click();
    await page.waitForFunction(()=>!!window.__copiedSummary);
    const copied=await page.evaluate(()=>window.__copiedSummary);
    assert.match(copied,/Żelazo w zapasie \d+ \(szczyt \d+\), ukończone kopalnie \d+ \(szczyt \d+\), żywe katapulty \d+ \(szczyt \d+\)/);
    assert.match(copied,/ziarno niedostępne w widoku sieciowym/);
    assert.match(copied,/Wersja klienta:/);
    await page.locator('[data-act="observe"]').click();
    await page.waitForTimeout(500);assert.equal(await page.locator('#ui .veil').count(),0);
    assert.match(await page.locator('.pausedtag').textContent(),/czas zatrzymany/);
    if(!built){
      const zoom=await page.evaluate(()=>window.scene.cameras.main.zoom);
      await page.mouse.move(720,420);await page.mouse.wheel(0,-120);
      await page.waitForTimeout(200);assert.notEqual(await page.evaluate(()=>window.scene.cameras.main.zoom),zoom);
      await page.locator('[data-act="progress"]').first().click();
      await page.locator('[data-act="observe"]').click();
      await page.waitForTimeout(350);assert.equal(await page.locator('#ui .veil').count(),0);
    }
  }
  assert.ok(lobby.state.outcome);
  const endedAt=lobby.state.time;await again.waitForTimeout(500);assert.equal(lobby.state.time,endedAt);
  await shot(again,'finished-map');checks.observeAfterMatch=true;checks.explicitFrozenMap=true;checks.copiedChronicleSupply=true;
  assert.deepEqual(errors,[]);
}catch(e){
  if(browser)for(const [i,context] of browser.contexts().entries())for(const [j,page] of context.pages().entries()){
    console.error('Surface',i,j,await page.evaluate(async()=>{const {network}=await import('/src/net/client.ts');return {headings:[...document.querySelectorAll('h1')].map(e=>e.textContent),state:!!window.game?.state,manager:network.manager,seat:network.seat,status:network.connectionMessage,socket:network.socket?.readyState,lobby:!!network.lobby,hashLength:location.hash.length};}).catch(()=>null));
    await page.screenshot({path:resolve(out,`failure-${i}-${j}.png`),timeout:3000}).catch(()=>{});
  }
  throw e;
}finally{
  await writeFile(resolve(out,built?'production-results.json':'results.json'),JSON.stringify({checks,errors},null,2));
  await browser?.close();for(const server of servers)await server.close();await host.close();
  assert.ok(dir.startsWith(resolve(tmpdir(),'mgla-dedicated-ui-')));await rm(dir,{recursive:true,force:true});
}
console.log('Sam serwer: UI, dwa oddzielne klienty, start bez panelu, powrót gracza 0 i zwykły gospodarz — OK.');
