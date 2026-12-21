// Ludzie w nowych partiach, zachowana oprawa dawnych ras, rozwój osad i zgodność lobby.
import { trainableFor } from '../src/sim/siege';
import test from 'node:test';
import { PROTOCOL } from '../src/net/protocol';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { WebSocket } from 'ws';
import { createHost } from '../server/index';
import { BUILD_MENU, BUILDINGS } from '../src/content/buildings';
import { DISCOVERIES, DISCOVERY_ORDER } from '../src/content/discoveries';
import { FACTIONS } from '../src/content/factions';
import { PLAYER_RACES, RACES, ROLE_NAMES, type RaceId } from '../src/content/races';
import { RITUAL_ORDER, RITUALS } from '../src/content/rituals';
import { UNITS } from '../src/content/units';
import { foundError, placementError, spawnUnit } from '../src/sim/build';
import { cmdAttack, cmdBuild, cmdFound, cmdPlan, cmdResearch, cmdTrain, cmdUpgrade } from '../src/sim/commands';
import { realm } from '../scripts/recruit-fixture';
import { createWorld, SAVE_VERSION } from '../src/sim/mapgen';
import { migrate } from '../src/sim/save';
import { createMatch, normalizeSetup, SETUP } from '../src/sim/setup';
import { prime, tick } from '../src/sim/sim';
import type { GameState } from '../src/sim/types';
import { buildingName, discoveryFits, fdef, fxQueue, raceOf, unitName } from '../src/sim/world';

/** stan bez danych prezentacji: nazw frakcji, rasy, nazw osad i treści komunikatów */
function mechanics(s: GameState): unknown {
  const c = structuredClone(s);
  for (const f of c.factions) {
    delete f.race;
    f.name = '';
  }
  for (const st of c.settlements) st.name = '';
  c.log = c.log.map((l) => ({ t: l.t, kind: l.kind, x: l.x, y: l.y, audience: l.audience, text: '' }));
  if (c.chronicle) c.chronicle.events = c.chronicle.events.map((e) => ({ t: e.t, f: e.f, text: '' }));
  if (c.outcome) c.outcome = { ...c.outcome, reason: '' };
  for (const p of Object.values(c.multiplayer?.players ?? {})) if (p.outcome) p.outcome = { ...p.outcome, reason: '' };
  return c;
}

const run = (s: GameState, seconds: number) => {
  for (let i = 0; i < seconds * 10 && !s.outcome; i++) {
    if (s.events.length) s.events = [];
    tick(s);
    fxQueue.length = 0;
  }
};

const calm = () => normalizeSetup({ pace: SETUP.find((g) => g.key === 'pace')!.options.findIndex((o) => o.id === 'calm') });

test('integracja: Pobór Ludzi szkoli i uzupełnia straty', () => {
  let baseline: unknown;
  for (const race of PLAYER_RACES) {
    const s = realm([3, 1], { pop: 34, standing: 0 });
    s.factions[0].race = race;
    s.factions[0].name = RACES[race].name;
    assert.equal(cmdPlan(s, { op: 'guard', level: 'war' }), null);
    assert.equal(cmdPlan(s, { op: 'keep', unit: 'warden', delta: 9 }), null);
    assert.equal(cmdPlan(s, { op: 'order', unit: 'slinger', delta: 3 }), null);
    run(s, 90);
    assert.equal(s.units.filter(u => u.faction === 0 && u.type === 'warden').length, 9);
    assert.equal(s.units.filter(u => u.faction === 0 && u.type === 'slinger').length, 3);
    s.units.splice(s.units.findIndex(u => u.faction === 0 && u.type === 'warden'), 1);
    run(s, 45);
    assert.equal(s.units.filter(u => u.faction === 0 && u.type === 'warden').length, 9);
    const result = mechanics(s);
    if (race === 'humans') baseline = result;
    else assert.deepEqual(result, baseline, `${race}: ten sam koszt, populacja, kolejki, ruch i wynik Poboru`);
    const restored = migrate(JSON.parse(JSON.stringify(s)) as GameState);
    assert.deepEqual(restored.factions[0].plan, s.factions[0].plan, 'plan wraca z zapisu wersji 5');
    assert.equal(restored.factions[0].race, race);
  }
});

