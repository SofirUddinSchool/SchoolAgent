<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { ui, num } from '@/lib/state';
import { sb } from '@/lib/supabase';
import { AUTH } from '@/lib/auth';
import { LOADER } from '@/lib/loading';
import { toast, esc, searchTerms, matchesSearch } from '@/lib/utils';
import { subj } from '@/lib/queries';
import { emitOpenAuth } from '@/lib/auth-ui';
import { useRouter } from 'vue-router';
import { useRoute } from 'vue-router';
import { printHTML } from '@/lib/print';
import type { Lesson, LessonStage } from '@/types';

const router = useRouter();
const go = (name: string): void => { void router.push({ name }); };

const route = useRoute();
const isNew = computed(() => route.name === 'lesson-new');
const gate = computed(() => (!AUTH.isSignedIn() ? 'signin' : !AUTH.isTeacher() ? 'role' : ''));
const loading = ref(!isNew.value);
const error = ref('');

const LESSON_DEFAULT = (): Lesson => ({
  id: null, title: '', subject_id: ui.subjects[0]?.id || '', chapter_id: '',
  class_name: 'নবম শ্রেণি', duration_min: 45, status: 'draft',
  objectives: ['শিক্ষার্থীরা বিষয়টির মূল ধারণা ব্যাখ্যা করতে পারবে'],
  materials: ['বোর্ড ও মার্কার', 'মাল্টিমিডিয়া প্রজেক্টর'],
  stages: [
    { name: 'সূচনা (Warm-up)', minutes: 5, teacher: 'আগের ক্লাসের প্রশ্নে আলোচনা', student: 'উত্তর দেবে', questions: [] },
    { name: 'উপস্থাপন (Presentation)', minutes: 15, teacher: 'নতুন ধারণা ব্যাখ্যা', student: 'নোট নেবে', questions: [] },
    { name: 'অনুশীলন (Practice)', minutes: 15, teacher: 'প্রশ্ন ছুড়ে দেবে', student: 'দলে আলোচনা করবে', questions: [] },
    { name: 'মূল্যায়ন (Assessment)', minutes: 8, teacher: 'প্রশ্নপত্র দেবে', student: 'লিখে উত্তর দেবে', questions: [] },
    { name: 'গৃহকর্ম (Homework)', minutes: 2, teacher: 'বাড়ির কাজ দেবে', student: 'লিখে আনবে', questions: [] },
  ],
  homework: '', notes: '',
});

const L = reactive<Lesson>(LESSON_DEFAULT());
const chapters = computed(() => ui.chapters.filter(c => c.subject_id === L.subject_id));
const totalMin = computed(() => L.stages.reduce((a, s) => a + (+s.minutes || 0), 0));

async function loadLesson() {
  const id = String(route.params.id || '');
  if (!id) { loading.value = false; return; }
  if (gate.value) { loading.value = false; return; }
  loading.value = true; error.value = '';
  const done = LOADER.start('লেসন প্ল্যান আনা হচ্ছে…');
  try {
    if (!sb) throw new Error('Supabase ক্লায়েন্ট নেই');
    const { data, error: err } = await sb.from('lesson_plans').select('*').eq('id', id).maybeSingle();
    if (err) throw err;
    Object.assign(L, data || LESSON_DEFAULT());
    L.objectives = L.objectives || []; L.materials = L.materials || []; L.stages = L.stages || [];
  } catch (e: any) { error.value = e?.message || 'লোড ব্যর্থ'; }
  finally { done(); loading.value = false; }
}
onMounted(loadLesson);
watch(() => route.fullPath, () => { if (route.name === 'lesson-edit' || route.name === 'lesson-new') void loadLesson(); });
watch(gate, g => { if (!g) void loadLesson(); });

function addStage() { L.stages.push({ name: 'নতুন ধাপ', minutes: 5, teacher: '', student: '', questions: [] } as LessonStage); }
function pickQuestions(stageIdx: number) { stageIdxRef.value = stageIdx; pickOpen.value = true; pickTerm.value = ''; }

