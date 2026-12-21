import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILDINGS } from '../src/content/buildings';
import { WORK_TIERS } from '../src/content/works';
import { FACTIONS } from '../src/content/factions';
import { SITES } from '../src/content/sites';
import { TERRAIN } from '../src/content/terrain';
import { UNITS } from '../src/content/units';
import { cmdMove } from '../src/sim/commands';
import { legionGuarded } from '../src/sim/creatures';
import { actContact } from '../src/sim/factions/contacts';
import { saveGame } from '../src/sim/save';
import { showcaseCoverage } from '../src/sim/showcase-coverage';
import { HISTORICAL_UNITS, createShowcase } from '../src/sim/showcase';
import { prime, tick } from '../src/sim/sim';
import { buildingAt, derived, fdef, wallBlock } from '../src/sim/world';
import { editShowcase, showcaseHistory, undoShowcase } from '../src/sim/showcase-edit';
import { createWorld } from '../src/sim/mapgen';
import { gateAxis, WALL_DIRS } from '../src/render/fortificationArt';
import { updateConstructionAndTraining } from '../src/sim/build';

test('showcase covers live catalogs, every civilization and all terrain; exhibits are indexed and have no overlapping buildings',()=>{
  const s=createShowcase();prime(s);
  assert.equal(s.factions[0].flags.sporesong,1,'symbioza jest od razu dostępna do prób w pracowni');
  assert.deepEqual(new Set(s.units.map(u=>u.type)),new Set(Object.keys(UNITS).filter(t=>!HISTORICAL_UNITS.has(t))));
  assert.deepEqual(new Set(s.buildings.map(b=>b.type)),new Set(Object.keys(BUILDINGS)));
  assert.deepEqual(new Set(s.sites.map(site=>site.type)),new Set(Object.keys(SITES)));
  assert.deepEqual(new Set(s.factions.map(f=>f.defId)),new Set(Object.keys(FACTIONS)));
  for(const t of TERRAIN)assert.ok(s.map.terrain.includes(t.id));
  assert.equal(new Set(s.buildings.map(b=>b.x+','+b.y)).size,s.buildings.length);
  assert.equal(new Set(s.showcase!.items.map(i=>i.id)).size,s.showcase!.items.length);
  for(const i of s.showcase!.items){
    assert.ok(i.x>=0&&i.x<s.map.w&&i.y>=0&&i.y<s.map.h);
    if(i.entityId){
      const e=derived(s).byId.get(i.entityId)!;assert.ok(e,i.name);
      const b=s.showcase!.items.find(d=>d.id===i.district)?.bounds;assert.ok(b,`Brak granic obszaru: ${i.name}`);
      assert.ok(e.x>=b.x&&e.x<b.x+b.w&&e.y>=b.y&&e.y<b.y+b.h,`Eksponat poza kadrem swojego obszaru: ${i.name}`);
    }
  }
  assert.ok(derived(s).visible.every(v=>v===1));
  assert.deepEqual(showcaseCoverage(s),[]);
  assert.ok(!s.units.some(u=>u.type==='caravan'));
  assert.ok(!s.factions.some(f=>f.defId==='kin'&&f.race!=='humans'));
  const elves=s.factions.find(f=>f.defId==='elves')!;assert.ok(s.showcase!.items.some(i=>i.id==='elves'));
  assert.ok(s.settlements.some(st=>st.faction===elves.id));
  // hodowla wierzchowców: każdy etap Stajni, pusty i pełny wybieg, rozbudowa w toku i stada w drodze
  for(let tier=1;tier<=3;tier++)assert.ok(s.buildings.some(b=>b.type==='stables'&&(b.tier??1)===tier&&s.showcase!.items.some(i=>i.entityId===b.id&&i.district==='herds')),`Stajnie poziom ${tier}`);
  assert.ok(s.buildings.some(b=>b.type==='stables'&&b.upgrade),'rozbudowa Stajni w toku');
  assert.equal(s.flags.mounts,1);
  assert.equal(s.units.filter(u=>u.type==='herd_drive').length,3);
  assert.ok(s.deliveries!.every(d=>d.cargo!=='mounts'||s.units.some(u=>u.id===d.unitId)),'każde stado w drodze ma dostawę');
  // zakłady osad: każdy rodzaj z rozbudową na każdym poziomie, w tym trwająca rozbudowa
  for(const [type,tiers] of Object.entries(WORK_TIERS))for(let tier=1;tier<=tiers.length+1;tier++)
    assert.ok(s.buildings.some(b=>b.type===type&&(b.tier??1)===tier&&s.showcase!.items.some(i=>i.entityId===b.id&&i.district===(type==='mine'?'mines':'works'))),`${type} poziom ${tier}`);
  assert.ok(s.buildings.some(b=>b.upgrade),'rozbudowa w toku');
  assert.equal(s.flags.works,1);
  // kopalnie i oblężenie z żelazem: każda kopalnia stoi na złożu, Gwarectwo na obu poziomach, wieża miotająca i kamienie w locie
  assert.equal(s.flags.mines,1);
  for(const b of s.buildings.filter(b=>b.type==='mine'))assert.ok(s.deposits!.some(d=>d.x===b.x&&d.y===b.y),'kopalnia na złożu');
  assert.ok(s.buildings.some(b=>b.type==='tower'&&b.tier===2&&s.showcase!.items.some(i=>i.entityId===b.id&&i.district==='siege')),'Wieża Miotająca');
  assert.ok(s.buildings.some(b=>b.type==='tower'&&b.upgrade),'przebudowa wieży w toku');
  assert.ok(s.units.some(u=>u.type==='catapult'&&!u.amberCore)&&s.units.some(u=>u.type==='catapult'&&u.amberCore),'katapulta z rdzeniem i bez');
  assert.equal(s.shells?.length,2);
  assert.equal(legionGuarded(s,s.sites.find(site=>site.type==='legion')!),true);
});

