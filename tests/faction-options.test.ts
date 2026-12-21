import test from 'node:test';
import { PROTOCOL } from '../src/net/protocol';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { WebSocket } from 'ws';
import { createHost } from '../server/index';
import { applyAction } from '../server/actions';
import { newKnowledge, project } from '../server/view';
import { T } from '../src/content/terrain';
import { UNITS } from '../src/content/units';
import { createSettlement, enqueueTraining, makeBuilding, placementError, spawnUnit, trainError } from '../src/sim/build';
import { buildingYield, updateEconomy } from '../src/sim/economy';
import { createWorld, SAVE_VERSION } from '../src/sim/mapgen';
import { migrate } from '../src/sim/save';
import { prime, tick } from '../src/sim/sim';
import { commandCap, commandUsed } from '../src/sim/specs';
import type { GameState, Unit } from '../src/sim/types';
import { counterMult, orderUnit, towerStats } from '../src/sim/units';
import { updateVision } from '../src/sim/vision';
import { fxQueue, rebuildIndex, recomputeAnchor } from '../src/sim/world';

const ctx = () => ({ offers: [], nextOffer: 1 });
const sha = (v: string) => createHash('sha256').update(v).digest('hex');
const A = 0, B = 4;
function arena(cultures = ['spore', 'kin']): GameState {
  const s = createWorld(4242, 0.85, { names: ['A', 'B'], aiCount: 0, legacyCultures: cultures });
  s.map.terrain.fill(T.MEADOW); s.map.elev.fill(0.8);
  s.map.silt.fill(0); s.map.creep.fill(-1); s.map.cut.fill(0);
  s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = [];
  for (const f of s.factions) f.res = { food: 3000, mat: 3000, ess: 3000 };
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9, caravanNext: 1e9, shellbackNext: 1e9 });
  for (const p of Object.values(s.multiplayer!.players)) p.explored.fill(1);
  createSettlement(s, A, 40, 40, true).pop = 30;
  createSettlement(s, B, 90, 40, true).pop = 30;
  prime(s); fxQueue.length = 0;
  return s;
}
function run(s: GameState, seconds: number): void {
  for (let i = 0; i < seconds * 10; i++) { tick(s); fxQueue.length = 0; }
}
const research = (s: GameState, f: number, id: string) => applyAction(s, f, { kind: 'research', id }, ctx());
const at = (s: GameState, x: number, y: number, terrain: number) => { s.map.terrain[y * s.map.w + x] = terrain; };

test('Cierniarz: odkrycie właściciela, koszt, mieszkańcy, kolejka i limit dowodzenia', () => {
  const s = arena(), st = s.settlements[0];
  s.buildings.push(makeBuilding(s, 'barracks', A, st.id, 41, 41, 1)); rebuildIndex(s);
  assert.match(trainError(s, st, 'rootguard') ?? '', /odkrycia/);
  assert.throws(() => research(s, B, 'thorns'), /kultury/);
  research(s, A, 'thorns');
  const before = structuredClone(s.factions[A].res), pop = st.pop;
  assert.ok(enqueueTraining(s, st, 'rootguard'));
  assert.equal(st.pop, pop - 1);
  for (const k of ['food', 'mat', 'ess'] as const) assert.equal(s.factions[A].res[k], before[k] - (UNITS.rootguard.cost[k] ?? 0));
  assert.equal(commandUsed(s, A), 1, 'kolejka rezerwuje dowodzenie');
  run(s, 14);
  const u = s.units.find((x) => x.type === 'rootguard');
  assert.ok(u && u.faction === A, 'szkolenie kończy się w normalnej symulacji');
  while (commandUsed(s, A) < commandCap(s, A)) spawnUnit(s, 'sporeling', A, 41.5, 41.5);
  assert.match(trainError(s, st, 'rootguard') ?? '', /dowodzenia/);
});

test('Cierniarz odpiera konnicę, ale przegrywa z ciężką piechotą i nie ma tarczy przeciw pociskom', () => {
  const duel = (enemy: string) => {
    const s = arena();
    const a = spawnUnit(s, 'rootguard', A, 60.5, 40.5), b = spawnUnit(s, enemy, B, 61.5, 40.5);
    orderUnit(s, a, { kind: 'attack', targetId: b.id }); orderUnit(s, b, { kind: 'attack', targetId: a.id });
    run(s, 25);
    return { a, b };
  };
  const cavalry = duel('rider');
  assert.ok(cavalry.a.hp > 0 && cavalry.b.hp <= 0, `konnica: ${cavalry.a.hp}/${cavalry.b.hp}`);
  const heavy = duel('colossus');
  assert.ok(heavy.a.hp <= 0 && heavy.b.hp > 0, 'Cierniarz nie zastępuje Pluwacza przeciw pancerzom');
  const slinger = { type: 'slinger' } as Unit;
  assert.equal(counterMult(slinger, { type: 'rootguard' } as Unit), 1);
  assert.ok(counterMult(slinger, { type: 'warden' } as Unit) < 1);
  assert.ok(UNITS.rootguard.speed < UNITS.rider.speed, 'obrońca nie staje się konnicą do pościgu');
});

