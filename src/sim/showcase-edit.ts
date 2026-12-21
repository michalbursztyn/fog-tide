// Narzędzia wyłącznie lokalnej pracowni. Nie zmieniają reguł budowy ani poleceń multiplayera.
import { BUILDINGS } from '../content/buildings';
import { SITES } from '../content/sites';
import { SPECS } from '../content/specs';
import { TERRAIN } from '../content/terrain';
import { BIOMES } from '../content/biomes';
import { UNITS } from '../content/units';
import { createSettlement, linePoints, makeBuilding, recomputeTerritory, spawnUnit } from './build';
import type { GameState, ShowcaseItem } from './types';
import { derived, inMap, newId, rebuildIndex, recomputeAnchor, unitName } from './world';
import { updateVision } from './vision';
import { WILD_TYPES } from './wildlife/state';
import { tiersOf, workName } from './works';
import { applyBuildingVariant, type BuildingSnapshot, type UnitSnapshot, type SiteSnapshot } from './showcase-variants';
import { indexShowcaseWorld } from './showcase-world';
import { worldRole } from './factions/roles';

export type ShowcaseBrush =
  | { kind:'building'; type:string; faction:number; progress:number; tier?:number; variant?:string; snapshot?:BuildingSnapshot }
  | { kind:'unit'; type:string; faction:number; variant?:string; snapshot?:UnitSnapshot }
  | { kind:'settlement'; faction:number; level:number; spec?:string|null; raise?: import('./types').Settlement['raise'] }
  | { kind:'site'; type:string; faction?:number; variant?:string; snapshot?:SiteSnapshot }
  | { kind:'terrain'; terrain:number; radius:number }
  | { kind:'biome'; biome:number; radius:number }
  | { kind:'erase'; radius:number };

interface History { undo:GameState[]; redo:GameState[] }
const histories=new WeakMap<GameState,History>();
const history=(s:GameState)=>{let h=histories.get(s);if(!h){h={undo:[],redo:[]};histories.set(s,h);}return h;};
export const showcaseHistory=(s:GameState)=>({undo:history(s).undo.length,redo:history(s).redo.length});
export function clearShowcaseHistory(s:GameState):void{histories.delete(s);}

export function refreshShowcase(s:GameState,terrain=true):void {
  if(s.showcase&&s.flags.factionStories){
    s.factionStories??={guides:[],pilgrimages:[],nests:[]};
    for(const b of s.buildings)if(b.type==='spore_nest'&&worldRole(s,b.faction)==='mycelium'&&!s.factionStories.nests.some(n=>n.id===b.id))
      s.factionStories.nests.push({id:b.id,faction:b.faction,x:b.x,y:b.y,exhausted:false,nextSpawn:s.time+90});
  }
  rebuildIndex(s);recomputeAnchor(s);recomputeTerritory(s);updateVision(s);
  indexShowcaseWorld(s);
  if(terrain)derived(s).terrainVersion++;
}

