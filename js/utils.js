/* Small helpers shared by every view. */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const BN_DIGITS = ['০','১','২','৩','৪','৫','৬','৭','৮','৯'];
const toBn = n => String(n ?? '').replace(/\d/g, d => BN_DIGITS[+d]);
const toEn = s => String(s ?? '').replace(/[০-৯]/g, d => BN_DIGITS.indexOf(d));

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function highlight(text, q) {
  if (!q) return esc(text);
  const t = esc(text);
  const terms = String(q).trim().split(/\s+/).filter(Boolean).map(esc);
  let out = t;
  for (const term of terms) {
    if (term.length < 2) continue;
    out = out.replace(new RegExp('(' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'), '<mark>$1</mark>');
  }
  return out;
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10));
const debounce = (fn, ms = 180) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const sum = arr => arr.reduce((a, b) => a + (b || 0), 0);

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' });
}
function timeAgo(iso) {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'এখনই';
  if (s < 3600) return Math.floor(s / 60) + ' মিনিট আগে';
  if (s < 86400) return Math.floor(s / 3600) + ' ঘণ্টা আগে';
  return Math.floor(s / 86400) + ' দিন আগে';
}

/* Importance tier → label / stars */
const TIER = {
  top:    { label: 'অতি গুরুত্বপূর্ণ', stars: 3, cls: 'tier-top' },
  high:   { label: 'গুরুত্বপূর্ণ',     stars: 2, cls: 'tier-high' },
  normal: { label: 'সাধারণ',          stars: 1, cls: 'tier-normal' },
};
const TYPE = {
  very_short: { label: 'অতি সংক্ষিপ্ত', short: 'অতি সংক্ষিপ্ত', marks: 1 },
  short:      { label: 'সংক্ষিপ্ত',     short: 'সংক্ষিপ্ত',     marks: 3 },
  broad:      { label: 'রচনামূলক',     short: 'রচনামূলক',     marks: 5 },
  practical:  { label: 'ব্যবহারিক',    short: 'ব্যবহারিক',    marks: 10 },
  mcq:        { label: 'নৈর্ব্যক্তিক (MCQ)', short: 'MCQ',    marks: 1 },
};
const GRADES = { again: { label: 'আবার', score: 0 }, good: { label: 'ভালো', score: 1 }, easy: { label: 'সহজ', score: 2 } };

/* Expand a Bangla/English query into search terms (handles ১↔1, etc.) */
function searchTerms(q) {
  const raw = String(q || '').trim().toLowerCase();
  if (!raw) return [];
  const terms = new Set([raw]);
  terms.add(toEn(raw)); terms.add(toBn(raw));
  raw.split(/\s+/).forEach(w => { if (w.length > 1) { terms.add(w); terms.add(toEn(w)); terms.add(toBn(w)); } });
  return [...terms].filter(Boolean);
}
function matchesSearch(qObj, terms) {
  if (!terms.length) return true;
  const hay = [qObj.question_bn, qObj.question_en, qObj.answer_bn, qObj.answer_en,
               qObj.section, qObj.chapter_title, qObj.subject_name,
               ...(qObj.topic_tags || []),
               ...(qObj.alternatives || []).map(a => a.text)].join(' ').toLowerCase();
  return terms.some(t => hay.includes(t));
}

/* Copy helpers */
async function copyText(text, label = 'কপি হয়েছে') {
  try { await navigator.clipboard.writeText(text); toast(label, 'ok'); }
  catch { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast(label, 'ok'); }
}
function download(name, content, type = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function toast(msg, kind = 'info') {
  const box = $('#toast-box'); if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast toast-' + kind; el.textContent = msg;
  box.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 2600);
}
function confirmDlg(title, body, okLabel = 'হ্যাঁ') {
  return new Promise(res => {
    const m = $('#modal-root');
    m.innerHTML = `<div class="overlay" data-close><div class="dialog" role="dialog">
      <h3>${esc(title)}</h3><p class="muted">${esc(body)}</p>
      <div class="row-end"><button class="btn ghost" data-no>বাতিল</button><button class="btn danger" data-yes>${esc(okLabel)}</button></div>
    </div></div>`;
    const done = v => { m.innerHTML = ''; res(v); };
    m.querySelector('[data-no]').onclick = () => done(false);
    m.querySelector('[data-yes]').onclick = () => done(true);
    m.querySelector('[data-close]').onclick = e => { if (e.target === e.currentTarget) done(false); };
  });
}
