import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../src/content/terrain';
import { ART, dirtyTerrainRegions, paintTerrain, type TerrainRegion } from '../src/render/terrainArt';
import type { MapData } from '../src/sim/types';
import { BIOMES } from '../src/content/biomes';
import { RedrawQueue } from '../src/render/redrawQueue';

type Rect = {x0:number;y0:number;x1:number;y1:number};
type Img = {width:number;height:number;data:Uint8ClampedArray};

/** Minimalna emulacja potrzebnej części canvas 2D; porównuje prawdziwe bajty rysunku. */
class PixelCanvas {
  readonly data: Uint8ClampedArray;
  fillStyle = '#000000';
  private ox = 0;
  private oy = 0;
  private clipRect: Rect;
  private pending: Rect | null = null;
  private readonly stack: {ox:number;oy:number;clip:Rect;fill:string}[] = [];
  private readonly colors = new Map<string,[number,number,number,number]>();

  constructor(readonly width:number,readonly height:number) {
    this.data = new Uint8ClampedArray(width*height*4);
    this.clipRect = {x0:0,y0:0,x1:width,y1:height};
  }
  createImageData(width:number,height:number): Img {
    return {width,height,data:new Uint8ClampedArray(width*height*4)};
  }
  putImageData(image:Img,px:number,py:number):void {
    // putImageData celowo ignoruje translate/clip, zgodnie z Canvas2D.
    for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++){
      const toX=x+px,toY=y+py;
      if(toX<0||toY<0||toX>=this.width||toY>=this.height)continue;
      const src=(y*image.width+x)*4,dst=(toY*this.width+toX)*4;
      this.data[dst]=image.data[src];this.data[dst+1]=image.data[src+1];
      this.data[dst+2]=image.data[src+2];this.data[dst+3]=image.data[src+3];
    }
  }
  save():void {this.stack.push({ox:this.ox,oy:this.oy,clip:{...this.clipRect},fill:this.fillStyle});}
  restore():void {
    const v=this.stack.pop();if(!v)throw Error('Canvas restore without save');
    this.ox=v.ox;this.oy=v.oy;this.clipRect=v.clip;this.fillStyle=v.fill;
  }
  translate(x:number,y:number):void {this.ox+=x;this.oy+=y;}
  beginPath():void {this.pending=null;}
  rect(x:number,y:number,w:number,h:number):void {
    this.pending={x0:x+this.ox,y0:y+this.oy,x1:x+this.ox+w,y1:y+this.oy+h};
  }
  clip():void {
    if(!this.pending)throw Error('Missing rect before clip');
    const c=this.clipRect,p=this.pending;
    this.clipRect={x0:Math.max(c.x0,p.x0),y0:Math.max(c.y0,p.y0),x1:Math.min(c.x1,p.x1),y1:Math.min(c.y1,p.y1)};
  }
  private color():[number,number,number,number] {
    const cached=this.colors.get(this.fillStyle);if(cached)return cached;
    let hex=this.fillStyle,parsed:[number,number,number,number];
    if(hex.startsWith('#')){
      if(hex.length===4)hex='#'+hex[1]+hex[1]+hex[2]+hex[2]+hex[3]+hex[3];
      const v=Number.parseInt(hex.slice(1),16);
      parsed=[(v>>16)&255,(v>>8)&255,v&255,1];
    }else{
      const m=hex.match(/^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/);
      if(!m)throw Error('Unsupported fillStyle '+hex);
      parsed=[Number(m[1]),Number(m[2]),Number(m[3]),Number(m[4])];
    }
    this.colors.set(this.fillStyle,parsed);return parsed;
  }
  fillRect(x:number,y:number,width:number,height:number):void {
    const [r,g,b,a]=this.color(),c=this.clipRect;
    const x0=Math.max(c.x0,Math.floor(x+this.ox)),y0=Math.max(c.y0,Math.floor(y+this.oy));
    const x1=Math.min(c.x1,Math.floor(x+this.ox+width)),y1=Math.min(c.y1,Math.floor(y+this.oy+height));
    for(let py=y0;py<y1;py++)for(let px=x0;px<x1;px++){
      const i=(py*this.width+px)*4;
      this.data[i]=r*a+this.data[i]*(1-a);
      this.data[i+1]=g*a+this.data[i+1]*(1-a);
      this.data[i+2]=b*a+this.data[i+2]*(1-a);
      this.data[i+3]=255;
    }
  }
}

