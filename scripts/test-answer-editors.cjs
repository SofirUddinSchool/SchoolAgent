/* The three answer surfaces: edit dialog, quick-answer row, create form. */
/* The three answer boxes: edit dialog, quick-answer row, create-question form,
   plus the fallback when the editor bundle cannot load.
   Run: node scripts/test-answer-editors.cjs   (needs jsdom in the dev env) */
const fs = require('fs'), path = require('path');
let JSDOM, VirtualConsole;
try { ({ JSDOM, VirtualConsole } = require('jsdom')); }
catch { console.log('SKIP: jsdom is not installed (npm i jsdom)'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..');
const errs = []; const vc = new VirtualConsole();
vc.on('jsdomError', e => errs.push(e.message)); vc.on('error', (...a) => errs.push(a.join(' ')));
const rows = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/questions.json'), 'utf8'));
const bank = rows.map(q => ({ id: q.id, subject_id: q.trade_id, chapter_id: `${q.trade_id}-ch${q.chapter_num}`,
  chapter_num: q.chapter_num, section: q.section, base_type: q.base_type, is_extra: !!q.is_extra, q_no: q.q_no,
  question_bn: q.question, answer_bn: null, answer_en: null, alternatives: [], board_years: [], board_count: 0,
  importance_score: 0, importance_tier: 'normal', topic_tags: [], status: 'published' }));
const writes = [];
function client() {
  const b = () => { let st = {}; const o = {
    select() { return o; }, eq() { return o; }, order() { return o; }, limit() { return o; }, range() { return o; },
    not() { return o; }, or() { return o; }, is() { return o; }, in() { return o; }, match() { return o; },
    maybeSingle() { st.single = true; return o; },
    upsert(r) { writes.push(r); return o; }, update(r) { writes.push(r); return o; }, insert(r) { writes.push(r); return o; },
    then(res) { return Promise.resolve({ data: o.__rows || [], error: null, count: (o.__rows || []).length }).then(res); } };
    o.rows = r => { o.__rows = r; return o; }; return o; };
  return { from(t) { const o = b(); if (t === 'questions') o.__rows = bank.slice(0, 2); return o; }, rpc: async () => ({ data: [], error: null }),
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', email: 't@example.com' } } } }), onAuthStateChange() {} } };
}
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  .replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/g, '');
const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
  beforeParse(w) {
    w.supabase = { createClient: client };
    w.fetch = async url => String(url).startsWith('data/')
      ? { ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(ROOT, String(url)), 'utf8')) }
      : { ok: true, json: async () => ({}) };
    w.navigator.clipboard = { writeText: async () => {} };
    w.__vwOk = true;
  } });
const w = dom.window, d = w.document;
const inject = f => { const e = d.createElement('script'); e.textContent = fs.readFileSync(path.join(ROOT, f), 'utf8'); d.body.appendChild(e); };
['config.js','utils.js','icons.js','auth.js','loading.js','db.js','images.js','app.js','studio.js','auth-ui.js','editor.js','teacher.js','answers.js']
  .forEach(f => inject('js/' + f));
// serve the vendored editor for <script src> tags
const hAppend = d.head.appendChild.bind(d.head);
d.head.appendChild = el => {
  const out = hAppend(el);
  if (el.tagName === 'SCRIPT' && el.src && el.src.includes('visual-weaver')) {
    if (w.__vwOk) { try { w.eval(fs.readFileSync(path.join(ROOT, 'vendor/visual-weaver/visual-weaver.umd.js'), 'utf8')); } catch (e) { errs.push(e.message); } }
    setTimeout(() => el.onload && el.onload(), 0);
  }
  return out;
};
const log = []; const ok = (c, m) => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) process.exitCode = 1; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
w.eval(`window.__q = id => RICH_EDITOR.value(id); window.__n = () => RICH_EDITOR.mounted();`);

