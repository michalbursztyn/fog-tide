// Rzeczywisty panel przejętego zakładu i kryzysu żywnościowego w SP oraz dwóch klientach MP.
// Kontrolowana scena wywołuje prawdziwe captureSettlement; nie udaje bitwy ani całej partii.
// Sesje, zapisy i przeglądarki są izolowane od gry użytkownika.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { createHost } from '../server/index.ts';
import { createWorld } from '../src/sim/mapgen.ts';
import { createSettlement, makeBuilding, spawnUnit } from '../src/sim/build.ts';
import { captureSettlement } from '../src/sim/units.ts';
import { buildingYield, updateEconomy } from '../src/sim/economy.ts';
import { prime } from '../src/sim/sim.ts';
import { fxQueue, rebuildIndex } from '../src/sim/world.ts';
import { T } from '../src/content/terrain.ts';

const root = resolve(import.meta.dirname, '..');
const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const out = resolve(root, arg('out', 'test-results/capture-food'));
const port = Number(arg('port', '5267'));
await mkdir(out, { recursive: true });
const dataDir = await mkdtemp(resolve(tmpdir(), 'fog-capture-food-'));
let host = await createHost({ root, port: 0, localPort: 0, dataDir });
const target = host.localUrl;
const web = await createServer({ root, logLevel: 'error', cacheDir: resolve(root, 'node_modules', `.vite-food-${port}`), server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: false, watch: { ignored: ['**/*'] }, proxy: { '/api': { target, changeOrigin: true, headers: { origin: target } }, '/socket': { target, changeOrigin: true, ws: true, headers: { origin: target } } } } });
const { chromium } = createRequire(import.meta.url)('playwright-core');
let browser;
const errors = [], checks = {}, shots = [];

function fixture() {
  const s = createWorld(777, .85, { names: ['Zdobywca', 'Rywal'], aiCount: 5 });
  const elf = s.factions.find((f) => f.defId === 'elves').id;
  s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = []; s.deliveries = [];
  s.map.terrain.fill(T.MEADOW); s.map.elev.fill(1); s.map.creep.fill(-1); s.map.owner.fill(-1); s.map.cut.fill(0); s.map.silt.fill(0); s.map.habitat?.fill(-1);
  for (const p of Object.values(s.multiplayer.players)) p.explored.fill(1);
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextEclipse: 1e9, shellbackNext: 1e9, caravanNext: 1e9 });
  s.tide.level = .1; s.tide.calmUntil = 1e9;
  createSettlement(s, 0, 20, 20, true);
  const rival = createSettlement(s, 4, 80, 75, true);
  const town = createSettlement(s, elf, 42, 20, true);
  town.name = 'Przejęty Bór'; town.pop = 30;
  const garden = makeBuilding(s, 'farm', elf, town.id, 43, 21, 1); s.buildings.push(garden);
  s.map.terrain[garden.y * s.map.w + garden.x] = T.FOREST;
  for (const f of s.factions) { f.res = { food: 200, mat: 300, ess: 300 }; if (f.ai) { f.ai.thinkAt = 1e9; f.ai.attackAt = 1e9; } }
  spawnUnit(s, 'scout', 4, 45.5, 21.5).stance = 'defensive';
  rebuildIndex(s); prime(s); updateEconomy(s, 0);
  const before = buildingYield(s, garden, 2).food;
  captureSettlement(s, town, 0);
  prime(s); updateEconomy(s, 0); fxQueue.length = 0;
  assert.equal(garden.origin, 'elves'); assert.ok(buildingYield(s, garden, garden.workers).food > 0);
  return { s, town: town.id, garden: garden.id, rival: rival.id, before };
}

