// Zwarta wystawa aktualnych katalogów. Współrzędne są lokalne dla obszarów.
import { BUILDINGS } from '../content/buildings';
import { B, BIOMES } from '../content/biomes';
import { DISCOVERIES } from '../content/discoveries';
import { FACTIONS, AI_FACTIONS } from '../content/factions';
import { PLAYER_COLORS } from '../content/players';
import { RACES } from '../content/races';
import { SITES } from '../content/sites';
import { SPECS } from '../content/specs';
import { AMBER } from '../content/supply';
import { T, TERRAIN } from '../content/terrain';
import { UNITS } from '../content/units';
import { createSettlement, makeBuilding, spawnUnit } from './build';
import { SAVE_VERSION } from './mapgen';
import type { Faction, GameState, ShowcaseItem, Settlement } from './types';
import { buildingName, fdef, garrisonMax, housing, newId, rebuildIndex, unitName } from './world';
import { WATCHTOWER, WATCHTOWER_HP } from './strongholds';
import { WORK_TIERS } from '../content/works';
import { isLairType } from './wildlife/state';
import { wildlifeShowcase } from './wildlife/showcase';
import { herdsShowcase } from './herds-showcase';
import { minesShowcase } from './mines-showcase';
import { trainableFor } from './siege';
import { storageCap } from './specs';

export const SHOWCASE_SEED = 1701026;
const W=252, H=284;
const HEIGHTS=[.15,.35,.62,.62,.72,.9,.62];
/** typy tylko z dawnych światów: karawana i Róg Echa (w światach z żelazem zastąpiony katapultą) są w archiwum */
export const HISTORICAL_UNITS = new Set(['caravan', 'horn']);

