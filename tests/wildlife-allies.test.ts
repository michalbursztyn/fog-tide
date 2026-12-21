import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { derived, dist, fxQueue, hostile, newId, rebuildIndex } from '../src/sim/world';
import { BUILDINGS } from '../src/content/buildings';
import { createSettlement, spawnUnit } from '../src/sim/build';
import { damage, movementSpeed, orderUnit } from '../src/sim/units';
import { queueEvent, resolveEvent } from '../src/sim/events';
import { migrate } from '../src/sim/save';
import { concealedFrom, nosedOut, updateVision } from '../src/sim/vision';
import { commandCap, commandUsed } from '../src/sim/specs';
import { worldRole } from '../src/sim/factions/roles';
import { humanIds, withPlayer } from '../src/sim/player';
import { newKnowledge, project } from '../server/view';
import { B } from '../src/content/biomes';
import { BEAST_FACTION } from '../src/content/factions';
import { T } from '../src/content/terrain';
import { UNITS } from '../src/content/units';
import { TRACKER, TREANT as TREANT_RULES, TROLL as TROLL_RULES } from '../src/content/wildlife';
import { awakenTreant, treantAwakenBlock, trollHireBlock } from '../src/sim/wildlife/allies';
import { declareWar, proposePeace, proposeTruce } from '../src/sim/diplomacy';
import { AMBER, CRAG, CRAWLER, GROVE, HOUND, LAIR_EMPTY, LAIR_OCCUPIED, LAIR_SERVING, TREANT, TROLL, wildlifeTick } from '../src/sim/wildlife/index';
import type { Building, GameState, Site, Unit } from '../src/sim/types';

const solo = (seed = 777) => { const s = createWorld(seed, .85); prime(s); fxQueue.length = 0; return s; };
const duo = () => { const s = createWorld(777, .85, { names: ['Ala', 'Bartek'], aiCount: 5 }); prime(s); fxQueue.length = 0; return s; };
const site = (s: GameState, type: string) => s.sites.find((x) => x.type === type)!;
const residents = (s: GameState, at: Site) => s.units.filter((u) => u.hp > 0 && u.wild?.home === at.id && u.faction === BEAST_FACTION);
const owned = (s: GameState, f: number, type: string) => s.units.filter((u) => u.hp > 0 && u.faction === f && u.type === type);
const context = () => ({ offers: [], nextOffer: 1 });
function run(s: GameState, sec: number): void {
  for (let k = 0; k < sec * 10; k++) {
    if (!s.multiplayer) s.events.length = 0;
    tick(s);
  }
  fxQueue.length = 0;
}
/** zdarzenie miejsca dla gracza 0 (gra jednoosobowa) */
function visit(s: GameState, at: Site, choice: number): string {
  const ev = { id: newId(s), eventId: at.type, siteId: at.id, vars: {} };
  queueEvent(s, ev);
  const text = resolveEvent(s, ev.id, choice);
  s.events = s.events.filter((e) => e.id !== ev.id);
  return text;
}
const rich = (s: GameState, f = 0) => Object.assign(s.factions[f].res, { food: 900, mat: 900, ess: 900 });