test('katalog: Ludzie są jedyną grywalną rasą; zachowujemy oprawę historycznych ras', () => {
  assert.deepEqual(PLAYER_RACES, ['humans']);
  assert.equal(FACTIONS.kin.name, 'Ludzie');
  assert.ok(RACES.orcs && RACES.elves && RACES.dwarves, 'dawne zapisy zachowują oprawę');
  assert.deepEqual(Object.keys(ROLE_NAMES).sort(), [...FACTIONS.kin.trainable].sort());
});

test('tabela zgodności: role, budowle, badania, rytuały, start i zasady są identyczne dla czterech ras', () => {
  const table = (race: RaceId) => {
    const s = createMatch(4242, normalizeSetup(null), race);
    const f = s.factions[0];
    const def = fdef(s, 0);
    assert.equal(f.defId, 'kin');
    assert.equal(f.race, race);
    assert.equal(raceOf(s, 0)?.id, race);
    assert.equal(def.style, RACES[race].style);
    // stolica nosi nazwę z listy rasy
    assert.equal(s.settlements.find((st) => st.faction === 0)!.name, RACES[race].settlementNames[0]);
    return {
      mods: def.mods,
      trainable: def.trainable.map((t) => ({ ...UNITS[t], name: '' })),
      startUnits: def.startUnits,
      discoveries: DISCOVERY_ORDER.filter((id) => discoveryFits(s, 0, id)).map((id) => DISCOVERIES[id]),
      rituals: RITUAL_ORDER.filter((id) => !RITUALS[id].cultures || RITUALS[id].cultures!.includes(f.defId)),
      buildings: BUILD_MENU.map((t) => ({ t, def: BUILDINGS[t], name: buildingName(s, 0, t) })),
      res: f.res,
      units: s.units.filter((u) => u.faction === 0).map((u) => [u.type, u.x, u.y, u.hp, u.stance]),
      built: s.buildings.filter((b) => b.faction === 0).map((b) => [b.type, b.x, b.y, b.progress, b.hp]),
      settlements: s.settlements.filter((st) => st.faction === 0).map((st) => [st.x, st.y, st.pop, st.level, st.isCapital]),
    };
  };
  const humans = table('humans');
  for (const r of PLAYER_RACES.slice(1)) assert.deepEqual(table(r), humans, `${r} ma te same zasady co Ludzie`);
  // nazwy funkcji budowli są wspólne: Koszary pozostają Koszarami w każdej architekturze
  assert.ok(humans.buildings.every((b) => b.name === BUILDINGS[b.t].name));
});

test('nowy świat: wybór rasy nie zużywa losowości, nie zmienia terenu, startu ani rywali', () => {
  const base = mechanics(createMatch(98765, normalizeSetup(null), 'humans'));
  for (const r of PLAYER_RACES) {
    const s = createMatch(98765, normalizeSetup(null), r);
    assert.deepEqual(mechanics(s), base, `${r}: ten sam świat`);
    assert.deepEqual([s.factions[1].defId, s.factions[2].defId], ['spore', 'glass'], 'rywale SI bez zmian');
    assert.ok(s.factions[1].ai && s.factions[2].ai);
  }
  // człowiek nie wybierze Grzybni ani Szklanych: nieznana rasa oznacza Ludzi
  for (const bad of ['spore', 'glass', 'kin', 'beast']) {
    const s = createMatch(98765, normalizeSetup(null), bad);
    assert.equal(s.factions[0].defId, 'kin');
    assert.equal(s.factions[0].race, 'humans');
  }
});

