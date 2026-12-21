// Tylko grafika wieży: materiał kultury, mocna podstawa i kolor właściciela.
import type { Style } from '../content/factions';
import { drawnStyle, raceArt } from './races';

type Ctx = CanvasRenderingContext2D;
type Point = readonly [number,number];
// Rysunek ma środek podstawy (24,38); margines mieści pełne korony i proporzec.
export const TOWER_CANVAS = {width:72,height:88,offsetX:12,offsetY:24,originY:32/46} as const;
export const TOWER_BAR_Y = -56;

function poly(c:Ctx,points:readonly Point[],fill:string,outline?:string):void {
  c.beginPath();c.moveTo(...points[0]);
  for(const p of points.slice(1))c.lineTo(...p);
  c.closePath();c.fillStyle=fill;c.fill();
  if(outline){c.strokeStyle=outline;c.lineWidth=1;c.stroke();}
}
function line(c:Ctx,a:Point,b:Point,color:string,width=1):void {
  c.beginPath();c.moveTo(...a);c.lineTo(...b);c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.stroke();
}
function oval(c:Ctx,x:number,y:number,rx:number,ry:number,fill:string,outline?:string):void {
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=fill;c.fill();
  if(outline){c.strokeStyle=outline;c.lineWidth=1;c.stroke();}
}
function curve(c:Ctx,points:readonly [number,number,number,number,number,number],color:string,width:number):void {
  c.beginPath();c.moveTo(points[0],points[1]);c.quadraticCurveTo(points[2],points[3],points[4],points[5]);
  c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.stroke();
}
function tint(color:string,light:number):string {
  const n=parseInt(color.slice(1),16);
  const channel=(shift:number)=>{const v=(n>>shift)&255;return Math.round(light>0?v+(255-v)*light:v*(1+light));};
  return `rgb(${channel(16)},${channel(8)},${channel(0)})`;
}

// Smukłe wieże w skali niskich murów: podstawa ok. 18 jednostek (mur wchodzi w nią z każdej strony),
// czytelna sylwetka kultury i kolor właściciela na szczycie.

function drawKin(c:Ctx,color:string):void {
  const dark='#3b3530',stone='#a29a85',shade='#77705f',top='#cdc5aa',high='#ebe2c6';
  // cokół i okrągły trzon: jasna lewa strona, cień po prawej
  poly(c,[[-10,2],[-10,-2],[-6,-5],[6,-5],[10,-2],[10,2],[6,5],[-6,5]],shade,dark);
  poly(c,[[-10,-2],[-6,-5],[6,-5],[10,-2],[6,1],[-6,1]],top);
  poly(c,[[-7.5,0],[-7.5,-25],[7.5,-25],[7.5,0],[3,2],[-3,2]],stone,dark);
  poly(c,[[2.5,2],[2.5,-25],[7.5,-25],[7.5,0]],shade);
  line(c,[-6.5,-24],[-6.5,-1],high,1);
  for(const y of [-6,-12,-18]) line(c,[-7,y],[7,y],'#8b8473');
  for(const [x,y] of [[-3,-9],[2,-15],[-4,-21],[3,-3]] as const) line(c,[x,y],[x,y+3],'#8b8473');
  // strzelnica i drzwi
  poly(c,[[-2,-19],[0,-19],[0,-14],[-2,-14]],'#2b2925');
  poly(c,[[-3,1.5],[-3,-5],[0,-7],[3,-5],[3,1.8]],'#4a3a2b',dark);
  // galeria z blankami nieco szersza od trzonu
  poly(c,[[-9.5,-24],[-9.5,-28],[9.5,-28],[9.5,-24],[6,-22],[-6,-22]],stone,dark);
  poly(c,[[-9.5,-28],[-6,-31],[6,-31],[9.5,-28],[6,-25.5],[-6,-25.5]],top,dark);
  for(const x of [-8,-3.2,1.6,6.4]){
    poly(c,[[x,-28],[x,-31.5],[x+2.6,-31.5],[x+2.6,-28]],stone,dark);
    line(c,[x+.4,-31],[x+2.2,-31],high);
  }
  // spiczasty dach z gontu i proporzec właściciela
  poly(c,[[-7,-30],[0,-44],[7,-30]],'#6a4d3a',dark);
  poly(c,[[0,-44],[7,-30],[2,-30]],'#4e3829');
  line(c,[-3.5,-37],[3.5,-37],'#7d5c44');
  line(c,[0,-44],[0,-51],dark,1.2);
  poly(c,[[.5,-51],[8,-49],[.5,-46.5]],color,dark);
  line(c,[1.5,-49.5],[5.5,-49],tint(color,.4));
}

