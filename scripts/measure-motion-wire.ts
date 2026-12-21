// Prawdziwy serwer i WebSocket na loopback; nadal nie pomiar tunelu ani FPS.
import { execFileSync } from 'node:child_process';
import { mkdir,mkdtemp,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { WebSocket } from 'ws';
import { PROTOCOL } from '../src/net/protocol';
import { createHost } from '../server/index';
import type { GameState } from '../src/sim/types';

const base='f7635624a012ad6d662c34499ef6f79264109401';
const dir=resolve('test-results/wire-baseline');await mkdir(dir,{recursive:true});
const archive=resolve(dir,'source.tar');
execFileSync('git',['archive','--format=tar','-o',archive,base,'server','src']);
execFileSync('tar',['-xf',archive,'-C',dir]);
const old=await import(pathToFileURL(resolve(dir,'server/index.ts')).href) as {createHost:typeof createHost};
class Client {
  ws:WebSocket;seq=0;messages:{at:number;size:number;value:any}[]=[];
  constructor(url:string){this.ws=new WebSocket(url.replace('http:','ws:')+'/socket',{headers:{origin:url}});
    this.ws.on('message',raw=>this.messages.push({at:performance.now(),size:Buffer.byteLength(String(raw)),value:JSON.parse(String(raw))}));}
  async join(id:string,token:string,name:string){await new Promise<void>((ok,no)=>{if(this.ws.readyState===WebSocket.OPEN)ok();else{this.ws.once('open',ok);this.ws.once('error',no);}});this.ws.send(JSON.stringify({type:'join',id,token,name,protocol:PROTOCOL}));await this.wait(v=>v.type==='joined');}
  send(type:string,body:object={}){this.ws.send(JSON.stringify({type,seq:++this.seq,...body}));return this.seq;}
  async wait(predicate:(value:any)=>boolean){const start=performance.now();while(performance.now()-start<5000){const found=this.messages.find(m=>predicate(m.value));if(found)return found;await new Promise(r=>setTimeout(r,5));}throw Error('Timeout pomiaru sieci');}
  async close(){await new Promise<void>(ok=>{this.ws.once('close',ok);this.ws.close();});}
}
const round=(v:number)=>Number(v.toFixed(3));
const results:object[]=[];
for(const [version,factory]of [['v4',old.createHost],['new',createHost]] as const){
  const host=await factory({port:0,dataDir:await mkdtemp(resolve(tmpdir(),'fog-mp-wire-'))});const clients:Client[]=[];
  try{
    const response=await fetch(host.url+'/api/lobbies',{method:'POST',headers:{origin:host.url,'content-type':'application/json'},body:JSON.stringify({name:'A',maxPlayers:2,aiCount:0,difficulty:.85})});
    const created=await response.json() as {id:string;token:string;inviteUrl:string};
    const a=new Client(host.url),b=new Client(host.url);clients.push(a,b);
    await a.join(created.id,created.token,'A');await b.join(created.id,created.inviteUrl.split('.').pop()!,'B');
    a.send('ready',{ready:true});b.send('ready',{ready:true});await a.wait(v=>v.type==='lobby'&&v.lobby.seats.every((s:any)=>s.ready));
    a.send('start');const start=await a.wait(v=>v.type==='snapshot');
    const state=start.value.state as GameState,u=state.units.find(u=>u.faction===0)!;
    await new Promise(r=>setTimeout(r,2200));
    const samples=a.messages.filter(m=>m.value.type==='motion'),gaps=samples.slice(1).map((m,i)=>m.at-samples[i].at);
    const mean=gaps.reduce((a,b)=>a+b,0)/gaps.length;
    const jitter=Math.sqrt(gaps.reduce((a,b)=>a+(b-mean)**2,0)/gaps.length);
    const rtts:number[]=[];const commandAt=a.messages.length;
    for(let i=0;i<24;i++){
      const at=performance.now(),seq=a.send('command',{command:{kind:'move',units:[u.id],x:u.x+(i%2?2:-2),y:u.y}});
      const ack=await a.wait(v=>v.type==='result'&&v.seq===seq);rtts.push(ack.at-at);
      await new Promise(r=>setTimeout(r,35));
    }
    const commandPackets=a.messages.slice(commandAt);rtts.sort((a,b)=>a-b);
    const row={version,transport:'loopback',motionPackets:samples.length,meanGapMs:round(mean),stddevGapMs:round(jitter),maxGapMs:round(Math.max(...gaps)),commandRttMedianMs:round(rtts[Math.floor(rtts.length/2)]),commandRttMaxMs:round(rtts.at(-1)!),packetsDuring24Orders:commandPackets.length,patchesDuring24Orders:commandPackets.filter(m=>m.value.type==='patch').length,bytesDuring24Orders:commandPackets.reduce((sum,m)=>sum+m.size,0)};
    results.push(row);console.log(JSON.stringify(row));
  }finally{await Promise.all(clients.map(c=>c.close()));await host.close();}
}
await writeFile(resolve('test-results/motion-wire-measurements.json'),JSON.stringify({baseline:base,results},null,2));
