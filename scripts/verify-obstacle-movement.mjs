// Ruch po naprawie WAL-01: autorytatywny serwer, właściciel i drugi klient w dwóch kartach.
// Dane i lobby wyłącznie tymczasowe. Nie mierzy zdalnego internetu ani jakości nowej grafiki.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { createHost } from '../server/index.ts';
import { newKnowledge } from '../server/view.ts';
import { T } from '../src/content/terrain.ts';
import { BEAST_FACTION } from '../src/content/factions.ts';
import { createWorld } from '../src/sim/mapgen.ts';
import { createSettlement, makeBuilding, spawnUnit } from '../src/sim/build.ts';
import { prime } from '../src/sim/sim.ts';
import { orderUnit } from '../src/sim/units.ts';
import { fxQueue, rebuildIndex, wallBlock } from '../src/sim/world.ts';

const arg = (name, fallback) => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const root = resolve(import.meta.dirname, '..'), port = Number(arg('port', '5268'));
const out = resolve(root, arg('out', 'test-results/repairs-20261024/movement'));
await mkdir(out, { recursive: true });
const host = await createHost({ root, port: 0, localPort: 0, dataDir: await mkdtemp(resolve(tmpdir(), 'fog-wall-repair-')) });
const server = await createServer({ root, logLevel: 'error', cacheDir: resolve(root, 'node_modules', `.vite-obstacle-${port}`), server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: false, watch: { ignored: ['**/*'] }, proxy: { '/socket': { target: host.url, changeOrigin: true, ws: true, headers: { origin: host.url } } } } });
const { chromium } = createRequire(import.meta.url)('playwright-core');
let browser;
const errors = [], pages = [], contexts = [];
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--disable-webgl', '--disable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  const response = await fetch(host.localUrl + '/api/lobbies', { method: 'POST', headers: { origin: host.localUrl, 'content-type': 'application/json' }, body: JSON.stringify({ dedicated: true, maxPlayers: 2, aiCount: 0, difficulty: 0.85 }) });
  assert.equal(response.status, 201);
  const created = await response.json(), credential = { id: created.id, token: created.inviteUrl.split('.').at(-1) };
  for (let i = 0; i < 2; i++) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }); contexts.push(context);
    const page = await context.newPage(); pages.push(page); page.on('pageerror', e => errors.push(`${i}: ${e.message}`));
    await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.scene?.textures.exists('shadow'));
    await page.evaluate(async ({ credential, name }) => { window.net = (await import('/src/net/client.ts')).network; window.net.connect(credential, name); }, { credential, name: i ? 'Obserwator' : 'Właściciel' });
    await page.waitForFunction(() => window.net.lobby?.seats.length > 0);
    await page.evaluate(() => window.net.send('ready', { ready: true }));
  }
  await pages[0].waitForFunction(() => window.net.lobby.seats.length === 2 && window.net.lobby.seats.every(s => s.ready));
  await pages[0].evaluate(() => window.net.send('start'));
  for (const page of pages) await page.waitForFunction(() => window.game.state?.network);
  const lobby = host.lobbies.get(created.id); lobby.manualPause = true;
  const s = createWorld(9321, 0.85, { names: ['Właściciel', 'Obserwator'], aiCount: 0 });
  s.map.terrain.fill(T.MEADOW); s.map.elev.fill(0.8);
  s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = [];
  createSettlement(s, 0, 20, 20, true); createSettlement(s, 4, 80, 80, true);
  s.factions[0].peace[4] = true; s.factions[4].peace[0] = true;
  for (const f of s.factions) f.res = { food: 2000, mat: 2000, ess: 1000 };
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextEclipse: 1e9, shellbackNext: 1e9 });
  for (const p of Object.values(s.multiplayer.players)) p.explored.fill(1);
  for (let y = 37; y <= 43; y++) for (let x = 37; x <= 43; x++) {
    if (Math.max(Math.abs(x - 40), Math.abs(y - 40)) !== 3) continue;
    s.buildings.push(makeBuilding(s, x === 43 && y === 40 ? 'gate' : 'wall', 0, s.settlements[0].id, x, y, 1));
  }
  const tree = spawnUnit(s, 'treant', 0, 40.5, 40.5); tree.wild = { home: -1, mode: 'graze', until: 3 };
  const shell = spawnUnit(s, 'shellback', BEAST_FACTION, 48.5, 47.5); shell.bound = true;
  spawnUnit(s, 'scout', 0, 50.5, 45.5);
  spawnUnit(s, 'scout', 4, 50.5, 44.5);
  orderUnit(s, shell, { kind: 'move', x: 54, y: 47 });
  // Umocnienie powstaje po wyznaczeniu trasy; stary kod zatrzymywał tu Dźwigacza na zawsze.
  const obstacle = makeBuilding(s, 'wall', 4, s.settlements[1].id, 49, 47, 1), obstacleHp = obstacle.hp; s.buildings.push(obstacle);
  rebuildIndex(s); prime(s); lobby.state = s;
  for (const seat of lobby.seats) seat.memory = newKnowledge(s);
  fxQueue.length = 0; host.broadcast(lobby, [], true);
  for (const page of pages) {
    await page.waitForFunction(id => window.game.state.units.some(u => u.id === id), shell.id);
    await page.evaluate(() => { window.game.start(window.game.state); window.scene.cameras.main.setZoom(1.5).centerOn(47 * 32, 43 * 32); });
  }
  await pages[0].waitForFunction(id => window.game.state.units.some(u => u.id === id), tree.id);
  lobby.manualPause = false; host.broadcast(lobby);
  await pages[0].evaluate(id => window.net.command({ kind: 'move', units: [id], x: 48, y: 40 }), tree.id);
  await pages[0].waitForFunction(id => window.game.state.units.find(u => u.id === id)?.order?.kind === 'move', tree.id);
  let samples = 0;
  const until = Date.now() + 35000;
  while (Date.now() < until) {
    assert.equal(wallBlock(s, Math.floor(tree.y) * s.map.w + Math.floor(tree.x), tree.faction), 0, 'Drzewiec nie wchodzi w mur');
    assert.equal(wallBlock(s, Math.floor(shell.y) * s.map.w + Math.floor(shell.x), shell.faction), 0, 'Dźwigacz nie przenika przeszkody');
    samples++;
    if (Math.hypot(tree.x - 48.5, tree.y - 40.5) < 0.2 && Math.hypot(shell.x - 54.5, shell.y - 47.5) < 0.2) break;
    await pages[0].waitForTimeout(200);
  }
  assert.ok(Math.hypot(tree.x - 48.5, tree.y - 40.5) < 0.2, 'Drzewiec przeszedł własną bramą');
  assert.ok(Math.hypot(shell.x - 54.5, shell.y - 47.5) < 0.2, 'Dźwigacz obszedł nowy wrogi mur');
  const results = [];
  for (const [i, page] of pages.entries()) {
    await page.waitForFunction(({ id, x, y }) => { const v = window.scene.views.get(id); return v && Math.hypot(v.x / 32 - x, v.y / 32 - y) < 0.6; }, { id: tree.id, x: tree.x, y: tree.y });
    await page.waitForFunction(({ id, x, y }) => { const v = window.scene.views.get(id); return v && Math.hypot(v.x / 32 - x, v.y / 32 - y) < 0.6; }, { id: shell.id, x: shell.x, y: shell.y });
    results.push(await page.evaluate(({ tree, shell }) => [tree, shell].map(id => { const u = window.game.state.units.find(v => v.id === id), v = window.scene.views.get(id); return { id, model: { x: u.x, y: u.y }, sprite: { x: v.x / 32, y: v.y / 32 } }; }), { tree: tree.id, shell: shell.id }));
    await page.screenshot({ path: resolve(out, `player-${i}.png`) });
  }
  assert.equal(obstacle.hp, obstacleHp, 'nieuzbrojony Dźwigacz nie atakuje muru');
  assert.deepEqual(errors, []);
  const result = { ok: true, scope: 'two local browser contexts, authoritative server; real time', samples, server: { tree: { x: tree.x, y: tree.y }, shell: { x: shell.x, y: shell.y } }, clients: results, errors };
  await writeFile(resolve(out, 'movement.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} finally {
  for (const context of contexts) await context.close();
  await browser?.close(); await server.close(); await host.close();
}
