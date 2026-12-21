// Porównanie prawdziwych canvasów starej i nowej wersji, z kodem bazy z Git.
// Użycie: node --import tsx scripts/verify-layers-parity.mjs --base=<commit sprzed refaktoru>
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve, relative } from 'node:path';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '..');
const arg = (name, fallback) => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const base = arg('base', '');
if (!base) throw Error('Podaj --base=<commit sprzed refaktoru>, aby porównać właściwe wersje.');
const baseline = execFileSync('git', ['rev-parse', '--verify', `${base}^{commit}`], { cwd: root, encoding: 'utf8' }).trim();
const out = resolve(root, arg('out', 'test-results/layers-parity'));
const fixturePath = arg('state', ''), fixture = fixturePath ? JSON.parse(await readFile(resolve(root, fixturePath), 'utf8')) : null;
await mkdir(out, { recursive: true });
const dir = await mkdtemp(resolve(out, 'baseline-'));
const archive = resolve(dir, 'source.tar');
execFileSync('git', ['archive', '--format=tar', '-o', archive, baseline, 'src'], { cwd: root });
execFileSync('tar', ['-xf', archive, '-C', dir], { cwd: root });
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }
const port = Number(arg('port', '5292'));
const server = await createServer({ root, logLevel: 'error', cacheDir: resolve(root, 'node_modules/.vite-layers-parity'),
  server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: false, watch: { ignored: ['**/*'] } } });
