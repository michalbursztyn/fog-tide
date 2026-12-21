import type { GameState } from '../types';
import { log } from '../world';
import { factionRelation } from './relations';
import { stories } from './storyContacts';

/** Służba przewodników Elfów. */
export function guidesTick(s:GameState):boolean {
  const state=stories(s);let indexDirty=false;
  const remove=(id:number)=>{if(s.units.some(u=>u.id===id)){s.units=s.units.filter(u=>u.id!==id);indexDirty=true;}};
  state.guides=state.guides.filter(g=>{
    const alive=s.units.some(u=>u.id===g.unitId&&u.hp>0);
    if(alive&&g.until>s.time&&s.factions[g.supplier]?.alive&&s.factions[g.customer]?.alive&&factionRelation(s,g.customer,g.supplier)!=='war')return true;
    remove(g.unitId);
    if(alive)log(s,'Przewodnik Boru zakończył służbę i odszedł. Nową umowę zawrzesz w Kontaktach.','info',undefined,undefined,true,[g.customer]);
    return false;
  });
  return indexDirty;
}
