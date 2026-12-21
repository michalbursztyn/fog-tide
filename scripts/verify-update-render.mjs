// Zrzuty z prawdziwego renderera dla wielkiej aktualizacji: Zalew i Oczyszczenie na mapie,
// celowanie rytuału, panel Odkryć z Rytuałami Mgły i panel miejsca z Rezonansem.
// Użycie: node --import tsx scripts/verify-update-render.mjs [--out=test-results/update-render]
// Na Windows: CHROMIUM_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe"
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, arg('out', 'test-results/update-render'));
const port = Number(arg('port', '5213'));
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }

await mkdir(out, { recursive: true });
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser;
const errors = [];
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 60000 });
  await page.waitForTimeout(500);

  await page.evaluate(async () => {
    const { createWorld } = await import('/src/sim/mapgen.ts');
    const { createSettlement, spawnUnit, recomputeTerritory } = await import('/src/sim/build.ts');
    const { rebuildIndex, newId } = await import('/src/sim/world.ts');
    const { updateVision } = await import('/src/sim/vision.ts');
    const { BUILDINGS } = await import('/src/content/buildings.ts');
    const { castRitual } = await import('/src/sim/rituals.ts');
    const s = createWorld(777, 0.85);
    s.units = []; s.sites = []; s.events = []; s.settlements = []; s.buildings = [];
    delete s.flags.retiredRites; // ta kontrola dotyczy rytuałów dawnych światów (UI-04)
    const { w } = s.map;
    for (let y = 14; y < 60; y++) for (let x = 20; x < 116; x++) s.map.terrain[y * w + x] = 2;
    const add = (type, f, st, x, y) => s.buildings.push({ id: newId(s), type, faction: f, settlementId: st.id, x, y, progress: 1, workers: 0, hp: BUILDINGS[type].hp, cooldown: 0, lastAttacked: -99 });
    const a = createSettlement(s, 0, 40, 32, true); a.pop = 24; a.level = 2;
    const b = createSettlement(s, 2, 64, 32, true); b.pop = 24; b.level = 2;
    for (const [dx, dy] of [[-2, -1], [2, -1], [-1, 2]]) { add('huts', 0, a, 40 + dx, 32 + dy); add('huts', 2, b, 64 + dx, 32 + dy); }
    for (const [dx, dy] of [[-3, -3], [3, -3], [-3, 3]]) add('tower', 2, b, 64 + dx, 32 + dy);
    for (let i = 0; i < 10; i++) spawnUnit(s, i % 2 ? 'warden' : 'slinger', 0, 56 + (i % 5) * 0.9, 30 + Math.floor(i / 5));
    for (let i = 0; i < 6; i++) spawnUnit(s, 'shard', 2, 62 + i * 0.8, 35.5);
    s.sites.push({ id: newId(s), type: 'monolith', x: 37, y: 35, visited: true, data: {}, hp: 0 });
    s.sites.push({ id: newId(s), type: 'harpstone', x: 66, y: 28, visited: true, data: {}, hp: 0 });
    spawnUnit(s, 'lanternkeeper', 0, 44.5, 36.5);
    spawnUnit(s, 'sporemother', 0, 46.5, 36.5);
    spawnUnit(s, 'prism', 2, 48.5, 36.5);
    spawnUnit(s, 'shellback', 3, 46.5, 39.5);
    spawnUnit(s, 'caravan', 3, 51.5, 39.5);
    s.sites.push({ id: newId(s), type: 'legion', x: 33, y: 38, visited: false, data: {}, hp: 0 });
    for (let i = 0; i < 80; i++) spawnUnit(s, ['warden', 'slinger', 'rider', 'ram'][i % 4], 0, 30 + (i % 16) * 0.8, 48 + Math.floor(i / 16) * 0.9);
    spawnUnit(s, 'stoneguard', 0, 35.5, 39.8);
    for (const f of s.factions) { f.res.mat = 900; f.res.food = 900; f.res.ess = 1500; }
    s.time = 500;
    s.map.explored.fill(1);
    recomputeTerritory(s);
    rebuildIndex(s);
    updateVision(s);
    castRitual(s, 0, 'flood', 64.5, 32.5);
    castRitual(s, 0, 'purify', 57.5, 30.5);
    window.game.start(s);
    window.game.setSpeed(0);
  });

  const view = async (x, y, zoom) => { await page.evaluate(({ x, y, zoom }) => window.scene.cameras.main.setZoom(zoom).centerOn(x * 32, y * 32), { x, y, zoom }); await page.waitForTimeout(400); };
  const shot = async (name) => { await page.screenshot({ path: resolve(out, `${name}.png`) }); };

  await view(61, 32, 1.6); await shot('zalew-i-oczyszczenie');
  await view(48.5, 38, 2.4); await shot('bohaterowie-i-dzwigacz');
  await view(34, 38, 2.6); await shot('spiacy-legion');
  await view(40, 44, 0.6); await shot('armia-oddalenie');

  const site = await page.evaluate(() => { const st = window.game.state.sites.find((x) => x.type === 'monolith'); window.game.select({ site: st.id }); return st.id; });
  await page.waitForTimeout(300); await view(38, 34, 1.8); await shot('rezonans-monolitu');
  const panel = await page.locator('.sel').innerText();
  assert.ok(panel.includes('Rezonans'), panel);

  await page.evaluate(() => window.game.select({ units: [] }));
  const topbar = await page.evaluate(() => { const b = document.querySelector('[data-act="discoveries"]').getBoundingClientRect(); return { right: b.right, vw: innerWidth }; });
  console.log('topbar', JSON.stringify(topbar));
  assert.ok(topbar.right <= topbar.vw, 'Odkrycia mieszczą się na pasku');
  await page.locator('[data-act="discoveries"]').click();
  await page.waitForTimeout(400);
  await page.locator('.rites-title').scrollIntoViewIfNeeded();
  await shot('panel-rytualow');
  const rites = await page.locator('.disc-domain.legacy .rite').count();
  assert.equal(rites, 5, 'cztery wspólne i jeden rytuał kultury');

  await page.locator('[data-act="ritual"][data-id="beckon"]').click();
  await page.waitForTimeout(200);
  await view(61, 32, 1.4);
  await page.mouse.move(640, 400);
  await page.waitForTimeout(300);
  await shot('celowanie-rytualu');
  const mode = await page.evaluate(() => window.game.mode.kind);
  assert.equal(mode, 'ritual');
  console.log(JSON.stringify({ ok: true, site, rites, errors }));
} finally {
  await browser?.close();
  await server.close();
}