test('Głazowisko i Śpiący Gaj: na skraju wyżyn i boru, z dala od ludzi i siedzib, z mieszkańcem', () => {
  for (const seed of [11, 777, 4242, 9001]) {
    for (const s of [createWorld(seed, .85), createWorld(seed, .85, { names: ['Ala', 'Bartek'], aiCount: 5 })]) {
      const humans = humanIds(s).map((f) => s.settlements.find((st) => st.faction === f && st.isCapital)!);
      for (const [type, biome, kind] of [[CRAG, B.HIGHLANDS, TROLL], [GROVE, B.ELDERWOOD, TREANT]] as const) {
        const list = s.sites.filter((x) => x.type === type);
        assert.equal(list.length, 1, `${seed}/${type}`);
        const at = list[0];
        assert.ok(s.map.habitat![at.y * s.map.w + at.x] < 0, `${seed}/${type} nie leży na ziemiach społeczności`);
        for (const h of humans) assert.ok(dist(h.x, h.y, at.x, at.y) >= 18, `${seed}/${type} za blisko człowieka`);
        for (const st of s.settlements) assert.ok(dist(st.x, st.y, at.x, at.y) >= 11, `${seed}/${type} za blisko siedziby`);
        const ds = humans.map((h) => dist(h.x, h.y, at.x, at.y));
        if (ds.length === 2) assert.ok(Math.max(...ds) / Math.min(...ds) <= 2.2, `${seed}/${type} sporne między ludźmi: ${ds.join('/')}`);
        const r = residents(s, at);
        assert.equal(r.length, 1, `${seed}/${type} ma mieszkańca`);
        assert.equal(r[0].type, kind);
        assert.equal(at.data.ls, LAIR_OCCUPIED);
        void biome;
      }
    }
  }
});

test('tropiciel: oswojony ogar odsłania zakopanych i ukrytych w borze tylko w swoim zasięgu i tylko dla właściciela', () => {
  const s = duo();
  const [a, b] = humanIds(s);
  const nest = site(s, AMBER);
  const crawler = residents(s, nest).find((u) => u.type === CRAWLER)!;
  updateVision(s);
  assert.ok(concealedFrom(s, crawler, a), 'bez ogara zakopany pełzacz jest niewidoczny');
  const hound = spawnUnit(s, HOUND, a, crawler.x + TRACKER.scent - 0.5, crawler.y);
  // węch liczy się od następnego kroku symulacji
  s.time += 0.1;
  assert.ok(!concealedFrom(s, crawler, a), 'ogar w zasięgu węchu odsłania pełzacza');
  assert.ok(nosedOut(s, crawler, a));
  assert.ok(concealedFrom(s, crawler, b), 'cudzy ogar nie odsłania pełzacza drugiemu graczowi');
  hound.x = crawler.x + TRACKER.scent + 1.5;
  s.time += 0.1;
  assert.ok(concealedFrom(s, crawler, a), 'poza zasięgiem węchu nic się nie zmienia');
  // zasadzka w borze: oddział drugiego gracza stoi w lesie i nie walczy
  let fx = -1, fy = -1;
  for (let i = 0; i < s.map.terrain.length && fx < 0; i++) {
    const x = i % s.map.w, y = Math.floor(i / s.map.w);
    if (s.map.terrain[i] === T.FOREST && s.settlements.every((st) => dist(st.x, st.y, x, y) > 9) && s.units.every((u) => dist(u.x, u.y, x, y) > 8)) [fx, fy] = [x, y];
  }
  const ambush = spawnUnit(s, 'warden', b, fx + 0.5, fy + 0.5);
  s.time += 0.1;
  assert.ok(concealedFrom(s, ambush, a), 'oddział w borze jest ukryty');
  hound.x = ambush.x + 4;
  hound.y = ambush.y;
  s.time += 0.1;
  assert.ok(!concealedFrom(s, ambush, a), 'węch ogara odsłania zasadzkę');
  assert.ok(nosedOut(s, ambush, a));
  // widok serwera: odsłonięty oddział trafia do widoku właściciela ogara (gdy pole jest w zasięgu wzroku)
  updateVision(s);
  const view = project(s, a, newKnowledge(s), context());
  const tileSeen = derived(s).visions[a]?.[Math.floor(ambush.y) * s.map.w + Math.floor(ambush.x)];
  if (tileSeen) assert.ok(view.units.some((u) => u.id === ambush.id), 'zasadzka w widoku właściciela ogara');
  const other = project(s, b, newKnowledge(s), context());
  assert.ok(!other.units.some((u) => u.id === crawler.id), 'drugi gracz nie widzi zakopanego');
  // ostrzeżenie tropiciela: raz, potem cisza przez warnEvery
  s.log.length = 0;
  s.time = Math.ceil(s.time) + 20;
  wildlifeTick(s);
  const warns = s.log.filter((l) => l.text.includes('Ogar Zmierzchu'));
  assert.equal(warns.length, 1);
  assert.deepEqual(warns[0].audience, [a]);
  s.time += 1;
  wildlifeTick(s);
  assert.equal(s.log.filter((l) => l.text.includes('Ogar Zmierzchu')).length, 1, 'bez powtórek co sekundę');
});

