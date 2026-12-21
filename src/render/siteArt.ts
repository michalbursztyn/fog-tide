// Grounded landmarks. One native art pixel becomes two world pixels, just
// like terrain. No state/seed access: guests build the same public textures.
import { hash2 } from '../sim/noise';
import { STRONGHOLD_ROOT, STRONGHOLD_TEXELS } from './strongholdArt';
import { LAIR_LOOKS, LAIR_ROOT, LAIR_TEXELS } from './lairArt';

export const SITE_SIZE = 52;
export const SITE_ROOT = 41;
/** Nieliczne duże sylwetki mają własne płótno, bez rozciągania piksela reszty katalogu. */
const LARGE_SITES: Record<string, {w:number;h:number;root:number}> = {
  bones: {w:72,h:64,root:53}, wreck: {w:64,h:56,root:47},
  legion: {w:64,h:60,root:51}, harpstone: {w:48,h:56,root:47},
};

/** rozmiar tekstury miejsca w tekselach (rysowana ×2) i wiersz, na którym stoi podstawa */
export function siteFrame(type: string): { w: number; h: number; root: number } {
  if (LAIR_LOOKS[type]) return { ...LAIR_TEXELS, root: LAIR_ROOT };
  return type === 'watchtower' ? { ...STRONGHOLD_TEXELS, root: STRONGHOLD_ROOT }
    : LARGE_SITES[type] ?? { w: SITE_SIZE, h: SITE_SIZE, root: SITE_ROOT };
}
export const SITE_TYPES = ['ruins','monolith','well','wreck','exiles','grove','harpstone',
  'tomb','eye','nest','spring','bell','observatory','bones','drowned',
  'ferry','clock','cairn','beacon','carcass','legion'] as const;

