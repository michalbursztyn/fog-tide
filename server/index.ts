import { playerFactionId, AI_FACTIONS } from '../src/content/factions';
import http from 'node:http';
import https from 'node:https';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile, readdir, mkdir, copyFile, rename, open } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { spawn } from 'node:child_process';
import type { Socket } from 'node:net';
import { WebSocketServer, WebSocket } from 'ws';
import { createWorld, SAVE_VERSION } from '../src/sim/mapgen';
import { migrate } from '../src/sim/save';
import { isPlayerRace, PLAYER_RACES, RACE_RULES } from '../src/content/races';
import { PROTOCOL } from '../src/net/protocol';
import { prime, tick } from '../src/sim/sim';
import { sanitizePlan } from '../src/sim/recruit';
import { concealedFrom, updateVision } from '../src/sim/vision';
import { fxQueue, derived } from '../src/sim/world';
import type { Fx, GameState } from '../src/sim/types';
import { applyAction, type ActionContext } from './actions';
import { delta, newKnowledge, project, projectFx, type Knowledge } from './view';
import { ownedChanges, packOwned, type OwnedTracker } from './motion';
import { messageCompression, OrderedSender } from './transport';
import { ArmyPlanner, resumeArmyOrders } from './army-planner';
import { PeerTimings, WorldTimings, rejectionCode } from './diagnostics';
import { armyPlanningStats, armySaveState, applyReadyArmyOrders, withDeferredArmyOrders } from '../src/sim/army-orders';

const token=()=>randomBytes(24).toString('base64url');
const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
const equal=(a:string,b:string)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const loopback=(ip:string|undefined)=>ip==='127.0.0.1'||ip==='::1'||ip==='::ffff:127.0.0.1';
const nickname=(v:unknown)=>{if(typeof v!=='string'||! /^[\p{L}\p{N} _.-]{1,24}$/u.test(v.trim()))throw Error('Nazwa: 1–24 litery, cyfry, spacje lub kropki');return v.trim();};
/**
 * Miejsce gracza. race: rasa gracza (wyłączna w lobby, utrwalona w stanie partii po starcie).
 * culture: tylko starsze sesje, w których człowiek wybrał Grzybnię lub Szklanych (zachowane do wyświetlania).
 */
