/* imgbb upload + rich editor wiring (no network: fetch is mocked). */
/* The rich-text answer editor + imgbb uploads.
   Run: node scripts/test-rich-answers.cjs   (needs jsdom in the dev env) */
const fs = require('fs'), path = require('path');
let JSDOM, VirtualConsole;
try { ({ JSDOM, VirtualConsole } = require('jsdom')); }
catch { console.log('SKIP: jsdom is not installed (npm i jsdom)'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..');
const errs = []; const vc = new VirtualConsole();
vc.on('jsdomError', e => errs.push(e.message));
vc.on('error', (...a) => errs.push(a.join(' ')));

const rows = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/questions.json'), 'utf8'));
const bank = rows.map(q => ({ id: q.id, subject_id: q.trade_id, chapter_id: `${q.trade_id}-ch${q.chapter_num}`,
  chapter_num: q.chapter_num, section: q.section, base_type: q.base_type, is_extra: !!q.is_extra, q_no: q.q_no,
  question_bn: q.question, answer_bn: null, answer_en: null, alternatives: [], board_years: [], board_count: 0,
  importance_score: 0, importance_tier: 'normal', topic_tags: [], status: 'published' }));

let fetchCalls = [];
const cw = { vwInject: false };
let imgbbReply = null;
function client() {
  const b0 = () => { const st = { eqs: {}, single: false }; const b = {
    select() { return b; }, eq(c, v) { st.eqs[c] = v; return b; }, order() { return b; }, limit() { return b; },
    range() { return b; }, not() { return b; }, or() { return b; }, is() { return b; }, in() { return b; },
    upsert() { return b; }, insert() { return b; }, update() { return b; }, delete() { return b; }, match() { return b; },
    maybeSingle() { st.single = true; return b; },
    then(r) { const out = ['questions', 'profiles'].includes(arguments.length) ? [] : []; return Promise.resolve({ data: [], error: null, count: 0 }).then(r); } };
    return b; };
  return { from() { return b0(); }, rpc: async () => ({ data: [{ updated: 0, skipped: 0, not_found: 0 }], error: null }),
    auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange() {} } };
}

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  .replace(/<script[^>]*src="https:[^"]*"[^>]*><\/script>/g, '')
  .replace(/<script[^>]*src="js\/[^"]*"[^>]*><\/script>/g, '');
const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
  beforeParse(w) {
    w.supabase = { createClient: client };
    w.fetch = async (url, opts) => {
      if (String(url).startsWith('data/')) return { ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(ROOT, String(url)), 'utf8')) };
      if (String(url).includes('imgbb')) {
        fetchCalls.push({ url: String(url), opts });
        return imgbbReply();
      }
      if (String(url).includes('visual-weaver.umd.js')) {
        // the bundle comes in through an <i>script[/i] tag; jsdom does not run
        // script src, so serve the file and let onload fire via w.VisualWeaver
        if (cw.vwInject) { w.eval(fs.readFileSync(path.join(ROOT, 'vendor/visual-weaver/visual-weaver.umd.js'), 'utf8')); }
        return { ok: true, text: async () => '/* injected */' };
      }
      return { ok: true, json: async () => ({}) };
    };
    w.__cw = cw;
    w.navigator.clipboard = { writeText: async () => {} };
    w.URL.createObjectURL = () => 'blob:x';
    // jsdom cannot decode images: pretend the bitmap is a big photo so prepare()
    // exercises the canvas path, and give the canvas a toBlob
    w.createImageBitmap = async () => ({ width: 3200, height: 2400, close() {} });
    w.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {} });
    w.HTMLCanvasElement.prototype.toBlob = cb => cb(new w.Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }));
    w.URL.revokeObjectURL = () => {};
  } });
const w = dom.window, d = w.document;
const inject = f => { const e = d.createElement('script'); e.textContent = fs.readFileSync(path.join(ROOT, f), 'utf8'); d.body.appendChild(e); };
['config.js','utils.js','icons.js','auth.js','loading.js','db.js','images.js','app.js','studio.js','auth-ui.js','editor.js','teacher.js','answers.js']
  .forEach(f => inject('js/' + f));
