<script setup lang="ts">
import { computed, ref } from 'vue';
import { ui, num } from '@/lib/state';
import { sb } from '@/lib/supabase';
import { AUTH } from '@/lib/auth';
import { DB } from '@/lib/db';
import { LOADER } from '@/lib/loading';
import { TYPE, answerText, download, toast } from '@/lib/utils';
import { emitOpenAuth } from '@/lib/auth-ui';
import { useRouter } from 'vue-router';

const router = useRouter();
const go = (name: string): void => { void router.push({ name }); };

const gate = computed(() => (!AUTH.isSignedIn() ? 'signin' : !AUTH.isAdmin() ? 'admin' : ''));

/* ---------------- parsing (RFC-4180-ish CSV, JSON variants) ---------------- */
function parseCSV(text: string): any[] {
  let src = String(text).replace(/^\uFEFF/, '');
  if (!src.trim()) return [];
  const firstLine = src.slice(0, src.indexOf('\n') === -1 ? src.length : src.indexOf('\n'));
  const counts: Record<string, number> = { ',': (firstLine.match(/,/g) || []).length, ';': (firstLine.match(/;/g) || []).length, '\t': (firstLine.match(/\t/g) || []).length };
  const delim = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][1] > 0
    ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] : ',';
  const records: string[][] = [];
  let field = '', row: string[] = [], inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += ch;
      continue;
    }
    if (ch === '"') { inQuotes = true; continue; }
    if (ch === delim) { row.push(field); field = ''; continue; }
    if (ch === '\r') continue;
    if (ch === '\n') { row.push(field); records.push(row); row = []; field = ''; continue; }
    field += ch;
  }
  if (field.length || row.length) { row.push(field); records.push(row); }
  const clean = records.filter(r => r.some(c => String(c).trim() !== ''));
  if (clean.length < 2) return [];
  const header = clean[0].map(h => String(h).trim());
  return clean.slice(1).map(cells => {
    const o: Record<string, string> = {};
    header.forEach((h, i) => { o[h] = cells[i] === undefined ? '' : String(cells[i]).trim(); });
    return o;
  });
}
function parseAnswersJSON(text: string): any[] {
  const raw = JSON.parse(text);
  if (Array.isArray(raw)) return raw;
  if (raw && Array.isArray(raw.answers)) return raw.answers;
  if (raw && Array.isArray(raw.questions)) return raw.questions;
  if (raw && typeof raw === 'object') {
    return Object.entries(raw).map(([id, v]) => (typeof v === 'string' ? { id, answer_bn: v } : { id, ...(v as any || {}) }));
  }
  throw new Error('JSON ফরম্যাট বোঝা যায়নি');
}
const COL = {
  id: ['id', 'question_id', 'questionid', 'qid', 'প্রশ্ন আইডি'],
  q_no: ['q_no', 'qno', 'no', 'number', 'ক্রম', 'নম্বর', 'sl', 'sl_no', 'serial'],
  answer_bn: ['answer_bn', 'answer', 'উত্তর', 'answer_bangla', 'bangla_answer', 'ans'],
  answer_en: ['answer_en', 'english_answer', 'answer_english', 'ans_en'],
  question_bn: ['question_bn', 'question', 'প্রশ্ন', 'question_bangla'],
  question_type: ['question_type', 'base_type', 'type', 'প্রশ্নের ধরন', 'ধরন'],
  subject_id: ['subject_id', 'subject', 'বিষয়', 'trade_id'],
  chapter_id: ['chapter_id', 'chapter', 'অধ্যায়', 'chapter_num'],
};
function pickCol(obj: Record<string, any>, keys: string[]): string {
  for (const k of keys) {
    const hit = Object.keys(obj).find(h => h.toLowerCase().trim() === k);
    if (hit !== undefined && String(obj[hit]).trim() !== '') return String(obj[hit]).trim();
  }
  return '';
}
function answerTypeFilter(value: string): ((q: any) => boolean) | null | false {
  const raw = String(value || '').trim().toLocaleLowerCase();
  if (!raw) return null;
  const normal = raw.replace(/\s+/g, ' ');
  for (const [key, meta] of Object.entries(TYPE)) {
    const names = [key, meta.label, meta.short, meta.section].filter(Boolean).map(x => String(x).toLocaleLowerCase());
    if (names.includes(normal)) return (q: any) => q.base_type === key;
    const extraNames = [`extra:${key}`, `অতিরিক্ত ${meta.label}`, `অতিরিক্ত ${meta.short}`, meta.extraSection]
      .filter(Boolean).map(x => String(x).toLocaleLowerCase());
    if (extraNames.includes(normal)) return (q: any) => q.base_type === key && q.is_extra;
  }
  return false;
}

