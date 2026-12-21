import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import { fxQueue, newId } from '../src/sim/world';
import { withPlayer } from '../src/sim/player';
import { queueEvent, resolveEvent, worldEvents } from '../src/sim/events';
import { genFlavor } from '../src/sim/tide';
import { leviathanTick, slayLeviathan } from '../src/sim/leviathan';
import { spawnUnit } from '../src/sim/build';
import { EVENTS } from '../src/content/events';
import { SITES } from '../src/content/sites';
import { BEAST_FACTION } from '../src/content/factions';
import { SITE_TYPES } from '../src/render/siteArt';
import { updateVision } from '../src/sim/vision';
import { newKnowledge, project } from '../server/view';
import type { GameState } from '../src/sim/types';

const solo = () => { const s = createWorld(777, .85); prime(s); fxQueue.length = 0; return s; };
const duo = () => { const s = createWorld(777, .85, { names: ['Ala', 'Bartek'], aiCount: 2 }); prime(s); fxQueue.length = 0; return s; };
const NEW_SITES = ['ferry', 'clock', 'cairn', 'beacon', 'carcass'];

function rich(s: GameState, f: number) { s.factions[f].res = { food: 500, mat: 500, ess: 500 }; }

test('nowe lokacje: definicje, rysunki i rozmieszczenie na mapie', () => {
  for (const id of NEW_SITES) {
    assert.ok(SITES[id], id);
    assert.ok(EVENTS[SITES[id].event!], id);
    assert.ok((SITE_TYPES as readonly string[]).includes(id), id);
  }
  const placed = new Set<string>();let incomplete=false;
  for (const seed of [11, 777, 4242,104729,271828,314159,424242,8675309]) {
    const s = createWorld(seed, .85);
    const present=s.sites.filter((x) => ['ferry', 'clock', 'cairn', 'beacon'].includes(x.type));
    for(const site of present)placed.add(site.type);
    if(new Set(present.map(site=>site.type)).size<4)incomplete=true;
    assert.ok(!s.sites.some((x) => x.type === 'carcass'), 'truchło pojawia się dopiero po Lewiatanie');
  }
  assert.deepEqual([...placed].sort(),['beacon','cairn','clock','ferry']);
  assert.ok(incomplete,'rzadsze miejsca nie muszą występować na każdej mapie');
});

test('każdy wybór w nowych lokacjach działa i zamyka miejsce tylko wtedy, gdy powinien', () => {
  for (const id of NEW_SITES) {
    for (let choice = 0; choice < EVENTS[id].choices.length; choice++) {
      const s = solo();
      rich(s, 0);
      const site = { id: newId(s), type: id, x: s.settlements[0].x + 4, y: s.settlements[0].y, visited: false, data: {}, hp: 0 };
      s.sites.push(site);
      const ev = { id: newId(s), eventId: id, siteId: site.id, vars: {} };
      queueEvent(s, ev);
      const text = resolveEvent(s, ev.id, choice);
      assert.ok(text.length > 10, `${id}/${choice}`);
      const stays = /Zapytać|Zostawić|Odejść|Wrócić/.test(EVENTS[id].choices[choice].label);
      assert.equal(site.visited, !stays, `${id}/${choice}`);
    }
  }
});

test('Zegar Przypływu zatrzymuje mgłę, Martwa Latarnia chroni przed Mgławcami', () => {
  const s = solo();
  rich(s, 0);
  for (const [type, choice] of [['clock', 0], ['beacon', 0]] as const) {
    const site = { id: newId(s), type, x: 5, y: 5, visited: false, data: {}, hp: 0 };
    s.sites.push(site);
    const ev = { id: newId(s), eventId: type, siteId: site.id, vars: {} };
    queueEvent(s, ev);
    resolveEvent(s, ev.id, choice);
  }
  assert.ok(s.tide.calmUntil >= s.time + 89);
  assert.ok(s.factions[0].discoveries.includes('forecast'));
  assert.ok((s.factions[0].flags.beastWardUntil ?? 0) >= s.time + 359);
});

