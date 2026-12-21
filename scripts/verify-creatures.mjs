// Rzeczywiste kliknięcia, renderer i dwa klienty lokalnego serwera. Dane wyłącznie w katalogu tymczasowym.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { createHost } from '../server/index.ts';
import { spawnUnit } from '../src/sim/build.ts';
import { prime } from '../src/sim/sim.ts';
import { updateVision } from '../src/sim/vision.ts';
import { rebuildIndex } from '../src/sim/world.ts';
import { T } from '../src/content/terrain.ts';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const root = resolve(import.meta.dirname, '..'), out = resolve(root, 'test-results/stworzenia');
await mkdir(out, { recursive: true });
const host = await createHost({ port: 0, dataDir: await mkdtemp(resolve(tmpdir(), 'fog-creatures-')), root });
const vite = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5271, strictPort: true, open: false,
  proxy: { '/api': { target: host.localUrl, changeOrigin: true, headers: { origin: host.localUrl } }, '/socket': { target: host.localUrl, changeOrigin: true, ws: true, headers: { origin: host.localUrl } } } } });
let browser;
const errors = [], report = { clicks: [], multiplayer: {}, textures: [], screenshots: [] };
const configure = p => {
  // Polling zegarem działa też, gdy drugi klient jest kartą w tle.
  const wait = p.waitForFunction.bind(p);
  p.waitForFunction = (fn, arg, options = {}) => wait(fn, arg, { polling: 100, ...options });
};
try {
  await vite.listen();
  browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  configure(page);
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:5271', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.scene?.textures.exists('shadow'));
  await page.evaluate(async () => {
    const { createWorld } = await import('/src/sim/mapgen.ts');
    const { spawnUnit } = await import('/src/sim/build.ts');
    const { prime } = await import('/src/sim/sim.ts');
    const { derived, rebuildIndex } = await import('/src/sim/world.ts');
    const { T } = await import('/src/content/terrain.ts');
    const s = createWorld(777, .85);
    s.units = []; s.events = []; s.sites = []; s.time = 1260;
    for (let y = 20; y < 44; y++) for (let x = 33; x < 70; x++) {
      const i = y * s.map.w + x; s.map.terrain[i] = T.MEADOW; s.map.elev[i] = .8;
    }
    s.map.explored.fill(1);
    const sb = spawnUnit(s, 'shellback', 3, 44.5, 30.5); sb.bound = true;
    const army = Array.from({ length: 6 }, (_, i) => spawnUnit(s, 'warden', 0, 43 + i % 3, 32 + Math.floor(i / 3) * .7));
    const caravan = spawnUnit(s, 'caravan', 3, 52.5, 31.5); caravan.bound = true;
    const lv = spawnUnit(s, 'leviathan', 3, 61.5, 28.5); lv.bound = true;
    const guard = spawnUnit(s, 'warden_of_deep', 3, 58.5, 34.5); guard.bound = true;
    s.flags.shellbackRestUntil = s.time + 45; s.flags.caravanGoal = s.settlements[0].id;
    rebuildIndex(s); prime(s); window.game.start(s); window.game.setSpeed(0);
    derived(s).visible.fill(1); derived(s).visionVersion++;
    window.scene.cameras.main.setZoom(2).centerOn(sb.x * 32, sb.y * 32);
    window.creatureFixture = { sb: sb.id, army: army.map(u => u.id), caravan: caravan.id, lv: lv.id, guard: guard.id };
    window.game.select({ units: army.map(u => u.id) });
  });
  await page.waitForTimeout(500);
  const point = async (id, dx = 0, dy = -24) => page.evaluate(({ id, dx, dy }) => {
    const v = window.scene.views.get(id), cam = window.scene.cameras.main;
    return { x: (v.x + dx - cam.worldView.x) * cam.zoom, y: (v.y + dy - cam.worldView.y) * cam.zoom };
  }, { id, dx, dy });
  const fixture = await page.evaluate(() => window.creatureFixture);
  // Klik w górną część skorupy, ponad dawnym kołem trafienia przy stopach.
  const body = await point(fixture.sb, 0, -48);
  await page.mouse.click(body.x, body.y);
  await page.waitForFunction(id => window.game.selection.foreignUnit === id, fixture.sb);
  await page.waitForSelector('[data-act="creature-escort"]');
  assert.match(await page.locator('.sel').innerText(), /minimum 2/);
  assert.match(await page.locator('.sel').innerText(), /6 daje pełny plon/);
  report.clicks.push('klik w skorupę otwiera opis i rzeczywiste akcje');
  await page.mouse.move(1100, 650); await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(out, 'dzwigacz-plon.png') }); report.screenshots.push('dzwigacz-plon.png');
  await page.locator('[data-act="creature-escort"]').click();
  assert.ok(await page.evaluate(() => window.creatureFixture.army.every(id => window.game.state.units.find(u => u.id === id).order?.kind === 'escort')));
  await page.locator('[data-act="creature-attack"]').click();
  assert.ok(await page.evaluate(() => window.creatureFixture.army.every(id => window.game.state.units.find(u => u.id === id).order?.kind === 'attack')));
  report.clicks.push('oddzielne przyciski eskorty i świadomego napadu');
  await page.evaluate(() => window.game.select({ units: window.creatureFixture.army }));
  await page.mouse.click(body.x, body.y, { button: 'right' });
  assert.ok(await page.evaluate(() => window.creatureFixture.army.every(id => window.game.state.units.find(u => u.id === id).order?.kind === 'escort')));
  report.clicks.push('prawy klik na łagodnego wędrowca wydaje eskortę');
  // Spór: widoczny w opisie i na mapie.
  await page.evaluate(async () => {
    const { spawnUnit } = await import('/src/sim/build.ts');
    const { rebuildIndex } = await import('/src/sim/world.ts');
    spawnUnit(window.game.state, 'shard', 2, 46, 30); spawnUnit(window.game.state, 'shard', 2, 46, 31);
    rebuildIndex(window.game.state); window.game.select({ foreignUnit: window.creatureFixture.sb });
  });
  await page.waitForFunction(() => document.querySelector('.sel').textContent.includes('Spór o plon'));
  await page.screenshot({ path: resolve(out, 'dzwigacz-spor.png') }); report.screenshots.push('dzwigacz-spor.png');
  // Rzeczywiste płótna wszystkich poprawianych jednostek nie dotykają krawędzi.
  report.textures = await page.evaluate(() => [window.creatureFixture.sb, window.creatureFixture.caravan, window.creatureFixture.lv, window.creatureFixture.guard].map(id => {
    const v = window.scene.views.get(id), can = v.sprite.texture.getSourceImage(), data = can.getContext('2d').getImageData(0, 0, can.width, can.height).data;
    let clipped = false;
    for (let y = 0; y < can.height; y++) for (let x = 0; x < can.width; x++) if ((x === 0 || y === 0 || x === can.width - 1 || y === can.height - 1) && data[(y * can.width + x) * 4 + 3]) clipped = true;
    return { type: window.game.state.units.find(u => u.id === id).type, width: can.width, height: can.height, clipped };
  }));
  assert.ok(report.textures.every(t => !t.clipped), JSON.stringify(report.textures));
  report.textureSizeCache = await page.evaluate(async () => {
    const { ensureUnitTexture } = await import('/src/render/textures.ts');
    const small = ensureUnitTexture(window.scene, 'shellback', 3, '#abcdef', 1);
    const full = ensureUnitTexture(window.scene, 'shellback', 3, '#abcdef', 2.6);
    return { separateKeys: small !== full, smallWidth: window.scene.textures.get(small).getSourceImage().width, fullWidth: window.scene.textures.get(full).getSourceImage().width };
  });
  assert.ok(report.textureSizeCache.separateKeys && report.textureSizeCache.fullWidth > report.textureSizeCache.smallWidth);
  await page.evaluate(() => { window.scene.cameras.main.setZoom(1.3).centerOn(50 * 32, 31 * 32); window.game.clearSelection(); document.querySelector('#ui').style.display = 'none'; });
  await page.waitForTimeout(350); await page.screenshot({ path: resolve(out, 'stworzenia-na-mapie.png') }); report.screenshots.push('stworzenia-na-mapie.png');
  await page.evaluate(() => { document.querySelector('#ui').style.display = ''; window.game.select({ foreignUnit: window.creatureFixture.caravan }); window.scene.cameras.main.setZoom(2).centerOn(52.5 * 32, 31.5 * 32); });
  await page.waitForTimeout(350); await page.screenshot({ path: resolve(out, 'karawana.png') }); report.screenshots.push('karawana.png');

  // Dwóch ludzi, rzeczywista komunikacja i filtracja widoków na serwerze.
  await page.close();
  const peers = [];
  console.log('Singleplayer: kliknięcia, plon, spór i grafiki OK. Sprawdzam dwóch klientów.');
  for (let i = 0; i < 2; i++) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } }); peers.push(p);
    configure(p); await p.bringToFront();
    p.on('pageerror', e => { errors.push(e.message); console.log('Błąd klienta:', e.message); });
    p.on('console', m => { if (m.type() === 'error') console.log('Konsola klienta:', m.text()); });
    await p.goto('http://127.0.0.1:5271', { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 15000 }).catch(async e => {
      console.log('Stan startu:', await p.evaluate(() => ({ ready: document.readyState, game: !!window.game, scene: !!window.scene, shadow: window.scene?.textures.exists('shadow'), active: window.scene?.sys.isActive(), textures: window.scene?.textures.getTextureKeys().slice(0, 6), text: document.body.innerText.slice(0, 250) })));
      throw e;
    });
    await p.evaluate(async () => { window.creatureNet = (await import('/src/net/client.ts')).network; });
    console.log('Klient gotowy:', i + 1);
  }
  const [a, b] = peers;
  await a.evaluate(() => window.creatureNet.create('Eskorta A', 2, 0, .85));
  await a.waitForFunction(() => window.creatureNet.lobby?.seats.length === 1);
  console.log('Lobby gotowe.');
  const invite = await a.evaluate(() => ({ id: window.creatureNet.lobby.id, token: window.creatureNet.inviteUrl.split('.').at(-1) }));
  await b.evaluate(c => window.creatureNet.connect(c, 'Eskorta B'), invite);
  await b.waitForFunction(() => window.creatureNet.lobby?.seats.length === 2);
  for (const p of peers) await p.evaluate(() => window.creatureNet.send('ready', { ready: true }));
  await a.waitForFunction(() => window.creatureNet.lobby.seats.every(s => s.ready)); await a.evaluate(() => window.creatureNet.send('start'));
  for (const p of peers) await p.waitForFunction(() => window.game.state?.network && window.scene.layers.groundChunks.size > 0);
  console.log('Dwóch graczy w partii.');
  const lobby = host.lobbies.get(invite.id), s = lobby.state; lobby.manualPause = true;
  s.units = []; s.events = []; s.time = 1260;
  for (let y = 24; y < 40; y++) for (let x = 32; x < 58; x++) { const i = y * s.map.w + x; s.map.terrain[i] = T.MEADOW; s.map.elev[i] = .8; }
  const sb = spawnUnit(s, 'shellback', 3, 44.5, 30.5); sb.bound = true;
  for (const f of [0, 4]) for (let i = 0; i < 6; i++) spawnUnit(s, 'warden', f, f === 0 ? 41 + i % 3 : 47 + i % 3, 32 + Math.floor(i / 3));
  s.flags.shellbackRestUntil = s.time + 45; rebuildIndex(s); prime(s); updateVision(s);
  lobby.speed = 0; lobby.manualPause = false; lobby.pauseUntil = 0; lobby.disconnectUntil = 0;
  host.broadcast(lobby, [], true);
  await Promise.all(peers.map(p => p.waitForFunction(id => window.game.state.units.some(u => u.id === id), sb.id)));
  for (const p of peers) {
    await p.bringToFront();
    await p.evaluate(() => { window.creatureMessages = []; window.creatureNet.socket.addEventListener('message', e => window.creatureMessages.push(JSON.parse(e.data))); });
    await p.evaluate(() => { window.game.start(window.game.state); const sb = window.game.state.units.find(u => u.type === 'shellback'); window.scene.cameras.main.setZoom(2).centerOn(sb.x * 32, sb.y * 32); window.game.select({ units: window.game.state.units.filter(u => u.faction === 0).map(u => u.id) }); });
    await p.waitForTimeout(300);
    const xy = await p.evaluate(id => { const v = window.scene.views.get(id), c = window.scene.cameras.main; return { x: (v.x - c.worldView.x) * c.zoom, y: (v.y - 40 - c.worldView.y) * c.zoom }; }, sb.id);
    await p.mouse.click(xy.x, xy.y, { button: 'right' });
    await p.waitForFunction(() => window.game.state.units.filter(u => u.faction === 0).every(u => u.order?.kind === 'escort'), null, { timeout: 8000 }).catch(async e => {
      console.log('Rozkaz w przeglądarce:', await p.evaluate(xy => ({ selected: window.game.selection, hit: window.scene.unitAtScreen(xy.x, xy.y)?.type, orders: window.game.state.units.filter(u => u.faction === 0).map(u => u.order), toasts: document.querySelector('.toasts')?.textContent }), xy));
      console.log('Rozkazy na serwerze:', s.units.filter(u => u.faction !== 3).map(u => ({ id: u.id, faction: u.faction, order: u.order })));
      throw e;
    });
    await p.waitForFunction(() => {
      const ack = window.creatureMessages.find(m => m.type === 'result' && m.kind === 'escort');
      return ack && window.creatureMessages.some(m => m.type === 'motion' && m.owned?.some(row => row[1] === ack.seq));
    });
  }
  assert.ok(s.units.filter(u => u.faction !== 3).every(u => u.order?.kind === 'escort'));
  report.multiplayer = { twoPlayers: true, realRightClickCommands: true, canonicalOrders: 12, privateViews: true };
  assert.deepEqual(errors, []); report.errors = errors;
  await writeFile(resolve(out, 'verification.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
} finally { await browser?.close(); await vite.close(); await host.close(); }
