import { hexToRgb, type RaceArt, type Ctx } from '../races/types';
import { G,base,facet,line,oval,poly,seal } from './kit';
import { glassUnit,glassPortrait,glassProjectile } from './units';

function portal(c:Ctx,x:number,y:number,w:number,h:number):void {
 poly(c,[x-w/2-2,y,x-w/2,y-h+4,x,y-h,x+w/2,y-h+4,x+w/2+2,y],G.glass);
 poly(c,[x-w/2+2,y,x-w/2+3,y-h+6,x,y-h+3,x+w/2-3,y-h+6,x+w/2-2,y],G.dark);
 line(c,x-w/2+1,y-1,x-w/2+2,y-h+5,G.face,1);line(c,x+w/2-1,y-1,x+w/2-2,y-h+5,G.shade,1);
}
function building(c:Ctx,type:string,color=G.brass):void {
 base(c);
 switch(type) {
  case 'hearth':
   portal(c,24,36,20,26);facet(c,24,34,7,20,G.violet);seal(c,24,19);
   for(const x of [10,38]){facet(c,x,35,5,15,G.shade);line(c,x,24,x,31,G.brass,1);}break;
  case 'huts':
   for(const [x,y] of [[16,35],[31,37]]){poly(c,[x-7,y,x-6,y-15,x,y-20,x+6,y-15,x+7,y],G.base);poly(c,[x-6,y-15,x,y-20,x+6,y-15,x,y-12],G.glass);poly(c,[x-2,y,x-2,y-7,x+2,y-7,x+2,y],G.dark);line(c,x-4,y-11,x-4,y-6,G.violet,1);}break;
  case 'farm':
   for(let k=0;k<3;k++){const y=24+k*5;poly(c,[8,y,30,y-4,40,y,18,y+4],G.shade);line(c,10,y,18,y+2,G.face,.8);for(let j=0;j<4;j++)facet(c,15+j*5,y-1,2.4,3+(j+k)%3,G.light);}break;
  case 'lumber':
  case 'sawmill':
   portal(c,18,35,16,23);oval(c,29,31,10,4,G.base,G.dark);oval(c,29,28,8,3,G.glass,G.brass);
   line(c,28,19,32,29,G.brass,2);oval(c,29,20,6,6,G.violet,G.dark);line(c,25,16,33,24,G.face,1);break;
  case 'condenser':
   for(const x of [13,35])facet(c,x,35,7,19,G.shade);
   oval(c,24,26,10,5,G.base,G.brass);facet(c,24,29,11,24,G.violet);seal(c,24,15);break;
  case 'barracks':
  case 'armory':
   poly(c,[8,36,9,20,18,15,36,18,40,35],G.base);poly(c,[9,20,18,10,36,13,40,20,24,24],G.glass);
   portal(c,24,36,12,17);for(const x of [11,36]){line(c,x,32,x-1,18,G.brass,1.4);facet(c,x-1,20,4,8,G.violet);}break;
  case 'anchor':
  case 'heart':
   for(const x of [10,38])facet(c,x,35,6,12,G.shade);
   portal(c,24,35,23,27);oval(c,24,22,7,7,G.dark,G.brass);facet(c,24,26,8,13,G.violet);seal(c,24,20);break;
  case 'nets':
   for(const x of [9,39])facet(c,x,35,5,22,G.shade);
   for(let k=0;k<5;k++){line(c,10,16+k*4,38,19+k*3,G.glass,.7);line(c,10+k*5,17,16+k*5,33,G.violet,.7);}break;
  case 'workshop':
   poly(c,[8,36,8,23,20,19,37,22,39,36],G.base);oval(c,24,22,10,5,G.glass,G.dark);
   for(const x of [13,34]){facet(c,x,24,6,17,G.violet);line(c,x,10,x,14,G.face,1);}
   poly(c,[20,34,20,27,28,27,28,34],G.dark);seal(c,24,22);break;
  case 'shrine':
  case 'bellhouse':
   portal(c,24,36,22,30);line(c,24,11,24,22,G.brass,1.2);oval(c,24,24,6,7,G.violet,G.dark);
   poly(c,[18,28,24,18,30,28,24,31],G.glass);seal(c,24,25);break;
  case 'lighthouse':
   poly(c,[16,36,18,17,24,9,30,17,32,36],G.base);portal(c,24,19,15,15);
   facet(c,24,17,7,11,G.violet);line(c,18,29,28,29,G.brass,1.3);seal(c,24,12);break;
  case 'mill':
   for(const x of [14,32]){oval(c,x,28,8,7,G.shade,G.dark);oval(c,x,24,8,3,G.glass,G.brass);}
   facet(c,24,28,6,18,G.violet);line(c,24,14,35,8,G.brass,1.4);break;
  default:portal(c,24,36,20,24);facet(c,24,30,7,12,G.violet);
 }
 seal(c,24,33,color);
}

