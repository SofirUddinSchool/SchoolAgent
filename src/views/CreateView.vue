<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ui, num } from '@/lib/state';
import { DB } from '@/lib/db';
import { sb } from '@/lib/supabase';
import { AUTH } from '@/lib/auth';
import { LOADER } from '@/lib/loading';
import { TYPE, confirmDlg, download, toast, uid, esc } from '@/lib/utils';
import { chap } from '@/lib/queries';
import RichEditor from '@/components/RichEditor.vue';
import { openQuestion } from '@/lib/actions';
import { emitOpenAuth } from '@/lib/auth-ui';
import { printHTML } from '@/lib/print';

const form = reactive({
  subject_id: '', chapter_id: '', base_type: 'very_short',
  question_bn: '', question_en: '', alternatives: '', board_years: '', topic_tags: '',
  sync_name: '', chapter_name: '',
});
const importText = ref('');
const syncState = ref('');
const syncBusy = ref(false);
const editorRef = ref<InstanceType<typeof RichEditor> | null>(null);

watch(() => ui.subjects, subs => { if (!form.subject_id && subs.length) form.subject_id = subs[0].id; }, { immediate: true, deep: true });
const chapters = computed(() => ui.chapters.filter(c => c.subject_id === form.subject_id));
watch(chapters, cs => { if (!cs.some(c => c.id === form.chapter_id)) form.chapter_id = cs[0]?.id || ''; }, { immediate: true });

const customQuestions = computed(() => ui.questions.filter(q => q.source === 'custom'));
const canManageStructure = computed(() => AUTH.isAdmin());

async function saveQuestion() {
  const qbn = form.question_bn.trim();
  if (!qbn) { toast('প্রশ্ন লিখুন', 'err'); return; }
  if (!sb || !AUTH.user) { toast('সাইন ইন দরকার', 'err'); return; }
  const yearsArr = form.board_years.split(',').map(x => parseInt(x.trim())).filter(Number.isFinite);
  const alts = form.alternatives.split('\n').map(x => x.trim()).filter(Boolean).map(text => ({ text, years: [] }));
  const q: any = {
    id: 'c-' + uid(), subject_id: form.subject_id, chapter_id: form.chapter_id || null,
    chapter_num: chap(form.chapter_id)?.chapter_num || 1,
    section: 'আমার প্রশ্ন', base_type: form.base_type, is_extra: false,
    q_no: ui.questions.filter(x => x.subject_id === form.subject_id).length + 1,
    question_bn: qbn, question_en: form.question_en.trim(),
    answer_bn: editorRef.value?.getAnswerHTML() || '',
    answer_en: '', alternatives: alts, board_years: yearsArr, board_count: yearsArr.length,
    importance_score: yearsArr.length * 30, importance_tier: yearsArr.length >= 2 ? 'top' : yearsArr.length === 1 ? 'high' : 'normal',
    topic_tags: form.topic_tags.split(',').map(x => x.trim()).filter(Boolean),
    source: 'custom', is_published: true, created_at: new Date().toISOString(),
    created_by: AUTH.user.id, status: 'published',
  };
  const done = LOADER.start('সংরক্ষণ হচ্ছে…');
  try {
    const { error } = await sb.from('questions').upsert(q);
    if (error) throw error;
    done(); toast('প্রশ্ন সংরক্ষিত');
    form.question_bn = ''; form.question_en = ''; form.alternatives = ''; form.board_years = ''; form.topic_tags = '';
    await DB.refreshBank();
  } catch (e: any) { done(); toast(e?.message || 'সংরক্ষণ ব্যর্থ', 'err'); }
}

