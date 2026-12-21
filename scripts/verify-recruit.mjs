// Pobór w prawdziwej grze: singleplayer z menu i multiplayer przez prawdziwy serwer w dwóch przeglądarkach.
// Klika prawdziwy interfejs (R, przyciski panelu, punkt zbiórki na mapie) i sprawdza stan symulacji:
// zlecenia w wielu osadach, zbiórkę, uzupełnianie strat, ochronę zaplecza, mobilizację, zapis i wczytanie,
// a w multiplayerze rozkazy na serwer, prywatność planu i wznowienie sesji po restarcie serwera.
// Użycie: node --import tsx scripts/verify-recruit.mjs [--out=test-results/recruit]
// Na Windows: CHROMIUM_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe"
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { createHost } from '../server/index.ts';
import { makeBuilding } from '../src/sim/build.ts';
import { rebuildIndex } from '../src/sim/world.ts';
import { tick } from '../src/sim/sim.ts';
import { UNITS } from '../src/content/units.ts';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, arg('out', 'test-results/recruit'));
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }
await mkdir(out, { recursive: true });
const report = { singleplayer: {}, multiplayer: {} };
const errors = [];
const watch = (page, who) => {
  page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(`${who}: ${m.text()}`); });
};
const until = async (page, fn, arg, timeout = 30000) => {
  try {
    return await page.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    // stan poboru w chwili porażki: co blokuje i ile czego jest
    const why = await page.evaluate(async () => {
      const s = window.game?.state;
      if (!s) return 'brak gry';
      const { runPlan } = await import('/src/sim/recruit.ts');
      return JSON.stringify({ t: s.time, res: s.factions[0].res, plan: s.factions[0].plan, status: runPlan(s, 0, false), towns: s.settlements.filter((st) => st.faction === 0).map((st) => [st.name, st.pop, st.queue]) });
    }).catch((x) => String(x));
    console.error('STAN:', why);
    throw e;
  }
};
/** symulacja gry w przeglądarce bez czekania na renderer (headless rysuje wolno): ten sam tick co pętla gry */
const advance = async (page, seconds) => {
  await page.evaluate(async (n) => {
    const { tick } = await import('/src/sim/sim.ts');
    const { fxQueue } = await import('/src/sim/world.ts');
    const s = window.game.state;
    for (let i = 0; i < n && !s.outcome; i++) { if (s.events.length) s.events.length = 0; tick(s); fxQueue.length = 0; }
  }, Math.round(seconds * 10));
  await page.waitForTimeout(450);
};
/** klik w pole mapy: kamera na polu, czekamy, aż renderer naprawdę tam jest (wolne klatki w headless), potem prawdziwy klik myszy */
const clickTile = async (page, t) => {
  // karta w tle nie dostaje klatek (requestAnimationFrame), a kamera przesuwa się dopiero przy rysowaniu
  await page.bringToFront();
  await page.evaluate((t) => { window.scene.cameras.main.setZoom(1).centerOn((t.x + 0.5) * 32, (t.y + 0.5) * 32); }, t);
  // przy brzegu mapy kamera zatrzymuje się na granicy, więc pole nie musi być w środku kadru, ale musi być w kadrze, a kadr już narysowany
  await page.waitForFunction((t) => { const c = window.scene.cameras.main; return c.zoom === 1 && Math.abs(c.worldView.x - c.scrollX) < 1 && Math.abs(c.worldView.y - c.scrollY) < 1 && c.worldView.contains((t.x + 0.5) * 32, (t.y + 0.5) * 32); }, t, { timeout: 30000, polling: 100 });
  await page.waitForTimeout(200);
  const pos = await page.evaluate((t) => { const p = window.scene.worldToScreen(t.x + 0.5, t.y + 0.5); const r = document.querySelector('#game canvas').getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; }, t);
  await page.mouse.click(pos.x, pos.y);
  await page.waitForTimeout(300);
};
const btn = (op, u, d) => `#ui [data-act=plan][data-op=${op}]${u ? `[data-u=${u}]` : ''}${d !== undefined ? `[data-d="${d}"]` : ''}`;

