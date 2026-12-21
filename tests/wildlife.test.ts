import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { dist, fxQueue, newId } from '../src/sim/world';
import { spawnUnit } from '../src/sim/build';
import { damage } from '../src/sim/units';
import { queueEvent, resolveEvent } from '../src/sim/events';
import { guarded } from '../src/sim/resonance';
import { escortable } from '../src/sim/creatures';
import { migrate } from '../src/sim/save';
import { updateVision } from '../src/sim/vision';
import { leviathanHurt, leviathanShare, leviathanTick, LEVIATHAN_REWARD } from '../src/sim/leviathan';
import { newKnowledge, project } from '../server/view';
import { BEAST_FACTION } from '../src/content/factions';
import { UNITS } from '../src/content/units';
import { AUROCHS_RULES, HERD, PACK, SHARE_MIN, SNARE_RULES } from '../src/content/wildlife';
import { AMBER, AUROCHS, CRAWLER, DEN, HOUND, isLair, LAIR_BROKEN, LAIR_EMPTY, LAIR_OCCUPIED, LAIR_TYPES, PACK_MOTHER, PALEHORN, PASTURE, SNARE, STRIDER, wildlifeTick } from '../src/sim/wildlife/index';
import type { GameState, Site, Unit } from '../src/sim/types';

const solo = () => { const s = createWorld(777, .85); prime(s); fxQueue.length = 0; return s; };
const duo = () => { const s = createWorld(777, .85, { names: ['Ala', 'Bartek'], aiCount: 2 }); prime(s); fxQueue.length = 0; return s; };
const lair = (s: GameState, type: string, pick = (_x: Site) => true) => s.sites.find((x) => x.type === type && pick(x))!;
const residents = (s: GameState, site: Site) => s.units.filter((u) => u.hp > 0 && u.wild?.home === site.id && u.faction === BEAST_FACTION);
const kill = (s: GameState, u: Unit, f: number) => damage(s, null, f, u, 1e6);
const capital = (s: GameState, f: number) => s.settlements.find((st) => st.faction === f && st.isCapital)!;
/** sekundy gry; w grze jednoosobowej zdarzenia wstrzymują czas, więc je odkładamy */
function run(s: GameState, sec: number): void {
  for (let k = 0; k < sec * 10; k++) {
    if (!s.multiplayer) s.events.length = 0;
    tick(s);
  }
  fxQueue.length = 0;
}
const context = () => ({ offers: [], nextOffer: 1 });

test('nowy świat: legowiska czterech rodzajów, mieszkańcy w domu i własny zestaw dla każdego człowieka', () => {
  for (const seed of [11, 777, 4242]) {
    const s = createWorld(seed, .85, { names: ['Ala', 'Bartek'], aiCount: 2 });
    assert.equal(s.flags.wildlife, 1, `${seed}`);
    const lairs = s.sites.filter(isLair);
    for (const type of LAIR_TYPES) assert.ok(lairs.some((x) => x.type === type), `${seed}/${type}`);
    for (const site of lairs) {
      const list = residents(s, site);
      assert.ok(list.length > 0, `${seed}/${site.type} bez mieszkańców`);
      assert.equal(site.data.n, list.length);
      assert.equal(site.data.ls, LAIR_OCCUPIED);
      for (const st of s.settlements) assert.ok(dist(st.x, st.y, site.x, site.y) >= 10, `${seed}/${site.type} za blisko osady`);
    }
    // pastwisko, nora i gniazdo bliżej własnej stolicy niż stolicy rywala, u każdego z ludzi
    const caps = s.multiplayer!.humans.map((f) => capital(s, f));
    for (let i = 0; i < caps.length; i++)
      for (const type of [PASTURE, DEN, AMBER]) {
        const own = lairs.filter((x) => x.type === type && !x.data.mother && caps.every((c, j) => j === i || dist(caps[i].x, caps[i].y, x.x, x.y) < dist(c.x, c.y, x.x, x.y)));
        assert.ok(own.length, `${seed}: brak ${type} u gracza ${i}`);
      }
    // jedna Stara Wadera i jeden Omszały Tur na świat, sidła na szkle
    assert.equal(s.units.filter((u) => u.type === PACK_MOTHER).length, 1, `${seed}`);
    assert.equal(s.units.filter((u) => u.type === AUROCHS).length, 1, `${seed}`);
    assert.equal(lairs.filter((x) => x.type === SNARE).length, 1, `${seed}`);
  }
  const s = solo();
  assert.equal(s.flags.wildlife, 1);
  for (const type of LAIR_TYPES) assert.ok(s.sites.some((x) => x.type === type), `solo/${type}`);
});