/* ---------------- matching ---------------- */
const MODES: Record<string, { label: string; hint: string }> = {
  empty: { label: 'শুধু খালি উত্তর পূরণ করুন', hint: 'যেসব প্রশ্নে আগে থেকেই উত্তর আছে সেগুলো বদলাবে না' },
  all: { label: 'সব উত্তর প্রতিস্থাপন করুন', hint: 'ফাইলের প্রতিটি উত্তর দিয়ে আগের উত্তরগুলো বদলে যাবে' },
  pick: { label: 'বেছে নেওয়া উত্তর প্রতিস্থাপন করুন', hint: 'টেবিলে যে সারিগুলো টিক দেবেন, শুধু সেগুলো বদলাবে' },
};
const STATE: Record<string, { label: string; cls: string }> = {
  ready: { label: 'প্রস্তুত', cls: 'green' },
  replace: { label: 'প্রতিস্থাপন হবে', cls: 'gold' },
  exists: { label: 'আগে থেকেই উত্তর আছে', cls: 'gray' },
  not_found: { label: 'প্রশ্ন পাওয়া যায়নি', cls: 'gold' },
  unknown: { label: 'প্রশ্ন শনাক্ত করা যায়নি', cls: 'gold' },
  no_answer: { label: 'উত্তরে কিছু নেই', cls: 'gold' },
  type_bad: { label: 'প্রশ্নের ধরন বোঝা যায়নি', cls: 'gold' },
  type_mismatch: { label: 'প্রশ্নের ধরন মিলছে না', cls: 'gold' },
  ambiguous: { label: 'একাধিক প্রশ্ন মিলে গেছে — id দিন', cls: 'gold' },
};

const mode = ref<'empty' | 'all' | 'pick'>('empty');
const matched = ref<any[]>([]);
const fileName = ref('');
const parseErr = ref('');
const busy = ref(false);
const progress = ref({ done: 0, total: 0 });
const result = ref<any>(null);
const pasted = ref('');

