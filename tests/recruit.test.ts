// Pobór: wspólny plan armii, ochrona zaplecza, SI bez limitu jednego zlecenia na dwie sekundy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { UNITS } from '../src/content/units';
import { cmdPlan } from '../src/sim/commands';
import { cmdTrain } from '../src/sim/commands';
import { migrate } from '../src/sim/save';
import { withPlayer } from '../src/sim/player';
import { prime, tick } from '../src/sim/sim';
import { AUTO_DEPTH, planOf, reserveFor, runPlan, settlementRecruit } from '../src/sim/recruit';
import { commandCap, commandUsed } from '../src/sim/specs';
import { spawnUnit, enqueueTraining } from '../src/sim/build';
import { housing } from '../src/sim/world';
import { fxQueue } from '../src/sim/world';
import type { GameState } from '../src/sim/types';
import { applyAction } from '../server/actions';
import { newKnowledge, project } from '../server/view';
import { BASIC, realm } from '../scripts/recruit-fixture';
import { FACTIONS } from '../src/content/factions';

const run = (s: GameState, seconds: number) => {
  for (let i = 0; i < seconds * 10 && !s.outcome; i++) {
    tick(s);
    fxQueue.length = 0;
  }
};
const count = (s: GameState, f: number, type: string) =>
  s.units.filter((u) => u.faction === f && u.type === type && u.hp > 0).length + s.settlements.filter((st) => st.faction === f).reduce((n, st) => n + st.queue.filter((q) => q.unit === type).length, 0);
const ctx = () => ({ offers: [], nextOffer: 1 });
/** gracz zmienia plan tak, jak robi to interfejs */
const plan = (s: GameState, f: number, change: Parameters<typeof cmdPlan>[1]) => withPlayer(s, f, () => cmdPlan(s, change));

test('plan rozdziela zlecenia między osady, a koszt i ludzi pobiera raz, przy zleceniu', () => {
  const s = realm([6, 1], { pop: 30, standing: 0 });
  const [a] = s.multiplayer!.humans;
  const before = { ...s.factions[a].res };
  const pop0 = s.settlements.filter((st) => st.faction === a).reduce((n, st) => n + st.pop, 0);
  plan(s, a, { op: 'keep', unit: 'warden', delta: 100 });
  const status = runPlan(s, a, true);
  const mine = s.settlements.filter((st) => st.faction === a);
  const queued = mine.reduce((n, st) => n + st.queue.length, 0);
  assert.equal(status.stop, null);
  assert.ok(mine.every((st) => st.queue.length > 0 && st.queue.length <= AUTO_DEPTH), 'każda osada szkoli, najwyżej dwa zlecenia naraz');
  assert.equal(queued, 6 * AUTO_DEPTH);
  const c = UNITS.warden.cost;
  assert.equal(before.food - s.factions[a].res.food, queued * c.food!);
  assert.equal(before.mat - s.factions[a].res.mat, queued * c.mat!);
  assert.equal(pop0 - mine.reduce((n, st) => n + st.pop, 0), queued);
  assert.equal(s.factions[a].plan!.made, queued);
  // druga runda w tej samej chwili nic nie dokłada: kolejki planu są pełne
  runPlan(s, a, true);
  assert.equal(mine.reduce((n, st) => n + st.queue.length, 0), queued);
});

test('zamówienie jednorazowe daje dokładnie tyle jednostek, ile zamówiono', () => {
  const s = realm([5, 1], { pop: 34 });
  const [a] = s.multiplayer!.humans;
  plan(s, a, { op: 'order', unit: 'slinger', delta: 7 });
  plan(s, a, { op: 'order', unit: 'warden', delta: 3 });
  const s0 = count(s, a, 'slinger');
  const w0 = count(s, a, 'warden');
  run(s, 120);
  assert.equal(count(s, a, 'slinger') - s0, 7);
  assert.equal(count(s, a, 'warden') - w0, 3);
  assert.deepEqual(s.factions[a].plan!.orders, {});
  assert.ok(s.units.filter((u) => u.faction === a && u.type === 'slinger').length === 7, 'wszystkie wyszkolone');
});

