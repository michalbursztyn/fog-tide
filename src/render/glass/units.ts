import { type Ctx, type Pose } from '../races/types';
import { G,facet,line,oval,poly,seal } from './kit';

function pilgrim(c:Ctx,x:number,y:number,pose:Pose,small=false):void {
 const step=pose==='step'?2:0,arm=pose==='strike'?-2:0;
 line(c,x-2,y,x-3-step*.4,y+5,G.dark,2);line(c,x+2,y,x+3+step*.4,y+5,G.base,2);
 poly(c,[x-4,y-9,x+4,y-9,x+6,y+1,x,y+3,x-6,y+1],G.cloth);
 poly(c,[x-3,y-9,x,y-12,x+3,y-9,x+2,y-5,x-2,y-5],G.base);
 poly(c,[x-1,y-10,x+2,y-9,x+1,y-6,x-1,y-7],G.face);
 line(c,x-4,y-5,x-6,y-2+arm,G.brass,1.3);
 if(!small){line(c,x+4,y-5,x+7,y-1+arm,G.shade,2);line(c,x,y-4,x,y+1,G.violet,.8);}
}

export function glassUnit(c:Ctx,type:string,color:string,pose:Pose):boolean {
 const step=pose==='step'?1.5:0,hit=pose==='strike'?2:0;
 const marked=()=>{line(c,14,25,18,25,color,1.5);return true;};
 oval(c,16,27,9,1.7,'rgba(18,23,33,.24)');
 switch(type) {
  case 'shard':
   oval(c,16,25,7,1,G.base);facet(c,16,22-step,8,16,G.glass);
   poly(c,[6,19,9,14,11,19,8,22],G.violet);poly(c,[23,15,27,18,24,22,22,19],G.shade);
   line(c,13,13,17+hit,13,G.glow,1);return marked();
  case 'mirror':
   poly(c,[6-step,25,12,17,14,19,12,25],G.base);poly(c,[21,17,26+step,24,23,25,18,19],G.shade);
   poly(c,[9,16,15,8,20,10,23,17,16,21],G.glass);poly(c,[15,8,20,10,16,19,12,16],G.face);
   poly(c,[20,12,27+hit,8,25,17,21,19],G.violet);seal(c,15,13);return marked();
  case 'colossus':
   line(c,12,20,11-step,27,G.base,4);line(c,21,20,23+step,27,G.shade,4);
   poly(c,[10,12,22,11,24,21,17,24,8,21],G.base);
   facet(c,16,22,10,15,G.glass);facet(c,7,19,7,10,G.violet);facet(c,24+hit,19-hit,7,12,G.shade);
   poly(c,[12,8,16,4,21,7,20,12,13,13],G.cloth);poly(c,[15,7,18,6,19,10,16,11],G.face);
   line(c,15,15,18,15,G.brass,1.3);return marked();
  case 'prism':
  case 'settlers':
   pilgrim(c,15,21,pose);line(c,26,27,25,9,G.brass,1.3);facet(c,25,12,5,8,G.violet);
   if(type==='prism'){poly(c,[8,10,10,6,14,9],G.brass);poly(c,[16,8,20,5,21,10],G.brass);seal(c,25,9);}
   return marked();
  case 'choir':
   poly(c,[6,25,11,21,22,21,27,25,16,28],G.base);line(c,8,23,24,23,G.brass,1.3);
   for(const [x,h] of [[9,13],[16,19],[23,15]]){facet(c,x,21-step,5,h,G.violet);line(c,x-1,17,x+1,17,G.glow,.8);}
   if(hit)oval(c,16,13,11,4,'rgba(190,215,206,.2)',G.glass);return marked();
  case 'lens':
   poly(c,[9,26,13,22,19,22,23,26],G.base);line(c,16,25,16,17,G.brass,2);
   oval(c,16,14-step,9,9,G.base,G.dark);oval(c,16,14-step,6,6,G.glass,G.brass);
   poly(c,[12,14,16,8,20,14,16,19],G.violet);seal(c,16,14,G.light);return marked();
  case 'glass_procession':
   pilgrim(c,8,22,pose,true);pilgrim(c,24,22,pose,true);
   line(c,7,19-step,25,19-step,G.brass,1.8);poly(c,[12,21-step,12,12-step,20,12-step,20,21-step],G.base);
   facet(c,16,18-step,7,13,G.violet);poly(c,[10,11-step,16,5-step,22,11-step,16,13-step],G.glass);
   seal(c,16,11-step);return marked();
  default:return false;
 }
}

export function glassPortrait(c:Ctx,color=G.glow):void {
 poly(c,[9,63,13,45,25,38,40,38,53,47,57,63],G.cloth);
 poly(c,[17,42,18,20,32,8,46,20,48,44,40,40,39,24,25,24,24,40],G.base);
 poly(c,[25,23,32,18,40,23,38,37,32,42,25,35],G.glass);
 poly(c,[32,18,40,23,38,37,32,42,32,23],G.shade);
 line(c,27,27,30,27,G.glow,1.5);line(c,34,27,37,27,G.glow,1.5);
 line(c,20,44,31,61,G.brass,1.3);line(c,45,44,35,61,G.brass,1.3);seal(c,33,49,color);
 facet(c,55,50,7,22,G.violet);line(c,55,52,55,63,G.brass,2);
}

export function glassProjectile(c:Ctx):void {poly(c,[2,4,8,2,14,4,8,6],G.face);line(c,1,4,9,4,G.violet,1);}