const dir = await mkdtemp(resolve(tmpdir(), 'mgla-recruit-'));
let host = await createHost({ port: 0, dataDir: dir, root });
const hostUrl = () => host.localUrl;
const vite = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5216, strictPort: true, open: false,
  proxy: { '/api': { target: hostUrl(), changeOrigin: true, headers: { origin: hostUrl() } }, '/socket': { target: hostUrl(), changeOrigin: true, ws: true, headers: { origin: hostUrl() } } } } });
let browser;
try {
  await vite.listen();
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium', args: [`--use-angle=${process.env.CHROMIUM_ANGLE ?? 'swiftshader'}`, '--enable-unsafe-swiftshader'] });

  // ------------------------------------------------------------ singleplayer
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  watch(page, 'solo');
  await page.goto('http://127.0.0.1:5216', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await until(page, () => window.scene?.textures.exists('shadow'), null, 120000);
  await page.click('#ui [data-act=new]');
  await page.click('#ui [data-act=start]');
  await until(page, () => window.game.state && window.game.state.time > 0.5);
  // przyspieszenie: trzy osady z Koszarami, jak po kilkunastu minutach gry
  const towns = await page.evaluate(async () => {
    const { createSettlement, makeBuilding, foundError } = await import('/src/sim/build.ts');
    const { rebuildIndex } = await import('/src/sim/world.ts');
    const s = window.game.state;
    const cap = s.settlements.find((st) => st.faction === 0 && st.isCapital);
    const out = [cap];
    for (const [dx, dy] of [[8, 0], [-8, 0], [0, 8], [0, -8], [8, 8], [-8, -8], [8, -8], [-8, 8]]) {
      if (out.length >= 3) break;
      if (!foundError(s, 0, cap.x + dx, cap.y + dy)) out.push(createSettlement(s, 0, cap.x + dx, cap.y + dy, false));
    }
    for (const st of out) {
      st.level = 2;
      st.spec = 'port';
      st.pop = 30;
      const free = (dx, dy) => !s.buildings.some((b) => b.x === st.x + dx && b.y === st.y + dy);
      for (const [dx, dy] of [[2, 2], [-2, 2], [2, -2], [-2, -2], [3, 0], [-3, 0]]) if (free(dx, dy)) { s.buildings.push(makeBuilding(s, out.indexOf(st) === 0 && dx === 2 && dy === 2 ? 'barracks' : 'huts', 0, st.id, st.x + dx, st.y + dy, 1)); }
      // pola wokół osady (jak po kilkunastu minutach gry), na łące
      for (const [dx, dy] of [[-1, -3], [0, -3], [1, -3], [-1, 3], [0, 3], [1, 3], [3, 1], [3, -1], [-3, 1], [-3, -1]]) if (free(dx, dy) && dx * dx + dy * dy > 1) { s.map.terrain[(st.y + dy) * s.map.w + st.x + dx] = 2; s.buildings.push(makeBuilding(s, 'farm', 0, st.id, st.x + dx, st.y + dy, 1)); }
      if (!s.buildings.some((b) => b.settlementId === st.id && b.type === 'barracks')) s.buildings.push(makeBuilding(s, 'barracks', 0, st.id, st.x + 1, st.y + 3, 1));
    }
    s.factions[0].res = { food: 900, mat: 900, ess: 300 };
    s.tide.calmUntil = s.time + 3600;
    rebuildIndex(s);
    window.game.setSpeed(0);
    return out.map((st) => ({ id: st.id, x: st.x, y: st.y, name: st.name }));
  });
  assert.ok(towns.length >= 3, 'trzy osady');

  // panel Pobór: klawisz R i przycisk w górnym pasku
  await page.keyboard.press('KeyR');
  await until(page, () => !!document.querySelector('#ui .command-dock') && document.querySelector('#ui .command-dock').style.display !== 'none');
  await page.click(btn('keep', 'warden', 5));
  await page.click(btn('keep', 'warden', 5));
  await page.click(btn('order', 'slinger', 1));
  await page.click(btn('order', 'slinger', 1));
  await page.click(btn('order', 'slinger', 1));
  let plan = await page.evaluate(() => window.game.state.factions[0].plan);
  assert.equal(plan.keep.warden, 10);
  assert.equal(plan.orders.slinger, 3);
  // punkt zbiórki planu: przycisk, potem klik na mapie
  const toward = (v) => (v > 51 ? -5 : 5);
  const rallyTile = { x: towns[0].x + toward(towns[0].x), y: towns[0].y + toward(towns[0].y) };
  await page.click('#ui [data-act=plan-rally]');
  // panel zamyka się na chwilę (R), żeby nie zasłaniał mapy; tryb wskazywania zostaje
  await page.keyboard.press('KeyR');
  await clickTile(page, rallyTile);
  await page.keyboard.press('KeyR');
  plan = await page.evaluate(() => window.game.state.factions[0].plan);
  assert.deepEqual(plan.rally, rallyTile, 'zbiórka ustawiona kliknięciem na mapie');
  await page.screenshot({ path: resolve(out, 'solo-panel.png') });
  const firstId = await page.evaluate(() => Math.max(0, ...window.game.state.units.map((u) => u.id)));
  // gra rusza: pobór zleca w kilku osadach naraz
  // gra rusza na chwilę w normalnej pętli (prawdziwe klatki), dalej przyspieszamy tym samym tickiem
  await page.evaluate(() => window.game.setSpeed(4));
  await until(page, () => window.game.state.settlements.filter((st) => st.faction === 0 && st.queue.some((q) => q.auto)).length >= 2, null, 30000);
  const spread = await page.evaluate(() => window.game.state.settlements.filter((st) => st.faction === 0 && st.queue.some((q) => q.auto)).length);
  await page.evaluate(() => window.game.setSpeed(0));
  for (let i = 0; i < 12; i++) {
    await advance(page, 15);
    if (await page.evaluate(() => window.game.state.units.filter((u) => u.faction === 0 && u.type === 'warden').length >= 10 && !window.game.state.factions[0].plan.orders.slinger)) break;
  }
  await until(page, () => window.game.state.units.filter((u) => u.faction === 0 && u.type === 'warden').length >= 10 && !(window.game.state.factions[0].plan.orders.slinger), null, 2000);
  const sol = await page.evaluate((t) => {
    const s = window.game.state;
    const w = s.units.filter((u) => u.faction === 0 && u.type === 'warden');
    const sl = s.units.filter((u) => u.faction === 0 && u.type === 'slinger');
    // nowe wojsko (powstałe po ustawieniu planu); po dojściu jednostki stają wokół punktu (posterunek = miejsce, w którym stanęły)
    const fresh = [...w, ...sl].filter((u) => u.id > t.firstId);
    const near = (u) => Math.hypot(u.guardX - (t.x + 0.5), u.guardY - (t.y + 0.5)) < 5 || (u.order?.kind === 'move' && u.order.x === t.x && u.order.y === t.y);
    const away = fresh.filter((u) => !near(u)).map((u) => `${u.type}#${u.id} @${u.x.toFixed(1)},${u.y.toFixed(1)} posterunek ${u.guardX.toFixed(1)},${u.guardY.toFixed(1)} rozkaz ${u.order?.kind ?? '-'} hp ${Math.round(u.hp)}`);
    return { wardens: w.length, slingers: sl.length, fresh: fresh.length, atRally: fresh.filter(near).length, away };
  }, { ...rallyTile, firstId });
  assert.ok(sol.slingers >= 3, 'zamówieni Procarze');
  assert.ok(sol.fresh >= 8 && sol.atRally >= Math.ceil(sol.fresh * 0.75), `wojsko z planu idzie na zbiórkę (${sol.atRally}/${sol.fresh}; poza: ${sol.away.join('; ')})`);
  const { away: _away, ...solReport } = sol;
  // straty: ginie czterech Strażników, pobór uzupełnia
  await page.evaluate(() => { const s = window.game.state; const dead = s.units.filter((u) => u.faction === 0 && u.type === 'warden').slice(0, 4); s.units = s.units.filter((u) => !dead.includes(u)); });
  for (let i = 0; i < 8; i++) {
    await advance(page, 15);
    if (await page.evaluate(() => window.game.state.units.filter((u) => u.faction === 0 && u.type === 'warden').length >= 10)) break;
  }
  await advance(page, 5);
  const refill = await page.evaluate(() => {
    const s = window.game.state;
    const have = s.units.filter((u) => u.faction === 0 && u.type === 'warden').length + s.settlements.reduce((n, st) => n + st.queue.filter((q) => q.unit === 'warden').length, 0);
    return have;
  });
  assert.equal(refill, 10, 'uzupełnione do stałego składu, bez nadprodukcji');
  // ochrona: osada z małą liczbą ludzi nie oddaje nikogo, panel podaje powód
  await page.evaluate((id) => { const st = window.game.state.settlements.find((x) => x.id === id); st.pop = 12; }, towns[1].id);
  await page.evaluate(() => { const s = window.game.state; const dead = s.units.filter((u) => u.faction === 0 && u.type === 'warden').slice(0, 6); s.units = s.units.filter((u) => !dead.includes(u)); });
  await advance(page, 3);
  await page.waitForTimeout(800);
  const guardText = await page.evaluate(() => document.querySelector('#ui .command-dock .towns').innerText);
  assert.match(guardText, /chroni mieszkańców/);
  const popAfter = await page.evaluate((id) => window.game.state.settlements.find((x) => x.id === id).pop, towns[1].id);
  assert.ok(popAfter >= 11.9, 'osada chroniona');
  // mobilizacja kryzysowa i wyłączenie osady
  await page.click('#ui [data-act=plan][data-op=crisis][data-v="1"]');
  await until(page, () => window.game.state.factions[0].plan.crisisUntil > window.game.state.time);
  await page.click(`#ui .command-dock [data-act=plan][data-op=settlement][data-id="${towns[2].id}"]`);
  await until(page, (id) => window.game.state.factions[0].plan.off.includes(id), towns[2].id);
  await page.screenshot({ path: resolve(out, 'solo-mobilizacja.png') });
  await page.click('#ui [data-act=plan][data-op=crisis][data-v="0"]');
  // panel osady pokazuje udział w poborze i zlecenia planu w kolejce
  await page.keyboard.press('KeyR');
  await page.evaluate((id) => window.game.select({ settlement: id }), towns[0].id);
  await page.waitForTimeout(500);
  const selText = await page.evaluate(() => document.querySelector('#ui .sel').innerText);
  assert.match(selText, /Pobór\s+[^\n]+\s+(uczestniczy|wyłączona)/);
  await page.screenshot({ path: resolve(out, 'solo-osada.png') });
  // zapis i wczytanie: plan wraca i dalej zleca
  const resumed = await page.evaluate(async () => {
    const { saveGame, loadGame } = await import('/src/sim/save.ts');
    const s = window.game.state;
    s.factions[0].plan.keep.warden = 16;
    const made = s.factions[0].plan.made;
    saveGame(s, '3');
    const loaded = loadGame('3');
    window.game.start(loaded);
    window.game.setSpeed(1);
    return { made, keep: loaded.factions[0].plan.keep.warden, rally: loaded.factions[0].plan.rally };
  });
  assert.equal(resumed.keep, 16);
  await advance(page, 20);
  await until(page, (made) => window.game.state.factions[0].plan.made > made, resumed.made, 10000);
  report.singleplayer = { towns: towns.length, spread, ...solReport, refill, guard: 'chroni mieszkańców', resumedAfterLoad: true };
  await page.close();

  // ------------------------------------------------------------ multiplayer (Orkowie i Krasnoludy)
  const pages = [];
  for (let i = 0; i < 2; i++) {
    const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    watch(p, i ? 'gość' : 'gospodarz');
    await p.goto('http://127.0.0.1:5216', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await until(p, () => window.scene?.textures.exists('shadow'), null, 120000);
    await p.evaluate(async () => { window.net = (await import('/src/net/client.ts')).network; });
    pages.push(p);
  }
  const [a, b] = pages;
  await a.evaluate(() => window.net.create('Gospodarz', 2, 0, 0.85));
  await until(a, () => window.net.lobby?.seats.length === 1);
  const invite = await a.evaluate(() => ({ id: window.net.lobby.id, token: window.net.inviteUrl.split('.').at(-1) }));
  await b.evaluate((c) => window.net.connect(c, 'Gość'), invite);
  await until(b, () => window.net.lobby?.seats.length === 2);
  // nowe partie: obaj gracze prowadzą Ludzi (różnią się barwami); dawne rasy nie są do wyboru
  const races = ['humans', 'humans'];
  await until(a, (c) => window.net.lobby.seats.every((s, i) => (s.race ?? 'humans') === c[i]), races);
  for (const p of pages) await p.evaluate(() => window.net.send('ready', { ready: true }));
  await until(a, () => window.net.lobby.seats.every((s) => s.ready));
  await a.evaluate(() => window.net.send('start'));
  for (const p of pages) await until(p, () => window.game.state?.network, null, 60000);
  let lobby = host.lobbies.get(invite.id);
  let s = lobby.state;
  const [ha, hb] = s.multiplayer.humans;
  s.time = 900;
  // serwer nie liczy czasu sam (prędkość 0, rozkazy dalej przyjmuje), kroki symulacji robi test: wynik nie zależy od szybkości maszyny
  lobby.speed = 0;
  for (const f of [ha, hb]) {
    s.factions[f].res = { food: 1500, mat: 1500, ess: 800 };
    const cap = s.settlements.find((st) => st.faction === f && st.isCapital);
    cap.level = 2;
    cap.pop = 34;
    if (!s.buildings.some((x) => x.settlementId === cap.id && x.type === 'barracks')) s.buildings.push(makeBuilding(s, 'barracks', f, cap.id, cap.x + 2, cap.y + 2, 1));
  }
  rebuildIndex(s);
  // sekunda gry: zapasy ponad pojemność magazynów spadają do limitu, zanim zaczniemy liczyć koszty
  for (let i = 0; i < 10; i++) tick(s);
  // zdarzenia świata z tej sekundy (okna decyzji) nie są częścią tego testu
  s.events.length = 0;
  host.broadcast(lobby, [], true);
  await until(b, () => window.game.state.time >= 900);
  // gość klika w prawdziwym panelu; rozkazy idą na serwer
  await b.keyboard.press('KeyR');
  await until(b, () => document.querySelector('#ui .command-dock')?.style.display !== 'none');
  await b.click(btn('keep', 'warden', 5));
  await b.click(btn('order', 'slinger', 1));
  await a.keyboard.press('KeyR');
  await a.click(btn('keep', 'slinger', 5));
  for (let i = 0; i < 50 && !(s.factions[hb].plan?.keep.warden === 5 && s.factions[ha].plan?.keep.slinger === 5); i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal(s.factions[hb].plan.keep.warden, 5, 'plan gościa na serwerze');
  assert.equal(s.factions[hb].plan.orders.slinger, 1);
  assert.equal(s.factions[ha].plan.keep.slinger, 5, 'plan gospodarza na serwerze');
  // serwer wykonuje plan: zlecenia gościa, koszt zapłacony raz
  const res0 = { ...s.factions[hb].res };
  for (let i = 0; i < 12; i++) tick(s);
  const gq = s.settlements.filter((st) => st.faction === hb).flatMap((st) => st.queue.filter((q) => q.auto));
  assert.ok(gq.length >= 1, 'serwer zlecił szkolenie gościa');
  const spent = res0.food - s.factions[hb].res.food;
  const expected = gq.reduce((n, q) => n + (UNITS[q.unit].cost.food ?? 0), 0);
  assert.ok(Math.abs(spent - expected) < 6, `koszt pobrany raz (${spent.toFixed(1)} ~ ${expected})`);
  host.broadcast(lobby, [], true);
  await b.waitForTimeout(800);
  // prywatność: gospodarz nie dostaje planu gościa i vice versa
  const leak = await a.evaluate(() => ({ others: window.game.state.factions.filter((f) => f.id !== 0 && f.plan).length, own: window.game.state.factions[0].plan?.keep.slinger, text: JSON.stringify(window.game.state).includes('"warden":5') }));
  assert.deepEqual(leak, { others: 0, own: 5, text: false });
  const guestView = await b.evaluate(() => ({ others: window.game.state.factions.filter((f) => f.id !== 0 && f.plan).length, own: window.game.state.factions[0].plan?.keep.warden, panel: document.querySelector('#ui .command-dock').innerText }));
  assert.equal(guestView.others, 0);
  assert.equal(guestView.own, 5);
  assert.match(guestView.panel, /Strażnik/);
  // zbiórka gościa kliknięciem na mapie
  const gcap = s.settlements.find((st) => st.faction === hb && st.isCapital);
  const gr = { x: gcap.x + (gcap.x > s.map.w / 2 ? -4 : 4), y: gcap.y + (gcap.y > s.map.h / 2 ? -4 : 4) };
  await b.click('#ui [data-act=plan-rally]');
  await b.keyboard.press('KeyR');
  await clickTile(b, gr);
  for (let i = 0; i < 50 && !s.factions[hb].plan.rally; i++) await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(s.factions[hb].plan.rally, gr, 'zbiórka gościa na serwerze');
  for (let i = 0; i < 300; i++) tick(s);
  host.broadcast(lobby, [], true);
  const shards = s.units.filter((u) => u.faction === hb && u.type === 'warden' && (Math.hypot(u.guardX - (gr.x + 0.5), u.guardY - (gr.y + 0.5)) < 4 || (u.order?.kind === 'move' && u.order.x === gr.x && u.order.y === gr.y))).length;
  assert.ok(shards >= 1, 'Tarczownicy z planu idą na zbiórkę');
  await b.waitForTimeout(800);
  await b.screenshot({ path: resolve(out, 'multi-gosc.png') });
  await a.screenshot({ path: resolve(out, 'multi-gospodarz.png') });
  // zapis sesji i restart serwera: plan wraca i serwer dalej go wykonuje
  await host.persist?.(lobby);
  const before = JSON.parse(JSON.stringify(s.factions[hb].plan));
  await host.close?.();
  host = await createHost({ port: 0, dataDir: dir, root });
  lobby = host.lobbies.get(invite.id);
  assert.ok(lobby, 'sesja wczytana po restarcie');
  s = lobby.state;
  assert.deepEqual(s.factions[hb].plan.keep, before.keep);
  assert.deepEqual(s.factions[hb].plan.rally, before.rally);
  const made = s.factions[hb].plan.made;
  s.units = s.units.filter((u) => !(u.faction === hb && u.type === 'warden'));
  // po 30 s szkolenia gość ma pusty spichlerz, a ochrona zaplecza słusznie wstrzymuje pobór; dosypujemy żywności
  s.factions[hb].res.food = 1500;
  // kolejka mogła zostać pełna sprzed restartu (Tarczownik szkoli się 12 s): czekamy najwyżej 30 s gry
  for (let i = 0; i < 300 && s.factions[hb].plan.made <= made; i++) tick(s);
  const { runPlan } = await import('../src/sim/recruit.ts');
  assert.ok(s.factions[hb].plan.made > made, `wznowiony plan dalej zleca po restarcie serwera (${JSON.stringify(runPlan(s, hb, false))}, kolejki ${JSON.stringify(s.settlements.filter((st) => st.faction === hb).map((st) => st.queue))})`);
  report.multiplayer = { races, guestQueued: gq.length, privacy: 'ok', rallyShards: shards, resumedAfterRestart: true };
  assert.deepEqual(errors, []);
  report.errors = errors;
  await writeFile(resolve(out, 'wynik.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
} finally {
  await browser?.close();
  await vite.close();
  await host.close?.();
}
process.exit(0);
