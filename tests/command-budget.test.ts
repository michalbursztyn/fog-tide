import test from 'node:test';
import assert from 'node:assert/strict';
import {realm} from '../scripts/recruit-fixture';
import {makeBuilding,spawnUnit} from '../src/sim/build';
import {cmdTrain} from '../src/sim/commands';
import {withPlayer} from '../src/sim/player';
import {commandBreakdown,commandUsed} from '../src/sim/specs';
import {newKnowledge,project} from '../server/view';

test('dowodzenie rozdziela jednostki, ważone punkty wojska, kolejki i wieżę w budowie; bez cywilów i cudzych rekrutów',()=>{
 const s=realm([1,1],{pop:34,standing:0}),[a,b]=s.multiplayer!.humans;
 s.buildings=s.buildings.filter(building=>building.type!=='tower');
 const town=s.settlements.find(st=>st.faction===a)!;
 spawnUnit(s,'warden',a,town.x,town.y);
 spawnUnit(s,'lanternkeeper',a,town.x,town.y);
 spawnUnit(s,'herbalist',a,town.x,town.y);
 s.buildings.push(makeBuilding(s,'tower',a,town.id,town.x+1,town.y,0));
 assert.equal(withPlayer(s,a,()=>cmdTrain(s,town,'slinger')),null);
 assert.deepEqual(commandBreakdown(s,a),{army:4,queued:1,towers:1,soldiers:2});
 assert.equal(commandUsed(s,a),6);
 assert.deepEqual(commandBreakdown(s,b),{army:0,queued:0,towers:0,soldiers:0});
 const view=project(s,b,newKnowledge(s),{offers:[],nextOffer:1});
 assert.deepEqual(commandBreakdown(view,0),{army:0,queued:0,towers:0,soldiers:0});
});
