<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { ui, num } from '@/lib/state';
import { sb } from '@/lib/supabase';
import { AUTH } from '@/lib/auth';
import { DB } from '@/lib/db';
import { LOADER } from '@/lib/loading';
import { answerText, answerHTML, typeLabel, toast, esc } from '@/lib/utils';
import { emitOpenAuth } from '@/lib/auth-ui';
import { openEditor, openQuestion } from '@/lib/actions';
import SkeletonView from '@/components/SkeletonView.vue';
import RichEditor from '@/components/RichEditor.vue';
import { useRouter } from 'vue-router';

const router = useRouter();
const go = (name: string): void => { void router.push({ name }); };

const gate = computed(() => (!AUTH.isSignedIn() ? 'signin' : !AUTH.isAdmin() ? 'admin' : ''));

const filters = ref({ subject: 'all', answers: 'all', status: 'all', search: '', page: 0, size: 25 });
const rows = ref<any[]>([]);
const total = ref(0);
const loading = ref(false);
const error = ref('');

const pages = computed(() => Math.max(1, Math.ceil(total.value / filters.value.size)));

async function loadPage() {
  if (!sb || gate.value) return;
  loading.value = true; error.value = '';
  const done = LOADER.start('প্রশ্ন আনা হচ্ছে…');
  try {
    const f = filters.value;
    let q = sb.from('questions').select('*', { count: 'exact' })
      .order('chapter_num', { ascending: true }).order('q_no', { ascending: true })
      .range(f.page * f.size, f.page * f.size + f.size - 1);
    if (f.subject !== 'all') q = q.eq('subject_id', f.subject);
    if (f.status !== 'all') q = q.eq('status', f.status);
    if (f.answers === 'missing') q = q.is('answer_bn', null);
    if (f.answers === 'has') q = q.not('answer_bn', 'is', null);
    if (f.search) q = q.or(`question_bn.ilike.%${f.search}%,question_en.ilike.%${f.search}%,answer_bn.ilike.%${f.search}%`);
    const { data, error: err, count } = await q;
    if (err) throw err;
    rows.value = data || [];
    total.value = count || 0;
  } catch (e: any) { error.value = e?.message || 'লোড ব্যর্থ'; }
  finally { done(); loading.value = false; }
}

function setFilter(k: keyof typeof filters.value, v: any) {
  (filters.value as any)[k] = v;
  filters.value.page = 0;
  void loadPage();
}

const hasAnswer = (r: any) => !!(r.answer_bn && String(r.answer_bn).trim());
const excerpt = (r: any) => { const t = answerText(r.answer_bn); return t.length > 180 ? t.slice(0, 180) + '…' : t; };
const statusCls = (s: string) => s === 'published' ? 'green' : s === 'draft' ? 'gray' : 'gold';
const statusLabel = (s: string) => s === 'published' ? 'প্রকাশিত' : s === 'draft' ? 'খসড়া' : 'পর্যালোচনা';

/* quick-answer editors: one per row with no answer yet */
const editors = new Map<string, InstanceType<typeof RichEditor>>();
function setEditorRef(id: string, el: any) { if (el) editors.set(id, el); else editors.delete(id); }

async function saveQuickAnswer(r: any) {
  const ed = editors.get(r.id);
  const val = ed?.getAnswerHTML();
  if (!val) { toast('উত্তর লিখুন', 'err'); return; }
  if (!sb || !AUTH.user) return;
  const done = LOADER.start('সংরক্ষণ হচ্ছে…');
  try {
    const { error: err } = await sb.from('questions').update({
      answer_bn: val, status: 'published', reviewed_at: new Date().toISOString(),
      reviewed_by: AUTH.user.id, answer_updated_at: new Date().toISOString(),
    }).eq('id', r.id);
    if (err) throw err;
    const local = DB.store.questions.find(q => q.id === r.id);
    if (local) { local.answer_bn = val; local.status = 'published'; DB.saveLocal(); }
    done(); toast('উত্তর সংরক্ষিত', 'ok');
    await loadPage();
  } catch (e: any) { done(); toast(e?.message || 'ব্যর্থ', 'err'); }
}

function onFilterEvent(e: any) {
  const p = e.detail || {};
  if (p.answers) filters.value.answers = p.answers;
  if (p.status) filters.value.status = p.status;
  filters.value.page = 0;
}
onMounted(() => {
  window.addEventListener('ms:questions-filter', onFilterEvent as any);
  if (AUTH.isAdmin()) void loadPage();
});
watch(gate, g => { if (!g) void loadPage(); });
</script>