test('all six fortification styles are prebuilt with towers and every gate orientation',()=>{
  const s=createShowcase();prime(s);
  const forts=s.showcase!.items.filter(i=>i.district==='fortifications'&&i.category==='settlement');
  assert.equal(forts.length,6);
  assert.deepEqual(new Set(forts.map(i=>fdef(s,s.settlements.find(st=>st.id===i.entityId)!.faction).style)),new Set(['kin','spore','glass','orc','dwarf','elf']));
  for(const fort of forts){
    const buildings=s.buildings.filter(b=>b.settlementId===fort.entityId);
    assert.ok(buildings.some(b=>b.type==='wall'));assert.ok(buildings.some(b=>b.type==='tower'));
    const axes=new Set(buildings.filter(b=>b.type==='gate').map(b=>{
      let mask=0;WALL_DIRS.forEach(([dx,dy],k)=>{const n=buildingAt(s,b.x+dx,b.y+dy);if(n&&n.faction===b.faction&&BUILDINGS[n.type].wall)mask|=1<<k;});return gateAxis(mask);
    }));
    assert.deepEqual(axes,new Set(['horizontal','vertical','diagonal-down','diagonal-up']));
  }
});

test('free placement has no territory, terrain, research or cost locks and supports all content kinds',()=>{
  const s=createShowcase();prime(s);const res={...s.factions[0].res};s.factions[0].discoveries=[];
  const x=150,y=222,i=y*s.map.w+x;s.map.terrain[i]=0;s.map.elev[i]=.15;s.map.owner[i]=2;
  assert.equal(editShowcase(s,{kind:'building',type:'heart',faction:0,progress:1},x,y),null);
  assert.equal(buildingAt(s,x,y)?.type,'heart');assert.deepEqual(s.factions[0].res,res);
  assert.equal(editShowcase(s,{kind:'building',type:'tower',faction:2,progress:.25},x,y),null);
  assert.equal(buildingAt(s,x,y)?.faction,2);assert.equal(buildingAt(s,x,y)?.progress,.25);
  assert.equal(editShowcase(s,{kind:'unit',type:'leviathan',faction:3},x+2,y),null);
  assert.ok(s.units.some(u=>u.type==='leviathan'&&u.x===x+2.5&&u.y===y+.5));
  assert.equal(editShowcase(s,{kind:'site',type:'clock'},x+4,y),null);
  assert.ok(s.sites.some(site=>site.type==='clock'&&site.x===x+4));
  assert.equal(editShowcase(s,{kind:'settlement',faction:0,level:3,spec:'forge'},x+6,y),null);
  assert.equal(s.settlements.find(st=>st.x===x+6&&st.y===y)?.level,3);
  assert.equal(s.settlements.find(st=>st.x===x+6&&st.y===y)?.spec,'forge');
});

test('a wall stroke is one reversible action; replacement gates refresh pathing and undo/redo restores exact data',()=>{
  const s=createShowcase();prime(s);const before=JSON.stringify(s);
  assert.equal(editShowcase(s,{kind:'building',type:'wall',faction:0,progress:1},140,220,{x:148,y:220}),null);
  assert.equal(showcaseHistory(s).undo,1);
  assert.equal(s.buildings.filter(b=>b.y===220&&b.x>=140&&b.x<=148).length,9);
  assert.equal(editShowcase(s,{kind:'building',type:'gate',faction:0,progress:1},144,220),null);
  assert.equal(wallBlock(s,220*s.map.w+144,0),0);
  const after=JSON.stringify(s);assert.equal(undoShowcase(s),true);assert.equal(buildingAt(s,144,220)?.type,'wall');
  assert.equal(undoShowcase(s),true);assert.equal(JSON.stringify(s),before);
  assert.equal(undoShowcase(s,true),true);assert.equal(undoShowcase(s,true),true);assert.equal(JSON.stringify(s),after);
});

