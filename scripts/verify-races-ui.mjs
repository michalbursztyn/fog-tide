// HISTORYCZNY SCENARIUSZ: cztery grywalne rasy, sprzed wydzielenia społeczności SI.
// Nie jest sprawdzeniem obecnego menu/lobby. Bieżący scenariusz: npm run verify:world-factions.
// Zachowany jako dowód dawnych wymagań; nie przywracaj wyboru ras, aby go spełnić.
// Rasy w prawdziwym interfejsie i dwóch przeglądarkach:
// 1) singleplayer: karty czterech ras na ekranie nowej gry, wybór rasy, start, panel osady z nazwami
//    jednostek rasy, odkrycia z odblokowaniami, Grzybnia i Szklani jako rywale SI;
// 2) multiplayer przez prawdziwy serwer (proxy Vite → createHost na izolowanych danych): karty ras
//    w lobby, zajęta rasa wyłączona w przeglądarce gościa i odrzucona przez serwer, start, widok
//    każdego gracza z jego rasą.
// Użycie: node --import tsx scripts/verify-races-ui.mjs [--out=test-results/races-ui] [--port=5281]
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createHost } from '../server/index.ts';
import { makeBuilding } from '../src/sim/build.ts';
import { rebuildIndex } from '../src/sim/world.ts';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, arg('out', 'test-results/races-ui'));
const port = Number(arg('port', '5281'));
const winChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync(winChrome) ? winChrome : '/opt/pw-browsers/chromium');
await mkdir(out, { recursive: true });
const dir = await mkdtemp(resolve(tmpdir(), 'mgla-races-ui-'));
const host = await createHost({ port: 0, dataDir: dir, root });
const server = await createServer({ root, logLevel: 'error', cacheDir: resolve(root, 'node_modules', `.vite-races-${port}`), server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: false, watch: { ignored: ['**/*'] },
  proxy: { '/api': { target: host.localUrl, changeOrigin: true, headers: { origin: host.localUrl } }, '/socket': { target: host.localUrl, changeOrigin: true, ws: true, headers: { origin: host.localUrl } } } } });
