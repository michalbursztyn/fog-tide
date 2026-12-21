// Rzeczywisty renderer i interfejs wszystkich kultur: odkrycia, szkolenie, ikony i tereny.
// npm run verify:factions (CHROMIUM_PATH wskazuje lokalny Chrome).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'test-results/frakcje');
await mkdir(out, { recursive: true });
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5232, strictPort: true, open: false } });
let browser;
const errors = [], checked = [];
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://127.0.0.1:5232');
  await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 60000 });
  for (const culture of ['kin', 'spore', 'glass']) {
    const expected = await page.evaluate(async (culture) => {
      const { createWorld } = await import('/src/sim/mapgen.ts');
      const { createSettlement, makeBuilding, spawnUnit } = await import('/src/sim/build.ts');
      const { derived, garrisonMax, rebuildIndex } = await import('/src/sim/world.ts');
      const { prime } = await import('/src/sim/sim.ts');
      const { FACTIONS } = await import('/src/content/factions.ts');
      const { DISCOVERIES } = await import('/src/content/discoveries.ts');
      const { UNITS } = await import('/src/content/units.ts');
      const s = createWorld(4242, 0.85, { names: [FACTIONS[culture].name, 'Rywal'], aiCount: 0, legacyCultures: [culture, 'kin'] });
      s.map.terrain.fill(2); s.map.elev.fill(0.8); s.map.creep.fill(-1); s.map.cut.fill(0);
      s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = []; s.time = 420;
      delete s.flags.retiredRites; // ta kontrola dotyczy rytuałów dawnych światów (UI-04)
      for (const f of s.factions) f.res = { food: 900, mat: 900, ess: 900 };
      const st = createSettlement(s, 0, 40, 40, true); st.level = 2; st.spec = 'granary'; st.pop = 28;
      createSettlement(s, 4, 90, 40, true);
      s.buildings.push(makeBuilding(s, 'barracks', 0, st.id, 41, 39, 1));
      s.buildings.push(makeBuilding(s, 'shrine', 0, st.id, 39, 39, 1));
      s.buildings.push(makeBuilding(s, 'huts', 0, st.id, 39, 41, 1));
      for (const [x, y] of [[38, 39], [38, 41], [40, 38]]) s.buildings.push(makeBuilding(s, 'huts', 0, st.id, x, y, 1));
      s.buildings.push(makeBuilding(s, 'lumber', 0, st.id, 42, 42, 1));
      s.buildings.push(makeBuilding(s, 'farm', 0, st.id, 41, 42, 1));
      for (let y = 40; y <= 44; y++) for (let x = 40; x <= 44; x++) s.map.terrain[y * s.map.w + x] = culture === 'spore' ? 3 : culture === 'glass' ? 6 : 2;
      const research = Object.values(DISCOVERIES).filter((d) => !d.hidden && !d.relic && (!d.cultures || d.cultures.includes(culture)));
      s.factions[0].discoveries = research.map((d) => d.id);
      FACTIONS[culture].trainable.forEach((type, i) => spawnUnit(s, type, 0, 36.5 + (i % 5) * 1.6, 45.5 + Math.floor(i / 5) * 1.6));
      delete s.multiplayer;
      prime(s); rebuildIndex(s); st.garrison = garrisonMax(s, st); s.map.explored.fill(1); derived(s).visible.fill(1); derived(s).visionVersion++;
      window.game.start(s); window.game.setSpeed(0); window.game.select({ settlement: st.id });
      window.scene.cameras.main.setZoom(1.7).centerOn(40 * 32, 42 * 32);
      return { units: FACTIONS[culture].trainable, discoveries: research.length, hero: FACTIONS[culture].trainable.find((id) => UNITS[id].hero) };
    }, culture);
    await page.waitForFunction((n) => document.querySelectorAll('.unitbtn').length === n, expected.units.length);
    const types = await page.locator('.unitbtn').evaluateAll((buttons) => buttons.map((b) => b.dataset.id));
    // panel osady stawia najpierw jednostki dostępne, zablokowane niżej: porównujemy zestaw, nie kolejność
    assert.deepEqual([...types].sort(), [...expected.units].sort());
    assert.ok(await page.locator('.unitbtn img').evaluateAll((images) => images.every((img) => img.complete && img.naturalWidth > 0)), `${culture}: ikony`);
    if (culture === 'spore') await page.locator('[data-act="train"][data-id="rootguard"]').scrollIntoViewIfNeeded();
    await page.mouse.move(900, 60);
    await page.screenshot({ path: resolve(out, `${culture}-osada.png`) });
    await page.locator('[data-tipfn="build:farm"]').hover();
    await page.waitForSelector('.tipbox.on');
    const farmTip = await page.locator('.tipbox').innerText();
    if (culture === 'glass') assert.ok(farmTip.includes('Szkliwo'), farmTip);
    if (culture === 'spore') assert.ok(farmTip.includes('Bór') && farmTip.includes('Symbiozie'), farmTip);
    await page.locator('[data-tipfn="build:lumber"]').hover();
    const lumberTip = await page.locator('.tipbox').innerText();
    if (culture === 'glass') assert.ok(lumberTip.includes('Szkliwo') && lumberTip.includes('70%'), lumberTip);
    await page.locator('[data-act="discoveries"]').click();
    await page.waitForSelector('.rites-title');
    assert.equal(await page.locator('.disc-domain.legacy .rite').count(), 5);
    const text = await page.locator('.modal').innerText();
    if (culture === 'spore') assert.ok(text.includes('Cierniowe Strzępki') && text.includes('Symbioza') && !text.includes('Obróbka Szkliwa'));
    if (culture === 'glass') assert.ok(text.includes('Obróbka Szkliwa') && !text.includes('Symbioza'));
    if (culture === 'kin') assert.ok(text.includes('Medycyna polowa') && !text.includes('Cierniowe Strzępki'));
    await page.screenshot({ path: resolve(out, `${culture}-odkrycia.png`) });
    await page.locator('[data-act="close"]').first().click();
    checked.push({ culture, units: types.length, visibleDiscoveries: expected.discoveries, rituals: 5, hero: expected.hero, farmTerrainMatches: true, icons: true });
  }
  assert.deepEqual(errors, []);
  await writeFile(resolve(out, 'browser-verification.json'), JSON.stringify({ ok: true, checked, errors }, null, 2) + '\n');
  console.log(JSON.stringify({ ok: true, checked, errors }));
} finally { await browser?.close(); await server.close(); }