test('stały skład uzupełnia straty i nie produkuje ponad cel', () => {
  const s = realm([4, 1], { pop: 34, standing: 0 });
  const [a] = s.multiplayer!.humans;
  plan(s, a, { op: 'keep', unit: 'warden', delta: 12 });
  run(s, 90);
  assert.equal(count(s, a, 'warden'), 12);
  // straty: ginie pięciu
  const dead = s.units.filter((u) => u.faction === a && u.type === 'warden').slice(0, 5);
  s.units = s.units.filter((u) => !dead.includes(u));
  run(s, 60);
  assert.equal(count(s, a, 'warden'), 12, 'uzupełnione do celu');
  run(s, 60);
  assert.equal(count(s, a, 'warden'), 12, 'bez nadprodukcji');
  // ręcznie wyszkolony Strażnik wlicza się do składu
  const st = s.settlements.find((x) => x.faction === a)!;
  s.units.splice(s.units.findIndex((u) => u.faction === a && u.type === 'warden'), 1);
  withPlayer(s, a, () => cmdTrain(s, st, 'warden'));
  run(s, 5);
  assert.equal(count(s, a, 'warden'), 12);
});

test('ochrona zaplecza: pełna obsada pracy, próg ziem, pobór wojenny i mobilizacja kryzysowa', () => {
  const s = realm([1, 1], { pop: 24 });
  const [a] = s.multiplayer!.humans;
  const st = s.settlements.find((x) => x.faction === a)!;
  const p = planOf(s, a);
  // 8 pól, 3 wyręby, Skraplacz: 24 miejsca pracy, w tym 16 przy żywności
  assert.equal(reserveFor(s, st, 'economy'), Math.max(2, Math.min(24, housing(s, st) - 1), 20));
  assert.equal(reserveFor(s, st, 'war'), 16);
  assert.equal(reserveFor(s, st, 'crisis'), 2);
  plan(s, a, { op: 'keep', unit: 'warden', delta: 50 });
  // 24 mieszkańców przy 24 miejscach pracy: zaplecze nie oddaje nikogo
  assert.equal(settlementRecruit(s, st, p).ok, false);
  assert.match(settlementRecruit(s, st, p).text, /chroni mieszkańców/);
  runPlan(s, a, true);
  assert.equal(st.queue.length, 0);
  assert.equal(st.pop, 24);
  // pobór wojenny bierze ludzi spoza pól
  plan(s, a, { op: 'guard', level: 'war' });
  runPlan(s, a, true);
  assert.equal(st.queue.length, AUTO_DEPTH);
  assert.ok(st.pop >= 16);
  // pod atakiem osada nie oddaje ludzi, chyba że trwa mobilizacja
  st.queue = [];
  st.pop = 24;
  st.lastAttacked = s.time - 2;
  runPlan(s, a, true);
  assert.equal(st.queue.length, 0);
  assert.match(settlementRecruit(s, st, p).text, /broni się/);
  plan(s, a, { op: 'crisis', on: true });
  runPlan(s, a, true);
  assert.equal(st.queue.length, AUTO_DEPTH);
  // mobilizacja mija sama
  run(s, 125);
  assert.equal(p.crisisUntil <= s.time, true);
  // wyłączona osada nie szkoli z planu
  st.queue = [];
  st.lastAttacked = -99;
  plan(s, a, { op: 'settlement', id: st.id, on: false });
  runPlan(s, a, true);
  assert.equal(st.queue.length, 0);
  assert.match(settlementRecruit(s, st, p).text, /wyłączona/);
});

test('pobór nie głodzi państwa: zostawia zapas żywności, a mieszkańców nigdy poniżej ochrony', () => {
  const s = realm([3, 1], { pop: 30 });
  const [a] = s.multiplayer!.humans;
  s.factions[a].res.food = 170;
  plan(s, a, { op: 'keep', unit: 'warden', delta: 40 });
  const status = runPlan(s, a, true);
  assert.ok(s.factions[a].res.food >= 140, 'zapas żywności zostaje');
  assert.ok(status.stop === null || /zapas żywności/.test(status.stop));
  // dziesięć minut poboru z ciągłymi stratami na froncie: bez głodu i bez wyludnienia
  s.factions[a].res.food = 600;
  let made = 0;
  for (let t = 0; t < 600; t++) {
    run(s, 1);
    const front = s.units.filter((u) => u.faction === a && u.type === 'warden');
    if (front.length > 10) {
      made += front.length - 10;
      s.units = s.units.filter((u) => !front.slice(10).includes(u));
    }
    // ochrona liczona na bieżąco (zniszczony budynek zmniejsza potrzeby osady)
    for (const st of s.settlements.filter((x) => x.faction === a)) assert.ok(st.pop >= reserveFor(s, st, 'economy') - 1e-6, `osada ${st.name} chroniona (${st.pop.toFixed(1)})`);
    assert.ok(s.factions[a].res.food > 0, 'bez głodu');
  }
  assert.ok(made > 30, `uzupełnienia płyną dalej (${made})`);
});

