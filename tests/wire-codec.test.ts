import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { WebSocket, WebSocketServer } from 'ws';
import { OrderedSender } from '../server/transport';
import { OrderedReceiver } from '../src/net/wire';

const bytes=(value:Uint8Array):ArrayBuffer=>Uint8Array.from(value).buffer;
const wait=async(condition:()=>boolean)=>{const end=Date.now()+5000;while(!condition()&&Date.now()<end)await new Promise(ok=>setTimeout(ok,5));assert.ok(condition());};

test('gzip WS: duży snapshot, krótkie ACK i patche zachowują kolejność, także bez permessage-deflate',{timeout:10000},async()=>{
  const server=new WebSocketServer({host:'127.0.0.1',port:0,perMessageDeflate:false});
  await new Promise<void>(ok=>server.once('listening',ok));const address=server.address();assert.ok(address&&typeof address!=='string');
  const expected=Array.from({length:30},(_,i)=>JSON.stringify(i%2?{type:'result',seq:i}:{type:'patch',revision:i,data:'Łódź 🦉'.repeat(2000)}));
  let outgoing:OrderedSender|undefined,queued=0;
  server.on('connection',ws=>{outgoing=new OrderedSender(ws);outgoing.gzip=true;for(const text of expected)outgoing.send(text);queued=outgoing.bufferedBytes;});
  const client=new WebSocket(`ws://127.0.0.1:${address.port}`,{perMessageDeflate:false}),received:string[]=[],errors:string[]=[];
  const incoming=new OrderedReceiver(text=>received.push(text),()=>errors.push('decode'));
  client.on('message',(raw,binary)=>incoming.push(binary?bytes(raw as Buffer):String(raw)));
  try{
    await wait(()=>received.length===expected.length);assert.deepEqual(received,expected);assert.deepEqual(errors,[]);
    assert.equal(client.extensions,'');assert.ok(queued>100000,'oczekująca kompresja jest uwzględniona w kolejce');assert.equal(outgoing!.compressedFrames,15);
    await wait(()=>outgoing!.bufferedBytes===0);
  }finally{incoming.close();client.terminate();await new Promise<void>(ok=>server.close(()=>ok()));}
});

test('gzip: uszkodzona wiadomość zamyka strumień, późniejszy patch go nie omija',async()=>{
  const received:string[]=[],errors:string[]=[],incoming=new OrderedReceiver(text=>received.push(text),()=>errors.push('decode'));
  incoming.push(bytes(new Uint8Array([1,2,3])));incoming.push('newer-patch');await wait(()=>errors.length===1);
  assert.deepEqual(received,[]);incoming.push('another-patch');assert.deepEqual(received,[]);
});

test('gzip: stara kolejka po rozłączeniu nie może nadpisać nowej migawki',async()=>{
  const received:string[]=[],old=new OrderedReceiver(text=>received.push(text),()=>assert.fail('decode'));
  old.push(bytes(gzipSync('old-snapshot'.repeat(1000))));old.push('old-patch');old.close();
  const current=new OrderedReceiver(text=>received.push(text),()=>assert.fail('decode'));
  current.push(bytes(gzipSync('new-snapshot')));current.push('new-patch');await wait(()=>received.length===2);
  assert.deepEqual(received,['new-snapshot','new-patch']);
});

test('gzip: przepełnienie pamięci odbioru wymaga ponownego połączenia, bez odrzucania wybranych patchy',()=>{
  let failed=0;const received:string[]=[],incoming=new OrderedReceiver(text=>received.push(text),()=>failed++);
  incoming.push(new ArrayBuffer(8*1024*1024+1));incoming.push('later-patch');assert.equal(failed,1);assert.deepEqual(received,[]);
});
