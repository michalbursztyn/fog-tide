import test from 'node:test';
import assert from 'node:assert/strict';
import { herdsFixture } from '../scripts/herds-fixture';
import { supplyFixture } from '../scripts/supply-fixture';
import { animalCapture, stableBlock } from '../src/ui/herds';
import { amberSourcePanel } from '../src/ui/supply';
import { creatureHome } from '../src/ui/creature-info';
import { wildlifeInfo } from '../src/ui/wildlife-info';
import { exploredFor } from '../src/sim/player';
import { orderExtraction, supplyTick } from '../src/sim/supply';
import { AMBER } from '../src/content/supply';
import { penFor } from '../src/sim/herds-rules';

test('odłów dostępny przy bladorogu prowadzi do prawdziwych Stajni, a brak Stajni wyjaśnia kolejny krok', () => {
  const { s, pasture, stable } = herdsFixture();
  const animal = s.units.find((u) => u.type === 'palehorn')!;
  let html = animalCapture(s, animal);
  assert.match(html, new RegExp(`data-site="${pasture.id}" data-stable="${stable.id}"`));
  assert.match(html, /Nie atakuj stada/);
  assert.match(wildlifeInfo(s, animal)!.instruction, /zabija, nie oswaja/);
  assert.match(stableBlock(s, stable), new RegExp(`data-id="${pasture.id}"`));
  s.buildings = s.buildings.filter((b) => b.type !== 'stables');
  html = animalCapture(s, animal);
  assert.doesNotMatch(html, /data-op="capture"/);
  assert.match(html, /ukończ Stajnie/);
});

test('odłów proponuje Stajnie z miejscem zamiast ukrywać działającą opcję za pełnym wybiegiem', () => {
  const { s, stable, stable2 } = herdsFixture();
  penFor(stable).ready = 2;
  const animal = s.units.find((u) => u.type === 'palehorn')!;
  const html = animalCapture(s, animal);
  assert.ok(html.indexOf(`data-stable="${stable2.id}"`) < html.indexOf(`data-stable="${stable.id}"`));
});

test('nawigacja Stajni i stworzeń nie zdradza nieodkrytego siedliska ani nieaktualnego odwołania', () => {
  const { s, pasture, stable } = herdsFixture();
  const animal = s.units.find((u) => u.type === 'palehorn')!;
  assert.equal(creatureHome(s, animal)?.id, pasture.id);
  exploredFor(s, 0)[pasture.y * s.map.w + pasture.x] = 0;
  assert.equal(creatureHome(s, animal), null);
  assert.equal(animalCapture(s, animal), '');
  assert.doesNotMatch(stableBlock(s, stable), new RegExp(`data-id="${pasture.id}"`));
  exploredFor(s, 0)[pasture.y * s.map.w + pasture.x] = 1;
  s.sites = [];
  assert.equal(creatureHome(s, animal), null);
  assert.equal(animalCapture(s, animal), '');
});

test('bursztyn: panel odróżnia przejęcie, zamówienie, przejazd i faktyczne dostarczenie', () => {
  const { s, site, a } = supplyFixture();
  let html = amberSourcePanel(s, site);
  assert.match(html, /Samo przejęcie nie daje bursztynu/);
  assert.match(html, /Nie zlecono jeszcze wydobycia/);
  assert.equal(s.factions[0].flags.amberStock ?? 0, 0);
  assert.equal(orderExtraction(s, 0, site.id, a.id), null);
  const d = s.deliveries!.at(-1)!;
  html = amberSourcePanel(s, site);
  assert.match(html, /Wydobycie · wóz ruszy za/);
  assert.equal(s.factions[0].flags.amberStock ?? 0, 0);
  s.time = AMBER.extractionTime;
  supplyTick(s);
  assert.equal(d.status, 'travelling');
  assert.match(amberSourcePanel(s, site), /Wóz w drodze · bursztyn jeszcze nie jest w magazynie/);
  const cart = s.units.find((u) => u.id === d.unitId)!;
  cart.x = a.x + 0.5; cart.y = a.y + 0.5;
  supplyTick(s);
  assert.equal(d.status, 'delivered');
  assert.equal(s.factions[0].flags.amberStock, AMBER.batch);
  assert.match(amberSourcePanel(s, site), /Dostarczono do wspólnego magazynu/);
});
