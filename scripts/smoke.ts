// Szybki test dymny kluczowych ścieżek symulacji. Użycie: npm run smoke
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { cmdBuild, cmdResearch } from '../src/sim/commands';
import { captureSettlement } from '../src/sim/units';
import { resolveEvent } from '../src/sim/events';
import { newId } from '../src/sim/world';

let failed = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}`);
  if (!ok) failed++;
};

// 1. zapis = JSON w obie strony
{
  const s = createWorld(1);
  prime(s);
  for (let i = 0; i < 600; i++) tick(s);
  const copy = JSON.parse(JSON.stringify(s));
  check('stan przechodzi przez JSON bez strat', JSON.stringify(copy) === JSON.stringify(s));
}

// 2. ukryta droga zwycięstwa
{
  const s = createWorld(2);
  prime(s);
  const me = s.factions[0];
  // Badamy działanie zakończenia, nie to, czy opcjonalne Oko wylosowało się na ziarnie 2.
  const cap = s.settlements.find((x) => x.faction === 0)!;
  let eye = s.sites.find((x) => x.type === 'eye');
  if(!eye){eye={id:newId(s),type:'eye',x:cap.x,y:cap.y+6,visited:false,hp:0,data:{}};s.sites.push(eye);}
  s.events.push({ id: newId(s), eventId: 'eye', siteId: eye.id, vars: {} });
  resolveEvent(s, s.events[0].id, 0);
  me.res.ess = 500;
  me.res.mat = 500;
  check('rdzeń odblokowuje Mowę Mgły', cmdResearch(s, 'tongue') === null);
  let placed = false;
  for (let dy = -3; dy <= 3 && !placed; dy++) for (let dx = -3; dx <= 3 && !placed; dx++) placed = cmdBuild(s, 'heart', cap.x + dx, cap.y + dy) === null;
  check('Serce Ciszy da się postawić', placed);
  for (let i = 0; i < 1300 && !s.outcome; i++) {
    s.events = [];
    tick(s);
  }
  check('ukończone Serce daje zwycięstwo', s.outcome?.win === true);
}

// 3. przejęcie ostatniej osady eliminuje frakcję
{
  const s = createWorld(3);
  prime(s);
  const spore = s.settlements.filter((x) => x.faction === 1);
  for (const st of spore) captureSettlement(s, st, 0);
  check('Grzybnia wyeliminowana po utracie osad', !s.factions[1].alive);
  for (const st of s.settlements.filter((x) => x.faction !== 0 && x.faction !== 3)) captureSettlement(s, st, 0);
  check('podbój wszystkich rywali to zwycięstwo', s.outcome?.win === true);
}

if (failed) {
  console.log(`${failed} test(y) nie przeszły`);
  throw new Error('smoke failed');
}
console.log('wszystko w porządku');