test('Szarzy Wędrowcy: prośba trafia do każdego człowieka, a skutki przychodzą po kilku minutach', () => {
  const s = duo();
  rich(s, 0); rich(s, 4);
  s.time = 700;
  s.flags.pilgrimsAt = 700;
  worldEvents(s);
  const asks = s.events.filter((e) => e.eventId === 'pilgrims');
  assert.deepEqual(asks.map((e) => e.faction), [0, 4]);
  withPlayer(s, 0, () => resolveEvent(s, asks[0].id, 0));
  withPlayer(s, 4, () => resolveEvent(s, asks[1].id, 2));
  assert.ok(s.factions[0].flags.pilgrimsAt > s.time);
  const beasts = s.units.filter((u) => u.faction === BEAST_FACTION).length;
  s.time += 300;
  worldEvents(s);
  assert.deepEqual(s.events.filter((e) => e.eventId === 'pilgrims_gift').map((e) => e.faction), [0]);
  assert.equal(s.units.filter((u) => u.faction === BEAST_FACTION).length, beasts + 3, 'ograbieni wracają jako mgła');
  assert.ok(s.log.some((l) => l.text.includes('Mgła pamięta')));
  // tylko raz w partii
  s.time += 900;
  worldEvents(s);
  assert.equal(s.events.filter((e) => e.eventId === 'pilgrims').length, 0);
});

test('rzadkie przypływy pojawiają się dopiero od piątego cyklu', () => {
  const s = solo();
  const early = new Set<string>(), late = new Set<string>();
  for (let i = 0; i < 400; i++) early.add(genFlavor(s, 3));
  for (let i = 0; i < 600; i++) late.add(genFlavor(s, 7));
  assert.ok(!early.has('silver') && !early.has('living'));
  assert.ok(late.has('silver') && late.has('living'));
});

test('Lewiatan: zapowiedź przed Wielkim Przypływem i truchło po śmierci', () => {
  const s = duo();
  s.time = 1000;
  s.tide.cycle = 6;
  s.tide.peaks = [0.38, 0.52, 0.4, 0.4];
  s.tide.clock = 6 * 150 + 0.85 * 150;
  leviathanTick(s);
  assert.equal(s.flags.leviathanOmen, 7);
  assert.ok(s.log.some((l) => l.text.includes('Głębia jest niespokojna')));
  const n = s.log.length;
  leviathanTick(s);
  assert.equal(s.log.length, n, 'zapowiedź tylko raz na cykl');

  const st = s.settlements[0];
  const lv = spawnUnit(s, 'leviathan', BEAST_FACTION, st.x + 6.5, st.y + 0.5);
  lv.hp = 0;
  slayLeviathan(s, 0);
  const carcass = s.sites.find((x) => x.type === 'carcass');
  assert.ok(carcass);
  assert.ok(Math.abs(carcass.x - (st.x + 6)) <= 4 && Math.abs(carcass.y - st.y) <= 4);
  assert.ok(s.factions[0].discoveries.includes('scale'));
});

test('multiplayer: truchło Lewiatana widzi gość, który ma je w zasięgu wzroku', () => {
  const s = duo();
  const st = s.settlements.find((x) => x.faction === 4)!;
  const lv = spawnUnit(s, 'leviathan', BEAST_FACTION, st.x + 3.5, st.y + 0.5);
  const memory = newKnowledge(s), context = { offers: [], nextOffer: 1 };
  updateVision(s);
  project(s, 4, memory, context);
  lv.hp = 0;
  slayLeviathan(s, 4);
  s.units = s.units.filter((u) => u.hp > 0);
  updateVision(s);
  const carcass = s.sites.find((x) => x.type === 'carcass')!;
  assert.ok(project(s, 4, memory, context).sites.some((x) => x.id === carcass.id));
  assert.ok(s.log.some((l) => l.text.includes('Truchło Lewiatana') && l.audience?.includes(4)));
});
