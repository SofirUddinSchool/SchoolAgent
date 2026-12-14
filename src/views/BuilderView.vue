<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { ui, num, savePaperState } from '@/lib/state';
import { DB } from '@/lib/db';
import { TYPE, confirmDlg, copyText, esc, fmtDate, toast, uid } from '@/lib/utils';
import { qById, subj, filterQuestions } from '@/lib/queries';
import { printHTML } from '@/lib/print';
import type { PaperItem, PaperSection } from '@/types';

const defaultSections = (): PaperSection[] => [
  { id: 'a', heading: 'ক-বিভাগ (মান: ১ × ২০ = ২০)' },
  { id: 'b', heading: 'খ-বিভাগ (মান: ২ × ১০ = ২০)' },
  { id: 'c', heading: 'গ-বিভাগ (মান: ৪ × ৫ = ২০)' },
];
const sections = computed(() => ui.paper.sections?.length ? ui.paper.sections : defaultSections());
const activeSection = ref('a');
const search = ref('');
const chapterId = ref('all');
const chapters = computed(() => ui.chapters
  .filter(c => ui.paper.subjectId === 'all' || c.subject_id === ui.paper.subjectId)
  .slice().sort((a, b) => a.subject_id.localeCompare(b.subject_id) || a.chapter_num - b.chapter_num));
// Changing subject (including loading a saved paper) must not retain an unrelated chapter.
watch(() => ui.paper.subjectId, () => { chapterId.value = 'all'; }, { flush: 'sync' });
const type = ref('all');
const autoCount = ref(10);
const showSaved = ref(false);
const showPool = ref(true);
const initialized = ref(false);

function sectionFor(item: PaperItem): string {
  if (item.sectionId && sections.value.some(s => s.id === item.sectionId)) return item.sectionId;
  const base = qById(item.qid)?.base_type;
  return base === 'short' ? (sections.value[1]?.id || sections.value[0].id)
    : base === 'broad' || base === 'practical' ? (sections.value[2]?.id || sections.value[0].id)
      : sections.value[0].id;
}
function itemText(item: PaperItem): string { return item.text ?? qById(item.qid)?.question_bn ?? ''; }
function initializePaper() {
  if (!ui.paper.sections?.length) ui.paper.sections = defaultSections();
  if (ui.paper.instructions === undefined) ui.paper.instructions = '[দ্রষ্টব্য: ক-বিভাগের সকল, খ-বিভাগের যে কোনো ১০টি এবং গ-বিভাগের যে কোনো ৫টি প্রশ্নের উত্তর দাও]';
  if (ui.paper.subjectText === undefined) ui.paper.subjectText = ui.paper.subjectId === 'all' ? '' : (subj(ui.paper.subjectId)?.name_bn || '');
  if (ui.paper.fullMarks === undefined) ui.paper.fullMarks = '৬০';
  for (const item of ui.paper.items) if (!item.sectionId || !sections.value.some(s => s.id === item.sectionId)) item.sectionId = sectionFor(item);
  activeSection.value = sections.value[0].id;
}
onMounted(() => { initializePaper(); initialized.value = true; });
watch(() => ui.paper, () => { if (initialized.value) savePaperState(); }, { deep: true });