<template>
  <div>
    <div v-if="gate === 'signin'" class="card empty">
      <span class="big"><i class="fa-solid fa-lock"></i></span>
      <b>এই অংশটি শিক্ষকদের জন্য</b>
      <p class="muted">প্রশ্ন সম্পাদনা করতে সাইন ইন করুন।</p>
      <div class="row" style="justify-content:center"><button class="btn primary" @click="emitOpenAuth('in')">সাইন ইন</button><button class="btn" @click="emitOpenAuth('up')">অ্যাকাউন্ট খুলুন</button></div>
    </div>
    <div v-else-if="gate === 'admin'" class="card empty">
      <span class="big"><i class="fa-solid fa-circle-xmark"></i></span>
      <b>অ্যাডমিন অ্যাক্সেস দরকার</b>
      <p class="muted">প্রশ্ন ও উত্তর ব্যবস্থাপনা শুধু অ্যাডমিন করতে পারেন। আপনার ভূমিকা: <b>{{ AUTH.profile?.role || 'teacher' }}</b></p>
      <button class="btn" @click="go('account')">অ্যাকাউন্ট দেখুন</button>
    </div>

    <template v-else>
      <div class="view-head">
        <div>
          <h1><i class="fa-solid fa-list-check"></i> প্রশ্ন ও উত্তর</h1>
          <p class="muted" style="margin:0">সম্পাদনা সরাসরি Supabase-এ সংরক্ষিত হয়</p>
        </div>
        <div class="row">
          <button class="btn" @click="go('dashboard')"><i class="fa-solid fa-arrow-left"></i> ড্যাশবোর্ড</button>
          <button class="btn primary" @click="openEditor()"><i class="fa-solid fa-circle-plus"></i> নতুন প্রশ্ন</button>
        </div>
      </div>

      <div class="card mb">
        <div class="filters">
          <select class="input" :value="filters.subject" @change="setFilter('subject', ($event.target as HTMLSelectElement).value)">
            <option value="all">সব বিষয়</option>
            <option v-for="s in ui.subjects" :key="s.id" :value="s.id">{{ s.name_bn }}</option>
          </select>
          <select class="input" :value="filters.answers" @change="setFilter('answers', ($event.target as HTMLSelectElement).value)">
            <option value="all">সব উত্তর</option><option value="missing">উত্তর বাকি</option><option value="has">উত্তর আছে</option>
          </select>
          <select class="input" :value="filters.status" @change="setFilter('status', ($event.target as HTMLSelectElement).value)">
            <option value="all">সব স্ট্যাটাস</option><option value="published">প্রকাশিত</option><option value="draft">খসড়া</option><option value="needs_review">পর্যালোচনা</option>
          </select>
          <input class="input" :value="filters.search" placeholder="প্রশ্ন খুঁজুন…" style="min-width:180px"
                 @keydown.enter="setFilter('search', ($event.target as HTMLInputElement).value.trim())" />
          <button class="btn" @click="setFilter('search', filters.search)"><i class="fa-solid fa-magnifying-glass"></i> খুঁজুন</button>
        </div>
      </div>

      <SkeletonView v-if="loading" :n="4" />
      <div v-else-if="error" class="card empty"><b>লোড ব্যর্থ</b><p class="muted">{{ error }}</p><button class="btn" @click="loadPage">আবার চেষ্টা করুন</button></div>
      <template v-else>
        <div class="spread mb">
          <span class="muted small">{{ num(total) }}টি প্রশ্ন · পৃষ্ঠা {{ num(filters.page + 1) }} / {{ num(pages) }}</span>
          <div class="row">
            <button class="btn sm" :disabled="filters.page === 0" @click="filters.page--; loadPage()"><i class="fa-solid fa-chevron-left"></i></button>
            <button class="btn sm" :disabled="filters.page >= pages - 1" @click="filters.page++; loadPage()"><i class="fa-solid fa-chevron-right"></i></button>
          </div>
        </div>

        <div class="grid">
          <article v-for="r in rows" :key="r.id" class="card qm-row">
            <div class="row spread" style="align-items:flex-start">
              <div style="flex:1;min-width:0">
                <div class="row" style="gap:.4rem;margin-bottom:.35rem">
                  <span class="badge" :class="statusCls(r.status || 'published')">{{ statusLabel(r.status || 'published') }}</span>
                  <span class="badge gray">{{ typeLabel(r) }}</span>
                  <span class="badge" :class="hasAnswer(r) ? 'green' : 'gold'">
                    <i class="fa-solid" :class="hasAnswer(r) ? 'fa-check' : 'fa-triangle-exclamation'"></i> {{ hasAnswer(r) ? 'উত্তর আছে' : 'উত্তর বাকি' }}
                  </span>
                  <span v-if="r.source !== 'bank'" class="badge">নিজস্ব</span>
                </div>
                <p style="margin:0;font-weight:600">{{ r.question_bn }}</p>
                <p v-if="hasAnswer(r)" class="small muted" style="margin:.3rem 0 0"><b>উত্তর:</b> {{ excerpt(r) }}</p>
              </div>
              <div class="row" style="flex:none">
                <button class="icon-btn" title="সম্পাদনা" @click="openEditor(r.id)"><i class="fa-solid fa-pen"></i></button>
                <button class="icon-btn" title="দেখুন" @click="openQuestion(r.id)"><i class="fa-solid fa-eye"></i></button>
              </div>
            </div>
            <div v-if="!hasAnswer(r)" class="quick-answer mt">
              <RichEditor :ref="el => setEditorRef(r.id, el)" :height="180" placeholder="এখানে উত্তর লিখুন… (ছবি, তালিকা, টেবিল যোগ করা যাবে)" />
              <div class="row-end mt">
                <button class="btn sm primary" @click="saveQuickAnswer(r)"><i class="fa-solid fa-floppy-disk"></i> উত্তর সংরক্ষণ</button>
              </div>
            </div>
          </article>
          <div v-if="!rows.length" class="card empty">
            <span class="big"><i class="fa-solid fa-magnifying-glass"></i></span>
            <b>কিছু পাওয়া যায়নি</b><p class="muted" style="margin:.3rem 0 0">ফিল্টার বদলে দেখুন।</p>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>
