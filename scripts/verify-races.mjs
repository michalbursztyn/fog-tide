// Galeria ras graczy w prawdziwym rendererze: budowle, osady na trzech poziomach z murami i wieżami,
// jednostki we wszystkich pozach, wspólna scena porównawcza, las i mgła, duże armie, portrety bohaterów.
// Dodatkowo sprawdza każdą teksturę ras: żaden nieprzezroczysty piksel nie może dotykać krawędzi płótna
// (inaczej grafika byłaby ucięta) i żadna tekstura nie może być pusta.
// Użycie: node --import tsx scripts/verify-races.mjs [--out=test-results/races] [--only=budowle] [--race=orc] [--port=5231]
// Na Windows: CHROMIUM_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe"
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, arg('out', 'test-results/races'));
const only = arg('only', '');
const onlyRace = arg('race', '');
const port = Number(arg('port', '5231'));
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }
const winChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync(winChrome) ? winChrome : '/opt/pw-browsers/chromium');

const RACES = [['humans', 'kin'], ['orcs', 'orc'], ['elves', 'elf'], ['dwarves', 'dwarf']].filter(([r, st]) => !onlyRace || onlyRace === r || onlyRace === st);
await mkdir(out, { recursive: true });
// osobny katalog pamięci Vite na port: kilka galerii może działać równolegle
const server = await createServer({ root, logLevel: 'error', cacheDir: resolve(root, 'node_modules', `.vite-races-${port}`), server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: false, watch: { ignored: ['**/*'] } } });
let browser;
const errors = [];
const shots = [];
let failed = false;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, executablePath, args: [`--use-angle=${process.env.CHROMIUM_ANGLE ?? 'swiftshader'}`, '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 60000 });
  await page.waitForTimeout(500);
  if (process.argv.includes('--ui')) await page.evaluate(() => { window.__keepUi = true; });

  await page.evaluate(async () => {
    const mods = {
      mapgen: await import('/src/sim/mapgen.ts'),
      build: await import('/src/sim/build.ts'),
      world: await import('/src/sim/world.ts'),
      vision: await import('/src/sim/vision.ts'),
      units: await import('/src/sim/units.ts'),
      buildings: await import('/src/content/buildings.ts'),
      textures: await import('/src/render/textures.ts'),
      settlementArt: await import('/src/render/settlementArt.ts'),
    };
    window.__m = mods;
    /** płaski świat z czterema graczami: Ludzie (0), Orkowie (4), Elfy (5), Krasnoludy (6) */
    window.__flat = (seed, terrainId = 2) => {
      const s = mods.mapgen.createWorld(seed, 0.85, { names: ['Ludzie', 'Orkowie', 'Elfy', 'Krasnoludy'], aiCount: 2, races: ['humans', 'orcs', 'elves', 'dwarves'] });
      s.units = []; s.sites = []; s.events = []; s.settlements = []; s.buildings = [];
      const n = s.map.w * s.map.h;
      for (let i = 0; i < n; i++) { s.map.terrain[i] = terrainId; s.map.elev[i] = 0.55; s.map.silt[i] = 0; s.map.creep[i] = -1; s.map.cut[i] = 0; s.map.owner[i] = -1; }
      for (const f of s.factions) f.res = { food: 900, mat: 900, ess: 900 };
      Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9, pilgrimsAt: -1, caravanNext: 1e9, shellbackNext: 1e9 });
      return s;
    };
    window.__ids = { humans: 0, orcs: 4, elves: 5, dwarves: 6 };
    window.__add = (s, type, f, st, x, y, progress = 1) => {
      const b = { id: mods.world.newId(s), type, faction: f, settlementId: st.id, x, y, progress, workers: 2, hp: mods.buildings.BUILDINGS[type].hp, cooldown: 0, lastAttacked: -99 };
      s.buildings.push(b);
      return b;
    };
    window.__show = (s, time = 400, tide = null) => {
      s.time = time;
      for (const p of Object.values(s.multiplayer?.players ?? {})) p.explored.fill(1);
      s.map.explored.fill(1);
      mods.build.recomputeTerritory(s);
      mods.world.rebuildIndex(s);
      mods.vision.updateVision(s);
      delete s.multiplayer;
      for (const f of s.factions) if (f.ai) { f.ai.demandAt = 1e9; f.ai.diploAt = 1e9; f.ai.thinkAt = 1e9; }
      if (tide !== null) s.tide.level = tide;
      window.game.start(s);
      window.game.setSpeed(0);
      const d = mods.world.derived(s);
      d.visible.fill(1);
      d.visionVersion++;
      // galeria pokazuje sam świat: interfejs zasłaniałby obiekty (--ui zostawia go widocznym)
      document.getElementById('ui').style.visibility = window.__keepUi ? '' : 'hidden';
      for (const el of document.querySelectorAll('body > div:not(#game):not(#ui)')) el.style.visibility = window.__keepUi ? '' : 'hidden';
    };
  });

  const view = async (x, y, zoom) => {
    await page.evaluate(({ x, y, zoom }) => window.scene.cameras.main.setZoom(zoom).centerOn(x * 32, y * 32), { x, y, zoom });
    await page.waitForTimeout(500);
  };
  const shot = async (name) => { const path = resolve(out, `${name}.png`); await page.screenshot({ path }); shots.push(name); };
  const want = (name) => !only || name.startsWith(only);

  // --- 1. Każda budowla rasy w rzędzie + ogniska trzech poziomów
  if (want('budowle')) {
    for (const [race] of RACES) {
      await page.evaluate((race) => {
        const { build, buildings } = window.__m;
        const s = window.__flat(111);
        const f = window.__ids[race];
        const types = [...buildings.BUILD_MENU.filter((t) => !buildings.BUILDINGS[t].wall), 'heart'];
        const st = build.createSettlement(s, f, 8, 12, true);
        st.level = 3;
        types.forEach((type, i) => window.__add(s, type, f, st, 12 + (i % 10) * 2, 9 + Math.floor(i / 10) * 4));
        for (let lv = 1; lv <= 3; lv++) { const o = build.createSettlement(s, f, 12 + (lv - 1) * 4, 18, false); o.level = lv; }
        for (let x = 26; x <= 32; x++) window.__add(s, x === 29 ? 'gate' : 'wall', f, st, x, 18);
        window.__add(s, 'tower', f, st, 25, 18); window.__add(s, 'tower', f, st, 33, 18);
        for (let y = 19; y <= 21; y++) window.__add(s, 'wall', f, st, 33, y);
        window.__add(s, 'gate', f, st, 33, 22);
        window.__show(s);
      }, race);
      await view(21, 12.5, 2); await shot(`budowle-${race}`);
      await view(22, 18.5, 2); await shot(`budowle-${race}-osady-mury`);
    }
  }

  // --- 2. Osady na trzech poziomach z zabudową, drogami, polami, murami i rekwizytami
  if (want('fortyfikacje')) {
    for (const [race, style] of [...RACES, ['spore', 'spore'], ['glass', 'glass']]) {
      const result = await page.evaluate(({ race, style }) => {
        const s = window.__flat(777);
        const f = window.__ids[race] ?? (race === 'spore' ? 1 : 2);
        const st = window.__m.build.createSettlement(s, f, 30, 30, true);
        st.level = 3;
        const add = (t, x, y) => window.__add(s, t, f, st, x, y);
        const gates = [];
        // Te same cztery kierunki u każdej rasy i obu frakcji SI.
        const axes = [[1, 0, 'horizontal'], [0, 1, 'vertical'], [1, 1, 'diagonal-down'], [1, -1, 'diagonal-up']];
        axes.forEach(([dx, dy, axis], i) => {
          const x = 18 + i * 7, y = 18;
          gates.push({ id: add('gate', x, y).id, axis });
          for (const sign of [-1, 1]) for (let k = 1; k <= 2; k++) add('wall', x + sign * dx * k, y + sign * dy * k);
          add('tower', x, 25);
        });
        // Pierścień pokazuje połączenia ścian z wieżami i skalę przy jednostkach.
        for (let x = 23; x <= 37; x++) add(x === 30 ? 'gate' : x === 23 || x === 37 ? 'tower' : 'wall', x, 35);
        for (let y = 30; y < 35; y++) { add('wall', 23, y); add('wall', 37, y); }
        for (let i = 0; i < 4; i++) window.__m.build.spawnUnit(s, f === 1 ? 'sporeling' : f === 2 ? 'shard' : 'warden', f, 29 + i * 0.6, 35.5);
        window.__show(s);
        window.__fortGates = gates;
        return { race, style };
      }, { race, style });
      await view(29, 24.5, 1.15); await shot(`fortyfikacje-${race}`);
      await view(28.5, 18, 1.8); await shot(`bramy-${race}-cztery-osie`);
      const keys = await page.evaluate(() => window.__fortGates.map(({ id, axis }) => ({ axis, key: window.scene.views.get(id)?.key })));
      if (!keys.every(({ axis, key }) => key?.endsWith(axis))) throw Error(`Błędna orientacja bramy: ${JSON.stringify({ ...result, keys })}`);
      if (new Set(keys.map(({ key }) => key)).size !== 4) throw Error(`Powtórzona tekstura bramy: ${race}`);
    }
  }

  if (want('osady')) {
    await page.evaluate((races) => {
      const { build } = window.__m;
      const s = window.__flat(101);
      const add = window.__add;
      races.forEach(([race], row) => {
        const f = window.__ids[race];
        for (let level = 1; level <= 3; level++) {
          const cx = 14 + (level - 1) * 15, cy = 12 + row * 16;
          const st = build.createSettlement(s, f, cx, cy, level === 1);
          st.level = level; st.pop = 8 + level * 9; st.spec = level >= 2 ? ['granary', 'fortress', 'forge', 'port'][row % 4] : null;
          for (const [dx, dy] of [[-2, -1], [2, -1], [-1, 2], [1, 2], [-2, 1], [2, 1]].slice(0, 2 + level * 2)) add(s, 'huts', f, st, cx + dx, cy + dy);
          add(s, 'farm', f, st, cx - 3, cy + 3); add(s, 'farm', f, st, cx - 4, cy + 3); add(s, 'farm', f, st, cx - 3, cy + 4);
          add(s, 'lumber', f, st, cx + 4, cy + 3);
          if (level >= 2) { add(s, 'barracks', f, st, cx + 3, cy - 2); add(s, 'condenser', f, st, cx - 4, cy - 2); add(s, 'tower', f, st, cx + 4, cy - 4); add(s, 'shrine', f, st, cx, cy - 3); }
          if (level >= 3) {
            add(s, 'tower', f, st, cx - 4, cy - 4); add(s, 'lighthouse', f, st, cx + 5, cy); add(s, 'anchor', f, st, cx - 5, cy);
            add(s, ['mill', 'armory', 'sawmill', 'bellhouse'][row % 4], f, st, cx + 1, cy + 4);
            for (let x = cx - 5; x <= cx + 5; x++) if (x !== cx) add(s, 'wall', f, st, x, cy + 6); else add(s, 'gate', f, st, x, cy + 6);
          }
        }
      });
      const w = s.map.w;
      for (const st of s.settlements) { for (const [dx, dy] of [[-3, 3], [-4, 3], [-3, 4]]) s.map.terrain[(st.y + dy) * w + st.x + dx] = 1; for (let dy = 2; dy <= 5; dy++) for (let dx = 4; dx <= 6; dx++) s.map.terrain[(st.y + dy) * w + st.x + dx] = 3; }
      window.__show(s);
    }, RACES);
    for (let row = 0; row < RACES.length; row++) { await view(29, 12 + row * 16, 1.5); await shot(`osady-${RACES[row][0]}`); }
    await view(29, 12 + (RACES.length - 1) * 8, 0.5); await shot('osady-oddalenie');
  }

  // --- 3. Jednostki: wszystkie role każdej rasy, w trzech pozach (prawdziwe tekstury renderera)
  if (want('jednostki')) {
    await page.evaluate((races) => {
      const { build } = window.__m;
      const s = window.__flat(202);
      const roles = ['settlers', 'warden', 'slinger', 'scout', 'herbalist', 'rider', 'mistwalker', 'ram', 'horn', 'lanternkeeper'];
      races.forEach(([race], r) => {
        const f = window.__ids[race];
        build.createSettlement(s, f, 6, 6 + r * 6, true);
        roles.forEach((t, i) => build.spawnUnit(s, t, f, 20.5 + i * 1.7, 20.5 + r * 2.3));
      });
      window.__show(s);
    }, RACES);
    await view(28.5, 20.5 + (RACES.length - 1) * 1.15, 3); await shot('jednostki-zblizenie');
    await view(28.5, 20.5 + (RACES.length - 1) * 1.15, 1.5); await shot('jednostki-srednio');
    // arkusz póz: idle / step / strike dla każdej rasy
    await page.evaluate(() => window.scene.cameras.main.setZoom(1));
    await page.waitForTimeout(400);
    await page.evaluate((races) => {
      const sc = window.scene; const cam = sc.cameras.main; const x0 = cam.worldView.x, y0 = cam.worldView.y;
      const { textures } = window.__m;
      const UNITS = { settlers: 1, warden: 1, slinger: 1, scout: 1, herbalist: 1, rider: 1.2, mistwalker: 1.1, ram: 1.3, horn: 1.2, lanternkeeper: 1.35 };
      window.__sheet?.forEach((o) => o.destroy()); window.__sheet = [];
      window.__sheet.push(sc.add.rectangle(x0, y0, 800, 60 + races.length * 210, 0x262d33, 1).setOrigin(0, 0).setDepth(999));
      races.forEach(([, style], r) => ['idle', 'step', 'strike'].forEach((pose, p) => Object.entries(UNITS).forEach(([t, size], i) => {
        const key = textures.ensureUnitTexture(sc, t, 9, '#f2a541', size, style, pose);
        window.__sheet.push(sc.add.image(x0 + 50 + i * 76, y0 + 50 + (r * 3 + p) * 70, key).setScale(4).setDepth(1000));
      })));
    }, RACES);
    await page.waitForTimeout(300);
    await page.screenshot({ path: resolve(out, 'jednostki-pozy.png'), clip: { x: 0, y: 0, width: 800, height: Math.min(900, 60 + Math.min(RACES.length, 4) * 210) } });
    shots.push('jednostki-pozy');
    await page.evaluate(() => { window.__sheet?.forEach((o) => o.destroy()); window.__sheet = []; });
  }

  // --- 4. Portrety bohaterów i pociski
  if (want('portrety')) {
    const urls = await page.evaluate((races) => {
      const sc = window.scene; const { textures } = window.__m;
      return races.map(([, style]) => ({
        portrait: sc.textures.getBase64(textures.ensurePortraitTexture(sc, style, '#f2a541')),
        projectile: sc.textures.getBase64(textures.ensureProjectileTexture(sc, style, '#f2a541')),
      }));
    }, RACES);
    const html = `<body style="background:#1d2228;margin:0;padding:16px;display:flex;gap:24px">${urls.map((u) => `<div style="text-align:center"><img src="${u.portrait}" style="width:204px;image-rendering:pixelated;background:#2a3138"><br><img src="${u.projectile}" style="width:96px;image-rendering:pixelated;background:#55606a;margin-top:8px"></div>`).join('')}</body>`;
    const p2 = await browser.newPage({ viewport: { width: 1000, height: 340 } });
    await p2.setContent(html); await p2.waitForTimeout(200);
    await p2.screenshot({ path: resolve(out, 'portrety-pociski.png') }); shots.push('portrety-pociski');
    await p2.close();
  }

  // --- 5. Wspólna scena porównawcza: cztery rasy obok siebie (osada Grodu, wieża, mur, oddział)
  if (want('porownanie')) {
    await page.evaluate((races) => {
      const { build } = window.__m;
      const s = window.__flat(505);
      const add = window.__add;
      const army = ['warden', 'warden', 'slinger', 'slinger', 'scout', 'rider', 'herbalist', 'mistwalker', 'ram', 'horn', 'lanternkeeper', 'settlers'];
      races.forEach(([race], k) => {
        const f = window.__ids[race];
        const cx = 12 + k * 13, cy = 14;
        const st = build.createSettlement(s, f, cx, cy, true); st.level = 2; st.spec = 'fortress'; st.pop = 20;
        for (const [dx, dy] of [[-2, -1], [2, -1], [-1, 2], [1, 2]]) add(s, 'huts', f, st, cx + dx, cy + dy);
        add(s, 'farm', f, st, cx - 3, cy + 3); add(s, 'barracks', f, st, cx + 3, cy - 2); add(s, 'tower', f, st, cx - 3, cy - 3);
        add(s, 'lumber', f, st, cx + 3, cy + 3);
        for (let x = cx - 4; x <= cx + 4; x++) add(s, x === cx ? 'gate' : 'wall', f, st, x, cy + 5);
        army.forEach((t, i) => build.spawnUnit(s, t, f, cx - 3.5 + (i % 6) * 1.4, cy + 7.5 + Math.floor(i / 6) * 1.6));
      });
      window.__show(s);
    }, RACES);
    await view(31, 17, 1); await shot('porownanie-normalna-kamera');
    await view(31, 17, 0.5); await shot('porownanie-oddalenie');
    await view(31, 21, 2); await shot('porownanie-zblizenie');
  }

  // --- 6. Las i mgła: oddziały ras w borze i w przypływie
  if (want('las')) {
    await page.evaluate((races) => {
      const { build } = window.__m;
      const s = window.__flat(606, 3);
      const army = ['warden', 'slinger', 'scout', 'rider', 'mistwalker', 'herbalist', 'lanternkeeper'];
      races.forEach(([race], k) => {
        const f = window.__ids[race];
        build.createSettlement(s, f, 6 + k * 3, 4, k === 0);
        army.forEach((t, i) => build.spawnUnit(s, t, f, 14 + (i % 4) * 1.3 + k * 6, 14 + Math.floor(i / 4) * 1.5));
      });
      // pas nizin pod mgłą
      const w = s.map.w;
      for (let y = 18; y < 26; y++) for (let x = 8; x < 44; x++) { s.map.terrain[y * w + x] = 1; s.map.elev[y * w + x] = 0.33; }
      races.forEach(([race], k) => army.forEach((t, i) => window.__m.build.spawnUnit(s, t, window.__ids[race], 14 + (i % 4) * 1.3 + k * 6, 20 + Math.floor(i / 4) * 1.5)));
      window.__show(s, 400, 0.38);
    }, RACES);
    await view(26, 18, 1); await shot('las-i-mgla');
    await view(26, 18, 2); await shot('las-i-mgla-zblizenie');
  }

  // --- 7. Duże armie każdej rasy (czytelność ról w tłumie)
  if (want('armie')) {
    await page.evaluate((races) => {
      const { build } = window.__m;
      const s = window.__flat(707);
      const army = ['warden', 'warden', 'warden', 'slinger', 'slinger', 'slinger', 'rider', 'scout', 'herbalist', 'mistwalker', 'ram', 'horn'];
      races.forEach(([race], k) => {
        const f = window.__ids[race];
        build.createSettlement(s, f, 6, 6 + k * 10, k === 0);
        for (let i = 0; i < 48; i++) build.spawnUnit(s, army[i % army.length], f, 16 + (i % 12) * 0.9, 8 + k * 6 + Math.floor(i / 12) * 1.2);
        build.spawnUnit(s, 'lanternkeeper', f, 28, 10 + k * 6);
      });
      window.__show(s);
    }, RACES);
    await view(22, 8 + (RACES.length - 1) * 3 + 1, 1); await shot('armie-normalna-kamera');
    await view(22, 8 + (RACES.length - 1) * 3 + 1, 0.5); await shot('armie-oddalenie');
  }

  // --- 8. Kontrola uciętych i pustych tekstur ras
  if (want('kontrola')) {
    const report = await page.evaluate((races) => {
      const sc = window.scene;
      const { textures, settlementArt } = window.__m;
      const keys = [];
      for (const [, style] of races) {
        for (const color of ['#f2a541', '#77b8f2']) {
          for (const t of ['hearth', 'farm', 'lumber', 'condenser', 'barracks', 'tower', 'anchor', 'heart', 'nets', 'workshop', 'shrine', 'lighthouse', 'mill', 'bellhouse', 'sawmill', 'armory']) keys.push(settlementArt.ensureBuildingTexture(sc, t, style, color));
          for (let v = 0; v < 6; v++) keys.push(settlementArt.ensureHutTexture(sc, style, color, v));
          for (const lv of [2, 3]) keys.push(settlementArt.ensureHearthTexture(sc, style, color, lv));
          for (let mask = 0; mask < 256; mask += 17) keys.push(settlementArt.ensureWallTexture(sc, style, color, mask, 0, false), settlementArt.ensureWallTexture(sc, style, color, mask | 0b1010, 0, true));
          const sizes = { settlers: 1, warden: 1, slinger: 1, scout: 1, herbalist: 1, rider: 1.2, mistwalker: 1.1, ram: 1.3, horn: 1.2, lanternkeeper: 1.35 };
          for (const [t, size] of Object.entries(sizes)) for (const pose of ['idle', 'step', 'strike']) keys.push(textures.ensureUnitTexture(sc, t, 9, color, size, style, pose));
          keys.push(textures.ensurePortraitTexture(sc, style, color));
        }
        if (style !== 'kin') for (const k of ['barrels', 'well', 'stall', 'haystack', 'banner', 'lamp', 'scarecrow', 'logs', 'laundry']) keys.push(settlementArt.propKey(k, style));
      }
      const problems = [];
      for (const key of keys) {
        if (!sc.textures.exists(key)) { problems.push({ key, issue: 'brak tekstury' }); continue; }
        const src = sc.textures.get(key).getSourceImage();
        const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
        const c = cv.getContext('2d'); c.drawImage(src, 0, 0);
        const d = c.getImageData(0, 0, cv.width, cv.height).data;
        // Kontur (22,17,28) na skraju oznacza rysunek dosunięty do granicy, ale cały widoczny.
        // Inny kolor na skraju znaczy, że rysunek wychodzi poza płótno i jest ucięty.
        let solid = 0; const edge = [];
        const portrait = key.startsWith('portrait_');
        for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
          const i = (y * cv.width + x) * 4;
          if (d[i + 3] === 0) continue;
          solid++;
          const outline = d[i] === 22 && d[i + 1] === 17 && d[i + 2] === 28;
          const atEdge = x === 0 || y === 0 || x === cv.width - 1 || (y === cv.height - 1 && !portrait);
          if (atEdge && !outline) edge.push([x, y]);
        }
        // mur łączy się z sąsiednim polem przez krawędź: tam ciągłość jest zamierzona (bez konturu)
        const wall = /^w[23]_/.test(key);
        if (!solid) problems.push({ key, issue: 'pusta tekstura' });
        else if (edge.length && !wall) problems.push({ key, issue: `ucięta: rysunek wychodzi poza płótno (${edge.length} px)`, sample: edge.slice(0, 4) });
      }
      return { checked: keys.length, problems };
    }, RACES);
    await writeFile(resolve(out, 'kontrola-tekstur.json'), JSON.stringify(report, null, 2));
    console.log(`kontrola tekstur: ${report.checked} sprawdzonych, problemów: ${report.problems.length}`);
    for (const p of report.problems.slice(0, 40)) console.log('  ', p.key, p.issue);
    if (report.problems.length) failed = true;
  }

  if (errors.length) { console.error('Błędy strony:', errors.slice(0, 10)); failed = true; }
  console.log(`zrzuty (${shots.length}) w ${out}: ${shots.join(', ')}`);
} finally {
  await browser?.close();
  await server.close();
}
if (failed) process.exitCode = 1;
