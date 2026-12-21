// Układ interfejsu na ekranach graczy: laptop 1366 × 768, 1920 × 1080 i jego skalowanie systemowe
// 125% / 150%, a także powiększenie interfejsu. Sprawdza, że kluczowe akcje są widoczne, panele HUD
// się nie nakładają, okna mieszczą się na ekranie, a piksel oprawy jest całym pikselem urządzenia.
// Zrzuty: test-results/ui-layout. Dane i zapisy tylko w nowym kontekście przeglądarki.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '..');
const out = resolve(process.argv.find((a) => a.startsWith('--out='))?.slice(6) ?? resolve(root, 'test-results/ui-layout'));
const port = Number(process.argv.find((a) => a.startsWith('--port='))?.slice(7) ?? '5397');
const { chromium } = createRequire(import.meta.url)('playwright-core');
const CONFIGS = [
  { name: 'laptop-1366x768', width: 1366, height: 768, dpr: 1 },
  { name: 'fullhd-1920x1080', width: 1920, height: 1080, dpr: 1 },
  { name: 'fullhd-125', width: 1536, height: 864, dpr: 1.25 },
  { name: 'fullhd-150', width: 1280, height: 720, dpr: 1.5 },
  { name: 'laptop-ui115', width: 1366, height: 768, dpr: 1, scale: 1.15 },
  { name: 'laptop-ui130', width: 1366, height: 768, dpr: 1, scale: 1.3 },
];
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: false } });
let browser;
const results = {}, errors = [];
await mkdir(out, { recursive: true });

/** prostokąty elementów w oknie; null gdy niewidoczny */
const rects = (page, selectors) => page.evaluate((list) => Object.fromEntries(list.map((sel) => {
  const el = document.querySelector(sel);
  if (!el || !el.getClientRects().length || getComputedStyle(el).display === 'none') return [sel, null];
  const r = el.getBoundingClientRect();
  return [sel, { l: r.left, t: r.top, r: r.right, b: r.bottom }];
})), selectors);
const inside = (r, w, h, label) => { assert.ok(r, `${label}: brak elementu`); assert.ok(r.l >= -0.5 && r.t >= -0.5 && r.r <= w + 0.5 && r.b <= h + 0.5, `${label} poza ekranem ${JSON.stringify(r)}`); };
const apart = (a, b, label) => { if (!a || !b) return; assert.ok(a.r <= b.l + 0.5 || b.r <= a.l + 0.5 || a.b <= b.t + 0.5 || b.b <= a.t + 0.5, `${label} nakładają się ${JSON.stringify([a, b])}`); };

