import { writeFileSync } from 'node:fs';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { fxQueue } from '../src/sim/world';
import { humanIds } from '../src/sim/player';

const results = [];
for (const players of [1,4]) for (const seed of [777,4242]) {
  const s = createWorld(seed,.85,players === 1 ? undefined : {names:['A','B','C','D'],aiCount:5});
  // Izolacja gospodarki i ekspansji: nieaktywny gracz nie ma udawać rozegranej partii PvP.
  for (const actor of humanIds(s)) for (const f of s.factions) if (f.ai) s.factions[actor].peace[f.id] = true;
  prime(s); const start=performance.now();
  for(let i=0;i<18000;i++){s.events=[];s.outcome=null;tick(s);fxQueue.length=0;}
  const row = {seed,players,seconds:s.time,wallSeconds:+((performance.now()-start)/1000).toFixed(2),factions:s.factions.filter(f=>f.ai).map(f=>({id:f.defId,alive:f.alive,settlements:s.settlements.filter(st=>st.faction===f.id).length,units:s.units.filter(u=>u.faction===f.id).length,food:Math.round(f.res.food),land:s.map.owner.filter(o=>o===f.id).length}))};
  results.push(row); console.log(JSON.stringify(row));
}
const raids=[];
for(const seed of [777,4242]) {
  const s=createWorld(seed,.85);s.factions[0].peace[1]=s.factions[0].peace[2]=true;prime(s);
  for(let i=0;i<18000;i++){s.events=[];tick(s);fxQueue.length=0;}
  const logs=s.log.filter(l=>/Bębny Popielnego|Łupieżcy zabrali/.test(l.text));
  const row={seed,seconds:s.time,warnings:logs.filter(l=>/Bębny/.test(l.text)).length,looting:logs.filter(l=>/Łupieżcy zabrali/.test(l.text)).length};raids.push(row);console.log(JSON.stringify(row));
}
writeFileSync('test-results/world-factions/raids.json',JSON.stringify(raids,null,2));
writeFileSync('test-results/world-factions/expansion.json',JSON.stringify(results,null,2));