test('multiplayer: zamiana ras i miejsc startowych nie zmienia przebiegu, dwie i cztery rasy', () => {
  const world = (races: string[]) => createWorld(31337, 0.85, { names: races.map((_, i) => `Gracz ${i + 1}`), aiCount: 2, races });
  const two = [['humans', 'orcs'], ['orcs', 'humans'], ['elves', 'dwarves'], ['dwarves', 'elves']].map((r) => world(r));
  for (const s of two.slice(1)) assert.deepEqual(mechanics(s), mechanics(two[0]));
  const four = [['humans', 'orcs', 'elves', 'dwarves'], ['dwarves', 'elves', 'orcs', 'humans'], ['orcs', 'dwarves', 'humans', 'elves']].map((r) => world(r));
  for (const s of four.slice(1)) assert.deepEqual(mechanics(s), mechanics(four[0]));
  const s = four[0];
  assert.deepEqual(s.multiplayer!.humans.map((f) => s.factions[f].race), ['humans', 'humans', 'humans', 'humans']);
  assert.ok(s.multiplayer!.humans.every((f) => s.factions[f].defId === 'kin'));
  // kolor właściciela zależy od miejsca, nie od rasy
  assert.deepEqual(s.multiplayer!.humans.map((f) => s.factions[f].color), four[1].multiplayer!.humans.map((f) => four[1].factions[f].color));
  // przebieg 3 minut z rywalami SI: identyczny po zamianie ras
  for (const w of [four[0], four[1]]) { prime(w); fxQueue.length = 0; run(w, 180); }
  assert.deepEqual(mechanics(four[1]), mechanics(four[0]));
});

test('ten sam świat i te same rozkazy: przebieg partii nie zależy od rasy gracza (gracz sterowany jak SI, 12 minut)', { timeout: 240000 }, () => {
  const saved = FACTIONS.kin.ai;
  FACTIONS.kin.ai = { aggression: 0.9, maxSettlements: 4, army: [{ unit: 'warden', weight: 2 }, { unit: 'slinger', weight: 2 }, { unit: 'rider', weight: 1 }], playerBias: 0 };
  try {
    const play = (race: RaceId) => {
      const s = createMatch(2024, normalizeSetup(null), race);
      s.factions[0].ai = { thinkAt: 3, attackAt: 600, attacks: 0, targetSettlementId: null, lastExpand: 0, sporeAt: 1e9, demandAt: 1e9, expedition: null, diploAt: 1e9 };
      prime(s);
      fxQueue.length = 0;
      run(s, 720);
      return s;
    };
    const runs = PLAYER_RACES.map(play);
    const base = mechanics(runs[0]);
    for (let i = 1; i < runs.length; i++) assert.deepEqual(mechanics(runs[i]), base, `${PLAYER_RACES[i]}: ta sama partia`);
    const me = runs[0].settlements.filter((st) => st.faction === 0);
    assert.ok(me.length >= 1 && runs[0].units.some((u) => u.faction === 0), 'gracz żyje i ma wojsko');
    assert.ok(runs[0].factions[1].alive && runs[0].factions[2].alive, 'Grzybnia i Szklani grają dalej');
  } finally {
    FACTIONS.kin.ai = saved;
  }
});

