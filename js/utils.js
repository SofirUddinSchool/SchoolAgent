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
/* Question types — one place, used by bank filters, sorting, cards, the
   detail modal, the paper builder, the teacher editor and CSV export.
   `label` is what the UI shows; `section` is the human-readable section name
   used in data/questions.json (the extra variants carry the অতিরিক্ত prefix,
   which is kept separate through the question's `is_extra` flag).
   `order` fixes the pedagogical order: অতি সংক্ষিপ্ত → সংক্ষিপ্ত → রচনামূলক →
   ব্যবহারিক, with the অতিরিক্ত variant of each type right after it. */
const TYPE = {
  very_short: { label: 'অতি সংক্ষিপ্ত', short: 'অতি সংক্ষিপ্ত', marks: 1,  order: 1,
                section: 'অতি সংক্ষিপ্ত প্রশ্নোত্তর', extraSection: 'অতিরিক্ত অতি সংক্ষিপ্ত প্রশ্নোত্তর' },
  short:      { label: 'সংক্ষিপ্ত',     short: 'সংক্ষিপ্ত',     marks: 3,  order: 3,
                section: 'সংক্ষিপ্ত প্রশ্নোত্তর', extraSection: 'অতিরিক্ত সংক্ষিপ্ত প্রশ্নোত্তর' },
  broad:      { label: 'রচনামূলক',     short: 'রচনামূলক',     marks: 5,  order: 5,
                section: 'রচনামূলক প্রশ্নোত্তর', extraSection: 'অতিরিক্ত রচনামূলক প্রশ্নোত্তর' },
  practical:  { label: 'ব্যবহারিক (Practical)', short: 'ব্যবহারিক', marks: 10, order: 7,
                section: 'ব্যবহারিক (Practical)', extraSection: 'অতিরিক্ত ব্যবহারিক (Practical)' },
  mcq:        { label: 'নৈর্ব্যক্তিক (MCQ)', short: 'MCQ',    marks: 1, order: 9,
                section: 'নৈর্ব্যক্তিক প্রশ্নোত্তর', extraSection: 'অতিরিক্ত নৈর্ব্যক্তিক প্রশ্নোত্তর' },
};
/* sort weight: type order first, then base questions before the অতিরিক্ত ones */
const typeRank = q => (TYPE[q?.base_type]?.order ?? 99) + (q?.is_extra ? 1 : 0);
/* label with the অতিরিক্ত prefix when the row is an extra question */
const typeLabel = q => q ? `${q.is_extra ? 'অতিরিক্ত ' : ''}${TYPE[q.base_type]?.label || q.base_type || ''}`.trim() : '';
const typeShort = q => q ? `${q.is_extra ? 'অতিরিক্ত ' : ''}${TYPE[q.base_type]?.short || q.base_type || ''}`.trim() : '';
const GRADES = { again: { label: 'আবার', score: 0 }, good: { label: 'ভালো', score: 1 }, easy: { label: 'সহজ', score: 2 } };

/* Mekholi has no glyphs for box-drawing or arrow characters, so answer text
   from the bank would show tofu boxes. Swap the handful that appear in the data
   for plain ASCII; wrapped in <code> by answerHTML() so nothing else changes. */
const GLYPH_FIX = { '\u2500': '-', '\u2502': '|', '\u253c': '+', '\u251c': '+', '\u2514': '+',
                    '\u25c0': '<', '\u25b6': '>', '\u2794': '->', '\u27f6': '->', '\u2192': '->',
                    '\u2190': '<-', '\u2022': '-' };
function fixGlyphs(s) {
  return String(s ?? '').replace(/[\u2500-\u257f\u2190-\u21ff\u2794\u27f6\u25c0\u25b6\u2022]/g,
    m => GLYPH_FIX[m] ?? '-');
}
/* ------------------------------------------------------------------ answer HTML
   Answers in the bank are authored as HTML (<p>, <b>, <ul><li>, <table>…), so
   the reading views must render them as markup, not as escaped text. Doing that
   with innerHTML needs an allow-list: DOMParser gives us an inert document (no
   scripts run, no images load while parsing), and only known tags/attributes
   survive the walk. Anything else is dropped and `on*` handlers never make it.

   Plain-text answers (line breaks, `code`, ``` fences) still render correctly:
   text is escaped first, then the small amount of markup it may contain is
   re-applied. */
