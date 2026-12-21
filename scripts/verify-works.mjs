// Zakłady osad (sim/works) w prawdziwym rendererze i interfejsie: atlas rozbudowanych zakładów w dwóch
// barwach, ich wygląd na mapie z bliska i z oddali, dzielnica Przeglądu świata, a w zwykłej grze
// pełne miejsca zakładów, rozbudowa z panelu, rusztowania, zapis i wczytanie, zniszczenie zakładu.
// W multiplayerze: dwa klienty i serwer, rozbudowa z panelu, prywatny widok rywala, odrzucenie cudzego
// polecenia, przejęcie osady z rozbudowanym zakładem i odtworzenie po restarcie hosta. Dane sesji tymczasowe.
// Sprawdza, że żadna tekstura nie jest pusta ani ucięta na krawędzi płótna.
// Użycie: node --import tsx scripts/verify-works.mjs [--out=test-results/works] [--only=atlas,mapa,gra,mp] [--port=5243]
// Na Windows: CHROMIUM_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe" (domyślnie, jeśli istnieje)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { createHost } from '../server/index.ts';
import { worksFixture } from './works-fixture.ts';
import { tick, prime } from '../src/sim/sim.ts';
import { fxQueue } from '../src/sim/world.ts';
import { captureSettlement } from '../src/sim/units.ts';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, arg('out', 'test-results/works'));
const only = arg('only', '');
const port = Number(arg('port', '5243'));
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
const dataDir = await mkdtemp(resolve(tmpdir(), 'fog-works-ui-'));
let host = want('mp') ? await createHost({ port: 0, dataDir, root }) : null;
const proxy = host ? { '/api': { target: host.localUrl, changeOrigin: true, headers: { origin: host.localUrl } }, '/socket': { target: host.localUrl, changeOrigin: true, ws: true, headers: { origin: host.localUrl } } } : undefined;
const server = await createServer({ root, logLevel: 'error', cacheDir: resolve(root, 'node_modules', `.vite-works-${port}`), server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: false, proxy, watch: { ignored: ['**/*'] } } });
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
  const shot = async (name) => { step(`zrzut ${name}`); await limit(page.screenshot({ path: resolve(out, `${name}.png`) }), 60000, name); shots.push(name); };
  const view = async (x, y, zoom) => {
    step(`kamera ${x},${y} ×${zoom}`);
    await limit(page.evaluate(({ x, y, zoom }) => { window.scene.cameras.main.setZoom(zoom).centerOn(x * 32, y * 32); }, { x, y, zoom }), 60000, 'kamera');
    await page.waitForTimeout(700);
  };
  await boot();

  // --- 1. Atlas: trzy rodzaje na trzech poziomach (barwa gospodarza) i poziomy 2–3 w barwie drugiego gracza
  if (want('atlas')) {
    const result = await page.evaluate(async () => {
      const art = await import('/src/render/settlementArt.ts');
      const scale = 4;
      const lines = ['farm', 'lumber', 'condenser'];
      const colors = ['#f2a541', '#4f8fe8'];
      const cv = document.createElement('canvas');
      cv.width = 3 * 3 * 34 * scale + 60;
      cv.height = (colors.length + 1) * (32 * scale + 26) + 20;
      const c = cv.getContext('2d');
      c.fillStyle = '#5d7a45';
      c.fillRect(0, 0, cv.width, cv.height);
      c.imageSmoothingEnabled = false;
      const problems = [];
      let keys = 0;
      colors.forEach((color, row) => {
        let x = 10;
        for (const type of lines) {
          for (const tier of [1, 2, 3]) {
            const key = tier === 1 ? art.ensureBuildingTexture(window.scene, type, 'kin', color) : art.ensureWorkTexture(window.scene, type, tier, 'kin', color).key;
            keys++;
            const src = window.scene.textures.get(key).getSourceImage();
            const y = 10 + row * (32 * scale + 26) + (32 - src.height) * scale;
            c.drawImage(src, x, y, src.width * scale, src.height * scale);
            c.fillStyle = '#fff';
            c.font = '13px sans-serif';
            c.fillText(`${type} · ${tier}`, x + 2, 10 + row * (32 * scale + 26) + 32 * scale + 16);
            const t = document.createElement('canvas');
            t.width = src.width; t.height = src.height;
            const tc = t.getContext('2d');
            tc.drawImage(src, 0, 0);
            const d = tc.getImageData(0, 0, src.width, src.height).data;
            let solid = 0, edge = 0, at = '';
            for (let yy = 0; yy < src.height; yy++) for (let xx = 0; xx < src.width; xx++) {
              if (d[(yy * src.width + xx) * 4 + 3] < 200) continue;
              solid++;
              if (xx === 0 || yy === 0 || xx === src.width - 1 || yy === src.height - 1) { edge++; at ||= `${xx},${yy}`; }
            }
            if (solid < 60) problems.push(`${type}/${tier}/${color}: pusta tekstura (${solid})`);
            if (edge) problems.push(`${type}/${tier}/${color}: rysunek dotyka krawędzi (${edge} px, np. ${at} z ${src.width}×${src.height})`);
            x += 34 * scale + 6;
          }
          x += 14;
        }
      });
      // skład Wyrębu (etapy 1–4) i drwal przy pniaku (dwie klatki) w ostatnim rzędzie
      const extras = [1, 2, 3, 4].map((stage) => [`sągi · ${stage}`, art.ensureWoodpileTexture(window.scene, stage)])
        .concat([[`drwal`, art.ensureWoodmanTexture(window.scene, false)], [`drwal · cios`, art.ensureWoodmanTexture(window.scene, true)]]);
      let ex = 10;
      const ey = 10 + colors.length * (32 * scale + 26);
      for (const [label, key] of extras) {
        keys++;
        const src = window.scene.textures.get(key).getSourceImage();
        c.drawImage(src, ex, ey + (32 - src.height) * scale, src.width * scale, src.height * scale);
        c.fillStyle = '#fff';
        c.fillText(label, ex + 2, ey + 32 * scale + 16);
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
        if (edge) problems.push(`${label}: rysunek dotyka krawędzi (${edge} px)`);
        ex += src.width * scale + 24;
      }
      // barwa właściciela: różne tekstury dla dwóch graczy
      const a = art.ensureWorkTexture(window.scene, 'farm', 2, 'kin', colors[0]).key, b = art.ensureWorkTexture(window.scene, 'farm', 2, 'kin', colors[1]).key;
      if (a === b) problems.push('ta sama tekstura dla dwóch barw');
      return { url: cv.toDataURL('image/png'), problems, keys };
    });
    await writeFile(resolve(out, 'atlas-zaklady.png'), Buffer.from(result.url.split(',')[1], 'base64'));
    shots.push('atlas-zaklady');
    checks.atlas = result.keys;
    if (result.problems.length) { failed = true; console.error(result.problems.join('\n')); }
  }

  // --- 2. Mapa: dzielnica „Zakłady osad Ludzi” z Przeglądu świata z bliska, normalnie i z oddali
  if (want('mapa')) {
    await page.locator('[data-act="showcase"]').click();await page.locator('[data-act="showcase-exhibition"]').click();
    await page.waitForFunction(() => window.game?.state?.showcase);
    await page.locator('[data-showcase-district]').selectOption('works');
    await page.waitForTimeout(900);
    await shot('przeglad-dzielnica');
    step('eksponaty');
    const items = await limit(page.evaluate(() => window.game.state.showcase.items.filter((i) => i.district === 'works' && i.category === 'building').map((i) => ({ name: i.name, x: i.x, y: i.y, id: i.entityId }))), 60000, 'eksponaty');
    assert.ok(items.length >= 13, `eksponaty zakładów: ${items.length}`);
    for(const [prefix,shotName] of [['Folwark','mapa-pola-zblizenie'],['Ciesielnia','mapa-wyreby-zblizenie'],['Destylarnia','mapa-skraplacze-zblizenie']]){
      const item=items.find(i=>i.name.startsWith(prefix));assert.ok(item,prefix);await view(item.x,item.y,2.5);await shot(shotName);
    }
    const bounds=await page.evaluate(()=>window.game.state.showcase.items.find(i=>i.id==='works').bounds);
    await view(bounds.x+bounds.w/2,bounds.y+bounds.h/2,1);await shot('mapa-normalnie');
    await view(bounds.x+bounds.w/2,bounds.y+bounds.h/2,.5);await shot('mapa-oddalenie');
    // panel zakładu z Przeglądu: poziom, sposób pracy i rozbudowa
    const folwark = items.find((i) => i.name.startsWith('Folwark'));
    await page.evaluate((id) => window.game.select({ building: id }), folwark.id);
    await page.waitForTimeout(500);
    const panel = await page.locator('#ui .sel').innerText();
    assert.match(panel, /Folwark/);
    assert.match(panel, /Łany/);
    assert.match(panel, /Najwyższy poziom/);
    checks.showcasePanel = true;
    await shot('przeglad-panel-folwark');
    const zagroda = items.find((i) => i.name.startsWith('Zagroda'));
    await page.evaluate((id) => window.game.select({ building: id }), zagroda.id);
    await page.waitForTimeout(500);
    const panel2 = await page.locator('#ui .sel').innerText();
    assert.match(panel2, /Rozbudowa → Folwark/);
    assert.match(panel2, /Spichlerz/);
    await shot('przeglad-panel-zagroda');
    // próba w Przeglądzie: rozbudowa z panelu kończy się w Teście działania jak w partii
    await page.locator('#ui [data-act="work-upgrade"]').click();
    assert.equal(await page.evaluate((id) => window.game.state.buildings.find((b) => b.id === id).upgrade?.tier, zagroda.id), 3);
    await page.locator('[data-showcase="simulate"]').click();
    await page.evaluate(() => window.game.setSpeed(4));
    await page.waitForFunction((id) => window.game.state.buildings.find((b) => b.id === id)?.tier === 3, zagroda.id, { timeout: 90000 });
    await page.locator('[data-showcase="inspect"]').click();
    await view(zagroda.x, zagroda.y, 2.5);
    await shot('przeglad-proba-folwark');
    checks.showcaseTrial = true;
  }

  // --- 3. Zwykła gra z menu: pełne miejsca, blokada przed budową, rozbudowa z panelu, rusztowania, zapis, zniszczenie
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
    const clickTile = async (t) => {
      await page.evaluate((t) => { window.scene.cameras.main.setZoom(1.5).centerOn((t.x + 0.5) * 32, (t.y + 0.5) * 32); }, t);
      await page.waitForTimeout(600);
      const pos = await page.evaluate((t) => { const p = window.scene.worldToScreen(t.x + 0.5, t.y + 0.5); const r = document.querySelector('#game canvas').getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; }, t);
      await page.mouse.click(pos.x, pos.y);
      await page.waitForTimeout(400);
    };
    /** pole, na którym budowla o danym rodzaju daje dokładnie ten błąd (null: dowolne poprawne pole) */
    const spotFor = (type, near, expect = null) => page.evaluate(async ({ type, near, expect }) => {
      const { placementError } = await import('/src/sim/build.ts');
      const s = window.game.state;
      for (let r = 1; r <= 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = near.x + dx, y = near.y + dy;
        const err = placementError(s, 0, type, x, y);
        if (expect === null ? !err : err?.startsWith(expect)) return { x, y };
      }
      return null;
    }, { type, near, expect });
    step('nowa gra');
    await boot();
    await page.click('#ui [data-act=new]');
    await page.click('#ui [data-act=start]');
    await page.waitForFunction(() => window.game.state && window.game.state.time > 0.5, null, { timeout: 60000 });
    const cap = await page.evaluate(() => {
      const s = window.game.state;
      window.game.setSpeed(0);
      s.factions[0].res = { food: 600, mat: 900, ess: 300 };
      s.tide.calmUntil = s.time + 3600;
      const st = s.settlements.find((x) => x.faction === 0 && x.isCapital);
      st.pop = 16;
      return { x: st.x, y: st.y, id: st.id, works: s.flags.works };
    });
    assert.equal(cap.works, 1, 'nowy świat ma zasady zakładów');
    for (const type of ['condenser', 'farm']) {
      const spot = await spotFor(type, cap);
      assert.ok(spot, `miejsce na ${type}`);
      await page.click(`#ui [data-act=build][data-id=${type}]`);
      await clickTile(spot);
      assert.ok(await page.evaluate(({ type, spot }) => window.game.state.buildings.some((b) => b.type === type && b.x === spot.x && b.y === spot.y), { type, spot }), `postawiono ${type}`);
    }
    const plots = await page.evaluate(async (id) => { const w = await import('/src/sim/works.ts'); const s = window.game.state; const st = s.settlements.find((x) => x.id === id); return [w.plotsUsed(s, st), w.workPlots(st)]; }, cap.id);
    assert.deepEqual(plots, [4, 4]);
    // piąty zakład: dymek i komunikat mówią, dlaczego nie, zanim cokolwiek zapłacimy
    const blocked = await spotFor('farm', cap, 'Brak miejsca na zakład');
    assert.ok(blocked, 'pole zablokowane tylko przez miejsca zakładów');
    const before = await page.evaluate(() => window.game.state.factions[0].res.mat);
    await page.click('#ui [data-act=build][data-id=farm]');
    await clickTile(blocked);
    await page.locator('.toasts .toast').filter({ hasText: 'Brak miejsca na zakład (4/4)' }).first().waitFor({ timeout: 5000 });
    assert.equal(await page.evaluate(() => window.game.state.factions[0].res.mat), before, 'blokada nic nie kosztuje');
    await page.evaluate(() => window.game.setMode({ kind: 'select' }));
    checks.plotBlockToast = true;
    await advance(18);
    await page.evaluate((id) => window.game.select({ settlement: id }), cap.id);
    await page.waitForTimeout(500);
    const panel = await page.locator('#ui .sel').innerText();
    assert.match(panel, /Zakłady\s*4\/4/);
    assert.match(panel, /Wszystkie miejsca zajęte/);
    await shot('gra-osada-pelne-miejsca');
    // karta zakładu prowadzi do jego panelu; rozbudowa z przycisku, z kosztem i efektem przed kliknięciem
    const farmId = await page.evaluate((id) => window.game.state.buildings.find((b) => b.settlementId === id && b.type === 'farm' && b.progress >= 1).id, cap.id);
    await page.locator(`#ui [data-act="work-select"][data-id="${farmId}"]`).click();
    await page.waitForTimeout(400);
    const farmPanel = await page.locator('#ui .sel').innerText();
    assert.match(farmPanel, /Rozbudowa → Zagroda/);
    assert.ok(await page.locator('#ui .sel .cost [aria-label="40 materiałów"]').count() > 0, 'koszt rozbudowy: 40 materiałów');
    assert.match(farmPanel, /3 robotników zamiast 2/);
    const mat = await page.evaluate(() => window.game.state.factions[0].res.mat);
    await page.locator('#ui [data-act="work-upgrade"]').click();
    await page.waitForTimeout(300);
    const raising = await page.evaluate((id) => ({ u: window.game.state.buildings.find((b) => b.id === id).upgrade, mat: window.game.state.factions[0].res.mat }), farmId);
    assert.equal(raising.u?.tier, 2);
    assert.equal(mat - raising.mat, 40);
    const fp = await page.evaluate((id) => { const b = window.game.state.buildings.find((x) => x.id === id); return { x: b.x, y: b.y }; }, farmId);
    await view(fp.x, fp.y, 2.5);
    assert.ok(await page.evaluate((id) => !!window.scene.views.get(id)?.scaffold, farmId), 'rusztowanie na mapie');
    await shot('gra-rozbudowa-w-toku');
    await advance(21);
    assert.equal(await page.evaluate((id) => window.game.state.buildings.find((b) => b.id === id).tier, farmId), 2);
    await view(fp.x, fp.y, 2.5);
    assert.ok(await page.evaluate((id) => window.scene.views.get(id)?.key.includes('farm_t2') && window.scene.views.get(id).sprite.visible, farmId), 'bryła Zagrody');
    await page.evaluate((id) => window.game.select({ building: id }), farmId);
    await page.waitForTimeout(400);
    assert.match(await page.locator('#ui .sel').innerText(), /Zagroda[\s\S]*Rozbudowa → Folwark[\s\S]*Spichlerz/);
    await shot('gra-zagroda');
    await view(fp.x, fp.y, 0.75); await shot('gra-zagroda-oddalenie');
    checks.uiUpgrade = true;
    // zapis i wczytanie zachowują poziom zakładu i jego bryłę
    const saved = await page.evaluate(async (id) => {
      const { saveGame, loadGame } = await import('/src/sim/save.ts');
      saveGame(window.game.state, '3');
      const back = loadGame('3');
      window.game.start(back);
      window.game.setSpeed(0);
      return back.buildings.find((b) => b.id === id)?.tier;
    }, farmId);
    assert.equal(saved, 2);
    await view(fp.x, fp.y, 2);
    assert.ok(await page.evaluate((id) => window.scene.views.get(id)?.key.includes('farm_t2'), farmId));
    checks.saveLoad = true;
    // zniszczenie rozbudowanego zakładu zwalnia miejsce; nic nie wraca
    const after = await page.evaluate(async ({ id, st }) => {
      const { damage } = await import('/src/sim/units.ts');
      const w = await import('/src/sim/works.ts');
      const s = window.game.state;
      const res = { ...s.factions[0].res };
      damage(s, null, 4, s.buildings.find((b) => b.id === id), 1e6);
      const town = s.settlements.find((x) => x.id === st);
      return { gone: !s.buildings.some((b) => b.id === id), plots: w.plotsUsed(s, town), res: JSON.stringify(res) === JSON.stringify(s.factions[0].res) };
    }, { id: farmId, st: cap.id });
    assert.deepEqual(after, { gone: true, plots: 3, res: true });
    await page.evaluate((id) => window.game.select({ settlement: id }), cap.id);
    await page.waitForTimeout(500);
    assert.match(await page.locator('#ui .sel').innerText(), /Zakłady\s*3\/4[\s\S]*Wolne miejsce/);
    await view(fp.x, fp.y, 2); await shot('gra-po-zniszczeniu');
    checks.destroyed = true;
  }

  // --- 4. Multiplayer: dwa klienty, rozbudowa z panelu przez serwer, prywatny widok rywala, przejęcie, restart hosta
  if (want('mp')) {
    step('multiplayer');
    // gra jednoosobowa z poprzednich kroków nie zajmuje już procesora przeglądarki
    await page.goto('about:blank');
    const open = async () => {
      const c = await browser.newContext({ viewport: { width: 1280, height: 850 } });
      const p = await c.newPage();
      p.setDefaultTimeout(20000);
      p.on('pageerror', (e) => errors.push(e.message));
      await p.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await p.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 120000 });
      await p.evaluate(async () => { window.worksNetwork = (await import('/src/net/client.ts')).network; });
      return p;
    };
    const a = await open(), b = await open();
    await a.evaluate(() => window.worksNetwork.create('Zakłady A', 2, 5, 0.85));
    await a.waitForFunction(() => window.worksNetwork.lobby?.seats.length === 1);
    const credential = await a.evaluate(() => ({ id: window.worksNetwork.lobby.id, token: window.worksNetwork.inviteUrl.split('.').at(-1) }));
    await b.evaluate((c) => { window.worksNetwork.connect(c, 'Zakłady B'); }, credential);
    await b.waitForFunction(() => window.worksNetwork.lobby?.seats.length === 2);
    for (const p of [a, b]) await p.evaluate(() => { window.worksNetwork.send('ready', { ready: true }); });
    await a.waitForFunction(() => window.worksNetwork.lobby.seats.every((s) => s.ready));
    await a.evaluate(() => { window.worksNetwork.send('start'); });
    for (const p of [a, b]) await p.waitForFunction(() => window.game.state?.network);
    const lobby = host.lobbies.get(credential.id);
    lobby.manualPause = false;
    lobby.speed = 1;
    const f = worksFixture();
    lobby.state = f.s;
    for (const seat of lobby.seats) seat.memory = null;
    host.broadcast(lobby, [], true);
    for (const p of [a, b]) await p.waitForFunction((id) => window.game.state?.buildings.some((x) => x.id === id), f.farmA.id);
    assert.equal(await a.evaluate(() => window.game.state.flags.works), 1);
    // A: panel własnego zakładu i rozbudowa przyciskiem
    await a.evaluate((id) => window.game.select({ building: id }), f.farmA.id);
    await a.locator('#ui [data-act="work-upgrade"]').click();
    await a.waitForFunction((id) => window.game.state.buildings.find((x) => x.id === id)?.upgrade, f.farmA.id);
    assert.equal(lobby.state.buildings.find((x) => x.id === f.farmA.id).upgrade.tier, 2);
    // B widzi rusztowania przez zwiadowcę, ale nie obsadę; cudzego zakładu nie rozbuduje
    await b.waitForFunction((id) => window.game.state.buildings.find((x) => x.id === id)?.upgrade, f.farmA.id);
    assert.equal(await b.evaluate((id) => window.game.state.buildings.find((x) => x.id === id).workers, f.farmA.id), 0);
    await b.evaluate((id) => { window.worksNetwork.command({ kind: 'upgradeWork', id }); }, f.farmA.id);
    await b.waitForFunction(() => document.body.textContent.includes('Nieprawidłowy cel rozkazu'));
    assert.equal(lobby.state.buildings.find((x) => x.id === f.farmA.id).upgrade.tier, 2, 'cudze polecenie nic nie zmienia');
    await a.screenshot({ path: resolve(out, 'mp-a-rozbudowa.png') });
    await b.evaluate((p) => { window.scene.cameras.main.setZoom(2).centerOn((p.x + 0.5) * 32, (p.y + 0.5) * 32); }, f.farmA);
    await b.waitForTimeout(700);
    await b.screenshot({ path: resolve(out, 'mp-b-widzi-rusztowania.png') });
    for (let k = 0; k < 220; k++) { tick(lobby.state); fxQueue.length = 0; }
    prime(lobby.state);
    host.broadcast(lobby, [], true);
    for (const p of [a, b]) await p.waitForFunction((id) => window.game.state.buildings.find((x) => x.id === id)?.tier === 2, f.farmA.id);
    // B nie dostaje pamięci o rozbudowie poza polem widzenia: zwiadowca odchodzi, A zaczyna Folwark
    lobby.state.units = lobby.state.units.filter((u) => u.id !== f.scoutB.id);
    prime(lobby.state);
    const stA = lobby.state.settlements.find((x) => x.id === f.townA.id);
    stA.level = 2; stA.spec = 'granary';
    host.broadcast(lobby, [], true);
    await a.evaluate((id) => window.game.select({ building: id }), f.farmA.id);
    await a.locator('#ui [data-act="work-upgrade"]').click();
    await a.waitForFunction((id) => window.game.state.buildings.find((x) => x.id === id)?.upgrade?.tier === 3, f.farmA.id);
    await b.waitForTimeout(800);
    assert.equal(await b.evaluate((id) => window.game.state.buildings.find((x) => x.id === id)?.upgrade, f.farmA.id), undefined, 'ukryta rozbudowa nie trafia do rywala');
    checks.multiplayerUpgrade = { throughServer: true, rivalSeesScaffold: true, rivalNoWorkers: true, foreignRejected: true, hiddenNotLeaked: true };
    // przejęcie osady: B dostaje Zagrodę we własnej barwie, rusztowania Folwarku przepadają
    captureSettlement(lobby.state, stA, 4);
    prime(lobby.state);
    host.broadcast(lobby, [], true);
    await b.waitForFunction((id) => { const x = window.game.state.buildings.find((q) => q.id === id); return x && x.faction === 0 && x.tier === 2 && !x.upgrade; }, f.farmA.id);
    await b.evaluate((p) => { window.scene.cameras.main.setZoom(2).centerOn((p.x + 0.5) * 32, (p.y + 0.5) * 32); }, f.farmA);
    await b.waitForTimeout(900);
    assert.ok(await b.evaluate((id) => window.scene.views.get(id)?.key.includes('farm_t2'), f.farmA.id), 'Zagroda w barwie nowego właściciela');
    await b.evaluate((id) => window.game.select({ building: id }), f.farmA.id);
    await b.waitForTimeout(400);
    assert.match(await b.locator('#ui .sel').innerText(), /Zagroda/);
    await b.screenshot({ path: resolve(out, 'mp-b-przejeta-zagroda.png') });
    assert.equal(await a.evaluate((id) => window.game.state.buildings.find((x) => x.id === id)?.faction === 0, f.farmA.id), false, 'A nie ma już zakładu');
    checks.capture = true;
    // restart hosta: poziom i trwające rozbudowy wracają z zapisu sesji
    const busy = lobby.state.buildings.find((x) => x.id === f.farmB.id);
    lobby.state.factions[4].res.mat = 500;
    const { upgradeWork } = await import('../src/sim/works.ts');
    assert.ok(upgradeWork(lobby.state, busy));
    await host.persist(lobby);
    await a.close(); await b.close(); await host.close();
    const savedState = JSON.parse(await readFile(resolve(dataDir, lobby.id + '.json'), 'utf8')).lobby.state;
    host = await createHost({ port: 0, dataDir, root });
    const restored = host.lobbies.get(lobby.id)?.state;
    assert.ok(restored);
    const works = (s) => s.buildings.filter((x) => x.tier || x.upgrade).map((x) => ({ id: x.id, f: x.faction, tier: x.tier, upgrade: x.upgrade }));
    assert.deepEqual(works(restored), works(savedState));
    assert.equal(restored.flags.works, 1);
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
await writeFile(resolve(out, 'verify-works.json'), JSON.stringify({ when: new Date().toISOString(), shots, checks, errors, failed }, null, 2) + '\n');
console.log(failed ? 'Kontrola zakładów: BŁĘDY' : `Kontrola zakładów: poprawna (${shots.length} zrzutów)`, JSON.stringify(checks));
process.exitCode = failed ? 1 : 0;
