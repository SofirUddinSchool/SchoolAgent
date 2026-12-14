<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { ui, num, savePaperState } from '@/lib/state';
import { DB } from '@/lib/db';
import { TYPE, confirmDlg, copyText, esc, fmtDate, toast, uid, typeLabel } from '@/lib/utils';
import { qById, subj, filterQuestions } from '@/lib/queries';
import { paperTotal } from '@/lib/actions';
import { printHTML } from '@/lib/print';

const P = computed(() => ui.paper);
const paper = reactive({
  id: ui.paper.id as string | undefined,
  title: ui.paper.title, school: ui.paper.school, exam: ui.paper.exam,
  className: ui.paper.className, time: ui.paper.time,
  subjectId: ui.paper.subjectId,
});
function syncField(k: keyof typeof paper, v: string) {
  (ui.paper as any)[k] = v;
  if (k === 'subjectId') paper.subjectId = v;
  savePaperState();
}

const pool = computed(() => filterQuestions({
  subjectId: ui.paper.subjectId, chapterId: 'all', query: '', type: 'all', tier: 'all',
  year: 'all', boardOnly: false, extraOnly: false, starredOnly: false, sort: 'importance',
}).filter(q => !ui.paper.items.some(it => it.qid === q.id)).slice(0, 40));

const gen = reactive<Record<string, number>>({});
for (const k of Object.keys(TYPE)) gen[k] = Number((ui.paper as any)['gen_' + k] || 0);

function setGen(k: string, v: number) { gen[k] = v; (ui.paper as any)['gen_' + k] = v; savePaperState(); }
function addFromPool(qid: string) {
  const q = qById(qid);
  ui.paper.items.push({ qid, marks: TYPE[q?.base_type || '']?.marks || 1 });
  savePaperState();
}
function removeItem(i: number) { ui.paper.items.splice(i, 1); savePaperState(); }
function move(i: number, dir: number) {
  const j = i + dir;
  const items = ui.paper.items;
  if (i < 0 || j < 0 || i >= items.length || j >= items.length) return;
  [items[i], items[j]] = [items[j], items[i]];
  savePaperState();
}
function setMarks(i: number, v: number) { ui.paper.items[i].marks = +v || 0; savePaperState(); }
function autoGenerate() {
  const counts = { ...gen };
  if (!Object.values(counts).some(v => v > 0)) { toast('প্রথমে প্রতি ধরনে কয়টি প্রশ্ন চান তা দিন', 'err'); return; }
  const base = ui.questions.filter(q => ui.paper.subjectId === 'all' || q.subject_id === ui.paper.subjectId);
  const picked: string[] = [];
  for (const [t, n] of Object.entries(counts)) {
    const cands = base.filter(q => q.base_type === t && !picked.includes(q.id)).sort((a, b) => b.importance_score - a.importance_score);
    picked.push(...cands.slice(0, n).map(q => q.id));
  }
  ui.paper.items = picked.map(qid => ({ qid, marks: TYPE[qById(qid)?.base_type || '']?.marks || 1 }));
  savePaperState(); toast(`${num(picked.length)}টি প্রশ্ন অটো-জেনারেট হয়েছে`);
}
function shuffle() { ui.paper.items.sort(() => Math.random() - 0.5); savePaperState(); }
async function clearAll() {
  if (await confirmDlg('সব প্রশ্ন মুছুন?', 'পেপারের সব প্রশ্ন সরিয়ে ফেলা হবে।')) { ui.paper.items = []; savePaperState(); }
}
function paperAsText(): string {
  const p = ui.paper;
  let t = `${p.school}\n${p.exam} · ${p.className}\nবিষয়: ${p.subjectId === 'all' ? 'সব বিষয়' : subj(p.subjectId)?.name_bn || ''}\nসময়: ${p.time} · পূর্ণমান: ${paperTotal()}\n${'='.repeat(40)}\n`;
  p.items.forEach((it, i) => { const q = qById(it.qid); if (q) t += `\n${num(i + 1)}. ${q.question_bn} [${num(it.marks)}]`; });
  return t;
}
function printPaper() {
  const p = ui.paper;
  if (!p.items.length) { toast('আগে প্রশ্ন যোগ করুন', 'err'); return; }
  const byType: Record<string, { q: any; marks: number }[]> = {};
  p.items.forEach(it => { const q = qById(it.qid); if (!q) return; (byType[q.base_type] = byType[q.base_type] || []).push({ q, marks: it.marks }); });
  printHTML(`
    <div style="text-align:center;border-bottom:2px solid #000;padding-bottom:10px;margin-bottom:14px">
      <h1 style="margin:0;font-size:22px">${esc(p.school)}</h1>
      <p style="margin:2px 0">${esc(p.exam)} · ${esc(p.className)}</p>
      <p style="margin:2px 0"><b>বিষয়:</b> ${esc(p.subjectId === 'all' ? '' : subj(p.subjectId)?.name_bn || '')} &nbsp;|&nbsp; <b>সময়:</b> ${esc(p.time)} &nbsp;|&nbsp; <b>পূর্ণমান:</b> ${num(paperTotal())}</p>
    </div>
    ${Object.entries(byType).map(([t, arr]) => `<h3>${esc(TYPE[t]?.label || t)}</h3>` + arr.map((x, i) =>
      `<p style="margin:6px 0"><b>${num(i + 1)}.</b> ${esc(x.q.question_bn)} <span style="float:right">[${num(x.marks)}]</span></p>`).join('')).join('')}
    <p style="margin-top:20px" class="tiny">My School · Subject Question Intelligence দিয়ে তৈরি</p>`);
}

