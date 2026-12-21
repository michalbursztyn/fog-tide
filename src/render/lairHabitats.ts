// Siedliska rysowane w natywnej siatce tekstury. Bryły, warstwy i prześwity
// pozostają czytelne po pixelCanvas; nie składamy skał i koron z równych owali.
import type { LairLook } from './lairArt';
import { elderwoodFormation } from './elderwoodArt';

type Ctx = CanvasRenderingContext2D;
const C = {
  ink: '#302a28', soil: '#554635', soilLight: '#776348',
  bark: '#796247', barkLight: '#ac9270', barkShade: '#514332', wood: '#c4aa7a',
  moss: '#657443', mossLight: '#92975d', mossShade: '#414e35',
};

function p(c:Ctx,x:number,y:number,w:number,h:number,col:string):void {
  c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
}
/** Scanline polygons keep diagonal faces on the same pixel grid as the buildings. */
function poly(c:Ctx,pts:number[],col:string):void {
  const ys=pts.filter((_,i)=>i%2===1);
  for(let y=Math.floor(Math.min(...ys));y<Math.ceil(Math.max(...ys));y++){
    const xs:number[]=[];
    for(let i=0;i<pts.length;i+=2){const j=(i+2)%pts.length,ay=pts[i+1],by=pts[j+1];
      if((ay<=y+.5&&by>y+.5)||(by<=y+.5&&ay>y+.5))xs.push(pts[i]+(y+.5-ay)/(by-ay)*(pts[j]-pts[i]));
    }
    xs.sort((a,b)=>a-b);
    for(let i=0;i+1<xs.length;i+=2){const x=Math.ceil(xs[i]-.5);p(c,x,y,Math.ceil(xs[i+1]-.5)-x,1,col);}
  }
}
function line(c:Ctx,x:number,y:number,ex:number,ey:number,col:string):void {
  x=Math.round(x);y=Math.round(y);ex=Math.round(ex);ey=Math.round(ey);
  const dx=Math.abs(ex-x),dy=-Math.abs(ey-y),sx=x<ex?1:-1,sy=y<ey?1:-1;let e=dx+dy;
  for(;;){p(c,x,y,1,1,col);if(x===ex&&y===ey)break;const e2=e*2;
    if(e2>=dy){e+=dy;x+=sx;}if(e2<=dx){e+=dx;y+=sy;}}
}
function patch(c:Ctx,pts:number[],col:string,alpha:number):void {
  c.globalAlpha=alpha;poly(c,pts,col);c.globalAlpha=1;
}
function clearing(c:Ctx,soil:string):void {
  patch(c,[-31,1,-22,-4,-5,-6,16,-4,31,2,26,7,8,10,-14,8,-29,5],C.ink,.26);
  patch(c,[-27,1,-17,-3,1,-3,20,-1,28,4,10,7,-10,6,-24,4],soil,.30);
}
function fern(c:Ctx,x:number,y:number,light=false):void {
  const col=light?C.mossLight:C.moss;
  line(c,x,y,x,y-5,C.mossShade);
  for(const [dx,dy] of [[-4,-4],[-3,-2],[3,-5],[4,-2]]){
    line(c,x,y-1,x+dx,y+dy,col);p(c,x+dx,y+dy-1,2,1,col);
  }
}
function bone(c:Ctx,x:number,y:number,col='#c5b99a'):void {
  line(c,x,y,x+4,y-1,col);p(c,x-1,y-1,2,2,col);p(c,x+4,y-2,2,2,col);
}

