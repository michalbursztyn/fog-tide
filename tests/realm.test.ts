// Władza, ziemie według poziomu, umocnienia za granicą i Opuszczone Strażnice (nowe światy, flaga realm).
// Dawne światy (bez flagi) zachowują nieograniczone osady i ziemie rosnące z ludnością.
import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../src/content/terrain';
import { createSettlement, FRONTIER, foundError, makeBuilding, placeBuilding, placeLine, placementError, spawnUnit, trainError, upgradeError, upgradeSettlement } from '../src/sim/build';
import { createWorld } from '../src/sim/mapgen';
import { factionBuilding } from '../src/sim/factions/buildings';
import { authority, authorityWarning, beyondAuthority, isBeyondAuthority } from '../src/sim/realm';
import { buildingYield } from '../src/sim/economy';
import { commandCap } from '../src/sim/specs';
import { prime, tick } from '../src/sim/sim';
import { garrisonOf, strongholdBreached, strongholdTaken, WATCHTOWER, WATCHTOWER_HP } from '../src/sim/strongholds';
import { captureSettlement, orderUnit } from '../src/sim/units';
import { buildingAt, derived, dist, fxQueue, refreshWalls, settlementRadius, wallBlock } from '../src/sim/world';
import type { GameState, Site } from '../src/sim/types';

const A = 0;
const B = 4;

function arena(): GameState {
  const s = createWorld(4242, 0.85, { names: ['A', 'B'], aiCount: 0 });
  const { w, h } = s.map;
  for (let i = 0; i < w * h; i++) {
    s.map.terrain[i] = T.MEADOW;
    s.map.elev[i] = 0.8;
    s.map.silt[i] = 0;
    s.map.creep[i] = -1;
    s.map.cut[i] = 0;
  }
  s.units = [];
  s.buildings = [];
  s.settlements = [];
  s.sites = [];
  s.events = [];
  for (const f of s.factions) f.res = { food: 5000, mat: 5000, ess: 5000 };
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9, caravanNext: 1e9, shellbackNext: 1e9 });
  for (const p of Object.values(s.multiplayer!.players)) { p.explored.fill(1); Object.assign(p.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextEclipse: 1e9 }); }
  createSettlement(s, A, 30, 40, true).pop = 20;
  createSettlement(s, B, 90, 40, true).pop = 20;
  prime(s);
  fxQueue.length = 0;
  return s;
}

function tower(s: GameState, x: number, y: number): Site {
  const site: Site = { id: s.nextId++, type: WATCHTOWER, x, y, visited: false, data: {}, hp: 0 };
  s.sites.push(site);
  prime(s);
  return site;
}

function run(s: GameState, seconds: number, stop: () => boolean = () => false): void {
  for (let i = 0; i < seconds * 10 && !stop(); i++) {
    if (s.events.length) s.events = [];
    tick(s);
    fxQueue.length = 0;
  }
}

test('nowy świat dla dwóch graczy: flaga władzy i cztery Strażnice z dala od stolic', () => {
  for (const seed of [7, 42, 777]) {
    const s = createWorld(seed, 0.85, { names: ['A', 'B'], aiCount: 5 });
    assert.equal(s.flags.realm, 1);
    const towers = s.sites.filter((x) => x.type === WATCHTOWER);
    assert.equal(towers.length, 4, `seed ${seed}`);
    for (const t of towers) {
      for (const st of s.settlements) assert.ok(dist(st.x, st.y, t.x, t.y) >= 13, `Strażnica ${t.x},${t.y} za blisko siedziby`);
      assert.equal(t.hp, 0, 'zaczyna jako ruina');
      assert.equal((s.map.habitat?.[t.y * s.map.w + t.x] ?? -1), -1, 'poza krajobrazami siedzib SI');
    }
    const caps = s.multiplayer!.humans.map((f) => s.settlements.find((st) => st.faction === f && st.isCapital)!);
    for (const cap of caps) assert.ok(towers.some((t) => dist(t.x, t.y, cap.x, cap.y) <= 22), 'każdy gracz ma bliższą Strażnicę');
  }
  // świat bez Strażnic w pętli miejsc: reszta świata z tym samym ziarnem jest taka jak dawniej
  const s = createWorld(1, 1);
  assert.equal(s.sites.filter((x) => x.type === WATCHTOWER).length, 3, 'gra jednoosobowa: bliższa i dwie dalsze');
});