const matchingQuestions = computed(() => filterQuestions({
  subjectId: ui.paper.subjectId, chapterId: chapterId.value, query: search.value, type: type.value, tier: 'all',
  year: 'all', boardOnly: false, extraOnly: false, starredOnly: false, sort: 'importance',
}).filter(q => !ui.paper.items.some(it => it.qid === q.id)));
const pool = computed(() => matchingQuestions.value.slice(0, 80));
const sectionsWithItems = computed(() => sections.value.map(section => ({ section, items: ui.paper.items.filter(item => sectionFor(item) === section.id) })));
function questionNumber(sectionIndex: number, itemIndex: number) {
  return sectionsWithItems.value.slice(0, sectionIndex).reduce((n, s) => n + s.items.length, 0) + itemIndex + 1;
}
function updateSubject(event: Event) {
  const id = (event.target as HTMLSelectElement).value;
  ui.paper.subjectId = id;
  if (id !== 'all') ui.paper.subjectText = subj(id)?.name_bn || '';
}
function addQuestion(qid: string) {
  const q = qById(qid); if (!q) return;
  ui.paper.items.push({ qid, text: q.question_bn, marks: TYPE[q.base_type]?.marks || 1, sectionId: activeSection.value });
}
function addMatching() {
  const count = Math.min(80, Math.max(0, Math.floor(Number(autoCount.value) || 0)));
  if (!count) { toast('কয়টি প্রশ্ন যোগ করবেন লিখুন', 'err'); return; }
  const picked = pool.value.slice(0, count);
  picked.forEach(q => addQuestion(q.id));
  toast(`${num(picked.length)}টি প্রশ্ন বিভাগে যোগ হয়েছে${picked.length < count ? ' — আরও প্রশ্নের জন্য ফিল্টার বদলান' : ''}`);
}
function addBlank() { ui.paper.items.push({ qid: `custom-${uid()}`, text: '', marks: 1, sectionId: activeSection.value }); }
function removeItem(item: PaperItem) { const i = ui.paper.items.indexOf(item); if (i !== -1) ui.paper.items.splice(i, 1); }
function moveItem(item: PaperItem, direction: number) {
  const group = ui.paper.items.filter(it => sectionFor(it) === sectionFor(item));
  const other = group[group.indexOf(item) + direction];
  if (!other) return;
  const i = ui.paper.items.indexOf(item), j = ui.paper.items.indexOf(other);
  [ui.paper.items[i], ui.paper.items[j]] = [ui.paper.items[j], ui.paper.items[i]];
}
function addSection() {
  const section = { id: uid(), heading: 'নতুন বিভাগ' };
  ui.paper.sections!.push(section); activeSection.value = section.id;
}
async function removeSection(section: PaperSection) {
  if (sections.value.length === 1) { toast('অন্তত একটি বিভাগ রাখুন', 'err'); return; }
  const count = ui.paper.items.filter(it => sectionFor(it) === section.id).length;
  if (count && !await confirmDlg('বিভাগ সরাবেন?', `এই বিভাগের ${num(count)}টি প্রশ্নও সরানো হবে।`)) return;
  ui.paper.items = ui.paper.items.filter(it => sectionFor(it) !== section.id);
  ui.paper.sections = sections.value.filter(s => s.id !== section.id);
  if (activeSection.value === section.id) activeSection.value = sections.value[0].id;
}
async function clearAll() {
  if (!ui.paper.items.length) { toast('সরানোর জন্য কোনো প্রশ্ন নেই'); return; }
  if (await confirmDlg('সব প্রশ্ন সরাবেন?', 'হেডার ও বিভাগ থাকবে; সব প্রশ্ন সরানো হবে।')) ui.paper.items = [];
}
function plainText(): string {
  const p = ui.paper;
  return [p.school, [p.className, p.exam].filter(Boolean).join(' '), `বিষয়: ${p.subjectText || ''}`, `সময়: ${p.time}                                     পূর্ণমান: ${p.fullMarks || ''}`, p.instructions || '',
    ...sectionsWithItems.value.flatMap(({ section, items }, si) => [section.heading, ...items.map((it, i) => `${num(questionNumber(si, i))}। ${itemText(it)}`)])].join('\n');
}
function printPaper() {
  if (!ui.paper.items.length) { toast('আগে প্রশ্ন যোগ করুন', 'err'); return; }
  if (ui.paper.items.some(it => !itemText(it).trim())) { toast('খালি প্রশ্ন পূরণ করুন অথবা সরিয়ে দিন', 'err'); return; }
  const p = ui.paper;
  const text = (v: unknown) => esc(String(v || '')).replace(/\n/g, '<br>');
  printHTML(`<article class="exam-print">
    <header class="exam-print-header"><h1>${text(p.school)}</h1><p>${text([p.className, p.exam].filter(Boolean).join(' '))}</p><p>বিষয়: ${text(p.subjectText)}</p></header>
    <div class="exam-print-meta"><b>সময়: ${text(p.time)}</b><b>পূর্ণমান: ${text(p.fullMarks)}</b></div>
    <p class="exam-print-note">${text(p.instructions)}</p>
    ${sectionsWithItems.value.map(({section,items},si) => `<section class="exam-print-section"><h2>${text(section.heading)}</h2>${items.map((it,i) => `<div class="exam-print-question"><span>${num(questionNumber(si,i))}।</span><span>${text(itemText(it))}</span></div>`).join('')}</section>`).join('')}
  </article>`);
}
async function savePaper() {
  if (!ui.paper.items.length) { toast('সংরক্ষণের আগে প্রশ্ন যোগ করুন', 'err'); return; }
  const p = ui.paper;
  const id = p.id || uid(); p.id = id;
  const config = { school: p.school, exam: p.exam, className: p.className, time: p.time, subjectText: p.subjectText, fullMarks: p.fullMarks, instructions: p.instructions, sections: p.sections };
  const marks = Number(String(p.fullMarks || '').replace(/[০-৯]/g, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit))));
  await DB.savePaper({ id, title: p.title, subjectId: p.subjectId, subject_id: p.subjectId === 'all' ? null : p.subjectId, config, items: JSON.parse(JSON.stringify(p.items)), total_marks: Number.isFinite(marks) ? marks : 0, ...config } as any);
  savePaperState(); toast('এই ডিভাইসে পেপার সংরক্ষিত হয়েছে', 'ok');
}
function loadPaper(p: any) {
  const config = p.config || {};
  Object.assign(ui.paper, { id: p.id, title: p.title || 'প্রশ্নপত্র', subjectId: p.subject_id || p.subjectId || 'all', school: p.school || '', exam: p.exam || '', className: p.className || '', time: p.time || '', ...config, items: JSON.parse(JSON.stringify(p.items || [])) });
  // Old saved papers did not contain the extended header/sections.
  if (!('sections' in config) && !p.sections) ui.paper.sections = undefined;
  if (!('instructions' in config) && p.instructions === undefined) ui.paper.instructions = undefined;
  if (!('subjectText' in config) && p.subjectText === undefined) ui.paper.subjectText = undefined;
  if (!('fullMarks' in config) && p.fullMarks === undefined) ui.paper.fullMarks = undefined;
  initializePaper(); savePaperState(); showSaved.value = false; toast('পেপার লোড হয়েছে');
}
async function delPaper(id: string) { if (await confirmDlg('সংরক্ষিত পেপার মুছবেন?', 'এটি ফিরিয়ে আনা যাবে না।')) await DB.deletePaper(id); }
</script>

