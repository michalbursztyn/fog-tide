// Miejsca mocy: przejmowanie wojskiem, spór, dwuetapowa utrata, napór granicy, straże,
// korzyści dla właściciela (dochód, widok, leczenie, Latarnia) i rywalizacja SI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../src/content/terrain';
import { BEAST_FACTION } from '../src/content/factions';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { createSettlement, spawnUnit } from '../src/sim/build';
import { BEACON_R, HOLD_SIGHT, beaconShelter, beaconWard, hasResonance, holdTick, holderOf, initHolds, resonates } from '../src/sim/resonance';
import { updateEconomy } from '../src/sim/economy';
import { updateVision } from '../src/sim/vision';
import { fxQueue } from '../src/sim/world';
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
  for (const f of s.factions) f.res = { food: 500, mat: 500, ess: 500 };
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9 });
  createSettlement(s, A, 30, 40, true).pop = 20;
  createSettlement(s, B, 100, 40, true).pop = 20;
  prime(s);
  fxQueue.length = 0;
  return s;
}

/** dawne zachowanie SI sprawdzamy na samej stolicy: placówki społeczności nowych światów usuwamy */
function dropOutposts(s: GameState): void {
  const gone = new Set(s.settlements.filter((st) => !st.isCapital).map((st) => st.id));
  s.settlements = s.settlements.filter((st) => !gone.has(st.id));
  s.buildings = s.buildings.filter((b) => !gone.has(b.settlementId));
}

function site(s: GameState, type: string, x: number, y: number): Site {
  const st: Site = { id: 990000 + s.sites.length, type, x, y, visited: false, data: {}, hp: 0 };
  s.sites.push(st);
  return st;
}

function squad(s: GameState, f: number, type: string, n: number, x: number, y: number) {
  return Array.from({ length: n }, (_, k) => spawnUnit(s, type, f, x + 0.5 + (k % 3) * 0.6 - 0.6, y + 0.5 + Math.floor(k / 3) * 0.6 - 0.3));
}

function seconds(s: GameState, n: number) {
  for (let k = 0; k < n; k++) {
    s.time += 1;
    holdTick(s, 1);
  }
}

test('miejsce poza granicami: wojsko przejmuje je w czasie zależnym od liczebności; machiny i cywile go nie trzymają', () => {
  const s = arena();
  const ruins = site(s, 'ruins', 65, 40);
  assert.equal(s.map.owner[40 * s.map.w + 65], -1, 'miejsce leży poza ziemiami osad');
  initHolds(s);
  assert.equal(holderOf(ruins), -1);
  squad(s, A, 'ram', 2, 65, 40);
  seconds(s, 40);
  assert.equal(holderOf(ruins), -1, 'taran nie trzyma miejsca');
  assert.equal(ruins.hold!.p, 0);
  const [one] = squad(s, A, 'warden', 1, 65, 40);
  seconds(s, 24);
  assert.equal(holderOf(ruins), -1, 'jeden wojownik potrzebuje 25 s');
  seconds(s, 2);
  assert.equal(holderOf(ruins), A);
  assert.equal(resonates(s, ruins, A), true);
  // cztery oddziały przejmują drugie miejsce w 10 s
  const well = site(s, 'well', 65, 52);
  initHolds(s);
  squad(s, A, 'warden', 4, 65, 52);
  seconds(s, 11);
  assert.equal(holderOf(well), A);
  // trzymane miejsce zostaje, gdy wojsko odejdzie, i daje dochód właścicielowi
  one.x = 40;
  seconds(s, 30);
  assert.equal(holderOf(ruins), A);
  const income = () => {
    s.factions[A].res.mat = 0;
    updateEconomy(s, 1);
    return s.factions[A].res.mat;
  };
  const held = income();
  ruins.hold!.held = false;
  assert.ok(Math.abs(held - income() - 0.12) < 1e-6, 'rezonans ruin zasila materiały');
  ruins.hold!.held = true;
});