/* question picker dialog */
const pickOpen = ref(false);
const stageIdxRef = ref(0);
const pickTerm = ref('');
const pickPool = computed(() => {
  const terms = searchTerms(pickTerm.value);
  return ui.questions.filter(q => (!L.subject_id || q.subject_id === L.subject_id) && matchesSearch(q, terms)).slice(0, 60);
});
const chosen = ref<Set<string>>(new Set());
watch(pickOpen, open => { if (open) chosen.value = new Set(L.stages[stageIdxRef.value]?.questions || []); });
function togglePick(id: string) { const s = new Set(chosen.value); if (s.has(id)) s.delete(id); else s.add(id); chosen.value = s; }
function applyPick() {
  L.stages[stageIdxRef.value].questions = [...chosen.value];
  pickOpen.value = false;
  toast(`${num(chosen.value.size)}টি প্রশ্ন যোগ হয়েছে`, 'ok');
}
const qTitle = (id: string) => ui.questions.find(q => q.id === id)?.question_bn || '';

function printLesson() {
  if (!L.title) { toast('শিরোনাম দিন', 'err'); return; }
  printHTML(`
    <div class="print-head"><h1>${esc(L.title)}</h1>
      <p><b>বিষয়:</b> ${esc(subj(L.subject_id)?.name_bn || '')} &nbsp;|&nbsp; <b>শ্রেণি:</b> ${esc(L.class_name || '')} &nbsp;|&nbsp; <b>সময়:</b> ${num(L.duration_min || 45)} মিনিট</p></div>
    ${L.objectives.length ? `<h3>শিখনফল</h3><ol>${L.objectives.map(o => `<li>${esc(o)}</li>`).join('')}</ol>` : ''}
    ${L.materials.length ? `<h3>উপকরণ</h3><p>${L.materials.map(esc).join(' · ')}</p>` : ''}
    <h3>পাঠ পরিকল্পনা</h3>
    <table class="print-table"><thead><tr><th>ধাপ</th><th>সময়</th><th>শিক্ষকের কাজ</th><th>শিক্ষার্থীর কাজ</th></tr></thead>
    <tbody>${L.stages.map(s => `<tr><td>${esc(s.name)}</td><td>${num(s.minutes)} মিনিট</td><td>${esc(s.teacher || '')}</td><td>${esc(s.student || '')}</td></tr>`).join('')}
      <tr><td><b>মোট</b></td><td><b>${num(totalMin.value)} মিনিট</b></td><td colspan="2"></td></tr></tbody></table>
    ${L.stages.some(s => (s.questions || []).length) ? `<h3>প্রশ্ন</h3>${L.stages.filter(s => (s.questions || []).length).map(s => `<p><b>${esc(s.name)}</b></p><ol>${s.questions.map(qTitle).filter(Boolean).map(t => `<li>${esc(t)}</li>`).join('')}</ol>`).join('')}` : ''}
    ${L.homework ? `<h3>বাড়ির কাজ</h3><p>${esc(L.homework)}</p>` : ''}
    <p class="tiny" style="margin-top:18px">My School · Teacher Assistant দিয়ে তৈরি</p>`);
}

const saving = ref(false);
async function save() {
  if (!L.title.trim()) { toast('শিরোনাম দিন', 'err'); return; }
  if (!sb || !AUTH.user) return;
  saving.value = true;
  const payload = {
    title: L.title.trim(), subject_id: L.subject_id || null, chapter_id: L.chapter_id || null,
    class_name: L.class_name, duration_min: +L.duration_min || 45, status: L.status,
    objectives: L.objectives.filter(Boolean), materials: L.materials.filter(Boolean),
    stages: L.stages, homework: L.homework, notes: L.notes, owner_id: AUTH.user.id,
  };
  const done = LOADER.start('সংরক্ষণ হচ্ছে…');
  try {
    if (L.id) {
      const { error: err } = await sb.from('lesson_plans').update(payload).eq('id', L.id);
      if (err) throw err;
    } else {
      const { data, error: err } = await sb.from('lesson_plans').insert(payload).select().single();
      if (err) throw err;
      L.id = data.id;
    }
    done(); toast('লেসন প্ল্যান সংরক্ষিত', 'ok'); go('lessons');
  } catch (e: any) { done(); toast(e?.message || 'সংরক্ষণ ব্যর্থ', 'err'); }
  finally { saving.value = false; }
}
</script>