test('stary zapis bez życia między osadami gra po staremu', () => {
  const s = solo();
  // zapis sprzed aktualizacji: bez legowisk, dzikich stworzeń i flagi świata
  s.sites = s.sites.filter((x) => !isLair(x));
  s.units = s.units.filter((u) => !u.wild);
  delete s.flags.wildlife;
  delete s.flags.wildSeed;
  const old = migrate(JSON.parse(JSON.stringify(s)) as GameState);
  prime(old);
  run(old, 60);
  assert.equal(old.flags.wildlife, undefined);
  assert.ok(!old.units.some((u) => u.wild));
  assert.ok(!old.sites.some(isLair));
  // Lewiatan: łup za ostatni cios, jak dotąd
  const st = capital(old, 0);
  const lv = spawnUnit(old, 'leviathan', BEAST_FACTION, st.x + 6.5, st.y + 0.5);
  damage(old, null, 1, lv, UNITS.leviathan.hp * 0.8);
  const ess = old.factions[0].res.ess;
  kill(old, lv, 0);
  assert.equal(old.factions[0].res.ess, ess + LEVIATHAN_REWARD);
  assert.ok(old.factions[0].discoveries.includes('scale'));
});

test('zapis i wczytanie: stan stworzeń i legowisk przetrwa JSON, a dalsza gra idzie tak samo', () => {
  const s = solo();
  run(s, 40);
  const copy = migrate(JSON.parse(JSON.stringify(s)) as GameState);
  prime(copy);
  assert.equal(copy.flags.wildlife, 1);
  assert.equal(copy.flags.wildSeed, s.flags.wildSeed);
  const wild = (x: GameState) => x.units.filter((u) => u.wild).map((u) => ({ id: u.id, type: u.type, wild: u.wild }));
  assert.deepEqual(wild(copy), wild(s));
  run(s, 30);
  run(copy, 30);
  const sum = (x: GameState) => JSON.stringify([wild(x), x.units.filter((u) => u.wild).map((u) => [Math.round(u.x * 100), Math.round(u.y * 100), Math.round(u.hp)]), x.sites.filter(isLair).map((y) => y.data)]);
  assert.equal(sum(copy), sum(s));
});

test('stado: uzbrojony oddział płoszy bladorogi, długa ucieczka męczy, a odpoczynek przywraca siły', () => {
  const s = solo();
  // bez łowów sfory w tym czasie: sprawdzamy samo stado
  for (const den of s.sites.filter((x) => x.type === DEN)) den.data.hunt = 1e9;
  const site = lair(s, PASTURE);
  const horn = residents(s, site)[0];
  const x0 = horn.x, y0 = horn.y;
  const w = spawnUnit(s, 'warden', 0, horn.x + 2, horn.y);
  w.stance = 'defensive';
  run(s, 1.5);
  assert.equal(horn.wild!.mode, 'flee');
  assert.ok(dist(horn.x, horn.y, w.x, w.y) > 2, 'bladoróg odbiega od strażnika');
  assert.ok(escortable(horn) === false, 'stada się nie eskortuje, prawy klik to polowanie');
  // pościg: strażnik biegnie za stadem, bladoróg słabnie
  for (let k = 0; k < 12; k++) {
    w.x = horn.x + 1.5; w.y = horn.y;
    run(s, 1);
  }
  assert.ok((horn.wild!.tire ?? 0) > HERD.stamina, `zmęczenie ${horn.wild!.tire}`);
  w.hp = 0;
  run(s, 60);
  assert.ok((horn.wild!.tire ?? 0) < HERD.stamina, 'po odpoczynku bladoróg odzyskuje siły');
  assert.ok(dist(horn.x, horn.y, site.x, site.y) < dist(x0, y0, site.x, site.y) + HERD.pastureR + 4, 'stado wraca na pastwisko');
});

