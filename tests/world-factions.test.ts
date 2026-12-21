import { updateEconomy } from '../src/sim/economy';
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction } from '../server/actions';
import { delta, newKnowledge, project } from '../server/view';
import { FACTIONS } from '../src/content/factions';
import { BUILDINGS } from '../src/content/buildings';
import { UNITS } from '../src/content/units';
import { createSettlement, makeBuilding, spawnUnit, foundError } from '../src/sim/build';
import { updateAI } from '../src/sim/ai';
import { actContact, contactsTick, contactError } from '../src/sim/factions/contacts';
import { factionBuilding } from '../src/sim/factions/buildings';
import { factionRelation } from '../src/sim/factions/relations';
import { createWorld } from '../src/sim/mapgen';
import { withPlayer } from '../src/sim/player';
import { migrate } from '../src/sim/save';
import { prime, tick } from '../src/sim/sim';
import { canOccupy, surrender, captureSettlement } from '../src/sim/units';
import { derived, fxQueue, gateOpen, rebuildIndex } from '../src/sim/world';

const context = () => ({ offers: [], nextOffer: 1 });
function realm() {
  const s = createWorld(777, .85, { names: ['Ala', 'Bartek'], aiCount: 4 });
  s.map.terrain.fill(2); s.map.elev.fill(.8); s.map.habitat!.fill(-1);
  s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = [];
  const dwarves = s.factions.find(f => f.defId === 'dwarves')!.id;
  const orcs = s.factions.find(f => f.defId === 'orcs')!.id;
  const a = createSettlement(s, 0, 20, 40, true), b = createSettlement(s, 4, 85, 40, true);
  createSettlement(s, dwarves, 45, 40, true); createSettlement(s, orcs, 65, 55, true);
  for (const f of s.factions) { f.res = { food: 1000, mat: 1000, ess: 100 }; if (f.ai) f.ai.thinkAt = 1e8; }
  for (const p of Object.values(s.multiplayer!.players)) p.explored.fill(1);
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9, caravanNext: 1e9, shellbackNext: 1e9, pilgrimsAt: -1 });
  prime(s); fxQueue.length = 0;
  return { s, a, b, dwarves, orcs };
}

test('nowy świat: Ludzie dla czterech graczy, cztery AI i odrębne barwy, bez zmiany dawnych indeksów graczy', () => {
  const s = createWorld(321, .85, { names: ['A','B','C','D'], races: ['elves','orcs','dwarves','humans'], aiCount: 4 });
  assert.deepEqual(s.multiplayer!.humans, [0,4,5,6]);
  assert.ok(s.multiplayer!.humans.every(f => s.factions[f].race === 'humans'));
  assert.equal(new Set(s.multiplayer!.humans.map(f => s.factions[f].color)).size, 4);
  assert.deepEqual(s.factions.filter(f => f.ai).map(f => f.defId), ['spore','glass','orcs','dwarves']);
  assert.equal(s.settlements.filter((st) => st.isCapital).length, 8);
});

test('neutralność i umowy są oddzielne dla każdego gracza; wojna z jednym nie obejmuje drugiego', () => {
  const { s, dwarves } = realm();
  assert.equal(factionRelation(s, 0, dwarves), 'neutral');
  applyAction(s, 0, { kind: 'contact', faction: dwarves, action: 'charter' }, context());
  assert.equal(factionRelation(s, 0, dwarves), 'alliance');
  assert.equal(factionRelation(s, 4, dwarves), 'neutral');
  assert.equal(gateOpen(s, 0, dwarves), true);
  applyAction(s, 4, { kind: 'diplo', faction: dwarves, action: 'war' }, context());
  assert.equal(factionRelation(s, 4, dwarves), 'war');
  assert.equal(factionRelation(s, 0, dwarves), 'alliance');
  s.time = 601; assert.equal(factionRelation(s, 0, dwarves), 'neutral');
});

test('serwer: nieodkryty kontakt, cudza osada, obca akcja i ponowiona umowa nie pobierają zasobów', () => {
  const { s, dwarves, b } = realm();
  s.multiplayer!.players[0].explored.fill(0);
  const before = structuredClone(s.factions[0].res);
  assert.throws(() => applyAction(s, 0, { kind: 'contact', faction: dwarves, action: 'charter' }, context()), /odkryj/);
  assert.deepEqual(s.factions[0].res, before);
  s.multiplayer!.players[0].explored.fill(1);
  applyAction(s, 0, { kind: 'contact', faction: dwarves, action: 'charter' }, context());
  const paid = structuredClone(s.factions[0].res);
  assert.throws(() => applyAction(s, 0, { kind: 'contact', faction: dwarves, action: 'charter' }, context()), /obowiązuje/);
  assert.throws(() => applyAction(s, 0, { kind: 'contact', faction: dwarves, action: 'delivery', settlementId: b.id }, context()), /własną osadę/);
  assert.throws(() => applyAction(s, 0, { kind: 'contact', faction: dwarves, action: '__proto__' }, context()), /rozmowa/);
  assert.deepEqual(s.factions[0].res, paid);
});

