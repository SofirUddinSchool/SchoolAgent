/* ==========================================================================
   Small helpers shared by every view.
   ========================================================================== */
import { reactive } from 'vue';
import type { BaseType, Question, Tier } from '@/types';

export const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
export const toBn = (n: unknown): string => String(n ?? '').replace(/\d/g, d => BN_DIGITS[+d]);
export const toEn = (s: unknown): string => String(s ?? '').replace(/[০-৯]/g, d => String(BN_DIGITS.indexOf(d)));

export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

/* Highlight search hits. Returns escaped HTML with <mark> around each term. */
export function highlight(text: unknown, q: string): string {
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

export const uid = (): string =>
  (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10));

export function debounce<F extends (...a: any[]) => void>(fn: F, ms = 180): F {
  let t: ReturnType<typeof setTimeout> | undefined;
  return ((...a: any[]) => {
    if (t) clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  }) as F;
}

export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
export const sum = (arr: number[]) => arr.reduce((a, b) => a + (b || 0), 0);

export function fmtDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function timeAgo(iso?: string | null): string {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'এখনই';
  if (s < 3600) return Math.floor(s / 60) + ' মিনিট আগে';
  if (s < 86400) return Math.floor(s / 3600) + ' ঘণ্টা আগে';
  return Math.floor(s / 86400) + ' দিন আগে';
}

/* ---------------------------------------------------------------- taxonomy */
export interface TypeMeta {
  label: string;
  short: string;
  marks: number;
  order: number;
  section: string;
  extraSection: string;
}

export const TIER: Record<string, { label: string; stars: number; cls: string }> = {
  top: { label: 'অতি গুরুত্বপূর্ণ', stars: 3, cls: 'tier-top' },
  high: { label: 'গুরুত্বপূর্ণ', stars: 2, cls: 'tier-high' },
  normal: { label: 'সাধারণ', stars: 1, cls: 'tier-normal' },
};

export const TYPE: Record<string, TypeMeta> = {
  very_short: {
    label: 'অতি সংক্ষিপ্ত', short: 'অতি সংক্ষিপ্ত', marks: 1, order: 1,
    section: 'অতি সংক্ষিপ্ত প্রশ্নোত্তর', extraSection: 'অতিরিক্ত অতি সংক্ষিপ্ত প্রশ্নোত্তর',
  },
  short: {
    label: 'সংক্ষিপ্ত', short: 'সংক্ষিপ্ত', marks: 3, order: 3,
    section: 'সংক্ষিপ্ত প্রশ্নোত্তর', extraSection: 'অতিরিক্ত সংক্ষিপ্ত প্রশ্নোত্তর',
  },
  broad: {
    label: 'রচনামূলক', short: 'রচনামূলক', marks: 5, order: 5,
    section: 'রচনামূলক প্রশ্নোত্তর', extraSection: 'অতিরিক্ত রচনামূলক প্রশ্নোত্তর',
  },
  practical: {
    label: 'ব্যবহারিক (Practical)', short: 'ব্যবহারিক', marks: 10, order: 7,
    section: 'ব্যবহারিক (Practical)', extraSection: 'অতিরিক্ত ব্যবহারিক (Practical)',
  },
  mcq: {
    label: 'নৈর্ব্যক্তিক (MCQ)', short: 'MCQ', marks: 1, order: 9,
    section: 'নৈর্ব্যক্তিক প্রশ্নোত্তর', extraSection: 'অতিরিক্ত নৈর্ব্যক্তিক প্রশ্নোত্তর',
  },
};

export const typeRank = (q?: Partial<Question> | null) =>
  (TYPE[q?.base_type as BaseType]?.order ?? 99) + (q?.is_extra ? 1 : 0);

export const typeLabel = (q?: Partial<Question> | null): string =>
  q ? `${q.is_extra ? 'অতিরিক্ত ' : ''}${TYPE[q.base_type || '']?.label || q.base_type || ''}`.trim() : '';

export const typeShort = (q?: Partial<Question> | null): string =>
  q ? `${q.is_extra ? 'অতিরিক্ত ' : ''}${TYPE[q.base_type || '']?.short || q.base_type || ''}`.trim() : '';

export const GRADES: Record<string, { label: string; score: number }> = {
  again: { label: 'আবার', score: 0 },
  good: { label: 'ভালো', score: 1 },
  easy: { label: 'সহজ', score: 2 },
};