test('sfora: łowy na bladorogi z własnej nory kończą się zdobyczą', () => {
  const s = solo();
  const den = lair(s, DEN, (x) => !x.data.mother);
  const pack = residents(s, den);
  const herd = s.units.filter((u) => u.type === PALEHORN && u.hp > 0 && dist(u.x, u.y, den.x, den.y) <= PACK.huntR);
  assert.ok(herd.length, 'w zasięgu łowów jest stado');
  den.data.hunt = s.time;
  run(s, 2);
  assert.ok(pack.every((u) => u.wild!.mode === 'hunt'), 'sfora wyszła na łowy');
  const prey = s.units.find((u) => u.id === pack[0].wild!.prey)!;
  assert.equal(prey.type, PALEHORN);
  run(s, 45);
  assert.ok(prey.hp <= 0, 'obława dopada bladoroga');
  run(s, 40);
  assert.ok(pack.every((u) => u.hp <= 0 || u.wild!.mode !== 'hunt'), 'sfora wraca do nory');
});

test('nora: pusta po walce, przejęta daje oswojone ogary, porzucona zasiedla się na nowo', () => {
  const s = solo();
  const den = lair(s, DEN, (x) => !x.data.mother);
  assert.ok(guarded(s, den), 'zamieszkanej nory nie da się objąć');
  for (const u of residents(s, den)) kill(s, u, 0);
  wildlifeTick(s);
  assert.equal(den.data.ls, LAIR_EMPTY);
  assert.ok(!guarded(s, den));
  // Psiarnia: najpierw zapowiedź, potem pierwszy ogar w barwach gracza
  den.hold = { f: 0, p: 1, held: true, by: -1, quiet: false };
  wildlifeTick(s);
  assert.ok(s.log.some((l) => l.text.includes('Szczenięta')));
  s.time += 31;
  wildlifeTick(s);
  const pups = s.units.filter((u) => u.type === HOUND && u.faction === 0 && u.hp > 0);
  assert.equal(pups.length, 1);
  assert.ok(dist(pups[0].x, pups[0].y, den.x, den.y) <= 3.5);
  assert.ok(!pups[0].wild, 'oswojony ogar to zwykła jednostka gracza');
  // trzymana nora nie zasiedla się, nawet po długim czasie
  s.time += PACK.back + 10;
  wildlifeTick(s);
  assert.equal(den.data.ls, LAIR_EMPTY);
  // porzucona i bez ludzi w pobliżu: wraca sfora
  delete den.hold;
  for (const u of s.units) if (u.faction === 0 && u.type === HOUND) u.hp = 0;
  s.units = s.units.filter((u) => u.hp > 0);
  wildlifeTick(s);
  s.time += PACK.back + 1;
  wildlifeTick(s);
  assert.equal(den.data.ls, LAIR_OCCUPIED);
  const back = residents(s, den);
  assert.equal(back.filter((u) => u.type === HOUND).length, PACK.size);
  assert.ok(back.every((u) => u.wild!.mode === 'home'), 'nowa sfora nadchodzi z okolicy');
});

test('gniazdo: zakopane pełzacze budzą się razem, gdy obcy wejdzie w krąg', () => {
  const s = solo();
  const nest = lair(s, AMBER);
  const list = residents(s, nest);
  assert.ok(list.every((u) => u.type === CRAWLER && u.wild!.mode === 'buried'));
  spawnUnit(s, 'warden', 0, nest.x + 0.5, nest.y + 1.5);
  run(s, 2);
  assert.ok(list.every((u) => u.wild!.mode !== 'buried'), 'całe gniazdo wychodzi spod żwiru');
});