const log = []; const ok = (c, m) => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) process.exitCode = 1; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => { try {
  d.dispatchEvent(new w.Event('DOMContentLoaded')); await sleep(1400);

  /* ---- 1. response parsing ---- */
  // top-level `const` in a classic script lives in the global lexical scope, so
  // reach the modules through w.eval and park the promise-returning ones on window
  w.eval(`window.__p = parseImgbbResponse;
          window.__up = f => IMAGE_HOST.upload(f);
          window.__answerHTML = h => answerHTML(h);
          window.__value = id => RICH_EDITOR.value(id);
          window.__mountCount = () => RICH_EDITOR.mounted();`);
  const parse = async obj => JSON.parse(w.eval(`JSON.stringify(window.__p(${JSON.stringify(obj)}))`));
  let r = await parse({ success: true, status: 200, data: { id: 'abc', url: 'https://i.ibb.co/abc/x.png',
    display_url: 'https://i.ibb.co/abc/x.png', thumb: { url: 'https://i.ibb.co/abc/x.th.png' }, delete_url: 'https://ibb.co/abc', title: 'x', size: 1234 } });
  ok(r.ok && r.data.url === 'https://i.ibb.co/abc/x.png', `success parsed → ${r.ok && r.data.url}`);
  ok(r.data.thumb.includes('.th.') && r.data.delete_url.includes('ibb.co'), 'thumb + delete_url captured');
  r = await parse({ success: false, status: 400, error: { message: 'Invalid API key', code: 100 } });
  ok(!r.ok && r.error === 'Invalid API key', `error message surfaced → ${r.error}`);
  r = await parse({ success: true, data: {} });
  ok(!r.ok, 'success without a URL is a failure');
  r = await parse(null);
  ok(!r.ok, 'null payload is a failure');
  r = await parse({ success: true, data: { image: { url: 'https://i.ibb.co/y/z.jpg' } } });
  ok(r.ok && r.data.url.endsWith('z.jpg'), 'nested image.url accepted');

  /* ---- 2. upload() posts the key + file, returns the URL ---- */
  imgbbReply = () => ({ ok: true, json: async () => ({ success: true, data: { url: 'https://i.ibb.co/abc/x.png', thumb: { url: 'https://i.ibb.co/abc/x.th.png' } } }) });
  fetchCalls = [];
  const file = new w.File([new Uint8Array([137, 80, 78, 71])], 'photo.png', { type: 'image/png' });
  w.__f2 = file;
  const res2 = await w.__up(file);
  ok(res2 && res2.url === 'https://i.ibb.co/abc/x.png', `upload returns the hosted URL → ${res2 && res2.url}`);
  ok(fetchCalls.length === 1, 'exactly one request to imgbb');
  ok(fetchCalls[0].url.includes('key=' + w.APP_CONFIG.imgbbKey), 'key sent in the query string');
  ok(fetchCalls[0].url.startsWith('https://api.imgbb.com/1/upload'), `endpoint is imgbb → ${fetchCalls[0].url.split('?')[0]}`);
  ok(fetchCalls[0].opts.method === 'POST' && fetchCalls[0].opts.body instanceof w.FormData, 'POST multipart body');

  /* ---- 3. failures are reported, not swallowed ---- */
  imgbbReply = () => ({ ok: false, status: 400, json: async () => ({ success: false, error: { message: 'Invalid API key' } }) });
  let err = null;
  try { await w.__up(file); } catch (e) { err = e.message; }
  ok(err === 'Invalid API key', `API error surfaces → ${err}`);
  imgbbReply = () => { throw new TypeError('Failed to fetch'); };
  err = null;
  try { await w.__up(file); } catch (e) { err = e.message; }
  ok(/পৌঁছানো যায়নি/.test(err || ''), `network error is a clear Bangla message → ${err}`);
  const big = new w.File([new Uint8Array(6 * 1024 * 1024)], 'big.png', { type: 'image/png' });
  err = null;
  try { await w.__up(big); } catch (e) { err = e.message; }
  ok(/MB/.test(err || ''), `oversized file refused → ${err}`);

  /* ---- 4. the editor mounts and produces HTML ---- */
  d.body.insertAdjacentHTML('beforeend', '<div id="t-host"></div>');
  // jsdom never fetches an external <script src>; serve the vendored bundle instead
  const hAppend = d.head.appendChild.bind(d.head);
  d.head.appendChild = el => {
    const out = hAppend(el);
    if (el.tagName === 'SCRIPT' && el.src && el.src.includes('visual-weaver')) {
      try { w.eval(fs.readFileSync(path.join(ROOT, 'vendor/visual-weaver/visual-weaver.umd.js'), 'utf8')); } catch (e) { if (el.onerror) el.onerror(e); }
      setTimeout(() => el.onload && el.onload(), 0);
    }
    return out;
  };
  const mounted = await w.eval(`(async()=>{ try { await RICH_EDITOR.mount('t-host', { value: '<p>পুরোনো <b>উত্তর</b></p>', height: 200 }); return true; } catch(e) { return String(e) } })()`);
  ok(mounted === true, `editor mounts → ${mounted}`);
  await sleep(200);
  const host = d.querySelector('#t-host');
  ok(!!host.querySelector('.visual-weaver'), 'Visual Weaver DOM created');
  ok(!!host.querySelector('.visual-weaver-editable'), 'editable area present');
  ok(host.querySelector('.visual-weaver-editable').innerHTML.includes('<b>উত্তর</b>'), 'initial value loaded');
  ok(w.__mountCount() === 1, 'instance tracked');

  /* value() returns cleaned HTML */
  w.eval(`RICH_EDITOR.get('t-host').setValue('<p>নতুন <b>লেখা</b></p><script>alert(1)</script>')`);
  const val = w.__value('t-host');
  ok(/নতুন/.test(val), `editor value read → ${val.slice(0, 60)}`);
  ok(w.__answerHTML(w.__value('t-host')).indexOf('<script') === -1, 'script stripped on save');

  /* empty editor counts as empty */
  w.eval(`RICH_EDITOR.get('t-host').setValue('<p><br></p>')`);
  ok(w.__value('t-host') === '', 'an empty paragraph is treated as empty');

  /* an upload failure inside the image modal: Bangla toast, editor survives */
  w.eval(`window.__toasts = []; window.toast = (m, kind) => window.__toasts.push([m, kind]);`);
  imgbbReply = () => ({ ok: false, status: 400, json: async () => ({ success: false, error: { message: 'Invalid API key' } }) });
  let modalErr = null;
  try { await w.eval(`RICH_EDITOR.get('t-host').options.onImageUpload(window.__f2)`); }
  catch (e) { modalErr = String(e && e.message); }
  ok(/Invalid API key/.test(modalErr || ''), `image modal upload rejects with the API reason → ${modalErr}`);
  ok(w.__toasts.some(t => t[1] === 'err' && /^ছবি আপলোড ব্যর্থ — /.test(t[0]) && /Invalid API key/.test(t[0])), `teacher sees a Bangla error toast → ${JSON.stringify(w.__toasts)}`);
  w.eval(`RICH_EDITOR.get('t-host').setValue('<p>এখনও কাজ করছে</p>')`);
  ok(/এখনও কাজ করছে/.test(w.__value('t-host')), 'editor keeps working after a failed upload');

  /* destroy cleans up */
  w.eval(`RICH_EDITOR.destroy('t-host')`);
  ok(w.__mountCount() === 0 && !d.querySelector('#t-host .visual-weaver'), 'destroy removes the editor');

  /* ---- 5. images survive the reading sanitizer ---- */
  const clean = w.__answerHTML('<p>দেখুন</p><img src="https://i.ibb.co/abc/x.png" alt="ছবি"><img src="javascript:alert(1)"><img src="http://insecure/x.png">');
  ok(/<img src="https:\/\/i\.ibb\.co\/abc\/x\.png" alt="ছবি">/.test(clean), `https image kept → ${clean}`);
  ok(!/javascript:/.test(clean), 'javascript: image src dropped');
  ok(!/http:\/\/insecure/.test(clean), 'plain-http image dropped');
  ok((clean.match(/<img/g) || []).length === 1, 'only the safe image remains');

  /* links from the editor become safe external links */
  const link = w.__answerHTML('<a href="https://example.com">লিংক</a><a href="javascript:alert(1)">খারাপ</a>');
  ok(/href="https:\/\/example.com"/.test(link) && /rel="noopener noreferrer"/.test(link), 'https link kept + rel set');
  ok(!/javascript:/.test(link), 'javascript: link dropped');

  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs[0] : ''));
  console.log(log.join('\n'));
  const f = log.filter(l => l.startsWith('FAIL'));
  console.log(`\n${log.length - f.length}/${log.length} passed`);
} catch (e) { console.log('CRASH', e && e.stack || e); console.log(log.join('\n')); } })();