test('spór i dwuetapowe odebranie: wróg przy miejscu ucisza rezonans, zbija wpływ do zera i dopiero wtedy buduje własny', () => {
  const s = arena();
  const tomb = site(s, 'tomb', 65, 40);
  initHolds(s);
  const mine = squad(s, A, 'warden', 3, 65, 40);
  seconds(s, 15);
  assert.equal(holderOf(tomb), A);
  // wróg staje obok obrońców: spór, nikt nie zyskuje, rezonans milczy
  const foes = squad(s, B, 'warden', 3, 66, 41);
  seconds(s, 20);
  assert.equal(holderOf(tomb), A);
  assert.equal(tomb.hold!.p, 1, 'obrońcy przy miejscu nie tracą wpływu');
  assert.equal(tomb.hold!.quiet, true);
  assert.equal(resonates(s, tomb, A), false, 'w czasie sporu miejsce milczy');
  assert.equal(tomb.hold!.by, -2);
  assert.ok(s.log.some((l) => l.text.includes('Rezonans milknie') && l.audience?.includes(A)));
  // obrońcy giną: wróg zbija wpływ, A traci miejsce, potem wróg buduje swój wpływ
  for (const u of mine) u.hp = 0;
  s.units = s.units.filter((u) => u.hp > 0);
  seconds(s, 5);
  assert.equal(holderOf(tomb), A, 'zbicie wpływu trwa');
  assert.ok(tomb.hold!.p < 1 && tomb.hold!.p > 0);
  seconds(s, 8);
  assert.equal(holderOf(tomb), -1, 'wpływ A zbity do zera');
  assert.ok(s.log.some((l) => l.text.includes('Tracisz miejsce mocy') && l.audience?.includes(A)));
  seconds(s, 13);
  assert.equal(holderOf(tomb), B);
  assert.equal(resonates(s, tomb, B), true);
  // A wraca jednym wojownikiem: wpływ B słabnie, ale wracają obrońcy B i go odbudowują
  for (const u of foes) u.x = 75;
  const back = squad(s, A, 'warden', 1, 65, 40);
  seconds(s, 10);
  const low = tomb.hold!.p;
  assert.ok(low < 1 && holderOf(tomb) === B);
  back[0].hp = 0;
  s.units = s.units.filter((u) => u.hp > 0);
  for (const u of foes) u.x = 65.5;
  seconds(s, 4);
  assert.ok(tomb.hold!.p > low, 'obrońcy przy miejscu odbudowują wpływ');
});

test('napór granicy: miejsce na ziemiach osady wraca do właściciela ziem, gdy wróg nie stoi przy nim; pokój chroni', () => {
  const s = arena();
  const grove = site(s, 'grove', 33, 40);
  assert.equal(s.map.owner[40 * s.map.w + 33], A);
  initHolds(s);
  assert.equal(holderOf(grove), A, 'miejsce na ziemiach osady należy do niej od początku');
  // B przejmuje gaj wojskiem (zbija i buduje)
  const raid = squad(s, B, 'warden', 4, 33, 40);
  seconds(s, 21);
  assert.equal(holderOf(grove), B);
  // B odchodzi: granica A zbija jego wpływ w minutę i przejmuje gaj w kolejną
  for (const u of raid) u.x = 60;
  seconds(s, 61);
  assert.equal(holderOf(grove), -1);
  seconds(s, 61);
  assert.equal(holderOf(grove), A);
  // w pokoju B nie może zbijać wpływu A
  s.factions[A].peace[B] = true;
  s.factions[B].peace[A] = true;
  for (const u of raid) u.x = 33.5;
  seconds(s, 40);
  assert.equal(holderOf(grove), A);
  assert.equal(grove.hold!.p, 1);
  assert.equal(grove.hold!.quiet, false, 'oddział sojusznika nie ucisza rezonansu');
});

test('straż miejsca: dopóki żyją związane stwory, miejsca nie da się przejąć; wolne Mgławce wstrzymują przejmowanie', () => {
  const s = arena();
  const eye = site(s, 'eye', 65, 40);
  const warden = spawnUnit(s, 'warden_of_deep', BEAST_FACTION, 67.5, 44.5);
  warden.bound = true;
  initHolds(s);
  squad(s, A, 'warden', 5, 65, 40);
  seconds(s, 30);
  assert.equal(holderOf(eye), -1);
  assert.equal(eye.hold!.p, 0);
  warden.hp = 0;
  s.units = s.units.filter((u) => u.hp > 0);
  const beast = spawnUnit(s, 'mistbeast', BEAST_FACTION, 65.5, 41.5);
  seconds(s, 15);
  assert.equal(eye.hold!.p, 0, 'Mgławiec przy miejscu wstrzymuje przejmowanie');
  beast.hp = 0;
  s.units = s.units.filter((u) => u.hp > 0);
  seconds(s, 11);
  assert.equal(holderOf(eye), A);
});