export function createShowcase(archive=false): GameState {
  const h=H+(archive?52:0),n=W*h;
  const s:GameState={version:SAVE_VERSION,seed:SHOWCASE_SEED,rng:SHOWCASE_SEED,time:0,nextId:1,
    map:{w:W,h,terrain:Array(n).fill(T.MEADOW),elev:Array(n).fill(.62),silt:Array(n).fill(0),owner:Array(n).fill(-1),creep:Array(n).fill(-1),explored:Array(n).fill(1),cut:Array(n).fill(0),habitat:Array(n).fill(-1)},
    factions:[],settlements:[],buildings:[],units:[],sites:[],
    tide:{level:.28,clock:0,cycle:0,peaks:[.53,.4,.42,.53],flavors:['common','salt','glow','living'],calmUntil:0,wasFlooded:Array(n).fill(0)},
    events:[],log:[],outcome:null,objectives:[],flags:{worldFactions:1,factionStories:1,realm:1,strategicSupply:1,works:1,mounts:1,mines:1,wildlife:1,retiredCaravans:1,retiredRites:1,preciseTicks:1,difficulty:.85},
    showcase:{variant:'exhibition',archive,mode:'inspect',labels:true,items:[]}};
  const add=(item:ShowcaseItem)=>{s.showcase!.items.push(item);return item;};
  const patch=(cx:number,cy:number,rx:number,ry:number,t:number,habitat=-1)=>{
    for(let y=Math.max(0,cy-ry);y<=Math.min(h-1,cy+ry);y++)for(let x=Math.max(0,cx-rx);x<=Math.min(W-1,cx+rx);x++){
      const i=y*W+x;s.map.terrain[i]=t;s.map.elev[i]=HEIGHTS[t];s.map.habitat![i]=habitat;
    }
  };
  const district=(id:string,name:string,x:number,y:number,description:string)=>add({id,name,category:'district',district:id,x,y,description});
  const area=(id:string,name:string,x:number,y:number,w:number,h:number,description:string)=>{
    const item=district(id,name,x+w/2,y,description);item.bounds={x,y,w,h};return item;
  };
  const faction=(defId:string,race?:string,css?:string)=>{
    const id=s.factions.length,def=FACTIONS[defId];
    const f:Faction={id,defId,...(race?{race}:{}),name:def.name,color:css?parseInt(css.slice(1),16):def.color,css:css??def.css,res:{food:5000,mat:5000,ess:3000},alive:true,
      discoveries:defId==='kin'?Object.keys(DISCOVERIES).filter(k=>(!DISCOVERIES[k].cultures||DISCOVERIES[k].cultures!.includes('kin'))&&!DISCOVERIES[k].relic&&!DISCOVERIES[k].needsFlag):[...(def.ai?.research??[])],
      flags:{},truce:{},peace:{},opinion:{},diploCooldown:{},stats:{unitsLost:0,kills:0,captured:0},
      ai:def.ai?{thinkAt:5,attackAt:90,attacks:0,targetSettlementId:null,lastExpand:0,sporeAt:90,demandAt:360,expedition:null,diploAt:60}:null};
    s.factions.push(f);return id;
  };
  faction('kin','humans',PLAYER_COLORS[0]);faction('spore');faction('glass');faction('beast');
  const orc=faction('orcs'),dwarf=faction('dwarves'),elf=faction('elves');
  const colors=[0,...PLAYER_COLORS.slice(1).map(css=>faction('kin','humans',css))];
  for(const f of s.factions)if(f.defId==='kin'&&f.id!==0){f.peace[0]=true;f.name=`Ludzie · barwa ${colors.indexOf(f.id)+1}`;}
  // obrońcy próby oblężenia (sim/mines-showcase): ludzie bez pokoju z graczem, więc w próbie działania walczą
  const foe=faction('kin','humans',PLAYER_COLORS[3]);s.factions[foe].name='Ludzie · obrońcy próby oblężenia';
  s.factions[0].flags.sporesong=1;s.factions[0].flags.amberStock=AMBER.capacity;s.factions[0].flags.amberKnown=1;
  const settlement=(f:number,x:number,y:number,level:number,name:string,d:string,capital=false):Settlement=>{
    const st=createSettlement(s,f,x,y,capital);st.level=level;st.pop=level===3?28:level===2?18:10;st.name=name;
    if(level>1)st.spec='fortress';
    add({id:`settlement.${st.id}`,name,category:'settlement',district:d,x,y,entityId:st.id,description:`${fdef(s,f).name}. Poziom ${level}. Zwykły panel osady i rzeczywiste interakcje.`});return st;
  };
  const building=(type:string,st:Settlement,x:number,y:number,d:string,progress=1)=>{
    const b=makeBuilding(s,type,st.faction,st.id,x,y,progress);s.buildings.push(b);
    if(!BUILDINGS[type].wall||BUILDINGS[type].gate||!s.showcase!.items.some(i=>i.district===d&&i.category==='building'&&i.name===buildingName(s,st.faction,type)))
      add({id:`building.${b.id}`,name:buildingName(s,st.faction,type),category:'building',district:d,x,y,entityId:b.id,description:(FACTIONS[s.factions[st.faction].defId].buildings?.[type]??BUILDINGS[type]).desc});
    return b;
  };
  const unit=(type:string,f:number,x:number,y:number,d:string)=>{
    const u=spawnUnit(s,type,f,x+.5,y+.5);u.stance='defensive';u.bound=true;
    add({id:`unit.${u.id}`,name:unitName(s,f,type),category:'unit',district:d,x,y,entityId:u.id,description:UNITS[type].desc});return u;
  };

  area('growth','Rozwój osad Ludzi',3,3,56,44,'Osada, Gród i Warownia; rozbudowa w toku, chaty luźne i zwarte. Specjalizacje gospodarcze są przy zakładach, Stadnina przy hodowli.');
  const homes=[settlement(0,12,15,1,'Osada','growth',true),settlement(0,31,15,2,'Gród · Twierdza','growth'),settlement(0,48,17,3,'Warownia · Twierdza','growth')];
  for(const st of homes){building('huts',st,st.x-3,st.y+3,'growth');building('huts',st,st.x-2,st.y+4,'growth');building('barracks',st,st.x+3,st.y+3,'growth');}
  const raising=settlement(0,13,36,1,'Osada → Gród · rozbudowa','growth');raising.raise={level:2,left:30,total:60,spec:'forge'};
  building('tower',raising,19,35,'growth',.55);
  area('buildings','Budowle i zaplecze',61,3,54,44,'Bieżące modele budowli. Poziomy zakładów oraz Stajni są w ich własnych obszarach; tu nie dublujemy tych samych modeli.');
  const catalog=settlement(0,67,12,3,'Zaplecze katalogu','buildings');
  Object.keys(BUILDINGS).filter(t=>t!=='hearth'&&BUILDINGS[t].buildable&&!WORK_TIERS[t]&&t!=='stables'&&!BUILDINGS[t].wall).forEach((type,i)=>{
    const x=67+(i%5)*9,y=21+Math.floor(i/5)*7;
    if(type==='nets')patch(x,y,1,1,T.LOW);building(type,catalog,x,y,'buildings');
  });
  area('army','Wojsko i barwy graczy',117,3,54,44,'Wojsko Ludzi z katapultą, wóz zaopatrzenia i cztery barwy graczy. Katapulta z bursztynowym rdzeniem stoi w obszarze oblężenia z żelazem.');
  trainableFor(s,0).forEach((type,i)=>unit(type,0,122+(i%5)*10,12+Math.floor(i/5)*7,'army'));
  unit('supply_cart',0,133,34,'army');
  colors.forEach((f,i)=>{const u=unit('warden',f,143+i*7,40,'army');s.showcase!.items.find(e=>e.entityId===u.id)!.name=`Strażnik · barwa gracza ${i+1}`;});

  area('fortifications','Wszystkie fortyfikacje',173,3,76,44,'Sześć rzeczywiście różnych stylów: Ludzie, Grzybnia, Szklani, Orkowie, Krasnoludy i obecne Elfy. Mury, narożniki, wieże i cztery kierunki bram.');
  [0,1,2,orc,dwarf,elf].forEach((f,i)=>{
    const cx=185+(i%3)*25,cy=12+Math.floor(i/3)*20,name=FACTIONS[s.factions[f].defId].short;
    const st=settlement(f,cx,cy,2,name,'fortifications');
    for(let dy=-3;dy<=3;dy++)for(let dx=-5;dx<=5;dx++)if(Math.abs(dx)===5||Math.abs(dy)===3)
      building(dy===-3&&Math.abs(dx)===5?'tower':(dx===0&&dy===3)||(dx===5&&dy===0)?'gate':'wall',st,cx+dx,cy+dy,'fortifications');
    for(let j=0;j<5;j++)for(const sign of [-1,1])building(j===2?'gate':'wall',st,cx+sign*(5-j),cy+5+j,'fortifications');
    s.showcase!.items.find(e=>e.entityId===st.id)!.bounds={x:cx-8,y:cy-7,w:16,h:19};
  });

  // Siedziby wszystkich pięciu społeczności stoją w jednym rzędzie, każda z własnym krajobrazem.
  AI_FACTIONS.forEach((d,i)=>{
    const f=s.factions.find(f=>f.defId===d)!.id,cx=26+i*50,cy=69,def=FACTIONS[d];
    area(d,def.name,cx-23,50,46,42,def.desc);
    const biome=d==='orcs'?B.ASHLAND:d==='dwarves'?B.HIGHLANDS:d==='spore'?B.MYCELIUM:d==='elves'?B.ELDERWOOD:-1;
    patch(cx,cy,21,14,d==='glass'?T.GLASS:d==='spore'||d==='elves'?T.FOREST:T.MEADOW,biome);
    if(d==='dwarves'||d==='orcs'){patch(cx-12,cy-5,7,5,d==='dwarves'?T.HILLS:T.FOREST,biome);patch(cx+13,cy-7,6,3,d==='dwarves'?T.FOREST:T.HILLS,biome);}
    if(d==='spore'||d==='elves')patch(cx,cy,5,3,T.MEADOW,biome);
    const st=settlement(f,cx,cy,def.capitalLevel??2,def.short,d,true);
    // Katalog budowli SI, a nie tylko podzbiór najczęściej stawiany przez jej algorytm.
    const types=Object.keys(def.buildings??{}).filter(t=>t!=='hearth'&&!BUILDINGS[t].wall);
    const slots=[-10,-3,5,12].flatMap((dy,row)=>[0,1,2,3,4].filter(col=>row!==1||col!==2).map(col=>({x:cx-17+col*8,y:cy+dy})));
    if(types.length>slots.length)throw Error(`${def.name}: powiększ obszar wystawy dla ${types.length} modeli budowli.`);
    types.forEach((t,j)=>building(t,st,slots[j].x,slots[j].y,d));
    const troops=[...def.trainable,...(d==='dwarves'?['dwarf_caravan']:d==='elves'?['elf_guide']:d==='glass'?['glass_procession']:[])];
    troops.forEach((t,j)=>unit(t,f,cx-18+j*5,cy+19,d));
    if(d==='spore')for(let y=cy-12;y<cy+12;y++)for(let x=cx-20;x<cx+20;x++)s.map.creep[y*W+x]=f;
    if(biome>0)add({id:`biome.home.${biome}`,name:BIOMES[biome].name,category:'terrain',district:d,x:cx+17,y:cy+9,description:BIOMES[biome].desc});
  });

  area('sites','Lokacje i Strażnice',3,94,56,60,'Każda lokacja poza siedliskami (te są przy stworzeniach). Strażnica opuszczona i obsadzona.');
  Object.values(SITES).filter(def=>!isLairType(def.id)).forEach((def,i)=>{
    const x=9+(i%4)*13,y=104+Math.floor(i/4)*8;
    if(def.placement==='coast'||def.placement==='far')patch(x,y-2,2,0,T.DEEP);
    if(def.placement==='glass')patch(x,y,2,1,T.GLASS);
    const site={id:newId(s),type:def.id,x,y,visited:false,data:{},hp:def.hostileHp??0};s.sites.push(site);
    add({id:`site.${site.id}`,name:def.name,category:'site',district:'sites',x,y,entityId:site.id,description:def.desc});
    if(def.id==='legion'||def.id==='eye')for(let g=0;g<(def.id==='legion'?2:1);g++){const guard=spawnUnit(s,'warden_of_deep',3,x-1.5+g*4,y+.5);guard.bound=true;guard.stance='defensive';}
  });
  const held={id:newId(s),type:WATCHTOWER,x:48,y:147,visited:false,data:{},hp:WATCHTOWER_HP,hold:{f:0,p:1,held:true,by:-1,quiet:false}};s.sites.push(held);
  add({id:`site.${held.id}`,name:`${SITES[WATCHTOWER].name} · obsadzona`,category:'site',district:'sites',x:held.x,y:held.y,entityId:held.id,description:'Proporzec załogi, ziemie i ostrzał. Prawdziwe reguły obsadzania i fortyfikowania Strażnicy.'});
  for(let x=44;x<=52;x++)s.buildings.push(makeBuilding(s,x===48?'gate':x===44||x===52?'tower':'wall',0,homes[0].id,x,151,1));

  area('terrain','Podłoża i środowisko',61,94,56,60,'Wszystkie podłoża. Porównanie mułu i wyrębu; pełne biomy oglądaj przy siedzibach SI i dzikich siedliskach. Mgłę zmienisz suwakiem.');
  TERRAIN.forEach((def,i)=>{const x=71+(i%3)*18,y=107+Math.floor(i/3)*14;patch(x,y,7,5,def.id);add({id:`terrain.${def.id}`,name:def.name,category:'terrain',district:'terrain',x,y,description:def.desc});});
  for(let y=102;y<=112;y++)for(let x=82;x<=96;x++)s.map.silt[y*W+x]=.9;
  for(let y=116;y<=126;y++)for(let x=64;x<=78;x++)s.map.cut[y*W+x]=(x-64)/14;

  area('works','Zakłady i specjalizacje',119,94,64,60,'Każdy poziom zakładów, rozbudowy wszystkich trzech rodzajów w toku oraz Gród i Warownia Spichlerza, Warsztatu i Portu Mgły. Kliknij obiekt, aby sprawdzić rzeczywisty sposób pracy.');
  ['granary','forge','port'].forEach((spec,i)=>{
    const cx=129+i*21,st=settlement(0,cx,112,3,`Warownia · ${SPECS[spec].name}`,'works');st.spec=spec;
    const grod=settlement(0,cx,132,2,`Gród · ${SPECS[spec].name}`,'works');grod.spec=spec;
    const type=['farm','lumber','condenser'][i];
    if(type==='lumber')patch(cx,107,8,4,T.FOREST);if(type==='condenser')patch(cx,118,8,3,T.LOW);
    for(let tier=1;tier<=WORK_TIERS[type].length+1;tier++){
      const points=type==='farm'?[[cx,116],[cx-4,114],[cx+3,115]]:type==='lumber'?[[cx-4,108],[cx,107],[cx+4,108]]:[[cx-4,116],[cx,117],[cx+4,116]];
      const [x,y]=points[tier-1],b=building(type,st,x,y,'works');b.tier=tier;
      const def=WORK_TIERS[type][tier-2],item=s.showcase!.items.find(e=>e.entityId===b.id)!;b.workers=def?.workers??BUILDINGS[type].workers;
      item.name=`${def?.name??BUILDINGS[type].name} · poziom ${tier}`;item.description=def?`${def.desc} ${def.look}`:BUILDINGS[type].desc;
    }
    {const b=building(type,st,type==='farm'?cx+3:type==='lumber'?cx-5:cx,type==='farm'?109:type==='lumber'?115:107,'works');b.tier=i===0?2:1;b.workers=WORK_TIERS[type][b.tier-2]?.workers??BUILDINGS[type].workers;const next=WORK_TIERS[type][b.tier-1];b.upgrade={tier:b.tier+1,left:next.time/2,total:next.time};const item=s.showcase!.items.find(e=>e.entityId===b.id)!;item.name=`${WORK_TIERS[type][b.tier-2]?.name??BUILDINGS[type].name} → ${next.name} · rozbudowa w toku`;item.description=next.desc;}
    building('huts',st,cx-2,110,'works');building('huts',st,cx+2,110,'works');
    // Wyrąb w trzech stanach składu (gramatyka rozbudowy, plan z 25.10): postój, praca i pełny magazyn innej barwy
    if(type==='lumber'){
      patch(cx,138,8,2,T.FOREST);
      const lodge=WORK_TIERS.lumber[0];
      const state=(owner:Settlement,x:number,workers:number,name:string,description:string)=>{
        const b=building('lumber',owner,x,137,'works');b.tier=2;b.workers=workers;
        Object.assign(s.showcase!.items.find(e=>e.entityId===b.id)!,{name:`${lodge.name} · ${name}`,description});
      };
      state(grod,cx-5,0,'postój','Brak drwali: osada nie ma wolnych mieszkańców albo zakład zalała mgła. Pusty plac przed chatą, nikt nie rąbie.');
      state(grod,cx,lodge.workers,'praca','Drwal rąbie przy pniaku, a sąg przed chatą rośnie z poziomem zakładu: najniższy przy Wyrębie, najwyższy przy Ciesielni.');
      const full=settlement(colors[1],cx+8,141,1,'Osada · magazyn materiałów pełny','works');
      state(full,cx+6,lodge.workers,'magazyn pełny','Magazyn materiałów państwa jest pełny, więc nowe drewno przepada. Przepełniony skład z kłodami wokół to znak, żeby wydać materiały albo powiększyć magazyny.');
    }
  });
  herdsShowcase(s,orc,{add,district,patch,settlement,building,unit},{x:187,y:94});
  wildlifeShowcase(s,{add,district,patch},{life:{x:3,y:160},rim:{x:83,y:160}});
  area('creatures','Wędrowcy i stworzenia Mgły',185,148,64,21,'Rzadkie istoty i wędrowcy. Dzikie siedliska oraz ich stany mają osobne, sąsiednie obszary.');
  Object.keys(UNITS).filter(t=>!HISTORICAL_UNITS.has(t)&&!s.units.some(u=>u.type===t)).forEach((t,i)=>unit(t,3,192+(i%4)*15,155+Math.floor(i/4)*10,'creatures'));
  const sb=s.units.find(u=>u.type==='shellback')!;s.flags.shellbackRestUntil=45;s.flags.shellbackStops=0;
  for(let i=0;i<6;i++){const a=(20+i*28)*Math.PI/180;const u=spawnUnit(s,'warden',0,sb.x+Math.cos(a)*2.8,sb.y+Math.sin(a)*2.8);u.stance='defensive';}
  minesShowcase(s,{add,district,patch,settlement,building,unit},{x:155,y:174},colors[1],foe);
  area('workshop','Wolny plac prób',3,234,246,48,'Jeden duży, pusty plac na własne próby. Edytor działa również na całej pozostałej mapie.');

  if(archive){
    area('archive','Archiwum · dawna oprawa i karawana',3,288,246,44,'Wyłącznie zgodność dawnych zapisów. To nie są dodatkowi gracze ani mechaniki nowych partii. Obecne Elfy są w rzędzie społeczności SI.');
    ['orcs','elves','dwarves'].forEach((race,i)=>{
      const f=faction('kin',race,RACES[race as keyof typeof RACES].css);s.factions[f].peace[0]=true;s.factions[f].name=`${RACES[race as keyof typeof RACES].name} · archiwum`;
      const cx=24+i*68,st=settlement(f,cx,300,3,s.factions[f].name,'archive');
      ['barracks','tower','stables'].forEach((t,j)=>building(t,st,cx-9+j*9,305,'archive'));
      FACTIONS.kin.trainable.forEach((t,j)=>unit(t,f,cx-14+(j%5)*7,315+Math.floor(j/5)*5,'archive'));
    });
    const u=unit('caravan',3,237,302,'archive');s.showcase!.items.find(e=>e.entityId===u.id)!.name+=' · dawne światy';s.flags.caravanGoal=homes[0].id;
  }
  for(const type of Object.keys(UNITS).filter(t=>!HISTORICAL_UNITS.has(t)))if(!s.showcase!.items.some(i=>i.category==='unit'&&s.units.some(u=>u.id===i.entityId&&u.type===type))){
    const u=s.units.find(u=>u.type===type)!;add({id:`unit.${u.id}`,name:unitName(s,u.faction,type),category:'unit',district:s.showcase!.items.find(i=>i.category==='site'&&Math.hypot(i.x-u.x,i.y-u.y)<3)?.district??'creatures',x:u.x,y:u.y,entityId:u.id,description:UNITS[type].desc});
  }
  // Powiązania i katalog pochodzą z faktycznych obiektów, nie z liczb dzielnic.
  for(const st of s.settlements){st.pop=Math.min(st.pop,housing(s,st));st.garrison=garrisonMax(s,st);}
  // wystawa pokazuje zwykłą pracę zakładów gracza: zapas materiałów tuż pod pojemnością (Zapasy znów go przepełniają)
  s.factions[0].res.mat=Math.min(s.factions[0].res.mat,storageCap(s,0,'mat')-200);
  s.factionStories={guides:[],pilgrimages:[],nests:s.buildings.filter(b=>b.type==='spore_nest').map(b=>({id:b.id,faction:b.faction,x:b.x,y:b.y,exhausted:false,nextSpawn:90}))};
  rebuildIndex(s);return s;
}
