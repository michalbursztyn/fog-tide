import { PROTOCOL } from './protocol';
import { game } from '../game';
import type { Fx, GameState } from '../sim/types';
import { derived, fxQueue, rebuildIndex } from '../sim/world';
import { bindCommands, type Command } from './bridge';
import { sampleTrajectory, type MotionKnot, type OwnedSample } from './trajectory';
import { canReadGzip, OrderedReceiver } from './wire';
import { WorkerDecoder } from './worker-decoder';
import { LatencyDiagnostics } from './diagnostics';
import { MotionInbox, MotionInboxOverflow } from './motion-inbox';
import { applyEntities, type EntityKey } from './entity-patch';
export { applyEntities } from './entity-patch';

/** Próbka w zapisie zwartym [id, seq, prędkość, x0, y0, t1, x1, y1, …] albo jako obiekt. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function unpackOwned(v:unknown):any {
  if(!Array.isArray(v))return v;
  if(v.length<5||(v.length-5)%3!==0||!v.every(n=>typeof n==='number'))return null;
  const knots:[number,number,number][]=[[0,v[3],v[4]]];
  for(let i=5;i<v.length;i+=3)knots.push([v[i],v[i+1],v[i+2]]);
  return {id:v[0],seq:v[1],rate:v[2],x:v[3],y:v[4],knots};
}
export function readOwned(value:unknown):OwnedSample[] {
  if(!Array.isArray(value))return [];
  return value.map(unpackOwned).filter((u):u is OwnedSample=>!!u&&Number.isSafeInteger(u.id)&&Number.isSafeInteger(u.seq)&&u.seq>=0&&
    Number.isFinite(u.x)&&Number.isFinite(u.y)&&Number.isFinite(u.rate)&&u.rate>0&&Array.isArray(u.knots)&&u.knots.length>0&&u.knots.length<=25&&
    u.knots.every((p:unknown,i:number)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&
      (i===0?p[0]===0:p[0]>u.knots[i-1][0])));
}

/** race: rasa miejsca (zajęta wyłącznie przez nie); culture: Grzybnia lub Szklani ze starszej sesji */
/** techniczne zatrzymanie: odtworzona lub wstrzymana sesja, awaria symulacji, rozłączony gracz */
export type LobbyHold = 'restored' | 'suspended' | 'error' | 'disconnect' | 'pause';
export interface LobbyStatus { id:string; started:boolean; maxPlayers:number; aiCount:number; difficulty:number; speed:number; paused:boolean; hold?:LobbyHold|null; holdUntil?:number; savedAt:number; vote:null|{speed:number;count:number}; protocol?:number; dedicated?:boolean; seats:{name:string;ready:boolean;race?:string;culture?:string;connected:boolean;alive:boolean}[] }
interface Credential { id:string; token:string }
interface MotionInput { base?: number; serial?: number; tick: number; time: number; speed: number; units: unknown[]; owned?: unknown; gone?: unknown }
const ENTITY_KEYS:EntityKey[]=['units','buildings','settlements','sites','factions'];
const STORAGE='przyplyw.multiplayer.credentials';
const timing=()=>({count:0,total:0,max:0,over250:0,over1000:0,maxAt:0,maxGame:null as number|null});
type DiagnosticKind='ping'|'command'|'motion';
interface DiagnosticIncident {kind:DiagnosticKind;ms:number;at:number;game:number|null}
const diagnostic=()=>({started:Date.now(),last:Date.now(),disconnects:0,lastDisconnect:0,lastDisconnectGame:null as number|null,ping:timing(),command:timing(),motion:timing(),incidents:[] as DiagnosticIncident[],messages:0,handleMs:0,decodeMs:0,wireFrames:0,wireBytes:0,maxFrame:0,jsonUnits:0,sent:0,accepted:0,rejected:0,notSent:0});
const wireEncoder=new TextEncoder();
const gameClock=(time:number|null)=>time===null?'brak czasu gry':`${Math.floor(time/60)}:${String(Math.floor(time%60)).padStart(2,'0')} gry`;
const incidentPlace=(at:number,time:number|null)=>`${gameClock(time)}, ${new Date(at).toISOString()}`;
export class NetworkClient {
  readonly processing={handleMs:0,messages:0,decodeMs:0};
  socket:WebSocket|null=null;
  lobby:LobbyStatus|null=null;
  host=false;
  manager=false;
  inviteUrl='';
  actor=0;
  seat=0;
  connectionMessage='';
  private seq=0;
  private revision=0;
  private credential:Credential|null=null;
  private intentional=false;
  private retry:ReturnType<typeof setTimeout>|null=null;
  private attempt=0;
  private motionTick=-1;
  private motionSerial=-1;
  /** ostatnie trasy własnych jednostek: z nich odtwarzamy ich położenie w widoku między patchami */
  private ownedModels=new Map<number,{time:number;knots:readonly MotionKnot[]}>();
  private motionInbox=new MotionInbox<MotionInput>();
  private latestMotion:{units:{id:number;x:number;y:number}[];time:number}|null=null;
  private goneOwned=new Set<number>();
  private receiver:OrderedReceiver|null=null;
  private decoder:WorkerDecoder|null=null;
  private pingTimer:ReturnType<typeof setInterval>|null=null;
  private pingPending:{id:number;at:number}|null=null;
  private pingId=0;
  private pingMs=0;
  private pingJitter=0;
  private pingSamples=0;
  private commandSent=new Map<number,number>();
  private commandRtt=0;
  private commandSamples=0;
  private statsSince=0;
  private statsBytes=0;
  private statsPackets=0;
  private bytesPerSec=0;
  private motionHz=0;
  // Wyłącznie pamięć lokalnego klienta. Id służy do resetu, nigdy do eksportu.
  private diagnosticSession='';
  private diagnostic=diagnostic();
  private latency = new LatencyDiagnostics();
  private visibilityListener: (() => void) | null = null;
  private serverDiagnostics = false;
  private diagnosticWait: { resolve(): void; timer: ReturnType<typeof setTimeout> } | null = null;
  private lastDiagnosticMotion=0;
  diagnosticsText():string {
    const d=this.diagnostic;
    if(!this.diagnosticSession)return 'Diagnostyka lokalnego klienta: brak danych.';
    const line=(label:string,v:ReturnType<typeof timing>)=>`${label}: ${v.count?`próbek ${v.count}, średnio ${(v.total/v.count).toFixed(1)} ms, maksimum ${v.max.toFixed(1)} ms; co najmniej 250 ms: ${v.over250}, w tym co najmniej 1000 ms: ${v.over1000}; maksimum przy ${incidentPlace(v.maxAt,v.maxGame)}`:'brak danych'}`;
    const labels:Record<DiagnosticKind,string>={ping:'Ping RTT',command:'Odpowiedź na rozkaz',motion:'Przerwa ruchu'};
    return [
      'Diagnostyka lokalnego klienta (od otwarcia sesji w tej karcie; serwer ma osobną sekcję):',
      `Zakres: ${new Date(d.started).toISOString()} — ${new Date(d.last).toISOString()}`,
      line('Ping RTT',d.ping),line('Rozkaz → odpowiedź (także odmowy)',d.command),line('Odstępy próbek ruchu',d.motion),
      `Nieoczekiwane rozłączenia: ${d.disconnects}`,
      ...(this.receiver?[`Bieżące połączenie, odbiór: stan ${this.receiver.metrics.stateFrames}, ruch ${this.receiver.metrics.motionFrames}, szybkie odpowiedzi ${this.receiver.metrics.fastControls}; maks. oczekiwanie kolejki ${this.receiver.metrics.maxQueueMs.toFixed(1)} ms; bufor maks. ${this.receiver.metrics.maxPendingBytes} B.`]:[]),
      ...(this.decoder?[`Bieżące połączenie, dekoder: worker ${this.decoder.stats.workerFrames} ramek, tryb zgodności ${this.decoder.stats.fallbackFrames}; rozpakowane dane ${this.receiver?.metrics.decodedBytes??0} B. Czas dekodowania obejmuje oczekiwanie, nie jest samym CPU.`]:[]),
      ...(d.lastDisconnect?[`Ostatnie rozłączenie: ${incidentPlace(d.lastDisconnect,d.lastDisconnectGame)}`]:[]),
      `Rozkazy: wysłane ${d.sent}, zaakceptowane ${d.accepted}, odrzucone ${d.rejected}, bez odnotowanej odpowiedzi ${Math.max(0,d.sent-d.accepted-d.rejected)}, niewysłane przez brak połączenia ${d.notSent}`,
      `Odbiór WS: ${d.wireFrames} ramek, ${d.wireBytes} B danych, największa ${d.maxFrame} B (bez narzutu WS/TLS); JSON po rozpakowaniu ${d.jsonUnits} znaków UTF-16`,
      `Obsługa: ${d.messages} wiadomości, łącznie ${d.handleMs.toFixed(1)} ms; dekodowanie z oczekiwaniem ${d.decodeMs.toFixed(1)} ms`,
      ...(d.incidents.length?['Największe zarejestrowane skoki (maks. 5; czas gry to stan klienta przy odbiorze):',...d.incidents.map(i=>`  ${labels[i.kind]} ${i.ms.toFixed(1)} ms · ${incidentPlace(i.at,i.game)}`)]:[]),
      'Przerwy ruchu mogą obejmować uśpienie lub przeciążenie tej karty; nie są samodzielnym pomiarem internetu. Brak odpowiedzi może obejmować rozłączenie i ograniczoną pamięć rozkazów.',
      this.latency.text(),
    ].join('\n');
  }
  withInput<T>(timestamp: number, work: () => T): T { return this.latency.withInput(timestamp, work); }
  recordFrame(begin: number): void { if (this.socket?.readyState === WebSocket.OPEN && game.state?.network) this.latency.frame(performance.now(), performance.now() - begin, game.state.time); }
  async refreshDiagnostics(): Promise<void> {
    if(!this.serverDiagnostics||!game.state?.network||this.socket?.readyState!==WebSocket.OPEN)return;
    this.finishDiagnosticWait();
    await new Promise<void>(resolve=>{this.diagnosticWait={resolve,timer:setTimeout(()=>this.finishDiagnosticWait(),500)};this.send('diagnostics');});
  }
  private finishDiagnosticWait():void {const pending=this.diagnosticWait;this.diagnosticWait=null;if(pending){clearTimeout(pending.timer);pending.resolve();}}
  metrics():{pingMs:number;pingLabel:string;pingJitter:number;motionHz:number;bytesPerSec:number;commandLabel:string}{

    return {
      pingMs:Math.round(this.pingMs),
      pingLabel:!this.pingSamples?'brak danych':this.pingMs<1?'<1 ms':Math.round(this.pingMs)+' ms',
      pingJitter:Math.round(this.pingJitter),
      motionHz:Math.round(this.motionHz*10)/10,bytesPerSec:Math.round(this.bytesPerSec),
      commandLabel:this.commandSamples?Math.round(this.commandRtt)+' ms':'brak danych'};
  }
  private recordPacket(size:number,motion:boolean,now:number):void{
    this.diagnostic.jsonUnits+=size;
    if(!this.statsSince)this.statsSince=now;
    if(motion)this.statsPackets++;
    const elapsed=now-this.statsSince;
    if(elapsed>=1500){
      this.bytesPerSec=this.statsBytes*1000/elapsed;
      this.motionHz=this.statsPackets*1000/elapsed;
      this.statsBytes=0;this.statsPackets=0;this.statsSince=now;
    }
  }
  private recordTiming(kind:DiagnosticKind,ms:number):void {
    if(!Number.isFinite(ms)||ms<0)return;
    const d=this.diagnostic,sample=d[kind],at=Date.now(),time=game.state?.network?game.state.time:null;
    sample.count++;sample.total+=ms;
    if(sample.count===1||ms>sample.max){sample.max=ms;sample.maxAt=at;sample.maxGame=time;}
    if(ms>=250)sample.over250++;
    if(ms>=1000)sample.over1000++;
    if(ms>=250){d.incidents.push({kind,ms,at,game:time});d.incidents.sort((a,b)=>b.ms-a.ms);d.incidents.length=Math.min(5,d.incidents.length);}
  }
  onStatus:()=>void=()=>{};
  onReturnLink:(url:string)=>void=()=>{};
  get resumeCredential():Credential|null {return this.credential;}
  readCredentials():Credential[] {try{
    const value=JSON.parse(localStorage.getItem(STORAGE)??'[]');if(!Array.isArray(value))return [];
    return value.filter(c=>c&&typeof c.id==='string'&&/^[a-f0-9]{16}$/.test(c.id)&&typeof c.token==='string'&&/^[A-Za-z0-9_-]{20,80}$/.test(c.token)).slice(0,16).map(c=>({id:c.id,token:c.token}));
  }catch{return [];}}
  private forget(c:Credential|null):void {if(!c)return;try{localStorage.setItem(STORAGE,JSON.stringify(this.readCredentials().filter(v=>v.id!==c.id)));}catch{/* bez zapisu w przeglądarce nie ma czego usuwać */}}
  /** zwalnia miejsce i rasę w lobby przed startem (gospodarz tylko się rozłącza) */
  leaveLobby():void {
    if(this.lobby&&!this.lobby.started&&!this.host&&this.socket?.readyState===WebSocket.OPEN)this.send('leave');
    else this.disconnect();
  }
  private remember(c:Credential):void {try{const all=this.readCredentials().filter(v=>v.id!==c.id);all.unshift({id:c.id,token:c.token});localStorage.setItem(STORAGE,JSON.stringify(all.slice(0,16)));}
    catch{game.emit('toast','Przeglądarka nie zapisała klucza powrotu. Skopiuj osobisty link w menu Sesja.','bad');}}
  async create(name:string,maxPlayers:number,aiCount:number,difficulty:number,dedicated=false):Promise<void> {
    const response=await fetch('/api/lobbies',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,maxPlayers,aiCount,difficulty,dedicated})});
    // Pusta lub nie-JSON-owa odpowiedź znaczy, że ta strona nie działa z serwerem multiplayer
    // (np. uruchomiono zwykły serwer podglądu). Pokazujemy wtedy czytelną instrukcję zamiast błędu parsera.
    const text=await response.text();let data:{error?:string;id?:string;token?:string;inviteUrl?:string}={};
    try{data=text?JSON.parse(text):{};}catch{throw Error('Serwer multiplayer nie odpowiedział. Uruchom graj-multiplayer.bat i otwórz adres z okna serwera.');}
    if(!response.ok)throw Error(data.error??'Nie udało się utworzyć lobby.');
    if(!data.id||!data.token||!data.inviteUrl)throw Error('Serwer odpowiedział nieoczekiwanie. Uruchom graj-multiplayer.bat ponownie.');
    const created={id:data.id,token:data.token};
    this.inviteUrl=data.inviteUrl;this.remember(created);this.connect(created);
  }
  connect(c:Credential,name?:string):void {
    this.finishDiagnosticWait();this.serverDiagnostics=false;
    this.receiver?.close();this.decoder?.close();this.receiver=null;this.decoder=null;
    if(this.diagnosticSession!==c.id){this.diagnosticSession=c.id;this.diagnostic=diagnostic();this.latency=new LatencyDiagnostics();}
    this.latency.connect();
    if (this.visibilityListener && typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.visibilityListener);
    if (typeof document !== 'undefined') { this.visibilityListener=()=>this.latency.visibility(document.hidden); document.addEventListener('visibilitychange',this.visibilityListener); this.visibilityListener(); }
    this.lastDiagnosticMotion=0;
    this.intentional=true;this.socket?.close();if(this.retry)clearTimeout(this.retry);
    if(this.pingTimer)clearInterval(this.pingTimer);
    this.pingTimer=null;this.pingPending=null;
    this.pingSamples=0;this.pingMs=0;this.pingJitter=0;
    this.commandSent.clear();this.commandSamples=0;this.commandRtt=0;
    this.motionTick=-1;this.motionSerial=-1;this.statsSince=0;this.statsBytes=0;this.statsPackets=0;
    this.ownedModels.clear();
    this.motionInbox.reset();this.latestMotion=null;this.goneOwned.clear();
    game.emit('network-motion-clear');
    this.intentional=false;this.credential=c;this.seq=0;this.revision=0;
    const socket=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}/socket`);this.socket=socket;
    socket.binaryType='arraybuffer';
    this.processing.handleMs=this.processing.messages=this.processing.decodeMs=0;
    let authenticated=false,incompatible=false;this.connectionMessage='Łączę z serwerem…';this.onStatus();
    socket.onopen=()=>{
      socket.send(JSON.stringify({type:'join',...c,name,manager:true,streams:2,diagnostics:1,protocol:PROTOCOL,...(canReadGzip()?{wire:'gzip-v1'}:{})}));
      this.pingTimer=setInterval(()=>{
        if(this.socket!==socket||socket.readyState!==WebSocket.OPEN||!this.lobby?.started)return;
        if(this.pingPending&&performance.now()-this.pingPending.at<8000)return;
        const id=++this.pingId;
        this.pingPending={id,at:performance.now()};
        this.send('ping',{id});
      },3000);
    };
    const receive=(data:string,parsed?:unknown,textUnits=data.length)=>{
      if(this.socket!==socket||incompatible)return;
      const begin=performance.now();
      try {
        const now=performance.now();
        const m=parsed===undefined?JSON.parse(data):parsed as ReturnType<typeof JSON.parse>;
        this.recordPacket(textUnits,m.type==='motion',now);
        if(m.type==='joined'){
          this.serverDiagnostics=m.diagnostics===1;
          authenticated=true;this.connectionMessage='';
          this.attempt=0;this.actor=m.actor;this.seat=m.seat;this.host=m.host;this.manager=m.manager===true;this.inviteUrl=m.inviteUrl??'';
          this.credential={id:m.id,token:m.token??c.token};this.remember(this.credential);
        } else if(m.type==='lobby'){
          if(m.lobby.protocol!==PROTOCOL){
            incompatible=true;this.intentional=true;
            this.connectionMessage='Serwer ma inną wersję gry. Odśwież stronę (Ctrl+F5).';
            if(this.pingTimer)clearInterval(this.pingTimer);this.pingTimer=null;
            game.setSpeed(0,true);game.emit('network-error',this.connectionMessage);this.onStatus();socket.close();return;
          }
          this.lobby=m.lobby;this.host=m.host;this.manager=m.manager===true;
          if(m.lobby.paused)this.lastDiagnosticMotion=0;
          // po wyjściu innego gracza z lobby miejsca przesuwają się: serwer podaje nasz aktualny numer
          if(Number.isSafeInteger(m.seat))this.seat=m.seat;
          if(Number.isSafeInteger(m.actor))this.actor=m.actor;
          if(game.remote)game.setSpeed(m.lobby.paused?0:m.lobby.speed,true);
          this.onStatus();
        } else if(m.type==='diagnostics'){
          this.latency.serverSample(m.metrics,now);
          this.finishDiagnosticWait();
        } else if(m.type==='motion'){
          if(this.motionInbox.accept(m))this.applyMotion(m,now);
        } else if(m.type==='pong'){
          if(!this.pingPending||m.id!==this.pingPending.id)return;
          const rtt=now-this.pingPending.at;
          this.recordTiming('ping',rtt);
          if(this.pingMs)this.pingJitter=this.pingJitter*.8+Math.abs(rtt-this.pingMs)*.2;
          this.pingMs=this.pingMs?this.pingMs*.8+rtt*.2:rtt;
          this.pingSamples++;
          this.pingPending=null;
        } else if(m.type==='snapshot'||m.type==='patch'){
          if(m.type==='patch'&&m.revision<=this.revision)return;
          if(m.type==='patch'&&m.baseRevision!==undefined&&m.baseRevision!==this.revision){this.send('snapshot');return;}
          if(m.type==='patch'&&!game.state?.network){this.send('snapshot');return;}
          this.revision=m.revision;
          let s:GameState;
          let visionChanged=m.type==='snapshot',anchorChanged=visionChanged,indexChanged=visionChanged;
          if(m.type==='snapshot'){
            this.latestMotion=null;this.goneOwned.clear();
            s=m.state;
            if(game.state?.network){Object.assign(game.state,s);s=game.state;}else {
              game.remote={save:()=>this.send('save'),quit:()=>this.disconnect()};
              this.prepare(s,true);game.start(s);
            }
          }else {
            s=game.state!;
            const {tiles,network,...rest}=m.state;
            for(const key of ENTITY_KEYS)if(key in rest){indexChanged=applyEntities(s,key,rest[key])||indexChanged;delete rest[key];}
            Object.assign(s,rest);Object.assign(s.network!,network);
            let territory=false,cut=false;
            const dirtyTerrain:number[]=[];
            for(const row of tiles??[]) {
              const [i,t,e,si,o,cr,cu,ex,v,a,habitat]=row;
              if(s.map.terrain[i]!==t||s.map.elev[i]!==e||(s.map.habitat?.[i]??-1)!==(habitat??-1))dirtyTerrain.push(i);
              territory ||= s.map.owner[i]!==o;
              cut ||= Math.floor(s.map.cut[i]*3)!==Math.floor(cu*3);
              visionChanged ||= s.map.explored[i]!==ex||s.network!.visible[i]!==v;
              anchorChanged ||= s.network!.anchor[i]!==a;
              (s.map.habitat??=Array(s.map.w*s.map.h).fill(-1))[i]=habitat??-1;s.map.terrain[i]=t;s.map.elev[i]=e;s.map.silt[i]=si;s.map.owner[i]=o;s.map.creep[i]=cr;s.map.cut[i]=cu;s.map.explored[i]=ex;
              s.network!.visible[i]=v;s.network!.anchor[i]=a;
            }
            const d=derived(s);
            if(dirtyTerrain.length){
              d.terrainVersion++;
              game.emit('terrain-dirty',dirtyTerrain);
            }
            if(territory)d.territoryVersion++;
            if(cut)d.cutVersion++;
          }
          this.prepare(s,m.type==='snapshot',visionChanged,anchorChanged,indexChanged);
          if(m.type==='snapshot'){
            this.motionTick=Math.round(s.time/.1);
            game.emit('network-motion-reset',s.units,s.time,
              this.lobby?.paused?0:this.lobby?.speed??1,performance.now());
            const owned=readOwned(m.owned);
            this.ownedModels=new Map(owned.map(o=>[o.id,{time:s.time,knots:o.knots}]));
            game.emit('network-owned-reset',owned,s.time,
              this.lobby?.paused?0:this.lobby?.speed??1,now);
          }
          const queued=m.type==='snapshot'?this.motionInbox.snapshot(Number.isSafeInteger(m.base)?m.base:0):[];
          for(const motion of queued)this.applyMotion(motion,performance.now());
          this.reconcileMotionState(s);
          // Patch pozycji nigdy nie staje się kolejnym źródłem położenia sprite'a.
          fxQueue.push(...m.fx as Fx[]);game.setSpeed(this.lobby?.paused?0:this.lobby?.speed??1,true);
          this.onStatus();game.emit('network-update');
        }else if(m.type==='result'){
          if(Number.isSafeInteger(m.seq)){
            this.recordCommandRtt(m.seq,now);this.latency.response(m.seq,true,undefined,now,game.state?.time??null);
            game.emit('network-order-response',m.seq,true,now);
          }
          if(m.text)game.emit('toast',m.text,'good');
          if(m.kind==='event')game.emit('network-event-result',m.text);
        }else if(m.type==='left'){
          // miejsce zwolnione na serwerze: klucz powrotu do tego lobby jest już nieważny
          this.forget(this.credential);this.credential=null;this.disconnect();
        }else if(m.type==='error'){
          if(Number.isSafeInteger(m.seq)){
            this.recordCommandRtt(m.seq,now,false);this.latency.response(m.seq,false,m.code,now,game.state?.time??null);
            game.emit('network-order-response',m.seq,false,now);
          }
          game.emit('toast',m.error,'bad');game.emit('network-error',m.error);
          if(!authenticated){this.intentional=true;this.connectionMessage=m.error;socket.close();this.onStatus();}
        }else if(m.type==='invite'){this.inviteUrl=m.url;this.onStatus();}
        else if(m.type==='return-link'){this.onReturnLink(m.url);}
      }catch(error){if(error instanceof MotionInboxOverflow){socket.close(1002,'Brak migawki; ponawiam połączenie');return;}game.emit('toast','Nieprawidłowa aktualizacja. Ponawiam pobranie świata.','bad');this.send('snapshot');}
      finally{const ms=performance.now()-begin;this.processing.handleMs+=ms;this.processing.messages++;this.diagnostic.handleMs+=ms;this.diagnostic.messages++;this.diagnostic.last=Date.now();}
    };
    const decoder=new WorkerDecoder();this.decoder=decoder;
    const incoming=new OrderedReceiver(receive,()=>socket.close(1002,'Nieprawidłowa aktualizacja; ponawiam połączenie'),ms=>{if(this.socket===socket){this.processing.decodeMs+=ms;this.diagnostic.decodeMs+=ms;}},{streams:true,decoder,applied:sample=>{
      if(this.socket!==socket)return;
      const now=performance.now(),time=game.state?.network?game.state.time:null;
      this.latency.record('receive',sample.totalMs,now,time);this.latency.record('queue',sample.queueMs,now,time);
      if(sample.decodeMs>0)this.latency.record('decode',sample.decodeMs,now,time);this.latency.record('apply',sample.applyMs,now,time);
    }});
    this.receiver=incoming;
    socket.onmessage=event=>{if(this.socket===socket&&!incompatible){
      const data=event.data,size=typeof data==='string'?wireEncoder.encode(data).byteLength:data instanceof Blob?data.size:data.byteLength;
      const d=this.diagnostic;d.wireFrames++;d.wireBytes+=size;d.maxFrame=Math.max(d.maxFrame,size);
      this.statsBytes+=size;
      incoming.push(data);
    }};
    socket.onclose=event=>{
      incoming.close();
      if(this.socket!==socket)return;
      this.finishDiagnosticWait();
      if(this.visibilityListener&&typeof document!=='undefined')document.removeEventListener('visibilitychange',this.visibilityListener);this.visibilityListener=null;
      if(this.intentional)return;
      this.diagnostic.disconnects++;this.diagnostic.last=this.diagnostic.lastDisconnect=Date.now();this.diagnostic.lastDisconnectGame=game.state?.network?game.state.time:null;this.lastDiagnosticMotion=0;
      if(this.pingTimer)clearInterval(this.pingTimer);
      this.pingTimer=null;this.pingPending=null;
      game.emit('network-motion-clear');
      game.setSpeed(0,true);
      if(event.code===4001||event.code===1008){this.connectionMessage=event.code===4001?'Miejsce otwarte w innej karcie.':'Połączenie odrzucone. Wróć przez własny link sesji.';game.emit('network-error',this.connectionMessage);this.onStatus();return;}
      this.connectionMessage='Utracono połączenie — wracam…';
      game.emit('toast','Połączenie przerwane. Próba powrotu do sesji…','bad');this.onStatus();
      if(this.credential)this.retry=setTimeout(()=>this.connect(this.credential!),Math.min(10000,1000*2**this.attempt++));
    };
  }
  private applyMotion(m:MotionInput,now:number):void {
    const serial=typeof m.serial==='number'&&Number.isSafeInteger(m.serial)?m.serial:null;
    if(!game.state?.network||!Number.isSafeInteger(m.tick)||(serial!==null?serial<=this.motionSerial:m.tick<=this.motionTick)
      ||!Number.isFinite(m.time)||![0,1,2,4].includes(m.speed)||!Array.isArray(m.units))return;
    if(this.lastDiagnosticMotion)this.recordTiming('motion',now-this.lastDiagnosticMotion);
    this.lastDiagnosticMotion=now;this.motionTick=m.tick;if(serial!==null)this.motionSerial=serial;
    const units:{id:number;x:number;y:number}[]=[];
    for(const row of m.units)if(Array.isArray(row)&&row.length===3&&row.every(n=>typeof n==='number'&&Number.isFinite(n)))units.push({id:row[0],x:row[1],y:row[2]});
    const owned=readOwned(m.owned),gone=Array.isArray(m.gone)?m.gone.filter((id):id is number=>Number.isSafeInteger(id)):undefined;
    for(const sample of owned)this.latency.plan(sample.seq,now,game.state?.time??null);
    for(const sample of owned){this.ownedModels.set(sample.id,{time:m.time,knots:sample.knots});this.goneOwned.delete(sample.id);}
    if(gone)for(const id of gone){this.ownedModels.delete(id);this.goneOwned.add(id);}
    this.latestMotion={units,time:m.time};
    game.emit('network-motion',units,m.time,m.speed,now);
    game.emit('network-owned-motion',owned,m.time,m.speed,now,gone);
    this.reconcileMotionState(game.state);
  }
  /** An older state patch must not rewind picking/minimap positions or revive a hidden unit. */
  private reconcileMotionState(s:GameState):void {
    const frame=this.latestMotion;if(!frame)return;
    const index=derived(s).byId,visible:number[]=[];
    for(const unit of frame.units){
      const entity=index.get(unit.id);
      if(entity&&'order' in entity&&entity.faction!==0){entity.x=unit.x;entity.y=unit.y;}
      visible.push(unit.id);
    }
    for(const unit of s.units)if(unit.faction===0&&!this.goneOwned.has(unit.id)){
      visible.push(unit.id);
      const model=this.ownedModels.get(unit.id);
      if(model){const at=sampleTrajectory(model.knots,Math.max(0,frame.time-model.time));unit.x=at.x;unit.y=at.y;}
    }
    for(const id of this.goneOwned)if(!index.has(id))this.goneOwned.delete(id);
    game.emit('network-motion-visible',visible);
  }
  private prepare(s:GameState,full:boolean,visionChanged=true,anchorChanged=true,indexChanged=true):void {
    const d=derived(s);
    if(indexChanged)rebuildIndex(s);
    if(visionChanged){
      if(d.visible.length!==s.network!.visible.length)d.visible=new Uint8Array(s.network!.visible.length);
      d.visible.set(s.network!.visible);d.visions[0]=d.visible;d.visionVersion++;
    }
    if(anchorChanged){
      if(d.anchor.length!==s.network!.anchor.length)d.anchor=new Uint8Array(s.network!.anchor.length);
      d.anchor.set(s.network!.anchor);
    }
    d.rates={0:s.network!.rates};d.food=s.network!.food?{0:s.network!.food}:{};d.anchorDirty=false;d.territoryDirty=false;
    if(full){d.terrainVersion++;d.territoryVersion++;d.cutVersion++;}
    if(indexChanged||full)bindCommands(s,c=>{
      if(c.kind==='diplo'||c.kind==='contact')c={...c,faction:this.canonical(Number(c.faction))};
      this.send('command',{command:c});
    });
  }
  canonical(f:number):number {return f===0?this.actor:f===this.actor?0:f;}
  command(c:Command):void {if(c.kind==='diplo'||c.kind==='contact')c={...c,faction:this.canonical(Number(c.faction))};this.send('command',{command:c});}
  private recordCommandRtt(seq:number,now:number,accepted=true):void{
    const start=this.commandSent.get(seq);
    if(start===undefined)return;
    this.commandSent.delete(seq);
    const ms=Math.max(0,now-start);
    this.recordTiming('command',ms);
    if(accepted)this.diagnostic.accepted++;else this.diagnostic.rejected++;
    this.commandRtt=this.commandSamples?this.commandRtt*.8+ms*.2:ms;
    this.commandSamples++;
  }
  send(type:string,body:Record<string,unknown>&{command?:Command}={}):void {
    if(this.socket?.readyState!==WebSocket.OPEN){if(type==='command')this.diagnostic.notSent++;game.emit('toast','Brak połączenia z serwerem. Rozkaz nie został wysłany.','bad');return;}
    const seq=++this.seq;
    const now=performance.now();
    if(type==='command'&&body.command&&typeof body.command==='object'){
      this.diagnostic.sent++;
      this.commandSent.set(seq,now);
      if(this.commandSent.size>512)this.commandSent.delete(this.commandSent.keys().next().value!);
    }
    this.socket.send(JSON.stringify({type,seq,...body}));
    if(type==='command')this.latency.sent(seq,body.command,now,performance.now(),game.state?.time??null);
    // The wire goes first: local trajectory work must never delay sending the player's click.
    if(type==='command'&&body.command&&typeof body.command==='object')game.emit('network-local-order',body.command,seq,now);
  }
  disconnect():void {
    this.finishDiagnosticWait();this.serverDiagnostics=false;
    if(this.visibilityListener&&typeof document!=='undefined')document.removeEventListener('visibilitychange',this.visibilityListener);this.visibilityListener=null;
    this.receiver?.close();this.receiver=null;this.decoder?.close();this.decoder=null;
    this.lastDiagnosticMotion=0;
    this.intentional=true;if(this.retry)clearTimeout(this.retry);
    if(this.pingTimer)clearInterval(this.pingTimer);
    this.pingTimer=null;this.pingPending=null;this.motionTick=-1;
    this.commandSent.clear();
    game.emit('network-motion-clear');
    this.socket?.close();this.socket=null;this.lobby=null;this.host=false;this.manager=false;this.inviteUrl='';this.onStatus();
  }
}
export const network=new NetworkClient();