try {
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
  for (const c of CONFIGS.filter((c) => !only || only.split(',').includes(c.name))) {
    const context = await browser.newContext({ viewport: { width: c.width, height: c.height }, deviceScaleFactor: c.dpr });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`${c.name}: ${e.message}`));
    page.setDefaultTimeout(20000);
    const W = c.width, H = c.height, shot = async (n) => { await page.waitForTimeout(350); await page.screenshot({ path: resolve(out, `${c.name}-${n}.png`), timeout: 60000 }); };
    if (c.scale) await page.addInitScript((scale) => localStorage.setItem('przyplyw.ui', JSON.stringify({ scale, calm: false })), c.scale);
    await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.game && document.querySelector('#ui .menu [data-act="new"]'));
    await page.waitForTimeout(400);
    const check = {};
    // piksel oprawy: całe piksele urządzenia
    check.px = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--px')) * devicePixelRatio);
    assert.ok(Math.abs(check.px - Math.round(check.px)) < 1e-6, `--px ${check.px}`);
    // menu główne: wszystkie pozycje na ekranie
    for (const act of ['new', 'multiplayer', 'loadmenu', 'showcase', 'settings', 'help']) inside((await rects(page, [`.menu [data-act="${act}"]`]))[`.menu [data-act="${act}"]`], W, H, `menu ${act}`);
    await shot('menu');
    // nowa gra: start bez przewijania
    await page.locator('.menu [data-act="new"]').click();
    inside((await rects(page, ['[data-act="start"]']))['[data-act="start"]'], W, H, 'start partii');
    await shot('nowa-gra');
    await page.locator('[data-act="start"]').click();
    await page.waitForFunction(() => window.game?.state);
    await page.evaluate(() => { const s = window.game.state; s.factions[0].res = { food: 900, mat: 900, ess: 600 }; window.game.setSpeed(0); const st = s.settlements.find((x) => x.faction === 0); window.game.select({ settlement: st.id }); });
    await page.waitForTimeout(500);
    // HUD: trzy części paska mieszczą się i nie nachodzą na siebie; panele dolne osobno
    const hud = await rects(page, ['.hud-state', '.hud-tide', '.hud-nav', '.sel', '.buildbar', '.mini', '.goals']);
    for (const k of ['.hud-state', '.hud-tide', '.hud-nav', '.sel', '.buildbar', '.mini']) inside(hud[k], W, H, k);
    apart(hud['.hud-state'], hud['.hud-tide'], 'stan i mgła'); apart(hud['.hud-tide'], hud['.hud-nav'], 'mgła i nawigacja');
    apart(hud['.sel'], hud['.buildbar'], 'panel zaznaczenia i budowa'); apart(hud['.buildbar'], hud['.mini'], 'budowa i minimapa'); apart(hud['.sel'], hud['.mini'], 'panel i minimapa');
    apart(hud['.goals'], hud['.mini'], 'cele i minimapa');
    // żaden z trzech pasków nie ucina swojej treści (np. dowodzenia przy skalowaniu systemu)
    check.bars = await page.evaluate(() => Object.fromEntries(['.hud-state', '.hud-tide', '.hud-nav'].map((sel) => { const e = document.querySelector(sel); return [sel, [e.scrollWidth, e.clientWidth]]; })));
    if (Object.values(check.bars).some(([a, b]) => a > b + 1)) await shot('pasek-uciety');
    assert.ok(Object.values(check.bars).every(([a, b]) => a <= b + 1), `górny pasek mieści całą treść ${JSON.stringify(check.bars)}`);
    // główna akcja osady (rozbudowa albo specjalizacja) widoczna w panelu bez przewijania
    check.primary = await page.evaluate(() => { const b = document.querySelector('.sel .growth .btn, .sel .growth .speccard'); if (!b) return null; const r = b.getBoundingClientRect(), p = document.querySelector('.sel').getBoundingClientRect(); return r.top >= p.top && r.bottom <= p.bottom; });
    assert.equal(check.primary, true, 'główna akcja osady w panelu');
    await shot('osada');
    // Dowództwo: między paskiem a minimapą
    await page.keyboard.press('KeyR');
    const dock = await rects(page, ['.command-dock', '.mini', '.hud-nav']);
    inside(dock['.command-dock'], W, H, 'Dowództwo');
    // przy ciasnym ekranie Dowództwo celowo zasłania minimapę na czas pracy; inaczej stoi nad nią
    check.dockOverMini = await page.evaluate(() => document.querySelector('#ui').classList.contains('ui-narrow') || innerHeight <= 720);
    if (!check.dockOverMini) apart(dock['.command-dock'], dock['.mini'], 'Dowództwo i minimapa');
    check.dockBody = await page.evaluate(() => document.querySelector('.command-dock .cd-body').clientHeight);
    assert.ok(check.dockBody >= 160, `treść Dowództwa ma miejsce (${check.dockBody} px)`); apart(dock['.command-dock'], dock['.hud-nav'], 'Dowództwo i pasek');
    await shot('dowodztwo');
    await page.keyboard.press('KeyR');
    // okna: mieszczą się, zamknięcie widoczne
    for (const [act, name] of [['discoveries', 'odkrycia'], ['diplomacy', 'kontakty'], ['menu', 'przerwa']]) {
      await page.locator(`.top [data-act="${act}"]`).click();
      const m = await rects(page, ['#ui .veil .modal', '#ui .veil [data-act="close"], #ui .veil [data-act="resume"]']);
      inside(m['#ui .veil .modal'], W, H, `okno ${name}`);
      inside(m['#ui .veil [data-act="close"], #ui .veil [data-act="resume"]'], W, H, `zamknięcie ${name}`);
      await shot(name);
      await page.keyboard.press('Escape');
    }
    // wydarzenie: wybory widoczne
    await page.evaluate(() => { const s = window.game.state; const site = s.sites.find((x) => x.type === 'ruins') ?? s.sites[0]; s.events.push({ id: 99001, eventId: 'ruins', siteId: site?.id ?? null, vars: {} }); window.game.emit('event'); });
    const ev = await rects(page, ['#ui .veil .modal', '#ui .veil [data-act="choice"]']);
    inside(ev['#ui .veil .modal'], W, H, 'okno wydarzenia'); inside(ev['#ui .veil [data-act="choice"]'], W, H, 'wybór wydarzenia');
    await shot('wydarzenie');
    check.noHorizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    assert.equal(check.noHorizontalScroll, true);
    results[c.name] = check;
    console.log(`${c.name}: OK`);
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log('Układ UI: laptop, Full HD, skalowanie 125/150%, powiększenie interfejsu — OK.');
} finally {
  await writeFile(resolve(out, 'results.json'), JSON.stringify({ results, errors }, null, 2));
  await browser?.close(); await server.close();
}
