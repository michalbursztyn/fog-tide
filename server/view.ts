import { hasContact } from '../src/sim/factions/contacts';
import { privateAudit } from '../src/sim/match-audit';
import { concealedFrom } from '../src/sim/vision';
import { shellback, shellbackHarvest } from '../src/sim/creatures';
import { EVENTS } from '../src/content/events';
import { makeCtx } from '../src/sim/events';
import { power } from '../src/sim/diplomacy';
import { exploredFor, flagsFor, objectivesFor, withPlayer } from '../src/sim/player';
import type { Building, Fx, GameState, MapData, Settlement, Site } from '../src/sim/types';
import { derived } from '../src/sim/world';
import { publicLairData, publicWild } from '../src/sim/wildlife/state';
import { leviathanShare } from '../src/sim/leviathan';
import { HERDS } from '../src/content/herds';
import type { ActionContext } from './actions';

export interface Knowledge {
  anchor: number[];
  map: Pick<MapData, 'terrain' | 'elev' | 'silt' | 'owner' | 'creep' | 'cut' | 'habitat'>;
  buildings: Record<number, Building>; settlements: Record<number, Settlement>; sites: Record<number, Site>;
}
export function newKnowledge(s: GameState): Knowledge {
  const n = s.map.w * s.map.h;
  return { anchor:Array(n).fill(0), map: { terrain: Array(n).fill(0), elev: Array(n).fill(0), silt: Array(n).fill(0), owner: Array(n).fill(-1), creep: Array(n).fill(-1), cut: Array(n).fill(0), habitat: Array(n).fill(-1) }, buildings: {}, settlements: {}, sites: {} };
}
const mapKeys = ['terrain','elev','silt','owner','creep','cut','habitat'] as const;
/** Płytka kopia obiektu świata (zamiast structuredClone, które było najdroższą częścią projekcji). */
function copyEntity<T extends Building | Settlement | Site>(e: T): T {
  const c = { ...e } as T & Partial<Settlement & Site>;
  if ('queue' in e) { const st = e as Settlement; c.queue = st.queue.map(q => ({ ...q })); c.rally = st.rally && { ...st.rally }; if (st.raise) c.raise = { ...st.raise }; }
  if ('data' in e) c.data = { ...(e as Site).data };
  // rozbudowa zakładu: własna kopia, żeby pamięć widoku nie śledziła ukrytego budynku
  if ('workers' in e && (e as Building).upgrade) (c as Building).upgrade = { ...(e as Building).upgrade! };
  // wybieg Stajni (sim/herds): własna kopia tablic czasu
  if ('workers' in e && (e as Building).pen) { const p = (e as Building).pen!; (c as Building).pen = { ...p, prep: [...p.prep], young: [...p.young] }; }
  return c;
}
/** liczby, których co krok zmienia się końcówka, wysyłamy z dokładnością widoczną w grze */
const round = (v: number, k: number) => Math.round(v * k) / k;
export function project(s: GameState, actor: number, memory: Knowledge, context: ActionContext): GameState {
  const d = derived(s), explored = exploredFor(s, actor);
  const vis = d.visions[actor];
  const swap = (f: number) => f === actor ? 0 : f === 0 ? actor : f;
  const seen = (x: number,y: number) => !!vis?.[Math.floor(y)*s.map.w+Math.floor(x)];
  const known = (x: number,y: number) => !!explored[Math.floor(y)*s.map.w+Math.floor(x)];
  for (let i = 0; i < explored.length; i++) {
    if (explored[i] && memory.map.elev[i] === 0) { memory.map.terrain[i] = s.map.terrain[i]; memory.map.elev[i] = s.map.elev[i]; }
    if (vis[i]) { for (const k of mapKeys) (memory.map[k] ??= Array(s.map.w * s.map.h).fill(k === 'habitat' ? -1 : 0))[i] = s.map[k]?.[i] ?? -1; memory.anchor[i]=d.anchor[i]; }
  }
  // Utrata widoczności zachowuje ostatnio zaobserwowane budynki i teren,
  // lecz nigdy nie odświeża ich z ukrytej części wspólnego stanu.
  for (const [key, entities] of [['buildings',s.buildings],['settlements',s.settlements],['sites',s.sites]] as const) {
    const collection = memory[key] as Record<number, Building | Settlement | Site>;
    // Identyfikatory aktualnych obiektów: jedno wyszukiwanie O(1) zamiast
    // skanowania całej listy osobno dla każdego zapamiętanego obiektu.
    const currentIds = new Set<number>(), currentOwnIds = new Set<number>();
    for (const entity of entities) {
      currentIds.add(entity.id);
      if ('faction' in entity && entity.faction === actor) currentOwnIds.add(entity.id);
    }
    for (const old of Object.values(collection)) if (seen(old.x,old.y) && !currentIds.has(old.id)) delete collection[old.id];
    for (const e of entities) {
      if ((('faction' in e) && e.faction === actor) || seen(e.x,e.y) || (key === 'sites' && known(e.x,e.y) && !collection[e.id])) {
        const safe = copyEntity(e);
        // pozostały czas przeładowania wież zmienia się co krok i nie jest pokazywany graczowi
        if ('cooldown' in safe) { safe.cooldown = 0; safe.hp = Math.ceil(safe.hp); safe.progress = round(safe.progress, 100); }
        if ('garrison' in safe) { safe.garrison = round(safe.garrison, 10); safe.pop = round(safe.pop, 100); }
        if ('queue' in safe && safe.faction !== actor) { safe.queue=[]; safe.rally=null; safe.focus=null; safe.pop=Math.round(safe.pop/5)*5; }
        // rusztowania rozbudowy widać na mapie; wybraną specjalizację zna tylko właściciel
        if ('queue' in safe && safe.raise) { safe.raise.left = Math.ceil(safe.raise.left); if (safe.faction !== actor) delete safe.raise.spec; }
        if ('workers' in safe && safe.faction !== actor) safe.workers=0;
        // cudzy wybieg widać na mapie jako liczbę zwierząt; rezerwacje, rozród i czasy zostają na serwerze
        if ('workers' in safe && safe.pen && safe.faction !== actor) safe.pen = { ready: safe.pen.ready + safe.pen.prep.length + safe.pen.young.length, prep: [], young: [] };
        if ('workers' in safe && safe.upgrade) safe.upgrade.left = Math.ceil(safe.upgrade.left);
        if ('data' in safe) {
          const site = e as Site;
          // ukryte dane zdarzeń zostają na serwerze; widać tylko zgaszoną Latarnię i władanie miejscem
          safe.data = seen(e.x,e.y) ? { ...(site.data.dark ? { dark: 1 } : {}), ...publicLairData(site) } : {};
          if (!seen(e.x,e.y)) { safe.visited=false; safe.hp=0; delete safe.hold; }
          else if (site.hold) safe.hold = { ...site.hold, f: site.hold.f >= 0 ? swap(site.hold.f) : site.hold.f, by: site.hold.by >= 0 ? swap(site.hold.by) : site.hold.by };
        }
        collection[e.id]=safe;
      }
    }
    // Własnych rzeczy nie trzymamy jako cudzych wspomnień po utracie osady.
    for (const old of Object.values(collection)) if ('faction' in old && old.faction === actor && !currentOwnIds.has(old.id)) delete collection[old.id];
  }
  const factions = s.factions.map(f => {
    const own=f.id===actor;
    const remap=(r:Record<number,number|boolean>)=>Object.fromEntries(Object.entries(r).map(([key,v])=>[swap(Number(key)),v]));
    // rasa jest jawna (wygląd), jak kolor i nazwa; mechanika wynika z defId
    return { id:swap(f.id), defId:f.defId, ...(f.race?{race:f.race}:{}), name:f.name, color:f.color, css:f.css, alive:f.alive,
      res:own?{...f.res}:{food:0,mat:0,ess:0}, discoveries:own?[...f.discoveries]:[], flags:own?{...f.flags}:{...Object.fromEntries(['charter.', 'deliveryAt.', 'war.','passage.','pilgrimPact.','sporePact.','pilgrimageAt.','exchangeAt.','atonementAt.','forestWarn.'].flatMap(prefix => f.flags[prefix + actor] === undefined ? [] : [[prefix + '0', f.flags[prefix + actor]]])), ...(f.defId==='spore'&&f.alive&&hasContact(s,actor,f.id)?{exchangeReady:f.res.ess>=20?1:0,nestsAlive:f.flags.nestsAlive??0}:{}), ...(f.defId==='dwarves'&&f.alive&&hasContact(s,actor,f.id)?{deliveryReady:f.res.mat>=80?1:0}:{}), ...(f.defId==='orcs'&&f.alive&&s.flags.mounts&&hasContact(s,actor,f.id)?{herdStock:f.flags.herdStock??HERDS.orcs.stock}:{})},
      truce:own?remap(f.truce):{0:f.truce[actor]??0}, peace:own?remap(f.peace):{0:f.peace[actor]??false},
      opinion:own?remap(f.opinion):{0:f.opinion[actor]??0}, diploCooldown:own?remap(f.diploCooldown):{},
      ai:f.ai?{thinkAt:0,attackAt:0,attacks:0,targetSettlementId:null,lastExpand:0,sporeAt:0,demandAt:0,expedition:null,diploAt:0}:null,
      stats:own?{...f.stats}:{unitsLost:0,kills:0,captured:0},
      // plan armii (Pobór) widzi tylko jego właściciel
      ...(own&&f.plan?{plan:{...f.plan,orders:{...f.plan.orders},keep:{...f.plan.keep},off:[...f.plan.off],rally:f.plan.rally&&{...f.plan.rally}}}:{}) };
  }).sort((a,b)=>a.id-b.id) as GameState['factions'];
  const remapEntity = <T extends { faction: number }>(e:T):T => ({...e,faction:swap(e.faction)});
  const events = withPlayer(s,actor,()=>s.events.filter(e=>(e.faction??0)===actor).map(e=>{
    const def=EVENTS[e.eventId], ctx=makeCtx(s,e);
    return {id:e.id,eventId:e.eventId,siteId:e.siteId,vars:{},faction:0,expires:e.expires,
      presentation:{title:def.title,text:def.text(ctx),choices:def.choices.map(c=>({label:c.label,hint:c.hint,enabled:!c.can||c.can(ctx)}))}};
  }));
  const strength:Record<number,string>={};
  const ownPower=power(s,actor)+1;
  const contacted=new Set(Object.values(memory.settlements).map(st=>st.faction));
  for(const f of s.factions) if(f.id!==actor && f.id!==3) {
    if(!contacted.has(f.id)){strength[swap(f.id)]='nieznana';continue;}
    const ratio=(power(s,f.id)+1)/ownPower;
    strength[swap(f.id)]=ratio>1.6?'znacznie większa od twojej':ratio>1.15?'większa od twojej':ratio>.85?'podobna do twojej':ratio>.55?'mniejsza od twojej':'znacznie mniejsza od twojej';
  }
  const sb = shellback(s);
  const sbStatus = sb && seen(sb.x, sb.y) ? shellbackHarvest(s, sb) : null;
  return {
    version:s.version,seed:0,rng:0,nextId:0,time:s.time,
    map:{w:s.map.w,h:s.map.h,terrain:[...memory.map.terrain],elev:[...memory.map.elev],silt:[...memory.map.silt],
      owner:memory.map.owner.map(swap),creep:memory.map.creep.map(swap),cut:[...memory.map.cut],habitat:[...(memory.map.habitat ?? Array(s.map.w*s.map.h).fill(-1))],explored:[...explored]},
    factionStories:{nests:[],guides:(s.factionStories?.guides??[]).filter(g=>g.customer===actor).map(g=>({...g,customer:0,supplier:swap(g.supplier)})),pilgrimages:(s.factionStories?.pilgrimages??[]).filter(p=>p.customer===actor).map(p=>({...p,customer:0,supplier:swap(p.supplier)}))},
    deliveries:(s.deliveries??[]).filter(d=>d.customer===actor).map(d=>({...d,supplier:swap(d.supplier),customer:0})),
    // złoża rudy są częścią terenu: gracz zna te, których pola odkrył
    ...(s.deposits?{deposits:s.deposits.filter(d=>known(d.x,d.y)).map(d=>({...d}))}:{}),
    // pociski łukiem (sim/siege): gracz widzi te, których wyrzut albo miejsce uderzenia ma w zasięgu wzroku
    shells:(s.shells??[]).filter(sh=>sh.faction===actor||seen(sh.x0,sh.y0)||seen(sh.x,sh.y)).map(sh=>({...sh,faction:swap(sh.faction)})),
    factions, settlements:Object.values(memory.settlements).map(e=>({...remapEntity(e),lastAttacker:swap(e.lastAttacker)})),
    buildings:Object.values(memory.buildings).map(e=>{const b=remapEntity(e);if(e.faction!==actor)delete b.strongholdId;return b;}),
    sites:Object.values(memory.sites).map(e=>({...e,data:{...(e.data.dark?{dark:1}:{}),...(e.data.ls!==undefined?{ls:e.data.ls,n:e.data.n??0,...(e.data.mother?{mother:1}:{})}:{})} as Record<string,number>})),
    units:s.units.filter(u=>u.faction===actor||(seen(u.x,u.y)&&!concealedFrom(s,u,actor))).map(u=>({...remapEntity(u),hp:Math.ceil(u.hp),path:[],pathIdx:0,
      order:u.faction===actor?u.order:null,autoTarget:null,guardX:u.faction===actor?u.guardX:0,guardY:u.faction===actor?u.guardY:0,dryTime:0,retargetAt:0,cooldown:0,
      ...(u.wild?{wild:publicWild(u.wild,swap)}:{})})),
    tide:{...s.tide,peaks:s.factions[actor].discoveries.includes('forecast')?[...s.tide.peaks]:[s.tide.peaks[0]],
      flavors:s.factions[actor].discoveries.includes('forecast')?[...s.tide.flavors]:[s.tide.flavors[0]],wasFlooded:[]},events,
    log:s.log.filter(l=>(!l.audience||l.audience.includes(actor))&&(l.x===undefined||l.y===undefined||seen(l.x,l.y)||(l.audience?.length===1&&l.audience[0]===actor))).map(l=>({t:l.t,text:l.text,kind:l.kind,x:l.x,y:l.y})),
    outcome:s.multiplayer!.players[actor].outcome,objectives:[...objectivesFor(s,actor)],
    // kronika zdradza siłę rywali, więc gracz dostaje ją dopiero po zakończeniu swojej partii
    ...(s.multiplayer!.players[actor].outcome&&s.chronicle?{chronicle:{
      samples:s.chronicle.samples.map(x=>({t:x.t,f:Object.fromEntries(Object.entries(x.f).map(([k,v])=>[swap(Number(k)),v]))})),
      events:s.chronicle.events.map(e=>e.f===undefined?{...e}:{...e,f:swap(e.f)}),audit:privateAudit(s,actor)}}:{}),
    rituals:(s.rituals??[]).filter(r=>r.faction===actor||seen(r.x,r.y)).map(r=>({...r,faction:swap(r.faction)})),
    flags:{...flagsFor(s,actor),worldFactions:s.flags.worldFactions??0,factionStories:s.flags.factionStories??0,realm:s.flags.realm??0,wildlife:s.flags.wildlife??0,...(s.flags.levOmenX!==undefined?{levOmenX:s.flags.levOmenX,levOmenY:s.flags.levOmenY??0}:{}),levShare:Math.round(leviathanShare(s,actor)*100),blightUntil:s.factions[actor].flags.blightUntil??0,eclipseUntil:s.flags.eclipseUntil??0,
      // cel karawany jest ogłaszany wszystkim, postój Dźwigacza widać na mapie
      strategicSupply:s.flags.strategicSupply??0,retiredCaravans:s.flags.retiredCaravans??0,retiredRites:s.flags.retiredRites??0,preciseTicks:s.flags.preciseTicks??0,works:s.flags.works??0,mounts:s.flags.mounts??0,mines:s.flags.mines??0,frontierBeasts:s.flags.frontierBeasts??0,
      caravanGoal:s.flags.caravanGoal??0,shellbackRestUntil:sbStatus ? s.flags.shellbackRestUntil??0 : 0,
      shellbackContested:sbStatus?.contested ? 1 : 0,shellbackClaimant:sbStatus && sbStatus.owner >= 0 ? swap(sbStatus.owner) : -1},
    network:{visible:Array.from(vis),anchor:[...memory.anchor],rates:d.rates[actor]??{food:0,mat:0,ess:0},food:d.food[actor],matchEnded:!!s.outcome,
      humans:s.multiplayer!.humans.map(swap),offers:context.offers.filter(o=>o.to===actor&&o.expires>s.time).map(o=>({id:o.id,from:swap(o.from),kind:o.kind,expires:o.expires})),strength},
  };
}

