/* Browser entry: hydrates the server-rendered HTML, then takes over. */
import { createSSRApp } from 'vue';
import App from './App.vue';
import { createAppRouter } from './router';
import { ui, lsGet } from '@/lib/state';
import { restoreSnapshot } from '@/lib/ssr-state';
import './styles/main.css';

declare global {
  interface Window { __MS_STATE__?: any }
}

/* Restore the state the server rendered with, so hydration matches exactly. */
if (window.__MS_STATE__) restoreSnapshot(window.__MS_STATE__);

const router = createAppRouter();
const app = createSSRApp(App);
app.use(router);

router.isReady().then(() => {
  app.mount('#app');
  /* Preferences that only exist in this browser are applied after hydration. */
  const theme = lsGet('ms_theme');
  if (theme === 'dark' || theme === 'light') ui.theme = theme;
  const bn = lsGet('ms_bn');
  if (bn === '1' || bn === '0') ui.bnNums = bn !== '0';
});

/* PWA: register the offline shell worker in production only. */
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* offline shell optional */ });
  });
}