let browser;
const errors = [];
const report = {};
const shot = async (page, name) => page.screenshot({ path: resolve(out, `${name}.png`) });
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, executablePath, args: [`--use-angle=${process.env.CHROMIUM_ANGLE ?? 'swiftshader'}`, '--enable-unsafe-swiftshader'] });
  const open = async () => {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
    await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 120000 });
    await page.waitForSelector('[data-act="new"]', { timeout: 60000 });
    return page;
  };

  // ---------------------------------------------------------------- singleplayer
  const sp = await open();
  await sp.click('[data-act="new"]');
  await sp.waitForSelector('.race-card');
  const cards = await sp.$$eval('.race-card', (els) => els.map((e) => ({ race: e.dataset.race, text: e.innerText, imgs: [...e.querySelectorAll('img')].every((i) => i.complete && i.naturalWidth > 0) })));
  assert.deepEqual(cards.map((c) => c.race), ['humans', 'orcs', 'elves', 'dwarves'], 'cztery karty ras');
  assert.ok(cards.every((c) => c.imgs), 'portrety i jednostki ras na kartach');
  assert.ok(!cards.some((c) => /Grzybnia|Szklani/.test(c.text)), 'Grzybnia i Szklani nie są do wyboru');
  await shot(sp, 'nowa-gra-karty-ras');
  await sp.click('.race-card[data-race="dwarves"]');
  assert.ok(await sp.$eval('.race-card[data-race="dwarves"]', (e) => e.classList.contains('on')));
  await sp.click('[data-act="start"]');
  await sp.waitForFunction(() => window.game.state && !window.game.state.network);
  const spState = await sp.evaluate(() => { const s = window.game.state; return { race: s.factions[0].race, defId: s.factions[0].defId, name: s.factions[0].name, rivals: s.factions.slice(1, 3).map((f) => [f.defId, !!f.ai, f.alive]) }; });
  assert.deepEqual(spState, { race: 'dwarves', defId: 'kin', name: 'Krasnoludy', rivals: [['spore', true, true], ['glass', true, true]] });
  report.singleplayer = spState;
  // panel osady z koszarami i wszystkimi odkryciami: nazwy jednostek w rasie
  await sp.evaluate(async () => {
    const { makeBuilding } = await import('/src/sim/build.ts');
    const { rebuildIndex } = await import('/src/sim/world.ts');
    const s = window.game.state;
    const cap = s.settlements.find((st) => st.faction === 0 && st.isCapital);
    cap.level = 2; cap.pop = 30;
    s.factions[0].res = { food: 900, mat: 900, ess: 900 };
    s.factions[0].discoveries.push('herbs', 'riding', 'mistwalkers', 'acoustics');
    s.buildings.push(makeBuilding(s, 'barracks', 0, cap.id, cap.x + 2, cap.y + 2, 1));
    rebuildIndex(s);
    window.game.setSpeed(0);
    window.game.select({ settlement: cap.id });
    window.game.focus(cap.x, cap.y);
  });
  await sp.waitForSelector('[data-act="train"]');
  const train = await sp.$$eval('[data-act="train"]', (els) => els.map((e) => e.querySelector('span')?.firstChild?.textContent?.trim()));
  assert.deepEqual(train.slice(0, 10).sort(), ['Dzwon Echa', 'Górnik Mgły', 'Jeździec na Kozicy', 'Kusznik', 'Medyk Rodu', 'Osadnicy Rodu', 'Strażnik Kamiennej Latarni', 'Tarczownik Rodu', 'Wypatrywacz', 'Żelazny Taran'].sort());
  report.trainButtons = train;
  await sp.waitForTimeout(600);
  await shot(sp, 'singleplayer-krasnoludy-osada');
  // panel odkryć otwiera przycisk w górnym pasku
  await sp.click('[data-act="discoveries"]');
  await sp.waitForTimeout(400);
  const discText = await sp.evaluate(() => document.body.innerText);
  report.discoveriesShowRaceUnits = /Odblokowuje: Jeździec na Kozicy/.test(discText);
  await shot(sp, 'singleplayer-odkrycia');
  await sp.close();
  console.log('OK: singleplayer, wybór rasy, szkolenie i odkrycia');

  // ---------------------------------------------------------------- multiplayer
  const [a, b] = [await open(), await open()];
  console.log('OK: dwa klienty multiplayer');
  for (const p of [a, b]) await p.evaluate(async () => { window.net = (await import('/src/net/client.ts')).network; });
  await a.evaluate(() => window.net.create('Gospodarz', 3, 2, 0.85));
  await a.waitForFunction(() => window.net.lobby?.seats.length === 1);
  console.log('OK: lobby gospodarza');
  const invite = await a.evaluate(() => ({ id: window.net.lobby.id, token: window.net.inviteUrl.split('.').at(-1) }));
  const leaving = await open();
  await leaving.evaluate(async () => { window.net = (await import('/src/net/client.ts')).network; });
  await leaving.evaluate((c) => window.net.connect(c, 'Wychodzący'), invite);
  await leaving.waitForFunction(() => window.net.lobby?.seats.length === 2);
  console.log('OK: dołączony gracz opuszczający lobby');
  await b.evaluate((c) => window.net.connect(c, 'Gość'), invite);
  await b.waitForFunction(() => window.net.lobby?.seats.length === 3 && window.net.actor === 5);
  console.log('OK: trzeci gracz');
  await leaving.click('#mp-leave');
  await b.waitForFunction(() => window.net.lobby?.seats.length === 2 && window.net.seat === 1 && window.net.actor === 4);
  assert.equal(await b.evaluate(() => window.net.canonical(4)), 0, 'przeniesiony gość poprawnie mapuje gospodarza');
  await leaving.close();
  report.lobbyReindex = { fromActor: 5, toActor: 4, seat: 1 };
  await b.waitForSelector('.race-card');
  // przeglądarka gościa wyłącza rasę gospodarza (Ludzie)
  assert.equal(await b.$eval('.race-card[data-race="humans"]', (e) => e.disabled), true, 'zajęta rasa wyłączona w lobby');
  assert.match(await b.$eval('.race-card[data-race="humans"]', (e) => e.innerText), /Zajęta: Gospodarz/);
  // ręcznie zbudowany rozkaz z zajętą rasą odrzuca serwer
  const refused = await b.evaluate(() => new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(Error('Brak odpowiedzi na wybór zajętej rasy')), 15000);
    window.game.on('network-error', e => { clearTimeout(timer); ok(String(e)); });
    window.net.send('race', { race: 'humans' });
  }));
  assert.match(refused, /Ludzie wybrał już gracz Gospodarz/);
  await b.click('.race-card[data-race="elves"]');
  await a.waitForFunction(() => window.net.lobby.seats[1].race === 'elves');
  await a.click('.race-card[data-race="orcs"]');
  await b.waitForFunction(() => window.net.lobby.seats[0].race === 'orcs');
  await a.waitForTimeout(400);
  await shot(a, 'lobby-gospodarz');
  await shot(b, 'lobby-gosc');
  for (const p of [a, b]) await p.evaluate(() => window.net.send('ready', { ready: true }));
  await a.waitForFunction(() => window.net.lobby.seats.every((s) => s.ready));
  await a.evaluate(() => window.net.send('start'));
  for (const p of [a, b]) await p.waitForFunction(() => window.game.state?.network, null, { timeout: 60000 });
  const lobby = host.lobbies.get(invite.id);
  const s = lobby.state;
  assert.deepEqual(s.multiplayer.humans.map((f) => s.factions[f].race), ['orcs', 'elves']);
  // Dar z prawdziwego panelu sprawdza mapowanie frakcji po przesunięciu miejsca.
  lobby.speed = 0;
  s.factions[4].res.mat = 150;
  const hostMat = s.factions[0].res.mat;
  host.broadcast(lobby, [], true);
  await b.waitForFunction(() => window.game.state.factions[0].res.mat === 150);
  await b.click('[data-act="diplomacy"]');
  await b.click('[data-act="diplo"][data-f="4"][data-k="mat"]');
  for (let i = 0; i < 100 && s.factions[4].res.mat === 150; i++) await new Promise(r => setTimeout(r, 25));
  assert.equal(s.factions[4].res.mat, 90, 'dar pobrany od przeniesionego gościa');
  assert.equal(s.factions[0].res.mat, hostMat + 60, 'dar dotarł do gospodarza, nie do innej frakcji');
  report.lobbyReindex.giftToHost = true;
  await shot(b, 'dyplomacja-po-zmianie-miejsca');
  await b.click('[data-act="close"]');
  // osady z koszarami, żeby było widać zabudowę
  for (const f of s.multiplayer.humans) {
    const st = s.settlements.find((x) => x.faction === f && x.isCapital);
    st.level = 2; st.pop = 24;
    if (!s.buildings.some((x) => x.settlementId === st.id && x.type === 'barracks')) s.buildings.push(makeBuilding(s, 'barracks', f, st.id, st.x + 2, st.y + 2, 1));
  }
  rebuildIndex(s);
  host.broadcast(lobby, [], true);
  const views = [];
  for (const [i, p] of [a, b].entries()) {
    await p.waitForTimeout(800);
    const v = await p.evaluate(() => { const s = window.game.state; const st = s.settlements.find((x) => x.faction === 0 && x.isCapital); window.game.focus(st.x, st.y); return { race: s.factions[0].race, style: null }; });
    await p.waitForTimeout(600);
    views.push(v);
    await shot(p, `multiplayer-${['gospodarz-orkowie', 'gosc-elfy'][i]}`);
  }
  assert.deepEqual(views.map((v) => v.race), ['orcs', 'elves']);
  report.multiplayer = { races: views.map((v) => v.race), refused };
  assert.deepEqual(errors, []);
  await writeFile(resolve(out, 'result.json'), JSON.stringify({ ok: true, ...report, errors }, null, 2) + '\n');
  console.log(JSON.stringify({ ok: true, ...report }, null, 2));
} finally {
  await browser?.close();
  await server.close();
  await host.close?.();
  await rm(dir, { recursive: true, force: true });
}
process.exit(0);