const ANSWER_TAGS = new Set(['p', 'br', 'hr', 'b', 'strong', 'i', 'em', 'u', 's', 'del', 'ins', 'mark',
  'small', 'sub', 'sup', 'code', 'pre', 'kbd', 'samp', 'span', 'div',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
  'blockquote', 'q', 'cite', 'abbr', 'figure', 'figcaption', 'img', 'a']);
/* attributes kept per tag; `style` is filtered separately */
const ANSWER_ATTRS = {
  '*': ['style', 'dir', 'lang', 'title', 'class'],
  table: ['border', 'cellpadding', 'cellspacing', 'width', 'align', 'summary'],
  td: ['colspan', 'rowspan', 'width', 'align', 'valign', 'nowrap'],
  th: ['colspan', 'rowspan', 'width', 'align', 'valign', 'scope', 'nowrap'],
  col: ['span', 'width'], colgroup: ['span', 'width'],
  ol: ['start', 'type', 'reversed'], ul: ['type'], li: ['value'],
  span: ['class'], div: ['class', 'align'], p: ['align'],
  img: ['src', 'alt', 'width', 'height', 'loading'],
  a: ['href', 'title'],
  figure: ['class'],
};
const ANSWER_STYLE_OK = /^(text-align|text-decoration|font-weight|font-style|padding|padding-(top|right|bottom|left)|margin|margin-(top|right|bottom|left)|border|border-(top|right|bottom|left|collapse|width|style|color)|background|background-color|color|width|height|max-width|min-width|min-height|vertical-align|white-space|line-height|font-size|font-family|list-style(-type)?|direction|text-indent|letter-spacing|float|display)$/i;

