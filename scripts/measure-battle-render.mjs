// Pomiar klatek w prawdziwej przeglądarce: gospodarz i gość na prawdziwym serwerze WebSocket,
// wielka bitwa z `battle-fixture.ts`. Chromium bez GPU rysuje programowo (SwiftShader), więc liczby
// FPS są niższe niż na zwykłym komputerze; służą do porównania wersji przed i po.
// Użycie: node --import tsx scripts/measure-battle-render.mjs [--root=.] [--size=200] [--seconds=10] [--json=plik] [--shot=plik.png]
import { createRequire } from 'node:module';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import { makeBattle } from './battle-fixture.ts';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const root = resolve(arg('root', resolve(import.meta.dirname, '..')));
const SIZE = Number(arg('size', '200'));
const SECONDS = Number(arg('seconds', '10'));
const port = Number(arg('port', '5211'));
const load = async (p) => import(pathToFileURL(resolve(root, p)).href);
const { createHost } = await load('server/index.ts');
const { newKnowledge } = await load('server/view.ts');
const mods = {
  createWorld: (await load('src/sim/mapgen.ts')).createWorld,
  ...(await (async () => { const b = await load('src/sim/build.ts'); return { createSettlement: b.createSettlement, spawnUnit: b.spawnUnit }; })()),
  prime: (await load('src/sim/sim.ts')).prime,
  orderUnit: (await load('src/sim/units.ts')).orderUnit,
  world: await load('src/sim/world.ts'),
  flagsFor: (await load('src/sim/player.ts')).flagsFor,
  T: (await load('src/content/terrain.ts')).T,
  BUILDINGS: (await load('src/content/buildings.ts')).BUILDINGS,
};
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }

