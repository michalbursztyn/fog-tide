import { UNITS } from '../src/content/units';
import { ownTrajectory,sampleTrajectory,type OwnedSample,type MotionKnot } from '../src/net/trajectory';
import type { GameState,Unit } from '../src/sim/types';
import { exploredFor } from '../src/sim/player';
import { routePending } from '../src/sim/army-orders';

// Usuwamy wyłącznie punkty na tej samej prostej i przy tej samej prędkości.
// Dokładność zapisu 1e-5 pola jest daleko poniżej rozmiaru piksela.
function wireKnots(knots:readonly MotionKnot[]):MotionKnot[] {
  const out:MotionKnot[]=[];
  for(const p of knots){
    out.push(p);
    if(out.length<3)continue;
    const a=out[out.length-3],b=out[out.length-2],c=out[out.length-1];
    const t=(b[0]-a[0])/(c[0]-a[0]);
    if(Math.hypot(b[1]-(a[1]+(c[1]-a[1])*t),b[2]-(a[2]+(c[2]-a[2])*t))<1e-8)out.splice(out.length-2,1);
  }
  return out.map(([t,x,y])=>[Math.round(t*1e4)/1e4,Math.round(x*1e5)/1e5,Math.round(y*1e5)/1e5]);
}

/** Trasa sięga 2,4 s czasu gry: klient nie potrzebuje nowej próbki, dopóki jednostka idzie zgodnie z nią. */
const STEPS=24;
const steps=(speed:number)=>speed>0?STEPS:1;

function sampleOf(s:GameState,u:Unit,explored:readonly number[],seq:number,speed:number,lookahead=steps(speed)):OwnedSample {
  return {id:u.id,x:u.x,y:u.y,seq,rate:UNITS[u.type].speed,
    knots:wireKnots(ownTrajectory(s,u,explored,lookahead))};
}

export function ownedSamples(s:GameState,actor:number,orders:ReadonlyMap<number,number>,speed:number):OwnedSample[] {
  const explored=exploredFor(s,actor);
  return s.units.filter(u=>u.faction===actor).map(u=>sampleOf(s,u,explored,routePending(u)?0:orders.get(u.id)??0,speed));
}

/** Co klient już wie o trasie jednostki (ostatnia wysłana próbka). */
interface Sent { time:number; knots:readonly MotionKnot[]; seq:number; path:readonly number[]; speed:number; complete:boolean; orderedAt?:number; shortUntil?:number }
export type OwnedTracker=Map<number,Sent>;

/** Odchylenie od wysłanej trasy, od którego klient od razu dostaje nową próbkę (ok. 3 piksele).
 * Mniejsze odchylenia (przepychanie w tłumie) poprawiamy najpóźniej po sekundzie. */
const DRIFT=.1;
const SMALL_DRIFT=.03;

/**
 * Tylko zmienione trasy własnych jednostek. Próbkę wysyłamy, gdy jednostka dostała nowy rozkaz
 * lub trasę, zboczyła z poprzedniej (np. przepychanie w tłumie, walka), kończy się jej horyzont
 * albo zmieniła się prędkość gry. Jednostki, których już nie ma, trafiają do `gone`.
 * `full` wysyła wszystko i zaczyna śledzenie od nowa (migawka świata).
 */
/** Zwarty zapis próbki: [id, seq, prędkość, x0, y0, t1, x1, y1, …] (pierwszy węzeł to chwila 0). */
export function packOwned(samples:readonly OwnedSample[]):number[][] {
  return samples.map(p=>{
    const row=[p.id,p.seq,p.rate];
    for(const [t,x,y] of p.knots)row.push(...(row.length===3?[x,y]:[t,x,y]));
    return row;
  });
}

export function ownedChanges(s:GameState,actor:number,orders:ReadonlyMap<number,number>,speed:number,tracker:OwnedTracker,full=false,adaptive=false):{owned:OwnedSample[];gone:number[]} {
  const explored=exploredFor(s,actor);
  if(full)tracker.clear();
  const owned:OwnedSample[]=[],present=new Set<number>();
  for(const u of s.units){
    if(u.faction!==actor)continue;
    present.add(u.id);
    const prev=tracker.get(u.id),seq=routePending(u)?prev?.seq??0:orders.get(u.id)??0;
    // walka wręcz co krok zakłada nową pustą trasę: pusta i pusta to ta sama trasa
    const samePath=!!prev&&(prev.path===u.path||(!prev.path.length&&!u.path.length));
    if(prev&&samePath&&prev.seq===seq&&prev.speed===speed){
      const age=s.time-prev.time,at=sampleTrajectory(prev.knots,age);
      const onPath=u.pathIdx<u.path.length;
      const horizon=prev.knots[prev.knots.length-1][0]-age;
      const drift=Math.hypot(at.x-u.x,at.y-u.y);
      if(drift<DRIFT&&(drift<SMALL_DRIFT||age<1)&&(!onPath||prev.complete||horizon>.3+.25*speed))continue;
    }
    const newOrder=prev?.seq!==seq,orderedAt=newOrder?s.time:prev?.orderedAt??s.time;
    const frequentlyReplaced=adaptive&&seq>0&&prev&&prev.seq>0&&newOrder&&s.time-(prev.orderedAt??-99)<=.45*Math.max(1,speed);
    const shortUntil=frequentlyReplaced?s.time+.5*Math.max(1,speed):prev?.shortUntil??0;
    // During rapid replacement the unused distant future is superseded almost immediately.
    // Keep one second of exact motion (at least the unchanged client lead budget),
    // refresh before it expires, and return to the long trajectory after input quiets.
    const lookahead=adaptive&&speed>0&&s.time<shortUntil?Math.min(STEPS,Math.max(10,Math.ceil(10*speed))):steps(speed);
    const sample=sampleOf(s,u,explored,seq,speed,lookahead);
    // trasa sięga końca ścieżki: horyzont nie wygasa, nowa próbka tylko przy zmianie
    const last=sample.knots[sample.knots.length-1],end=u.path[u.path.length-1];
    const complete=end!==undefined&&Math.abs(last[1]-(end%s.map.w+.5))<1e-4&&Math.abs(last[2]-(Math.floor(end/s.map.w)+.5))<1e-4;
    tracker.set(u.id,{time:s.time,knots:sample.knots,seq,path:u.path,speed,complete,orderedAt,shortUntil});
    owned.push(sample);
  }
  const gone:number[]=[];
  for(const id of tracker.keys())if(!present.has(id)){gone.push(id);tracker.delete(id);}
  return {owned,gone};
}
