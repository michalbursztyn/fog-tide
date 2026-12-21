// Sprawdza istniejące sesje multiplayer w nowej wersji (rasy graczy) na izolowanej kopii danych:
// każda sesja się wczytuje, dostaje nietkniętą kopię .v4.json, Ludzie mają rasę, ludzie grający
// Grzybnią lub Szklanymi zostają przy swojej kulturze, a symulacja działa dalej przez minutę gry.
// Użycie: npx tsx scripts/verify-race-sessions.ts [katalog z sesjami, domyślnie data/sessions]
import { cp, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createHost } from '../server/index';
import { SAVE_VERSION } from '../src/sim/mapgen';
import { tick } from '../src/sim/sim';
import { fxQueue } from '../src/sim/world';

const source = resolve(process.argv[2] ?? 'data/sessions');
const dir = await mkdtemp(resolve(tmpdir(), 'fog-race-sessions-'));
let failed = false;
try {
  const files = (await readdir(source)).filter((n) => /^[a-f0-9]{16}\.json$/.test(n));
  if (!files.length) throw Error('Brak sesji do sprawdzenia w podanym katalogu');
  for (const n of files) await cp(resolve(source, n), resolve(dir, n));
  const host = await createHost({ port: 0, dataDir: dir });
  try {
    for (const n of files) {
      const id = n.slice(0, 16);
      const l = host.lobbies.get(id);
      if (!l?.state) { console.log(`BŁĄD ${id}: sesja się nie wczytała`); failed = true; continue; }
      const s = l.state;
      const original = await readFile(resolve(source, n), 'utf8');
      const copy = JSON.parse(original).lobby.state.version === 4 ? await readFile(resolve(dir, `${id}.v4.json`), 'utf8') : original;
      const humans = s.multiplayer!.humans.map((f) => `${s.factions[f].name}: ${s.factions[f].defId}${s.factions[f].race ? `/${s.factions[f].race}` : ''}`);
      const ok = s.version === SAVE_VERSION && copy === original
        && s.multiplayer!.humans.every((f) => (s.factions[f].defId === 'kin') === !!s.factions[f].race)
        && l.seats.every((seat) => seat.race === s.factions[seat.faction].race || seat.culture === s.factions[seat.faction].defId);
      const before = s.time;
      for (let i = 0; i < 600 && !s.outcome; i++) { s.events = s.events.filter((e) => e.faction !== undefined); tick(s); fxQueue.length = 0; }
      console.log(`${ok ? 'OK  ' : 'BŁĄD'} ${id} · czas ${Math.round(before)} → ${Math.round(s.time)} s · ${humans.join(', ')}`);
      if (!ok) failed = true;
    }
  } finally {
    await host.close();
  }
  // oryginalne pliki nie zostały dotknięte
  for (const n of files) if ((await readFile(resolve(source, n), 'utf8')).length === 0) failed = true;
  console.log(failed ? 'Są problemy.' : `Wszystkie sesje (${files.length}) działają w nowej wersji.`);
} finally {
  await rm(dir, { recursive: true, force: true });
}
if (failed) process.exitCode = 1;