/**
 * Wieża Miotająca Ludzi (sim/siege): ten sam kamienny trzon, ale galeria szersza i bez dachu, a na niej
 * drewniana machina z wyściełaną poprzeczką, ramieniem na wiązce lin i czerpakiem z kamieniem.
 * Żelazne okucia i stos kamieni na galerii; proporzec właściciela na słupie ramy.
 */
function drawKinThrower(c:Ctx,color:string):void {
  const dark='#3b3530',stone='#a29a85',shade='#77705f',top='#cdc5aa',high='#ebe2c6';
  const wood='#7a5634',woodL='#a07a4c',iron='#7d868f';
  // cokół i trzon jak w zwykłej wieży, trochę grubszy
  poly(c,[[-11,2],[-11,-2],[-7,-5],[7,-5],[11,-2],[11,2],[7,5],[-7,5]],shade,dark);
  poly(c,[[-11,-2],[-7,-5],[7,-5],[11,-2],[7,1],[-7,1]],top);
  poly(c,[[-8.5,0],[-8.5,-24],[8.5,-24],[8.5,0],[3,2],[-3,2]],stone,dark);
  poly(c,[[3,2],[3,-24],[8.5,-24],[8.5,0]],shade);
  line(c,[-7.5,-23],[-7.5,-1],high,1);
  for(const y of [-6,-12,-18]) line(c,[-8,y],[8,y],'#8b8473');
  for(const [x,y] of [[-3,-9],[2,-15],[-4,-21],[4,-3]] as const) line(c,[x,y],[x,y+3],'#8b8473');
  poly(c,[[-3,1.5],[-3,-5],[0,-7],[3,-5],[3,1.8]],'#4a3a2b',dark);
  // szeroka galeria na wspornikach, bez dachu
  for(const x of [-10,-6,6,10]) poly(c,[[x-1,-24],[x+1,-24],[x,-21]],shade,dark);
  poly(c,[[-13,-24],[-13,-28],[13,-28],[13,-24],[8,-22],[-8,-22]],stone,dark);
  poly(c,[[-13,-28],[-9,-30.5],[9,-30.5],[13,-28],[9,-26],[-9,-26]],top,dark);
  for(const x of [-12,-7,6,10.5]){
    poly(c,[[x,-28],[x,-31.5],[x+2.4,-31.5],[x+2.4,-28]],stone,dark);
    line(c,[x+.4,-31],[x+2,-31],high);
  }
  // kamienie zapasowe na galerii
  for(const [x,r] of [[-9.5,1.6],[-7.4,1.3],[-8.4,1.1]] as const) oval(c,x,-31.5-(x===-8.4?1.6:0),r,r*.9,'#9a958a',dark);
  // rama z wyściełaną poprzeczką: dwa grube słupy z zastrzałem
  line(c,[1,-30],[3.5,-47],dark,3.6);line(c,[1,-30],[3.5,-47],woodL,2);
  line(c,[9,-30],[6.5,-47],dark,3.6);line(c,[9,-30],[6.5,-47],wood,2);
  line(c,[2,-38],[8,-38],dark,2.4);line(c,[2,-38],[8,-38],iron,1.2);
  poly(c,[[0,-49.5],[10,-49.5],[10,-46],[0,-46]],'#d8c48a',dark);
  line(c,[0.6,-48.6],[9.4,-48.6],'#efe0b0');
  // wiązka lin i ramię leżące do tyłu z czerpakiem pełnym kamieni
  oval(c,-1,-31.5,3,2.6,'#5e4a36',dark);
  oval(c,-1,-31.5,1.2,1.2,iron);
  line(c,[-1,-31.5],[-13,-38.5],dark,4);line(c,[-1,-31.5],[-13,-38.5],woodL,2.2);
  oval(c,-13.5,-39,3,2,'#4e3622',dark);
  oval(c,-14,-41,2.3,2,'#9a958a',dark);
  oval(c,-12.4,-40.8,1.4,1.2,'#bdb8ab',dark);
  // proporzec właściciela na słupie ramy
  line(c,[5,-49.5],[5,-56],dark,1.4);
  poly(c,[[5.5,-56],[12.5,-54],[5.5,-51.5]],color,dark);
  line(c,[6.5,-54.5],[10.5,-54],tint(color,.4));
}