export const glassArt:RaceArt={
 style:'glass',palette:()=>({wall:G.glass,roof:G.violet,accent:G.brass,dark:G.dark}),
 town:{roadA:hexToRgb('#7f8791'),roadB:hexToRgb('#6c7582'),roadEdge:hexToRgb('#444e5f'),plaza:hexToRgb('#92969c'),plaza2:hexToRgb('#757e8d'),soilA:hexToRgb('#667080'),soilB:hexToRgb('#566274'),crops:[hexToRgb(G.light),hexToRgb(G.violet),hexToRgb(G.face)],fence:hexToRgb(G.glass),fenceDark:hexToRgb(G.dark)},
 wall:{dark:G.dark,base:G.base,face:G.glass,top:G.face,high:G.light,height:3,width:6,threshold:'#92969c',beam:G.shade},
 building:(c,type,color)=>building(c,type,color),
 huts(c,variant,color){c.save();c.translate(variant%3-1,variant>=3?-1:0);building(c,'huts',color);if(variant>=3)facet(c,24,39,4,11,G.violet);c.restore();},
 hearth(c,level,color){
   base(c,32,50,24);portal(c,32,48,24,32);
   for(const [x,h] of [[15,22],[23,34],[41,34],[49,22]])facet(c,x,46,7,h,G.glass);
   poly(c,[16,20,32,9,48,20,32,25],G.violet);poly(c,[16,20,32,9,30,21],G.face,G.face);
   oval(c,32,35,7,8,G.dark,G.brass);facet(c,32,39,8,14,G.violet);seal(c,32,32);seal(c,32,43,color);
   if(level>=3){facet(c,7,47,5,30,G.violet);facet(c,57,47,5,30,G.violet);line(c,9,17,55,17,G.brass,1.5);}
 },
 tower(c,color){c.save();c.translate(-24,-38);base(c,24,38,11);portal(c,24,36,18,48);facet(c,24,28,8,32,G.violet);seal(c,24,10);seal(c,24,23,color);facet(c,12,37,5,15,G.shade);facet(c,36,37,5,15,G.shade);c.restore();},
 wallCrest(c,x,y,_dx,_dy,_i,color){line(c,x-1,y,x+1,y,color,1.2);},
 gatePost(c,x,y,tx,height,side){poly(c,[x-3,y,x+tx-2,y-height+4,x+tx,y-height,x+tx+3,y-height+4,x+3,y],G.glass);line(c,x-2,y-1,x+tx-1,y-height+4,G.face,1);line(c,x+2,y-1,x+tx+2,y-height+4,G.shade,1);},
 gateCrest(c,x,y,color){poly(c,[x-4,y,x,y-5,x+4,y,x,y+2],color);line(c,x-2,y,x+2,y,G.light,.8);},
 prop(c,kind){base(c,14,24,9);if(kind==='banner'||kind==='lamp'){line(c,14,22,14,7,G.brass,1);facet(c,14,12,5,8,G.violet);}else if(kind==='well')oval(c,14,20,7,3,G.dark,G.glass);else for(let k=0;k<3;k++)facet(c,8+k*6,22,4,5+k%2*3,G.shade);},
 unit:(c,type,color,pose)=>{glassUnit(c,type,color,pose);},portrait:(c,color)=>glassPortrait(c,color),projectile:(c)=>glassProjectile(c),
};