export function projectFx(s:GameState, actor:number, effects:Fx[]):Fx[] {
  const vis=derived(s).visions[actor], swap=(f:number)=>f===actor?0:f===0?actor:f;
  const seen=(x:number,y:number)=>!!vis?.[Math.floor(y)*s.map.w+Math.floor(x)];
  return effects.filter(fx=>{
    if(fx.audience&&!fx.audience.includes(actor)) return false;
    if(fx.kind==='toast') return !!fx.audience?.includes(actor);
    if(fx.kind==='shot') return seen(fx.fromX,fx.fromY)&&seen(fx.toX,fx.toY);
    if(fx.kind==='swing') {const u=s.units.find(u=>u.id===fx.id);return !!u&&seen(u.x,u.y);}
    return seen(fx.x,fx.y);
  }).map(fx=>{const safe={...fx};delete safe.audience;return 'faction' in safe?{...safe,faction:swap(safe.faction)}:safe;});
}

/**
 * Podpisy obiektów świata w jednym widoku (liczone raz na widok, potem porównywane).
 * Jednostce nie liczymy położenia: ruch przychodzi pakietami ruchu 10 Hz, a patch
 * wysyła jednostkę dopiero, gdy zmieni się coś innego (zdrowie, rozkaz, ranga…).
 */
