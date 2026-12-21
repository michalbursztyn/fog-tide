// Własne podłoża i skończony atlas przyrody. Wyłącznie globalne współrzędne + seed.
import { B } from '../content/biomes';
import { T } from '../content/terrain';
import { hash2, valueNoise } from '../sim/noise';
import { elderwoodFormation } from './elderwoodArt';
import { myceliumFormation } from './myceliumArt';
import { uplandRidge } from './uplandArt';

type RGB = [number, number, number];
type Run = { x: number; y: number; w: number; c: string };
type Sprite = { runs: Run[]; canvas?: OffscreenCanvas };
const atlas = new Map<string, Sprite>();
const PAL: Record<number, RGB[]> = {
  [B.ELDERWOOD]: [[35,55,47],[48,67,54],[62,80,61],[93,108,77],[52,68,59]],
  [B.ASHLAND]: [[78,65,57],[104,77,59],[128,91,65],[147,109,76],[57,57,54]],
  [B.HIGHLANDS]: [[61,78,86],[78,95,102],[96,113,118],[119,132,131],[161,137,91]],
  [B.MYCELIUM]: [[48,39,47],[61,47,57],[76,56,69],[88,65,79],[64,53,60]],
};

/** Nie jest filtrem koloru zwykłej łąki. Każdy krajobraz ma własną fakturę. */
export function homelandGround(kind: number, t: number, x: number, y: number, seed: number, grain: number): RGB {
  const p = PAL[kind], patch = valueNoise(x / 39, y / 39, seed + 6001);
  const n = grain * .6 + patch * .4;
  let c = p[n < .36 ? 0 : n < .63 ? 1 : 2];
  if (kind === B.HIGHLANDS) {
    // Przesunięte warstwy łupków, ciemne szczeliny i rzadka odsłonięta ruda.
    const row = Math.floor((y + x * .27) / 7);
    const seam = (y + Math.floor(x * .27)) % 7;
    const split = (x + Math.floor(hash2(row, 0, seed + 6013) * 15)) % 23;
    if (seam === 0 || split === 0 && seam < 5) c = p[0];
    else if (seam === 1 && grain > .55) c = p[3];
    else if (patch > .7 && seam === 4 && grain > .64) c = p[4];
  } else if (kind === B.ASHLAND) {
    const ash = valueNoise(x / 19, y / 19, seed + 6031);
    const fissure = Math.abs(valueNoise(x / 10, y / 10, seed + 6043) - .5);
    if (ash > .67) c = p[grain > .65 ? 1 : 4];
    else if (fissure < .018) c = p[0];
    else if (fissure < .04 && grain > .6) c = p[3];
  } else if(kind===B.ELDERWOOD) {
    const root=Math.abs(valueNoise(x/18,y/18,seed+6071)-.5);
    if(root<.02)c=p[3];else if((Math.floor(y+x*.2)%11)===0&&grain>.63)c=p[0];
  } else {
    // Przerosty rozchodzą się nieregularnie, bez kaflowego wzoru.
    const vein = Math.abs(valueNoise(x / 13, y / 13, seed + 6059) - .5);
    if (vein < .025) c = grain > .73 ? [95,75,87] : p[4];
    else if (patch > .65) c = p[grain > .56 ? 4 : 0];
  }
  const shade = t === T.FOREST ? .82 : t === T.MOUNT ? .86 : t === T.HILLS ? 1.1 : t === T.LOW ? .9 : 1;
  return [c[0] * shade, c[1] * shade, c[2] * shade];
}

