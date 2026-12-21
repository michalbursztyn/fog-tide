import { hash2 } from '../sim/noise';

type Put=(x:number,y:number,color:string)=>void;
/** Pale, skręcone pnie i ciężkie, warstwowe korony. Całość mieści się w atlasie 31×33. */
export function elderwoodFormation(put:Put,size:number,variant:number,woodland:boolean):void {
  if(!woodland) {
    // Omszałe kamienie graniczne, paprocie i korzenie zamiast kolejnego miniaturowego drzewa.
    const h=5+size*3;
    for(let y=-h;y<=0;y++)for(let x=-4;x<=3;x++) {
      if(y===-h&&Math.abs(x)>2)continue;
      put(x,y,x<0?'#999b80':'#59665c');
      if(y%4===0&&x<1)put(x,y,'#74816c');
    }
    put(-1,-h+2,'#ccd0ad');put(0,-h+3,'#ccd0ad');put(-1,-h+4,'#444f4c');
    for(let j=0;j<8;j++){put(j-9,-Math.floor(j/3),'#52694f');put(j-9,-Math.floor(j/3)-1,'#83926b');}
    return;
  }
  const h=21+size*3,lean=variant%2?1:-1;
  for(let y=-h+5;y<=0;y++) {
    const bend=Math.floor(Math.sin((y+h)/7)*2)*lean;
    for(let x=bend-3;x<=bend+3;x++)put(x,y,x<bend?'#b5b7a0':x===bend?'#7d8876':'#455e52');
    if(y%4===0)put(bend-2,y,'#d1d1b3');
    if(y%6<3)put(bend+1,y,'#394f49');
  }
  for(let k=-1;k<=1;k++)for(let j=0;j<9;j++) {
    const x=Math.floor(k*j*.8),y=-Math.floor((9-j)*.3);
    put(x,y,'#75846b');put(x-1,y-1,'#a4ad8a');
  }
  // Różne płaty korony mają własne ciemne spody, nieregularny obrys i drobne rozświetlenia.
  for(const [cx,cy,rx,ry] of [[-7,-h+8,7,6],[6,-h+5,8,7],[-1,-h+2,9,5]] as const) {
    for(let y=cy-ry;y<=cy+ry;y++)for(let x=cx-rx;x<=cx+rx;x++) {
      const grain=hash2(x+variant*31,y,8191),edge=((x-cx)/rx)**2+((y-cy)/ry)**2;
      if(edge>1+grain*.18||x<-14||x>14||y<-30)continue;
      let c=y>cy+2?'#2c4a43':x<cx?'#6e8765':'#496c57';
      if(grain>.84&&y<cy+2)c='#9aa87a';
      else if(grain<.18)c='#385c4c';
      put(x,y,c);
    }
  }
  // Zwisający porost wiąże sylwetkę korony z grubym pniem.
  for(const x of [-10,7,11])for(let j=0;j<3+(variant+x+20)%4;j++)put(x,-h+12+j,j%2?'#81967b':'#647f6a');
}