test('władza: stolica Osada prowadzi 3 osady, Gród 4; kolejne da się założyć, ale jako słabsze placówki', () => {
  const s = arena();
  const home = s.settlements.find((st) => st.faction === A)!;
  assert.equal(authority(s, A), 3);
  createSettlement(s, A, 30, 52, false);
  createSettlement(s, A, 42, 40, false);
  prime(s);
  assert.equal(foundError(s, A, 18, 40), null, 'zakładanie zawsze możliwe');
  assert.match(authorityWarning(s, A, false) ?? '', /Władza 3\/3.*placówką/);
  s.buildings.push({ id: s.nextId++, type: 'barracks', faction: A, settlementId: home.id, x: 31, y: 41, progress: 1, workers: 0, hp: 120, cooldown: 0, lastAttacked: -99 });
  prime(s);
  assert.equal(trainError(s, home, 'settlers'), null, 'osadników da się szkolić');
  const cap = commandCap(s, A);
  s.time = 50;
  const outpost = createSettlement(s, A, 18, 40, false);
  run(s, 2);
  assert.deepEqual(beyondAuthority(s, A).map((st) => st.id), [outpost.id]);
  assert.equal(commandCap(s, A), cap, 'placówka ponad władzą nie daje dowodzenia');
  outpost.pop = 25;
  assert.match(upgradeError(s, outpost, 'granary') ?? '', /ponad władzą/);
  home.pop = 30;
  assert.ok(upgradeSettlement(s, home, 'granary'));
  run(s, 50);
  assert.equal(home.level, 2);
  assert.equal(authority(s, A), 4);
  assert.equal(beyondAuthority(s, A).length, 0, 'Gród w stolicy obejmuje placówkę władzą');
  assert.match(authorityWarning(s, A, false) ?? '', /Władza 4\/4/, 'następna osada byłaby już placówką');
  assert.ok(commandCap(s, A) > cap);
});

test('placówka ponad władzą pracuje słabiej i rośnie wolniej niż osada objęta władzą', () => {
  const s = arena();
  createSettlement(s, A, 30, 52, false);
  createSettlement(s, A, 42, 40, false);
  s.time = 5;
  const outpost = createSettlement(s, A, 18, 40, false);
  prime(s);
  run(s, 2);
  assert.ok(isBeyondAuthority(s, outpost));
  const farm = { id: s.nextId++, type: 'farm', faction: A, settlementId: outpost.id, x: 17, y: 41, progress: 1, workers: 2, hp: 60, cooldown: 0, lastAttacked: -99 };
  const full = buildingYield(s, farm, 2).food!;
  delete s.factions[A].flags[`beyond${outpost.id}`];
  const normal = buildingYield(s, farm, 2).food!;
  assert.ok(Math.abs(full / normal - 0.6) < 1e-9, `${full} / ${normal}`);
});

test('ziemie gracza według poziomu (4/5/6, Twierdza w Warowni +1), społeczności SI i dawne światy po staremu', () => {
  const s = arena();
  const home = s.settlements.find((st) => st.faction === A)!;
  home.pop = 5;
  assert.equal(settlementRadius(home, s), 4);
  home.pop = 40;
  assert.equal(settlementRadius(home, s), 4, 'ludność nie przesuwa granic');
  home.level = 2;
  assert.equal(settlementRadius(home, s), 5);
  home.level = 3; home.spec = 'fortress';
  assert.equal(settlementRadius(home, s), 7);
  const ai = createSettlement(s, 1, 60, 70, false);
  ai.pop = 25;
  assert.equal(settlementRadius(ai, s), 5, 'Grzybnia: dawna reguła (3 + ludność/10, najwyżej 5)');
  delete s.flags.realm;
  home.level = 1; home.spec = null; home.pop = 40;
  assert.equal(settlementRadius(home, s), 5, 'dawny świat: ziemie rosną z ludnością');
  assert.equal(authority(s, A), Infinity);
});