function makeSprite(kind: number, size: number, variant: number, woodland: boolean, mountain: boolean): Run[] {
  const pixels = new Map<string, string>();
  const put = (x: number, y: number, c: string) => { if (x >= -15 && x <= 15 && y >= -30 && y <= 2) pixels.set(`${x},${y}`, c); };
  const rect = (x:number,y:number,w:number,h:number,c:string) => {for(let py=y;py<y+h;py++)for(let px=x;px<x+w;px++)put(px,py,c);};
  if (mountain) {
    // Turnie muszą być czytelne jako przeszkoda również wewnątrz nowego biomu.
    const pal=kind===B.ASHLAND?['#463d36','#74523f','#b0835c','#c39769']
      :kind===B.MYCELIUM?['#343948','#4d5265','#77768a','#9d99a4']
      :['#2c424f','#4c6571','#849a9d','#b1bcb3'];
    const height=18+size*5;
    for(let y=-height;y<=1;y++) {
      const row=y+height,half=Math.min(14,2+Math.floor(row*.55));
      for(let x=-half;x<=half;x++) {
        const ridge=Math.floor(row*.15)-3;
        let c=x<ridge?pal[2]:pal[1];
        if(x===-half||y%7===0&&x>ridge)c=pal[0];
        if(x===ridge)c=pal[3];
        if((x+y+variant)%11===0&&x<ridge)c=pal[3];
        put(x,y,c);
      }
    }
  } else if(kind===B.ELDERWOOD) {
    elderwoodFormation(put,size,variant,woodland);
  } else if (kind === B.MYCELIUM) {
    myceliumFormation(put,size,variant);
  } else if (kind === B.HIGHLANDS) {
    // Bazaltowe filary z osobnymi płaszczyznami światła i żyłami minerałów.
    if(!woodland&&variant%3!==0) {
      // Poszarpane, szerokie progi skalne przeplatają się z filarami.
      const height=9+size*6;
      for(let y=-height;y<=1;y++)for(let x=-12;x<=12;x++) {
        const left=-8-Math.floor((y+height)*.24),right=5+Math.floor((y+height)*.33);
        if(x<left||x>right||y<-height+3&&x>0)continue;
        const seam=y+Math.floor(x*.4);
        let c=x<-3?'#8a9e9f':x>4?'#3c5260':'#617b86';
        if(seam%6===0)c='#344b58';
        if(y===-height||seam%6===1&&x<-2)c='#a3b0aa';
        if(x===-2+Math.floor(y*.15)&&y%5<2)c='#bda16b';
        put(x,y,c);
      }
    }
    const cols = woodland ? 2 : variant%3===0 ? 3 + size : 0;
    for(let k=0;k<cols;k++) {
      const x=-10+k*5, height=8+Math.floor(hash2(k,variant,6233)*(9+size*5));
      const top=-height, width=5+(k%2);
      for(let y=top;y<=0;y++) {
        rect(x,y,width,1,'#4b606b');rect(x,y,2,1,'#859b9e');
        put(x+width-1,y,'#293c49');
        if((y+height)%6===0)rect(x+1,y,width-2,1,'#3b505b');
        if(k===variant%cols&&(y+height)%5<2)put(x+2,y,'#c5a268');
      }
      rect(x,top,width-1,2,'#a2afaa');put(x+width-1,top+1,'#637d86');
    }
    if (woodland) {
      // Iglaki z chłodnym, woskowym nalotem, charakterystyczne dla kotliny.
      rect(4,-22-size*3,2,23+size*3,'#647270');
      const top=-25-size*2;
      for(let y=top;y<-4;y++) {
        const row=y-top, half=Math.min(7,Math.floor((row%7)*.72)+Math.floor(row/7));
        rect(5-half,y,half*2+1,1,y%7===6?'#304c58':'#476d78');
        if(half>1)rect(5-half,y,half,1,'#75928f');
      }
      put(5,top,'#a3b5a4');
    }
  } else {
    if(woodland && variant%3===2) {
      // Kępy cierni mają własną niską, rozłożystą sylwetkę.
      const height=8+size*3;
      for(let k=0;k<5;k++)for(let j=0;j<height;j++) {
        const x=Math.floor((k-2)*j*.32),y=-j;
        put(x,y,'#303b34');put(x+1,y,'#6f7252');
        if(j%3===0){put(x-2,y-1,'#87906a');put(x+2,y-2,'#4c5940');}
      }
      rect(-6,0,13,1,'#4d503d');
    } else if(woodland || variant%3===0) {
      // Skręcone, zwęglone pnie i ostre gałęzie czytelne na tle gliny.
      const height=15+size*6, lean=variant%2?1:-1;
      for(let y=-height;y<=0;y++) {
        const x=Math.floor(-y/8)*lean;
        rect(x-1,y,3,1,'#343b37');put(x-1,y,'#655d48');
        if(y%4===0)put(x+1,y,'#1f2d2c');
      }
      for(let k=0;k<3;k++)for(let j=0;j<6+size;j++) {
        const y=-7-k*6-j,x=(k%2?1:-1)*j+lean;
        put(x,y,'#303a35');if(j<4)put(x,y+1,'#70634b');
      }
      rect(-4,0,10,1,'#484b3e');
    } else {
      // Warstwowe czerwone ostańce z osmalonymi szczytami.
      const height=8+size*5;
      for(let y=-height;y<=0;y++) {
        const half=4+Math.floor((y+height)/4)+(variant%2);
        for(let x=-half;x<=half;x++)put(x,y,y%5===0?'#4e4239':x<0?'#b1845c':'#77533f');
      }
      rect(-3,-height,6,2,'#5a5143');
      if(variant===2){rect(-6,-5,2,6,'#b8aa83');rect(-5,-8,2,4,'#d3c29b');rect(5,-4,2,5,'#b8aa83');}
    }
  }
  const runs: Run[]=[];
  for(let y=-30;y<=2;y++)for(let x=-15;x<=15;) {
    const c=pixels.get(`${x},${y}`);if(!c){x++;continue;}const start=x++;
    while(x<=15&&pixels.get(`${x},${y}`)===c)x++;
    runs.push({x:start,y,w:x-start,c});
  }
  return runs.sort((a,b)=>a.c.localeCompare(b.c));
}

