// Galeria prawdziwego renderera: obiekty z całej gry obok siebie (osady trzech kultur na każdym
// poziomie, jednostki i machiny, stwory, lokacje, biomy pod mgłą, wielka bitwa, oblężenie, interfejs).
// Służy do oceny spójności grafiki i jako dowód po poprawkach.
// Użycie: node --import tsx scripts/verify-art-gallery.mjs [--out=test-results/gallery] [--only=nazwa]
// Na Windows: CHROMIUM_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe" (wymaga npm install --no-save playwright-core)
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, arg('out', 'test-results/gallery'));
const only = arg('only', '');
const port = Number(arg('port', '5215'));
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }

await mkdir(out, { recursive: true });
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser;
const errors = [];
const shots = [];
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 60000 });
  await page.waitForTimeout(500);

  /** wspólna scena: płaski świat, w którym ustawiamy obiekty ręcznie (bez symulacji) */
  await page.evaluate(async () => {
    const mods = {
      mapgen: await import('/src/sim/mapgen.ts'),
      build: await import('/src/sim/build.ts'),
      world: await import('/src/sim/world.ts'),
      vision: await import('/src/sim/vision.ts'),
      sim: await import('/src/sim/sim.ts'),
      units: await import('/src/sim/units.ts'),
      rituals: await import('/src/sim/rituals.ts'),
      buildings: await import('/src/content/buildings.ts'),
      unitDefs: await import('/src/content/units.ts'),
      factions: await import('/src/content/factions.ts'),
      sites: await import('/src/content/sites.ts'),
      terrain: await import('/src/content/terrain.ts'),
      setup: await import('/src/sim/setup.ts'),
    };
    window.__m = mods;
    window.__flat = (seed, terrainId = 2) => {
      const s = mods.mapgen.createWorld(seed, 0.85, { names: ['Gospodarz', 'Gość'], aiCount: 2, legacyCultures: ['kin', 'spore'] });
      s.units = []; s.sites = []; s.events = []; s.settlements = []; s.buildings = [];
      const n = s.map.w * s.map.h;
      for (let i = 0; i < n; i++) { s.map.terrain[i] = terrainId; s.map.elev[i] = 0.55; s.map.silt[i] = 0; s.map.creep[i] = -1; s.map.cut[i] = 0; }
      for (const f of s.factions) f.res = { food: 900, mat: 900, ess: 900 };
      Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9, pilgrimsAt: -1, caravanNext: 1e9, shellbackNext: 1e9 });
      return s;
    };
    window.__add = (s, type, f, st, x, y, progress = 1) => {
      const b = { id: mods.world.newId(s), type, faction: f, settlementId: st.id, x, y, progress, workers: 2, hp: mods.buildings.BUILDINGS[type].hp, cooldown: 0, lastAttacked: -99 };
      s.buildings.push(b);
      return b;
    };
    window.__show = (s, time = 400) => {
      s.time = time;
      for (const p of Object.values(s.multiplayer?.players ?? {})) p.explored.fill(1);
      s.map.explored.fill(1);
      mods.build.recomputeTerritory(s);
      mods.world.rebuildIndex(s);
      mods.vision.updateVision(s);
      // podgląd jak w singleplayerze, ale z widocznością całej mapy; bez poselstw i zdarzeń, które zatrzymałyby czas
      delete s.multiplayer;
      for (const f of s.factions) if (f.ai) { f.ai.demandAt = 1e9; f.ai.diploAt = 1e9; }
      window.game.start(s);
      window.game.setSpeed(0);
      const d = mods.world.derived(s);
      d.visible.fill(1);
      d.visionVersion++;
    };
  });

  const view = async (x, y, zoom) => {
    await page.evaluate(({ x, y, zoom }) => window.scene.cameras.main.setZoom(zoom).centerOn(x * 32, y * 32), { x, y, zoom });
    await page.waitForTimeout(450);
  };
  const shot = async (name) => { const path = resolve(out, `${name}.png`); await page.screenshot({ path }); shots.push(name); };
  const want = (name) => !only || name.startsWith(only);

  // --- 1. Osady trzech kultur na trzech poziomach, z typową zabudową, wieżami i murami
  if (want('osady')) {
    await page.evaluate(() => {
      const { build } = window.__m;
      const s = window.__flat(101);
      const cultures = [0, 1, 2];
      const add = window.__add;
      cultures.forEach((f, row) => {
        for (let level = 1; level <= 3; level++) {
          const cx = 14 + (level - 1) * 15, cy = 12 + row * 16;
          const st = build.createSettlement(s, f, cx, cy, level === 1);
          st.level = level; st.pop = 8 + level * 9; st.spec = level >= 2 ? ['granary', 'fortress', 'forge'][row] : null;
          for (const [dx, dy] of [[-2, -1], [2, -1], [-1, 2], [1, 2], [-2, 1], [2, 1]].slice(0, 2 + level * 2)) add(s, 'huts', f, st, cx + dx, cy + dy);
          add(s, 'farm', f, st, cx - 3, cy + 3); add(s, 'farm', f, st, cx - 4, cy + 3); add(s, 'farm', f, st, cx - 3, cy + 4);
          add(s, 'lumber', f, st, cx + 4, cy + 3);
          if (level >= 2) { add(s, 'barracks', f, st, cx + 3, cy - 2); add(s, 'condenser', f, st, cx - 4, cy - 2); add(s, 'tower', f, st, cx + 4, cy - 4); add(s, 'shrine', f, st, cx, cy - 3); }
          if (level >= 3) {
            add(s, 'tower', f, st, cx - 4, cy - 4); add(s, 'lighthouse', f, st, cx + 5, cy); add(s, 'anchor', f, st, cx - 5, cy);
            add(s, ['mill', 'armory', 'sawmill'][row], f, st, cx + 1, cy + 4);
            for (let x = cx - 5; x <= cx + 5; x++) if (x !== cx) add(s, 'wall', f, st, x, cy + 6); else add(s, 'gate', f, st, x, cy + 6);
          }
        }
      });
      // zielona strefa pod pola: niziny i las przy wyrębach
      const w = s.map.w;
      for (const st of s.settlements) { for (const [dx, dy] of [[-3, 3], [-4, 3], [-3, 4]]) s.map.terrain[(st.y + dy) * w + st.x + dx] = 1; for (let dy = 2; dy <= 5; dy++) for (let dx = 4; dx <= 6; dx++) s.map.terrain[(st.y + dy) * w + st.x + dx] = 3; }
      for (const st of s.settlements) if (st.faction === 2) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if ((dx * 7 + dy * 3) % 3 === 0) s.map.terrain[(st.y + dy) * w + st.x + dx] = 6;
      window.__show(s);
    });
    await view(29, 12, 1.5); await shot('osady-czuwajacy');
    await view(29, 28, 1.5); await shot('osady-grzybnia');
    await view(29, 44, 1.5); await shot('osady-szklani');
    await view(29, 28, 0.5); await shot('osady-wszystkie-oddalenie');
  }

  // --- 1b. Każda budowla w trzech kulturach, rząd na kulturę (porównanie stylów)
  if (want('budowle')) {
    await page.evaluate(() => {
      const { build, buildings } = window.__m;
      const s = window.__flat(111);
      const types = buildings.BUILD_MENU.filter((t) => !buildings.BUILDINGS[t].wall);
      [0, 1, 2].forEach((f, row) => {
        const st = build.createSettlement(s, f, 8, 10 + row * 6, true);
        st.level = 3;
        types.forEach((type, i) => window.__add(s, type, f, st, 12 + i * 2, 10 + row * 6));
        for (let lv = 1; lv <= 3; lv++) { const o = build.createSettlement(s, f, 12 + (types.length + lv) * 2 + 1, 10 + row * 6, false); o.level = lv; }
      });
      window.__show(s);
    });
    await view(27, 16, 2); await shot('budowle-trzy-kultury');
    await view(42, 16, 2); await shot('budowle-trzy-kultury-2');
    await view(27, 21, 2); await shot('budowle-szklani');
    await view(42, 21, 2); await shot('budowle-szklani-2');
  }

  // --- 2. Jednostki: każda kultura w rzędzie, bohaterowie i machiny, przy dwóch przybliżeniach
  if (want('jednostki')) {
    await page.evaluate(() => {
      const { build, factions } = window.__m;
      const s = window.__flat(202);
      for (const [f, x, y] of [[0, 8, 6], [1, 8, 40], [2, 8, 60]]) build.createSettlement(s, f, x, y, true);
      const rows = [
        [0, ['warden', 'slinger', 'scout', 'rider', 'herbalist', 'mistwalker', 'settlers', 'ram', 'horn', 'lanternkeeper']],
        [1, ['sporeling', 'sniffer', 'rootguard', 'spitter', 'bloater', 'burster', 'sporemother', 'settlers']],
        [2, ['shard', 'mirror', 'colossus', 'lens', 'choir', 'prism', 'settlers']],
        [3, ['mistbeast', 'drowned', 'warden_of_deep', 'stoneguard']],
      ];
      rows.forEach(([f, types], r) => types.forEach((t, i) => build.spawnUnit(s, t, f, 20.5 + i * 1.6, 20.5 + r * 2.2)));
      void factions;
      window.__show(s);
    });
    await view(28, 23.5, 3); await shot('jednostki-zblizenie');
    await view(28, 23.5, 1.5); await shot('jednostki-srednio');
  }

  // --- 3. Stwory i olbrzymy świata
  if (want('stwory')) {
    await page.evaluate(() => {
      const { build } = window.__m;
      const s = window.__flat(303, 2);
      build.createSettlement(s, 0, 6, 6, true);
      const w = s.map.w;
      for (let y = 18; y < 40; y++) for (let x = 46; x < 70; x++) s.map.terrain[y * w + x] = 0;
      for (const [t, x, y] of [['leviathan', 44, 24], ['shellback', 30, 24], ['caravan', 22, 24], ['warden_of_deep', 36, 30], ['mistbeast', 26, 30], ['mistbeast', 27.5, 31], ['drowned', 30, 31], ['drowned', 31, 30.5], ['stoneguard', 40, 31]]) {
        const u = build.spawnUnit(s, t, 3, x, y);
        u.bound = true;
      }
      s.sites.push({ id: window.__m.world.newId(s), type: 'carcass', x: 44, y: 32, visited: false, data: {}, hp: 0 });
      window.__show(s);
    });
    await view(34, 27, 2); await shot('stwory');
  }

  // --- 4. Wszystkie lokacje na różnym terenie
  if (want('lokacje')) {
    await page.evaluate(() => {
      const { build, sites, world } = window.__m;
      const s = window.__flat(404, 2);
      build.createSettlement(s, 0, 4, 4, true);
      const w = s.map.w;
      const types = sites.SITE_ORDER;
      types.forEach((type, i) => {
        const x = 12 + (i % 7) * 5, y = 12 + Math.floor(i / 7) * 5;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) s.map.terrain[(y + dy) * w + x + dx] = [2, 3, 1, 4, 6][i % 5];
        s.map.terrain[(y + 2) * w + x + 2] = 0;
        s.sites.push({ id: world.newId(s), type, x, y, visited: i % 3 === 0, data: {}, hp: sites.SITES[type].hostileHp ?? 0 });
      });
      window.__show(s);
    });
    await view(27, 17, 1.5); await shot('lokacje');
    await view(20, 14, 3); await shot('lokacje-zblizenie');
    await view(34.5, 21.5, 3); await shot('lokacje-legion-gniazdo');
  }

  // --- 5. Prawdziwy wygenerowany świat: biomy, przejścia i mgła w Wielkim Przypływie
  if (want('biomy')) {
    await page.evaluate(() => {
      const { setup, sim } = window.__m;
      const s = setup.createMatch(2718, setup.normalizeSetup(null));
      for (let i = 0; i < 2400; i++) { s.events = []; sim.tick(s); }
      s.map.explored.fill(1);
      s.tide.level = 0.4;
      window.game.start(s);
      window.game.setSpeed(0);
      const d = window.__m.world.derived(s); d.visible.fill(1); d.visionVersion++;
    });
    const home = await page.evaluate(() => { const st = window.game.state.settlements.find((x) => x.faction === 0); return [st.x, st.y]; });
    await view(home[0], home[1], 1); await shot('biomy-stolica-4min');
    await view(home[0] + 18, home[1] + 6, 0.5); await shot('biomy-oddalenie-przyplyw');
    await view(home[0], home[1], 2); await shot('biomy-stolica-zblizenie');
  }

  // --- 6. Wielka bitwa: 160 na 160 przy umocnionej osadzie
  if (want('bitwa')) {
    await page.evaluate(() => {
      const { build, units } = window.__m;
      const s = window.__flat(606);
      const a = build.createSettlement(s, 0, 20, 30, true); a.pop = 30; a.level = 3;
      const b = build.createSettlement(s, 2, 62, 30, true); b.pop = 30; b.level = 3; b.spec = 'fortress';
      for (const [dx, dy] of [[-3, -4], [-3, 4], [-4, 0], [-2, -6], [-2, 6]]) window.__add(s, 'tower', 2, b, 62 + dx, 30 + dy);
      for (let y = 22; y <= 38; y++) if (y !== 30) window.__add(s, 'wall', 2, b, 57, y); else window.__add(s, 'gate', 2, b, 57, y);
      const kin = ['warden', 'slinger', 'rider', 'warden', 'slinger', 'mistwalker', 'ram', 'horn'];
      const glass = ['shard', 'colossus', 'shard', 'mirror', 'choir', 'lens'];
      for (let i = 0; i < 160; i++) { const u = build.spawnUnit(s, kin[i % kin.length], 0, 40 + (i % 16) * 0.7, 23 + Math.floor(i / 16) * 1.4); units.orderUnit(s, u, { kind: 'amove', x: 62, y: 30 }); }
      for (let i = 0; i < 160; i++) build.spawnUnit(s, glass[i % glass.length], 2, 51 + (i % 10) * 0.6, 22 + Math.floor(i / 10) * 1.05);
      build.spawnUnit(s, 'lanternkeeper', 0, 44, 30);
      build.spawnUnit(s, 'prism', 2, 54, 30);
      window.__show(s, 900);
      window.game.setSpeed(1);
    });
    await page.waitForTimeout(3500);
    await page.evaluate(() => window.game.setSpeed(0));
    await view(50, 30, 1); await shot('bitwa-160-na-160');
    await view(50, 30, 0.5); await shot('bitwa-oddalenie');
    console.log('bitwa', JSON.stringify(await page.evaluate(() => { const sc = window.scene; let vis = 0, all = 0; for (const v of sc.views.values()) { all++; if (v.root.visible) vis++; } const s = window.game.state; return { all, vis, units: s.units.length, events: s.events.length, zoom: sc.cameras.main.zoom, wv: sc.cameras.main.worldView }; })));
    await view(52, 30, 2); await shot('bitwa-zblizenie');
  }

  // --- 7. Oblężenie: mury z bramą, wieże, Taran, Pękacz, Soczewnice, Chór
  if (want('oblezenie')) {
    await page.evaluate(() => {
      const { build } = window.__m;
      const s = window.__flat(707);
      const d = build.createSettlement(s, 0, 40, 30, true); d.pop = 30; d.level = 2; d.spec = 'fortress';
      for (let y = 26; y <= 34; y++) for (let x = 36; x <= 44; x++) {
        if (Math.max(Math.abs(x - 40), Math.abs(y - 30)) !== 4) continue;
        window.__add(s, x === 44 && y === 30 ? 'gate' : (x === 36 || x === 44) && (y === 26 || y === 34) ? 'tower' : 'wall', 0, d, x, y);
      }
      for (const [dx, dy] of [[-2, -1], [2, -1], [-1, 2], [1, 2]]) window.__add(s, 'huts', 0, d, 40 + dx, 30 + dy);
      const atk = [['ram', 46, 30], ['ram', 46, 31.2], ['burster', 46.5, 27], ['burster', 46.5, 33], ['lens', 49, 28], ['lens', 49, 32], ['choir', 50, 30], ['colossus', 47.5, 29], ['colossus', 47.5, 31]];
      for (const [t, x, y] of atk) build.spawnUnit(s, t, t === 'ram' ? 4 : t === 'burster' ? 1 : 2, x, y);
      window.__show(s, 900);
    });
    await view(43, 30, 2); await shot('oblezenie');
  }

  // --- 8. Interfejs: panel osady, budowa, liczna armia zaznaczona
  if (want('ui')) {
    await page.evaluate(() => {
      const { setup, sim, build } = window.__m;
      const s = setup.createMatch(31337, setup.normalizeSetup(null));
      for (let i = 0; i < 1800; i++) { s.events = []; sim.tick(s); }
      const cap = s.settlements.find((x) => x.faction === 0);
      for (let i = 0; i < 40; i++) build.spawnUnit(s, ['warden', 'slinger', 'scout', 'herbalist'][i % 4], 0, cap.x + 2 + (i % 8) * 0.7, cap.y + 3 + Math.floor(i / 8) * 0.8);
      window.game.start(s);
      window.game.setSpeed(0);
      window.game.select({ settlement: cap.id });
    });
    const cap = await page.evaluate(() => { const st = window.game.state.settlements.find((x) => x.faction === 0); return [st.x, st.y]; });
    await view(cap[0] + 2, cap[1] + 2, 1.5); await shot('ui-panel-osady');
    await page.evaluate(() => { const s = window.game.state; window.game.select({ units: s.units.filter((u) => u.faction === 0).map((u) => u.id) }); });
    await page.waitForTimeout(400); await shot('ui-armia-zaznaczona');
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(500); await shot('ui-1280');
    await page.setViewportSize({ width: 1600, height: 900 });
  }
  console.log(JSON.stringify({ ok: errors.length === 0, shots, errors }, null, 1));
} finally {
  await browser?.close();
  await server.close();
}