/* --------------------------------------------------------------- glyph fix
   Mekholi has no glyphs for box-drawing or arrow characters, so answer text
   from the bank would show tofu boxes. Swap the handful that appear in the
   data for plain ASCII. */
const GLYPH_FIX: Record<string, string> = {
  '\u2500': '-', '\u2502': '|', '\u253c': '+', '\u251c': '+', '\u2514': '+',
  '\u25c0': '<', '\u25b6': '>', '\u2794': '->', '\u27f6': '->', '\u2192': '->',
  '\u2190': '<-', '\u2022': '-',
};
export function fixGlyphs(s: unknown): string {
  return String(s ?? '').replace(/[\u2500-\u257f\u2190-\u21ff\u2794\u27f6\u25c0\u25b6\u2022]/g, m => GLYPH_FIX[m] ?? '-');
}

/* --------------------------------------------------------------- answer HTML
   Answers are authored as HTML, so reading views render markup through an
   allow-list (DOMParser gives an inert document). Unknown tags are unwrapped,
   `on*` handlers never survive, images must be https (or base64 data URLs)
   and links http(s)/mailto/tel/#. */
const ANSWER_TAGS = new Set([
  'p', 'br', 'hr', 'b', 'strong', 'i', 'em', 'u', 's', 'del', 'ins', 'mark',
  'small', 'sub', 'sup', 'code', 'pre', 'kbd', 'samp', 'span', 'div',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
  'blockquote', 'q', 'cite', 'abbr', 'figure', 'figcaption', 'img', 'a',
]);
const ANSWER_ATTRS: Record<string, string[]> = {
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

export function safeStyle(css: string): string {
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

export function safeImageUrl(raw: string): string {
  const v = String(raw || '').trim();
  if (/^https:\/\/[^\s"']+$/i.test(v)) return v;
  if (/^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(v)) return v;
  return '';
}

export function safeLinkUrl(raw: string): string {
  const v = String(raw || '').trim();
  if (/^(https?:\/\/|mailto:|tel:|#)/i.test(v)) return v;
  return '';
}

function unwrapChildren(n: Node, doc: Document): DocumentFragment {
  const frag = doc.createDocumentFragment();
  [...n.childNodes].forEach(c => { const k = walk(c, doc); if (k) frag.appendChild(k); });
  return frag;
}

function walk(n: Node, doc: Document): Node | null {
  if (n.nodeType === 3) return doc.createTextNode(n.nodeValue || '');
  if (n.nodeType !== 1) return null;
  const src = n as Element;
  const tag = src.tagName.toLowerCase();
  if (!ANSWER_TAGS.has(tag)) return unwrapChildren(src, doc);
  const el = doc.createElement(tag);
  const allowed = new Set([...(ANSWER_ATTRS['*'] || []), ...(ANSWER_ATTRS[tag] || [])]);
  for (const attr of [...src.attributes]) {
    const name = attr.name.toLowerCase();
    if (name.startsWith('on')) continue;
    if (!allowed.has(name)) continue;
    if (name === 'style') {
      const css = safeStyle(attr.value);
      if (css) el.setAttribute('style', css);
      continue;
    }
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
  if (tag === 'img' && !el.getAttribute('src')) return doc.createTextNode('');
  if (tag === 'a' && !el.getAttribute('href')) return unwrapChildren(src, doc);
  [...src.childNodes].forEach(c => { const k = walk(c, doc); if (k) el.appendChild(k); });
  return el;
}

const looksLikeHTML = (s: unknown) => /<\/?[a-zA-Z][a-zA-Z0-9]*(\s[^<>]*)?\/?>/.test(String(s || ''));

/* Server-side DOM: the Vercel function registers a linkedom-backed DOM so the
   exact same allow-list sanitiser runs during SSR (answers are then part of
   the server-rendered HTML, not fetched afterwards). */
export interface AnswerDom {
  document: Document;
  parse: (html: string) => Element;
}
let answerDom: AnswerDom | null = null;
export function setAnswerDom(dom: AnswerDom | null): void { answerDom = dom; }

function parseAnswerBody(src: string): Element | null {
  const html = fixGlyphs(src);
  if (typeof document !== 'undefined') {
    return new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body;
  }
  return answerDom ? answerDom.parse(html) : null;
}

export function renderAnswerHTML(text: unknown): string {
  const src = String(text ?? '');
  if (!looksLikeHTML(src)) return answerTextHTML(src);
  const doc: Document | undefined = typeof document !== 'undefined' ? document : answerDom?.document;
  const body = parseAnswerBody(src);
  if (!doc || !body) return esc(src);
  const out = doc.createElement('div');
  [...body.childNodes].forEach(n => { const k = walk(n, doc); if (k) out.appendChild(k); });
  return out.innerHTML;
}

export function answerTextHTML(text: unknown): string {
  const lines = fixGlyphs(text).replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/\s+$/, ''));
  const out: { html?: string; block?: string }[] = [];
  let fence: string[] | null = null;
  let buf: string[] = [];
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

export function answerHTML(text: unknown): string { return renderAnswerHTML(text); }

/* Plain-text version for titles, excerpts, CSV previews and <input> values. */
export function answerText(text: unknown): string {
  const src = String(text ?? '');
  if (!looksLikeHTML(src)) return src;
  const doc = new DOMParser().parseFromString(`<body>${fixGlyphs(src)}</body>`, 'text/html');
  doc.body.querySelectorAll('p, div, li, tr, h1, h2, h3, h4, h5, h6, br').forEach(el => {
    el.appendChild(doc.createTextNode('\n'));
  });
  doc.body.querySelectorAll('td, th').forEach(el => el.appendChild(doc.createTextNode(' ')));
  doc.body.querySelectorAll('img').forEach(img => {
    img.replaceWith(doc.createTextNode(img.getAttribute('alt') ? `[${img.getAttribute('alt')}]` : ''));
  });
  return (doc.body.textContent || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/* Expand a Bangla/English query into search terms (handles ১↔1, etc.) */
export function searchTerms(q: string): string[] {
  const raw = String(q || '').trim().toLowerCase();
  if (!raw) return [];
  const terms = new Set<string>([raw]);
  terms.add(toEn(raw)); terms.add(toBn(raw));
  raw.split(/\s+/).forEach(w => { if (w.length > 1) { terms.add(w); terms.add(toEn(w)); terms.add(toBn(w)); } });
  return [...terms].filter(Boolean);
}

export function matchesSearch(qObj: Question, terms: string[]): boolean {
  if (!terms.length) return true;
  const hay = [
    qObj.question_bn, qObj.question_en, qObj.answer_bn, qObj.answer_en,
    qObj.section, TYPE[qObj.base_type]?.label, typeLabel(qObj),
    qObj.chapter_title, qObj.subject_name,
    ...(qObj.topic_tags || []),
    ...(qObj.alternatives || []).map(a => a.text),
  ].join(' ').toLowerCase();
  return terms.some(t => hay.includes(t));
}

/* Copy / download helpers */
export async function copyText(text: string, label = 'কপি হয়েছে'): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(label, 'ok');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast(label, 'ok');
  }
}

export function download(name: string, content: string, type = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------------------------------------------------------------- toasts
   A tiny reactive store so <ToastHost /> never needs DOM plumbing. */
export type ToastKind = 'info' | 'ok' | 'err';
export interface ToastItem { id: number; msg: string; kind: ToastKind; show: boolean }
let toastSeq = 0;
export const toasts = reactive({ list: [] as ToastItem[] });

export function toast(msg: string, kind: ToastKind = 'info'): void {
  const id = ++toastSeq;
  const item = reactive<ToastItem>({ id, msg, kind, show: false });
  toasts.list.push(item);
  setTimeout(() => { item.show = true; }, 16);
  setTimeout(() => {
    item.show = false;
    setTimeout(() => {
      const i = toasts.list.findIndex(t => t.id === id);
      if (i >= 0) toasts.list.splice(i, 1);
    }, 300);
  }, 2600);
}

/* ---------------------------------------------------------------- confirm
   Promise-based confirm dialog rendered by <ConfirmHost />. */
export interface ConfirmReq { title: string; body: string; okLabel: string; resolve: (v: boolean) => void }
export const confirmState = reactive<{ current: ConfirmReq | null }>({ current: null });

export function confirmDlg(title: string, body: string, okLabel = 'হ্যাঁ'): Promise<boolean> {
  return new Promise(res => {
    if (confirmState.current) confirmState.current.resolve(false);
    confirmState.current = { title, body, okLabel, resolve: res };
  });
}

export function answerConfirm(v: boolean): void {
  const cur = confirmState.current;
  confirmState.current = null;
  if (cur) cur.resolve(v);
}
