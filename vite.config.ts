import { defineConfig, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';

/* After the client build, inline the emitted asset list into dist/client/sw.js
   so the offline cache knows every hashed chunk. */
function serviceWorkerPlugin(): Plugin {
  return {
    name: 'my-school-sw',
    apply: 'build',
    closeBundle() {
      /* Rename the SPA template so Vercel's filesystem handler does not serve
         it for "/" — the SSR function must handle every page URL. */
      const shell = resolve(__dirname, 'dist/client/index.html');
      const shellOut = resolve(__dirname, 'dist/client/_shell.html');
      if (existsSync(shell)) { try { renameSync(shell, shellOut); } catch { /* ignore */ } }
      const out = resolve(__dirname, 'dist/client');
      const swPath = resolve(out, 'sw.js');
      const manifestPath = resolve(out, '.vite/manifest.json');
      if (!existsSync(swPath)) return;
      const urls = ['/', '/manifest.webmanifest', '/assets/icon-192.png', '/assets/icon-512.png',
        '/data/questions.json', '/vendor/visual-weaver/visual-weaver.css', '/vendor/visual-weaver/visual-weaver.umd.js'];
      if (existsSync(manifestPath)) {
        try {
          const m = JSON.parse(readFileSync(manifestPath, 'utf8'));
          for (const v of Object.values<any>(m)) {
            if (v.file) urls.push('/' + v.file);
            for (const c of v.css || []) urls.push('/' + c);
            for (const a of v.assets || []) urls.push('/' + a);
          }
        } catch { /* manifest optional */ }
      }
      const sw = readFileSync(swPath, 'utf8').replace('self.__SHELL__ ||', JSON.stringify([...new Set(urls)]) + ' ||');
      writeFileSync(swPath, sw);
    },
  };
}

export default defineConfig({
  plugins: [vue(), serviceWorkerPlugin()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  ssr: {
    noExternal: ['@supabase/ssr', '@supabase/supabase-js'],
  },
  server: { host: '0.0.0.0', port: 5173, allowedHosts: true },
  preview: { host: '0.0.0.0', allowedHosts: true },
  build: {
    manifest: true,
    outDir: 'dist/client',
    emptyOutDir: true,
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: resolve(__dirname, 'index.html') },
  },
});
