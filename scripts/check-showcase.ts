import { mkdir, writeFile } from 'node:fs/promises';
import { createShowcase } from '../src/sim/showcase';
import { showcaseCoverage } from '../src/sim/showcase-coverage';
import { tiersOf } from '../src/sim/works';
import { BUILDINGS } from '../src/content/buildings';
import { FACTIONS } from '../src/content/factions';
const s=createShowcase(),missing=showcaseCoverage(s);
const inventory={map:{w:s.map.w,h:s.map.h},missing,
  factions:s.factions.filter(f=>f.defId!=='kin'||f.id===0).map(f=>({name:FACTIONS[f.defId].name,units:[...new Set(s.units.filter(u=>u.faction===f.id).map(u=>u.type))],buildings:[...new Set(s.buildings.filter(b=>b.faction===f.id).map(b=>b.type))]})),
  levels:Object.keys(BUILDINGS).filter(t=>tiersOf(t)).map(type=>({type,levels:[1,...tiersOf(type)!.map((_,i)=>i+2)],exhibits:s.buildings.filter(b=>b.type===type).map(b=>({id:b.id,tier:b.tier??1,upgrading:!!b.upgrade}))})),
  items:s.showcase!.items};
await mkdir('test-results/showcase-update',{recursive:true});
await writeFile('test-results/showcase-update/catalog.json',JSON.stringify(inventory,null,2)+'\n');
if(missing.length){console.error('Braki wystawy:\n'+missing.join('\n'));process.exitCode=1;}else console.log(`Pokrycie bieżących katalogów i wariantów: pełne. ${s.map.w} × ${s.map.h}; ${s.showcase!.items.length} pozycji nawigacji. Zestawienie: test-results/showcase-update/catalog.json`);
