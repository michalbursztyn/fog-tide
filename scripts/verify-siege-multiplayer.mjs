// Multiplayer w prawdziwych przeglądarkach na prawdziwym serwerze WebSocket: gospodarz i gość.
// Sprawdza mur stawiany przeciąganiem myszy u gościa, rozkaz dla armii 120 jednostek u gospodarza
// (bez zamrożenia karty) i poddanie się gościa z menu sesji. Tunel Cloudflare nie jest tu używany.
// Użycie: node --import tsx scripts/verify-siege-multiplayer.mjs [--out=test-results/siege-multiplayer]
// --only=fortifications: dwa klienty różnych kultur, budowa murów i bram obu orientacji.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { createHost } from '../server/index.ts';
import { spawnUnit } from '../src/sim/build.ts';
import { prime } from '../src/sim/sim.ts';
import { passable, rebuildIndex } from '../src/sim/world.ts';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, arg('out', 'test-results/siege-multiplayer'));
const port = Number(arg('port', '5213'));
const fortificationsOnly = arg('only','') === 'fortifications';
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }

await mkdir(out, { recursive: true });
const host = await createHost({ port: 0, dataDir: await mkdtemp(resolve(tmpdir(), 'fog-siege-mp-')), root });
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true, open: false,
  proxy: { '/api': { target: host.localUrl, changeOrigin: true, headers: { origin: host.localUrl } }, '/socket': { target: host.localUrl, changeOrigin: true, ws: true, headers: { origin: host.localUrl } } } } });