test('dostawa: koszt, fizyczny przejazd i wypłata tylko raz po dotarciu, z zapasów klanu', () => {
  const { s, a, dwarves } = realm();
  actContact(s, dwarves, 'charter');
  const stock = s.factions[dwarves].res.mat, before = s.factions[0].res.mat;
  assert.equal(actContact(s, dwarves, 'delivery', a.id), null);
  assert.equal(s.factions[0].res.mat, before);
  assert.equal(s.factions[dwarves].res.mat, stock - 80);
  assert.equal(s.deliveries!.length, 1);
  const wagon = s.units.find(u => u.id === s.deliveries![0].unitId)!;
  assert.equal(wagon.type, 'dwarf_caravan');
  assert.match(contactError(s, dwarves, 'delivery', a.id)!, /jeszcze w drodze/);
  const startX = wagon.x;
  for (let i = 0; i < 350 && s.deliveries![0].status === 'travelling'; i++) { tick(s); fxQueue.length = 0; }
  assert.ok(wagon.x < startX - 10, 'wóz przejechał przez prawdziwą symulację ruchu');
  assert.equal(s.deliveries![0].status, 'delivered');
  const amount = s.factions[0].res.mat; contactsTick(s); contactsTick(s);
  assert.equal(s.factions[0].res.mat, amount, 'brak powtórnej wypłaty');
  assert.ok(s.log.some(l => l.audience?.[0] === 0 && /Dostawa dotarła/.test(l.text)));
});

test('zniszczenie transportu i utrata osady zamykają umowę bez wypłaty; zapis odtwarza czynny transport', () => {
  for (const cause of ['death','capture'] as const) {
    const { s, a, dwarves } = realm(); actContact(s, dwarves, 'charter'); actContact(s, dwarves, 'delivery', a.id);
    const copy = migrate(JSON.parse(JSON.stringify(s))); prime(copy);
    assert.deepEqual(copy.deliveries, s.deliveries);
    if (cause === 'death') copy.units.find(u => u.id === copy.deliveries![0].unitId)!.hp = 0;
    else copy.settlements.find(st => st.id === a.id)!.faction = 4;
    const before = copy.factions[0].res.mat; contactsTick(copy);
    assert.equal(copy.deliveries![0].status, 'lost'); assert.equal(copy.factions[0].res.mat, before);
  }
});

test('projekcja i patch: tylko własne umowy, brak cudzych tras, zasobów i regionów spod mgły', () => {
  const { s, a, dwarves } = realm(); actContact(s, dwarves, 'charter'); actContact(s, dwarves, 'delivery', a.id);
  const k = newKnowledge(s); const own = project(s, 0, k, context());
  const other = project(s, 4, newKnowledge(s), context());
  assert.equal(own.deliveries!.length, 1); assert.equal(other.deliveries!.length, 0);
  assert.equal(own.factions[dwarves].flags['charter.0'], 600);
  assert.equal(other.factions[dwarves].flags['charter.0'], undefined);
  assert.equal(own.factions[dwarves].res.mat, 0);
  s.map.habitat![0] = 2;
  const hidden = project(s, 0, k, context()); assert.equal(hidden.map.habitat![0], -1);
  derived(s).visions[0]![0] = 1;
  const next = project(s, 0, k, context());
  assert.equal(next.map.habitat![0], 2);
  assert.ok((delta(hidden, next).tiles as number[][]).some(row => row[0] === 0 && row[10] === 2));
  assert.ok(own.units.every(u => !u.path.length));
});

test('najazd: ostrzeżenie, wymarsz po 45 s, ograniczony łup, odwrót i brak podboju', () => {
  const { s, orcs, b } = realm();
  const f = s.factions[orcs]; f.ai!.thinkAt = 0; f.ai!.attackAt = 0;
  s.time = 1000;
  for (let i = 0; i < 8; i++) spawnUnit(s, 'orc_raider', orcs, 65 + i * .3, 57);
  updateAI(s); assert.equal(f.ai!.raid?.stage, 'warning');
  const raid = f.ai!.raid!, goal = s.settlements.find(st => st.id === raid.targetId)!;
  assert.ok(s.log.some(l => /45 sekund/.test(l.text) && l.audience?.includes(goal.faction)));
  s.time = 1046; f.ai!.thinkAt = 0; updateAI(s); assert.equal(raid.stage, 'outbound');
  const troops = s.units.filter(u => raid.units.includes(u.id));
  for (const u of troops) { u.x = goal.x + 1; u.y = goal.y + 1; }
  const before = s.factions[goal.faction].res.food;
  s.time = 1049; f.ai!.thinkAt = 0; updateAI(s);
  assert.equal(raid.stage, 'returning'); assert.ok(s.factions[goal.faction].res.food < before);
  assert.equal(canOccupy(s, orcs, b), false);
  assert.ok(troops.every(u => u.order?.kind === 'move'));
});

