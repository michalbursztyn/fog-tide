import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createHost } from '../server/index.ts';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, process.argv.find(a => a.startsWith('--out='))?.slice(6) ?? 'test-results/stworzenia');
await mkdir(out, { recursive: true });
const { chromium } = createRequire(import.meta.url)('playwright-core');
const host = await createHost({ port: 0, dataDir: await mkdtemp(resolve(tmpdir(), 'fog-creatures-built-')), root });
let browser;
const errors = [], externalRequests = [];
try {
  const html = await readFile(resolve(root, 'dist/index.html'), 'utf8');
  const script = html.match(/src="([^"]+\.js)"/)[1];
  const local = await readFile(resolve(root, 'dist', script));
  const response = await fetch(new URL(script, host.localUrl));
  assert.equal(response.status, 200);
  const served = Buffer.from(await response.arrayBuffer());
  assert.deepEqual(served, local);
  browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(host.localUrl).origin) { externalRequests.push(url.origin); return route.abort(); }
    return route.continue();
  });
  await page.goto(host.localUrl, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-act="new"]').click();
  await page.locator('#seed').fill('777');
  await page.locator('[data-act="start"]').click();
  await page.locator('.top [data-act="menu"]').waitFor({ state: 'visible' });
  await page.locator('.top [data-act="menu"]').click();
  await page.locator('[data-act="help"]').click();
  assert.match(await page.locator('.help').innerText(), /Prawy klik oddziałem rozpoczyna eskortę/);
  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate(() => ({
    title: document.fonts.check('600 18px "Cormorant Garamond"', 'Dźwigacz'),
    body: document.fonts.check('400 14px "Nunito Sans"', 'żółw'),
  }));
  assert.ok(fonts.title && fonts.body);
  await page.screenshot({ path: resolve(out, 'wersja-z-launchera.png') });
  assert.deepEqual(errors, []); assert.deepEqual(externalRequests, []);
  const report = { productionBuild: true, servedMatchesDist: true, bundle: script,
    sha256: createHash('sha256').update(served).digest('hex'), realSingleplayerStart: true,
    updatedHelpVisible: true, bundledFonts: fonts, externalRequests, errors };
  await writeFile(resolve(out, 'production-verification.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
} finally { await browser?.close(); await host.close(); }