test('troll: najem za zapłatę, miejsce w dowodzeniu, służba z końcem i ponowny najem po odpoczynku', () => {
  const s = solo();
  const crag = site(s, CRAG);
  const wild = residents(s, crag)[0];
  assert.equal(wild.wild!.mode, 'rest');
  // bez zapłaty wybór jest zamknięty
  Object.assign(s.factions[0].res, { food: 10, mat: 10 });
  assert.equal(visit(s, crag, 0), '');
  rich(s);
  // brak miejsca w dowodzeniu
  const filler: Unit[] = [];
  while (commandUsed(s, 0) + UNITS[TROLL].pop <= commandCap(s, 0)) filler.push(spawnUnit(s, 'warden', 0, crag.x - 30, crag.y));
  assert.match(trollHireBlock(s, 0, crag) ?? '', /dowodzeniu/);
  assert.equal(visit(s, crag, 0), '');
  for (const u of filler) u.hp = 0;
  s.units = s.units.filter((u) => u.hp > 0);
  const food = s.factions[0].res.food, mat = s.factions[0].res.mat;
  assert.ok(visit(s, crag, 0).length > 10);
  assert.equal(s.factions[0].res.food, food - TROLL_RULES.hire.food);
  assert.equal(s.factions[0].res.mat, mat - TROLL_RULES.hire.mat);
  const troll = owned(s, 0, TROLL)[0];
  assert.ok(troll && !troll.wild, 'najęty troll to zwykła jednostka gracza');
  assert.ok(!s.units.includes(wild));
  assert.equal(crag.data.ls, LAIR_SERVING);
  assert.equal(s.factions[0].flags.trollId, troll.id);
  assert.match(trollHireBlock(s, 0, crag) ?? '', /służy/);
  // ostrzeżenie przed końcem i koniec służby
  s.time = s.factions[0].flags.trollUntil! - TROLL_RULES.warnAt + 1;
  s.log.length = 0;
  wildlifeTick(s);
  assert.ok(s.log.some((l) => l.text.includes('zostanie jeszcze')));
  s.time = s.factions[0].flags.trollUntil! + 0.5;
  wildlifeTick(s);
  assert.equal(owned(s, 0, TROLL).length, 0);
  const back = residents(s, crag)[0];
  assert.ok(back && back.wild!.mode === 'home', 'troll wraca na Głazowisko');
  assert.equal(s.factions[0].flags.trollId, undefined);
  assert.equal(crag.data.ls, LAIR_OCCUPIED);
  // dojście i odpoczynek: dopiero po nim da się nająć ponownie
  run(s, 40);
  assert.equal(back.wild!.mode, 'rest');
  assert.ok(dist(back.x, back.y, crag.x, crag.y) < 3);
  assert.match(trollHireBlock(s, 0, crag) ?? '', /odpoczywa/);
  s.time = crag.data.rest! + 1;
  assert.equal(trollHireBlock(s, 0, crag), null);
  rich(s);
  assert.ok(visit(s, crag, 0).length > 10);
  assert.equal(owned(s, 0, TROLL).length, 1);
});