test('Lustrzak przechwytuje machiny, zachowuje słabość przeciw ich eskorcie', () => {
  const s = arena(['glass', 'kin']);
  const mirror = spawnUnit(s, 'mirror', A, 60.5, 40.5), ram = spawnUnit(s, 'ram', B, 61.5, 40.5);
  orderUnit(s, mirror, { kind: 'attack', targetId: ram.id });
  const before = ram.hp;
  run(s, 4);
  assert.ok(before - ram.hp >= 24, `rzeczywiste trafienia korzystają z premii: ${before - ram.hp} obrażeń`);
  assert.equal(counterMult(mirror, ram), 2);
  assert.equal(counterMult(mirror, { type: 'warden' } as Unit), 1);
  assert.equal(counterMult({ type: 'warden' } as Unit, mirror), 1.25);
  assert.equal(counterMult(mirror, { type: 'colossus' } as Unit), 1);
});

test('Symbioza otwiera leśną osadę: budowa i plony dopiero po własnym odkryciu, bez wyrębu', () => {
  const s = arena();
  at(s, 42, 40, T.FOREST);
  assert.match(placementError(s, A, 'farm', 42, 40) ?? '', /terenu/);
  const forest = makeBuilding(s, 'farm', A, s.settlements[0].id, 42, 40, 1);
  assert.equal(buildingYield(s, forest, 2).food, 0, 'bez odkrycia brak leśnego plonu');
  assert.throws(() => research(s, B, 'symbiosis'), /kultury/);
  research(s, A, 'symbiosis');
  assert.equal(placementError(s, A, 'farm', 42, 40), null);
  const meadow = makeBuilding(s, 'farm', A, s.settlements[0].id, 38, 40, 1);
  assert.equal(buildingYield(s, forest, 2).food, buildingYield(s, meadow, 2).food! * 0.9);
  s.buildings.push(forest); rebuildIndex(s);
  updateEconomy(s, 10);
  assert.ok(s.map.cut.every((x) => x === 0));
  assert.equal(s.map.terrain[40 * s.map.w + 42], T.FOREST);
});

test('Obróbka Szkliwa: materiały bez lasu, niższy plon od gęstego boru, bez zużywania sąsiednich drzew', () => {
  const s = arena(['glass', 'spore']), st = s.settlements[0];
  at(s, 42, 40, T.GLASS);
  assert.match(placementError(s, A, 'lumber', 42, 40) ?? '', /terenu/);
  research(s, A, 'glasswork');
  assert.equal(placementError(s, A, 'lumber', 42, 40), null);
  const glass = makeBuilding(s, 'lumber', A, st.id, 42, 40, 1);
  assert.equal(buildingYield(s, glass, 2).mat, 0.26 * 2 * 0.7);
  for (let y = 38; y <= 42; y++) for (let x = 36; x <= 40; x++) at(s, x, y, T.FOREST);
  const forest = makeBuilding(s, 'lumber', A, st.id, 38, 40, 1);
  assert.ok(buildingYield(s, forest, 2).mat! > buildingYield(s, glass, 2).mat!);
  assert.equal(buildingYield(s, glass, 2).mat, 0.26 * 2 * 0.7, 'sąsiedni las nie daje dodatkowej premii');
  s.buildings.push(glass); rebuildIndex(s); updateEconomy(s, 10);
  assert.ok(s.map.cut.every((x) => x === 0), 'Szlifiernia na szkliwie nie wycina lasu obok');
  assert.throws(() => research(s, B, 'glasswork'), /kultury/);
  glass.faction = B;
  assert.equal(buildingYield(s, glass, 2).mat, 0, 'zdobycie budynku nie przenosi cudzej technologii');
});

