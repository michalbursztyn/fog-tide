// Small bounded atlas of eroded ridges and grass terraces. All coordinates
// are integer art pixels; silhouettes stay within the two-tile repaint halo.
import { hash2 } from '../sim/noise';

type Run = { x: number; y: number; width: number; color: string };
type Sprite = { runs: Run[]; canvas?: OffscreenCanvas };
const atlas = new Map<string, Sprite>();
const ROCK = [
  ['#393b48', '#515362', '#6a6c7a', '#8b8c96', '#b0adb0', '#d1ccc3'],
  ['#373d46', '#4b5660', '#64737a', '#859394', '#a7b5ac', '#c6cfc1'],
] as const;
const GRASS = ['#49513b', '#687044', '#879353', '#a4ac66', '#c1c780'];

// The same small, steep turnie as the original art. Variation comes from the
// rock itself: a leaning horn, split crown, blunt face or a broken shoulder.
// Values describe the skyline, left to right, in normalized sprite coordinates.
const CRESTS = [
  [[-1,0],[-.72,.24],[-.4,.45],[-.12,.96],[0,1],[.18,.67],[.43,.5],[.72,.19],[1,0]],
  [[-1,0],[-.73,.3],[-.46,.8],[-.32,.74],[-.12,.5],[.15,1],[.28,.9],[.5,.4],[1,0]],
  [[-1,0],[-.66,.22],[-.55,.68],[-.18,.92],[.08,1],[.29,.94],[.36,.5],[.65,.32],[1,0]],
  [[-1,0],[-.52,.3],[-.34,.6],[.12,1],[.24,.94],[.3,.65],[.54,.36],[1,0]],
  [[-1,0],[-.8,.4],[-.57,.51],[-.26,.91],[-.12,1],[.14,.65],[.43,.73],[.65,.44],[1,0]],
  [[-1,0],[-.64,.35],[-.28,1],[-.12,.85],[.05,.68],[.24,.85],[.35,.77],[.66,.28],[1,0]],
  [[-1,0],[-.71,.2],[-.53,.55],[-.35,.59],[-.17,.9],[.04,1],[.3,.66],[.61,.5],[1,0]],
  [[-1,0],[-.78,.38],[-.54,.45],[-.3,.8],[-.17,.76],[.15,1],[.34,.7],[.68,.24],[1,0]],
] as const;
const MOUNTAIN_ROCK = [
  ['#353d43','#4d575e','#707b7c','#969c90','#b6b9a4','#cecdb8'], // weathered granite
  ['#343d47','#4c5965','#6f7c84','#929d9c','#b4bcb0','#cdd0bf'], // cool slate
  ['#2e424c','#435d68','#607c85','#859b9d','#adb9b1','#c6cfc0'], // Kamienna Kotlina
  ['#433b36','#615045','#806855','#a08568','#bba182','#cfb89a'], // ashland sandstone
  ['#383943','#535362','#727080','#94909b','#b2a9b0','#cbc1c2'], // mycelium bedrock
  ['#343e3c','#4b5d56','#6b7c6c','#8e9d83','#adb69a','#c6cbb1'], // elderwood lichen
] as const;

