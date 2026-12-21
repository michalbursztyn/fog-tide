// Atlas elementów umocnień ze wszystkich kultur, z prawdziwych tekstur gry (ten sam pixelCanvas i kontur).
// node --import tsx scripts/fortification-atlas.mjs --out=<katalog>
// Każdy element na osobnym polu, powiększony bez wygładzania: odcinki proste i ukośne, naroża,
// rozgałęzienia, końce, bramy we wszystkich osiach, połączenia z wieżą i sama wieża.
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const arg = (key, fallback) => process.argv.find((a) => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
const root = resolve(import.meta.dirname, '..');
const out = resolve(root, arg('out', 'test-results/fortification-atlas'));
const port = Number(arg('port', '5236'));
const scale = Number(arg('scale', '4'));
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }
await mkdir(out, { recursive: true });
const vite = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser;
try {
  await vite.listen();
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}`);
  await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 60000 });
  const size = await page.evaluate(async (scale) => {
    const { ensureWallTexture, ensureBuildingTexture } = await import('/src/render/settlementArt.ts');
    const { FACTIONS } = await import('/src/content/factions.ts');
    // maski: N=1, E=2, S=4, W=8, NE=16, SE=32, SW=64, NW=128
    const pieces = [
      ['E–W', 10, 0, false], ['N–S', 5, 0, false], ['ukos \\', 160, 0, false], ['ukos /', 80, 0, false],
      ['naroże NE', 3, 0, false], ['naroże SW', 12, 0, false], ['T', 11, 0, false], ['krzyż', 15, 0, false],
      ['koniec', 2, 0, false], ['samotny', 0, 0, false], ['do wieży', 8, 2, false], ['ukos do wieży', 64, 16, false],
      ['brama —', 10, 0, true], ['brama |', 5, 0, true], ['brama \\', 160, 0, true], ['brama /', 80, 0, true],
      ['brama przy wieży', 8, 2, true], ['wieża', -1, 0, false],
    ];
    const cultures = ['kin', 'spore', 'glass'];
    const cell = 46 * scale;
    const c = document.createElement('canvas');
    c.width = pieces.length * cell / 2 + 20; c.height = cultures.length * cell + 30;
    // dwa rzędy elementów na kulturę
    const perRow = Math.ceil(pieces.length / 2);
    c.width = perRow * cell + 20; c.height = cultures.length * 2 * cell + 20;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#5f7f45'; g.fillRect(0, 0, c.width, c.height);
    cultures.forEach((culture, ci) => {
      const f = FACTIONS[culture];
      pieces.forEach(([label, mask, towers, gate], pi) => {
        const key = mask < 0 ? ensureBuildingTexture(window.scene, 'tower', f.style, f.css) : ensureWallTexture(window.scene, f.style, f.css, mask, towers, gate);
        const src = window.scene.textures.get(key).getSourceImage();
        const col = pi % perRow, row = ci * 2 + Math.floor(pi / perRow);
        const x = 10 + col * cell, y = 10 + row * cell;
        g.fillStyle = (col + row) % 2 ? '#668a4a' : '#5f7f45'; g.fillRect(x, y, cell, cell);
        // siatka pola 32×32 (16 pikseli tekstury) w środku komórki
        g.strokeStyle = 'rgba(255,255,255,.18)';
        g.strokeRect(x + cell / 2 - 8 * scale, y + cell * (30 / 46) - 8 * scale, 16 * scale, 16 * scale);
        g.drawImage(src, x + (cell - src.width * scale) / 2, y + cell * (30 / 46) - (mask < 0 ? src.height * (32 / 46) : 30) * scale, src.width * scale, src.height * scale);
        g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.fillText(label, x + 4, y + 14);
      });
    });
    document.body.innerHTML = '';
    document.body.style.margin = '0';
    document.body.appendChild(c);
    return { w: c.width, h: c.height };
  }, scale);
  await page.setViewportSize({ width: size.w, height: size.h });
  await page.screenshot({ path: resolve(out, 'atlas.png') });
  console.log(JSON.stringify({ out: resolve(out, 'atlas.png'), size, errors }));
} finally {
  await browser?.close(); await vite.close();
}
