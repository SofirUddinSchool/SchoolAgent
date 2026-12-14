import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { effect, nextTick, stop } from 'vue';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="app"><div id="print-sheet"></div></div></body></html>', { url: 'https://school.test/builder' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const { confirmState, confirmDlg, answerConfirm, toasts, toast } = await server.ssrLoadModule('/src/lib/utils.ts');
  const { printHTML } = await server.ssrLoadModule('/src/lib/print.ts');
  let dialog = null;
  const dialogEffect = effect(() => { dialog = confirmState.current?.title ?? null; });
  const pending = confirmDlg('সব প্রশ্ন সরাবেন?', 'নিশ্চিত করুন');
  assert.equal(dialog, 'সব প্রশ্ন সরাবেন?', 'confirmation is reactive');
  answerConfirm(false);
  assert.equal(await pending, false);
  assert.equal(dialog, null);
  const accepted = confirmDlg('মুছুন', 'নিশ্চিত করুন');
  answerConfirm(true);
  assert.equal(await accepted, true);
  stop(dialogEffect);

  let message = '';
  const toastEffect = effect(() => { message = toasts.list.at(-1)?.msg ?? ''; });
  toast('আগে প্রশ্ন যোগ করুন', 'err');
  assert.equal(message, 'আগে প্রশ্ন যোগ করুন', 'validation toast is reactive');
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(toasts.list.at(-1)?.show, true, 'toast becomes visible');
  stop(toastEffect);

  let called = false;
  dom.window.print = () => {
    called = true;
    assert.match(dom.window.document.getElementById('print-sheet').innerHTML, /Test paper/);
    assert.equal(dom.window.document.body.classList.contains('printing'), true);
    dom.window.dispatchEvent(new dom.window.Event('afterprint'));
  };
  printHTML('<article>Test paper</article>');
  assert.equal(called, true, 'print opens directly from the click');
  assert.equal(dom.window.document.body.classList.contains('printing'), false, 'print cleanup runs');
  await nextTick();
  console.log('Builder confirmation, validation feedback and print control: OK');
} finally {
  await server.close();
  dom.window.close();
}
