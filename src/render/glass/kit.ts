import { poly as polygon, circle, type Ctx } from '../races/types';
export const G={dark:'#303541',base:'#4c5366',shade:'#657587',glass:'#9aabb3',face:'#c3cccb',light:'#e3dfce',violet:'#8c819a',brass:'#bca780',cloth:'#555b70',glow:'#cedfcf'};
export const poly=(c:Ctx,p:number[],fill:string,stroke=G.dark,lw=.8)=>polygon(c,p,fill,stroke,lw);
export function line(c:Ctx,x:number,y:number,xx:number,yy:number,color:string,w=1):void{c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.stroke();}
export function oval(c:Ctx,x:number,y:number,rx:number,ry:number,fill:string,stroke?:string):void{c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=.8;c.stroke();}}
export function facet(c:Ctx,x:number,y:number,w:number,h:number,fill=G.glass):void {
 poly(c,[x-w/2,y,x-w*.38,y-h*.68,x,y-h,x+w*.4,y-h*.75,x+w/2,y-1,x,y+1],fill);
 poly(c,[x,y-h,x+w*.4,y-h*.75,x+w/2,y-1,x+1,y],G.shade);
 poly(c,[x-w/2+1,y-2,x-w*.3,y-h*.64,x,y-h+2,x-1,y-3],G.face,G.face,.4);
 line(c,x-w*.33,y-h*.63,x,y-h+2,G.face,.8);line(c,x,y-h+2,x+1,y-2,G.face,.7);
}
export function base(c:Ctx,x=24,y=38,w=17):void {
 poly(c,[x-w,y-2,x-w+4,y-6,x+w-4,y-6,x+w,y-2,x+w-3,y+2,x-w+3,y+2],G.base);
 line(c,x-w+3,y-1,x+w-3,y-1,G.glass,1);line(c,x-w+5,y+1,x+w-4,y+1,G.dark,.8);
}
export function seal(c:Ctx,x:number,y:number,color=G.glow):void {circle(c,x,y,2.3,G.dark);line(c,x-2,y,x+2,y,color,.9);line(c,x,y-2,x,y+2,color,.8);}
