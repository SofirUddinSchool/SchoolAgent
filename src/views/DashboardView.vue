<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { ui, num } from '@/lib/state';
import { sb } from '@/lib/supabase';
import { AUTH } from '@/lib/auth';
import { LOADER } from '@/lib/loading';
import { fmtDate, timeAgo, download } from '@/lib/utils';
import { emitOpenAuth } from '@/lib/auth-ui';
import { openEditor } from '@/lib/actions';
import SkeletonView from '@/components/SkeletonView.vue';
import { useRouter } from 'vue-router';

const router = useRouter();
const go = (name: string): void => { void router.push({ name }); };

const loading = ref(true);
const error = ref('');
const counts = ref({ total: 0, answered: 0, board: 0, top: 0, custom: 0, drafts: 0 });
const perSubject = ref<any[]>([]);
const lessons = ref<any[]>([]);
const records = ref<any[]>([]);
const tool = ref<'routine' | 'attendance' | 'marks'>('routine');

const gate = computed(() => {
  if (!AUTH.isSignedIn()) return 'signin';
  if (!AUTH.isAdmin()) return 'admin';
  return '';
});
const pct = computed(() => (counts.value.total ? Math.round(counts.value.answered / counts.value.total * 100) : 0));

async function load() {
  if (gate.value || !sb) return;
  loading.value = true; error.value = '';
  const done = LOADER.start('ড্যাশবোর্ড লোড হচ্ছে…');
  try {
    const head = { count: 'exact' as const, head: true };
    const q = () => sb!.from('questions');
    const [all, answered, board, top, custom, drafts, ps, ls, rs] = await Promise.all([
      q().select('id', head),
      q().select('id', head).not('answer_bn', 'is', null),
      q().select('id', head).gt('board_count', 0),
      q().select('id', head).eq('importance_tier', 'top'),
      q().select('id', head).neq('source', 'bank'),
      q().select('id', head).neq('status', 'published'),
      sb!.from('v_answer_progress').select('*').order('total', { ascending: false }),
      sb!.from('lesson_plans').select('id,title,status,updated_at,class_name').order('updated_at', { ascending: false }).limit(5),
      sb!.from('teacher_records').select('kind,record_date,title,class_name').order('created_at', { ascending: false }).limit(5),
    ]);
    const failed = [all, answered, board, top, custom, drafts, ps, ls, rs].find(result => result.error);
    if (failed?.error) throw failed.error;
    counts.value = {
      total: all.count || 0, answered: answered.count || 0, board: board.count || 0,
      top: top.count || 0, custom: custom.count || 0, drafts: drafts.count || 0,
    };
    perSubject.value = ps.data || [];
    lessons.value = ls.data || [];
    records.value = rs.data || [];
  } catch (e: any) {
    error.value = e?.message || 'লোড ব্যর্থ';
  } finally { done(); loading.value = false; }
}

onMounted(load);
watch(gate, g => { if (!g) void load(); });