(async () => { try {
  d.dispatchEvent(new w.Event('DOMContentLoaded')); await sleep(1500);
  w.eval(`(()=>{ const bank = ${JSON.stringify(bank)};
     window.staffGate = () => true;   // bypass the sign-in gate; auth itself is out of scope here
     DB.store.questions = bank;
     DB.store.subjects = [...new Set(bank.map(b=>b.subject_id))].map(id=>({id,name_bn:id}));
     DB.store.chapters = []; })()`);

  /* the rows list needs its own view markup + subject list */
  w.eval(`T.q = { page:0, size:2, subject:'all', status:'all', answers:'all', search:'' }`);
  await w.eval(`renderQuestions()`); await sleep(900);
  ok(!!d.querySelector('#qm-list'), 'setup: questions view rendered');

  /* --- A. edit dialog --- */
  w.eval(`openQuestionEditor(${JSON.stringify(bank[0].id)})`);
  await sleep(400);
  await sleep(600);
  ok(!!d.querySelector('#e-abn-host .visual-weaver'), 'A: dialog mounts the rich editor on #e-abn-host');
  ok(d.querySelector('#e-abn').hidden, 'A: textarea kept as a hidden fallback');
  d.querySelector('#e-qbn').value = 'প্রশ্ন আছে?';
  w.eval(`RICH_EDITOR.get('e-abn-host') && RICH_EDITOR.get('e-abn-host').setValue('<p>উত্তর <b>গুরুত্বপূর্ণ</b></p><ul><li>এক</li></ul>')`);
  // save through the dialog's own button if present
  const saveBtn = d.querySelector('#e-save') || [...d.querySelectorAll('button')].find(b => /সংরক্ষণ/.test(b.textContent));
  if (saveBtn) saveBtn.click(); await sleep(400);
  const savedRow = writes.find(x => x && x.answer_bn && String(x.answer_bn).includes('গুরুত্বপূর্ণ'));
  ok(!!savedRow, `A: saved answer_bn is HTML → ${savedRow ? JSON.stringify(savedRow.answer_bn) : 'nothing written'}`);
  ok(!!savedRow && /<b>|<strong>/.test(savedRow.answer_bn), 'A: inline formatting survives the sanitiser');
  ok(!!savedRow && /<li>/.test(savedRow.answer_bn), 'A: list markup survives');

  /* --- B. quick-answer rows --- */
  writes.length = 0;
  w.eval(`T.q = { page:0, size:2, subject:'all', status:'all', answers:'all', search:'' }`);
  await w.eval(`loadQuestionPage()`); await sleep(900);
  const hosts = [...d.querySelectorAll('[id^="qa-host-"]')];
  ok(hosts.length >= 1, `B: quick-answer editors rendered (${hosts.length} rows shown)`);
  ok(hosts.some(h => h.querySelector('.visual-weaver')), 'B: at least one row has the editor mounted');
  const hid = d.querySelector('#qm-list textarea[hidden]');
  ok(!!hid, 'B: hidden textarea fallback stays in each row');
  // typing into an editor then saving should write sanitised HTML
  const hostId = hosts[0].id;
  w.eval(`RICH_EDITOR.get('${hostId}').setValue('<p>দ্রুত উত্তর</p><img src="https://i.ibb.co/abc/x.png" alt="চিত্র" onerror="alert(1)">')`);
  const quickSave = d.querySelector('[data-act="save-answer"]');
  if (quickSave) { quickSave.click(); await sleep(400); }
  const qw = writes.find(x => x && x.answer_bn && String(x.answer_bn).includes('দ্রুত উত্তর'));
  ok(!!qw, `B: quick answer saved as HTML → ${qw ? JSON.stringify(qw.answer_bn) : 'nothing written'}`);
  ok(!!qw && !/onerror/.test(qw.answer_bn) && /i\.ibb\.co/.test(qw.answer_bn), 'B: uploaded image kept, onerror stripped');

  /* list re-render must not leak editors */
  const before = w.__n();
  await w.eval(`loadQuestionPage()`); await sleep(900);
  const after = w.__n();
  ok(after <= before && after <= [...d.querySelectorAll('.visual-weaver')].length, `B: re-render destroys old editors (${before} → ${after})`);

  /* --- C. create-question form --- */
  writes.length = 0;
  w.eval(`renderCreate()`); await sleep(800);
  ok(!!d.querySelector('#c-ans-host .visual-weaver'), 'C: create form mounts the rich editor');
  ok(d.querySelector('#c-ans').hidden, 'C: create textarea is hidden but present');
  w.eval(`RICH_EDITOR.get('c-ans-host').setValue('<h3>উত্তর</h3><p>পয়েন্ট <i>এক</i></p>')`);
  d.querySelector('#c-qbn').value = 'নতুন প্রশ্ন?';
  d.querySelector('#c-save').click(); await sleep(600);
  const cw = writes.find(x => x && x.answer_bn && String(x.answer_bn).includes('পয়েন্ট'));
  ok(!!cw, `C: created question carries HTML answer → ${cw ? JSON.stringify(cw.answer_bn) : 'nothing written'}`);
  ok(!!cw && /<h3>/.test(cw.answer_bn), 'C: heading from the editor kept');

  /* --- D. fallback when the editor cannot load --- */
  {
    const vc2 = new VirtualConsole(); const e2 = [];
    vc2.on('jsdomError', x => e2.push(x.message));
    const d2 = new JSDOM('<!doctype html><html><head></head><body><div id="fb-host"></div><div id="toast"></div><textarea id="fb"></textarea></body></html>',
      { url: 'http://localhost/', runScripts: 'dangerously', virtualConsole: vc2 });
    const w2 = d2.window, d2d = w2.document;
    // every script tag for the vendored editor fails, as it would offline
    const orig2 = d2d.head.appendChild.bind(d2d.head);
    d2d.head.appendChild = el => {
      const out = orig2(el);
      if (el.tagName === 'SCRIPT' && el.src && el.src.includes('visual-weaver')) setTimeout(() => el.onerror && el.onerror(), 0);
      return out;
    };
    const inj = f => { const el = d2d.createElement('script'); el.textContent = fs.readFileSync(path.join(ROOT, f), 'utf8'); d2d.body.appendChild(el); };
    inj('js/config.js'); inj('js/utils.js'); inj('js/images.js');
    // minimal stand-ins for the app shell the editor touches
    (() => { const el = d2d.createElement('script'); el.textContent = `
      window.__toasts = [];
      function toast(msg, kind) { window.__toasts.push([msg, kind]); }
      window.window.toast = toast;`; d2d.body.appendChild(el); })();
    inj('js/editor.js');
    const gotD = await w2.eval(`mountAnswerEditor('fb-host', { value: '' })`);
    ok(gotD === null, `D: mountAnswerEditor returns null instead of hanging → ${gotD}`);
    ok(w2.__toasts.some(t => /এডিটর লোড হয়নি/.test(t[0])), `D: Bangla toast shown → ${JSON.stringify(w2.__toasts)}`);
    ok(w2.eval(`RICH_EDITOR.mounted()`) === 0, 'D: no half-mounted instance is tracked');
  }

  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs[0] : ''));
  console.log(log.join('\n'));
  const f = log.filter(l => l.startsWith('FAIL'));
  console.log(`\n${log.length - f.length}/${log.length} passed`);
} catch (e) { console.log('CRASH', e && e.stack || e); console.log(log.join('\n')); } })();
