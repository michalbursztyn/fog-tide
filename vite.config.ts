import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Pliki, które tylko pokazują grę: ich zmiana nie zmienia przebiegu partii, więc stare zapisy dalej pasują. */
const OBRAZ = /^(widok|modele|panel|napisy|kronika|mury|main|menu|dzwiek|syntezator|samouczek|lacze|scena|material|bryly|duszki)/;
const wersja = createHash('sha256');
for (const d of ['src/mapa', 'src/gra']) for (const f of readdirSync(d).sort()) if (f.endsWith('.ts') && !OBRAZ.test(f)) wersja.update(f + readFileSync(`${d}/${f}`, 'utf8').replace(/\r/g, ''));

export default defineConfig({ base: './', define: { __WERSJA__: JSON.stringify(wersja.digest('hex').slice(0, 10)) }, plugins: [viteSingleFile()], server: { port: 5199, strictPort: true, host: '127.0.0.1' }, build: { target: 'es2022', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 5000 } });
