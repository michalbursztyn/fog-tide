import assert from 'node:assert/strict';
import test from 'node:test';
import { createMatch, defaultSetup, seedFrom } from '../src/sim/setup';
import { createShowcaseWorld, indexShowcaseWorld } from '../src/sim/showcase-world';
import { createShowcase } from '../src/sim/showcase';
import { showcaseCoverage } from '../src/sim/showcase-coverage';
import { resetShowcase } from '../src/sim/showcase-session';
import { editShowcase, undoShowcase, showcaseHistory } from '../src/sim/showcase-edit';
import { copyShowcaseBrush } from '../src/sim/showcase-variants';
import { prime, tick } from '../src/sim/sim';
import { derived } from '../src/sim/world';
import { saveGame } from '../src/sim/save';
import { authority } from '../src/sim/realm';
import { AMBER } from '../src/content/supply';
import { myceliumTick } from '../src/sim/factions/mycelium';

for(const seed of [17,777,seedFrom('jesienna kotlina'),4294967295])test(`normal generator parity and exact reset, seed ${seed}`,()=>{
  const setup={...defaultSetup(),size:seed%3,shape:seed%3,start:seed%3,rivals:seed%5,pace:seed%2};
  const ordinary=createMatch(seed,setup),s=createShowcaseWorld(seed,setup),raw=structuredClone(s);delete raw.showcase;
  assert.deepEqual(raw,ordinary,'generator must not change terrain, objects, RNG, resources or rules');
  prime(s);prime(ordinary);assert.equal(authority(s,0),authority(ordinary,0));
  s.showcase!.mode='simulate';for(let n=0;n<100;n++)tick(s);
  assert.ok(derived(s).visible.every(v=>v===1));assert.ok(s.map.explored.every(v=>v===1));
  const reset=resetShowcase(s),expected=createShowcaseWorld(seed,setup);assert.deepEqual(reset,expected);
  assert.equal(seedFrom(String(seed)),seed,'copying the numeric seed must round-trip');
});

test('live catalog follows births, edits, development, deaths; no exhibition navigation',()=>{
  const s=createShowcaseWorld(777);prime(s);
  assert.ok(!s.showcase!.items.some(i=>['workshop','fortifications','archive'].includes(i.id)));
  const before=new Set(s.showcase!.items.map(i=>i.entityId));
  assert.equal(editShowcase(s,{kind:'building',type:'farm',faction:0,progress:1,tier:3},1,1),null);
  const b=s.buildings.find(b=>b.x===1&&b.y===1)!;
  assert.ok(!before.has(b.id));assert.ok(s.showcase!.items.some(i=>i.entityId===b.id&&i.name.includes('Folwark')));
  s.buildings=s.buildings.filter(e=>e.id!==b.id);indexShowcaseWorld(s);
  assert.ok(!s.showcase!.items.some(i=>i.entityId===b.id));
});

test('all editable tiers and exact copied variants survive undo and redo in both modes',()=>{
  for(const s of [createShowcase(),createShowcaseWorld(333)]){
    prime(s);const x=s.map.w-3,y=s.map.h-3;
    for(const type of ['farm','lumber','condenser','stables'])for(const tier of [1,2,3]){
      assert.equal(editShowcase(s,{kind:'building',type,faction:0,progress:.6,tier,variant:type==='stables'?'breeding':'upgrading'},x,y),null);
      const b=s.buildings.find(b=>b.x===x&&b.y===y)!,brush=copyShowcaseBrush(s,b.id)!;
      assert.equal(brush.kind,'building');assert.equal(editShowcase(s,brush,x-1,y),null);
      const copy=s.buildings.find(b=>b.x===x-1&&b.y===y)!;
      assert.equal(copy.tier,tier);assert.equal(copy.progress,.6);assert.deepEqual(copy.pen,b.pen);assert.deepEqual(copy.upgrade,b.upgrade);
      const id=copy.id;assert.ok(undoShowcase(s));assert.ok(!s.buildings.some(b=>b.id===id));assert.ok(undoShowcase(s,true));assert.ok(s.buildings.some(b=>b.id===id));
    }
    assert.ok(showcaseHistory(s).undo<=12);
    assert.ok(editShowcase(s,{kind:'building',type:'stables',faction:0,progress:1,tier:4},x,y));
    assert.equal(editShowcase(s,{kind:'unit',type:'catapult',faction:0,variant:'core'},x,y-1),null);
    const u=s.units.at(-1)!;assert.ok(u.amberCore);assert.equal(editShowcase(s,copyShowcaseBrush(s,u.id)!,x-1,y-1),null);assert.ok(s.units.at(-1)!.amberCore);
    assert.equal(editShowcase(s,{kind:'unit',type:'treant',faction:0,variant:'rooted'},x,y-2),null);assert.equal(s.units.at(-1)!.wild?.mode,'rooted');
  }
});

test('coverage explains missing new levels and communities rather than counting districts',()=>{
  const s=createShowcase();assert.deepEqual(showcaseCoverage(s),[]);
  s.buildings=s.buildings.filter(b=>!(b.type==='stables'&&b.tier===3));
  assert.ok(showcaseCoverage(s).some(n=>n.includes('Dwór Stadniny')));
  const elf=s.factions.find(f=>f.defId==='elves')!;s.units=s.units.filter(u=>u.faction!==elf.id);
  assert.ok(showcaseCoverage(s).some(n=>n.includes('Elfy Starego Boru')));
});

test('a manually placed spore source participates in real faction behavior',()=>{
  const s=createShowcase();prime(s);
  assert.equal(editShowcase(s,{kind:'building',type:'spore_nest',faction:1,progress:1},200,200),null);
  const b=s.buildings.find(b=>b.x===200&&b.y===200)!;
  const before=s.units.length;s.time=90;myceliumTick(s);
  assert.ok(s.units.length>before);
  assert.ok(s.units.some(u=>u.faction===1&&Math.hypot(u.x-b.x,u.y-b.y)<4));
});

test('archive is optional and isolated, and both variants refuse every save slot',()=>{
  const current=createShowcase(),archive=createShowcase(true);
  assert.ok(!current.showcase!.items.some(i=>i.id==='archive'));assert.ok(archive.showcase!.items.some(i=>i.id==='archive'));
  assert.ok(archive.units.some(u=>u.type==='caravan'));assert.equal(archive.flags.retiredCaravans,1);
  assert.deepEqual(resetShowcase(archive),archive);
  for(const s of [current,archive,createShowcaseWorld(42)])for(const slot of ['auto','1','2','3'] as const)assert.equal(saveGame(s,slot),false);
  assert.equal(AMBER.capacity,6);
});
