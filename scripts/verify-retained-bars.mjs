// Porównanie prawdziwych obiektów Phasera z jawnie wskazaną kopią bazy.
// Bufory poleceń pasków muszą pozostać identyczne; liczymy usunięte przerysowania.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '..');
const arg = (key, fallback) => process.argv.find(a => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
const out = resolve(root, arg('out', 'test-results/render-retained-20261024'));
const baseline = execFileSync('git', ['rev-parse', '--verify', `${arg('base', '475d2eb')}^{commit}`], { cwd: root, encoding: 'utf8' }).trim();
await mkdir(out, { recursive: true });
const base = await mkdtemp(resolve(out, 'baseline-'));
const archive = resolve(base, 'source.tar');
execFileSync('git', ['archive', '--format=tar', '-o', archive, baseline, 'src'], { cwd: root });
execFileSync('tar', ['-xf', archive, '-C', base], { cwd: root });
const port = Number(arg('port', '5437'));
const server = await createServer({ root, logLevel: 'error', cacheDir: resolve(root, 'node_modules', `.vite-retained-${port}`), server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: false, watch: { ignored: ['**/*'] } } });
const { chromium } = createRequire(import.meta.url)('playwright-core');
let browser;
const errors = [];
await mkdir(out, { recursive: true });
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--disable-webgl', '--disable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 120000 });
  const result = await page.evaluate(async baseUrl => {
    const { WorldScene } = await import('/src/render/WorldScene.ts');
    const { WorldScene: OldScene } = await import(baseUrl + '/src/render/WorldScene.ts');
    const { game: oldGame } = await import(baseUrl + '/src/game.ts');
    const { prime: oldPrime } = await import(baseUrl + '/src/sim/sim.ts');
    const { makeBattle } = await import('/scripts/battle-fixture.ts');
    const build = await import('/src/sim/build.ts');
    const world = await import('/src/sim/world.ts');
    const sim = await import('/src/sim/sim.ts');
    const { SITES } = await import('/src/content/sites.ts');
    const mods = { ...(await import('/src/sim/mapgen.ts')), ...build, ...sim, ...(await import('/src/sim/units.ts')), world, ...(await import('/src/sim/player.ts')), ...(await import('/src/content/terrain.ts')), ...(await import('/src/content/buildings.ts')) };
    const scene = window.scene;
    const game = window.game;
    window.phaser.loop.sleep();
    const original = game.state;
    const source = makeBattle(mods, 60, 1201, { towns: 8 });
    source.map.explored.fill(1);
    source.flags.mines = source.flags.mounts = 1;
    const town = source.settlements[0];
    for (const tier of [1, 2, 3]) {
      const b = build.makeBuilding(source, 'mine', 0, town.id, 16 + tier * 3, 40, 1);
      b.tier = tier; b.workers = 2;
      source.buildings.push(b);
      source.deposits.push({ id: 9000 + tier, x: b.x, y: b.y });
    }
    const stable = build.makeBuilding(source, 'stables', 0, town.id, 18, 44, 1);
    stable.tier = 2; stable.pen = { ready: 2, prep: [], young: [20] }; source.buildings.push(stable);
    const tower = source.buildings.find(b => b.type === 'tower');
    tower.tier = 2;
    for (const [type, x] of [['ruins', 20], [Object.values(SITES).find(d => d.hostileHp)?.id, 24], ['watchtower', 28]]) {
      const hp = type === 'watchtower' ? 900 : SITES[type].hostileHp ?? 0;
      source.sites.push({ id: world.newId(source), type, x, y: 46, hp, visited: false, data: {}, ...(type === 'watchtower' ? { hold: { f: 0, p: 1, held: true, by: 0, quiet: true } } : {}) });
    }
    const inspectImage = img => img ? { key: img.texture.key, x: img.x, y: img.y, visible: img.visible, flip: img.flipX, origin: img.originY } : null;
    const inspect = sc => [...sc.views].map(([id, v]) => ({ id, key: v.key, x: v.x, y: v.y, visible: v.root.visible, bar: [...v.bar.commandBuffer], sprite: inspectImage(v.sprite), scaffold: inspectImage(v.scaffold), pen: v.pen?.map(inspectImage), mine: v.mine ? { heap: inspectImage(v.mine.heap), hauler: inspectImage(v.mine.hauler), wheel: inspectImage(v.mine.wheel) } : null }));
    const equal = (a, b, name) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw Error(`Różne polecenia renderowania: ${name}`); };
    const camera = scene.cameras.main;
    camera.setZoom(2).centerOn(24 * 32, 43 * 32); camera.preRender();
    const pixels = sc => {
      const renderer = scene.game.renderer;
      const objects = [...sc.views.values()].map(v => v.root).filter(v => v.visible).sort((a, b) => a.depth - b.depth);
      renderer.preRender(); renderer.render(scene, objects, camera); renderer.postRender();
      return scene.game.canvas.getContext('2d').getImageData(0, 0, scene.game.canvas.width, scene.game.canvas.height).data;
    };
    let pixelComparisons = 0;
    const samePixels = (a, b, phase) => {
      const x = pixels(a), y = pixels(b);
      for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) throw Error(`Różne piksele ${phase}, bajt ${i}: ${x[i]} != ${y[i]}`);
      if (phase.endsWith('initial')) {
        let drawn = 0;
        for (let i = 4; i < x.length; i += 4) if (x[i] !== x[0] || x[i + 1] !== x[1] || x[i + 2] !== x[2]) drawn++;
        if (drawn < 1000) throw Error(`Brak widocznych obiektów w porównaniu: ${phase}`);
      }
      pixelComparisons++;
    };
    const rows = [];
    const timing = { before: [], after: [] };
    const clears = { before: 0, after: 0 };
    let objectCount = 0;
    try {
      for (const network of [false, true]) {
        const a = structuredClone(source), b = structuredClone(source);
        if (network) { a.network = {}; b.network = {}; } else { delete a.network; delete b.network; }
        oldPrime(a); sim.prime(b);
        oldGame.state = a; game.state = b;
        oldGame.selection = { units: [] }; game.selection = { units: [] };
        const clock = { now: 2000 };
        const host = { add: scene.add, textures: scene.textures, cameras: scene.cameras, time: clock, tweens: scene.tweens };
        const old = Object.assign(new OldScene(), host), next = Object.assign(new WorldScene(), host);
        old.view = a; next.view = b; old.dust = next.dust = () => {};
        for (const phase of ['initial', 'selected', 'damage', 'build', 'upgrade', 'progress', 'complete', 'capture', 'mine-stall', 'visited', 'stronghold-capture', 'hidden', 'revealed', 'destroyed']) {
          for (const [s, g, sc] of [[a, oldGame, old], [b, game, next]]) {
            const building = s.buildings.find(x => x.type === 'mine');
            const thrower = s.buildings.find(x => x.type === 'tower');
            const stronghold = s.sites.find(x => x.type === 'watchtower');
            if (phase === 'selected') g.selection = { units: [], settlement: s.settlements[0].id, building: thrower.id, site: stronghold.id };
            if (phase === 'damage') { building.hp -= 9; thrower.hp -= 7; stronghold.hp -= 15; s.settlements[0].garrison -= 3; s.sites.find(x => SITES[x.type].hostileHp).hp -= 10; }
            if (phase === 'build') building.progress = .4;
            if (phase === 'upgrade') { building.progress = 1; building.upgrade = { tier: 2, left: 10, total: 20 }; s.settlements[0].raise = { level: 3, left: 15, total: 30 }; }
            if (phase === 'progress') { building.upgrade.left = 4; s.settlements[0].raise.left = 5; }
            if (phase === 'complete') { delete building.upgrade; building.tier = 2; delete s.settlements[0].raise; s.settlements[0].level = 3; }
            if (phase === 'capture') { building.faction = 4; thrower.faction = 4; s.settlements[0].faction = 4; }
            if (phase === 'mine-stall') for (const m of s.buildings.filter(x => x.type === 'mine')) m.stall = 'full';
            if (phase === 'visited') for (const site of s.sites) site.visited = true;
            if (phase === 'stronghold-capture') { stronghold.hold.f = 4; stronghold.hp = 900; }
            if (phase === 'hidden') s.map.explored.fill(0);
            if (phase === 'revealed') s.map.explored.fill(1);
            if (phase === 'destroyed') { s.buildings = s.buildings.filter(x => x.id !== building.id); s.sites = s.sites.filter(x => x.id !== stronghold.id); }
            const before = JSON.stringify(s);
            sc.syncObjects(0);
            if (JSON.stringify(s) !== before) throw Error(`Renderer zmienia stan: ${phase}`);
          }
          equal(inspect(old), inspect(next), `${network ? 'MP' : 'SP'} ${phase}`);
          samePixels(old, next, `${network ? 'MP' : 'SP'} ${phase}`);
          rows.push(`${network ? 'MP' : 'SP'} ${phase}`);
          clock.now += 27;
        }
        objectCount = next.views.size;
        for (const [sc, label] of [[old, 'before'], [next, 'after']]) for (const v of sc.views.values()) {
          const original = v.bar.clear;
          v.bar.clear = function (...args) { clears[label]++; return original.apply(this, args); };
        }
        for (let n = 0; n < 120; n++) {
          for (const [sc, label] of n % 2 ? [[next, 'after'], [old, 'before']] : [[old, 'before'], [next, 'after']]) {
            const at = performance.now(); sc.syncObjects(0); timing[label].push(performance.now() - at);
          }
          clock.now += 16;
        }
        equal(inspect(old), inspect(next), `${network ? 'MP' : 'SP'} retained frames`);
        for (const sc of [old, next]) { for (const v of sc.views.values()) v.root.destroy(); for (const d of sc.depositViews.values()) d.img.destroy(); }
      }
      return { rows, clears, timing, objectCount, pixelComparisons };
    } finally { game.state = original; oldGame.state = null; }
  }, '/' + relative(root, base).replaceAll('\\', '/'));
  assert.equal(result.rows.length, 28);
  assert.ok(result.clears.before > 1000);
  assert.equal(result.clears.after, 0);
  assert.deepEqual(errors, []);
  const summary = values => { const sorted = [...values].sort((a, b) => a - b); return { median: sorted[Math.floor(sorted.length / 2)], p95: sorted[Math.floor(sorted.length * .95)] }; };
  result.summary = { before: summary(result.timing.before), after: summary(result.timing.after) };
  const shot = await page.evaluate(() => window.phaser.canvas.toDataURL('image/png').split(',')[1]);
  await writeFile(resolve(out, 'retained-frame.png'), Buffer.from(shot, 'base64'));
  await writeFile(resolve(out, 'retained-bars.json'), JSON.stringify({ baseline, ...result, errors }, null, 2));
  console.log(JSON.stringify({ baseline, rows: result.rows, clears: result.clears, summary: result.summary, objects: result.objectCount, pixelComparisons: result.pixelComparisons, errors }));
} finally { await browser?.close(); await server.close(); }
