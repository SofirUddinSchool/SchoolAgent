/* ==========================================================================
   Loading UX — a top progress bar for indeterminate work.
   ========================================================================== */
import { reactive } from 'vue';

export const loaderState = reactive({ value: 0, label: '', showLabel: false });

let pending = 0;
let trickle: ReturnType<typeof setInterval> | null = null;

function paint(v: number): void {
  loaderState.value = Math.max(0, Math.min(100, v));
  if (loaderState.value === 100 || loaderState.value === 0) {
    // keep the bar visible briefly at 100, then hide
  }
}

export const LOADER = {
  start(label = ''): () => void {
    pending++;
    if (pending === 1) {
      paint(8);
      loaderState.label = label;
      loaderState.showLabel = !!label;
      if (trickle) clearInterval(trickle);
      trickle = setInterval(() => { if (loaderState.value < 88) paint(loaderState.value + (88 - loaderState.value) * 0.12); }, 180);
    }
    let done = false;
    return () => {
      if (done) return;
      done = true;
      pending = Math.max(0, pending - 1);
      if (pending === 0) {
        if (trickle) { clearInterval(trickle); trickle = null; }
        paint(100);
        setTimeout(() => { paint(0); loaderState.showLabel = false; }, 240);
      }
    };
  },
  async track<T>(promise: Promise<T>, label?: string): Promise<T> {
    const done = LOADER.start(label);
    try { return await promise; } finally { done(); }
  },
  get busy(): boolean { return pending > 0; },
};