async function importRows(rows: any[]) {
  if (!sb || !AUTH.user) { toast('সাইন ইন দরকার', 'err'); return; }
  let n = 0;
  for (const r of rows) {
    const q: any = {
      id: 'c-' + uid(), subject_id: form.subject_id || ui.subjects[0]?.id || 'trade-1',
      chapter_id: form.chapter_id || null, chapter_num: 1, section: 'ইমপোর্টেড', base_type: 'short',
      is_extra: false, q_no: 0, question_bn: r.question_bn, question_en: r.question_en || '',
      answer_bn: r.answer_bn || '', answer_en: '',
      alternatives: r.alternatives || [], board_years: r.board_years || [], board_count: (r.board_years || []).length,
      importance_score: 0, importance_tier: 'normal', topic_tags: r.topic_tags || [],
      source: 'imported', is_published: true, created_at: new Date().toISOString(),
      created_by: AUTH.user.id, status: 'draft',
    };
    const { error } = await sb.from('questions').insert(q);
    if (error) { toast(error.message, 'err'); return; }
    n++;
  }
  toast(`${num(n)}টি প্রশ্ন ইমপোর্ট হয়েছে`); await DB.refreshBank();
}

async function parseImport() {
  const raw = importText.value.trim(); if (!raw) { toast('টেক্সট পেস্ট করুন', 'err'); return; }
  let rows: any[] = [];
  try { const j = JSON.parse(raw); if (Array.isArray(j)) rows = j.map(x => ({ question_bn: x.question_bn || x.question || x.text })); } catch { /* plain text */ }
  if (!rows.length) {
    let cur: any = null;
    raw.split('\n').map(x => x.trim()).filter(Boolean).forEach(line => {
      if (/^অথবা\s*:/.test(line)) { if (cur) cur.alternatives.push({ text: line.replace(/^অথবা\s*:/, '').trim(), years: [] }); }
      else { cur = { question_bn: line, alternatives: [] }; rows.push(cur); }
    });
  }
  if (rows.length) await importRows(rows);
}

async function onImportFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
  const text = await f.text();
  if (f.name.endsWith('.json')) {
    try { const j = JSON.parse(text); await importRows(j.map((x: any) => ({ question_bn: x.question_bn || x.question || x.text }))); }
    catch { toast('JSON পড়া যায়নি', 'err'); }
  } else { importText.value = text; await parseImport(); }
}

async function syncNow() {
  syncBusy.value = true; syncState.value = 'সিঙ্ক চলছে…';
  const n = await DB.seedBankNow();
  syncState.value = n ? `${num(n)}টি প্রশ্ন সিঙ্ক হয়েছে` : 'সিঙ্ক সম্পন্ন হয়নি';
  syncBusy.value = false;
}

function exportJson() { download('question-bank.json', JSON.stringify(ui.questions, null, 2), 'application/json'); }
function exportCsv() {
  const rows = [['id', 'subject', 'chapter', 'type', 'question', 'board_years', 'importance']];
  ui.questions.forEach(q => rows.push([q.id, q.subject_name || '', q.chapter_title || '', q.base_type, `"${(q.question_bn || '').replace(/"/g, '""')}"`, (q.board_years || []).join('|'), String(q.importance_score)]));
  download('question-bank.csv', rows.map(r => r.join(',')).join('\n'), 'text/csv;charset=utf-8');
}
function exportMine() { download('my-questions.json', JSON.stringify(ui.questions.filter(q => q.source !== 'bank'), null, 2), 'application/json'); }

async function addSubject() {
  const name = form.sync_name.trim(); if (!name) { toast('নাম লিখুন', 'err'); return; }
  await DB.upsertSubject({ id: 'sub-' + uid().slice(0, 8), name_bn: name, name_en: '', color: '#4f46e5', icon: 'book-open', sort_order: ui.subjects.length });
  toast('বিষয় যোগ হয়েছে'); form.sync_name = '';
}
async function addChapter() {
  const name = form.chapter_name.trim(); if (!name) { toast('নাম লিখুন', 'err'); return; }
  const sid = form.subject_id;
  const n = ui.chapters.filter(c => c.subject_id === sid).length + 1;
  await DB.upsertChapter({ id: `${sid}-ch${n}-${uid().slice(0, 4)}`, subject_id: sid, chapter_num: n, title_bn: name, sort_order: n });
  toast('অধ্যায় যোগ হয়েছে'); form.chapter_name = '';
}
async function delQuestion(id: string) {
  if (!await confirmDlg('মুছুন?', 'এই প্রশ্ন মুছে ফেলা হবে।')) return;
  if (!sb) return;
  const done = LOADER.start('মুছে ফেলা হচ্ছে…');
  try {
    const { error } = await sb.from('questions').delete().eq('id', id);
    if (error) throw error;
    done(); toast('মুছে ফেলা হয়েছে'); await DB.refreshBank();
  } catch (e: any) { done(); toast(e?.message || 'ব্যর্থ', 'err'); }
}
</script>