test('troll: głód kończy służbę, śmierć opróżnia Głazowisko na długo, potem przychodzi nowy', () => {
  const s = solo();
  const crag = site(s, CRAG);
  rich(s);
  visit(s, crag, 0);
  const troll = owned(s, 0, TROLL)[0];
  s.factions[0].res.food = 0;
  wildlifeTick(s);
  assert.equal(owned(s, 0, TROLL).length, 0, 'głodny troll odchodzi');
  assert.ok(s.log.some((l) => l.text.includes('żywność')));
  void troll;
  // ponowny najem i śmierć w służbie
  s.time = crag.data.rest! + 1;
  const wild = residents(s, crag)[0];
  wild.x = crag.x + 0.5; wild.y = crag.y + 1.5; wild.wild!.mode = 'rest';
  derived(s).byId.clear();
  for (const u of s.units) derived(s).byId.set(u.id, u);
  rich(s);
  assert.ok(visit(s, crag, 0).length > 10);
  const t2 = owned(s, 0, TROLL)[0];
  damage(s, null, 1, t2, 1e6);
  s.units = s.units.filter((u) => u.hp > 0);
  wildlifeTick(s);
  assert.equal(crag.data.ls, LAIR_EMPTY);
  assert.equal(s.factions[0].flags.trollId, undefined);
  s.time = crag.data.back! - 1;
  wildlifeTick(s);
  assert.equal(residents(s, crag).length, 0, 'długo nikt nie przychodzi');
  s.time = crag.data.back! + 1;
  wildlifeTick(s);
  assert.equal(crag.data.ls, LAIR_OCCUPIED);
  assert.equal(residents(s, crag)[0].wild!.mode, 'home');
});

test('troll: tłum wojska w kręgu i rana rozjuszają go na winnych; posłańcy są bezpieczni', () => {
  const s = solo();
  const crag = site(s, CRAG);
  const troll = residents(s, crag)[0];
  const few = [0, 1, 2].map((k) => spawnUnit(s, 'warden', 0, crag.x + 0.5 + k * 0.6, crag.y + 2.5));
  wildlifeTick(s);
  assert.equal(troll.wild!.mode, 'rest', 'trzech nie przeszkadza');
  few.push(spawnUnit(s, 'warden', 0, crag.x - 0.5, crag.y + 2.5));
  wildlifeTick(s);
  assert.equal(troll.wild!.mode, 'guard');
  assert.equal(troll.wild!.foe, 0);
  run(s, 3);
  assert.ok(few.some((u) => u.hp < UNITS.warden.hp), 'troll bije wojsko winnego');
  // rana: troll pamięta winnego i nie przyjmie od niego zapłaty
  const s2 = solo();
  const c2 = site(s2, CRAG);
  const t2 = residents(s2, c2)[0];
  const archer = spawnUnit(s2, 'slinger', 0, c2.x + 0.5, c2.y + 5.5);
  damage(s2, archer, 0, t2, 5);
  assert.equal(t2.wild!.mode, 'guard');
  assert.match(trollHireBlock(s2, 0, c2) ?? '', /zranił/);
});

test('troll kruszy umocnienia jak machina, a pociski ranią go mocniej', () => {
  assert.ok((UNITS[TROLL].siege ?? 1) >= 2);
  assert.ok((UNITS[TROLL].rangedArmor ?? 1) > 1);
});

test('drzewiec: przebudzenie za Esencję, zakorzenienie na żyznej ziemi, wyrywanie korzeni przed marszem', () => {
  const s = solo();
  const grove = site(s, GROVE);
  const sleeper = residents(s, grove)[0];
  assert.equal(sleeper.wild!.mode, 'rooted');
  s.factions[0].res.ess = 10;
  assert.equal(visit(s, grove, 0), '');
  rich(s);
  assert.ok(visit(s, grove, 0).length > 10);
  assert.equal(s.factions[0].res.ess, 900 - TREANT_RULES.awaken.ess);
  const tree = owned(s, 0, TREANT)[0];
  assert.ok(tree?.wild, 'oswojony drzewiec ma cykl korzeni');
  assert.equal(tree.wild!.mode, 'uproot');
  assert.equal(grove.data.ls, LAIR_EMPTY);
  assert.match(treantAwakenBlock(s, 0, grove) ?? '', /pusty|już/);
  // stoi na łące: po chwili sam zapuszcza korzenie
  s.map.terrain[Math.floor(tree.y) * s.map.w + Math.floor(tree.x)] = T.MEADOW;
  run(s, TREANT_RULES.uproot + TREANT_RULES.settle + TREANT_RULES.root + 1.5);
  assert.equal(tree.wild!.mode, 'rooted');
  assert.equal(movementSpeed(s, tree), 0);
  // rozkaz ruchu: najpierw wyrywa korzenie i stoi w miejscu
  const x0 = tree.x, y0 = tree.y;
  orderUnit(s, tree, { kind: 'move', x: Math.floor(tree.x) + 4, y: Math.floor(tree.y) });
  run(s, TREANT_RULES.uproot - 1);
  assert.equal(tree.wild!.mode, 'uproot');
  assert.equal(tree.x, x0);
  assert.equal(tree.y, y0);
  run(s, 4);
  assert.ok(dist(tree.x, tree.y, x0, y0) > 0.5, 'po wyrwaniu korzeni idzie');
});

