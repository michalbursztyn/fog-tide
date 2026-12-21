// Duże istoty w tej samej siatce piksela co wojsko. Głowa, kończyny i ich
// prześwity mają pierwszeństwo przed fakturą; kolor właściciela jest akcentem.
import type { WildPose } from './wildlifeArt';
type Ctx=CanvasRenderingContext2D;
const INK='#28272c';
function p(c:Ctx,x:number,y:number,w:number,h:number,col:string):void {
  c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
}
function poly(c:Ctx,a:number[],col:string):void {
  const ys=a.filter((_,i)=>i%2===1);
  for(let y=Math.floor(Math.min(...ys));y<Math.ceil(Math.max(...ys));y++){
    const xs:number[]=[];
    for(let i=0;i<a.length;i+=2){const j=(i+2)%a.length,ay=a[i+1],by=a[j+1];
      if((ay<=y+.5&&by>y+.5)||(by<=y+.5&&ay>y+.5))xs.push(a[i]+(y+.5-ay)/(by-ay)*(a[j]-a[i]));}
    xs.sort((u,v)=>u-v);for(let i=0;i+1<xs.length;i+=2){const x=Math.ceil(xs[i]-.5);p(c,x,y,Math.ceil(xs[i+1]-.5)-x,1,col);}
  }
}
function line(c:Ctx,x:number,y:number,ex:number,ey:number,col:string):void {
  x=Math.round(x);y=Math.round(y);ex=Math.round(ex);ey=Math.round(ey);
  const dx=Math.abs(ex-x),dy=-Math.abs(ey-y),sx=x<ex?1:-1,sy=y<ey?1:-1;let e=dx+dy;
  for(;;){p(c,x,y,1,1,col);if(x===ex&&y===ey)break;const e2=e*2;
    if(e2>=dy){e+=dy;x+=sx;}if(e2<=dx){e+=dx;y+=sy;}}
}
function beam(c:Ctx,x:number,y:number,ex:number,ey:number,w:number,end:number,col:string):void {
  const d=Math.hypot(ex-x,ey-y)||1,nx=(ey-y)/d/2,ny=(x-ex)/d/2;
  poly(c,[x+nx*w,y+ny*w,ex+nx*end,ey+ny*end,ex-nx*end,ey-ny*end,x-nx*w,y-ny*w],col);
}
function limb(c:Ctx,a:number[],w:number,col:string,light:string):void {
  beam(c,a[0],a[1],a[2],a[3],w,w*.8,col);beam(c,a[2],a[3],a[4],a[5],w*.8,w*.6,col);
  line(c,a[0]-1,a[1],a[2]-1,a[3],light);line(c,a[2]-1,a[3],a[4]-1,a[5]-1,light);
}
function shadow(c:Ctx,x:number,y:number,w:number):void {
  c.globalAlpha=.25;poly(c,[x-w,y-1,x-w+4,y-3,x+w-3,y-3,x+w,y,x+w-4,y+2,x-w+3,y+2],'#24352e');c.globalAlpha=1;
}
const T={skin:'#7b7c6b',light:'#a0a087',shade:'#555f54',dark:'#39483f',face:'#92917a',
  brow:'#b4ae90',stone:'#495d68',stoneLight:'#869b9c',stoneDark:'#2e414d',tusk:'#d2c7a6'};