test('budgeted 4-tile patches repaint only the influenced area with the same pixels', () => {
  const map = exampleMap(), seed = 777, out = full(map, seed);
  const q = new RedrawQueue(map.w, map.h);
  for (const terrain of [T.MOUNT, T.FOREST, T.DEEP, T.GLASS, T.MEADOW]) {
    const changed = [0, 15 * map.w + 15, 16 * map.w + 16, map.w * map.h - 1];
    for (const i of changed) { map.terrain[i] = terrain; map.elev[i] = terrain === T.DEEP ? .1 : .9; q.tile(i, 2); }
    let region; while ((region = q.take({ x0: 10, y0: 10, x1: 20, y1: 20 }))) paintTerrain(out as unknown as CanvasRenderingContext2D, map, seed, region);
    assert.ok(Buffer.from(out.data).equals(Buffer.from(full(map, seed).data)), `terrain=${terrain}`);
  }
});

function exampleMap():MapData {
  const w=24,h=24;
  const terrains=[T.DEEP,T.LOW,T.MEADOW,T.FOREST,T.HILLS,T.MOUNT,T.GLASS];
  return {
    w,h,
    terrain:Array.from({length:w*h},(_,i)=>terrains[(Math.floor(i/w)*7+Math.floor(i%w/3))%terrains.length]),
    elev:Array.from({length:w*h},(_,i)=>.12+((i*13)%87)/100),
  } as MapData;
}

function full(map:MapData,seed=71):PixelCanvas {
  const out=new PixelCanvas(map.w*ART,map.h*ART);
  paintTerrain(out as unknown as CanvasRenderingContext2D,map,seed);
  return out;
}
function chunks(map:MapData,seed=71,side=16,reverse=false):PixelCanvas {
  const out=new PixelCanvas(map.w*ART,map.h*ART);
  const regions:TerrainRegion[]=[];
  for(let y=0;y<map.h;y+=side)for(let x=0;x<map.w;x+=side)
    regions.push({x0:x,y0:y,x1:Math.min(map.w,x+side),y1:Math.min(map.h,y+side)});
  if(reverse)regions.reverse();
  for(const region of regions){
    const local=new PixelCanvas((region.x1-region.x0)*ART,(region.y1-region.y0)*ART);
    paintTerrain(local as unknown as CanvasRenderingContext2D,map,seed,region,region.x0*ART,region.y0*ART);
    out.putImageData({width:local.width,height:local.height,data:local.data},region.x0*ART,region.y0*ART);
  }
  return out;
}

test('teren: podział na tekstury zachowuje obraz piksel po pikselu',()=>{
  const map=exampleMap();
  assert.deepEqual(chunks(map).data,full(map).data);
});

test('trzy biomy: wysokie formacje, granice, ciepły atlas i lokalne przemalowanie są zgodne co do piksela',()=>{
  const w=35,h=33;
  for(const id of Object.keys(BIOMES).map(Number)) {
    const map={w,h,terrain:Array.from({length:w*h},(_,i)=>[T.FOREST,T.MEADOW,T.HILLS,T.MOUNT,T.LOW][Math.floor(i%w/7)]),
      elev:Array.from({length:w*h},(_,i)=>.3+(i%31)/55),habitat:Array.from({length:w*h},(_,i)=>i%w<2?-1:id)} as MapData;
    const snapshot=structuredClone(map);
    for(const seed of [0,777,1987654321]) {
      const expected=full(map,seed).data;
      assert.deepEqual(chunks(map,seed,16,true).data,expected,`biom ${id}: odwrócone tekstury`);
      assert.deepEqual(chunks(map,seed,8).data,expected,`biom ${id}: małe fragmenty`);
      assert.deepEqual(full(map,seed).data,expected,'Atlas nie zależy od kolejności');
      const local=full(map,seed),changed=[15*w+15,15*w+16,16*w+15,16*w+16,0,w*h-1];
      for(const i of changed)map.habitat![i]=id===3?1:3;
      for(const region of dirtyTerrainRegions(changed,w,h))paintTerrain(local as unknown as CanvasRenderingContext2D,map,seed,region);
      assert.deepEqual(local.data,full(map,seed).data,'Zmiana biomu na styku czterech tekstur');
      map.habitat=[...snapshot.habitat!];
    }
    assert.deepEqual(map,snapshot,'Renderer nie zmienia świata');
    assert.notDeepEqual(full(map,777).data,full({...map,habitat:undefined},777).data,'Własny krajobraz, nie zwykły las');
  }
});