test('odporność Szklanych nie omija zalania nowych zakładów; Kotwica chroni gospodarkę, Iglica nadal odporna', () => {
  const s = arena(['glass', 'spore']), st = s.settlements[0];
  research(s, A, 'glasswork'); at(s, 42, 40, T.GLASS);
  const quarry = makeBuilding(s, 'lumber', A, st.id, 42, 40, 1);
  s.rituals = [{ kind: 'flood', faction: B, x: 42.5, y: 40.5, r: 4, until: 100 }];
  assert.deepEqual(buildingYield(s, quarry, 2), {});
  const tower = makeBuilding(s, 'tower', A, st.id, 42, 40, 1);
  assert.equal(towerStats(s, tower).flooded, false);
  s.buildings.push(makeBuilding(s, 'anchor', A, st.id, 41, 40, 1)); rebuildIndex(s); recomputeAnchor(s);
  assert.ok(buildingYield(s, quarry, 2).mat! > 0);
});

test('zapisy 2/3/4 zachowują historię, a nowe odkrycia i kolejka przetrwają zapis i deterministyczny ciąg dalszy', () => {
  for (const version of [2, 3, 4]) {
    const old = arena(['kin', 'glass']); old.version = version;
    old.factions[A].discoveries.push('riding', 'herbs'); old.factions[A].flags.personal = 77;
    const history = structuredClone(old.log);
    if (version === 2) delete (old.map as Partial<GameState['map']>).cut;
    const restored = migrate(JSON.parse(JSON.stringify(old))); prime(restored);
    assert.equal(restored.version, SAVE_VERSION);
    // dawny Dom Czuwania to po migracji Ludzie z tymi samymi zasadami
    assert.equal(restored.factions[A].defId, 'kin');
    assert.equal(restored.factions[A].race, 'humans');
    assert.equal(restored.factions[B].defId, 'glass', 'człowiek grający Szklanymi zostaje przy swojej kulturze');
    assert.equal(restored.factions[B].race, undefined);
    assert.deepEqual(restored.factions[A].discoveries, ['riding', 'herbs']);
    assert.equal(restored.factions[A].flags.personal, 77); assert.deepEqual(restored.log, history);
    run(restored, 3);
  }
  const s = arena(['spore', 'glass']), st = s.settlements[0];
  s.buildings.push(makeBuilding(s, 'barracks', A, st.id, 41, 41, 1)); rebuildIndex(s);
  for (const id of ['thorns', 'symbiosis']) research(s, A, id);
  research(s, B, 'glasswork'); enqueueTraining(s, st, 'rootguard');
  const copy = migrate(JSON.parse(JSON.stringify(s))); prime(copy);
  run(s, 60); run(copy, 60);
  assert.deepEqual(copy, s);
  assert.ok(copy.units.some((u) => u.type === 'rootguard'));
  assert.equal(SAVE_VERSION, 9, 'władza i Strażnice: zapis 9 zachowuje rozwój osad i pięć społeczności');
});

test('multiplayer: własne odkrycia i nowa jednostka w widoku gościa, ukryte badania i wojsko rywala nie wyciekają', () => {
  const s = arena(['glass', 'spore']);
  research(s, A, 'glasswork'); research(s, B, 'thorns'); research(s, B, 'symbiosis');
  const guest = spawnUnit(s, 'rootguard', B, 91.5, 41.5);
  const hidden = spawnUnit(s, 'mirror', A, 41.5, 41.5);
  updateVision(s);
  const view = project(s, B, newKnowledge(s), ctx());
  assert.ok(view.factions[0].discoveries.includes('symbiosis'));
  assert.ok(!view.factions.some((f) => f.discoveries.includes('glasswork')));
  assert.ok(view.units.some((u) => u.id === guest.id && u.type === 'rootguard' && u.faction === 0));
  assert.ok(!view.units.some((u) => u.id === hidden.id));
  assert.throws(() => applyAction(s, A, { kind: 'train', id: s.settlements[1].id, type: 'rootguard' }, ctx()), /cel rozkazu/);
});