function paintRuns(ctx: Pick<CanvasRenderingContext2D,'fillRect'|'fillStyle'>, runs: Run[], x: number, y: number): void {
  let color='';for(const r of runs){if(r.c!==color){color=r.c;ctx.fillStyle=color;}ctx.fillRect(x+r.x,y+r.y,r.w,1);}
}

/** Maksymalny zasięg: 15 px w bok, 30 w górę, 2 w dół; mieści się w marginesie 2 pól. */
export function homelandFormation(ctx: CanvasRenderingContext2D, x:number,y:number,kind:number,size:number,variant:number,woodland:boolean,mountain=false):void {
  if(mountain){
    const palette=kind===B.HIGHLANDS?2:kind===B.ASHLAND?3:kind===B.MYCELIUM?4:5;
    uplandRidge(ctx,x,y,true,size,variant,palette);return;
  }
  const key=`${kind}:${size}:${variant}:${woodland}:${mountain}`;
  let sprite=atlas.get(key);if(!sprite){sprite={runs:makeSprite(kind,size,variant,woodland,mountain)};atlas.set(key,sprite);}
  if(typeof OffscreenCanvas!=='undefined'&&typeof ctx.drawImage==='function') {
    if(!sprite.canvas){const canvas=new OffscreenCanvas(31,33),c=canvas.getContext('2d');if(c){paintRuns(c,sprite.runs,15,30);sprite.canvas=canvas;}}
    if(sprite.canvas){ctx.drawImage(sprite.canvas,x-15,y-30);return;}
  }
  paintRuns(ctx,sprite.runs,x,y);
}

export function homelandShadow(ctx:CanvasRenderingContext2D,x:number,y:number,size:number):void {
  ctx.fillStyle='rgba(14,24,30,0.26)';ctx.fillRect(x-5-size*2,y,15+size*3,2);
  ctx.fillStyle='rgba(14,24,30,0.16)';ctx.fillRect(x-1,y+2,14+size*2,2);
}

export function homelandFloor(ctx:CanvasRenderingContext2D,x:number,y:number,kind:number,variant:number):void {
  if(kind===B.ELDERWOOD) {
    ctx.fillStyle='#3b5849';ctx.fillRect(x-4,y,9,1);ctx.fillRect(x,y-3,1,5);
    ctx.fillStyle=variant%2?'#889575':'#697e5a';ctx.fillRect(x-3,y-1,3,1);ctx.fillRect(x+1,y+1,3,1);
    ctx.fillStyle='#adb59a';if(variant%3===0)ctx.fillRect(x-1,y-2,1,1);
  } else if(kind===B.MYCELIUM) {
    ctx.fillStyle='#594852';ctx.fillRect(x-4,y,7,1);ctx.fillRect(x,y-2,1,5);
    ctx.fillStyle=variant%2?'#79616f':'#69555f';ctx.fillRect(x-3,y-2,3,1);ctx.fillRect(x+2,y+1,2,1);
    ctx.fillStyle='#8a7d75';ctx.fillRect(x-2,y-1,1,2);
  } else if(kind===B.HIGHLANDS) {
    ctx.fillStyle='#455c69';ctx.fillRect(x-4,y,9,2);ctx.fillStyle='#9caaa4';ctx.fillRect(x-3,y-1,4,1);
    ctx.fillStyle=variant%3===0?'#c7a76a':'#647d86';ctx.fillRect(x+1,y,3,1);
  } else {
    ctx.fillStyle='#46483d';ctx.fillRect(x-3,y,7,1);ctx.fillRect(x,y-2,1,3);
    ctx.fillStyle=variant%3===0?'#b2a080':'#8f7654';ctx.fillRect(x-2,y-1,2,1);ctx.fillRect(x+3,y,2,1);
  }
}
