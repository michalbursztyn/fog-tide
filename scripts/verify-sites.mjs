// Miejsca mocy w rzeczywistym rendererze: władanie (krąg w kolorze właściciela), przejmowanie (pierścień
// wpływu), spór dwóch oddziałów, strzeżony Legion, zgaszona Latarnia oraz panel miejsca.
// node --import tsx scripts/verify-sites.mjs --out=<katalog>
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const arg = (key, fallback) => process.argv.find((a) => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
const root = resolve(import.meta.dirname, '..');
const port = Number(arg('port', '5237'));
const out = resolve(root, arg('out', 'test-results/miejsca'));
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }
await mkdir(out, { recursive: true });
const vite = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser;
const errors = [], shots = [];
try {
  await vite.listen();
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}`);
  await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 60000 });
  const fixture = await page.evaluate(async () => {
    const { createWorld } = await import('/src/sim/mapgen.ts');
    const { createSettlement, spawnUnit, recomputeTerritory } = await import('/src/sim/build.ts');
    const { rebuildIndex, derived } = await import('/src/sim/world.ts');
    const { prime } = await import('/src/sim/sim.ts');
    const { holdTick } = await import('/src/sim/resonance.ts');
    const { T } = await import('/src/content/terrain.ts');
    const s = createWorld(778, 0.85);
    s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = [];
    s.map.terrain.fill(T.MEADOW); s.map.elev.fill(0.8); s.map.silt.fill(0); s.map.creep.fill(-1); s.map.cut.fill(0);
    s.map.explored.fill(1);
    createSettlement(s, 0, 20, 30, true).pop = 18;
    createSettlement(s, 1, 60, 30, true).pop = 18;
    const site = (type, x, y) => { const v = { id: s.nextId++, type, x, y, visited: true, data: {}, hp: 0 }; s.sites.push(v); return v; };
    const squad = (f, type, n, x, y) => { for (let k = 0; k < n; k++) spawnUnit(s, type, f, x + 0.5 + (k % 3) * 0.7 - 0.7, y + 1.4 + Math.floor(k / 3) * 0.6); };
    const own = site('ruins', 24, 30);          // na ziemiach gracza: trzymane od początku
    const taking = site('monolith', 32, 30);    // gracz przejmuje oddziałem
    const contest = site('grove', 40, 30);      // spór: oddział gracza i rywala naraz
    const theirs = site('well', 56, 30);        // rywal trzyma na swoich ziemiach
    const legion = site('legion', 40, 40);      // strzeżony krąg
    const beacon = site('beacon', 48, 22);      // zgaszona latarnia
    beacon.data.dark = 1;
    for (const [type, n] of [['warden_of_deep', 2], ['mistbeast', 2]]) for (let k = 0; k < n; k++) {
      const u = spawnUnit(s, type, 3, 40.5 + (k ? 1.6 : -1.6), 41.5 + (type === 'mistbeast' ? 1 : 0));
      u.bound = true; u.guardX = u.x; u.guardY = u.y; u.stance = 'defensive';
    }
    recomputeTerritory(s); rebuildIndex(s); prime(s);
    squad(0, 'warden', 3, 32, 30);
    squad(0, 'warden', 2, 40, 29);
    squad(1, 'sporeling', 3, 41, 30);
    for (let k = 0; k < 9; k++) { s.time += 1; holdTick(s, 1); }
    window.game.start(s); window.game.setSpeed(0); window.game.select({ units: [] });
    derived(s).visible.fill(1); derived(s).visionVersion++;
    for (const key of ['fog', 'mist']) window.scene.layers.overlays[key]?.img.setVisible(false);
    window.siteFixture = { own: own.id, taking: taking.id, contest: contest.id, theirs: theirs.id, legion: legion.id, beacon: beacon.id };
    return Object.fromEntries(s.sites.map((x) => [x.type, x.hold]));
  });
  assert.equal(fixture.ruins.held, true);
  assert.equal(fixture.monolith.held, false);
  assert.ok(fixture.monolith.p > 0.5 && fixture.monolith.f === 0);
  assert.equal(fixture.grove.by, -2);
  assert.equal(fixture.well.f, 1);
  const view = async (x, y, zoom) => {
    await page.evaluate(({ x, y, zoom }) => window.scene.cameras.main.setZoom(zoom).centerOn(x * 32 + 16, y * 32 + 16), { x, y, zoom });
    await page.waitForTimeout(500);
  };
  const shot = async (name, clip) => { await page.screenshot({ path: resolve(out, name + '.png'), clip }); shots.push(name); };
  await view(40, 31, 0.9); await shot('miejsca-przeglad');
  await view(36, 30, 2); await shot('przejmowanie-i-spor');
  const panels = {};
  for (const key of ['own', 'taking', 'contest', 'theirs', 'legion', 'beacon']) {
    await page.evaluate((key) => window.game.select({ site: window.siteFixture[key] }), key);
    await page.waitForTimeout(250);
    panels[key] = await page.evaluate(() => document.querySelector('#panel, .panel, #side')?.innerText ?? document.body.innerText.slice(0, 600));
  }
  await page.evaluate(() => window.game.select({ site: window.siteFixture.contest }));
  await view(40, 30, 1.6); await shot('panel-sporu');
  assert.deepEqual(errors, []);
  await writeFile(resolve(out, 'verification.json'), JSON.stringify({ fixture, shots, panels, errors }, null, 2) + '\n');
  console.log(JSON.stringify({ shots, panels, errors }, null, 1));
} finally {
  await browser?.close(); await vite.close();
}
