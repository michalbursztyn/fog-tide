// Trzy cywilizacje dla ludzi, nowe jednostki, weterani i kronika partii.
import test from 'node:test';
import { PROTOCOL } from '../src/net/protocol';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { WebSocket } from 'ws';
import { BUILDINGS } from '../src/content/buildings';
import { T } from '../src/content/terrain';
import { UNITS } from '../src/content/units';
import { createSettlement, spawnUnit, trainError } from '../src/sim/build';
import { createWorld } from '../src/sim/mapgen';
import { flagsFor, withPlayer } from '../src/sim/player';
import { prime, tick } from '../src/sim/sim';
import { commandCap } from '../src/sim/specs';
import { cmdResearch } from '../src/sim/commands';
import type { Building, GameState } from '../src/sim/types';
import { attackMult, captureSettlement, counterMult, mistImmune, rank, RANKS, TIDESONG_LEVEL, updateDefenses } from '../src/sim/units';
import { buildingName, fdef, fxQueue, newId, rebuildIndex } from '../src/sim/world';
import { CHRONICLE_EVERY } from '../src/sim/chronicle';
import { LEVIATHAN, LEVIATHAN_FROM, LEVIATHAN_STAY, leviathan, leviathanTick } from '../src/sim/leviathan';
import { newKnowledge, project } from '../server/view';
import { createHost } from '../server/index';

const mp = (cultures: string[], aiCount = 2, seed = 777) => {
  const s = createWorld(seed, 0.85, { names: cultures.map((_, i) => `Gracz ${i + 1}`), aiCount, legacyCultures: cultures });
  prime(s);
  fxQueue.length = 0;
  return s;
};
const run = (s: GameState, seconds: number) => {
  for (let i = 0; i < seconds * 10 && !s.outcome; i++) {
    tick(s);
    fxQueue.length = 0;
  }
};

test('ludzie wybierają cywilizację: kultura, start, szkliwo i nazwy budowli', () => {
  for (const seed of [777, 12345, 98765]) {
    const s = mp(['spore', 'glass'], 2, seed);
    const [a, b] = s.multiplayer!.humans;
    assert.equal(s.factions[a].defId, 'spore');
    assert.equal(s.factions[b].defId, 'glass');
    assert.deepEqual(s.units.filter((u) => u.faction === a).map((u) => u.type).sort(), ['sniffer', 'sporeling', 'sporeling']);
    assert.deepEqual(s.units.filter((u) => u.faction === b).map((u) => u.type).sort(), ['mirror', 'shard', 'shard']);
    const cap = s.settlements.find((st) => st.faction === b)!;
    assert.equal(s.map.terrain[cap.y * s.map.w + cap.x], T.GLASS, 'stolica Szklanych stoi na szkliwie');
    let glass = 0;
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) if (s.map.terrain[(cap.y + dy) * s.map.w + cap.x + dx] === T.GLASS) glass++;
    assert.ok(glass > 10, `szkliwo wokół stolicy (${glass})`);
    assert.equal(buildingName(s, a, 'barracks'), 'Sporangium');
    assert.equal(buildingName(s, b, 'armory'), 'Zbrojownia Kryształu');
    assert.equal(fdef(s, a).css !== fdef(s, b).css, true, 'gracze mają własne kolory');
    // każda cywilizacja ludzi przeżywa start (dawniej Szklani głodowali)
    run(s, 480);
    for (const f of [a, b]) assert.ok(s.factions[f].alive && s.settlements.some((st) => st.faction === f), `seed ${seed}: ${s.factions[f].defId} żyje`);
  }
  const old = mp(['kin', 'kin']);
  assert.ok(old.multiplayer!.humans.every((f) => old.factions[f].defId === 'kin' && old.factions[f].race === 'humans'), 'brak wyboru oznacza Ludzi');
});