interface Seat { name:string; tokenHash:string; faction:number; ready:boolean; pauseCount:number; memory:Knowledge|null; culture?:string; race?:string }
interface Peer { ws:WebSocket; lobby:Lobby|null; seat:number; seq:number; credits:number; at:number; view:GameState|null; admin:boolean }
export interface Lobby {
  id:string; invite:string; maxPlayers:number; aiCount:number; difficulty:number; seats:Seat[];
  /** Osobny klucz lokalnego panelu. Bez niego dawne lobby nadal ma gospodarza na miejscu 0. */
  managerTokenHash?:string;
  state:GameState|null; speed:number; action:ActionContext; savedAt:number; revision:number;
  pauseUntil:number; manualPause:boolean; disconnectUntil:number; vote:{speed:number; seats:number[]; until:number}|null;
  /** dlaczego sesja stoi przy manualPause: odtworzona z zapisu, wstrzymana przez gospodarza albo po awarii */
  holdReason?:'restored'|'suspended'|'error';
}
interface Options { port?:number; bind?:string; dataDir?:string; publicUrl?:string; root?:string; cert?:string; key?:string; allowHttp?:boolean; localPort?:number; requireTunnel?:boolean }
export async function createHost(options:Options={}) {
  const root=options.root?resolve(options.root):resolve(dirname(fileURLToPath(import.meta.url)),'..');
  const dataDir=resolve(options.dataDir??resolve(root,'data','sessions'));
  await mkdir(dataDir,{recursive:true});
  const lobbies=new Map<string,Lobby>(), peers=new Set<Peer>(), ipAttempts=new Map<string,{at:number,count:number}>();
  const worldTimings=new WeakMap<GameState,WorldTimings>(),peerTimings=new WeakMap<Peer,PeerTimings>();
  const armyPlanner=new ArmyPlanner((state,error)=>{
    const lobby=[...lobbies.values()].find(l=>l.state===state);
    if(lobby){lobby.manualPause=true;lobby.holdReason='error';broadcastStatus(lobby);}
    console.error('Planowanie ruchu zatrzymane:',error);
  },(state,elapsed)=>worldTimings.get(state)?.record('plannerSlice',elapsed,state.time));
  const touched=new WeakSet<Lobby>();
  let closing=false, saveChain=Promise.resolve();
  const queuedFx=new WeakMap<Lobby,Fx[]>();
  // Sekwencje dotyczą połączenia, nie zapisu świata. Po reconnect zaczynają od zera.
  const orders=new WeakMap<Peer,Map<number,number>>();
  const serials=new WeakMap<Peer,number>();
  // trasy własnych jednostek, które klient już zna (po migawce wysyłamy tylko zmiany)
  const trackers=new WeakMap<Peer,OwnedTracker>();
  const motionBases=new WeakMap<Peer,number>();
  const viewRevisions=new WeakMap<Peer,number>();
  const lastMotionFrames=new WeakMap<Peer,{base:number;time:number;speed:number;units:number[][]}>();
  const repeatedMotion=new WeakMap<Peer,number>();
  const lastStatus=new WeakMap<Peer,string>();
  const senders=new WeakMap<Peer,OrderedSender>();
  const sender=(p:Peer)=>{let s=senders.get(p);if(!s){s=new OrderedSender(p.ws);senders.set(p,s);}return s;};
  // widoczność zależy wyłącznie od stanu świata: liczymy ją raz na chwilę symulacji
  const visionAt=new WeakMap<GameState,number>();
  const freshVision=(s:GameState)=>{if(visionAt.get(s)!==s.time){updateVision(s);visionAt.set(s,s.time);}};
  const persist=(l:Lobby):Promise<void>=>{
    if(!l.state)return Promise.resolve();
    const savedAt=Date.now();
    const body=JSON.stringify({format:1,lobby:{...l,state:armySaveState(l.state),savedAt,vote:null,pauseUntil:0,disconnectUntil:0}});
    const name=resolve(dataDir,`${l.id}.json`);
    const work=async()=>{
      const temporary=name+'.tmp';
      const f=await open(temporary,'w',0o600);
      try{await f.writeFile(body);await f.sync();}finally{await f.close();}
      if(existsSync(name))await copyFile(name,name+'.bak');
      await rename(temporary,name);
      l.savedAt=savedAt;
    };
    const pending=saveChain.then(work);saveChain=pending.catch(e=>console.error('Zapis sesji nie powiódł się:',e.message));return pending;
  };
  for(const name of await readdir(dataDir))if(/^[a-f0-9]{16}\.json$/.test(name)) {
    let loaded=false;
    for(const candidate of [name,name+'.bak'])try{
      const data=JSON.parse(await readFile(resolve(dataDir,candidate),'utf8'));
      const l=data.lobby as Lobby;
      if(data.format!==1||l.id!==name.slice(0,16)||!(Number.isInteger(l.state?.version)&&l.state!.version>=4&&l.state!.version<=SAVE_VERSION)||!l.state!.multiplayer||l.seats.length<2||l.seats.length>4)throw Error('Nieobsługiwany zapis');
      if(l.managerTokenHash!==undefined&&(typeof l.managerTokenHash!=='string'||!/^[a-f0-9]{64}$/.test(l.managerTokenHash)))throw Error('Nieprawidłowy klucz panelu serwera');
      // Sesja sprzed ras: zostawiamy nietkniętą kopię dla poprzedniej wersji gry, zanim zapiszemy nową.
      if(l.state!.version===4){const copy=resolve(dataDir,`${l.id}.v4.json`);if(!existsSync(copy))await copyFile(resolve(dataDir,candidate),copy);}
      // Sesja sprzed zaplecza Koszar: kopia dla poprzedniej wersji gry, zanim zapiszemy nową.
      if(l.state!.version===5){const copy=resolve(dataDir,`${l.id}.v5.json`);if(!existsSync(copy))await copyFile(resolve(dataDir,candidate),copy);}
      if(l.state!.version===6){const copy=resolve(dataDir,`${l.id}.v6.json`);if(!existsSync(copy))await copyFile(resolve(dataDir,candidate),copy);}
      if(l.state!.version===7){const copy=resolve(dataDir,`${l.id}.v7.json`);if(!existsSync(copy))await copyFile(resolve(dataDir,candidate),copy);}
      // Sesja sprzed władzy i Strażnic: kopia dla poprzedniej wersji gry, zanim zapiszemy nową.
      if(l.state!.version===8){const copy=resolve(dataDir,`${l.id}.v8.json`);if(!existsSync(copy))await copyFile(resolve(dataDir,candidate),copy);}
      migrate(l.state!);
      for(const seat of l.seats){
        const f=l.state!.factions[seat.faction];
        if(f?.defId===RACE_RULES&&isPlayerRace(f.race)){seat.race=f.race;delete seat.culture;}
        else if(f&&f.defId!==RACE_RULES){seat.culture=f.defId;delete seat.race;}
      }
      l.speed=0;l.manualPause=true;l.holdReason='restored';l.disconnectUntil=0;l.pauseUntil=0;l.vote=null;
      // plany armii wracają razem z sesją; starsze sesje ich nie mają
      for(const f of l.state!.factions){const plan=sanitizePlan(f.plan);if(plan)f.plan=plan;else delete f.plan;}
      prime(l.state!);resumeArmyOrders(l.state!);armyPlanner.schedule(l.state!);fxQueue.length=0;lobbies.set(l.id,l);loaded=true;break;
    }catch{/* poprzedni kompletny zapis jest drugą próbą */}
    if(!loaded)console.error('Pominięto uszkodzony zapis sesji:',name);
  }
  const connected=(l:Lobby)=>[...peers].filter(p=>p.lobby===l&&p.ws.readyState===WebSocket.OPEN);
  const players=(l:Lobby)=>connected(l).filter(p=>p.seat>=0);
  const manages=(p:Peer)=>p.admin&&!!p.lobby&&(p.lobby.managerTokenHash?p.seat===-1:p.seat===0);
  const canStart=(p:Peer)=>manages(p)||!!p.lobby?.managerTokenHash&&p.seat===0;
  const send=(p:Peer,value:unknown)=>{
    if(p.ws.readyState!==WebSocket.OPEN)return;
    const outgoing=sender(p);
    if(outgoing.bufferedBytes>2*1024*1024){p.ws.close(1013,'Połączenie zbyt wolne; dołącz ponownie');return;}
    outgoing.send(JSON.stringify(value));
  };
  const status=(l:Lobby)=>({id:l.id,started:!!l.state,maxPlayers:l.maxPlayers,aiCount:l.aiCount,difficulty:l.difficulty,speed:l.speed,
    paused:l.manualPause||Date.now()<Math.max(l.pauseUntil,l.disconnectUntil),savedAt:l.savedAt,
    hold:l.manualPause?l.holdReason??'restored':Date.now()<l.disconnectUntil?'disconnect':Date.now()<l.pauseUntil?'pause':null,
    holdUntil:l.manualPause?0:Math.max(l.disconnectUntil,l.pauseUntil),
    vote:l.vote?{speed:l.vote.speed,count:l.vote.seats.length}:null,
    protocol:PROTOCOL,dedicated:!!l.managerTokenHash,
    seats:l.seats.map((s,i)=>({name:s.name,ready:s.ready,race:s.race,culture:s.culture,connected:connected(l).some(p=>p.seat===i),alive:l.state?.factions[s.faction].alive??true}))});
  const broadcastStatus=(l:Lobby)=>{
    const lobby=status(l);
    for(const p of connected(l)){
      const message={type:'lobby',lobby,host:manages(p),manager:p.seat===-1,seat:p.seat,actor:l.seats[p.seat]?.faction??-1};
      const signature=JSON.stringify(message);
      if(lastStatus.get(p)===signature)continue;
      send(p,message);lastStatus.set(p,signature);
    }
  };
  const broadcast=(l:Lobby,effects:Fx[]=[],full=false,only?:Peer)=>{
    if(!l.state)return;
    if(!only){effects=[...(queuedFx.get(l)??[]),...effects];queuedFx.delete(l);}
    // pełna migawka (dołączenie, nowy świat) zawsze liczy widoczność od nowa
    if(full)updateVision(l.state);else freshVision(l.state);
    l.revision++;
    for(const p of players(l)){
      if(only&&p!==only)continue;
      const seat=l.seats[p.seat];seat.memory??=newKnowledge(l.state);
      if(peerTimings.has(p)&&!worldTimings.has(l.state))worldTimings.set(l.state,new WorldTimings());
      const timing=worldTimings.get(l.state),begin=timing?performance.now():0;
      const next=project(l.state,seat.faction,seat.memory,l.action);
      const fx=projectFx(l.state,seat.faction,effects);
      const snapshot=full||!p.view;
      let owned;
      if(snapshot){motionBases.set(p,l.revision);const tracker=new Map();trackers.set(p,tracker);owned=packOwned(ownedChanges(l.state,seat.faction,orders.get(p)??new Map(),status(l).paused?0:l.speed,tracker,true).owned);}
      send(p,{type:snapshot?'snapshot':'patch',revision:l.revision,state:snapshot?next:delta(p.view!,next,sender(p).streams),fx,...(snapshot?{owned,base:l.revision}:{baseRevision:viewRevisions.get(p)})});
      viewRevisions.set(p,l.revision);
      p.view=next;
      if(timing)timing.record('publish',performance.now()-begin,l.state.time);
    }
  };
  // Lekkie próbki 10 Hz. Nie zawierają mapy ani ukrytych jednostek.
  const broadcastMotion=(l:Lobby,only?:Peer)=>{
    const s=l.state;
    if(!s)return;
    freshVision(s);
    const visions=derived(s).visions;
    const tickId=Math.round(s.time/0.1);
    for(const p of players(l)){
      if(only&&p!==only)continue;
      // Przestarzałe pozycje są mniej wartościowe niż odblokowany tunel.
      if(sender(p).bufferedBytes>256*1024)continue;
      // bez migawki klient nie zna jeszcze świata, a próbki byłyby przyrostowe względem niczego
      const tracker=trackers.get(p);
      if(!p.view||!tracker)continue;
      const faction=l.seats[p.seat].faction, vis=visions[faction];
      // cudze widoczne jednostki; własne opisują trasy (wysyłane tylko po zmianie)
      const units:number[][]=[];
      for(const u of s.units){
        // ukrytych w borze i zakopanych stworzeń nie ma w widoku, więc nie ma ich też w próbkach ruchu (węch ogarów je odsłania)
        if(u.faction===faction||concealedFrom(s,u,faction))continue;
        const x=Math.floor(u.x),y=Math.floor(u.y);
        if(x>=0&&y>=0&&x<s.map.w&&y<s.map.h&&vis?.[y*s.map.w+x])units.push([u.id,Math.round(u.x*100)/100,Math.round(u.y*100)/100]);
      }
      const {owned,gone}=ownedChanges(s,faction,orders.get(p)??new Map(),l.speed,tracker,false,sender(p).streams);
      peerTimings.get(p)?.published(owned,performance.now());
      const base=motionBases.get(p)??0,speed=status(l).paused?0:l.speed,previous=lastMotionFrames.get(p);
      // Command ACKs often request a second identical sample within the same simulation tick.
      // Suppress only exact duplicates: no incremental route or gone entry is ever discarded.
      if(previous&&previous.base===base&&previous.time===s.time&&previous.speed===speed&&!owned.length&&!gone.length&&
        previous.units.length===units.length&&units.every((row,i)=>row.every((value,k)=>value===previous.units[i][k]))){
        repeatedMotion.set(p,(repeatedMotion.get(p)??0)+1);continue;
      }
      const serial=(serials.get(p)??0)+1;serials.set(p,serial);
      lastMotionFrames.set(p,{base,time:s.time,speed,units});
      const frame={type:'motion' as const,base,serial,tick:tickId,time:s.time,speed,units,owned:packOwned(owned),gone};
      if(sender(p).streams)sender(p).sendMotion(frame);else send(p,frame);
    }
  };
  const limit=(ip:string)=>{
    const current=ipAttempts.get(ip);
    const entry=current&&Date.now()-current.at<60000?current:{at:Date.now(),count:0};
    entry.count++;ipAttempts.set(ip,entry);return entry.count<=20;
  };
  const bind=options.bind??'127.0.0.1';
  if(!!options.cert!==!!options.key)throw Error('HTTPS wymaga obu plików: TLS_CERT i TLS_KEY');
  if(!loopback(bind)&&!options.cert&&!options.allowHttp)throw Error('Dostęp spoza komputera wymaga HTTPS. Skonfiguruj certyfikat; HTTP wymaga jawnego ALLOW_INSECURE_HTTP=1.');
  const dualSurface=options.localPort!==undefined||!!options.cert;
  const sockets=new Set<Socket>();
  let publicUrl=options.publicUrl??'', tunnelReady=!options.requireTunnel;
  const validateUrl=(value:string)=>{const url=new URL(value);if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash||url.pathname!=='/'||(options.requireTunnel&&(url.protocol!=='https:'||! /^[a-z0-9-]+\.trycloudflare\.com$/.test(url.hostname))))throw Error('Nieprawidłowy publiczny adres gry');return url.origin;};
  if(publicUrl)publicUrl=validateUrl(publicUrl);
  const inviteUrl=(l:Lobby)=>tunnelReady?`${publicUrl}/#join=${l.id}.${l.invite}`:'';
  let port=options.port??5184;
  let localPort:number|undefined;
  const allowedOrigins=()=>new Set([localUrl,localUrl.replace('localhost','127.0.0.1')]);
  const reply=(res:http.ServerResponse,statusCode:number,value:unknown)=>{
    res.writeHead(statusCode,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));
  };
  const request=(admin:boolean)=>async(req:http.IncomingMessage,res:http.ServerResponse)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'");
    try {
      const url=new URL(req.url??'/',publicUrl);
      // A tunnel connects from loopback too. Authority is attached to the listener,
      // never inferred from proxy headers, Origin or the apparent source address.
      if(url.pathname.startsWith('/api/')&&!admin)return reply(res,403,{error:'Panel gospodarza jest dostępny tylko lokalnie'});
      if(req.method==='POST'&&url.pathname==='/api/shutdown'){
        if(!loopback(req.socket.remoteAddress)||!allowedOrigins().has(req.headers.origin??''))return reply(res,403,{error:'Tylko lokalny gospodarz zamyka serwer'});
        if(!server.listenerCount('shutdown-request'))return reply(res,409,{error:'Zamknij ten serwer przez Ctrl+C w jego oknie'});
        reply(res,200,{ok:true});setImmediate(()=>server.emit('shutdown-request'));return;
      }
      if(url.pathname==='/api/connection'&&req.method==='GET')return reply(res,200,{publicUrl:tunnelReady?publicUrl:'',ready:tunnelReady});
      if(req.method==='POST'&&url.pathname==='/api/lobbies') {
        if(!tunnelReady)return reply(res,503,{error:'Tunel jeszcze nie działa. Zaczekaj na gotowość połączenia w oknie serwera.'});
        if(!loopback(req.socket.remoteAddress))return reply(res,403,{error:'Lobby tworzy gospodarz na swoim komputerze'});
        if(!allowedOrigins().has(req.headers.origin??''))return reply(res,403,{error:'Niedozwolone źródło'});
        if(!limit(req.socket.remoteAddress??''))return reply(res,429,{error:'Zbyt wiele prób'});
        // Zapisy odtworzone z dysku nie są otwartymi lobby. Ich liczba nie może
        // blokować nowej partii; limit dotyczy poczekalni i sesji z połączeniami.
        const openLobbies=[...lobbies.values()].filter(l=>!l.state||connected(l).length>0).length;
        if(openLobbies>=16)throw Error('Osiągnięto limit 16 otwartych lobby; zapisane, nieaktywne partie nie zajmują tego limitu');
        if(!String(req.headers['content-type']).startsWith('application/json'))return reply(res,415,{error:'Oczekiwano JSON'});
        let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>2048)return reply(res,413,{error:'Zbyt duże żądanie'});}
        const v=JSON.parse(raw);
        if(v.dedicated!==undefined&&typeof v.dedicated!=='boolean')throw Error('Nieprawidłowy tryb gospodarza');
        if(!Number.isInteger(v.maxPlayers)||v.maxPlayers<2||v.maxPlayers>4||!Number.isInteger(v.aiCount)||v.aiCount<0||v.aiCount>AI_FACTIONS.length||![.65,.85,1.1].includes(v.difficulty))throw Error('Nieprawidłowe ustawienia');
        const credential=token(),l:Lobby={id:randomBytes(8).toString('hex'),invite:token(),maxPlayers:v.maxPlayers,aiCount:v.aiCount,difficulty:v.difficulty,
          ...(v.dedicated?{managerTokenHash:hash(credential)}:{}),
          seats:v.dedicated?[]:[{name:nickname(v.name),tokenHash:hash(credential),faction:0,ready:false,pauseCount:0,memory:null,race:PLAYER_RACES[0]}],state:null,speed:1,
          action:{offers:[],nextOffer:1},savedAt:0,revision:0,pauseUntil:0,manualPause:false,disconnectUntil:0,vote:null};
        lobbies.set(l.id,l);return reply(res,201,{id:l.id,token:credential,inviteUrl:inviteUrl(l)});
      }
      if(req.method==='GET'&&url.pathname==='/api/sessions'){
        if(!loopback(req.socket.remoteAddress))return reply(res,403,{error:'Tylko na komputerze gospodarza'});
        return reply(res,200,{sessions:[...lobbies.values()].filter(l=>l.state).map(l=>({id:l.id,savedAt:l.savedAt,names:l.seats.map(s=>s.name)}))});
      }
      if(req.method==='POST'&&/^\/api\/recover\/[a-f0-9]{16}$/.test(url.pathname)){
        if(!loopback(req.socket.remoteAddress))return reply(res,403,{error:'Tylko na komputerze gospodarza'});
        if(!allowedOrigins().has(req.headers.origin??''))return reply(res,403,{error:'Niedozwolone źródło'});
        if(!limit(req.socket.remoteAddress??''))return reply(res,429,{error:'Zbyt wiele prób'});
        const l=lobbies.get(url.pathname.split('/').pop()!);if(!l?.state)throw Error('Nie znaleziono zapisu');
        const credential=token();if(l.managerTokenHash)l.managerTokenHash=hash(credential);else l.seats[0].tokenHash=hash(credential);await persist(l);
        return reply(res,200,{id:l.id,token:credential});
      }
      if(req.method!=='GET'&&req.method!=='HEAD')return reply(res,405,{error:'Niedozwolona metoda'});
      if(url.pathname==='/health')return reply(res,200,{ok:true});
      const pathname=decodeURIComponent(url.pathname),file=resolve(root,'dist','.'+(pathname==='/'?'/index.html':pathname));
      const dist=resolve(root,'dist');
      if(!file.startsWith(dist+ '/')&&!file.startsWith(dist+'\\'))return reply(res,404,{error:'Nie znaleziono'});
      const content=await readFile(file);
      const type:Record<string,string>={'.json':'application/json; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon'};
      res.writeHead(200,{'Content-Type':type[extname(file)]??'application/octet-stream','Cache-Control':pathname==='/build-info.json'?'no-store':extname(file)==='.html'?'no-cache':'public, max-age=3600'});res.end(req.method==='HEAD'?undefined:content);
    }catch(e){const missing=(e as NodeJS.ErrnoException).code==='ENOENT';reply(res,missing?404:400,{error:missing?'Nie znaleziono pliku':(e as Error).message.slice(0,160)});}
  };
  const server=options.cert?https.createServer({cert:readFileSync(options.cert),key:readFileSync(options.key!)},request(false)):http.createServer(request(!dualSurface));
  server.requestTimeout=10000;server.headersTimeout=10000;
  const wss=new WebSocketServer({noServer:true,maxPayload:8192,perMessageDeflate:messageCompression});
  const attachSockets=(surface:http.Server|https.Server,admin:boolean)=>surface.on('upgrade',(req,socket,head)=>{
    const origins=admin?new Set([localUrl,localUrl.replace('localhost','127.0.0.1')]):new Set(tunnelReady?[publicUrl,`${options.cert?'https':'http'}://localhost:${port}`,`${options.cert?'https':'http'}://127.0.0.1:${port}`]:[]);
    const ip=req.socket.remoteAddress??'';
    if(req.url!=='/socket'||!origins.has(req.headers.origin??'')||[...peers].filter(p=>p.ws.readyState===WebSocket.OPEN&&(p.ws as WebSocket&{ip?:string}).ip===ip).length>=8){socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');socket.destroy();return;}
    wss.handleUpgrade(req,socket,head,ws=>{(ws as WebSocket&{ip?:string;admin?:boolean}).ip=ip;(ws as WebSocket&{admin?:boolean}).admin=admin;wss.emit('connection',ws,req);});
  });
  const trackSockets=(surface:http.Server|https.Server)=>surface.on('connection',socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));});
  trackSockets(server);
  attachSockets(server,!dualSurface);
  wss.on('connection',(ws,req)=>{
    const p:Peer={ws,lobby:null,seat:-1,seq:0,credits:40,at:performance.now(),view:null,admin:!!(ws as WebSocket&{admin?:boolean}).admin};peers.add(p);
    const authentication=setTimeout(()=>{if(!p.lobby)ws.close(1008,'Wymagane zaproszenie');},10000);
    ws.on('message',(data,binary)=>{
      let responseSeq:number|undefined;
      const receivedAt=performance.now();let commandMessage=false;
      try {
        const now=performance.now();p.credits=Math.min(40,p.credits+(now-p.at)*.02);p.at=now;
        if(p.credits<1||binary){ws.close(1008,'Limit wiadomości');return;}p.credits--;
        const m=JSON.parse(data.toString());
        commandMessage=m?.type==='command';
        if(Number.isSafeInteger(m?.seq))responseSeq=m.seq;
        if(!m||typeof m!=='object'||Array.isArray(m))throw Error('Nieprawidłowa wiadomość');
        if(!p.lobby){
          if(m.type!=='join'||typeof m.id!=='string'||!/^[a-f0-9]{16}$/.test(m.id)||typeof m.token!=='string'||m.token.length>100||!limit(req.socket.remoteAddress??''))throw Error('Nieprawidłowe zaproszenie');
          if(m.protocol!==PROTOCOL)throw Error('Inna wersja gry. Odśwież stronę (Ctrl+F5), zanim dołączysz do sesji.');
          const l=lobbies.get(m.id);if(!l)throw Error('Nieprawidłowe zaproszenie');
          const manager=!!l.managerTokenHash&&equal(l.managerTokenHash,hash(m.token));
          if(manager&&!p.admin)throw Error('Panel serwera jest dostępny tylko lokalnie');
          if(manager&&m.manager!==true)throw Error('Odśwież stronę (Ctrl+F5), aby otworzyć panel serwera bez gracza');
          let seat=manager?-1:l.seats.findIndex(s=>equal(s.tokenHash,hash(m.token))),credential:string|undefined;
          if(seat===0&&!p.admin&&!l.managerTokenHash)throw Error('Gospodarz wraca do sesji przez lokalny panel');
          if(seat<0&&!manager){
            if(!equal(l.invite,m.token)||l.state||l.seats.length>=l.maxPlayers)throw Error('Nieprawidłowe zaproszenie lub lobby jest pełne');
            const name=nickname(m.name);if(l.seats.some(s=>s.name.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error('Ta nazwa jest już zajęta');
            // nowe miejsce dostaje pierwszą wolną rasę; miejsc nie ma więcej niż ras
            const race='humans';
            credential=token();seat=l.seats.length;l.seats.push({name,tokenHash:hash(credential),faction:playerFactionId(seat),ready:false,pauseCount:0,memory:null,race});
          }
          for(const old of connected(l))if(old.seat===seat)old.ws.close(4001,'Miejsce otwarto w innej karcie');
          p.lobby=l;p.seat=seat;touched.add(l);clearTimeout(authentication);
          sender(p).gzip=m.wire==='gzip-v1';
          sender(p).streams=m.streams===2;
          if(m.diagnostics===1&&seat>=0){const timing=new PeerTimings();peerTimings.set(p,timing);sender(p).timings=timing;}
          if(l.state&&l.seats.every((s,i)=>!l.state!.factions[s.faction].alive||connected(l).some(peer=>peer.seat===i)))l.disconnectUntil=0;
          send(p,{type:'joined',id:l.id,token:credential,actor:l.seats[seat]?.faction??-1,seat,host:manages(p),manager,inviteUrl:manages(p)?inviteUrl(l):undefined,...(peerTimings.has(p)?{diagnostics:1}:{})});
          broadcastStatus(l);if(l.state)broadcast(l,[],true,p);return;
        }
        const l=p.lobby;
        if((['save','suspend','invite','return-link'].includes(m.type)&&!manages(p))||(m.type==='start'&&!canStart(p)))throw Error('Ta funkcja jest dostępna tylko dla lokalnego gospodarza');
        if(p.seat<0&&!['ping','start','save','suspend','invite','return-link'].includes(m.type))throw Error('Panel serwera nie jest graczem i nie wydaje rozkazów gry');
        if(!Number.isSafeInteger(m.seq)||m.seq<=p.seq)throw Error('Nieaktualny numer rozkazu');p.seq=m.seq;
        switch(m.type){
          case 'ping': {
            if(!Number.isSafeInteger(m.id)||m.id<0)throw Error('Nieprawidłowy pomiar RTT');
            send(p,{type:'pong',id:m.id,serverAt:Date.now()});
            break;
          }
          case 'diagnostics': {
            const timing=peerTimings.get(p),world=l.state?worldTimings.get(l.state):undefined;
            if(timing&&world&&l.state&&now>=timing.nextRequest&&sender(p).bufferedBytes<64*1024){timing.nextRequest=now+2000;send(p,{type:'diagnostics',metrics:timing.snapshot(world,l.state.time,sender(p).bufferedBytes,now)});}
            break;
          }
          case 'ready': if(l.state||typeof m.ready!=='boolean')throw Error('Nieprawidłowa gotowość');l.seats[p.seat].ready=m.ready;broadcastStatus(l);break;
          case 'culture': throw Error('Ta wersja gry wybiera rasy, nie kultury. Odśwież stronę (Ctrl+F5).');
          case 'race': {
            if(l.state)throw Error('Rasę wybiera się przed startem partii');
            if(m.race!=='humans')throw Error('Nieznana rasa do gry: w nowych partiach gracze prowadzą Ludzi');
            // Wiadomości lobby serwer obsługuje po kolei: z dwóch równoczesnych próśb o tę samą rasę
            // pierwsza ją zajmuje, a druga dostaje odmowę. Zajętość rozstrzyga serwer, nie przeglądarka.
            const seat=l.seats[p.seat];if(seat.race!==m.race){seat.race=m.race;seat.ready=false;}
            broadcastStatus(l);break;
          }
          case 'leave': {
            // Faktyczne zwolnienie miejsca przed startem: miejsce i jego rasa wracają do puli.
            // Gospodarz nie opuszcza własnego lobby (może się tylko rozłączyć), a po starcie miejsca są trwałe.
            if(l.state)throw Error('Po starcie partii miejsce zostaje zachowane; użyj przycisku Opuść sesję');
            if(p.seat===0&&!l.managerTokenHash)throw Error('Gospodarz nie opuszcza własnego lobby');
            const gone=p.seat;
            for(const old of connected(l))if(old.seat===gone&&old!==p)old.ws.close(4002,'Miejsce zwolniono w innej karcie');
            l.seats.splice(gone,1);
            l.seats.forEach((seat,i)=>{seat.faction=playerFactionId(i);});
            for(const peer of peers)if(peer.lobby===l&&peer.seat>gone)peer.seat--;
            p.lobby=null;p.seat=-1;
            send(p,{type:'left',seq:m.seq});ws.close(1000,'Opuszczono lobby');
            broadcastStatus(l);break;
          }
          case 'start': {
            if(!canStart(p)||l.state||l.seats.length<2||!l.seats.every(s=>s.ready)||players(l).length!==l.seats.length)throw Error('Wszyscy gracze muszą być gotowi');
            const races=l.seats.map(s=>s.race);
            if(!races.every(r=>r==='humans'))throw Error('Gracze prowadzą Ludzi');
            l.state=createWorld(randomBytes(4).readUInt32LE(),l.difficulty,{names:l.seats.map(s=>s.name),aiCount:l.aiCount,races:races as string[]});
            prime(l.state);fxQueue.length=0;for(const seat of l.seats)seat.memory=newKnowledge(l.state);
            broadcastStatus(l);broadcast(l,[],true);void persist(l);break;
          }
          case 'command': {
            if(!l.state||l.manualPause||Date.now()<Math.max(l.pauseUntil,l.disconnectUntil))throw Error('Gra jest zatrzymana');
            const text=withDeferredArmyOrders(l.state,()=>applyAction(l.state!,l.seats[p.seat].faction,m.command,l.action));
            armyPlanner.schedule(l.state);
            if(['move','stop','attack','visit','found','escort'].includes(m.command.kind)){
              const ids=Array.isArray(m.command.units)?m.command.units:[m.command.id];
              const accepted=orders.get(p)??new Map<number,number>();
              for(const id of ids)if(l.state.units.some(u=>u.id===id&&u.faction===l.seats[p.seat].faction))accepted.set(id,m.seq);
              orders.set(p,accepted);
            }
            const diagnostic=peerTimings.get(p);
            if(diagnostic){
              const accepted=orders.get(p),ids=Array.isArray(m.command.units)?m.command.units:[m.command.id];
              diagnostic.accept(m.seq,['move','stop','attack','visit','found','escort'].includes(m.command.kind)?ids.filter((id:number)=>accepted?.get(id)===m.seq):[],receivedAt,performance.now()-receivedAt);
            }
            // Mała odpowiedź i trasa wyprzedzają kosztowną projekcję całego świata.
            send(p,{type:'result',seq:m.seq,text,kind:m.command.kind});
            broadcastMotion(l,p);
            // rozkaz kończący partię (np. poddanie): pętla symulacji już nie rozsyła stanu, więc robimy to tu
            if(l.state.outcome){broadcast(l);void persist(l);}
            const effects=fxQueue.splice(0);queuedFx.set(l,[...(queuedFx.get(l)??[]),...effects].slice(-800));
            break;
          }
          case 'speed': {
            if(!l.state||l.state.outcome||!l.state.factions[l.seats[p.seat].faction].alive||![0,1,2,4].includes(m.speed))throw Error('Nieprawidłowa prędkość');
            if(m.speed===0){const seat=l.seats[p.seat];if(seat.pauseCount>=3||Date.now()<l.pauseUntil)throw Error('Wykorzystano pauzy lub pauza już trwa');seat.pauseCount++;l.pauseUntil=Date.now()+60000;}
            else {
              if(!l.vote||l.vote.speed!==m.speed||l.vote.until<Date.now())l.vote={speed:m.speed,seats:[],until:Date.now()+30000};
              if(!l.vote.seats.includes(p.seat))l.vote.seats.push(p.seat);
              const alive=players(l).filter(peer=>l.state!.factions[l.seats[peer.seat].faction].alive);
              if(alive.every(peer=>l.vote!.seats.includes(peer.seat))){l.speed=m.speed;l.pauseUntil=0;l.disconnectUntil=0;l.manualPause=false;l.vote=null;}
            }
            broadcastStatus(l);break;
          }
          case 'save': if(!l.state)throw Error('Nie rozpoczęto partii');void persist(l).then(()=>{send(p,{type:'result',seq:m.seq,text:'Sesja zapisana na komputerze gospodarza'});broadcastStatus(l);}).catch(()=>send(p,{type:'error',seq:m.seq,error:'Nie udało się zapisać sesji'}));break;
          case 'suspend': if(!l.state)throw Error('Nie rozpoczęto partii');l.manualPause=true;l.holdReason='suspended';void persist(l);broadcastStatus(l);break;
          case 'snapshot': p.view=null;broadcast(l,[],true,p);break;
          case 'invite': send(p,{type:'invite',url:inviteUrl(l)});break;
          case 'return-link': {
            if(!tunnelReady)throw Error('Tunel jeszcze nie działa');
            if(!Number.isInteger(m.seat)||m.seat<(l.managerTokenHash?0:1)||m.seat>=l.seats.length)throw Error('Nieprawidłowy gracz');
            const credential=token();l.seats[m.seat].tokenHash=hash(credential);
            for(const old of connected(l))if(old.seat===m.seat)old.ws.close(4001,'Gospodarz wystawił nowy link powrotu');
            awaitReturnLink(l,p,m.seat,credential,m.seq);break;
          }
          default: throw Error('Nieznana wiadomość');
        }
      }catch(e){fxQueue.length=0;const code=rejectionCode((e as Error).message);if(commandMessage)peerTimings.get(p)?.reject(code,performance.now()-receivedAt);send(p,{type:'error',seq:responseSeq,error:(e as Error).message.slice(0,180),...(commandMessage&&peerTimings.has(p)?{code}:{})});if(!p.lobby)ws.close(1008,'Nieprawidłowe zaproszenie');}
    });
    ws.on('close',()=>{clearTimeout(authentication);peers.delete(p);if(p.lobby){const l=p.lobby;if(!closing&&p.seat>=0&&l.state&&l.state.factions[l.seats[p.seat].faction].alive&&!players(l).some(peer=>peer.seat===p.seat)){l.disconnectUntil=Math.max(l.disconnectUntil,Date.now()+60000);void persist(l);}broadcastStatus(l);}});
    ws.on('error',()=>{/* close usuwa połączenie */});
    let alive=true;ws.on('pong',()=>alive=true);
    const heartbeat=setInterval(()=>{if(!alive){ws.terminate();return;}alive=false;ws.ping();},15000);
    ws.on('close',()=>clearInterval(heartbeat));
  });
  await new Promise<void>((ok,no)=>{server.once('error',no);server.listen(options.port??5184,bind,()=>ok());});
  const address=server.address();port=typeof address==='object'&&address?address.port:options.port??5184;
  publicUrl ||= `${options.cert?'https':'http'}://localhost:${port}`;
  // Lokalny panel gospodarza nie wymaga certyfikatu dla localhost.
  // Ten port nigdy nie nasłuchuje w LAN ani w internecie.
  const localServer=dualSurface?http.createServer(request(true)):null;
  if(localServer){attachSockets(localServer,true);trackSockets(localServer);localServer.requestTimeout=10000;localServer.headersTimeout=10000;
    await new Promise<void>((ok,no)=>{localServer.once('error',e=>{server.close();no(e);});localServer.listen(options.localPort??5184,'127.0.0.1',()=>ok());});
    const a=localServer.address();localPort=typeof a==='object'&&a?a.port:options.localPort??5184;
  }
  const localUrl=localPort===undefined?`${options.cert?'https':'http'}://localhost:${port}`:`http://localhost:${localPort}`;
  const awaitReturnLink=(l:Lobby,p:Peer,seat:number,credential:string,seq:number)=>{
    void persist(l).then(()=>send(p,{type:'return-link',seat,url:`${publicUrl}/#resume=${l.id}.${credential}`})).catch(()=>send(p,{type:'error',seq,error:'Nie udało się zapisać nowego klucza powrotu'}));
  };
  const setPublicUrl=(value?:string)=>{
    const next=value?validateUrl(value):`${options.cert?'https':'http'}://localhost:${port}`;
    tunnelReady=!!value;publicUrl=next;
    for(const l of lobbies.values())for(const p of connected(l))if(manages(p))send(p,{type:'invite',url:inviteUrl(l)});
  };
  let last=performance.now(),accumulator=0,lastPublish=0,lastSave=Date.now();
  const interval=setInterval(()=>{
    const now=performance.now(),loopGap=now-last,elapsed=Math.min(.5,loopGap/1000);last=now;accumulator+=elapsed;
    for(const l of lobbies.values())if(l.state)worldTimings.get(l.state)?.record('loopGap',loopGap,l.state.time);
    // Commit at a defined host boundary between simulation steps, including turns
    // with no 100 ms simulation tick. Clicks just before each tick cannot starve ready paths.
    for(const l of lobbies.values())if(l.state&&!l.state.outcome&&!l.manualPause&&Date.now()>=Math.max(l.pauseUntil,l.disconnectUntil)){
      applyReadyArmyOrders(l.state);armyPlanner.schedule(l.state);
    }
    if(accumulator<.1)return;
    const wallSteps=Math.min(5,Math.floor(accumulator/.1));accumulator-=wallSteps*.1;
    for(const l of lobbies.values()){
      if(!l.state||l.state.outcome||!players(l).length||l.manualPause||Date.now()<Math.max(l.pauseUntil,l.disconnectUntil))continue;
      try {for(let i=0;i<wallSteps*l.speed;i++){const timing=worldTimings.get(l.state),begin=timing?performance.now():0;tick(l.state);if(timing)timing.record('tick',performance.now()-begin,l.state.time);}armyPlanner.schedule(l.state);const effects=fxQueue.splice(0);
        queuedFx.set(l,[...(queuedFx.get(l)??[]),...effects].slice(-800));
        l.action.offers=l.action.offers.filter(o=>o.expires>l.state!.time&&l.state!.factions[o.from].alive&&l.state!.factions[o.to].alive);
        broadcastMotion(l);
        if(now-lastPublish>=200||l.state.outcome){broadcast(l);if(l.state.outcome)void persist(l);}
      }catch(e){l.manualPause=true;l.holdReason='error';fxQueue.length=0;broadcastStatus(l);for(const p of connected(l))send(p,{type:'error',error:'Symulacja została bezpiecznie zatrzymana. Zapisz sesję i sprawdź log serwera.'});console.error(e);}
    }
    if(now-lastPublish>=200){lastPublish=now;for(const l of lobbies.values())broadcastStatus(l);}
    for(const p of peers){
      const timing=peerTimings.get(p),s=p.lobby?.state,world=s?worldTimings.get(s):undefined;
      if(timing&&s&&world&&p.ws.readyState===WebSocket.OPEN&&now>=timing.nextPublish&&sender(p).bufferedBytes<64*1024){
        timing.nextPublish=now+5000;send(p,{type:'diagnostics',metrics:timing.snapshot(world,s.time,sender(p).bufferedBytes,now)});
      }
    }
    if(Date.now()-lastSave>=30000){lastSave=Date.now();for(const l of lobbies.values())if(touched.has(l))void persist(l);}
    for(const [ip,entry]of ipAttempts)if(Date.now()-entry.at>60000)ipAttempts.delete(ip);
  },10);
  return {server,lobbies,port,get url(){return publicUrl;},localUrl,persist,broadcast,setPublicUrl,
    planningStats:()=>({timing:{...armyPlanner.timing},worlds:[...lobbies.values()].filter(l=>l.state).map(l=>armyPlanningStats(l.state!))}),
    // Wyłącznie lokalne narzędzia pomiarowe; bez endpointu i danych świata/kluczy.
    transportStats:()=>[...peers].map(p=>({seat:p.seat,bufferedBytes:sender(p).bufferedBytes,readyState:p.ws.readyState,wire:sender(p).streams?(sender(p).gzip?'streams-v2+gzip':'streams-v2'):sender(p).gzip?'gzip-v1':p.ws.extensions||'json',compressedFrames:sender(p).compressedFrames,binaryMotionFrames:sender(p).binaryMotionFrames,repeatedMotion:repeatedMotion.get(p)??0,queue:{...sender(p).metrics}})),
    async close(){
      if(closing)return;closing=true;clearInterval(interval);armyPlanner.close();
      let failure:unknown;
      try{for(const l of lobbies.values())if(touched.has(l))await persist(l);}catch(e){failure=e;}
      for(const p of peers)p.ws.close(1001,'Serwer zamykany');
      const force=setTimeout(()=>{for(const p of peers)p.ws.terminate();for(const socket of sockets)socket.destroy();},2000);force.unref();
      await Promise.all([server,...(localServer?[localServer]:[])].map(s=>new Promise<void>(r=>s.close(()=>r()))));
      clearTimeout(force);await saveChain;wss.close();if(failure)throw failure;
    }};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const config=resolve('server.env');if(existsSync(config))process.loadEnvFile(config);
  const host=await createHost({port:Number(process.env.PORT??(process.env.TLS_CERT?5443:5184)),bind:process.env.BIND??'127.0.0.1',publicUrl:process.env.PUBLIC_URL,
    cert:process.env.TLS_CERT,key:process.env.TLS_KEY,allowHttp:process.env.ALLOW_INSECURE_HTTP==='1',dataDir:process.env.DATA_DIR,localPort:process.env.TLS_CERT?Number(process.env.LOCAL_PORT??5184):undefined});
  console.log(`Przypływ Mgły — serwer działa: ${host.url}\nPanel gospodarza: ${host.localUrl}\nZapisy: ${process.env.DATA_DIR??'data/sessions'}. Zamykanie: Ctrl+C.`);
  if(process.env.CHECK_ONLY==='1'){await host.close();console.log('Uruchomienie serwera sprawdzone.');process.exit(0);}
  if(process.env.OPEN_BROWSER==='1'){
    const url=host.localUrl;
    const opener=process.platform==='win32'?spawn('powershell.exe',['-NoProfile','-NonInteractive','-WindowStyle','Hidden','-Command',`Start-Process '${url.replaceAll("'","''")}'`],{windowsHide:true,stdio:'ignore'}):spawn(process.platform==='darwin'?'open':'xdg-open',[url],{stdio:'ignore'});
    opener.on('error',()=>console.log('Otwórz ręcznie w przeglądarce:',url));opener.unref();
  }
  for(const signal of ['SIGINT','SIGTERM'] as const)process.on(signal,()=>void host.close().then(()=>process.exit(0)));
}