test('Omszały Tur: rozjuszenie na winnego i łup według udziału w ranach', () => {
  const s = solo();
  const tur = s.units.find((u) => u.type === AUROCHS)!;
  assert.equal(tur.wild!.mode, 'graze');
  assert.ok(escortable(tur) === false);
  const hp = UNITS[AUROCHS].hp;
  const before = tur.hp;
  damage(s, null, 0, tur, 10);
  const m = (before - tur.hp) / 10;
  assert.equal(tur.wild!.mode, 'rage');
  assert.equal(tur.wild!.foe, 0);
  assert.ok(s.log.some((l) => l.text.includes('rozjuszony') && l.audience?.includes(0)));
  damage(s, null, 0, tur, (hp * 0.6 - 10) / m);
  damage(s, null, 1, tur, (hp * 0.3) / m);
  assert.equal(tur.wild!.foe, 1, 'szarża zwraca się ku ostatniemu, kto go zranił');
  const res = s.factions.map((f) => ({ ...f.res }));
  kill(s, tur, 2);
  const hits = tur.wild!.hits!;
  const total = Object.values(hits).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - hp) < 0.01, 'dobicie liczy się tylko do zera');
  assert.ok(hits[2] / total < SHARE_MIN);
  const sum = hits[0] + hits[1];
  assert.equal(s.factions[0].res.food - res[0].food, Math.round(AUROCHS_RULES.reward.food * hits[0] / sum));
  assert.equal(s.factions[1].res.mat - res[1].mat, Math.round(AUROCHS_RULES.reward.mat * hits[1] / sum));
  assert.equal(s.factions[2].res.food, res[2].food, 'ostatni cios bez udziału nic nie daje');
  assert.ok(s.flags.aurochsNext! >= s.time + AUROCHS_RULES.respawn - 1);
  s.units = s.units.filter((u) => u.hp > 0);
  s.time = s.flags.aurochsNext!;
  wildlifeTick(s);
  assert.equal(s.units.filter((u) => u.type === AUROCHS && u.hp > 0).length, 1, 'Tur wraca po długim czasie');
});

test('Szklane Sidła: strzeżone nie pozwalają uwolnić Szczudlarza, potem uwolnienie albo rogi', () => {
  for (const choice of [0, 1]) {
    const s = solo();
    const site = lair(s, SNARE);
    const ev = { id: newId(s), eventId: SNARE, siteId: site.id, vars: {} };
    queueEvent(s, ev);
    assert.equal(resolveEvent(s, ev.id, choice), '', 'póki żyją Odłamniki, wybór jest zamknięty');
    for (const u of residents(s, site)) kill(s, u, 0);
    wildlifeTick(s);
    assert.equal(site.data.cleared, 1);
    const ess = s.factions[0].res.ess;
    assert.ok(resolveEvent(s, ev.id, choice).length > 10);
    assert.equal(site.data.ls, LAIR_BROKEN);
    assert.ok(site.visited);
    if (choice === 0) {
      const st = s.units.find((u) => u.type === STRIDER && u.faction === 0);
      assert.ok(st && dist(st.x, st.y, site.x, site.y) < 5, 'Szczudlarz dołącza do gracza');
    } else assert.equal(s.factions[0].res.ess, ess + SNARE_RULES.essence);
  }
});

test('multiplayer: zakopani są niewidoczni, a stan legowisk i łowów zostaje na serwerze', () => {
  const s = duo();
  const nest = lair(s, AMBER);
  const den = lair(s, DEN, (x) => !!x.data.mother);
  for (const site of [nest, den]) spawnUnit(s, 'scout', 4, site.x + 0.5, site.y + 6.5).stance = 'defensive';
  den.data.hunt = 123;
  den.data.back = 456;
  const tur = s.units.find((u) => u.type === AUROCHS)!;
  tur.wild!.hits = { 0: 50 };
  updateVision(s);
  const view = project(s, 4, newKnowledge(s), context());
  const crawlers = residents(s, nest).map((u) => u.id);
  assert.ok(!view.units.some((u) => crawlers.includes(u.id)), 'zakopane pełzacze nie trafiają do widoku');
  const seenNest = view.sites.find((x) => x.id === nest.id)!;
  assert.deepEqual(seenNest.data, { ls: LAIR_OCCUPIED, n: 1 }, 'gniazdo nie zdradza liczby pełzaczy');
  const seenDen = view.sites.find((x) => x.id === den.id)!;
  assert.deepEqual(seenDen.data, { ls: LAIR_OCCUPIED, n: residents(s, den).length, mother: 1 });
  for (const u of view.units.filter((x) => x.wild)) {
    assert.equal(u.wild!.until, 0);
    assert.equal(u.wild!.prey, undefined);
    assert.equal(u.wild!.hits, undefined);
  }
  assert.equal(view.flags.wildlife, 1);
});

