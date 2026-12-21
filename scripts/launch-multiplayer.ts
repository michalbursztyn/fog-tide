import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { existsSync, createWriteStream } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHost } from '../server/index';

const root=resolve(import.meta.dirname,'..');
const VERSION='2026.10.0';
const SHA256='86aee4017b26625cee8484c113558f48effa4cd47f7aa05fcf425604e5d2b23c';
const DOWNLOAD=`https://github.com/cloudflare/cloudflared/releases/download/${VERSION}/cloudflared-windows-amd64.exe`;
const digest=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');

export function tunnelAddress(output:string):string|undefined {
  return output.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/)?.[0];
}
async function binary():Promise<string> {
  if(process.platform!=='win32')throw Error('Ten launcher jest przygotowany dla Windows.');
  const dir=resolve(root,'tools'),file=resolve(dir,'cloudflared.exe');
  await mkdir(dir,{recursive:true});
  if(existsSync(file)&&digest(await readFile(file))===SHA256)return file;
  console.log(`Pierwsze uruchomienie: pobieram Cloudflare Quick Tunnel ${VERSION} z oficjalnego wydania...`);
  const response=await fetch(DOWNLOAD,{signal:AbortSignal.timeout(120000)});
  if(!response.ok)throw Error(`Nie udało się pobrać Cloudflare: HTTP ${response.status}`);
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(digest(bytes)!==SHA256)throw Error('Suma kontrolna Cloudflare nie zgadza się z oficjalnym wydaniem. Pobieranie przerwane.');
  await writeFile(file+'.tmp',bytes);await rename(file+'.tmp',file);
  return file;
}
function openBrowser(url:string):void {
  if(process.env.OPEN_BROWSER!=='1')return;
  const opener=spawn('powershell.exe',['-NoProfile','-NonInteractive','-WindowStyle','Hidden','-Command',`Start-Process '${url.replaceAll("'","''")}'`],{windowsHide:true,stdio:'ignore'});
  opener.on('error',()=>console.log('Otwórz w przeglądarce:',url));opener.unref();
}
async function main():Promise<void> {
  process.chdir(root);
  if(existsSync(resolve(root,'server.env')))process.loadEnvFile(resolve(root,'server.env'));
  const localPort=Number(process.env.LOCAL_PORT??5184),tunnelPort=Number(process.env.TUNNEL_PORT??5443);
  for(const p of [localPort,tunnelPort])if(!Number.isInteger(p)||p<1||p>65535)throw Error('Porty muszą być liczbami od 1 do 65535.');
  if(localPort===tunnelPort)throw Error('Panel gospodarza i wejście do tunelu wymagają różnych portów.');
  const localUrl=`http://localhost:${localPort}`;
  if(process.env.STOP_ONLY==='1'){
    const response=await fetch(localUrl+'/api/shutdown',{method:'POST',headers:{origin:localUrl},signal:AbortSignal.timeout(5000)});
    if(!response.ok)throw Error(`Nie można zamknąć serwera: HTTP ${response.status}`);await response.text();
    console.log('Serwer zapisuje sesje i zamyka tunel.');return;
  }
  // Stare BIND/PUBLIC_URL/TLS nie mogą wystawić panelu. Quick Tunnel używa loopback.
  try{
    // Przy obciążeniu budową lub dużą bitwą istniejący panel może odpowiedzieć później.
    // Zbyt krótka próba uruchamiałaby drugi serwer na już zajętym porcie.
    const r=await fetch(localUrl+'/api/connection',{signal:AbortSignal.timeout(5000)});
    const v=await r.json() as {publicUrl?:string;ready?:boolean};
    const ready=v.ready===true&&!!v.publicUrl&&tunnelAddress(v.publicUrl)===v.publicUrl;
    const connecting=v.ready===false&&v.publicUrl==='';
    if(r.ok&&(ready||connecting)){
      console.log(`Serwer już działa. Panel gospodarza: ${localUrl}\n${ready?`Publiczne wejście: ${v.publicUrl}`:'Tunel jeszcze się łączy; poczekaj na gotowość w pierwszym oknie serwera.'}`);
      openBrowser(localUrl);return;
    }
  }catch{/* uruchom nowy serwer */}
  const host=await createHost({port:tunnelPort,localPort,bind:'127.0.0.1',requireTunnel:true,dataDir:resolve(root,process.env.DATA_DIR??'data/sessions')});
  let tunnel:ChildProcess|undefined,closing=false;
  const close=async()=>{
    if(closing)return;closing=true;host.setPublicUrl();tunnel?.kill();await host.close();
  };
  const shutdown=()=>void close().then(()=>process.exit(0),e=>{console.error('Zamknięcie z błędem zapisu:',e.message);process.exit(1);});
  for(const signal of ['SIGINT','SIGTERM'] as const)process.once(signal,shutdown);
  host.server.on('shutdown-request',shutdown);
  try{
    if(process.env.CHECK_ONLY==='1'){await close();console.log('Sprawdzono serwer i lokalny panel. Tryb --check nie uruchamia tunelu.');return;}
    console.log(`Gra jest dostępna lokalnie: ${host.localUrl}\nPrzygotowuję połączenie ze znajomymi...`);
    openBrowser(host.localUrl);
    const exe=await binary();
    // Jawny pusty config izoluje Quick Tunnel od innych tuneli użytkownika.
    const config=resolve(root,'tools','quick-tunnel.yml');await writeFile(config,'{}\n');
    const logs=resolve(root,'data','quick-tunnel.log');await writeFile(logs,'');
    const log=createWriteStream(logs,{flags:'a'});
    // Kontrola publicznego /health poniżej sprawdza całe połączenie. Dodatkowe testy
    // TCP/UDP cloudflared potrafią długo blokować start mimo działającego transportu.
    tunnel=spawn(exe,['tunnel','--config',config,'--no-autoupdate','--no-prechecks','--protocol','auto','--url',`http://127.0.0.1:${host.port}`],{windowsHide:true,stdio:['ignore','pipe','pipe']});
    let address:string|undefined,tail='',exited=false;
    tunnel.once('error',e=>{exited=true;console.error('Nie udało się uruchomić tunelu:',e.message);});
    tunnel.once('exit',code=>{exited=true;log.end();host.setPublicUrl();if(!closing){console.error(`Tunel zakończył działanie (${code}). Sesja jest lokalnie zapisana; uruchom plik .bat ponownie.`);void close().then(()=>process.exit(1));}});
    const consume=(chunk:Buffer)=>{log.write(chunk);tail=(tail+chunk.toString()).slice(-16000);address??=tunnelAddress(tail);};
    tunnel.stdout!.on('data',consume);tunnel.stderr!.on('data',consume);
    console.log('Łączę z Cloudflare. Panel gospodarza pozostaje lokalny...');
    const deadline=Date.now()+90000;
    let reachable=false;
    while(Date.now()<deadline&&!exited){
      if(address)try{
        const r=await fetch(address+'/health',{signal:AbortSignal.timeout(4000),cache:'no-store'});
        if(r.ok&&(await r.json() as {ok?:boolean}).ok){reachable=true;break;}
      }catch{/* nowy adres może potrzebować chwili */}
      await new Promise(r=>setTimeout(r,750));
    }
    if(!reachable||!address)throw Error(`Publiczny adres nie odpowiedział w ciągu 90 sekund. Szczegóły: data/quick-tunnel.log\n${tail.split(/\r?\n/).filter(line=>/ERR|error=/i.test(line)).slice(-3).join('\n')}`);
    host.setPublicUrl(address);
    console.log(`\nGOTOWE — panel gospodarza: ${host.localUrl}\nPubliczne wejście do gry: ${address}\nStwórz lobby w lokalnej przeglądarce i skopiuj jego zaproszenie.\nOkno zostaw otwarte. Ctrl+C zapisuje sesje i zamyka tunel.\nPo ponownym uruchomieniu adres publiczny się zmieni.`);
  }catch(e){await close();throw e;}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))void main().catch(e=>{console.error('Uruchomienie nie powiodło się:',e.message);process.exitCode=1;});
