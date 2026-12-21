import test from 'node:test';
import assert from 'node:assert/strict';
import { gateAxis, visibleWallMask, wallArms } from '../src/render/fortificationArt';

test('bramy podążają za prostymi i ukośnymi murami w obu kierunkach', () => {
  for (const [mask,axis] of [[10,'horizontal'],[5,'vertical'],[160,'diagonal-down'],[80,'diagonal-up']] as const) {
    assert.equal(gateAxis(mask),axis);
    for (let bit=0;bit<8;bit++) if (mask & (1<<bit)) assert.equal(gateAxis(1<<bit),axis, 'także nieukończony odcinek z jednym sąsiadem');
  }
});

test('bramy uwzględniają wieże, a naroża nie tworzą fałszywej przekątnej', () => {
  assert.equal(gateAxis(0,5),'vertical');
  assert.equal(gateAxis(0,10),'horizontal');
  assert.equal(gateAxis(1,4),'vertical');
  assert.equal(gateAxis(0,160),'diagonal-down');
  assert.equal(visibleWallMask(0b00010011),0b00000011,'NE usunięte przy N/E');
  assert.equal(visibleWallMask(0b01001100),0b00001100,'SW usunięte przy S/W');
  assert.equal(gateAxis(0),'horizontal','samotna brama zachowuje stały podgląd');
  assert.equal(gateAxis(15),'horizontal','skrzyżowanie ma deterministyczne rozstrzygnięcie');
});

test('geometria murów dochodzi do połowy pola sąsiada i podstawy wieży, także ukośnie', () => {
  const cardinal=wallArms(10);
  assert.deepEqual(cardinal.map((a)=>[a.x*a.length,a.y*a.length]),[[16,0],[-16,0]]);
  const diagonal=wallArms(160);
  for (const arm of diagonal) {
    assert.ok(Math.abs(Math.abs(arm.x*arm.length)-16)<1e-10);
    assert.ok(Math.abs(Math.abs(arm.y*arm.length)-16)<1e-10);
  }
  const towers=wallArms(0,160);
  for (const arm of towers) assert.ok(Math.abs(Math.abs(arm.x*arm.length)-24)<1e-10);
  assert.equal(wallArms(0b00010011).length,2,'naroże ma dwa boki, bez trójkąta');
  assert.deepEqual(wallArms(0),[]);
});