function drawSpore(c:Ctx,color:string):void {
  const dark='#3a2a33',cream='#cfb38c',light='#f1e0bc',shade='#a88b6a';
  // korzenie rozchodzą się po ziemi
  for(const [x,y] of [[-11,3],[-8,5],[8,5],[11,2]] as const){
    curve(c,[x*.2,-8,x*.6,0,x,y],'#7c6450',3);
    curve(c,[x*.2,-8,x*.6,0,x,y],cream,1.2);
  }
  // smukły, lekko wygięty trzon
  poly(c,[[-5,2],[-4,-12],[-3.5,-26],[3.5,-26],[4.5,-12],[5.5,2],[0,4]],cream,dark);
  poly(c,[[1.5,-26],[3.5,-26],[4.5,-12],[5.5,2],[1.5,3.5]],shade);
  curve(c,[-3,1,-5,-12,-2,-25],light,1.4);
  // boczna huba
  c.beginPath();c.moveTo(-4,-13);c.quadraticCurveTo(-10,-16,-11,-12);c.closePath();
  c.fillStyle=tint(color,-.1);c.fill();c.strokeStyle=dark;c.lineWidth=1;c.stroke();
  // kapelusz w kolorze właściciela z blaszkami i plamkami
  oval(c,0,-26,12,2.6,'#a88869',dark);
  for(const x of [-9,-5,-1,3,7]) line(c,[x*.6,-27],[x,-24.5],light,1);
  c.beginPath();c.moveTo(-13,-26);c.bezierCurveTo(-13,-35,-5,-39,0,-39);c.bezierCurveTo(6,-39,13,-35,13,-26);c.closePath();
  c.fillStyle=color;c.fill();c.strokeStyle=dark;c.lineWidth=1;c.stroke();
  poly(c,[[-11,-29],[-7,-35],[-1,-37.5],[-4,-33],[-9,-28]],tint(color,.32));
  for(const [x,y,r] of [[-6,-33,1.8],[2,-36,1.5],[7,-31,1.9],[-1,-30,1.1]] as const) oval(c,x,y,r,r*.65,light);
  // ciepłe oko strażnicze pod kapeluszem
  oval(c,0,-20,2.4,2.8,dark);
  oval(c,0,-20.5,1.3,1.6,'#fff0c5');
}

function shard(c:Ctx,x:number,y:number,w:number,h:number,color:string):void {
  const d='#1d4656';
  poly(c,[[x-w/2,y],[x-w/2,y-h*.7],[x,y-h],[x+w/2,y-h*.7],[x+w/2,y]],color,d);
  poly(c,[[x,y-h],[x+w/2,y-h*.7],[x+w/2,y],[x,y+1]],'#c9f3fa');
  line(c,[x,y-h+2],[x,y-1],'#f2ffff',1);
}
function drawGlass(c:Ctx,color:string):void {
  const dark='#1d4656';
  // niski sześcioboczny cokół
  poly(c,[[-10,1],[-7,-4],[6,-5],[10,-1],[7,4],[-6,4]],'#2f6a80',dark);
  poly(c,[[-7,-4],[6,-5],[10,-1],[0,1],[-10,1]],'#57a9bf');
  // boczne iglice i smukły główny pryzmat
  shard(c,-6,1,6,17,'#3f87a0');
  poly(c,[[-5,0],[-5.5,-26],[0,-40],[5.5,-26],[5,1],[0,3]],'#57a9bf',dark);
  poly(c,[[0,-40],[5.5,-26],[5,1],[0,3]],'#bfeef6');
  poly(c,[[0,-40],[1.8,-26],[1,2],[0,3],[-1.5,-22]],'#eefeff');
  // soczewka strażnicza w kolorze właściciela
  poly(c,[[0,-24],[3,-20],[0,-16],[-3,-20]],dark);
  poly(c,[[0,-23],[2,-20],[0,-17],[-2,-20]],color);
  line(c,[-.6,-21.5],[.6,-20.3],'#ffffff',1.2);
  shard(c,6.5,2,5,13,'#6bbbd0');
  line(c,[-8,2],[7,3],'#d6f8ff',1);
}

/** Wieża Miotająca: tylko architektura Ludzi (przebudowa istnieje u ras graczy w światach z żelazem) */
export function drawThrowerTower(c:Ctx,color:string):void {
  c.save();c.translate(24,38);
  oval(c,2,3,15,5,'rgba(14,22,27,.28)');
  drawKinThrower(c,color);
  c.restore();
}

export function drawTower(c:Ctx,style:Style,color:string):void {
  style=drawnStyle(style);
  const art=raceArt(style);
  c.save();c.translate(24,38);
  oval(c,2,3,14,5,'rgba(14,22,27,.28)');
  // Własna architektura ras w skali smukłych wież i niskich murów.
  if(art){c.scale(style==='elf'?0.8:0.62,0.78);art.tower(c,color);}
  else if(style==='spore')drawSpore(c,color);
  else if(style==='glass')drawGlass(c,color);
  else drawKin(c,color);
  c.restore();
}
