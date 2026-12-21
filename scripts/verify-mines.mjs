// Kopalnie i żelazne oblężenie (sim/mines, sim/siege) w prawdziwym rendererze i interfejsie: atlas trzech poziomów
// w dwóch barwach z hałdą, górnikiem, kołem, złożem, katapultą i wieżą miotającą; obszary Przeglądu świata z bliska
// i z oddali oraz próba ostrzału; zwykła gra z menu: odkryte złoże, budowa z paska, obsada, żelazo w zapasie gracza,
// postój, rozbudowa z panelu, Gwarectwo i poziom 3, szkolenie katapulty, przebudowa wieży, zapis i wczytanie.
// W multiplayerze: dwa klienty i serwer, budowa i rozbudowa przez serwer, prywatny widok złóż i żelaza rywala,
// odrzucenie cudzej budowy, kamień w locie u obu graczy i odtworzenie po restarcie hosta. Dane sesji tymczasowe.
// Przejęcie osady z kopalnią sprawdza tests/mines.test.ts.
// Użycie: node --import tsx scripts/verify-mines.mjs [--out=test-results/mines] [--only=atlas,mapa,gra,mp] [--port=5247]
// Na Windows: CHROMIUM_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe" (domyślnie, jeśli istnieje)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { createHost } from '../server/index.ts';
import { minesFixture } from './mines-fixture.ts';
import { tick, prime } from '../src/sim/sim.ts';
import { fxQueue } from '../src/sim/world.ts';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, arg('out', 'test-results/mines'));
const only = arg('only', '');
const port = Number(arg('port', '5247'));
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }
const winChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync(winChrome) ? winChrome : '/opt/pw-browsers/chromium');
const want = (name) => !only || only.split(',').some((o) => name.startsWith(o));
const started = Date.now();
const step = (name) => console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(6)} s · ${name}`);
/** Żaden krok nie może zawiesić kontroli: strona zajęta dłużej niż limit to błąd. */
const limit = (promise, ms, name) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(Error(`Przekroczony czas kroku: ${name}`)), ms))]);

await mkdir(out, { recursive: true });
const dataDir = await mkdtemp(resolve(tmpdir(), 'fog-mines-ui-'));
let host = want('mp') ? await createHost({ port: 0, dataDir, root }) : null;
const proxy = host ? { '/api': { target: host.localUrl, changeOrigin: true, headers: { origin: host.localUrl } }, '/socket': { target: host.localUrl, changeOrigin: true, ws: true, headers: { origin: host.localUrl } } } : undefined;
const server = await createServer({ root, logLevel: 'error', cacheDir: resolve(root, 'node_modules', `.vite-mines-${port}`), server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: false, proxy, watch: { ignored: ['**/*'] } } });
let browser;
const errors = [];
const shots = [];
const checks = {};
let failed = false;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, executablePath, args: [`--use-angle=${process.env.CHROMIUM_ANGLE ?? 'swiftshader'}`, '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
  const boot = async () => {
    await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 60000 });
    await page.waitForTimeout(400);
  };
  const shot = async (name, p = page) => { step(`zrzut ${name}`); await limit(p.screenshot({ path: resolve(out, `${name}.png`) }), 60000, name); shots.push(name); };
  const view = async (x, y, zoom, p = page) => {
    step(`kamera ${x},${y} ×${zoom}`);
    await limit(p.evaluate(({ x, y, zoom }) => { window.scene.cameras.main.setZoom(zoom).centerOn(x * 32, y * 32); }, { x, y, zoom }), 60000, 'kamera');
    await p.waitForTimeout(700);
  };
  /** klik w środek pola na mapie danej strony */
  const clickTileOn = async (p, t) => {
    await p.evaluate((t) => { window.scene.cameras.main.setZoom(1.5).centerOn((t.x + 0.5) * 32, (t.y + 0.5) * 32); }, t);
    await p.waitForTimeout(600);
    const pos = await p.evaluate((t) => { const q = window.scene.worldToScreen(t.x + 0.5, t.y + 0.5); const r = document.querySelector('#game canvas').getBoundingClientRect(); return { x: r.left + q.x, y: r.top + q.y }; }, t);
    await p.mouse.click(pos.x, pos.y);
    await p.waitForTimeout(400);
  };
  await boot();

  // --- 1. Atlas: trzy poziomy w dwóch barwach, hałdy, górnicy, koła i złoża; żadna tekstura pusta ani ucięta
  if (want('atlas')) {
    const result = await page.evaluate(async () => {
      const art = await import('/src/render/settlementArt.ts');
      const scale = 4;
      const colors = ['#f2a541', '#4f8fe8'];
      const keys = [];
      for (const color of colors) for (const tier of [1, 2, 3]) keys.push({ key: art.ensureMineTexture(window.scene, tier, color).key, label: `poziom ${tier}` });
      const extra = [];
      for (const stage of [1, 2, 3, 4]) extra.push({ key: art.ensureHeapTexture(window.scene, stage), label: `hałda ${stage}` });
      for (const kind of ['barrow', 'cart']) for (const load of [true, false]) extra.push({ key: art.ensureHaulerTexture(window.scene, kind, load, false), label: `${kind}${load ? ' pełny' : ''}` });
      for (const r of [8]) for (const f of [0, 1, 2]) extra.push({ key: art.ensureWheelTexture(window.scene, r, f), label: `koło ${r}·${f}` });
      for (const rich of [false, true]) extra.push({ key: art.ensureDepositTexture(window.scene, rich), label: rich ? 'bogate złoże' : 'złoże' });
      // oblężenie z żelazem: katapulta w trzech pozach i z rdzeniem, wieża miotająca, kamienie w locie
      const tex = await import('/src/render/textures.ts');
      const siege = await import('/src/render/siegeArt.ts');
      for (const pose of ['idle', 'step', 'strike']) extra.push({ key: tex.ensureUnitTexture(window.scene, 'catapult', 0, '#f2a541', 1.35, 'kin', pose), label: `katapulta ${pose}` });
      extra.push({ key: tex.ensureUnitTexture(window.scene, 'catapult', 0, '#4f8fe8', 1.35, 'kin', 'idle', true), label: 'katapulta z rdzeniem' });
      extra.push({ key: art.ensureBuildingTexture(window.scene, 'tower', 'kin', '#f2a541'), label: 'wieża' });
      extra.push({ key: art.ensureThrowerTexture(window.scene, '#f2a541'), label: 'wieża miotająca' });
      extra.push({ key: art.ensureThrowerTexture(window.scene, '#4f8fe8'), label: 'miotająca, barwa 2' });
      for (const [amber, heavy] of [[false, false], [false, true], [true, true]]) extra.push({ key: siege.ensureShellTexture(window.scene, amber, heavy), label: amber ? 'kamień z bursztynem' : heavy ? 'kamień katapulty' : 'kamień wieży' });
      const cv = document.createElement('canvas');
      cv.width = 3 * 36 * scale + 60;
      cv.height = 2 * (40 * scale + 26) + 5 * (46 * scale + 26) + 30;
      const c = cv.getContext('2d');
      c.fillStyle = '#7c8a52';
      c.fillRect(0, 0, cv.width, cv.height);
      c.imageSmoothingEnabled = false;
      const problems = [];
      const check = (key, label) => {
        const src = window.scene.textures.get(key).getSourceImage();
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
        if (solid < 20) problems.push(`${label}: pusta tekstura (${solid})`);
        if (edge) problems.push(`${label}: rysunek dotyka krawędzi (${edge} px, ${src.width}×${src.height})`);
        return src;
      };
      let y = 10;
      for (let row = 0; row < 2; row++) {
        let x = 10;
        for (let k = 0; k < 3; k++) {
          const { key, label } = keys[row * 3 + k];
          const src = check(key, `${label} ${colors[row]}`);
          c.drawImage(src, x, y + (40 - src.height) * scale, src.width * scale, src.height * scale);
          c.fillStyle = '#fff'; c.font = '13px sans-serif'; c.fillText(label, x + 2, y + 40 * scale + 16);
          x += 36 * scale + 6;
        }
        y += 40 * scale + 26;
      }
      let x = 10;
      for (const { key, label } of extra) {
        const src = check(key, label);
        if (x + src.width * scale > cv.width - 10) { x = 10; y += 46 * scale + 26; }
        c.drawImage(src, x, y + (46 - src.height) * scale, src.width * scale, src.height * scale);
        c.fillStyle = '#fff'; c.font = '12px sans-serif'; c.fillText(label, x + 2, y + 46 * scale + 14);
        x += src.width * scale + 12;
      }
      return { url: cv.toDataURL('image/png'), problems, keys: keys.length + extra.length };
    });
    await writeFile(resolve(out, 'atlas-kopalnie.png'), Buffer.from(result.url.split(',')[1], 'base64'));
    shots.push('atlas-kopalnie');
    checks.atlas = result.keys;
    if (result.problems.length) { failed = true; console.error(result.problems.join('\n')); }
  }

  // --- 2. Mapa: obszar „Kopalnie i Gwarectwo” z Przeglądu świata z bliska, normalnie i z oddali; panele kopalń
  if (want('mapa')) {
    await page.locator('[data-act="showcase"]').click();
    await page.locator('[data-act="showcase-exhibition"]').click();
    await page.waitForFunction(() => window.game?.state?.showcase);
    await page.locator('[data-showcase-district]').selectOption('mines');
    await page.waitForTimeout(900);
    await shot('przeglad-obszar');
    const items = await limit(page.evaluate(() => window.game.state.showcase.items.filter((i) => i.district === 'mines').map((i) => ({ name: i.name, x: i.x, y: i.y, id: i.entityId, category: i.category }))), 60000, 'eksponaty');
    const mines = items.filter((i) => i.category === 'building' && i.name.match(/Kopalnia|Szyb/));
    assert.ok(mines.length >= 8, `eksponaty kopalń: ${mines.length}`);
    // w oglądaniu czas stoi; animację pracy widać w próbie działania, więc zbliżenia robimy w obu trybach
    for (const [prefix, name] of [['Kopalnia · poziom 1', 'mapa-osada-zblizenie'], ['Kopalnia Szybowa · poziom 2', 'mapa-grod-zblizenie'], ['Głęboki Szyb · bogate', 'mapa-warownia-zblizenie']]) {
      const item = mines.find((i) => i.name.startsWith(prefix));
      assert.ok(item, prefix);
      await view(item.x + 2, item.y + 1, 3);
      await shot(name);
    }
    const bounds = await page.evaluate(() => window.game.state.showcase.items.find((i) => i.id === 'mines').bounds);
    await view(bounds.x + bounds.w / 2, bounds.y + 10, 1.4); await shot('mapa-normalnie');
    await view(bounds.x + bounds.w / 2, bounds.y + bounds.h / 2, 0.6); await shot('mapa-oddalenie');
    checks.showcaseMap = mines.length;
    // oblężenie z żelazem: wieża miotająca, przebudowa, katapulty i kamienie w locie (oglądanie i próba działania)
    await page.locator('[data-showcase-district]').selectOption('siege');
    await page.waitForTimeout(900);
    const siegeBox = await page.evaluate(() => window.game.state.showcase.items.find((i) => i.id === 'siege').bounds);
    await view(siegeBox.x + 47, siegeBox.y + 13, 2.2); await shot('oblezenie-zblizenie');
    await view(siegeBox.x + 47, siegeBox.y + 13, 1); await shot('oblezenie-normalnie');
    const shells = await page.evaluate(() => window.game.state.shells?.length ?? 0);
    assert.equal(shells, 2, 'kamienie w locie na wystawie');
    await page.locator('[data-showcase="simulate"]').click();
    await page.evaluate(() => window.game.setSpeed(1));
    await page.waitForFunction(() => (window.game.state.shells ?? []).some((sh) => sh.t0 > 0.5), null, { timeout: 60000 });
    await page.waitForTimeout(500);
    await shot('oblezenie-proba-lot');
    await page.waitForTimeout(2500);
    await shot('oblezenie-proba-uderzenie');
    await page.locator('[data-showcase="inspect"]').click();
    checks.siegeShowcase = true;
  }

  // --- 3. Zwykła gra z menu: złoże, budowa z paska, obsada i żelazo, rozbudowa z panelu, Gwarectwo, katapulta,
  //        wieża miotająca, zapis i wczytanie
  if (want('gra')) {
    const advance = async (seconds) => {
      await limit(page.evaluate(async (n) => {
        const { tick } = await import('/src/sim/sim.ts');
        const { fxQueue } = await import('/src/sim/world.ts');
        const s = window.game.state;
        for (let i = 0; i < n && !s.outcome; i++) { if (s.events.length) s.events.length = 0; tick(s); fxQueue.length = 0; }
      }, Math.round(seconds * 10)), 120000, 'czas gry');
      await page.waitForTimeout(500);
    };
    const clickTile = (t) => clickTileOn(page, t);
    step('nowa gra');
    await boot();
    await page.click('#ui [data-act=new]');
    await page.click('#ui [data-act=start]');
    await page.waitForFunction(() => window.game.state && window.game.state.time > 0.5, null, { timeout: 60000 });
    // osada górnicza przy najbliższym złożu: tak jak po założeniu jej osadnikami (odkryta okolica, ziemie objęte)
    const setup = await page.evaluate(async () => {
      const { createSettlement } = await import('/src/sim/build.ts');
      const { recomputeTerritory } = await import('/src/sim/build.ts');
      const s = window.game.state;
      window.game.setSpeed(0);
      s.tide.calmUntil = s.time + 3600;
      s.factions[0].res = { food: 900, mat: 900, ess: 400, iron: 0 };
      const cap = s.settlements.find((x) => x.faction === 0 && x.isCapital);
      const dep = [...s.deposits].sort((a, b) => Math.hypot(a.x - cap.x, a.y - cap.y) - Math.hypot(b.x - cap.x, b.y - cap.y))[0];
      // wolne pole 3 kroki przed złożem (na przejezdnym, budowlanym terenie)
      let spot = null;
      for (const [dx, dy] of [[0, 3], [1, 3], [-1, 3], [2, 2], [-2, 2], [3, 0], [-3, 0], [0, -3]]) {
        const x = dep.x + dx, y = dep.y + dy, t = s.map.terrain[y * s.map.w + x];
        if (t >= 1 && t <= 4 && !s.buildings.some((b) => b.x === x && b.y === y)) { spot = { x, y }; break; }
      }
      const st = createSettlement(s, 0, spot.x, spot.y, false);
      st.pop = 14;
      for (let y = st.y - 7; y <= st.y + 7; y++) for (let x = st.x - 7; x <= st.x + 7; x++) if (x >= 0 && y >= 0 && x < s.map.w && y < s.map.h) s.map.explored[y * s.map.w + x] = 1;
      recomputeTerritory(s);
      return { dep: { x: dep.x, y: dep.y, rich: !!dep.rich }, st: { id: st.id, x: st.x, y: st.y }, flags: s.flags.mines, count: s.deposits.length };
    });
    assert.equal(setup.flags, 1, 'nowy świat ma kopalnie');
    assert.ok(setup.count >= 3, `złoża na mapie: ${setup.count}`);
    await advance(1.5);
    await view(setup.dep.x, setup.dep.y, 2.5);
    await shot('gra-zloze');
    // budowa z paska: obok złoża blokada przed zapłatą, na złożu kopalnia
    const mat = await page.evaluate(() => window.game.state.factions[0].res.mat);
    await page.click('#ui [data-act=build][data-id=mine]');
    await clickTile({ x: setup.dep.x + 1, y: setup.dep.y + 1 });
    await page.locator('.toasts .toast').filter({ hasText: 'Kopalnia stoi tylko na złożu rudy' }).first().waitFor({ timeout: 5000 });
    assert.equal(await page.evaluate(() => window.game.state.factions[0].res.mat), mat, 'blokada nic nie kosztuje');
    // tryb budowy zostaje po odrzuconym polu; ponowny klik w pasek by go wyłączył
    if (await page.evaluate(() => window.game.mode.kind !== 'build')) await page.click('#ui [data-act=build][data-id=mine]');
    await clickTile(setup.dep);
    const mineId = await page.evaluate((d) => window.game.state.buildings.find((b) => b.type === 'mine' && b.x === d.x && b.y === d.y)?.id, setup.dep);
    assert.ok(mineId, 'postawiono kopalnię');
    await page.evaluate(() => window.game.setMode({ kind: 'select' }));
    await view(setup.dep.x, setup.dep.y, 2.5);
    await shot('gra-kopalnia-budowa');
    await advance(25);
    await page.evaluate((id) => window.game.select({ building: id }), mineId);
    await page.waitForTimeout(500);
    let panel = await page.locator('#ui .sel').innerText();
    assert.match(panel, /Górnicy/);
    assert.match(panel, /Wydobycie[\s\S]*żelaza\/min/);
    assert.match(panel, /Magazyn żelaza/);
    assert.match(panel, /Rozbudowa → Kopalnia Szybowa/);
    await shot('gra-panel-kopalnia');
    const iron1 = await page.evaluate(() => window.game.state.factions[0].res.iron ?? 0);
    await advance(30);
    const iron2 = await page.evaluate(() => window.game.state.factions[0].res.iron ?? 0);
    assert.ok(iron2 > iron1 + 0.5, `żelazo rośnie: ${iron1} → ${iron2}`);
    assert.match(await page.locator('#ui .hud-state .res-iron').innerText(), /\d/);
    checks.spMining = { ironGained: +(iron2 - iron1).toFixed(2) };
    // rozbudowa z panelu do poziomu 2 w zwykłej osadzie
    await page.locator('#ui [data-act="work-upgrade"]').click();
    await advance(32);
    assert.equal(await page.evaluate((id) => window.game.state.buildings.find((b) => b.id === id).tier, mineId), 2);
    await page.evaluate((id) => window.game.select({ building: id }), mineId);
    await page.waitForTimeout(400);
    assert.match(await page.locator('#ui .sel').innerText(), /Kopalnia Szybowa[\s\S]*Gwarectwo/);
    await view(setup.dep.x, setup.dep.y, 2.5);
    await shot('gra-kopalnia-szybowa');
    // Gwarectwo: specjalizacja z panelu Grodu, potem Głęboki Szyb
    await page.evaluate((id) => { const st = window.game.state.settlements.find((x) => x.id === id); st.level = 2; st.spec = null; st.pop = 20; }, setup.st.id);
    await page.evaluate((id) => window.game.select({ settlement: id }), setup.st.id);
    await page.waitForTimeout(400);
    await page.locator('#ui [data-act="choose-spec"][data-v="mining"]').click();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate((id) => window.game.state.settlements.find((x) => x.id === id).spec, setup.st.id), 'mining');
    panel = await page.locator('#ui .sel').innerText();
    assert.match(panel, /Gwarectwo/);
    assert.match(panel, /Kopalnie osady/);
    await shot('gra-gwarectwo-panel');
    await page.evaluate((id) => window.game.select({ building: id }), mineId);
    await page.waitForTimeout(300);
    await page.locator('#ui [data-act="work-upgrade"]').click();
    await advance(47);
    assert.equal(await page.evaluate((id) => window.game.state.buildings.find((b) => b.id === id).tier, mineId), 3);
    await view(setup.dep.x, setup.dep.y + 1, 2.5);
    await shot('gra-gleboki-szyb');
    await view(setup.st.x, setup.st.y, 1.5);
    await shot('gra-gwarectwo-osada');
    checks.spTiers = true;
    // katapulta zamiast Rogu Echa: żelazo zużyte przy szkoleniu
    const train = await page.evaluate(async (id) => {
      const { makeBuilding } = await import('/src/sim/build.ts');
      const { rebuildIndex } = await import('/src/sim/world.ts');
      const s = window.game.state;
      const st = s.settlements.find((x) => x.faction === 0 && x.isCapital);
      st.level = 2; st.pop = 30;
      s.factions[0].discoveries.push('acoustics');
      const free = (x, y) => !s.buildings.some((b) => b.x === x && b.y === y) && s.map.terrain[y * s.map.w + x] >= 1 && s.map.terrain[y * s.map.w + x] <= 4;
      const spots = [];
      for (let r = 2; r <= 3 && spots.length < 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (spots.length < 3 && Math.max(Math.abs(dx), Math.abs(dy)) === r && free(st.x + dx, st.y + dy)) spots.push([st.x + dx, st.y + dy]);
      const bar = makeBuilding(s, 'barracks', 0, st.id, spots[0][0], spots[0][1], 1);
      const shop = makeBuilding(s, 'siegeworks', 0, st.id, spots[1][0], spots[1][1], 1);
      const tower = makeBuilding(s, 'tower', 0, st.id, spots[2][0], spots[2][1], 1);
      s.buildings.push(bar, shop, tower); rebuildIndex(s);
      s.factions[0].res.iron = Math.max(s.factions[0].res.iron ?? 0, 50);
      return { st: st.id, tower: tower.id, iron: s.factions[0].res.iron };
    }, setup.st.id);
    await advance(1.2);
    await page.evaluate((id) => window.game.select({ settlement: id }), train.st);
    await page.waitForTimeout(400);
    assert.equal(await page.locator('#ui [data-act="train"][data-id="horn"]').count(), 0, 'brak Rogu Echa w nowym świecie');
    await page.locator('#ui [data-act="train"][data-id="catapult"]').click();
    await page.waitForTimeout(300);
    const left = await page.evaluate(() => window.game.state.factions[0].res.iron);
    assert.ok(Math.abs(train.iron - left - 20) < 0.5, `żelazo za katapultę: ${train.iron} → ${left}`);
    await shot('gra-szkolenie-katapulty');
    await advance(30);
    const cat = await page.evaluate(() => window.game.state.units.find((u) => u.faction === 0 && u.type === 'catapult')?.id);
    assert.ok(cat, 'katapulta wyszkolona');
    await page.evaluate((id) => window.game.select({ units: [id] }), cat);
    await page.waitForTimeout(400);
    // opis pocisku jest w zwiniętej sekcji „Opis i siły”
    assert.match(await page.locator('#ui .sel').innerHTML(), /Pocisk[\s\S]*łukiem/);
    await shot('gra-panel-katapulty');
    // wieża miotająca z panelu wieży: koszt żelaza i ten sam limit
    await page.evaluate((id) => window.game.select({ building: id }), train.tower);
    await page.waitForTimeout(400);
    panel = await page.locator('#ui .sel').innerText();
    assert.match(panel, /Wieża Miotająca/);
    await page.locator('#ui [data-act="work-upgrade"]').click();
    await advance(37);
    assert.equal(await page.evaluate((id) => window.game.state.buildings.find((b) => b.id === id).tier, train.tower), 2);
    await page.evaluate((id) => window.game.select({ building: id }), train.tower);
    await page.waitForTimeout(400);
    assert.match(await page.locator('#ui .sel').innerText(), /nie trafia bliżej niż/);
    const tw = await page.evaluate((id) => { const b = window.game.state.buildings.find((x) => x.id === id); return { x: b.x, y: b.y }; }, train.tower);
    await view(tw.x, tw.y, 2.5);
    await shot('gra-wieza-miotajaca');
    checks.spSiege = true;
    // zapis i wczytanie: złoża, poziom kopalni, żelazo, Gwarectwo i wieża miotająca
    const saved = await page.evaluate(async ({ mine, tower }) => {
      const { saveGame, loadGame } = await import('/src/sim/save.ts');
      const before = window.game.state;
      saveGame(before, '3');
      const back = loadGame('3');
      window.game.start(back);
      window.game.setSpeed(0);
      return { deposits: back.deposits.length === before.deposits.length, mine: back.buildings.find((b) => b.id === mine)?.tier, tower: back.buildings.find((b) => b.id === tower)?.tier, iron: Math.abs((back.factions[0].res.iron ?? 0) - (before.factions[0].res.iron ?? 0)) < 1e-9, flag: back.flags.mines };
    }, { mine: mineId, tower: train.tower });
    assert.deepEqual(saved, { deposits: true, mine: 3, tower: 2, iron: true, flag: 1 });
    await view(setup.dep.x, setup.dep.y + 1, 2.5);
    assert.ok(await page.evaluate((id) => window.scene.views.get(id)?.key.includes('mine_t3'), mineId), 'Głęboki Szyb po wczytaniu');
    await shot('gra-po-wczytaniu');
    checks.saveLoad = true;
  }

  // --- 4. Multiplayer: dwa klienty, budowa i rozbudowa przez serwer, prywatny widok, kamień w locie u obu, restart hosta
  if (want('mp')) {
    step('multiplayer');
    await page.goto('about:blank');
    const open = async () => {
      const c = await browser.newContext({ viewport: { width: 1280, height: 850 } });
      const p = await c.newPage();
      p.setDefaultTimeout(20000);
      p.on('pageerror', (e) => errors.push(e.message));
      await p.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await p.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 120000 });
      await p.evaluate(async () => { window.minesNetwork = (await import('/src/net/client.ts')).network; });
      return p;
    };
    const a = await open(), b = await open();
    await a.evaluate(() => window.minesNetwork.create('Kopalnie A', 2, 5, 0.85));
    await a.waitForFunction(() => window.minesNetwork.lobby?.seats.length === 1);
    const credential = await a.evaluate(() => ({ id: window.minesNetwork.lobby.id, token: window.minesNetwork.inviteUrl.split('.').at(-1) }));
    await b.evaluate((c) => { window.minesNetwork.connect(c, 'Kopalnie B'); }, credential);
    await b.waitForFunction(() => window.minesNetwork.lobby?.seats.length === 2);
    for (const p of [a, b]) await p.evaluate(() => { window.minesNetwork.send('ready', { ready: true }); });
    await a.waitForFunction(() => window.minesNetwork.lobby.seats.every((s) => s.ready));
    await a.evaluate(() => { window.minesNetwork.send('start'); });
    for (const p of [a, b]) await p.waitForFunction(() => window.game.state?.network);
    const lobby = host.lobbies.get(credential.id);
    lobby.manualPause = false;
    lobby.speed = 1;
    const f = minesFixture();
    // B widzi tylko swoją okolicę: złoża A są dla niego nieodkryte
    const exB = f.s.multiplayer.players[4].explored;
    exB.fill(0);
    for (let y = 18; y < 40; y++) for (let x = 60; x < 82; x++) exB[y * f.s.map.w + x] = 1;
    f.scoutB.hp = 0; f.s.units = f.s.units.filter((u) => u.hp > 0);
    prime(f.s);
    lobby.state = f.s;
    for (const seat of lobby.seats) seat.memory = null;
    host.broadcast(lobby, [], true);
    for (const p of [a, b]) await p.waitForFunction(() => window.game.state?.flags.mines === 1);
    assert.equal(await a.evaluate(() => window.game.state.deposits.length), 3);
    assert.equal(await b.evaluate(() => window.game.state.deposits.length), 1, 'B zna tylko odkryte złoże');
    // A stawia kopalnię przez serwer z paska budowy
    await a.click('#ui [data-act=build][data-id=mine]');
    await clickTileOn(a, f.depositA);
    await a.waitForFunction((d) => window.game.state.buildings.some((x) => x.type === 'mine' && x.x === d.x && x.y === d.y), f.depositA);
    const mine = lobby.state.buildings.find((x) => x.type === 'mine');
    assert.ok(mine, 'kopalnia na serwerze');
    // B nie postawi kopalni na cudzym złożu (poza ziemiami) ani na nieodkrytym polu
    await b.evaluate((d) => { window.minesNetwork.command({ kind: 'build', type: 'mine', x: d.x, y: d.y }); }, f.depositA);
    await b.waitForTimeout(600);
    assert.equal(lobby.state.buildings.filter((x) => x.type === 'mine').length, 1, 'cudza budowa odrzucona');
    for (let k = 0; k < 260; k++) { tick(lobby.state); fxQueue.length = 0; }
    host.broadcast(lobby, [], true);
    await a.waitForFunction(() => (window.game.state.factions[0].res.iron ?? 0) > 0.2);
    assert.equal(await b.evaluate(() => window.game.state.factions.find((x) => x.id === 4)?.res.iron), undefined, 'B nie zna żelaza A');
    await a.evaluate((id) => window.game.select({ building: id }), mine.id);
    await a.locator('#ui [data-act="work-upgrade"]').click();
    await a.waitForFunction((id) => window.game.state.buildings.find((x) => x.id === id)?.upgrade, mine.id);
    assert.equal(lobby.state.buildings.find((x) => x.id === mine.id).upgrade.tier, 2);
    await a.screenshot({ path: resolve(out, 'mp-a-kopalnia.png') }); shots.push('mp-a-kopalnia');
    checks.multiplayerMine = true;
    // kamień w locie: katapulta A i wieża B na wojnie; obaj gracze widzą pocisk i uderzenie
    lobby.state.factions[0].peace[4] = false; lobby.state.factions[4].peace[0] = false;
    const { spawnUnit, makeBuilding } = await import('../src/sim/build.ts');
    const { rebuildIndex } = await import('../src/sim/world.ts');
    const tower = makeBuilding(lobby.state, 'tower', 4, f.townB.id, 70, 34, 1);
    lobby.state.buildings.push(tower); rebuildIndex(lobby.state);
    const cat = spawnUnit(lobby.state, 'catapult', 0, 70.5, 42);
    cat.stance = 'aggressive';
    for (let k = 0; k < 400 && !lobby.state.shells?.length; k++) { tick(lobby.state); fxQueue.length = 0; }
    assert.ok(lobby.state.shells?.length, 'katapulta strzeliła');
    prime(lobby.state);
    host.broadcast(lobby, [], true);
    for (const p of [a, b]) await p.waitForFunction(() => (window.game.state.shells ?? []).length > 0);
    await b.evaluate(() => { window.scene.cameras.main.setZoom(2).centerOn(70.5 * 32, 38 * 32); });
    await b.waitForTimeout(600);
    await b.screenshot({ path: resolve(out, 'mp-b-kamien-w-locie.png') }); shots.push('mp-b-kamien-w-locie');
    checks.multiplayerShell = true;
    // restart hosta: złoża, żelazo, kopalnia i pocisk w locie wracają z zapisu sesji
    await host.persist(lobby);
    await a.close(); await b.close(); await host.close();
    const savedState = JSON.parse(await readFile(resolve(dataDir, lobby.id + '.json'), 'utf8')).lobby.state;
    host = await createHost({ port: 0, dataDir, root });
    const restored = host.lobbies.get(lobby.id)?.state;
    assert.ok(restored);
    assert.deepEqual(restored.deposits, savedState.deposits);
    assert.equal(restored.factions[0].res.iron, savedState.factions[0].res.iron);
    assert.equal(restored.buildings.find((x) => x.id === mine.id).upgrade?.tier, 2);
    assert.equal(restored.shells?.length ?? 0, savedState.shells?.length ?? 0);
    assert.equal(restored.flags.mines, 1);
    checks.hostRestart = true;
  }
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await browser?.close();
  await server.close();
  await host?.close();
}
if (errors.length) { failed = true; console.error('Błędy przeglądarki:\n' + errors.join('\n')); }
await writeFile(resolve(out, 'verify-mines.json'), JSON.stringify({ when: new Date().toISOString(), shots, checks, errors, failed }, null, 2) + '\n');
console.log(failed ? 'Kontrola kopalń: BŁĘDY' : `Kontrola kopalń: poprawna (${shots.length} zrzutów)`, JSON.stringify(checks));
process.exitCode = failed ? 1 : 0;
