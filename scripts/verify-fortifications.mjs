// Te same fortyfikacje przed/po w rzeczywistym rendererze, bez uruchamiania symulacji.
// node --import tsx scripts/verify-fortifications.mjs --phase=before|after
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const arg = (key, fallback) => process.argv.find((a) => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
const root = resolve(import.meta.dirname, '..');
const phase = arg('phase', 'after');
const port = Number(arg('port','5234'));
const out = resolve(root, arg('out', 'test-results/fortyfikacje'), phase);
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }
await mkdir(out, { recursive: true });
const vite = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser;
const errors = [], shots = [];
try {
  await vite.listen();
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}`);
  await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 60000 });
  const fixture = await page.evaluate(async () => {
    const { createWorld } = await import('/src/sim/mapgen.ts');
    const { createSettlement, makeBuilding, recomputeTerritory } = await import('/src/sim/build.ts');
    const { derived, rebuildIndex } = await import('/src/sim/world.ts');
    const { prime } = await import('/src/sim/sim.ts');
    const { FACTIONS } = await import('/src/content/factions.ts');
    const { T } = await import('/src/content/terrain.ts');
    const s = createWorld(777, 0.85);
    s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = [];
    s.map.terrain.fill(T.MEADOW); s.map.elev.fill(0.8); s.map.silt.fill(0); s.map.creep.fill(-1); s.map.cut.fill(0);
    s.map.explored.fill(1);
    const ids = [], gates = [];
    for (const [f, culture] of ['kin', 'spore', 'glass'].entries()) {
      const x = 22 + f * 20, y = 28;
      const st = createSettlement(s, f, x, y, true);
      st.level = 3; st.spec = 'fortress'; st.pop = 28; st.name = FACTIONS[culture].name;
      ids.push(st.id);
      const add = (type, px, py) => { const b = makeBuilding(s, type, f, st.id, px, py, 1); s.buildings.push(b); return b; };
      for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== 5) continue;
        const corner = Math.abs(dx) === 5 && Math.abs(dy) === 5;
        const gate = dx === 0 || dy === 0;
        const b = add(corner ? 'tower' : gate ? 'gate' : 'wall', x + dx, y + dy);
        if (gate) gates.push({ id: b.id, culture, axis: dx === 0 ? 'horizontal' : 'vertical' });
      }
      for (const [dx,dy] of [[-2,-2],[2,-2],[-2,2],[2,2]]) add('huts',x+dx,y+dy);
      add('barracks',x-3,y); add('armory',x+3,y);
      // Romby obok prostych murów: oba kierunki ukośne, naroża, bramy i zakończenia.
      const dy = y + 14;
      for (let py = -4; py <= 4; py++) for (let px = -4; px <= 4; px++) {
        if (Math.abs(px) + Math.abs(py) !== 4) continue;
        const isGate = Math.abs(px) === 2 && Math.abs(py) === 2;
        const b = add(isGate ? 'gate' : 'wall', x + px, dy + py);
        if (isGate) gates.push({ id: b.id, culture, axis: px * py > 0 ? 'diagonal-up' : 'diagonal-down' });
      }
    }
    // Duża warownia: długi pierścień z wieżami co kilka pól, bramy na osiach, gęsta zabudowa i wojsko w bramach.
    {
      const { spawnUnit } = await import('/src/sim/build.ts');
      const x = 40, y = 64, f = 0;
      const st = createSettlement(s, f, x, y, false);
      st.level = 3; st.pop = 40; st.name = 'Wielka Warownia';
      const add = (type, px, py) => { const b = makeBuilding(s, type, f, st.id, px, py, 1); s.buildings.push(b); return b; };
      const R = 8;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== R) continue;
        const corner = Math.abs(dx) === R && Math.abs(dy) === R;
        const gate = dx === 0 || dy === 0;
        const tower = corner || (!gate && (Math.abs(dx) === 4 || Math.abs(dy) === 4) && (Math.abs(dx) === R || Math.abs(dy) === R) && (dx + dy) % 8 === 0);
        add(gate ? 'gate' : tower ? 'tower' : 'wall', x + dx, y + dy);
      }
      for (let dy = -6; dy <= 6; dy += 2) for (let dx = -6; dx <= 6; dx += 3) {
        if (Math.abs(dx) < 2 && Math.abs(dy) < 2) continue;
        if (dx === 0 || dy === 0) continue;
        add((dx + dy) % 4 === 0 ? 'huts' : (dx * dy) % 3 === 0 ? 'farm' : 'huts', x + dx, y + dy);
      }
      // oddział przechodzi przez wschodnią i południową bramę
      for (let k = 0; k < 6; k++) spawnUnit(s, k % 2 ? 'slinger' : 'warden', f, x + R - 1.5 + k * 0.6, y + 0.5 + (k % 2 ? 0.25 : -0.25));
      for (let k = 0; k < 4; k++) spawnUnit(s, 'warden', f, x + 0.5 + (k % 2 ? 0.25 : -0.25), y + R - 1 + k * 0.6);
    }
    recomputeTerritory(s); rebuildIndex(s); prime(s);
    window.game.start(s); window.game.setSpeed(0); window.game.select({ units: [] });
    derived(s).visible.fill(1); derived(s).visionVersion++;
    document.querySelector('#ui').style.display = 'none';
    for (const key of ['fog','terr','mist']) window.scene.layers.overlays[key]?.img.setVisible(false);
    window.fortificationFixture = { gates, ids };
    return { gates: gates.length, buildings: s.buildings.length };
  });
  const view = async (x,y,zoom) => {
    await page.evaluate(({x,y,zoom}) => window.scene.cameras.main.setZoom(zoom).centerOn(x*32+16,y*32+16), {x,y,zoom});
    await page.waitForTimeout(450);
  };
  const shot = async (name,clip) => { await page.screenshot({ path: resolve(out,name+'.png'),clip }); shots.push(name); };
  await view(42,28,0.8); await shot('trzy-frakcje');
  for (const [i,culture] of ['kin','spore','glass'].entries()) {
    await view(22+i*20,28,1.8); await shot(culture);
  }
  await view(42,42,0.8); await shot('bramy-ukosne');
  await view(42,42,2.3); await shot('ukosne-zblizenie');
  // te same mury na każdym stopniu przybliżenia gry i w dużej warowni
  for (const zoom of [0.5,1,2,3]) { await view(42,28,zoom); await shot('zoom-'+String(zoom).replace('.','_')); }
  await view(40,64,1.2); await shot('duza-warownia');
  await view(48,64,3); await shot('brama-z-wojskiem');
  for (const [i,culture] of ['kin','spore','glass'].entries()) {
    const x=22+i*20, clip={x:400,y:250,width:640,height:400};
    await view(x,23,4); await shot('brama-'+culture+'-pozioma',clip);
    await view(x+5,28,4); await shot('brama-'+culture+'-pionowa',clip);
  }
  // Każda brama korzysta z tekstury zależnej od własnych sąsiadów, także w widoku gościa.
  const gates = await page.evaluate(() => window.fortificationFixture.gates.map((b) => ({ ...b, key: window.scene.views.get(b.id)?.key })));
  assert.equal(gates.length,24);
  assert.ok(gates.every((g) => g.key));
  for (const culture of ['kin','spore','glass']) {
    const keys = Object.fromEntries(gates.filter((g) => g.culture === culture).map((g) => [g.axis,g.key]));
    assert.notEqual(keys.horizontal, keys.vertical);
    assert.notEqual(keys['diagonal-up'], keys['diagonal-down']);
  }
  let dynamic;
  if (phase === 'after') {
    assert.ok(gates.every((g) => g.key.endsWith(g.axis)), 'rzeczywisty renderer wybiera właściwą oś');
    const id=await page.evaluate(async()=>{
      const {makeBuilding}=await import('/src/sim/build.ts');
      const {rebuildIndex}=await import('/src/sim/world.ts');
      const s=window.game.state, st=s.settlements.find((st)=>st.faction===0);
      const add=(type,x,y)=>{ const b=makeBuilding(s,type,0,st.id,x,y,1);s.buildings.push(b);return b; };
      const gate=add('gate',22,31); add('wall',21,31);add('wall',23,31);rebuildIndex(s);
      window.fortificationProbe=gate.id;return gate.id;
    });
    await page.waitForFunction((id)=>window.scene.views.get(id)?.key.endsWith('_horizontal'),id);
    await page.evaluate(async()=>{
      const {makeBuilding}=await import('/src/sim/build.ts');
      const {rebuildIndex}=await import('/src/sim/world.ts');
      const s=window.game.state, st=s.settlements.find((st)=>st.faction===0);
      s.buildings=s.buildings.filter((b)=>!(b.y===31 && (b.x===21||b.x===23)));
      for(const y of [30,32]) s.buildings.push(makeBuilding(s,'wall',0,st.id,22,y,1));
      rebuildIndex(s);
    });
    await page.waitForFunction((id)=>window.scene.views.get(id)?.key.endsWith('_vertical'),id);
    const anchor=await page.evaluate((id)=>{ const v=window.scene.views.get(id);return {x:v.root.x,y:v.root.y,originY:v.sprite.originY}; },id);
    assert.deepEqual(anchor,{x:22*32+16,y:31*32+16,originY:30/46});
    await page.evaluate(async()=>{
      const {rebuildIndex}=await import('/src/sim/world.ts');
      const s=window.game.state;s.buildings=s.buildings.filter((b)=>b.id!==window.fortificationProbe);rebuildIndex(s);
      window.game.setMode({kind:'build',type:'gate'});
    });
    await view(22,31,2.3);await page.mouse.move(720,450);
    await page.waitForFunction(()=>window.scene.ghost.texture.key.endsWith('_vertical') && window.scene.ghost.visible);
    await shot('podglad-pionowej-bramy');
    dynamic={adjacencyChange:true,previewVertical:true,anchor};
    await page.evaluate(()=>window.game.setMode({kind:'select'}));
  }
  assert.deepEqual(errors,[]);
  const result = { phase, seed: 777, fixture, shots, gates, dynamic, errors };
  await writeFile(resolve(out,'verification.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({phase, fixture, shots, errors}));
} finally {
  await browser?.close(); await vite.close();
}