test('starsza sesja (zapis 4), w której ludzie grali Szklanymi i Grzybnią: serwer ją wczytuje bez zamiany kultur, z kopią v4, i gra trwa dalej', { timeout: 30000 }, async () => {
  const dir = await mkdtemp(resolve(tmpdir(), 'fog-faction-options-'));
  // Sesja zapisana przez poprzednią wersję: wersja stanu 4, miejsca z polem culture, bez ras.
  const old = createWorld(4242, 0.85, { names: ['Szklani', 'Grzybnia'], aiCount: 0, legacyCultures: ['glass', 'spore'] });
  old.version = 4;
  for (const f of old.factions) delete f.race;
  const tokens = ['t'.repeat(30), 'u'.repeat(30)];
  const id = 'abcdef0123456789';
  const lobbyFile = { format: 1, lobby: { id, invite: 'i'.repeat(30), maxPlayers: 2, aiCount: 0, difficulty: 0.85,
    seats: [{ name: 'Szklani', tokenHash: sha(tokens[0]), faction: A, ready: true, pauseCount: 0, memory: null, culture: 'glass' },
      { name: 'Grzybnia', tokenHash: sha(tokens[1]), faction: B, ready: true, pauseCount: 0, memory: null, culture: 'spore' }],
    state: old, speed: 1, action: { offers: [], nextOffer: 1 }, savedAt: 1, revision: 0, pauseUntil: 0, manualPause: false, disconnectUntil: 0, vote: null } };
  const original = JSON.stringify(lobbyFile);
  await writeFile(resolve(dir, `${id}.json`), original);
  const host = await createHost({ port: 0, dataDir: dir });
  const sockets: WebSocket[] = [], messages: any[][] = [[], []];
  try {
    // nietknięta kopia dla poprzedniej wersji gry
    assert.equal(await readFile(resolve(dir, `${id}.v4.json`), 'utf8'), original);
    const lobby = host.lobbies.get(id)!, s = lobby.state!;
    assert.equal(s.version, SAVE_VERSION);
    assert.deepEqual(s.multiplayer!.humans.map((f) => [s.factions[f].defId, s.factions[f].race]), [['glass', undefined], ['spore', undefined]]);
    const wait = async (i: number, pred: (m: any) => boolean) => {
      for (let n = 0; n < 250; n++) {
        const found = messages[i].find(pred); if (found) return found;
        await new Promise((r) => setTimeout(r, 20));
      }
      throw Error('brak oczekiwanej odpowiedzi lobby');
    };
    for (let i = 0; i < 2; i++) {
      const ws = new WebSocket(host.url.replace('http', 'ws') + '/socket', { origin: host.url }); sockets.push(ws);
      ws.on('message', (m) => messages[i].push(JSON.parse(String(m))));
      await new Promise((r) => ws.once('open', r));
      ws.send(JSON.stringify({ type: 'join', id, token: tokens[i], protocol: PROTOCOL }));
      await wait(i, (m) => m.type === 'joined');
    }
    const status = await wait(0, (m) => m.type === 'lobby' && m.lobby.seats.every((p: any) => p.connected));
    assert.deepEqual(status.lobby.seats.map((p: any) => p.culture), ['glass', 'spore'], 'lobby pokazuje kultury starszej sesji');
    const seq = [0, 0];
    const send = (i: number, body: object) => sockets[i].send(JSON.stringify({ seq: ++seq[i], ...body }));
    // wczytana sesja startuje wstrzymana: wznawiają ją głosy obu graczy
    send(0, { type: 'speed', speed: 1 }); send(1, { type: 'speed', speed: 1 });
    await wait(0, (m) => m.type === 'lobby' && !m.lobby.paused);
    const st = s.settlements.find((x) => x.faction === B)!;
    for (const f of [A, B]) s.factions[f].res = { food: 900, mat: 900, ess: 900 };
    st.pop = 20;
    if (!s.buildings.some((b) => b.settlementId === st.id && b.type === 'barracks')) s.buildings.push(makeBuilding(s, 'barracks', B, st.id, st.x + 1, st.y + 1, 1));
    rebuildIndex(s); host.broadcast(lobby, [], true);
    send(0, { type: 'command', command: { kind: 'research', id: 'glasswork' } });
    send(1, { type: 'command', command: { kind: 'research', id: 'thorns' } });
    // Odpowiedź stanu musi pokazać odkrycie, zanim wysyłamy zależne szkolenie.
    await wait(1, (m) => (m.state ?? m.patch)?.factions?.[0]?.discoveries?.includes('thorns'));
    send(1, { type: 'command', command: { kind: 'train', id: st.id, type: 'rootguard' } });
    for (let n = 0; n < 100 && !st.queue.some((q) => q.unit === 'rootguard'); n++) await new Promise((r) => setTimeout(r, 20));
    assert.ok(st.queue.some((q) => q.unit === 'rootguard'));
    assert.ok(s.factions[A].discoveries.includes('glasswork'));
    assert.ok(s.factions[B].discoveries.includes('thorns'));
    assert.deepEqual(messages.flat().filter((m) => m.type === 'error'), []);
  } finally {
    for (const ws of sockets) ws.terminate(); await host.close();
    await rm(dir, { recursive: true, force: true });
  }
});