function den(c:Ctx,look:LairLook):void {
  clearing(c,C.soil);
  // Wykrot pochylony w bok: ciemna bryła ziemi i poszarpana tarcza korzeni.
  poly(c,[-29,4,-29,-3,-24,-10,-18,-16,-9,-20,1,-18,8,-12,16,-8,25,-3,28,5,13,7,-8,7],C.soil);
  poly(c,[-28,-3,-23,-10,-17,-15,-8,-18,0,-16,7,-11,-3,-11,-11,-13,-19,-8],C.soilLight);
  poly(c,[-25,0,-23,-9,-17,-14,-8,-16,-1,-13,6,-6,4,3,-6,5,-20,5],C.barkShade);
  // Złamany pień rośnie ukośnie, bez prostego słupa wbitego w kopiec.
  poly(c,[0,-4,2,-17,8,-25,11,-33,16,-35,17,-32,21,-34,23,-29,18,-21,17,-13,23,-6,25,1,14,3,8,-4],C.barkShade);
  poly(c,[3,-7,5,-17,11,-24,13,-32,16,-32,17,-28,13,-19,13,-11,18,-5,14,-3,10,-7],C.bark);
  poly(c,[12,-32,16,-35,17,-32,21,-34,22,-30,18,-27,14,-28],C.wood);
  line(c,15,-32,18,-31,C.bark);p(c,18,-33,1,2,C.bark);
  poly(c,[16,-20,22,-24,26,-28,29,-25,24,-20,18,-15],C.barkShade);
  line(c,18,-19,24,-23,C.barkLight);
  poly(c,[25,-28,28,-29,30,-26,28,-24,26,-25],C.wood);
  line(c,12,-24,10,-17,C.barkLight);line(c,10,-17,10,-11,C.barkLight);
  line(c,16,-25,14,-17,C.ink);line(c,17,-13,19,-9,C.ink);
  // Nierówne wejście pod warstwą ziemi, przykryte szerokim splotem korzeni.
  poly(c,[-24,2,-23,-5,-19,-10,-12,-11,-5,-8,-1,-2,-2,4,-14,5],C.ink);
  poly(c,[-21,2,-20,-5,-16,-8,-10,-8,-5,-4,-4,3,-12,4], '#17181b');
  poly(c,[-26,3,-25,-5,-20,-12,-12,-15,-4,-12,1,-6,2,3,-1,4,-3,-4,-8,-9,-14,-11,-20,-8,-23,-2,-23,4],C.bark);
  line(c,-25,-2,-22,-8,C.barkLight);line(c,-21,-9,-15,-12,C.barkLight);
  line(c,-12,-12,-7,-10,C.barkLight);
  poly(c,[4,-12,8,-8,9,-1,16,4,24,5,27,8,15,7,5,3,4,-4,0,-8],C.bark);
  line(c,7,-5,7,0,C.barkLight);line(c,9,1,16,5,C.barkLight);
  poly(c,[15,-7,22,-6,27,-1,31,1,30,3,25,2,21,-3,17,-3],C.barkShade);
  line(c,19,-5,24,-2,C.bark);
  // Pozostałości gałęzi, huby i mech mają własne skupiska, a nie równy ornament.
  poly(c,[19,-16,24,-18,26,-17,25,-15,20,-14], '#a48b64');
  p(c,20,-17,4,1,'#c6b18a');p(c,19,-14,4,1,C.barkShade);
  poly(c,[5,-18,8,-23,11,-24,9,-19,7,-16],C.moss);p(c,7,-22,2,2,C.mossLight);
  poly(c,[-23,-11,-18,-15,-14,-15,-17,-12,-22,-9],C.moss);
  line(c,-28,3,-31,0,C.barkShade);line(c,25,5,29,5,C.barkLight);
  fern(c,-28,5);fern(c,24,8,true);p(c,18,5,3,1,C.moss);
  if(look==='live'){
    p(c,-17,-3,1,1,'#dcac60');p(c,-13,-3,1,1,'#dcac60');
    bone(c,-20,6);bone(c,5,6,'#a89c83');
    for(const [x,y] of [[-5,-13],[20,-6]]){line(c,x,y,x+2,y-3,'#b29a76');line(c,x+2,y,x+4,y-3,'#b29a76');}
    p(c,-10,7,3,1,C.ink);p(c,-9,6,1,1,C.ink);
  }else if(look==='empty'){
    line(c,-19,-7,-12,-1,'#8b8c79');line(c,-11,-8,-12,-1,'#8b8c79');
    line(c,-18,-4,-10,-4,'#777968');p(c,-12,-3,1,2,'#b5b39a');
    p(c,-16,3,3,1,C.soilLight);p(c,-10,2,2,1,C.soilLight);fern(c,0,6);
  }else{
    // Psiarnia: lekkie zadaszenie i koryto zostawiają czytelny wykrot.
    poly(c,[-26,-8,-7,-9,-2,-6,-23,-5],C.barkShade);
    line(c,-25,-8,-7,-9,C.wood);line(c,-25,-5,-25,7,C.bark);
    p(c,-26,-5,1,12,C.barkLight);line(c,-2,-6,-1,7,C.barkShade);
    line(c,-27,7,-21,8,'#b5aa83');p(c,-28,3,2,6,C.bark);
    poly(c,[11,6,23,5,22,9,13,10],C.barkShade);
    poly(c,[12,6,22,6,21,8,14,8],'#68868a');p(c,12,5,10,1,C.wood);
    bone(c,-9,7);p(c,2,5,3,2,'#a18d62');
  }
}