function matchRows(rows: any[], m: typeof mode.value) {
  const questions = ui.questions;
  const byId = new Map(questions.map(q => [String(q.id), q]));
  const textKey = (v: any) => String(v || '').trim();
  matched.value = rows.map((r, i) => {
    const id = pickCol(r, COL.id);
    const answer_bn = pickCol(r, COL.answer_bn);
    const answer_en = pickCol(r, COL.answer_en);
    const typeValue = pickCol(r, COL.question_type);
    const typeFilter = answerTypeFilter(typeValue);
    let q: any = null; let state = '';
    if (typeValue && !typeFilter) state = 'type_bad';
    else if (id) {
      q = byId.get(id) || null;
      if (!q) state = 'not_found';
      else if (typeFilter && !typeFilter(q)) state = 'type_mismatch';
    } else {
      let cands = typeFilter ? questions.filter(typeFilter) : questions.slice();
      const subjV = pickCol(r, COL.subject_id);
      const chapter = pickCol(r, COL.chapter_id);
      const no = pickCol(r, COL.q_no);
      if (subjV) {
        const sid = ui.subjects.find(s => s.id === subjV || s.name_bn === subjV || s.name_en === subjV)?.id || subjV;
        cands = cands.filter(x => x.subject_id === sid);
      }
      if (chapter) cands = cands.filter(x => [x.chapter_id, x.chapter_num, x.chapter_title].some(v => textKey(v) === chapter));
      if (no) cands = cands.filter(x => String(x.q_no) === no);
      const qtext = pickCol(r, COL.question_bn);
      if (qtext) {
        const exact = cands.filter(x => textKey(x.question_bn) === qtext);
        cands = exact.length ? exact : cands.filter(x => textKey(x.question_bn).startsWith(qtext.slice(0, 40)));
      } else if (!(subjV && no)) cands = [];
      if (cands.length === 1) q = cands[0];
      else if (cands.length > 1) state = 'ambiguous';
    }
    if (!state && !q) state = 'unknown';
    if (!state && !answer_bn && !answer_en) state = 'no_answer';
    const hasOld = !!(q && ((q.answer_bn || '').trim() || (q.answer_en || '').trim()));
    let replace = false;
    if (!state && hasOld) {
      if (m === 'all') { replace = true; state = 'replace'; }
      else state = 'exists';
    }
    if (!state) state = 'ready';
    return { index: i + 1, row: r, question: q, answer_bn, answer_en, state, hasOld, replace, checked: replace };
  });
}
function toggleAll(on: boolean) { matched.value.forEach(r => { if (r.hasOld) r.replace = on; }); reapplyMode(); }
function reapplyMode() {
  matched.value.forEach((r: any) => {
    if (!r.question || !r.hasOld) return;
    if (mode.value === 'all') { r.replace = true; r.state = 'replace'; }
    else if (mode.value === 'pick') { r.state = r.replace ? 'replace' : 'exists'; }
    else { r.replace = false; r.state = 'exists'; }
  });
}
const writes = (r: any) => !!r.question && !!(r.answer_bn || r.answer_en) && (!r.hasOld || mode.value === 'all' || (mode.value === 'pick' && r.replace));
const stats = computed(() => ({
  total: matched.value.length,
  willWrite: matched.value.filter(writes).length,
  found: matched.value.filter((r: any) => r.question).length,
  hasOld: matched.value.filter((r: any) => r.hasOld).length,
}));

function ingest(text: string, name: string) {
  parseErr.value = ''; result.value = null; fileName.value = name;
  try {
    const trimmed = text.trim();
    const rows = (trimmed.startsWith('[') || trimmed.startsWith('{')) ? parseAnswersJSON(trimmed) : parseCSV(text);
    if (!rows.length) { parseErr.value = 'ফাইলে কোনো সারি পাওয়া যায়নি'; matched.value = []; return; }
    matchRows(rows, mode.value);
    toast(`${num(rows.length)}টি সারি পড়া হয়েছে`);
  } catch (e: any) { parseErr.value = e?.message || 'ফাইল পড়া যায়নি'; matched.value = []; }
}
async function onFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
  ingest(await f.text(), f.name);
  (e.target as HTMLInputElement).value = '';
}
function parsePasted() { if (!pasted.value.trim()) { toast('টেক্সট পেস্ট করুন', 'err'); return; } ingest(pasted.value, 'পেস্ট করা ডেটা'); }

