import test from 'node:test';
import assert from 'node:assert/strict';
import {SITES} from '../src/content/sites';
import {createWorld} from '../src/sim/mapgen';
import {findPath} from '../src/sim/path';
import {prime} from '../src/sim/sim';
import {migrate} from '../src/sim/save';
const legacy=(type:string)=>!['wild','contested'].includes(SITES[type].placement);

test('zwykła mapa 107×107 ma rzadkie, deterministyczne starsze miejsca zamiast pełnego katalogu',()=>{
  const seeds=[104729,271828,314159,424242,8675309,1701026,20261022,987654321];
  let total=0;const monoliths=[];
  for(const seed of seeds){
    const s=createWorld(seed,.85,{names:['A','B'],aiCount:5});
    assert.deepEqual([s.map.w,s.map.h],[107,107]);
    const sites=s.sites.filter(t=>legacy(t.type));total+=sites.length;
    assert.ok(sites.length<24,'starszy katalog nie zapełnia nowego świata');
    for(const def of Object.values(SITES).filter(d=>legacy(d.id)&&d.count[1]===1))
      assert.ok(sites.filter(t=>t.type===def.id).length<=1,def.id);
    monoliths.push(sites.some(t=>t.type==='monolith'));
    assert.ok(!sites.some(t=>t.type==='drowned'||t.type==='carcass'),'miejsca zdarzeń nie są dodawane na starcie');
  }
  assert.ok(total/seeds.length>=9&&total/seeds.length<=18,`średnia ${total/seeds.length}`);
  assert.ok(monoliths.includes(true)&&monoliths.includes(false),'rzadki typ bywa obecny i pomijany');
  assert.equal(JSON.stringify(createWorld(314159,.85)),JSON.stringify(createWorld(314159,.85)));
});

test('rzadsze stare miejsca nie odcinają ludzi od nowych łańcuchów i lokacji',()=>{
  for(const seed of [104729,271828,314159,987654321]){
    const s=createWorld(seed,.85,{names:['A','B'],aiCount:5});prime(s);
    const homes=s.settlements.filter(st=>st.isCapital&&s.multiplayer!.humans.includes(st.faction));
    for(const home of homes){
      for(const type of ['pasture','amber_nest']){
        const candidates=s.sites.filter(site=>site.type===type);
        assert.ok(candidates.some(site=>findPath(s,home.x,home.y,site.x,site.y,false,s.map.w*s.map.h*2,home.faction).length>0),`${seed}/${home.faction}/${type}`);
      }
      assert.ok(s.deposits?.some(d=>findPath(s,home.x,home.y,d.x,d.y,false,s.map.w*s.map.h*2,home.faction).length>0),'osiągalna ruda');
    }
    for(const site of s.sites)assert.ok(findPath(s,homes[0].x,homes[0].y,site.x,site.y,false,s.map.w*s.map.h*2,homes[0].faction).length>0,`${seed}/${site.type}`);
  }
});

test('wczytanie nie powiększa starej mapy i nie usuwa jej istniejących lokacji',()=>{
  const s=createWorld(777,.85,undefined,{size:{w:102,h:102}});
  s.sites.push({id:s.nextId++,type:'monolith',x:3,y:3,visited:true,data:{},hp:0});
  const sites=JSON.stringify(s.sites),terrain=JSON.stringify(s.map.terrain),copy=migrate(structuredClone(s));
  assert.deepEqual([copy.map.w,copy.map.h],[102,102]);
  assert.equal(JSON.stringify(copy.sites),sites);assert.equal(JSON.stringify(copy.map.terrain),terrain);
});