function makeMountain(size: number, variant: number, palette: number): Run[] {
  const p = MOUNTAIN_ROCK[palette], crest = CRESTS[variant];
  const height = 17 + size * 4 + (variant === 3 || variant === 6 ? 2 : 0);
  const width = 11 + size + (size > 2 ? Math.floor((size - 2) * 1.5) : 0);
  const peak = crest.reduce((a, b) => b[1] > a[1] ? b : a)[0] * width;
  const runs: Run[] = [];
  const pixels = new Map<string, string>();
  for (let x = -width; x <= width; x++) {
    const u = x / width;
    let k = 1;
    while (k < crest.length - 1 && u > crest[k][0]) k++;
    const a = crest[k - 1], b = crest[k];
    const profile = a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]);
    const top = -Math.max(1, Math.round(profile * height));
    const bottom = -Math.floor(Math.abs(u) * 2) - (hash2(x, variant, 733) > .82 ? 1 : 0);
    for (let y = top; y <= bottom; y++) {
      const depth = (y + height) / height;
      const spine = peak * (1 - depth) + (variant % 3 - 1) * depth * 3;
      const grain = hash2(Math.floor((x + variant) / 3), Math.floor(y / 3), 719 + variant);
      const lit = x < spine;
      let tone = lit ? 3 : 1;
      // Broad facets survive the normal camera distance. Small chips sit on
      // those planes, rather than turning the whole face into random speckles.
      const buttress = spine - 5 - depth * (4 + variant % 3);
      if (lit && x < buttress && y > top + 4) tone = 2;
      if (!lit && x > spine + 3 + depth * 3 && grain > .45) tone = 2;
      if (grain > .82 && y > top + 2) tone = Math.min(4, tone + 1);
      const bed = (y + Math.floor(x * .35) + variant * 2 + 100) % 8;
      if (bed === 0 && y > top + 4 && grain < .72) tone = Math.max(0, tone - 1);
      if (bed === 1 && lit && grain > .6) tone = Math.min(4, tone + 1);
      // A branching gully and a short, broken ridge edge; no black line from
      // crown to foot, which made the old peaks look folded down the middle.
      const gully = Math.round(spine + 2 + depth * (4 + variant % 2));
      if (x === gully && y > top + 5 && y < -3 && grain < .8) tone = 0;
      if (x === Math.floor(spine) - 1 && lit && y < -4 && bed > 3 && bed < 7 && grain > .36) tone = 4;
      if (y === top) tone = lit ? 4 : 2;
      if (y === bottom) tone = 1;
      let color: string = p[tone];
      // Snow accumulates above the high crown and in its lee-side gullies.
      // Low turnie remain bare; ashland and mycelium retain their own geology.
      const snow = palette !== 3 && palette !== 4 && (size >= 3 || size === 2 && variant % 3 === 0);
      if (snow) {
        const depth = size === 4 ? 7 : size === 3 ? 5 : 3;
        const edge = -height + depth + Math.floor(hash2(Math.floor(x / 3), variant, 887) * 3);
        const tongue = Math.abs(x - Math.round(spine - 2)) <= 1 ? 3 : 0;
        if (y <= edge + tongue) {
          const edgePixel = y >= edge + tongue - 1;
          color = lit ? edgePixel ? '#bdc8c3' : '#dce0d3' : edgePixel ? '#829ba6' : '#a6bbc0';
          if (y === top && lit) color = '#e8e8da';
          // Exposed teeth and a thin rock split keep the cap attached to the
          // same faceted rock, rather than a smooth white triangle pasted on it.
          if (y > top + 3 && (x === gully || edgePixel && grain < .24)) color = p[lit ? 3 : 2];
        }
      }
      pixels.set(`${x},${y}`, color);
    }
  }
  // Angular loose blocks soften the ruler-straight bottom without widening the
  // original footprint or hiding more of the neighbouring passable tile.
  for (const [x, y] of [[-7,-1],[4,-1],[8,-2]]) {
    pixels.set(`${x},${y}`, p[3]); pixels.set(`${x + 1},${y}`, p[2]);
    pixels.set(`${x},${y + 1}`, p[1]);
  }
  for (let y = -height; y <= 0; y++) for (let x = -width; x <= width;) {
    const color = pixels.get(`${x},${y}`); if (!color) { x++; continue; }
    const start = x++; while (x <= width && pixels.get(`${x},${y}`) === color) x++;
    runs.push({ x: start, y, width: x - start, color });
  }
  return runs.sort((a, b) => a.color.localeCompare(b.color));
}

function makeRidge(mountain: boolean, size: number, variant: number, palette: number): Run[] {
  if (mountain) return makeMountain(size, variant, palette);
  const pixels = new Map<string,string>();
  const put = (x:number,y:number,c:string) => pixels.set(`${x},${y}`,c);
  const pal = ROCK[palette];
  const height = mountain ? 17 + size * 4 : 5 + size * 2;
  const width = mountain ? 11 + size : 8 + size * 2;
  const lean = variant % 2 ? -3 : 3;
  for (let x=-width;x<=width;x++) {
    const ridge = mountain
      ? Math.max(0,1-Math.abs(x-lean)/(width+(x<lean?lean:-lean)))
      : Math.sqrt(Math.max(0,1-(x/width)**2));
    const shoulder = mountain ? Math.max(0,1-Math.abs(x+lean*2)/(width*.72))*.72 : 0;
    const top = -Math.max(1,Math.round(height*Math.max(ridge ** (.8 + variant * .12),shoulder)))
      + (hash2(x,variant,317)>.76?1:0);
    const bottom = -Math.floor(Math.abs(x)/width*2);
    for(let y=top;y<=bottom;y++) {
      const seam = lean + Math.floor((-y/height)*lean*.4);
      const grain = hash2(Math.floor((x+variant)/3),Math.floor(y/2),59+variant);
      let tone = x<seam ? 3 : 1;
      if (x<seam && grain>.7) tone++;
      if (x>=seam && grain<.22) tone=0;
      if (y===top) tone=x<seam?4:2;
      // Broken shelves, horizontal strata and a split in the shadow face.
      if (y>top+2 && (y+Math.floor(x/5)+variant)%6===0) tone=Math.max(0,tone-1);
      if (x===seam && y>top+3) tone=0;
      let color: string=pal[tone];
      if (!mountain && y<top+2+size) {
        color=GRASS[x<0?grain>.65?4:3:grain>.7?2:1];
      } else if (mountain && size===2 && y < -height+5
        && y<top+3+(x<seam?2:0)) {
        color=x<seam?'#e1e2d8':'#a7b8be';
      }
      if(y===bottom)color=mountain?pal[0]:GRASS[0];
      put(x,y,color);
    }
  }
  if(!mountain) {
    for(const [x,y] of [[-6,-3],[5,-2],[1,0]]) {
      put(x,y,'#687c4b');put(x-1,y-1,'#a3b573');put(x+1,y,'#405b42');
    }
  }
  const runs:Run[]=[];
  for(let y=-height;y<=0;y++) for(let x=-width;x<=width;) {
    const color=pixels.get(`${x},${y}`);if(!color){x++;continue;}
    const start=x++;while(x<=width&&pixels.get(`${x},${y}`)===color)x++;
    runs.push({x:start,y,width:x-start,color});
  }
  return runs.sort((a,b)=>a.color.localeCompare(b.color));
}