test('okup odwołuje ostrzegany najazd tylko wobec płacącego gracza', () => {
  const { s, orcs } = realm();
  assert.equal(actContact(s, orcs, 'ransom'), null);
  assert.equal(factionRelation(s, 0, orcs), 'truce');
  assert.equal(factionRelation(s, 4, orcs), 'war');
});

test('rozwój Ludzi: zmiana ich jednostki i Koszar nie zmienia danych armii ani kosztu budowli nowych SI', () => {
  const { s, dwarves } = realm();
  assert.equal(FACTIONS.dwarves.development, undefined);
  const before = structuredClone(UNITS.dwarf_guard), cost = factionBuilding(s, dwarves, 'barracks').cost.mat;
  const hp = UNITS.warden.hp, barracksCost = BUILDINGS.barracks.cost.mat; UNITS.warden.hp += 100; BUILDINGS.barracks.cost.mat = 9999;
  try { assert.deepEqual(UNITS.dwarf_guard, before); assert.equal(cost, 50); assert.equal(factionBuilding(s, dwarves, 'barracks').cost.mat,50); } finally { UNITS.warden.hp = hp; BUILDINGS.barracks.cost.mat = barracksCost; }
  assert.ok(!FACTIONS.orcs.trainable.includes('warden'));
});

test('krajobraz zostaje po zmianie właściciela; dawne zapisy zachowują rasy i indeksy', () => {
  const s = createWorld(123); const habitat = [...s.map.habitat!];
  assert.ok(habitat.includes(1) && habitat.includes(2));
  s.map.owner.fill(0); assert.deepEqual(s.map.habitat, habitat);
  const old = createWorld(123, .85, { names: ['A','B'], aiCount: 2 });
  old.version = 6; delete old.flags.worldFactions; delete old.map.habitat;
  old.factions[4].race = 'elves';
  const copy = migrate(JSON.parse(JSON.stringify(old)));
  assert.equal(copy.factions[4].race, 'elves'); assert.deepEqual(copy.multiplayer!.humans, [0,4]);
  assert.equal(copy.flags.worldFactions, undefined); assert.equal(copy.map.habitat, undefined);
});

test('sojuszniczy klan nie blokuje zwycięstwa; inni żywi ludzie nadal są rywalami', () => {
  const { s, dwarves } = realm();
  for (const f of s.factions) if (f.ai && f.id !== dwarves) { f.alive = false; f.ai = null; }
  actContact(s, dwarves, 'charter');
  surrender(s, 4);
  assert.equal(s.multiplayer!.winner, 0); assert.equal(s.factions[dwarves].alive, true);
});

test('zamknięta brama bez umowy uniemożliwia zamówienie; umowa daje prawo przejścia', () => {
  const { s, a, dwarves } = realm();
  // Sam dostęp do umowy nie wystarcza: dostawa musi mieć docelową, własną osadę.
  assert.match(contactError(s, dwarves, 'delivery', a.id)!, /przymierze/);
  actContact(s, dwarves, 'charter');
  const st = s.settlements.find(st => st.faction === dwarves)!;
  s.buildings.push(makeBuilding(s, 'gate', dwarves, st.id, 44,40,1)); rebuildIndex(s);
  assert.equal(gateOpen(s, 0, dwarves), true);
  withPlayer(s, 4, () => assert.equal(gateOpen(s, 4, dwarves), false));
});


test('budżet podbojów SI: zdobycie czwartej osady opuszcza własną placówkę, zachowując stolicę', () => {
  const {s,a}=realm();const f=s.factions[1];
  createSettlement(s,1,30,20,true);createSettlement(s,1,40,20,false);createSettlement(s,1,50,20,false);
  const home=s.settlements.find(st=>st.faction===1&&st.isCapital)!;
  captureSettlement(s,a,1);
  assert.equal(a.faction,1);assert.equal(s.settlements.filter(st=>st.faction===1).length,3);
  assert.ok(s.settlements.includes(home));assert.equal(f.stats.captured,1);
  assert.match(foundError(s,1,60,70)!,/pełną liczbę/);
});

test('kamieniołom klanu nie wyrąbuje lasu; ludzkie zmiany Koszar nie zmieniają katalogu SI', () => {
  const {s,dwarves}=realm();const st=s.settlements.find(st=>st.faction===dwarves)!;
  const b=makeBuilding(s,'lumber',dwarves,st.id,st.x+1,st.y,1);b.workers=2;s.buildings.push(b);
  const def=factionBuilding(s,dwarves,'lumber');
  assert.ok(def.cultureTerrain?.dwarves.forestIndependent?.includes(4));
  assert.equal(def.cultureTerrain?.spore,undefined);
  s.map.terrain[b.y*s.map.w+b.x]=4;s.map.terrain[b.y*s.map.w+b.x+1]=3;
  s.factions[dwarves].res.mat=20;const cut=[...s.map.cut];
  for(let i=0;i<10;i++)updateEconomy(s,1);
  assert.ok(s.factions[dwarves].res.mat>20);assert.deepEqual(s.map.cut,cut);
});
