// Izolowana próba sufitu gospodarki, nie zapis rozegranej partii. Brak wojen, rekrutacji i przypływów.
import { mkdirSync, writeFileSync } from 'node:fs';
import { realm } from './recruit-fixture';
import { realmTick } from '../src/sim/realm';
import { updateEconomy } from '../src/sim/economy';
import { derived, fxQueue } from '../src/sim/world';
import { storageCap } from '../src/sim/specs';
const label=process.argv.find(x=>x.startsWith('--label='))?.slice(8)??'current';
if(!/^[a-z-]+$/.test(label))throw Error('Nieprawidłowa etykieta wyniku');
const results=[];
for(const towns of [3,4,8])for(const kind of ['mature','empty-outposts'] as const){
  const s=realm([towns,1],{pop:30,standing:0});s.flags.realm=1;
  if(kind==='empty-outposts'){
    const first=s.settlements.find(st=>st.faction===0)!.id;
    const over=s.settlements.filter(st=>st.faction===0&&st.id!==first);
    for(const st of over){st.level=1;st.pop=3;st.spec=null;}
    s.buildings=s.buildings.filter(b=>b.faction!==0||b.settlementId===first||b.type==='hearth');
  }
  realmTick(s);s.factions[0].res={food:100,mat:100,ess:100};
  let producedMat=0,discardedMat=0,producedEss=0;
  for(let k=0;k<3600;k++){
    const mat=s.factions[0].res.mat;s.time++;realmTick(s);updateEconomy(s,1);
    const r=derived(s).rates[0];producedMat+=r.mat;producedEss+=r.ess;
    discardedMat+=Math.max(0,mat+r.mat-storageCap(s,0,'mat'));fxQueue.length=0;
  }
  results.push({towns,kind,seconds:3600,matPerMinuteAtEnd:+(derived(s).rates[0].mat*60).toFixed(2),
    foodPerMinuteAtEnd:+(derived(s).rates[0].food*60).toFixed(2),producedMat:Math.round(producedMat),discardedMat:Math.round(discardedMat),
    producedEss:Math.round(producedEss),population:+s.settlements.filter(st=>st.faction===0).reduce((n,st)=>n+st.pop,0).toFixed(2),stock:s.factions[0].res});
}
mkdirSync('test-results/supply-economy',{recursive:true});
writeFileSync(`test-results/supply-economy/${label}.json`,JSON.stringify({label,limitations:'Controlled capacity fixture: no player actions, recruits, wars, deliveries or tides; not a match balance result.',results},null,2));
console.log(JSON.stringify(results,null,2));
