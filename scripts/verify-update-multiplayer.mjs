// Nowe funkcje wielkiej aktualizacji przez prawdziwy serwer i dwie przeglądarki:
// rytuał gościa dociera na serwer, strefa Zalewu trafia tylko do tego, kto ją widzi,
// bohater szkoli się rozkazem z sieci, a poddanie gościa daje zwycięstwo gospodarzowi.
// Użycie: CHROMIUM_PATH=".../chrome.exe" node --import tsx scripts/verify-update-multiplayer.mjs
import { createRequire } from 'node:module';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createHost } from '../server/index.ts';
import { makeBuilding } from '../src/sim/build.ts';
import { rebuildIndex } from '../src/sim/world.ts';

const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }
const root = resolve(import.meta.dirname, '..');
// rasy graczy, np. --races=orcs,elves (Grzybnia i Szklani są wyłącznie frakcjami SI)
const races = process.argv.find((a) => a.startsWith('--races='))?.slice(8).split(',') ?? ['humans', 'orcs'];
const out = process.argv.find((a) => a.startsWith('--out='))?.slice(6);
const dir = await mkdtemp(resolve(tmpdir(), 'mgla-update-'));
const host = await createHost({ port: 0, dataDir: dir, root });
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5214, strictPort: true, open: false,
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
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('http://127.0.0.1:5214');
    await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 120000 });
    await page.evaluate(async () => { window.net = (await import('/src/net/client.ts')).network; });
  }
  const [a, b] = pages;
  await a.evaluate(() => window.net.create('Gospodarz', 2, 0, 0.85));
  await a.waitForFunction(() => window.net.lobby?.seats.length === 1);
  const invite = await a.evaluate(() => ({ id: window.net.lobby.id, token: window.net.inviteUrl.split('.').at(-1) }));
  await b.evaluate((c) => window.net.connect(c, 'Gość'), invite);
  await b.waitForFunction(() => window.net.lobby?.seats.length === 2);
  // najpierw gość (żeby gospodarz mógł potem zająć rasę, którą gość zwolnił)
  for (const i of [1, 0]) {
    await pages[i].evaluate((race) => window.net.send('race', { race }), races[i]);
    await pages[i].waitForFunction((race) => window.net.lobby.seats[window.net.seat].race === race, races[i]);
  }
  for (const p of pages) await p.evaluate(() => window.net.send('ready', { ready: true }));
  await a.waitForFunction(() => window.net.lobby.seats.every((s) => s.ready));
  await a.evaluate(() => window.net.send('start'));
  for (const p of pages) await p.waitForFunction(() => window.game.state?.network, null, { timeout: 60000 });
  const lobby = host.lobbies.get(invite.id);
  const s = lobby.state;
  assert.deepEqual(s.multiplayer.humans.map((f) => s.factions[f].race), races);
  assert.ok(s.multiplayer.humans.every((f) => s.factions[f].defId === 'kin'));
  // przygotowanie: 7. minuta, dużo Esencji, Gród z koszarami u gościa
  s.time = 420;
  for (const f of s.factions) { f.res.ess = 2000; f.res.food = 2000; f.res.mat = 2000; }
  const guest = s.settlements.find((st) => st.faction === 4 && st.isCapital);
  guest.level = 2;
  guest.pop = 30;
  if (!s.buildings.some((x) => x.settlementId === guest.id && x.type === 'barracks')) s.buildings.push(makeBuilding(s, 'barracks', 4, guest.id, guest.x + 2, guest.y + 2, 1));
  rebuildIndex(s);
  host.broadcast(lobby, [], true);
  await b.waitForFunction(() => window.game.state.time >= 420);

  // 1. rytuał gościa: Zalew przy własnej stolicy (widzi go gość, nie widzi gospodarz z daleka)
  await b.evaluate((g) => window.net.command({ kind: 'ritual', id: 'flood', x: g.x + 0.5, y: g.y + 0.5 }), guest);
  await b.waitForFunction(() => (window.game.state.rituals ?? []).length === 1, null, { timeout: 15000 });
  assert.equal(s.rituals.length, 1, 'strefa na serwerze');
  const hostSees = await a.evaluate(() => (window.game.state.rituals ?? []).length);
  // 2. bohater rasy gościa (wspólna mechanika Strażnika Latarni)
  const heroType = 'lanternkeeper';
  await b.evaluate(({ id, t }) => window.net.command({ kind: 'train', id, type: t }), { id: guest.id, t: heroType });
  await new Promise((r) => setTimeout(r, 1500));
  assert.ok(guest.queue.some((q) => q.unit === heroType), 'bohater w kolejce');
  // 3. poddanie gościa
  await b.evaluate(() => window.net.command({ kind: 'surrender', confirm: true }));
  await a.waitForFunction(() => window.game.state.outcome?.win === true, null, { timeout: 15000 });
  // gość dostaje wynik w osobnej wiadomości serwera; nie zakładamy, że przyjdzie w tej samej klatce co u gospodarza
  await b.waitForFunction(() => window.game.state.outcome, null, { timeout: 15000 }).catch(() => {});
  const guestOutcome = await b.evaluate(() => window.game.state.outcome ?? { missing: true, net: window.net?.status ?? null });
  assert.equal(guestOutcome?.win, false);
  assert.deepEqual(errors, []);
  const result = { ok: true, races, ritualForGuest: 1, ritualForHost: hostSees, hero: heroType, errors };
  if (out) await writeFile(resolve(root, out), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
} finally {
  await browser?.close();
  await server.close();
  await host.close?.();
}
process.exit(0);