const signatures=new WeakMap<object,Map<number,string>>();
function signaturesOf(key:'settlements'|'buildings'|'units'|'sites'|'factions',list:readonly {id:number}[]):Map<number,string> {
  let m=signatures.get(list);
  if(!m){
    m=new Map();
    for(const e of list){
      if(key==='units'){const {x:_x,y:_y,...rest}=e as GameState['units'][number];m.set(e.id,JSON.stringify(rest));}
      else m.set(e.id,JSON.stringify(e));
    }
    signatures.set(list,m);
  }
  return m;
}
export interface EntityDelta<T> { set:T[]; del:number[]; edit?: [id:number,values:Record<string,unknown>,unset?:string[]][] }

function entityDelta(key:'settlements'|'buildings'|'units'|'sites'|'factions',before:readonly {id:number}[],after:readonly {id:number}[],compact:boolean):EntityDelta<{id:number}> {
  const oldSignatures=signaturesOf(key,before),newSignatures=signaturesOf(key,after);
  const set=after.filter(entity=>oldSignatures.get(entity.id)!==newSignatures.get(entity.id));
  const del:number[]=[];for(const id of oldSignatures.keys())if(!newSignatures.has(id))del.push(id);
  if(!compact||!set.length)return {set,del};
  const old=new Map(before.map(entity=>[entity.id,entity])),added:{id:number}[]=[],edit:NonNullable<EntityDelta<{id:number}>['edit']>=[];
  for(const entity of set){
    const previous=old.get(entity.id);
    if(!previous){added.push(entity);continue;}
    const a=previous as unknown as Record<string,unknown>,b=entity as unknown as Record<string,unknown>,values:Record<string,unknown>={},unset:string[]=[];
    for(const property of Object.keys(b)){
      if(property==='id'||key==='units'&&(property==='x'||property==='y'))continue;
      if(b[property]===undefined){if(a[property]!==undefined)unset.push(property);continue;}
      if(a[property]!==b[property]&&JSON.stringify(a[property])!==JSON.stringify(b[property]))values[property]=b[property];
    }
    for(const property of Object.keys(a))if(property!=='id'&&!(key==='units'&&(property==='x'||property==='y'))&&!(property in b)&&a[property]!==undefined)unset.push(property);
    if(Object.keys(values).length||unset.length)edit.push(unset.length?[entity.id,values,unset]:[entity.id,values]);
  }
  return {set:added,del,...(edit.length?{edit}:{})};
}