function trollRock(c:Ctx,x:number,y:number):void {
  poly(c,[x-6,y-3,x-4,y-8,x+2,y-9,x+6,y-5,x+5,y+1,x,y+3,x-5,y+1],T.stoneDark);
  poly(c,[x-5,y-3,x-3,y-7,x+2,y-8,x+5,y-4,x+3,y,x,y+1],T.stone);
  poly(c,[x-4,y-5,x-3,y-7,x+2,y-8,x+4,y-5,x,y-4],T.stoneLight);
  line(c,x,y-3,x+1,y,T.stoneDark);
}
function trollHand(c:Ctx,x:number,y:number):void {
  poly(c,[x-4,y-2,x-1,y-4,x+3,y-3,x+5,y,x+4,y+3,x-3,y+3,x-5,y],T.shade);
  poly(c,[x-4,y-2,x-1,y-3,x+2,y-2,x+3,y,x-3,y+1],T.skin);
  p(c,x-3,y,2,2,T.light);p(c,x,y,2,2,T.light);p(c,x+3,y,1,2,T.light);
  line(c,x-1,y+1,x-1,y+3,T.dark);line(c,x+2,y+1,x+2,y+3,T.dark);
}
function trollHead(c:Ctx,x:number,y:number,angry:boolean,rest:boolean):void {
  // Low forehead and cheek planes continue the shoulders; there is no separate head rim.
  poly(c,[x-7,y-2,x-9,y-3,x-9,y,x-6,y+2],T.shade);
  poly(c,[x+5,y-1,x+8,y-3,x+8,y,x+5,y+2],T.shade);
  poly(c,[x-6,y-5,x-3,y-7,x+3,y-7,x+6,y-4,x+7,y+2,x+4,y+6,x-3,y+6,x-6,y+3,x-7,y],T.skin);
  poly(c,[x-5,y-4,x-3,y-6,x+3,y-6,x+5,y-4,x+4,y-2,x-4,y-2],T.light);
  poly(c,[x-5,y,x-1,y+1,x+1,y+4,x+4,y+4,x+3,y+6,x-3,y+5,x-5,y+3],T.face);
  // Two dark sockets sit under a single heavy brow, rather than a pale skull mask.
  poly(c,[x-5,y-2,x-2,y-3,x,y-1,x-1,y+1,x-5,y],T.dark);
  poly(c,[x+2,y-2,x+5,y-2,x+6,y,x+2,y+1],T.dark);
  if(!rest){p(c,x-3,y-1,1,1,angry?'#e2bb76':'#d0c499');p(c,x+4,y-1,1,1,angry?'#e2bb76':'#d0c499');}
  line(c,x-5,y-3,x-1,y-2,T.brow);line(c,x+2,y-3,x+5,y-3,T.brow);
  poly(c,[x,y-2,x+2,y-2,x+3,y+1,x+5,y+2,x+4,y+3,x-1,y+3,x-2,y+1],T.brow);
  p(c,x-1,y+2,1,1,T.dark);p(c,x+3,y+2,1,1,T.dark);
  if(angry){poly(c,[x-3,y+4,x+1,y+3,x+5,y+4,x+4,y+6,x,y+7,x-3,y+6],INK);}
  else line(c,x-3,y+4,x+4,y+4,T.dark);
  p(c,x-3,y+2,1,3,T.tusk);p(c,x+4,y+2,1,3,T.tusk);
  line(c,x-2,y+6,x+3,y+6,T.shade);
}
export function drawBoulderTroll(c:Ctx,pose:WildPose,color:string|null):void {
  const rest=pose==='rest',angry=pose==='rage'||pose==='rage2',strike=pose==='strike';
  const run=pose==='step'||pose==='rage'?1:pose==='step2'||pose==='rage2'?-1:0;
  const dy=rest?5:angry?-3:pose==='step2'?-1:0,dx=strike?2:0;
  shadow(c,28,40,22);
  // Splayed knees, short shins and broad feet carry a low, forward-heavy torso.
  const farFoot=rest?17:17-run*2,nearFoot=rest?39:37+run*2,nearY=40-Math.max(run,0);
  limb(c,[24,29,rest?16:19-run,35,farFoot,40],8,T.dark,T.shade);
  poly(c,[farFoot-4,38,farFoot,37,farFoot+5,40,farFoot+4,41,farFoot-5,41],T.shade);
  limb(c,[32,29,rest?40:38+run,33,nearFoot,nearY],9,T.shade,T.skin);
  poly(c,[nearFoot-3,nearY-2,nearFoot+2,nearY-2,nearFoot+6,nearY,nearFoot+5,nearY+1,nearFoot-4,nearY+1],T.skin);
  p(c,nearFoot+1,nearY-1,2,1,T.light);p(c,nearFoot+4,nearY,1,1,T.tusk);
  const far=[17+dx,17+dy,rest?10:9-run,27+dy*.3,rest?12:8+run*2,rest?36:38-Math.max(-run,0)*3];
  limb(c,far,10,T.shade,T.skin);trollHand(c,far[4],far[5]);
  // A broad sloping back and high shoulder girdle shelter the small sunken head.
  poly(c,[13+dx,18+dy,16+dx,12+dy,23+dx,9+dy,29+dx,10+dy,36+dx,13+dy,41+dx,19+dy,
    39+dx,25+dy,34,30+dy*.3,30,33,23,31,20+dx,26+dy],T.skin);
  poly(c,[14+dx,18+dy,17+dx,13+dy,23+dx,10+dy,28+dx,11+dy,26+dx,14+dy,20+dx,16+dy,18+dx,21+dy],T.light);
  poly(c,[14+dx,20+dy,19+dx,20+dy,23,27,29,30,31,33,23,31,20,27],T.shade);
  poly(c,[32+dx,21+dy,39+dx,20+dy,38,26+dy*.5,33,29,29,28],T.dark);
  line(c,20+dx,18+dy,23+dx,20+dy,T.shade);line(c,21+dx,22+dy,24+dx,23+dy,T.light);
  // Two large rock-like shoulder planes, without a coat of little round bumps.
  poly(c,[14+dx,15+dy,16+dx,11+dy,21+dx,10+dy,24+dx,13+dy,19+dx,16+dy],T.shade);
  line(c,16+dx,12+dy,21+dx,11+dy,T.light);p(c,18+dx,13+dy,3,1,'#8c9578');
  // Torn hide hangs between the legs, leaving both knees and the stance visible.
  poly(c,[23,28+dy*.3,32,29+dy*.3,34,33,31,32,30,36,27,34,25,35,23,32],'#514c3e');
  line(c,24,29+dy*.3,31,30+dy*.3,'#8d8164');p(c,25,30+dy*.3,2,2,'#b1a17d');
  const elbow=angry?[44+run,22-run]:strike?[46,24]:rest?[43,30]:[44,26+run];
  const hand=angry?[44+run,14+run]:strike?[48,35]:rest?[46,37]:[44+run,32-run];
  limb(c,[38+dx,18+dy,...elbow,...hand],10,T.shade,T.light);
  poly(c,[36+dx,16+dy,40+dx,17+dy,43,21+dy,41,25+dy,38,23+dy],T.skin);
  line(c,39+dx,18+dy,41,21+dy,T.light);
  trollRock(c,hand[0]+1,hand[1]-1);trollHand(c,hand[0]-1,hand[1]+1);
  if(color){
    poly(c,[elbow[0]-4,elbow[1]-3,elbow[0]+3,elbow[1]-2,elbow[0]+3,elbow[1]+1,elbow[0]-3,elbow[1]],color);
    p(c,elbow[0]-3,elbow[1]+1,2,3,color);
  }
  trollHead(c,32+dx,21+dy,angry,rest);
}