function downloadTemplate() {
  download('answer-template.json', JSON.stringify({ answers: [{ id: 't1-q-1', answer_bn: 'এখানে উত্তর লিখুন' }] }, null, 2), 'application/json');
}
async function doUpload() {
  if (!sb || !AUTH.user) return;
  const usable = matched.value.filter(writes);
  if (!usable.length) { toast('লেখার মতো কোনো সারি নেই', 'err'); return; }
  busy.value = true; progress.value = { done: 0, total: usable.length };
  const done = LOADER.start('উত্তর আপলোড হচ্ছে…');
  try {
    const payload = usable.map(r => ({ id: r.question.id, answer_bn: r.answer_bn || null, answer_en: r.answer_en || null }));
    const CHUNK = 100;
    const tot = { updated: 0, skipped: 0, not_found: 0, chunks: 0 };
    for (let i = 0; i < payload.length; i += CHUNK) {
      const slice = payload.slice(i, i + CHUNK);
      const { data, error } = await sb.rpc('bulk_answers', { p_rows: slice, p_overwrite: mode.value === 'all' || mode.value === 'pick' });
      if (error) throw error;
      const res: any = Array.isArray(data) ? data[0] : data;
      tot.updated += Number(res?.updated || 0); tot.skipped += Number(res?.skipped || 0); tot.not_found += Number(res?.not_found || 0); tot.chunks++;
      progress.value.done = Math.min(payload.length, i + CHUNK);
    }
    result.value = tot;
    matched.value = [];
    for (const r of usable) DB.forgetAnswer(r.question.id);
    await DB.refreshBank();
    done(); toast(`${num(tot.updated)}টি উত্তর সংরক্ষিত হয়েছে`, 'ok');
  } catch (e: any) { done(); toast(e?.message || 'আপলোড ব্যর্থ', 'err'); }
  finally { busy.value = false; }
}
const excerpt = (r: any) => { const t = answerText(r.answer_bn); return t.length > 90 ? t.slice(0, 90) + '…' : t; };
</script>