export function delta(previous:GameState,next:GameState,compact=false):Record<string,unknown> {
  const patch:Record<string,unknown>={time:next.time};
  const tiles:number[][]=[];
  const before=previous.map, after=next.map;
  const oldVision=previous.network!, newVision=next.network!;
  for(let i=0;i<after.terrain.length;i++) {
    // W typowym pakiecie większość pól jest identyczna. Nie twórz tablic
    // ani callbacków dla kafli, których nie trzeba wysłać.
    if(before.terrain[i]===after.terrain[i]&&before.elev[i]===after.elev[i]&&
       before.silt[i]===after.silt[i]&&before.owner[i]===after.owner[i]&&
       before.creep[i]===after.creep[i]&&before.cut[i]===after.cut[i]&&
       before.explored[i]===after.explored[i]&&(before.habitat?.[i]??-1)===(after.habitat?.[i]??-1)&&
       oldVision.visible[i]===newVision.visible[i]&&oldVision.anchor[i]===newVision.anchor[i])continue;
    tiles.push([i,after.terrain[i],after.elev[i],after.silt[i],after.owner[i],
      after.creep[i],after.cut[i],after.explored[i],newVision.visible[i],newVision.anchor[i],after.habitat?.[i]??-1]);
  }
  if(tiles.length)patch.tiles=tiles;
  // obiekty świata: tylko zmienione i usunięte, rozpoznawane po identyfikatorze
  for(const key of ['settlements','buildings','units','sites',...(compact?['factions' as const]:[])] as const){
    const change=entityDelta(key,previous[key],next[key],compact);
    if(change.set.length||change.del.length||change.edit?.length)patch[key]=change;
  }
  for(const key of ['factions','tide','events','log','outcome','objectives','flags','chronicle','rituals','deliveries','factionStories','deposits','shells'] as const)
    if(!(compact&&key==='factions')&&JSON.stringify(previous[key])!==JSON.stringify(next[key]))patch[key]=next[key];
  // Klient scala network przez Object.assign, tak jak pozostałe pola patcha.
  // Stałe listy graczy, siłę i puste oferty wysyłamy tylko przy ich zmianie;
  // widoczność i kotwice nadal przychodzą przez kafle powyżej.
  const network:Record<string,unknown>={};
  for(const key of Object.keys(newVision) as (keyof typeof newVision)[]){
    if(key==='visible'||key==='anchor')continue;
    if(JSON.stringify(oldVision[key])!==JSON.stringify(newVision[key]))network[key]=newVision[key];
  }
  patch.network=network;
  return patch;
}