let browser;
const errors = [];
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium' });
  const pages = [];
  for (let i = 0; i < 2; i++) {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    pages.push(page);
    page.on('pageerror', (e) => errors.push(`${i}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(`${i}: ${m.text()}`); });
    await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 60000 });
    await page.waitForTimeout(400);
    await page.evaluate(async () => { window.worldNet = (await import('/src/net/client.ts')).network; });
  }
  const [a, b] = pages;
  // dwie cywilizacje SI w meczu: po poddaniu się gościa gra trwa dalej
  await a.evaluate(() => window.worldNet.create('Gospodarz', 2, 2, 0.85));
  await a.waitForFunction(() => window.worldNet.lobby?.seats.length === 1);
  const invite = await a.evaluate(() => ({ id: window.worldNet.lobby.id, token: window.worldNet.inviteUrl.split('.').at(-1) }));
  await b.evaluate((c) => window.worldNet.connect(c, 'Gość'), invite);
  await b.waitForFunction(() => window.worldNet.lobby?.seats.length === 2);
  if (fortificationsOnly) {
    await a.evaluate(()=>window.worldNet.send('race',{race:'dwarves'}));
    await b.evaluate(()=>window.worldNet.send('race',{race:'orcs'}));
    await a.waitForFunction(()=>window.worldNet.lobby.seats[0].race==='dwarves' && window.worldNet.lobby.seats[1].race==='orcs');
  }
  for (const p of pages) await p.evaluate(() => window.worldNet.send('ready', { ready: true }));
  await a.waitForFunction(() => window.worldNet.lobby.seats.every((s) => s.ready));
  await a.evaluate(() => window.worldNet.send('start'));
  for (const p of pages) await p.waitForFunction(() => window.game.state?.network && window.scene.layers.groundChunks.size > 0, null, { timeout: 60000 });

  // Mały układ startowy po stronie serwera (zasoby, Gród, armia gospodarza); rozkazy, projekcje i obraz są prawdziwe.
  const lobby = host.lobbies.get(invite.id);
  const s = lobby.state;
  lobby.manualPause = true;
  const homes = {};
  for (const f of [0, 4]) {
    const st = s.settlements.find((x) => x.faction === f && x.isCapital);
    st.level = 2;
    st.pop = Math.max(st.pop, 20);
    s.factions[f].res = { food: 3000, mat: 3000, ess: 1000 };
    homes[f] = { x: st.x, y: st.y, id: st.id };
    if (fortificationsOnly) for (let dy=-5;dy<=5;dy++) for (let dx=-5;dx<=5;dx++) {
      const i=(st.y+dy)*s.map.w+st.x+dx;s.map.terrain[i]=2;s.map.elev[i]=0.8;
    }
  }
  const army = [];
  for (let i = 0; !fortificationsOnly && army.length < 120 && i < 600; i++) {
    const x = homes[0].x - 7 + (i % 15), y = homes[0].y + 2 + Math.floor(i / 15);
    if (s.map.terrain[y * s.map.w + x] !== 0 && s.map.terrain[y * s.map.w + x] !== 5) army.push(spawnUnit(s, 'warden', 0, x + 0.5, y + 0.5).id);
  }
  // gospodarz zna już okolicę (daleki rozkaz potrzebuje znanej mapy)
  s.multiplayer.players[0].explored.fill(1);
  rebuildIndex(s);
  prime(s);
  host.broadcast(lobby, [], true);
  await a.waitForFunction((n) => window.game.state.units.filter((u) => u.faction === 0).length >= n, army.length, { timeout: 30000 });
  for (const p of pages) await p.evaluate(() => window.game.start(window.game.state));
  lobby.manualPause = false;
  lobby.speed = 1;
  host.broadcast(lobby);

  const screen = (page, tx, ty) => page.evaluate(({ tx, ty }) => {
    const cam = window.scene.cameras.main;
    return { x: cam.width / 2 + (tx * 32 + 16 - cam.midPoint.x) * cam.zoom, y: cam.height / 2 + (ty * 32 + 16 - cam.midPoint.y) * cam.zoom };
  }, { tx, ty });
  const look = async (page, x, y, zoom) => { await page.evaluate(({ x, y, zoom }) => window.scene.cameras.main.setZoom(zoom).centerOn(x * 32, y * 32), { x, y, zoom }); await page.waitForTimeout(300); };

  // 1. Gość stawia mur przeciągnięciem myszy (rozkaz linii przez serwer)
  const g = homes[4];
  await look(b, g.x + 0.5, g.y - 2, 2);
  await b.evaluate(() => window.game.setMode({ kind: 'build', type: 'wall' }));
  const p0 = await screen(b, g.x - 3, g.y - 3), p1 = await screen(b, g.x + 3, g.y - 3);
  await b.mouse.move(p0.x, p0.y);
  await b.mouse.down();
  await b.mouse.move(p1.x, p1.y, { steps: 6 });
  await b.waitForTimeout(250);
  await b.screenshot({ path: resolve(out, 'gosc-mur-podglad.png') });
  await b.mouse.up();
  const wallsServer = () => s.buildings.filter((x) => x.faction === 4 && x.type === 'wall' && x.y === g.y - 3).length;
  for (let i = 0; i < 50 && wallsServer() < 3; i++) await b.waitForTimeout(100);
  await b.waitForFunction((y) => window.game.state.buildings.filter((x) => x.faction === 0 && x.type === 'wall' && x.y === y).length >= 3, g.y - 3, { timeout: 10000 });
  await b.evaluate(() => window.game.setMode({ kind: 'select' }));
  await b.waitForTimeout(400);
  await b.screenshot({ path: resolve(out, 'gosc-mur-postawiony.png') });
  const guestWalls = wallsServer();
  assert.ok(guestWalls >= 3, `mur gościa na serwerze: ${guestWalls}`);

  // Skupiona regresja prezentacji: serwer buduje dwie osie, gość ma inną kulturę i kolor.
  if (fortificationsOnly) {
    // Zamrożenie czasu fixture bez blokowania prawdziwych poleceń sieciowych.
    lobby.speed=0;
    const gates=[];
    for (const [i,page] of pages.entries()) {
      const actor=i ? 4 : 0, home=homes[actor], vertical=!!i;
      const x=home.x+(vertical?3:0), y=home.y+(vertical?0:3);
      const commands=vertical
        ? [{kind:'buildLine',type:'wall',x0:x,y0:y-2,x,y:y-1},{kind:'buildLine',type:'wall',x0:x,y0:y+1,x,y:y+2}]
        : [{kind:'buildLine',type:'wall',x0:x-2,y0:y,x:x-1,y},{kind:'buildLine',type:'wall',x0:x+1,y0:y,x:x+2,y}];
      for (const command of [...commands,{kind:'build',type:'gate',x,y}]) await page.evaluate((command)=>window.worldNet.command(command),command);
      await page.waitForFunction(({x,y})=>window.game.state.buildings.some((b)=>b.type==='gate' && b.faction===0 && b.x===x && b.y===y),{x,y});
      const gate=s.buildings.find((b)=>b.faction===actor && b.type==='gate' && b.x===x && b.y===y);
      assert.ok(gate);
      for (const b of s.buildings) if(b.faction===actor && (b.type==='wall'||b.type==='gate')) b.progress=1;
      host.broadcast(lobby,[],true);
      const axis=vertical?'vertical':'horizontal';
      await page.waitForFunction(({id,axis})=>window.scene.views.get(id)?.key.endsWith('_'+axis),{id:gate.id,axis});
      const key=await page.evaluate((id)=>window.scene.views.get(id).key,gate.id);
      assert.ok(key.startsWith('w3_'+(vertical?'orc':'dwarf')+'_'), key);
      await look(page,x+0.5,y+0.5,2);
      await page.mouse.move(5,5);
      await page.screenshot({path:resolve(out,vertical?'gosc-brama-pionowa.png':'gospodarz-brama-pozioma.png')});
      gates.push({race:s.factions[actor].race,axis,key});
    }
    assert.deepEqual(errors,[]);
    const result={scope:'fortifications',guestWalls,gates,errors};
    await writeFile(resolve(out,'wynik.json'),JSON.stringify(result,null,2)+'\n');
    console.log(JSON.stringify(result));
  } else {

  // 2. Gospodarz: 120 jednostek, prawy klik daleko (realne zdarzenie myszy, prognoza i serwer)
  await look(a, homes[0].x, homes[0].y + 4, 0.75);
  await a.evaluate((ids) => {
    window.longTasks = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.longTasks.push({ at: e.startTime, ms: e.duration }); }).observe({ type: 'longtask' });
    window.game.select({ units: ids });
  }, army);
  // poczekaj, aż klient dostanie odkrytą mapę od serwera (inaczej „najdalsze znane pole” leży tuż przy armii)
  await a.waitForFunction(() => { const e = window.game.state.map.explored; let n = 0; for (const v of e) n += v ? 1 : 0; return n > e.length * 0.9; }, null, { timeout: 20000 });
  // pola osiągalne pieszo z obozu armii (cel na innej wyspie serwer słusznie odrzuca)
  const reach = new Uint8Array(s.map.w * s.map.h);
  for (const q = [[homes[0].x, homes[0].y + 4]]; q.length;) {
    const [x, y] = q.pop();
    if (x < 0 || y < 0 || x >= s.map.w || y >= s.map.h || reach[y * s.map.w + x] || !passable(s, x, y)) continue;
    reach[y * s.map.w + x] = 1;
    q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  const far = await a.evaluate((reach) => {
    const s = window.game.state, cam = window.scene.cameras.main;
    // najdalsze znane, przejezdne pole w kadrze
    const v = cam.worldView;
    let best = null, bd = -1;
    for (let y = Math.ceil(v.y / 32); y < Math.floor((v.y + v.height) / 32); y++)
      for (let x = Math.ceil(v.x / 32); x < Math.floor((v.x + v.width) / 32); x++) {
        // szyk 120 jednostek potrzebuje wolnego placu: same znane, przejezdne pola w promieniu 5
        let open = true;
        for (let dy = -5; dy <= 5 && open; dy++) for (let dx = -5; dx <= 5 && open; dx++) {
          const i = (y + dy) * s.map.w + x + dx, t = s.map.terrain[i];
          if (!s.map.explored[i] || !reach[i] || t === 0 || t === 5) open = false;
        }
        if (!open) continue;
        // tylko tam, gdzie pod kursorem jest sama mapa (minimapa też jest płótnem), z dala od kroniki wydarzeń u góry
        const sx = cam.width / 2 + (x * 32 + 16 - cam.midPoint.x) * cam.zoom, sy = cam.height / 2 + (y * 32 + 16 - cam.midPoint.y) * cam.zoom;
        if (sx < 60 || sy < 220 || sx > cam.width - 60 || sy > cam.height - 60 || document.elementFromPoint(sx, sy) !== window.scene.game.canvas) continue;
        const d = Math.abs(x - cam.midPoint.x / 32) + Math.abs(y - cam.midPoint.y / 32);
        if (d > bd) { bd = d; best = { x, y }; }
      }
    return best;
  }, [...reach]);
  assert.ok(far && Math.hypot(far.x - homes[0].x, far.y - homes[0].y) > 15, `cel rozkazu daleko od armii: ${JSON.stringify(far)}`);
  const pf = await screen(a, far.x, far.y);
  await a.evaluate(() => { window.sent = []; window.game.on('network-local-order', (c) => window.sent.push(c.kind + ':' + (c.units?.length ?? 0))); });
  // tło: ta sama karta przez 1,5 s bez rozkazu (SwiftShader rysuje programowo, więc klatki bywają długie)
  const quiet0 = await a.evaluate(() => performance.now());
  await a.waitForTimeout(1500);
  const clickAt = await a.evaluate(() => performance.now());
  await a.mouse.click(pf.x, pf.y, { button: 'right' });
  await a.waitForTimeout(1500);
  const sent = await a.evaluate(() => window.sent);
  const under = await a.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y); return `${e?.tagName}.${e?.className}`; }, pf);
  assert.deepEqual(sent, ['move:120'], `klient wysłał jeden rozkaz dla 120 jednostek (cel ${JSON.stringify(far)}, pod kursorem ${under}, zaznaczone ${await a.evaluate(() => window.game.selection.units.length)})`);
  const ordered = () => army.filter((id) => s.units.find((u) => u.id === id)?.order?.kind === 'move').length;
  for (let i = 0; i < 50 && ordered() < army.length; i++) await a.waitForTimeout(100);
  const tasks = await a.evaluate(() => window.longTasks);
  const longest = (from, to) => Math.round(Math.max(0, ...tasks.filter((t) => t.at >= from && t.at < to).map((t) => t.ms)));
  const frames = { quietMs: longest(quiet0, clickAt), afterClickMs: longest(clickAt, clickAt + 1500) };
  const armyOrdered = ordered();
  await a.screenshot({ path: resolve(out, 'gospodarz-armia-120.png') });
  assert.equal(armyOrdered, army.length, 'serwer przyjął rozkaz dla całej armii');

  // 3. Gość poddaje się z menu sesji (dwa kliknięcia)
  const guestTowns = s.settlements.filter((x) => x.faction === 4).length;
  await b.click('.top [data-act="menu"]');
  await b.waitForSelector('#mp-surrender');
  await b.click('#mp-surrender');
  assert.equal(s.factions[4].alive, true, 'pierwsze kliknięcie tylko pyta');
  await b.click('#mp-surrender');
  for (let i = 0; i < 50 && s.factions[4].alive; i++) await b.waitForTimeout(100);
  assert.equal(s.factions[4].alive, false);
  assert.equal(s.settlements.filter((x) => x.faction === 4).length, 0);
  assert.equal(s.outcome, null, 'mecz trwa: zostają gospodarz i SI');
  await b.waitForFunction(() => document.querySelector('.modal h1')?.textContent === 'Upadek', null, { timeout: 10000 });
  const guestEnd = await b.evaluate(() => document.querySelector('.modal')?.textContent ?? '');
  assert.ok(guestEnd.includes('Poddałeś się.'));
  await b.screenshot({ path: resolve(out, 'gosc-poddanie.png') });
  const t0 = s.time;
  await a.waitForTimeout(1500);
  assert.ok(s.time > t0, 'świat gospodarza toczy się dalej');

  const result = { guestWalls, armyOrdered, longestTaskMs: frames, guestTownsBefore: guestTowns, surrendered: !s.factions[4].alive, matchContinues: s.outcome === null, errors };
  await writeFile(resolve(out, 'wynik.json'), JSON.stringify(result, null, 1));
  console.log(JSON.stringify(result, null, 1));
  assert.deepEqual(errors, []);
  }
} finally {
  await browser?.close();
  await server.close();
  await host.close();
}
process.exit(0);
