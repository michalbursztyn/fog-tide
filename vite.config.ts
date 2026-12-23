import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
export default defineConfig({ base: './', plugins: [viteSingleFile()], server: { port: 5199, strictPort: true, host: '127.0.0.1' }, build: { target: 'es2022', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 5000 } });
