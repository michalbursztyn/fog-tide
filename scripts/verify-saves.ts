// Zgodność zapisów z bieżącym kodem. Tylko odczyt: pliki nie są zmieniane.
// Każdy zapis multiplayer (i opcjonalnie wyeksportowany zapis singleplayer) jest wczytywany
// tak jak przez serwer lub grę, a potem symulowany w pamięci przez kilka minut.
// Użycie: npx tsx scripts/verify-saves.ts [katalog z sesjami] [plik zapisu solo.json ...]
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { prime, tick } from '../src/sim/sim';
import { migrate } from '../src/sim/save';
import { MIN_SAVE_VERSION, SAVE_VERSION } from '../src/sim/mapgen';
import { commandCap, commandUsed } from '../src/sim/specs';
import type { GameState } from '../src/sim/types';
import { fxQueue } from '../src/sim/world';

const args = process.argv.slice(2);
const dir = resolve(args[0] ?? 'data/sessions');
const solo = args.slice(1);
const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

function exercise(s: GameState, label: string): void {
  const t0 = s.time;
  const outcome = JSON.stringify(s.outcome);
  let ticks = 0;
  for (; ticks < 3000 && !s.outcome; ticks++) {
    if (!s.multiplayer) s.events = [];
    tick(s);
    fxQueue.length = 0;
  }
  const humans = s.multiplayer?.humans ?? [0];
  const cmd = humans.map((f) => `${commandUsed(s, f)}/${commandCap(s, f)}`).join(' ');
  console.log(`${label}: OK, ${(t0 / 60).toFixed(1)} → ${(s.time / 60).toFixed(1)} min${outcome !== 'null' ? `, zakończony (${JSON.parse(outcome).reason})` : ''}, dowodzenie ludzi ${cmd}`);
}

const files = readdirSync(dir).filter((f) => /^[a-f0-9]{16}\.json(\.bak)?$/.test(f));
if (!files.length && !solo.length) throw Error('Brak zapisów do sprawdzenia');
const before = new Map(files.map((f) => [f, sha(resolve(dir, f))]));
let failed = 0;
for (const f of files) {
  try {
    const data = JSON.parse(readFileSync(resolve(dir, f), 'utf8'));
    const s = data.lobby.state as GameState;
    // te same warunki co przy starcie serwera
    if (data.format !== 1 || ![4, SAVE_VERSION].includes(s?.version) || !s.multiplayer) throw Error('nieobsługiwany format');
    migrate(s);
    prime(s);
    fxQueue.length = 0;
    exercise(s, f);
  } catch (e) {
    failed++;
    console.log(`${f}: BŁĄD ${(e as Error).message}`);
  }
}
for (const file of solo) {
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    const v = data.state?.version;
    if (v < MIN_SAVE_VERSION || v > SAVE_VERSION) throw Error(`wersja ${v} poza zakresem`);
    const s = migrate(data.state);
    prime(s);
    exercise(s, `solo ${file.split(/[\\/]/).pop()} (wersja ${v})`);
  } catch (e) {
    failed++;
    console.log(`${file}: BŁĄD ${(e as Error).message}`);
  }
}
const changed = files.filter((f) => sha(resolve(dir, f)) !== before.get(f) || !statSync(resolve(dir, f)).isFile());
console.log(`${files.length} plików sesji, ${solo.length} zapisów solo, błędy: ${failed}, zmienione pliki: ${changed.length}`);
if (failed || changed.length) process.exitCode = 1;
