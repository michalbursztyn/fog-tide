import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { spawnUnit } from '../src/sim/build';
import { unitVision, updateVision } from '../src/sim/vision';
import { T } from '../src/content/terrain';
import { derived, fxQueue, rebuildIndex } from '../src/sim/world';
import { exploredFor } from '../src/sim/player';
import { newKnowledge, project } from '../server/view';
import { pickSite } from '../src/render/site-picking';
import { migrate } from '../src/sim/save';
import type { Site } from '../src/sim/types';

function emptyWorld(multiplayer=false) {
  const s=createWorld(777,.85,multiplayer?{names:['Ala','Bartek'],aiCount:0}:undefined);
  s.units=[];s.settlements=[];s.buildings=[];s.sites=[];s.events=[];
  s.map.terrain.fill(T.MEADOW);s.map.elev.fill(.7);s.map.explored.fill(0);
  if(multiplayer)exploredFor(s,4).fill(0);
  rebuildIndex(s);prime(s);fxQueue.length=0;return s;
}

test('zwiadowca: wzgórze daje +2 wzroku, zejście odbiera premię, inne jednostki bez zmian',()=>{
  const s=emptyWorld(),u=spawnUnit(s,'scout',0,30.5,30.5),i=30*s.map.w+30;
  updateVision(s);assert.equal(unitVision(s,u),8);
  assert.equal(derived(s).visible[30*s.map.w+39],0);
  s.map.terrain[i]=T.HILLS;updateVision(s);
  assert.equal(unitVision(s,u),10);assert.equal(derived(s).visible[30*s.map.w+39],1);
  assert.equal(derived(s).visible[30*s.map.w+41],0);
  const guard=spawnUnit(s,'warden',0,30.5,30.5);assert.equal(unitVision(s,guard),4);
  u.x=31.5;updateVision(s);assert.equal(unitVision(s,u),8);
  assert.equal(derived(s).visible[30*s.map.w+40],0);
  assert.equal(s.map.explored[30*s.map.w+40],1,'odkryty teren pozostaje w pamięci');
});

test('punkt obserwacyjny działa na serwerze każdego gracza, bez ujawniania cudzej wizji',()=>{
  const s=emptyWorld(true),u=spawnUnit(s,'scout',4,30.5,30.5);
  spawnUnit(s,'scout',0,80.5,60.5);
  const enemy=spawnUnit(s,'warden',0,39.5,30.5),hidden=spawnUnit(s,'warden',0,41.5,30.5);
  const context={offers:[],nextOffer:1},memory=newKnowledge(s);
  updateVision(s);
  assert.ok(!project(s,4,memory,context).units.some(x=>x.id===enemy.id));
  s.map.terrain[30*s.map.w+30]=T.HILLS;updateVision(s);
  const b=project(s,4,memory,context),a=project(s,0,newKnowledge(s),context);
  assert.equal(b.network!.visible[30*s.map.w+39],1);
  assert.ok(b.units.some(x=>x.id===enemy.id));assert.ok(!b.units.some(x=>x.id===hidden.id));
  assert.equal(a.network!.visible[30*s.map.w+30],0);
  assert.equal(a.map.explored[30*s.map.w+30],0);
  assert.equal(a.seed,0);assert.equal(b.seed,0);
  u.x=31.5;updateVision(s);
  assert.equal(project(s,4,memory,context).network!.visible[30*s.map.w+40],0);
});

test('stary zapis zachowuje stan lokacji; wzrok i dalsza symulacja odtwarzają się po wczytaniu',()=>{
  const a=emptyWorld(),u=spawnUnit(a,'scout',0,30.5,30.5);
  a.map.terrain[30*a.map.w+30]=T.HILLS;
  a.sites.push({id:900,type:'ruins',x:36,y:30,visited:true,hp:0,data:{}});
  updateVision(a);
  const b=migrate(JSON.parse(JSON.stringify(a)));prime(b);
  assert.equal(b.sites[0].visited,true);assert.equal(unitVision(b,b.units.find(x=>x.id===u.id)!),10);
  assert.deepEqual(derived(a).visible,derived(b).visible);
  for(let i=0;i<20;i++){tick(a);tick(b);fxQueue.length=0;}
  assert.equal(JSON.stringify(a),JSON.stringify(b));
});

test('lokacje: trafienie w dach poza kaflem, przezroczyste brzegi, kolejność i mgła',()=>{
  const s=emptyWorld();s.map.explored.fill(1);
  const site:Site={id:900,type:'ruins',x:30,y:30,visited:false,hp:0,data:{}};
  const wx=30*32+16,wy=30*32+16-50;
  assert.equal(pickSite(s.map,[site],wx,wy,()=>255)?.id,900);
  assert.equal(pickSite(s.map,[site],wx,wy,()=>0),undefined);
  assert.equal(pickSite(s.map,[site],wx,wy,()=>61),undefined,'sam cień nie jest celem');
  s.map.explored[30*s.map.w+30]=0;
  assert.equal(pickSite(s.map,[site],wx,wy,()=>255),undefined,'nieznany fundament');
  s.map.explored[30*s.map.w+30]=1;s.map.explored[28*s.map.w+30]=0;
  assert.equal(pickSite(s.map,[site],wx,wy,()=>255),undefined,'dach pod nieznaną mgłą');
  s.map.explored.fill(1);
  assert.equal(pickSite(s.map,[site,{...site,id:901,y:31}],wx,30*32+16,()=>255)?.id,901);
  assert.equal(pickSite(s.map,[site],-1,wy,()=>255),undefined);
});
