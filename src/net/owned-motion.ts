import type { MotionPoint } from './motion';
import { sampleTrajectory,type OwnedSample } from './trajectory';

interface Model { sample:OwnedSample; time:number }
interface Intent { seq:number; at:number; sample:OwnedSample }
interface Presentation {
  point:MotionPoint; offset:MotionPoint; model:Model; intent:Intent|null;
}
const distance=(p:MotionPoint)=>Math.hypot(p.x,p.y);

/** Jeden właściciel pozycji sprite'a. Pakiety i rozkazy zmieniają model,
 * nigdy samą pozycję. Korekta jest osobnym, ograniczonym wektorem. */
export class OwnedMotion {
  private units=new Map<number,Presentation>();
  private now:number|null=null;
  private clock:number|null=null;
  private latestTime=0;
  private receivedAt=0;
  private speed=1;
  private corrections=0;
  private maxError=0;
  private holds=0;
  private held=false;
  static readonly HORIZON_MS=300;
  static readonly INTENT_MS=500;
  /** Rozbieżność większa niż tyle pól to nie wygładzanie, tylko nieaktualny obraz
   * (np. powrót po rozłączeniu). Wtedy sprite od razu wraca na właściwe miejsce. */
  static readonly SNAP=4;

  clear():void {this.units.clear();this.now=null;this.clock=null;this.latestTime=0;this.corrections=0;this.maxError=0;this.holds=0;this.held=false;}
  setSpeed(speed:number,now:number):void {
    if(!Number.isFinite(speed)||speed<0||speed===this.speed)return;
    this.advance(now);
    const lead=this.clock===null||!this.speed?0:Math.max(0,Math.min(.3,(this.clock-this.latestTime)/this.speed));
    this.speed=speed;
    if(this.clock!==null)this.clock=this.latestTime+lead*speed;
    // Rozkazy nie przetrwają pauzy; ostatnia wyświetlona pozycja zostaje.
    for(const u of this.units.values()){u.intent=null;this.rebase(u);}
    this.now=now;
  }
  reset(samples:readonly OwnedSample[],time:number,now:number,speed:number):void {
    this.clock=time;this.latestTime=time;this.now=now;this.speed=speed;
    if(!speed)for(const u of this.units.values())u.intent=null;
    this.push(samples,time,now,speed);
  }
  /** `gone` = próbki przyrostowe: brak jednostki w próbkach oznacza starą, wciąż ważną trasę;
   * znikają tylko jednostki z `gone`. Bez `gone` próbki są pełną listą (migawka). */
  push(samples:readonly OwnedSample[],time:number,now:number,speed:number,gone?:readonly number[]):void {
    if(!Number.isFinite(time)||time<this.latestTime-1e-6)return;
    this.advance(now);
    this.setSpeed(speed,now);this.latestTime=time;this.receivedAt=now;
    if(this.clock===null)this.clock=time;
    // Powrót po uśpieniu: skracamy zaległość zegara, zachowując ciągłość pozycji.
    this.clock=Math.max(this.clock,time-.1*speed);
    const present=new Set<number>();
    for(const sample of samples){
      present.add(sample.id);
      let u=this.units.get(sample.id);
      if(!u){u={point:{x:sample.x,y:sample.y},offset:{x:0,y:0},model:{sample,time},intent:null};this.units.set(sample.id,u);}
      else {
        u.model={sample,time};
        if(u.intent&&sample.seq>=u.intent.seq)u.intent=null;
        if(!u.intent)this.rebase(u);
      }
    }
    if(gone)for(const id of gone)this.units.delete(id);
    else for(const id of this.units.keys())if(!present.has(id))this.units.delete(id);
    this.now=now;
  }
  order(seq:number,plans:ReadonlyMap<number,OwnedSample>,now:number):void {
    this.advance(now);
    if(!this.speed)return;
    for(const [id,sample]of plans){
      const u=this.units.get(id);if(!u)continue;
      u.intent={seq,at:now,sample};
      this.rebase(u);
    }
  }
  result(seq:number,accepted:boolean,now:number):void {
    this.advance(now);
    if(accepted)return; // Dopiero autorytatywna trasa z tym seq przejmuje ruch.
    for(const u of this.units.values())if(u.intent?.seq===seq){u.intent=null;this.rebase(u);}
  }
  private target(u:Presentation):MotionPoint {
    return u.intent
      ?sampleTrajectory(u.intent.sample.knots,Math.min(OwnedMotion.INTENT_MS,Math.max(0,(this.now??u.intent.at)-u.intent.at))/1000*this.speed)
      :sampleTrajectory(u.model.sample.knots,Math.max(0,(this.clock??u.model.time)-u.model.time));
  }
  private rebase(u:Presentation):void {
    const target=this.target(u);
    u.offset={x:u.point.x-target.x,y:u.point.y-target.y};
    const error=distance(u.offset);this.maxError=Math.max(this.maxError,error);
    if(error>.01)this.corrections++;
    if(error>OwnedMotion.SNAP){u.point={x:target.x,y:target.y};u.offset={x:0,y:0};}
  }
  /** Wywoływać raz na klatkę; odczyt position() nie przesuwa czasu. */
  advance(now:number):void {
    if(!Number.isFinite(now))return;
    const dt=this.now===null?0:Math.max(0,Math.min(.05,(now-this.now)/1000));
    this.now=now;
    if(!this.speed)return;
    if(this.clock!==null){
      const ceiling=this.latestTime+OwnedMotion.HORIZON_MS/1000*this.speed;
      const desired=this.latestTime+Math.min(OwnedMotion.HORIZON_MS,Math.max(0,now-this.receivedAt))/1000*this.speed;
      const rate=Math.max(.9,Math.min(1.1,1+(desired-this.clock)/Math.max(.1,this.speed)));
      this.clock=Math.max(this.clock,Math.min(ceiling,this.clock+dt*this.speed*rate));
    }
    for(const u of this.units.values()){
      const target=this.target(u),error=distance(u.offset);
      // Podczas prognozowanego marszu korekta dodaje do 35% prędkości.
      // Przy walce bez trasy lub końcu ruchu sam powrót do próbki może
      // wykorzystać pełną prędkość (inaczej klient pozostawałby w tyle).
      const route=u.intent?.sample.knots??u.model.sample.knots;
      const moving=route.some(p=>Math.hypot(p[1]-route[0][1],p[2]-route[0][2])>1e-6);
      const correction=Math.min(error*(1-Math.exp(-dt/0.12)),u.model.sample.rate*this.speed*dt*(moving?.35:1));
      if(error>0){const k=Math.max(0,1-correction/error);u.offset={x:u.offset.x*k,y:u.offset.y*k};}
      const wanted={x:target.x+u.offset.x,y:target.y+u.offset.y};
      const dx=wanted.x-u.point.x,dy=wanted.y-u.point.y,d=Math.hypot(dx,dy);
      // Również rebase zegara, kolizje i odmowa muszą mieścić się w budżecie.
      const budget=u.model.sample.rate*this.speed*dt*1.45;
      const k=d>budget&&d>0?budget/d:1;
      u.point={x:u.point.x+dx*k,y:u.point.y+dy*k};
      // Przy ograniczeniu kroku pozostała różnica zostaje korektą.
      u.offset={x:u.point.x-target.x,y:u.point.y-target.y};
    }
    const held=this.clock!==null&&this.clock-this.latestTime>=OwnedMotion.HORIZON_MS/1000*this.speed-1e-6;
    if(held&&!this.held)this.holds++;
    this.held=held;
  }
  position(id:number):MotionPoint|null {return this.units.get(id)?.point??null;}
  stats():{corrections:number;maxError:number;holds:number;leadMs:number;pending:number} {
    const lead=this.speed&&this.clock!==null?(this.clock-this.latestTime)*1000/this.speed:0;
    return {corrections:this.corrections,maxError:this.maxError,holds:this.holds,leadMs:Math.round(Math.max(0,lead)),pending:[...this.units.values()].filter(u=>u.intent).length};
  }
}