test('umocnienia do 3 pól za granicą na wolnej ziemi; dalej i na cudzej ziemi nie; mur za granicą jest łatany', () => {
  const s = arena();
  const w = s.map.w;
  // granica osady A (promień 4) na wschód kończy się na x=34
  assert.equal(s.map.owner[40 * w + 34], A);
  assert.equal(s.map.owner[40 * w + 35], -1);
  const { placed, error } = placeLine(s, A, 'wall', 33, 40, 40, 40);
  assert.equal(placed, 2 + FRONTIER, 'dwa odcinki na ziemi i trzy za granicą');
  assert.match(error ?? '', /za granicą/);
  for (let x = 33; x <= 37; x++) assert.equal(buildingAt(s, x, 40)?.type, 'wall', `mur na (${x}, 40)`);
  assert.equal(buildingAt(s, 38, 40), undefined);
  assert.equal(placementError(s, A, 'tower', 36, 43), null, 'wieża w pasie przygranicznym');
  assert.match(placementError(s, A, 'tower', 38, 45) ?? '', /za granicą/, 'ponad 3 pola za granicą już nie');
  assert.match(placementError(s, A, 'farm', 36, 40) ?? '', /własnym terytorium/, 'zwykłe budowle tylko na swojej ziemi');
  assert.match(placementError(s, A, 'wall', 86, 40) ?? '', /granicą/, 'nie na ziemiach rywala');
  // mur za granicą łata się jak na własnej ziemi
  run(s, 8);
  const wall = buildingAt(s, 37, 40)!;
  wall.hp = 100;
  wall.lastAttacked = s.time - 30;
  run(s, 3);
  assert.ok(wall.hp > 100, 'łatanie muru w pasie przygranicznym');
});

test('Strażnica: wojsko obsadza ruinę, zyskuje władzę, ziemie i ostrzał; wróg musi ją skruszyć, a potem obsadzić', () => {
  const s = arena();
  const site = tower(s, 60, 40);
  const squad = Array.from({ length: 4 }, (_, k) => spawnUnit(s, 'warden', A, 60.5 + (k % 2) - 0.5, 41.5 + Math.floor(k / 2) * 0.5));
  run(s, 12);
  assert.equal(garrisonOf(site), -1, 'obsadzanie trwa dłużej niż przejęcie miejsca mocy');
  run(s, 20, () => garrisonOf(site) === A);
  assert.equal(garrisonOf(site), A);
  assert.equal(site.hp, Math.round(WATCHTOWER_HP * 0.35));
  assert.equal(authority(s, A), 4, 'obsadzona Strażnica: +1 władzy');
  run(s, 1);
  assert.equal(s.map.owner[40 * s.map.w + 62], A, 'ziemie wokół wieży');
  assert.equal(placementError(s, A, 'wall', 63, 43), null, 'umocnienia przy Strażnicy daleko od osad');
  assert.ok(derived(s).visions[A][40 * s.map.w + 66], 'widok z wieży');
  // wieża łata się bez wroga w pobliżu
  for (const u of squad) u.hp = 0;
  run(s, 25);
  assert.ok(site.hp > WATCHTOWER_HP * 0.35, 'załoga łata mury');
  // wróg przy wieży nie zbija wpływu, a załoga go ostrzeliwuje
  const scout = spawnUnit(s, 'scout', B, 61.5, 41.5);
  scout.stance = 'defensive';
  const hp0 = scout.hp;
  run(s, 4);
  assert.ok(scout.hp < hp0, 'ostrzał załogi');
  assert.equal(site.hold?.p, 1);
  assert.equal(garrisonOf(site), A);
  scout.hp = 0;
  // zwykła broń: 30% obrażeń, taran: pełne; po zerze ruina i obsadzanie przez wroga
  site.hp = 200;
  const warden = spawnUnit(s, 'warden', B, 61.5, 40.5);
  warden.hp = 9999;
  orderUnit(s, warden, { kind: 'attack', targetId: site.id });
  run(s, 3);
  const byWarden = 200 - site.hp;
  assert.ok(byWarden > 0 && byWarden < 10, `strażnik ledwie drapie wieżę (${byWarden.toFixed(1)})`);
  const ram = spawnUnit(s, 'ram', B, 59.5, 40.5);
  orderUnit(s, ram, { kind: 'attack', targetId: site.id });
  run(s, 40, () => site.hp <= 0);
  assert.equal(site.hp, 0);
  assert.equal(garrisonOf(site), -1, 'skruszona wieża wraca do ruiny');
  assert.equal(authority(s, A), 3);
  ram.hp = 0;
  for (let k = 0; k < 3; k++) spawnUnit(s, 'warden', B, 60.5 + k * 0.4, 41.5).hp = 9999;
  run(s, 40, () => garrisonOf(site) === B);
  assert.equal(garrisonOf(site), B, 'rywal obsadza ruinę');
});