test('Lewiatan: zapowiedź wskazuje brzeg, fazy walki i łup według udziału w ranach', () => {
  const s = duo();
  s.time = 1000;
  s.tide.cycle = 6;
  s.tide.peaks = [0.38, 0.52, 0.4, 0.4];
  s.tide.clock = 6 * 150 + 0.85 * 150;
  leviathanTick(s);
  assert.ok(s.flags.levOmenX !== undefined);
  for (const f of [0, 4]) assert.ok(s.log.some((l) => l.text.includes('od twojej stolicy') && l.audience?.length === 1 && l.audience[0] === f), `zapowiedź dla ${f}`);
  updateVision(s);
  assert.equal(project(s, 4, newKnowledge(s), context()).flags.levOmenX, s.flags.levOmenX);
  // wynurzenie dokładnie przy zapowiedzianym brzegu
  const ox = s.flags.levOmenX!, oy = s.flags.levOmenY!;
  s.tide.cycle = 7;
  s.tide.peaks = [0.52, 0.4, 0.4, 0.4];
  s.tide.clock = 7 * 150 + 0.4 * 150;
  leviathanTick(s);
  const lv = s.units.find((u) => u.type === 'leviathan' && u.hp > 0)!;
  assert.ok(lv);
  assert.equal(Math.floor(lv.x), ox);
  assert.equal(Math.floor(lv.y), oy);
  assert.equal(s.flags.levOmenX, undefined);
  // fazy: ryk przy połowie zdrowia, odwrót przy ćwierci
  const hp = UNITS.leviathan.hp;
  const beasts = () => s.units.filter((u) => u.type === 'mistbeast' && u.hp > 0).length;
  const b0 = beasts();
  // teren osłabia ciosy jednakowo dla wszystkich: mnożnik z próbnego ciosu
  const h0 = lv.hp;
  damage(s, null, 0, lv, 10);
  const m = (h0 - lv.hp) / 10;
  damage(s, null, 0, lv, (hp * 0.55 - 10) / m);
  leviathanTick(s);
  assert.equal(s.flags.levPhase, 1);
  assert.ok(beasts() > b0, 'ryk przywołuje Mgławce');
  damage(s, null, 4, lv, (hp * 0.25) / m);
  leviathanTick(s);
  assert.equal(s.flags.levPhase, 2);
  assert.equal(lv.order?.kind, 'move', 'ranny zawraca ku głębi');
  const share0 = leviathanShare(s, 0), share4 = leviathanShare(s, 4);
  assert.ok(share0 > share4 && Math.abs(share0 + share4 - 1) < 1e-9);
  updateVision(s);
  assert.equal(project(s, 4, newKnowledge(s), context()).flags.levShare, Math.round(share4 * 100));
  // dobicie: Łuska dla największego udziału, Esencja według ran
  const ess0 = s.factions[0].res.ess, ess4 = s.factions[4].res.ess;
  kill(s, lv, 4);
  assert.ok(s.factions[0].discoveries.includes('scale'));
  assert.ok(!s.factions[4].discoveries.includes('scale'));
  const got0 = s.factions[0].res.ess - ess0, got4 = s.factions[4].res.ess - ess4;
  assert.ok(got0 > got4 && got4 > 0, `${got0}/${got4}`);
  assert.ok(Math.abs(got0 + got4 - LEVIATHAN_REWARD) <= 1);
  assert.equal(s.flags.levHit0, undefined, 'rany czyszczone po walce');
});

test('Lewiatan: ranny, który dotrze do brzegu, ucieka bez łupu', () => {
  const s = duo();
  const st = capital(s, 0);
  const lv = spawnUnit(s, 'leviathan', BEAST_FACTION, st.x + 6.5, st.y + 0.5);
  s.flags.leviathanX = Math.floor(lv.x);
  s.flags.leviathanY = Math.floor(lv.y);
  s.flags.levPhase = 1;
  lv.hp = UNITS.leviathan.hp * 0.2;
  leviathanHurt(s, 0, UNITS.leviathan.hp * 0.8);
  const ess = s.factions[0].res.ess;
  leviathanTick(s);
  assert.equal(s.flags.levPhase, 2);
  assert.ok(lv.hp > 0, 'przy brzegu zostaje chwila na dobicie');
  s.time += 11;
  leviathanTick(s);
  assert.equal(lv.hp, 0);
  assert.equal(s.factions[0].res.ess, ess);
  assert.ok(!s.factions[0].discoveries.includes('scale'));
  assert.ok(!s.sites.some((x) => x.type === 'carcass'), 'uciekł, więc nie ma truchła');
  assert.equal(s.flags.levHit0, undefined);
});