const showSaved = ref(false);
async function savePaper() {
  if (!ui.paper.items.length) { toast('সংরক্ষণের আগে প্রশ্ন যোগ করুন', 'err'); return; }
  const p = ui.paper;
  const id = p.id || uid();
  p.id = id;
  await DB.savePaper({
    id, title: p.title, school: p.school, exam: p.exam, className: p.className,
    time: p.time, subjectId: p.subjectId, items: p.items,
    subject_id: p.subjectId === 'all' ? null : p.subjectId,
    config: { school: p.school, exam: p.exam, className: p.className, time: p.time },
    total_marks: paperTotal(),
  } as any);
  savePaperState(); toast('পেপার সংরক্ষিত');
}
function loadPaper(p: any) {
  ui.paper.id = p.id; ui.paper.title = p.title; ui.paper.subjectId = p.subject_id || 'all'; ui.paper.items = p.items || [];
  Object.assign(ui.paper, p.config || {});
  paper.id = ui.paper.id; paper.title = ui.paper.title; paper.subjectId = ui.paper.subjectId;
  paper.school = ui.paper.school; paper.exam = ui.paper.exam; paper.className = ui.paper.className; paper.time = ui.paper.time;
  savePaperState(); showSaved.value = false; toast('পেপার লোড হয়েছে');
}
async function delPaper(id: string) { await DB.deletePaper(id); }
</script>

