// Compare the exact pre-change renderer with the current art in real Canvas/Phaser.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '..');
const option = (key, fallback) => process.argv.find(a => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
const baseline = option('base', '718e25a00c4b940845971780a8c9871f8a640d53');
const out = resolve(root, option('out', 'test-results/mountain-art'));
const port = Number(option('port', '5309'));
const { chromium } = createRequire(import.meta.url)('playwright-core');
await mkdir(out, { recursive: true });
const oldTerrain = execFileSync('git', ['show', `${baseline}:src/render/terrainArt.ts`], { cwd: root, encoding: 'utf8' })
  .replaceAll("from '../sim/", "from '/src/sim/")
  .replaceAll("from '../content/", "from '/src/content/")
  .replaceAll("from './", "from '/src/render/");
const baseUrl = '/' + resolve(out, 'baseline-terrain.ts').slice(root.length + 1).replaceAll('\\', '/');
for (const name of ['uplandArt', 'homelandTerrainArt']) {
  const source = execFileSync('git', ['show', `${baseline}:src/render/${name}.ts`], { cwd: root, encoding: 'utf8' })
    .replaceAll("from '../sim/", "from '/src/sim/").replaceAll("from '../content/", "from '/src/content/")
    .replaceAll("from './", "from '/src/render/");
  await writeFile(resolve(out, `baseline-${name}.ts`), source);
}
await writeFile(resolve(out, 'baseline-terrain.ts'), oldTerrain
  .replace("from '/src/render/uplandArt'", "from './baseline-uplandArt'")
  .replace("from '/src/render/homelandTerrainArt'", "from './baseline-homelandTerrainArt'"));
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: false } });
let browser;
const errors = [], checks = {};
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.scene?.textures.exists('shadow'));
  checks.fixture = await page.evaluate(async () => {
    const { createWorld } = await import('/src/sim/mapgen.ts');
    const { derived } = await import('/src/sim/world.ts');
    const { T } = await import('/src/content/terrain.ts');
    const s = createWorld(777, .85), { map } = s;
    let best = { score: -1, x: 0, y: 0 };
    for (let y = 10; y < map.h - 10; y++) for (let x = 10; x < map.w - 10; x++) {
      if (map.terrain[y * map.w + x] !== T.MOUNT || map.habitat?.[y * map.w + x] > 0) continue;
      let score = 0;
      for (let dy = -5; dy <= 5; dy++) for (let dx = -7; dx <= 7; dx++) {
        const i = (y + dy) * map.w + x + dx;
        if (map.terrain[i] === T.MOUNT && !(map.habitat?.[i] > 0)) score++;
      }
      if (score > best.score) best = { score, x, y };
    }
    s.sites = []; s.events = []; s.settlements = []; s.buildings = []; s.creatures = [];
    s.units = s.units.filter(u => u.faction === 0).slice(0, 3);
    const ground = [];
    for (let dy = -4; dy <= 5; dy++) for (let dx = -6; dx <= 6; dx++) {
      const x = best.x + dx, y = best.y + dy, t = map.terrain[y * map.w + x];
      if (t !== T.MOUNT && t !== T.DEEP) ground.push({ x, y });
    }
    s.units.forEach((u, i) => { const p = ground[Math.floor(ground.length * (i + 1) / 4)]; u.x = p.x + .5; u.y = p.y + .5; u.path = []; u.order = null; });
    map.explored.fill(1); derived(s).visible.fill(1);
    window.game.start(s); window.game.setSpeed(0);
    for (const key of ['fog', 'terr', 'mist', 'silt', 'town']) window.scene.layers.overlays[key]?.img.setVisible(false);
    window.scene.cameras.main.centerOn((best.x + .5) * 32, (best.y + .5) * 32);
    return { seed: s.seed, center: [best.x, best.y], mountainTilesInView: best.score, units: s.units.map(u => ({ x: u.x, y: u.y })) };
  });
  await page.addStyleTag({ content: '#ui,.network-bar,.network-overlay {display:none !important}' });
  await page.waitForTimeout(300);
  for (const version of ['before', 'after']) {
    await page.evaluate(async ({ version, baseUrl }) => {
      const { paintTerrain } = await import(version === 'before' ? baseUrl : '/src/render/terrainArt.ts');
      const ground = window.scene.layers.overlays.ground;
      paintTerrain(ground.tex.getContext(), window.game.state.map, window.game.state.seed); ground.tex.refresh();
    }, { version, baseUrl });
    for (const [name, zoom] of [['overview', 1.4], ['detail', 2.6]]) {
      await page.evaluate(z => window.scene.cameras.main.setZoom(z), zoom);
      await page.waitForTimeout(150);
      await page.screenshot({ path: resolve(out, `${version}-${name}.png`) });
    }
  }
  checks.raster = await page.evaluate(async baseUrl => {
    const current = await import('/src/render/terrainArt.ts'), old = await import(baseUrl);
    const { T } = await import('/src/content/terrain.ts');
    const w = 49, h = 35, seed = 777;
    const map = { w, h,
      terrain: Array.from({ length: w * h }, (_, i) => i % w === 16 || Math.floor(i / w) === 16 ? T.MEADOW : T.MOUNT),
      elev: Array.from({ length: w * h }, (_, i) => .65 + (i % 11) / 40),
      habitat: Array.from({ length: w * h }, (_, i) => Math.floor(i % w / 10) - 1),
    };
    const snapshot = JSON.stringify(map);
    const make = (width = w * 16, height = h * 16) => { const c = document.createElement('canvas'); c.width = width; c.height = height; return c; };
    // Read a copy. Repeated getImageData on the live surface makes Chrome switch
    // GPU/CPU blending precision midway through an incremental comparison.
    const bytes = c => {
      const copy=make(c.width,c.height),read=copy.getContext('2d',{willReadFrequently:true});
      read.drawImage(c,0,0);return read.getImageData(0,0,c.width,c.height).data;
    };
    const mismatch = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
    const full = make(), ctx = full.getContext('2d');
    current.paintTerrain(ctx, map, seed); const expected = bytes(full);
    const chunks = side => {
      const tiled = make(), tc = tiled.getContext('2d'), regions = [];
      for (let y = 0; y < h; y += side) for (let x = 0; x < w; x += side)
        regions.push({ x0: x, y0: y, x1: Math.min(w, x + side), y1: Math.min(h, y + side) });
      for (const r of regions.reverse()) {
        const local = make((r.x1 - r.x0) * 16, (r.y1 - r.y0) * 16);
        current.paintTerrain(local.getContext('2d'), map, seed, r, r.x0 * 16, r.y0 * 16);
        tc.drawImage(local, r.x0 * 16, r.y0 * 16);
      }
      return mismatch(expected, bytes(tiled));
    };
    const chunks16 = chunks(16), chunks8 = chunks(8);
    const fallback = make(), fc = fallback.getContext('2d');
    const proxy = new Proxy(fc, {
      get: (target, key) => key === 'drawImage' ? undefined : typeof target[key] === 'function' ? target[key].bind(target) : target[key],
      set: (target, key, value) => { target[key] = value; return true; },
    });
    current.paintTerrain(proxy, map, seed);
    const fallbackMismatch = mismatch(expected, bytes(fallback));
    const repeated = make(); current.paintTerrain(repeated.getContext('2d'), map, seed);
    const repeatMismatch = mismatch(expected, bytes(repeated));
    const stateUnchanged = JSON.stringify(map) === snapshot;
    const changed = [15 * w + 15, 15 * w + 16, 16 * w + 15, 16 * w + 16, 0, w * h - 1];
    const incremental = [];
    for (const t of [T.DEEP, T.MEADOW, T.MOUNT]) {
      for (const i of changed) { map.terrain[i] = t; map.elev[i] = t === T.DEEP ? .2 : .85; map.habitat[i] = t === T.MOUNT ? 4 : -1; }
      for (const r of current.dirtyTerrainRegions(changed, w, h)) current.paintTerrain(ctx, map, seed, r);
      const fresh = make(); current.paintTerrain(fresh.getContext('2d'), map, seed);
      const actual=bytes(full),wanted=bytes(fresh),bounds={x0:Infinity,y0:Infinity,x1:-1,y1:-1};
      for(let i=0;i<actual.length;i+=4)if(actual[i]!==wanted[i]||actual[i+1]!==wanted[i+1]||actual[i+2]!==wanted[i+2]){
        const x=i/4%(w*16),y=Math.floor(i/4/(w*16));bounds.x0=Math.min(bounds.x0,x);bounds.x1=Math.max(bounds.x1,x);bounds.y0=Math.min(bounds.y0,y);bounds.y1=Math.max(bounds.y1,y);
      }
      incremental.push({ terrain: t, mismatch: mismatch(actual,wanted),bounds });
    }
    // Prove that the rest of the game's terrain and homeland art stayed exact.
    const other = [T.DEEP, T.LOW, T.MEADOW, T.FOREST, T.HILLS, T.GLASS];
    const unchanged = [];
    for (const habitat of [-1, 1, 2, 3, 4]) {
      const m = { ...map, terrain: Array.from({ length: w * h }, (_, i) => other[Math.floor(i % w / 8) % other.length]), habitat: Array(w * h).fill(habitat) };
      old.paintTerrain(ctx, m, seed); const before = bytes(full);
      current.paintTerrain(ctx, m, seed); unchanged.push({ habitat, mismatch: mismatch(before, bytes(full)) });
    }
    const times = { before: [], after: [] }, local = make(256, 256), lc = local.getContext('2d');
    const region = { x0: 16, y0: 16, x1: 32, y1: 32 };
    for (let i = 0; i < 7; i++) for (const version of i % 2 ? ['after', 'before'] : ['before', 'after']) {
      const start = performance.now(); (version === 'before' ? old : current).paintTerrain(lc, map, seed, region, 256, 256);
      times[version].push(performance.now() - start);
    }
    const median = a => [...a].sort((a, b) => a - b)[Math.floor(a.length / 2)];
    return { chunks16, chunks8, fallbackMismatch, repeatMismatch, stateUnchanged, incremental, unchanged,
      chunkMs: { before: median(times.before), after: median(times.after), samples: times } };
  }, baseUrl);
  for (const key of ['chunks16', 'chunks8', 'fallbackMismatch', 'repeatMismatch']) assert.equal(checks.raster[key], 0, key);
  for (const row of [...checks.raster.incremental, ...checks.raster.unchanged]) assert.equal(row.mismatch, 0, JSON.stringify(row));
  assert.equal(checks.raster.stateUnchanged, true);
  await page.evaluate(async () => {
    const { uplandRidge } = await import('/src/render/uplandArt.ts');
    const c = document.createElement('canvas'); c.id = 'mountain-gallery'; c.width = 720; c.height = 1512;
    c.style = 'position:absolute;left:0;top:0;z-index:99999;width:720px;height:1512px;image-rendering:pixelated';
    document.body.append(c); const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled=false;
    ctx.fillStyle = '#242e30'; ctx.fillRect(0, 0, c.width, c.height);
    const names = ['Granit', 'Łupek', 'Kotlina', 'Pogranicze', 'Grzybnia', 'Stary Bór'];
    for (let palette = 0; palette < 6; palette++) for (const [scale,size] of [1,2,4].entries()) {
      const row = palette * 3 + scale;
      for (let variant = 0; variant < 8; variant++) {
        ctx.save(); ctx.translate(variant * 90 + 45, row * 84 + 74); ctx.scale(2, 2);
        uplandRidge(ctx, 0, 0, true, size, variant, palette); ctx.restore();
      }
      ctx.fillStyle = '#d5d7c7'; ctx.font = '10px monospace'; ctx.fillText(names[palette] + ' ' + size, 4, row * 84 + 83);
    }
  });
  await page.locator('#mountain-gallery').screenshot({ path: resolve(out, 'mountain-variants.png') });
  await page.locator('#mountain-gallery').evaluate(c => c.remove());
  // A real menu entry still leads to the existing turnie sample in the workshop.
  await page.evaluate(() => { document.querySelectorAll('style').forEach(n => { if (n.textContent.includes('#ui,.network-bar')) n.remove(); }); window.game.quit(); });
  await page.locator('[data-act="showcase"]').click(); await page.locator('[data-act="showcase-exhibition"]').click();
  await page.waitForFunction(() => window.game.state?.showcase);
  await page.locator('[data-showcase-search]').fill('Turnie');
  await page.locator('.showcase-entry').filter({ has: page.locator('span', { hasText: 'Turnie' }) }).first().click();
  await page.waitForTimeout(350); await page.screenshot({ path: resolve(out, 'showcase-turnie.png') });
  checks.showcase = await page.evaluate(() => window.game.state.showcase.mode === 'inspect' && window.game.speed === 0);
  assert.equal(checks.showcase, true);
  assert.deepEqual(errors, []);
} finally {
  await writeFile(resolve(out, 'results.json'), JSON.stringify({ baseline, checks, errors }, null, 2) + '\n');
  await browser?.close(); await server.close();
}
console.log(JSON.stringify({ baseline, checks, errors }, null, 2));
