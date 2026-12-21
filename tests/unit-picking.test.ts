import test from 'node:test';
import assert from 'node:assert/strict';
import { unitPickPosition } from '../src/render/unit-picking';
test('zaznaczanie: rozbieżność sprite’a i stanu nie przesuwa miejsca kliknięcia',()=>{
  const unit={x:10,y:10},visible={x:12*32,y:10*32,visible:true};
  const point=unitPickPosition(unit,true,visible,32)!;
  assert.ok(Math.hypot(point.x-12,point.y-10)<.75);
  assert.ok(Math.hypot(point.x-unit.x,point.y-unit.y)>.75);
  const rectangle={x0:11.5,x1:12.5,y0:9.5,y1:10.5};
  assert.ok(point.x>=rectangle.x0&&point.x<=rectangle.x1&&point.y>=rectangle.y0&&point.y<=rectangle.y1);
  assert.equal(unitPickPosition(unit,true,{...visible,visible:false},32),null);
  assert.equal(unitPickPosition(unit,true,undefined,32),null);
  assert.equal(unitPickPosition(unit,false,visible,32),unit);
});