const host = await createHost({ port: 0, dataDir: await mkdtemp(resolve(tmpdir(), 'fog-battle-render-')), root });
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true, open: false, fs: { strict: false },
  proxy: { '/api': { target: host.localUrl, changeOrigin: true, headers: { origin: host.localUrl } }, '/socket': { target: host.localUrl, changeOrigin: true, ws: true, headers: { origin: host.localUrl } } } } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true,
    ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : process.platform==='win32' ? {channel:'chrome'} : {executablePath:'/opt/pw-browsers/chromium'}),
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'] });
  const pages = [];
  const errors = [];
  const httpErrors = [];
  for (let i = 0; i < 2; i++) {
    const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
    const page = await context.newPage();
    pages.push(page);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', response => { if(response.status()>=400)httpErrors.push({path:new URL(response.url()).pathname,status:response.status()}); });
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 60000 }).catch((e) => { console.error(errors); throw e; });
    await page.waitForTimeout(400);
    await page.evaluate(async () => { window.worldNet = (await import('/src/net/client.ts')).network; });
    // Dwie emulowane maszyny dzielą tu jeden programowy GPU. Uśpij tło menu
    // przy zimnym starcie drugiego klienta; obydwa renderery budzimy przed próbą.
    await page.evaluate(() => window.phaser.loop.sleep());
  }
  const [a, b] = pages;
  await a.evaluate(() => window.worldNet.create('Gospodarz', 2, 0, 0.85));
  await a.waitForFunction(() => window.worldNet.lobby?.seats.length === 1);
  const invite = await a.evaluate(() => ({ id: window.worldNet.lobby.id, token: window.worldNet.inviteUrl.split('.').at(-1) }));
  await b.evaluate((c) => window.worldNet.connect(c, 'Gość'), invite);
  await b.waitForFunction(() => window.worldNet.lobby?.seats.length === 2);
  for (const p of pages) await p.evaluate(() => window.worldNet.send('ready', { ready: true }));
  await a.waitForFunction(() => window.worldNet.lobby.seats.every((s) => s.ready));
  await a.evaluate(() => window.worldNet.send('start'));
  for (const p of pages) await p.waitForFunction(() => window.game.state?.network && window.scene.layers.groundChunks?.size !== 0, null, { timeout: 60000 });
  const lobby = host.lobbies.get(invite.id);
  lobby.manualPause = true;
  lobby.state = makeBattle(mods, SIZE, 1201, {towns:Number(arg('towns','0'))});
  for (const seat of lobby.seats) seat.memory = newKnowledge(lobby.state);
  mods.world.fxQueue.length = 0;
  host.broadcast(lobby, [], true);
  for (const p of pages) await p.waitForFunction((n) => window.game.state.units.length >= n, SIZE, { timeout: 30000 });
  for (const p of pages) await p.evaluate(() => window.game.start(window.game.state));
  // kamera nad środkiem pola bitwy, gdzie armie się spotkają
  for (const p of pages) await p.evaluate(() => { const s = window.game.state; window.scene.cameras.main.setZoom(1).centerOn(s.map.w * 16, s.map.h * 16); });
  for (const p of pages) await p.evaluate(() => window.phaser.loop.wake());
  lobby.manualPause = false;
  lobby.speed = 1;
  host.broadcast(lobby);
  await a.waitForTimeout(6000); // armie dochodzą do siebie
  // czas pracy JS na sekundę: logika sceny, renderer Phasera i obsługa wiadomości sieci
  for (const p of pages) await p.evaluate(() => {
    const acc = (window.__acc = { update: 0, render: 0, step: 0, net: 0, netMsgs: 0, decode: 0, frames: 0 });
    const g = window.phaser, sc = window.scene, r = g.renderer;
    const wrap = (obj, key, slot) => { const f = obj[key]; obj[key] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { acc[slot] += performance.now() - t; if (slot === 'step') acc.frames++; } }; };
    wrap(g.loop, 'callback', 'step');
    wrap(sc.sys, 'sceneUpdate', 'update');
    wrap(r, 'render', 'render');
    if(window.worldNet.processing){
      Object.defineProperties(acc,{net:{enumerable:true,get:()=>window.worldNet.processing.handleMs},netMsgs:{enumerable:true,get:()=>window.worldNet.processing.messages},decode:{enumerable:true,get:()=>window.worldNet.processing.decodeMs}});
    }else{
      const ws = window.worldNet.socket, h = ws.onmessage;
      ws.onmessage = (e) => { const t = performance.now(); try { h(e); } finally { acc.net += performance.now() - t; acc.netMsgs++; } };
    }
  });
  const measure = (seconds) => new Promise((done) => {
    const a0 = { ...window.__acc };
    const frames = [];
    let last = performance.now();
    const end = last + seconds * 1000;
    const step = (t) => {
      frames.push(t - last);
      last = t;
      if (t < end) requestAnimationFrame(step);
      else {
        frames.sort((x, y) => x - y);
        const total = frames.reduce((x, y) => x + y, 0);
        const a1 = window.__acc, per = (k) => Math.round(((a1[k] - a0[k]) / seconds) * 10) / 10;
        const n = Math.max(1, a1.frames - a0.frames), perFrame = (k) => Math.round(((a1[k] - a0[k]) / n) * 100) / 100;
        done({ msPerFrame: { wholeStep: perFrame('step'), sceneUpdate: perFrame('update'), phaserRender: perFrame('render') }, networkMsPerSecond: per('net'), networkDecodeWallMsPerSecond: per('decode'), netMessagesPerSecond: per('netMsgs'), fps: Math.round((frames.length / total) * 1000 * 10) / 10, p50FrameMs: Math.round(frames[Math.floor(frames.length / 2)]), p95FrameMs: Math.round(frames[Math.floor(frames.length * 0.95)]), p99FrameMs: Math.round(frames[Math.floor(frames.length * 0.99)]), maxFrameMs: Math.round(frames.at(-1)), frames: frames.length, longFrames: frames.filter((f) => f > 50).length,
          units: window.game.state.units.length, sprites: window.scene.views.size });
      }
    };
    requestAnimationFrame(step);
  });
  // profil procesora gościa: które funkcje zjadają czas w trakcie bitwy
  const cdp = await b.context().newCDPSession(b);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  await cdp.send('Profiler.start');
  const [host1, guest1] = await Promise.all([a.evaluate(measure, SECONDS), b.evaluate(measure, SECONDS)]);
  const { profile } = await cdp.send('Profiler.stop');
  const self = new Map();
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const dt = profile.timeDeltas;
  for (let i = 0; i < profile.samples.length; i++) {
    const n = byId.get(profile.samples[i]);
    const name = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-2).join('/')}:${n.callFrame.lineNumber + 1}`;
    self.set(name, (self.get(name) ?? 0) + (dt[i] ?? 0) / 1000);
  }
  // czas łączny (z wywołaniami potomnymi) dla funkcji gry: przybliża koszt każdej części klatki
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const inclusive = new Map();
  for (let i = 0; i < profile.samples.length; i++) {
    const seen = new Set();
    for (let id = profile.samples[i]; id !== undefined; id = parent.get(id)) {
      const n = byId.get(id);
      if (!/\/src\//.test(n.callFrame.url)) continue;
      const name = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-2).join('/')}`;
      if (seen.has(name)) continue;
      seen.add(name);
      inclusive.set(name, (inclusive.get(name) ?? 0) + (dt[i] ?? 0) / 1000);
    }
  }
  const profiledMs = (profile.endTime - profile.startTime) / 1000;
  const inclusiveTop = [...inclusive.entries()].sort((x, y) => y[1] - x[1]).slice(0, 30).map(([name, ms]) => ({ name, msPerSecond: Math.round((ms / profiledMs) * 1000 * 10) / 10 }));
  const totalMs = [...self.values()].reduce((x, y) => x + y, 0);
  const top = [...self.entries()].sort((x, y) => y[1] - x[1]).slice(0, 25).map(([name, ms]) => ({ name, pct: Math.round((ms / totalMs) * 1000) / 10 }));
  const shot = arg('shot', '');
  if (shot) await b.screenshot({ path: shot });
  const environment=await b.evaluate(()=>{const r=window.phaser.renderer,gl=r.gl;const ext=gl?.getExtension('WEBGL_debug_renderer_info');return {backend:gl?'WebGL':'Canvas',renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null};});
  const result = { root, size: SIZE, seconds: SECONDS, environment,host: host1, guest: guest1, guestProfileTop: top, guestInclusive: inclusiveTop, errors,httpErrors };
  console.log(JSON.stringify(result, null, 1));
  const out = arg('json', '');
  if (out) await writeFile(out, JSON.stringify(result, null, 1));
} finally {
  await browser?.close();
  await server.close();
  await host.close();
}
process.exit(0);
