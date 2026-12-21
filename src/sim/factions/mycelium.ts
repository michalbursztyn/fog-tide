import { B } from '../../content/biomes';
import { UNITS } from '../../content/units';
import { T } from '../../content/terrain';
import { makeBuilding,spawnUnit,freeTileNear } from '../build';
import { humanIds,exploredFor } from '../player';
import type { GameState } from '../types';
import { buildingAt,derived,dist,log,passable,rebuildIndex } from '../world';
import { worldRole } from './roles';
import { stories } from './storyContacts';

export function seedFactionStories(s:GameState):void {
  if(!s.flags.factionStories||s.factionStories)return;
  const state=stories(s);
  for(const home of s.settlements)if(worldRole(s,home.faction)==='mycelium') {
    for(const [dx,dy] of [[-6,-4],[6,-4],[0,7]]) {
      let chosen:[number,number]|null=null;
      for(let r=0;r<=3&&!chosen;r++)for(let y=home.y+dy-r;y<=home.y+dy+r&&!chosen;y++)for(let x=home.x+dx-r;x<=home.x+dx+r;x++) {
        const i=y*s.map.w+x;
        if(!passable(s,x,y)||s.map.habitat?.[i]!==B.MYCELIUM||buildingAt(s,x,y)||s.sites.some(site=>dist(site.x,site.y,x,y)<2)||state.nests.some(n=>dist(n.x,n.y,x,y)<3))continue;
        chosen=[x,y];break;
      }
      if(!chosen)continue;
      const [x,y]=chosen,b=makeBuilding(s,'spore_nest',home.faction,home.id,x,y,1);
      s.buildings.push(b);state.nests.push({id:b.id,faction:home.faction,x,y,exhausted:false,nextSpawn:90});
    }
  }
  rebuildIndex(s);
}


/** Ogniska, ich obrońcy i wygasanie rozrostu. */
export function myceliumTick(s:GameState):boolean {
  const state=stories(s);let indexDirty=false;
  for(const n of state.nests) {
    if(n.exhausted)continue;
    if(!s.factions[n.faction]?.alive||!s.buildings.some(b=>b.id===n.id&&b.hp>0&&b.faction===n.faction)) {
      n.exhausted=true;
      // Źródło należy do żywego umysłu, nie jest przejmowalną ludzką fabryką Zarodników.
      if(s.buildings.some(b=>b.id===n.id)){s.buildings=s.buildings.filter(b=>b.id!==n.id);indexDirty=true;}
      for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++) {
        const x=n.x+dx,y=n.y+dy,i=y*s.map.w+x;
        if(x<0||y<0||x>=s.map.w||y>=s.map.h||s.map.creep[i]!==n.faction)continue;
        if(!state.nests.some(o=>o!==n&&!o.exhausted&&dist(o.x,o.y,x,y)<=3))s.map.creep[i]=-1;
      }
      derived(s).territoryDirty=true;continue;
    }
    if(Math.floor(s.time)%10===0)for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++) {
      const x=n.x+dx,y=n.y+dy,i=y*s.map.w+x;
      if(!passable(s,x,y)||dx*dx+dy*dy>9||s.map.owner[i]!==-1||s.map.terrain[i]===T.MOUNT)continue;
      s.map.creep[i]=n.faction;derived(s).territoryDirty=true;
    }
    const army=s.units.filter(u=>u.faction===n.faction&&u.hp>0&&UNITS[u.type].dmg>0);
    if(s.time>=n.nextSpawn) {
      n.nextSpawn=s.time+90;
      if(army.length<18&&army.filter(u=>dist(u.x,u.y,n.x,n.y)<5).length<6) {
        const pos=freeTileNear(s,n.x,n.y+1,2);
        if(pos){const u=spawnUnit(s,'sporeling',n.faction,pos[0]+.5,pos[1]+.5);u.stance='defensive';u.guardX=u.x;u.guardY=u.y;indexDirty=true;}
      }
    }
    for(const actor of humanIds(s))if(exploredFor(s,actor)[n.y*s.map.w+n.x]&&!s.factions[actor].flags[`nestWarning.${n.id}`]&&s.units.some(u=>u.faction===actor&&dist(u.x,u.y,n.x,n.y)<5)) {
      s.factions[actor].flags[`nestWarning.${n.id}`]=1;
      log(s,'Ognisko Zarodni: to źródło miejscowego rozrostu i nowych Zarodników. Zniszcz je prawym kliknięciem oddziałem, aby wygasić ten obszar.','info',n.x,n.y,true,[actor]);
    }
  }
  for(const f of s.factions)if(worldRole(s,f.id)==='mycelium')f.flags.nestsAlive=state.nests.filter(n=>n.faction===f.id&&!n.exhausted).length;
  return indexDirty;
}
