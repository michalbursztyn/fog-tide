import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { factionRelation } from '../src/sim/factions/relations';
import { PACT_KEYS } from '../src/sim/factions/roles';

test('relacje: współdzielone klucze nie zapamiętują wyniku ani umów innego świata',()=>{
  const a=createWorld(777,.85,{names:['A','B'],aiCount:0}),b=createWorld(778,.85,{names:['A','B'],aiCount:0});
  const left=0,right=4;
  for(const s of [a,b]){s.time=100;delete s.factions[left].peace[right];delete s.factions[right].peace[left];}
  assert.equal(factionRelation(a,left,right),'war');
  for(const prefix of PACT_KEYS){
    a.factions[left].flags[prefix+right]=101;
    assert.equal(factionRelation(a,left,right),'alliance');assert.equal(factionRelation(a,right,left),'alliance');
    assert.equal(factionRelation(b,left,right),'war');
    a.factions[left].flags[prefix+right]=100;
    assert.equal(factionRelation(a,left,right),'war','umowa wygasa na granicy bez zmiany czasu');
  }
  a.factions[right].truce[left]=101;assert.equal(factionRelation(a,left,right),'truce');
  a.factions[left].peace[right]=true;assert.equal(factionRelation(a,left,right),'peace');
  delete a.factions[left].peace[right];a.factions[right].truce[left]=100;
  assert.equal(factionRelation(a,left,right),'war');
});
