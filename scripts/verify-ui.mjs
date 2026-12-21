// Regresje paneli w prawdziwej przeglądarce; dane i zapisy tylko w nowym kontekście.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createServer} from 'vite';
const root=resolve(process.argv.find(a=>a.startsWith('--root='))?.slice(7)??resolve(import.meta.dirname,'..'));
const out=resolve(process.argv.find(a=>a.startsWith('--out='))?.slice(6)??resolve(root,'test-results/ui-regressions'));
const {chromium}=createRequire(import.meta.url)('playwright-core');
const server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',port:5376,strictPort:true,open:false,hmr:false}});
let browser;const checks={},errors=[];
await mkdir(out,{recursive:true});
try{
 await server.listen();
 browser=await chromium.launch({headless:true,channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1280,height:850}});
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
 await page.goto('http://127.0.0.1:5376',{waitUntil:'domcontentloaded'});
 await page.locator('[data-act="new"]').click();await page.locator('[data-act="start"]').click();
 assert.equal(await page.evaluate(()=>window.game.speed),1,'nowa partia nie dziedziczy pauzy poprzedniej');
 await page.waitForFunction(()=>window.game?.state);
 await page.evaluate(()=>{window.game.setSpeed(0);window.game.state.factions[0].res.ess=1000;});
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(text)=>{window.__diagnosticReport=text;}}}));
 await page.locator('.top [data-act="menu"]').click();await page.locator('[data-act="progress"]').click();
 await page.locator('[data-act="copy-summary"]').click();await page.waitForFunction(()=>!!window.__diagnosticReport);
 const diagnosticReport=await page.evaluate(()=>window.__diagnosticReport);
 assert.match(diagnosticReport,/Wersja raportu: 2/);assert.match(diagnosticReport,/Stan własny przy kopii/);
 await page.locator('.screen-progress [data-act="resume"]').click();checks.liveDiagnosticCopy=true;
 await page.locator('.top [data-act="army"]').click();await page.locator('.command-dock[data-tab="forces"]').waitFor({state:'visible'});
 await page.locator('.top [data-act="discoveries"]').click();
 assert.equal(await page.locator('.command-dock:visible').count(),0);
 await page.evaluate(()=>{
   // treść okna przewija się w środku; nagłówek i stopka zostają na miejscu
   const modal=document.querySelector('#ui .veil .screen-body');modal.scrollTop=450;
   const button=modal.querySelector('button[data-act="research"]:not(:disabled)');button.focus({preventScroll:true});
   window.__uiProbe={modal,button,top:modal.scrollTop,zoom:window.scene.cameras.main.zoom,scrollX:window.scene.cameras.main.scrollX};
   window.__removed=0;window.__mutation=new MutationObserver(rows=>{for(const r of rows)window.__removed+=r.removedNodes.length;});
   window.__mutation.observe(modal,{childList:true,subtree:true});
   const s=window.game.state;
   // Minuta aktualizacji czasu/Esencji przez rzeczywisty handler MP, bez podmieniania świata.
   for(let i=0;i<60;i++){s.time++;s.factions[0].res.ess++;s.network={};window.game.emit('network-update');delete s.network;}
 });
 const stable=await page.evaluate(()=>({node:window.__uiProbe.modal===document.querySelector('#ui .veil .screen-body'),scroll:window.__uiProbe.modal.scrollTop,top:window.__uiProbe.top,focus:document.activeElement===window.__uiProbe.button,removed:window.__removed}));
 assert.ok(stable.top>0);assert.equal(stable.node,true);assert.equal(stable.scroll,stable.top);assert.equal(stable.focus,true);assert.equal(stable.removed,0);
 checks.discoveryUpdates=stable;
 await page.evaluate(()=>window.__uiProbe.modal.focus({preventScroll:true}));
 await page.keyboard.press('Space');await page.keyboard.down('KeyD');await page.waitForTimeout(250);await page.keyboard.up('KeyD');
 assert.deepEqual(await page.evaluate(()=>({speed:window.game.speed,x:window.scene.cameras.main.scrollX})),await page.evaluate(()=>({speed:0,x:window.__uiProbe.scrollX})));
 checks.noGameShortcutsThroughPanel=true;
 await page.locator('button[data-act="research"]:not(:disabled)').first().focus();
 const before=await page.evaluate(()=>window.game.state.factions[0].discoveries.length);
 await page.keyboard.press('Enter');
 assert.equal(await page.evaluate(()=>window.game.state.factions[0].discoveries.length),before+1);
 checks.keyboardActivation=true;
 await page.screenshot({path:resolve(out,'discoveries.png')});
 await page.keyboard.press('Escape');assert.equal(await page.locator('#ui .veil').count(),0);
 await page.locator('.top [data-act="recruit"]').click();await page.locator('.command-dock[data-tab="levy"]').waitFor({state:'visible'});
 await page.locator('.top [data-act="menu"]').click();assert.equal(await page.locator('.command-dock:visible').count(),0);
 await page.keyboard.press('Escape');assert.equal(await page.locator('#ui .veil').count(),0);
 checks.panelDismissal=true;
 await page.evaluate(()=>{window.game.setMode({kind:'build',type:'wall'});window.game.state.outcome={win:true,reason:'Próba zakończonej partii'};});
 await page.locator('[data-act="observe"]').waitFor();await page.locator('[data-act="observe"]').click();
 await page.waitForTimeout(600);assert.equal(await page.locator('#ui .veil').count(),0);
 await page.evaluate(()=>window.game.emit('outcome',window.game.state.outcome));assert.equal(await page.locator('#ui .veil').count(),0);
 await page.evaluate(()=>window.game.setMode({kind:'build',type:'wall'}));assert.equal(await page.evaluate(()=>window.game.mode.kind),'select');
 await page.screenshot({path:resolve(out,'observe.png')});checks.finishedMap=true;
 for(const win of [true,false]){
   await page.evaluate(win=>{const s=window.game.state;s.outcome={win,reason:'Próba zwycięstwa i porażki'};window.game.start(s);},win);
   await page.locator('[data-act="observe"]').waitFor();
   assert.equal(await page.locator('[data-act="observe"]').textContent(),'Obejrzyj mapę');
   assert.match(await page.locator('.screen-outcome').textContent(),/Czas i walki są zatrzymane/);
   await page.locator('[data-act="observe"]').click();
   const before=await page.evaluate(()=>({time:window.game.state.time,zoom:window.scene.cameras.main.zoom,x:window.scene.cameras.main.scrollX}));
   await page.keyboard.down('ArrowRight');await page.waitForTimeout(250);await page.keyboard.up('ArrowRight');
   assert.notEqual(await page.evaluate(()=>window.scene.cameras.main.scrollX),before.x);
   await page.mouse.move(640,350);await page.mouse.wheel(0,-120);await page.waitForTimeout(250);
   assert.notEqual(await page.evaluate(()=>window.scene.cameras.main.zoom),before.zoom);
   const town=await page.evaluate(()=>{
     const st=window.game.state.settlements.find(st=>st.faction===0),cam=window.scene.cameras.main;
     cam.centerOn(st.x*32+16,st.y*32+16);window.game.clearSelection();return st.id;
   });
   await page.waitForTimeout(100);
   const point=await page.evaluate(id=>{const st=window.game.state.settlements.find(st=>st.id===id),cam=window.scene.cameras.main;return {x:(st.x*32+16-cam.worldView.x)*cam.zoom,y:(st.y*32+16-cam.worldView.y)*cam.zoom};},town);
   await page.mouse.click(point.x,point.y);await page.waitForTimeout(220);
   assert.equal(await page.evaluate(()=>window.game.selection.settlement),town,'inspekcja osady działa po zakończeniu');
   assert.equal(await page.evaluate(()=>window.game.state.time),before.time);
   await page.evaluate(()=>window.game.emit('outcome',window.game.state.outcome));assert.equal(await page.locator('#ui .veil').count(),0);
   await page.locator('[data-act="progress"]').first().click();await page.locator('[data-act="observe"]').click();
   await page.waitForTimeout(250);assert.equal(await page.locator('#ui .veil').count(),0);
 }
 checks.winLossObservation=true;checks.finishedMapCameraAndInspection=true;
 await page.locator('.top [data-act="menu"]').click();await page.locator('[data-act="quit"]').click();
 await page.locator('[data-act="multiplayer"]').click();assert.equal(await page.locator('#ui .menu').count(),0);
 await page.locator('#mp-back').click();assert.equal(await page.locator('#ui .menu').count(),1);
 checks.networkMenuHandoff=true;
 await page.setViewportSize({width:960,height:640});await page.locator('[data-act="new"]').click();
 await page.keyboard.press('Escape');assert.equal(await page.locator('#ui .menu').count(),1);
 await page.locator('[data-act="new"]').click();await page.locator('[data-act="start"]').click();
 await page.locator('.top [data-act="discoveries"]').click();
 assert.equal(await page.locator('#ui .veil .modal').evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}),true);
 await page.keyboard.press('Escape');await page.locator('.top [data-act="menu"]').click();
 await page.keyboard.press('Escape');assert.equal(await page.locator('#ui .veil').count(),0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 checks.laptop=true;assert.deepEqual(errors,[]);
 console.log('UI: przewijanie i fokus, aktualizacje, klawiatura, okna, koniec partii i laptop — OK.');
}finally{await writeFile(resolve(out,'results.json'),JSON.stringify({checks,errors},null,2));await browser?.close();await server.close();}