test('zdobycie Strażnicy przenosi jej mur, bramę i wieżę, aktualizuje drogę i zaplecze, bez kradzieży umocnień osady', () => {
  const s = arena(), site = tower(s, 60, 40);
  site.hold = { f: A, p: 1, held: true, by: -1, quiet: false };
  strongholdTaken(s, site, A); prime(s);
  const forts = ['wall','gate','tower'].map((type,k) => {
    const b = placeBuilding(s,A,type,61+k,40)!; assert.ok(b);
    assert.equal(b.strongholdId,site.id); b.progress=1; return b;
  });
  const town = createSettlement(s,A,70,40,false); prime(s);
  const ownWall = placeBuilding(s,A,'wall',71,41)!; assert.ok(ownWall); ownWall.progress=1;
  assert.equal(ownWall.strongholdId,undefined);
  refreshWalls(s);
  assert.equal(wallBlock(s,40*s.map.w+62,A),0,'brama otwarta dla poprzedniej załogi');
  strongholdBreached(s,site,B);
  assert.ok(forts.every(b=>b.faction===A),'skruszenie samej wieży nie przejmuje murów');
  site.hold = { f: B, p: 1, held: true, by: -1, quiet: false };
  strongholdTaken(s,site,B);
  const support = s.settlements.find(st=>st.faction===B)!;
  for(const b of forts){assert.equal(b.faction,B);assert.equal(b.settlementId,support.id);}
  assert.equal(ownWall.faction,A);assert.equal(ownWall.settlementId,town.id);
  assert.equal(wallBlock(s,40*s.map.w+62,B),0,'nowa załoga przechodzi od razu');
  assert.equal(wallBlock(s,40*s.map.w+62,A),2,'poprzedni właściciel musi kruszyć bramę');
  const saved: GameState = JSON.parse(JSON.stringify(s)); prime(saved);
  assert.equal(saved.buildings.find(b=>b.id===forts[0].id)!.strongholdId,site.id);
});

test('starszy zapis: przejęcie Strażnicy rozpoznaje zdalne umocnienia, ale chroni mury pobliskiej osady', () => {
  const s=arena(),site=tower(s,60,40);
  site.hold={f:A,p:1,held:true,by:-1,quiet:false};strongholdTaken(s,site,A);prime(s);
  const gate=placeBuilding(s,A,'gate',62,40)!;gate.progress=1;delete gate.strongholdId;
  strongholdBreached(s,site,B);
  assert.equal(gate.strongholdId,site.id);
  const saved: GameState=JSON.parse(JSON.stringify(s));prime(saved);
  const ruin=saved.sites.find((t:Site)=>t.id===site.id)!;
  ruin.hold={f:B,p:1,held:true,by:-1,quiet:false};strongholdTaken(saved,ruin,B);
  assert.equal(saved.buildings.find(b=>b.id===gate.id)!.faction,B);
});

