// Rozwój osad w prawdziwym rendererze: zaplecze Koszar czterech ras (atlas tekstur i dzielnice
// wojskowe na mapie), osady na kolejnych etapach rozwoju, trwająca budowa i rozbudowa z rusztowaniami,
// a na koniec przebieg w interfejsie: rozbudowa w Gród, postawienie Stajni, szkolenie jeźdźca i Pobór.
// Sprawdza też, że żadna nowa tekstura nie jest pusta ani ucięta na krawędzi płótna.
// Użycie: node --import tsx scripts/verify-settlements.mjs [--out=test-results/settlements] [--only=atlas] [--port=5241]
// Na Windows: CHROMIUM_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe" (domyślnie, jeśli istnieje)
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, arg('out', 'test-results/settlements'));
const only = arg('only', '');
const port = Number(arg('port', '5241'));
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }
const winChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync(winChrome) ? winChrome : '/opt/pw-browsers/chromium');
const RACES = [['humans', 'kin'], ['orcs', 'orc'], ['elves', 'elf'], ['dwarves', 'dwarf']];
const want = (name) => !only || only.split(',').some((o) => name.startsWith(o));

await mkdir(out, { recursive: true });
const server = await createServer({ root, logLevel: 'error', cacheDir: resolve(root, 'node_modules', `.vite-settle-${port}`), server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: false, watch: { ignored: ['**/*'] } } });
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

  await page.evaluate(async () => {
    const mods = {
      mapgen: await import('/src/sim/mapgen.ts'),
      build: await import('/src/sim/build.ts'),
      world: await import('/src/sim/world.ts'),
      vision: await import('/src/sim/vision.ts'),
      buildings: await import('/src/content/buildings.ts'),
      settlementArt: await import('/src/render/settlementArt.ts'),
      military: await import('/src/sim/military.ts'),
    };
    window.__m = mods;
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
      const b = { id: mods.world.newId(s), type, faction: f, settlementId: st.id, x, y, progress, workers: mods.buildings.BUILDINGS[type].workers, hp: mods.buildings.BUILDINGS[type].hp, cooldown: 0, lastAttacked: -99 };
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
      delete s.multiplayer;
      for (const f of s.factions) if (f.ai) { f.ai.demandAt = 1e9; f.ai.diploAt = 1e9; f.ai.thinkAt = 1e9; }
      window.game.start(s);
      window.game.setSpeed(0);
      const d = mods.world.derived(s);
      d.visible.fill(1);
      d.visionVersion++;
      document.getElementById('ui').style.visibility = window.__keepUi ? '' : 'hidden';
      for (const el of document.querySelectorAll('body > div:not(#game):not(#ui)')) el.style.visibility = window.__keepUi ? '' : 'hidden';
    };
  });

  const view = async (x, y, zoom) => {
    await page.evaluate(({ x, y, zoom }) => window.scene.cameras.main.setZoom(zoom).centerOn(x * 32, y * 32), { x, y, zoom });
    await page.waitForTimeout(600);
  };
  const shot = async (name) => { const path = resolve(out, `${name}.png`); await page.screenshot({ path }); shots.push(name); };

  // --- 1. Atlas: Koszary i pięć budowli zaplecza każdej rasy, powiększone ×4 z prawdziwych tekstur
  if (want('atlas')) {
    const scaleArg = Number(arg('scale', '4'));
    const raceArg = arg('race', '');
    const result = await page.evaluate(({ races, scale }) => {
      const { settlementArt, military } = window.__m;
      const types = ['barracks', ...military.FACILITIES];
      const cell = 26 * scale;
      const cv = document.createElement('canvas');
      cv.width = types.length * cell + 20;
      cv.height = races.length * (cell + 18) + 20;
      const c = cv.getContext('2d');
      c.fillStyle = '#5d7a45';
      c.fillRect(0, 0, cv.width, cv.height);
      c.imageSmoothingEnabled = false;
      const problems = [];
      races.forEach(([race, style], r) => {
        types.forEach((type, i) => {
          const key = settlementArt.ensureBuildingTexture(window.scene, type, style, '#f2a541');
          const src = window.scene.textures.get(key).getSourceImage();
          const x = 10 + i * cell, y = 10 + r * (cell + 18);
          c.drawImage(src, x, y, src.width * scale, src.height * scale);
          c.fillStyle = '#fff';
          c.font = '12px sans-serif';
          c.fillText(`${race} · ${type}`, x + 2, y + cell + 12);
          // kontrola: tekstura niepusta, nic nie dotyka krawędzi
          const t = document.createElement('canvas');
          t.width = src.width; t.height = src.height;
          const tc = t.getContext('2d');
          tc.drawImage(src, 0, 0);
          const d = tc.getImageData(0, 0, src.width, src.height).data;
          let solid = 0, edge = 0;
          for (let yy = 0; yy < src.height; yy++) for (let xx = 0; xx < src.width; xx++) {
            const a = d[(yy * src.width + xx) * 4 + 3];
            if (a < 200) continue;
            solid++;
            if (xx === 0 || yy === 0 || xx === src.width - 1 || yy === src.height - 1) edge++;
          }
          if (solid < 40) problems.push(`${race}/${type}: pusta tekstura (${solid})`);
          if (edge) problems.push(`${race}/${type}: rysunek dotyka krawędzi (${edge} px)`);
        });
      });
      return { url: cv.toDataURL('image/png'), problems };
    }, { races: RACES.filter(([r, st]) => !raceArg || raceArg === r || raceArg === st), scale: scaleArg });
    const atlasName = `atlas-zaplecze${raceArg ? `-${raceArg}` : ''}`;
    await writeFile(resolve(out, `${atlasName}.png`), Buffer.from(result.url.split(',')[1], 'base64'));
    shots.push(atlasName);
    if (result.problems.length) { failed = true; console.error(result.problems.join('\n')); }
  }

  // --- 2. Dzielnica wojskowa: Warownia z Koszarami i całym zapleczem, każda rasa
  if (want('dzielnica')) {
    for (const [race] of RACES) {
      await page.evaluate((race) => {
        const { build } = window.__m;
        const s = window.__flat(321);
        const f = window.__ids[race];
        const st = build.createSettlement(s, f, 30, 20, true);
        st.level = 3; st.pop = 36; st.spec = 'fortress';
        const add = (t, x, y, p = 1) => window.__add(s, t, f, st, x, y, p);
        for (const [dx, dy] of [[-2, -1], [-1, -2], [1, -2], [-3, 1], [-2, 2], [2, 2]]) add('huts', 30 + dx, 20 + dy);
        add('barracks', 34, 21);
        add('drillyard', 36, 22); add('stables', 35, 24); add('siegeworks', 33, 24); add('infirmary', 37, 20); add('mistyard', 32, 23, 0.55);
        add('tower', 37, 17); add('farm', 26, 23); add('farm', 27, 23); add('lumber', 25, 18);
        window.__show(s);
      }, race);
      await view(33, 21, 2); await shot(`dzielnica-${race}`);
      await view(31, 21, 1); await shot(`dzielnica-${race}-zwykle-przyblizenie`);
    }
  }
  // --- 3. Etapy rozwoju: Osada z Koszarami, Gród (Spichlerz) ze Stajniami i Lazaretem, Warownia (Twierdza) z pełnym zapleczem
  if (want('rozwoj')) {
    await page.evaluate((races) => {
      const { build } = window.__m;
      const s = window.__flat(404);
      races.forEach(([race], row) => {
        const f = window.__ids[race];
        const stages = [
          { level: 1, spec: null, fac: [] },
          { level: 2, spec: 'granary', fac: ['stables', 'infirmary'] },
          { level: 3, spec: 'fortress', fac: ['drillyard', 'stables', 'siegeworks', 'mistyard'] },
        ];
        stages.forEach((stage, k) => {
          const x = 12 + k * 16, y = 10 + row * 13;
          const st = build.createSettlement(s, f, x, y, k === 0);
          st.level = stage.level; st.spec = stage.spec; st.pop = 10 + stage.level * 9;
          const add = (t, dx, dy, p = 1) => window.__add(s, t, f, st, x + dx, y + dy, p);
          for (const [dx, dy] of [[-2, -1], [-1, -2], [1, -2], [-3, 1], [-2, 2], [2, -1]].slice(0, 2 + stage.level * 2)) add('huts', dx, dy);
          add('farm', -4, 3); add('farm', -3, 3); add('farm', -4, 4); add('lumber', -5, -1);
          add('barracks', 3, 1);
          const spots = [[5, 2], [3, 3], [5, 0], [1, 3]];
          stage.fac.forEach((t, i) => add(t, spots[i][0], spots[i][1]));
          if (stage.level >= 2) add('tower', 1, -4);
          if (stage.level >= 3) { add('tower', 5, -3); add('armory', -1, 3); }
          if (stage.level === 2) add('mill', -2, 4);
        });
      });
      window.__show(s);
    }, RACES);
    for (let row = 0; row < RACES.length; row++) { await view(28, 10.5 + row * 13, 1); await shot(`rozwoj-${RACES[row][0]}`); }
    await view(28, 10 + 1.5 * 13, 0.5); await shot('rozwoj-oddalenie');
  }

  // --- 4. Budowa i rozbudowa w toku: rusztowania, budowle wyrastające od dołu i rusztowania wokół ogniska
  if (want('budowa')) {
    await page.evaluate((races) => {
      const { build } = window.__m;
      const s = window.__flat(505);
      races.forEach(([race], row) => {
        const f = window.__ids[race];
        const a = build.createSettlement(s, f, 10, 9 + row * 11, row === 0);
        a.level = 1; a.pop = 20; a.raise = { level: 2, left: 22, total: 45, spec: 'forge' };
        const b = build.createSettlement(s, f, 26, 9 + row * 11, false);
        b.level = 2; b.spec = 'port'; b.pop = 30; b.raise = { level: 3, left: 60, total: 75 };
        const add = (st, t, dx, dy, p) => window.__add(s, t, f, st, st.x + dx, st.y + dy, p);
        add(a, 'barracks', 3, 0, 1); add(a, 'stables', 4, 2, 0.25); add(a, 'huts', -2, 1, 0.6); add(a, 'infirmary', 2, 3, 0.9);
        add(b, 'barracks', 3, 1, 0.5); add(b, 'huts', -2, 1, 1); add(b, 'huts', -1, -2, 0.1); add(b, 'mistyard', -3, 2, 0.7);
      });
      window.__show(s);
    }, RACES);
    await view(18, 9.5, 1.5); await shot('budowa-ludzie-orkowie');
    await view(11.5, 10, 3); await shot('budowa-zblizenie-ludzie');
    await view(11.5, 32, 3); await shot('budowa-zblizenie-elfy');
    await view(18, 31.5, 1.5); await shot('budowa-elfy-krasnoludy');
  }
  // --- 5. Prawdziwa gra z menu: Koszary, rozbudowa w Gród (Spichlerz) w rusztowaniach, Stajnie z panelu
  // osady, jeździec z przycisku, Pobór i blokady szkolenia. Klikamy prawdziwy interfejs.
  if (want('gra')) {
    const report = {};
    const advance = async (seconds) => {
      await page.evaluate(async (n) => {
        const { tick } = await import('/src/sim/sim.ts');
        const { fxQueue } = await import('/src/sim/world.ts');
        const s = window.game.state;
        for (let i = 0; i < n && !s.outcome; i++) { if (s.events.length) s.events.length = 0; tick(s); fxQueue.length = 0; }
      }, Math.round(seconds * 10));
      await page.waitForTimeout(500);
    };
    const clickTile = async (t) => {
      await page.evaluate((t) => { window.scene.cameras.main.setZoom(1.5).centerOn((t.x + 0.5) * 32, (t.y + 0.5) * 32); }, t);
      await page.waitForTimeout(600);
      const pos = await page.evaluate((t) => { const p = window.scene.worldToScreen(t.x + 0.5, t.y + 0.5); const r = document.querySelector('#game canvas').getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; }, t);
      await page.mouse.click(pos.x, pos.y);
      await page.waitForTimeout(400);
    };
    /** wolne pole pod budowlę według zasad gry, najbliżej punktu */
    const spotFor = (type, near, max = 4) => page.evaluate(async ({ type, near, max }) => {
      const { placementError } = await import('/src/sim/build.ts');
      const s = window.game.state;
      for (let r = 1; r <= max; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = near.x + dx, y = near.y + dy;
        if (!placementError(s, 0, type, x, y)) return { x, y };
      }
      return null;
    }, { type, near, max });
    await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 60000 });
    await page.click('#ui [data-act=new]');
    await page.click('#ui [data-act=start]');
    await page.waitForFunction(() => window.game.state && window.game.state.time > 0.5, null, { timeout: 60000 });
    const cap = await page.evaluate(() => {
      const s = window.game.state;
      window.game.setSpeed(0);
      s.factions[0].res = { food: 400, mat: 600, ess: 200 };
      s.tide.calmUntil = s.time + 3600;
      for (const f of s.factions) if (f.ai) f.ai.attackAt = 1e9;
      const c = s.settlements.find((st) => st.faction === 0 && st.isCapital);
      c.pop = 24;
      return { id: c.id, x: c.x, y: c.y };
    });
    // Koszary z paska budowy
    const barSpot = await spotFor('barracks', cap, 3);
    await page.click('#ui [data-act=build-group][data-v=army]');
    await page.click('#ui [data-act=build][data-id=barracks]');
    await clickTile(barSpot);
    await page.evaluate(() => window.game.mode.kind !== 'select' && window.game.setMode({ kind: 'select' }));
    await advance(20);
    report.barracks = await page.evaluate(() => window.game.state.buildings.some((b) => b.faction === 0 && b.type === 'barracks' && b.progress >= 1));
    /** klik w ognisko osady; zapisujemy, czy prawdziwy klik zaznaczył osadę (w razie chybienia zaznaczamy ją z kodu) */
    const selectTown = async () => {
      await clickTile(cap);
      const hit = await page.evaluate((id) => window.game.selection.settlement === id, cap.id);
      report.clicks = (report.clicks ?? 0) + (hit ? 1 : 0);
      if (!hit) await page.evaluate((id) => window.game.select({ settlement: id }), cap.id);
      await page.waitForTimeout(400);
    };
    // panel osady: rozbudowa, zaplecze, szkolenie
    await selectTown();
    await page.waitForSelector('#ui .sel .growth');
    await shot('gra-1-panel-osady');
    report.lockedRider = await page.evaluate(() => document.querySelector('#ui [data-act=train][data-id=rider] .lock')?.textContent ?? null);
    // rozbudowa w Gród ze specjalizacją Spichlerz: rusztowania i pasek postępu
    await page.evaluate(() => { const s = window.game.state; s.factions[0].res = { food: 400, mat: 600, ess: 200 }; });
    await page.click('#ui [data-act=upgrade][data-v=granary]');
    await advance(15);
    report.raise = await page.evaluate((id) => window.game.state.settlements.find((st) => st.id === id).raise ?? null, cap.id);
    await page.evaluate((t) => window.scene.cameras.main.setZoom(2).centerOn((t.x + 0.5) * 32, (t.y + 0.5) * 32), cap);
    await page.waitForTimeout(700);
    await shot('gra-2-rozbudowa-trwa');
    await advance(32);
    report.level = await page.evaluate((id) => window.game.state.settlements.find((st) => st.id === id).level, cap.id);
    // badanie Jeździectwa w państwie, potem Stajnie z karty zaplecza w panelu osady
    await page.evaluate(async () => {
      const { cmdResearch } = await import('/src/sim/commands.ts');
      const s = window.game.state;
      s.factions[0].res = { food: 400, mat: 600, ess: 200 };
      cmdResearch(s, 'riding');
    });
    await selectTown();
    // zaplecze Koszar to zwijana sekcja panelu osady: gracz rozwija ją, gdy chce coś przy Koszarach postawić
    await page.evaluate(() => { const d = document.querySelector('#ui .sel details[data-fold="settlement.facilities"]'); if (d && !d.open) d.querySelector('summary').click(); });
    await page.waitForSelector('#ui .faccard[data-id=stables]');
    await shot('gra-3-grod-zaplecze');
    const bar = await page.evaluate(() => { const b = window.game.state.buildings.find((x) => x.faction === 0 && x.type === 'barracks'); return { x: b.x, y: b.y }; });
    const stableSpot = await spotFor('stables', bar, 3);
    await page.click('#ui .faccard[data-id=stables]');
    await clickTile(stableSpot);
    await page.evaluate(() => window.game.mode.kind !== 'select' && window.game.setMode({ kind: 'select' }));
    await advance(6);
    await page.evaluate((t) => window.scene.cameras.main.setZoom(2).centerOn((t.x + 0.5) * 32, (t.y + 0.5) * 32), stableSpot);
    await page.waitForTimeout(700);
    await shot('gra-4-stajnie-w-budowie');
    await advance(20);
    // świat z hodowlą: jeździec potrzebuje ujeżdżonego bladoroga; łańcuch odłowu sprawdza verify:mounts
    await page.evaluate(() => { const b = window.game.state.buildings.find((x) => x.faction === 0 && x.type === 'stables'); if (window.game.state.flags.mounts && b) b.pen = { ready: 3, prep: [], young: [] }; });
    // jeździec z przycisku szkolenia
    await selectTown();
    await page.waitForSelector('#ui [data-act=train][data-id=rider]:not(.dis)');
    await page.click('#ui [data-act=train][data-id=rider]');
    report.queue = await page.evaluate((id) => window.game.state.settlements.find((st) => st.id === id).queue.map((q) => [q.unit, Math.round(q.left)]), cap.id);
    await advance(20);
    report.riders = await page.evaluate(() => window.game.state.units.filter((u) => u.faction === 0 && u.type === 'rider').length);
    await selectTown();
    await shot('gra-5-grod-z-jezdzcem');
    // Pobór: jeźdźcy w stałym składzie, wiersz mówi, która osada ich szkoli
    await page.keyboard.press('KeyR');
    await page.waitForSelector('#ui .command-dock');
    await page.click('#ui [data-act=plan][data-op=keep][data-u=rider][data-d="5"]');
    await page.click('#ui [data-act=plan][data-op=keep][data-u=mistwalker][data-d="1"]').catch(() => {});
    await page.waitForTimeout(500);
    report.poborRider = await page.evaluate(() => [...document.querySelectorAll('#ui .command-dock .prow')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()).filter((t) => /Jeździec|Mgłochód/.test(t)));
    await shot('gra-6-pobor');
    console.log('przebieg gry:', JSON.stringify(report));
    const ok = report.barracks && report.lockedRider && report.raise?.level === 2 && report.level === 2 && report.queue?.some(([u]) => u === 'rider') && report.riders >= 1;
    if (!ok) { failed = true; console.error('Przebieg gry nie przeszedł'); }
    await writeFile(resolve(out, 'gra.json'), JSON.stringify(report, null, 2));
  }
  // --- 6. Multiplayer przez prawdziwy serwer: gość (Elfy) rozbudowuje osadę w Gród, stawia Koszary i Stajnie
  // kliknięciami, szkoli jeźdźca; gospodarz (Krasnoludy) widzi rusztowania sąsiada, ale nie jego specjalizację.
  if (want('multiplayer')) {
    const { createHost } = await import('../server/index.ts');
    const { tick } = await import('../src/sim/sim.ts');
    const { placementError } = await import('../src/sim/build.ts');
    const dir = await mkdtemp(resolve(tmpdir(), 'mgla-settle-'));
    const host = await createHost({ port: 0, dataDir: dir, root });
    const mpPort = port + 1;
    const vite = await createServer({ root, logLevel: 'error', cacheDir: resolve(root, 'node_modules', `.vite-settle-${mpPort}`), server: { host: '127.0.0.1', port: mpPort, strictPort: true, open: false, hmr: false, watch: { ignored: ['**/*'] },
      proxy: { '/api': { target: host.localUrl, changeOrigin: true, headers: { origin: host.localUrl } }, '/socket': { target: host.localUrl, changeOrigin: true, ws: true, headers: { origin: host.localUrl } } } } });
    const mp = {};
    try {
      await vite.listen();
      const pages = [];
      for (let i = 0; i < 2; i++) {
        const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
        p.on('pageerror', (e) => errors.push(`${i ? 'gość' : 'gospodarz'}: ${e.message}`));
        await p.goto(`http://127.0.0.1:${mpPort}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
        await p.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 120000 });
        await p.evaluate(async () => { window.net = (await import('/src/net/client.ts')).network; });
        pages.push(p);
      }
      const [a, b] = pages;
      await a.evaluate(() => window.net.create('Gospodarz', 2, 0, 0.85));
      await a.waitForFunction(() => window.net.lobby?.seats.length === 1);
      const invite = await a.evaluate(() => ({ id: window.net.lobby.id, token: window.net.inviteUrl.split('.').at(-1) }));
      await b.evaluate((c) => window.net.connect(c, 'Gość'), invite);
      await b.waitForFunction(() => window.net.lobby?.seats.length === 2);
      // nowe partie: obaj gracze prowadzą Ludzi (różnią się barwami); dawne rasy nie są do wyboru
      for (const p of pages) await p.evaluate(() => window.net.send('ready', { ready: true }));
      await a.waitForFunction(() => window.net.lobby.seats.every((s) => s.ready));
      await a.evaluate(() => window.net.send('start'));
      for (const p of pages) await p.waitForFunction(() => window.game.state?.network, null, { timeout: 60000 });
      const lobby = host.lobbies.get(invite.id);
      const s = lobby.state;
      lobby.speed = 0;
      const [ha, hb] = s.multiplayer.humans;
      const step = async (seconds) => {
        for (let i = 0; i < seconds * 10; i++) tick(s);
        s.events.length = 0;
        host.broadcast(lobby, [], true);
        await b.waitForTimeout(700);
      };
      for (const f of [ha, hb]) s.factions[f].res = { food: 400, mat: 600, ess: 300 };
      s.factions[hb].discoveries.push('riding');
      const gcap = s.settlements.find((st) => st.faction === hb && st.isCapital);
      gcap.pop = 24;
      // oddział gospodarza stoi przy osadzie gościa: widzi ją, ale nie jej wyborów
      const scout = s.units.find((u) => u.faction === ha && u.type === 'scout');
      // zwiadowca widzi na 8 pól: staje 6 pól od ogniska, poza zasięgiem garnizonu, w postawie obronnej
      const sx = gcap.x + (gcap.x + 7 < s.map.w ? 6.5 : -5.5), sy = gcap.y + 0.5;
      Object.assign(scout, { x: sx, y: sy, guardX: sx, guardY: sy, order: null, autoTarget: null, stance: 'defensive', path: [], pathIdx: 0 });
      await step(1);
      // gość klika w swoją osadę i wybiera Spichlerz
      await b.evaluate((id) => window.game.select({ settlement: id }), gcap.id);
      await b.waitForSelector('#ui [data-act=upgrade][data-v=granary]');
      await b.click('#ui [data-act=upgrade][data-v=granary]');
      for (let i = 0; i < 40 && !gcap.raise; i++) await b.waitForTimeout(50);
      mp.raiseOnServer = gcap.raise ? { ...gcap.raise } : null;
      await step(10);
      mp.hostSeesRaise = await a.evaluate((id) => { const st = window.game.state.settlements.find((x) => x.id === id); return st ? { raise: !!st.raise, spec: st.raise?.spec ?? null } : null; }, gcap.id);
      mp.guestSeesSpec = await b.evaluate(() => window.game.state.settlements.find((x) => x.faction === 0 && x.isCapital)?.raise?.spec ?? null);
      await b.evaluate((t) => window.scene.cameras.main.setZoom(2).centerOn((t.x + 0.5) * 32, (t.y + 0.5) * 32), gcap);
      await b.waitForTimeout(800);
      await b.screenshot({ path: resolve(out, 'mp-gosc-rozbudowa.png') }); shots.push('mp-gosc-rozbudowa');
      await a.evaluate((t) => window.scene.cameras.main.setZoom(2).centerOn((t.x + 0.5) * 32, (t.y + 0.5) * 32), gcap);
      await a.waitForTimeout(800);
      await a.screenshot({ path: resolve(out, 'mp-gospodarz-widzi-sasiada.png') }); shots.push('mp-gospodarz-widzi-sasiada');
      await step(36);
      mp.level = gcap.level;
      // Koszary i Stajnie z panelu gościa: tryb budowy z karty, pole wskazane na mapie (rozkaz idzie na serwer)
      const spot = (type, near, r) => {
        for (let d = 1; d <= r; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
          if (!placementError(s, hb, type, near.x + dx, near.y + dy)) return { x: near.x + dx, y: near.y + dy };
        }
        return null;
      };
      const clickGuest = async (t) => {
        await b.bringToFront();
        await b.evaluate((t) => window.scene.cameras.main.setZoom(1.5).centerOn((t.x + 0.5) * 32, (t.y + 0.5) * 32), t);
        await b.waitForTimeout(700);
        const pos = await b.evaluate((t) => { const p = window.scene.worldToScreen(t.x + 0.5, t.y + 0.5); const r = document.querySelector('#game canvas').getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; }, t);
        await b.mouse.click(pos.x, pos.y);
        await b.waitForTimeout(500);
      };
      const bs = spot('barracks', gcap, 3);
      await b.click('#ui [data-act=build-group][data-v=army]');
      await b.click('#ui [data-act=build][data-id=barracks]');
      await clickGuest(bs);
      await b.evaluate(() => window.game.mode.kind !== 'select' && window.game.setMode({ kind: 'select' }));
      await step(20);
      const bar = s.buildings.find((x) => x.faction === hb && x.type === 'barracks');
      mp.barracks = !!bar && bar.progress >= 1;
      await b.evaluate((id) => window.game.select({ settlement: id }), gcap.id);
      await b.evaluate(() => { const d = document.querySelector('#ui .sel details[data-fold="settlement.facilities"]'); if (d && !d.open) d.querySelector('summary').click(); });
      await b.waitForSelector('#ui .faccard[data-id=stables]');
      const ss = spot('stables', bar, 3);
      await b.click('#ui .faccard[data-id=stables]');
      await clickGuest(ss);
      await b.evaluate(() => window.game.mode.kind !== 'select' && window.game.setMode({ kind: 'select' }));
      await step(24);
      mp.stables = s.buildings.some((x) => x.faction === hb && x.type === 'stables' && x.progress >= 1);
      // świat z hodowlą: wierzchowiec na wybiegu (łańcuch odłowu sprawdza verify:mounts)
      const guestStable = s.buildings.find((x) => x.faction === hb && x.type === 'stables');
      if (s.flags.mounts && guestStable) { guestStable.pen = { ready: 1, prep: [], young: [] }; await step(1); }
      await b.evaluate((id) => window.game.select({ settlement: id }), gcap.id);
      await b.waitForSelector('#ui [data-act=train][data-id=rider]:not(.dis)');
      await b.click('#ui [data-act=train][data-id=rider]');
      for (let i = 0; i < 40 && !gcap.queue.length; i++) await b.waitForTimeout(50);
      mp.queued = gcap.queue.map((q) => q.unit);
      // Jeździec Ludzi szkoli się dłużej niż dawnych ras (ok. 20 s)
      await step(25);
      mp.riders = s.units.filter((u) => u.faction === hb && u.type === 'rider').length;
      await b.evaluate((t) => window.scene.cameras.main.setZoom(2).centerOn((t.x + 0.5) * 32, (t.y + 0.5) * 32), bar);
      await b.waitForTimeout(800);
      await b.screenshot({ path: resolve(out, 'mp-gosc-stajnie-jezdziec.png') }); shots.push('mp-gosc-stajnie-jezdziec');
      console.log('multiplayer:', JSON.stringify(mp));
      const ok = mp.raiseOnServer?.spec === 'granary' && mp.hostSeesRaise?.raise && mp.hostSeesRaise.spec === null && mp.guestSeesSpec === 'granary' && mp.level === 2 && mp.barracks && mp.stables && mp.queued.includes('rider') && mp.riders >= 1;
      if (!ok) { failed = true; console.error('Multiplayer nie przeszedł'); }
      await writeFile(resolve(out, 'multiplayer.json'), JSON.stringify(mp, null, 2));
    } finally {
      await vite.close();
      await host.close?.();
    }
  }
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await browser?.close();
  await server.close();
}
if (errors.length) { failed = true; console.error('Błędy strony:\n' + errors.join('\n')); }
console.log(`zrzuty (${shots.length}) w ${out}: ${shots.join(', ')}`);
process.exit(failed ? 1 : 0);