function crag(c:Ctx,look:LairLook):void {
  // Te same chłodne łupki co na rubieży Kamiennej Kotliny; jasne są tylko starte krawędzie.
  const r={body:'#617b86',light:'#859b9e',edge:'#a3b0aa',shade:'#4b606b',dark:'#344b58',moss:'#52694f'};
  clearing(c,look==='empty'?C.mossShade:'#4d574e');
  // Zwalona płyta opiera się o niższe głazy. Troll siedzi przed niszą pod nawisem.
  poly(c,[-30,0,-29,-12,-24,-23,-17,-27,-8,-25,-3,-18,-5,-6,-15,2],r.shade);
  poly(c,[-28,-12,-23,-21,-17,-25,-11,-23,-7,-18,-13,-13,-23,-8],r.body);
  poly(c,[10,1,8,-10,12,-20,19,-24,25,-20,28,-12,31,-7,29,2,20,5],r.shade);
  poly(c,[13,-14,15,-20,20,-22,25,-18,25,-12,21,-9,17,-9],r.body);
  poly(c,[15,-20,19,-24,25,-20,23,-17,20,-19,17,-18],r.light);
  poly(c,[25,-18,28,-12,31,-7,28,-3,25,-7],r.dark);
  // Szeroka, nieregularna szczelina jest ciemna; nie ma własnych oczu ani twarzy.
  poly(c,[-23,1,-23,-10,-17,-16,-7,-18,4,-15,11,-9,10,1,0,4,-14,3],r.dark);
  poly(c,[-19,0,-18,-10,-13,-14,-5,-15,3,-12,7,-7,6,1,-5,3], '#243330');
  poly(c,[-15,0,-14,-8,-8,-11,-2,-9,2,-5,2,2,-6,3], '#182523');
  poly(c,[-29,-14,-26,-23,-20,-30,-10,-33,0,-29,8,-23,13,-17,9,-13,0,-14,-9,-17,-20,-14,-25,-10],r.body);
  poly(c,[-26,-23,-20,-29,-10,-31,-2,-28,4,-24,-1,-22,-11,-24,-17,-20,-24,-18],r.light);
  poly(c,[-25,-23,-20,-28,-13,-30,-9,-28,-16,-26,-18,-23],r.edge);
  poly(c,[-20,-14,-10,-18,0,-16,9,-14,8,-11,-2,-13,-10,-14,-17,-11],r.dark);
  line(c,-12,-28,-8,-25,r.dark);line(c,-8,-25,-9,-21,r.dark);
  line(c,-1,-26,3,-23,r.shade);line(c,19,-20,18,-16,r.dark);
  line(c,18,-16,22,-13,r.dark);p(c,-24,-18,3,1,r.edge);
  poly(c,[-23,-25,-19,-29,-13,-30,-11,-28,-16,-26,-18,-23,-22,-22],r.moss);
  p(c,-20,-27,3,1,'#83926b');p(c,-18,-25,2,1,'#83926b');
  poly(c,[18,-22,22,-22,25,-19,23,-18,19,-20],r.moss);
  // Płaska półka, osypisko i wielkie odciski stóp nadają temu miejscu skalę mieszkańca.
  poly(c,[-9,4,-5,-1,7,-2,13,1,11,5,4,7,-5,7],r.shade);
  poly(c,[-5,1,6,-1,10,1,4,3,-7,4],r.light);
  poly(c,[-30,3,-28,-2,-23,-3,-19,0,-21,4,-27,5],r.body);
  poly(c,[-28,-2,-23,-3,-20,0,-26,1],r.light);
  poly(c,[16,5,19,1,25,0,28,3,26,6,20,7],r.body);
  p(c,20,1,4,1,r.edge);
  for(const [x,y]of [[-18,7],[12,8],[28,4]]){p(c,x,y,3,1,r.shade);p(c,x,y-1,2,1,r.light);}
  fern(c,-28,6);fern(c,25,7);
  if(look==='live'){
    bone(c,-19,6);bone(c,10,7);bone(c,-6,8,'#a8a18a');
    p(c,1,4,4,2,'#c2b69b');p(c,3,4,1,1,C.ink);
    for(const [x,y]of [[-13,7],[4,9]]){p(c,x,y,4,1,'#465044');p(c,x+2,y-1,2,1,'#465044');}
    line(c,-22,-6,-19,-9,r.edge);line(c,-20,-5,-17,-8,r.edge);
  }else if(look==='empty'){
    poly(c,[-19,-9,-16,-13,-11,-15,-9,-14,-13,-11,-15,-6,-18,-5],r.moss);
    p(c,-14,-12,2,1,'#83926b');fern(c,-4,7,true);fern(c,13,5);
    bone(c,-19,5,'#929b88');
  }else{
    poly(c,[-9,2,-8,-2,-5,-4,-1,-3,2,0,1,4,-5,5],C.bark);
    line(c,-6,-2,-2,-2,C.wood);p(c,-3,-4,2,2,C.barkShade);
    poly(c,[6,4,6,1,10,0,13,2,11,5,8,5],'#9e6550');p(c,7,1,3,1,'#c09577');
    p(c,-25,1,5,2,r.shade);p(c,-24,-1,4,2,r.body);p(c,-23,-3,2,2,r.edge);
  }
}

