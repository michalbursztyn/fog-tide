// Hodowla wierzchowców (sim/herds) w prawdziwym rendererze, interfejsie i serwerze. Dane sesji tymczasowe.
// atlas: Stajnie na trzech etapach w dwóch barwach, stado w drodze i jeździec; żadna tekstura nie jest pusta ani ucięta.
// mapa: obszar „Hodowla i zaopatrzenie jazdy” w Przeglądzie świata z bliska, normalnie i z oddali.
// gra: SP z prawdziwymi przyciskami: odłów z panelu pastwiska, stado w drodze z eskortą, wybieg i ujeżdżanie,
//   jeździec z rezerwacją i anulowaniem, Stadnina, rozbudowa Stajni, rozród, Dwór Stadniny, zapis i wczytanie.
// mp: dwa klienty i serwer: odłów przez serwer, prywatny widok rywala (liczba zwierząt bez rezerwacji i dostaw),
//   odrzucenie cudzego polecenia, zakup u Orków, przejęcie osady ze Stajniami i odtworzenie po restarcie hosta.
// Użycie: node --import tsx scripts/verify-mounts.mjs [--out=test-results/mounts] [--only=atlas,mapa,gra,mp] [--port=5251]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { createHost } from '../server/index.ts';
import { herdsFixture } from './herds-fixture.ts';
import { tick, prime } from '../src/sim/sim.ts';
import { fxQueue } from '../src/sim/world.ts';
import { captureSettlement } from '../src/sim/units.ts';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, arg('out', 'test-results/mounts'));
const only = arg('only', '');
const port = Number(arg('port', '5251'));
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }
const winChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync(winChrome) ? winChrome : '/opt/pw-browsers/chromium');
const want = (name) => !only || only.split(',').some((o) => name.startsWith(o));
const started = Date.now();
const step = (name) => console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(6)} s · ${name}`);
const limit = (promise, ms, name) => {
  let timer;
  return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(Error(`Przekroczony czas kroku: ${name}`)), ms); })]).finally(() => clearTimeout(timer));
};

await mkdir(out, { recursive: true });
const dataDir = await mkdtemp(resolve(tmpdir(), 'fog-mounts-ui-'));
let host = want('mp') ? await createHost({ port: 0, dataDir, root }) : null;
const proxy = host ? { '/api': { target: host.localUrl, changeOrigin: true, headers: { origin: host.localUrl } }, '/socket': { target: host.localUrl, changeOrigin: true, ws: true, headers: { origin: host.localUrl } } } : undefined;
const server = await createServer({ root, logLevel: 'error', cacheDir: resolve(root, 'node_modules', `.vite-mounts-${port}`), server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: false, proxy, watch: { ignored: ['**/*'] } } });
let browser;
const errors = [];
const shots = [];
const checks = {};
let failed = false;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, executablePath, args: [`--use-angle=${process.env.CHROMIUM_ANGLE ?? 'swiftshader'}`, '--enable-unsafe-swiftshader'] });
  const open = async () => {
    const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
    const p = await context.newPage();
    p.setDefaultTimeout(30000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
    await p.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await p.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 60000 });
    await p.waitForTimeout(400);
    return p;
  };
  const page = await open();
  const shot = async (p, name) => { step(`zrzut ${name}`); await limit(p.screenshot({ path: resolve(out, `${name}.png`) }), 60000, name); shots.push(name); };
  const view = async (p, x, y, zoom) => {
    await limit(p.evaluate(({ x, y, zoom }) => { window.scene.cameras.main.setZoom(zoom).centerOn(x * 32, y * 32); }, { x, y, zoom }), 60000, 'kamera');
    await p.waitForTimeout(700);
  };
  const frames = (p) => p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const select = async (p, selection) => { await p.evaluate((sel) => window.game.select(sel), selection); await frames(p); await p.waitForTimeout(150); };

  // --- 1. Atlas
  if (want('atlas')) {
    const result = await page.evaluate(async () => {
      const art = await import('/src/render/settlementArt.ts');
      const tex = await import('/src/render/textures.ts');
      const scale = 4;
      const colors = ['#f2a541', '#4f8fe8'];
      const cv = document.createElement('canvas');
      cv.width = 6 * 40 * scale;
      cv.height = colors.length * (36 * scale + 26) + 20;
      const c = cv.getContext('2d');
      c.fillStyle = '#5d7a45';
      c.fillRect(0, 0, cv.width, cv.height);
      c.imageSmoothingEnabled = false;
      const problems = [];
      let keys = 0;
      colors.forEach((color, row) => {
        let x = 10;
        const items = [
          ['Stajnie (ikona)', art.ensureBuildingTexture(window.scene, 'stables', 'kin', color)],
          ...[1, 2, 3].map((t) => [`etap ${t}`, art.ensureStableTexture(window.scene, t, 'kin', color).key]),
          ['stado', tex.ensureUnitTexture(window.scene, 'herd_drive', row ? 4 : 0, color, 1.3, 'kin', 'idle', false, 3)],
          ['jeździec', tex.ensureUnitTexture(window.scene, 'rider', row ? 4 : 0, color, 1.2, 'kin', 'idle')],
        ];
        for (const [label, key] of items) {
          keys++;
          const src = window.scene.textures.get(key).getSourceImage();
          const y = 10 + row * (36 * scale + 26) + (34 - src.height) * scale;
          c.drawImage(src, x, y, src.width * scale, src.height * scale);
          c.fillStyle = '#fff';
          c.font = '13px sans-serif';
          c.fillText(label, x + 2, 10 + row * (36 * scale + 26) + 34 * scale + 16);
          const t = document.createElement('canvas');
          t.width = src.width; t.height = src.height;
          const tc = t.getContext('2d');
          tc.drawImage(src, 0, 0);
          const d = tc.getImageData(0, 0, src.width, src.height).data;
          let solid = 0, edge = 0;
          for (let yy = 0; yy < src.height; yy++) for (let xx = 0; xx < src.width; xx++) {
            if (d[(yy * src.width + xx) * 4 + 3] < 200) continue;
            solid++;
            if (xx === 0 || yy === 0 || xx === src.width - 1 || yy === src.height - 1) edge++;
          }
          if (solid < 60) problems.push(`${label}/${color}: pusta tekstura (${solid})`);
          if (edge) problems.push(`${label}/${color}: rysunek dotyka krawędzi (${edge} px z ${src.width}×${src.height})`);
          x += Math.max(36, src.width) * scale + 8;
        }
      });
      const a = art.ensureStableTexture(window.scene, 2, 'kin', colors[0]).key, b = art.ensureStableTexture(window.scene, 2, 'kin', colors[1]).key;
      if (a === b) problems.push('ta sama tekstura Stajni dla dwóch barw');
      return { url: cv.toDataURL('image/png'), problems, keys };
    });
    await writeFile(resolve(out, 'atlas-stajnie.png'), Buffer.from(result.url.split(',')[1], 'base64'));
    shots.push('atlas-stajnie');
    checks.atlas = result.keys;
    if (result.problems.length) { failed = true; console.error(result.problems.join('\n')); }
  }

  // --- 2. Mapa: obszar hodowli w Przeglądzie świata
  if (want('mapa')) {
    await page.locator('[data-act="showcase"]').click();await page.locator('[data-act="showcase-exhibition"]').click();
    await page.waitForFunction(() => window.game?.state?.showcase);
    await page.locator('[data-showcase-district]').selectOption('herds');
    await page.waitForTimeout(900);
    await shot(page, 'przeglad-hodowla');
    const items = await page.evaluate(() => window.game.state.showcase.items.filter((i) => i.district === 'herds').map((i) => ({ name: i.name, x: i.x, y: i.y, id: i.entityId, category: i.category })));
    assert.ok(items.length >= 14, `eksponaty hodowli: ${items.length}`);
    for(const [prefix,shotName] of [['Stajnie · wybieg','mapa-osada-stajnie'],['Stajnie Hodowlane','mapa-stajnie-hodowlane'],['Dwór Stadniny','mapa-dwor-stadniny'],['Pastwisko','mapa-pastwisko-stado']]){
      const item=items.find(i=>i.name.startsWith(prefix));assert.ok(item,prefix);await view(page,item.x,item.y,2.6);await shot(page,shotName);
    }
    const bounds=await page.evaluate(()=>window.game.state.showcase.items.find(i=>i.id==='herds').bounds);
    await view(page,bounds.x+bounds.w/2,bounds.y+bounds.h/2,1);await shot(page,'mapa-hodowla-normalnie');
    await view(page,bounds.x+bounds.w/2,bounds.y+bounds.h/2,.5);await shot(page,'mapa-hodowla-oddalenie');
    const pens = await page.evaluate(() => [...window.game.state.buildings].filter((b) => b.type === 'stables' && b.pen && !b.upgrade).map((b) => ({ id: b.id, n: window.scene.views.get(b.id)?.pen?.length ?? 0, want: Math.min([2, 5, 8][(b.tier ?? 1) - 1], b.pen.ready + b.pen.prep.length + b.pen.young.length) })));
    for (const p of pens) assert.equal(p.n, p.want, `bladorogi na wybiegu Stajni ${p.id}`);
    const court = items.find((i) => i.name.startsWith('Dwór Stadniny'));
    await select(page, { building: court.id });
    await page.locator('#ui .sel').filter({ hasText: 'Wybieg' }).waitFor();
    await shot(page, 'panel-dwor-stadniny');
    checks.showcase = { items: items.length, pens: pens.length };
  }

  // Atlas i mapa nie są już używane: zwolnij ich kontekst WebGL przed klientami SP/MP.
  await page.close();

  // --- 3. Gra jednoosobowa: cały łańcuch przyciskami interfejsu
  if (want('gra')) {
    const sp = await open();
    const ids = await sp.evaluate(async () => {
      const { herdsFixture } = await import('/scripts/herds-fixture.ts');
      const { prime } = await import('/src/sim/sim.ts');
      const f = herdsFixture();
      delete f.s.multiplayer;
      f.s.map.explored.fill(1);
      prime(f.s);
      window.game.start(f.s);
      window.game.setSpeed(0);
      window.scene.cameras.main.setZoom(2).centerOn(28 * 32, 22 * 32);
      window.advance = async (sec) => { const { tick } = await import('/src/sim/sim.ts'); for (let k = 0; k < sec * 10; k++) tick(window.game.state); };
      return { pasture: f.pasture.id, stable: f.stable.id, stable2: f.stable2.id, a: f.a.id };
    });
    await sp.evaluate(() => window.advance(2));
    // Puste Stajnie prowadzą do odkrytego pastwiska; zaznaczenie zwierzęcia daje ten sam odłów.
    await select(sp, { building: ids.stable });
    await sp.locator(`[data-act="site-select"][data-id="${ids.pasture}"]`).click();
    await sp.waitForFunction((id) => window.game.selection.site === id, ids.pasture);
    await shot(sp, 'gra-panel-pastwiska');
    const animal = await sp.evaluate((site) => window.game.state.units.find((u) => u.type === 'palehorn' && u.wild?.home === site).id, ids.pasture);
    await select(sp, { foreignUnit: animal });
    const capture = sp.locator(`[data-act="herd"][data-op="capture"][data-stable="${ids.stable}"]`);
    await capture.waitFor();
    assert.ok(await capture.isEnabled());
    await shot(sp, 'gra-panel-bladoroga-odlow');
    await capture.click();
    await sp.waitForFunction(() => window.game.state.deliveries?.some((d) => d.cargo === 'mounts' && d.status === 'preparing'));
    await select(sp, { site: ids.pasture });
    await sp.locator('#ui .sel .supply-status').filter({ hasText: 'Odłów' }).waitFor();
    // stały odłów jednym przyciskiem
    await sp.locator(`[data-act="herd"][data-op="standing"][data-stable="${ids.stable}"]`).click();
    await sp.waitForFunction((site) => window.game.state.factions[0].flags[`herdOrder.${site}`] !== undefined, ids.pasture);
    await sp.evaluate(() => window.advance(31));
    const escort = await sp.evaluate(async () => {
      const { spawnUnit } = await import('/src/sim/build.ts');
      const { prime } = await import('/src/sim/sim.ts');
      const drive = window.game.state.units.find((u) => u.type === 'herd_drive');
      const soldier = spawnUnit(window.game.state, 'warden', 0, drive.x - 1, drive.y);
      prime(window.game.state);
      return { drive: drive.id, soldier: soldier.id };
    });
    await select(sp, { units: [escort.soldier] });
    const at = await sp.evaluate((id) => { const u = window.game.state.units.find((u) => u.id === id), cam = window.scene.cameras.main; return { x: cam.width / 2 + (u.x * 32 - cam.midPoint.x) * cam.zoom, y: cam.height / 2 + (u.y * 32 - cam.midPoint.y) * cam.zoom }; }, escort.drive);
    await sp.mouse.click(at.x, at.y, { button: 'right' });
    await sp.waitForFunction((e) => window.game.state.units.find((u) => u.id === e.soldier)?.order?.kind === 'escort', escort);
    await frames(sp);
    await shot(sp, 'gra-stado-w-drodze');
    await select(sp, { units: [escort.drive] });
    await sp.locator('#ui .sel').filter({ hasText: 'Przeprowadzane stado' }).waitFor();
    await sp.evaluate(() => window.advance(20));
    await sp.waitForFunction(() => window.game.state.deliveries.some((d) => d.cargo === 'mounts' && d.status === 'delivered'));
    await select(sp, { building: ids.stable });
    await sp.locator('#ui .sel').filter({ hasText: 'w ujeżdżaniu' }).waitFor();
    await shot(sp, 'gra-panel-stajni-ujezdzanie');
    await sp.evaluate(() => window.advance(46));
    await select(sp, { settlement: ids.a });
    const train = sp.locator(`[data-act="train"][data-id="rider"][data-s="${ids.a}"]`);
    await train.waitFor();
    await sp.locator('#ui .sel .herd-card').waitFor();
    await train.click();
    await sp.waitForFunction((a) => window.game.state.settlements.find((s) => s.id === a).queue.some((q) => q.mount), ids.a);
    const reserved = await sp.evaluate((b) => window.game.state.buildings.find((x) => x.id === b).pen.ready, ids.stable);
    await sp.locator(`[data-act="cancel"][data-s="${ids.a}"][data-i="0"]`).click();
    await sp.waitForFunction((a) => window.game.state.settlements.find((s) => s.id === a).queue.length === 0, ids.a);
    const returned = await sp.evaluate((b) => window.game.state.buildings.find((x) => x.id === b).pen.ready, ids.stable);
    assert.equal(returned, reserved + 1, 'anulowanie oddało wierzchowca');
    await train.click();
    await sp.evaluate(() => window.advance(20));
    assert.ok(await sp.evaluate(() => window.game.state.units.some((u) => u.type === 'rider' && u.faction === 0)));
    // Stadnina: Gród ze specjalizacją, rozbudowa Stajni z panelu i rozród
    await sp.evaluate((a) => { const st = window.game.state.settlements.find((s) => s.id === a); st.pop = 30; window.game.state.factions[0].res = { food: 300, mat: 300, ess: 300 }; }, ids.a);
    await select(sp, { settlement: ids.a });
    const stud = sp.locator(`[data-act="upgrade"][data-v="stud"][data-s="${ids.a}"]`);
    await stud.waitFor();
    await shot(sp, 'gra-wybor-stadniny');
    await stud.click();
    await sp.evaluate(() => window.advance(46));
    assert.equal(await sp.evaluate((a) => window.game.state.settlements.find((s) => s.id === a).spec, ids.a), 'stud');
    await sp.evaluate((b) => { window.game.state.buildings.find((x) => x.id === b).pen.ready = 2; window.game.state.factions[0].res = { food: 300, mat: 300, ess: 300 }; }, ids.stable);
    await select(sp, { building: ids.stable });
    const up = sp.locator(`[data-act="work-upgrade"][data-id="${ids.stable}"]`);
    await up.waitFor();
    await up.click();
    await sp.evaluate(() => window.advance(32));
    assert.equal(await sp.evaluate((b) => window.game.state.buildings.find((x) => x.id === b).tier, ids.stable), 2);
    await sp.evaluate(() => window.advance(3));
    await select(sp, { building: ids.stable });
    await sp.locator('#ui .sel').filter({ hasText: 'para rozpłodowa' }).waitFor();
    await sp.locator('[data-act="herd"][data-op="breed"]').waitFor();
    await view(sp, 24, 23, 3);
    await shot(sp, 'gra-stajnie-hodowlane');
    // zapis i wczytanie zachowują wybieg, poziom, rozród i stały odłów
    const saved = await sp.evaluate(async (ids) => {
      const { saveGame, loadGame } = await import('/src/sim/save.ts');
      const before = window.game.state;
      saveGame(before, '3');
      const back = loadGame('3');
      window.game.start(back);
      window.game.setSpeed(0);
      const pen = (g) => JSON.stringify(g.buildings.find((x) => x.id === ids.stable).pen);
      return { same: pen(back) === pen(before), tier: back.buildings.find((x) => x.id === ids.stable).tier, standing: back.factions[0].flags[`herdOrder.${ids.pasture}`], mounts: back.flags.mounts };
    }, ids);
    assert.deepEqual(saved, { same: true, tier: 2, standing: ids.stable, mounts: 1 });
    checks.singleplayer = { stableToPasture: true, animalCaptureButton: true, captureButton: true, standingCapture: true, escort: true, breakIn: true, reserveCancel: true, rider: true, studSpec: true, stableUpgrade: true, breeding: true, saveLoad: true };
    await sp.close();
    step('SP: odłów, stado, wybieg, jeździec, Stadnina, rozród, zapis: OK');
  }

  // --- 4. Multiplayer: dwa klienty i serwer, potem restart hosta
  if (want('mp')) {
    const a = await open(), b = await open();
    for (const p of [a, b]) await p.evaluate(async () => { window.net = (await import('/src/net/client.ts')).network; });
    await a.evaluate(() => window.net.create('Hodowla A', 2, 5, .85));
    await a.waitForFunction(() => window.net.lobby?.seats.length === 1);
    const credential = await a.evaluate(() => ({ id: window.net.lobby.id, token: window.net.inviteUrl.split('.').at(-1) }));
    await b.evaluate((c) => { window.net.connect(c, 'Hodowla B'); }, credential);
    await b.waitForFunction(() => window.net.lobby?.seats.length === 2);
    for (const p of [a, b]) await p.evaluate(() => { window.net.send('ready', { ready: true }); });
    await a.waitForFunction(() => window.net.lobby.seats.every((s) => s.ready));
    await a.evaluate(() => { window.net.send('start'); });
    for (const p of [a, b]) await p.waitForFunction(() => window.game.state?.network);
    const lobby = host.lobbies.get(credential.id);
    lobby.manualPause = false;
    lobby.speed = 1;
    const f = herdsFixture();
    // zwiadowca A przy obozie Orków: siedziba jest odkryta, więc kontakt działa
    const { spawnUnit } = await import('../src/sim/build.ts');
    spawnUnit(f.s, 'scout', 0, f.camp.x + 0.5, f.camp.y + 3.5).stance = 'defensive';
    prime(f.s);
    lobby.state = f.s;
    for (const seat of lobby.seats) seat.memory = null;
    host.broadcast(lobby, [], true);
    await a.waitForFunction((id) => window.game.state.sites.some((x) => x.id === id), f.pasture.id);
    await select(a, { site: f.pasture.id });
    await a.locator(`[data-act="herd"][data-op="capture"][data-stable="${f.stable.id}"]`).click();
    await a.waitForFunction(() => window.game.state.deliveries?.some((d) => d.cargo === 'mounts'));
    assert.equal(lobby.state.deliveries.filter((d) => d.cargo === 'mounts').length, 1);
    assert.equal(await b.evaluate(() => (window.game.state.deliveries ?? []).length), 0, 'rywal nie widzi cudzego odłowu');
    for (let k = 0; k < 900; k++) { tick(lobby.state); fxQueue.length = 0; }
    // zwiadowca B przy Stajniach A: widzi liczbę zwierząt, nie rezerwacje ani czasy
    spawnUnit(lobby.state, 'scout', 4, f.stable.x + 0.5, f.stable.y + 2.5).stance = 'defensive';
    prime(lobby.state);
    host.broadcast(lobby, [], true);
    await a.waitForFunction((id) => window.game.state.buildings.find((x) => x.id === id)?.pen?.ready === 2, f.stable.id);
    await b.waitForFunction((id) => window.game.state.buildings.some((x) => x.id === id), f.stable.id);
    const rival = await b.evaluate((id) => window.game.state.buildings.find((x) => x.id === id).pen, f.stable.id);
    assert.deepEqual(rival, { ready: 2, prep: [], young: [] });
    await b.evaluate((id) => { window.net.command({ kind: 'herd', op: 'breed', id, on: true }); }, f.stable.id);
    await b.waitForFunction(() => document.body.textContent.includes('Nieprawidłowy cel rozkazu'));
    await view(b, f.stable.x + 1, f.stable.y + 1, 3);
    await shot(b, 'mp-rywal-widzi-wybieg');
    // zakup u Orków przez kontakty (rozejm uzgodniony okupem)
    lobby.state.factions[0].truce[f.orc] = lobby.state.time + 600;
    host.broadcast(lobby, [], true);
    await a.waitForFunction((orc) => (window.game.state.factions[0].truce[orc] ?? 0) > window.game.state.time, f.orc);
    await a.locator('.top [data-act="diplomacy"]').click();
    await a.locator('[data-act="contact-pick"][data-def="orcs"]').click();
    const buy = a.locator(`[data-k="mounts"][data-dest="${f.a2.id}"]`);
    await buy.waitFor();
    assert.ok(await buy.isEnabled());
    await buy.click();
    await a.waitForFunction(() => window.game.state.deliveries.some((d) => d.cargo === 'mounts' && d.origin === 'orcs'));
    await shot(a, 'mp-kontakt-orkowie');
    await a.keyboard.press('Escape');
    // B zdobywa stolicę A: wybieg przechodzi ze Stajniami, A traci do nich dostęp
    captureSettlement(lobby.state, lobby.state.settlements.find((x) => x.id === f.a.id), 4);
    host.broadcast(lobby, [], true);
    await b.waitForFunction((id) => window.game.state.buildings.find((x) => x.id === id)?.faction === 0, f.stable.id);
    assert.equal(await b.evaluate((id) => window.game.state.buildings.find((x) => x.id === id).pen.ready, f.stable.id), 2);
    await host.persist(lobby);
    const savedState = JSON.parse(await readFile(resolve(dataDir, lobby.id + '.json'), 'utf8')).lobby.state;
    await a.close(); await b.close(); await host.close();
    host = await createHost({ port: 0, dataDir, root });
    const restored = host.lobbies.get(lobby.id)?.state;
    assert.ok(restored);
    const herdState = (g) => ({ flag: g.flags.mounts, pens: g.buildings.filter((x) => x.type === 'stables').map((x) => [x.id, x.faction, x.tier ?? 1, JSON.stringify(x.pen ?? null)]), orders: g.deliveries.filter((d) => d.cargo === 'mounts').map((d) => [d.id, d.status, d.amount, d.stableId]), drives: g.units.filter((u) => u.type === 'herd_drive').map((u) => [u.id, u.herd]) });
    assert.deepEqual(herdState(restored), herdState(savedState));
    checks.multiplayer = { captureThroughServer: true, privateDelivery: true, rivalSeesCountOnly: true, foreignCommandRejected: true, orcsThroughUI: true, capture: true, hostRestart: true };
    step('MP: dwa klienty, prywatność, Orkowie, przejęcie, restart: OK');
  }

  assert.deepEqual(errors, []);
  await writeFile(resolve(out, 'results.json'), JSON.stringify({ checks, shots, errors }, null, 2));
  console.log(JSON.stringify(checks, null, 2));
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await browser?.close();
  await server.close();
  await host?.close();
  if (failed) process.exitCode = 1;
}