test('przejęcie i odbicie Strażnicy zachowuje oryginalny katalog umocnienia, także po zapisie', () => {
  for (const from of [A, 1]) {
    const s = arena(), site = tower(s, 60, 40), to = from === A ? 1 : A;
    s.factions[1].defId = 'elves'; s.factions[1].alive = true;
    const elfHome = createSettlement(s, 1, 90, 60, true);
    const home = from === A ? s.settlements.find(st => st.faction === A)! : elfHome;
    const catalog = factionBuilding(s, from, 'tower');
    const b = makeBuilding(s, 'tower', from, home.id, 62, 40, 1);
    b.strongholdId = site.id; b.hp -= 17;
    s.buildings.push(b);
    const hp = b.hp, origin = s.factions[from].defId;
    site.hold = { f: to, p: 1, held: true, by: -1, quiet: false };
    strongholdTaken(s, site, to);
    assert.equal(b.origin, origin);
    assert.equal(b.hp, hp, 'zmiana właściciela nie obcina HP do słabszego obcego katalogu');
    assert.strictEqual(factionBuilding(s, b.faction, b.type, b.origin), catalog);
    const saved: GameState = JSON.parse(JSON.stringify(s)); prime(saved);
    const restored = saved.buildings.find(v => v.id === b.id)!, ruin = saved.sites.find(v => v.id === site.id)!;
    ruin.hold = { f: from, p: 1, held: true, by: -1, quiet: false };
    strongholdTaken(saved, ruin, from);
    assert.equal(restored.faction, from);
    assert.equal(restored.origin, origin, 'odbicie nie nadpisuje wcześniejszego pochodzenia');
    assert.equal(restored.hp, hp);
    assert.strictEqual(factionBuilding(saved, restored.faction, restored.type, restored.origin), catalog);
  }
});

test('zdobycie osady zaplecza nie przejmuje odległej Strażnicy i jej murów; upadek ostatniej osady usuwa osieroconą obronę', () => {
  const s=arena(), home=s.settlements.find(st=>st.faction===A)!;
  const backup=createSettlement(s,A,30,60,false),site=tower(s,60,40);
  site.hold={f:A,p:1,held:true,by:-1,quiet:false};strongholdTaken(s,site,A);prime(s);
  const wall=placeBuilding(s,A,'wall',62,40)!;wall.progress=1;
  assert.equal(wall.settlementId,home.id);
  captureSettlement(s,home,B);
  assert.equal(wall.faction,A);assert.equal(wall.settlementId,backup.id);assert.equal(garrisonOf(site),A);
  captureSettlement(s,backup,B);
  assert.equal(garrisonOf(site),-1);assert.ok(!s.buildings.some(b=>b.id===wall.id));
});

test('ponad władzę: zdobyta osada jest placówką, najpierw najpóźniej objęte; Gród w stolicy ją obejmuje', () => {
  const s = arena();
  createSettlement(s, A, 30, 52, false);
  s.time = 10;
  createSettlement(s, A, 42, 40, false);
  const rival = createSettlement(s, B, 60, 40, false);
  prime(s);
  assert.equal(beyondAuthority(s, A).length, 0);
  s.time = 20;
  captureSettlement(s, rival, A);
  run(s, 2);
  assert.deepEqual(beyondAuthority(s, A).map((st) => st.id), [rival.id]);
  assert.ok(isBeyondAuthority(s, rival));
  const home = s.settlements.find((st) => st.faction === A && st.isCapital)!;
  home.level = 2;
  run(s, 2);
  assert.equal(beyondAuthority(s, A).length, 0);
  assert.equal(isBeyondAuthority(s, rival), false);
});

test('dawny świat bez flagi władzy: osad nie ogranicza władza i nie ma pasa przygranicznego', () => {
  const s = arena();
  delete s.flags.realm;
  prime(s);
  for (const [x, y] of [[30, 52], [42, 40], [18, 40], [30, 28]]) createSettlement(s, A, x, y, false);
  prime(s);
  assert.equal(foundError(s, A, 54, 40), null);
  assert.match(placementError(s, A, 'wall', 36, 49) ?? '', /własnym terytorium/);
  // dawna wieża Ludzi: zapisy sprzed władzy grają dalej tak samo
  assert.equal(factionBuilding(s, A, 'tower').hp, 160);
  assert.equal(factionBuilding(s, A, 'tower').fortified, undefined);
  s.flags.realm = 1;
  assert.equal(factionBuilding(s, A, 'tower').hp, 260);
  assert.equal(factionBuilding(s, A, 'tower').fortified, 0.5);
});