test('Grzybnia ludzi: zarasta ziemię i rodzi darmowe Zarodniki w granicach dowodzenia', () => {
  const s = mp(['spore', 'kin'], 0);
  const f = s.multiplayer!.humans[0];
  const land0 = s.map.owner.filter((o) => o === f).length;
  // liczymy nowe Zarodniki, nie stan oddziału: przy brzegu mgły ktoś mógł już zginąć od Mgławców
  const ids0 = new Set(s.units.map((u) => u.id));
  run(s, 100);
  assert.ok(s.map.owner.filter((o) => o === f).length > land0, 'grzybnia poszerza ziemie');
  assert.ok(s.units.some((u) => u.faction === f && u.type === 'sporeling' && !ids0.has(u.id)), 'stolica wydała Zarodnik');
  // limit dowodzenia zatrzymuje darmowe jednostki
  const cap = commandCap(s, f);
  const home = s.settlements.find((st) => st.faction === f)!;
  while (s.units.filter((u) => u.faction === f && UNITS[u.type].dmg > 0).length < cap) spawnUnit(s, 'sporeling', f, home.x + 0.5, home.y + 2.5);
  const before = s.units.filter((u) => u.faction === f).length;
  flagsFor(s, f);
  s.factions[f].flags.spawnAt = 0;
  run(s, 3);
  assert.equal(s.units.filter((u) => u.faction === f).length, before);
});

test('odkrycia kultur: Grzybnia nie zbada łosi, Pluwacze wymagają Kwaśnych Zarodni', () => {
  const s = mp(['spore', 'glass'], 0);
  const [a, b] = s.multiplayer!.humans;
  for (const f of [a, b]) s.factions[f].res = { food: 900, mat: 900, ess: 900 };
  const st = s.settlements.find((x) => x.faction === a)!;
  st.pop = 30;
  s.buildings.push({ id: newId(s), type: 'barracks', faction: a, settlementId: st.id, x: st.x + 1, y: st.y + 1, progress: 1, workers: 0, hp: 120, cooldown: 0, lastAttacked: -99 });
  rebuildIndex(s);
  assert.match(withPlayer(s, a, () => cmdResearch(s, 'riding')) ?? '', /kultury/);
  assert.match(trainError(s, st, 'spitter') ?? '', /odkrycia/);
  assert.equal(withPlayer(s, a, () => cmdResearch(s, 'acidspores')), null);
  assert.equal(trainError(s, st, 'spitter'), null);
  assert.equal(trainError(s, st, 'warden'), 'Niedostępne');
  assert.equal(withPlayer(s, b, () => cmdResearch(s, 'resonance')), null);
  assert.match(withPlayer(s, b, () => cmdResearch(s, 'acidspores')) ?? '', /kultury/);
});

test('nowe jednostki: kwas przebija pancerz, rezonans kruszy sąsiednie budowle, Pieśń Przypływu', () => {
  const s = mp(['spore', 'glass'], 0);
  const [a, b] = s.multiplayer!.humans;
  const spit = spawnUnit(s, 'spitter', a, 10.5, 10.5);
  const shard = spawnUnit(s, 'shard', b, 11.5, 10.5);
  const colossus = spawnUnit(s, 'colossus', b, 12.5, 10.5);
  assert.ok(counterMult(spit, colossus) > 1.5, 'Pluwacz ignoruje pancerz kolosa');
  assert.ok(counterMult(shard, spawnUnit(s, 'bloater', a, 9.5, 9.5)) < 0.7, 'zwykły pocisk odbija się od pancerza');
  // Chór Szkła: trafienie w jedną budowlę rani też sąsiednią
  const home = s.settlements.find((x) => x.faction === a)!;
  const mk = (x: number): Building => ({ id: newId(s), type: 'tower', faction: a, settlementId: home.id, x, y: home.y + 6, progress: 1, workers: 0, hp: BUILDINGS.tower.hp, cooldown: 0, lastAttacked: -99 });
  const t1 = mk(home.x);
  const t2 = mk(home.x + 1);
  const far = mk(home.x + 5);
  s.buildings.push(t1, t2, far);
  rebuildIndex(s);
  s.factions[b].discoveries.push('resonance');
  const choir = spawnUnit(s, 'choir', b, home.x + 0.5, home.y + 10.5);
  choir.order = { kind: 'attack', targetId: t1.id };
  for (let i = 0; i < 40 && t1.hp === BUILDINGS.tower.hp; i++) {
    tick(s);
    fxQueue.length = 0;
  }
  assert.ok(t1.hp < BUILDINGS.tower.hp, 'cel trafiony');
  assert.ok(t2.hp < BUILDINGS.tower.hp, 'sąsiednia wieża też');
  assert.equal(far.hp, BUILDINGS.tower.hp, 'daleka wieża nietknięta');
  assert.equal(mistImmune(s, shard), true);
  assert.equal(mistImmune(s, spit), false);
  // Pieśń Przypływu: +25% obrażeń tylko wtedy, gdy mgła stoi wysoko
  const mirror = spawnUnit(s, 'mirror', b, 60.5, 60.5);
  s.tide.level = 0.2;
  const base = attackMult(s, mirror);
  s.factions[b].discoveries.push('tidesong');
  assert.equal(attackMult(s, mirror), base, 'przy niskiej mgle bez zmian');
  s.tide.level = TIDESONG_LEVEL + 0.01;
  assert.equal(attackMult(s, mirror), base * 1.25);
  assert.equal(attackMult(s, spit), 1, 'Grzybnia nie ma tej pieśni');
});