test('turnie i wzgórza: grzbiety na szwach, niepełne tekstury, zimny i ciepły atlas',()=>{
  const w=35,h=33,map={w,h,
    terrain:Array.from({length:w*h},(_,i)=>Math.floor(i/w)%7<4?T.MOUNT:T.HILLS),
    elev:Array.from({length:w*h},(_,i)=>.55+(i%9)/30),
  } as MapData;
  for(const seed of [0,777,1987654321]) {
    const expected=full(map,seed).data;
    assert.deepEqual(chunks(map,seed,16,true).data,expected);
    assert.deepEqual(chunks(map,seed,8).data,expected);
    assert.deepEqual(full(map,seed).data,expected);
    const i=16*w+16;map.terrain[i]=T.MEADOW;
    const painted=full(map,seed);
    map.terrain[i]=T.MOUNT;
    for(const r of dirtyTerrainRegions([i],w,h))paintTerrain(painted as unknown as CanvasRenderingContext2D,map,seed,r);
    assert.deepEqual(painted.data,full(map,seed).data);
  }
});

test('turnie: duże grzbiety, wąskie przejście i zmiany biomu na rogu czterech tekstur',()=>{
  const w=49,h=35,seed=777;
  const map={w,h,
    terrain:Array.from({length:w*h},(_,i)=>i%w===16||Math.floor(i/w)===16?T.MEADOW:T.MOUNT),
    elev:Array.from({length:w*h},(_,i)=>.65+(i%11)/40),
    habitat:Array.from({length:w*h},(_,i)=>Math.floor(i%w/10)-1),
  } as MapData;
  const painted=full(map,seed),snapshot=structuredClone(map);
  assert.deepEqual(chunks(map,seed,16,true).data,painted.data);
  assert.deepEqual(chunks(map,seed,8).data,painted.data);
  assert.deepEqual(map,snapshot,'Malowanie nie zmienia świata');
  const changed=[15*w+15,15*w+16,16*w+15,16*w+16,0,w*h-1];
  for(const t of [T.DEEP,T.MEADOW,T.MOUNT]){
    for(const i of changed){map.terrain[i]=t;map.elev[i]=t===T.DEEP?.2:.85;map.habitat![i]=t===T.MOUNT?4:-1;}
    for(const r of dirtyTerrainRegions(changed,w,h))paintTerrain(painted as unknown as CanvasRenderingContext2D,map,seed,r);
    const expected=full(map,seed).data;
    const bounds={x0:Infinity,y0:Infinity,x1:-1,y1:-1};let mismatch=0;
    for(let i=0;i<expected.length;i+=4)if(expected.slice(i,i+4).some((b,k)=>b!==painted.data[i+k])){
      mismatch++;const x=i/4%(w*ART),y=Math.floor(i/4/(w*ART));
      bounds.x0=Math.min(bounds.x0,x);bounds.y0=Math.min(bounds.y0,y);bounds.x1=Math.max(bounds.x1,x);bounds.y1=Math.max(bounds.y1,y);
    }
    assert.equal(mismatch,0,JSON.stringify({terrain:t,mismatch,bounds}));
  }
});

function forestMap():MapData {
  const w=35,h=33;
  return {w,h,
    terrain:Array.from({length:w*h},(_,i)=>i%w<3?T.MEADOW:T.FOREST),
    elev:Array.from({length:w*h},(_,i)=>.44+((i*17)%20)/100),
  } as MapData;
}

test('bór: wysokie korony, cienie i podszyt są identyczne na szwach oraz niepełnych kaflach',()=>{
  const map=forestMap();
  for(const seed of [0,71,1987654321]) {
    const expected=full(map,seed).data;
    assert.deepEqual(chunks(map,seed,16,true).data,expected,`seed=${seed}, regiony w odwrotnej kolejności`);
    assert.deepEqual(chunks(map,seed,8).data,expected,`seed=${seed}, mniejsze regiony`);
    assert.deepEqual(full(map,seed).data,expected,'Powtórny render z ciepłym atlasem');
  }
});