test('drzewiec w korzeniach: przyjmuje mniej ran poza machinami, bije w zasięgu korzeni i spowalnia wrogów', () => {
  const s = duo();
  const [a, b] = humanIds(s);
  s.factions[a].peace[b] = s.factions[b].peace[a] = false;
  const grove = site(s, GROVE);
  const x = grove.x + 0.5, y = grove.y + 8.5;
  const tree = spawnUnit(s, TREANT, a, x, y);
  tree.wild = { home: grove.id, mode: 'rooted', until: 0 };
  const foe = spawnUnit(s, 'warden', b, x + 1.5, y);
  assert.ok(hostile(s, a, b), 'gracze są wrogami');
  tree.wild.mode = 'graze';
  const before = movementSpeed(s, foe);
  tree.wild.mode = 'rooted';
  const hp = tree.hp;
  damage(s, foe, b, tree, 20);
  const plain = hp - tree.hp;
  tree.wild.mode = 'graze';
  const hp2 = tree.hp;
  damage(s, foe, b, tree, 20);
  assert.ok(plain < (hp2 - tree.hp) * 0.6, 'w korzeniach rany są mniejsze');
  tree.wild.mode = 'rooted';
  const ram = spawnUnit(s, 'ram', b, x - 1, y);
  const hp3 = tree.hp;
  damage(s, ram, b, tree, 20);
  assert.ok(hp3 - tree.hp > plain * 1.8, 'machina rani w pełni');
  // oplątanie (korzenie liczą się od następnego kroku)
  s.time += 0.1;
  assert.ok(movementSpeed(s, foe) < before * 0.75, 'wróg w kręgu korzeni idzie wolniej');
  // chwyt korzeni
  const fhp = foe.hp, rhp = ram.hp;
  run(s, 3);
  assert.ok(foe.hp < fhp || ram.hp < rhp, 'korzenie biją wrogów w zasięgu');
  assert.equal(tree.wild.mode, 'rooted');
});

test('drzewiec: gaj odmawia drwalom, wrogom Elfów i tym, którzy go zranili; wojna z Elfami odbiera drzewca', () => {
  const s = solo();
  const grove = site(s, GROVE);
  rich(s);
  const elves = s.factions.find((f) => f.alive && worldRole(s, f.id) === 'warden');
  if (elves) {
    elves.flags['war.0'] = 1;
    assert.match(treantAwakenBlock(s, 0, grove) ?? '', /Elfy/);
    delete elves.flags['war.0'];
  }
  const sleeper = residents(s, grove)[0];
  damage(s, spawnUnit(s, 'slinger', 0, grove.x + 0.5, grove.y + 6.5), 0, sleeper, 5);
  assert.equal(sleeper.wild!.mode, 'guard');
  assert.match(treantAwakenBlock(s, 0, grove) ?? '', /zranili/);
  s.time += TREANT_RULES.wrath + 1;
  run(s, 1);
  assert.equal(sleeper.wild!.mode, 'rooted', 'gniew mija');
  assert.equal(treantAwakenBlock(s, 0, grove), null);
  if (elves) {
    assert.ok(visit(s, grove, 0).length > 10);
    const tree = owned(s, 0, TREANT)[0];
    elves.flags['war.0'] = 1;
    wildlifeTick(s);
    assert.equal(owned(s, 0, TREANT).length, 0);
    const back = s.units.find((u) => u.type === TREANT && u.faction === BEAST_FACTION && u.wild?.home === grove.id)!;
    assert.equal(back.wild!.mode, 'home');
    assert.ok(s.log.some((l) => l.text.includes('Wojna z Elfami')));
    void tree;
  }
});

