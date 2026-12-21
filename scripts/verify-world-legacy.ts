// Kontynuacja rzeczywistych zapisów utworzonych przez poprzednią wersję, nie porównanie nowych map.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { migrate } from '../src/sim/save';
import { prime, tick } from '../src/sim/sim';
import { fxQueue } from '../src/sim/world';
import type { GameState } from '../src/sim/types';

const base = process.argv.find(a=>a.startsWith('--base='))?.slice(7) ?? '2222079';
const dir = resolve('test-results/world-factions',`legacy-${Date.now()}`);
mkdirSync(dir,{recursive:true});
const archive=resolve(dir,'source.tar');
execFileSync('git',['archive','--format=tar','-o',archive,base,'src']);
execFileSync('tar',['-xf',archive,'-C',dir]);
const load=(name:string)=>import(pathToFileURL(resolve(dir,'src/sim',name+'.ts')).href);
const oldMap=await load('mapgen'), oldSim=await load('sim'), oldWorld=await load('world');
const snap=(s:GameState)=>{const copy={...s};delete (copy as Partial<GameState>).version;return JSON.stringify(copy);};
const compare=(a:GameState,b:GameState,label:string)=>{
  if(snap(a)===snap(b))return;
  const diffs:string[]=[];
  const walk=(x:unknown,y:unknown,p:string)=>{if(diffs.length>=8||p==='version')return;if(x===y)return;if(x&&y&&typeof x==='object'&&typeof y==='object'){for(const k of new Set([...Object.keys(x),...Object.keys(y)]))walk((x as Record<string,unknown>)[k],(y as Record<string,unknown>)[k],p?p+'.'+k:k);}else diffs.push(p+': '+JSON.stringify(x)+' -> '+JSON.stringify(y));};
  walk(a,b,'');writeFileSync(resolve(dir,'mismatch-old.json'),JSON.stringify(a));writeFileSync(resolve(dir,'mismatch-current.json'),JSON.stringify(b));
  throw Error(label+'\n'+diffs.join('\n'));
};
const results=[];
for(const count of [2,4])for(const seed of [777,4242]){
  const a=oldMap.createWorld(seed,.85,{names:['A','B','C','D'].slice(0,count),aiCount:2,races:['orcs','elves','dwarves','humans'].slice(0,count)}) as GameState;
  const b=migrate(JSON.parse(JSON.stringify(a)));
  oldSim.prime(a);prime(b);
  for(let i=0;i<6000;i++){
    oldSim.tick(a);tick(b);oldWorld.fxQueue.length=0;fxQueue.length=0;
    if(i%500===0)compare(a,b,`Stary zapis: ${count} graczy, ${seed}, krok ${i}`);
  }
  compare(a,b,'Stan końcowy');
  const row={players:count,seed,ticks:6000,state:'identical',sha256:createHash('sha256').update(snap(b)).digest('hex')};
  results.push(row);console.log(JSON.stringify(row));
}
writeFileSync('test-results/world-factions/legacy-results.json',JSON.stringify({base,results},null,2));
