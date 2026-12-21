import test from 'node:test';
import assert from 'node:assert/strict';
import { MotionTimeline } from '../src/net/motion';
import { dirtyTerrainRegions } from '../src/render/terrainArt';

test('sieć: interpolacja używa czasu serwera, nie nierównych czasów odbioru', () => {
  const timeline = new MotionTimeline();
  timeline.push([{id:1,x:0,y:0}], 0, 1000);
  timeline.push([{id:1,x:1,y:0}], .1, 1100);
  timeline.push([{id:1,x:2,y:0}], .2, 1380); // duży jitter
  timeline.push([{id:1,x:3,y:0}], .3, 1400); // pakiety docierają razem
  assert.deepEqual(timeline.position(1,.05), {x:.5,y:0});
  assert.ok(Math.abs(timeline.position(1,.25)!.x-2.5)<.00001);
  assert.deepEqual(timeline.position(1,.4), {x:3,y:0});
  assert.equal(timeline.position(99,.25),null);
  assert.ok(timeline.stats().jitterMs>0);
});

test('sieć: nowe jednostki pojawiają się bez interpolacji od nieznanego miejsca',()=>{
  const timeline=new MotionTimeline();
  timeline.push([{id:1,x:0,y:0}],10,1000);
  timeline.push([{id:2,x:5,y:6}],10.1,1100);
  assert.equal(timeline.position(1,10.05),null);
  assert.deepEqual(timeline.position(2,10.05),{x:5,y:6});
  timeline.clear();
  assert.equal(timeline.position(2,10.1),null);
});

test('sieć: teleportacja, starszy pakiet i duplikat ticka nie psują osi czasu',()=>{
  const timeline=new MotionTimeline();
  timeline.push([{id:1,x:1,y:1}],0,1000);
  assert.equal(timeline.push([{id:1,x:9,y:9}],0,1001),false);
  assert.equal(timeline.push([{id:1,x:9,y:9}],-.1,1002),false);
  assert.equal(timeline.push([{id:1,x:9,y:9}],.1,1100),true);
  assert.deepEqual(timeline.position(1,.05),{x:9,y:9});
});

test('sieć: po zatrzymaniu napływu pakietów nie ma nieograniczonej ekstrapolacji',()=>{
  const timeline=new MotionTimeline();
  timeline.push([{id:1,x:0,y:0}],0,1000);
  timeline.push([{id:1,x:1,y:0}],.1,1100);
  for(let t=1100;t<2500;t+=16)timeline.advance(t);
  assert.deepEqual(timeline.position(1,Math.max(0,timeline.stats().renderTime)),{x:1,y:0});
  assert.ok(timeline.stats().underruns>=1);
  timeline.setSpeed(0);
  assert.equal(timeline.stats().renderTime,.1);
});

test('sieć: zegar wizualny idzie płynnie i nie jest cofany przez nowe pakiety',()=>{
  const timeline=new MotionTimeline();
  timeline.push([{id:1,x:1,y:0}],1,1000);
  timeline.push([{id:1,x:2,y:0}],1.1,1110);
  let old=timeline.advance(1110);
  for(let t=1130;t<=1270;t+=20){
    const v=timeline.advance(t);
    assert.ok(v>=old);old=v;
  }
  timeline.push([{id:1,x:3,y:0}],1.2,1430); // opóźniona wiadomość
  assert.ok(timeline.advance(1450)>=old);
});

test('sieć: jitter i brak pakietów nie cofają czasu wizualnego',()=>{
  const timeline=new MotionTimeline();
  let time=0, now=0, previousRender=-Infinity;
  const arrivals:{at:number;tick:number}[]=[];
  let prevArrival=0;
  // 12 sekund zegara serwera, celowo nierówny transport.
  for(let tick=0;tick<120;tick++){
    const variation=[20,50,10,90,25,75,35,45][tick%8];
    const at=Math.max(prevArrival+1,tick*100+variation);
    arrivals.push({at,tick});prevArrival=at;
  }
  let next=0;
  for(now=0;now<12000;now+=16){
    while(next<arrivals.length&&arrivals[next].at<=now){
      const tick=arrivals[next++].tick;
      time=tick/10;
      timeline.push([{id:1,x:time*2,y:0}],time,arrivals[next-1].at,1);
    }
    if(!next)continue;
    const render=timeline.advance(now);
    assert.ok(render+0.000001>=previousRender,'Oś prezentacji nie może się cofać');
    assert.ok(render<=time+0.000001,'Nie wolno wybiegać przed ostatni tick');
    previousRender=render;
  }
  assert.ok(timeline.stats().jitterMs>0);
  assert.ok(timeline.stats().underruns<=5,`Zatrzymania ruchu: ${timeline.stats().underruns}`);
});

test('sieć: zmiana prędkości x1 → x4 i pauza nie powoduje cofnięcia',()=>{
  const timeline=new MotionTimeline();
  timeline.push([{id:2,x:0,y:0}],0,1000,1);
  timeline.push([{id:2,x:1,y:0}],.1,1100,1);
  const before=timeline.advance(1160);
  timeline.setSpeed(4);
  timeline.push([{id:2,x:2,y:0}],.5,1200,4);
  assert.ok(timeline.advance(1220)>=before);
  timeline.setSpeed(0);
  assert.equal(timeline.stats().renderTime,.5);
  const stopped=timeline.advance(1500);
  assert.equal(stopped,.5);
  timeline.setSpeed(1);
  timeline.push([{id:2,x:3,y:0}],.6,1600,1);
  assert.ok(timeline.advance(1610)>=stopped);
});

test('mapa: aktualizujemy lokalny fragment z zapasem na sąsiadów', () => {
  const region = dirtyTerrainRegions([50 * 64 + 48], 64, 64);
  assert.deepEqual(region, [{x0: 46, y0: 46, x1: 58, y1: 58}]);
  assert.ok((region[0].x1 - region[0].x0) * (region[0].y1 - region[0].y0) < 64 * 64 / 10);
});

test('mapa: brzegi regionów są obcięte, a błędne indeksy pominięte', () => {
  assert.deepEqual(dirtyTerrainRegions([-5, Number.NaN, 0], 64, 64), [{x0: 0, y0: 0, x1: 10, y1: 10}]);
  assert.deepEqual(dirtyTerrainRegions([], 64, 64), []);
});

test('mapa: przy masowym odkryciu przełączamy się na jeden pełny render', () => {
  const many = Array.from({length: 64 * 64}, (_,i)=>i);
  assert.deepEqual(dirtyTerrainRegions(many, 64, 64), [{x0: 0, y0: 0, x1: 64, y1: 64}]);
});