test('pełna ścieżka rozwoju Ludzi: osady, specjalizacja, badania, cała armia z bohaterem, nowa osada, oblężenie i zwycięstwo', { timeout: 300000 }, () => {
  const path = (race: RaceId) => {
    const s = createMatch(5150, calm(), race);
    prime(s);
    fxQueue.length = 0;
    const f = s.factions[0];
    const steps: string[] = [];
    const cap = s.settlements.find((st) => st.faction === 0 && st.isCapital)!;
    const spot = (type: string, near = cap, r = 6): [number, number] | null => {
      for (let d = 2; d <= r; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
        if (!placementError(s, 0, type, near.x + dx, near.y + dy)) return [near.x + dx, near.y + dy];
      }
      return null;
    };
    const build = (type: string, near = cap, r = 6) => {
      const p = spot(type, near, r);
      assert.ok(p, `${race}: miejsce na ${type}`);
      assert.equal(cmdBuild(s, type, p![0], p![1]), null, `${race}: budowa ${type}`);
      steps.push(`build:${type}`);
    };
    f.res = { food: 9000, mat: 9000, ess: 9000 };
    for (const t of ['huts', 'huts', 'huts', 'barracks', 'condenser', 'tower', 'shrine']) build(t);
    for (const id of DISCOVERY_ORDER) {
      const d = DISCOVERIES[id];
      if (d.hidden || d.relic || d.needsFlag || !discoveryFits(s, 0, id)) continue;
      assert.equal(cmdResearch(s, id), null, `${race}: badanie ${id}`);
      steps.push(`research:${id}`);
    }
    for (const t of ['workshop', 'lighthouse', 'anchor']) build(t);
    run(s, 90);
    assert.ok(s.buildings.filter((b) => b.faction === 0 && b.progress >= 1).length >= 10, `${race}: budowle stoją`);
    cap.pop = 40;
    // magazyny mają pojemność: zasoby na rozbudowę dajemy tuż przed nią
    f.res = { food: 9000, mat: 9000, ess: 9000 };
    // rozbudowa trwa: Gród po 45 s, Warownia po 75 s (rusztowania)
    assert.equal(cmdUpgrade(s, cap, 'forge'), null, `${race}: Gród`);
    run(s, 46);
    assert.equal(cap.level, 2);
    cap.pop = 40;
    f.res = { food: 9000, mat: 9000, ess: 9000 };
    assert.equal(cmdUpgrade(s, cap), null, `${race}: Warownia`);
    run(s, 76);
    assert.equal(cap.level, 3);
    f.res = { food: 9000, mat: 9000, ess: 9000 };
    build('sawmill');
    // zaplecze Koszar: trzy miejsca Warowni i Warsztat Machin bez miejsca w Warsztacie
    const barracks = s.buildings.find((b) => b.faction === 0 && b.type === 'barracks')!;
    for (const t of ['siegeworks', 'stables', 'infirmary', 'mistyard']) build(t, { ...cap, x: barracks.x, y: barracks.y }, 3);
    run(s, 40);
    // jeździec potrzebuje ujeżdżonego bladoroga ze Stajni; odłów i rozród mają osobne testy (mounts.test.ts)
    s.buildings.find((b) => b.faction === 0 && b.type === 'stables')!.pen = { ready: 1, prep: [], young: [] };
    // kolejka mieści 5 rozkazów: cała armia w dwóch turach
    // w światach z żelazem katapulta zastępuje Róg Echa (sim/siege) i zużywa żelazo
    const kinds = trainableFor(s, 0);
    for (const batch of [kinds.slice(0, 5), kinds.slice(5)]) {
      for (const t of batch) {
        cap.pop = 40;
        f.res = { food: 9000, mat: 9000, ess: 9000, iron: 200 };
        assert.equal(cmdTrain(s, cap, t), null, `${race}: szkolenie ${t}`);
        steps.push(`train:${t}`);
      }
      run(s, 130);
    }
    for (const t of trainableFor(s, 0)) assert.ok(s.units.some((u) => u.faction === 0 && u.type === t), `${race}: wyszkolono ${t}`);
    assert.equal(unitName(s, 0, 'lanternkeeper'), RACES[race].units.lanternkeeper.name);
    // nowa osada
    const settlers = s.units.find((u) => u.faction === 0 && u.type === 'settlers')!;
    let site: [number, number] | null = null;
    for (let d = 9; d <= 16 && !site; d++) for (let a = 0; a < 16 && !site; a++) {
      const x = Math.round(cap.x + Math.cos((a / 16) * Math.PI * 2) * d), y = Math.round(cap.y + Math.sin((a / 16) * Math.PI * 2) * d);
      if (!foundError(s, 0, x, y)) site = [x, y];
    }
    assert.ok(site, `${race}: miejsce na osadę`);
    assert.equal(cmdFound(s, settlers, site![0], site![1]), null);
    run(s, 120);
    assert.equal(s.settlements.filter((st) => st.faction === 0).length, 2, `${race}: druga osada`);
    // oblężenie najbliższej osady Grzybni z taranami i machiną rezonansu
    const target = s.settlements.filter((st) => st.faction === 1).sort((a, b) => Math.hypot(a.x - cap.x, a.y - cap.y) - Math.hypot(b.x - cap.x, b.y - cap.y))[0];
    for (let i = 0; i < 24; i++) spawnUnit(s, i % 3 === 2 ? 'slinger' : 'warden', 0, cap.x + 0.5 + (i % 6) * 0.5, cap.y + 2.5 + Math.floor(i / 6) * 0.5);
    for (const t of ['ram', 'ram', 'catapult']) spawnUnit(s, t, 0, cap.x + 1.5, cap.y + 3.5);
    const army = s.units.filter((u) => u.faction === 0 && UNITS[u.type].dmg > 0);
    // Ten scenariusz sprawdza rozwój i szturm. Nowy generator ma więcej siedzib;
    // przemarsz przez cały świat z mgłą ma osobne testy, więc oddział dostaje punkt zbiórki przy celu.
    for (let i = 0; i < army.length; i++) {
      const x = target.x + 4 + i % 4, y = target.y + 4 + Math.floor(i / 4);
      const tile = y*s.map.w+x; s.map.terrain[tile]=2; s.map.elev[tile]=.8;
      army[i].x=x+.5;army[i].y=y+.5;army[i].guardX=x+.5;army[i].guardY=y+.5;
    }
    prime(s);
    cmdAttack(s, army, target.id);
    for (let t = 0; t < 600 && target.faction !== 0; t += 10) {
      run(s, 10);
      const alive = s.units.filter((u) => u.faction === 0 && UNITS[u.type].dmg > 0 && !u.order);
      if (alive.length && target.faction !== 0) cmdAttack(s, alive, target.id);
    }
    assert.equal(target.faction, 0, `${race}: osada Grzybni zdobyta`);
    steps.push('capture');
    // zwycięstwo drugą drogą: Mowa Mgły i Serce Ciszy
    f.flags.relic = 1;
    f.res = { food: 9000, mat: 9000, ess: 9000 };
    assert.equal(cmdResearch(s, 'tongue'), null, `${race}: Mowa Mgły`);
    build('heart');
    for (let t = 0; t < 900 && !s.outcome; t += 15) run(s, 15);
    assert.equal(s.outcome?.win, true, `${race}: zwycięstwo`);
    steps.push('victory');
    return { s, steps };
  };
  const results = PLAYER_RACES.map(path);
  if (process.env.RACES_DIFF) {
    const diff = (a: any, b: any, at: string, out: string[]) => {
      if (out.length > 30) return;
      if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') { if (a !== b) out.push(`${at}: ${JSON.stringify(a)?.slice(0, 120)} != ${JSON.stringify(b)?.slice(0, 120)}`); return; }
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], `${at}.${k}`, out);
    };
    const out: string[] = [];
    diff(mechanics(results[0].s), mechanics(results[1].s), 's', out);
    console.log(out.join(String.fromCharCode(10)));
  }
  for (let i = 1; i < results.length; i++) {
    assert.deepEqual(results[i].steps, results[0].steps);
    assert.deepEqual(mechanics(results[i].s), mechanics(results[0].s), `${PLAYER_RACES[i]}: ta sama ścieżka co Ludzie`);
  }
});

