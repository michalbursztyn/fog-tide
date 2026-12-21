import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { WebSocket } from 'ws';
import { createHost } from '../server/index';

test('transport: kompresja nie współdzieli historii i respektuje limit rozpakowanego żądania',{timeout:10000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'perf-01-transport-')),host=await createHost({port:0,dataDir:dir});
  const ws=new WebSocket(host.url.replace('http:','ws:')+'/socket',{origin:host.url});let extension='';
  ws.on('error',()=>{});ws.on('upgrade',r=>extension=String(r.headers['sec-websocket-extensions']));
  try{
    await new Promise<void>((ok,no)=>{ws.once('open',ok);ws.once('error',no);});
    assert.equal(ws.extensions,'permessage-deflate');assert.match(extension,/server_no_context_takeover/);assert.match(extension,/client_no_context_takeover/);
    const closed=new Promise<number>(ok=>ws.once('close',code=>ok(code)));
    ws.send(JSON.stringify({type:'join',extra:'A'.repeat(9000)}),{compress:true});
    assert.equal(await closed,1009,'mała skompresowana ramka nie omija maxPayload');
  }finally{ws.terminate();await host.close();assert.ok(dir.startsWith(resolve(tmpdir(),'perf-01-transport-')));await rm(dir,{recursive:true,force:true});}
});

test('transport: klient bez rozszerzenia nadal otrzymuje zwykły JSON',{timeout:10000},async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'perf-01-transport-')),host=await createHost({port:0,dataDir:dir});
  const ws=new WebSocket(host.url.replace('http:','ws:')+'/socket',{origin:host.url,perMessageDeflate:false});ws.on('error',()=>{});
  try{
    await new Promise<void>((ok,no)=>{ws.once('open',ok);ws.once('error',no);});assert.equal(ws.extensions,'');
    const message=new Promise<string>(ok=>ws.once('message',raw=>ok(String(raw))));
    ws.send(JSON.stringify({type:'join'}));const value=JSON.parse(await message);assert.equal(value.type,'error');assert.equal(value.state,undefined);
  }finally{ws.terminate();await host.close();assert.ok(dir.startsWith(resolve(tmpdir(),'perf-01-transport-')));await rm(dir,{recursive:true,force:true});}
});
