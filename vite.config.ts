import { defineConfig } from 'vite';
import { buildInfo } from './scripts/lib/project.mjs';

const info = buildInfo();

export default defineConfig({
  define: { __BUILD_INFO__: JSON.stringify(info) },
  plugins: [{
    name: 'project-build-info',
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'build-info.json', source: JSON.stringify(info, null, 2) }); },
    configureServer(server) {
      server.middlewares.use('/build-info.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(info));
      });
    },
  }],
  base: './',
  server: { port: 5174, open: true },
  build: { chunkSizeWarningLimit: 2500 },
});
