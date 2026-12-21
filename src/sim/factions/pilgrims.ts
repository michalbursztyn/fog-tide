import type { GameState } from '../types';
import { derived,dist,log } from '../world';
import { orderUnit } from '../units';
import { factionRelation } from './relations';
import { stories } from './storyContacts';

/** Pielgrzymki i obrzędy Szklanych. */
export function pilgrimagesTick(s:GameState):boolean {
  const state=stories(s);let indexDirty=false;
  const remove=(id:number)=>{if(s.units.some(u=>u.id===id)){s.units=s.units.filter(u=>u.id!==id);indexDirty=true;}};
  for(const p of state.pilgrimages) {
    if(p.status==='completed'||p.status==='lost')continue;
    const u=s.units.find(u=>u.id===p.unitId&&u.hp>0),dest=s.settlements.find(st=>st.id===p.settlementId&&st.faction===p.customer);
    if(!u||!dest||!s.factions[p.supplier]?.alive||factionRelation(s,p.customer,p.supplier)==='war'||s.time-p.startedAt>=600) {
      p.status='lost';p.endedAt=s.time;remove(p.unitId);
      log(s,'Pielgrzymka nie dotarła lub obrzęd został przerwany. Ochrona nie powstała. Utracona wyprawa nie zwraca zapłaty.','bad',undefined,undefined,true,[p.customer]);continue;
    }
    if(p.status==='travelling') {
      if(dist(u.x,u.y,dest.x+.5,dest.y+.5)<3.5){p.status='ritual';p.ritualAt=s.time+30;u.order=null;u.autoTarget=null;u.path=[];u.guardX=u.x;u.guardY=u.y;
        log(s,`Pielgrzymi odprawiają obrzęd przy osadzie ${dest.name}. Osłaniaj relikwiarz przez 30 sekund.`,'info',u.x,u.y,true,[p.customer]);}
      else if(!u.order)orderUnit(s,u,{kind:'move',x:dest.x,y:dest.y+2});
    } else if(s.time>=(p.ritualAt??Infinity)) {
      (s.rituals??=[]).push({kind:'sanctuary',faction:p.customer,x:dest.x+.5,y:dest.y+.5,r:7,until:s.time+180});
      derived(s).anchorDirty=true;p.status='completed';p.endedAt=s.time;remove(p.unitId);
      log(s,`Obrzęd ukończony: osadę ${dest.name} i ziemię w promieniu 7 pól chroni przez 3 minuty krąg bez mgły.`,'good',dest.x,dest.y,true,[p.customer]);
    }
  }
  state.pilgrimages=state.pilgrimages.filter(p=>!p.endedAt||s.time-p.endedAt<900);
  return indexDirty;
}