test('weterani: doświadczenie za zabójstwa, rangi wzmacniają i przetrwają zapis', () => {
  const s = mp(['kin', 'kin'], 0);
  const [a, b] = s.multiplayer!.humans;
  const vet = spawnUnit(s, 'warden', a, 20.5, 20.5);
  for (let k = 0; k < RANKS[2] + 1; k++) {
    const victim = spawnUnit(s, 'scout', b, 20.9, 20.5);
    victim.hp = 1;
    for (let i = 0; i < 20 && victim.hp > 0; i++) {
      tick(s);
      fxQueue.length = 0;
    }
  }
  assert.equal(rank(vet), 3);
  assert.ok(fxQueue.length >= 0);
  const copy = JSON.parse(JSON.stringify(s)) as GameState;
  assert.equal(rank(copy.units.find((u) => u.id === vet.id)!), 3);
  // weteran otrzymuje mniej obrażeń niż rekrut od tej samej wieży
  const home = s.settlements.find((x) => x.faction === b)!;
  // cel stoi na otwartym polu (w lesie wieża nie dostrzega go z daleka)
  s.map.terrain[47 * s.map.w + 50] = T.MEADOW;
  const tower: Building = { id: newId(s), type: 'tower', faction: b, settlementId: home.id, x: 50, y: 50, progress: 1, workers: 0, hp: 160, cooldown: 0, lastAttacked: -99 };
  s.buildings.push(tower);
  rebuildIndex(s);
  const taken = (u: typeof vet) => {
    const others = s.units.filter((o) => o !== u);
    const keep = s.units;
    s.units = [u];
    u.x = 50.5;
    u.y = 47.5;
    u.hp = UNITS[u.type].hp;
    tower.cooldown = 0;
    updateDefenses(s, 0.1);
    s.units = keep;
    void others;
    return UNITS[u.type].hp - u.hp;
  };
  const rookie = spawnUnit(s, 'warden', a, 0.5, 0.5);
  const v = taken(vet), r = taken(rookie);
  assert.ok(Math.abs(v / r - (1 - 3 * 0.08)) < 1e-9, `weteran ${v.toFixed(2)} vs rekrut ${r.toFixed(2)}`);
});

