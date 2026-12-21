// Quick Tunnel nie wymaga wykrywania publicznego IP, certyfikatów ani routera.
import { existsSync } from 'node:fs';
import { copyFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const root=resolve(import.meta.dirname,'..'),file=resolve(root,'server.env');
if(existsSync(file))await copyFile(file,file+`.${Date.now()}.bak`);
await writeFile(file,'# Cloudflare Quick Tunnel. Adres zaproszenia jest ustalany automatycznie.\nLOCAL_PORT=5184\nTUNNEL_PORT=5443\nDATA_DIR=data/sessions\n');
console.log('Przygotowano Quick Tunnel. Uruchom graj-multiplayer.bat. Nie potrzeba domeny ani przekierowania portów.');
