import type { GameState } from '../types';
import { playerId } from '../player';
import { buildingAt, canAfford, log, newId, pay, passable, rebuildIndex } from '../world';
import { spawnUnit } from '../build';
import { canReach } from '../regions';
import { orderUnit } from '../units';
import { factionRelation } from './relations';
import { worldRole } from './roles';

export const STORY_ACTIONS=['passage','guide','atonement','pilgrim_pact','pilgrimage','spore_pact','spore_exchange'] as const;
export type StoryAction=typeof STORY_ACTIONS[number];
export const STORY_COSTS={passage:{food:40,mat:25},guide:{food:60,ess:15},atonement:{food:80,mat:50},pilgrim_pact:{food:40,ess:20},pilgrimage:{food:60,mat:30},spore_pact:{food:60,ess:20},spore_exchange:{food:60}};
export const stories=(s:GameState)=>s.factionStories??={guides:[],pilgrimages:[],nests:[]};
const allowed={warden:['passage','guide','atonement'],pilgrim:['pilgrim_pact','pilgrimage','atonement'],mycelium:['spore_pact','spore_exchange']} as const;

/** Widoczne wyjście przed siedzibą; nie umieszczaj wysłannika pod budynkiem ani za zamkniętym murem. */
function departure(s:GameState,home:{x:number;y:number;faction:number}):[number,number]|null {
  for(let r=0;r<=4;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++) {
    if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;
    const x=home.x+dx,y=home.y+3+dy;
    if(passable(s,x,y)&&!buildingAt(s,x,y)&&canReach(s,home.faction,false,home.x,home.y,x,y))return [x,y];
  }
  return null;
}

export function storyContactError(s:GameState,target:number,action:StoryAction,settlementId?:number):string|null {
  const actor=playerId(s),f=s.factions[target],role=worldRole(s,target),rel=factionRelation(s,actor,target);
  if(!role||!(role in allowed)||!(allowed[role as keyof typeof allowed] as readonly string[]).includes(action))return 'Ta społeczność nie oferuje takiej umowy.';
  if(action==='atonement') {
    if(rel!=='war')return 'Zadośćuczynienie jest potrzebne po wybuchu wojny.';
    if((f.flags[`atonementAt.${actor}`]??0)>s.time)return 'Wysłannik nie wrócił jeszcze po poprzednim pojednaniu.';
  } else if(role!=='mycelium'&&rel==='war')return 'Najpierw uzgodnij zadośćuczynienie.';
  if(role==='mycelium'&&!s.factions[actor].flags.sporesong)return 'Grzybnia nie rozumie słów. Poznaj Pieśń Zarodników w Szepczącym Kręgu.';
  const key=action==='passage'?'passage.':action==='pilgrim_pact'?'pilgrimPact.':action==='spore_pact'?'sporePact.':null;
  if(key&&(f.flags[key+actor]??0)>s.time)return 'Ta umowa już obowiązuje.';
  const home=s.settlements.find(st=>st.faction===target&&st.isCapital);
  if(!home)return 'Siedziba tej społeczności upadła.';
  if(action==='guide') {
    if((f.flags[`passage.${actor}`]??0)<=s.time)return 'Najpierw zawrzyj umowę przejścia.';
    if(s.factionStories?.guides.some(g=>g.customer===actor&&g.supplier===target&&g.until>s.time&&s.units.some(u=>u.id===g.unitId&&u.hp>0)))return 'Twój przewodnik jest już w służbie.';
    if(!s.network&&!departure(s,home))return 'Wyjście z gaju jest zablokowane.';
  }
  if(action==='spore_exchange') {
    if((f.flags[`sporePact.${actor}`]??0)<=s.time)return 'Najpierw uzgodnij symbiozę.';
    if((f.flags[`exchangeAt.${actor}`]??0)>s.time)return 'Następna porcja dojrzewa przez 3 minuty.';
    if(s.network?f.flags.exchangeReady===0:f.res.ess<20)return 'Grzybnia nie ma jeszcze 20 Esencji na wymianę.';
  }
  if(action==='pilgrimage') {
    if((f.flags[`pilgrimPact.${actor}`]??0)<=s.time)return 'Najpierw zawrzyj umowę pielgrzymią.';
    if(s.factionStories?.pilgrimages.some(p=>p.supplier===target&&p.customer===actor&&['travelling','ritual'].includes(p.status)))return 'Poprzednia pielgrzymka jeszcze trwa.';
    if((f.flags[`pilgrimageAt.${actor}`]??0)>s.time)return 'Pielgrzymi zbierają siły przed następną wyprawą.';
    const dest=s.settlements.find(st=>st.id===settlementId&&st.faction===actor);
    if(!dest)return 'Wybierz własną osadę jako cel pielgrzymki.';
    if(!s.network&&(!departure(s,home)||!canReach(s,target,false,home.x,home.y,dest.x,dest.y+2)))return 'Nie ma bezpiecznego wyjścia lub przejezdnej drogi do tej osady.';
  }
  return canAfford(s.factions[actor],STORY_COSTS[action])?null:'Brakuje zasobów wymaganych przez tę umowę.';
}