test('kronika: próbki co minutę, wydarzenia podboju, widoczna dopiero po końcu partii gracza', () => {
  const s = mp(['spore', 'kin'], 1);
  const [a, b] = s.multiplayer!.humans;
  run(s, CHRONICLE_EVERY * 3 + 1);
  assert.ok((s.chronicle?.samples.length ?? 0) >= 3);
  const smp = s.chronicle!.samples.at(-1)!;
  assert.ok(smp.f[a] && smp.f[b] && smp.f[1], 'próbka zawiera wszystkie cywilizacje');
  assert.equal(project(s, b, newKnowledge(s), { offers: [], nextOffer: 1 }).chronicle, undefined, 'w trakcie gry kronika jest ukryta');
  for (const st of s.settlements.filter((x) => x.faction === b)) captureSettlement(s, st, a);
  assert.ok(s.chronicle!.events.some((e) => e.text.includes('zdobywa osadę')));
  const view = project(s, b, newKnowledge(s), { offers: [], nextOffer: 1 });
  assert.ok(view.chronicle, 'pokonany gracz widzi kronikę');
  // w widoku gracza jego frakcja ma identyfikator 0
  assert.ok(view.chronicle!.samples.at(-1)!.f[0]);
  assert.equal(view.chronicle!.samples.at(-1)!.f[0][2], s.chronicle!.samples.at(-1)!.f[b][2]);
});

