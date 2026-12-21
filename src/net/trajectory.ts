import { T } from '../content/terrain';
import { UNITS } from '../content/units';
import { findPath } from '../sim/path';
import { stepPath } from '../sim/movement';
import { breachCost,movementSpeed,mistImmune } from '../sim/units';
import { formationSlots } from '../sim/formation';
import { derived } from '../sim/world';
import type { GameState,Unit } from '../sim/types';
import type { MotionPoint } from './motion';

// Czas jest względny wobec próbki, w sekundach symulacji.
export type MotionKnot = readonly [time:number,x:number,y:number];
export interface OwnedSample extends MotionPoint {
  id:number; seq:number; rate:number; knots:readonly MotionKnot[];
}
export function sampleTrajectory(knots:readonly MotionKnot[],age:number):MotionPoint {
  for(let i=1;i<knots.length;i++){
    const b=knots[i];
    if(age>b[0])continue;
    const a=knots[i-1],t=Math.max(0,Math.min(1,(age-a[0])/(b[0]-a[0])));
    return {x:a[1]+(b[1]-a[1])*t,y:a[2]+(b[2]-a[2])*t};
  }
  const last=knots[knots.length-1];
  return {x:last[1],y:last[2]};
}

/** Krótka trasa własnej jednostki; żadnych celów, ścieżek ani pól pod mgłą. */
export function ownTrajectory(s:GameState,u:Unit,explored:readonly number[],steps:number):MotionKnot[] {
  const pose={...u},out:MotionKnot[]=[[0,u.x,u.y]],w=s.map.w;
  const known=(x:number,y:number)=>x>=0&&y>=0&&x<w&&y<s.map.h&&!!explored[y*w+x];
  for(let i=1;i<=Math.min(24,steps);i++){
    const p=u.path[pose.pathIdx];
    if(p===undefined)break;
    const sx=Math.floor(pose.x),sy=Math.floor(pose.y),tx=p%w,ty=Math.floor(p/w);
    if(!known(sx,sy)||!known(tx,ty)||!known(sx,ty)||!known(tx,sy))break;
    if(!stepPath(pose,u.path,w,movementSpeed(s,pose),.1))break;
    out.push([i*.1,pose.x,pose.y]);
  }
  return out;
}

/** Close destinations need no shared waypoint, but still obey the total preview budget. */
const NEAR=14;
/** Mały oddział zawsze dostaje dokładne trasy, takie same jak na serwerze. */
const EXACT_UNITS=24;
/** Ile pól wspólnej trasy oddziału wyznacza punkt pośredni dla dalekiego rozkazu. */
const AHEAD=10;

/**
 * Local prediction knows only explored terrain and starts at the DISPLAYED position.
 * It covers a fraction of a second, not the entire march: cap total expansions even
 * for a nearby destination behind walls. The authoritative host supplies the full plan.
 */
export function localMovePlans(s:GameState,ids:readonly number[],origins:ReadonlyMap<number,MotionPoint>,x:number,y:number,speed:number):Map<number,OwnedSample> {
  const out=new Map<number,OwnedSample>();
  const {w,h}=s.map;
  const knownState={...s,map:{...s.map,terrain:s.map.terrain.map((t,i)=>s.map.explored[i]?t:T.MOUNT)}};
  const d=derived(knownState);d.anchor=Uint8Array.from(s.network?.anchor??derived(s).anchor);d.anchorDirty=false;
  const want=new Set(ids);
  const position=new Map(ids.map((id,i)=>[id,i]));
  const mine=s.units.filter(u=>u.faction===0&&want.has(u.id));
  mine.sort((a,b)=>position.get(a.id)!-position.get(b.id)!);
  const perUnit=Math.max(4,Math.min(512,Math.floor(16384/Math.max(1,mine.length))));
  // ten sam szyk co na serwerze (liczony z położeń, które zna serwer)
  const slots=formationSlots(s,mine,x,y);
  const at=(u:Unit)=>origins.get(u.id)??u;
  const open=(px:number,py:number)=>px>=0&&py>=0&&px<w&&py<h&&!!s.map.explored[py*w+px]&&knownState.map.terrain[py*w+px]!==T.MOUNT;
  // wspólna trasa: od jednostki najbliższej środka oddziału do klikniętego pola
  let leader:Unit|null=null,group:number[]=[];
  if(mine.length>EXACT_UNITS){
    let cx=0,cy=0;
    for(const u of mine){const o=at(u);cx+=o.x;cy+=o.y;}
    cx/=mine.length;cy/=mine.length;
    leader=mine.reduce((a,b)=>Math.hypot(at(a).x-cx,at(a).y-cy)<=Math.hypot(at(b).x-cx,at(b).y-cy)?a:b);
    const o=at(leader);
    if(Math.hypot(x-o.x,y-o.y)>NEAR)group=findPath(knownState,Math.floor(o.x),Math.floor(o.y),Math.floor(x),Math.floor(y),!mistImmune(s,leader),512,leader.faction,breachCost(leader.type));
  }
  mine.forEach((u,i)=>{
    const origin=at(u);
    const tx=Math.floor(slots[i][0]),ty=Math.floor(slots[i][1]);
    if(tx<0||ty<0||tx>=w||ty>=h||!s.map.explored[ty*w+tx])return;
    let wx=tx,wy=ty,limit=perUnit;
    if(group.length&&leader&&Math.hypot(tx-origin.x,ty-origin.y)>NEAR){
      const p=group[Math.min(group.length-1,AHEAD)],lo=at(leader);
      wx=p%w;wy=Math.floor(p/w);
      const sx=wx+Math.round(origin.x-lo.x),sy=wy+Math.round(origin.y-lo.y);
      if(open(sx,sy)){wx=sx;wy=sy;}
      limit=perUnit;
    }
    const path=findPath(knownState,Math.floor(origin.x),Math.floor(origin.y),wx,wy,!mistImmune(s,u),limit,u.faction,breachCost(u.type));
    const pose={...u,...origin,path,pathIdx:0};
    out.set(u.id,{id:u.id,...origin,seq:0,rate:UNITS[u.type].speed,
      knots:ownTrajectory(knownState,pose,s.map.explored,Math.ceil(6*speed))});
  });
  return out;
}