export function actStoryContact(s:GameState,target:number,action:StoryAction,settlementId?:number):string|null {
  const actor=playerId(s),f=s.factions[target],home=s.settlements.find(st=>st.faction===target&&st.isCapital)!;
  // Przygotuj fizyczne wyjście przed zapłatą. Rejestr umów powstaje tylko na autorytatywnym stanie.
  const pos=action==='guide'||action==='pilgrimage'?departure(s,home):null;
  if((action==='guide'||action==='pilgrimage')&&!pos)return 'Siedziba nie ma przejezdnego, wolnego wyjścia.';
  pay(s.factions[actor],STORY_COSTS[action]);
  if(action==='atonement') {
    delete f.flags[`war.${actor}`];delete s.factions[actor].flags[`war.${target}`];delete f.flags[`forestWarn.${actor}`];
    f.peace[actor]=s.factions[actor].peace[target]=false;f.truce[actor]=s.factions[actor].truce[target]=0;
    f.flags[`atonementAt.${actor}`]=s.time+180;
    log(s,'Zadośćuczynienie przyjęte. Przywrócono neutralność. Umowy trzeba zawrzeć ponownie.','good',undefined,undefined,true,[actor]);
  } else if(action==='passage'||action==='pilgrim_pact'||action==='spore_pact') {
    const key=action==='passage'?'passage.':action==='pilgrim_pact'?'pilgrimPact.':'sporePact.';
    f.flags[key+actor]=s.time+600;
    if(action==='spore_pact') {f.truce[actor]=s.factions[actor].truce[target]=0;delete f.flags[`war.${actor}`];delete s.factions[actor].flags[`war.${target}`];}
    log(s,action==='passage'?'Elfy otwierają bramy na 10 minut. Możesz wynająć przewodnika. Prawo boru nadal chroni drzewa.':action==='pilgrim_pact'?'Szklani otwierają bramy na 10 minut. Możesz zaprosić fizyczną pielgrzymkę do swojej osady.':'Grzybnia przyjęła symbiozę na 10 minut. Możesz wymieniać żywność na dojrzewającą Esencję.','good',undefined,undefined,true,[actor]);
  } else if(action==='guide') {
    const u=spawnUnit(s,'elf_guide',actor,pos![0]+.5,pos![1]+.5);u.stance='defensive';
    stories(s).guides.push({supplier:target,customer:actor,unitId:u.id,until:s.time+480});
    log(s,'Przewodnik Boru czeka przy siedzibie Elfów. Dowodzisz nim przez 8 minut; widzi 9 pól, na wzgórzach 11. Zaznacz go i wydawaj zwykłe rozkazy.','good',u.x,u.y,true,[actor]);
  } else if(action==='spore_exchange') {
    f.res.ess-=20;s.factions[actor].res.ess+=20;f.res.food+=60;f.flags[`exchangeAt.${actor}`]=s.time+180;
    log(s,'Symbioza: Grzybnia przyjęła 60 żywności i oddała 20 Esencji z własnych zapasów.','good',undefined,undefined,true,[actor]);
  } else {
    const dest=s.settlements.find(st=>st.id===settlementId)!;
    const u=spawnUnit(s,'glass_procession',target,pos![0]+.5,pos![1]+.5);u.stance='defensive';
    orderUnit(s,u,{kind:'move',x:dest.x,y:dest.y+2});
    stories(s).pilgrimages.push({id:newId(s),supplier:target,customer:actor,unitId:u.id,settlementId:dest.id,status:'travelling',startedAt:s.time});
    f.flags[`pilgrimageAt.${actor}`]=s.time+600;
    log(s,`Pielgrzymka wyruszyła do osady ${dest.name}. Eskortuj relikwiarz. Po dotarciu 30-sekundowy obrzęd ochroni okolicę przed mgłą przez 3 minuty.`,'good',undefined,undefined,true,[actor]);
  }
  rebuildIndex(s);
  return null;
}