try {
  await web.listen();
  browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  const open = async (viewport = { width: 1366, height: 768 }) => {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage(); page.setDefaultTimeout(30000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.scene?.textures.exists('shadow'));
    return page;
  };
  const select = async (page, selection) => { await page.evaluate((sel) => window.game.select(sel), selection); await page.waitForTimeout(180); };
  const shot = async (page, name) => { await page.screenshot({ path: resolve(out, `${name}.png`), timeout: 15000 }); shots.push(name); };
  const foodTip = async (page) => {
    await page.locator('.top [data-tipfn="res:food"]').hover();
    const tip = page.locator('.tipbox.on'); await tip.waitFor();
    for (const text of ['Produkcja i miejsca', 'Mieszkańcy', 'Wojsko i cywile', 'Wzrost ludności', 'Bilans po wszystkich wydatkach']) assert.ok((await tip.innerText()).includes(text), text);
    assert.equal(await tip.count(), 1);
  };
  const gardenPanel = async (page, id, own) => {
    await select(page, { building: id });
    const panel = page.locator('#ui .sel');
    assert.match(await panel.innerText(), /Ogrody Podszytu/);
    assert.match(await panel.innerText(), /\/\s*85\b/);
    if (own) {
      assert.match(await panel.innerText(), /Przejęta budowla/);
      assert.match(await panel.innerText(), /\+0,[1-9]\d* żywności\/s/);
      assert.doesNotMatch(await panel.innerText(), /Rozbudowa → Zagroda|1 z 3/);
    } else assert.doesNotMatch(await panel.innerText(), /Obsada|Wydajność/);
    assert.equal(await page.locator('#ui .sel').count(), 1);
  };
  const layout = async (page) => page.evaluate(() => {
    const selectors = ['.hud-state', '.hud-tide', '.hud-nav', '.sel'];
    return Object.fromEntries(selectors.map((sel) => { const el = document.querySelector(sel), r = el.getBoundingClientRect(); return [sel, { x: r.x, y: r.y, right: r.right, bottom: r.bottom, scroll: el.scrollWidth, width: el.clientWidth, inside: r.x >= -.5 && r.y >= -.5 && r.right <= innerWidth + .5 && r.bottom <= innerHeight + .5 }]; }));
  });
  const sp = await open();
  const f = fixture();
  await sp.evaluate(async (state) => { const { prime } = await import('/src/sim/sim.ts'); const { updateEconomy } = await import('/src/sim/economy.ts'); delete state.multiplayer; state.map.explored.fill(1); prime(state); updateEconomy(state, 0); window.game.start(state); window.game.setSpeed(0); window.scene.cameras.main.setZoom(2).centerOn(42 * 32, 20 * 32); }, f.s);
  await gardenPanel(sp, f.garden, true); await shot(sp, 'sp-captured-garden');
  await select(sp, { settlement: f.town });
  assert.match(await sp.locator('#ui .sel').innerText(), /Żywności ubywa/);
  await sp.locator(`[data-act="focus-work"][data-s="${f.town}"]`).filter({ hasText: 'Najpierw żywność' }).click();
  await sp.waitForFunction((id) => window.game.state.settlements.find((st) => st.id === id).focus === 'food', f.town);
  for (const size of [{ width: 1366, height: 768 }, { width: 1280, height: 720 }]) {
    await sp.setViewportSize(size); await sp.waitForTimeout(300);
    const rects = await layout(sp); assert.ok(Object.values(rects).every((r) => r.inside), JSON.stringify(rects));
    checks[`overflow-${size.width}`] = Object.entries(rects).filter(([key, r]) => key.startsWith('.hud-') && r.scroll > r.width + 1).map(([key, r]) => ({ key, scroll: r.scroll, width: r.width }));
    assert.ok(rects['.hud-state'].right <= rects['.hud-tide'].x + 1 || rects['.hud-state'].bottom <= rects['.hud-tide'].y + 1, 'zasoby i mgła nie nachodzą');
    checks[`layout-${size.width}`] = rects;
    await shot(sp, `sp-food-crisis-${size.width}`);
  }
  await foodTip(sp); await shot(sp, 'sp-food-breakdown'); checks.singleplayer = { originName: true, positiveForestYield: true, hp85: true, crisis: true, focus: true, foodBreakdown: true, onePanel: true }; await sp.context().close();
  console.log('SP: leśny ogród, pochodzenie, produkcja, kryzys, priorytet i dwa układy laptopa: OK');

  const a = await open(), b = await open({ width: 1280, height: 720 });
  for (const page of [a, b]) await page.evaluate(async () => { window.net = (await import('/src/net/client.ts')).network; });
  await a.evaluate(() => window.net.create('Zdobywca', 2, 5, .85)); await a.waitForFunction(() => window.net.lobby?.seats.length === 1);
  const invitation = await a.evaluate(() => ({ id: window.net.lobby.id, token: window.net.inviteUrl.split('.').at(-1) }));
  await b.evaluate((c) => window.net.connect(c, 'Rywal'), invitation); await b.waitForFunction(() => window.net.lobby?.seats.length === 2);
  for (const page of [a, b]) await page.evaluate(() => window.net.send('ready', { ready: true }));
  await a.waitForFunction(() => window.net.lobby.seats.every((seat) => seat.ready)); await a.evaluate(() => window.net.send('start'));
  for (const page of [a, b]) await page.waitForFunction(() => window.game.state?.network);
  const lobby = host.lobbies.get(invitation.id), current = fixture();
  lobby.state = current.s; lobby.manualPause = false; lobby.speed = 1; lobby.disconnectUntil = 0; lobby.pauseUntil = 0;
  for (const seat of lobby.seats) seat.memory = null;
  host.broadcast(lobby, [], true);
  for (const page of [a, b]) await page.waitForFunction((id) => window.game.state.buildings.some((building) => building.id === id && building.origin === 'elves'), current.garden);
  const inspect = async (page) => page.evaluate(({ garden, town }) => { const s = window.game.state, b = s.buildings.find((b) => b.id === garden); return { origin: b.origin, workers: b.workers, own: b.faction === 0, foodIncludesCaptured: s.network.food.settlements.some((st) => st.id === town), foodIds: s.network.food.settlements.map((st) => st.id) }; }, current);
  const own = await inspect(a), other = await inspect(b);
  assert.equal(own.origin, 'elves'); assert.ok(own.workers > 0); assert.equal(own.foodIncludesCaptured, true);
  assert.equal(other.origin, 'elves'); assert.equal(other.workers, 0); assert.equal(other.foodIncludesCaptured, false); assert.deepEqual(other.foodIds, [current.rival]);
  await gardenPanel(a, current.garden, true); await shot(a, 'mp-owner-garden'); await gardenPanel(b, current.garden, false); await shot(b, 'mp-rival-garden');
  await select(a, { settlement: current.town }); assert.match(await a.locator('#ui .sel').innerText(), /Żywności ubywa/);
  await a.locator(`[data-act="focus-work"][data-s="${current.town}"]`).filter({ hasText: 'Najpierw żywność' }).click();
  await a.waitForFunction((id) => window.game.state.settlements.find((st) => st.id === id).focus === 'food', current.town);
  assert.equal(lobby.state.settlements.find((st) => st.id === current.town).focus, 'food');
  await foodTip(a); await shot(a, 'mp-private-food-breakdown');
  checks.multiplayer = { own, other, focusThroughServer: true, originalNameAndHp: true, privateFood: true, onePanel: true };
  const credentials = await Promise.all([a, b].map((page) => page.evaluate(() => window.net.resumeCredential)));
  await host.persist(lobby); const localPort = Number(new URL(host.localUrl).port), publicPort = host.port;
  await Promise.all([a.context().close(), b.context().close()]); await host.close();
  host = await createHost({ root, port: publicPort, localPort, dataDir });
  const restored = host.lobbies.get(invitation.id).state;
  assert.equal(restored.buildings.find((b) => b.id === current.garden).origin, 'elves');
  updateEconomy(restored, 0);
  const resumed = await open(); await resumed.evaluate(async (credential) => { window.net = (await import('/src/net/client.ts')).network; window.net.connect(credential); }, credentials[0]);
  await resumed.waitForFunction((id) => window.game.state?.buildings.some((b) => b.id === id && b.origin === 'elves'), current.garden);
  await gardenPanel(resumed, current.garden, true); await shot(resumed, 'mp-restored-garden'); checks.hostRestart = { origin: true, name: true, hp: true, browserRejoin: true };
  await resumed.context().close();
  console.log('MP: dwa widoki, prywatna gospodarka/obsada, priorytet przez serwer i ponowne wejście po restarcie: OK');
  assert.deepEqual(errors, []);
  for (const width of [1366, 1280]) assert.deepEqual(checks[`overflow-${width}`], [], `pasek HUD ${width} mieści treść`);
} finally {
  await writeFile(resolve(out, 'results.json'), JSON.stringify({ checks, shots, errors }, null, 2));
  await browser?.close(); await web.close(); await host?.close();
}