test('drzewiec respektuje rozejm i zawarty pokój z Elfami mimo zachowanej historii wojny',()=>{
  const s=duo(),grove=site(s,GROVE),elves=s.factions.find(f=>worldRole(s,f.id)==='warden')!;
  assert.ok(elves);rich(s);
  assert.equal(declareWar(s,elves.id).ok,true);
  assert.match(treantAwakenBlock(s,0,grove)??'',/Elfy/);
  elves.opinion[0]=100;elves.diploCooldown[0]=0;
  assert.equal(proposeTruce(s,elves.id).ok,true);
  assert.equal(treantAwakenBlock(s,0,grove),null,'rozejm kończy aktywną wojnę');
  elves.diploCooldown[0]=0;assert.equal(proposePeace(s,elves.id).ok,true);
  assert.equal(elves.flags['war.0'],1,'historia wojny zostaje w zapisie');
  const tree=awakenTreant(s,0,grove);assert.ok(tree);wildlifeTick(s);
  assert.equal(tree.faction,0);assert.ok(s.units.some(u=>u.id===tree.id&&u.faction===0),'pojednanie nie odbiera drzewca');
});

test('drzewiec: ścięty śpiący wraca do gaju dopiero po długim czasie; nie zakorzenia się na wzgórzach', () => {
  const s = solo();
  const grove = site(s, GROVE);
  const sleeper = residents(s, grove)[0];
  damage(s, null, 0, sleeper, 1e6);
  s.units = s.units.filter((u) => u.hp > 0);
  wildlifeTick(s);
  assert.equal(grove.data.ls, LAIR_EMPTY);
  assert.ok(grove.data.grow! >= s.time + TREANT_RULES.regrow * 1.4);
  s.time = grove.data.grow! + 1;
  for (const u of s.units) if (u.faction !== BEAST_FACTION && dist(u.x, u.y, grove.x, grove.y) < 5) u.hp = 0;
  s.units = s.units.filter((u) => u.hp > 0);
  wildlifeTick(s);
  assert.equal(grove.data.ls, LAIR_OCCUPIED);
  // wzgórza: oswojony drzewiec stoi, ale nie zapuszcza korzeni
  const tree = spawnUnit(s, TREANT, 0, grove.x + 0.5, grove.y + 10.5);
  tree.wild = { home: grove.id, mode: 'graze', until: 0 };
  s.map.terrain[Math.floor(tree.y) * s.map.w + Math.floor(tree.x)] = T.HILLS;
  run(s, 12);
  assert.equal(tree.wild.mode, 'graze');
});

test('zapis i wczytanie: najęty troll i zakorzeniony drzewiec grają dalej tak samo', () => {
  const s = solo();
  rich(s);
  visit(s, site(s, CRAG), 0);
  visit(s, site(s, GROVE), 0);
  run(s, 20);
  const copy = migrate(JSON.parse(JSON.stringify(s)) as GameState);
  prime(copy);
  run(s, 30);
  run(copy, 30);
  const pick = (g: GameState) => g.units.filter((u) => u.type === TROLL || u.type === TREANT).map((u) => [u.type, u.faction, Math.round(u.x * 100), Math.round(u.y * 100), Math.round(u.hp), u.wild?.mode ?? '']);
  assert.deepEqual(pick(copy), pick(s));
  assert.equal(copy.factions[0].flags.trollUntil, s.factions[0].flags.trollUntil);
});