<template>
  <div>
    <div v-if="gate === 'signin'" class="card empty">
      <span class="big"><i class="fa-solid fa-lock"></i></span>
      <b>এই অংশটি শিক্ষকদের জন্য</b>
      <p class="muted">উত্তর আপলোড করতে সাইন ইন করুন।</p>
      <div class="row" style="justify-content:center"><button class="btn primary" @click="emitOpenAuth('in')">সাইন ইন</button><button class="btn" @click="emitOpenAuth('up')">অ্যাকাউন্ট খুলুন</button></div>
    </div>
    <div v-else-if="gate === 'admin'" class="card empty">
      <span class="big"><i class="fa-solid fa-circle-xmark"></i></span>
      <b>অ্যাডমিন অ্যাক্সেস দরকার</b>
      <p class="muted">উত্তর আপলোড শুধু অ্যাডমিন করতে পারেন। আপনার ভূমিকা: <b>{{ AUTH.profile?.role || 'teacher' }}</b></p>
      <button class="btn" @click="go('account')">অ্যাকাউন্ট দেখুন</button>
    </div>

    <template v-else>
      <div class="view-head">
        <div>
          <h1><i class="fa-solid fa-file-import"></i> উত্তর আপলোড</h1>
          <p class="muted" style="margin:0">CSV বা JSON ফাইল দিয়ে একসাথে অনেক প্রশ্নের উত্তর দিন</p>
        </div>
        <div class="row">
          <button class="btn" @click="go('questions')"><i class="fa-solid fa-list-check"></i> প্রশ্ন তালিকা</button>
          <button class="btn" @click="downloadTemplate"><i class="fa-solid fa-download"></i> টেমপ্লেট</button>
        </div>
      </div>

      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
        <div class="card">
          <h3><i class="fa-solid fa-upload"></i> ফাইল বাছাই</h3>
          <div class="dropzone">
            <i class="fa-solid fa-cloud-arrow-up big"></i>
            <p>CSV / JSON ড্র্যাগ করুন বা <label class="linklike">ব্রাউজ করুন<input type="file" accept=".csv,.json,.txt" class="hidden" @change="onFile" /></label></p>
            <p class="tiny muted">কলাম: id অথবা question / q_no + subject_id, answer_bn / উত্তর, answer_en</p>
          </div>
          <p v-if="fileName" class="tiny muted mt"><i class="fa-solid fa-file"></i> {{ fileName }}</p>
          <label class="f">অথবা সরাসরি পেস্ট করুন</label>
          <textarea v-model="pasted" class="input" rows="5" placeholder="CSV বা JSON টেক্সট এখানে পেস্ট করুন…"></textarea>
          <div class="row-end mt"><button class="btn" @click="parsePasted">পার্স করুন</button></div>
          <p v-if="parseErr" class="tiny" style="color:var(--danger)">{{ parseErr }}</p>
        </div>

        <div class="card">
          <h3><i class="fa-solid fa-sliders"></i> প্রতিস্থাপন নীতি</h3>
          <label v-for="(m, k) in MODES" :key="k" class="radio-row">
            <input type="radio" name="au-mode" :value="k" :checked="mode === k" @change="mode = k as any; reapplyMode()" />
            <span><b>{{ m.label }}</b><br /><span class="tiny muted">{{ m.hint }}</span></span>
          </label>
          <div class="grid stat-grid mt" style="grid-template-columns:repeat(2,1fr)">
            <div class="card stat sm"><div class="num">{{ num(stats.total) }}</div><div class="lbl">মোট সারি</div></div>
            <div class="card stat sm"><div class="num">{{ num(stats.found) }}</div><div class="lbl">প্রশ্ন মিলেছে</div></div>
            <div class="card stat sm"><div class="num">{{ num(stats.hasOld) }}</div><div class="lbl">আগে উত্তর আছে</div></div>
            <div class="card stat sm"><div class="num">{{ num(stats.willWrite) }}</div><div class="lbl">লেখা হবে</div></div>
          </div>
        </div>
      </div>

      <div v-if="result" class="card mt" style="border-color:var(--ok)">
        <h3><i class="fa-solid fa-circle-check" style="color:var(--ok)"></i> আপলোড সম্পন্ন</h3>
        <p>সংরক্ষিত: <b>{{ num(result.updated) }}</b> · বাদ: <b>{{ num(result.skipped) }}</b> · পাওয়া যায়নি: <b>{{ num(result.not_found) }}</b></p>
        <div class="row"><button class="btn" @click="go('dashboard')">ড্যাশবোর্ড</button><button class="btn primary" @click="go('questions')">প্রশ্ন তালিকা</button></div>
      </div>

      <div v-if="matched.length" class="card mt">
        <div class="spread mb">
          <h3 style="margin:0"><i class="fa-solid fa-table-list"></i> প্রিভিউ</h3>
          <button class="btn primary" :disabled="busy || !stats.willWrite" @click="doUpload">
            <i class="fa-solid" :class="busy ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'"></i>
            {{ busy ? `আপলোড হচ্ছে ${num(progress.done)}/${num(progress.total)}` : `${num(stats.willWrite)}টি উত্তর আপলোড করুন` }}
          </button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th><input v-if="mode === 'pick'" type="checkbox" @change="toggleAll(($event.target as HTMLInputElement).checked)" /></th><th>#</th><th>প্রশ্ন</th><th>উত্তর</th><th>অবস্থা</th></tr>
            </thead>
            <tbody>
              <tr v-for="r in matched" :key="r.index">
                <td>
                  <input v-if="mode === 'pick' && r.question && r.hasOld" type="checkbox" :checked="r.replace" @change="r.replace = ($event.target as HTMLInputElement).checked; reapplyMode()" />
                </td>
                <td>{{ num(r.index) }}</td>
                <td>
                  <template v-if="r.question"><b>{{ r.question.question_bn }}</b><br /><span class="tiny muted">{{ r.question.id }}</span></template>
                  <span v-else class="tiny muted">{{ r.row.question_bn || r.row.question || Object.values(r.row).slice(0, 2).join(' · ') }}</span>
                </td>
                <td>
                  <span class="small">{{ excerpt(r) || '—' }}</span>
                  <div v-if="r.hasOld" class="tiny muted">আগে: {{ answerText(r.question.answer_bn).slice(0, 60) }}…</div>
                </td>
                <td><span class="badge" :class="STATE[r.state]?.cls">{{ STATE[r.state]?.label }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>
