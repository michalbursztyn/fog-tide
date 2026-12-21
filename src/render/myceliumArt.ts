// Dzika Grzybnia: materiały frakcji (śliwka, przygaszony róż, kość i brunatna strzępka).
// Tło jest spokojniejsze od budowli i jednostek, aby kolor frakcji nadal oznaczał obiekt gry.
import { hash2 } from '../sim/noise';
type Ink = (x: number, y: number, color: string) => void;

/** Żywe źródło rozrostu, odróżnione od drzew przez otwarty rdzeń i pierścień korzeni. */
export function drawSporeNest(c:CanvasRenderingContext2D):void {
  c.fillStyle='#3a3038';c.beginPath();c.ellipse(24,36,18,5,0,0,Math.PI*2);c.fill();
  for(let k=0;k<7;k++) {
    const a=k*Math.PI*2/7;c.strokeStyle=k%2?'#aa8b8f':'#75606e';c.lineWidth=2;
    c.beginPath();c.moveTo(24,30);c.quadraticCurveTo(24+Math.cos(a)*9,31+Math.sin(a)*4,24+Math.cos(a)*17,35+Math.sin(a)*4);c.stroke();
  }
  c.fillStyle='#9c7c84';c.beginPath();c.moveTo(14,35);c.bezierCurveTo(17,27,15,14,23,12);c.bezierCurveTo(29,12,30,27,35,35);c.closePath();c.fill();
  c.fillStyle='#4e354b';c.beginPath();c.ellipse(24,25,8,11,-.15,0,Math.PI*2);c.fill();
  for(const [x,y,rx,ry] of [[16,15,12,6],[30,12,11,7],[32,24,10,5]] as const) {
    c.fillStyle='#6d4d65';c.strokeStyle='#392e3d';c.lineWidth=1;
    c.beginPath();c.moveTo(x-rx,y+2);c.bezierCurveTo(x-rx,y-ry,x+rx*.3,y-ry*1.7,x+rx,y);c.bezierCurveTo(x+rx*.6,y+3,x-rx*.4,y+4,x-rx,y+2);c.fill();c.stroke();
    c.strokeStyle='#b4939c';c.beginPath();c.moveTo(x-rx+3,y);c.quadraticCurveTo(x-2,y-ry,x+rx-3,y-1);c.stroke();
  }
  c.fillStyle='#b8a9a4';for(const [x,y] of [[20,24],[25,29],[22,32]]){c.beginPath();c.ellipse(x,y,1.8,2.5,.3,0,Math.PI*2);c.fill();}
}
type Lobe = {x:number;y:number;rx:number;ry:number};
const CAPS = [
  ['#352b38','#50394f','#6b4968','#80577b','#98748b'],
  ['#382d38','#553d50','#70516a','#855f79','#9c7b8d'],
  ['#332b35','#49394b','#624b66','#7b5d7d','#94748d'],
] as const;

function cap(put:Ink,cx:number,cy:number,rx:number,ry:number,variant:number,salt:number):void {
  const p=CAPS[variant%3];
  // Nakładające się, nierówne płaty. Każdy kapelusz opada inaczej po obu stronach.
  const lobes:Lobe[]=[
    {x:cx-1,y:cy-1,rx:rx*.74,ry},
    {x:cx-rx*.46,y:cy+1,rx:rx*.55,ry:ry*.72},
    {x:cx+rx*.5,y:cy+(variant%2?2:0),rx:rx*.51,ry:ry*.87},
  ];
  for(let y=Math.floor(cy-ry-2);y<=Math.ceil(cy+ry+2);y++)for(let x=Math.floor(cx-rx-2);x<=Math.ceil(cx+rx+2);x++) {
    let metric=Infinity,lobe=lobes[0];
    for(const l of lobes){const d=((x-l.x)/l.rx)**2+((y-l.y)/l.ry)**2;if(d<metric){metric=d;lobe=l;}}
    const edge=hash2(Math.floor((x+salt)/2),Math.floor(y/2),variant+6317);
    if(metric>1 || metric>.86&&edge<.17)continue;
    const lower=cy+1+Math.floor(hash2(Math.floor(x/3),salt,6353)*2);
    const rim=y>=lower;
    const light=(x-lobe.x)/lobe.rx+(y-lobe.y)/lobe.ry;
    const patch=hash2(Math.floor((x+variant)/3),Math.floor(y/2),salt+6361);
    let tone=light<-.7?3:light>.7?1:2;
    if(metric>.79)tone=light<-.7?2:0;
    if(patch>.86&&metric<.7)tone=Math.min(4,tone+1);
    if(patch<.19&&metric<.75)tone=Math.max(1,tone-1);
    if(rim)tone=(x+Math.floor(y*.5))%4===0?2:1;
    // Zagniecenia biegną skośnie ku brzegowi; nie tworzą regularnego płotka blaszek.
    const fold=Math.abs((x-cx)*.45+(y-cy)*1.4+(variant%3)-1);
    if(fold<.6&&metric>.2)tone=Math.max(0,tone-1);
    put(x,y,p[tone]);
    if(rim&&metric<.6&&(x+salt)%7===0)put(x,y,'#8b7d76');
  }
  // Stare owocniki mają wklęsły, ciemny środek, narośla i naderwane krawędzie.
  if(variant%3===2) {
    for(let y=-1;y<=1;y++)for(let x=-3;x<=2;x++)if(x*x/10+y*y/2<1)put(cx+x,cy-1+y,p[y===-1?3:1]);
  }
  for(let k=0;k<3;k++) {
    const x=cx-3+k*3+(variant%2),y=cy-3+(k+variant)%2;
    put(x,y,p[4]);if(k===1)put(x+1,y,p[3]);
  }
}

export function myceliumFormation(put:Ink,size:number,variant:number):void {
  const height=16+size*6,top=-height,lean=variant%2?1:-1;
  // Gruby, skręcony trzon z nieregularnymi fałdami i rozgałęzioną podstawą.
  for(let y=top+4;y<=0;y++) {
    const t=(y-top)/height;
    const center=Math.floor(Math.sin(t*4+variant)*1.7+(1-t)*lean*2);
    const width=3+size+(y>-4?Math.floor((y+4)/2):0);
    for(let x=Math.floor(center-width/2);x<=center+width/2;x++) {
      let c=x<center?'#a0907b':'#66584f';
      if(x===Math.floor(center-width/2))c='#483b3c';
      if((x+Math.floor(y/3)+variant)%4===0)c='#827166';
      put(x,y,c);
    }
  }
  for(const sign of [-1,1])for(let k=0;k<6;k++) {
    put(sign*(2+k),Math.floor(-k/3),'#63514f');
    if(k<4)put(sign*(2+k),1,'#4c3c43');
  }
  if(variant===3||variant===5) {
    // Huby wyrastają bocznie w kilku warstwach, na wspólnym, krzywym pniu.
    cap(put,-2,top+5,7+size,4+size,variant,1);
    cap(put,4,top+12,6+size,3+size,variant+1,2);
    cap(put,-4,top+18,5+size,3,variant+2,3);
  } else {
    cap(put,lean,top+6,8+size*2,5+size,variant,0);
    // Niesymetryczny młody owocnik wyrasta ze wspólnej grzybni.
    const side=variant%2?-1:1,x=side*(7+size),y=-4-size;
    for(let sy=y;sy<=0;sy++){put(x,sy,'#8d7a6a');put(x+1,sy,'#55454b');}
    cap(put,x,y,4,2,variant+1,4);
  }
}