function grove(c:Ctx,look:LairLook):void {
  clearing(c,'#304336');
  patch(c,[-23,2,-16,-4,-1,-7,16,-3,26,2,17,6,-2,8,-18,5],'#3e503d',.12);
  // To rzeczywiste drzewa Starego Boru: ta sama geometria, paleta, porosty i piksel.
  // Nieregularna grupa z różnymi wysokościami otacza miejsce zakorzenienia Drzewca.
  const tree=(x:number,y:number,size:number,variant:number)=>
    elderwoodFormation((dx,dy,col)=>p(c,x+dx,y+dy,1,1,col),size,variant,true);
  tree(1,-10,0,1);tree(-15,-3,2,2);tree(17,1,0,3);
  const shade='#455e52',bark='#7d8876',light='#b5b7a0',moss='#647f6a';
  // Szerokie, stare korzenie odróżniają polanę od trzech zwykłych sadzonek.
  poly(c,[-18,-7,-12,-4,-9,0,-3,2,-1,4,-8,3,-14,-1,-18,0,-22,4,-29,5,-29,3,-24,0,-21,-5],shade);
  line(c,-18,-4,-23,1,light);line(c,-23,1,-27,3,bark);
  line(c,-14,-3,-10,0,'#a4ad8a');line(c,-10,0,-7,2,bark);
  poly(c,[17,-5,20,-2,26,1,29,4,28,6,24,3,18,1,13,4,6,6,3,4,9,1,14,-2],shade);
  line(c,17,-2,13,2,light);line(c,13,2,8,4,bark);line(c,21,1,26,3,bark);
  poly(c,[-23,0,-20,-5,-18,-5,-20,-1],moss);p(c,-20,-4,1,2,'#81967b');
  for(const [x,y]of [[-25,6],[24,7],[-8,7]]){
    line(c,x,y,x,y-4,moss);line(c,x,y-2,x-3,y-4,'#83926b');line(c,x,y-1,x+3,y-3,'#6e8765');
  }
  for(const [x,y]of [[-20,5],[13,7],[25,3]]){p(c,x,y,3,1,'#999b80');p(c,x+1,y+1,2,1,shade);}
  if(look==='live'){
    poly(c,[-7,3,-4,-1,0,-2,4,0,7,3,10,4,7,6,2,4,-2,2,-5,5,-10,5],shade);
    line(c,-5,2,-1,0,bark);line(c,0,0,5,3,light);
    for(const [x,y]of [[-9,-9],[7,-15],[-3,-24]])p(c,x,y,1,1,'#c4d0ac');
  }else{
    poly(c,[-6,2,-3,-1,3,-1,7,3,3,5,-3,5],'#3a4131');
    p(c,-3,1,6,2,'#293d34');line(c,0,3,1,-4,moss);
    poly(c,[1,-3,-3,-6,-3,-8,0,-7,1,-5,4,-8,6,-7,4,-4],'#9aa87a');
    p(c,-5,4,2,1,bark);p(c,5,4,2,1,bark);
  }
}