function goQuestions(patch: { answers?: string; status?: string }) {
  Object.assign(ui as any, { qmPatch: patch });
  window.dispatchEvent(new CustomEvent('ms:questions-filter', { detail: patch }));
  go('questions');
}
function exportProgress() {
  const cell = (v: unknown) => { const text = String(v ?? ''); return `"${(/^[\s]*[=+@-]/.test(text) ? "'" + text : text).replace(/"/g, '""')}"`; };
  const rows = [['বিষয়', 'মোট প্রশ্ন', 'উত্তর লেখা', 'উত্তর বাকি'], ...perSubject.value.map(s => [s.name_bn, s.total, s.answered, Math.max(0, (s.total || 0) - (s.answered || 0))])];
  download('answer-progress.csv', '\ufeff' + rows.map(row => row.map(cell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
}
const statusLabel = (s: string) => s === 'ready' ? 'প্রস্তুত' : s === 'taught' ? 'পড়ানো হয়েছে' : 'খসড়া';
const statusCls = (s: string) => s === 'ready' ? 'green' : s === 'taught' ? '' : 'gray';
</script>

<template>
  <div>
    <div v-if="gate === 'signin'" class="card empty">
      <span class="big"><i class="fa-solid fa-right-to-bracket"></i></span>
      <b>এই অংশটি অ্যাডমিনের জন্য</b>
      <p class="muted">অ্যাডমিন অ্যাকাউন্টে সাইন ইন করলে লেসন প্ল্যান ও ক্লাস টুলস ব্যবহার করতে পারবেন।</p>
      <div class="row" style="justify-content:center">
        <button class="btn primary" @click="emitOpenAuth('in')">সাইন ইন</button>
      </div>
    </div>

    <div v-else-if="gate === 'admin'" class="card empty">
      <span class="big"><i class="fa-solid fa-circle-xmark"></i></span>
      <b>অ্যাডমিন অ্যাক্সেস দরকার</b>
      <p class="muted">প্রশ্ন ও উত্তর ব্যবস্থাপনা শুধু অ্যাডমিন করতে পারেন। আপনার অ্যাকাউন্টের ভূমিকা: <b>{{ AUTH.profile?.role || 'teacher' }}</b></p>
      <button class="btn" @click="go('account')">অ্যাকাউন্ট দেখুন</button>
    </div>

    <SkeletonView v-else-if="loading" route="dashboard" />

    <div v-else-if="error" class="card empty">
      <span class="big"><i class="fa-solid fa-triangle-exclamation"></i></span>
      <b>ড্যাশবোর্ড লোড হয়নি</b>
      <p class="muted">{{ error }}</p>
      <button class="btn" @click="load">আবার চেষ্টা করুন</button>
    </div>

    <template v-else>
      <div class="view-head admin-welcome">
        <div>
          <span class="admin-eyebrow">SCHOOL MANAGEMENT / OVERVIEW</span>
          <h1>স্বাগতম, {{ AUTH.displayName() }}</h1>
          <p class="muted" style="margin:0">প্রশ্ন, উত্তর ও কনটেন্ট ব্যবস্থাপনা — <b>{{ AUTH.displayName() }}</b></p>
        </div>
        <div class="row">
          <button class="btn" @click="go('bank')"><i class="fa-solid fa-book-open"></i> ব্যাংক দেখুন</button>
          <button class="btn primary" @click="openEditor()"><i class="fa-solid fa-circle-plus"></i> নতুন প্রশ্ন</button>
        </div>
      </div>

      <section class="card admin-shortcuts">
        <div><h3>সব ম্যানেজমেন্ট টুলস</h3><p class="muted small">স্কুলের কনটেন্ট ও ক্লাসের কাজ এক জায়গায় পরিচালনা করুন।</p></div>
        <div class="admin-shortcut-grid">
          <button v-for="item in [
            { name: 'questions', icon: 'fa-list-check', label: 'প্রশ্ন ও উত্তর', desc: 'সম্পাদনা ও পর্যালোচনা' },
            { name: 'answers', icon: 'fa-file-import', label: 'উত্তর আপলোড', desc: 'CSV বা JSON ইমপোর্ট' },
            { name: 'create', icon: 'fa-circle-plus', label: 'প্রশ্ন তৈরি', desc: 'প্রশ্ন, বিষয় ও অধ্যায়' },
            { name: 'lessons', icon: 'fa-book-open-reader', label: 'লেসন প্ল্যান', desc: 'পরিকল্পনা ও পাঠদান' },
            { name: 'tools', icon: 'fa-chalkboard-user', label: 'ক্লাস টুলস', desc: 'রুটিন, উপস্থিতি ও নম্বর' },
            { name: 'builder', icon: 'fa-file-pen', label: 'প্রশ্নপত্র', desc: 'প্রশ্নপত্র তৈরি ও প্রিন্ট' },
            { name: 'account', icon: 'fa-shield-halved', label: 'অ্যাকাউন্ট', desc: 'প্রোফাইল ও নিরাপত্তা' }
          ]" :key="item.name" class="admin-shortcut" @click="go(item.name)">
            <i class="fa-solid" :class="item.icon"></i><span><b>{{ item.label }}</b><small>{{ item.desc }}</small></span>
          </button>
        </div>
      </section>

      <div class="grid stat-grid">
        <div class="card stat"><span class="ic"><i class="fa-solid fa-book-open"></i></span><div class="num">{{ num(counts.total) }}</div><div class="lbl">মোট প্রশ্ন</div></div>
        <div class="card stat"><span class="ic"><i class="fa-solid fa-clipboard-check"></i></span><div class="num">{{ num(counts.answered) }}</div><div class="lbl">উত্তর লেখা হয়েছে</div></div>
        <div class="card stat"><span class="ic"><i class="fa-solid fa-triangle-exclamation"></i></span><div class="num">{{ num(counts.total - counts.answered) }}</div><div class="lbl">উত্তর বাকি</div></div>
        <div class="card stat"><span class="ic"><i class="fa-solid fa-bullseye"></i></span><div class="num">{{ num(counts.board) }}</div><div class="lbl">বোর্ড প্রশ্ন</div></div>
        <div class="card stat"><span class="ic"><i class="fa-solid fa-star"></i></span><div class="num">{{ num(counts.top) }}</div><div class="lbl">অতি গুরুত্বপূর্ণ</div></div>
        <div class="card stat"><span class="ic"><i class="fa-solid fa-file-pen"></i></span><div class="num">{{ num(counts.custom) }}</div><div class="lbl">নিজস্ব প্রশ্ন</div></div>
      </div>

      <div class="card mt">
        <div class="spread"><h3 style="margin:0"><i class="fa-solid fa-chart-line"></i> উত্তর লেখার অগ্রগতি</h3><div class="row"><b>{{ num(pct) }}%</b><button class="btn sm" :disabled="!perSubject.length" @click="exportProgress"><i class="fa-solid fa-download"></i> রিপোর্ট CSV</button></div></div>
        <div class="progress mt"><i :style="{ width: pct + '%' }"></i></div>
        <div class="bars mt">
          <div v-for="s in perSubject" :key="s.subject_id || s.name_bn" class="bar-row">
            <span class="small">{{ s.name_bn }}</span>
            <div class="bar-track"><div class="bar-fill green" :style="{ width: (s.total ? Math.round(s.answered / s.total * 100) : 0) + '%' }"></div></div>
            <b class="tiny">{{ num(s.answered) }}/{{ num(s.total) }}</b>
          </div>
        </div>
      </div>

      <div class="grid mt" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
        <div class="card">
          <div class="spread"><h3 style="margin:0"><i class="fa-solid fa-book-open-reader"></i> সাম্প্রতিক লেসন প্ল্যান</h3><button class="btn sm" @click="go('lessons')">সব দেখুন</button></div>
          <div v-for="l in lessons" :key="l.id" class="row spread list-row">
            <span><b class="small">{{ l.title }}</b><br /><span class="tiny muted">{{ l.class_name || '' }} · {{ timeAgo(l.updated_at) }}</span></span>
            <span class="badge" :class="statusCls(l.status)">{{ statusLabel(l.status) }}</span>
          </div>
          <p v-if="!lessons.length" class="muted small">এখনো কোনো লেসন প্ল্যান নেই।</p>
          <div class="row-end mt"><button class="btn primary sm" @click="go('lessons')"><i class="fa-solid fa-circle-plus"></i> নতুন লেসন প্ল্যান</button></div>
        </div>

        <div class="card">
          <div class="spread"><h3 style="margin:0"><i class="fa-solid fa-clipboard-list"></i> ক্লাস টুলস</h3><button class="btn sm" @click="go('tools')">খুলুন</button></div>
          <div v-for="(r, i) in records" :key="i" class="row spread list-row">
            <span class="small">{{ r.title || r.kind }}</span>
            <span class="tiny muted">{{ r.class_name || '' }} · {{ fmtDate(r.record_date) }}</span>
          </div>
          <p v-if="!records.length" class="muted small">রুটিন, উপস্থিতি বা নম্বর এখনো যোগ করা হয়নি।</p>
        </div>
      </div>

      <div class="card mt">
        <div class="spread"><h3 style="margin:0"><i class="fa-solid fa-list-check"></i> প্রশ্ন ও উত্তর ব্যবস্থাপনা</h3><button class="btn sm primary" @click="go('questions')">সম্পাদনা শুরু করুন</button></div>
        <p class="muted small">যেসব প্রশ্নের উত্তর এখনো লেখা হয়নি সেগুলো এখান থেকে ফিল্টার করে একটার পর একটা লিখে ফেলুন — সব Supabase-এ সংরক্ষিত হবে।</p>
        <div class="row">
          <button class="btn sm" @click="goQuestions({ answers: 'missing' })"><i class="fa-solid fa-triangle-exclamation"></i> উত্তর বাকি ({{ num(counts.total - counts.answered) }})</button>
          <button class="btn sm" @click="goQuestions({ status: 'needs_review' })"><i class="fa-solid fa-circle-exclamation"></i> পর্যালোচনা দরকার</button>
          <button class="btn sm" @click="goQuestions({ answers: 'all' })"><i class="fa-solid fa-book-open"></i> সব প্রশ্ন</button>
          <button class="btn sm primary" @click="go('answers')"><i class="fa-solid fa-file-import"></i> CSV/JSON থেকে উত্তর আপলোড</button>
        </div>
      </div>
    </template>
  </div>
</template>