test('korzyści władania: widok z miejsca, dalszy widok Oka Głębi i leczenie wojska na postoju', () => {
  const s = arena();
  const ruins = site(s, 'ruins', 65, 40);
  const eye = site(s, 'eye', 65, 60);
  initHolds(s);
  const [guard] = squad(s, A, 'warden', 4, 65, 40);
  squad(s, A, 'warden', 4, 65, 60);
  seconds(s, 11);
  assert.equal(holderOf(ruins), A);
  assert.equal(holderOf(eye), A);
  for (const u of s.units) if (u.faction === A) u.x = 30.5;
  updateVision(s);
  const vis = (x: number, y: number) => s.multiplayer!.players[A].explored[y * s.map.w + x] === 1;
  assert.ok(vis(65 + Math.floor(HOLD_SIGHT) - 1, 40), 'okolica trzymanego miejsca jest odsłonięta');
  assert.ok(vis(65 + 10, 60), 'Oko Głębi patrzy na 11 pól');
  // postój: ranny wojownik przy swoim miejscu leczy się szybciej niż w polu
  guard.x = 65.5;
  guard.hp = 20;
  seconds(s, 10);
  assert.ok(guard.hp >= 20 + 76 * 0.015 * 10 - 0.01, `leczenie na postoju (${guard.hp})`);
});

test('Latarnia: trzymana chroni wybrzeże przed Mgławcami i wojsko w mgle; bez soczewki gaśnie na zawsze', () => {
  const s = arena();
  const beacon = site(s, 'beacon', 65, 40);
  initHolds(s);
  assert.equal(beaconWard(s, 65 + BEACON_R - 1, 40), false, 'nikt jej nie trzyma');
  const [u] = squad(s, A, 'warden', 4, 65, 40);
  seconds(s, 11);
  assert.equal(holderOf(beacon), A);
  assert.equal(beaconWard(s, 65 + BEACON_R - 1, 40), true);
  assert.equal(beaconWard(s, 65 + BEACON_R + 2, 40), false);
  assert.equal(beaconShelter(s, u), true);
  assert.equal(hasResonance(s, A, 'beacon'), true);
  beacon.data.dark = 1;
  s.time += 0.1;
  assert.equal(beaconWard(s, 65, 41), false, 'zgaszona latarnia nie chroni');
  assert.equal(beaconShelter(s, u), false);
});

test('stary zapis bez władania: miejsca na ziemiach osad należą do nich od razu po wczytaniu', async () => {
  const { migrate } = await import('../src/sim/save');
  const s = arena();
  site(s, 'spring', 32, 41);
  site(s, 'ruins', 65, 40);
  const raw = JSON.parse(JSON.stringify(s));
  for (const x of raw.sites) delete x.hold;
  const loaded = migrate(raw);
  prime(loaded);
  assert.equal(holderOf(loaded.sites[0]), A);
  assert.equal(holderOf(loaded.sites[1]), -1);
  assert.equal(resonates(loaded, loaded.sites[0], A), true);
});

