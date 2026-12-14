/* Printing: fill the hidden #print-sheet, show only it while printing. */
import { reactive } from 'vue';

export const printState = reactive({ html: '' });

export function printHTML(html: string): void {
  printState.html = html;
  document.body.classList.add('printing');
  const cleanup = () => {
    document.body.classList.remove('printing');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    try { window.print(); } catch { /* cancelled */ }
    setTimeout(cleanup, 1500);
  }, 30);
}
