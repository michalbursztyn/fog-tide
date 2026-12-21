import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { CARAVAN_FROM, creaturesTick } from '../src/sim/creatures';
import { worldEvents } from '../src/sim/events';
import { migrate } from '../src/sim/save';
import { prime, tick } from '../src/sim/sim';
import { fxQueue } from '../src/sim/world';
import { newKnowledge, project } from '../server/view';

function world(multiplayer: boolean) {
  const s = createWorld(777, 1, multiplayer ? { names: ['A', 'B'], aiCount: 0 } : undefined);
  prime(s);
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextEclipse: 1e9, shellbackNext: 1e9 });
  fxQueue.length = 0;
  return s;
}

test('nowe światy SP i MP: brak dawnego handlu, neutralnej karawany i jej komunikatów', () => {
  for (const multiplayer of [false, true]) {
    const s = world(multiplayer);
    assert.equal(s.flags.retiredCaravans, 1);
    for (const time of [300, CARAVAN_FROM, 1200, 3600, 7200]) {
      s.time = time;
      // Nawet stary termin nie może uruchomić wycofanego systemu.
      s.flags.nextCaravan = 0; s.flags.caravanNext = 0;
      worldEvents(s); creaturesTick(s);
      assert.ok(!s.events.some(e => e.eventId === 'caravan'));
      assert.ok(!s.units.some(u => u.type === 'caravan'));
      assert.ok(!s.log.some(l => /karawan/i.test(l.text)));
      assert.ok(!s.chronicle?.events.some(e => /karawan/i.test(e.text)));
    }
  }
});

test('odczyt starszego świata v9 zachowuje termin i kolejkę wydarzenia, a potem wędrującą karawanę', () => {
  const s = world(true);
  delete s.flags.retiredCaravans;
  s.time = 300; s.flags.nextCaravan = 300;
  const old = migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(old.flags.retiredCaravans, undefined, 'migracja nie włącza nowych zasad');
  worldEvents(old);
  assert.deepEqual(old.events.filter(e => e.eventId === 'caravan').map(e => e.faction), [0, 4]);
  const pending = migrate(JSON.parse(JSON.stringify(old)));
  assert.deepEqual(pending.events, old.events, 'niedokończone wybory nie znikają');
  pending.time = CARAVAN_FROM;
  creaturesTick(pending);
  const caravan = pending.units.find(u => u.type === 'caravan' && u.hp > 0);
  assert.ok(caravan);
  const restored = migrate(JSON.parse(JSON.stringify(pending)));
  assert.deepEqual(restored.units.find(u => u.id === caravan.id), caravan);
  assert.equal(restored.flags.caravanGoal, pending.flags.caravanGoal);
});

test('reguła nowych karawan przechodzi przez oba widoki i zapis; wznowienie daje ten sam przebieg', () => {
  const a = world(true);
  for (const actor of a.multiplayer!.humans) {
    const view = project(a, actor, newKnowledge(a), { offers: [], nextOffer: 1 });
    assert.equal(view.flags.retiredCaravans, 1);
  }
  // Tuż przed oboma dawnymi terminami, aby sprawdzić faktyczną pętlę, a nie tylko funkcję.
  for (const time of [299.8, CARAVAN_FROM - .2]) {
    a.time = time; a.flags.nextCaravan = 300;
    const b = migrate(JSON.parse(JSON.stringify(a)));
    prime(a); prime(b);
    for (let n = 0; n < 10; n++) { tick(a); tick(b); fxQueue.length = 0; }
    assert.equal(JSON.stringify(b), JSON.stringify(a));
    assert.ok(!a.events.some(e => e.eventId === 'caravan'));
    assert.ok(!a.units.some(u => u.type === 'caravan'));
  }
});