export function uplandRidge(ctx:CanvasRenderingContext2D,x:number,y:number,
  mountain:boolean,size:number,variant:number,palette:number):void {
  const key=`${mountain}:${size}:${variant}:${palette}`;
  let sprite=atlas.get(key);
  if(!sprite){sprite={runs:makeRidge(mountain,size,variant,palette)};atlas.set(key,sprite);}
  const paint=(c:Pick<CanvasRenderingContext2D,'fillStyle'|'fillRect'>,ox:number,oy:number)=>{
    let color='';for(const run of sprite!.runs){
      if(color!==run.color){color=run.color;c.fillStyle=color;}
      c.fillRect(ox+run.x,oy+run.y,run.width,1);
    }
  };
  // Bounded atlas: 240 mountain + 24 hill sprites, at most 37 x 36 px.
  // Even the larger ridges stay inside the existing two-tile repaint halo.
  if(typeof OffscreenCanvas!=='undefined'&&typeof ctx.drawImage==='function'){
    if(!sprite.canvas){const c=new OffscreenCanvas(37,36),ink=c.getContext('2d');
      if(ink){paint(ink,18,35);sprite.canvas=c;}}
    if(sprite.canvas){ctx.drawImage(sprite.canvas,x-18,y-35);return;}
  }
  paint(ctx,x,y);
}

export function uplandFloor(ctx:CanvasRenderingContext2D,x:number,y:number,mountain:boolean,variant:number,palette=0):void {
  const dot=(dx:number,dy:number,c:string,w=1,h=1)=>{ctx.fillStyle=c;ctx.fillRect(x+dx,y+dy,w,h);};
  if(mountain){
    const p=MOUNTAIN_ROCK[palette];
    if(variant===0){
      dot(-4,0,p[1],6,2);dot(-3,-1,p[3],4);dot(-3,0,p[2],3);
      dot(3,2,p[2],3);dot(3,1,p[4],2);dot(-5,3,p[1],2);
    }else if(variant===1){
      dot(-3,0,p[1],3,2);dot(-3,-1,p[4],2);dot(1,1,p[2],4,2);
      dot(1,0,p[3],3);dot(5,3,p[1]);dot(-5,2,p[2]);
    }else if(variant===2){
      dot(-4,0,p[2],7,2);dot(-4,-1,p[3],5);dot(-1,0,p[0],2);
      dot(1,1,p[1],3);dot(4,3,p[3],2);dot(-5,3,p[1]);
    }else{
      dot(-4,1,p[1],3);dot(-3,0,p[3],2);dot(0,-1,p[2],2,2);
      dot(0,-2,p[4]);dot(3,2,p[2],2);dot(5,0,p[1]);
    }
  }else if(variant%3===0){
    dot(-2,0,'#6a684f',5,2);dot(-2,-1,'#b4ad88',3);dot(2,0,'#89866d');
  }else{
    dot(0,-2,'#b5bf76',1,3);dot(-2,-1,'#829b5b',2);dot(1,0,'#526e44',3);
    if(variant===3){dot(2,-2,'#e2d5a0');dot(3,0,'#c7c28d');}
  }
}

export function uplandShadow(ctx:CanvasRenderingContext2D,x:number,y:number,mountain:boolean,size:number):void {
  ctx.fillStyle=mountain?'rgba(27,31,44,0.24)':'rgba(45,49,31,0.2)';
  ctx.fillRect(x-7-size,y-1,17+size*2,3);
  ctx.fillRect(x-2,y+2,13+size*2,2);
}
