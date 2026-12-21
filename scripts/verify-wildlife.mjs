// Życie między osadami w prawdziwej przeglądarce: gra jednoosobowa z zapisem i wczytaniem,
// dwa widoki multiplayer z serwerem autorytatywnym oraz zapis sesji na serwerze i jej ponowne wczytanie.
// Drugi etap: najem trolla i przebudzenie drzewca przez zwykłe okno zdarzenia, klatki przygotowane
// przed walką, panel służby, prywatność służby w obu widokach multiplayer.
// Zrzuty: test-results/wildlife. Wymaga lokalnego Chrome (jak pozostałe kontrole przeglądarki).
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { createHost } from '../server/index.ts';
import { awakenTreant, hireTroll } from '../src/sim/wildlife/allies.ts';
import { spawnUnit } from '../src/sim/build.ts';
const { chromium } = createRequire(import.meta.url)(process.env.FOREST_PLAYWRIGHT_MODULE ?? 'playwright-core');
const root = resolve(import.meta.dirname, '..'), out = resolve(root, 'test-results/wildlife');
await mkdir(out, { recursive: true });
const LAIRS = ['hound_den', 'pasture', 'amber_nest', 'glass_snare', 'troll_crag', 'treant_grove'];
const dir = await mkdtemp(resolve(tmpdir(), 'fog-wildlife-'));
let host = await createHost({ port: 0, dataDir: dir, root });
const server = await createServer({ root, clearScreen: false, server: { host: '127.0.0.1', port: 5199, strictPort: true, open: false,
  proxy: { '/api': { target: host.localUrl, changeOrigin: true, headers: { origin: host.localUrl } }, '/socket': { target: host.localUrl, changeOrigin: true, ws: true, headers: { origin: host.localUrl } } } } });