const E={bark:'#7d8876',light:'#b5b7a0',old:'#d1d1b3',shade:'#455e52',deep:'#2d423b',
  leaf:'#496c57',leafLight:'#6e8765',leafDark:'#2c4a43',moss:'#81967b',eye:'#c8cf9c'};
function branch(c:Ctx,a:number[],w:number):void {limb(c,a,w,E.shade,E.light);}
function leaves(c:Ctx,x:number,y:number):void {
  poly(c,[x-4,y,x-4,y-3,x-2,y-5,x+2,y-4,x+4,y-2,x+3,y+1,x,y+2],E.leafDark);
  poly(c,[x-3,y-2,x-1,y-4,x+2,y-3,x+2,y,x-1,y+1],E.leaf);
  p(c,x-2,y-3,2,1,E.leafLight);p(c,x,y-2,2,1,'#9aa87a');
}
export function drawOldTreant(c:Ctx,pose:WildPose,color:string|null):void {
  const rooted=pose==='root'||pose==='sleep',sleep=pose==='sleep',dig=pose==='dig',strike=pose==='strike';
  const run=pose==='step'?1:pose==='step2'?-1:0,dy=sleep?2:dig?-1:run<0?-1:0;
  shadow(c,24,56,19);
  // Two articulated legs become spreading roots when the creature holds ground.
  if(rooted||dig){
    for(const a of [[20,43,14,51,4,56],[22,44,20,53,13,57],[28,44,34,52,44,56],[27,45,29,54,35,57]])branch(c,a,4);
    for(const [x,y,ex]of [[6,55,3],[13,56,9],[41,55,45],[35,56,39]])line(c,x,y,ex,y-1,E.bark);
  }else{
    branch(c,[21,43,17-run*2,49,16-run*3,56],6);
    branch(c,[28,43,30+run*2,50,31+run*3,56-Math.abs(run)],6);
    for(const [x,y]of [[16-run*3,56],[31+run*3,56-Math.abs(run)]]){
      poly(c,[x-3,y-1,x+1,y-2,x+5,y,x+6,y+1,x-4,y+1],E.shade);
      line(c,x-2,y-1,x+3,y,E.bark);line(c,x,y,x-4,y+1,E.light);
    }
  }
  const far=rooted&&!sleep?[16,27,9,24,6,19]:[16,28+dy,9-run,36,10-run,44];
  branch(c,far,5);
  for(const [dx,ddy]of [[-3,2],[-1,4],[2,3]])line(c,far[4],far[5],far[4]+dx,far[5]+ddy,E.shade);
  // Shoulders, ribbed chest, waist and long face are parts of one ancient trunk.
  poly(c,[17,22+dy,22,19+dy,28,20+dy,33,25+dy,31,34+dy,30,44,26,47,20,45,18,37+dy,14,30+dy],E.bark);
  poly(c,[17,24+dy,21,22+dy,21,32+dy,24,39,22,44,19,42,18,34+dy,15,30+dy],E.light);
  poly(c,[28,23+dy,33,26+dy,30,35+dy,30,44,26,47,25,39,27,33+dy],E.shade);
  for(const [x,y,ex,ey]of [[22,29,23,36],[20,36,21,42],[26,30,25,36],[27,38,28,43]])line(c,x,y+dy,ex,ey,E.shade);
  p(c,18,32+dy,2,2,E.moss);p(c,27,35+dy,2,3,E.moss);
  // Bare, uneven crown branches replace the row of round leaves hiding the head.
  branch(c,[20,19+dy,15,13,10,8],3);branch(c,[16,14,8,13,5,8],2);
  branch(c,[24,15+dy,23,8,26,3],3);line(c,23,8,19,4,E.bark);line(c,26,4,29,2,E.light);
  branch(c,[28,17+dy,32,10,38,7],3);line(c,33,10,34,5,E.bark);line(c,38,7,41,10,E.shade);
  leaves(c,9,11);leaves(c,18,8);leaves(c,33,12);leaves(c,37,7);
  // The brow, deep-set eyes, long nose and hanging lichen give the Ent a readable face.
  poly(c,[20,13+dy,24,10+dy,29,13+dy,31,19+dy,29,27+dy,25,30+dy,20,27+dy,18,20+dy],E.bark);
  poly(c,[20,15+dy,23,12+dy,24,16+dy,22,19+dy,20,23+dy,19,20+dy],E.light);
  poly(c,[28,14+dy,31,19+dy,29,26+dy,26,29+dy,26,23+dy,28,20+dy],E.shade);
  poly(c,[20,17+dy,23,16+dy,24,18+dy,21,19+dy],E.deep);
  poly(c,[26,17+dy,29,17+dy,29,19+dy,26,20+dy],E.deep);
  p(c,21,18+dy,1,1,sleep?E.deep:E.eye);p(c,27,18+dy,1,1,sleep?E.deep:E.eye);
  poly(c,[24,17+dy,26,19+dy,27,24+dy,24,25+dy,23,23+dy],E.light);
  p(c,24,24+dy,2,1,E.shade);line(c,22,27+dy,27,27+dy,E.deep);
  poly(c,[20,25+dy,22,29+dy,25,30+dy,29,25+dy,29,32+dy,27,37+dy,25,34+dy,23,39+dy,21,34+dy,19,36+dy,19,30+dy],E.shade);
  for(const a of [[21,29,22,35],[24,30,24,37],[27,28,26,34],[19,28,20,33]])line(c,a[0],a[1]+dy,a[2],a[3]+dy,E.moss);
  p(c,21,30+dy,1,3,'#a4ad8a');p(c,26,28+dy,1,3,'#a4ad8a');
  const near=strike?[31,27+dy,39,32,43,39]:rooted&&!sleep?[31,26,38,23,41,17]:[31,28+dy,36+run,36,38+run,44];
  branch(c,near,6);
  // Twig fingers remain apart at normal camera zoom.
  for(const [dx,ddy]of strike?[[2,-1],[3,1],[0,4]]:rooted&&!sleep?[[2,-3],[4,-1],[3,2]]:[[-2,4],[1,4],[3,2]]){
    line(c,near[4],near[5],near[4]+dx,near[5]+ddy,E.bark);p(c,near[4]+dx,near[5]+ddy,1,1,E.light);
  }
  p(c,near[2]-1,near[3]-1,2,2,E.old);line(c,near[2],near[3]+2,near[4],near[5]-1,E.bark);
  if(color){
    poly(c,[19,40,30,39,30,42,20,43],color);poly(c,[29,40,34,43,31,46,30,43],color);
  }
  if(dig){for(const [x,y]of [[9,53],[15,50],[35,52],[40,54]]){p(c,x,y,2,2,'#756a4e');p(c,x,y,1,1,'#a19471');}}
}
