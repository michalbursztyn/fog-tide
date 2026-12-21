// Kontrola oczekiwanego wyglądu: piksele umocnień Ludzi i SI względem pełnej wersji 9677146,
// cztery prześwity bram wszystkich ras oraz atlas z rzeczywistych tekstur renderera.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire, stripTypeScriptTypes } from 'node:module';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, arg('out', 'test-results/integration-art'));
const port = Number(arg('port', '5284'));
const baseline = file => stripTypeScriptTypes(execFileSync('git', ['show', `9677146:src/render/${file}.ts`], { cwd: root, encoding: 'utf8' }));
const sources = { fort: baseline('fortificationArt'), tower: baseline('towerArt') };
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }
const winChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const server = await createServer({ root, logLevel: 'error', cacheDir: resolve(root, 'node_modules', `.vite-art-${port}`),
  server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: false, watch: { ignored: ['**/*'] } } });
await mkdir(out, { recursive: true });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH ?? (existsSync(winChrome) ? winChrome : '/opt/pw-browsers/chromium'),
    args: [`--use-angle=${process.env.CHROMIUM_ANGLE ?? 'swiftshader'}`, '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1200, height: 1080 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 120000 });
  const result = await page.evaluate(async sources => {
    window.game.setSpeed(0);
    window.scene.game.loop.sleep();
    const load = async text => {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
      try { return await import(/* @vite-ignore */ url); } finally { URL.revokeObjectURL(url); }
    };
    const fort = await load(sources.fort), tower = await load(sources.tower);
    const { pixelCanvas, makeTowerTexture } = await import('/src/render/textures.ts');
    const { ensureWallTexture, ensureBuildingTexture } = await import('/src/render/settlementArt.ts');
    const scene = window.scene, problems = [];
    let compared = 0;
    const pixels = key => {
      const c = scene.textures.get(key).getSourceImage();
      return c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    };
    const same = (a, b, what) => {
      const x = pixels(a), y = pixels(b);
      if (x.length !== y.length || x.some((v, i) => v !== y[i])) problems.push({ what, issue: 'obraz różni się od pełnej wersji 9677146' });
      compared++;
    };
    for (const style of ['kin', 'spore', 'glass']) for (const color of ['#f2a541', '#77b8f2']) {
      for (let mask = 0; mask < 256; mask++) for (const towers of [0, 5, 10, 80, 160]) for (const gate of [false, true]) {
        const key = ensureWallTexture(scene, style, color, mask, towers, gate);
        const { width, height, offsetX, offsetY } = fort.FORTIFICATION_CANVAS;
        pixelCanvas(scene, 'qa_reference', width, height, c => { c.translate(offsetX, offsetY); fort.drawFortification(c, style, color, mask, towers, gate); }, fort.fortificationOutline(style, mask, towers));
        same(key, 'qa_reference', `${style}/${color}/${mask}/${towers}/${gate}`);
        scene.textures.remove('qa_reference');
        scene.textures.remove(key);
      }
      const { width, height, offsetX, offsetY } = tower.TOWER_CANVAS;
      makeTowerTexture(scene, 'qa_tower_current', style, color);
      pixelCanvas(scene, 'qa_reference', width, height, c => { c.translate(offsetX, offsetY); tower.drawTower(c, style, color); });
      same('qa_tower_current', 'qa_reference', `wieża/${style}/${color}`);
      scene.textures.remove('qa_tower_current'); scene.textures.remove('qa_reference');
    }
    const rows = [], openings = [];
    for (const [style, name] of [['kin', 'Ludzie'], ['orc', 'Orkowie'], ['elf', 'Elfy'], ['dwarf', 'Krasnoludy'], ['spore', 'Grzybnia — SI'], ['glass', 'Szklani — SI']]) {
      const gates = [];
      for (const mask of [10, 5, 160, 80]) {
        for (const color of ['#f2a541', '#77b8f2']) {
          const key = ensureWallTexture(scene, style, color, mask, 0, true);
          const canvas = scene.textures.get(key).getSourceImage();
          const d = pixels(key);
          // Widoczny prześwit leży tuż nad środkiem pola: przedni filar zasłania jego dolną część.
          let clear = 0;
          for (let y = 28; y <= 30; y++) for (let x = 20; x <= 22; x++) if (d[(y * canvas.width + x) * 4 + 3] < 150) clear++;
          openings.push({ style, mask, color, clear });
          if (!clear) problems.push({ what: `${style}/${mask}/${color}`, issue: 'brama zasłania cały środek przejścia', profile: Array.from({ length: 13 }, (_, j) => Array.from({ length: 11 }, (_, i) => {
            const a = d[((j + 23) * canvas.width + i + 16) * 4 + 3];
            return a >= 150 ? '#' : a >= 45 ? '*' : '.';
          }).join('')) });
          if (color === '#f2a541') gates.push(scene.textures.getBase64(key));
        }
      }
      rows.push({ name, gates, tower: scene.textures.getBase64(ensureBuildingTexture(scene, 'tower', style, '#f2a541')) });
    }
    return { compared, openings, problems, rows };
  }, sources);
  const { rows, ...report } = result;
  await page.setContent(`<html lang="pl"><meta charset="utf-8"><style>body{background:#29332d;color:#ede6cf;font:18px Georgia;margin:24px}h1{font-size:26px;margin:0 0 12px}.row{display:grid;grid-template-columns:180px repeat(5,180px);align-items:center;height:145px;border-bottom:1px solid #5c6557}.head{height:40px;font:14px Arial;color:#c5c9b9}.art{display:flex;align-items:center;justify-content:center}img{width:auto;height:115px;image-rendering:pixelated}.label{font-size:19px}p{font:14px Arial;color:#c5c9b9}</style><h1>Umocnienia po integracji — rzeczywiste tekstury gry</h1><div class="row head"><span>Rasa / frakcja</span><span>Brama pozioma</span><span>Brama pionowa</span><span>Brama ukośna ↘</span><span>Brama ukośna ↗</span><span>Wieża</span></div>${rows.map(r => `<div class="row"><span class="label">${r.name}</span>${[...r.gates, r.tower].map(url => `<div class="art"><img src="${url}"></div>`).join('')}</div>`).join('')}<p>Przejścia sprawdzone w czterech kierunkach i dwóch kolorach graczy. Ludzie i SI porównani piksel po pikselu z wersją 9677146.</p></html>`);
  await page.screenshot({ path: resolve(out, 'atlas.png') });
  await writeFile(resolve(out, 'result.json'), JSON.stringify({ ...report, errors }, null, 2) + '\n');
  console.log(JSON.stringify({ compared: report.compared, openings: report.openings.length, problems: report.problems.slice(0, 10), errors }));
  assert.equal(report.compared, 15366);
  assert.equal(report.openings.length, 48);
  assert.deepEqual(report.problems, []);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