<template>
  <div>
    <div class="view-head">
      <div>
        <h1><i class="fa-solid fa-circle-plus"></i> প্রশ্ন তৈরি ও পরিচালনা</h1>
        <p class="muted" style="margin:0">নতুন প্রশ্ন যোগ করুন, ইমপোর্ট করুন, এক্সপোর্ট করুন</p>
      </div>
    </div>

    <div v-if="!AUTH.isSignedIn()" class="card empty">
      <span class="big"><i class="fa-solid fa-lock"></i></span>
      <b>সাইন ইন দরকার</b>
      <p class="muted">প্রশ্ন ও উত্তর Supabase-এ সংরক্ষিত হয়, তাই নতুন কনটেন্ট যোগ করতে অ্যাকাউন্ট লাগবে।<br />
        প্রশ্নব্যাংক, প্র্যাকটিস ও প্রশ্নপত্র গেস্ট হিসেবে সবই ব্যবহার করতে পারবেন।</p>
      <div class="row" style="justify-content:center">
        <button class="btn primary" @click="emitOpenAuth('in')">সাইন ইন</button>
        <button class="btn" @click="emitOpenAuth('up')">অ্যাকাউন্ট খুলুন</button>
      </div>
    </div>

    <div v-else class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
      <div class="card">
        <h3><i class="fa-solid fa-file-pen"></i> নতুন প্রশ্ন</h3>
        <label class="f">বিষয়</label>
        <select v-model="form.subject_id" class="input">
          <option v-for="s in ui.subjects" :key="s.id" :value="s.id">{{ s.name_bn }}</option>
        </select>
        <label class="f">অধ্যায়</label>
        <select v-model="form.chapter_id" class="input">
          <option v-if="!chapters.length" value="">(অধ্যায় নেই)</option>
          <option v-for="c in chapters" :key="c.id" :value="c.id">{{ c.title_bn }}</option>
        </select>
        <label class="f">ধরন</label>
        <select v-model="form.base_type" class="input">
          <option v-for="(v, k) in TYPE" :key="k" :value="k">{{ v.label }}</option>
        </select>
        <label class="f">প্রশ্ন (বাংলা) *</label>
        <textarea v-model="form.question_bn" class="input" placeholder="প্রশ্ন লিখুন…"></textarea>
        <label class="f">প্রশ্ন (English)</label>
        <textarea v-model="form.question_en" class="input" placeholder="English question (optional)"></textarea>
        <label class="f">উত্তর / নোট <span class="tiny muted">(ঐচ্ছিক — পরে উত্তর আপলোড পেজ থেকেও দেওয়া যাবে)</span></label>
        <RichEditor ref="editorRef" :height="220" />
        <label class="f">বিকল্প (অথবা) — প্রতি লাইনে একটি</label>
        <textarea v-model="form.alternatives" class="input" placeholder="বিকল্প ১&#10;বিকল্প ২"></textarea>
        <label class="f">বোর্ড সাল (কমা দিয়ে, যেমন 2023, 2024)</label>
        <input v-model="form.board_years" class="input" placeholder="2023, 2024" />
        <label class="f">ট্যাগ (কমা দিয়ে)</label>
        <input v-model="form.topic_tags" class="input" placeholder="iot, sensor" />
        <div class="row-end mt"><button class="btn primary" @click="saveQuestion"><i class="fa-solid fa-floppy-disk"></i> সংরক্ষণ করুন</button></div>
      </div>

      <div>
        <div class="card mb">
          <h3><i class="fa-solid fa-file-import"></i> ইমপোর্ট (পেস্ট / ফাইল)</h3>
          <p class="muted small">প্রতি লাইনে একটি প্রশ্ন। <span class="kbd">অথবা:</span> দিয়ে শুরু করলে আগের প্রশ্নের বিকল্প হবে। অথবা JSON অ্যারে পেস্ট করুন।</p>
          <textarea v-model="importText" class="input" rows="6" placeholder="প্রশ্ন ১&#10;অথবা: বিকল্প প্রশ্ন&#10;প্রশ্ন ২"></textarea>
          <div class="row mt">
            <button class="btn primary" @click="parseImport">ইমপোর্ট করুন</button>
            <label class="btn ghost" style="cursor:pointer"><i class="fa-solid fa-folder"></i> ফাইল<input type="file" accept=".json,.csv,.txt" class="hidden" @change="onImportFile" /></label>
          </div>
        </div>

        <div class="card mb">
          <h3><i class="fa-solid fa-cloud-arrow-up"></i> ক্লাউড সিঙ্ক (Supabase)</h3>
          <p class="muted small">প্রশ্নব্যাংক ও আপনার ডেটা Supabase-এ সংরক্ষিত থাকে। প্রথমবার চালু করলে ব্যাংক স্বয়ংক্রিয়ভাবে আপলোড হয় — প্রয়োজনে এখান থেকে আবার চালান।</p>
          <div class="row">
            <button class="btn primary" :disabled="syncBusy" @click="syncNow"><i class="fa-solid fa-cloud-arrow-up"></i> এখনই সিঙ্ক করুন</button>
            <span class="tiny muted">{{ syncState }}</span>
          </div>
        </div>

        <div class="card mb">
          <h3><i class="fa-solid fa-download"></i> এক্সপোর্ট</h3>
          <div class="row">
            <button class="btn" @click="exportJson">JSON</button>
            <button class="btn" @click="exportCsv">CSV</button>
            <button class="btn" @click="exportMine">শুধু আমার প্রশ্ন</button>
          </div>
        </div>

        <div v-if="canManageStructure" class="card mb">
          <h3><i class="fa-solid fa-school"></i> নতুন বিষয় / অধ্যায়</h3>
          <label class="f">বিষয়ের নাম (বাংলা)</label>
          <input v-model="form.sync_name" class="input" placeholder="যেমন: পদার্থবিজ্ঞান" />
          <div class="row mt"><button class="btn" @click="addSubject"><i class="fa-solid fa-circle-plus"></i> বিষয় যোগ</button></div>
          <label class="f">অধ্যায়ের নাম</label>
          <input v-model="form.chapter_name" class="input" placeholder="যেমন: অধ্যায়-১: গতিবিদ্যা" />
          <div class="row mt"><button class="btn" @click="addChapter"><i class="fa-solid fa-circle-plus"></i> অধ্যায় যোগ (নির্বাচিত বিষয়ে)</button></div>
        </div>

        <div class="card">
          <h3><i class="fa-solid fa-trash"></i> আমার প্রশ্নসমূহ</h3>
          <div v-for="q in customQuestions" :key="q.id" class="row spread" style="padding:.35rem 0;border-bottom:1px solid var(--line)">
            <span class="small">{{ q.question_bn }}</span>
            <span class="row">
              <button class="btn sm ghost" @click="openQuestion(q.id)">দেখুন</button>
              <button class="btn sm danger" @click="delQuestion(q.id)">মুছুন</button>
            </span>
          </div>
          <p v-if="!customQuestions.length" class="muted small">এখনো কোনো নিজস্ব প্রশ্ন নেই।</p>
        </div>
      </div>
    </div>
  </div>
</template>