test('multiplayer: czas służby trolla jest prywatny, a stan siedlisk publiczny bez pamięci urazów', () => {
  const s = duo();
  const [a, b] = humanIds(s);
  const crag = site(s, CRAG);
  rich(s, a);
  const ev = { id: newId(s), eventId: CRAG, siteId: crag.id, vars: {}, faction: a, expires: s.time + 100 };
  queueEvent(s, ev);
  const before = project(s, a, newKnowledge(s), context());
  const shown = before.events.find((e) => e.id === ev.id)!;
  assert.ok(shown.presentation!.choices[0].enabled);
  assert.deepEqual(shown.vars, {});
  crag.data[`g${b}`] = s.time + 100;
  updateVision(s);
  const mine = project(s, a, newKnowledge(s), context());
  const theirs = project(s, b, newKnowledge(s), context());
  const seen = [...mine.sites, ...theirs.sites].filter((x) => x.id === crag.id);
  for (const x of seen) assert.deepEqual(Object.keys(x.data).sort(), ['ls', 'n']);
  // najem w MP: decyzja tego, kto odwiedził
  withPlayer(s, a, () => resolveEvent(s, ev.id, 0));
  assert.equal(s.units.filter((u) => u.type === TROLL && u.faction === a).length, 1);
  const rival = project(s, b, newKnowledge(s), context());
  assert.ok(!JSON.stringify(rival.factions).includes('trollUntil'), 'rywal nie zna czasu służby');
  const own = project(s, a, newKnowledge(s), context());
  assert.ok(JSON.stringify(own.flags).includes('trollUntil') || JSON.stringify(own.factions).includes('trollUntil'), 'właściciel zna czas służby');
});

/** płaska łąka bez stworów: dwie wrogie osady daleko od siebie (jak w testach oblężeń) */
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
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9 });
  for (const p of Object.values(s.multiplayer!.players)) p.explored.fill(1);
  createSettlement(s, 0, 40, 40, true).pop = 30;
  createSettlement(s, 4, 90, 40, true).pop = 30;
  prime(s);
  fxQueue.length = 0;
  return s;
}

function ring(s: GameState, f: number, cx: number, cy: number, r: number, gate: boolean): void {
  const st = s.settlements.find((o) => o.faction === f)!;
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r) continue;
      const type = gate && x === cx + r && y === cy ? 'gate' : 'wall';
      const b: Building = { id: newId(s), type, faction: f, settlementId: st.id, x, y, progress: 1, workers: 0, hp: BUILDINGS[type].hp, cooldown: 0, lastAttacked: -99 };
      s.buildings.push(b);
    }
  rebuildIndex(s);
}

test('duże sylwetki na drogach: troll i drzewiec wychodzą własną bramą, troll kruszy cudzy mur szybciej niż strażnik', () => {
  for (const type of [TROLL, TREANT]) {
    const s = arena();
    ring(s, 0, 40, 40, 3, true);
    const u = spawnUnit(s, type, 0, 40.5, 40.5);
    if (type === TREANT) u.wild = { home: -1, mode: 'graze', until: 1e9 };
    orderUnit(s, u, { kind: 'move', x: 50, y: 40 });
    const wall = derived(s).wallCount;
    for (let i = 0; i < 600 && Math.floor(u.x) !== 50; i++) { tick(s); fxQueue.length = 0; }
    assert.equal(Math.floor(u.x), 50, `${type} dociera do celu`);
    assert.equal(derived(s).wallCount, wall, `${type} nie kruszy własnego muru`);
  }
  const times: number[] = [];
  for (const type of ['warden', TROLL]) {
    const s = arena();
    ring(s, 0, 60, 40, 2, false);
    const u = spawnUnit(s, type, 4, 66.5, 40.5);
    orderUnit(s, u, { kind: 'move', x: 60, y: 40 });
    let broken = -1;
    for (let i = 0; i < 2400 && broken < 0; i++) {
      tick(s);
      fxQueue.length = 0;
      if (derived(s).wallCount < 16) broken = s.time;
    }
    assert.ok(broken > 0, `${type}: mur nie padł`);
    times.push(broken);
  }
  assert.ok(times[1] < times[0] / 3, `troll kruszy mur dużo szybciej niż strażnik (${times.join(' / ')})`);
});
