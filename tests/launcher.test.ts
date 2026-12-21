import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

test('ponowne uruchomienie korzysta z istniejącego panelu także podczas łączenia tunelu', {timeout:20000}, async()=>{
  for(const {ready,delay} of [{ready:false,delay:0},{ready:true,delay:0},{ready:true,delay:1500}]){
    const server=http.createServer((req,res)=>{
      assert.equal(req.url,'/api/connection');
      const respond=()=>{
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ready,publicUrl:ready?'https://launcher-test.trycloudflare.com':''}));
      };
      if(delay)setTimeout(respond,delay);else respond();
    });
    await new Promise<void>(ok=>server.listen(0,'127.0.0.1',ok));
    const address=server.address();assert.ok(address&&typeof address==='object');
    let child:ReturnType<typeof spawn>|undefined;
    try{
      child=spawn(process.execPath,['--import','tsx','scripts/launch-multiplayer.ts'],{
        cwd:resolve(import.meta.dirname,'..'),windowsHide:true,
        env:{...process.env,LOCAL_PORT:String(address.port),TUNNEL_PORT:'65531',OPEN_BROWSER:'0',CHECK_ONLY:'1',STOP_ONLY:'0'},
        stdio:['ignore','pipe','pipe'],
      });
      let output='',errors='';child.stdout!.on('data',b=>output+=b);child.stderr!.on('data',b=>errors+=b);
      const code=await new Promise<number|null>((ok,no)=>{child!.once('error',no);child!.once('exit',ok);});
      assert.equal(code,0,errors);
      assert.match(output,/Serwer już działa/);
      assert.ok(!output.includes('Publiczne wejście:') || ready,'oczekiwanie nie udaje gotowego zaproszenia');
    } finally {
      if(child&&child.exitCode===null)child.kill();
      await new Promise<void>((ok,no)=>server.close(e=>e?no(e):ok()));
    }
  }
});
