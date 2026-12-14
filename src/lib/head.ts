/* Tiny document-head helper for the browser. The server uses the same
   functions during render to fill the <title> and meta description. */
import { onMounted, onBeforeUnmount, watch } from 'vue';

export function useHead(getSource: () => unknown, title: () => string, desc?: () => string): void {
  if (typeof document === 'undefined') return;
  const apply = () => {
    try {
      const t = title();
      if (t) document.title = t;
      if (desc) {
        let m = document.querySelector('meta[name="description"]');
        if (!m) { m = document.createElement('meta'); m.setAttribute('name', 'description'); document.head.appendChild(m); }
        const d = desc();
        if (d) m.setAttribute('content', d);
      }
    } catch { /* ignore */ }
  };
  onMounted(apply);
  watch(getSource, apply);
  onBeforeUnmount(() => { document.title = 'My School · Subject Question Intelligence'; });
}