test('multiplayer: rywal nie widzi cudzej Strażnicy poza zasięgiem wzroku, serwer odrzuca atak na ruinę i własną wieżę', async () => {
  const { project, newKnowledge } = await import('../server/view');
  const { applyAction } = await import('../server/actions');
  const s = arena();
  const site = tower(s, 60, 40);
  site.hold = { f: A, p: 1, held: true, by: -1, quiet: false };
  site.hp = 500;
  run(s, 1);
  const ctx = { offers: [], nextOffer: 1 };
  const guest = project(s, B, newKnowledge(s), ctx);
  assert.equal(guest.flags.realm, 1, 'zasady władzy trafiają do widoku');
  const remembered = guest.sites.find((x) => x.id === site.id)!;
  assert.equal(remembered.hold, undefined, 'władanie poza wzrokiem jest ukryte');
  assert.equal(remembered.hp, 0);
  const own = project(s, A, newKnowledge(s), ctx).sites.find((x) => x.id === site.id)!;
  assert.equal(own.hold?.f, 0);
  assert.equal(own.hp, site.hp, 'właściciel widzi wytrzymałość swojej wieży');
  const scout = spawnUnit(s, 'warden', B, 63.5, 40.5);
  run(s, 1);
  assert.equal(applyAction(s, B, { kind: 'attack', units: [scout.id], targetId: site.id }, ctx), '');
  const mine = spawnUnit(s, 'warden', A, 58.5, 40.5);
  assert.throws(() => applyAction(s, A, { kind: 'attack', units: [mine.id], targetId: site.id }, ctx), /Nieprawidłowy cel/);
  site.hold = { f: -1, p: 0, held: false, by: -1, quiet: false };
  site.hp = 0;
  assert.throws(() => applyAction(s, B, { kind: 'attack', units: [scout.id], targetId: site.id }, ctx), /Nieprawidłowy cel/);
});

test('zapis i wczytanie: Strażnica, władza i placówki ponad władzą przetrwają zapis i dalej liczą się tak samo', async () => {
  const { migrate } = await import('../src/sim/save');
  const s = arena();
  const site = tower(s, 60, 40);
  for (let k = 0; k < 4; k++) spawnUnit(s, 'warden', A, 60.5 + (k % 2) * 0.6, 41.5);
  run(s, 30);
  assert.equal(garrisonOf(site), A);
  const copy = migrate(JSON.parse(JSON.stringify(s)));
  prime(copy);
  run(s, 30);
  run(copy, 30);
  assert.deepEqual(copy.sites, s.sites);
  assert.equal(authority(copy, A), authority(s, A));
  assert.deepEqual(copy.map.owner, s.map.owner);
});

test('nowe światy: społeczności SI różnej wielkości i większe, nieregularne krajobrazy siedzib', () => {
  const sizes: number[] = [];
  for (const seed of [7, 42, 777, 4242]) {
    const s = createWorld(seed, 0.85, { names: ['A', 'B'], aiCount: 5 });
    for (const f of s.factions.filter((x) => x.ai)) {
      const mine = s.settlements.filter((st) => st.faction === f.id);
      sizes.push(mine.length);
      assert.equal(mine.filter((st) => st.isCapital).length, 1);
      for (const st of mine) for (const h of s.multiplayer!.humans.map((id) => s.settlements.find((x) => x.faction === id)!))
        assert.ok(dist(st.x, st.y, h.x, h.y) >= 18, 'placówka z dala od stolicy gracza');
    }
    const area: Record<number, number> = {};
    for (const v of s.map.habitat!) if (v >= 0) area[v] = (area[v] ?? 0) + 1;
    // dawny okrąg: około π·8² ≈ 200 i π·10² ≈ 314 pól; nowy płat jest wyraźnie większy
    for (const n of Object.values(area)) assert.ok(n > 300, `krajobraz ma ${n} pól`);
  }
  assert.ok(sizes.includes(1) && sizes.some((n) => n >= 2), `wielkości społeczności: ${sizes.join(',')}`);
});
