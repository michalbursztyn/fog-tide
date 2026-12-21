// Zrzuty z prawdziwego renderera: mury trzech kultur, bramy, wieże w murze, nowe machiny, wybuch Pękacza,
// promienie Soczewnicy, podgląd muru przeciąganego myszą, szyk oddziału i panel wieży.
// Chromium bez GPU rysuje programowo (SwiftShader); zrzuty służą do oceny wyglądu, nie wydajności.
// Użycie: node --import tsx scripts/verify-siege-render.mjs [--out=test-results/siege-render]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, arg('out', 'test-results/siege-render'));
const port = Number(arg('port', '5212'));
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }

await mkdir(out, { recursive: true });
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser;
const errors = [];
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 60000 });
  await page.waitForTimeout(500);

  // Scena: trzy stolice poziomu 3 otoczone murem z bramami i wieżami, osada poziomu 2 bez muru,
  // oblegające machiny każdej kultury i mieszany oddział Pobratymców.
  const info = await page.evaluate(async () => {
    const { createWorld } = await import('/src/sim/mapgen.ts');
    const { createSettlement, spawnUnit, recomputeTerritory } = await import('/src/sim/build.ts');
    const { rebuildIndex, newId } = await import('/src/sim/world.ts');
    const { updateVision } = await import('/src/sim/vision.ts');
    const { BUILDINGS } = await import('/src/content/buildings.ts');
    const s = createWorld(777, 0.85);
    s.units = []; s.sites = []; s.events = []; s.settlements = []; s.buildings = [];
    const { w } = s.map;
    for (let y = 14; y < 60; y++) for (let x = 20; x < 116; x++) s.map.terrain[y * w + x] = 2;
    const add = (type, f, st, x, y) => s.buildings.push({ id: newId(s), type, faction: f, settlementId: st.id, x, y, progress: 1, workers: 0, hp: BUILDINGS[type].hp, cooldown: 0, lastAttacked: -99 });
    const town = (f, cx, cy, level, walls) => {
      const st = createSettlement(s, f, cx, cy, level === 3);
      st.level = level; st.pop = level * 8;
      for (const [dx, dy] of [[-2, -1], [2, -1], [-1, 2], [2, 2]]) add('huts', f, st, cx + dx, cy + dy);
      add('barracks', f, st, cx - 2, cy + 1);
      if (!walls) return st;
      const r = 4;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.round(Math.hypot(dx, dy)) !== r) continue;
        const gate = (dx === 0 || dy === 0);
        const tower = Math.abs(dx) === 3 && Math.abs(dy) === 3 && dy < 0;
        add(gate ? 'gate' : tower ? 'tower' : 'wall', f, st, cx + dx, cy + dy);
      }
      return st;
    };
    town(0, 40, 30, 3, true);
    town(1, 66, 30, 3, true);
    town(2, 92, 30, 3, true);
    town(0, 40, 48, 2, false);
    // oblężenie: tarany Pobratymców pod murem Grzybni, Pękacze pod Szklanymi, Soczewnice pod Pobratymcami
    for (let i = 0; i < 3; i++) spawnUnit(s, 'ram', 0, 60.5 + i * 0.9, 25.6 + i * 0.7);
    for (let i = 0; i < 4; i++) spawnUnit(s, 'warden', 0, 59.2 + i * 0.8, 27.5 + (i % 2) * 0.6);
    for (let i = 0; i < 4; i++) spawnUnit(s, 'burster', 1, 86.4 + (i % 2) * 0.8, 27.2 + i * 0.9);
    for (let i = 0; i < 3; i++) spawnUnit(s, 'lens', 2, 46.6 + i * 0.6, 25 + i * 0.9);
    for (let i = 0; i < 4; i++) spawnUnit(s, 'shard', 2, 47.5 + i * 0.7, 27.5);
    // oddział do pokazu szyku
    const army = [];
    for (let i = 0; i < 8; i++) army.push(spawnUnit(s, 'warden', 0, 26 + (i % 4) * 0.9, 40 + Math.floor(i / 4)));
    for (let i = 0; i < 8; i++) army.push(spawnUnit(s, 'slinger', 0, 27 + (i % 4) * 0.9, 42.5 + Math.floor(i / 4)));
    for (let i = 0; i < 2; i++) army.push(spawnUnit(s, 'ram', 0, 25 + i, 45));
    for (const f of s.factions) { f.res.mat = 400; f.res.food = 400; }
    s.map.explored.fill(1);
    recomputeTerritory(s);
    rebuildIndex(s);
    updateVision(s);
    window.game.start(s);
    window.game.setSpeed(0);
    window.siegeArmy = army.map((u) => u.id);
    return { walls: s.buildings.filter((b) => BUILDINGS[b.type].wall).length, units: s.units.length };
  });
  assert.ok(info.walls > 60);

  const hideUi = async (hide) => page.evaluate((hide) => {
    document.querySelector('#ui').style.display = hide ? 'none' : '';
    for (const key of ['fog', 'terr', 'mist']) window.scene.layers.overlays[key]?.img.setVisible(!hide);
  }, hide);
  const view = async (x, y, zoom) => { await page.evaluate(({ x, y, zoom }) => window.scene.cameras.main.setZoom(zoom).centerOn(x * 32, y * 32), { x, y, zoom }); await page.waitForTimeout(350); };
  const shot = async (name) => { await page.screenshot({ path: resolve(out, `${name}.png`) }); };

  await hideUi(true);
  await view(66, 32, 0.95); await shot('mury-trzy-kultury');
  await view(40.5, 30.5, 2.4); await shot('mur-pobratymcow-soczewnice');
  await view(66.5, 30.5, 2.4); await shot('mur-grzybni-tarany');
  await view(92.5, 30.5, 2.4); await shot('mur-szklanych-packacze');
  await view(40.5, 48.5, 2.2); await shot('osada-poziom-2-palisada');

  // wybuch Pękacza: prawdziwy efekt ze sceny (kolejka efektów symulacji)
  await view(88, 28, 2.4);
  await page.evaluate(async () => { const { fxQueue } = await import('/src/sim/world.ts'); fxQueue.push({ kind: 'burst', x: 88.5, y: 27.5, radius: 2 }); });
  await page.waitForTimeout(140); await shot('wybuch-packacza');

  // szyk: prawdziwy rozkaz ruchu i kilka sekund prawdziwej pętli gry
  await page.evaluate(async () => {
    const { cmdMove } = await import('/src/sim/commands.ts');
    const s = window.game.state;
    const units = s.units.filter((u) => window.siegeArmy.includes(u.id));
    cmdMove(s, units, 30, 37);
    for (const u of s.units) if (!window.siegeArmy.includes(u.id)) { u.order = null; u.path = []; }
    window.game.setSpeed(1);
  });
  await page.waitForTimeout(9000);
  await page.evaluate(() => window.game.setSpeed(0));
  await view(30, 37, 2.2); await shot('szyk-oddzialu');
  const formation = await page.evaluate(() => {
    const s = window.game.state;
    return s.units.filter((u) => window.siegeArmy.includes(u.id)).map((u) => ({ type: u.type, x: +u.x.toFixed(1), y: +u.y.toFixed(1) }));
  });

  // interfejs: panel wieży i podgląd muru przeciąganego myszą (z mgłą wojny jak w grze)
  await hideUi(false);
  await view(40.5, 31, 2);
  const tower = await page.evaluate(() => {
    const t = window.game.state.buildings.find((b) => b.faction === 0 && b.type === 'tower');
    window.game.select({ building: t.id });
    return t.id;
  });
  await page.waitForTimeout(300);
  await page.mouse.move(1270, 790);
  await shot('panel-wiezy');
  const panel = await page.locator('.sel').innerText();
  assert.ok(panel.includes('Ostrzał'), panel);

  await page.evaluate(() => { window.game.select({ units: [] }); window.game.setMode({ kind: 'build', type: 'wall' }); });
  await view(40.5, 48.5, 2.2);
  const at = (tx, ty) => page.evaluate(({ tx, ty }) => {
    const cam = window.scene.cameras.main;
    const wx = tx * 32 + 16, wy = ty * 32 + 16;
    return { x: cam.width / 2 + (wx - cam.midPoint.x) * cam.zoom, y: cam.height / 2 + (wy - cam.midPoint.y) * cam.zoom };
  }, { tx, ty });
  const a = await at(36, 44); const b = await at(45, 44);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, a.y, { steps: 4 }); await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.waitForTimeout(250); await shot('mur-przeciaganie-podglad');
  await page.mouse.up();
  await page.waitForTimeout(250);
  const line = await page.evaluate(() => window.game.state.buildings.filter((b) => b.y === 44 && (b.type === 'wall')).length);
  await page.evaluate(() => window.game.setMode({ kind: 'select' }));
  await page.waitForTimeout(250); await shot('mur-przeciaganie-postawiony');
  assert.ok(line >= 5, `postawiono ${line} odcinków`);

  const result = { info, towerSelected: tower, wallsFromDrag: line, formation, errors };
  await writeFile(resolve(out, 'wynik.json'), JSON.stringify(result, null, 1));
  console.log(JSON.stringify({ ...result, formation: formation.length }, null, 1));
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
