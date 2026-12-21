// Czy serwer multiplayer podaje dokładnie zbudowaną wersję z dist/ i czy zawiera ona rasy graczy.
// Uruchamia serwer na izolowanych danych (pusty katalog sesji), pobiera stronę i jej zasoby
// tak jak przeglądarka gracza i porównuje je bajt po bajcie z plikami w dist/.
// Użycie (po npm run build): npx tsx scripts/verify-served.ts
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createHost } from '../server/index';
import assert from 'node:assert/strict';

const root = resolve(import.meta.dirname, '..');
const dir = await mkdtemp(resolve(tmpdir(), 'mgla-served-'));
const sha = (b: Buffer | Uint8Array) => createHash('sha256').update(b).digest('hex').slice(0, 16);
let failed = false;
const host = await createHost({ port: 0, dataDir: dir, root });
try {
  const response = await fetch(host.url + '/build-info.json');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store', 'identyfikator wersji nie może utknąć w pamięci przeglądarki');
  const servedInfo = await response.json();
  const diskInfo = JSON.parse(await readFile(resolve(root, 'dist/build-info.json'), 'utf8'));
  assert.deepEqual(servedInfo, diskInfo, 'metadane serwowanej paczki');
  const { sourceDigest, repositoryInfo } = await import(new URL('./lib/project.mjs', import.meta.url).href);
  assert.equal(servedInfo.source, sourceDigest(root), 'paczka musi odpowiadać aktualnym plikom, także bez commita');
  assert.equal(servedInfo.revision, repositoryInfo(root).revision, 'rewizja zbudowanej paczki');
  console.log(`Identyfikator źródeł: zgodny (${servedInfo.source.slice(0, 16)})`);
  const page = await fetch(host.url + '/');
  const html = await page.text();
  const disk = await readFile(resolve(root, 'dist', 'index.html'), 'utf8');
  console.log(`index.html: ${html === disk ? 'zgodny' : 'RÓŻNY'} z dist/ (zbudowano ${(await stat(resolve(root, 'dist', 'index.html'))).mtime.toLocaleString('pl-PL')})`);
  if (html !== disk) failed = true;
  const assets = [...html.matchAll(/(?:src|href)="\.?\/([^"]+\.(?:js|css))"/g)].map((m) => m[1]);
  if (!assets.length) failed = true;
  let bundle = '';
  for (const a of assets) {
    const served = Buffer.from(await (await fetch(`${host.url}/${a}`)).arrayBuffer());
    const local = await readFile(resolve(root, 'dist', a));
    const same = served.equals(local);
    console.log(`${a}: ${same ? 'zgodny' : 'RÓŻNY'} (${sha(served)}, ${served.length} B)`);
    if (!same) failed = true;
    if (a.endsWith('.js')) bundle += served.toString('utf8');
  }
  // Module workers are separate production assets and must be served from this exact build too.
  const workers = [...bundle.matchAll(/(?:assets\/)?(decode-worker-[\w-]+\.js)/g)].map(m => `assets/${m[1]}`);
  assert.ok(workers.length, 'brak dekodera sieci w paczce produkcyjnej');
  for (const worker of new Set(workers)) {
    const response = await fetch(`${host.url}/${worker}`); assert.equal(response.status, 200);
    const served = Buffer.from(await response.arrayBuffer());
    assert.ok(served.equals(await readFile(resolve(root, 'dist', worker))), 'worker musi odpowiadać dist');
    console.log(`${worker}: zgodny (${served.length} B)`);
  }
  // Zawartość aktualnego klienta, w tym połączone życie i pierwszy łańcuch zaopatrzenia.
  for (const needle of ['Marszałek Latarni', 'Przymierze kupieckie', 'Łupieżca Kła', 'Wóz Kamiennego Progu', 'Twój lud', 'Przegląd świata', 'Oddział do prób', 'Bursztynowe Gniazdo', 'Ogar Zmierzchu', 'Bursztynowy rdzeń', 'Ładunek bursztynu', 'Troll Głazownik', 'Śpiący Gaj', 'Rubieże Kotliny i Boru']) {
    const ok = bundle.includes(needle);
    console.log(`${ok ? 'jest' : 'BRAK'}: ${needle}`);
    if (!ok) failed = true;
  }
} finally {
  await host.close();
  await rm(dir, { recursive: true, force: true });
}
console.log(failed ? 'Serwowane pliki NIE odpowiadają bieżącej wersji.' : 'Serwer podaje bieżącą wersję z mieszkańcami świata.');
if (failed) process.exitCode = 1;