test('terrain strokes and erasing update map/index data and can be undone without damaging catalogs',()=>{
  const s=createShowcase();prime(s);
  assert.equal(editShowcase(s,{kind:'terrain',terrain:6,radius:1},142,221,{x:147,y:221}),null);
  for(let x=141;x<=148;x++)for(let y=220;y<=222;y++)assert.equal(s.map.terrain[y*s.map.w+x],6);
  const fort=s.settlements.find(st=>st.faction===0)!,id=fort.id;
  assert.equal(editShowcase(s,{kind:'erase',radius:0},fort.x,fort.y),null);
  assert.equal(derived(s).byId.has(id),false);assert.equal(s.showcase!.items.some(i=>i.entityId===id),false);
  assert.equal(undoShowcase(s),true);assert.ok(derived(s).byId.has(id));
  assert.equal(new Set(s.buildings.map(b=>b.x+','+b.y)).size,s.buildings.length);
});

test('editor cannot mutate an ordinary game, a network view or a running simulation',()=>{
  const ordinary=createWorld(777),before=JSON.stringify(ordinary);
  assert.ok(editShowcase(ordinary,{kind:'building',type:'tower',faction:0,progress:1},1,1));assert.equal(JSON.stringify(ordinary),before);
  const s=createShowcase();s.showcase!.mode='simulate';assert.ok(editShowcase(s,{kind:'erase',radius:0},16,22));
  s.showcase!.mode='inspect';assert.ok(editShowcase(s,{kind:'building',type:'wall',faction:0,progress:1},1,1,{x:Infinity,y:2}));
  assert.equal(showcaseHistory(s).undo,0);
});

test('testing a victory building never terminates the workshop',()=>{
  const s=createShowcase();prime(s);
  assert.equal(editShowcase(s,{kind:'building',type:'heart',faction:0,progress:.99},160,220),null);
  s.showcase!.mode='simulate';updateConstructionAndTraining(s,100);
  assert.equal(buildingAt(s,160,220)?.progress,1);assert.equal(s.outcome,null);
  const t=s.time;tick(s);assert.ok(s.time>t);
});

test('inspection is deterministic, serializable and frozen even if a caller invokes ticks',()=>{
  const s=createShowcase();assert.deepEqual(s,createShowcase());
  prime(s);const before=JSON.stringify(s);
  for(let i=0;i<1800;i++)tick(s);
  assert.equal(JSON.stringify(s),before);
  assert.deepEqual(JSON.parse(before),s);
});

test('showcase runs real movement, construction and physical deliveries, then resets to the complete collection',()=>{
  const s=createShowcase();prime(s);
  const dwarf=s.factions.find(f=>f.defId==='dwarves')!;
  assert.equal(actContact(s,dwarf.id,'charter'),null);
  assert.equal(actContact(s,dwarf.id,'delivery',s.settlements.find(st=>st.faction===0)!.id),null);
  const courier=s.units.find(u=>u.type==='dwarf_caravan'&&s.deliveries?.some(d=>d.unitId===u.id))!;
  const start={x:courier.x,y:courier.y};
  const scout=s.units.find(u=>u.type==='scout'&&u.faction===0)!;const x=scout.x;
  cmdMove(s,[scout],x+5,scout.y);
  const tower=s.buildings.find(b=>b.progress<1)!;const progress=tower.progress;
  s.showcase!.mode='simulate';
  for(let i=0;i<120;i++)tick(s);
  assert.ok(scout.x>x+1);assert.ok(tower.progress>progress);
  assert.ok(Math.hypot(courier.x-start.x,courier.y-start.y)>1);
  assert.equal(s.events.length,0);assert.equal(s.outcome,null);
  assert.ok(derived(s).visible.every(v=>v===1));
  const reset=createShowcase();assert.equal(reset.time,0);assert.equal(reset.showcase!.mode,'inspect');
  assert.deepEqual(new Set(reset.units.map(u=>u.type)),new Set(Object.keys(UNITS).filter(t=>!HISTORICAL_UNITS.has(t))));
});

test('showcase cannot write manual saves or autosave slots',()=>{
  let writes=0;
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{setItem(){writes++;}}});
  try{const s=createShowcase();for(const slot of ['auto','1','2','3'] as const)assert.equal(saveGame(s,slot),false);assert.equal(writes,0);}
  finally{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else Reflect.deleteProperty(globalThis,'localStorage');}
});