let browser;
const errors = [], checks = {};
/** kilka narysowanych klatek (bez karty graficznej klatka trwa długo) */
const frames = (page, n = 3) => page.evaluate((n) => new Promise((done) => { const step = (k) => (k ? requestAnimationFrame(() => step(k - 1)) : done()); step(n); }), n);
/** środek kamery na polu i kliknięcie w legowisko; zwraca tekst panelu zaznaczenia */
async function look(page, x, y, name, site) {
  await page.evaluate(({ x, y }) => { window.scene.cameras.main.setZoom(2).centerOn(x * 32 + 16, y * 32 + 16); }, { x, y });
  await frames(page);
  await page.screenshot({ path: resolve(out, name + '.png') });
  if (!site) return '';
  await page.evaluate(({ x, y }) => { window.scene.cameras.main.centerOn(x * 32 + 16, y * 32 + 16); }, site);
  await frames(page);
  const p = await page.evaluate(({ x, y }) => {
    const cam = window.scene.cameras.main, wx = x * 32 + 16, wy = y * 32 + 8;
    return { x: cam.width / 2 + (wx - cam.midPoint.x) * cam.zoom, y: cam.height / 2 + (wy - cam.midPoint.y) * cam.zoom };
  }, site);
  await page.mouse.click(p.x, p.y);
  await page.waitForFunction((id) => window.game.selection.site === id, site.id, { timeout: 4000 });
  await page.waitForFunction(() => document.querySelector('.sel')?.textContent.includes('Możesz'), null, { timeout: 8000 }).catch(() => {});
  await frames(page);
  await page.screenshot({ path: resolve(out, name + '-panel.png') });
  return page.evaluate(() => document.querySelector('.sel')?.textContent ?? '');
}
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const open = async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } }), page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()} ${m.location()?.url ?? ''}`); });
    await page.goto('http://127.0.0.1:5199', { timeout: 120000 });
    await page.waitForFunction(() => window.scene?.sys.isActive(), null, { timeout: 120000 });
    await page.waitForTimeout(600);
    return page;
  };

  // gra jednoosobowa: nora i pastwisko widziane przez zwiadowcę, panel legowiska, zapis i wczytanie
  const sp = await open();
  const spSite = await sp.evaluate(async () => {
    const { createWorld } = await import('/src/sim/mapgen.ts');
    const s = createWorld(777, .85);
    window.game.start(s);
    const cap = s.settlements.find((st) => st.faction === 0 && st.isCapital);
    const den = s.sites.filter((x) => x.type === 'hound_den').sort((a, b) => Math.hypot(a.x - cap.x, a.y - cap.y) - Math.hypot(b.x - cap.x, b.y - cap.y))[0];
    const scout = s.units.find((u) => u.faction === 0 && u.type === 'scout') ?? s.units.find((u) => u.faction === 0);
    scout.x = den.x + 6.5; scout.y = den.y + 1.5; scout.path = []; scout.order = null;
    return { id: den.id, x: den.x, y: den.y };
  });
  // przeglądarka bez karty graficznej rysuje wolno, więc kilka sekund gry liczymy bezpośrednio
  await sp.evaluate(async () => { window.game.setSpeed(0); const { tick } = await import('/src/sim/sim.ts'); for (let k = 0; k < 30; k++) tick(window.game.state); });
  const spPanel = await look(sp, spSite.x, spSite.y, 'sp-den', spSite);
  assert.ok(spPanel.includes('Możesz'), spPanel);
  const spSaved = await sp.evaluate(async () => {
    const { saveGame, loadGame } = await import('/src/sim/save.ts');
    const s = window.game.state, wild = s.units.filter((u) => u.wild && u.hp > 0).length;
    const lairState=state=>JSON.stringify(state.sites.filter(x=>['hound_den','pasture','amber_nest','glass_snare'].includes(x.type)).map(x=>({id:x.id,type:x.type,data:x.data})));
    const beforeLairs=lairState(s);
    if (!saveGame(s, '3')) return { ok: false };
    const back = loadGame('3');
    window.game.start(back);
    return { ok: true, wild, wildAfter: back.units.filter((u) => u.wild && u.hp > 0).length, flag: back.flags.wildlife, lairs: back.sites.filter((x) => ['hound_den', 'pasture', 'amber_nest', 'glass_snare'].includes(x.type)).length,
      lairsPreserved:beforeLairs===lairState(back),allLairTypes:['hound_den','pasture','amber_nest','glass_snare'].every(type=>back.sites.some(x=>x.type===type)) };
  });
  assert.ok(spSaved.ok && spSaved.wild === spSaved.wildAfter && spSaved.flag === 1 && spSaved.lairsPreserved && spSaved.allLairTypes, JSON.stringify(spSaved));
  await sp.evaluate(async () => { window.game.setSpeed(0); const { tick } = await import('/src/sim/sim.ts'); for (let k = 0; k < 30; k++) tick(window.game.state); });
  await look(sp, spSite.x, spSite.y, 'sp-after-load');
  checks.singleplayer = { panel: true, saveLoad: spSaved };

  // Troll i Drzewiec: zwiadowca bada siedlisko, gracz wybiera w zwykłym oknie zdarzenia
  const visit = async (type, name) => {
    const site = await sp.evaluate(async (type) => {
      const s = window.game.state, { cmdVisit } = await import('/src/sim/commands.ts'), { tick } = await import('/src/sim/sim.ts');
      const site = s.sites.find((x) => x.type === type);
      const u = s.units.find((v) => v.faction === 0 && v.type === 'scout' && v.hp > 0) ?? s.units.find((v) => v.faction === 0 && v.hp > 0);
      u.x = site.x + 2.5; u.y = site.y + 3.5; u.path = []; u.order = null;
      Object.assign(s.factions[0].res, { food: s.factions[0].res.food + 200, mat: s.factions[0].res.mat + 100, ess: s.factions[0].res.ess + 100 });
      // troll i drzewiec zajmują po 3 miejsca w dowodzeniu: gracz z Grodem ma na nie miejsce
      const cap = s.settlements.find((st) => st.faction === 0 && st.isCapital);
      cap.level = Math.max(cap.level ?? 1, 2);
      s.events = [];
      cmdVisit(s, [u], site.id);
      for (let k = 0; k < 300 && !s.events.some((e) => e.siteId === site.id); k++) tick(s);
      return { id: site.id, x: site.x, y: site.y, queued: s.events.some((e) => e.siteId === site.id) };
    }, type);
    assert.ok(site.queued, `${type}: zdarzenie po zbadaniu`);
    const pick = sp.locator('.modal [data-act="choice"][data-i="0"]');
    await pick.waitFor({ timeout: 8000 }).catch(async (e) => {
      await sp.screenshot({ path: resolve(out, `${name}-event-fail.png`) });
      throw new Error(`${type}: brak wyboru w oknie zdarzenia: ${await sp.evaluate(() => document.querySelector('.modal')?.textContent ?? 'brak okna')}`, { cause: e });
    });
    await sp.screenshot({ path: resolve(out, `${name}-event.png`) });
    await pick.click();
    await sp.locator('[data-act="event-done"]').click();
    return site;
  };
  const crag = await visit('troll_crag', 'sp-crag');
  const grove = await visit('treant_grove', 'sp-grove');
  const allies = await sp.evaluate(async () => {
    const s = window.game.state, fl = s.factions[0].flags, { tick } = await import('/src/sim/sim.ts');
    const troll = s.units.find((u) => u.type === 'boulder_troll' && u.faction === 0 && u.hp > 0);
    const treant = s.units.find((u) => u.type === 'treant' && u.faction === 0 && u.hp > 0);
    const woke = treant?.wild?.mode;
    // drzewiec stoi na miejscu, aż wyrwie korzenie z gaju i zapuści je od nowa
    for (let k = 0; k < 220; k++) tick(s);
    return { troll: !!troll && fl.trollId === troll.id, until: fl.trollUntil, treant: woke, treantId: treant?.id, trollId: troll?.id };
  });
  assert.ok(allies.troll && allies.until > 0, JSON.stringify(allies));
  assert.equal(allies.treant, 'uproot');
  assert.equal(await sp.evaluate((id) => window.game.state.units.find((u) => u.id === id)?.wild?.mode, allies.treantId), 'rooted');
  // wszystkie klatki stworzeń istnieją od wczytania świata: przegląd wszystkich póz niczego nie dorabia
  const poses = await sp.evaluate(async () => {
    const { ensureUnitTexture, prepareWildPoses } = await import('/src/render/textures.ts');
    const { wildFrames, WILD_CANVAS } = await import('/src/render/wildlifeArt.ts');
    const { fdef } = await import('/src/sim/world.ts');
    const { UNITS } = await import('/src/content/units.ts');
    const s = window.game.state, scene = window.scene, before = scene.textures.getTextureKeys().length;
    const tame = ['dusk_hound', 'stilt_strider', 'boulder_troll', 'treant'];
    for (const type of Object.keys(WILD_CANVAS)) for (const f of s.factions) {
      if (!f.alive || (f.id !== 3 && !tame.includes(type))) continue;
      for (const pose of wildFrames(type)) ensureUnitTexture(scene, type, f.id, fdef(s, f.id).css, UNITS[type].size, undefined, pose);
    }
    const sweep = scene.textures.getTextureKeys().length - before;
    // koszt przygotowania klatek dla jednej nowej barwy (cztery istoty do pozyskania)
    const t0 = performance.now();
    prepareWildPoses(scene, [{ id: 90, css: '#b04fd0' }]);
    const ms = performance.now() - t0, made = scene.textures.getTextureKeys().length - before - sweep;
    return { sweep, made, ms: Math.round(ms * 10) / 10 };
  });
  assert.equal(poses.sweep, 0, 'klatki dorabiane w trakcie gry');
  await sp.evaluate((id) => window.game.select({ units: [id] }), allies.trollId);
  await sp.locator('.sel h2').filter({hasText:'Troll Głazownik'}).waitFor();
  await look(sp, crag.x + 2, crag.y + 3, 'sp-troll-hired');
  const trollText = await sp.evaluate(() => document.querySelector('.sel')?.textContent ?? '');
  assert.ok(trollText.includes('Służba'), trollText);
  await sp.evaluate((id) => window.game.select({ units: [id] }), allies.treantId);
  await sp.locator('.sel').filter({hasText:'zakorzeniony'}).waitFor();
  const treantPos = await sp.evaluate((id) => { const u = window.game.state.units.find((v) => v.id === id); return { x: Math.floor(u.x), y: Math.floor(u.y) }; }, allies.treantId);
  await look(sp, treantPos.x, treantPos.y, 'sp-treant-rooted');
  const treantText = await sp.evaluate(() => document.querySelector('.sel')?.textContent ?? '');
  assert.ok(treantText.includes('Korzenie') && treantText.includes('zakorzeniony'), treantText);
  const cragLook = await sp.evaluate(async (id) => (await import('/src/render/wildlifeView.ts')).lairTextureKey(window.game.state.sites.find((x) => x.id === id)), crag.id);
  assert.equal(cragLook, 'site_troll_crag_kept');
  // zapis i wczytanie w trakcie służby: ta sama służba, ten sam drzewiec w korzeniach
  const alliesSaved = await sp.evaluate(async () => {
    const { saveGame, loadGame } = await import('/src/sim/save.ts');
    const s = window.game.state;
    saveGame(s, '3');
    const back = loadGame('3');
    window.game.start(back);
    const fl = back.factions[0].flags;
    return { until: fl.trollUntil === s.factions[0].flags.trollUntil, troll: back.units.some((u) => u.id === fl.trollId && u.faction === 0), treant: back.units.find((u) => u.type === 'treant' && u.faction === 0)?.wild?.mode };
  });
  assert.deepEqual(alliesSaved, { until: true, troll: true, treant: 'rooted' });
  checks.allies = { crag: crag.id, grove: grove.id, poses, saveLoad: alliesSaved };
  await sp.close();

  // multiplayer: dwóch ludzi, każdy widzi swoją norę i pastwisko, nic z cudzego końca mapy
  const pages = [await open(), await open()];
  for (const page of pages) await page.evaluate(async () => { window.wildNetwork = (await import('/src/net/client.ts')).network; });
  const [a, b] = pages;
  await a.evaluate(() => window.wildNetwork.create('Dzicz A', 2, 0, .85));
  await a.waitForFunction(() => window.wildNetwork.lobby?.seats.length === 1);
  const credential = await a.evaluate(() => { const n = window.wildNetwork; return { id: n.lobby.id, token: n.inviteUrl.split('.').at(-1) }; });
  await b.evaluate((c) => window.wildNetwork.connect(c, 'Dzicz B'), credential);
  await b.waitForFunction(() => window.wildNetwork.lobby?.seats.length === 2);
  for (const page of pages) await page.evaluate(() => window.wildNetwork.send('ready', { ready: true }));
  await a.waitForFunction(() => window.wildNetwork.lobby.seats.every((s) => s.ready));
  await a.evaluate(() => window.wildNetwork.send('start'));
  for (const page of pages) await page.waitForFunction(() => window.game.state?.network && window.scene.layers.groundChunks.size > 0);
  const lobby = [...host.lobbies.values()].find((l) => l.state);
  const s = lobby.state;
  assert.equal(s.flags.wildlife, 1);
  // każdy człowiek dostaje zwiadowcę między swoją norą a pastwiskiem (ustawienie na serwerze, jak po marszu)
  const spots = s.multiplayer.humans.map((f) => {
    const cap = s.settlements.find((st) => st.faction === f && st.isCapital);
    const den = s.sites.filter((x) => x.type === 'hound_den' && !x.data.mother).sort((p, q) => Math.hypot(p.x - cap.x, p.y - cap.y) - Math.hypot(q.x - cap.x, q.y - cap.y))[0];
    const herd = s.sites.filter((x) => x.type === 'pasture').sort((p, q) => Math.hypot(p.x - den.x, p.y - den.y) - Math.hypot(q.x - den.x, q.y - den.y))[0];
    const u = s.units.find((v) => v.faction === f && v.type === 'scout') ?? s.units.find((v) => v.faction === f);
    u.x = (den.x + herd.x) / 2 + .5; u.y = (den.y + herd.y) / 2 + .5; u.path = []; u.order = null; u.stance = 'defensive';
    return { f, den: den.id, herd: herd.id, x: Math.round((den.x + herd.x) / 2), y: Math.round((den.y + herd.y) / 2) };
  });
  // wolny rysunek bez karty graficznej: czekamy, aż próbki ruchu (tylko w trakcie gry) dogonią widok sfory
  for (const page of pages) await page.waitForFunction(() => { const h = window.game.state.units.filter((u) => u.wild && u.type === 'dusk_hound'); return h.length > 0 && h.every((u) => window.scene.motionVisible?.has(u.id)); }, null, { timeout: 60000 });
  // gracz A najmuje trolla, gracz B budzi drzewca (stan serwera, jak po wyborze w oknie zdarzenia)
  const [fa, fb] = s.multiplayer.humans;
  const near = (type, f) => { const cap = s.settlements.find((st) => st.faction === f && st.isCapital); return s.sites.filter((x) => x.type === type).sort((p, q) => Math.hypot(p.x - cap.x, p.y - cap.y) - Math.hypot(q.x - cap.x, q.y - cap.y))[0]; };
  const mpCrag = near('troll_crag', fa), mpGrove = near('treant_grove', fb);
  for (const [site, f] of [[mpCrag, fa], [mpGrove, fb]]) { const u = spawnUnit(s, 'scout', f, site.x + 2.5, site.y + 3.5); u.stance = 'defensive'; }
  const mpTroll = hireTroll(s, fa, mpCrag), mpTreant = awakenTreant(s, fb, mpGrove);
  assert.ok(mpTroll && mpTreant, 'najem i przebudzenie na serwerze');
  await a.waitForFunction(() => window.game.state.units.some((u) => u.type === 'boulder_troll' && u.faction === 0) && window.game.state.factions[0].flags.trollUntil > 0, null, { timeout: 30000 });
  await b.waitForFunction(() => window.game.state.units.some((u) => u.type === 'treant' && u.faction === 0), null, { timeout: 30000 });
  await a.evaluate(() => window.wildNetwork.send('speed', { speed: 0 }));
  for (const page of pages) await page.waitForFunction(() => window.game.speed === 0);
  const views = [];
  for (const [i, page] of pages.entries()) {
    const mine = spots[i], theirs = spots[1 - i];
    const view = await page.evaluate(({ lairs, mine, theirs }) => {
      const s = window.game.state;
      const seen = s.sites.filter((x) => lairs.includes(x.type));
      const wild = s.units.filter((u) => u.wild);
      return {
        lairs: seen.map((x) => ({ id: x.id, type: x.type, keys: Object.keys(x.data).sort().join(',') })),
        ownDen: seen.some((x) => x.id === mine.den), ownHerd: seen.some((x) => x.id === mine.herd), rivalDen: seen.some((x) => x.id === theirs.den),
        wild: wild.length, buried: wild.filter((u) => u.wild.mode === 'buried').length,
        leaks: wild.filter((u) => u.wild.until !== 0 || u.wild.prey !== undefined || u.wild.hits !== undefined).length,
        flag: s.flags.wildlife,
        // służba trolla jest prywatna: tylko najemca zna jej czas
        service: s.factions.filter((f) => f.flags.trollUntil !== undefined || f.flags.trollId !== undefined).map((f) => f.id),
        ownTroll: s.units.some((u) => u.type === 'boulder_troll' && u.faction === 0), ownTreant: s.units.some((u) => u.type === 'treant' && u.faction === 0),
      };
    }, { lairs: LAIRS, mine, theirs });
    assert.ok(view.ownDen && view.ownHerd, `gracz ${i}: ${JSON.stringify(view)}`);
    assert.equal(view.rivalDen, false, `gracz ${i} widzi cudzą norę`);
    assert.equal(view.buried, 0);
    assert.equal(view.leaks, 0);
    assert.equal(view.flag, 1);
    assert.deepEqual(view.service, i === 0 ? [0] : [], `gracz ${i}: służba trolla w widoku`);
    assert.equal(view.ownTroll, i === 0);
    assert.equal(view.ownTreant, i === 1);
    for (const l of view.lairs) assert.ok(l.keys.split(',').every((k) => ['ls', 'n', 'mother', ''].includes(k)), JSON.stringify(l));
    const den = await page.evaluate((id) => window.game.state.sites.find((x) => x.id === id), mine.den);
    const panel = await look(page, mine.x, mine.y, `mp-${i}`, den);
    assert.ok(panel.includes('Możesz'), panel);
    const ally = i === 0 ? mpCrag : mpGrove;
    await look(page, ally.x + 1, ally.y + 2, `mp-${i}-${i === 0 ? 'troll' : 'treant'}`);
    views.push(view);
  }
  checks.multiplayer = views;

  // zapis sesji na serwerze i ponowne wczytanie po restarcie gospodarza
  // stan zapisany na dysku (gospodarz zapisuje sesję także przy zamknięciu) ma wrócić po restarcie bez zmian
  const { readFileSync } = await import('node:fs');
  const sum = (x) => ({ time: x.time, wild: x.units.filter((u) => u.wild && u.hp > 0).length, lairs: x.sites.filter((y) => LAIRS.includes(y.type)).map((y) => `${y.id}:${y.data.ls}:${y.data.n}`).join(' '), seed: x.flags.wildSeed, flag: x.flags.wildlife,
    troll: x.factions.map((f) => f.flags.trollUntil ?? -1).join(','), treants: x.units.filter((u) => u.type === 'treant' && u.faction !== 3).length });
  await host.persist(lobby);
  for (const page of pages) await page.close();
  await host.close();
  const before = sum(JSON.parse(readFileSync(resolve(dir, lobby.id + '.json'), 'utf8')).lobby.state);
  host = await createHost({ port: 0, dataDir: dir, root });
  const again = host.lobbies.get(lobby.id)?.state;
  assert.ok(again, 'sesja wczytana po restarcie');
  const after = sum(again);
  assert.deepEqual(after, before);
  assert.equal(after.flag, 1);
  checks.serverSaveLoad = after;
  const pageErrors = errors.filter((e) => !e.startsWith('console:'));
  assert.deepEqual(pageErrors, []);
  const result = { checks, consoleErrors: errors };
  await writeFile(resolve(out, 'result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} catch (e) {
  console.log(JSON.stringify({ errors }, null, 2));
  throw e;
} finally {
  await browser?.close();
  await server.close();
  await host.close();
}
