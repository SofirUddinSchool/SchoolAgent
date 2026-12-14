import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

/* Fonts, the bundled question bank and the vendored editor are copied as-is
   from `public/` (which Vercel serves at the site root). */
/* After the build, inline the emitted asset list into dist/sw.js so the
   offline cache knows every hashed chunk. */
function serviceWorkerPlugin() {
  return {
    name: 'my-school-sw',
    apply: 'build' as const,
    closeBundle() {
      const out = resolve(__dirname, 'dist');
      const swPath = resolve(out, 'sw.js');
      const manifestPath = resolve(out, '.vite/manifest.json');
      if (!existsSync(swPath)) return;
      const urls = ['./', './index.html', './manifest.webmanifest', './assets/icon-192.png', './assets/icon-512.png',
        './data/questions.json', './vendor/visual-weaver/visual-weaver.css', './vendor/visual-weaver/visual-weaver.umd.js'];
      if (existsSync(manifestPath)) {
        try {
          const m = JSON.parse(readFileSync(manifestPath, 'utf8'));
          for (const v of Object.values<any>(m)) {
            if (v.file) urls.push('./' + v.file);
            for (const c of v.css || []) urls.push('./' + c);
            for (const a of v.assets || []) urls.push('./' + a);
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
  server: { host: '0.0.0.0', port: 5173, allowedHosts: true },
  preview: { host: '0.0.0.0', allowedHosts: true },
  build: {
    manifest: true,
    outDir: 'dist',
    target: 'es2020',
    chunkSizeWarningLimit: 900,
  },
});