function amberNest(c:Ctx,look:LairLook):void {
  const r={body:'#788176',light:'#a0a496',shade:'#535f55',dark:'#36473f'};
  const amber={dark:'#754526',body:'#b67b31',light:'#dfad57',glint:'#f0d18b'};
  clearing(c,'#666852');
  // Niska, rozwarstwiona skarpa nad żwirową niecką, bez stojących kryształów.
  poly(c,[-30,1,-29,-8,-24,-15,-16,-19,-9,-26,1,-27,8,-23,12,-17,22,-14,28,-8,30,1,20,6,-7,7],r.shade);
  poly(c,[-26,-8,-22,-14,-15,-16,-8,-23,0,-24,6,-21,7,-16,16,-13,24,-9,25,-5,12,-7,-4,-9,-18,-5],r.body);
  poly(c,[-19,-16,-13,-19,-8,-24,0,-25,5,-22,1,-20,-8,-19,-12,-15],r.light);
  poly(c,[4,-17,10,-16,13,-13,22,-12,26,-9,20,-8,13,-10,8,-10],r.light);
  poly(c,[-27,-3,-20,-7,-11,-9,-2,-8,6,-10,14,-6,23,-5,27,-2,21,1,7,0,-7,2,-22,2],r.dark);
  // Bursztyn jest bryłami żywicy w pęknięciu i okruchami w żwirze.
  const nugget=(x:number,y:number,w:number,h:number)=>{
    poly(c,[x,y,x-1,y-h+2,x+1,y-h,x+w-2,y-h-1,x+w,y-h+2,x+w-1,y,x+2,y+1],amber.dark);
    poly(c,[x,y-1,x,y-h+2,x+2,y-h,x+w-2,y-h,x+w-1,y-2,x+2,y],amber.body);
    poly(c,[x+1,y-h+2,x+2,y-h,x+w-2,y-h,x+w-2,y-h+2,x+2,y-h+3],amber.light);
    p(c,x+2,y-h,1,1,amber.glint);
  };
  poly(c,[-13,-5,-14,-13,-9,-19,-3,-20,0,-17,-3,-11,0,-7,-3,-3],amber.dark);
  nugget(-11,-10,6,7);nugget(-7,-5,6,6);nugget(-5,-17,5,5);
  line(c,-5,-12,1,-14,amber.body);p(c,0,-15,3,2,amber.light);
  nugget(15,-6,6,5);nugget(19,-10,4,4);
  // Żwirowisko ma nieregularny brzeg i małe jamy, a nie owalną misę na postumencie.
  poly(c,[-29,1,-21,-3,-9,-2,3,-4,13,-1,26,0,29,5,22,8,5,9,-11,8,-25,5],r.body);
  poly(c,[-25,1,-18,-1,-9,0,0,-2,7,0,18,0,22,3,15,4,4,3,-6,5,-17,3],r.light);
  for(const [x,y]of [[-25,3],[-20,5],[-13,3],[-7,6],[0,4],[7,7],[13,4],[22,5],[25,2],[-3,1]]){
    p(c,x,y,2,1,r.shade);p(c,x,y-1,1,1,r.light);
  }
  if(look==='live'){
    for(const [x,y]of [[-19,2],[-2,6],[14,3]]){
      poly(c,[x-4,y,x-3,y-3,x,y-5,x+3,y-3,x+5,y,x+1,y+2],r.shade);
      poly(c,[x-3,y-2,x,y-4,x+2,y-3,x+1,y-1],r.light);p(c,x+2,y,1,1,amber.light);
    }
    nugget(3,3,4,3);
  }else if(look==='empty'){
    for(const [x,y]of [[-18,2],[-2,5],[15,3]]){
      poly(c,[x-4,y,x-2,y-2,x+2,y-2,x+4,y,x+2,y+2,x-2,y+2],r.shade);
      p(c,x-2,y,4,1,r.dark);
    }
    nugget(5,4,4,3);nugget(-24,5,3,2);nugget(21,6,3,2);
  }else{
    // Żyła nadal jest widoczna i pracuje; narzędzia oznaczają przejęte źródło bursztynu.
    for(const x of [-21,-10]){
      poly(c,[x-3,1,x+4,0,x+3,7,x-2,7],C.barkShade);
      p(c,x-2,2,5,1,C.barkLight);p(c,x-2,5,5,1,C.bark);
      for(const dx of [-1,1,3])line(c,x+dx,2,x+dx,6,C.bark);
      nugget(x-1,1,3,3);
    }
    line(c,9,7,14,1,C.barkLight);line(c,11,0,17,2,'#b0b7ab');p(c,11,0,3,1,r.dark);
    nugget(21,5,3,2);
  }
  fern(c,-28,5);fern(c,25,6);p(c,-17,-16,3,1,C.moss);
}

/** Context is already at LAIR_CANVAS's ground anchor; one art pixel is two world pixels. */
export function drawLairHabitat(c:Ctx,type:string,look:LairLook):boolean {
  const draw=type==='hound_den'?den:type==='troll_crag'?crag:type==='treant_grove'?grove:type==='amber_nest'?amberNest:null;
  if(!draw)return false;
  c.save();c.scale(2,2);draw(c,look);c.restore();return true;
}