<template>
  <div>
    <div v-if="gate === 'signin'" class="card empty">
      <span class="big"><i class="fa-solid fa-lock"></i></span>
      <b>এই অংশটি শিক্ষকদের জন্য</b>
      <p class="muted">লেসন প্ল্যান তৈরি করতে সাইন ইন করুন।</p>
      <div class="row" style="justify-content:center"><button class="btn primary" @click="emitOpenAuth('in')">সাইন ইন</button><button class="btn" @click="emitOpenAuth('up')">অ্যাকাউন্ট খুলুন</button></div>
    </div>
    <div v-else-if="gate === 'role'" class="card empty">
      <span class="big"><i class="fa-solid fa-circle-xmark"></i></span>
      <b>শিক্ষক অ্যাক্সেস দরকার</b>
      <p class="muted">আপনার ভূমিকা: <b>{{ AUTH.profile?.role || 'student' }}</b></p>
      <button class="btn" @click="go('account')">অ্যাকাউন্ট দেখুন</button>
    </div>
    <div v-else-if="loading" class="card"><p class="muted">লোড হচ্ছে…</p></div>
    <div v-else-if="error" class="card empty"><b>লোড ব্যর্থ</b><p class="muted">{{ error }}</p><button class="btn" @click="loadLesson">আবার চেষ্টা করুন</button></div>

    <template v-else>
      <div class="view-head">
        <div>
          <h1><i class="fa-solid fa-book-open-reader"></i> {{ L.id ? 'লেসন প্ল্যান সম্পাদনা' : 'নতুন লেসন প্ল্যান' }}</h1>
          <p class="muted" style="margin:0">লক্ষ্য, ধাপ ও প্রশ্ন — সব এক জায়গায়</p>
        </div>
        <div class="row">
          <button class="btn" @click="go('lessons')"><i class="fa-solid fa-arrow-left"></i> ফিরুন</button>
          <button class="btn" @click="printLesson"><i class="fa-solid fa-print"></i> প্রিন্ট</button>
          <button class="btn primary" :disabled="saving" @click="save"><i class="fa-solid fa-floppy-disk"></i> সংরক্ষণ</button>
        </div>
      </div>

      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
        <div class="card">
          <label class="f">শিরোনাম *</label>
          <input v-model="L.title" class="input" placeholder="যেমন: সেন্সর ও অ্যাকচুয়েটর পরিচিতি" />
          <label class="f">বিষয়</label>
          <select v-model="L.subject_id" class="input" @change="L.chapter_id = ''">
            <option v-for="s in ui.subjects" :key="s.id" :value="s.id">{{ s.name_bn }}</option>
          </select>
          <label class="f">অধ্যায়</label>
          <select v-model="L.chapter_id" class="input">
            <option value="">(সম্পূর্ণ বিষয়)</option>
            <option v-for="c in chapters" :key="c.id" :value="c.id">{{ c.title_bn }}</option>
          </select>
          <div class="grid" style="grid-template-columns:1fr 1fr;gap:.5rem">
            <label class="small">শ্রেণি<input v-model="L.class_name" class="input" /></label>
            <label class="small">সময় (মিনিট)<input v-model.number="L.duration_min" class="input" type="number" min="1" /></label>
          </div>
          <label class="f">স্ট্যাটাস</label>
          <select v-model="L.status" class="input">
            <option value="draft">খসড়া</option><option value="ready">প্রস্তুত</option><option value="taught">পড়ানো হয়েছে</option>
          </select>
        </div>

        <div class="card">
          <h3><i class="fa-solid fa-bullseye"></i> শিখনফল</h3>
          <div v-for="(o, i) in L.objectives" :key="'o' + i" class="row" style="margin-bottom:.4rem">
            <span class="tiny muted">{{ num(i + 1) }}.</span>
            <input v-model="L.objectives[i]" class="input" />
            <button class="icon-btn" aria-label="মুছুন" @click="L.objectives.splice(i, 1)"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <button class="btn sm ghost mt" @click="L.objectives.push('')"><i class="fa-solid fa-circle-plus"></i> শিখনফল যোগ</button>
          <h3 class="mt"><i class="fa-solid fa-layer-group"></i> উপকরণ</h3>
          <div v-for="(m, i) in L.materials" :key="'m' + i" class="row" style="margin-bottom:.4rem">
            <input v-model="L.materials[i]" class="input" />
            <button class="icon-btn" aria-label="মুছুন" @click="L.materials.splice(i, 1)"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <button class="btn sm ghost mt" @click="L.materials.push('')"><i class="fa-solid fa-circle-plus"></i> উপকরণ যোগ</button>
        </div>
      </div>

      <div class="card mt">
        <div class="spread">
          <h3 style="margin:0"><i class="fa-solid fa-rectangle-list"></i> পাঠের ধাপ <span class="tiny muted">(মোট {{ num(totalMin) }} মিনিট)</span></h3>
          <button class="btn sm" @click="addStage"><i class="fa-solid fa-circle-plus"></i> ধাপ যোগ</button>
        </div>
        <div class="mt">
          <div v-for="(s, i) in L.stages" :key="'s' + i" class="stage">
            <div class="row" style="margin-bottom:.4rem">
              <input v-model="s.name" class="input" style="flex:1" />
              <input v-model.number="s.minutes" class="input" type="number" style="width:88px" title="মিনিট" />
              <button class="icon-btn" aria-label="মুছুন" @click="L.stages.splice(i, 1)"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="grid" style="grid-template-columns:1fr 1fr;gap:.4rem">
              <input v-model="s.teacher" class="input" placeholder="শিক্ষকের কাজ" />
              <input v-model="s.student" class="input" placeholder="শিক্ষার্থীর কাজ" />
            </div>
            <div class="row mt">
              <button class="btn sm ghost" @click="pickQuestions(i)"><i class="fa-solid fa-book-open"></i> প্রশ্ন যোগ ({{ num((s.questions || []).length) }})</button>
              <span class="tiny muted">{{ (s.questions || []).map(id => qTitle(id).slice(0, 28)).filter(Boolean).join(' · ') }}</span>
            </div>
          </div>
          <p v-if="!L.stages.length" class="muted small">কোনো ধাপ নেই — "ধাপ যোগ" চাপুন।</p>
        </div>
      </div>

      <div class="grid mt" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
        <div class="card"><h3><i class="fa-solid fa-house"></i> বাড়ির কাজ</h3><textarea v-model="L.homework" class="input" rows="3"></textarea></div>
        <div class="card"><h3><i class="fa-solid fa-note-sticky"></i> শিক্ষকের নোট</h3><textarea v-model="L.notes" class="input" rows="3"></textarea></div>
      </div>
    </template>

    <div v-if="pickOpen" class="overlay" @click.self="pickOpen = false">
      <div class="dialog wide">
        <div class="spread">
          <h3 style="margin:0"><i class="fa-solid fa-book-open"></i> প্রশ্ন বাছাই — {{ L.stages[stageIdxRef]?.name }}</h3>
          <button class="icon-btn" aria-label="বন্ধ" @click="pickOpen = false"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <input v-model="pickTerm" class="input mt" placeholder="খুঁজুন…" />
        <div class="pick-list mt">
          <label v-for="q in pickPool" :key="q.id" class="pick-row" :class="{ on: chosen.has(q.id) }">
            <input type="checkbox" :checked="chosen.has(q.id)" @change="togglePick(q.id)" />
            <span class="small">{{ q.question_bn }}</span>
          </label>
          <p v-if="!pickPool.length" class="muted small">পাওয়া যায়নি</p>
        </div>
        <div class="row-end mt">
          <span class="tiny muted">{{ num(chosen.size) }}টি নির্বাচিত</span>
          <button class="btn" @click="pickOpen = false">বাতিল</button>
          <button class="btn primary" @click="applyPick">যোগ করুন</button>
        </div>
      </div>
    </div>
  </div>
</template>
