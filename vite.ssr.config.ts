import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';
import { resolve } from 'node:path';

/* Server bundle consumed by api/ssr.js on Vercel. */
export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  ssr: {
    noExternal: ['@supabase/ssr', '@supabase/supabase-js', 'linkedom'],
    external: ['vue', 'vue-router', '@vue/server-renderer'],
  },
  build: {
    ssr: 'src/entry-server.ts',
    outDir: 'dist/server',
    emptyOutDir: true,
    target: 'node20',
    rollupOptions: { output: { entryFileNames: 'entry-server.js', format: 'es' } },
  },
});