test('dawna SI wysyła oddział po cenne miejsce w swoim zasięgu, zostawia go na straży i odbija miejsce zajęte przez wroga', async () => {
  const s = createWorld(5151, 0.85, { names: ['A'], aiCount: 1 });
  delete s.flags.factionStories;
  const ai = s.factions.find((f) => f.ai && f.alive)!;
  const home = s.settlements.find((st) => st.faction === ai.id && st.isCapital)!;
  dropOutposts(s);
  // płaski, suchy teren, żeby wynik nie zależał od mapy
  for (let i = 0; i < s.map.w * s.map.h; i++) {
    s.map.terrain[i] = T.MEADOW;
    s.map.elev[i] = 0.8;
  }
  s.sites = [];
  s.units = s.units.filter((u) => u.faction !== ai.id);
  const spot = { x: home.x + (home.x > s.map.w / 2 ? -12 : 12), y: home.y + (home.y > s.map.h / 2 ? -3 : 3) };
  const target = site(s, 'bones', spot.x, spot.y);
  prime(s);
  assert.equal(holderOf(target), -1);
  squad(s, ai.id, 'shard', 6, home.x, home.y + 2);
  s.time = 600;
  ai.ai!.attackAt = 1e9;
  ai.ai!.thinkAt = 0;
  for (let k = 0; k < 900 && holderOf(target) !== ai.id; k++) tick(s);
  assert.equal(holderOf(target), ai.id, 'SI przejęła Kości Lewiatana');
  const guards = s.units.filter((u) => u.faction === ai.id && Math.hypot(u.x - spot.x - 0.5, u.y - spot.y - 0.5) < 4);
  assert.ok(guards.length >= 3, 'oddział stoi na straży');
  // gracz rozbija straż i zabiera miejsce; SI wraca po nie z nowym oddziałem
  for (const u of guards) u.hp = 0;
  s.units = s.units.filter((u) => u.hp > 0);
  const raid = squad(s, A, 'warden', 4, spot.x, spot.y);
  for (let k = 0; k < 400 && holderOf(target) !== A; k++) tick(s);
  assert.equal(holderOf(target), A);
  for (const u of raid) u.hp = 0;
  s.units = s.units.filter((u) => u.hp > 0);
  squad(s, ai.id, 'shard', 4, home.x, home.y + 2);
  for (let k = 0; k < 3000 && holderOf(target) !== ai.id; k++) {
    tick(s);
  }
  assert.equal(holderOf(target), ai.id, 'SI odbiła miejsce');
});

test('SI nie sięga po miejsca gracza w okresie ochronnym ani po miejsca cywilizacji, z którą ma pokój', async () => {
  const s = createWorld(5151, 0.85, { names: ['A'], aiCount: 1 });
  const ai = s.factions.find((f) => f.ai && f.alive)!;
  const home = s.settlements.find((st) => st.faction === ai.id && st.isCapital)!;
  dropOutposts(s);
  for (let i = 0; i < s.map.w * s.map.h; i++) {
    s.map.terrain[i] = T.MEADOW;
    s.map.elev[i] = 0.8;
  }
  s.sites = [];
  s.units = s.units.filter((u) => u.faction !== ai.id);
  const spot = { x: home.x + (home.x > s.map.w / 2 ? -12 : 12), y: home.y + (home.y > s.map.h / 2 ? -3 : 3) };
  const target = site(s, 'bones', spot.x, spot.y);
  prime(s);
  target.hold = { f: A, p: 1, held: true, by: -1, quiet: false };
  squad(s, ai.id, 'shard', 6, home.x, home.y + 2);
  s.time = 300;
  ai.ai!.attackAt = 1e9;
  for (let k = 0; k < 600; k++) tick(s);
  assert.equal(holderOf(target), A, 'gracz jest chroniony na starcie');
  assert.ok(!s.units.some((u) => u.faction === ai.id && Math.hypot(u.x - spot.x, u.y - spot.y) < 5));
  s.time = 2000;
  s.factions[A].peace[ai.id] = true;
  ai.peace[A] = true;
  for (let k = 0; k < 600; k++) tick(s);
  assert.equal(holderOf(target), A, 'pokój chroni miejsca');
});

test('multiplayer: gość widzi władanie miejscem ze swojej perspektywy, a ukryte dane zdarzeń zostają na serwerze', async () => {
  const { project, newKnowledge } = await import('../server/view');
  const s = arena();
  const beacon = site(s, 'beacon', 95, 40);
  beacon.data.dark = 1;
  const ruins = site(s, 'exiles', 98, 43);
  ruins.data.gift = 1;
  initHolds(s);
  updateVision(s);
  assert.equal(holderOf(ruins), B);
  const view = project(s, B, newKnowledge(s), { offers: [], nextOffer: 1 });
  const seen = view.sites.find((x) => x.id === ruins.id)!;
  assert.equal(seen.hold?.f, 0, 'w widoku gościa jego frakcja ma numer 0');
  assert.equal(seen.hold?.held, true);
  assert.deepEqual(seen.data, {}, 'dane zdarzenia są ukryte');
  assert.deepEqual(view.sites.find((x) => x.id === beacon.id)!.data, { dark: 1 });
  const host = project(s, A, newKnowledge(s), { offers: [], nextOffer: 1 });
  assert.equal(host.sites.find((x) => x.id === ruins.id)?.hold, undefined, 'gospodarz nie widzi władania miejscem poza zasięgiem wzroku');
});