export function drawSiteArt(c:CanvasRenderingContext2D,type:string):void {
  const frame=siteFrame(type);
  c.save();c.translate(frame.w/2-24,frame.root-39);
  // Materiał starego kamienia i drewna z tej samej palety co Strażnica.
  const dark='#3b3530',stone='#a29a85',light='#cdc5aa',shade='#77705f';
  const wood='#8a6240',woodLight='#b49663',woodDark='#5a3f2a';
  const p=(x:number,y:number,w:number,h:number,color:string)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
  const poly=(points:number[],color:string)=>{
    const ys=points.filter((_,i)=>i%2===1);
    for(let y=Math.min(...ys);y<Math.max(...ys);y++){
      const xs:number[]=[];
      for(let i=0;i<points.length;i+=2){const j=(i+2)%points.length;
        const ay=points[i+1],by=points[j+1];
        if((ay<=y+.5&&by>y+.5)||(by<=y+.5&&ay>y+.5))
          xs.push(points[i]+(y+.5-ay)/(by-ay)*(points[j]-points[i]));}
      xs.sort((a,b)=>a-b);
      for(let i=0;i<xs.length;i+=2){const x=Math.ceil(xs[i]-.5),end=Math.ceil(xs[i+1]-.5);p(x,y,end-x,1,color);}
    }
  };
  const oval=(cx:number,cy:number,rx:number,ry:number,color:string)=>{
    for(let y=-ry;y<=ry;y++){const width=Math.floor(rx*Math.sqrt(Math.max(0,1-(y/ry)**2)));
      if(width)p(cx-width,cy+y,width*2+1,1,color);}
  };
  const line=(x:number,y:number,ex:number,ey:number,color:string)=>{
    x=Math.round(x);y=Math.round(y);ex=Math.round(ex);ey=Math.round(ey);
    const dx=Math.abs(ex-x),dy=-Math.abs(ey-y),sx=x<ex?1:-1,sy=y<ey?1:-1;
    let err=dx+dy;
    for(;;){p(x,y,1,1,color);if(x===ex&&y===ey)break;const e=err*2;
      if(e>=dy){err+=dy;x+=sx;}if(e<=dx){err+=dx;y+=sy;}}
  };
  const wall=(x:number,y:number,w:number,h:number,col=stone)=>{
    p(x,y,w,h,dark);p(x,y,w-2,h-1,col);p(x+w-2,y,2,h,shade);
    for(let row=2;row<h;row+=4){p(x,y+row,w-2,1,shade);
      for(let k=(row%8?3:0);k<w-2;k+=6)p(x+k,y+row-3,1,3,shade);}
    p(x,y,w-2,1,light);
    for(let k=0;k<Math.floor(w*h/15);k++){
      const xx=x+Math.floor(hash2(k,w,29)*Math.max(1,w-3)),yy=y+1+Math.floor(hash2(k,h,71)*(h-2));
      p(xx,yy,1,1,hash2(k,w,53)>.5?'#a4aea0':'#697b72');}
  };
  const step=(x:number,y:number,w:number)=>{
    p(x,y,w,3,shade);p(x,y,w,1,light);p(x+1,y+1,w-2,1,stone);
  };
  const boulder=(x:number,y:number,size=3)=>{
    poly([x-size,y,x-size+1,y-size,x+size-1,y-size-1,x+size,y,x+1,y+2],shade);
    poly([x-size+1,y-1,x-size+1,y-size,x+size-1,y-size-1,x,y],stone);p(x-1,y-size,2,1,light);
  };
  const moss=(x:number,y:number)=>{p(x,y,4,2,'#4e664c');p(x,y,2,1,'#81915d');p(x+3,y+1,2,1,'#354e43');};
  const arch=(x:number,y:number,w:number,h:number)=>{
    wall(x,y+4,4,h-4);wall(x+w-4,y+4,4,h-4);
    poly([x,y+5,x+3,y+1,x+w-4,y,x+w,y+5,x+w-4,y+8,x+w-7,y+4,x+7,y+4,x+4,y+8],stone);
    line(x+3,y+1,x+w-5,y,light);line(x+4,y+6,x+7,y+3,light);
    p(x+7,y+1,1,3,shade);p(x+w-8,y+1,1,3,shade);
  };
  const glow=(x:number,y:number,color='#dbcb91')=>{p(x-1,y,3,1,shade);p(x,y-1,1,3,color);};

  // A staggered clearing, embedded paving and a directional cast shadow.
  // Edges remain transparent so each landmark inherits its local biome.
  oval(25,39,frame.w/2-4,5,'rgba(29,39,37,0.24)');
  oval(23,38,frame.w/2-7,4,'rgba(99,99,70,0.48)');
  for(let k=0;k<18;k++){
    const x=7+Math.floor(hash2(k,1,103)*33),y=35+Math.floor(hash2(k,2,103)*8);
    p(x,y,2+(k%3),1,k%3===0?'#899174':'#64735b');}
  for(const [x,y] of [[5,37],[11,42],[38,40],[41,35]])moss(x,y);
  // Kontur obejmuje model, nie miękki cień i podłoże. Zachowujemy ich piksele
  // osobno, żeby lokacje nie stały na czarnych, owalnych naklejkach.
  const ground=c.getImageData(0,0,frame.w,frame.h);
  if(['ruins','well','observatory','monolith','harpstone','tomb','eye','bell','drowned'].includes(type)){
    step(18,40,12);step(20,43,8);
  }

  switch(type){
    case 'ruins':
      // A collapsed nave: two arches, buttresses, a broken upper wall.
      wall(8,26,8,12);wall(32,23,7,15);wall(15,19,21,6);
      arch(12,9,17,29);arch(29,20,12,18);
      wall(8,20,5,18);wall(27,16,5,22);
      p(8,19,3,2,light);p(28,14,2,3,light);
      step(11,37,29);step(13,39,25);
      poly([9,19,13,16,17,18,15,21,10,21],stone);
      boulder(7,40,3);boulder(34,41,3);boulder(18,35,2);
      line(28,20,29,30,dark);line(29,30,27,33,dark);
      moss(10,32);moss(29,34);moss(34,24);glow(19,30);
      break;
    case 'well':
      oval(24,36,13,4,shade);p(11,31,27,6,stone);oval(24,31,13,4,light);
      oval(24,30,9,3,dark);oval(24,31,7,2,'#385965');p(20,31,4,1,'#779b9d');
      for(let x=14;x<38;x+=6)p(x,33,1,4,shade);
      p(12,15,3,16,woodDark);p(12,15,1,16,woodLight);p(34,15,3,16,woodDark);p(34,15,1,16,wood);
      poly([8,17,17,9,31,9,40,17,23,20],woodDark);
      poly([9,16,18,9,30,9,36,15,22,18],'#7f8b6a');line(18,9,30,9,'#c5bb83');
      line(23,18,23,27,woodLight);p(21,27,5,3,woodDark);p(21,27,4,1,woodLight);
      boulder(9,39,2);moss(34,36);break;
    case 'wreck':
      // Złamany, szerszy kadłub, opuszczone wręgi i wysoki maszt.
      poly([-3,28,43,23,51,29,42,38,9,41],woodDark);
      poly([-1,28,41,25,38,33,10,38],wood);
      for(let k=0;k<7;k++){line(3+k*6,28,9+k*5,37,woodDark);line(4+k*6,28,10+k*5,35,woodLight);}
      poly([-2,28,9,22,39,21,44,24,8,29],woodLight);
      p(3,29,5,2,dark);p(38,26,5,2,dark);
      line(23,32,27,0,woodDark);line(24,31,28,0,woodLight);
      poly([28,2,45,10,37,15,43,19,28,25],'#b4a383');
      poly([28,2,35,6,29,22],'#e0d1a1');line(28,0,6,26,shade);
      p(43,39,7,2,wood);p(1,40,6,1,woodLight);moss(12,36);moss(36,37);break;
    case 'exiles':
      poly([5,33,12,17,20,15,28,34],woodDark);
      poly([6,32,13,18,19,16,17,32],'#b4a383');poly([19,16,27,33,17,32],'#827861');
      poly([12,32,16,24,19,33],dark);line(13,18,20,15,'#d2c293');
      poly([27,31,32,21,37,20,43,33],woodDark);
      poly([28,31,33,22,37,20,34,32],'#91a085');poly([37,20,42,32,34,32],'#61745f');
      oval(24,38,4,2,shade);p(21,37,7,1,woodDark);
      poly([22,37,24,32,27,36,26,38],'#c68b4e');p(24,35,1,3,'#f0d69a');
      p(9,36,5,3,wood);p(9,36,5,1,woodLight);p(34,37,5,2,woodDark);moss(6,39);break;
    case 'observatory':
      step(13,37,23);wall(15,14,20,23);wall(12,29,5,9);wall(33,27,5,11);
      poly([14,14,18,9,31,9,36,14,34,17,15,17],shade);
      poly([15,13,19,9,30,9,34,13],light);
      p(21,29,7,8,dark);p(22,29,2,5,'#646d61');
      p(21,20,5,5,dark);p(22,20,1,4,'#c7b788');
      p(16,16,17,2,'#6b827e');p(16,16,16,1,'#a5b5a0');
      oval(35,7,5,4,'#8d774e');oval(35,7,3,2,shade);p(35,6,1,2,'#dec793');
      line(24,11,36,4,woodDark);line(24,10,36,3,'#c0a56c');
      poly([33,3,36,1,40,5,37,7],'#b49e6c');p(37,3,2,2,'#e0d2a2');
      line(25,10,25,7,'#c0a56c');moss(14,33);moss(30,35);boulder(38,40,2);break;
    case 'spring':
      oval(23,36,14,5,shade);oval(23,34,12,4,stone);oval(23,33,9,3,'#546a79');
      oval(23,34,7,2,'#a4a5ce');p(20,33,7,1,'#ddd6e8');
      boulder(9,33,4);boulder(36,32,5);
      poly([18,30,20,13,24,9,28,17,28,29],'#5a7480');
      poly([20,28,21,14,24,10,25,28],'#b3c8cb');
      p(23,19,1,6,'#e3deeb');p(21,22,5,1,'#d3cadf');
      for(const [x,y,h] of [[13,32,8],[28,30,14],[34,34,6]]){
        poly([x-2,y,x,y-h,x+3,y-3,x+1,y+1],'#626586');
        poly([x-1,y,x,y-h,x+1,y-2],'#b4bdd2');}
      line(21,37,24,40,'#99b1b5');line(24,40,25,44,'#789a9f');
      boulder(11,39,3);moss(32,37);break;
    case 'monolith':
      step(13,37,22);poly([17,36,17,8,21,4,29,5,33,10,32,36],'#292e3a');
      poly([17,8,21,4,22,34,17,36],'#4d5660');line(21,5,29,6,'#7d8590');
      p(25,14,1,10,'#9493b4');p(23,17,5,1,'#aaa9c2');p(26,25,2,1,'#6d7392');
      boulder(9,38,2);boulder(39,38,2);moss(18,35);break;
    case 'harpstone':
      poly([10,37,9,20,15,5,26,1,36,15,39,36],shade);
      poly([10,20,15,6,25,2,26,32,10,36],stone);line(15,6,25,2,light);
      for(const [x,y] of [[19,15],[29,23],[18,29]]){oval(x,y,2,4,dark);p(x-1,y-3,2,1,light);}
      line(12,34,15,22,'#8b8473');line(28,7,33,15,'#8b8473');
      moss(13,33);boulder(35,39,2);break;
    case 'grove':
      for(const [x,y,h,r] of [[12,35,15,7],[26,34,23,10],[37,37,12,6]]){
        p(x-1,y-h,3,h,'#a5b8a4');p(x+1,y-h,1,h,'#677f7c');
        oval(x,y-h,r,Math.floor(r*.5),'#635a79');
        poly([x-r,y-h,x-r+3,y-h-4,x+2,y-h-6,x+r,y-h-1,x+3,y-h+1],'#9580a1');
        p(x-3,y-h-3,2,1,'#c0b5b2');moss(x-2,y);}
      p(21,38,2,3,'#bcc2ad');oval(22,38,3,1,'#997d96');break;
    case 'bell':
      wall(9,10,5,27);wall(35,10,5,27);p(10,9,29,3,woodDark);p(11,9,27,1,woodLight);
      line(24,12,24,18,woodLight);
      poly([17,32,19,20,22,17,28,17,31,23,34,32],'#697457');
      poly([17,31,19,21,22,18,25,18,23,31],'#a0a775');p(16,31,19,3,'#858e61');
      p(17,32,17,1,'#b4b684');p(24,34,3,3,woodDark);moss(10,33);break;
    case 'tomb':
      step(10,37,29);poly([12,35,14,25,33,25,37,35],'#576c77');
      poly([13,27,18,21,32,22,34,26,29,30,15,30],'#a0b5bb');
      poly([17,26,20,24,29,25,30,27,26,28,18,28],'#739ba4');
      p(18,26,8,1,'#d2dcd5');line(20,30,21,34,'#8ba0a4');moss(34,35);break;
    case 'eye':
      step(12,37,25);wall(14,8,22,29,shade);poly([13,8,18,4,33,5,37,8],stone);
      oval(25,20,8,5,dark);oval(24,19,6,3,'#a2bfc0');oval(24,19,2,3,'#537c8d');
      p(24,17,1,4,'#dbdfc8');wall(10,28,5,10);wall(35,26,5,12);moss(14,34);break;
    case 'bones':
      // Monumentalne, grube żebra zamiast kilku drobnych kresek w trawie.
      for(const [k,h] of [18,27,34,30,23].entries()){
        const x=-3+k*11,y=37;
        poly([x-3,y,x-5,y-h*.5,x-3,y-h+4,x+2,y-h,x+6,y-h+2,x+9,y-h*.5,x+8,y,x+5,y,x+6,y-h*.5,x+4,y-h+6,x+2,y-h+5,x,y-h+8,x-1,y],'#98937b');
        line(x-3,y-h*.5,x-1,y-h+5,'#e0d9b8');line(x-1,y-h+5,x+2,y-h+2,'#e0d9b8');
        line(x+2,y-h+2,x+5,y-h+4,'#c6bfa0');p(x-3,y-2,3,2,'#c6bfa0');
      }
      poly([43,37,43,28,48,22,55,25,57,30,53,38],'#c5bfa0');
      poly([44,28,48,23,54,26,51,28],'#e0d9b8');p(49,28,4,3,dark);p(54,32,2,3,dark);
      line(-5,40,42,40,'#a9a38b');moss(18,38);break;
    case 'drowned':
      wall(10,22,29,15,'#738c92');poly([7,23,23,10,41,23],shade);
      poly([8,22,23,11,26,15,14,23],'#96a6a0');p(21,27,7,10,dark);
      p(14,26,4,5,'#3e5d68');p(31,26,4,5,'#3e5d68');
      line(12,35,37,35,'#a5c8c5');moss(10,32);moss(35,34);break;
    case 'nest':
      oval(24,34,15,7,shade);oval(24,30,12,6,'#809397');oval(24,29,8,4,dark);
      for(let k=0;k<9;k++)line(10+k*3,35,16+k*2,26+k%3,k%2?woodDark:wood);
      oval(22,29,2,3,'#a2bbb4');oval(28,29,2,3,'#90aba9');p(22,27,1,1,'#d9ddc5');break;
    case 'ferry':
      // A jetty running into the mist, a hooded ferryman and a boat that floats on nothing.
      oval(30,37,15,4,'rgba(196,214,224,0.55)');
      for(const x of [8,15,22,29])p(x,30,2,10,woodDark);
      p(4,28,30,3,woodDark);p(4,28,30,1,woodLight);
      for(let x=5;x<33;x+=4)p(x,29,1,2,wood);
      poly([28,33,31,30,44,30,46,33,42,36,31,36],woodDark);
      poly([30,32,32,31,43,31,44,33,41,34,32,34],wood);line(31,31,44,31,woodLight);
      oval(38,38,9,2,'rgba(220,234,240,0.7)');
      poly([11,27,12,18,15,15,18,18,19,27],'#4f5560');poly([12,18,15,15,15,26,12,27],'#6c7480');
      oval(15,18,2,2,dark);p(15,18,1,1,'#9ff4ff');
      line(19,26,24,13,woodLight);line(24,13,24,11,'#dbcb91');glow(24,10,'#e8f0c8');
      moss(4,36);break;
    case 'clock':
      // A brass dial tilted back and half sunk in the ground, green with patina.
      oval(24,25,13,10,'#4f3f27');oval(24,24,12,9,'#b08b45');oval(24,24,10,7,'#d6c38b');oval(24,24,9,6,'#e7dcb4');
      for(let k=0;k<12;k++){const a=k/12*Math.PI*2;p(24+Math.round(Math.cos(a)*8),24+Math.round(Math.sin(a)*5),1,1,'#6a5634');}
      line(24,24,30,20,'#3a3020');line(24,23,29,20,'#3a3020');p(23,23,2,2,'#8a6b38');
      for(const [x,y] of [[14,21],[33,27],[19,31],[30,17]]){p(x,y,3,1,'#5f9a7f');p(x+1,y+1,1,1,'#7fb59a');}
      p(11,30,27,4,'#5d6b4a');p(13,30,23,1,'#7d8a5e');for(let x=12;x<37;x+=3)p(x,29,1,2,'#4e664c');
      poly([10,31,12,27,15,31],'#7f6a43');poly([34,31,37,26,39,31],'#7f6a43');
      for(const [x,y,r] of [[9,40,3],[38,40,2],[16,42,2]]){oval(x,y,r,r,'#8e7543');oval(x,y,Math.max(1,r-2),Math.max(1,r-2),'#d6c38b');}
      moss(30,36);break;
    case 'cairn':
      // A stepped heap of flat stones with carved names and a fresh one on top.
      for(const [x,y,w] of [[9,35,30],[12,31,24],[15,27,18],[18,23,12],[21,19,7]]){
        p(x,y,w,4,shade);p(x,y,w-1,3,stone);p(x,y,w-1,1,light);
        for(let k=2;k<w-3;k+=5)p(x+k,y+2,3,1,'#5d6a6a');}
      p(22,15,4,4,'#c9cfbb');p(22,15,4,1,'#eceed8');p(23,17,2,1,'#6f7c79');
      boulder(7,40,2);boulder(40,39,3);moss(10,37);moss(33,34);glow(24,13,'#e6dfb0');break;
    case 'legion':
      // Śpiący Legion: krąg kamiennych wojowników z tarczami wokół zgasłego ogniska, mgła u stóp.
      oval(24,33,27,10,shade);oval(24,32,26,9,'#938e78');oval(24,32,9,3,'#4a4038');p(22,31,4,1,'#8a6b38');
      {
        // wojownik w hełmie z grzebieniem, z okrągłą tarczą i włócznią; klęczący tylko z przodu kręgu
        const warrior=(x:number,y:number,kneel:boolean)=>{
          if(kneel){p(x-3,y-2,7,2,shade);p(x-3,y-2,6,1,stone);}
          else{p(x-2,y-4,2,4,shade);p(x+1,y-4,2,4,shade);p(x-2,y-4,1,4,stone);p(x+1,y-4,1,4,stone);}
          const top=y-(kneel?2:4)-7;
          poly([x-3,top,x+4,top,x+3,top+7,x-2,top+7],stone);
          p(x-3,top,1,6,light);p(x+3,top,1,7,shade);p(x-2,top+5,5,1,'#5d6a6a');
          p(x-1,top-4,3,4,stone);p(x-1,top-4,3,1,light);p(x-1,top-2,3,1,dark);p(x,top-2,1,1,'#7fa9b3');
          p(x-1,top-5,3,1,shade);p(x,top-6,1,1,shade);
          line(x+4,top-7,x+4,y-1,'#4b5257');p(x+4,top-9,1,2,light);
          oval(x-3,top+3,2,3,shade);oval(x-3,top+3,1,2,'#9aa59f');p(x-3,top+3,1,1,'#5f8a55');
        };
        const ring:[number,number,boolean][]=[];
        for(let k=0;k<5;k++){const a=Math.PI*(1.08+k*0.21);ring.push([Math.round(24+Math.cos(a)*22),Math.round(31+Math.sin(a)*8),false]);}
        ring.push([3,37,true],[45,37,true]);
        ring.sort((m,n)=>m[1]-n[1]);
        for(const [x,y,k] of ring)warrior(x,y,k);
      }
      for(const [x,y] of [[8,38],[38,38],[18,41],[30,41]])oval(x,y,4,1,'rgba(214,234,242,0.55)');
      moss(11,34);moss(35,33);glow(24,29,'#cfe8f2');break;
    case 'beacon':
      // A tall dark lighthouse on the edge of the deep, its lens still intact.
      step(14,38,21);
      poly([18,38,20,12,28,12,30,38],shade);poly([19,38,21,12,24,12,23,38],stone);
      for(let y=16;y<36;y+=7){p(19,y,11,2,'#6f6a63');p(19,y,11,1,'#9a9488');}
      p(17,9,15,3,dark);p(18,9,13,1,'#6d7480');
      p(19,4,11,5,'#3d4a52');oval(24,6,3,2,'#a8cad2');p(23,5,2,1,'#e6f2f2');
      poly([18,4,24,0,30,4],'#4a3f36');p(23,25,3,5,dark);
      boulder(10,40,3);boulder(37,40,2);moss(31,36);break;
    case 'carcass':
      // The slain Leviathan: a long coiled body, fins and a pale skull on the shore.
      oval(24,39,21,4,'rgba(29,39,37,0.35)');
      poly([3,38,6,31,14,28,22,30,28,27,34,29,40,26,45,30,44,37,36,39,26,37,16,39],'#24414f');
      poly([5,36,8,31,14,29,21,31,28,28,33,30,39,27,43,30,41,33,34,33,27,32,20,34,12,33],'#2f5869');
      for(let k=0;k<7;k++){const x=7+k*5;p(x,31-(k%2),3,1,'#4d8197');p(x+1,30-(k%2),1,1,'#7fd8ef');}
      poly([14,29,16,22,19,29],'#7fd8ef');poly([28,28,31,20,33,28],'#6cc3db');
      poly([39,26,45,22,47,27,45,31],'#c6c8ab');p(43,25,2,2,dark);p(44,25,1,1,'#9ff4ff');
      for(let k=0;k<4;k++)line(18+k*4,37,19+k*4,33,'#c6c8ab');
      glow(24,33,'#bff6ff');moss(6,40);break;
  }
  c.restore();
  outlineSite(c,ground,frame.w,frame.h);
}

/** Jednotekselowy kontur jak w pixelCanvas budowli; maska wyklucza cień i posadzkę. */
function outlineSite(c:CanvasRenderingContext2D,ground:ImageData,w:number,h:number):void {
  const img=c.getImageData(0,0,w,h),d=img.data,under=ground.data,solid=new Uint8Array(w*h);
  for(let i=0;i<solid.length;i++){
    const k=i*4;
    solid[i]=d[k+3]>=180&&(d[k]!==under[k]||d[k+1]!==under[k+1]||d[k+2]!==under[k+2]||d[k+3]!==under[k+3])?1:0;
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x;
    if(solid[i])continue;
    if((x>0&&solid[i-1])||(x<w-1&&solid[i+1])||(y>0&&solid[i-w])||(y<h-1&&solid[i+w])){
      const k=i*4;d[k]=22;d[k+1]=17;d[k+2]=28;d[k+3]=255;
    }
  }
  c.putImageData(img,0,0);
}
