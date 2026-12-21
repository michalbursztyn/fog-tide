import { HERDS } from '../content/herds';
import { SITES } from '../content/sites';
import { WILD_TYPES, isLairType } from './wildlife/state';
import type { Building, GameState, Site, Unit } from './types';
import { derived } from './world';
import { tiersOf } from './works';
import type { ShowcaseBrush } from './showcase-edit';

export function showcaseVariants(kind:string,type:string,tier=1): {id:string;name:string}[] {
  const values = kind==='building'&&type==='stables' ? [['empty','Pusty wybieg'],['ready','Gotowe wierzchowce'],['breeding','Para i młode'],['upgrading','Rozbudowa w toku']]
    :kind==='building'&&type==='mine'?[['default','Ukończona'],['rich','Na bogatym złożu'],['upgrading','Rozbudowa w toku']]
    :kind==='building'&&tiersOf(type)?[['default','Ukończony'],['upgrading','Rozbudowa w toku']]
    :kind==='unit'&&(type==='horn'||type==='catapult')?[['default','Zwykły'],['core','Bursztynowy rdzeń']]
    :kind==='unit'&&type==='herd_drive'?[['default','Stado · 2 bladorogi'],['large','Stado · 4 bladorogi']]
    :kind==='unit'&&WILD_TYPES.includes(type)?[['default','Zwykły'],['rest','Spoczynek'],['rage','Rozjuszony'],...(type==='treant'?[['rooted','Zakorzeniony']]:type==='gravel_crawler'||type==='glass_lurker'?[['buried','Pod ziemią / szkłem'],['rise','Wychodzi']]:[])]
    :kind==='site'?[['default','Zwykła / zamieszkana'],...(isLairType(type)?[['empty','Puste siedlisko']]:[]),...(SITES[type]?.resonance||type==='watchtower'||isLairType(type)?[['held','Pod władzą gracza']]:[])]:[['default','Zwykły']];
  return values.filter(([id])=>id!=='upgrading'||tier<(tiersOf(type)?.length??0)+1).filter(([id])=>id!=='breeding'||tier>1).map(([id,name])=>({id,name}));
}

export function applyBuildingVariant(s:GameState,b:Building,variant?:string):void {
  if(variant==='upgrading'){
    const next=tiersOf(b.type)?.[(b.tier??1)-1];
    if(next)b.upgrade={tier:(b.tier??1)+1,left:next.time/2,total:next.time};
  }
  if(b.type==='stables'){
    const tier=b.tier??1,cap=HERDS.pen[tier-1];
    b.pen={ready:variant==='ready'?cap:variant==='breeding'&&tier>1?HERDS.pair:0,prep:[],young:variant==='breeding'&&tier>1?[s.time+HERDS.mature]:[],...(variant==='breeding'&&tier>1?{breed:s.time+HERDS.breedEvery[tier-1]}:{})};
  }
}

/** Kopiujemy parametry wariantu, a nie tożsamość, trasę czy cudze zlecenie dostawy. */
export function copyShowcaseBrush(s:GameState,id:number):ShowcaseBrush|null {
  if(!s.showcase||s.network||s.multiplayer)return null;
  const e=derived(s).byId.get(id);if(!e)return null;
  if('queue' in e)return {kind:'settlement',faction:e.faction,level:e.level,spec:e.spec,raise:structuredClone(e.raise)};
  if('progress' in e)return {kind:'building',type:e.type,faction:e.faction,progress:e.progress,tier:e.tier??1,snapshot:structuredClone({pen:e.pen,upgrade:e.upgrade,workers:e.workers})};
  if('path' in e)return {kind:'unit',type:e.type,faction:e.faction,snapshot:structuredClone({amberCore:e.amberCore,herd:e.herd,wild:e.wild})};
  return {kind:'site',type:e.type,snapshot:structuredClone({data:e.data,hold:e.hold,hp:e.hp,visited:e.visited})};
}
export type BuildingSnapshot=Pick<Building,'pen'|'upgrade'|'workers'>;
export type UnitSnapshot=Pick<Unit,'amberCore'|'herd'|'wild'>;
export type SiteSnapshot=Pick<Site,'data'|'hold'|'hp'|'visited'>;