test('limit dowodzenia zatrzymuje pobór i jest podany jako powód', () => {
  const s = realm([2, 1], { pop: 34 });
  const [a] = s.multiplayer!.humans;
  const cap = commandCap(s, a);
  while (commandUsed(s, a) < cap) spawnUnit(s, 'warden', a, 20, 20);
  plan(s, a, { op: 'keep', unit: 'warden', delta: 300 });
  const status = runPlan(s, a, true);
  assert.equal(s.settlements.filter((st) => st.faction === a).reduce((n, st) => n + st.queue.length, 0), 0);
  assert.match(status.stop ?? '', /Limit dowodzenia/);
});

test('wspólna zbiórka obejmuje Pobór i ręczne szkolenie; usunięcie przywraca punkt osady', () => {
  const s = realm([1, 1], { pop: 34, standing: 0 });
  const quiet={nextCalm:1e9,nextEclipse:1e9,nextCaravan:1e9,nextGlassRain:1e9,caravanNext:1e9,shellbackNext:1e9,eclipseUntil:0};
  Object.assign(s.flags,quiet);
  for(const p of Object.values(s.multiplayer!.players))Object.assign(p.flags,quiet);
  const [a] = s.multiplayer!.humans;
  const st = s.settlements.find((x) => x.faction === a)!;
  st.rally = { x: st.x + 6, y: st.y };
  plan(s, a, { op: 'rally', x: st.x, y: st.y + 9 });
  withPlayer(s, a, () => cmdTrain(s, st, 'slinger'));
  plan(s, a, { op: 'order', unit: 'warden', delta: 1 });
  run(s, 40);
  const w = s.units.find((u) => u.faction === a && u.type === 'warden')!;
  const sl = s.units.find((u) => u.faction === a && u.type === 'slinger')!;
  assert.ok(Math.hypot(w.guardX-st.x-0.5,w.guardY-st.y-9.5)<0.2,'rekrut z Poboru dociera do wspólnej zbiórki');
  assert.ok(Math.hypot(sl.guardX-st.x-0.5,sl.guardY-st.y-9.5)<0.2,'ręczny rekrut dociera do wspólnego punktu (z miejscem dla innych wojsk)');
  plan(s, a, { op: 'rallyClear' });
  const oldIds=new Set(s.units.map(u=>u.id));
  assert.equal(withPlayer(s,a,()=>cmdTrain(s,st,'slinger')),null);
  run(s,40);
  const local=s.units.find(u=>u.faction===a&&u.type==='slinger'&&!oldIds.has(u.id))!;
  assert.deepEqual([local.guardX,local.guardY],[st.x+6.5,st.y+0.5]);
  assert.ok(Math.hypot(w.guardX-st.x-0.5,w.guardY-st.y-9.5)<0.2,'istniejące wojsko zachowuje cel');
});

test('plan przetrwa zapis i wczytanie, a pobór wznawia się sam; stare zapisy działają bez planu', () => {
  const s = realm([3, 1], { pop: 34, standing: 0 });
  const [a] = s.multiplayer!.humans;
  plan(s, a, { op: 'keep', unit: 'warden', delta: 30 });
  plan(s, a, { op: 'order', unit: 'slinger', delta: 4 });
  plan(s, a, { op: 'guard', level: 'war' });
  run(s, 3);
  const copy = migrate(JSON.parse(JSON.stringify(s)) as GameState);
  prime(copy);
  assert.deepEqual(copy.factions[a].plan, s.factions[a].plan);
  run(copy, 60);
  assert.ok(copy.factions[a].plan!.made > s.factions[a].plan!.made, 'wczytany plan dalej zleca');
  const old = JSON.parse(JSON.stringify(s)) as GameState;
  for (const f of old.factions) delete f.plan;
  for (const st of old.settlements) for (const q of st.queue) delete q.auto;
  const loaded = migrate(old);
  prime(loaded);
  assert.equal(loaded.factions[a].plan, undefined);
  run(loaded, 30);
});