test('frakcje SI: zachowane dane wojska i gospodarki, osobne zasady ekspansji nowych światów', () => {
  const ai = ['spore', 'glass'];
  const units = [...new Set(ai.flatMap((f) => [...FACTIONS[f].trainable, ...FACTIONS[f].startUnits]))].sort();
  const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])])) : v);
  const data = canon({
    factions: ai.map((f) => {
      const copy=structuredClone(FACTIONS[f]);
      assert.equal(copy.ai!.realmLimit,3);assert.equal(copy.ai!.expansionDelay,300);
      delete copy.ai!.realmLimit;delete copy.ai!.expansionDelay;delete copy.ai!.research;delete copy.ai!.specializations;
      // Krajobraz nowych map jest osobnym katalogiem; statystyki wojska i gospodarki są nadal zamrożone.
      if(f==='spore')assert.deepEqual(copy.homeland,{radius:10,kind:'mycelium'});
      delete copy.homeland;
      // Nowa rola SI, własne katalogi i oprawa są jawnie zmienione; dawne parametry wojska pozostają te same.
      delete copy.buildings;delete copy.startStock;delete copy.capitalLevel;delete copy.initialRelation;delete copy.ai!.mode;delete copy.ai!.armyCap;
      if(f==='glass'){copy.color=0x5fd3e6;copy.css='#5fd3e6';copy.desc='Kryształowi wędrowcy, którzy czczą przypływ. Mgła ich nie rani.';}
      return copy;
    }),
    units: units.map((u) => UNITS[u]),
    discoveries: Object.values(DISCOVERIES).filter((d) => d.cultures?.some((c) => ai.includes(c))),
    rituals: Object.values(RITUALS).filter((r) => r.cultures?.some((c) => ai.includes(c))),
  });
  // skrót policzony dla tych samych danych w commicie 460d438 (przed rasami graczy)
  assert.equal(createHash('sha256').update(JSON.stringify(data)).digest('hex'), '9c846f76470969becae0a9810fd6f7b6dfdbee4b16a8b92c0d28e3c4db93d174');
  assert.ok(!(PLAYER_RACES as string[]).includes('spore') && !(PLAYER_RACES as string[]).includes('glass'));
});

