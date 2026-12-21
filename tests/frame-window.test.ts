import test from 'node:test';
import assert from 'node:assert/strict';
import { FrameWindow } from '../src/render/frame-window';
test('F8: długie klatki nie giną w średniej; historia jest ograniczona i zerowana',()=>{
  const window=new FrameWindow();for(let i=0;i<99;i++)window.record(16);window.record(120);
  window.record(NaN);window.record(-1);
  assert.deepEqual(window.stats(),{median:16,p95:16,p99:120,max:120,over50:1,count:100});
  for(let i=0;i<240;i++)window.record(20);
  assert.deepEqual(window.stats(),{median:20,p95:20,p99:20,max:20,over50:0,count:240});
  window.clear();assert.equal(window.stats().count,0);assert.equal(window.stats().max,0);
});