test('multiplayer: plan zmienia tylko serwer, a cudzy plan jest niewidoczny', () => {
  const s = realm([2, 2], { cultures: ['kin', 'glass'] });
  const [a, b] = s.multiplayer!.humans;
  applyAction(s, a, { kind: 'plan', op: 'keep', unit: 'warden', delta: 10 }, ctx());
  applyAction(s, a, { kind: 'plan', op: 'rally', x: 20, y: 20 }, ctx());
  applyAction(s, b, { kind: 'plan', op: 'order', unit: 'shard', delta: 3 }, ctx());
  assert.equal(s.factions[a].plan!.keep.warden, 10);
  assert.throws(() => applyAction(s, a, { kind: 'plan', op: 'keep', unit: 'shard', delta: 5 }, ctx()), /poborze/);
  const foreign = s.settlements.find((st) => st.faction === b)!;
  assert.throws(() => applyAction(s, a, { kind: 'plan', op: 'settlement', id: foreign.id, on: false }, ctx()));
  assert.throws(() => applyAction(s, a, { kind: 'plan', op: 'keep', unit: 'warden', delta: 1e9 }, ctx()));
  run(s, 1);
  const view = project(s, a, newKnowledge(s), ctx());
  assert.equal(view.factions[0].plan?.keep.warden, 10, 'własny plan w widoku');
  assert.ok(view.factions.every((f) => f.id === 0 || f.plan === undefined), 'cudzych planów nie ma');
  const seenByB = project(s, b, newKnowledge(s), ctx());
  assert.equal(seenByB.factions[0].plan?.orders.shard !== undefined || seenByB.factions[0].plan?.made! > 0, true);
  assert.ok(seenByB.factions.every((f) => f.id === 0 || f.plan === undefined));
  assert.ok(!JSON.stringify(seenByB).includes('"warden":10'), 'plan rywala nie wycieka');
});

test('trzy kultury: plan szkoli podstawowe wojsko każdej z nich', () => {
  for (const culture of ['kin', 'spore', 'glass']) {
    const s = realm([3, 1], { cultures: [culture, 'kin'], pop: 34, standing: 0 });
    const [a] = s.multiplayer!.humans;
    plan(s, a, { op: 'keep', unit: BASIC[culture], delta: 9 });
    run(s, 60);
    assert.ok(count(s, a, BASIC[culture]) >= 9, `${culture}: ${count(s, a, BASIC[culture])}`);
  }
});

test('Grzybnia: darmowe Zarodniki wliczają się do stałego składu', () => {
  const s = realm([3, 1], { cultures: ['spore', 'kin'], pop: 34, standing: 0 });
  const [a] = s.multiplayer!.humans;
  s.factions[a].flags.spawnAt = s.time + 1;
  run(s, 3);
  const free = s.units.filter((u) => u.faction === a && u.type === 'sporeling').length;
  assert.ok(free >= 3, 'osady wydały darmowe Zarodniki');
  plan(s, a, { op: 'keep', unit: 'sporeling', delta: free + 2 });
  runPlan(s, a, true);
  const queued = s.settlements.reduce((n, st) => n + st.queue.filter((q) => q.unit === 'sporeling').length, 0);
  assert.equal(queued, 2, 'płatne tylko brakujące');
});

test('SI szkoli w wielu osadach naraz, bez limitu jednej jednostki na dwie sekundy', () => {
  const s = realm([12, 1], { cultures: ['glass', 'kin'], pop: 34, standing: 0 });
  const [a] = s.multiplayer!.humans;
  s.factions[a].ai = { thinkAt: 0, attackAt: 1e9, attacks: 0, targetSettlementId: null, lastExpand: s.time, sporeAt: 1e9, demandAt: 1e9, expedition: null, diploAt: 1e9 };
  s.time = 3600;
  run(s, 2.1);
  const queued = s.settlements.filter((st) => st.faction === a).reduce((n, st) => n + st.queue.filter((q) => q.auto).length, 0);
  assert.ok(queued >= 12, `w dwie sekundy ${queued} zleceń`);
  // SI ma skończony cel: armia nie rośnie bez końca
  run(s, 600);
  const army = s.units.filter((u) => u.faction === a && !UNITS[u.type].canFound).length;
  const keep = Object.values(s.factions[a].plan!.keep).reduce((n, v) => n + v, 0);
  assert.ok(army <= keep + 14, `armia ${army} przy celu ${keep}`);
  assert.ok(army <= commandCap(s, a));
  assert.ok(FACTIONS.glass.ai, 'profil SI istnieje');
});

test('przejęta osada wypada z planu poprzedniego właściciela, a nowy może ją włączyć', () => {
  const s = realm([3, 3], { pop: 30 });
  const [a, b] = s.multiplayer!.humans;
  plan(s, a, { op: 'keep', unit: 'warden', delta: 60 });
  plan(s, b, { op: 'keep', unit: 'warden', delta: 60 });
  const st = s.settlements.find((x) => x.faction === b)!;
  enqueueTraining(s, st, 'warden', true);
  st.faction = a;
  st.queue = [];
  st.unrestUntil = s.time + 180;
  assert.match(settlementRecruit(s, st, planOf(s, a)).text, /niepokój/);
  runPlan(s, a, true);
  assert.equal(st.queue.length, 0, 'w niepokoju pobór nie zabiera ludzi');
});