<template>
  <div>
    <div class="view-head">
      <div>
        <h1><i class="fa-solid fa-file-pen"></i> প্রশ্নপত্র বিল্ডার</h1>
        <p class="muted" style="margin:0">{{ num(ui.paper.items.length) }}টি প্রশ্ন · মোট নম্বর {{ num(paperTotal()) }}</p>
      </div>
      <div class="row">
        <button class="btn" @click="savePaper"><i class="fa-solid fa-floppy-disk"></i> সংরক্ষণ</button>
        <button class="btn" @click="showSaved = true"><i class="fa-solid fa-folder-open"></i> সংরক্ষিত পেপার</button>
        <button class="btn primary" @click="printPaper"><i class="fa-solid fa-print"></i> প্রিন্ট / PDF</button>
      </div>
    </div>

    <div class="builder-grid">
      <div class="card">
        <h3>প্রশ্ন পুল</h3>
        <label class="f">বিষয়</label>
        <select class="input" :value="ui.paper.subjectId" @change="syncField('subjectId', ($event.target as HTMLSelectElement).value)">
          <option value="all">সব বিষয়</option>
          <option v-for="s in ui.subjects" :key="s.id" :value="s.id">{{ s.name_bn }}</option>
        </select>
        <label class="f">অটো-জেনারেট (প্রতি ধরনে কয়টি)</label>
        <div class="grid" style="grid-template-columns:1fr 1fr;gap:.5rem">
          <label v-for="(v, k) in TYPE" :key="k" class="small">{{ v.label }}
            <input class="input" type="number" min="0" max="30" :value="gen[k]" @input="setGen(k, +($event.target as HTMLInputElement).value || 0)" />
          </label>
        </div>
        <div class="row mt">
          <button class="btn primary" @click="autoGenerate"><i class="fa-solid fa-dice"></i> অটো-জেনারেট</button>
          <button class="btn ghost" @click="shuffle"><i class="fa-solid fa-shuffle"></i> শাফল</button>
        </div>
        <h3 class="mt">পুল থেকে যোগ করুন</h3>
        <div class="grid" style="gap:.5rem;max-height:420px;overflow:auto">
          <div v-for="q in pool" :key="q.id" class="row spread" style="border:1px solid var(--line);border-radius:10px;padding:.5rem .6rem">
            <span class="small" style="flex:1;min-width:0">{{ q.question_bn }}</span>
            <button class="btn sm" aria-label="যোগ" @click="addFromPool(q.id)"><i class="fa-solid fa-circle-plus"></i></button>
          </div>
          <p v-if="!pool.length" class="muted small">পুল খালি</p>
        </div>
      </div>

      <div class="card">
        <h3>পেপার হেডার</h3>
        <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:.5rem">
          <label class="small">বিদ্যালয়ের নাম<input class="input" :value="ui.paper.school" @input="syncField('school', ($event.target as HTMLInputElement).value)" /></label>
          <label class="small">পরীক্ষার নাম<input class="input" :value="ui.paper.exam" @input="syncField('exam', ($event.target as HTMLInputElement).value)" /></label>
          <label class="small">শ্রেণি<input class="input" :value="ui.paper.className" @input="syncField('className', ($event.target as HTMLInputElement).value)" /></label>
          <label class="small">সময়<input class="input" :value="ui.paper.time" @input="syncField('time', ($event.target as HTMLInputElement).value)" /></label>
          <label class="small">শিরোনাম<input class="input" :value="ui.paper.title" @input="syncField('title', ($event.target as HTMLInputElement).value)" /></label>
        </div>

        <h3 class="mt">প্রশ্নসমূহ</h3>
        <div class="grid" style="gap:.5rem">
          <template v-for="(it, i) in ui.paper.items" :key="it.qid + '-' + i">
            <div v-if="qById(it.qid)" class="paper-item">
              <span class="ord">{{ num(i + 1) }}</span>
              <span class="txt">{{ qById(it.qid)!.question_bn }} <span class="tiny muted">· {{ typeLabel(qById(it.qid)) }}</span></span>
              <span class="mv">
                <input class="marks" type="number" min="0" :value="it.marks" title="নম্বর" @change="setMarks(i, +($event.target as HTMLInputElement).value)" />
                <span class="row">
                  <button class="icon-btn" title="উপরে" aria-label="উপরে" @click="move(i, -1)"><i class="fa-solid fa-arrow-up"></i></button>
                  <button class="icon-btn" title="নিচে" aria-label="নিচে" @click="move(i, 1)"><i class="fa-solid fa-arrow-down"></i></button>
                  <button class="icon-btn" title="সরান" aria-label="সরান" @click="removeItem(i)"><i class="fa-solid fa-xmark"></i></button>
                </span>
              </span>
            </div>
          </template>
          <p v-if="!ui.paper.items.some(it => qById(it.qid))" class="muted">এখনো কোনো প্রশ্ন যোগ হয়নি। বাম পাশ থেকে যোগ করুন বা অটো-জেনারেট করুন।</p>
        </div>
        <div class="spread mt">
          <b>মোট নম্বর: {{ num(paperTotal()) }}</b>
          <div class="row">
            <button class="btn sm ghost" @click="copyText(paperAsText(), 'পেপার কপি হয়েছে')"><i class="fa-solid fa-copy"></i> টেক্সট কপি</button>
            <button class="btn sm danger" @click="clearAll"><i class="fa-solid fa-trash"></i> সব মুছুন</button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showSaved" class="overlay" @click.self="showSaved = false">
      <div class="dialog">
        <div class="spread">
          <h3 style="margin:0">সংরক্ষিত পেপার</h3>
          <button class="icon-btn" aria-label="বন্ধ" @click="showSaved = false"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div v-for="p in ui.papers" :key="p.id" class="row spread" style="padding:.5rem 0;border-bottom:1px solid var(--line)">
          <span>
            <b>{{ p.title }}</b><br />
            <span class="tiny muted">{{ fmtDate((p as any).updated_at) }} · {{ num((p.items || []).length) }}টি প্রশ্ন · {{ num((p as any).total_marks) }} নম্বর</span>
          </span>
          <span class="row">
            <button class="btn sm" @click="loadPaper(p)">লোড</button>
            <button class="btn sm danger" @click="delPaper(p.id!)">মুছুন</button>
          </span>
        </div>
        <p v-if="!ui.papers.length" class="muted">কোনো সংরক্ষিত পেপার নেই।</p>
      </div>
    </div>
  </div>
</template>