test('bór: odkrywanie i zmiana terenu na rogach czterech tekstur nie zostawia dekoracji',()=>{
  const map=forestMap(),seed=0;
  const out=chunks(map,seed),direct=full(map,seed),side=16;
  const changed=[15*map.w+15,15*map.w+16,16*map.w+15,16*map.w+16,0,map.w*map.h-1];
  for(const terrain of [T.DEEP,T.MEADOW,T.FOREST]) {
    for(const i of changed){map.terrain[i]=terrain;map.elev[i]=terrain===T.DEEP?.2:.55;}
    const touched=new Set<number>();
    for(const region of dirtyTerrainRegions(changed,map.w,map.h)){
      paintTerrain(direct as unknown as CanvasRenderingContext2D,map,seed,region);
      for(let y=Math.floor(region.y0/side);y<Math.ceil(region.y1/side);y++)
        for(let x=Math.floor(region.x0/side);x<Math.ceil(region.x1/side);x++)touched.add(y*3+x);
    }
    for(const id of [...touched].reverse()){
      const x=id%3,y=Math.floor(id/3);
      const r={x0:x*side,y0:y*side,x1:Math.min(map.w,(x+1)*side),y1:Math.min(map.h,(y+1)*side)};
      const local=new PixelCanvas((r.x1-r.x0)*ART,(r.y1-r.y0)*ART);
      paintTerrain(local as unknown as CanvasRenderingContext2D,map,seed,r,r.x0*ART,r.y0*ART);
      out.putImageData({width:local.width,height:local.height,data:local.data},r.x0*ART,r.y0*ART);
    }
    const expected=full(map,seed).data;
    assert.deepEqual(out.data,expected,'Odświeżenie tekstur multiplayera');
    assert.deepEqual(direct.data,expected,'Odświeżenie wycinków singleplayera');
  }
});

test('bór: malowanie nie zmienia mapy ani nie zależy od kolejności wcześniejszych seedów',()=>{
  const map=forestMap(),snapshot=structuredClone(map),expected=full(map,777).data;
  full(map,123);chunks(map,0);
  assert.deepEqual(full(map,777).data,expected);
  assert.deepEqual(map,snapshot);
  assert.notDeepEqual(full(map,778).data,expected);
});

test('teren: odkrycie pól po przyrostowym odświeżeniu daje ten sam obraz',()=>{
  const map=exampleMap();
  const out=chunks(map),side=16;
  const tx=15,ty=17,index=ty*map.w+tx;
  map.terrain[index]=T.MOUNT;
  map.elev[index]=.9;
  for(const region of dirtyTerrainRegions([index],map.w,map.h)){
    for(let y=Math.floor(region.y0/side);y<Math.ceil(region.y1/side);y++)
      for(let x=Math.floor(region.x0/side);x<Math.ceil(region.x1/side);x++){
        const r:TerrainRegion={x0:x*side,y0:y*side,x1:Math.min(map.w,(x+1)*side),y1:Math.min(map.h,(y+1)*side)};
        const local=new PixelCanvas((r.x1-r.x0)*ART,(r.y1-r.y0)*ART);
        paintTerrain(local as unknown as CanvasRenderingContext2D,map,71,r,r.x0*ART,r.y0*ART);
        out.putImageData({width:local.width,height:local.height,data:local.data},r.x0*ART,r.y0*ART);
      }
  }
  assert.deepEqual(out.data,full(map).data);
});

test('szkliwo, niziny, łąki i głębia: skupiska oraz wiry zachowują obraz na szwach i po odkryciu',()=>{
  const w=35,h=33,biomes=[T.GLASS,T.LOW,T.MEADOW,T.DEEP];
  const map={w,h,
    terrain:Array.from({length:w*h},(_,i)=>biomes[(Math.floor(i%w/8)+Math.floor(i/w/8))%4]),
    elev:Array.from({length:w*h},(_,i)=>.2+((i*19)%50)/100),
  } as MapData;
  for(const seed of [0,777,1987654321]) {
    const snapshot=structuredClone(map),expected=full(map,seed).data;
    assert.deepEqual(chunks(map,seed,16,true).data,expected,'Oddzielne tekstury w odwrotnej kolejności');
    assert.deepEqual(chunks(map,seed,8).data,expected,'Mniejsze fragmenty');
    assert.deepEqual(full(map,seed).data,expected,'Ciepły atlas');
    assert.deepEqual(map,snapshot,'Grafika nie zmienia mapy');
    const painted=full(map,seed),changed=[15*w+15,15*w+16,16*w+15,16*w+16,0,w*h-1];
    for(const t of biomes) {
      for(const i of changed)map.terrain[i]=t;
      for(const region of dirtyTerrainRegions(changed,w,h))paintTerrain(painted as unknown as CanvasRenderingContext2D,map,seed,region);
      assert.deepEqual(painted.data,full(map,seed).data,'Odmalowanie rogów czterech tekstur');
    }
  }
});