let browser;
try {
  await server.listen();
  const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH ?? (existsSync(chrome) ? chrome : '/opt/pw-browsers/chromium'),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.scene?.textures.exists('shadow'), null, { timeout: 120000 });
  const menuLabel = await page.locator('.build-version').textContent();
  assert.match(menuLabel, /^Wersja [a-f0-9]{7}/);
  await page.screenshot({ path: resolve(out, 'menu.png') });
  const result = await page.evaluate(async ({ baseUrl, hasLayers, fixture }) => {
    const { createWorld } = await import('/src/sim/mapgen.ts');
    const { prime } = await import('/src/sim/sim.ts');
    const { derived } = await import('/src/sim/world.ts');
    const { T } = await import('/src/content/terrain.ts');
    const { project, newKnowledge } = await import('/server/view.ts');
    const { network } = await import('/src/net/client.ts');
    const { WorldLayers } = await import('/src/render/WorldLayers.ts');
    const { prime: oldPrime } = await import(baseUrl + '/src/sim/sim.ts');
    const { derived: oldDerived } = await import(baseUrl + '/src/sim/world.ts');
    const { network: oldNetwork } = await import(baseUrl + '/src/net/client.ts');
    const { game: oldGame } = await import(baseUrl + '/src/game.ts');
    const { WorldScene: OldScene } = await import(baseUrl + '/src/render/WorldScene.ts');
    const OldLayers = hasLayers ? (await import(baseUrl + '/src/render/WorldLayers.ts')).WorldLayers : null;
    window.game.setSpeed(0);
    window.scene.game.loop.sleep();
    const scene = window.scene, clock = { now: 1000 };
    const host = { textures: scene.textures, add: scene.add, cameras: scene.cameras, time: clock, game: scene.game, children: scene.children };
    const oldScene = Object.assign(new OldScene(), host);
    oldScene.borders = scene.add.graphics().setDepth(4);
    const old = OldLayers ? new OldLayers(host) : oldScene;
    const next = new WorldLayers(host);
    // Porównujemy dwie wersje równocześnie w jednym menedżerze Phasera.
    // Produkcja ma jednego właściciela warstw; tu każda wersja potrzebuje własnych kluczy.
    old.groundGeneration = 10000;
    next.groundGeneration = 20000;
    const compare = (condition, message) => { if (!condition) throw Error(message); };
    const refreshOld = force => OldLayers ? old.refresh(force) : old.refreshOverlays(force);
    const keys = layers => [...Object.values(layers.overlays).filter(Boolean).map(o => o.tex.key), ...[...layers.groundChunks.values()].map(c => c.tex.key)];
    const allRows = [], nativeNow = Date.now;
    let stamp = nativeNow();
    Date.now = () => ++stamp; // osobne klucze dla dwóch wersji w tym samym menedżerze tekstur
    const hash = bytes => { let h = 2166136261; for (const v of bytes) h = Math.imul(h ^ v, 16777619); return (h >>> 0).toString(16); };
    const sameCanvas = (a, b, label) => {
      compare(a.width === b.width && a.height === b.height, label + ': rozmiar');
      const x = a.getContext('2d').getImageData(0, 0, a.width, a.height).data;
      const y = b.getContext('2d').getImageData(0, 0, b.width, b.height).data;
      for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) throw Error(`${label}: różny bajt ${i}: ${x[i]} != ${y[i]}`);
      return { width: a.width, height: a.height, hash: hash(x) };
    };
    const compareLayers = stage => {
      // The current renderer intentionally schedules small jobs across frames.
      // Compare completed images, not an intermediate budgeted frame.
      next.flushRedraws?.();
      next.refresh(true); // finish the fog mask after newly revealed ground becomes ready
      const row = { stage, canvases: {}, chunks: old.groundChunks.size };
      for (const key of Object.keys(old.overlays)) {
        const a = old.overlays[key], b = next.overlays[key];
        compare(!!a === !!b, stage + ': obecność ' + key);
        if (a) row.canvases[key] = sameCanvas(a.tex.getSourceImage(), b.tex.getSourceImage(), stage + '/' + key);
        if(key==='town' && scene.game.renderer.gl){
          const gl=scene.game.renderer.gl, previous=gl.getParameter(gl.FRAMEBUFFER_BINDING), framebuffer=gl.createFramebuffer();
          const read=o=>{const bytes=new Uint8Array(o.data.width*o.data.height*4);gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,o.tex.source[0].glTexture.webGLTexture,0);compare(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE,'GPU framebuffer');gl.readPixels(0,0,o.data.width,o.data.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return bytes;};
          try{const x=read(a),y=read(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])throw Error(stage+'/GPU-town: byte '+i+' '+x[i]+' != '+y[i]);}
          finally{gl.bindFramebuffer(gl.FRAMEBUFFER,previous);gl.deleteFramebuffer(framebuffer);}
        }
        if (b && (key === 'mist' || key === 'silt')) {
          const bytes = b.data.data; let count = 0;
          for (let i = 3; i < bytes.length; i += 4) if (bytes[i]) count++;
          compare(b.img.visible === (count > 0), stage + ': widoczność pustej warstwy ' + key);
          if (key === 'mist') compare(next.mistAlphaPixels === count, stage + ': licznik pikseli mgły');
        }
      }
      compare(old.groundChunks.size === next.groundChunks.size, stage + ': liczba fragmentów');
      for (const [id, a] of old.groundChunks) {
        const b = next.groundChunks.get(id);
        compare(!!b, stage + ': fragment ' + id);
        sameCanvas(a.tex.getSourceImage(), b.tex.getSourceImage(), stage + '/fragment/' + id);
      }
      const props = layers => layers.props.map(p => [p.texture.key, p.x, p.y, p.tintTopLeft, p.flipX, p.depth]);
      compare(JSON.stringify(props(old)) === JSON.stringify(props(next)), stage + ': rekwizyty');
      compare(JSON.stringify(old.borders.commandBuffer) === JSON.stringify(next.borders.commandBuffer), stage + ': granice');
      allRows.push(row);
    };
    try {
      for (const [mode, seed] of [['sp', 777], ['mp', 12345], ['sp', 98765], ['mp', 777], ...(fixture ? [['fixture', 0]] : [])]) {
        clock.now += 1600; // allow both versions to finish loading after the previous world's town refresh
        const world = mode === 'fixture' ? null : createWorld(seed, .85, mode === 'mp' ? { names: ['A', 'B'], aiCount: 2, races: ['orcs', 'elves'] } : undefined);
        if (world) prime(world);
        const state = mode === 'fixture' ? fixture : mode === 'mp' ? project(world, 0, newKnowledge(world), { offers: [], nextOffer: 1 }) : world;
        const a = structuredClone(state), b = structuredClone(state);
        if (state.network) { oldNetwork.prepare(a, true); network.prepare(b, true); }
        else { oldPrime(a); prime(b); }
        const obsolete = [...keys(old), ...keys(next)];
        oldGame.state = a;
        if (OldLayers) old.rebuild(a, true); else oldScene.rebuild();
        next.rebuild(b, true);
        // Stara scena odświeżała nakładki już w rebuild(), przed kolejnym preRender kamery.
        // Odtwarzamy tę samą historię malowania także dla wydzielonego modułu.
        refreshOld(true); next.refresh(true);
        const camera = scene.cameras.main;
        const home = a.settlements.find(st => st.faction === 0);
        camera.centerOn(home.x * 32, home.y * 32); camera.preRender();
        refreshOld(true); next.refresh(true); old.refreshTown(); next.refreshTown();
        for (const key of obsolete) compare(!scene.textures.exists(key), `${mode}: nie usunięto tekstury ${key}`);
        compareLayers(`${mode}/${seed}/start`);
        for (const [s, d] of [[a, oldDerived(a)], [b, derived(b)]]) {
          const i = Math.floor(home.y) * s.map.w + Math.floor(home.x);
          s.map.silt[i] = .9; s.map.terrain[i] = s.map.terrain[i] === T.FOREST ? T.HILLS : T.FOREST;
          s.map.owner[i] = 1;
          d.terrainVersion++; d.territoryVersion++; d.visionVersion++;
          d.visible.fill(0); s.map.explored[i] = 1;
          if (s === a) old.dirtyGroundTiles.add(i); else next.markDirty([i]);
        }
        clock.now += 1600;
        refreshOld(false); next.refresh(false); old.refreshTown(); next.refreshTown();
        compareLayers(`${mode}/${seed}/teren-widocznosc`);
        camera.setZoom(.5); camera.centerOn(0, 0); camera.preRender();
        clock.now += 1600;
        refreshOld(false); next.refresh(false);
        compareLayers(`${mode}/${seed}/kamera`);
        oldDerived(a).terrainVersion++; derived(b).terrainVersion++;
        clock.now += 1600;
        refreshOld(false); next.refresh(false);
        compareLayers(`${mode}/${seed}/pelne-odswiezenie`);
        if (state.network && next.groundQueue) {
          const i = a.map.explored.findIndex(v => !v);
          if (i >= 0) {
            const x = i % a.map.w, y = Math.floor(i / a.map.w);
            camera.centerOn((x + .5) * 32, (y + .5) * 32); camera.preRender();
            for (const [s, d] of [[a, oldDerived(a)], [b, derived(b)]]) {
              s.map.explored[i] = 1; s.map.terrain[i] = T.FOREST; s.map.elev[i] = .7;
              d.visible[i] = 1; d.visionVersion++; d.terrainVersion++;
            }
            old.dirtyGroundTiles.add(i); next.markDirty([i]); next.groundQueue.tile(i, 2);
            next.paintFog(b, derived(b), b.map.explored);
            const fog = next.overlays.fog, p = ((y * fog.res + 4) * fog.data.width + x * fog.res + 4) * 4 + 3;
            compare(fog.data.data[p] === 255, 'pending unknown ground remains covered');
            clock.now += 1600; refreshOld(true); next.refresh(true); old.refreshTown(); next.refreshTown(true);
            compareLayers(`${mode}/${seed}/odkrycie-z-kolejki`);
            compare(fog.data.data[p] < 255, 'finished ground becomes visible');
          }
        }
      }
      // Tło menu nie zasłania świata mgłą wojny, także po zakończeniu MP.
      clock.now += 1600;
      oldGame.state = null;
      const random = Math.random;
      Math.random = () => .000008888;
      try {
        if (OldLayers) {
          const { createWorld: oldCreate } = await import(baseUrl + '/src/sim/mapgen.ts');
          const s = oldCreate(8888, 1); oldPrime(s); s.map.explored.fill(1); old.rebuild(s, false);
        } else oldScene.rebuild();
      } finally { Math.random = random; }
      const background = structuredClone(old.view); prime(background);
      next.rebuild(background, false);
      refreshOld(true); next.refresh(true); old.refreshTown(); next.refreshTown();
      compareLayers('powrot-do-menu');
    } finally { Date.now = nativeNow; }
    return { ok: true, comparisons: allRows.length, rows: allRows };
  }, { baseUrl: '/' + relative(root, dir).replaceAll('\\', '/'), hasLayers: existsSync(resolve(dir, 'src/render/WorldLayers.ts')), fixture });
  assert.deepEqual(errors, []);
  await writeFile(resolve(out, 'result.json'), JSON.stringify({ baseline, menuLabel, ...result, errors }, null, 2));
  console.log(JSON.stringify({ baseline, menuLabel, ok: result.ok, comparisons: result.comparisons, errors }));
} finally {
  await browser?.close(); await server.close();
  await rm(dir, { recursive: true, force: true });
}
