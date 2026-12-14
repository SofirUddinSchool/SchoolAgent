/* Printing: populate the print sheet before opening the browser print dialog. */
import { reactive } from 'vue';
import { toast } from '@/lib/utils';

export const printState = reactive({ html: '' });

export function printHTML(html: string): void {
  const sheet = document.getElementById('print-sheet');
  if (!sheet) { toast('প্রিন্ট প্রস্তুত করা যায়নি। পৃষ্ঠাটি আবার লোড করুন।', 'err'); return; }

  // Vue's DOM update is asynchronous. Set the sheet immediately so the print
  // dialog can be opened in the original click gesture (important on mobile).
  printState.html = html;
  sheet.innerHTML = html;
  document.body.classList.add('printing');
  let fallback: ReturnType<typeof setTimeout> | undefined;
  const cleanup = () => {
    document.body.classList.remove('printing');
    window.removeEventListener('afterprint', cleanup);
    if (fallback) clearTimeout(fallback);
  };
  window.addEventListener('afterprint', cleanup);
  // Some browsers do not send afterprint on cancellation.
  fallback = setTimeout(cleanup, 60_000);
  try { window.print(); }
  catch {
    cleanup();
    toast('প্রিন্ট ডায়ালগ খোলা যায়নি। ব্রাউজারের প্রিন্ট অনুমতি দেখুন।', 'err');
  }
}