test('lobby: człowiek nie wybiera już Grzybni ani Szklanych, wszyscy prowadzą Ludzi', { timeout: 30000 }, async () => {
  const dir = await mkdtemp(resolve(tmpdir(), 'fog-mp-'));
  const host = await createHost({ port: 0, dataDir: dir });
  const sockets: WebSocket[] = [];
  try {
    const res = await fetch(host.url + '/api/lobbies', { method: 'POST', headers: { origin: host.url, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Ala', maxPlayers: 2, aiCount: 1, difficulty: 0.85 }) });
    const created = (await res.json()) as { id: string; token: string; inviteUrl: string };
    const messages: unknown[][] = [[], []];
    const open = async (i: number, token: string, name: string) => {
      const ws = new WebSocket(host.url.replace('http', 'ws') + '/socket', { origin: host.url });
      sockets.push(ws);
      ws.on('message', (m) => messages[i].push(JSON.parse(String(m))));
      await new Promise((ok) => ws.once('open', ok));
      ws.send(JSON.stringify({ type: 'join', id: created.id, token, name, protocol: PROTOCOL }));
      return ws;
    };
    const wait = async (i: number, pred: (m: any) => boolean) => {
      for (let t = 0; t < 250; t++) {
        const m = messages[i].find(pred);
        if (m) return m as any;
        await new Promise((r) => setTimeout(r, 20));
      }
      throw Error('brak wiadomości');
    };
    const a = await open(0, created.token, 'Ala');
    await wait(0, (m: any) => m.type === 'joined');
    const b = await open(1, created.inviteUrl.split('.').pop()!, 'Bartek');
    await wait(1, (m: any) => m.type === 'joined');
    let seq = [0, 0];
    const send = (ws: WebSocket, i: number, body: object) => ws.send(JSON.stringify({ seq: ++seq[i], ...body }));
    send(b, 1, { type: 'ready', ready: true });
    await wait(0, (m: any) => m.type === 'lobby' && m.lobby.seats[1]?.ready);
    // dawna wiadomość wyboru kultury nie otwiera Grzybni ani Szklanych
    send(b, 1, { type: 'culture', culture: 'glass' });
    await wait(1, (m: any) => m.type === 'error' && /rasy/.test(m.error));
    for (const bad of ['glass', 'spore', 'kin', 'nieznana']) send(b, 1, { type: 'race', race: bad });
    await wait(1, () => messages[1].filter((x: any) => x.type === 'error' && /Nieznana rasa/.test(x.error)).length === 4);
    send(b, 1, { type: 'race', race: 'humans' });
    await wait(0, (m: any) => m.type === 'lobby' && m.lobby.seats[1]?.race === 'humans');
    send(a, 0, { type: 'ready', ready: true });
    send(b, 1, { type: 'ready', ready: true });
    await wait(0, (m: any) => m.type === 'lobby' && m.lobby.seats.every((x: any) => x.ready));
    send(a, 0, { type: 'start' });
    const snap = await wait(1, (m: any) => m.type === 'snapshot');
    assert.equal(snap.state.factions[0].defId, 'kin', 'gość gra wspólnymi zasadami');
    assert.equal(snap.state.factions[0].race, 'humans', 'gość również prowadzi Ludzi');
    const world = host.lobbies.get(created.id)!.state!;
    assert.deepEqual(world.multiplayer!.humans.map((f) => [world.factions[f].defId, world.factions[f].race]), [['kin', 'humans'], ['kin', 'humans']]);
    // SI nadal gra Grzybnią
    assert.equal(world.factions[1].defId, 'spore');
    assert.ok(world.factions[1].alive && world.factions[1].ai);
    send(b, 1, { type: 'race', race: 'orcs' });
    await wait(1, (m: any) => m.type === 'error' && /przed startem/.test(m.error));
  } finally {
    for (const ws of sockets) ws.terminate();
    await host.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('stary zapis bez kultury i kroniki wczytuje się jako Ludzie', () => {
  const s = mp(['kin', 'kin'], 2);
  delete (s as Partial<GameState>).chronicle;
  const copy = JSON.parse(JSON.stringify(s)) as GameState;
  prime(copy);
  run(copy, 70);
  assert.ok(copy.chronicle && copy.chronicle.samples.length >= 1);
  assert.ok(copy.multiplayer!.humans.every((f) => copy.factions[f].defId === 'kin'));
  void createSettlement;
});

test('Lewiatan Mgły: wynurza się w Wielkim Przypływie po 15. min, nagradza zabójcę i wraca w głębiny', () => {
  const s = mp(['kin', 'glass'], 2);
  const [a, b] = s.multiplayer!.humans;
  const greatTide = (time: number) => {
    s.time = time;
    s.tide.cycle = 11;
    s.tide.clock = 11 * 150 + 0.34 * 150;
    s.tide.peaks[0] = 0.5;
  };
  greatTide(600);
  leviathanTick(s);
  assert.equal(leviathan(s), undefined, 'przed 15. minutą spokój');
  greatTide(LEVIATHAN_FROM + 10);
  leviathanTick(s);
  const lv = leviathan(s)!;
  assert.ok(lv, 'wynurza się');
  for (const f of [a, b]) assert.ok(s.log.some((l) => l.audience?.includes(f) && /Lewiatan Mgły/.test(l.text) && /od twojej stolicy/.test(l.text)), 'każdy gracz dostaje kierunek');
  assert.ok(s.chronicle!.events.some((e) => /wynurza/.test(e.text)));
  leviathanTick(s);
  assert.equal(s.units.filter((u) => u.type === LEVIATHAN).length, 1, 'tylko jeden naraz');
  assert.equal(lv.order?.kind, 'amove', 'idzie na najbliższą osadę');
  // ostatni cios: nagroda i łuska dla zabójcy
  const ess = s.factions[b].res.ess;
  lv.hp = 1;
  const hunter = spawnUnit(s, 'shard', b, lv.x + 1.2, lv.y);
  hunter.order = { kind: 'attack', targetId: lv.id };
  rebuildIndex(s);
  for (let i = 0; i < 40 && lv.hp > 0; i++) {
    tick(s);
    fxQueue.length = 0;
  }
  assert.ok(lv.hp <= 0, 'Lewiatan pokonany');
  assert.ok(s.factions[b].res.ess >= ess + 150 - 5);
  assert.ok(s.factions[b].discoveries.includes('scale'));
  const withScale = attackMult(s, hunter);
  s.factions[b].discoveries = s.factions[b].discoveries.filter((d) => d !== 'scale');
  const without = attackMult(s, hunter);
  s.factions[b].discoveries.push('scale');
  assert.equal(withScale / without > 1.09, true, 'łuska wzmacnia wojska');
  assert.ok(s.chronicle!.events.some((e) => /pokonuje Lewiatana/.test(e.text) && e.f === b));
  // kolejny, niepokonany: po czasie i przy niskiej mgle wraca w głębiny
  greatTide(LEVIATHAN_FROM + 2000);
  s.tide.cycle = 15;
  s.tide.clock = 15 * 150 + 0.34 * 150;
  leviathanTick(s);
  const second = leviathan(s)!;
  assert.ok(second);
  s.time += LEVIATHAN_STAY + 1;
  s.tide.level = 0.29;
  leviathanTick(s);
  assert.equal(leviathan(s), undefined, 'odpływa');
});