<template>
  <div class="paper-builder">
    <div class="view-head builder-heading">
      <div><span class="section-kicker">QUESTION PAPER STUDIO</span><h1>প্রশ্নপত্র তৈরি করুন</h1><p class="muted">নিচের সাদা কাগজে সরাসরি লিখুন ও সম্পাদনা করুন।</p></div>
      <div class="row"><button class="btn" @click="savePaper"><i class="fa-solid fa-floppy-disk"></i> সংরক্ষণ</button><button class="btn" @click="showSaved = true"><i class="fa-solid fa-folder-open"></i> আমার পেপার</button><button class="btn primary" @click="printPaper"><i class="fa-solid fa-print"></i> প্রিন্ট / PDF</button></div>
    </div>
    <div class="builder-guide"><i class="fa-solid fa-circle-info"></i><span>নমুনার মতো বিভাগ ও প্রশ্ন সাজান। পূর্ণমান এবং বিভাগে কতটি প্রশ্নের উত্তর দিতে হবে তা নিজে লিখুন। প্রিন্ট ডায়ালগে <b>A4</b> ও প্রয়োজনে <b>Save as PDF</b> বেছে নিন।</span></div>
    <div class="paper-workspace">
      <aside class="paper-tools card">
        <div class="spread"><div><h3>প্রশ্ন যোগ করুন</h3><p class="tiny muted">পেপারে যোগ করলেও ব্যাংকের প্রশ্ন বদলাবে না।</p></div><button class="btn sm pool-toggle" @click="showPool = !showPool">{{ showPool ? 'বন্ধ' : 'খুলুন' }}</button></div>
        <div v-show="showPool" class="pool-body">
          <label class="f">সংরক্ষিত পেপারের নাম</label><input v-model="ui.paper.title" class="input" placeholder="পেপারের নাম" />
          <label class="f">পেপারের বিভাগ</label><select v-model="activeSection" class="input"><option v-for="s in sections" :key="s.id" :value="s.id">{{ s.heading || 'বিভাগ' }}</option></select>
          <label class="f" for="builder-subject">বিষয়</label><select id="builder-subject" class="input" :value="ui.paper.subjectId" @change="updateSubject"><option value="all">সব বিষয়</option><option v-for="s in ui.subjects" :key="s.id" :value="s.id">{{ s.name_bn }}</option></select>
          <label class="f" for="builder-chapter">অধ্যায়</label>
          <select id="builder-chapter" v-model="chapterId" class="input" :disabled="!chapters.length">
            <option value="all">সব অধ্যায়</option>
            <option v-for="chapter in chapters" :key="chapter.id" :value="chapter.id">{{ ui.paper.subjectId === 'all' ? (subj(chapter.subject_id)?.name_bn || '') + ' — ' : '' }}{{ chapter.title_bn }}</option>
          </select>
          <p v-if="!chapters.length" class="tiny muted">এই বিষয়ের কোনো অধ্যায় পাওয়া যায়নি।</p>
          <label class="f">প্রশ্ন খুঁজুন</label><input v-model="search" class="input" type="search" placeholder="প্রশ্ন লিখে খুঁজুন…" />
          <label class="f">প্রশ্নের ধরন</label><select v-model="type" class="input"><option value="all">সব ধরনের প্রশ্ন</option><option v-for="(v, k) in TYPE" :key="k" :value="k">{{ v.label }}</option></select>
          <div class="auto-add row mt"><label class="tiny" for="auto-count">কয়টি</label><input id="auto-count" v-model.number="autoCount" class="input" type="number" min="1" max="80" /><button class="btn sm" @click="addMatching">ফলাফল থেকে যোগ</button></div>
          <button class="btn w-full mt" @click="addBlank"><i class="fa-solid fa-pen"></i> নিজের প্রশ্ন লিখুন</button>
          <p class="tiny muted">{{ num(matchingQuestions.length) }}টি প্রশ্ন পাওয়া গেছে<span v-if="matchingQuestions.length > 80"> · প্রথম {{ num(80) }}টি দেখানো হচ্ছে</span>।</p>
          <div class="pool-list"><div v-for="q in pool" :key="q.id" class="pool-question"><span>{{ q.question_bn }}</span><button class="btn sm" :aria-label="`প্রশ্ন যোগ করুন: ${q.question_bn}`" @click="addQuestion(q.id)"><i class="fa-solid fa-plus"></i></button></div><p v-if="!pool.length" class="tiny muted">কোনো প্রশ্ন পাওয়া যায়নি।</p></div>
        </div>
      </aside>
      <div class="paper-stage">
        <div class="paper-stage-top"><span><i class="fa-regular fa-file-lines"></i> A4 প্রিভিউ · {{ num(ui.paper.items.length) }}টি প্রশ্ন</span><button class="btn sm ghost" @click="clearAll">সব প্রশ্ন সরান</button></div>
        <div class="exam-canvas">
          <div class="canvas-hint">হেডার ও প্রশ্নে চাপ দিয়ে লিখুন</div>
          <input v-model="ui.paper.school" class="paper-input paper-school" aria-label="বিদ্যালয়ের নাম" placeholder="বিদ্যালয়ের নাম" />
          <div class="paper-title-line"><input v-model="ui.paper.className" class="paper-input" aria-label="শ্রেণি" placeholder="শ্রেণি" /><input v-model="ui.paper.exam" class="paper-input" aria-label="পরীক্ষার নাম" placeholder="পরীক্ষার নাম" /></div>
          <div class="paper-subject">বিষয়: <input v-model="ui.paper.subjectText" class="paper-input" aria-label="বিষয়" placeholder="বিষয়ের নাম" /></div>
          <div class="paper-meta"><label>সময়: <input v-model="ui.paper.time" class="paper-input" aria-label="সময়" placeholder="সময়" /></label><label>পূর্ণমান: <input v-model="ui.paper.fullMarks" class="paper-input" aria-label="পূর্ণমান" placeholder="পূর্ণমান" /></label></div>
          <textarea v-model="ui.paper.instructions" class="paper-input paper-instructions" rows="2" aria-label="নির্দেশনা" placeholder="পরীক্ষার নির্দেশনা লিখুন"></textarea>
          <section v-for="({ section, items }, si) in sectionsWithItems" :key="section.id" class="paper-section">
            <div class="paper-section-header"><input v-model="section.heading" class="paper-input paper-section-title" aria-label="বিভাগের শিরোনাম" placeholder="বিভাগের নাম ও মান লিখুন" /><button class="paper-delete" aria-label="বিভাগ মুছুন" title="বিভাগ মুছুন" @click="removeSection(section)"><i class="fa-solid fa-xmark"></i></button></div>
            <div v-for="(item, i) in items" :key="item.qid + '-' + i" class="paper-question"><span class="paper-number">{{ num(questionNumber(si, i)) }}।</span><textarea class="paper-input question-input" rows="1" :aria-label="`${num(questionNumber(si, i))} নম্বর প্রশ্ন`" :value="itemText(item)" placeholder="প্রশ্ন লিখুন" @input="item.text = ($event.target as HTMLTextAreaElement).value"></textarea><div class="paper-controls"><button title="উপরে" aria-label="প্রশ্ন উপরে" @click="moveItem(item, -1)">↑</button><button title="নিচে" aria-label="প্রশ্ন নিচে" @click="moveItem(item, 1)">↓</button><button title="সরান" aria-label="প্রশ্ন সরান" @click="removeItem(item)">×</button><select v-model="item.sectionId" aria-label="প্রশ্নের বিভাগ"><option v-for="s in sections" :key="s.id" :value="s.id">{{ s.heading || 'বিভাগ' }}</option></select></div></div>
            <button class="paper-add" @click="activeSection = section.id; addBlank()">+ এই বিভাগে প্রশ্ন লিখুন</button>
          </section>
          <button class="paper-add section-add" @click="addSection">+ নতুন বিভাগ</button>
        </div>
        <p class="tiny muted paper-print-hint">এটি ধারাবাহিক A4 প্রিভিউ। কন্টেন্ট বেশি হলে প্রিন্টে স্বয়ংক্রিয়ভাবে পরের পৃষ্ঠায় যাবে; পৃষ্ঠা বিভাজন ব্রাউজারের ওপর নির্ভর করে।</p>
      </div>
    </div>
    <div v-if="showSaved" class="overlay" @click.self="showSaved = false"><div class="dialog" role="dialog" aria-modal="true" aria-label="সংরক্ষিত পেপার"><div class="spread"><h3>সংরক্ষিত পেপার</h3><button class="icon-btn" aria-label="বন্ধ" @click="showSaved = false"><i class="fa-solid fa-xmark"></i></button></div><div v-for="p in ui.papers" :key="p.id" class="saved-paper-row"><span><b>{{ p.title }}</b><br /><span class="tiny muted">{{ fmtDate((p as any).updated_at) }} · {{ num((p.items || []).length) }}টি প্রশ্ন</span></span><span class="row"><button class="btn sm" @click="loadPaper(p)">লোড</button><button class="btn sm danger" @click="delPaper(p.id!)">মুছুন</button></span></div><p v-if="!ui.papers.length" class="muted">কোনো সংরক্ষিত পেপার নেই।</p></div></div>
  </div>
</template>