/** Jedna operacja = jeden gest, także przeciągnięty mur lub większy pędzel. */
export function editShowcase(s:GameState,brush:ShowcaseBrush,x:number,y:number,to?:{x:number;y:number}):string|null {
  if(!s.showcase||s.network||s.multiplayer)return 'Edytor działa tylko w lokalnym Przeglądzie świata.';
  if(s.showcase.mode!=='inspect')return 'Zatrzymaj świat, aby go edytować.';
  if(!Number.isInteger(x)||!Number.isInteger(y)||!inMap(s,x,y))return 'Wskaż pole wewnątrz mapy.';
  if(to&&(!Number.isInteger(to.x)||!Number.isInteger(to.y)||!inMap(s,to.x,to.y)))return 'Koniec odcinka musi mieścić się na mapie.';
  if('faction' in brush&&brush.faction!==undefined&&(!Number.isInteger(brush.faction)||!s.factions[brush.faction]))return 'Nieznana frakcja.';
  if(brush.kind==='building'&&!Object.hasOwn(BUILDINGS,brush.type)||brush.kind==='unit'&&!Object.hasOwn(UNITS,brush.type)||brush.kind==='site'&&!Object.hasOwn(SITES,brush.type)||brush.kind==='terrain'&&!Object.hasOwn(TERRAIN,brush.terrain))return 'Nieznany obiekt.';
  if(brush.kind==='biome'&&brush.biome!==-1&&!Object.hasOwn(BIOMES,brush.biome))return 'Nieznany biom.';
  if(brush.kind==='building'&&(!Number.isFinite(brush.progress)||brush.progress<0||brush.progress>1))return 'Nieprawidłowy etap budowy.';
  if(brush.kind==='building'&&(!Number.isInteger(brush.tier??1)||(brush.tier??1)<1||(brush.tier??1)>(tiersOf(brush.type)?.length??0)+1))return 'Nieprawidłowy poziom budowli.';
  if(brush.kind==='settlement'&&![1,2,3].includes(brush.level))return 'Nieprawidłowy poziom osady.';
  if(brush.kind==='settlement'&&brush.spec&&!Object.hasOwn(SPECS,brush.spec))return 'Nieznana specjalizacja.';
  const line=brush.kind==='terrain'||brush.kind==='biome'||brush.kind==='erase'||brush.kind==='building'&&BUILDINGS[brush.type].wall;
  const points=to&&line?linePoints(x,y,to.x,to.y):[[x,y]];
  if(points.some(([px,py])=>!Number.isInteger(px)||!Number.isInteger(py)||!inMap(s,px,py)))return 'Cały odcinek musi mieścić się na mapie.';
  const before=structuredClone(s);let changed=false;
  const add=(item:ShowcaseItem)=>s.showcase!.items.push(item);
  const removeAt=(px:number,py:number,all:boolean)=>{
    const ids=new Set<number>();
    for(const b of s.buildings)if(b.x===px&&b.y===py)ids.add(b.id);
    for(const st of s.settlements)if(st.x===px&&st.y===py){ids.add(st.id);for(const b of s.buildings)if(b.settlementId===st.id&&b.type==='hearth')ids.add(b.id);}
    if(all){for(const u of s.units)if(Math.floor(u.x)===px&&Math.floor(u.y)===py)ids.add(u.id);for(const site of s.sites)if(site.x===px&&site.y===py)ids.add(site.id);
      // gumka usuwa też złoże rudy (sim/mines); kopalnia bez złoża i tak nie kopie
      if(s.deposits?.some(dep=>dep.x===px&&dep.y===py)){s.deposits=s.deposits.filter(dep=>dep.x!==px||dep.y!==py);changed=true;}}
    if(!ids.size)return;
    s.buildings=s.buildings.filter(b=>!ids.has(b.id));s.settlements=s.settlements.filter(st=>!ids.has(st.id));
    s.units=s.units.filter(u=>!ids.has(u.id));s.sites=s.sites.filter(site=>!ids.has(site.id));
    s.showcase!.items=s.showcase!.items.filter(i=>!i.entityId||!ids.has(i.entityId));changed=true;
    // Pozostałe budowle usuniętej osady są samodzielnymi eksponatami, bez martwego odwołania.
    for(const b of s.buildings)if(ids.has(b.settlementId))b.settlementId=s.settlements.find(st=>st.faction===b.faction)?.id??0;
  };
  for(const [px,py] of points){
    if(brush.kind==='terrain'||brush.kind==='biome'||brush.kind==='erase'){
      const radius=Math.max(0,Math.min(4,Math.floor(brush.radius)));
      for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
        if(!inMap(s,px+dx,py+dy))continue;
        if(brush.kind==='erase'){removeAt(px+dx,py+dy,true);continue;}
        const i=(py+dy)*s.map.w+px+dx;
        s.map.habitat??=Array(s.map.w*s.map.h).fill(-1);
        if(brush.kind==='biome'){
          if(s.map.habitat[i]!==brush.biome){s.map.habitat[i]=brush.biome;changed=true;}
          continue;
        }
        const t=brush.terrain,e=[.15,.35,.62,.62,.72,.9,.62][t];
        if(s.map.terrain[i]===t&&s.map.elev[i]===e&&s.map.habitat[i]===-1&&s.map.cut[i]===0&&s.map.silt[i]===0&&s.map.creep[i]===-1)continue;
        s.map.terrain[i]=t;s.map.elev[i]=e;s.map.cut[i]=0;s.map.silt[i]=0;s.map.creep[i]=-1;s.map.habitat![i]=-1;changed=true;
      }
    }else if(brush.kind==='unit'){
      const u=spawnUnit(s,brush.type,brush.faction,px+.5,py+.5);u.bound=true;u.stance='defensive';s.factions[brush.faction].alive=true;
      if(WILD_TYPES.includes(brush.type))u.wild={home:-1,mode:brush.type==='treant'?'rooted':brush.type==='gravel_crawler'||brush.type==='glass_lurker'?'buried':'graze',until:0};
      if(brush.variant==='core')u.amberCore=true;
      if(brush.type==='herd_drive')u.herd=brush.variant==='large'?4:2;
      if(brush.variant&&['rest','rage','rooted','buried','rise'].includes(brush.variant))u.wild={home:-1,mode:brush.variant as import('./wildlife/state').WildMode,until:s.time+60,...(brush.variant==='rage'?{foe:0}:{})};
      if(brush.snapshot)Object.assign(u,structuredClone(brush.snapshot));
      add({id:`unit.${u.id}`,name:unitName(s,u.faction,u.type),category:'unit',district:'workshop',x:px,y:py,entityId:u.id,description:UNITS[u.type].desc});changed=true;
    }else if(brush.kind==='site'){
      const existing=s.sites.filter(site=>site.x===px&&site.y===py);s.sites=s.sites.filter(site=>!existing.includes(site));
      s.showcase!.items=s.showcase!.items.filter(i=>!existing.some(site=>site.id===i.entityId));
      const def=SITES[brush.type],site:import('./types').Site={id:newId(s),type:brush.type,x:px,y:py,visited:false,data:{},hp:def.hostileHp??0};
      if(brush.variant==='empty')site.data.ls=1;
      if(brush.variant==='held')site.hold={f:brush.faction??0,p:1,held:true,by:-1,quiet:false};
      if(brush.snapshot)Object.assign(site,structuredClone(brush.snapshot));s.sites.push(site);
      add({id:`site.${site.id}`,name:def.name,category:'site',district:'workshop',x:px,y:py,entityId:site.id,description:def.desc});changed=true;
    }else{
      removeAt(px,py,false);s.factions[brush.faction].alive=true;
      if(brush.kind==='settlement'||brush.type==='hearth'){
        const st=createSettlement(s,brush.faction,px,py,false);st.level=brush.kind==='settlement'?brush.level:1;
        if(brush.kind==='settlement'&&st.level>1)st.spec=brush.spec??null;
        if(brush.kind==='settlement'&&brush.raise)st.raise=structuredClone(brush.raise);
        for(const b of s.buildings){
          if(b.faction!==st.faction||b.type==='hearth'||Math.hypot(b.x-px,b.y-py)>9)continue;
          const old=s.settlements.find(home=>home.id===b.settlementId);
          if(!old||Math.hypot(b.x-px,b.y-py)<Math.hypot(b.x-old.x,b.y-old.y))b.settlementId=st.id;
        }
        add({id:`settlement.${st.id}`,name:st.name,category:'settlement',district:'workshop',x:px,y:py,entityId:st.id,description:`Osada próbna · poziom ${st.level}.`});
      }else{
        const nearest=s.settlements.filter(st=>st.faction===brush.faction).sort((a,b)=>Math.hypot(a.x-px,a.y-py)-Math.hypot(b.x-px,b.y-py))[0];
        const b=makeBuilding(s,brush.type,brush.faction,nearest?.id??0,px,py,brush.progress);s.buildings.push(b);
        // kopalnia stawiana w pracowni dostaje złoże pod sobą, żeby w próbie działania naprawdę kopała
        if(brush.type==='mine'&&!s.deposits?.some(dep=>dep.x===px&&dep.y===py)){s.flags.mines=1;(s.deposits??=[]).push({id:Math.max(0,...s.deposits.map(dep=>dep.id))+1,x:px,y:py,...(brush.variant==='rich'?{rich:1 as const}:{})});}
        b.tier=brush.tier??1;applyBuildingVariant(s,b,brush.variant);if(brush.snapshot)Object.assign(b,structuredClone(brush.snapshot));
        add({id:`building.${b.id}`,name:workName(s,b),category:'building',district:'workshop',x:px,y:py,entityId:b.id,description:BUILDINGS[b.type].desc});
      }
      changed=true;
    }
  }
  if(changed){const h=history(s);h.undo.push(before);if(h.undo.length>12)h.undo.shift();h.redo=[];refreshShowcase(s,brush.kind==='terrain'||brush.kind==='biome'||brush.kind==='settlement'||brush.kind==='building'&&brush.type==='hearth');}
  return null;
}

export function undoShowcase(s:GameState,redo=false):boolean {
  if(!s.showcase||s.showcase.mode!=='inspect'||s.network||s.multiplayer)return false;
  const h=history(s),from=redo?h.redo:h.undo,to=redo?h.undo:h.redo,next=from.pop();if(!next)return false;
  to.push(structuredClone(s));Object.assign(s,next);refreshShowcase(s);return true;
}