test('zapis: rasa przechodzi przez JSON, a zapis 4 z Domem Czuwania wczytuje się jako Ludzie', () => {
  const s = createMatch(777, normalizeSetup(null), 'dwarves');
  s.factions[0].race = 'dwarves'; s.factions[0].name = 'Krasnoludy'; s.version = 6;
  const copy = migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(copy.factions[0].race, 'dwarves');
  assert.equal(copy.factions[0].name, 'Krasnoludy');
  assert.equal(copy.version, SAVE_VERSION);
  const old = createMatch(777, normalizeSetup(null), 'humans');
  old.version = 4;
  delete old.factions[0].race;
  old.factions[0].name = 'Dom Czuwania';
  const restored = migrate(JSON.parse(JSON.stringify(old)));
  assert.equal(restored.factions[0].race, 'humans');
  assert.equal(restored.factions[0].name, 'Ludzie');
  assert.deepEqual(restored.factions.slice(1, 4).map((f) => [f.defId, f.race]), [['spore', undefined], ['glass', undefined], ['beast', undefined]]);
  prime(restored);
  run(restored, 30);
});

// ------------------------------------------------------------------ lobby

interface Client { ws: WebSocket; msgs: any[]; seq: number }
async function lobbyHost() {
  const dir = await mkdtemp(resolve(tmpdir(), 'fog-races-'));
  const host = await createHost({ port: 0, dataDir: dir });
  const clients: Client[] = [];
  const create = async (maxPlayers: number) => {
    const res = await fetch(host.url + '/api/lobbies', { method: 'POST', headers: { origin: host.url, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Gospodarz', maxPlayers, aiCount: 2, difficulty: 0.85 }) });
    return (await res.json()) as { id: string; token: string; inviteUrl: string };
  };
  const open = async (id: string, token: string, name?: string) => {
    const ws = new WebSocket(host.url.replace('http', 'ws') + '/socket', { origin: host.url });
    const c: Client = { ws, msgs: [], seq: 0 };
    clients.push(c);
    ws.on('message', (m) => c.msgs.push(JSON.parse(String(m))));
    await new Promise((ok) => ws.once('open', ok));
    ws.send(JSON.stringify({ type: 'join', id, token, name, protocol: PROTOCOL }));
    await wait(c, (m) => m.type === 'joined');
    return c;
  };
  const send = (c: Client, body: object) => c.ws.send(JSON.stringify({ seq: ++c.seq, ...body }));
  const close = async () => {
    for (const c of clients) c.ws.terminate();
    await host.close().catch(() => {});
    await rm(dir, { recursive: true, force: true });
  };
  return { host, dir, create, open, send, close };
}
async function wait(c: Client, pred: (m: any) => boolean, what = 'wiadomości'): Promise<any> {
  for (let t = 0; t < 300; t++) {
    const m = [...c.msgs].reverse().find(pred);
    if (m) return m;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw Error(`brak ${what}`);
}
const lastLobby = (c: Client) => [...c.msgs].reverse().find((m) => m.type === 'lobby')?.lobby;

test('lobby: czterech graczy Ludźmi, odrzucenie innych ras i różne barwy w grze', { timeout: 60000 }, async () => {
  const h = await lobbyHost();
  try {
    const created = await h.create(4), invite = created.inviteUrl.split('.').pop()!;
    const host = await h.open(created.id, created.token);
    const guests = [await h.open(created.id, invite, 'Ola'), await h.open(created.id, invite, 'Ewa'), await h.open(created.id, invite, 'Jan')];
    const l = await wait(host, m => m.type === 'lobby' && m.lobby.seats.length === 4);
    assert.deepEqual(l.lobby.seats.map((x: any) => x.race), Array(4).fill('humans'));
    h.send(guests[0], { type: 'race', race: 'elves' });
    assert.match((await wait(guests[0], m => m.type === 'error')).error, /Ludzi/);
    for (const c of [host, ...guests]) h.send(c, { type: 'ready', ready: true });
    await wait(host, m => m.type === 'lobby' && m.lobby.seats.every((x: any) => x.ready));
    h.send(host, { type: 'start' });
    const snaps = await Promise.all([host, ...guests].map(c => wait(c, m => m.type === 'snapshot')));
    const s = h.host.lobbies.get(created.id)!.state!;
    assert.ok(s.multiplayer!.humans.every(f => s.factions[f].race === 'humans'));
    assert.equal(new Set(s.multiplayer!.humans.map(f => s.factions[f].color)).size, 4);
    assert.ok(snaps.every(m => m.state.factions[0].race === 'humans'));
  } finally { await h.close(); }
});

test('lobby: wyjście zwalnia miejsce, kolejny gracz też prowadzi Ludzi', { timeout: 60000 }, async () => {
  const h = await lobbyHost();
  try {
    const created = await h.create(3), invite = created.inviteUrl.split('.').pop()!;
    const host = await h.open(created.id, created.token);
    const a = await h.open(created.id, invite, 'Ala'), b = await h.open(created.id, invite, 'Bartek');
    await wait(host, m => m.type === 'lobby' && m.lobby.seats.length === 3);
    h.send(a, { type: 'leave' }); await wait(a, m => m.type === 'left');
    const updated = await wait(b, m => m.type === 'lobby' && m.lobby.seats.length === 2);
    assert.equal(updated.actor, 4);
    await h.open(created.id, invite, 'Celina');
    await wait(host, m => m.type === 'lobby' && m.lobby.seats.length === 3);
    assert.ok(lastLobby(host).seats.every((x: any) => x.race === 'humans'));
  } finally { await h.close(); }
});

test('lobby: rozłączenie w trakcie partii nie zwalnia rasy; powrót i ponowne uruchomienie serwera odtwarzają rasę i miejsce', { timeout: 60000 }, async () => {
  const h = await lobbyHost();
  let second: Awaited<ReturnType<typeof createHost>> | null = null;
  try {
    const created = await h.create(2);
    const host = await h.open(created.id, created.token);
    const g = await h.open(created.id, created.inviteUrl.split('.').pop()!, 'Gość');
    const joined = g.msgs.find((m) => m.type === 'joined');
    h.send(g, { type: 'race', race: 'humans' });
    h.send(host, { type: 'race', race: 'humans' });
    await wait(host, (m) => m.type === 'lobby' && m.lobby.seats[0]?.race === 'humans' && m.lobby.seats[1]?.race === 'humans');
    for (const c of [host, g]) h.send(c, { type: 'ready', ready: true });
    await wait(host, (m) => m.type === 'lobby' && m.lobby.seats.every((x: any) => x.ready));
    h.send(host, { type: 'start' });
    await wait(g, (m) => m.type === 'snapshot');
    const lobby = h.host.lobbies.get(created.id)!;
    g.ws.terminate();
    await wait(host, (m) => m.type === 'lobby' && !m.lobby.seats[1]?.connected);
    assert.equal(lobby.seats[1].race, 'humans', 'rasa zostaje przy rozłączonym miejscu');
    // powrót tym samym kluczem: to samo miejsce, ta sama frakcja i rasa
    const back = await h.open(created.id, joined.token);
    const again = back.msgs.find((m) => m.type === 'joined');
    assert.equal(again.seat, 1);
    assert.equal(again.actor, joined.actor);
    const snap = await wait(back, (m) => m.type === 'snapshot');
    assert.equal(snap.state.factions[0].race, 'humans');
    // zapis i nowe uruchomienie serwera na tych samych danych
    h.send(host, { type: 'save' });
    await wait(host, (m) => m.type === 'result' && /zapisana/.test(m.text));
    await h.host.close();
    second = await createHost({ port: 0, dataDir: h.dir });
    const restored = second.lobbies.get(created.id)!;
    assert.deepEqual(restored.seats.map((x) => x.race), ['humans', 'humans']);
    assert.deepEqual(restored.state!.multiplayer!.humans.map((f) => restored.state!.factions[f].race), ['humans', 'humans']);
    assert.equal(restored.state!.version, SAVE_VERSION);
  } finally {
    await second?.close();
    await h.close();
  }
});