/* Keep only declarations on the allow-list; drop url(), expression() etc. */
function safeStyle(css) {
  return String(css || '').split(';').map(decl => {
    const i = decl.indexOf(':');
    if (i < 0) return '';
    const prop = decl.slice(0, i).trim().toLowerCase();
    const val = decl.slice(i + 1).trim();
    if (!prop || !val || !ANSWER_STYLE_OK.test(prop)) return '';
    if (/url\s*\(|expression\s*\(|javascript:|@import|<|>/i.test(val)) return '';
    return `${prop}: ${val}`;
  }).filter(Boolean).join('; ');
}

/* https-only image URLs (imgbb returns https://i.ibb.co/...) */
function safeImageUrl(raw) {
  const v = String(raw || '').trim();
  if (/^https:\/\/[^\s"']+$/i.test(v)) return v;
  if (/^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(v)) return v;
  return '';
}
/* links: http(s), mailto, tel or an in-page anchor */
function safeLinkUrl(raw) {
  const v = String(raw || '').trim();
  if (/^(https?:\/\/|mailto:|tel:|#)/i.test(v)) return v;
  return '';
}

/* Clean one parsed node into a DOM node we are happy to insert. */
function sanitizeAnswerNode(node, doc) {
  const walk = n => {
    if (n.nodeType === 3) return doc.createTextNode(n.nodeValue);          // text
    if (n.nodeType !== 1) return null;                                     // comments, etc.
    const tag = n.tagName.toLowerCase();
    if (!ANSWER_TAGS.has(tag)) {
      /* Unknown wrapper (font, center, section, …): keep its children. */
      const frag = doc.createDocumentFragment();
      [...n.childNodes].forEach(c => { const k = walk(c); if (k) frag.appendChild(k); });
      return frag;
    }
    const el = doc.createElement(tag);
    const allowed = new Set([...(ANSWER_ATTRS['*'] || []), ...(ANSWER_ATTRS[tag] || [])]);
    for (const attr of [...n.attributes]) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) continue;                                 // never
      if (!allowed.has(name)) continue;
      if (name === 'style') {
        const css = safeStyle(attr.value);
        if (css) el.setAttribute('style', css);
        continue;
      }
      /* images may only point at https (imgbb and friends); links only at
         http(s)/mailto/tel/# — nothing that can run as code. */
      if (name === 'src') {
        const url = safeImageUrl(attr.value);
        if (url) el.setAttribute('src', url);
        continue;
      }
      if (name === 'href') {
        const url = safeLinkUrl(attr.value);
        if (url) {
          el.setAttribute('href', url);
          el.setAttribute('target', '_blank');
          el.setAttribute('rel', 'noopener noreferrer');
        }
        continue;
      }
      el.setAttribute(name, attr.value);
    }
    /* an <img> whose src was rejected is not worth keeping; a link whose href
       was rejected keeps its text but loses the anchor */
    if (tag === 'img' && !el.getAttribute('src')) return doc.createTextNode('');
    if (tag === 'a' && !el.getAttribute('href')) {
      const frag = doc.createDocumentFragment();
      [...n.childNodes].forEach(c => { const k = walk(c); if (k) frag.appendChild(k); });
      return frag;
    }
    [...n.childNodes].forEach(c => { const k = walk(c); if (k) el.appendChild(k); });
    return el;
  };
  return walk(node);
}

/* Looks like markup worth parsing? (a bare `<` or an arrow does not count) */
const looksLikeHTML = s => /<\/?[a-zA-Z][a-zA-Z0-9]*(\s[^<>]*)?\/?>/.test(String(s || ''));

function renderAnswerHTML(text) {
  const src = String(text ?? '');
  if (!looksLikeHTML(src)) return answerTextHTML(src);
  const doc = new DOMParser().parseFromString(`<body>${fixGlyphs(src)}</body>`, 'text/html');
  const out = document.createElement('div');
  [...doc.body.childNodes].forEach(n => { const k = sanitizeAnswerNode(n, document); if (k) out.appendChild(k); });
  return out.innerHTML;
}

/* Plain-text answers: escaped, line breaks kept, `inline code` and ``` fences
   marked up, glyphs Mekholi cannot draw swapped for ASCII. */
function answerTextHTML(text) {
  const lines = fixGlyphs(text).replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/\s+$/, ''));
  const out = [];            // { html } for text runs, { block } for code blocks
  let fence = null, buf = [];
  const flushText = () => { if (buf.length) { out.push({ html: buf.join('<br>') }); buf = []; } };
  for (const line of lines) {
    if (/^```\s*[a-z0-9+#-]*\s*$/i.test(line.trim())) {
      if (fence === null) { flushText(); fence = []; }
      else { out.push({ block: `<pre><code>${esc(fence.join('\n'))}</code></pre>` }); fence = null; }
      continue;
    }
    if (fence !== null) fence.push(line);
    else buf.push(esc(line).replace(/`([^`\n]+)`/g, '<code>$1</code>'));
  }
  if (fence !== null && fence.length) out.push({ block: `<pre><code>${esc(fence.join('\n'))}</code></pre>` });
  flushText();
  return out.map(o => o.block || o.html).join('<br>')
    .replace(/^(<br>)+|(<br>)+$/g, '')
    .replace(/<br>(<pre>)/g, '$1')
    .replace(/(<\/pre>)<br>/g, '$1')
    .replace(/(<br>){3,}/g, '<br><br>');
}

/* Public entry point used by the detail modal, the practice card and the
   teacher previews: HTML in, safe HTML out. */
function answerHTML(text) { return renderAnswerHTML(text); }

/* Plain-text version for titles, CSV previews and <input> values. */
function answerText(text) {
  const src = String(text ?? '');
  if (!looksLikeHTML(src)) return src;
  const doc = new DOMParser().parseFromString(`<body>${fixGlyphs(src)}</body>`, 'text/html');
  /* block-ish elements get a line each so the text stays readable */
  doc.body.querySelectorAll('p, div, li, tr, h1, h2, h3, h4, h5, h6, br').forEach(el => {
    el.appendChild(doc.createTextNode('\n'));
  });
  doc.body.querySelectorAll('td, th').forEach(el => el.appendChild(doc.createTextNode(' ')));
  /* an image contributes its alt text (or nothing), never markup */
  doc.body.querySelectorAll('img').forEach(img => {
    img.replaceWith(doc.createTextNode(img.getAttribute('alt') ? `[${img.getAttribute('alt')}]` : ''));
  });
  return (doc.body.textContent || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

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
               qObj.section, TYPE[qObj.base_type]?.label, typeLabel(qObj),
               qObj.chapter_title, qObj.subject_name,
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
